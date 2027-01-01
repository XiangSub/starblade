// 兵器够得到多远：打得到的地方不超过画面上兵器的尖端（最多宽容一点点），刀光、光圈不超出打得到的地方；
// 整圈的招只护身边；星矛最长、双刃最短；弓打到画面边，双铳和剑阵明显近；招式、词条、装备叠满也不超过基础的 1.25 倍
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-weapon-reach.mjs   TABLE=1 打出整张表   ONLY=katana,lance 只量这几把   SHOTS=<目录> 存一张总图
import assert from "node:assert/strict";
import fs from "node:fs";
import { WEAPON_IDS } from "./weapon-ids.mjs";
import { openBench, errors } from "./reach-bench.mjs";

const RULE = Object.freeze({
  slack: 16,        // 比画面上的尖端最多多打到这么远
  glow: 10,         // 刀光、光圈最多比打得到的地方多画这么远（描边、尾巴）
  ring: 112,        // 整圈的招最大半径
  longest: 560 / 3, // 近战最长不超过画面高度的三分之一
  cap: 1.25,        // 叠满最多是基础的几倍
  blast: 64,        // 叠满以后，末击附带的爆炸最多再往外这么多
  away: 290,        // 招式放出去往前跑的（剑气、飞镖、地缝）最多飞到画面上下边
});
const RANGED = ["bow", "pistols", "flyswords"];
const SHOCK = { hammer: 158 }, AFTER = { hammer: 184 }; // 战锤砸在地上往外震，看画出来的那一圈；后面跟着往前裂的几下余震
const RING = { anchor: 136 }; // 锚连着链子抡一圈，本来就长
const only = process.env.ONLY?.split(","), ids = WEAPON_IDS.filter(id => !only || only.includes(id));

const { page, close } = await openBench();
try {
  const bad = [], rows = [], say = (ok, text) => { if (!ok) bad.push(text); };
  for (const id of ids) {
    const list = await page.evaluate(id => {
      R.clear(id); const n = ["bow", "chainsaw"].includes(id) ? 1 : R.g.weapon.comboLen || 3, steps = Array.from({ length: n }, (_, i) => i).filter(i => n < 6 || i === 0 || i === n - 1);
      return steps.map(step => ({ ...R.measure(id, { step }), base: R.g.weapon.baseRange, heavy: R.g.weapon.heavyRange, last: step === n - 1 }));
    }, id);
    rows.push(...list);
    for (const o of list) {
      const name = `${id} 第 ${o.step + 1} 下`, told = `（尖端 ${o.blade}，打到 ${o.hit.join("/")}，画到 ${o.glow}）`, saw = id === "chainsaw", reach = saw ? o.base : o.radius + 8, most = Math.max(o.blade + RULE.slack, SHOCK[id] || 0), now = Math.max(...o.hit), later = Math.max(...o.late);
      if (RANGED.includes(id)) continue;
      say(reach <= o.blade + RULE.slack, `${name}：判定 ${reach}，比画面上的兵器长太多 ${told}`);
      say(now <= most, `${name}：打到 ${now}，兵器没那么长 ${told}`); say(later <= Math.max(most, AFTER[id] || 0), `${name}：随后又打到 ${later} ${told}`);
      if (saw) say(Math.abs(later - reach) <= 8, `链锯登记的范围 ${reach}，真锯到 ${later}`); // 它按住连着锯，不走普通出刀
      say(o.glow <= Math.max(reach, SHOCK[id] || 0) + RULE.glow, `${name}：特效画到 ${o.glow}，打不到那么远 ${told}`);
      say(o.shot <= RULE.away, `${name}：飞出去 ${o.shot}，出画了`);
      if (Math.min(...o.hit) > 60) say(o.radius <= (RING[id] || RULE.ring), `${name}：整圈半径 ${o.radius} 太大 ${told}`);
    }
  }
  const shotOf = id => Math.max(0, ...rows.filter(o => o.id === id).map(o => o.shot)), reachOf = id => Math.max(0, ...rows.filter(o => o.id === id).map(o => o.radius));
  if (!only) {
    const half = rows.find(o => o.id === "bow").half;
    const melee = WEAPON_IDS.filter(id => !RANGED.includes(id)), order = melee.map(id => [id, reachOf(id)]).sort((a, b) => a[1] - b[1]).map(([id]) => id), at = id => order.indexOf(id);
    say(reachOf("lance") === Math.max(...melee.map(reachOf)) && reachOf("lance") <= RULE.longest, `星矛该是最长的，又不超过画面三分之一：${reachOf("lance")}，${order}`);
    say(at("daggers") < at("katana") && at("katana") < at("greatsword") && at("katana") < at("anchor"), `长短顺序不对：${order}`);
    say(shotOf("bow") > half * 0.84 && shotOf("bow") <= half + 12, `弓该打到画面边上：${shotOf("bow")}，半个画面宽 ${half}`);
    for (const id of ["pistols", "flyswords"]) say(shotOf(id) < shotOf("bow") * 0.75 && shotOf(id) > 240, `${id} 该明显比弓近：${shotOf(id)} / ${shotOf("bow")}`);
  }
  // 往上打：画面矮，箭和子弹出了画就没了
  const up = await page.evaluate(ids => ids.map(id => [id, R.upward(id)]), RANGED.filter(id => ids.includes(id)));
  for (const [id, o] of up) say(o.far <= o.half + 12, `${id} 往上打到了画面外面：${o.far}，半个画面高 ${o.half}`);
  // 招式、词条全学会，戴上加范围的刀鞘，再赶上换刃和拔刀
  const full = await page.evaluate(ids => { const undo = R.learnAll(); try { return ids.map(id => { const last = id === "chainsaw" ? 0 : (R.clear(id), R.g.weapon.comboLen || 3) - 1; return R.measure(id, { step: last, before: R.everything }); }); } finally { undo(); } }, ids.filter(id => !RANGED.includes(id)));
  for (const o of full) {
    const plain = rows.find(k => k.id === o.id && k.step === o.step), far = Math.max(...o.hit), most = Math.max(plain.radius * RULE.cap, SHOCK[o.id] || 0) + RULE.blast;
    say(o.radius <= Math.ceil(plain.radius * RULE.cap) + 1, `${o.id} 叠满半径 ${o.radius}，基础才 ${plain.radius}`); if (o.radius) say(o.radius + 8 <= Math.max(o.blade, o.id === "greatsword" ? o.glow : 0) + RULE.slack, `${o.id} 叠满以后打到 ${o.radius + 8}，兵器只画到 ${o.blade}`); say(far <= (o.id === "bulwark" ? RULE.away : most), `${o.id} 叠满一下打到 ${far}，最多该到 ${Math.round(most)}`); say(o.shot <= RULE.away, `${o.id} 招式放出去的飞到 ${o.shot}`);
  }
  if (process.env.TABLE) { console.table(rows.map(o => ({ 兵器: o.id, 下: o.step + 1, 尖端: o.blade, 判定: o.radius ? o.radius + 8 : 0, "打到 前": o.hit[0], 侧: o.hit[1], 后: o.hit[2], 随后: Math.max(...o.late), 特效: o.glow, 飞: o.shot }))); console.table(full.map(o => ({ 兵器: o.id, 尖端: o.blade, 叠满半径: o.radius, 打到: o.hit.join("/"), 随后: Math.max(...o.late), 特效: o.glow, 飞: o.shot }))); }
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify({ rows, full, up }));
  if (process.env.SHOTS) { const url = await page.evaluate(ids => R.sheet(ids), ids); fs.writeFileSync(`${process.env.SHOTS}/reach.png`, Buffer.from(url.split(",")[1], "base64")); }
  assert.deepEqual(bad, []); assert.deepEqual(errors, []);
  console.log(`ok ${ids.length} 把兵器，打得到的都看得到：星矛 ${reachOf("lance")}、巨剑 ${reachOf("greatsword")}、太刀 ${reachOf("katana")}、双刃 ${reachOf("daggers")}，弓 ${shotOf("bow")}、双铳 ${shotOf("pistols")}、剑阵 ${shotOf("flyswords")}；叠满不超过 ${RULE.cap} 倍`);
} finally { await close(); }
