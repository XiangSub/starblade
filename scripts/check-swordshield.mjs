// 玉阙剑盾：两刺一拍；右键盾击能看破，按住举盾走得动、能从盾后刺；只挡正面 120°、侧后和脚下挡不住；同一个敌人不重复算；干等恢复慢、打中人才快；缩着不动会被打崩，也打不死人；防御值和太刀各存各的
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-swordshield.mjs   SHOW=1 看数字
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 6, shrine: "harbor", ch1Fights: ["first_fight", "docks"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { characterStore } = await import("/src/characters.js"), { droneStore } = await import("/src/companion.js"), { SHIELD, BASH } = await import("/src/content/swordshield.js");
    droneStore.equip("none"); characterStore.equip("yuki"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.fight.update = () => {}; w.streetEvents.update = () => {}; window.__STARBLADE_WEAPON_TINT__.add = () => {}; window.__STARBLADE_WEAPON_TINT__.reset();
    let log = [], cuts = [], counters = 0, right = 0; g.events.on("hit", ({ damage, cause }) => log.push({ damage, slash: !!cause?.slash })); g.events.on("slash", ({ attack, radius }) => cuts.push({ step: attack.step, guarded: !!attack.guarded, radius: Math.round(radius) })); g.events.on("parry", () => counters++); g.events.on("right", () => right++);
    const mouse = (b, down) => { if (b) { g.rmbDown = down; if (down) g.buffers.parry = 0.15; } else { g.lmbDown = g.mouseDown = down; if (down) g.buffers.slash = 0.14; } };
    const tick = (n = 1, keep) => { for (let i = 0; i < n; i++) { keep?.(); g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } };
    const foe = (x, more = {}) => Object.assign(createEnemy("rusher", x, 1720, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, armor: false, elite: false, knockImmune: true, guard: 1e9, hp: 1e6, maxHp: 1e6, angle: Math.PI }, more);
    const fresh = (...foes) => { mouse(0, false); mouse(1, false); g._clearInputs(); g._clearBullets(); g.barrels = []; g.enemies = foes; Object.assign(p, { x: 760, y: 1720, safeX: 760, safeY: 1720, vx: 0, vy: 0, hp: p.maxHp, invuln: 0, dashTimer: 0, glide: null, slashCd: 0, slashSwingTimer: 0, comboStep: 0, comboReset: 0, riposte: 0, aimAngle: 0, bash: null, guard: null, guards: null, spirit: null, critChance: 0 }); if (p.sheathe) Object.assign(p.sheathe, { phase: "drawn", stow: 0, firstDrawCd: 9 }); tick(30); log = []; cuts = []; counters = 0; right = 0; };
    const raise = (n = 14) => { mouse(1, true); tick(n); }, hurt = (x, y, dmg = 12) => { const hp = p.hp; p.invuln = 0; g.damagePlayer(dmg, x, y); return Math.round(hp - p.hp); }, tap = () => { mouse(0, true); tick(1); mouse(0, false); };
    g.selectWeapon("swordshield"); out.id = g.weapon.id;

    // 左键：按下就出，刺、刺、拍
    fresh(foe(840)); tap(); out.now = cuts.length; for (let i = 0; i < 2; i++) { while (p.slashCd > 0.02) tick(1); tap(); tick(1); } out.steps = cuts.map(c => c.step); out.hits = log.map(l => l.damage);
    // 举盾：正面挡干净，侧面、背后、脚下挡不住；挡住不算右键打中人，也没有无敌；同一个敌人连着两下只算一次
    fresh(); raise(); out.up = [g.weapon.isGuarding(g), +g.weapon.moveMult(g).toFixed(2)]; const v0 = p.guard.value; out.front = hurt(800, 1720); out.cost = Math.round(v0 - p.guard.value); out.after = [right, p.invuln]; out.edge = [0.95, 1.15].map(a => { p.guard.last = null; return hurt(p.x + Math.cos(p.aimAngle + a) * 60, p.y + Math.sin(p.aimAngle + a) * 60); }); out.back = hurt(720, 1720); out.feet = hurt(p.x, p.y);
    fresh(foe(840)); raise(); out.pushed = Math.round(p.x - 760); const v1 = p.guard.value; hurt(840, 1720); hurt(840, 1720); out.same = Math.round(v1 - p.guard.value); tick(15); hurt(840, 1720); out.later = Math.round(v1 - p.guard.value) > out.same;
    // 盾后刺：不放下盾，轻一点，不会自己拍出去，也不会把自己刺崩
    fresh(foe(840)); tap(); const plain = log.at(-1).damage; fresh(foe(840)); raise(30); log = []; cuts = []; for (let i = 0; i < 4; i++) { while (p.slashCd > 0) tick(1); tap(); } out.stab = { ratio: +(log[0].damage / plain).toFixed(2), steps: cuts.map(c => c.step), guarded: cuts.every(c => c.guarded), up: g.weapon.isGuarding(g) }; p.guard.value = 3; while (p.slashCd > 0) tick(1); p.guard.value = 3; tap(); out.stab.whole = p.guard.broken === 0;
    // 盾击：撞断正在出手的人算看破，还防御值、马上能再撞；没撞断就要等
    fresh(foe(820, { state: "windup", stateTimer: 0.6, windupAngle: Math.PI })); p.guard.value = 40; mouse(1, true); tick(6); out.bash = { counters, value: p.guard.value > 50, riposte: p.riposte > 0, ready: p.bash.readyAt <= g.time };
    fresh(foe(820)); mouse(1, true); tick(4); mouse(1, false); out.shove = { damage: log[0]?.damage, stun: g.enemies[0].stunTimer > 0, right, wait: +(p.bash.readyAt - g.time).toFixed(1) }; log = []; tick(4); mouse(1, true); tick(4); out.shove.again = log.length;
    fresh(foe(730)); mouse(1, true); tick(8); out.behind = log.length; // 背后的撞不到
    // 恢复：干等慢，打中人快
    fresh(); p.guard.value = 20; p.guard.idle = 0; tick(120); const idle = p.guard.value; fresh(foe(840)); p.guard.value = 20; p.guard.idle = 0; for (let i = 0; i < 120; i++) { if (p.slashCd <= 0) tap(); else tick(1); } out.rest = { idle: Math.round(idle), hit: Math.round(p.guard.value) };
    // 缩着：三个人轮流打正面，举着盾什么都不做，撑不过 30 秒，也打不死人
    fresh(foe(820), foe(815, { y: 1700 }), foe(815, { y: 1740 })); let broke = null; const total = () => g.enemies.reduce((n, e) => n + 1e6 - e.hp, 0); raise(20); const start = total(), from = g.time; for (let i = 0; i < 60 * 30 && broke === null; i++) { g.rmbDown = true; tick(1); if (i % 48 === 0) hurt(g.enemies[(i / 48) % 3].x, g.enemies[(i / 48) % 3].y); if (p.guard.broken > 0) broke = +(g.time - from).toFixed(1); } out.turtle = { broke, damage: total() - start, locked: g.weapon.rightClick(g) === false };
    // 防御值和太刀各存各的，不能换来换去补满
    g.selectWeapon("katana"); fresh(); tick(2); p.guard.value = 30; p.guard.idle = -99; g.selectWeapon("swordshield"); tick(2); const mine = p.guard.value; p.guard.value = 55; p.guard.idle = -99; g.selectWeapon("katana"); tick(2); const his = p.guard.value; g.selectWeapon("swordshield"); tick(2); out.apart = [mine, Math.round(his), Math.round(p.guard.value)];
    // 按秒算
    const spin = id => { g.selectWeapon(id); fresh(foe(838)); const hp = g.enemies[0].hp, t = g.time; while (g.time - t < 12) { p.x = 760; if (p.slashCd <= 0) tap(); else tick(1); } return Math.round((hp - g.enemies[0].hp) / 12); }; out.dps = { shield: spin("swordshield"), katana: spin("katana") }; out.arc = SHIELD.arc; out.cool = BASH.cooldown; g.selectWeapon("swordshield"); return out;
  });
  if (process.env.SHOW) console.log(JSON.stringify(r, null, 1));
  assert.equal(r.id, "swordshield", "兵器没有登记"); assert.equal(r.now, 1, "按下没有马上出手"); assert.deepEqual(r.steps, [0, 1, 2]); assert.ok(r.hits[2] > r.hits[0] * 1.5, `盾拍不够重 ${r.hits}`);
  assert.deepEqual(r.up, [true, 0.8]); assert.equal(r.front, 0, "正面没挡住"); assert.equal(r.cost, 12); assert.deepEqual(r.after, [0, 0], "普通格挡不该触发右键被动，也不该给无敌"); assert.equal(r.edge[0], 0, "盾边上该挡得住"); assert.ok(r.edge[1] > 0 && r.back > 0 && r.feet > 0, `侧面、背后、脚下不该挡住 ${JSON.stringify([r.edge, r.back, r.feet])}`); assert.equal(r.same, 12, "同一个敌人连着算了两次"); assert.ok(r.later, "隔一会儿再打该照算");
  assert.ok(Math.abs(r.stab.ratio - 0.6) < 0.04, `盾后刺 ${r.stab.ratio}`); assert.ok(r.stab.steps.every(s => s === 0) && r.stab.guarded && r.stab.up && r.stab.whole, JSON.stringify(r.stab));
  assert.deepEqual(r.bash, { counters: 1, value: true, riposte: true, ready: true }); assert.ok(r.shove.damage > 0 && r.shove.stun && r.shove.right === 1 && r.shove.wait > 0.5, JSON.stringify(r.shove)); assert.equal(r.shove.again, 0, "盾击没有冷却"); assert.equal(r.behind, 0, "撞到了背后的人");
  assert.ok(r.rest.hit > r.rest.idle + 8, `打中人该恢复得更快 ${JSON.stringify(r.rest)}`); assert.ok(r.turtle.broke && r.turtle.broke < 15 && r.turtle.damage === 0, `缩着就能过关 ${JSON.stringify(r.turtle)}`); assert.deepEqual(r.apart, [100, 30, 55], "两把兵器的防御值串了");
  assert.ok(r.dps.shield >= r.dps.katana * 0.7 && r.dps.shield <= r.dps.katana * 0.95, `按秒算 ${JSON.stringify(r.dps)}`);
  assert.deepEqual(errors, []); console.log(`ok 玉阙剑盾：正面 120° 挡得住，盾后刺 ${r.stab.ratio} 倍，缩着 ${r.turtle.broke} 秒被打崩；每秒 ${r.dps.shield}，太刀 ${r.dps.katana}`);
} finally { await browser.close(); server.close(); }
