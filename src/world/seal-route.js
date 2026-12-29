// 下一道封印在哪、现在该走哪扇门。只穿过城里和已经拿到封印的地方
import { GATES } from "./city-data.js";
import { regions } from "./region.js";

const CITY_STOP = { id: "city", name: "裂渊城" };
// 比眼下该去的地方难出这么多的门，门牌上标「很难」
const MUCH_HARDER = 0.3;
export const SEALS_FOR_THRONE = 8;

const byId = new Map(regions.map(r => [r.id, r]));
const doorsOf = id => (id === "city" ? GATES.map(k => k.to) : byId.get(id)?.gates || []);
const stopOf = id => (id === "city" ? CITY_STOP : byId.get(id));

// 从 from 出发走得到的每个地方，第一步要进哪扇门
function firstDoors(from, seals) {
  const door = new Map([[from, null]]), queue = [from];
  for (const id of queue) {
    if (id !== from && id !== "city" && !seals.includes(id)) continue; // 没打完的地方不能穿过去
    for (const to of doorsOf(id)) if (!door.has(to) && (to === "city" || byId.has(to))) { door.set(to, door.get(id) || to); queue.push(to); }
  }
  return door;
}

// 去某个指定的地方，第一步进哪扇门
export function doorToward(from, seals, goalId) {
  const door = firstDoors(from, seals).get(goalId);
  return door ? stopOf(door) : null;
}

// 下一道封印按 regions 的顺序（由易到难）选走得到的第一个
export function nextSealRoute(from, seals) {
  const door = firstDoors(from, seals);
  const goal = regions.find(r => r.id !== from && !seals.includes(r.id) && door.has(r.id));
  return goal ? { goal, via: stopOf(door.get(goal.id)) } : null;
}

export function isRiskyGate(from, to, seals) {
  const dest = regions.find(r => r.id === to), route = seals.length < SEALS_FOR_THRONE ? nextSealRoute(from, seals) : null;
  return !!dest && !!route && !seals.includes(to) && to !== route.via.id && dest.tier - route.goal.tier > MUCH_HARDER;
}

// 王座开门前要凑够八道；打完主线后，剩下的四道仍然值得去拿
export const wantsMoreSeals = save => save.done || save.seals.length < SEALS_FOR_THRONE;
