#!/usr/bin/env node
// 地图不许重复：形状、玩法、目标、地标、天气、专属敌人都不能撞。新增地图后运行，撞车即失败。
import fs from "node:fs";

const maps = JSON.parse(fs.readFileSync(process.argv[2] || new URL("../docs/concept/maps.json", import.meta.url), "utf8"));
const LIMIT = 0.45; // 任意两张图可走区域的重合上限
const circle = (x, y, rx, ry, n = 48, f = () => 1) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [x + Math.cos(a) * rx * f(i), y + Math.sin(a) * ry * f(i)]; });

export function outline(s) {
  if (s.rect) { const [x, y, w, h] = s.rect; return { poly: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] }; }
  if (s.disc) return { poly: circle(s.disc[0], s.disc[1], s.disc[2], s.disc[2]) };
  if (s.oval) return { poly: circle(...s.oval) };
  if (s.hex) return { poly: circle(s.hex[0], s.hex[1], s.hex[2], s.hex[2], 6) };
  if (s.gear) { const [x, y, r, n] = s.gear; return { poly: circle(x, y, r, r, n * 4, i => i % 4 < 2 ? 1 : 0.84) }; }
  if (s.ring) return { poly: circle(s.ring[0], s.ring[1], s.ring[3], s.ring[3]), hole: circle(s.ring[0], s.ring[1], s.ring[2], s.ring[2]) };
  if (s.spiral) { const [x, y, r0, r1, turns] = s.spiral; return { line: Array.from({ length: 90 }, (_, i) => { const k = i / 89, a = k * turns * Math.PI * 2, r = r0 + (r1 - r0) * k; return [x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r]; }), w: s.w }; }
  if (s.road) return { line: s.road, w: s.w };
  return { poly: s.poly };
}
const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const away = (l, x, y) => { let d = Infinity; for (let i = 1; i < l.length; i++) { const [ax, ay] = l[i - 1], [bx, by] = l[i], n = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / n)); d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay))); } return d; };
const cells = map => { const shapes = map.floor.map(outline), out = new Set(); for (let y = 2; y < 200; y += 4) for (let x = 2; x < 320; x += 4) { if ((map.blocks || []).some(([a, b, w, h]) => x > a && x < a + w && y > b && y < b + h)) continue; if (shapes.some(s => s.line ? away(s.line, x, y) <= s.w / 2 : inside(s.poly, x, y) && !(s.hole && inside(s.hole, x, y)))) out.add(y * 320 + x); } return out; };

const problems = [];
for (const key of ["id", "name", "play", "goal", "landmark", "again", "air"]) { const seen = new Map(); for (const m of maps) { if (!m[key]) problems.push(`${m.name || m.id} 缺少 ${key}`); if (seen.has(m[key])) problems.push(`${m.name} 和 ${seen.get(m[key])} 的 ${key} 重复`); seen.set(m[key], m.name); } }
const verbs = new Map(); for (const m of maps) { const v = m.play.split("。")[0]; if (verbs.has(v)) problems.push(`${m.name} 和 ${verbs.get(v)} 玩法相同`); verbs.set(v, m.name); }
const foes = new Map(); for (const m of maps) { if ((m.foes || []).length < 2) problems.push(`${m.name} 至少要两种专属敌人`); for (const f of m.foes || []) { if (foes.has(f)) problems.push(`${f} 同时出现在 ${m.name} 和 ${foes.get(f)}`); foes.set(f, m.name); } }
const byId = new Map(maps.map(m => [m.id, m])); for (const m of maps) { if (m.to.length < 2) problems.push(`${m.name} 至少要有两条路进出`); for (const t of m.to) if (!byId.get(t)?.to.includes(m.id)) problems.push(`${m.name} 到 ${t} 的路没有双向接通`); }
const reach = new Set([maps[0].id]); for (const id of reach) for (const t of byId.get(id).to) reach.add(t); if (reach.size !== maps.length) problems.push(`有 ${maps.length - reach.size} 张图走不到`);
const area = maps.map(cells), pairs = []; for (let i = 0; i < maps.length; i++) for (let j = i + 1; j < maps.length; j++) { let n = 0; for (const c of area[i]) if (area[j].has(c)) n++; pairs.push([n / (area[i].size + area[j].size - n), maps[i].name, maps[j].name]); }
pairs.sort((a, b) => b[0] - a[0]); for (const [v, a, b] of pairs) if (v > LIMIT) problems.push(`${a} 和 ${b} 形状太像，重合 ${(v * 100).toFixed(0)}%`);
console.log(`${maps.length} 张图，${foes.size} 种专属敌人。形状最像的一对：${pairs[0][1]} 和 ${pairs[0][2]}，重合 ${(pairs[0][0] * 100).toFixed(0)}%（上限 ${LIMIT * 100}%）`);
if (problems.length) { console.log("不合格：\n  " + problems.join("\n  ")); process.exit(1); }
console.log("没有重复。");
