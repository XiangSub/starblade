// 箭头该指哪：目标在楼或深渊对面时，先指该拐弯的地方，照着走不会撞墙、不会掉下去。
// 把地面切成小格，从目标往回数每格还差多远，再顺着近的方向看出去。图不变、目标没换格子就不重算
const CELL = 40, BODY = 17, ROOMY = 34; // 格子多大；人多宽；离边这么远才算宽敞
const LOOK = 420, GLANCE = 10; // 顺着路往前看多远；看直线通不通时隔多远探一下
const NEAR_EDGE = 6, STRAIGHT = 5, SLANT = 7, UNIT = CELL / STRAIGHT; // 走一格算几步；贴边的格子多算几步
const SNAP = 3; // 脚下这格站不住时，往旁边找几格
const BLOCKED = 0, TIGHT = 1, WIDE = 2;
const grids = new WeakMap(), OPEN_ROAD = () => false;

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

function buildGrid(map, isShut) {
  const cols = Math.ceil(map.W / CELL) + 1, rows = Math.ceil(map.H / CELL) + 1, floor = new Uint8Array(cols * rows), { closed } = map;
  map.closed = null; // 会开合的门当它是开着的，和 crossings.js 一样
  try {
    for (let i = 0; i < floor.length; i++) {
      const x = i % cols * CELL, y = Math.floor(i / cols) * CELL;
      if (map.walkable(x, y, BODY) && !isShut(x, y)) floor[i] = map.walkable(x, y, ROOMY) ? WIDE : TIGHT;
    }
  } finally { map.closed = closed; }
  return { cols, rows, floor, fields: new Map() };
}

// fits 是更好的条件：有满足它的格子就先挑，没有就随便挑最近的
function cellNear({ cols, rows, floor }, { x, y }, fits = OPEN_ROAD) {
  const cx = Math.round(x / CELL), cy = Math.round(y / CELL);
  let best = -1, nearest = Infinity, fitting = -1, fittest = Infinity;
  for (let j = Math.max(0, cy - SNAP); j <= Math.min(rows - 1, cy + SNAP); j++) for (let i = Math.max(0, cx - SNAP); i <= Math.min(cols - 1, cx + SNAP); i++) {
    const far = Math.hypot(i * CELL - x, j * CELL - y);
    if (floor[j * cols + i] === BLOCKED) continue;
    if (far < nearest) { nearest = far; best = j * cols + i; }
    if (far < fittest && fits({ x: i * CELL, y: j * CELL })) { fittest = far; fitting = j * cols + i; }
  }
  return fitting < 0 ? best : fitting;
}

// 每格离 goal 还有几步。一圈一圈往外数，步数都是小整数，按步数分桶就不用排序
function countFrom({ cols, rows, floor }, goal) {
  const steps = new Int32Array(floor.length).fill(-1), far = new Int32Array(floor.length), rings = [[goal]]; // steps 含贴边多算的，用来挑路；far 是实际多远
  steps[goal] = 0;
  const reach = (from, dx, dy, cost) => {
    const x = from % cols + dx, y = Math.floor(from / cols) + dy, to = y * cols + x;
    if (x < 0 || y < 0 || x >= cols || y >= rows || floor[to] === BLOCKED) return;
    if (dx && dy && (floor[to - dx] === BLOCKED || floor[to - dy * cols] === BLOCKED)) return; // 不从两堵墙的夹角斜穿
    const n = steps[from] + cost + (floor[to] === TIGHT ? NEAR_EDGE : 0);
    if (steps[to] >= 0 && steps[to] <= n) return;
    steps[to] = n; far[to] = far[from] + cost; (rings[n] ||= []).push(to);
  };
  for (let n = 0; n < rings.length; n++) for (const at of rings[n] || []) {
    if (steps[at] !== n) continue;
    for (const [dx, dy] of SIDES) reach(at, dx, dy, STRAIGHT);
    for (const [dx, dy] of CORNERS) reach(at, dx, dy, SLANT);
  }
  return { steps, far };
}

const KEEP_FIELDS = 6;
function fieldTo(grid, goal) {
  const kept = grid.fields.get(goal) || countFrom(grid, goal);
  grid.fields.delete(goal); grid.fields.set(goal, kept); // 最近用过的排到最后
  if (grid.fields.size > KEEP_FIELDS) grid.fields.delete(grid.fields.keys().next().value);
  return kept;
}

/**
 * 从 from 去 to，现在该往哪走：{ x, y } 是眼前的拐弯处（直接走得到就是目标自己），length 是走过去一共多远。
 * isShut(x, y) 说这里有没有关着的铁门、没砸开的墙；它的结果变了要换一个 version。走不到时返回 null
 */
export function wayTo(map, from, to, isShut = OPEN_ROAD, version = "") {
  const clear = (a, b) => {
    const far = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(far / GLANCE));
    for (let i = 1; i < n; i++) { const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n; if (!map.walkable(x, y, BODY) || isShut(x, y)) return false; }
    return true;
  };
  if (clear(from, to)) return { x: to.x, y: to.y, length: Math.hypot(to.x - from.x, to.y - from.y), direct: true };
  let grid = grids.get(map);
  if (!grid || grid.version !== version) { grid = { ...buildGrid(map, isShut), version }; grids.set(map, grid); }
  const { cols } = grid, start = cellNear(grid, from, o => clear(from, o)), goal = cellNear(grid, to);
  if (start < 0 || goal < 0) return null;
  const { steps, far } = fieldTo(grid, goal);
  if (steps[start] < 0) return null;
  const spot = at => ({ x: at % cols * CELL, y: Math.floor(at / cols) * CELL });
  let at = start, turn = spot(start), rest = far[start];
  for (let walked = 0; walked < LOOK && at !== goal; walked += CELL) {
    const next = [...SIDES, ...CORNERS].map(([dx, dy]) => [dx, dy, at + dy * cols + dx]).filter(([dx, dy, k]) => steps[k] >= 0 && steps[k] < steps[at] && !(dx && dy && (grid.floor[k - dx] === BLOCKED || grid.floor[k - dy * cols] === BLOCKED))).sort((a, b) => steps[a[2]] - steps[b[2]])[0];
    if (!next) break;
    at = next[2];
    if (clear(from, spot(at))) { turn = spot(at); rest = far[at]; }
  }
  return { ...turn, length: Math.hypot(turn.x - from.x, turn.y - from.y) + rest * UNIT, direct: false };
}
