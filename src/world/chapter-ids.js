// 第一章每一步的编号，按先后排。存档里记的是走到第几个，所以顺序一改就要加 PLAN，并写清旧的对应新的哪一步
export const STEP_IDS = Object.freeze([
  "save", "first_fight", "smith", "docks", "luo", "shop", "lantern", "duelist", "guards", "lord_harbor",
  "north", "lord_market", "forge_gate", "forge_elite", "switch", "lord_forge",
]);
export const PLAN = 2;

// 第 1 版只有 10 步：打三只小怪就是第一个首领。还没打过首领的退回去先变强
const FROM_PLAN_1 = ["save", "first_fight", "smith", "luo", "shop", "lantern", "lord_market", "forge_gate", "switch", "lord_forge"];

export const stepIndex = id => STEP_IDS.indexOf(id);

const whole = (n, max) => Math.min(max, Math.max(0, Math.trunc(n) || 0)); // 坏掉的数字当成从头开始

// 读旧存档时把步数换成新的
export function migrateStep(save) {
  if (save.ch1Plan === PLAN) return whole(save.ch1Step, STEP_IDS.length);
  const step = whole(save.ch1Step, FROM_PLAN_1.length);
  return step === FROM_PLAN_1.length ? STEP_IDS.length : stepIndex(FROM_PLAN_1[step]);
}
