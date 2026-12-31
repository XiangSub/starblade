// 太刀的右键。刚按下的一瞬是精准格挡（就是原来的弹反），接着按住不放是架刀：
// 前几下挡得干干净净，举得越久越撑不住，撑到零就被打崩。数值照 docs/URGENT.md 的首轮试玩参数，算法在 guard.js
import { blockHit, freshGuard, guardOf, guardPrecise, restGuard as rest, stepGuard } from "./guard.js";

export const GUARD = Object.freeze({
  owner: "katana",
  max: 100,
  cost: Object.freeze({ light: 15, heavy: 35, boss: 50 }),
  tireAfter: 1.5, tire: 15, // 连续举这么久以后，每秒自己往下掉
  restAfter: 0.6, rest: 35, // 放下这么久以后，每秒恢复
  full: 70, half: 40, halfCut: 0.8, weakCut: 0.5, // 受击前还剩多少，决定这一下挡掉几成
  precise: 15, // 精准格挡还回来多少
  counter: 0.9, // 精准格挡以后，这么久内按左键是反斩
  broken: 0.8,
  arc: 1.95, // 只挡得住面前这么宽（弧度，左右各这么多）
  passes: true, // 挡住也触发角色的右键被动，挡干净了有一小会儿无敌。盾没有这两样
  color: "#bfeaff",
});

export { freshGuard };
export const updateGuard = (game, dt) => stepGuard(game, GUARD, dt);
export const guardHit = (game, dmg, fromX, fromY) => blockHit(game, GUARD, dmg, fromX, fromY);
export const onPrecise = game => guardPrecise(game, GUARD);
export const restGuard = (s, seconds) => rest(s, seconds, GUARD);
export const katanaGuard = p => guardOf(p, "katana");
