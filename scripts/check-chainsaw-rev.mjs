// 链锯右键：轰油门震开眼前的人，按住锯得更狠、费油、积热；四秒烧满熄火两秒只能钝击；松手散热；轰到出手的敌人算看破；没油也能拉绳打火
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-chainsaw-rev.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.evaluate(() => window.__STARBLADE__.selectWeapon("chainsaw")); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { getChainsawState } = await import("/src/content/chainsaw.js"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.streetEvents.update = () => {}; const lord = g.enemies.find(e => e.isLord && e.key), st = () => getChainsawState(p);
    const mouse = (type, button) => g.canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, button, clientX: g.viewW - 20, clientY: g.viewH / 2 })), tick = (n = 1) => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } };
    const foe = (x, y = 1720, more = {}) => Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 99, speed: 0, armor: false }, more);
    const fresh = (...foes) => { mouse("mouseup", 2); mouse("mouseup", 0); g.keys.clear(); g.barrels = []; g.enemies = foes; g.bullets.length = 0; g.slowMoTimer = 0; g.timeScale = 1; g._clearInputs(); Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, invuln: 0, dashTimer: 0, lowSliding: false, hp: p.maxHp, stamina: 2, sawRev: null, critChance: 0, riposte: 0 }); Object.assign(st(), { fuel: st().maxFuel, outOfFuel: false, grindTime: 0, bluntCd: 0, sawing: false, boomerang: null }); g.camX = p.x; g.camY = p.y; tick(1); };
    const press = () => { mouse("mousedown", 2); mouse("mouseup", 2); tick(1); }, hold = n => { mouse("mousedown", 2); tick(n); };
    const frames = (until, max = 600) => { let n = 0; while (!until() && n++ < max) tick(1); return n; };

    // 轰一下：近的震开，远的和背后的不碰
    const near = foe(840), far = foe(960), behind = foe(650), hp = [near, far, behind].map(e => e.hp); fresh(near, far, behind); press(); out.hits = [near, far, behind].map((e, i) => hp[i] - e.hp); out.stun = near.stunTimer > 0.2;
    // 按住四秒烧满熄火；熄火两秒内左键是钝击，油还在，过后又能锯
    fresh(); hold(1); out.full = +(frames(() => p.sawRev.stall > 0) / 60).toFixed(1); mouse("mouseup", 2); const fuel = st().fuel; const post = foe(840); post.hp = post.maxHp = 9999; g.enemies = [post]; const ticks = st().totalTicks, blunt = st().bluntHits; mouse("mousedown", 0); g.lmbDown = true; tick(70); out.stalled = [st().totalTicks - ticks, st().bluntHits > blunt, st().fuel >= fuel && fuel > 20, st().outOfFuel, p.chainsawBlunt]; post.x = 840; out.wait = +((70 + frames(() => !(p.sawRev.stall > 0))) / 60).toFixed(1); post.x = 830; post.y = 1720; tick(12); out.back = [st().totalTicks > ticks, p.sawRev.heat === 0, !p.chainsawBlunt]; mouse("mouseup", 0); g.lmbDown = false;
    // 提前松手散热，不熄火；连着点也会熄火
    fresh(); hold(120); mouse("mouseup", 2); const hot = p.sawRev.heat; tick(60); out.cool = [+hot.toFixed(2), +p.sawRev.heat.toFixed(2)]; tick(120); out.cold = p.sawRev.heat; fresh(); let taps = 0; while (!(p.sawRev?.stall > 0) && taps++ < 30) { press(); tick(29); } out.taps = taps;
    // 按住的时候锯得更疼，多烧油
    const saw = rev => { const e = foe(830); e.hp = e.maxHp = 99999; e.knockImmune = true; fresh(e); if (rev) { hold(1); e.hp = 99999; p.spirit.edge = -Infinity; /* 行者右键以后那一秒另有加成，不算在里面 */ } mouse("mousedown", 0); g.lmbDown = true; const from = st().fuel; tick(60); mouse("mouseup", 0); g.lmbDown = false; mouse("mouseup", 2); return [99999 - e.hp, +(from - st().fuel).toFixed(1)]; }; saw(false); /* 第一次拔锯有初拔加成，先锯一次再比 */ const plain = saw(false), strong = saw(true); out.saw = [+(strong[0] / plain[0]).toFixed(2), +(strong[1] - plain[1]).toFixed(0)];
    // 看破：小怪晕住、首领破防、补油；金弹算，普通子弹只是打掉
    const striker = foe(850, 1720, { state: "windup", stateTimer: 5 }); fresh(striker); st().fuel = 40; let parries = g.stats.parries; press(); out.counter = [g.stats.parries - parries, striker.stunTimer > 1.2, st().fuel > 45]; Object.assign(lord, { x: 850, y: 1720, alert: true, state: "windup", move: "charge", stateTimer: 5, staggerTimer: 0, hp: lord.maxHp }); fresh(lord); g.duelIntro.hide(); lord.state = "windup"; press(); out.lord = lord.staggerTimer > 2; g.duelIntro.hide();
    fresh(); parries = g.stats.parries; g.spawnBullet(820, 1720, 0, 0, 10, "#f00", 7); g.spawnBullet(1200, 1720, 0, 0, 10, "#f00", 7); press(); out.bullets = [g.bullets.filter(b => !b.friendly).length, g.stats.parries - parries]; fresh(); g.spawnBullet(820, 1720, 0, 0, 10, "#fc0", 7); g.bullets[0].gold = true; press(); out.gold = g.stats.parries - parries;
    // 没油也能拉绳打火，看破了重新点着
    const last = foe(850, 1720, { state: "windup", stateTimer: 5 }); fresh(last); Object.assign(st(), { fuel: 0, outOfFuel: true }); tick(1); press(); out.dry = [st().fuel >= 20, st().outOfFuel]; fresh(); Object.assign(st(), { fuel: 0, outOfFuel: true }); tick(1); hold(30); out.dryHold = [p.sawRev.on, st().fuel]; mouse("mouseup", 2);
    // 键盘 E 也能按住；失焦就松开；冲刺不打断
    fresh(); g.keys.add("KeyE"); g.buffers.parry = 0.15; tick(20); out.key = p.sawRev.on; g.keys.clear(); fresh(); hold(10); window.dispatchEvent(new Event("blur")); if (g.mode === "paused") g.togglePause(); tick(2); out.blur = p.sawRev.on;
    // 状态条
    fresh(); g._syncHud(); const el = document.getElementById("weapon-state"), label = () => (el.classList.contains("on") ? document.getElementById("weapon-state-label").textContent : ""); out.hud = [label()]; hold(20); g._syncHud(); out.hud.push(label()); tick(260); g._syncHud(); out.hud.push(label()); out.name = g.weapon.rightName; fresh(); return out;
  });
  console.log(JSON.stringify(r));
  assert.ok(r.hits[0] > 0 && r.hits[1] === 0 && r.hits[2] === 0 && r.stun, `震到 ${r.hits}`); assert.ok(Math.abs(r.full - 4) < 0.15, `烧满 ${r.full} 秒`); assert.deepEqual(r.stalled, [0, true, true, false, true]); assert.ok(Math.abs(r.wait - 2) < 0.15, `熄火 ${r.wait} 秒`); assert.deepEqual(r.back, [true, true, true]);
  assert.ok(r.cool[0] > 0.5 && r.cool[1] < r.cool[0] - 0.2 && r.cold === 0, `散热 ${r.cool}`); assert.ok(r.taps >= 4 && r.taps <= 10, `连点 ${r.taps} 下熄火`); assert.ok(r.saw[0] > 1.25 && r.saw[0] < 1.45 && r.saw[1] >= 10, `按住 ${r.saw}`);
  assert.deepEqual(r.counter, [1, true, true]); assert.ok(r.lord); assert.deepEqual(r.bullets, [1, 0]); assert.equal(r.gold, 1); assert.deepEqual(r.dry, [true, false]); assert.deepEqual(r.dryHold, [false, 0]); assert.ok(r.key); assert.equal(r.blur, false); assert.deepEqual(r.hud, ["", "引擎", "熄火"]); assert.equal(r.name, "轰油门");
  if (shots) for (const [name, frames, left] of [["轰一下", 4, false], ["按住锯", 150, true], ["熄火", 262, true]]) {
    await page.evaluate(async ([frames, left]) => { const g = window.__STARBLADE__, p = g.player, { createEnemy } = await import("/src/enemies.js"); g._clearInputs(); Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, sawRev: null, hitFlash: 0 }); Object.assign(p.chainsawState, { fuel: 100, outOfFuel: false }); g.enemies = [Object.assign(createEnemy("rusher", 840, 1715, 60), { alert: true, state: "idle", stateTimer: 99, speed: 0, hp: 99999, maxHp: 99999, knockImmune: true })]; for (let i = 0; i < 20; i++) { g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); g._render(); } g.buffers.parry = 0.15; g.rmbDown = true; g.lmbDown = left; for (let i = 0; i < frames; i++) { g.hitstop = 0; p.chainsawState.fuel = 100; g._stepPlaying(1 / 60); if (i > frames - 30) g._render(); } g._syncHud(); }, [frames, left]);
    await page.screenshot({ path: `${shots}/过载-${name}.png` });
  }
  assert.deepEqual(errors, []);
  console.log("ok 链锯过载：轰油门震开眼前的人，按住锯得更狠，四秒烧满熄火两秒，松手散热，轰到出手的敌人算看破，没油也能拉绳打火");
} finally { await browser.close(); server.close(); }
