// 激光扫到身上的那一瞬按右键就能弹开，拿什么兵器都行。
// 太刀的弹反本来就挡得住；别的兵器右键各有各的用处，所以弹激光单独记时：按下的一瞬有效，连着乱点没用
export const WARD = Object.freeze({ time: 0.25, perfect: 0.11, rest: 1, after: 0.5, tell: 2 }); // 有效多久；多早按算掐准；隔多久才能再弹，弹到了只要隔 after；挨了几次才不再提醒

export function raiseWard(game) {
  const p = game.player;
  if (!game.weapon.rightClick || p.frozen || p.guard?.broken > 0 || game.time < (p.wardNext || 0)) return;
  Object.assign(p, { wardAt: game.time, wardNext: game.time + WARD.rest });
}
export const isWarded = ({ player: p, time }) => time - (p.wardAt ?? -Infinity) <= WARD.time;
export const isPerfectWard = ({ player: p, time }) => time - (p.wardAt ?? -Infinity) <= WARD.perfect;
export function dropWard(p, time) { p.wardAt = -Infinity; p.wardNext = time + WARD.after; }

// 头两回被激光打到，告诉他能弹
export function tellWard(game) {
  const adv = game.world, tips = adv?.save?.tips || {};
  if (!adv?.save || (tips.laser || 0) >= WARD.tell) return;
  adv.save.tips = { ...tips, laser: (tips.laser || 0) + 1 };
  game.ui?.showToast?.("激光也能弹开", "它扫到身上的那一瞬按右键", "#38f2ff");
}
