// 五个存档位的存取：换档、新建、删除、找回；哪一步写不进去都要原样退回，两档的东西不能串
// node scripts/check-save-slots.mjs
import assert from "node:assert/strict";
import { ACTIVE_KEY, SLOTS, activeSlot, deleteSlot, entriesOf, fillSlots, firstEmpty, spareSlots, recoverSwitch, switchSlot, undoDelete, trashed } from "../src/save-slots.js";

// 假的 localStorage：能指定第几次写入开始就写不进去，也能中途「断电」
class Shelf {
  constructor(data = {}) { this.map = new Map(Object.entries(data)); this.room = Infinity; }
  get length() { return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { if (this.room-- <= 0) { if (this.dies) throw new PowerCut(); throw Object.assign(Error("满了"), { name: "QuotaExceededError" }); } this.map.set(k, String(v)); }
  removeItem(k) { if (this.dead) throw new PowerCut(); this.map.delete(k); }
  dump() { return Object.fromEntries([...this.map].sort()); }
}
class PowerCut extends Error {}
const save = step => JSON.stringify({ ch1Step: step, keys: [], seals: [], lesson: "done", introSeen: true });
const A = { starblade_adventure_v1: save(9), starblade_character_v1: '{"active":"shura"}', starblade_save: '{"data":{"techTree":{"shards":300}}}', starblade_adventure_history: "[1]", starblade_settings_v1: '{"volume":3}', starblade_error_log_v1: "[]" };
const shared = o => Object.fromEntries(Object.entries(o).filter(([k]) => ["starblade_settings_v1", "starblade_error_log_v1"].includes(k)));

// 旧玩家什么都没有做：自动算 1 号位，一个字都没动
{ const s = new Shelf(A); assert.equal(activeSlot(s), 1); assert.deepEqual(s.dump(), new Shelf(A).dump()); assert.equal(firstEmpty(s), 2); assert.equal(SLOTS, 5); }

// 开新档：旧的收好，新的是空的，音量键位两档共用；换回来一个字不差
{
  const s = new Shelf(A); switchSlot(2, { fresh: true }, s); assert.equal(activeSlot(s), 2);
  assert.deepEqual(Object.fromEntries(Object.entries(s.dump()).filter(([k]) => k.startsWith("starblade_"))), shared(A), "新档里有旧档的东西");
  assert.deepEqual(entriesOf(1, s), Object.fromEntries(Object.entries(A).filter(([k]) => !(k in shared(A)))));
  s.setItem("starblade_adventure_v1", save(2)); s.setItem("starblade_fishing_v1", "x"); s.setItem("starblade_settings_v1", '{"volume":9}');
  switchSlot(1, {}, s); assert.equal(s.getItem("starblade_fishing_v1"), null, "二档的东西串到一档"); assert.equal(s.getItem("starblade_settings_v1"), '{"volume":9}', "设置应该共用");
  for (const [k, v] of Object.entries(A)) if (!(k in shared(A))) assert.equal(s.getItem(k), v, `${k} 换回来不一样`);
  switchSlot(2, {}, s); assert.equal(s.getItem("starblade_adventure_v1"), save(2)); assert.equal(s.getItem("starblade_fishing_v1"), "x");
}

// 满了：每一次写入都试一遍失败，结果要么完全换好，要么和原来一字不差
{
  const make = () => { const s = new Shelf(A); switchSlot(2, { fresh: true }, s); s.setItem("starblade_adventure_v1", save(2)); s.setItem("starblade_fishing_v1", "x"); return s; };
  let fails = 0;
  for (let n = 0; n < 40; n++) {
    const s = make(), before = s.dump(); s.room = n; let threw = false;
    const real = s.setItem.bind(s); let failed = false; s.setItem = (k, v) => { if (failed) { s.map.set(k, String(v)); return; } try { real(k, v); } catch (e) { failed = true; throw e; } }; // 腾出地方以后，退回去是写得进的
    try { switchSlot(1, {}, s); } catch { threw = true; fails++; }
    if (threw) { assert.deepEqual(s.dump(), before, `第 ${n} 次写不进，没有退回原样`); assert.equal(activeSlot(s), 2); } else assert.equal(activeSlot(s), 1);
  }
  assert.ok(fails >= 4, `只碰到 ${fails} 次失败`);
}

// 换到一半断电：下次打开，两档都还在
for (let n = 1; n < 12; n++) {
  const s = new Shelf(A); switchSlot(2, { fresh: true }, s); s.setItem("starblade_adventure_v1", save(2)); s.setItem("starblade_fishing_v1", "x");
  s.room = n; s.dies = true; const set = s.setItem.bind(s); s.setItem = (k, v) => { try { set(k, v); } catch (e) { s.dead = true; throw e; } };
  let cut = false; try { switchSlot(1, {}, s); } catch (e) { cut = e instanceof PowerCut; }
  Object.assign(s, { room: Infinity, dies: false, dead: false }); delete s.setItem; recoverSwitch(s);
  if (!cut) continue;
  const now = activeSlot(s), one = entriesOf(1, s), two = entriesOf(2, s); assert.ok([1, 2].includes(now));
  assert.equal(one.starblade_adventure_v1, save(9), `第 ${n} 次写入时断电，一档丢了`); assert.equal(two.starblade_adventure_v1, save(2), `第 ${n} 次写入时断电，二档丢了`); assert.equal(two.starblade_fishing_v1, "x"); assert.equal(one.starblade_fishing_v1, undefined);
}

// 删除：删别的档、删正在玩的档，都能找回一次；位子被占了就放到下一个空位
{
  const s = new Shelf(A); switchSlot(3, { fresh: true }, s); s.setItem("starblade_adventure_v1", save(4));
  deleteSlot(1, s); assert.deepEqual(entriesOf(1, s), {}); assert.equal(trashed(s)?.slot, 1); assert.equal(undoDelete(s), 1); assert.equal(entriesOf(1, s).starblade_adventure_v1, save(9)); assert.equal(trashed(s), null);
  deleteSlot(3, s); assert.equal(activeSlot(s), 3); assert.equal(s.getItem("starblade_adventure_v1"), null); assert.equal(s.getItem("starblade_settings_v1"), A.starblade_settings_v1, "删档把设置也删了");
  s.setItem("starblade_adventure_v1", save(1)); assert.equal(undoDelete(s), 2, "位子被占了，应该放到下一个空位"); assert.equal(entriesOf(2, s).starblade_adventure_v1, save(4)); assert.equal(entriesOf(3, s).starblade_adventure_v1, save(1));
}

// 坏掉的一包：不许换过去，现在这档不动
{ const s = new Shelf(A); s.setItem("starblade@slot/4", "{坏的"); const before = s.dump(); assert.throws(() => switchSlot(4, {}, s)); assert.deepEqual(s.dump(), before); assert.equal(firstEmpty(s), 2); assert.equal(entriesOf(4, s), null, "坏的要和空的分得开"); }
{ const s = new Shelf({ ...A, [ACTIVE_KEY]: "99" }); assert.equal(activeSlot(s), 1); assert.throws(() => switchSlot(6, { fresh: true }, s)); }
// 导入到空位：正在玩的和有人的都不动；画质音量不跟着进来；写到一半满了，前面放好的也拿走
{
  const s = new Shelf(A); switchSlot(3, { fresh: true }, s); s.setItem("starblade_adventure_v1", save(4)); assert.deepEqual(spareSlots(s), [2, 4, 5]);
  const incoming = step => ({ starblade_adventure_v1: save(step), starblade_fishing_v1: "鱼", starblade_settings_v1: '{"volume":1}' }), before = s.dump();
  for (const n of [1, 3, 6]) assert.throws(() => fillSlots([{ n, entries: incoming(1) }], s), /有人/); assert.throws(() => fillSlots([{ n: 2, entries: incoming(1) }, { n: 2, entries: incoming(2) }], s)); assert.deepEqual(s.dump(), before);
  fillSlots([{ n: 2, entries: incoming(6) }, { n: 5, entries: incoming(7) }], s);
  assert.deepEqual(entriesOf(2, s), { starblade_adventure_v1: save(6), starblade_fishing_v1: "鱼" }); assert.equal(entriesOf(5, s).starblade_adventure_v1, save(7));
  assert.equal(activeSlot(s), 3); assert.equal(s.getItem("starblade_adventure_v1"), save(4)); assert.equal(entriesOf(1, s).starblade_adventure_v1, save(9)); assert.equal(s.getItem("starblade_settings_v1"), A.starblade_settings_v1, "导入把音量也换了");
  const full = new Shelf(A), clean = full.dump(), real = full.setItem.bind(full); let n = 0; full.setItem = (k, v) => { if (++n === 2) throw Object.assign(Error("满了"), { name: "QuotaExceededError" }); real(k, v); };
  assert.throws(() => fillSlots([{ n: 2, entries: incoming(1) }, { n: 4, entries: incoming(2) }], full)); assert.deepEqual(full.dump(), clean, "放到一半失败，没有收回来");
}
console.log("ok 五个存档位：换档、新建、删除、找回都对，写不进和断电都不丢档，设置共用");
