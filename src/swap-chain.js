// V0019 换刃连携：V / 滚轮瞬切时打出一记换刃斩，继承前一把连段数；同一把兵器 5 秒内不重复触发。
export const SWAP_CHAIN_COOLDOWN = 5.0;
export const SWAP_CHAIN_RANGE_MULT = 1.25;
export const SWAP_CHAIN_DAMAGE_MULT = 1.18;

export function nextWeapon(list, currentId, dir = 1) {
  if (!Array.isArray(list) || !list.length) return null;
  const idx = list.findIndex(w => w.id === currentId);
  const start = idx < 0 ? 0 : idx;
  const step = dir < 0 ? -1 : 1;
  return list[(start + step + list.length) % list.length] || null;
}

export function cooldownLeft(cdMap, weaponId, now) {
  const last = cdMap && cdMap[weaponId];
  if (last == null || !Number.isFinite(last)) return 0;
  return Math.max(0, SWAP_CHAIN_COOLDOWN - (now - last));
}

// 继承前一把的连段数：上一把连段未断（comboReset > 0）时把当前段位带入新兵器；
// 新兵器连段长度可能更短，按新兵器长度取模，保证段位合法。
export function inheritComboStep(prevStep, prevReset, nextComboLen) {
  if (!(prevReset > 0)) return 0;
  const len = Math.max(1, nextComboLen || 3);
  const step = Math.max(0, Math.floor(Number(prevStep) || 0));
  return step % len;
}

export function planSwap({ currentId, nextId, prevStep, prevReset, comboMap, now }) {
  const cdLeft = cooldownLeft(comboMap, nextId, now);
  if (cdLeft > 0) return { allow: false, reason: "cooldown", cooldownLeft: +cdLeft.toFixed(3), inheritedStep: 0 };
  return { allow: true, reason: "ok", cooldownLeft: 0, inheritedStep: inheritComboStep(prevStep, prevReset, 3) };
}
