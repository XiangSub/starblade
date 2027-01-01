// 二周目：打倒巨像以后，带着这身本事从头再来。原来那一档不动，新的放进一个空位。
// 带过去的是练出来的；主线、钥匙、封印、地图、支线和时间从头来，巡逻和街头的架重新摇。敌人更强，开头补得多、越往后补得越少（带着满级回雨港，不补就是碾过去）
import { newSeed } from "./varied.js";

const SAVE_KEY = "starblade_adventure_v1", HISTORY_KEY = "starblade_adventure_history";
// 练出来的、买来的、拿过一次就不再给的。没写在这里的一律从头来，漏写也不会把旧剧情带过去
const KEPT = Object.freeze(["xp", "bought", "items", "equippedItem", "moveTree", "gear", "gearOwned", "smithy", "tips", "npcGifts", "secrets", "brokenWalls", "magLocks", "phaseBounties", "eventsDone", "seenMoves", "rematch", "ch1Plan", "known"]);
export const KEEPS = "等级、兵器熟练、招式、转职、装备、锻造和星尘", RESTS = "主线、钥匙、封印、支线和地图";
const WINS = 16; // 四把钥匙加十二道封印
const TOUGH = Object.freeze({ hp: [2.5, 1.35], hurt: [1.5, 1.2], more: 0.25 }); // 敌人的血和打人多疼：刚开始、全拿齐时各乘多少；每多一周目再加两成半

const lerp = (a, b, k) => a + (b - a) * k;

/** 通关的那一档整包拿来，做出下一周目的一包 */
export function nextCycle(entries, seed = newSeed()) {
  const old = JSON.parse(entries[SAVE_KEY]);
  if (!old.done) throw Error("这一档还没有通关");
  const save = { ...Object.fromEntries(KEPT.filter(key => old[key] !== undefined).map(key => [key, old[key]])), cycle: (old.cycle || 0) + 1, worldSeed: seed, lesson: "done", introSeen: false, savedAt: Date.now() };
  const { [HISTORY_KEY]: _, ...rest } = entries; // 自动备份是上一周目的，不带
  return { ...rest, [SAVE_KEY]: JSON.stringify(save) };
}

/** 第几周目的难度：同一个难度的规则，血和伤害跟着走到哪一步算 */
export function harder(base, adventure) {
  const { cycle = 0 } = adventure.save;
  if (!cycle) return base;
  const scale = ([from, to]) => lerp(from, to, Math.min(1, adventure.wins / WINS)) * (1 + TOUGH.more * (cycle - 1));
  return { ...base, get hpMult() { return base.hpMult * scale(TOUGH.hp); }, get dmgTakenMult() { return base.dmgTakenMult * scale(TOUGH.hurt); } };
}

const COUNT = ["", "", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
/** 第一周目不写；cycle 是 1 就是「二周目」 */
export const cycleName = (cycle = 0) => (cycle ? `${COUNT[cycle + 1] ?? cycle + 1}周目` : "");
