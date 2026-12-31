// 每个新档的敌人编组不一样：谁站哪条街、主线那几场架来的是谁，开新档时定下来，这个档里一直不变。
// 只换人不加人：每个区里每种怪的数目、每一批的人数都照旧，难度不变。老存档没有这个数（0），照原来的样子
const MOST = 2 ** 31 - 1;
export const newSeed = () => 1 + Math.floor(Math.random() * (MOST - 1));

const hash = text => [...text].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 7);
function dice(seed) { // 同一个数每次都摇出同一串
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffled = (list, roll) => list.reduceRight((out, _, i) => { const k = Math.floor(roll() * (i + 1)), next = [...out]; [next[i], next[k]] = [next[k], next[i]]; return next; }, list);

// 街上巡逻的：同一个区里，把「谁站哪」重新洗一遍。岗位还是那些岗位
export function varyPatrols(specs, seed, areaOf, mapId = "") {
  if (!seed) return specs;
  const areas = Map.groupBy ? Map.groupBy(specs.map((_, i) => i), i => areaOf(specs[i][1], specs[i][2])) : specs.reduce((m, o, i) => { const key = areaOf(o[1], o[2]); return m.set(key, [...(m.get(key) || []), i]); }, new Map());
  const types = specs.map(o => o[0]);
  for (const [area, list] of areas) shuffled(list.map(i => specs[i][0]), dice(seed ^ hash(`${mapId}|${area}`))).forEach((type, k) => { types[list[k]] = type; });
  return specs.map((o, i) => [types[i], ...o.slice(1)]);
}

// 主线的一场架：在写好的几套里挑一套
export function wavesOf(fight, id, seed) {
  if (!seed || !fight.other) return fight.waves;
  const sets = [fight.waves, ...fight.other];
  return sets[Math.floor(dice(seed ^ hash(id))() * sets.length)];
}
