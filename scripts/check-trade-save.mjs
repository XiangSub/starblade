// 花星尘和拿东西是一笔：要么两边都存进去，要么两边都不动。存到一半关掉游戏，下次打开退回买之前
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-trade-save.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { JOURNAL_KEY, recoverInterrupted, writeTogether } from "../src/save-journal.js";

// 一、不开浏览器：写第几次时失败，都得原样退回
const store = (entries, failAt = Infinity) => {
  const m = new Map(Object.entries(entries)); let writes = 0;
  return { m, getItem: k => m.get(k) ?? null, removeItem: k => m.delete(k), setItem(k, v) { if (++writes === failAt) throw Error("空间不足"); m.set(k, v); } };
};
const START = { starblade_save: "钱100", starblade_adventure_v1: "空手", other: "不相干" }, trade = s => () => { s.setItem("starblade_save", "钱40"); s.setItem("starblade_adventure_v1", "护板"); };
for (const failAt of [1, 2, 3]) { const s = store(START, failAt); assert.equal(writeTogether(trade(s), s), false); assert.deepEqual(Object.fromEntries(s.m), START, `第 ${failAt} 次写入失败后没有退回`); }
{ const s = store(START); assert.equal(writeTogether(trade(s), s), true); assert.deepEqual(Object.fromEntries(s.m), { ...START, starblade_save: "钱40", starblade_adventure_v1: "护板" }); }
{ // 存完钱、还没存东西时断电
  const s = store(START); let caught = null; const cut = { ...s, setItem(k, v) { if (k === "starblade_adventure_v1") caught = new Map(s.m); s.setItem(k, v); } }; writeTogether(trade(cut), cut);
  const after = store(Object.fromEntries(caught)); assert.equal(after.getItem("starblade_save"), "钱40"); assert.equal(recoverInterrupted(after), true); assert.deepEqual(Object.fromEntries(after.m), START); assert.equal(recoverInterrupted(after), false, "没有中断过也去恢复");
}
{ const s = store({ ...START, [JOURNAL_KEY]: "{坏了" }); assert.equal(recoverInterrupted(s), false); assert.deepEqual(Object.fromEntries(s.m), START, "坏掉的记录动了存档"); }

// 二、真游戏里逐处试
const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), errors = []; page.on("pageerror", e => errors.push(e.message));
  const enter = async () => { await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForTimeout(400); await page.evaluate(() => { const g = window.__STARBLADE__; g._loop = () => {}; g.world.skipAreaEntry(); }); };
  await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Done: true, ch1Step: 16, ch1Plan: 2, keys: ["harbor"], shrine: "harbor", visitedShrines: ["harbor"] })); });
  await enter();
  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, put = Storage.prototype.setItem, out = {}, KEYS = ["starblade_save", "starblade_adventure_v1"];
    let broken = ""; Storage.prototype.setItem = function (k, v) { if (k === broken) throw new DOMException("空间不足", "QuotaExceededError"); return put.call(this, k, v); };
    const { ACTIVE_ITEMS } = await import("/src/world/active-items.js"), { GEAR_CATALOG } = await import("/src/world/gear.js"), { WEAPON_TREES } = await import("/src/world/move-tree.js"), { BREAKABLE_WALLS } = await import("/src/world/wall-breaker.js"), { SIDE_QUESTS } = await import("/src/world/side-quests.js"), said = []; g.ui.showToast = (...a) => said.push(a.join(" "));
    const [slot, hat] = Object.entries(GEAR_CATALOG).flatMap(([slot, list]) => list.map(d => [slot, d])).find(([, d]) => d.cost > 0), move = WEAPON_TREES.katana[0].id;
    const buys = { 商店: () => w.shop.buy("armor_plate"), 锻造: () => w.smithy.forge("blade"), 招式: () => w.moveTree.unlock("katana", move), 装备: () => w.gear.buyOrEquip(slot, hat.id), 道具: () => w.items.buyItem(ACTIVE_ITEMS.find(o => o.cost > 0).id) };
    const memory = () => JSON.stringify([g.meta.data.shards, w.save, p.maxHp, +p.dmgMult.toFixed(4)]), disk = () => JSON.stringify(KEYS.map(k => localStorage.getItem(k)).concat(localStorage.getItem("starblade_tx")));
    g.meta.data.shards = 5000; g.meta.save(); w._persist();
    for (const [name, buy] of Object.entries(buys)) {
      const row = (out[name] = {});
      for (const key of KEYS) { const m = memory(), d = disk(); said.length = 0; broken = key; const got = buy(); broken = ""; row[key] = { 返回: got, 内存: memory() === m, 磁盘: disk() === d, 提示: said.join("；") }; }
      const before = g.meta.data.shards; row.正常 = { 返回: buy(), 花了: before - g.meta.data.shards };
    }
    // 领奖励：存不进去时先记在这一局里，磁盘上两边都没动，下次还能再领
    const rewards = { 主线: () => { w.save.ch1Done = false; w.save.ch1Step = 1; w.story._advance(); }, 破墙: () => w.wallBreaker.shatterWall(BREAKABLE_WALLS[0]), 支线: () => w.sideQuests.complete(SIDE_QUESTS[0].id) };
    out.奖励 = {}; for (const [name, claim] of Object.entries(rewards)) { const had = g.meta.data.shards, d = disk(); broken = KEYS[1]; claim(); broken = ""; out.奖励[name] = { 到手: g.meta.data.shards - had, 磁盘: disk() === d }; }
    // 涂装、伴侣机、天赋也一样
    const { skinStore, SKINS } = await import("/src/skins.js"), { droneStore, DRONES } = await import("/src/companion.js"), skin = SKINS.find(o => o.cost > 0 && !skinStore.isUnlocked(o.id)), drone = DRONES.find(o => o.cost > 0 && !droneStore.isUnlocked(o.id));
    out.解锁 = {}; for (const [name, unlock, has] of [["涂装", () => skinStore.unlockWithMeta(skin.id, g.meta), () => skinStore.isUnlocked(skin.id)], ["伴侣机", () => droneStore.unlockWithMeta(drone.id, g.meta), () => droneStore.isUnlocked(drone.id)], ["天赋", () => g.meta.buyTalent("vitality"), () => g.meta.getTalentRank("vitality") > 0]]) { const had = g.meta.data.shards, d = disk(); broken = KEYS[0]; const got = unlock(); broken = ""; out.解锁[name] = [got, has(), g.meta.data.shards === had, disk() === d, unlock(), has(), g.meta.data.shards < had]; }
    // 材料集市、铁匠任务线：钱、材料、任务各存各的，哪一份写不进去都要全部退回，也要说清楚
    const market = window.__STARBLADE_MAT_MARKET__, quest = window.__STARBLADE_BLACKSMITH_QUEST__, foundry = window.__STARBLADE_FOUNDRY__.store, { strongholdStore } = await import("/src/stronghold.js"), { MARKET_CATALOG } = await import("/src/material-market.js"), { getActiveQuestStep } = await import("/src/blacksmith-quest.js");
    const ore = MARKET_CATALOG.find(o => o.source === "forge").id, STORES = ["starblade_save", "starblade_foundry_v1", "starblade_stronghold_v1", "starblade_material_market_v1", "starblade_blacksmith_quest_v1"];
    foundry.data.materials[ore] = 9; foundry.save(); quest.store.data.progress = getActiveQuestStep(quest.store.data).target; quest.store.save(); market.store.save(); strongholdStore.save();
    const all = () => JSON.stringify([g.meta.data.shards, foundry.data.materials, strongholdStore.data.materials, market.store.data, quest.store.data]), files = () => JSON.stringify(STORES.map(k => localStorage.getItem(k)).concat(localStorage.getItem("starblade_tx")));
    out.材料 = {}; for (const [name, act, keys] of [["卖成星尘", () => market.sell(ore, 2), [0, 1, 3]], ["卖成建材", () => market.sell(ore, 2, "build"), [1, 2, 3]], ["铁匠任务", () => quest.claim(), [0, 1, 4]]]) {
      const bad = []; for (const key of keys.map(i => STORES[i])) { const m = all(), d = files(); broken = key; const got = act(); broken = ""; const say = name === "铁匠任务" ? quest._lastMsg : market._lastMsg; if (got.ok || all() !== m || files() !== d || !/没有/.test(say)) bad.push(`${key} ok=${got.ok} 内存${all() === m} 磁盘${files() === d} ${say}`); }
      const m = all(), done = act(); out.材料[name] = { bad, ok: done.ok && all() !== m };
    }
    w._persist(); g.meta.save(); out.剩 = g.meta.data.shards; out.买到 = [w.save.bought.armor_plate, w.save.smithy.blade, w.save.moveTree.katana?.includes(move), w.save.gearOwned.includes(hat.id)];
    // 存到一半关掉：钱已经写进去，东西还没有
    const old = KEYS.map(k => [k, localStorage.getItem(k)]); put.call(localStorage, "starblade_tx", JSON.stringify(old)); g.meta.data.shards -= 60; g.meta.save(); w._persist = () => {}; g.meta.save = () => true; return out;
  });
  for (const [name, row] of Object.entries(result).filter(([, r]) => r?.正常)) {
    for (const key of ["starblade_save", "starblade_adventure_v1"]) { const r = row[key]; assert.equal(r.返回, false, `${name}：${key} 没存进去，却说买到了`); assert.ok(r.内存, `${name}：${key} 失败后，手上的钱或东西变了`); assert.ok(r.磁盘, `${name}：${key} 失败后，存档变了`); assert.match(r.提示, /没有扣/, `${name}：失败了没告诉玩家`); assert.doesNotMatch(r.提示, /已购入|锻造完成|解锁招式|已装备|购入道具/); }
    assert.equal(row.正常.返回, true, `${name} 正常时买不了`); assert.ok(row.正常.花了 > 0);
  }
  for (const [name, r] of Object.entries(result.奖励)) { assert.ok(r.到手 > 0, `${name} 的奖励没给`); assert.ok(r.磁盘, `${name}：奖励只存了一半`); }
  for (const [name, r] of Object.entries(result.解锁)) assert.deepEqual(r, [false, false, true, true, true, true, true], `${name} 没存进去时处理不对：${r}`);
  for (const [name, r] of Object.entries(result.材料)) { assert.deepEqual(r.bad, [], `${name}：存一半失败没有全部退回`); assert.ok(r.ok, `${name} 正常时做不成`); }
  assert.ok(result.买到.every(Boolean), `买到的东西没记上：${result.买到}`);
  await enter(); const back = await page.evaluate(() => [window.__STARBLADE__.meta.data.shards, localStorage.getItem("starblade_tx"), window.__STARBLADE__.world.save.bought.armor_plate]);
  assert.deepEqual(back, [result.剩, null, 1], "上次存到一半关掉，重开后没有退回买之前"); assert.deepEqual(errors, []);
  console.log(`ok 五处买卖、材料集市和铁匠任务、${Object.keys(result.奖励).length} 处奖励：存一半失败都原样退回，也告诉了玩家；中途关掉重开退回买之前`);
} finally { await browser.close(); server.close(); }
