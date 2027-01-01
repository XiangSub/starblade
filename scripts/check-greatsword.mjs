// 断江巨剑：点按马上出刀；按住挥完再蓄力，三级、蓄过头掉一级，松手竖劈；右键肩撞扛一下、撞断出手的、蓄力不断；按秒算不比战锤强；走路时剑尖拖在地上，落在人走过来的那边，收了劲也不背着；竖劈那一下剑砸在地上，没有光束和刀光，地上裂开一道沟
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-greatsword.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 6, shrine: "harbor", ch1Fights: ["first_fight", "docks"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { characterStore } = await import("/src/characters.js"), { droneStore } = await import("/src/companion.js"), { HEAVE, SHOULDER } = await import("/src/content/greatsword.js");
    droneStore.equip("none"); characterStore.equip("yuki"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.fight.update = () => {}; window.__STARBLADE_WEAPON_TINT__.add = () => {}; window.__STARBLADE_WEAPON_TINT__.reset();
    let log = [], cuts = []; g.events.on("hit", ({ damage, cause }) => log.push({ damage, slash: !!cause?.slash, at: g.time })); g.events.on("slash", ({ attack, radius }) => cuts.push({ step: attack.step, at: +g.time.toFixed(3), radius: Math.round(radius), mult: +attack.damageMult.toFixed(2) }));
    const mouse = (b, down) => { if (b) { g.rmbDown = down; if (down) g.buffers.parry = 0.15; } else { g.lmbDown = g.mouseDown = down; if (down) g.buffers.slash = 0.14; } };
    const tick = (n = 1, keep) => { for (let i = 0; i < n; i++) { keep?.(); g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } };
    const foe = (x, more = {}) => Object.assign(createEnemy("rusher", x, 1720, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, armor: false, elite: false, knockImmune: true, guard: 1e9, hp: 1e6, maxHp: 1e6, angle: Math.PI }, more);
    const fresh = (...foes) => { mouse(0, false); mouse(1, false); g._clearInputs(); g._clearBullets(); g.barrels = []; g.enemies = foes; Object.assign(p, { x: 760, y: 1720, safeX: 760, safeY: 1720, vx: 0, vy: 0, hp: p.maxHp, invuln: 0, dashTimer: 0, glide: null, slashCd: 0, comboStep: 0, comboReset: 0, riposte: 0, aimAngle: 0, heave: null, spirit: null }); if (p.sheathe) Object.assign(p.sheathe, { phase: "drawn", stow: 0, firstDrawCd: 9 }); tick(30); log = []; cuts = []; };
    g.selectWeapon("greatsword"); out.id = g.weapon.id; const spin = (secs, foes, act) => { fresh(...foes); const hp = foes.map(e => e.hp), from = g.time; while (g.time - from < secs) act(g.time - from); mouse(0, false); return foes.reduce((n, e, i) => n + hp[i] - e.hp, 0) / secs; };

    // 点按：按下的当下就挥，三下是横扫、反撩、竖劈
    fresh(foe(850)); mouse(0, true); tick(1); out.now = cuts.length; mouse(0, false); for (let i = 0; i < 2; i++) { while (p.slashCd > 0.02) tick(1); mouse(0, true); tick(1); mouse(0, false); tick(1); } out.steps = cuts.map(c => c.step); out.tapDamage = log.map(l => l.damage);
    // 按住：挥完一下开始蓄，不会自己连着挥；各级松手的伤害；蓄过头掉一级
    const charge = secs => { fresh(foe(850)); mouse(0, true); tick(2); while (!p.heave?.charging) tick(1); const from = g.time; let slow = g.weapon.moveMult(g); while (g.time - from < secs) tick(1); const level = p.heave.level, held = cuts.length; log = []; mouse(0, false); tick(3); return { level, held, damage: log[0]?.damage ?? 0, cut: cuts.at(-1), slow }; };
    out.levels = [0.1, ...HEAVE.levels.slice(1).map(o => o.at + 0.06), HEAVE.over + 0.1].map(charge);
    // 竖劈：举着的时候剑在肩后，算伤害的那一帧剑已经砸在地上（剑尖在身前、贴着脚下那块地），停住一会儿才拔出来；没有光束、没有刀光，只有地沟
    { const { computeHeroAnim } = await import("/src/world/hero-anim.js"), pose = () => { const { rig, pose: { bodyRot } } = computeHeroAnim(g, p, g.time), a = rig.angle + bodyRot; return [Math.cos(a), Math.sin(a)].map(v => +v.toFixed(2)); }, { addBeam, addSlash } = g.vfx, drawn = { beam: 0, arc: 0 };
      g.vfx.addBeam = (...a) => { drawn.beam++; return addBeam.apply(g.vfx, a); }; g.vfx.addSlash = (...a) => { drawn.arc++; return addSlash.apply(g.vfx, a); };
      fresh(foe(850)); mouse(0, true); tick(2); while (!p.heave?.charging) { tick(1); g._render(); } for (let i = 0; i < 90; i++) { tick(1); g._render(); } drawn.beam = drawn.arc = 0; const held = pose(); log = []; mouse(0, false); tick(1); g._render(); const landed = pose(), { rig } = computeHeroAnim(g, p, g.time), hits = log.length, full = { ...drawn }, rift = g.__bluntHits?.find(o => o.kind === "gash"), reach = cuts.at(-1).radius;
      const stay = []; for (let i = 0; i < 16; i++) { tick(1); g._render(); stay.push(pose()[1]); } drawn.beam = drawn.arc = 0; fresh(foe(850)); for (let i = 0; i < 3; i++) { while (p.slashCd > 0.02) tick(1); if (i === 2) drawn.arc = 0; mouse(0, true); tick(1); mouse(0, false); tick(1); }
      out.chop = { held, landed, hits, ghosts: rig.ghosts?.length || 0, stay: Math.min(...stay), rift: rift ? Math.round(rift.x + rift.length - p.x) : 0, reach, full, tap: { ...drawn } }; Object.assign(g.vfx, { addBeam, addSlash }); }
    // 肩撞：蓄着力撞，蓄力不断；挨的第一下减半，第二下照旧；撞断正在出手的人算看破，蓄力升一级
    let counters = 0; const off = g.events.on("parry", () => counters++); fresh(foe(1100)); mouse(0, true); tick(2); while (!p.heave?.charging) tick(1); tick(24); const before = p.heave.t, x0 = p.x; mouse(1, true); tick(4); mouse(1, false); const hurt = () => { const hp = p.hp; p.invuln = 0; g.damagePlayer(40, 900, 1720); return hp - p.hp; }; const first = hurt(), second = (p.invuln = 0, hurt()); tick(12); out.ram = { kept: p.heave.charging && p.heave.t > before, moved: Math.round(p.x - x0), first, second };
    fresh(foe(880)); mouse(0, true); tick(2); while (!p.heave?.charging) tick(1); tick(26); Object.assign(g.enemies[0], { state: "windup", stateTimer: 0.6, windupAngle: Math.PI }); const lv = p.heave.level; mouse(1, true); tick(14); mouse(1, false); out.break = { counters, up: p.heave.level - lv }; mouse(0, false); tick(2);
    fresh(foe(880)); mouse(1, true); tick(3); mouse(1, false); const xs = p.x; tick(20); mouse(1, true); tick(3); mouse(1, false); out.cooldown = { left: +(p.heave.readyAt - g.time).toFixed(1), again: Math.round(p.x - xs) < 200 }; off?.();
    // 墙在前面：不会撞进楼里
    fresh(); Object.assign(p, { x: w.map.start.x, y: w.map.start.y }); out.wall = [0, 1, 2, 3, 4, 5, 6, 7].every(k => { p.glide = null; p.heave = null; p.aimAngle = k * Math.PI / 4; for (let i = 0; i < 6; i++) { p.heave = null; g.weapon.rightClick(g); for (let j = 0; j < 16; j++) { g._stepPlaying(1 / 60); p.aimAngle = k * Math.PI / 4; } } return w.map.walkable(p.x, p.y, 8); });
    // 换兵器、倒下都不留着蓄力
    fresh(foe(850)); mouse(0, true); tick(60); g.selectWeapon("katana"); out.stow = !p.heave?.charging; mouse(0, false); g.selectWeapon("greatsword");
    // 拖着走：剑尖落在走过来的那边、贴着脚下那块地；掉头是慢慢甩过去的；出手、蓄力才离地；没打架收了劲也照样拖着
    const { dragTipOf } = await import("/src/world/hero-anim.js"), stroll = (n, code) => { for (let i = 0; i < n; i++) { g.keys.clear(); if (code) g.keys.add(code); g.hitstop = 0; g._stepPlaying(1 / 60); g._render(); } g.keys.clear(); const tip = dragTipOf(g); return { x: Math.round(tip.x - p.x), y: Math.round(tip.y - p.y), down: tip.down }; };
    fresh(); Object.assign(p, { x: 700, y: 1720 }); g.camX = 700; g.camY = 1720; const right = stroll(60, "KeyD"), turning = stroll(4, "KeyA"), left = stroll(50, "KeyA"), up = stroll(40, "KeyW"), down = stroll(50, "KeyS"); mouse(0, true); stroll(3); const swinging = dragTipOf(g).down; while (!p.heave?.charging) stroll(1); stroll(10); const lifted = !dragTipOf(g).down; mouse(0, false); stroll(60); out.drag = { right, turning, left, up, down, swinging, lifted, back: stroll(20, "KeyD").down }; Object.assign(p.sheathe, { phase: "stowed", stow: 1 }); out.drag.calm = stroll(30, "KeyD");
    // 按秒算：一直点、一直蓄满，和战锤比
    const tapper = id => { g.selectWeapon(id); return spin(12, [foe(850)], () => { p.x = 760; if (p.slashCd <= 0) { mouse(0, true); tick(1); mouse(0, false); } tick(1); }); }, full = () => { g.selectWeapon("greatsword"); return spin(14, [foe(850)], () => { p.x = 760; if (!g.lmbDown) mouse(0, true); if (p.heave?.charging && p.heave.t >= HEAVE.levels.at(-1).at + 0.02) { mouse(0, false); tick(1); } tick(1); }); };
    out.dps = { tap: Math.round(tapper("greatsword")), full: Math.round(full()), hammer: Math.round(tapper("hammer")), katana: Math.round(tapper("katana")) }; out.cooldownFull = SHOULDER.cooldown; g.selectWeapon("greatsword"); return out;
  });
  if (process.env.SHOW) console.log(JSON.stringify(r, null, 1));
  assert.equal(r.id, "greatsword", "兵器没有登记"); assert.equal(r.now, 1, "按下没有马上出刀"); assert.deepEqual(r.steps, [0, 1, 2]); assert.ok(r.tapDamage[2] > r.tapDamage[0] * 1.5, `竖劈不够重 ${r.tapDamage}`);
  const [none, one, two, three, over] = r.levels; assert.deepEqual(r.levels.map(o => o.level), [0, 1, 2, 3, 2], "蓄力的级数不对"); assert.ok(r.levels.every(o => o.held === 1), "按住的时候自己又挥了"); assert.ok(r.levels.every(o => o.slow < 0.7), "蓄力时没有走慢");
  assert.equal(none.damage, 0, "刚按住就松手，不该劈出去"); assert.ok(one.damage < two.damage && two.damage < three.damage, `越蓄越重 ${[one, two, three].map(o => o.damage)}`); assert.equal(over.damage, two.damage, "蓄过头该掉回二级"); assert.ok(three.cut.radius > one.cut.radius); assert.equal(three.cut.step, 2, "蓄满的竖劈要算末击");
  const { chop: c } = r, chopTold = JSON.stringify(c); assert.ok(c.held[0] < -0.3 && c.held[1] < -0.35, `蓄力时剑该举在肩后 ${chopTold}`); assert.ok(c.hits === 1 && c.landed[0] > 0.8 && c.landed[1] > 0, `算伤害的那一帧剑该砸在身前的地上 ${chopTold}`); assert.ok(c.ghosts >= 4, `看不出剑是抡下来的 ${chopTold}`); assert.ok(c.stay > 0, `砸下去要停住 ${chopTold}`);
  assert.deepEqual([c.full, c.tap], [{ beam: 0, arc: 0 }, { beam: 0, arc: 0 }], `竖劈不该有光束和刀光 ${chopTold}`); assert.ok(Math.abs(c.rift - c.reach) < 40, `地沟该裂到打得到的地方 ${chopTold}`);
  assert.ok(r.ram.kept, "肩撞把蓄力断了"); assert.ok(r.ram.moved > 90, `没有撞出去 ${r.ram.moved}`); assert.ok(Math.abs(r.ram.first / r.ram.second - 0.5) < 0.06, `挨的第一下没有减半 ${r.ram.first} / ${r.ram.second}`); assert.equal(r.break.counters, 1, "撞断出手不算看破"); assert.equal(r.break.up, 1, "看破以后蓄力没有升一级"); assert.ok(r.cooldown.left > 1.5 && r.cooldown.again, `肩撞没有冷却 ${JSON.stringify(r.cooldown)}`);
  assert.ok(r.wall, "撞进楼里了"); assert.ok(r.stow); assert.ok(r.dps.full <= r.dps.hammer * 1.1 && r.dps.tap <= r.dps.hammer * 1.1 && Math.min(r.dps.full, r.dps.tap) >= r.dps.katana * 0.75, `按秒算 ${JSON.stringify(r.dps)}`);
  const { drag: d } = r, tell = JSON.stringify(d); assert.ok(d.right.x < -70 && d.left.x > 70 && d.up.y > 60 && d.down.y < -20, `剑没有拖在走过来的那边 ${tell}`); assert.ok(Math.abs(d.right.y - 26) < 8 && Math.abs(d.left.y - 26) < 8, `剑尖没贴着地 ${tell}`); assert.ok(d.turning.x < -40, `掉头时剑一下就翻过去了 ${tell}`);
  assert.ok(!d.swinging && d.lifted && d.back, `出手、蓄力该离地，收招要落回去 ${tell}`); assert.ok(d.calm.down && d.calm.x < -70, `收了劲不该背起来 ${tell}`);
  assert.deepEqual(errors, []); console.log(`ok 断江巨剑：三级蓄力 ${[one, two, three].map(o => o.damage).join("、")}，肩撞扛一下、能看破；每秒 点按 ${r.dps.tap}、蓄满 ${r.dps.full}，战锤 ${r.dps.hammer}，太刀 ${r.dps.katana}`);
} finally { await browser.close(); server.close(); }
