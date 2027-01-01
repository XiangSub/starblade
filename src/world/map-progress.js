// 地图走了多少：大地图和冒险日志用同一个算法，只算有路的格子，全走过就是 100%
import { PLATES, THRONE, CITY_W, CITY_H } from "./city-data.js";
import { DEFS, HIDDEN_DEFS } from "./region-data.js";
import { floorOf, inside, REGION_H, REGION_W, U } from "./region.js";

export const CELL = 100; // 一格多大；存档里记的是走到过的格子
const PER_ROW = 40; // 编号 = 行 × 40 + 列
export const cellAt = (x, y) => Math.floor(y / CELL) * PER_ROW + Math.floor(x / CELL);

// 中间那一点有路，就算有路的格子
function cells(width, height, isFloor) {
  const list = [];
  for (let y = CELL / 2; y < height; y += CELL) for (let x = CELL / 2; x < width; x += CELL) if (isFloor(x, y)) list.push(cellAt(x, y));
  return list;
}
const onPlate = (x, y, plate) => x > plate.x && x < plate.x + plate.w && y > plate.y && y < plate.y + plate.h;
const onThrone = (x, y) => Math.hypot(x - THRONE.x, y - THRONE.y) < THRONE.r;
const zoneCells = zone => cells(CITY_W, CITY_H, (x, y) => PLATES.some(p => p.zone === zone && onPlate(x, y, p)) || (zone === "core" && onThrone(x, y)));
const regionCells = id => { const floor = floorOf([...DEFS, ...HIDDEN_DEFS].find(d => d.id === id)); return cells(REGION_W, REGION_H, (x, y) => floor.some(s => inside(s, x / U, y / U))); };

const known = new Map();
const remember = (key, make) => { if (!known.has(key)) known.set(key, make()); return known.get(key); };
const ZONE_IDS = [...new Set(PLATES.map(p => p.zone))];
export const cityZoneCells = zone => remember(`city/${zone}`, () => zoneCells(zone));
const cellsOf = id => remember(id, () => (id === "city" ? [...new Set(ZONE_IDS.flatMap(cityZoneCells))] : regionCells(id)));

const share = (list, seen) => { const n = list.filter(cell => seen.has(cell)).length; return n ? Math.max(1, Math.floor(n / list.length * 100)) : 0; };
export const exploredShare = (mapId, seen) => share(cellsOf(mapId), seen);
export const exploredZone = (zone, seen) => share(cityZoneCells(zone), seen);
