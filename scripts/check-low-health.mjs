// 残血的感觉：心跳越来越快越响、喘气、装甲裂开；治好就停；不打架一会儿就安静；走路和出手不变慢；关了闪光不冒火星
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-low-health.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(80000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { cracks, weariness } = await import("/src/low-health.js"), { droneStore } = await import("/src/companion.js"); droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.streetEvents.update = () => {};
    const beats = []; const play = g.audio.playHeartbeat.bind(g.audio); g.audio.playHeartbeat = o => { if (o.source === "lowHealth") beats.push(o.gain); return play(o); }; let sparks = 0; const spawn = g.vfx.spawnSparks.bind(g.vfx); g.vfx.spawnSparks = (x, y, n, color, ...m) => { if (color === "#ffb36b") sparks++; return spawn(x, y, n, color, ...m); };
    const foe = () => Object.assign(createEnemy("rusher", 1050, 1720, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, hp: 1e6, maxHp: 1e6, knockImmune: true });
    const live = (hp, seconds, fight = true) => { g.enemies = fight ? [foe()] : []; g.keys.clear(); Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, invuln: 99, hp: p.maxHp * hp }); g.lowHealth.rest(); beats.length = 0; sparks = 0; for (let i = 0; i < seconds * 60; i++) { p.hp = p.maxHp * hp; g.hitstop = 0; g._stepPlaying(1 / 60); } return [beats.length, sparks, cracks(p), +weariness(p).toFixed(2)]; };
    out.full = live(1, 5); out.half = live(0.5, 5); out.low = live(0.28, 6); const quiet = beats[0]; out.dying = live(0.03, 6); out.louder = beats[0] > quiet;
    p.hp = p.maxHp * 0.6; beats.length = 0; for (let i = 0; i < 180; i++) g._stepPlaying(1 / 60); out.healed = [beats.length, cracks(p)];
    live(0.2, 14, false); const early = beats.length; for (let i = 0; i < 300; i++) { p.hp = p.maxHp * 0.2; g._stepPlaying(1 / 60); } out.calm = [early > 5, beats.length === early];
    const run = hp => { live(hp, 0.1, false); p.x = 700; g.keys.add("KeyD"); const x = p.x; for (let i = 0; i < 60; i++) { p.hp = p.maxHp * hp; g.hitstop = 0; g._stepPlaying(1 / 60); } g.keys.clear(); return Math.round(p.x - x); }; out.run = [run(1), run(0.05)]; const swing = hp => { live(hp, 0.1); p.slashCd = 0; p.comboStep = 0; p.comboReset = 0; g._trySlash(); return p.slashCd; }; swing(1); out.swing = swing(1) === swing(0.05);
    g.vfx.soft = true; out.soft = live(0.1, 4); g.vfx.soft = false; live(0.1, 0.2); w.down = 5; beats.length = 0; g.lowHealth.beat = 0; for (let i = 0; i < 30; i++) g.lowHealth._step(1 / 60); out.down = beats.length; w.down = 0; return out;
  });
  assert.deepEqual(r.full, [0, 0, 0, 0]); assert.deepEqual(r.half, [0, 0, 1, 0]); assert.ok(r.low[0] >= 5 && r.low[0] <= 7 && r.low[2] === 2, `残血 ${r.low}`); assert.ok(r.dying[0] >= 8 && r.dying[2] === 3 && r.dying[1] > r.low[1], `快倒 ${r.dying}`); assert.ok(r.louder); assert.deepEqual(r.healed, [0, 0]); assert.deepEqual(r.calm, [true, true]); assert.equal(r.run[0], r.run[1], "残血走得慢了"); assert.ok(r.swing, "残血出手慢了"); assert.equal(r.soft[1], 0); assert.ok(r.soft[0] > 0); assert.equal(r.down, 0);
  if (shots) for (const [name, hp] of [["满血", 1], ["半血", 0.5], ["残血", 0.25], ["快倒", 0.05]]) { await page.evaluate(hp => { const g = window.__STARBLADE__, p = g.player; g.enemies = []; Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, invuln: 0, hitFlash: 0 }); for (let i = 0; i < 50; i++) { p.hp = p.maxHp * hp; g.mouseX = g.viewW - 100; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } g._syncHud(); g._render(); }, hp); await page.screenshot({ path: `${shots}/残血-${name}.png`, clip: { x: 440, y: 230, width: 400, height: 260 } }); }
  assert.deepEqual(errors, []);
  console.log("ok 残血：心跳越来越快、装甲裂开、治好就停，走路和出手一点不慢");
} finally { await browser.close(); server.close(); }
