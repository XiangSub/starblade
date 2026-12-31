// 重镰勾魂、星矛架枪、回旋刃召回、重拳出拳：各自的限制、看破、接左键、教学和状态条。四把各开一页同时跑
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-right-clicks.mjs   ONLY=scythe,lance 只跑几把   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS, only = process.env.ONLY?.split(",");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];

const enter = async weapon => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(`${weapon} ${e.message}`)); page.setDefaultTimeout(80000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.evaluate(id => window.__STARBLADE__.selectWeapon(id), weapon); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, { createEnemy } = await import("/src/enemies.js"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.streetEvents.update = () => {}; const el = document.getElementById("weapon-state");
    const T = window.T = {
      lord: g.enemies.find(e => e.isLord && e.key),
      mouse: (type, button) => g.canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, button, clientX: g.viewW - 20, clientY: g.viewH / 2 })),
      tick: (n = 1) => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } },
      foe: (x, y = 1720, more = {}) => Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 99, speed: 0, armor: false }, more),
      fresh: (...foes) => { T.mouse("mouseup", 2); T.mouse("mouseup", 0); g.keys.clear(); g.barrels = []; g.enemies = foes; g._clearBullets(); g.slowMoTimer = 0; g.timeScale = 1; g._clearInputs(); Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, invuln: 0, slashCd: 0, slashSwingTimer: 0, comboStep: 0, comboReset: 0, dashTimer: 0, lowSliding: false, hp: p.maxHp, stamina: 2, glide: null, soulHook: null, brace: null, critChance: 0, riposte: 0 }); if (p.lanceThrow) p.lanceThrow.state = "held"; if (p.gauntletFury) Object.assign(p.gauntletFury, { ki: 0, waves: [], decayTimer: 99 }); g.camX = p.x; g.camY = p.y; T.tick(1); },
      press: () => { T.mouse("mousedown", 2); T.mouse("mouseup", 2); T.tick(1); }, hold: n => { T.mouse("mousedown", 2); T.tick(n); },
      hp: foes => foes.map(e => e.hp), away: e => Math.round(Math.hypot(e.x - p.x, e.y - p.y)),
      hud: () => { g._syncHud(); return el.classList.contains("on") ? document.getElementById("weapon-state-label").textContent : ""; },
      // 同一招打在出手的人、出手的首领、金弹上，都要算看破
      counters: (use, x = 840) => { const out = {}, count = () => g.stats.parries; const s = T.foe(x, 1720, { state: "windup", stateTimer: 5 }); T.fresh(s); let n = count(); use(); out.foe = [count() - n, s.stunTimer > 1]; const { lord } = T; Object.assign(lord, { x: x + 15, y: 1720, alert: true, state: "windup", move: "charge", stateTimer: 5, staggerTimer: 0, stunTimer: 0, hp: lord.maxHp }); T.fresh(lord); g.duelIntro.hide(); lord.state = "windup"; lord.stateTimer = 5; use(); out.lord = lord.staggerTimer > 2; g.duelIntro.hide(); T.fresh(); g.spawnBullet(x - 20, 1720, 0, 0, 10, "#fc0", 7); g.bullets.at(-1).gold = true; n = count(); use(); out.gold = count() - n; return out; },
      heavyNext: () => { const list = [], off = g.events.on("slash", d => list.push(d.attack.isHeavy)); p.slashCd = 0; g.buffers.slash = 0.14; T.tick(2); off?.(); return list; },
    };
  });
  return page;
};
const shot = async (page, name) => { if (!shots) return; await page.evaluate(() => { const g = window.__STARBLADE__; g._syncHud(); g._render(); }); await page.screenshot({ path: `${shots}/${name}.png` }); };
const COUNTERS = { foe: [1, true], lord: true, gold: 1 };

const CHECKS = {
  async scythe(page) {
    const r = await page.evaluate(() => {
      const g = window.__STARBLADE__, p = g.player, T = window.T, out = {}, left = () => +(p.soulHook.readyAt - g.time).toFixed(1);
      // 前面一片全勾过来、不叠在一起；背后的、太远的、精英不动
      const pack = [T.foe(960, 1640), T.foe(1000), T.foe(970, 1800)], back = T.foe(600), far = T.foe(1120), big = T.foe(900, 1740, { elite: true }); T.fresh(...pack, back, far, big); const bigX = big.x; const hp = T.hp([...pack, back, far, big]); T.press(); const path = [pack[1].x]; for (let i = 0; i < 14; i++) { T.tick(1); path.push(pack[1].x); }
      out.pulled = pack.map(T.away); out.jump = Math.round(Math.max(...path.slice(1).map((x, i) => Math.abs(x - path[i])))); out.gap = Math.round(Math.min(Math.hypot(pack[0].x - pack[1].x, pack[0].y - pack[1].y), Math.hypot(pack[1].x - pack[2].x, pack[1].y - pack[2].y))); out.hurt = T.hp([...pack, back, far, big]).map((v, i) => v < hp[i]); out.big = Math.abs(big.x - bigX) < 12; out.stun = pack.every(e => e.stunTimer > 0);
      out.chain = T.heavyNext(); // 接左键直接是旋风
      T.fresh(T.foe(900)); T.press(); out.cool = left(); T.tick(60); const e = T.foe(900); g.enemies = [e]; const x = e.x; T.press(); T.tick(12); out.denied = Math.abs(e.x - x) < 3; const at = p.soulHook.readyAt; g.damageEnemy(e, 99999, false, 0, 0); out.kill = +(at - p.soulHook.readyAt).toFixed(1); out.hud = [T.hud()];
      T.fresh(); g.spawnBullet(840, 1720, 0, 0, 10, "#f00", 7); g.spawnBullet(600, 1720, 0, 0, 10, "#f00", 7); T.press(); out.bullets = g.bullets.filter(b => !b.friendly).length; T.fresh(); out.hud.push(T.hud()); out.counters = T.counters(() => { T.press(); T.tick(14); }); T.fresh(); return out;
    });
    assert.ok(r.pulled.every(d => d < 95), `勾到 ${r.pulled}`); assert.ok(r.jump < 60 && r.gap > 28, `一帧 ${r.jump}，间隔 ${r.gap}`); assert.deepEqual(r.hurt, [true, true, true, false, false, true]); assert.ok(r.big && r.stun); assert.deepEqual(r.chain, [true]); assert.ok(Math.abs(r.cool - 5) < 0.1 && r.denied, `冷却 ${r.cool}`); assert.equal(r.kill, 1); assert.equal(r.bullets, 1); assert.deepEqual(r.hud, ["勾魂", ""]); assert.deepEqual(r.counters, COUNTERS);
    await page.evaluate(() => { const T = window.T, g = window.__STARBLADE__; T.fresh(T.foe(960, 1640), T.foe(1000), T.foe(970, 1800)); for (let i = 0; i < 20; i++) { T.tick(1); g._render(); } g.buffers.parry = 0.15; for (let i = 0; i < 5; i++) { T.tick(1); g._render(); } }); await shot(page, "右键-重镰");
  },
  async lance(page) {
    const r = await page.evaluate(() => {
      const g = window.__STARBLADE__, p = g.player, T = window.T, out = {}, up = () => p.brace.up;
      // 冲上来的撞枪尖，站着的不戳，背后的不管
      const still = T.foe(860, 1700), back = T.foe(640); T.fresh(still, back); const hp = T.hp([still, back]); T.hold(30); out.still = T.hp([still, back]).map((v, i) => v === hp[i]); const runner = T.foe(960); g.enemies.push(runner); const rhp = runner.hp; let n = 0; while (runner.hp === rhp && n++ < 60) { runner.stunTimer = 0; runner.vx = -260; T.tick(1); } out.rush = [runner.hp < rhp, runner.vx > 0 || runner.stunTimer > 0, up()];
      // 走得慢、出不了刀；三秒自己收；两秒冷却
      T.fresh(); g.keys.add("KeyD"); T.tick(30); const walk = p.vx; T.hold(30); out.slow = +(p.vx / walk).toFixed(2); g.keys.clear(); g.buffers.slash = 0.14; T.tick(3); out.noSlash = p.slashSwingTimer > 0; let t = 33; while (up() && t++ < 400) T.tick(1); out.held = +(t / 60).toFixed(1); out.cool = +(p.brace.readyAt - g.time).toFixed(1); out.hud = [T.hud()]; T.mouse("mouseup", 2); T.press(); out.denied = up(); T.tick(130); T.hold(3); out.again = up(); out.hud.push(T.hud()); T.mouse("mouseup", 2); T.tick(2); out.release = up();
      // 看破一次就收枪，左键接最重的一刺；子弹碰到枪身挑掉
      out.counters = T.counters(() => { T.hold(3); T.mouse("mouseup", 2); T.tick(1); }); const s = T.foe(860, 1720, { state: "windup", stateTimer: 5 }); T.fresh(s); T.hold(2); out.once = [up(), p.brace.readyAt > g.time]; out.chain = T.heavyNext(); T.fresh(); T.hold(2); g.spawnBullet(850, 1722, 0, 0, 10, "#f00", 7); g.spawnBullet(850, 1840, 0, 0, 10, "#f00", 7); T.tick(1); out.bullets = [g.bullets.filter(b => !b.friendly).length, up()];
      // 矛扔出去的时候，右键叫它回来；冲刺会收枪
      T.fresh(); Object.assign(p.lanceThrow, { state: "stuck", x: 1200, y: 1720, stuckTimer: 1.5 }); T.press(); out.recall = [p.lanceThrow.state, !!p.brace?.up]; T.tick(40); out.back = p.lanceThrow.state; T.fresh(); T.hold(5); g.buffers.dash = 0.14; T.tick(3); out.dash = up(); T.fresh(); return out;
    });
    assert.deepEqual(r.still, [true, true]); assert.deepEqual(r.rush, [true, true, true]); assert.ok(r.slow > 0.35 && r.slow < 0.55 && !r.noSlash, `走路 ${r.slow}`); assert.ok(Math.abs(r.held - 3) < 0.15 && Math.abs(r.cool - 2) < 0.1, `架 ${r.held} 冷却 ${r.cool}`); assert.deepEqual([r.denied, r.again, r.release], [false, true, false]); assert.deepEqual(r.counters, COUNTERS); assert.deepEqual(r.once, [false, true]); assert.deepEqual(r.chain, [true]); assert.deepEqual(r.bullets, [1, true]); assert.deepEqual(r.recall, ["returning", false]); assert.equal(r.back, "held"); assert.equal(r.dash, false); assert.deepEqual(r.hud, ["架枪", "架枪"]);
    await page.evaluate(() => { const T = window.T, g = window.__STARBLADE__; T.fresh(T.foe(930, 1712)); for (let i = 0; i < 20; i++) { T.tick(1); g._render(); } T.mouse("mousedown", 2); for (let i = 0; i < 24; i++) { T.tick(1); g._render(); } }); await shot(page, "右键-星矛");
  },
  async chakram(page) {
    const r = await page.evaluate(() => {
      const g = window.__STARBLADE__, p = g.player, T = window.T, out = {}, rings = () => g.bullets.filter(b => b.isChakram), toss = (n = 10) => { p.slashCd = 0; g.buffers.slash = 0.14; T.tick(n); };
      T.fresh(); T.press(); out.none = rings().length; // 外面没有刃，叫不回来
      // 叫回来的比自己飞回来快、疼，路上再切一遍，接住了才能再掷
      const time = call => { T.fresh(); toss(); if (call) T.press(); let n = 0; while (rings().length && n++ < 200) T.tick(1); return n; }; out.time = [time(false), time(true)]; const cut = call => { const e = T.foe(860); e.hp = e.maxHp = 9999; e.knockImmune = true; T.fresh(e); toss(14); const before = e.hp; if (call) T.press(); let n = 0; while (rings().length && n++ < 200) T.tick(1); return before - e.hp; }; out.cut = [cut(false), cut(true)];
      T.fresh(); const caught = p.chakramMastery?.caughtCount || 0; toss(); T.press(); p.slashCd = 0; g.buffers.slash = 0.14; T.tick(2); g.buffers.slash = 0; out.locked = rings().length; out.hud = [T.hud()]; T.tick(40); out.caught = p.chakramMastery.caughtCount > caught; toss(4); out.free = rings().length; T.tick(120); out.hud.push(T.hud());
      out.counters = T.counters(() => { p.slashCd = 0; const list = g.enemies.map(e => [e, e.state]), gold = g.bullets.filter(b => !b.friendly); for (const [e] of list) e.state = "idle"; g.bullets = g.bullets.filter(b => b.friendly); toss(12); for (const [e, state] of list) { e.state = state; e.stateTimer = 5; e.stunTimer = 0; e.x = 820; e.y = 1720; } g.bullets.push(...gold); g.duelIntro.hide(); T.press(); T.tick(24); });
      // 用过的弹体放回池子以后，不带着旧记号；掷多少次，接住都有增幅
      T.fresh(); const old = g.bulletPool.acquire(); out.clean = !old.recalled && !old.__caughtByMastery; g.bulletPool.release(old); const from = p.chakramMastery.caughtCount; for (let i = 0; i < 6; i++) { p.comboStep = 0; toss(); T.press(); T.tick(30); } out.sixth = p.chakramMastery.caughtCount - from; return out;
    });
    assert.equal(r.none, 0); assert.ok(r.time[1] < r.time[0] * 0.6, `回来的帧数 ${r.time}`); assert.ok(r.cut[1] > r.cut[0], `伤害 ${r.cut}`); assert.equal(r.locked, 1); assert.ok(r.caught); assert.equal(r.free, 1); assert.deepEqual(r.hud, ["接刃", ""]); assert.deepEqual(r.counters, COUNTERS); assert.ok(r.clean); assert.ok(r.sixth >= 6, `接住了不算：${r.sixth}`);
    await page.evaluate(() => { const T = window.T, g = window.__STARBLADE__, p = g.player; T.fresh(T.foe(900, 1712)); for (let i = 0; i < 20; i++) { T.tick(1); g._render(); } p.comboStep = 2; p.comboReset = 1; g.buffers.slash = 0.14; for (let i = 0; i < 14; i++) { T.tick(1); g._render(); } g.buffers.parry = 0.15; for (let i = 0; i < 4; i++) { T.tick(1); g._render(); } }); await shot(page, "右键-回旋刃");
  },
  async gauntlets(page) {
    const r = await page.evaluate(() => {
      const g = window.__STARBLADE__, p = g.player, T = window.T, out = {}, ki = () => p.gauntletFury.ki, set = n => Object.assign(p.gauntletFury, { ki: n, decayTimer: 99 });
      // 拳劲不够打不出来；三档越来越疼，用多少扣多少
      const punch = n => { const e = T.foe(840); e.hp = e.maxHp = 9999; T.fresh(e); set(n); const x = e.x; T.press(); const left = ki(); T.tick(30); return [9999 - e.hp, Math.round(e.x - x), left]; }; out.tiers = [2, 3, 6, 10].map(punch); out.waves = p.gauntletFury.detonations;
      // 六格碎甲：精英的架势掉得比三格多
      const guard = n => { const e = T.foe(840, 1720, { elite: true, guard: 30 }); e.hp = e.maxHp = 9999; T.fresh(e); set(n); T.press(); return 30 - e.guard; }; out.guard = [guard(3), guard(6)];
      // 左键攒，满了不会自己放
      const bag = T.foe(830); bag.hp = bag.maxHp = 99999; bag.knockImmune = true; T.fresh(bag); const det = p.gauntletFury.detonations; for (let i = 0; i < 14; i++) g.damageEnemy(bag, 10, false, 0, 0); out.full = [ki(), p.gauntletFury.detonations === det]; out.hud = [T.hud()]; T.tick(5); T.press(); out.spent = [ki(), p.gauntletFury.detonations - det]; T.fresh(); out.hud.push(T.hud()); set(1); out.hud.push(T.hud()); set(4); out.hud.push(T.hud());
      out.counters = T.counters(() => { set(3); T.press(); }); T.fresh(); set(3); g.spawnBullet(830, 1720, 0, 0, 10, "#f00", 7); g.spawnBullet(1200, 1720, 0, 0, 10, "#f00", 7); T.press(); out.bullets = g.bullets.filter(b => !b.friendly).length; T.fresh(); return out;
    });
    const [none, a, b, c] = r.tiers; assert.deepEqual(none, [0, 0, 2]); assert.ok(a[0] > 0 && b[0] > a[0] * 1.5 && c[0] > b[0], `三档 ${JSON.stringify(r.tiers)}`); assert.ok(a[1] > 60 && c[1] > 200); assert.deepEqual([a[2], b[2], c[2]], [0, 0, 0]); assert.ok(r.guard[1] > r.guard[0], `架势 ${r.guard}`); assert.deepEqual(r.full, [10, true]); assert.deepEqual(r.spent, [0, 1]); assert.deepEqual(r.hud, ["轰飞", "", "拳劲", "击退"]); assert.deepEqual(r.counters, COUNTERS); assert.equal(r.bullets, 1);
    await page.evaluate(() => { const T = window.T, g = window.__STARBLADE__, p = g.player; T.fresh(T.foe(840, 1712), T.foe(870, 1760)); for (let i = 0; i < 20; i++) { T.tick(1); g._render(); } p.gauntletFury.ki = 10; g.buffers.parry = 0.15; for (let i = 0; i < 6; i++) { T.tick(1); g._render(); } }); await shot(page, "右键-重拳");
  },
};

try {
  const ids = only || Object.keys(CHECKS), results = await Promise.allSettled(ids.map(async id => { await CHECKS[id](await enter(id)); return id; }));
  results.forEach((o, i) => console.log(o.status === "fulfilled" ? `ok ${ids[i]}` : `不对 ${ids[i]}：${String(o.reason?.message || o.reason).split("\n").slice(0, 12).join(" ").slice(0, 420)}`));
  assert.deepEqual(errors, []); assert.ok(results.every(o => o.status === "fulfilled"), "有兵器没过");
  console.log("ok 四把兵器的右键：各有限制，打在出手的敌人身上算看破，接左键成连招");
} finally { await browser.close(); server.close(); }
