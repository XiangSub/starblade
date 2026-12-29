// V0114 霜鲸锚擦弹反击检查：擦弹触发链条绷直 360° 横扫，扫中敌人全部受伤并缠成一串，持续牵引/冰缓后解除。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-anchor-counter.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const A = await import("../src/content/anchor.js");
assert.equal(A.ANCHOR_COUNTER_RADIUS, 185);
assert.equal(A.ANCHOR_COUNTER_DAMAGE, 36);
assert.equal(A.ANCHOR_COUNTER_BIND_DURATION, 2.2);
assert.equal(A.ANCHOR_COUNTER_COOLDOWN, 0.45);
assert.equal(typeof A.performAnchorGrazeCounter, "function");

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14741 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(350);

  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const mod = await import("/src/content/anchor.js");
    const adef = mod.anchor, doCounter = mod.performAnchorGrazeCounter;
    const { createEnemy } = await import("/src/enemies.js");
    const { droneStore } = await import("/src/companion.js");
    droneStore.equip("none");
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    g.selectWeapon("anchor");
    g.startRun(true);
    g.enemies = []; g.bullets = []; g.pillars = [];
    const p = g.player;
    p.invuln = 1e9; p.x = g.arenaW * 0.45; p.y = g.arenaH * 0.5; p.aimAngle = 0;
    adef.update(g, 0);
    const mk = (x, y) => { const e = createEnemy("rusher", x, y, 1, {}); e.hp = e.maxHp = 500; e.speed = 0; return e; };
    const front = mk(p.x + 130, p.y), behind = mk(p.x - 120, p.y), side = mk(p.x, p.y - 110), far = mk(p.x + 330, p.y);
    g.enemies = [front, behind, side, far];
    // 真实冲刺擦弹触发 dodge 事件
    g.bullets = [{ x: p.x + 42, y: p.y, vx: 0, vy: 0, r: 8, dmg: 4, color: "#c084fc", friendly: false, life: 99, angle: 0 }];
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", bubbles: true }));
    let tries = 0;
    while (!g.lastAnchorCounter && tries++ < 30) await sleep(16);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space", bubbles: true }));
    const first = g.lastAnchorCounter ? { ...g.lastAnchorCounter } : null;
    const st = p.anchorState;
    const chain0 = st.grazeChain ? { id: st.grazeChain.id, timer: +st.grazeChain.timer.toFixed(2), count: st.grazeChain.enemies.length, hits: st.grazeChain.hits, radius: st.grazeChain.radius } : null;
    const flags = {
      front: { chained: !!front.anchorChained, id: front.anchorChainId, timer: front.anchorChainTimer, hp: front.hp, chill: front.chillTimer > 0 },
      behind: { chained: !!behind.anchorChained, id: behind.anchorChainId, hp: behind.hp, chill: behind.chillTimer > 0 },
      side: { chained: !!side.anchorChained, id: side.anchorChainId, hp: side.hp, chill: side.chillTimer > 0 },
      far: { chained: !!far.anchorChained, hp: far.hp },
    };
    // 冷却中再次 dodge 不应重复触发
    const countBefore = st.counterLog.length;
    g.events.emit("dodge", { player: p });
    const cooldown = { deltaLog: st.counterLog.length - countBefore, last: st.counterLast ? { ...st.counterLast } : null };
    const distBefore = Math.hypot(front.x - behind.x, front.y - behind.y);
    g._render();
    await sleep(350);
    const distAfter = Math.hypot(front.x - behind.x, front.y - behind.y);
    const pulls = st.grazeChain?.pulls || 0;
    // 2.2 秒后解除
    let guard = 0;
    while (st.grazeChain && guard++ < 300) adef.update(g, 1 / 60);
    const cleared = { chain: st.grazeChain, frontChained: !!front.anchorChained, behindChained: !!behind.anchorChained, sideChained: !!side.anchorChained, guard };
    // 换太刀后 dodge 不再触发锚反击
    g.selectWeapon("katana");
    st.counterCd = 0;
    const nBefore = st.counterLog.length;
    g.events.emit("dodge", { player: p });
    const otherWeaponDelta = st.counterLog.length - nBefore;
    // 直接调用（force）验证打不死的 Boss 只受伤不被缠
    g.selectWeapon("anchor"); adef.update(g, 0); p.anchorState.counterCd = 0;
    const bossDummy = createEnemy("rusher", p.x + 100, p.y, 1, {}); bossDummy.hp = bossDummy.maxHp = 5000; bossDummy.speed = 0; bossDummy.isBoss = true;
    const normal = createEnemy("rusher", p.x - 100, p.y, 1, {}); normal.hp = normal.maxHp = 5000; normal.speed = 0; g.enemies = [bossDummy, normal]; g.bullets = [];
    const rec2 = doCounter(g);
    const bossResult = { ok: rec2.ok, count: rec2.count, chained: rec2.chained, bossHp: bossDummy.hp, normalHp: normal.hp, bossChained: !!bossDummy.anchorChained, normalChained: !!normal.anchorChained };
    return { first, chain0, flags, cooldown, distBefore, distAfter, pulls, cleared, otherWeaponDelta, bossResult, counterCount: st.counterCount };
  });
  assert.equal(r.first?.ok, true, "擦弹未触发霜鲸锚反击");
  assert.equal(r.first?.type, "graze_counter");
  assert.equal(r.first?.count, 3, `360° 横扫命中数应为 3（不含远处 330px）：${JSON.stringify(r.first)}`);
  assert.equal(r.first?.chained, 3, "三个扫中敌人应全部缠成一串");
  assert.equal(r.first?.radius, 185);
  assert.equal(r.first?.damage, 36);
  assert.equal(r.chain0?.count, 3);
  assert.ok(r.chain0?.timer > 0 && r.chain0?.hits === 3);
  for (const k of ["front", "behind", "side"]) {
    assert.equal(r.flags[k].chained, true, `${k} 敌人未被缠住`);
    assert.equal(r.flags[k].id, r.first.chainId, `${k} 敌人不在同一串链条里`);
    assert.equal(r.flags[k].hp, 500 - 36, `${k} 敌人未受 36 伤害：${r.flags[k].hp}`);
    assert.equal(r.flags[k].chill, true, `${k} 敌人未冰缓`);
  }
  assert.equal(r.flags.far.chained, false, "圈外敌人不应被缠住");
  assert.equal(r.flags.far.hp, 500, "圈外敌人不应受伤");
  assert.equal(r.cooldown.deltaLog, 0, "反击冷却中不应重复触发");
  assert.equal(r.cooldown.last?.reason, "cooldown");
  assert.ok(r.distBefore > 150 && r.distAfter < r.distBefore - 20, `缠成一串没有把敌人拉近：${r.distBefore}→${r.distAfter}`);
  assert.ok(r.pulls > 0, "未记录链条牵引次数");
  assert.equal(r.cleared.chain, null, "2.2 秒后链条未解除");
  assert.deepEqual([r.cleared.frontChained, r.cleared.behindChained, r.cleared.sideChained], [false, false, false], "链条解除后敌人缠绕标记未清理");
  assert.equal(r.otherWeaponDelta, 0, "其他兵器擦弹不应触发霜鲸锚反击");
  assert.equal(r.bossResult.ok, true);
  assert.equal(r.bossResult.count, 2);
  assert.equal(r.bossResult.chained, 1, "Boss 不应被缠成一串，只伤不缠");
  assert.ok(r.bossResult.bossHp < 5000 && r.bossResult.normalHp < 5000, "直接反击未对敌人造成伤害");
  assert.equal(r.bossResult.bossChained, false);
  assert.equal(r.bossResult.normalChained, true);
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    first: r.first,
    chain: r.chain0,
    flags: r.flags,
    cooldown: r.cooldown,
    pull: { before: +r.distBefore.toFixed(1), after: +r.distAfter.toFixed(1), pulls: r.pulls },
    cleared: { chain: r.cleared.chain, allUnbound: !r.cleared.frontChained && !r.cleared.behindChained && !r.cleared.sideChained },
    otherWeaponDelta: r.otherWeaponDelta,
    boss: r.bossResult,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0114 霜鲸锚擦弹反击检查通过");
} finally {
  await browser?.close();
  server.kill();
}
