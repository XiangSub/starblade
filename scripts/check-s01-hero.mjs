// V0084 主角动作帧检查：七种动作 ≥40 帧、帧帧可区分、八兵器/八涂装外观与动作可分辨、切换不报错。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-hero.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14851 + Math.floor(Math.random() * 40));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url),
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", '{"lesson":"done"}'); }); // 不走新手教学
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.muted = true; });
  await page.waitForTimeout(500);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(300);

  const report = await page.evaluate(async () => {
    const { drawRonin } = await import("/src/world/hero.js");
    const { HERO_ACTION_DEFS, HERO_TOTAL_FRAMES, WEAPON_MOTION, computeHeroAnim } = await import("/src/world/hero-anim.js");
    const { SKINS, skinStore } = await import("/src/skins.js");
    const makePlayer = (over = {}) => ({
      x: 0, y: 0, aimAngle: 0, vx: 0, vy: 0, energy: 0, hitFlash: 0, slashSwingTimer: 0, bladeSide: 1,
      dashes: 2, maxDashes: 2, parryActive: 0, invuln: 0, r: 16, comboStep: 0, dashTimer: 0, ...over,
    });
    const makeGame = (weapon = "katana", world = {}, pOver = {}, t = 0.4) => ({
      time: t, weapon: { id: weapon, comboLen: weapon === "daggers" ? 4 : 3 },
      world: { gear: { getEquipped: () => null }, ...world }, player: makePlayer(pOver),
    });
    const bounds = fn => {
      const cv = document.createElement("canvas"); cv.width = 420; cv.height = 420;
      const c = cv.getContext("2d"); c.translate(210, 210); fn(c);
      const d = c.getImageData(0, 0, 420, 420).data;
      let cover = 0, hash = 2166136261, finite = true;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3];
        if (a > 14) { cover++; hash = Math.imul(hash ^ (d[i] + d[i + 1] * 3 + d[i + 2] * 7 + a), 16777619) >>> 0; }
      }
      return { cover, hash: String(hash), finite };
    };
    const render = (game, isBloom = false) => bounds(c => { c.scale(1.55, 1.55); drawRonin(c, game, isBloom); });
    const distinct = arr => new Set(arr.map(x => x.hash)).size;

    const actions = Object.fromEntries(HERO_ACTION_DEFS.map(a => [a.id, a]));
    const results = {};

    // 待机 6 帧
    const idleHashes = [];
    for (let k = 0; k < actions.idle.frames; k++) { const r = render(makeGame("katana", {}, {}, k / 8 + 0.01)); idleHashes.push(r); }
    results.idle = { rendered: idleHashes.length, distinct: distinct(idleHashes), minCover: Math.min(...idleHashes.map(x => x.cover)) };

    // 跑 8 帧
    const runHashes = [];
    for (let k = 0; k < actions.run.frames; k++) { const r = render(makeGame("katana", {}, { vx: 220 }, k / 14 + 0.01)); runHashes.push(r); }
    results.run = { rendered: runHashes.length, distinct: distinct(runHashes), minCover: Math.min(...runHashes.map(x => x.cover)) };

    // 连斩 3 段 × 4 帧 = 12 帧（太刀）
    const slashHashes = [];
    for (let stage = 0; stage < 3; stage++) for (let sub = 0; sub < 4; sub++) {
      const side = stage % 2 === 1 ? 1 : -1;
      const maxSwing = stage === 2 ? 0.22 : 0.13;
      const prog = (sub + 0.1) / 4;
      const timer = maxSwing * (1 - prog);
      const r = render(makeGame("katana", {}, { slashSwingTimer: timer, bladeSide: side, comboStep: (stage + 1) % 3 }, 0.5));
      slashHashes.push(r);
    }
    results.slash = { rendered: slashHashes.length, distinct: distinct(slashHashes), minCover: Math.min(...slashHashes.map(x => x.cover)) };

    // 冲刺 4 帧
    const dashHashes = [];
    for (let k = 0; k < actions.dash.frames; k++) { const timer = 0.18 * (1 - (k + 0.1) / 4); dashHashes.push(render(makeGame("katana", {}, { dashTimer: timer, vx: 220 }, 0.5))); }
    results.dash = { rendered: dashHashes.length, distinct: distinct(dashHashes), minCover: Math.min(...dashHashes.map(x => x.cover)) };

    // 弹反 4 帧
    const parryHashes = [];
    for (let k = 0; k < actions.parry.frames; k++) { const timer = 0.25 * (1 - (k + 0.1) / 4); parryHashes.push(render(makeGame("katana", {}, { parryActive: timer }, 0.5))); }
    results.parry = { rendered: parryHashes.length, distinct: distinct(parryHashes), minCover: Math.min(...parryHashes.map(x => x.cover)) };

    // 受伤 3 帧
    const hurtHashes = [];
    for (let k = 0; k < actions.hurt.frames; k++) { hurtHashes.push(render(makeGame("katana", {}, { hitFlash: 0.18 }, k / 26 + 0.005))); }
    results.hurt = { rendered: hurtHashes.length, distinct: distinct(hurtHashes), minCover: Math.min(...hurtHashes.map(x => x.cover)) };

    // 倒地 4 帧
    const downHashes = [];
    for (let k = 0; k < actions.down.frames; k++) { const down = 1.6 * (1 - (k + 0.1) / 4); downHashes.push(render(makeGame("katana", { down }, {}, 0.5))); }
    results.down = { rendered: downHashes.length, distinct: distinct(downHashes), minCover: Math.min(...downHashes.map(x => x.cover)) };

    // 八把兵器：同一姿态外观与动作参数均可分辨
    const weaponIds = ["katana", "daggers", "scythe", "lance", "chakram", "gauntlets", "anchor", "bow"];
    const weaponHashes = weaponIds.map(id => render(makeGame(id, {}, {}, 0.4)));
    const weaponMotion = Object.fromEntries(weaponIds.map(id => [id, WEAPON_MOTION[id]]));
    const motionDistinct = new Set(weaponIds.map(id => `${WEAPON_MOTION[id].swing}/${WEAPON_MOTION[id].dash}/${WEAPON_MOTION[id].idle}`)).size;

    // 八套涂装：同一姿态配色与图案均可分辨
    const prevActive = skinStore.data.active;
    const skinHashes = [];
    for (const skin of SKINS) {
      skinStore.data.active = skin.id;
      skinHashes.push(render(makeGame("katana", {}, {}, 0.4)));
    }
    skinStore.data.active = prevActive;

    // 兵器切换：同一实例连续切刃有过渡且不抛错
    const swapGame = makeGame("katana", {}, {}, 0.1);
    const swapA = render(swapGame);
    swapGame.weapon = { id: "scythe", comboLen: 3 };
    swapGame.time = 0.16;
    const swapB = render(swapGame);
    const swapInfo = computeHeroAnim(swapGame, swapGame.player, 0.16);

    return {
      totalFrames: HERO_TOTAL_FRAMES,
      actionIds: HERO_ACTION_DEFS.map(a => a.id),
      results,
      distinctTotal: Object.values(results).reduce((n, r) => n + r.distinct, 0),
      weapons: { hashes: distinct(weaponHashes), motionDistinct, motion: weaponMotion },
      skins: { count: SKINS.length, distinctHashes: distinct(skinHashes) },
      swap: { changed: swapA.hash !== swapB.hash, weaponId: swapInfo.weaponId, swapT: +swapInfo.swapT.toFixed(2), state: swapInfo.state },
    };
  });

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  assert.ok(report.totalFrames >= 40, `动作总帧数不足 40：${report.totalFrames}`);
  for (const id of ["idle", "run", "slash", "dash", "parry", "hurt", "down"]) {
    assert.ok(report.actionIds.includes(id), `缺少动作状态 ${id}`);
    const r = report.results[id];
    assert.ok(r.minCover > 500, `${id} 帧没有画出清晰角色`);
    assert.ok(r.distinct >= (id === "slash" ? 12 : r.rendered), `${id} 动作帧区分不足：${r.distinct}/${r.rendered}`);
  }
  assert.ok(report.distinctTotal >= 40, `可区分动作帧总数不足 40：${report.distinctTotal}`);
  assert.equal(report.weapons.hashes, 8, "八把兵器外观未全部区分");
  assert.equal(report.weapons.motionDistinct, 8, "八把兵器动作参数未全部区分");
  assert.equal(report.skins.count, 8, "涂装数量不是 8");
  assert.equal(report.skins.distinctHashes, 8, "八套涂装外观未全部区分");
  assert.ok(report.swap.changed && report.swap.weaponId === "scythe" && report.swap.swapT > 0, "切换兵器没有过渡或未同步外观");
  console.log(JSON.stringify({
    totalFrames: report.totalFrames,
    distinctTotal: report.distinctTotal,
    perAction: Object.fromEntries(Object.entries(report.results).map(([k, v]) => [k, `${v.distinct}/${v.rendered}`])),
    weaponHashes: report.weapons.hashes,
    weaponMotionDistinct: report.weapons.motionDistinct,
    skinHashes: report.skins.distinctHashes,
    swap: report.swap,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0084 主角动作帧检查通过");
} finally {
  await browser?.close();
  server.kill();
}
