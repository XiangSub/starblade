import { holdLastStand } from "../content/lord-techniques.js";

// 溅射、锻打等不会再次触发命中词条。致命一击仍要等绝技结束，并且只演一次终结。
export function secondaryDamage(game, e, amount, isBarrelKill = false, cause = null) {
  if (e.hp <= 0) return 0;
  const dealt = holdLastStand(game, e, amount);
  if (dealt <= 0) return 0;
  if (dealt >= e.hp && e.isBoss && game.finale?.begin(e, () => {
    e.hp = 0;
    game._killEnemy(e, isBarrelKill, cause);
  })) return 0;
  e.hp -= dealt;
  if (e.hp <= 0) game._killEnemy?.(e, isBarrelKill, cause);
  return dealt;
}
