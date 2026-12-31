// 十把兵器的右键：任务提示跟着兵器走；「弹反窗口」类的加成对每一把都有用；冷却按游戏时间走
// node scripts/check-right-hints.mjs
import assert from "node:assert/strict";
import { fightHint } from "../src/content/right-hints.js";
import { rightSpeed, freshCooldown, startCooldown, stepCooldown, cooldownLeft, isFacing, alongLine } from "../src/content/right-click.js";

const IDS = ["katana", "daggers", "scythe", "lance", "chakram", "gauntlets", "anchor", "bow", "hammer", "chainsaw"];
for (const step of ["first_fight", "docks", "duelist"]) {
  const lines = IDS.map(id => fightHint(step, id));
  assert.equal(new Set(lines).size, IDS.length, `${step} 有两把兵器说的一样`);
  lines.forEach((line, i) => {
    assert.ok(/右键/.test(line), `${step} ${IDS[i]} 没说右键：${line}`);
    assert.ok(line.length <= 62, `${step} ${IDS[i]} 太长：${line.length}`);
    if (IDS[i] !== "katana") assert.ok(!line.includes("弹反"), `${step} ${IDS[i]} 还在说弹反`);
  });
}
assert.equal(fightHint("luo", "bow"), "", "没有打架的步骤用原来的提示");

const plain = { parryWindowMult: 1, parryWindowBonus: 0 }, geared = { parryWindowMult: 1.25, parryWindowBonus: 0.018 }, tight = { parryWindowMult: 0.75, parryWindowBonus: 0 };
assert.equal(rightSpeed(plain), 1); assert.ok(Math.abs(rightSpeed(geared) - 1.322) < 1e-9); assert.equal(rightSpeed(tight), 0.75);
const wait = player => { const game = { time: 10, player, audio: { rung: 0, playGuardReady() { this.rung++; } } }, s = freshCooldown(); assert.equal(cooldownLeft(game, s), 0, "一开始就能用"); startCooldown(game, s, 4); const seconds = cooldownLeft(game, s); game.time += seconds - 0.1; stepCooldown(game, s, 0.1); assert.equal(game.audio.rung, 0); game.time += 0.1; stepCooldown(game, s, 0.1); stepCooldown(game, s, 0.1); assert.equal(game.audio.rung, 1, "好了只响一声"); return seconds; };
assert.equal(wait(plain), 4); assert.ok(wait(geared) < 3.1); assert.ok(wait(tight) > 5.3);

const p = { x: 0, y: 0, aimAngle: 0 };
assert.ok(isFacing(p, { x: 100, y: 10, r: 10 }, 120, 0.5)); assert.ok(!isFacing(p, { x: -100, y: 0, r: 10 }, 120, 0.5)); assert.ok(isFacing(p, { x: -20, y: 0, r: 10 }, 120, 0.5), "贴在身上的不看方向"); assert.ok(!isFacing(p, { x: 200, y: 0, r: 10 }, 120, 0.5));
assert.ok(alongLine(p, { x: 100, y: 0 }, 10)({ x: 50, y: 8 })); assert.ok(!alongLine(p, { x: 100, y: 0 }, 10)({ x: 130, y: 0 }));
console.log("ok 右键提示跟着兵器走，加成对十把都有用");
