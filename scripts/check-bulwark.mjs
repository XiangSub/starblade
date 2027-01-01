// 镇岳巨盾：顶、掀、砸三下，推得远，没有刀光，打的时候盾也挡着正面；冲撞把人顶在盾前推到墙上；右键顿盾能看破，按住架盾挡 150°、转身慢；架着盾按左键往前冲撞，花三分之一防御值，不够就只推一下；缩着会被打崩；按秒算不比太刀强；大招「定军」立起来的墙和手里那面是同一套画法，贴着首领放也看得见他的上半身
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-bulwark.mjs   SHOW=1 看数字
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
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { characterStore } = await import("/src/characters.js"), { droneStore } = await import("/src/companion.js"), { WALL, CHARGE } = await import("/src/content/bulwark.js");
    droneStore.equip("none"); characterStore.equip("yuki"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.fight.update = () => {}; w.streetEvents.update = () => {}; window.__STARBLADE_WEAPON_TINT__.add = () => {}; window.__STARBLADE_WEAPON_TINT__.reset();
    let log = [], cuts = [], counters = 0, right = 0; g.events.on("hit", ({ damage, cause }) => log.push({ damage, slash: !!cause?.slash })); g.events.on("slash", ({ attack, radius }) => cuts.push({ step: attack.step, charge: !!attack.charge, radius: Math.round(radius) })); g.events.on("parry", () => counters++); g.events.on("right", () => right++);
    const mouse = (b, down) => { if (b) { g.rmbDown = down; if (down) g.buffers.parry = 0.15; } else { g.lmbDown = g.mouseDown = down; if (down) g.buffers.slash = 0.14; } };
    const tick = (n = 1, keep) => { for (let i = 0; i < n; i++) { keep?.(); g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } };
    const foe = (x, more = {}) => Object.assign(createEnemy(more.type || "rusher", x, 1720, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, armor: false, elite: false, knockImmune: true, guard: 1e9, hp: 1e6, maxHp: 1e6, angle: Math.PI }, more);
    const fresh = (...foes) => { mouse(0, false); mouse(1, false); g._clearInputs(); g._clearBullets(); g.barrels = []; g.enemies = foes; Object.assign(p, { x: 760, y: 1720, safeX: 760, safeY: 1720, vx: 0, vy: 0, hp: p.maxHp, invuln: 0, dashTimer: 0, glide: null, slashCd: 0, slashSwingTimer: 0, comboStep: 0, comboReset: 0, riposte: 0, aimAngle: 0, wall: null, guard: null, guards: null, spirit: null, critChance: 0 }); if (p.sheathe) Object.assign(p.sheathe, { phase: "drawn", stow: 0, firstDrawCd: 9 }); tick(30); log = []; cuts = []; counters = 0; right = 0; };
    const raise = (n = 14) => { mouse(1, true); tick(n); }, hurt = (x, y, dmg = 12) => { const hp = p.hp; p.invuln = 0; g.damagePlayer(dmg, x, y); return Math.round(hp - p.hp); }, tap = () => { mouse(0, true); tick(1); mouse(0, false); };
    g.selectWeapon("bulwark"); out.id = g.weapon.id;

    // 左键：按下就出，推、砸；推得比战锤远
    fresh(foe(840)); tap(); out.now = cuts.length; for (let i = 0; i < 2; i++) { while (p.slashCd > 0.02) tick(1); tap(); tick(3); } out.steps = cuts.map(c => c.step); out.hits = log.map(l => l.damage);
    // 拿盾打人：三下都没有刀光；盾打出去的时候正面挡得住，背后挡不住；停手以后就不挡了
    { const slash = g.vfx.addSlash; let arcs = 0; g.vfx.addSlash = (...a) => { arcs++; return slash.apply(g.vfx, a); }; fresh(foe(840)); for (let i = 0; i < 3; i++) { while (p.slashCd > 0) tick(1); tap(); tick(3); } g.vfx.addSlash = slash; out.arcs = arcs; }
    fresh(); tap(); const swing = hurt(p.x + 40, p.y); fresh(); tap(); const behind = hurt(p.x - 40, p.y); fresh(); tap(); tick(30); out.cover = [swing, behind, hurt(p.x + 40, p.y)];
    // 冲撞顶着人走，一直在盾前面；前面是墙，夹在中间再吃一记
    { const light = x => foe(x, { knockImmune: false, r: 16 }), open = w.map.walkable; fresh(light(850)); raise(30); tap(); tick(13); const e = g.enemies[0]; out.carry = Math.round(e.x - p.x); tick(20); const free = Math.round(1e6 - e.hp);
      w.map.walkable = (x, y, r) => x < 1015 && open.call(w.map, x, y, r); fresh(light(850)); raise(30); tap(); tick(34); out.pin = [free, Math.round(1e6 - g.enemies[0].hp)]; w.map.walkable = open; }
    const thrown = id => { g.selectWeapon(id); fresh(foe(840, { knockImmune: false })); tap(); tick(20); return Math.round(g.enemies[0].x - 840); }; out.push = { wall: thrown("bulwark"), hammer: thrown("hammer") }; g.selectWeapon("bulwark");
    // 架盾：正面 150° 挡得住，再偏就挡不住；走得很慢
    fresh(); raise(); out.up = [g.weapon.isGuarding(g), +g.weapon.moveMult(g).toFixed(2)]; const v0 = p.guard.value; out.front = hurt(p.x + 40, p.y); out.cost = Math.round(v0 - p.guard.value); out.after = [right, p.invuln]; out.edge = [1.2, 1.45].map(a => { p.guard.last = null; return hurt(p.x + Math.cos(p.aimAngle + a) * 60, p.y + Math.sin(p.aimAngle + a) * 60); }); out.back = hurt(p.x - 40, p.y);
    // 转身慢：鼠标一下甩到背后，盾要跟一会儿；松开就马上转得过去
    const look = n => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.mouseX = 20; g.mouseY = g.viewH / 2 + 1; g._stepPlaying(1 / 60); } return Math.abs(p.aimAngle); }; fresh(); raise(); out.turn = [look(20), look(70)].map(a => +a.toFixed(1)); mouse(1, false); fresh(); out.free = +look(2).toFixed(1);
    // 顿盾：正在出手的人被顿住算看破；没出手的推开；要冷却
    fresh(foe(830, { state: "windup", stateTimer: 0.6, windupAngle: Math.PI })); p.guard.value = 40; mouse(1, true); tick(6); out.plant = { counters, value: p.guard.value > 50, riposte: p.riposte > 0 }; fresh(foe(830)); mouse(1, true); tick(4); mouse(1, false); out.shove = { damage: log[0]?.damage, right, wait: +(p.wall.readyAt - g.time).toFixed(1) }; log = []; tick(4); mouse(1, true); tick(4); out.shove.again = log.length;
    // 冲撞：架着盾按左键，往前冲一段，路上的人各挨一下；花防御值，满的能撞两次，不够了只推一下；不会自己把自己撞崩
    fresh(foe(850), foe(900, { y: 1735 })); raise(30); const x0 = p.x, v1 = p.guard.value; log = []; cuts = []; tap(); const paid = Math.round(v1 - p.guard.value); tick(20); out.charge = { moved: Math.round(p.x - x0), cost: paid, hits: log.length, damage: log[0]?.damage, charge: cuts[0]?.charge };
    fresh(); raise(30); cuts = []; for (let i = 0; i < 4; i++) { while (p.slashCd > 0 || p.glide) tick(1); p.guard.held = 0; tap(); tick(2); } out.many = { charges: cuts.filter(c => c.charge).length, whole: p.guard.broken === 0 };
    fresh(); Object.assign(p, { x: w.map.start.x, y: w.map.start.y }); out.wall = [0, 1, 2, 3, 4, 5, 6, 7].every(k => { for (let i = 0; i < 5; i++) { p.guard.value = 100; p.guard.broken = 0; p.guard.up = true; p.slashCd = 0; p.glide = null; p.aimAngle = k * Math.PI / 4; g._trySlash(); for (let j = 0; j < 18; j++) g._stepPlaying(1 / 60); } return w.map.walkable(p.x, p.y, 8); });
    // 恢复、缩着、按秒算
    fresh(); p.guard.value = 20; p.guard.idle = 0; tick(150); const idle = p.guard.value; fresh(foe(840)); p.guard.value = 20; p.guard.idle = 0; for (let i = 0; i < 150; i++) { p.x = 760; if (p.slashCd <= 0) tap(); else tick(1); } out.rest = { idle: Math.round(idle), hit: Math.round(p.guard.value) };
    fresh(foe(820), foe(815, { y: 1700 }), foe(815, { y: 1740 })); let broke = null; const total = () => g.enemies.reduce((n, e) => n + 1e6 - e.hp, 0); raise(20); const start = total(), from = g.time; for (let i = 0; i < 60 * 30 && broke === null; i++) { g.rmbDown = true; tick(1); if (i % 48 === 0) hurt(g.enemies[(i / 48) % 3].x, g.enemies[(i / 48) % 3].y); if (p.guard.broken > 0) broke = +(g.time - from).toFixed(1); } out.turtle = { broke, damage: total() - start, stuck: +p.guard.broken.toFixed(1) };
    const spin = id => { g.selectWeapon(id); fresh(foe(838)); const hp = g.enemies[0].hp, t = g.time; while (g.time - t < 12) { p.x = 760; if (p.slashCd <= 0) tap(); else tick(1); } return Math.round((hp - g.enemies[0].hp) / 12); }; out.dps = { wall: spin("bulwark"), katana: spin("katana") }; g.selectWeapon("bulwark");
    // 定军：四个方向贴着首领放。把墙拿掉再画一遍，首领上半身那一块差多少，就是被挡掉多少
    { const { WEAPON_ART } = await import("/src/world/hero-weapons.js"), art = WEAPON_ART.bulwark, near = 105; let drawn = 0; WEAPON_ART.bulwark = (...a) => { drawn++; return art(...a); }; characterStore.equip("kage"); g.prompts.draw = () => {};
      const pixels = b => { g._render(); const k = g.camScale * g.dpr, w = 110, h = 84; return g.ctx.getImageData(Math.round((g.viewW / 2) * g.dpr + (b.x - w / 2 - g.camX) * k), Math.round((g.viewH / 2) * g.dpr + (b.y - 90 - g.camY) * k), Math.round(w * k), Math.round(h * k)).data; };
      out.rampart = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => {
        const lord = foe(760 + dx * near, { type: "lord_market", y: 1720 + dy * near, isBoss: true, introDone: true }), aim = () => { g.mouseX = g.viewW / 2 + (760 + dx * 400 - g.camX) * g.camScale; g.mouseY = g.viewH / 2 + (1720 + dy * 400 - g.camY) * g.camScale; }, step = n => { for (let i = 0; i < n; i++) { g.hitstop = 0; aim(); g._stepPlaying(1 / 60); } };
        fresh(lord); Object.assign(p, { energy: 100, invuln: 99 }); step(20); const key = down => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code: "KeyQ", bubbles: true })); key(true); step(1); key(false); step(1); while (p.ult?.phase === "intro") step(1); step(50); Object.assign(lord, { x: 760 + dx * near, y: 1720 + dy * near });
        drawn = 0; const up = p.ult?.def.name, wall = pixels(lord), shields = drawn, { fields } = p.ult; p.ult.fields = []; drawn = 0; const bare = pixels(lord), held = drawn; p.ult.fields = fields; let gap = 0; for (let i = 0; i < wall.length; i += 4) gap += Math.abs(wall[i] - bare[i]) + Math.abs(wall[i + 1] - bare[i + 1]) + Math.abs(wall[i + 2] - bare[i + 2]);
        let n = 0; while (p.ult && n++ < 900) step(1); return { up, shields: shields - held, hidden: +(gap / (wall.length / 4) / 765).toFixed(3) };
      }); WEAPON_ART.bulwark = art; characterStore.equip("yuki"); }
    return out;
  });
  if (process.env.SHOW) console.log(JSON.stringify(r));
  assert.equal(r.id, "bulwark", "兵器没有登记"); assert.equal(r.now, 1, "按下没有马上出手"); assert.deepEqual(r.steps, [0, 1, 2]); assert.ok(r.hits[2] > r.hits[0] * 1.4, `下砸不够重 ${r.hits}`); assert.ok(r.push.wall > r.push.hammer, `该推得比战锤远 ${JSON.stringify(r.push)}`);
  assert.equal(r.arcs, 0, "盾是撞上去的，不该有刀光"); assert.equal(r.cover[0], 0, "盾打出去的时候正面该挡得住"); assert.ok(r.cover[1] > 0 && r.cover[2] > 0, `背后和停手以后不该挡住 ${r.cover}`);
  assert.ok(r.carry > 30 && r.carry < 80, `人该顶在盾前面 ${r.carry}`); assert.ok(r.pin[1] > r.pin[0] + 30, `顶到墙上该再吃一记 ${r.pin}`);
  assert.deepEqual(r.up, [true, 0.3]); assert.equal(r.front, 0, "正面没挡住"); assert.equal(r.cost, 9); assert.deepEqual(r.after, [0, 0], "普通格挡不该触发右键被动，也不该给无敌"); assert.equal(r.edge[0], 0, "盾边上该挡得住"); assert.ok(r.edge[1] > 0 && r.back > 0, `侧面、背后不该挡住 ${JSON.stringify([r.edge, r.back])}`);
  assert.ok(r.turn[0] < 1.3 && r.turn[1] > 2.9 && r.free > 2.9, `架着盾转身该慢 ${JSON.stringify([r.turn, r.free])}`);
  assert.deepEqual(r.plant, { counters: 1, value: true, riposte: true }); assert.ok(r.shove.damage > 0 && r.shove.right === 1 && r.shove.wait > 1 && r.shove.again === 0, JSON.stringify(r.shove));
  assert.ok(r.charge.moved > 120 && r.charge.cost === 34 && r.charge.hits === 2 && r.charge.charge, `冲撞 ${JSON.stringify(r.charge)}`); assert.deepEqual(r.many, { charges: 2, whole: true }); assert.ok(r.wall, "撞进楼里了");
  assert.ok(r.rest.hit > r.rest.idle + 8, `打中人该恢复得更快 ${JSON.stringify(r.rest)}`); assert.ok(r.turtle.broke && r.turtle.broke < 15 && r.turtle.damage === 0 && r.turtle.stuck > 1, `缩着就能过关 ${JSON.stringify(r.turtle)}`); assert.ok(r.dps.wall >= r.dps.katana * 0.6 && r.dps.wall <= r.dps.katana * 0.85, `按秒算 ${JSON.stringify(r.dps)}`);
  assert.ok(r.rampart.every(o => o.up === "定军" && o.shields >= 3), `立起来的墙要用手里那面盾的画法 ${JSON.stringify(r.rampart)}`); assert.ok(r.rampart.every(o => o.hidden < 0.09), `定军把首领上半身挡住了 ${JSON.stringify(r.rampart)}`);
  assert.deepEqual(errors, []); console.log(`ok 镇岳巨盾：正面 150° 挡得住，转身慢；冲撞 ${r.charge.moved} 远、每人 ${r.charge.damage}；缩着 ${r.turtle.broke} 秒被打崩；每秒 ${r.dps.wall}，太刀 ${r.dps.katana}`);
} finally { await browser.close(); server.close(); }
