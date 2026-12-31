// 新东西一件一件来：下面这些系统等主线走到那一步，才会自己冒出来。直接调用它们不受影响
import { stepIndex } from "./chapter-ids.js";

const isPast = (save, id) => save.ch1Done || (save.ch1Step || 0) > stepIndex(id);
const READY = {
  streetEvents: (save, world) => isPast(save, "shop") && world.map.id === "city", // 见过阿洛、逛过商铺之后，而且只在城里街上
  supply: save => save.keys.length >= 1, // 打败第一个首领之后，打斗时才有空投补给
  alarm: save => save.keys.length >= 1, // 打败第一个首领之后，敌人才会叫增援
  sideTools: (save, world) => save.keys.length >= 2 && !world.fighting, // 破墙、磁锁、塔吊的用法提示，首领战里不出
};

export function isReady(game, feature) { const world = game?.world; return !world?.save || READY[feature](world.save, world); }

// 这个位置冷不冷：城里只有水厂冷，城外十二张图都不冷
export function isColdSpot(map, x, y) { return map.id === "city" && map.area(x, y) === "ice"; }

// 屏息、体温、破冰下劈只在冷的地方有；竞技场不分冷热，保持原样；新手引导里只教五招，也没有
export function isColdPlace(game) { return !game?.tutorial?.active && (!game?.world || !!game.player?.inCold); }
