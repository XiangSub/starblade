// 首领回忆：打倒过的首领，回到原地按 G 再打一场。记最快用时；不掉钥匙、不涨等级、不给星尘；倒下原地站起来、不算倒下；没打过的、钥匙还在地上的不出现；城外也一样
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-rematch.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { SAVE, enter, run, shot } from "./path-bench.mjs";

await run({
  async city() {
    const page = await enter({ ...SAVE, keys: ["harbor", "market"], xp: 3000 }, "normal");
    const r = await page.evaluate(async () => {
      const g = window.__STARBLADE__, w = g.world, p = g.player, T = window.T, m = w.rematch, { KEYS } = await import("/src/world/city-data.js"), out = {}, at = id => { const k = KEYS.find(o => o.id === id); g.enemies = g.enemies.filter(e => e.isLord); Object.assign(p, { x: k.x + 30, y: k.y, safeX: undefined, invuln: 9 }); g.camX = p.x; g.camY = p.y; w.fight.update = () => {}; T.tick(3); return m.near?.id ?? null; };
      g.meta.unlockAchievement = () => {}; /* 连击成就会给一次星尘，不算重打给的 */ out.notYet = at("forge"); g.enemies = []; const own = w._onKill; w._onKill = () => {}; g.events.emit("kill", { enemy: { isLord: true, key: { id: "harbor" } } }); w._onKill = own; /* 只看「刚打倒」这一条，掉钥匙那些不用跟着来 */ out.justWon = at("harbor"); w.rematch.fresh = { map: null, ids: [] }; out.here = at("harbor"); for (let i = 0; i < 260; i++) { T.tick(1); if (i % 4 === 0) g._render(); } return out;
    });
    assert.equal(r.notYet, null, "没打过的首领也能重打"); assert.equal(r.justWon, null, "刚打倒就叫人再打一场"); assert.equal(r.here, "harbor"); await shot(page, "回忆-提示"); await page.keyboard.press("KeyG");
    const fight = await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world, p = g.player, T = window.T, m = w.rematch, out = { type: m.foe?.type, apart: Math.round(Math.hypot(p.x - m.foe.x, p.y - m.foe.y)), goal: w.guide.buildObjective().title, falls: w.save.falls, level: w.growth.level, xp: w.save.xp, shards: g.meta.data.shards, keys: w.save.keys.length };
      for (let i = 0; i < 230; i++) { p.invuln = 9; T.tick(1); if (i % 5 === 0) g._render(); } out.time = m.time > 3; w.call(m.foe, "rusher", 2);
      // 倒下：首领和帮手散掉，人在原地满血，不算倒下
      const where = [Math.round(p.x), Math.round(p.y)]; p.invuln = 0; g.damagePlayer(99999, p.x + 40, p.y); T.tick(1); out.fall = [m.running, g.enemies.filter(e => e.isLord || e.caller).length, w.down, w.save.falls - out.falls, p.hp === p.maxHp, Math.hypot(p.x - where[0], p.y - where[1]) < 20]; return out;
    });
    await shot(page, "回忆-开打"); assert.equal(fight.type, "lord_harbor"); assert.ok(fight.apart > 120, `贴脸 ${fight.apart}`); assert.match(fight.goal, /再打一场/); assert.ok(fight.time); assert.deepEqual(fight.fall, [false, 0, 0, 0, true, true]);
    const won = await page.evaluate(async was => {
      const g = window.__STARBLADE__, w = g.world, p = g.player, T = window.T, m = w.rematch, { KEYS } = await import("/src/world/city-data.js"), k = KEYS[0], out = { times: [] };
      for (const secs of [3, 1, 2]) { Object.assign(p, { x: k.x + 30, y: k.y, safeX: undefined }); g.enemies = []; T.tick(3); m.talk(); for (let i = 0; i < secs * 60; i++) { p.invuln = 9; T.tick(1); } const foe = m.foe; for (let i = 0; i < 60 && foe.hp > 0; i++) { foe.staggerTimer = 3; g.damageEnemy(foe, 1e8, false, 0, 0); p.invuln = 9; T.tick(1); } T.tick(3); out.times.push(w.save.rematch.harbor); }
      return { ...out, running: m.running, drops: w.drops.length, same: [w.save.keys.length === was.keys, w.growth.level === was.level, g.meta.data.shards === was.shards], stored: JSON.parse(localStorage.getItem("starblade_adventure_v1")).rematch.harbor, others: Object.keys(w.save.rematch) };
    }, fight);
    assert.ok(won.times[0] > 2 && won.times[1] < won.times[0] && won.times[2] === won.times[1], `最快用时 ${won.times}`); assert.equal(won.running, false); assert.equal(won.drops, 0, "又掉了一把钥匙"); assert.deepEqual(won.same, [true, true, true], "重打给了奖励"); assert.equal(won.stored, won.times[1]); assert.deepEqual(won.others, ["harbor"]);
    // 走远了自己散
    assert.deepEqual(await page.evaluate(async () => { const g = window.__STARBLADE__, w = g.world, p = g.player, T = window.T, { KEYS } = await import("/src/world/city-data.js"); Object.assign(p, { x: KEYS[0].x + 30, y: KEYS[0].y, safeX: undefined }); g.enemies = []; T.tick(3); w.rematch.talk(); T.tick(2); const on = w.rematch.running; Object.assign(p, { x: 2400, y: 1720, safeX: undefined }); T.tick(2); return [on, w.rematch.running]; }), [true, false]);
    await page.context().close();
  },
  async region() {
    const page = await enter({ ...SAVE, seals: ["metro"], map: "metro", been: ["city", "metro"], tasks: { metro: [0, 1, 2, 3, 4, 5] } }, "normal");
    const r = await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world, p = g.player, T = window.T, [k] = w.map.lords; g.enemies = []; Object.assign(p, { x: k.x + 20, y: k.y, safeX: undefined, invuln: 9 }); T.tick(3); const near = w.rematch.near?.id; w.rematch.talk(); const foe = w.rematch.foe; for (let i = 0; i < 90; i++) { p.invuln = 9; T.tick(1); } for (let i = 0; i < 60 && foe.hp > 0; i++) { foe.staggerTimer = 3; g.damageEnemy(foe, 1e8, false, 0, 0); T.tick(1); } T.tick(3); return [w.map.id, near, foe.type, w.save.seals.length, w.drops.length, w.save.rematch.metro > 0]; });
    assert.deepEqual(r, ["metro", "metro", "lord_metro", 1, 0, true]); await page.context().close();
  },
}, "首领回忆通过：打倒过的能再打，记最快用时，不给奖励、不影响主线，倒下原地站起来");
