// 霜鲸锚右键：抛锚牵引。轻的敌人平滑拽到面前，重的和墙柱把自己拽过去；锚收回来才能再抛，抛得越远收得越慢；钩住出手的敌人算看破；按住不放下锚
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-anchor-throw.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.evaluate(() => window.__STARBLADE__.selectWeapon("anchor")); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.streetEvents.update = () => {}; const lord = g.enemies.find(e => e.isLord && e.key);
    const mouse = (type, button) => g.canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, button, clientX: g.viewW - 20, clientY: g.viewH / 2 })), tick = (n = 1) => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } };
    const foe = (x, y = 1720, more = {}) => Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 99, speed: 0, armor: false }, more);
    const fresh = (...foes) => { mouse("mouseup", 2); mouse("mouseup", 0); g.keys.clear(); g.barrels = []; g.enemies = foes; g.bullets.length = 0; g.slowMoTimer = 0; g.timeScale = 1; g._clearInputs(); Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, invuln: 0, slashCd: 0, slashSwingTimer: 0, comboStep: 0, comboReset: 0, dashTimer: 0, lowSliding: false, hp: p.maxHp, stamina: 2, glide: null }); if (p.anchorState) Object.assign(p.anchorState, { hookCd: 0, plantCd: 0, plant: null, swing: null, tap: false, rmbHold: 0, rmbHoldConsumed: false, hook: null }); g.camX = p.x; g.camY = p.y; tick(1); };
    const press = () => { mouse("mousedown", 2); mouse("mouseup", 2); tick(1); }, at = () => p.anchorState, away = e => Math.round(Math.hypot(e.x - p.x, e.y - p.y));

    // 轻的：平滑拽到面前（路上每一帧都不会跳很远），自己不动，晕一下
    const light = foe(1060); fresh(light); press(); const path = [light.x]; for (let i = 0; i < 14; i++) { tick(1); path.push(light.x); } out.light = [away(light), Math.round(p.x), light.stunTimer > 0]; out.jump = Math.round(Math.max(...path.slice(1).map((x, i) => Math.abs(x - path[i])))); out.order = path.every((x, i) => !i || x <= path[i - 1] + 0.01);
    // 接左键直接是第三下
    const heavy = [], off = g.events.on("slash", d => heavy.push(d.attack.isHeavy)); g.buffers.slash = 0.14; tick(2); out.chain = heavy; off?.();
    // 重的：对方不动，自己过去，路上无敌
    const big = foe(1060, 1720, { elite: true }); fresh(big); press(); out.shield = p.invuln > 0.15; tick(14); out.heavy = [away(big) < 80, Math.round(big.x)]; Object.assign(lord, { x: 1060, y: 1720, alert: true, state: "idle", stateTimer: 5, staggerTimer: 0, hp: lord.maxHp, stunTimer: 0 }); fresh(lord); g.duelIntro.hide(); const lx = lord.x; press(); tick(14); out.lord = [Math.abs(lord.x - lx) < 40, away(lord) < lord.r + 80, lord.stunTimer <= 0]; g.duelIntro.hide();
    // 抛得越远收得越慢；没收回来不能再抛
    const wait = x => { fresh(foe(x)); press(); return +at().hookMax.toFixed(2); }; out.back = [wait(840), wait(930), wait(1040)]; const cd = at().hookCd, near = foe(900); g.enemies = [near]; tick(12); press(); out.busy = [Math.round(near.x), at().hookCd < cd]; tick(90); press(); tick(14); out.again = near.x < 850;
    // 空抛也要收
    fresh(); g.pillars = []; press(); tick(1); out.miss = [at().hookCd > 0.85 || !!p.glide, at().hook?.type];
    // 钩住出手的敌人：看破。首领破防；锚链扫掉路上的子弹，金色重弹算看破
    const striker = foe(1000, 1720, { state: "windup", stateTimer: 5 }); fresh(striker); let parries = g.stats.parries; press(); tick(14); out.counter = [g.stats.parries - parries, striker.stunTimer > 1, away(striker) < 80]; Object.assign(lord, { x: 1000, y: 1720, state: "windup", move: "charge", stateTimer: 5, staggerTimer: 0, hp: lord.maxHp }); fresh(lord); g.duelIntro.hide(); lord.state = "windup"; press(); out.lordBreak = lord.staggerTimer > 2; g.duelIntro.hide(); tick(14);
    fresh(foe(1040)); parries = g.stats.parries; g.spawnBullet(900, 1725, 0, 0, 10, "#f00", 7); g.spawnBullet(900, 1860, 0, 0, 10, "#f00", 7); press(); out.bullets = [g.bullets.filter(b => !b.friendly).length, g.stats.parries - parries]; fresh(foe(1040)); g.spawnBullet(900, 1725, 0, 0, 10, "#fc0", 7); g.bullets[0].gold = true; press(); out.gold = g.stats.parries - parries; tick(14);
    // 按住：准星上没人就原地下锚；键盘的 E 也一样。先钩了人，等锚收回来再下
    fresh(); mouse("mousedown", 2); tick(24); out.early = !!at().plant; tick(10); out.plant = [!!at().plant, Math.round(at().plant.x)]; g._syncHud(); const el = document.getElementById("weapon-state"), label = () => (el.classList.contains("on") ? document.getElementById("weapon-state-label").textContent : ""); out.hud = [label()]; fresh(); g.keys.add("KeyE"); g.buffers.parry = 0.15; tick(34); out.key = !!at().plant; g.keys.clear();
    fresh(foe(1000)); mouse("mousedown", 2); tick(30); out.hooked = [at().hook === null || at().hook.type === "enemy", !!at().plant]; tick(40); out.then = !!at().plant; mouse("mouseup", 2);
    // 状态条：收锚
    fresh(foe(1000)); press(); g._syncHud(); out.hud.push(label()); tick(100); g._syncHud(); out.hud.push(label()); out.name = g.weapon.rightName; fresh(); return out;
  });
  console.log(JSON.stringify(r));
  assert.ok(r.light[0] < 80 && r.light[1] === 760 && r.light[2], `轻的 ${r.light}`); assert.ok(r.jump < 60 && r.order, `一帧跳了 ${r.jump}`); assert.deepEqual(r.chain, [true]);
  assert.ok(r.shield); assert.deepEqual(r.heavy, [true, 1060]); assert.deepEqual(r.lord, [true, true, true]); assert.ok(r.back[0] < r.back[1] && r.back[1] < r.back[2] && r.back[0] < 0.6 && r.back[2] > 0.75, `收锚 ${r.back}`);
  assert.equal(r.busy[0], 900); assert.ok(r.busy[1] && r.again); assert.ok(r.miss[0], "抛空了收得太快"); assert.deepEqual(r.counter, [1, true, true]); assert.ok(r.lordBreak); assert.deepEqual(r.bullets, [1, 0]); assert.equal(r.gold, 1);
  assert.equal(r.early, false); assert.deepEqual(r.plant, [true, 760]); assert.ok(r.key); assert.deepEqual(r.hooked, [true, false]); assert.ok(r.then); assert.deepEqual(r.hud, ["下锚", "收锚", ""]); assert.equal(r.name, "抛锚");
  if (shots) for (const [name, x, elite, frames] of [["拽过来", 1060, false, 3], ["快到了", 1060, false, 7], ["把自己拽过去", 1060, true, 5]]) {
    await page.evaluate(async ([x, elite, frames]) => { const g = window.__STARBLADE__, p = g.player, { createEnemy } = await import("/src/enemies.js"); g._clearInputs(); Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, glide: null, hitFlash: 0 }); Object.assign(p.anchorState, { hookCd: 0, plant: null, hook: null }); g.enemies = [Object.assign(createEnemy("rusher", x, 1715, 60), { alert: true, state: "idle", stateTimer: 99, speed: 0, elite })]; for (let i = 0; i < 20; i++) { g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); g._render(); } g.buffers.parry = 0.15; for (let i = 0; i < frames; i++) { g.hitstop = 0; g._stepPlaying(1 / 60); g._render(); } g._syncHud(); }, [x, elite, frames]);
    await page.screenshot({ path: `${shots}/抛锚-${name}.png` });
  }
  assert.deepEqual(errors, []);
  console.log("ok 霜鲸锚抛锚：轻的平滑拽过来、重的把自己拽过去，抛得越远收得越慢，钩住出手的敌人算看破，按住不放下锚");
} finally { await browser.close(); server.close(); }
