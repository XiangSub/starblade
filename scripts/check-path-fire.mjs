// 炎狱（第二种转职）：末击打中的地方留火种，最多三枚；右键打中人，离他最近的炸开；大招全炸；挨打更疼；爆炸不算末击、首领只掉血。
// 十六把兵器都种得下、引得爆；没走这条路什么都没有。试炼找盲眼周，火种炸到六个人算过；先不选的话，回头找他就能定，不用重打；选了就不能改
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-path-fire.mjs   ONLY=rules,trial 只跑一部分   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { SAVE, enter, run, shot } from "./path-bench.mjs";

const CHECKS = {
  async rules() {
    const page = await enter({ ...SAVE, gear: { path: "fire" }, gearOwned: ["relic_none", "path_fire", "path_martial"] });
    const r = await page.evaluate(async () => {
      const g = window.__STARBLADE__, w = g.world, p = g.player, T = window.T, { WEAPONS } = await import("/src/weapons.js"), { MAGIC, magicOf } = await import("/src/content/paths/magic.js"), out = { weapons: {}, off: {} };
      let bursts = []; g.events.on("path:magic", d => bursts.push(d.hits.length)); const seeds = () => magicOf(g).seeds, clear = () => { Object.assign(magicOf(g), { seeds: [], fx: [], queue: [], plantedAt: -1, litAt: -1 }); bursts = []; };
      // 右键：看破和打中两个信号各来一次也只炸一回
      const right = foes => { g.events.emit("parry", { player: p, enemies: foes, bullets: [] }); g.events.emit("right", { foes }); };
      for (const { id } of WEAPONS) { g.selectWeapon(id); const e = T.foe(["bow", "pistols", "flyswords"].includes(id) ? 880 : 835); T.fresh(e); clear(); T.finish(); const planted = seeds().length, hp = e.hp; right([e]); out.weapons[id] = [planted, bursts.length, bursts[0] >= 1, hp - e.hp === Math.round(g.weapon.baseDmg * p.dmgMult), seeds().length];
        w.save.gear.path = null; T.fresh(T.foe(835)); clear(); T.finish(); out.off[id] = seeds().length; w.save.gear.path = "fire"; }
      g.selectWeapon("katana"); const plantAt = xs => xs.forEach(x => { const e = T.foe(x); g.enemies = [e]; p.x = x - 75; p.comboStep = 2; p.comboReset = 1; p.slashCd = 0; p.aimAngle = 0; g._trySlash(); T.tick(3); });
      // 最多三枚，第四枚顶掉最旧的；挨得近只续时间
      T.fresh(); clear(); plantAt([835, 935, 1035]); out.three = seeds().length; const first = seeds()[0].x; plantAt([1135]); out.four = [seeds().length, seeds().some(o => o.x === first)]; plantAt([1145]); out.same = seeds().length;
      // 离谁近炸谁的；两个人各点一枚；炸不到圈外的
      T.fresh(); clear(); plantAt([835, 1035]); const a = T.foe(850), b = T.foe(1020), far = T.foe(1300); g.enemies = [a, b, far]; right([a]); out.near = [bursts.length, seeds().map(o => Math.round(o.x / 100)), a.hp < a.maxHp, b.hp === b.maxHp]; T.tick(1); clear(); plantAt([835, 1035]); g.enemies = [a, b, far]; right([a, b]); out.each = [bursts.length, seeds().length, far.hp === far.maxHp];
      // 小怪被震开；首领只掉血，不晕、不慢、不推
      T.fresh(); clear(); plantAt([835]); const small = T.foe(860, { knockImmune: false }), boss = T.foe(800, { isBoss: true, staggerTimer: 0 }); g.enemies = [small, boss]; right([small]); out.push = [small.vx > 200, small.stunTimer > 0]; out.boss = [boss.hp < boss.maxHp, !boss.stunTimer, !boss.chillTimer, boss.vx === 0];
      // 爆炸不算末击：不会自己再留火种；大招全炸；过时间自己灭；倒下、换图清掉
      T.fresh(); clear(); plantAt([835]); g.enemies = [T.foe(850)]; right(g.enemies); T.tick(5); out.chain = seeds().length; clear(); plantAt([835, 935, 1035]); g.enemies = [T.foe(900)]; g.events.emit("ult", { player: p }); T.tick(20); out.ult = [bursts.length, seeds().length]; clear(); plantAt([835]); g.enemies = []; T.tick(60 * MAGIC.last + 10); out.gone = seeds().length; plantAt([835]); g.enemies = []; w.down = 1; T.tick(1); out.down = seeds().length; w.down = 0;
      // 挨打多疼一成半
      const hurt = () => { Object.assign(p, { hp: p.maxHp, invuln: 0 }); g.damagePlayer(40, 900, 1720); return p.maxHp - p.hp; }; const ask = { on: 0 }; T.fresh(); out.hurt = [hurt()]; w.save.gear.path = "martial"; out.hurt.push(hurt()); w.save.gear.path = "fire"; 
      // 摆好拍图：三枚火种、正在炸
      T.fresh(); clear(); plantAt([835, 935, 1035]); Object.assign(p, { x: 760, y: 1720 }); g.enemies = [T.foe(850), T.foe(900, { y: 1770 }), T.foe(1060)]; g.camX = p.x; T.tick(12); return out;
    });
    await shot(page, "炎狱-火种"); await page.evaluate(() => { const g = window.__STARBLADE__; g.events.emit("right", { foes: [g.enemies[0], g.enemies[2]] }); window.T.tick(5); }); await shot(page, "炎狱-引爆");
    assert.equal(Object.keys(r.weapons).length, 16);
    assert.deepEqual(Object.entries(r.weapons).filter(([, v]) => !(v[0] === 1 && v[1] === 1 && v[2] && v[3] && v[4] === 0)).map(o => o.flat().join(" ")), [], "这些兵器种不下火种，或引不爆");
    assert.deepEqual(Object.entries(r.off).filter(([, n]) => n), [], "没走炎狱也留了火种");
    assert.equal(r.three, 3); assert.deepEqual(r.four, [3, false]); assert.equal(r.same, 3); assert.deepEqual(r.near, [1, [10], true, true]); assert.deepEqual(r.each, [1, 0, true], "两个人各点一枚，都该炸掉"); assert.deepEqual(r.push, [true, true]); assert.deepEqual(r.boss, [true, true, true, true]);
    assert.equal(r.chain, 0, "爆炸又留了火种"); assert.deepEqual(r.ult, [3, 0]); assert.equal(r.gone, 0); assert.equal(r.down, 0); assert.ok(Math.abs(r.hurt[0] / r.hurt[1] - 1.15) < 0.04, `挨打 ${r.hurt}`);
    await page.context().close();
  },
  async trial() {
    const page = await enter(SAVE);
    await page.evaluate(async () => { const g = window.__STARBLADE__, { FOLK } = await import("/src/world/city-data.js"); g.enemies = []; Object.assign(g.player, { x: FOLK.fortune.x, y: FOLK.fortune.y - 60, safeX: undefined }); g.camX = g.player.x; g.camY = g.player.y; for (let i = 0; i < 10; i++) { window.T.tick(1); g._render(); } });
    await page.keyboard.press("KeyG"); await page.waitForSelector(".sbdlg-opt"); assert.match(await page.locator('[data-dlg-opt="0"]').textContent(), /学放火/); await shot(page, "炎狱-对话");
    await page.keyboard.press("Digit1"); await page.waitForSelector("#relic-card"); await shot(page, "炎狱-问话"); await page.waitForTimeout(400); await page.click("#relic-wear");
    const fight = await page.evaluate(() => { const g = window.__STARBLADE__, t = g.world.pathTrial, p = g.player, T = window.T; for (let i = 0; i < 20; i++) { T.tick(1); g._render(); } return { lent: t.lent, foes: t.foes.length, apart: Math.min(...t.foes.map(e => Math.hypot(e.x - p.x, e.y - p.y))), goal: g.world.guide.buildObjective().title, status: t.status }; });
    assert.equal(fight.lent, "fire"); assert.equal(fight.foes, 3); assert.ok(fight.apart > 120, `贴脸 ${fight.apart}`); assert.equal(fight.goal, "用火种炸到六个人"); assert.equal(fight.status, "烧到 0/6"); await shot(page, "炎狱-试炼");
    const won = await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world, t = w.pathTrial, p = g.player, T = window.T, out = {};
      // 倒光了还没够数：再来一批
      for (const e of [...t.foes]) g.damageEnemy(e, 1e9, false, 0, 0); T.tick(2); out.again = [t.running, t.foes.length, t.count];
      // 倒下：重新数
      t.count = 4; p.invuln = 0; g.damagePlayer(99999, p.x + 50, p.y); T.tick(1); out.fall = [w.down, t.count, p.hp === p.maxHp, t.foes.length];
      for (let i = 0; i < 2; i++) { for (const [k, e] of t.foes.entries()) Object.assign(e, { x: p.x + 70 + k * 12, y: p.y, hp: 1e6, maxHp: 1e6, vx: 0, vy: 0, state: "idle", stateTimer: 9 }); T.tick(1); /* 瞬移过来的，等一帧再出手 */ p.comboStep = 2; p.comboReset = 1; p.slashCd = 0; p.aimAngle = 0; p.invuln = 9; g._trySlash(); T.tick(2); g.events.emit("right", { foes: [t.foes[0]] }); out.count = [...(out.count || []), t.count]; T.tick(2); }
      return { ...out, stored: JSON.parse(localStorage.getItem("starblade_adventure_v1")).gearOwned.includes("path_fire"), card: document.getElementById("relic-name")?.textContent, path: w.save.gear?.path ?? null };
    });
    assert.deepEqual(won.again, [true, 3, 0]); assert.deepEqual(won.fall, [0, 0, true, 3]); assert.deepEqual(won.count, [3, 6]); assert.ok(won.stored); assert.equal(won.card, "炎狱"); assert.equal(won.path, null); await shot(page, "炎狱-学会");
    // 先不选：还能再找他，不用重打；选定以后三条都不能再学
    assert.equal(await page.evaluate(() => document.activeElement?.id), "relic-keep", "手快按回车就选定了"); await page.waitForTimeout(400); await page.click("#relic-keep"); assert.deepEqual(await page.evaluate(() => { const w = window.__STARBLADE__.world; return [w.save.gear?.path ?? null, w.pathTrial.offers("fire"), w.pathTrial.offers("bolt"), w.pathTrial.invite("fire"), document.getElementById("relic-name")?.textContent, w.pathTrial.running]; }), [null, true, true, true, "炎狱", false]);
    await page.waitForTimeout(400); await page.click("#relic-wear"); assert.deepEqual(await page.evaluate(() => { const w = window.__STARBLADE__.world; return [w.save.gear.path, ...["fire", "bolt", "martial"].map(id => w.pathTrial.offers(id))]; }), ["fire", false, false, false]);
    await page.context().close();
  },
};
await run(CHECKS, "炎狱通过：十六把兵器都种得下、引得爆；最多三枚，各点最近的；大招全炸；首领只掉血；盲眼周的试炼能过，倒下重来");
