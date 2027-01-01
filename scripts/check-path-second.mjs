// 二转：带回五道封印、选定了转职，找盲眼周和自己的影子打一场，赢了跟着角色多一样本事。
// 行者：剑意满时引爆完还留着，能再引一次、只打一半，武极截完马上能再截；剑鬼：战意过半，成功就冲到他面前，隔墙不冲；霜月影：原地留一个分身。没学二转一点不变
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-path-second.mjs   ONLY=rules,trial 只跑一部分   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { SAVE, enter, run, shot } from "./path-bench.mjs";

const SEALS = ["metro", "wreck", "park", "garden", "power"], ALL = ["relic_none", "path_martial", "path_fire", "path_bolt", "path_second"];
const CHECKS = {
  async rules() {
    const page = await enter({ ...SAVE, seals: SEALS, gear: { path: "fire" }, gearOwned: ALL });
    const r = await page.evaluate(async () => {
      const g = window.__STARBLADE__, w = g.world, p = g.player, T = window.T, { characterStore } = await import("/src/characters.js"), { MAGIC, magicOf } = await import("/src/content/paths/magic.js"), { spiritOf, SPIRIT } = await import("/src/game/spirit.js"), { SECOND } = await import("/src/content/paths/second.js"), out = {};
      let hits = []; g.events.on("path:magic", d => hits.push(d.hits.length)); const s = () => magicOf(g), lost = e => e.maxHp - e.hp;
      const set = (hero, path, turned = true) => { characterStore.equip(hero); w.save.gear.path = path; w.save.gearOwned = turned ? w.save.gearOwned.includes("path_second") ? w.save.gearOwned : [...w.save.gearOwned, "path_second"] : w.save.gearOwned.filter(id => id !== "path_second"); p.secondAt = undefined; };
      const seeds = xs => { Object.assign(s(), { owner: w.save.gear.path, seeds: xs.map(x => ({ id: Symbol("t"), x, y: 1720, born: g.time - 1, left: MAGIC.last, lean: 0, map: w.map })), fx: [], queue: [], litAt: -1 }); hits = []; }, right = foes => g.events.emit("right", { foes });
      g.selectWeapon("katana");
      // 行者：剑意满，炸完还在；第二次一半；第三次没了。剑意没满就只有一次
      const edge = n => { spiritOf(p).n = n; spiritOf(p).t = 9; };
      for (const path of ["fire", "bolt"]) { set("kage", path); const e = T.foe(860); T.fresh(e); seeds([880]); edge(SPIRIT.kage.max); right([e]); const first = lost(e), left = s().seeds.map(o => !!o.echo); T.tick(1); edge(SPIRIT.kage.max); right([e]); const second = lost(e) - first; out[path] = [left, Math.abs(second / first - SECOND.half) < 0.03, s().seeds.length]; T.fresh(e); seeds([880]); edge(2); right([e]); out[`${path}弱`] = s().seeds.length; set("kage", path, false); T.fresh(e); seeds([880]); edge(SPIRIT.kage.max); right([e]); out[`${path}没二转`] = s().seeds.length; }
      // 行者武极：剑意满着截的，马上能再截；没满要等两秒
      let cuts = 0; g.events.on("path:clash", () => cuts++); const chop = e => { Object.assign(e, { state: "windup", stateTimer: 5, stunTimer: 0 }); T.finish(); }; const again = (n, turned) => { set("kage", "martial", turned); const e = T.foe(835); T.fresh(e); cuts = 0; edge(n); chop(e); edge(n); chop(e); return cuts; }; out.cut = [again(SPIRIT.kage.max, true), again(1, true), again(SPIRIT.kage.max, false)];
      // 剑鬼：战意过半冲到跟前；没过半不冲；隔着楼不冲
      const rush = (fury, x, y = 1720, turned = true) => { set("shura", "fire", turned); const e = T.foe(x, { y }); T.fresh(e); seeds([x]); spiritOf(p).fury = fury; spiritOf(p).t = 9; right([e]); T.tick(14); return Math.round(Math.hypot(e.x - p.x, e.y - p.y)); }; out.rush = [rush(0.9, 1060), rush(0.2, 1060), rush(0.9, 1060, 1720, false)]; const behind = (() => { for (let d = 200; d < 760; d += 20) for (let a = 0; a < 6.28; a += 0.1) { const x = 760 + Math.cos(a) * d, y = 1720 + Math.sin(a) * d; if (w.map.walkable(x, y, 22) && !w.map.sight(760, 1720, x, y)) return [x, y]; } return null; })(); out.wall = [!!behind, rush(0.9, ...behind)];
      // 霜月影：原地留一个分身，同时只有一个；小怪去打它，首领不理
      set("yuki", "fire"); const e = T.foe(900, { speed: 120, stateTimer: 0 }), boss = T.foe(960, { isBoss: true }); T.fresh(e, boss); seeds([900]); right([e]); out.shadow = [g.decoys.length, Math.round(g.decoys[0]?.x ?? 0)]; T.tick(60); seeds([900]); right([e]); out.one = g.decoys.length; T.tick(Math.ceil(SECOND.shadow * 60) + 5); out.faded = g.decoys.length; set("yuki", "fire", false); T.fresh(e); seeds([900]); right([e]); out.noShadow = g.decoys.length;
      return out;
    });
    assert.deepEqual(r.fire, [[true], true, 0]); assert.deepEqual(r.bolt, [[true], true, 0]); for (const k of ["fire弱", "bolt弱", "fire没二转", "bolt没二转"]) assert.equal(r[k], 0, k);
    assert.deepEqual(r.cut, [2, 1, 1], "武极连着截"); assert.ok(r.rush[0] < 90 && r.rush[1] > 250 && r.rush[2] > 250, `冲过去 ${r.rush}`); assert.ok(r.wall[0] && r.wall[1] > 180, `隔着楼也冲了 ${r.wall}`); assert.deepEqual(r.shadow, [1, 760]); assert.equal(r.one, 1); assert.equal(r.faded, 0); assert.equal(r.noShadow, 0);
    await page.context().close();
  },
  async trial() {
    // 四道封印、或者学了没选定：没有这场
    for (const more of [{ seals: SEALS.slice(0, 4), gear: { path: "fire" }, gearOwned: ["path_fire"] }, { seals: SEALS, gearOwned: ["path_fire"] }]) { const page = await enter({ ...SAVE, ...more }); assert.equal(await page.evaluate(() => window.__STARBLADE__.world.pathTrial.offers("second")), false); await page.context().close(); }
    const page = await enter({ ...SAVE, seals: SEALS, gear: { path: "bolt" }, gearOwned: ALL.slice(0, 4) });
    await page.evaluate(async () => { const g = window.__STARBLADE__, { FOLK } = await import("/src/world/city-data.js"); g.enemies = []; Object.assign(g.player, { x: FOLK.fortune.x, y: FOLK.fortune.y - 60, safeX: undefined }); g.camX = g.player.x; g.camY = g.player.y; for (let i = 0; i < 10; i++) { window.T.tick(1); g._render(); } });
    await page.keyboard.press("KeyG"); await page.waitForSelector(".sbdlg-opt"); assert.match(await page.locator('[data-dlg-opt="0"]').textContent(), /自己的影子/); await shot(page, "二转-对话"); await page.keyboard.press("Digit1"); await page.waitForSelector("#relic-card"); await shot(page, "二转-问话"); await page.waitForTimeout(400); await page.click("#relic-wear");
    const r = await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world, t = w.pathTrial, p = g.player, T = window.T, lord = t.foes[0], out = { type: lord.type, lent: t.lent, path: w.save.gear.path, apart: Math.round(Math.hypot(lord.x - p.x, lord.y - p.y)), name: g.currentBossName };
      p.invuln = 99; for (let i = 0; i < 260; i++) { T.tick(1); p.invuln = 99; if (i % 4 === 0) g._render(); } out.alive = [t.running, lord.hp === lord.maxHp]; return out;
    });
    await shot(page, "二转-打影子");
    assert.equal(r.type, "lord_mirror"); assert.equal(r.lent, null); assert.ok(r.apart > 120, `贴脸 ${r.apart}`); assert.equal(r.name, "倒影自我"); assert.deepEqual(r.alive, [true, true]);
    const won = await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world, t = w.pathTrial, p = g.player, T = window.T, out = {}; w.call(t.foes[0], "rusher", 2); const helpers = g.enemies.filter(e => e.caller).length; p.invuln = 0; g.damagePlayer(99999, p.x + 50, p.y); T.tick(1); out.fall = [helpers > 0, w.down, t.running, g.enemies.filter(e => e.caller).length, t.foes.length, p.hp === p.maxHp];
      const lord = t.foes[0]; for (let i = 0; i < 400 && lord.hp > 0; i++) { p.invuln = 9; /* 修罗的首领残血会护住一阵 */ lord.staggerTimer = 3; g.damageEnemy(lord, 1e7, false, 0, 0); T.tick(2); } for (let i = 0; i < 120 && !document.getElementById("relic-card"); i++) T.tick(1); return { ...out, card: document.getElementById("relic-name")?.textContent, buttons: document.querySelectorAll(".relic-pick button").length, stored: JSON.parse(localStorage.getItem("starblade_adventure_v1")).gearOwned.includes("path_second"), left: g.enemies.filter(e => e.isBoss && e.type === "lord_mirror").length };
    });
    assert.deepEqual(won.fall, [true, 0, true, 0, 1, true]); assert.equal(won.card, "余势"); assert.equal(won.buttons, 1); assert.ok(won.stored); assert.equal(won.left, 0); await shot(page, "二转-学会"); await page.waitForTimeout(400); await page.keyboard.press("Tab"); await page.keyboard.press("Enter"); assert.equal(await page.evaluate(() => !!document.getElementById("relic-card")), false); 
    await page.evaluate(() => { const g = window.__STARBLADE__; g.enemies = []; window.T.tick(5); }); await page.keyboard.press("Escape"); await page.waitForSelector('#pause-gear [data-slot="path"]'); assert.match(await page.textContent('#pause-gear [data-slot="path"]'), /二转「余势」/); await shot(page, "二转-身上带着"); await page.context().close();
  },
};
await run(CHECKS, "二转通过：三个角色乘三条转职各有各的用处，没学的一点不变；和影子打一场，倒下重来，帮手一起散，赢了存好再亮卡");
