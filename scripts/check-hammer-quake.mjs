// 战锤右键：按住蓄力，松手震地。三级越蓄越开；冷却六秒，打完一套左键提前好；砸完有硬直，左键接重砸；震到出手的敌人算看破
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-hammer-quake.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.evaluate(() => window.__STARBLADE__.selectWeapon("hammer")); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { quakeState, QUAKE } = await import("/src/content/hammer-quake.js"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.streetEvents.update = () => {}; const lord = g.enemies.find(e => e.isLord && e.key);
    const mouse = (type, button) => g.canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, button, clientX: g.viewW - 20, clientY: g.viewH / 2 })), tick = (n = 1) => { for (let i = 0; i < n; i++) { g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } };
    const foe = (x, y = 1720, more = {}) => Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 99, speed: 0 }, more);
    const fresh = (...foes) => { mouse("mouseup", 2); mouse("mouseup", 0); g.keys.clear(); g.barrels = []; g.enemies = foes; g.bullets.length = 0; g.hitstop = 0; g.slowMoTimer = 0; g.timeScale = 1; g._clearInputs(); Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, invuln: 0, slashCd: 0, slashSwingTimer: 0, comboStep: 0, comboReset: 0, dashTimer: 0, lowSliding: false, hp: p.maxHp, stamina: 2, quake: null }); if (p.hammerState) p.hammerState.aftershocks = []; /* 上一项的余震别带过来 */ g.camX = p.x; g.camY = p.y; tick(1); return quakeState(p); };
    const hold = n => { mouse("mousedown", 2); tick(n); }, lift = () => { mouse("mouseup", 2); g.hitstop = 0; let n = 0; do tick(1); while (p.quake.drop > 0 && n++ < 20); }; // 等锤子落地
    // 三级：范围和伤害都往上走
    out.levels = [2, 36, 72].map(n => { const near = foe(840), mid = foe(760 - 125), far = foe(760 + 110, 1720 + 110) /* 离 156。三个不排在一条线上，不然近的被震飞会撞到后面的 */, hp = [near, mid, far].map(e => e.hp), s = fresh(near, mid, far); hold(n); const at = s.level; lift(); return [at, ...[near, mid, far].map((e, i) => hp[i] - e.hp), near.stunTimer > 0.2]; });
    // 冷却六秒；期间按没反应；打完一套左键（重砸打中）快 1.5 秒
    let s = fresh(foe(840)); hold(6); lift(); out.cool = +(s.readyAt - g.time).toFixed(1); tick(60); mouse("mousedown", 2); tick(3); out.denied = s.charging; mouse("mouseup", 2); const before = s.readyAt; let n = 0; g.enemies = [foe(840)]; while (s.readyAt === before && n++ < 240) { g.enemies[0].x = p.x + 80; g.enemies[0].y = p.y; g.lmbDown = true; tick(); } g.lmbDown = false; out.combo = +(before - s.readyAt).toFixed(2);
    // 收招硬直：半秒里走不动、出不了刀；之后左键直接是重砸
    s = fresh(foe(840)); hold(6); lift(); g.keys.add("KeyD"); g.buffers.slash = 0.14; const x = p.x; g.hitstop = 0; tick(12); out.recover = [s.recover > 0, Math.abs(p.vx) < 120, p.x - x < 30]; g.keys.clear(); tick(24); const heavy = []; const off = g.events.on("slash", d => heavy.push(d.attack.isHeavy)); g.buffers.slash = 0.14; tick(2); out.chain = heavy; off?.();
    // 蓄力时走得慢、不能出刀；冲刺不丢力道
    s = fresh(); g.keys.add("KeyD"); tick(30); const walk = p.vx; hold(40); out.slow = +(p.vx / walk).toFixed(2); g.buffers.slash = 0.14; tick(3); out.noSlash = p.slashSwingTimer > 0; const level = s.level; g.buffers.dash = 0.14; tick(4); out.dash = [p.dashTimer > 0, s.charging, s.level === level]; g.keys.clear(); lift(); tick(20);
    // 震到正在出手的敌人：看破。小怪晕住、首领破防，弹反次数照记
    const striker = foe(850, 1720, { state: "windup", stateTimer: 5 }); s = fresh(striker); const parries = g.stats.parries; hold(4); lift(); out.counter = [g.stats.parries - parries, striker.stunTimer > 1.2]; Object.assign(lord, { x: 860, y: 1720, alert: true, state: "windup", move: "charge", stateTimer: 5, staggerTimer: 0, hp: lord.maxHp }); fresh(lord); hold(4); g.duelIntro.hide(); lord.state = "windup"; lift(); out.lord = lord.staggerTimer > 2; g.duelIntro.hide();
    // 子弹震落；金弹算看破，还会震掉对方的兵器
    s = fresh(); g.spawnBullet(820, 1720, 0, 0, 10, "#f00", 7); g.spawnBullet(1200, 1720, 0, 0, 10, "#f00", 7); hold(3); lift(); out.bullets = g.bullets.filter(b => !b.friendly).length;
    // 满级蓄着不动不会自己放；切到别的界面（失焦）就散掉
    s = fresh(); hold(150); out.keep = s.charging; window.dispatchEvent(new Event("blur")); if (g.mode === "paused") g.togglePause(); tick(2); out.blur = [s.charging, g.rmbDown];
    // 状态条
    fresh(); g._syncHud(); const el = document.getElementById("weapon-state"), label = () => (el.classList.contains("on") ? document.getElementById("weapon-state-label").textContent : ""); out.hud = [label()]; hold(70); g._syncHud(); out.hud.push(label()); lift(); tick(30); g._syncHud(); out.hud.push(label()); fresh(); out.config = QUAKE.cooldown; return out;
  });
  const [a, b, c] = r.levels; assert.deepEqual([a[0], b[0], c[0]], [0, 1, 2]); assert.ok(a[1] > 0 && a[2] === 0 && a[3] === 0 && b[2] > 0 && b[3] === 0 && c[3] > 0, `范围 ${JSON.stringify(r.levels)}`); assert.ok(a[1] < b[1] && b[1] < c[1] && a[4], "越蓄越疼");
  assert.ok(Math.abs(r.cool - 6) < 0.1 && !r.denied, `冷却 ${r.cool}`); assert.ok(Math.abs(r.combo - 1.5) < 0.05, `打完一套快了 ${r.combo} 秒`); assert.deepEqual(r.recover, [true, true, true]); assert.deepEqual(r.chain, [true], "震完左键没有接重砸");
  assert.ok(r.slow > 0.35 && r.slow < 0.55 && !r.noSlash, `蓄力走路 ${r.slow}`); assert.deepEqual(r.dash, [true, true, true]); assert.deepEqual(r.counter, [1, true]); assert.ok(r.lord, "首领没有破防"); assert.equal(r.bullets, 1); assert.ok(r.keep); assert.deepEqual(r.blur, [false, false]); assert.deepEqual(r.hud, ["", "震地 3", "震地"]);
  if (shots) {
    await page.evaluate(async () => { const g = window.__STARBLADE__, p = g.player, { createEnemy } = await import("/src/enemies.js"); g.enemies = [[850, 1700], [690, 1760], [900, 1770]].map(([x, y]) => Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 99, speed: 0 })); p.quake = null; g.rmbDown = false; g.buffers.parry = 0.15; g.rmbDown = true; for (let i = 0; i < 66; i++) { g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; p.x = 760; p.y = 1720; g._stepPlaying(1 / 60); } g._syncHud(); g._render(); });
    await page.waitForTimeout(400); await page.screenshot({ path: `${shots}/震地-蓄满.png` }); await page.evaluate(() => { const g = window.__STARBLADE__; g.rmbDown = false; for (let i = 0; i < 12; i++) { g.hitstop = 0; g._stepPlaying(1 / 60); } g._syncHud(); g._render(); }); await page.screenshot({ path: `${shots}/震地-砸下.png` });
  }
  assert.deepEqual(errors, []);
  console.log("ok 战锤震地：三级越蓄越开，冷却六秒、打完一套快一秒半，有收招硬直、左键接重砸，震到出手的敌人算看破");
} finally { await browser.close(); server.close(); }
