// 新东西一件一件来：下面这些等主线走到那一步，才会自己冒出来。直接调用它们不受影响。
// 第一次亮的时候由 news.js 说一句「这是什么、有什么用、不做行不行」，说过的记在存档的 known 里
import { stepIndex } from "./chapter-ids.js";

const isPast = (save, id) => save.ch1Done || (save.ch1Step || 0) > stepIndex(id);
const hasKeys = (save, n) => (save.keys?.length || 0) >= n;

// 走到哪一步才亮。一步最多多一样新东西；第一章做完以后地方大了，剩下的碰到了再说
const DUE = {
  items: save => isPast(save, "shop"), // 左下角的道具：在老陈那里见过卖道具的以后
  secrets: save => isPast(save, "duelist"), // 屋顶箱子、岔路藏匣、带宝箱的裂墙、单向铁门：回雨港这段路上
  streetEvents: save => isPast(save, "lord_harbor"), // 街头事件：打完第一个首领，回集市的路上
  supply: save => hasKeys(save, 1), // 打败第一个首领之后，打斗时才有空投补给
  alarm: save => hasKeys(save, 1), // 打败第一个首领之后，敌人才会叫增援
  sideTools: save => hasKeys(save, 2), // 能砍开的封路墙、塔吊
  quests: save => isPast(save, "forge_gate"), // 街坊的委托：熔炉存档点旁边的苏禾是第一个
  gates: save => hasKeys(save, 4) || (save.been?.length || 0) > 1, // 出城的门：主线叫你出城之前只是暗着的铁门，不写名字；想进还是能进
  grapple: save => !!save.grapple,
  magnet: save => !!save.ch1Done, // 磁铁箱和地上的六角槽
  trialGate: save => !!save.ch1Done,
  rematch: save => !!save.ch1Done,
  phases: () => true, // 捷径台、悬赏箱：再来一次的地图才有
  threat: save => !!save.ch1Done, // 地名下面说这里的敌人比你强还是弱
};
// 亮了以后，眼下合不合适
const FITS = {
  streetEvents: world => world.map.id === "city" && isPast(world.save, "shop"), // 只在城里街上；二周目也等逛过商铺以后
  sideTools: world => !world.fighting, // 首领战里不出用法提示
  magnet: world => !world.fighting,
};
const ALWAYS_SEEN = ["items", "secrets", "ironGates", "quests", "gates", "phases", "rematch", "threat", "magnet"]; // 改成一件一件来之前，一开局就有的

const isDue = (save, feature) => !!save.known?.includes(feature) || DUE[feature](save);

export function isReady(game, feature) { const world = game?.world; return !world?.save || (isDue(world.save, feature) && (FITS[feature]?.(world) ?? true)); }
// 亮了，而且已经说过它是什么：这时才挂牌子写按哪个键
export function isKnown(game, feature) { const world = game?.world; return isReady(game, feature) && (!world?.save?.known || world.save.known.includes(feature)); }

// 改规矩之前的存档：那时候已经看得到的照常都在，也不再重新解释。教学还没做完的当成新档
export function knownBefore(save) {
  if (!save.ch1Step && !hasKeys(save, 1) && save.lesson !== "done") return [];
  return [
    ...ALWAYS_SEEN,
    ...(isPast(save, "shop") ? ["streetEvents"] : []),
    ...(hasKeys(save, 2) ? ["sideTools"] : []),
    ...(hasKeys(save, 1) || save.ch1Done || save.cycle ? ["trialGate"] : []),
    ...(save.grapple ? ["grapple"] : []),
  ];
}

// 这个位置冷不冷：城里只有水厂冷，城外十二张图都不冷
export function isColdSpot(map, x, y) { return map.id === "city" && map.area(x, y) === "ice"; }

// 屏息、体温、破冰下劈只在冷的地方有；竞技场不分冷热，保持原样；新手引导里只教五招，也没有
export function isColdPlace(game) { return !game?.tutorial?.active && (!game?.world || !!game.player?.inCold); }
