// 分区配乐：下一首排在小节线上，还没响就走回原来的区，不能算出负的播放位置（浏览器会报错，弹出全屏的错误自救）
// node scripts/check-score-switch.mjs
import assert from "node:assert/strict";
import { Score } from "../src/world/score.js";

const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setValueCurveAtTime() {}, cancelScheduledValues() {}, cancelAndHoldAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
const starts = [], ctx = {
  currentTime: 100, destination: {},
  createGain: () => ({ gain: param(), connect() {}, disconnect() {} }),
  createBufferSource: () => ({ connect() {}, disconnect() {}, stop() {}, start(when, at = 0) { if (!(at >= 0) || !(when >= 0)) throw new RangeError(`The offset provided (${at}) is less than the minimum bound (0).`); starts.push({ when, at }); } }),
};
const make = () => {
  const score = new Score({ audio: { ctx, bgmGain: {}, layers: null } }), lane = (file, bpm) => ({ spec: { file, bpm, start: 2, end: 34, gain: 1 }, buffer: { duration: 40 }, calm: true });
  const home = lane("a.m4a", 92), away = lane("b.m4a", 104); starts.length = 0;
  Object.assign(score, { on: true, mood: "explore", zone: "harbor", token: 1, want: { zones: { harbor: home.spec, ice: away.spec } }, lanes: { explore: home } });
  score._load = async () => ({ duration: 40 }); score.calms.set("b.m4a", away); score._start(home); return { score, home, away };
};
const walk = async (score, zone) => { score.zone = zone; await score._changeCalm(); };

for (const wait of [0, 0.01, 0.4, 1.2, 2.4, 3, 9]) { // 换过去以后过多久又走回来
  ctx.currentTime = 100; const { score, home, away } = make(); ctx.currentTime = 107.3;
  await walk(score, "ice"); ctx.currentTime += wait; await walk(score, "harbor"); ctx.currentTime += wait; await walk(score, "ice"); ctx.currentTime += 5; await walk(score, "harbor");
  assert.equal(starts.length, 5, `隔 ${wait} 秒走回来，少放了一首`); assert.ok(starts.every(o => o.at >= 0 && o.at < 40), `播放位置不对 ${JSON.stringify(starts)}`);
  for (const lane of [home, away]) assert.ok(lane.pos === undefined || lane.pos >= 0, `记下了负的位置 ${lane.pos}`);
}
// 真的响过一段的，回来接着放，不从头
{ ctx.currentTime = 100; const { score } = make(); ctx.currentTime = 110; await walk(score, "ice"); ctx.currentTime = 130; await walk(score, "harbor"); assert.ok(starts.at(-1).at > 9 && starts.at(-1).at < 14, `没有接着上次的地方放：${starts.at(-1).at}`); }
// 换曲出错只记一条，不往外抛：音乐坏了不该打断游戏
{ const { score } = make(), warn = console.warn; let said = 0; console.warn = () => { said++; }; score._load = async () => { throw Error("读不出来"); }; score.game.audio.ctx = { ...ctx, currentTime: 200 }; score.setZone("ice"); score.game.audio.ctx = { ...ctx, currentTime: 260 }; score.setZone("ice"); await new Promise(r => setTimeout(r, 10)); console.warn = warn; assert.equal(said, 1); }
console.log("ok 分区配乐：还没响就走回来也不报错，响过的接着放，换曲出错不打断游戏");
