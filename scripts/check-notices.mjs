// 提示排队和系统出场顺序。node scripts/check-notices.mjs
import { stepIndex } from "../src/world/chapter-ids.js";
import assert from "node:assert/strict";
import { NoticeQueue } from "../src/notices.js";
import { isReady, isColdPlace, isColdSpot } from "../src/world/pacing.js";

let time = 0, busy = false;
const shown = [], queue = new NoticeQueue({ show: o => shown.push(o.title), hide() {}, isBusy: () => busy, now: () => time });
const pass = seconds => { for (let i = 0; i < seconds * 10; i++) { time += 0.1; queue.tick(); } };

queue.push({ title: "一" }); queue.push({ title: "二" }); queue.push({ title: "一" });
assert.deepEqual(shown, ["一"], "同时出现了不止一条");
pass(4); assert.deepEqual(shown, ["一", "二"], "第二条没有接着出，或重复的没有合并");
pass(5); queue.push({ title: "升级" }, "quiet"); assert.equal(shown.length, 2, "刚提示完，次要消息又冒出来了");
pass(15); queue.push({ title: "升级" }, "quiet"); assert.equal(shown.at(-1), "升级", "空闲时次要消息也没出");
pass(20); busy = true; queue.push({ title: "发现秘宝" }); queue.push({ title: "升级二" }, "quiet"); pass(5);
assert.equal(shown.at(-1), "升级", "打斗中弹出了提示");
busy = false; pass(1); assert.equal(shown.at(-1), "发现秘宝", "打完以后没有补上");
pass(20); busy = true; queue.push({ title: "等太久" }); pass(16); assert.equal(shown.at(-1), "等太久", "一直打斗时提示永远不出");

queue.push({ title: "上一局的" }); queue.push({ title: "也是上一局的" }); queue.clear(); assert.equal(queue.idle, true, "回标题后还排着上一局的提示");
queue.push({ title: "新的一局" }); busy = false; pass(1); assert.equal(shown.at(-1), "新的一局", "清空以后新提示出不来");

// 暂停：没看完的先收好，继续以后重新出，一条都不丢；暂停页里新冒出来的照常
queue.clear(); pass(20); const from = shown.length; queue.push({ title: "看到一半" }); queue.push({ title: "还没轮到" }); pass(1); queue.park(); assert.equal(queue.idle, true, "暂停了提示还亮着"); pass(30);
queue.push({ title: "暂停页里的" }); pass(5); queue.unpark(); pass(8); assert.deepEqual(shown.slice(from), ["看到一半", "暂停页里的", "看到一半", "还没轮到"], "暂停以后提示丢了或者乱了");

const at = (save, player = {}, world = {}) => ({ player, world: { map: { id: "city" }, fighting: false, ...world, save: { keys: [], ch1Step: 0, ch1Done: false, ...save } } });
assert.equal(isReady(at({}), "streetEvents"), false); assert.equal(isReady(at({ ch1Step: stepIndex("shop") }), "streetEvents"), false); assert.equal(isReady(at({ ch1Step: stepIndex("lantern") }), "streetEvents"), false, "第一个首领还没打，街头事件就冒出来了"); assert.equal(isReady(at({ ch1Step: stepIndex("north") }), "streetEvents"), true); assert.equal(isReady(at({ ch1Step: stepIndex("lantern"), known: ["streetEvents"] }), "streetEvents"), true, "旧档已经有的又没了");
assert.equal(isReady(at({}), "alarm"), false); assert.equal(isReady(at({ keys: ["harbor"] }), "alarm"), true);
assert.equal(isReady(at({ ch1Done: true }), "sideTools"), false); assert.equal(isReady(at({ keys: ["harbor", "market"] }), "sideTools"), true);
assert.equal(isReady(at({ ch1Step: stepIndex("north") }, {}, { map: { id: "temple" } }), "streetEvents"), false, "街头事件跑到城外去了");
assert.equal(isReady(at({ keys: ["harbor", "market"] }, {}, { fighting: true }), "sideTools"), false, "首领战里冒出用法提示");
assert.equal(isReady({ world: null }, "alarm"), true, "竞技场不该受影响");
assert.equal(isColdPlace(at({})), false); assert.equal(isColdPlace(at({}, { inCold: true })), true); assert.equal(isColdPlace({ world: null }), true);
const town = { id: "city", area: x => (x < 100 ? "ice" : "harbor") };
assert.equal(isColdSpot(town, 50, 0), true); assert.equal(isColdSpot(town, 500, 0), false, "雨港的精英会带冰系词缀"); assert.equal(isColdSpot({ id: "garden", area: () => "garden" }, 0, 0), false);
console.log("提示排队和系统出场顺序检查通过");
