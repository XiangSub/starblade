// 装过旧版的电脑第一次打开新版：从头开始，旧进度在备份里；只做一次，不会每次都清
import assert from "node:assert/strict";
globalThis.location = { hostname: "x" }; globalThis.window = globalThis; globalThis.addEventListener = () => {}; globalThis.document = { getElementById: () => null, createElement: () => ({ style: {}, getContext: () => null }), addEventListener() {} };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { startNewEra } = await import("../src/new-era.js");
const SAVE = "starblade_adventure_v1", BACKUP = "starblade_adventure_backup";
const box = start => { const m = new Map(Object.entries(start)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), m }; };
const old = JSON.stringify({ keys: ["harbor"], ch1Step: 5, seals: [] });
let s = box({ [SAVE]: old });
assert.equal(startNewEra(s, "starblade"), true); assert.equal(s.m.has(SAVE), false, "旧进度还在，没有从头开始"); assert.equal(s.m.get(BACKUP), old, "旧进度没有备份");
s.setItem(SAVE, JSON.stringify({ keys: [], ch1Step: 2 })); assert.equal(startNewEra(s, "starblade"), false); assert.ok(s.m.has(SAVE), "第二次打开又把新进度清了");
s = box({}); assert.equal(startNewEra(s, "ensis.pages.dev"), false); assert.equal(s.m.has(BACKUP), false, "全新的电脑不该多出备份");
s = box({ [SAVE]: old }); assert.equal(startNewEra(s, "127.0.0.1"), false); assert.ok(s.m.has(SAVE), "本机开发的存档被动了");
s = box({ [SAVE]: "{坏了" }); assert.equal(startNewEra(s, "starblade"), true); assert.equal(s.m.get(BACKUP), "{坏了");
s = box({ [SAVE]: old }); s.setItem = () => { throw Error("满了"); }; console.error = () => {}; assert.equal(startNewEra(s, "starblade"), false); assert.ok(s.m.has(SAVE), "写不进备份时丢了进度");
console.log("新开局检查通过：旧进度进备份，只做一次，写不进去时原样不动。");
