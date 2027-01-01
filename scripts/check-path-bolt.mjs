// 雷霆（第三种转职）：末击打中的地方插雷桩，最多三根；右键打中人，雷从他身上连到每根看得见的桩，线上的都挨一下、只挨一下，墙挡得住；大招每根落一道雷。
// 十六把兵器都插得下、连得上；首领只掉血；和炎狱换着走，地上的东西不会混。试炼找盲眼周，电到六个人算过
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-path-bolt.mjs   ONLY=rules,trial 只跑一部分   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { SAVE, enter, run, shot } from "./path-bench.mjs";

const CHECKS = {
  async rules() {
    const page = await enter({ ...SAVE, gear: { path: "bolt" }, gearOwned: ["relic_none", "path_fire", "path_bolt"] });
    const r = await page.evaluate(async () => {
      const g = window.__STARBLADE__, w = g.world, p = g.player, T = window.T, { WEAPONS } = await import("/src/weapons.js"), { MAGIC, magicOf } = await import("/src/content/paths/magic.js"), { BOLT } = await import("/src/content/paths/bolt.js"), out = { weapons: {} };
      let casts = []; g.events.on("path:magic", d => casts.push(d.hits.length)); const s = () => magicOf(g), clear = () => { Object.assign(s(), { seeds: [], fx: [], queue: [], plantedAt: -1, litAt: -1 }); casts = []; };
      const right = foes => { g.events.emit("parry", { player: p, enemies: foes, bullets: [] }); g.events.emit("right", { foes }); }, lost = e => e.maxHp - e.hp, one = () => Math.round(g.weapon.baseDmg * BOLT.times * p.dmgMult);
      const rods = spots => { s().owner = "bolt"; s().seeds = spots.map(([x, y = 1720]) => ({ id: Symbol("t"), x, y, born: g.time - 1, left: MAGIC.last, lean: 0, map: w.map })); };
      for (const { id } of WEAPONS) { g.selectWeapon(id); const e = T.foe(["bow", "pistols", "flyswords"].includes(id) ? 880 : 835); T.fresh(e); clear(); T.finish(); const n = s().seeds.length, hp = e.hp; right([e]); out.weapons[id] = [n, casts.length, hp - e.hp === one(), s().seeds.length]; }
      g.selectWeapon("katana");
      // 两边各一根，打中间那个：线上的都挨一下、只挨一下；线外的没事；桩用掉了
      const mid = T.foe(900), left = T.foe(820), rightOne = T.foe(980), off = T.foe(900, { y: 1840 }); T.fresh(mid, left, rightOne, off); clear(); rods([[760], [1060]]); right([mid]); out.line = [mid, left, rightOne, off].map(e => lost(e) / one()); out.used = s().seeds.length; out.once = casts;
      // 墙挡得住：桩在楼那边连不上，桩还在
      T.fresh(mid); mid.hp = mid.maxHp; clear(); rods([[960, 1470]]); const sees = w.map.sight(mid.x, mid.y, 960, 1470); right([mid]); out.wall = [sees, casts.length, s().seeds.length];
      // 小怪麻住；首领只掉血，不晕、不慢、不推
      const small = T.foe(860, { knockImmune: false }), boss = T.foe(940, { isBoss: true, staggerTimer: 0 }); T.fresh(small, boss); clear(); rods([[1000]]); right([small]); out.stun = small.stunTimer > 0.3; out.boss = [lost(boss) === one(), !boss.stunTimer, !boss.chillTimer, boss.vx === 0];
      // 大招：每根桩落一道，离桩远的没事
      const near = T.foe(850), far = T.foe(1250); T.fresh(near, far); clear(); rods([[840], [960]]); g.events.emit("ult", { player: p }); T.tick(20); out.ult = [casts.length, s().seeds.length, lost(near) > 0, lost(far) === 0];
      // 换成炎狱：地上的桩马上没了，不会变成火
      clear(); rods([[840]]); w.save.gear.path = "fire"; T.tick(1); out.swap = s().seeds.length; w.save.gear.path = "bolt";
      // 拍图
      T.fresh(T.foe(860, { knockImmune: false }), T.foe(930, { y: 1745 }), T.foe(1010)); clear(); Object.assign(p, { x: 760, y: 1720 }); rods([[700, 1790], [1090, 1740], [950, 1640]]); g.camX = 880; g.camY = 1720; T.tick(20); return out;
    });
    await shot(page, "雷霆-雷桩"); await page.evaluate(() => { const g = window.__STARBLADE__; g.events.emit("right", { foes: [g.enemies[0]] }); window.T.tick(2); }); await shot(page, "雷霆-连雷"); await page.evaluate(async () => { const g = window.__STARBLADE__, { magicOf } = await import("/src/content/paths/magic.js"), s = magicOf(g); window.T.tick(30); s.seeds = [[860, 1700], [980, 1760]].map(([x, y]) => ({ id: Symbol("t"), x, y, born: g.time - 1, left: 5, lean: 0, map: g.world.map })); g.events.emit("ult", { player: g.player }); window.T.tick(7); }); await shot(page, "雷霆-落雷");
    assert.equal(Object.keys(r.weapons).length, 16); assert.deepEqual(Object.entries(r.weapons).filter(([, v]) => !(v[0] === 1 && v[1] === 1 && v[2] && v[3] === 0)).map(o => o.flat().join(" ")), [], "这些兵器插不下桩，或连不上雷");
    assert.deepEqual(r.line, [1, 1, 1, 0]); assert.equal(r.used, 0); assert.deepEqual(r.once, [3]); assert.deepEqual(r.wall, [false, 0, 1], "墙没挡住雷"); assert.ok(r.stun); assert.deepEqual(r.boss, [true, true, true, true]); assert.deepEqual(r.ult, [2, 0, true, true]); assert.equal(r.swap, 0);
    await page.context().close();
  },
  async trial() {
    const page = await enter(SAVE);
    await page.evaluate(async () => { const g = window.__STARBLADE__, { FOLK } = await import("/src/world/city-data.js"); g.enemies = []; Object.assign(g.player, { x: FOLK.fortune.x, y: FOLK.fortune.y - 60, safeX: undefined }); g.camX = g.player.x; g.camY = g.player.y; for (let i = 0; i < 10; i++) { window.T.tick(1); g._render(); } });
    await page.keyboard.press("KeyG"); await page.waitForSelector(".sbdlg-opt"); assert.match(await page.locator('[data-dlg-opt="1"]').textContent(), /学引雷/); assert.ok(await page.evaluate(() => [...document.querySelectorAll(".sbdlg-opt")].every(o => o.getBoundingClientRect().bottom <= innerHeight)), "选项掉到画面外了"); await shot(page, "雷霆-对话");
    await page.keyboard.press("Digit2"); await page.waitForSelector("#relic-card"); await shot(page, "雷霆-问话"); await page.waitForTimeout(400); await page.click("#relic-wear");
    const won = await page.evaluate(async () => {
      const g = window.__STARBLADE__, w = g.world, t = w.pathTrial, p = g.player, T = window.T, out = { lent: t.lent, foes: t.foes.length, status: t.status };
      for (let i = 0; i < 2; i++) { for (const [k, e] of t.foes.entries()) Object.assign(e, { x: p.x + 70 + k * 14, y: p.y, hp: 1e6, maxHp: 1e6, vx: 0, vy: 0, state: "idle", stateTimer: 9 }); p.comboStep = 2; p.comboReset = 1; p.slashCd = 0; p.aimAngle = 0; p.invuln = 9; g._trySlash(); T.tick(2); for (const [k, e] of t.foes.entries()) Object.assign(e, { x: p.x + 70 + k * 14, y: p.y }); g.events.emit("right", { foes: [t.foes[2]] }); out.count = [...(out.count || []), t.count]; T.tick(2); }
      return { ...out, stored: JSON.parse(localStorage.getItem("starblade_adventure_v1")).gearOwned.includes("path_bolt"), card: document.getElementById("relic-name")?.textContent };
    });
    assert.equal(won.lent, "bolt"); assert.equal(won.foes, 3); assert.equal(won.status, "电到 0/6"); assert.ok(won.count[0] >= 1 && won.count[1] >= 2, `电到 ${won.count}`); 
    if (won.card !== "雷霆") await page.evaluate(() => { const t = window.__STARBLADE__.world.pathTrial; t.count = 6; window.T.tick(1); });
    assert.equal(await page.textContent("#relic-name"), "雷霆"); await shot(page, "雷霆-学会"); await page.waitForTimeout(400); await page.click("#relic-wear"); assert.deepEqual(await page.evaluate(() => { const { save } = window.__STARBLADE__.world; return [save.gear.path, save.gearOwned.includes("path_bolt")]; }), ["bolt", true]);
    await page.context().close();
  },
};
await run(CHECKS, "雷霆通过：十六把兵器都插得下、连得上；线上的各挨一下，墙挡得住；大招每根桩落一道雷；首领只掉血；盲眼周的试炼能过");
