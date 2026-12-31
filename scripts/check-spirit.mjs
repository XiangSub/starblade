// 三个角色的被动和连招末击：行者剑意、剑鬼战意、霜月影霜印。换角色打法要不一样，试炼里不分角色，数值不会漏到别的角色身上
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-spirit.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];

const enter = async (hero, weapon = "katana") => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(`${hero} ${e.message}`)); page.on("console", m => { if (m.type() === "error") errors.push(`${hero} ${m.text()}`); }); page.setDefaultTimeout(80000);
  await page.addInitScript(id => { localStorage.setItem("starblade_character_v1", JSON.stringify({ active: id })); localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })); }, hero);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-armory"); const text = await page.textContent("#char-passive"); if (shots) { await page.waitForTimeout(300); await page.screenshot({ path: `${shots}/被动-${hero}-选角色.png` }); } await page.click("#btn-armory-close");
  await page.evaluate(id => window.__STARBLADE__.selectWeapon(id), weapon); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, { createEnemy } = await import("/src/enemies.js"), { SPIRIT, spiritOf } = await import("/src/game/spirit.js"), { droneStore } = await import("/src/companion.js"), { clearUlt } = await import("/src/game/ult.js"); droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.streetEvents.update = () => {}; g.vfx.heat = 0; g.rollCrit = () => false;
    const T = window.T = { SPIRIT, s: () => spiritOf(p), lord: g.enemies.find(e => e.isLord && e.key),
      tick: (n = 1) => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } },
      foe: (x, y = 1720, more = {}) => Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 99, speed: 0, armor: false, hp: 99999, maxHp: 99999, knockImmune: true, angle: Math.PI }, more),
      fresh: (...foes) => { clearUlt(g); g.enemies = foes; g.barrels = []; g._clearBullets(); g._clearInputs(); g.slowMoTimer = 0; g.timeScale = 1; if (p.spirit) p.atkSpeedMult /= p.spirit.haste; Object.assign(p, { spirit: null, x: 760, y: 1720, vx: 0, vy: 0, slashCd: 0, slashSwingTimer: 0, comboStep: 0, comboReset: 0, dashTimer: 0, invuln: 0, hp: p.maxHp, energy: 0, riposte: 0, stamina: 2, iaijutsu: null, critChance: 0 }); g.camX = p.x; g.camY = p.y; T.tick(1); },
      swing: heavy => { p.slashCd = 0; p.comboStep = heavy ? (g.weapon.comboLen || 3) - 1 : 0; p.comboReset = heavy ? 1 : 0; p.aimAngle = 0; p.x = 760; p.y = 1720; p.vx = p.vy = 0; if (p.iaijutsu) p.iaijutsu.ready = false; g._trySlash(); },
      loss: (e, fn) => { const hp = e.hp; fn(); return hp - e.hp; } };
    window.__STARBLADE_WEAPON_TINT__.add = () => {}; window.__STARBLADE_WEAPON_TINT__.reset(); // 兵器打热加伤害，这里不要它插手
  });
  return { page, text };
};
const shot = async (page, name) => { if (!shots) return; await page.evaluate(() => { const g = window.__STARBLADE__; g._syncHud(); g._render(); }); await page.screenshot({ path: `${shots}/${name}.png` }); };

const CHECKS = {
  async kage() {
    const { page, text } = await enter("kage"); assert.match(text, /剑意/);
    const r = await page.evaluate(() => {
      const g = window.__STARBLADE__, p = g.player, T = window.T, out = {}, gain = n => { for (let i = 0; i < n; i++) g.events.emit("precise", { player: p }); /* 看破自己还带别的加成，用只归剑意管的这个 */ };
      const e = T.foe(840); T.fresh(e); T.swing(false); const light = T.loss(e, () => T.swing(false)), heavy = T.loss(e, () => T.swing(true)); gain(3); out.stacks = [T.s().n]; out.early = T.loss(e, () => T.swing(true)) === heavy; gain(4); out.stacks.push(T.s().n); out.lightKeeps = [T.loss(e, () => T.swing(false)) === light, T.s().n]; out.burst = +(T.loss(e, () => T.swing(true)) / heavy).toFixed(2); out.spent = T.s().n; out.energy = p.energy > 0;
      // 一刀扫到两个人都吃到；破绽上更疼、收刀更快
      const f = T.foe(830, 1760); T.fresh(e, f); gain(5); const hp = [e.hp, f.hp]; T.swing(true); out.both = [e, f].map((o, i) => +((hp[i] - o.hp) / heavy).toFixed(2)); T.fresh(e); T.swing(true); const slow = p.slashCd; e.state = "windup"; out.opening = +(T.loss(e, () => T.swing(true)) / heavy).toFixed(2); out.quick = +(p.slashCd / slow).toFixed(2); e.state = "idle";
      // 放着不管会慢慢散；满层放 Q 追加一刀
      T.fresh(e); gain(5); T.tick(60 * 11); out.keep = T.s().n; T.tick(60 * 5); out.fade = T.s().n < 5; T.fresh(e); p.energy = 100; let ult = T.loss(e, () => { g._tryUlt(); T.tick(90); }); T.fresh(e); gain(5); p.energy = 100; out.last = T.loss(e, () => { g._tryUlt(); T.tick(90); }) - ult; out.after = T.s().n;
      // 满弦箭也攒
      g.events.emit("bow:perfect", {}); out.bow = T.s().n; g.events.emit("parry", { player: p, enemies: [], bullets: [] }); g.events.emit("dodge", { player: p }); out.earn = T.s().n; g.trial = { on: true }; T.fresh(e); gain(5); out.trial = T.s().n; g.trial = null; return out;
    });
    assert.deepEqual(r.stacks, [3, 5]); assert.ok(r.early && r.energy); assert.deepEqual(r.lightKeeps, [true, 5]); assert.equal(r.burst, 1.6); assert.equal(r.spent, 0); assert.deepEqual(r.both, [1.6, 1.6]); assert.ok(Math.abs(r.opening - 1.25) < 0.03 && Math.abs(r.quick - 0.6) < 0.02, `破绽 ${r.opening} 收刀 ${r.quick}`); assert.equal(r.keep, 5); assert.ok(r.fade); assert.equal(r.last, 170); assert.equal(r.after, 0); assert.deepEqual([r.bow, r.earn], [1, 3]); assert.equal(r.trial, 0, "试炼里不分角色");
    await page.evaluate(() => { const g = window.__STARBLADE__, T = window.T, p = g.player; T.fresh(T.foe(840)); for (let i = 0; i < 5; i++) g.events.emit("dodge", { player: p }); for (let i = 0; i < 30; i++) { T.tick(1); g._render(); } T.swing(true); for (let i = 0; i < 4; i++) { T.tick(1); g._render(); } }); await shot(page, "被动-剑意"); await page.context().close();
  },
  async shura() {
    const { page, text } = await enter("shura"); assert.match(text, /战意/);
    const r = await page.evaluate(() => {
      const g = window.__STARBLADE__, p = g.player, T = window.T, out = {}, e = T.foe(840); T.fresh(e); const base = p.atkSpeedMult; const cold = (T.swing(false), p.slashCd); for (let i = 0; i < 40; i++) { T.swing(i % 3 === 2); T.tick(1); } out.full = T.s().fury; out.haste = [+(p.atkSpeedMult / base).toFixed(2), +(cold / (T.swing(false), p.slashCd)).toFixed(2)]; T.tick(170); out.hold = T.s().fury > 0.95; T.tick(60 * 9); out.gone = [T.s().fury, +(p.atkSpeedMult / base).toFixed(4)];
      T.fresh(e); g.damagePlayer(10, 900, 1720); out.hurt = +T.s().fury.toFixed(2); T.swing(false); const light = T.loss(e, () => T.swing(false)); p.hp = p.maxHp * 0.2; T.swing(false); /* 头一刀有拔刀加成，不拿来比 */ out.pain = +(T.loss(e, () => T.swing(false)) / light).toFixed(2);
      // 末击破甲、打得远；战意高时杀人回血
      const tough = heavy => { const o = T.foe(840, 1720, { elite: true, guard: 60 }); T.fresh(o); T.swing(heavy); return 60 - o.guard; }; out.guard = [tough(false), tough(true)]; const push = T.foe(840, 1720, { knockImmune: false }); T.fresh(push); T.swing(true); out.push = Math.round(push.vx); T.fresh(e); T.s().fury = 0.8; p.hp = 50; g.events.emit("kill", { enemy: e }); out.feast = p.hp; T.s().fury = 0.2; g.events.emit("kill", { enemy: e }); out.noFeast = p.hp;
      T.fresh(e); T.s().fury = 1; p.energy = 100; g._tryUlt(); T.tick(60 * 4); out.rage = T.s().fury; return out;
    });
    assert.ok(r.full > 0.95 && r.hold, `战意 ${r.full}`); assert.ok(Math.abs(r.haste[0] - 1.18) < 0.02 && r.haste[1] > 1.1, `攻速 ${r.haste}`); assert.deepEqual(r.gone, [0, 1], "停手以后攻速没还回去"); assert.equal(r.hurt, 0.2); assert.ok(Math.abs(r.pain - 1.15) < 0.03); assert.ok(r.guard[1] >= r.guard[0] + 5, `架势 ${r.guard}`); assert.ok(r.push > 600); assert.equal(r.feast, 52); assert.equal(r.noFeast, 52); assert.equal(r.rage, 1);
    await page.evaluate(() => { const g = window.__STARBLADE__, T = window.T; T.fresh(T.foe(840, 1720, { knockImmune: false })); T.s().fury = 1; T.s().rage = 5; for (let i = 0; i < 40; i++) { T.tick(1); g._render(); } T.swing(true); for (let i = 0; i < 4; i++) { T.tick(1); g._render(); } }); await shot(page, "被动-战意"); await page.context().close();
  },
  async yuki() {
    const { page, text } = await enter("yuki"); assert.match(text, /霜印/);
    const r = await page.evaluate(() => {
      const g = window.__STARBLADE__, p = g.player, T = window.T, out = {}, n = e => e.frostMark?.n || 0, far = () => (T.s().dashAt = -Infinity);
      // 正面单独一下不留印；背后、闪避以后、连着打四下都会
      const face = T.foe(840); T.fresh(face); far(); T.swing(false); out.face = n(face); const back = T.foe(840); T.fresh(back); far(); back.angle = 0; T.swing(false); out.back = n(back); const dodge = T.foe(840); T.fresh(dodge); T.s().dashAt = g.time; T.swing(false); out.dodge = n(dodge); const row = T.foe(840); T.fresh(row); far(); for (let i = 0; i < 4; i++) { T.swing(false); T.tick(14); } out.row = n(row);
      // 四层：幻影补一刀、减速，印记清零；幻影自己不再留印
      const e = T.foe(840); T.fresh(e); far(); for (let i = 0; i < 3; i++) { e.angle = 0; T.swing(false); T.tick(14); } e.angle = 0; out.three = n(e); T.swing(false); const before = e.hp; out.zero = n(e); T.tick(16); out.phantom = before - e.hp; out.chill = e.chillTimer > 0; T.tick(60); out.stop = n(e);
      // 末击也带一道幻影；过六秒印记散掉；首领不会被晕住
      const h = T.foe(840); T.fresh(h); far(); const heavy = T.loss(h, () => T.swing(true)); out.echo = +(T.loss(h, () => T.tick(16)) / heavy).toFixed(2); const old = T.foe(840); T.fresh(old); far(); old.angle = 0; T.swing(false); T.tick(60 * 7); old.angle = 0; old.x = 840; T.swing(false); out.old = n(old);
      const { lord } = T; Object.assign(lord, { x: 850, y: 1720, alert: true, state: "idle", stateTimer: 9, staggerTimer: 0, stunTimer: 0, hp: 99999, maxHp: 99999, guard: 90 }); T.fresh(lord); g.duelIntro.hide(); lord.frostMark = { n: 3, t: g.time, at: -Infinity }; T.s().dashAt = g.time; T.swing(false); const guard = lord.guard; T.tick(14); g.duelIntro.hide(); T.tick(14); out.lord = [lord.stunTimer, lord.guard < guard]; g.duelIntro.hide();
      // Q 引爆附近的印
      const a = T.foe(900), b = T.foe(940, 1780), base = (T.fresh(a), p.energy = 100, T.loss(a, () => g._tryUlt())); T.fresh(a, b); a.frostMark = { n: 3, t: g.time, at: 0 }; b.frostMark = { n: 0, t: g.time, at: 0 }; p.energy = 100; const hp = [a.hp, b.hp]; g._tryUlt(); out.burst = [hp[0] - a.hp - base, hp[1] - b.hp - base, n(a)]; return out;
    });
    assert.deepEqual([r.face, r.back, r.dodge, r.row], [0, 1, 1, 1]); assert.equal(r.three, 3); assert.equal(r.zero, 0); assert.ok(r.phantom >= 40 && r.chill && r.stop === 0, `幻影 ${r.phantom}`); assert.ok(r.echo > 0.2 && r.echo < 0.4, `末击幻影 ${r.echo}`); assert.equal(r.old, 1); assert.deepEqual(r.lord, [0, true]); assert.deepEqual(r.burst, [78, 0, 0]);
    await page.evaluate(() => { const g = window.__STARBLADE__, T = window.T; const a = T.foe(850, 1700), b = T.foe(900, 1780); T.fresh(a, b); for (let i = 0; i < 20; i++) { T.tick(1); g._render(); } a.frostMark = { n: 3, t: g.time, at: 0 }; b.frostMark = { n: 2, t: g.time, at: 0 }; T.swing(true); for (let i = 0; i < 15; i++) { T.tick(1); g._render(); } }); await shot(page, "被动-霜印"); await page.context().close();
  },
  // 右键打中人以后：每把都要报到；行者下一刀更重更快，剑鬼推得更开、多削架势，霜月影必留印、幻影再来一下
  async right() {
    const { page } = await enter("kage");
    const r = await page.evaluate(async () => {
      const g = window.__STARBLADE__, p = g.player, T = window.T, out = {}, { characterStore } = await import("/src/characters.js"), { getAnchorState } = await import("/src/content/anchor-hook.js");
      const press = (n = 1) => { g.buffers.parry = 0.15; g.rmbDown = true; T.tick(n); g.rmbDown = false; T.tick(1); };
      const ready = (id, ...foes) => { if (g.weapon.id !== id) g.selectWeapon(id); T.fresh(...foes); Object.assign(p, { quake: null, leap: null, soulHook: null, brace: null, sawRev: null, shadowStep: null, guard: null, parryCd: 0, parryActive: 0, glide: null }); if (p.anchorState) Object.assign(getAnchorState(p), { hookCd: 0, hook: null, plant: null, rmbHold: 0 }); if (p.gauntletFury) Object.assign(p.gauntletFury, { ki: 6, decayTimer: 99 }); };
      // 每把都用自己的右键打中一次
      out.told = {}; for (const id of (await import("/src/weapons.js")).WEAPONS.map(o => o.id)) {
        const e = T.foe(835, 1720, { guard: 1e9 }); ready(id, e); T.tick(1); if (p.gauntletFury) p.gauntletFury.ki = 6; let n = 0; const off = g.events.on("right", ({ foes }) => { if (foes.includes(e)) n++; });
        if (id === "chakram") { g.buffers.slash = 0.14; T.tick(12); e.x = 850; press(); } else if (id === "lance") { p.x = 760; g.buffers.parry = 0.15; g.rmbDown = true; for (let i = 0; i < 20 && !n; i++) { e.x = 850; e.vx = -300; T.tick(1); } g.rmbDown = false; } else if (id === "katana") { g.rmbDown = true; T.tick(24); p.invuln = 0; g.damagePlayer(10, e.x, e.y); g.rmbDown = false; } else if (id === "hammer") press(6); else press(2);
        T.tick(12); off(); out.told[id] = n; }
      // 行者：右键以后的一刀更重更快，只有一刀；过了一秒就没有
      const e = T.foe(840); ready("scythe", e); T.swing(false); const base = T.loss(e, () => T.swing(false)), cd = p.slashCd, edge = () => g.events.emit("right", { foes: [e] }); edge(); const next = T.loss(e, () => T.swing(false)); out.edge = [+(next / base).toFixed(2), +(p.slashCd / cd).toFixed(2)]; T.tick(1); out.once = T.loss(e, () => T.swing(false)) === base; edge(); T.tick(66); out.late = T.loss(e, () => T.swing(false)) === base;
      // 剑鬼
      characterStore.equip("shura"); const guard = 60, tough = T.foe(840, 1720, { elite: true, guard }), light = T.foe(840, 1760, { knockImmune: false }); ready("scythe", tough, light); g.events.emit("right", { foes: [tough, light] }); out.shove = [guard - tough.guard, Math.hypot(light.vx, light.vy) > 250, Math.hypot(tough.vx, tough.vy) < 5, +T.s().fury.toFixed(2)]; const near = T.foe(860, 1790, { knockImmune: false }), far = T.foe(1100, 1720, { knockImmune: false }); ready("scythe", near, far); g.events.emit("parry", { player: p, enemies: [], bullets: [] }); out.space = [Math.hypot(near.vx, near.vy) > 400, Math.hypot(far.vx, far.vy) < 5];
      // 霜月影：四个人只追三个，都留一层；太刀弹反绕到背后
      characterStore.equip("yuki"); const row = [0, 1, 2, 3].map(i => T.foe(840 + i * 30, 1690 + i * 20)); ready("scythe", ...row); const hp = row.map(o => o.hp); g.events.emit("right", { foes: row }); out.marks = row.map(o => o.frostMark?.n || 0); T.tick(16); out.shadow = row.map((o, i) => Math.round(hp[i] - o.hp)); const foe = T.foe(840, 1720, { state: "windup", stateTimer: 5 }); ready("katana", foe); press(2); T.tick(14); out.behind = [p.x > foe.x, g.world.map.walkable(p.x, p.y, p.r)];
      T.fresh(); return out;
    });
    assert.deepEqual(Object.entries(r.told).filter(([, n]) => n < 1), [], `右键没报到 ${JSON.stringify(r.told)}`); assert.ok(Math.abs(r.edge[0] - 1.25) < 0.03 && Math.abs(r.edge[1] - 0.7) < 0.02, `接招 ${r.edge}`); assert.ok(r.once && r.late, "多用了一次"); assert.equal(r.shove[0], 3); assert.ok(r.shove[1] && r.shove[2] && r.shove[3] >= 0.1); assert.deepEqual(r.space, [true, true]); assert.deepEqual(r.marks, [1, 1, 1, 0]); assert.deepEqual(r.shadow, [24, 24, 24, 0]); assert.deepEqual(r.behind, [true, true]); await page.context().close();
  },
  // 弓和链锯没有第三刀：满弦箭和锯到最热的那一口算末击。换角色以后，前一个角色攒的不带过去
  async others() {
    const { page } = await enter("shura", "bow");
    const r = await page.evaluate(async () => {
      const g = window.__STARBLADE__, p = g.player, T = window.T, out = {}, { characterStore } = await import("/src/characters.js"); const guard = perfect => { const o = T.foe(900, 1720, { elite: true, guard: 60 }); T.fresh(o); g.weapon.onPrimaryDown(g); p.bowState.drawTime = perfect ? 0.85 : 0.3; p.aimAngle = 0; g.weapon.onPrimaryUp(g); T.tick(20); return 60 - o.guard; }; out.bow = [guard(false), guard(true)];
      T.fresh(T.foe(900)); const base = p.atkSpeedMult; T.s().fury = 1; T.tick(2); out.fast = p.atkSpeedMult > base * 1.1; characterStore.equip("kage"); T.tick(2); out.swap = [T.s().fury, +(p.atkSpeedMult / base).toFixed(4)]; characterStore.equip("yuki"); g.selectWeapon("chainsaw"); const e = T.foe(830); T.fresh(e); g.lmbDown = true; g.weapon.onPrimaryDown(g); let ghosts = 0; const off = g.events.on("hit", ({ cause }) => { if (cause?.phantom) ghosts++; }); T.tick(60 * 5); g.lmbDown = false; off(); out.saw = ghosts; return out;
    });
    assert.ok(r.bow[1] > r.bow[0], `满弦破甲 ${r.bow}`); assert.ok(r.fast); assert.deepEqual(r.swap, [0, 1]); assert.ok(r.saw >= 2 && r.saw <= 12, `五秒里幻影 ${r.saw} 次`); await page.context().close();
  },
  // 攒了多少要在人身上看得见：同一个姿势，空的和满的差出一大片，一层和一层之间也分得开
  async visible() {
    const { page } = await enter("kage");
    const r = await page.evaluate(async () => {
      const g = window.__STARBLADE__, p = g.player, T = window.T, { characterStore } = await import("/src/characters.js"), { drawSpirit } = await import("/src/world/spirit-art.js");
      const shape = (hero, spirit) => { const c = Object.assign(document.createElement("canvas"), { width: 240, height: 240 }).getContext("2d"); c.translate(120, 140); drawSpirit(c, { spirit }, hero, 1); return c.getImageData(0, 0, 240, 240).data.filter((v, i) => i % 4 === 3 && v > 200).length; };
      // 真的画到主角身上了：两张只差层数，数一数变了的点
      const seen = (hero, few, much, at) => { characterStore.equip(hero); T.fresh(); let zoom = 1; const grab = state => { Object.assign(T.s(), state, { t: 9 }); g.time = at; p.invuln = p.hitFlash = 0; g._render(); const { canvas } = g, s = zoom = g.camScale * g.dpr, x = Math.round(canvas.width / 2 + (p.x - g.camX) * s), y = Math.round(canvas.height / 2 + (p.y - g.camY) * s); return canvas.getContext("2d").getImageData(Math.round(x - 70 * s), Math.round(y - 110 * s), Math.round(140 * s), Math.round(140 * s)).data; }; const a = grab(few), b = grab(much); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 60) n++; return Math.round(n / zoom / zoom); }; /* 机器忙会自动降分辨率，折算成原大再比 */
      const out = { blades: [0, 1, 2, 3, 4, 5].map(n => shape("kage", { n, fury: 0 })), fire: [0, 0.3, 0.6, 1].map(fury => shape("shura", { n: 0, fury })) }; const typical = (...how) => [200, 200.4, 200.8, 201.2, 201.6].map(at => seen(...how, at)).sort((a, b) => a - b)[2]; /* 刀影和火苗一直在动，取几个时刻的中间值 */ out.kage = typical("kage", { n: 0 }, { n: 5 }); out.shura = typical("shura", { fury: 0 }, { fury: 1 }); return out;
    });
    for (const list of [r.blades, r.fire]) { assert.equal(list[0], 0); for (let i = 1; i < list.length; i++) assert.ok(list[i] > list[i - 1] + 40, `多一层看不出来 ${list}`); }
    assert.ok(r.kage > 400 && r.shura > 400, `画在身上看不清：行者差 ${r.kage} 个点，剑鬼差 ${r.shura} 个点`); await page.context().close();
  },
};
try {
  const only = process.env.ONLY?.split(","), ids = Object.keys(CHECKS).filter(id => !only || only.includes(id)), results = await Promise.allSettled(ids.map(id => CHECKS[id]()));
  results.forEach((o, i) => console.log(o.status === "fulfilled" ? `ok ${ids[i]}` : `不对 ${ids[i]}：${String(o.reason?.message || o.reason).split("\n").slice(0, 14).join(" ").slice(0, 460)}`));
  assert.deepEqual(errors, []); assert.ok(results.every(o => o.status === "fulfilled"), "有角色没过");
  console.log("ok 三个角色的被动和末击各不相同，试炼里不分角色");
} finally { await browser.close(); server.close(); }
