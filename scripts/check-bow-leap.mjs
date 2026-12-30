// 冰弦弓右键：往身前蹬一脚、往后跳开。冷却四秒，完美箭射中人快一秒；插着的箭跟着爆；跳完的一箭拉得快；蹬到出手的敌人算看破；不会跳进墙里
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-bow-leap.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.evaluate(() => window.__STARBLADE__.selectWeapon("bow")); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { LEAP, cooldownLeft } = await import("/src/content/bow-leap.js"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.streetEvents.update = () => {}; const lord = g.enemies.find(e => e.isLord && e.key);
    const mouse = (type, button) => g.canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, button, clientX: g.viewW - 20, clientY: g.viewH / 2 })), tick = (n = 1) => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } };
    const foe = (x, y = 1720, more = {}) => Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 99, speed: 0, armor: false }, more);
    const fresh = (...foes) => { mouse("mouseup", 2); mouse("mouseup", 0); g.keys.clear(); g.barrels = []; g.enemies = foes; g.bullets.length = 0; g.slowMoTimer = 0; g.timeScale = 1; g._clearInputs(); Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, invuln: 0, slashCd: 0, dashTimer: 0, lowSliding: false, hp: p.maxHp, stamina: 2, leap: null, glide: null, critChance: 0 }); if (p.bowState) Object.assign(p.bowState, { embedded: [], kickCd: 0, drawing: false, slide: null }); g.camX = p.x; g.camY = p.y; tick(1); };
    const press = () => { mouse("mousedown", 2); mouse("mouseup", 2); tick(1); };
    const shoot = (drawTime, forcePerfect) => { g.weapon.onPrimaryDown(g); p.bowState.drawTime = drawTime; const info = g.weapon.onPrimaryUp(g); return info; };
    const land = (max = 40) => { let n = 0; while (p.glide && n++ < max) tick(1); };

    // 蹬开眼前的敌人，自己往后退；远处和背后的不碰
    let near = foe(830), far = foe(960), behind = foe(640); let hp = [near, far, behind].map(e => e.hp); fresh(near, far, behind); const x = p.x; press(); out.invuln = p.invuln > 0.15; land(); out.back = Math.round(x - p.x); out.hits = [near, far, behind].map((e, i) => hp[i] - e.hp); out.pushed = near.x > 840 || near.kx > 0 || near.vx > 0; out.shots = g.stats.parries;
    // 冷却四秒；没好的时候按了不动，好了会提醒
    out.cool = +cooldownLeft(g).toFixed(1); tick(30); const still = p.x; press(); tick(5); out.denied = Math.abs(p.x - still) < 2; const guard = p.leap.readyAt; g.enemies = []; tick(4 * 60); out.ready = [cooldownLeft(g), p.leap.told, g.time >= guard];
    // 完美箭射中人快一秒，一箭穿两个人也只算一次；普通箭不算
    fresh(); press(); land(); g.enemies = [foe(p.x + 200), foe(p.x + 270)]; let before = p.leap.readyAt; shoot(0.9); tick(40); out.perfect = +(before - p.leap.readyAt).toFixed(2); before = p.leap.readyAt; g.enemies = [foe(p.x + 200)]; g.enemies[0].hp = 5000; shoot(0.4); tick(40); out.plain = +(before - p.leap.readyAt).toFixed(2);
    // 插着的箭跟着爆；还在冷却也照样踢得爆，只是不跳
    const host = foe(1010); host.hp = host.maxHp = 5000; fresh(host); shoot(0.5); tick(40); out.stuck = p.bowState.embedded.length; press(); out.popped = p.bowState.embedded.length; land(); shoot(0.5); tick(40); const again = p.bowState.embedded.length, stood = p.x; press(); tick(3); out.popAgain = [again, p.bowState.embedded.length, p.x > stood - 2];
    // 跳完的一箭拉得快，只快这一箭
    const charge = () => { mouse("mousedown", 0); g.lmbDown = true; let n = 0; while (p.bowState.drawTime < 0.8 && n++ < 90) tick(1); g.lmbDown = false; g.weapon.onPrimaryUp(g); return n; }; fresh(); const slow = charge(); fresh(); press(); land(); const quick = charge(), next = charge(); out.draw = [slow, quick, next];
    // 先拉着弓再跳，弓不会松
    fresh(); mouse("mousedown", 0); tick(10); press(); land(); out.keepDraw = p.bowState.drawing; mouse("mouseup", 0);
    // 蹬到正在出手的敌人：看破。首领破防；金弹蹬飞也算，普通子弹只是蹬掉
    const striker = foe(840, 1720, { state: "windup", stateTimer: 5 }); fresh(striker); let parries = g.stats.parries; press(); out.counter = [g.stats.parries - parries, striker.stunTimer > 1.2]; land(); Object.assign(lord, { x: 850, y: 1720, alert: true, state: "windup", move: "charge", stateTimer: 5, staggerTimer: 0, hp: lord.maxHp }); fresh(lord); g.duelIntro.hide(); lord.state = "windup"; press(); out.lord = lord.staggerTimer > 2; g.duelIntro.hide(); land();
    fresh(); parries = g.stats.parries; g.spawnBullet(810, 1720, 0, 0, 10, "#f00", 7); g.spawnBullet(1200, 1720, 0, 0, 10, "#f00", 7); press(); out.bullets = [g.bullets.filter(b => !b.friendly).length, g.stats.parries - parries]; land(); fresh(); g.spawnBullet(810, 1720, 0, 0, 10, "#fc0", 7); g.bullets[0].gold = true; press(); out.gold = g.stats.parries - parries; land();
    // 四面八方都试一遍：落点都站得住；冲刺能接上
    out.safe = true; for (const [sx, sy] of [[760, 1720], [490, 1700], [600, 1690], [930, 1720]]) for (let i = 0; i < 12; i++) { fresh(); if (!w.map.walkable(sx, sy, p.r)) continue; p.x = sx; p.y = sy; p.aimAngle = i / 12 * Math.PI * 2; g.weapon.rightClick(g); const { to } = p.glide; if (!w.map.walkable(to.x, to.y, p.r)) out.safe = false; p.glide = null; }
    fresh(); press(); tick(4); g.keys.add("KeyD"); g.buffers.dash = 0.14; tick(2); out.dash = [p.dashTimer > 0, !p.glide]; g.keys.clear(); tick(20);
    // 换兵器：这一跳照样落地；冷却接着走，换回来也不会白送
    fresh(); press(); tick(2); g.selectWeapon("katana"); tick(20); g.selectWeapon("bow"); out.swap = [!p.glide, cooldownLeft(g) > 3 && cooldownLeft(g) < 3.8]; tick(2);
    // 跳到一半被传送走，不会又被拽回来
    fresh(); press(); p.x += 900; tick(3); out.teleport = [!p.glide, p.x > 1400];
    // 状态条
    fresh(); g._syncHud(); const el = document.getElementById("weapon-state"), label = () => (el.classList.contains("on") ? document.getElementById("weapon-state-label").textContent : ""); out.hud = [label()]; press(); land(); g._syncHud(); out.hud.push(label()); out.name = g.weapon.rightName; out.config = LEAP.cooldown; fresh(); return out;
  });
  console.log(JSON.stringify(r));
  assert.ok(r.back > 150 && r.invuln, `往后退了 ${r.back}`); assert.ok(r.hits[0] > 0 && r.hits[1] === 0 && r.hits[2] === 0, `蹬到 ${r.hits}`); assert.ok(Math.abs(r.cool - 3.8) < 0.15 && r.denied, `冷却 ${r.cool}`); assert.deepEqual(r.ready, [0, true, true]);
  assert.equal(r.perfect, 1); assert.equal(r.plain, 0); assert.equal(r.stuck, 1); assert.equal(r.popped, 0); assert.deepEqual(r.popAgain, [1, 0, true]);
  assert.ok(r.draw[1] < r.draw[0] * 0.6 && Math.abs(r.draw[2] - r.draw[0]) < 4, `拉弓帧数 ${r.draw}`); assert.ok(r.keepDraw); assert.deepEqual(r.counter, [1, true]); assert.ok(r.lord, "首领没有破防"); assert.deepEqual(r.bullets, [1, 0]); assert.equal(r.gold, 1);
  assert.ok(r.safe, "跳进了墙里"); assert.deepEqual(r.dash, [true, true]); assert.deepEqual(r.swap, [true, true]); assert.deepEqual(r.teleport, [true, true]); assert.deepEqual(r.hud, ["", "后撤"]); assert.equal(r.name, "后撤");
  if (shots) for (const [name, frames] of [["蹬出去", 3], ["半空", 7], ["落地", 13]]) {
    await page.evaluate(async frames => { const g = window.__STARBLADE__, p = g.player, { createEnemy } = await import("/src/enemies.js"); g.enemies = [Object.assign(createEnemy("rusher", 830, 1715, 60), { alert: true, state: "idle", stateTimer: 99, speed: 0 })]; g._clearInputs(); Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, leap: null, glide: null }); for (let i = 0; i < 20; i++) { g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); g._render(); } g.buffers.parry = 0.15; for (let i = 0; i < frames; i++) { g.hitstop = 0; g._stepPlaying(1 / 60); g._render(); } g._syncHud(); }, frames);
    await page.screenshot({ path: `${shots}/后撤-${name}.png` });
  }
  assert.deepEqual(errors, []);
  console.log("ok 冰弦弓后撤：蹬开眼前的敌人往后跳，插箭跟着爆，冷却四秒、完美箭快一秒，跳完一箭拉得快，蹬到出手的敌人算看破");
} finally { await browser.close(); server.close(); }
