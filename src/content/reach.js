// 兵器够得到多远，规矩都在这里（检查在 scripts/check-weapon-reach.mjs）：
// 判定不超过画面上兵器的尖端，最多宽容一点点；刀光、光圈不超出判定；招式、词条、装备、拔刀、反击叠在一起，也只到基础的 1.25 倍。大招另算
export const REACH_CAP = 1.25;

const ultTimes = p => p.ult?.boosts?.find(([key]) => key === "rangeMult")?.[1] ?? 1;

/** 基础范围要乘多少。times 是这一下自己的加成（attack.rangeMult） */
export function reachMult(p, times = 1) {
  const ult = ultTimes(p);
  return Math.min(REACH_CAP, (p.rangeMult / ult) * times) * ult;
}

/** 这一下把兵器画大几倍：范围加了多少，手里的兵器就跟着长多少，看得见才打得到 */
export const growOf = p => Math.max(1, p.slashGrow || 1);

/** 从 (x, y) 朝 angle 走多远就出画了，最多 most。箭、子弹、飞剑都拿它当射程，不打看不见的人 */
export function sightReach(game, x, y, angle, most) {
  if (!(game.viewW > 0) || !(game.camScale > 0)) return most;
  const half = [game.viewW / game.camScale / 2, game.viewH / game.camScale / 2], eye = [game.camX, game.camY];
  const along = [Math.cos(angle), Math.sin(angle)], from = [x, y];
  const [wide, tall] = along.map((k, i) => (Math.abs(k) < 1e-4 ? Infinity : (eye[i] + Math.sign(k) * half[i] - from[i]) / k));
  return Math.max(0, Math.min(most, Math.max(0, Math.min(wide, tall))));
}
