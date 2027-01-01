// 城外的十二个地方。形状来自图纸，这里负责把形状变成能走的地面、碰撞、敌人岗位和画面。
import { CityView, physics, glow, rgba, canvas, rng, lerp, clamp, FONT, EYE } from "./city.js";
import { FLOORS } from "./floors.js";
import { DEFS, HIDDEN_DEFS } from "./region-data.js";
import { PLAY } from "./mechanics.js";
import { paintDecor, paintDeep, paintTexture } from "./scenery.js";
import { getAtmosphere } from "./atmosphere.js";

export const U = 11; // 图纸一格等于多少像素
const G = 10, W = 320 * U, H = 200 * U, COLS = W / G + 1, ROWS = H / G + 1, TAU = Math.PI * 2;

export { W as REGION_W, H as REGION_H }; // 每张城外图都一样大

// ---------- 形状 ----------
const hexagon = ([x, y, r]) => Array.from({ length: 6 }, (_, i) => [x + Math.sin(i * TAU / 6) * r, y + Math.cos(i * TAU / 6) * r]);
const coil = ([x, y, r0, r1, turns]) => Array.from({ length: 121 }, (_, i) => { const t = i / 120, a = t * turns * TAU, r = lerp(r0, r1, t); return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
const normal = s => s.hex ? { poly: hexagon(s.hex) } : s.spiral ? { road: coil(s.spiral), w: s.w } : s.gear ? { disc: s.gear.slice(0, 3) } : s;
const toLine = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
export function inside(s, x, y) {
  if (s.rect) return x > s.rect[0] && x < s.rect[0] + s.rect[2] && y > s.rect[1] && y < s.rect[1] + s.rect[3];
  if (s.disc) return Math.hypot(x - s.disc[0], y - s.disc[1]) < s.disc[2];
  if (s.oval) return Math.hypot((x - s.oval[0]) / s.oval[2], (y - s.oval[1]) / s.oval[3]) < 1;
  if (s.ring) { const d = Math.hypot(x - s.ring[0], y - s.ring[1]); return d > s.ring[2] && d < s.ring[3]; }
  if (s.poly) { let on = false; const p = s.poly; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) on = !on; return on; }
  return s.road.some((p, i) => i && toLine(x, y, s.road[i - 1], p) < s.w / 2);
}
export function trace(g, s, grow = 0) { // 画出一个形状，grow 往外多画几格
  g.lineJoin = g.lineCap = "round"; g.beginPath();
  if (s.road) { s.road.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.lineWidth = s.w + grow * 2; g.stroke(); return; }
  if (s.ring) { g.lineWidth = s.ring[3] - s.ring[2] + grow * 2; g.arc(s.ring[0], s.ring[1], (s.ring[2] + s.ring[3]) / 2, 0, TAU); g.stroke(); return; }
  if (s.rect) g.rect(...s.rect); else if (s.disc) g.arc(...s.disc, 0, TAU); else if (s.oval) g.ellipse(...s.oval, 0, 0, TAU); else { s.poly.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); }
  g.fill(); if (grow) { g.lineWidth = grow * 2; g.stroke(); }
}

// 每个格子到边缘的距离：地面里是正数，外面是负数。碰撞、摆楼、找落脚点都查这张表。
function survey(floor) {
  const n = COLS * ROWS, land = new Uint8Array(n), field = new Float32Array(n);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) land[j * COLS + i] = floor.some(s => inside(s, i * G / U, j * G / U)) ? 1 : 0;
  for (const side of [1, 0]) {
    const d = new Float32Array(n).fill(1e6); for (let k = 0; k < n; k++) if (land[k] !== side) d[k] = 0;
    const pass = (from, to, step, near) => { for (let k = from; k !== to; k += step) { const x = k % COLS; for (const [dx, dy, c] of near) { const i = x + dx, j = Math.floor(k / COLS) + dy, v = i < 0 || j < 0 || i >= COLS || j >= ROWS ? (side ? 0 : 1e6) : d[j * COLS + i]; if (v + c < d[k]) d[k] = v + c; } } };
    pass(0, n, 1, [[-1, 0, 10], [0, -1, 10], [-1, -1, 14], [1, -1, 14]]); pass(n - 1, -1, -1, [[1, 0, 10], [0, 1, 10], [1, 1, 14], [-1, 1, 14]]);
    for (let k = 0; k < n; k++) if (land[k] === side) field[k] = side ? d[k] : -d[k];
  }
  return (x, y) => { const u = x / G, v = y / G, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= COLS - 1 || j >= ROWS - 1) return -999; const k = j * COLS + i, a = u - i, b = v - j; return (field[k] * (1 - a) + field[k + 1] * a) * (1 - b) + (field[k + COLS] * (1 - a) + field[k + COLS + 1] * a) * b; };
}

// 这张图有哪些能走的地面
export const floorOf = def => [...FLOORS[def.id], ...def.more || []].filter((_, i) => !def.drop?.includes(i)).map(normal);

export function makeRegion(def) {
  const floor = floorOf(def), depth = survey(floor), r = rng(def.seed), px = ([x, y]) => ({ x: x * U, y: y * U });
  const spots = []; for (let y = 40; y < H; y += 40) for (let x = 40; x < W; x += 40) if (depth(x, y) > 34) spots.push([x, y]);
  const region = { id: def.id, name: def.name, W, H, floor, depth, def, tint: def.colors[2], spots, closed: null, hidden: !!def.hidden, noLord: !!def.noLord };
  // 楼从深渊里长上来，紧贴着路边但不压路（屋顶沿用深暗底色，绝不亮于可走地面）
  const blocks = region.blocks = [], theme = { roof: def.colors[0], wall: [def.colors[0], def.wall || def.colors[1]], neon: [def.colors[2], def.colors[3], def.colors[2]] };
  const minClear = def.id === "beast" ? -110 : -34;
  for (let n = 0; n < 900 && blocks.length < def.blocks; n++) {
    const w = 150 + r() * 190, d = 130 + r() * 170, x = r() * (W - w), y = r() * (H - d); let near = -1e9, ok = true;
    for (let i = 0; i <= 6 && ok; i++) for (let j = 0; j <= 6; j++) { const v = depth(x + w * i / 6, y + d * j / 6); if (v > minClear) { ok = false; break; } near = Math.max(near, v); }
    if (ok && near > -230 && !blocks.some(b => x < b.x + b.w + 40 && x + w + 40 > b.x && y < b.y + b.d + 40 && y + d + 40 > b.y)) blocks.push({ x, y, w, d, h: def.tall[0] + r() * (def.tall[1] - def.tall[0]), base: -260, theme, text: def.words[blocks.length % def.words.length] });
  }
  const solid = (x, y) => blocks.some(b => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.d), room = rad => rad * 0.6 + 3, walkable = (x, y, rad) => { if (region.closed?.(x, y, rad)) return false; return depth(x, y) > room(rad) || !!(region.playWalkable && region.playWalkable(x, y, rad)); };
  // 沿「离边缘越来越远」的方向推回来，等于顺着边滑。距离表是 10 像素一格的台阶，方向要取宽一点才平顺；推得太远说明不是贴边走，交给原来的办法
  const nudge = (x, y, rad) => {
    const gx = depth(x + 18, y) - depth(x - 18, y), gy = depth(x, y + 18) - depth(x, y - 18), slope = Math.hypot(gx, gy), from = [x, y];
    if (slope < 4) return null;
    for (let i = 0; i < 3 && !walkable(x, y, rad); i++) { const push = room(rad) - depth(x, y) + 0.2; if (push <= 0) return null; x += gx / slope * push; y += gy / slope * push; }
    return Math.hypot(x - from[0], y - from[1]) < 26 ? [x, y] : null;
  };
  region.isAbyss = (x, y) => depth(x, y) < -6 && !solid(x, y);
  Object.assign(region, physics(walkable, solid, spots, nudge));
  const stand = p => { const o = px(p); if (depth(o.x, o.y) > 40) return o; const [x, y] = region.street(o.x, o.y); return { x, y }; };
  region.start = stand(def.gates[0][1]);
  region.shrines = def.shrines.map((p, i) => ({ id: `${def.id}-${i}`, ...stand(p) }));
  const farIn = s => Math.hypot(s.x - region.start.x, s.y - region.start.y), nearest = Math.min(...region.shrines.map(farIn)); // 倒下时要说得出回到哪一个
  region.shrines = region.shrines.map((s, i) => ({ ...s, label: `${def.name}${farIn(s) === nearest ? "入口" : i > 1 ? "首领门前" : "深处"}` })); // 路特别长的图在首领门口多放一个
  region.gates = def.gates.map(([to, p, opt]) => ({ to, ...stand(p), ...(opt || {}) }));
  region.lords = def.noLord ? [] : [{ id: def.id, lord: `lord_${def.id}`, ...stand(def.lord), color: def.colors[2], name: `${def.name}的封印`, squad: def.guard || [] }];
  if (def.task) region.task = { kind: def.task.kind, label: def.task.label, at: def.task.at.map((o, i) => ({ ...stand(o), name: def.task.names?.[i], squad: def.task.squads?.[i] || [], called: false })) };
  // 跳板：每对平台各放一块，踩上去就飞到对面
  if (def.jumps) { region.pads = []; for (const [a, b] of def.jumps) { const A = px(a), B = px(b), t = Math.atan2(B.y - A.y, B.x - A.x), edge = (o, t) => { let d = 0; while (depth(o.x + Math.cos(t) * (d + 10), o.y + Math.sin(t) * (d + 10)) > 26 && d < 900) d += 10; return { x: o.x + Math.cos(t) * d, y: o.y + Math.sin(t) * d }; }, p = edge(A, t), q = edge(B, t + Math.PI), land = (o, t) => ({ x: o.x + Math.cos(t) * 64, y: o.y + Math.sin(t) * 64 }); region.pads.push({ ...p, to: land(q, t) }, { ...q, to: land(p, t + Math.PI) }); } }
  // 一队三四个，离入口、首领和别的队都有距离
  const keep = [region.start, ...region.shrines, ...region.gates], posts = [], clear = (x, y, x2, y2) => { for (let i = 0; i <= 8; i++) if (!walkable(lerp(x, x2, i / 8), lerp(y, y2, i / 8), 40)) return false; return true; }; region.patrols = [];
  for (let n = 0; n < 1500 && posts.length < def.packs; n++) {
    const [x, y] = spots[Math.floor(r() * spots.length)], end = spots.find(([a, b]) => { const d = Math.hypot(a - x, b - y); return d > 130 && d < 300 && r() < 0.08 && clear(x, y, a, b); });
    if (!end || keep.some(o => Math.hypot(o.x - x, o.y - y) < 430) || (region.lords[0] && Math.hypot(region.lords[0].x - x, region.lords[0].y - y) < 430) || posts.some(o => Math.hypot(o[0] - x, o[1] - y) < 330)) continue;
    const k = posts.push([x, y]), size = 5 + k % 2; let i = 0; for (const [dx, dy] of [[0, 0], [-54, 44], [54, 44], [0, -62], [-62, -30], [62, -30], [0, 78], [-96, 0], [96, 0], [-40, 100], [40, -110], [0, 130], [130, 40]]) { const q = [x + dx, y + dy, end[0] + dx, end[1] + dy]; if (i < size && walkable(q[0], q[1], 24) && walkable(q[2], q[3], 24)) { region.patrols.push([def.mix[(k + i) % def.mix.length], ...q, i === 0 && k % 2 === 0]); i++; } }
  }
  region.barrels = Array.from({ length: def.barrels ?? 6 }, () => spots[Math.floor(r() * spots.length)]).filter(([x, y]) => keep.every(o => Math.hypot(o.x - x, o.y - y) > 160));
  const info = { name: def.name, en: def.en, neon: [def.colors[2], def.colors[3]], air: def.air, hint: def.hint };
  region.tier = () => def.tier; region.area = () => def.id; region.info = () => info; region.view = () => new RegionView(region); region.play = PLAY[def.id]?.(region, r);
  region.chart = (ctx, s, big) => {
    ctx.save(); ctx.scale(U * s, U * s);
    if (def.jumps?.length) {
      ctx.strokeStyle = rgba(def.colors[2], big ? 0.52 : 0.48);
      ctx.lineWidth = big ? 1.8 : 2.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      for (const [a, b] of def.jumps) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = ctx.strokeStyle = rgba(def.colors[2], big ? 0.45 : 0.6);
    for (const f of floor) trace(ctx, f);
    ctx.restore();
  };
  return region;
}

const LANDMARK_ALPHA = [0.84, 0.50, 0.14], LANDMARK_FADE_SPEED = 3.5; // 平时、附近有敌人、首领战
const OVERHEAD_ALPHA = 0.28; // 树冠、大钟、灯笼盖到主角头上时淡到这么多，跟城里的房顶一样
class RegionView extends CityView {
  constructor(map) {
    super(map); this.map = map; const d = this.def = map.def, r = rng(d.seed + 9); this.dust = d.dust; this.signs = [];
    // 城外路灯按区域质感分流（木质/古风/有机图用暗木挂灯柱，现代/工业图用钢灯柱，避开城门与存档点）
    const postStyle = ["beast", "library", "bellwell", "inkhall", "lantern", "temple", "garden", "wreck"].includes(d.id) ? "post" : "pole";
    this.lamps = [];
    for (const [x, y] of map.spots) {
      if (map.depth(x, y) < 52 && !this.lamps.some(l => Math.hypot(l.x - x, l.y - y) < 420)
        && !map.gates.some(g => Math.hypot(g.x - x, g.y - y) < 120)
        && !map.shrines.some(sh => Math.hypot(sh.x - x, sh.y - y) < 95)) {
        this.lamps.push({ x, y, color: d.colors[2], wash: d.colors[0], style: postStyle });
      }
    }
    this.blocks = map.blocks.map((b, i) => this._dress(b, i));
    this.floor = this._paint(r); [this.slab, this.slabCtx] = canvas(W / 4, H / 4); const g = this.slabCtx; g.scale(U / 4, U / 4); g.fillStyle = g.strokeStyle = d.colors[0]; for (const s of map.floor) trace(g, s, 0.4);
    this.tiles = [31, 57].map(seed => paintDeep(d.deep, d.colors, seed));
    // 路边的树、竹子、齿轮、帐篷、飞艇这些，长在地面外面；按各自斜俯视朝向锁定旋转角，且近地面装饰一律避开城门与存档点
    this.decor = [];
    for (const [kind, rawN, size, z] of d.decor) {
      const isLantern = kind === "lantern";
      const n = isLantern ? Math.min(rawN, 14) : rawN;
      const minOut = isLantern ? 14 : (kind === "balloon" ? 115 : kind === "bell" ? 64 : kind === "coil" ? 56 : kind === "book" ? 54 : kind === "bone" ? 18 : 26);
      const maxOut = isLantern ? 44 : (kind === "bone" ? 105 : 330);
      const zBase = isLantern ? Math.min(34, z) : z;
      const spacing = isLantern ? 1.4 : 0.86;
      const art = [0, 1, 2].map(i => paintDecor(kind, size, d.colors, rng(d.seed + i * 5)));
      for (let k = 0, tries = 0; k < n && tries < n * 16; tries++) {
        const x = r() * W, y = r() * H, out = -map.depth(x, y);
        if (out < minOut || out > maxOut || map.solid(x, y)) continue;
        if (Math.abs(zBase) < 110 && (map.gates.some(g => Math.hypot(g.x - x, g.y - y) < 165) || map.shrines.some(sh => Math.hypot(sh.x - x, sh.y - y) < 120))) continue;
        if (this.decor.some(o => Math.hypot(o.x - x, o.y - y) < (o.size + size) * spacing)) continue;
        k++;
        const turn = (kind === "tent" || kind === "carousel" || kind === "coil") ? 0
          : kind === "balloon" ? -0.38 + (r() - 0.5) * 0.14
          : kind === "mast" ? (r() - 0.5) * 0.42
          : kind === "bell" ? (r() - 0.5) * 0.16
          : kind === "book" ? (r() - 0.5) * 0.34
          : (kind === "bamboo" || kind === "scroll" || kind === "lantern") ? (r() - 0.5) * 0.24
          : r() * TAU;
        this.decor.push({ kind, x, y, z: zBase * (0.7 + r() * 0.6), size: size * (0.82 + r() * 0.36), art: art[k % 3], turn, spin: kind === "gear" || kind === "prop" ? (k % 2 ? 0.4 : -0.4) : 0, sway: kind === "tree" || kind === "bamboo" || kind === "scroll" || kind === "bell" ? 0.04 : 0 });
      }
    }
    for (const [kind, x, y, size, z, spin] of d.landmark) this.decor.push({ kind, x: x * U, y: y * U, z, size, art: paintDecor(kind, size, d.colors, r), turn: 0, spin: spin || 0, sway: 0, big: true });
  }

  _paint(r) {
    const [out, f] = canvas(W, H), [mask, m] = canvas(W, H), d = this.def, map = this.map; m.scale(U, U); for (const s of map.floor) trace(m, s);
    f.fillStyle = d.colors[1]; f.fillRect(0, 0, W, H); paintTexture(f, d.ground, W, H, d.colors, r);
    const softWash = (x, y, color, size, a) => { f.globalCompositeOperation = "lighter"; f.globalAlpha = a; f.drawImage(glow(color), x - size, y - size, size * 2, size * 2); };
    const L = map.lords[0] || map.task?.at?.[map.task.at.length - 1] || map.shrines[0] || map.start;
    // 统一压暗至有色暗夜（落点 V=16%–24%，保留各图主色与路灯下湿润反光，绝不发灰死黑）
    f.globalCompositeOperation = "multiply"; f.fillStyle = d.night; f.fillRect(0, 0, W, H);
    const wet = d.air === "rain" || d.ground === "glass" || d.ground === "metal";
    for (const l of this.lamps) {
      softWash(l.x, l.y, l.color, 96, 0.13);
      if (wet) {
        f.save();
        f.globalCompositeOperation = "source-over"; f.fillStyle = "rgba(5,10,22,0.24)";
        f.beginPath(); f.ellipse(l.x, l.y + 12, 42, 16, 0, 0, TAU); f.fill(); f.clip();
        f.globalCompositeOperation = "lighter"; f.globalAlpha = 0.18;
        f.drawImage(glow(l.color), l.x - 44, l.y - 4, 88, 36);
        f.restore();
      }
    }
    softWash(L.x, L.y, d.colors[2], 290, 0.11);
    f.globalAlpha = 1; f.globalCompositeOperation = "source-over";
    for (const [rad, w] of [[210, 2.4], [176, 1.2], [96, 1.2], [44, 2.0]]) { f.strokeStyle = rgba(d.colors[2], 0.28); f.lineWidth = w; f.beginPath(); f.arc(L.x, L.y, rad, 0, TAU); f.stroke(); }
    this._paintDetails(f, r);
    f.globalCompositeOperation = "destination-in"; f.drawImage(mask, 0, 0);
    f.globalCompositeOperation = "destination-over"; f.save(); f.scale(U, U);
    // 平台边沿改暗色哑光石/钢路缘，不再描高饱和霓虹发光边（docs/ART_DIRECTION.md §2）
    const rimSpec = {
      metal:  { col: "#2a384c", blur: 0, grow: 0.24 },
      glass:  { col: "#2e3c5c", blur: 0, grow: 0.24 },
      tiles:  { col: "#3c2846", blur: 0, grow: 0.24 },
      grass:  { col: "#1f423e", blur: 0, grow: 0.24 },
      stone:  { col: "#2b3a42", blur: 0, grow: 0.24 },
      planks: { col: "#443226", blur: 0, grow: 0.22 },
      sand:   { col: "#423328", blur: 0, grow: 0.24 },
      brass:  { col: "#543e22", blur: 0, grow: 0.24 },
    }[d.ground] || { col: "#2a384c", blur: 0, grow: 0.24 };
    f.fillStyle = f.strokeStyle = rimSpec.col; f.shadowBlur = 0; for (const s of map.floor) trace(f, s, rimSpec.grow);
    f.fillStyle = f.strokeStyle = "rgba(4,6,14,0.95)"; for (const s of map.floor) trace(f, s, 0.85);
    f.restore(); f.globalCompositeOperation = "source-over"; return out;
  }

  // 十二+三张城外地图的低调有机地面肌理（烘焙进底图，彻底清除调试感亮线框/空心圆/高光水洼，同时保持 detailCount >= 150）
  _paintDetails(f, r) {
    const d = this.def, map = this.map, cols = d.colors, W = map.W, H = map.H, g = d.ground;
    const weather = getAtmosphere(map.id).weather;
    let count = 0;
    const land = (x, y, m = 34) => map.depth(x, y) > m;
    const pick = () => { for (let i = 0; i < 12; i++) { const x = r() * W, y = r() * H; if (land(x, y)) return [x, y]; } return null; };
    // 1) 通用低调暗肌理：细裂纹、深水渍/煤灰暗斑、轻微石板暗块（绝不画亮框与圆圈）
    for (let i = 0; i < 220; i++) {
      const pt = pick(); if (!pt) continue;
      const [x, y] = pt; count++;
      if (i % 3 === 0) {
        f.strokeStyle = g === "glass" ? "rgba(130,164,210,0.12)" : "rgba(4,7,14,0.34)"; f.lineWidth = 1.2;
        f.beginPath(); let a = r() * TAU, px = x, py = y; f.moveTo(px, py);
        for (let k = 0; k < 4; k++) { a += (r() - 0.5) * 1.2; px += Math.cos(a) * (10 + r() * 16); py += Math.sin(a) * (10 + r() * 16); f.lineTo(px, py); }
        f.stroke();
      } else if (i % 3 === 1) {
        const s = 28 + r() * 64, q = f.createRadialGradient(x, y, 2, x, y, s);
        q.addColorStop(0, "rgba(0,0,0,0.22)"); q.addColorStop(1, "rgba(0,0,0,0)");
        f.fillStyle = q; f.fillRect(x - s, y - s, s * 2, s * 2);
      } else {
        const w = 18 + r() * 28, h = 10 + r() * 18;
        f.fillStyle = "rgba(0,0,0,0.14)"; f.fillRect(x - w / 2, y - h / 2, w, h);
      }
    }
    // 2) 按地面材质补克制细节（暗底低对比，零糖果杂色）
    if (g === "metal") {
      for (let i = 0; i < 18; i++) {
        const pt = pick(); if (!pt) continue; const [x, y] = pt; count++;
        const w = 64 + r() * 90, h = 22 + r() * 24;
        f.fillStyle = "rgba(6,9,16,0.26)"; f.fillRect(x - w / 2, y - h / 2, w, h);
        f.strokeStyle = "rgba(68,88,116,0.22)"; f.lineWidth = 1.0; f.strokeRect(x - w / 2, y - h / 2, w, h);
      }
    } else if (g === "planks") {
      for (let i = 0; i < 20; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; const w = 56 + r() * 110; f.strokeStyle = "rgba(0,0,0,0.34)"; f.lineWidth = 1.2; f.beginPath(); f.moveTo(x - w / 2, y); f.lineTo(x + w / 2, y); f.stroke(); }
    } else if (g === "grass") {
      for (let i = 0; i < 70; i++) {
        const pt = pick(); if (!pt) continue; const [x, y] = pt; count++;
        f.strokeStyle = i % 2 ? "rgba(74,132,118,0.20)" : "rgba(4,18,14,0.38)"; f.lineWidth = 1.4;
        f.beginPath(); f.moveTo(x, y); f.quadraticCurveTo(x + (r() - 0.5) * 7, y - 8, x + (r() - 0.5) * 10, y - 13 - r() * 6); f.stroke();
      }
      for (let i = 0; i < 12; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; const s = 34 + r() * 62; f.fillStyle = "rgba(18,52,48,0.18)"; f.beginPath(); f.ellipse(x, y, s, s * 0.55, r() * 3, 0, TAU); f.fill(); }
    } else if (g === "tiles") {
      for (let i = 0; i < 18; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; f.fillStyle = "rgba(8,5,16,0.22)"; f.fillRect(x - 18, y - 14, 36, 28); }
    } else if (g === "stone") {
      for (let i = 0; i < 36; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; f.fillStyle = "rgba(24,52,44,0.20)"; f.beginPath(); f.ellipse(x, y, 12 + r() * 24, 7 + r() * 14, r() * 3, 0, TAU); f.fill(); }
    } else if (g === "sand") {
      for (let i = 0; i < 60; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; f.strokeStyle = i % 2 ? "rgba(180,148,112,0.12)" : "rgba(28,16,8,0.28)"; f.lineWidth = 1.3; f.beginPath(); f.moveTo(x - 18, y); f.quadraticCurveTo(x, y - 7, x + 18, y); f.stroke(); }
    } else if (g === "brass") {
      for (let i = 0; i < 24; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; f.strokeStyle = i % 2 ? "rgba(186,142,84,0.13)" : "rgba(24,14,4,0.34)"; f.lineWidth = 1.6; f.beginPath(); f.arc(x, y, 22 + r() * 44, 0, TAU); f.stroke(); }
    } else if (g === "glass") {
      for (let i = 0; i < 22; i++) {
        const pt = pick(); if (!pt) continue; const [x, y] = pt; count++;
        f.save(); f.translate(x, y); f.rotate((i % 2 ? -1 : 1) * 0.65);
        const q = f.createLinearGradient(-36, 0, 36, 0); q.addColorStop(0, "rgba(255,255,255,0)"); q.addColorStop(0.5, rgba(cols[2], 0.12)); q.addColorStop(1, "rgba(255,255,255,0)");
        f.fillStyle = q; f.fillRect(-36, -4, 72, 8); f.restore();
      }
    }
    // 3) 天气落在地面的克制微痕（无高光水洼、无霓虹圈）
    if (weather === "rain") {
      for (let i = 0; i < 24; i++) {
        const pt = pick(); if (!pt) continue; const [x, y] = pt; count++;
        f.fillStyle = "rgba(18,30,48,0.22)";
        f.beginPath(); f.ellipse(x, y, 24 + r() * 36, 9 + r() * 13, 0, 0, TAU); f.fill();
      }
    } else if (weather === "ash") {
      for (let i = 0; i < 36; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; f.fillStyle = rgba(cols[2], 0.18); f.beginPath(); f.arc(x, y, 1.3 + r() * 1.4, 0, TAU); f.fill(); }
    } else if (weather === "snow") {
      for (let i = 0; i < 24; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; f.fillStyle = "rgba(120,174,210,0.11)"; f.beginPath(); f.ellipse(x, y, 26 + r() * 34, 12 + r() * 15, 0, 0, TAU); f.fill(); }
    } else if (weather === "fog") {
      for (let i = 0; i < 22; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; const s = 30 + r() * 44, q = f.createRadialGradient(x, y, 2, x, y, s); q.addColorStop(0, "rgba(140,172,202,0.07)"); q.addColorStop(0.6, "rgba(120,152,182,0.025)"); q.addColorStop(1, "rgba(120,152,182,0)"); f.fillStyle = q; f.fillRect(x - s, y - s, s * 2, s * 2); }
    } else if (d.dust) {
      for (let i = 0; i < 24; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; f.fillStyle = d.dust; f.globalAlpha = 0.14; f.beginPath(); f.arc(x, y, 1 + r() * 1.2, 0, TAU); f.fill(); f.globalAlpha = 1; }
    }
    this.detailCount = count;
  }

  _drawAbyss(time) {
    const c = this.cam, g = this.abyssCtx, d = this.def, w = Math.round(c.vw / 2), h = Math.round(c.vh / 2); if (this.abyss.width !== w || this.abyss.height !== h) { this.abyss.width = w; this.abyss.height = h; }
    g.setTransform(0.5, 0, 0, 0.5, w / 2 - c.x / 2, h / 2 - c.y / 2); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    const q = g.createRadialGradient(c.x, c.y, 60, c.x, c.y, c.vw * 0.66); d.sky.forEach((color, i) => q.addColorStop(i / (d.sky.length - 1), color)); g.fillStyle = q; g.fillRect(c.x - c.vw / 2, c.y - c.vh / 2, c.vw, c.vh);
    this.tiles.forEach((tile, i) => { const s = EYE / (EYE + (i ? 420 : 900)), v = d.drift * (i ? 1.7 : 1) * time, pw = c.vw / s, ph = c.vh / s; g.save(); g.translate(c.x, c.y); g.scale(s, s); g.translate(-c.x - v, -c.y - v * 0.3); g.globalAlpha = i ? 0.8 : 0.6; g.fillStyle = tile.pattern ||= g.createPattern(tile, "repeat"); g.fillRect(c.x + v - pw / 2 - 4, c.y + v * 0.3 - ph / 2 - 4, pw + 8, ph + 8); g.restore(); });
  }
  // 地面的厚度：把整块剪影往下叠几层
  _drawSlabs(ctx) {
    const c = this.cam; ctx.save(); ctx.imageSmoothingEnabled = true; for (const z of [-120, -90, -60, -30, -8]) { const s = EYE / (EYE - z), vw = c.vw / s, vh = c.vh / s; ctx.globalAlpha = z === -120 ? 0.75 : 1; ctx.save(); ctx.beginPath(); ctx.rect(c.x - c.vw / 2, c.y - c.vh / 2, c.vw, c.vh); ctx.clip(); const x = c.x - vw / 2, y = c.y - vh / 2; ctx.drawImage(this.slab, x / 4, y / 4, vw / 4, vh / 4, c.x - c.vw / 2, c.y - c.vh / 2, c.vw, c.vh); ctx.restore(); } ctx.restore();
  }
  below(ctx, time) { super.below(ctx, time); for (const o of this.decor) if (o.z < 0) this._drawDecor(ctx, o, time); }
  // 头顶的大地标（旋转木马、船壳、巨树）平时是风景，打起来就变淡，首领战时几乎透明，不能挡住人
  _thinLandmarks(time) {
    const dt = Math.max(0, Math.min(0.1, time - (this.thinAt ?? time))), goal = LANDMARK_ALPHA[this.fightLevel || 0];
    this.thinAt = time;
    this.bigAlpha = (this.bigAlpha ?? 1) + (goal - (this.bigAlpha ?? 1)) * Math.min(1, dt * LANDMARK_FADE_SPEED);
  }
  above(ctx, time) { this._thinLandmarks(time); const list = this.decor.filter(o => o.z >= 0 && this.sees(o.x, o.y, 420)); for (const o of list) if (!o.big) this._drawDecor(ctx, o, time); super.above(ctx, time); ctx.save(); ctx.globalAlpha *= this.bigAlpha; for (const o of list) if (o.big) this._drawDecor(ctx, o, time); ctx.restore(); }
  _drawDecor(ctx, o, time) {
    const p = this.point(o.x, o.y, o.z), s = o.size * p[2];
    // 第二只头奖气球正好位于旋转木马轴心。整座木马淡出，连支撑柱和投影一起处理。
    const overPrize = this.map.id === "park" && o.kind === "carousel";
    if (overPrize) {
      ctx.save();
      const distance = Math.hypot(o.x - this.cam.x, o.y - this.cam.y);
      ctx.globalAlpha *= clamp((distance - 250) / 390, 0.07, 1);
    }
    const hasStem = o.z > 0 && (o.kind === "tree" || o.kind === "mast" || o.kind === "coil" || o.kind === "carousel" || o.kind === "mirror" || o.kind === "eye");
    if (hasStem) { const q = this.point(o.x, o.y, -160); ctx.strokeStyle = "#050812"; ctx.lineWidth = Math.max(6, o.size * 0.11); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); ctx.strokeStyle = this.def.stem || this.def.colors[0]; ctx.lineWidth = Math.max(3.2, o.size * 0.065); ctx.stroke(); }
    else if (o.z > 0 && o.kind === "lantern" && !o.big) { const q = this.point(o.x, o.y, 0); ctx.strokeStyle = "#050812"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); ctx.strokeStyle = "#3a2e28"; ctx.lineWidth = 2.4; ctx.stroke(); }
    if (o.z >= 0 && o.kind !== "lantern") { const q = this.point(o.x, o.y, 0); ctx.save(); ctx.fillStyle = "rgba(0,0,0,0.32)"; ctx.beginPath(); ctx.ellipse(q[0] + s * 0.06, q[1] + s * 0.1, s * 0.46, s * 0.24, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(o.turn + o.spin * time + Math.sin(time * 1.1 + o.x) * o.sway);
    if (o.z < -120 && !o.big) ctx.globalAlpha *= 0.42;
    else if (o.z < 0 && !o.big) ctx.globalAlpha *= 0.56;
    if (o.big && this.map.play?.fade) ctx.globalAlpha *= this.map.play.fade;
    const at = this.hero || this.cam, near = Math.hypot(p[0] - at.x, p[1] - at.y + 36); // 主角胸口到它中心多远
    ctx.globalAlpha *= lerp(OVERHEAD_ALPHA, 1, clamp((near - s * 0.85) / (s * 0.3), 0, 1)); // 盖到主角头上就变淡，边上也一样
    ctx.drawImage(o.art, -s, -s, s * 2, s * 2); ctx.restore();
    if (overPrize) ctx.restore();
  }
}
export { FONT };
// 名字和颜色随时能查；真正的地图走进去才造，只留最近一张
export const regions = DEFS.map(d => ({ id: d.id, name: d.name, tier: d.tier, tint: d.colors[2], gates: d.gates.map(([to]) => to) }));
export const hiddenRegions = HIDDEN_DEFS.map(d => ({ id: d.id, name: d.name, tint: d.colors[2], gates: d.gates.map(([to]) => to), hidden: true }));
const ALL_DEFS = [...DEFS, ...HIDDEN_DEFS];
const cache = new Map();
export const openRegion = id => { if (cache.has(id)) return cache.get(id); const def = ALL_DEFS.find(d => d.id === id); if (!def) return null; if (cache.size > 3) cache.clear(); const region = makeRegion(def); cache.set(id, region); return region; };
