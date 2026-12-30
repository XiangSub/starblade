// 隔着深渊的地图（空中花园、飞艇、倒影街）：目标在对岸时，找出现在该踩的那块跳台或镜面
const CELL = 40, REACH = 2, cache = new WeakMap();

const cellOf = v => Math.round(v / CELL);

// 把地面按「走得到」分成一块块岛；机关门以后会开，所以当它是开着的
function buildIslands(map) {
  const cols = Math.ceil(map.W / CELL) + 1, rows = Math.ceil(map.H / CELL) + 1, island = new Int16Array(cols * rows), closed = map.closed;
  map.closed = null;
  try {
    let count = 0;
    for (let first = 0; first < island.length; first++) {
      if (island[first] || !map.walkable(first % cols * CELL, Math.floor(first / cols) * CELL, 17)) continue;
      island[first] = ++count;
      const queue = [first];
      for (const at of queue) {
        const x = at % cols, y = Math.floor(at / cols);
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
          const next = ny * cols + nx;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || island[next] || !map.walkable(nx * CELL, ny * CELL, 17)) continue;
          island[next] = count; queue.push(next);
        }
      }
    }
  } finally { map.closed = closed; }
  const at = o => {
    let best = 0, bestDistance = Infinity;
    for (let y = cellOf(o.y) - REACH; y <= cellOf(o.y) + REACH; y++) for (let x = cellOf(o.x) - REACH; x <= cellOf(o.x) + REACH; x++) {
      const id = x >= 0 && y >= 0 && x < cols && y < rows ? island[y * cols + x] : 0, d = Math.hypot(x * CELL - o.x, y * CELL - o.y);
      if (id && d < bestDistance) { best = id; bestDistance = d; }
    }
    return best;
  };
  const pads = (map.pads || []).map(o => ({ x: o.x, y: o.y, to: o.to, kind: "pad" }));
  const portals = (map.play?.portals || []).flatMap(([ax, ay, bx, by]) => [[ax, ay, bx, by], [bx, by, ax, ay]].map(([x, y, tx, ty]) => ({ x, y, to: { x: tx, y: ty }, kind: "mirror" })));
  const links = [...pads, ...portals].map(link => ({ ...link, from: at(link), into: at(link.to) }));
  return { at, links, routes: new Map() };
}

// 返回该先去的跳台或镜面；目标就在同一块地上时返回 null
export function nextCrossing(map, from, to) {
  if (!to || (!map.pads?.length && !map.play?.portals?.length)) return null;
  if (!cache.has(map)) cache.set(map, buildIslands(map));
  const { at, links, routes } = cache.get(map), start = at(from), goal = at(to);
  if (!start || !goal || start === goal) return null;
  // 从目标往回数每块岛还差几跳，再挑脚下这块岛上最近的、能少一跳的
  // 同一目标岛上的任务共用一张跳数表。只缓存静态路线，不缓存角色的位置。
  if (!routes.has(goal)) {
    const hops = new Map([[goal, 0]]), queue = [goal];
    for (const id of queue) {
      for (const link of links) {
        if (link.into !== id || hops.has(link.from)) continue;
        hops.set(link.from, hops.get(id) + 1);
        queue.push(link.from);
      }
    }
    routes.set(goal, hops);
  }
  const hops = routes.get(goal);
  let best = null, nearest = Infinity;
  for (const link of links) {
    if (link.from !== start || hops.get(link.into) !== hops.get(start) - 1) continue;
    const distance = Math.hypot(link.x - from.x, link.y - from.y);
    if (distance < nearest) { nearest = distance; best = link; }
  }
  return best;
}
