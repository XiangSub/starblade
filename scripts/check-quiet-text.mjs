// 飘字：招式名每种最多喊三次；会影响决定的信息一直显示；字号跟着屏幕走，不会糊满画面
import assert from "node:assert/strict";
const pen = new Proxy({}, { get: (o, k) => o[k] ?? (() => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.window = globalThis; globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen }) };
const { VfxManager } = await import("../src/vfx.js").then(m => ({ VfxManager: Object.values(m).find(v => typeof v === "function" && v.prototype?.addText) }));
const v = new VfxManager(1440, 860), say = (text, size) => { v.texts.length = 0; v.addText(0, 0, text, "#fff", size); return v.texts[0]; };
const heard = text => Array.from({ length: 6 }, () => !!say(text, 19)).filter(Boolean).length;
assert.equal(heard("居合拔刀斩!"), 3, "同一招名喊个不停"); assert.equal(heard("影钉锁定!"), 3);
for (const text of ["!", "轨道轰炸锁定!", "机库蜂群弹射!", "盾 星盾抵挡!", "空投：医疗箱!", "弹反!!", "破防 2.5×!", "+20 生命", "坠落深渊 -10", "铁门已解锁!", "+15能量", "-12", "38!"]) assert.equal(heard(text), 6, `有用的信息被收掉了：${text}`);
// 一群怪一起叫，只算喊了一次；没显示出来的不算
v.heard.clear(); for (let i = 0; i < 5; i++) v.addText(0, 0, "回旋投锤!!", "#fff", 19); assert.equal(heard("回旋投锤!!"), 2, "没冒出来的也被算成喊过了");
v.shoutSize = 11; assert.ok(say("弹反!!", 23).size <= 15, "大字还是太大"); assert.ok(say("+20 生命", 12).size >= 9, "字小得看不清"); assert.equal(say("38!", 24).size, 24, "伤害数字不该跟着改");
// 破墙的圈和字只在裂墙旁边出；平时按着左键打怪，主角身上不该套着黄圈
globalThis.addEventListener ||= () => {}; globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
const { WallBreaker, BREAKABLE_WALLS, wallCenter } = await import("../src/world/wall-breaker.js"), nearWall = WallBreaker.prototype.nearWall, [wx, wy] = wallCenter(BREAKABLE_WALLS[0]);
const at = (x, y, save = {}, active = true, id = "city") => nearWall.call({ adv: { active, map: { id }, save }, game: { sandbox: false } }, { x, y });
assert.deepEqual([at(wx, wy - 60), at(wx + 400, wy + 400), at(wx, wy - 60, { brokenWalls: [BREAKABLE_WALLS[0].id] }), at(wx, wy, {}, true, "metro"), at(wx, wy, {}, false)], [true, false, false, false, false]);
console.log("飘字检查通过：招式名喊三次就收，要紧的信息一直在，字号有上限。");
