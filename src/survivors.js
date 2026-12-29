// V0164 幸存者：战场上救下的人住进据点，每人带来一项功能。
export const SURVIVORS = Object.freeze([
  {
    id: "sun", name: "隼", role: "侦察兵", icon: "sprint", color: "#7dd3fc",
    functionName: "前路预警", effectText: "远征中搜刮与赶路的状态损失 -1。",
    desc: "在断桥残骸上被霜械围困的侦察兵，熟悉霜原每一条风雪小径。",
    bonus: { dangerReduction: 1 },
  },
  {
    id: "alan", name: "阿岚", role: "机械师", icon: "heavy", color: "#f5c451",
    functionName: "拆解回收", effectText: "远征带回的建材收益 +25%。",
    desc: "躲在废弃霜械残骸里的机械师，能把废铁拆成最好用的零件。",
    bonus: { materialsBonus: 0.25 },
  },
  {
    id: "bailu", name: "白露", role: "医师", icon: "heart", color: "#7dffb4",
    functionName: "随队护理", effectText: "远征中休息额外恢复 +5 状态。",
    desc: "在雪原静区照顾伤员的年轻医师，随身药箱里总有冻伤膏。",
    bonus: { restHeal: 5 },
  },
  {
    id: "aqi", name: "阿七", role: "拾荒客", icon: "bomb", color: "#c084fc",
    functionName: "藏星口袋", effectText: "远征失败时多保留 15% 星尘。",
    desc: "在督军营地边缘捡漏的拾荒客，总能把星尘藏进谁也找不到的口袋。",
    bonus: { defeatRetainBonus: 0.15 },
  },
  {
    id: "laozhou", name: "老周", role: "补给官", icon: "wave", color: "#7dffb4",
    functionName: "精简行囊", effectText: "远征初始补给 +1。",
    desc: "风蚀雪岭上的老补给官，打了一辈子行囊，最懂怎么多塞一份口粮。",
    bonus: { startSupplies: 1 },
  },
  {
    id: "xiaoman", name: "小满", role: "钓手", icon: "comet", color: "#a5f3ff",
    functionName: "冰湖打窝", effectText: "冰湖垂钓每轮鱼饵 +1。",
    desc: "守在终关哨所旁的冰湖钓手，只要她在，鱼群总会多咬几次钩。",
    bonus: { fishingBait: 1 },
  },
]);
export const SURVIVOR_BY_ID = Object.freeze(Object.fromEntries(SURVIVORS.map(s => [s.id, s])));
export const SURVIVOR_IDS = Object.freeze(SURVIVORS.map(s => s.id));

export function getSurvivorBonuses(rescuedIds = []) {
  const set = rescuedIds instanceof Set ? rescuedIds : new Set(Array.isArray(rescuedIds) ? rescuedIds : Object.keys(rescuedIds || {}).filter(k => rescuedIds[k]));
  const out = {
    startSupplies: 0, restHeal: 0, dangerReduction: 0, defeatRetainBonus: 0,
    materialsBonus: 0, fishingBait: 0,
  };
  for (const s of SURVIVORS) {
    if (!set.has(s.id)) continue;
    for (const [k, v] of Object.entries(s.bonus || {})) {
      out[k] = (Number(out[k]) || 0) + (Number(v) || 0);
    }
  }
  return out;
}
