// 太刀右键：按下的一瞬是精准格挡，按住是架刀。前几下全挡，越举越撑不住，归零被打崩；快速点按不能重置疲劳；背后和脚下的挡不住
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-katana-guard.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(20000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { freshGuard, GUARD } = await import("/src/content/katana-guard.js"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.streetEvents.update = () => {}; const lord = g.enemies.find(e => e.isLord && e.key);
    const mouse = (type, button) => g.canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, button, clientX: g.viewW - 20, clientY: g.viewH / 2 }));
    const tick = (n = 1) => { for (let i = 0; i < n; i++) { g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } };
    const fresh = () => { mouse("mouseup", 2); mouse("mouseup", 0); g.keys.clear(); g.enemies = []; g.bullets.length = 0; g.hitstop = 0; g.slowMoTimer = 0; g.timeScale = 1; Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, invuln: 0, parryCd: 0, parryActive: 0, slashCd: 0, slashSwingTimer: 0, dashTimer: 0, riposte: 0, hp: p.maxHp, stamina: 2 }); p.guard = freshGuard(); g.camX = p.x; g.camY = p.y; tick(1); };
    const hold = () => { mouse("mousedown", 2); tick(20); }, hit = (dmg, side = 1) => { p.invuln = 0; g.hitstop = 0; const hp = p.hp; g.damagePlayer(dmg, p.x + 60 * side, p.y); return hp - p.hp; }, near = (a, b) => Math.abs(a - b) < 0.6;
    // 架着刀：普通的一下花 15，全挡；重的花 35
    fresh(); hold(); out.up = g.weapon.isGuarding(g); out.light = [hit(12), near(p.guard.value, 85)]; out.heavy = [hit(24), near(p.guard.value, 50)]; const third = hit(12); out.half = [third, near(p.guard.value, 35)]; const fourth = hit(12); out.weak = [fourth, near(p.guard.value, 20)];
    // 归零：打崩，踉跄 0.8 秒，出不了刀也挡不住
    hit(24); out.broken = [p.guard.value, g.weapon.isGuarding(g), p.guard.broken > 0.7]; g.buffers.slash = 0.14; g.buffers.parry = 0.15; tick(10); out.stunned = [p.slashSwingTimer > 0, p.parryActive > 0, hit(12) > 0]; tick(55); out.recovered = p.guard.broken === 0;
    // 首领的重击花 50
    fresh(); Object.assign(lord, { x: 830, y: 1720, alert: false }); hold(); g.enemies = [lord]; out.boss = [hit(22), near(p.guard.value, 50)]; g.enemies = []; g.duelIntro.hide();
    // 背后和脚下的
    fresh(); hold(); out.back = [hit(12, -1) > 0, near(p.guard.value, 100)]; p.invuln = 0; g.hitstop = 0; const feet = p.hp; g.damagePlayer(10, p.x, p.y); out.feet = p.hp < feet;
    // 举得久会累；松开又马上按不算休息，歇够了才恢复
    fresh(); mouse("mousedown", 2); tick(90); out.early = near(p.guard.value, 100); tick(60); out.tired = Math.round(p.guard.value); for (let i = 0; i < 6; i++) { mouse("mouseup", 2); tick(6); mouse("mousedown", 2); tick(6); } out.tapping = p.guard.value < out.tired; mouse("mouseup", 2); p.guard.value = 40; const low = 40; tick(34); out.pause = p.guard.value === low; tick(60); out.rest = Math.round(p.guard.value - low); let n = 0; while (p.guard.value > 0 && n++ < 1200) { if (n === 1) mouse("mousedown", 2); tick(); } out.collapse = p.guard.broken > 0;
    // 走得慢、不能同时加速跑；挥刀和冲刺时不算架着，做完接着架
    fresh(); g.keys.add("KeyD"); tick(30); const walk = p.vx; hold(); out.slow = +(p.vx / walk).toFixed(2); g.keys.add("ShiftLeft"); tick(4); out.run = p.sprinting; g.keys.clear(); fresh(); hold(); mouse("mousedown", 0); tick(2); out.swing = [p.slashSwingTimer > 0, g.weapon.isGuarding(g)]; mouse("mouseup", 0); tick(24); out.again = g.weapon.isGuarding(g);
    // 精准格挡：不花防御值，还 15，接反斩
    fresh(); p.guard.value = 60; const foe = Object.assign(createEnemy("rusher", 830, 1720, 30), { alert: true, state: "windup", stateTimer: 0.5 }); g.enemies = [foe]; const parries = g.stats.parries, ripostes = g.stats.ripostes; mouse("mousedown", 2); tick(1); out.precise = [g.stats.parries - parries, Math.round(p.guard.value), foe.stunTimer > 1, p.riposte > 0.5]; mouse("mouseup", 2); g.hitstop = 0; g.buffers.slash = 0.14; tick(6); out.counter = g.stats.ripostes - ripostes;
    // 血条旁的状态：满着没在用不显示
    fresh(); tick(5); g._syncHud(); const el = document.getElementById("weapon-state"), on = () => el.classList.contains("on"); out.hud = [on()]; hold(); hit(24); hit(24); g._syncHud(); out.hud.push(on(), el.classList.contains("low"), document.getElementById("weapon-state-fill").style.width); fresh();
    // 键盘的 E 一样能按住；别的兵器不受影响
    g.keys.add("KeyE"); tick(3); out.key = g.weapon.isGuarding(g); g.keys.clear(); g.selectWeapon("scythe"); hold(); out.other = [!!g.weapon.isGuarding?.(g), hit(12) > 0]; g.selectWeapon("katana"); fresh(); out.costs = GUARD.cost; return out;
  });
  assert.ok(r.up); assert.deepEqual([r.light, r.heavy], [[0, true], [0, true]]); assert.ok(r.half[0] > 0 && r.half[0] <= 4 && r.half[1], JSON.stringify(r.half)); assert.ok(r.weak[0] > r.half[0] && r.weak[0] <= 8 && r.weak[1], JSON.stringify(r.weak));
  assert.deepEqual(r.broken, [0, false, true]); assert.deepEqual(r.stunned, [false, false, true]); assert.ok(r.recovered); assert.deepEqual(r.boss, [0, true]); assert.deepEqual([r.back, r.feet], [[true, true], true], "背后或脚下的也被挡了");
  assert.ok(r.early && r.tired >= 80 && r.tired <= 90, `举 2.5 秒后剩 ${r.tired}`); assert.ok(r.tapping, "快速点按重置了疲劳"); assert.ok(r.pause && r.rest > 25 && r.rest <= 40, `歇一秒恢复了 ${r.rest}`); assert.ok(r.collapse, "一直举着不会撑不住");
  assert.ok(r.slow > 0.4 && r.slow < 0.6 && !r.run, `架刀走路 ${r.slow}`); assert.deepEqual(r.swing, [true, false]); assert.ok(r.again); assert.deepEqual(r.precise, [1, 75, true, true]); assert.equal(r.counter, 1);
  assert.deepEqual(r.hud, [false, true, true, "30%"]); assert.ok(r.key); assert.deepEqual(r.other, [false, true]);
  if (shots) {
    const shot = async (name, value) => { await page.evaluate(async v => { const g = window.__STARBLADE__, p = g.player, { createEnemy } = await import("/src/enemies.js"); g.keys.clear(); g.enemies = [Object.assign(createEnemy("rusher", 840, 1724, 30), { alert: true, state: "idle", stateTimer: 5 })]; Object.assign(p, { x: 760, y: 1720, invuln: 0 }); g.rmbDown = true; for (let i = 0; i < 40; i++) { p.x = 760; g.enemies[0].state = "idle"; g.enemies[0].x = 840; p.guard.held = 0.2; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } p.guard.value = v; p.invuln = 0; g.damagePlayer(12, p.x + 60, p.y); g.hitstop = 0; for (let i = 0; i < 2; i++) g._stepPlaying(1 / 60); g._syncHud(); g._render(); }, value); await page.waitForTimeout(450); await page.screenshot({ path: `${shots}/${name}.png` }); };
    await shot("架刀-稳", 100); await shot("架刀-快撑不住", 38);
  }
  assert.deepEqual(errors, []);
  console.log("ok 太刀架刀：普通 15、重击 35、首领重击 50；70 以上全挡，40 以上挡八成，再低挡一半；累了会崩，点按不能偷懒；精准格挡还 15 并能反斩");
} finally { await browser.close(); server.close(); }
