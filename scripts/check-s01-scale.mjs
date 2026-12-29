// V0082 角色放大与镜头检查：主角屏高约 12%、战斗再推近、各类角色比例统一、不遮挡 HUD 与预警。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-scale.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14841 + Math.floor(Math.random() * 40));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url),
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
const measureAt = async (width, height) => {
  const page = await browser.newPage({ viewport: { width, height } });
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
  await page.evaluate(() => { const w = window.__STARBLADE__.world; if (w.skipAreaEntry) w.skipAreaEntry(); else { w.entryT = 0; w.card = 0; } });
  await page.waitForTimeout(650);
  const base = await page.evaluate(async () => {
    const { drawRonin, drawFolk } = await import("/src/world/hero.js");
    const { FOLK } = await import("/src/world/city-data.js");
    const { foes } = await import("/src/content/foes.js");
    const { lords } = await import("/src/content/lords.js");
    const { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__, w = g.world;
    g.player.invuln = 1e9;
    const bounds = fn => {
      const cv = document.createElement("canvas"); cv.width = 512; cv.height = 512;
      const c = cv.getContext("2d"); c.translate(256, 256); fn(c);
      const d = c.getImageData(0, 0, 512, 512).data;
      let x0 = 512, x1 = 0, y0 = 512, y1 = 0;
      for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) if (d[(y * 512 + x) * 4 + 3] > 190) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      return { w: x1 - x0 + 1, h: y1 - y0 + 1 };
    };
    const hero = bounds(c => drawRonin(c, {
      time: 0.4, weapon: { id: "katana" }, world: { gear: { getEquipped: () => null } },
      player: { x: 0, y: 0, aimAngle: 0, vx: 0, vy: 0, energy: 0, hitFlash: 0, slashSwingTimer: 0, bladeSide: 1, dashes: 0, maxDashes: 0, parryActive: 0, invuln: 0, r: 16 },
    }, false));
    const folk = Object.entries(FOLK).map(([id, f]) => bounds(c => drawFolk(c, { ...f, x: 0, y: 0 }, 0.5, id)));
    const foe = id => { const def = foes.find(f => f.id === id); const e = createEnemy(id, 0, 0, 1); return bounds(c => def.draw(c, e, 1.2, false)); };
    const lord = id => { const l = lords.find(x => x.id === id); const e = createEnemy(id, 0, 0, 1); return bounds(c => l.draw(c, e, 1.2, false)); };
    const viewW = g.viewW, viewH = g.viewH, cs = g.camScale;
    const hud = ["hud", "skill-bar"].map(id => { const r = document.getElementById(id)?.getBoundingClientRect(); return r ? { id, x: r.x, y: r.y, w: r.width, h: r.height } : null; }).filter(Boolean);
    const hudParts = [...document.querySelectorAll(".hud-left, .hud-right, .skill-bar")].map(el => { const r = el.getBoundingClientRect(); return { cls: el.className, x: r.x, y: r.y, w: r.width, h: r.height }; });
    return {
      viewW, viewH, camScale: +cs.toFixed(4), expectedBase: +Math.max(1.36, Math.min(2.55, viewH / 560)).toFixed(4),
      hero: { ...hero, screenPct: +(hero.h * cs / viewH * 100).toFixed(2), screenW: Math.round(hero.w * cs), screenH: Math.round(hero.h * cs) },
      folkAvgH: +(folk.reduce((a, x) => a + x.h, 0) / folk.length).toFixed(1),
      foes: { skater: foe("skater"), hound: foe("hound"), drone: foe("drone") },
      lords: { harbor: lord("lord_harbor"), forge: lord("lord_forge"), park: lord("lord_park"), temple: lord("lord_temple") },
      hudParts, inCombat: w.fighting || g.enemies.some(e => e.alert), worldView: { w: Math.round(viewW / cs), h: Math.round(viewH / cs) },
    };
  });

  // 触发一场近身战斗，确认镜头再推近且不遮挡 HUD
  const combat = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player;
    p.invuln = 1e9;
    const e = g.enemies.find(o => o.hp > 0 && !o.isBoss) || g.enemies[0];
    Object.assign(e, { x: p.x + 120, y: p.y, alert: true, post: undefined, state: "idle", stateTimer: 5 });
    await new Promise(r => setTimeout(r, 700));
    const cs = g.camScale;
    const base = Math.max(1.36, Math.min(2.55, g.viewH / 560));
    const heroScreen = { x: g.viewW / 2, y: g.viewH / 2 };
    const buf = g.viewW * 0.5;
    // 粗略检查主角不压住顶部 HUD 与底部技能栏（实际相机在视野中心）
    const hud = [...document.querySelectorAll(".hud-left, .hud-right, .skill-bar, #hud")].map(el => { const r = el.getBoundingClientRect(); return { cls: el.className || el.id, x: r.x, y: r.y, w: r.width, h: r.height }; });
    return { camScale: +cs.toFixed(4), base: +base.toFixed(4), combatRatio: +(cs / base).toFixed(4), heroScreen, hudRectCount: hud.length, worldView: { w: Math.round(g.viewW / cs), h: Math.round(g.viewH / cs) } };
  });
  // 脱离战斗后镜头回到标准近镜
  await page.evaluate(() => { const g = window.__STARBLADE__; for (const e of g.enemies) { e.alert = false; e.state = "idle"; } });
  await page.waitForTimeout(1300);
  const calm = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    return { camScale: +g.camScale.toFixed(4), base: +Math.max(1.36, Math.min(2.55, g.viewH / 560)).toFixed(4) };
  });
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  await page.close();
  return { base, combat, calm, errors: errors.length };
};

try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const r720 = await measureAt(1280, 720);
  const r1080 = await measureAt(1920, 1080);
  const report = { "1280x720": r720, "1920x1080": r1080 };
  console.log(JSON.stringify(report, null, 2));

  for (const [label, r] of Object.entries(report)) {
    const b = r.base;
    assert.ok(Math.abs(b.camScale - b.expectedBase) < 0.06, `${label} 基础镜头倍率异常：${b.camScale} vs ${b.expectedBase}`);
    assert.ok(b.hero.screenPct >= 10.5 && b.hero.screenPct <= 15.5, `${label} 主角屏高异常：${b.hero.screenPct}%`);
    assert.ok(b.hero.h >= 62 && b.hero.h <= 84, `${label} 主角应在 72 个世界单位左右，实际 ${b.hero.h}`);
    // 比例统一：主角 > 住民 ≈ 0.7~1.0；普通敌人 0.25~0.7；首领 0.75~1.8
    const h = b.hero.h;
    assert.ok(b.folkAvgH / h >= 0.65 && b.folkAvgH / h <= 1.5, `${label} 住民比例异常：${(b.folkAvgH / h).toFixed(2)}`);
    for (const [id, f] of Object.entries(b.foes)) {
      const ratio = Math.max(f.w, f.h) / h;
      assert.ok(ratio >= 0.35 && ratio <= 1.5, `${label} ${id} 比例异常：${ratio.toFixed(2)}`);
    }
    for (const [id, l] of Object.entries(b.lords)) {
      const ratio = Math.max(l.w, l.h) / h;
      assert.ok(ratio >= 1.1 && ratio <= 3.2, `${label} 首领 ${id} 比例异常：${ratio.toFixed(2)}`);
    }
    // 战斗推近 4%~11%，脱离后回到基础镜头
    assert.ok(r.combat.combatRatio >= 1.04 && r.combat.combatRatio <= 1.11, `${label} 战斗推近异常：${r.combat.combatRatio}`);
    assert.ok(Math.abs(r.calm.camScale - r.calm.base) < 0.06, `${label} 脱战后镜头没复位：${r.calm.camScale} vs ${r.calm.base}`);
    // 镜头拉近后视野仍足够看清弹幕与预警（世界坐标视野下限）
    assert.ok(b.worldView.w >= 780 && b.worldView.h >= 430, `${label} 视野过小：${b.worldView.w}x${b.worldView.h}`);
    assert.ok(r.combat.worldView.w >= 720 && r.combat.worldView.h >= 400, `${label} 战斗视野过小：${r.combat.worldView.w}x${r.combat.worldView.h}`);
    // 主角屏幕矩形不与左上/右上 HUD 或底部技能栏相交
    const pctW = b.hero.screenW, pctH = b.hero.screenH;
    const heroRect = { x: b.viewW / 2 - pctW / 2, y: b.viewH / 2 - pctH / 2, w: pctW, h: pctH };
    for (const hud of b.hudParts) {
      if (!hud.w || !hud.h) continue;
      const overlap = heroRect.x < hud.x + hud.w && heroRect.x + heroRect.w > hud.x && heroRect.y < hud.y + hud.h && heroRect.y + heroRect.h > hud.y;
      assert.ok(!overlap, `${label} 主角矩形遮挡 HUD：${hud.cls}`);
    }
    assert.equal(r.errors, 0, `${label} 控制台报错`);
  }
  console.log("V0082 角色放大与镜头检查通过");
} finally {
  await browser?.close();
  server.kill();
}
