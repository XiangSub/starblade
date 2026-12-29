// 城外的十二个地方。形状来自图纸，这里负责把形状变成能走的地面、碰撞、敌人岗位和画面。
import { CityView, physics, glow, rgba, canvas, rng, lerp, clamp, FONT, EYE } from "./city.js";
import { FLOORS } from "./floors.js";
import { DEFS, HIDDEN_DEFS } from "./region-data.js";
import { PLAY } from "./mechanics.js";
import { paintDecor, paintDeep, paintTexture } from "./scenery.js";
import { getAtmosphere } from "./atmosphere.js";

export const U = 11; // 图纸一格等于多少像素
const G = 10, W = 320 * U, H = 200 * U, COLS = W / G + 1, ROWS = H / G + 1, TAU = Math.PI * 2;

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

export function makeRegion(def) {
  const floor = [...FLOORS[def.id], ...def.more || []].filter((_, i) => !def.drop?.includes(i)).map(normal), depth = survey(floor), r = rng(def.seed), px = ([x, y]) => ({ x: x * U, y: y * U });
  const spots = []; for (let y = 40; y < H; y += 40) for (let x = 40; x < W; x += 40) if (depth(x, y) > 34) spots.push([x, y]);
  const region = { id: def.id, name: def.name, W, H, floor, depth, def, tint: def.colors[2], spots, closed: null, hidden: !!def.hidden, noLord: !!def.noLord };
  // 楼从深渊里长上来，紧贴着路边但不压路
  const blocks = region.blocks = [], theme = { wall: [def.colors[0], def.wall || def.colors[1]], neon: [def.colors[2], def.colors[3], def.colors[2]] };
  for (let n = 0; n < 900 && blocks.length < def.blocks; n++) {
    const w = 150 + r() * 190, d = 130 + r() * 170, x = r() * (W - w), y = r() * (H - d); let near = -1e9, ok = true;
    for (let i = 0; i <= 6 && ok; i++) for (let j = 0; j <= 6; j++) { const v = depth(x + w * i / 6, y + d * j / 6); if (v > -30) { ok = false; break; } near = Math.max(near, v); }
    if (ok && near > -230 && !blocks.some(b => x < b.x + b.w + 40 && x + w + 40 > b.x && y < b.y + b.d + 40 && y + d + 40 > b.y)) blocks.push({ x, y, w, d, h: def.tall[0] + r() * (def.tall[1] - def.tall[0]), base: -260, theme, text: def.words[blocks.length % def.words.length] });
  }
  const solid = (x, y) => blocks.some(b => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.d), walkable = (x, y, rad) => { if (region.closed?.(x, y, rad)) return false; return depth(x, y) > rad * 0.6 + 3 || !!(region.playWalkable && region.playWalkable(x, y, rad)); };
  region.isAbyss = (x, y) => depth(x, y) < -6 && !solid(x, y);
  Object.assign(region, physics(walkable, solid, spots));
  const stand = p => { const o = px(p); if (depth(o.x, o.y) > 40) return o; const [x, y] = region.street(o.x, o.y); return { x, y }; };
  region.start = stand(def.gates[0][1]);
  region.shrines = def.shrines.map((p, i) => ({ id: `${def.id}-${i}`, ...stand(p) }));
  const farIn = s => Math.hypot(s.x - region.start.x, s.y - region.start.y), nearest = Math.min(...region.shrines.map(farIn)); // 倒下时要说得出回到哪一个
  region.shrines = region.shrines.map(s => ({ ...s, label: `${def.name}${farIn(s) === nearest ? "入口" : "深处"}` }));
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

const LANDMARK_ALPHA = [1, 0.6, 0.14], LANDMARK_FADE_SPEED = 3.5; // 平时、附近有敌人、首领战
class RegionView extends CityView {
  constructor(map) {
    super(map); this.map = map; const d = this.def = map.def, r = rng(d.seed + 9); this.dust = d.dust; this.signs = [];
    this.lamps = []; for (const [x, y] of map.spots) if (map.depth(x, y) < 52 && !this.lamps.some(l => Math.hypot(l.x - x, l.y - y) < 260)) this.lamps.push({ x, y, color: d.colors[2 + this.lamps.length % 2] });
    this.blocks = map.blocks.map((b, i) => this._dress(b, i));
    this.floor = this._paint(r); [this.slab, this.slabCtx] = canvas(W / 4, H / 4); const g = this.slabCtx; g.scale(U / 4, U / 4); g.fillStyle = g.strokeStyle = d.colors[0]; for (const s of map.floor) trace(g, s, 0.4);
    this.tiles = [31, 57].map(seed => paintDeep(d.deep, d.colors, seed));
    // 路边的树、竹子、齿轮这些，长在地面外面；灯笼紧贴平台边缘，前景装饰避开城门和存档点名牌
    this.decor = []; for (const [kind, n, size, z] of d.decor) { const isLantern = kind === "lantern"; const minOut = isLantern ? 10 : (kind === "bell" ? 56 : kind === "bone" ? 16 : 24), maxOut = isLantern ? 42 : (kind === "bone" ? 105 : 330), zBase = isLantern ? Math.min(36, z) : z; const art = [0, 1, 2].map(i => paintDecor(kind, size, d.colors, rng(d.seed + i * 5))); for (let k = 0, tries = 0; k < n && tries < n * 16; tries++) { const x = r() * W, y = r() * H, out = -map.depth(x, y); if (out < minOut || out > maxOut || map.solid(x, y) || (zBase > 0 && (map.gates.some(g => Math.hypot(g.x - x, g.y - y) < 160) || map.shrines.some(sh => Math.hypot(sh.x - x, sh.y - y) < 120))) || this.decor.some(o => Math.hypot(o.x - x, o.y - y) < (o.size + size) * 0.62)) continue; k++; this.decor.push({ kind, x, y, z: zBase * (0.7 + r() * 0.6), size: size * (0.75 + r() * 0.5), art: art[k % 3], turn: kind === "scroll" || kind === "lantern" ? (r() - 0.5) * 0.25 : r() * TAU, spin: kind === "gear" || kind === "prop" ? (k % 2 ? 0.4 : -0.4) : 0, sway: kind === "tree" || kind === "bamboo" || kind === "scroll" ? 0.05 : 0 }); } }
    for (const [kind, x, y, size, z, spin] of d.landmark) this.decor.push({ kind, x: x * U, y: y * U, z, size, art: paintDecor(kind, size, d.colors, r), turn: 0, spin: spin || 0, sway: 0, big: true });
  }

  _paint(r) {
    const [out, f] = canvas(W, H), [mask, m] = canvas(W, H), d = this.def, map = this.map; m.scale(U, U); for (const s of map.floor) trace(m, s);
    f.fillStyle = d.colors[1]; f.fillRect(0, 0, W, H); paintTexture(f, d.ground, W, H, d.colors, r);
    const light = (x, y, color, size, a) => { f.globalCompositeOperation = "overlay"; f.globalAlpha = a; f.drawImage(glow(color), x - size, y - size, size * 2, size * 2); f.globalCompositeOperation = "lighter"; f.globalAlpha = a * 0.1; f.drawImage(glow(color), x - size, y - size, size * 2, size * 2); };
    const L = map.lords[0] || map.task?.at?.[map.task.at.length - 1] || map.shrines[0] || map.start;
    f.globalCompositeOperation = "multiply"; f.fillStyle = d.night; f.fillRect(0, 0, W, H); for (const l of this.lamps) { light(l.x, l.y, "#ffffff", 150, 0.7); light(l.x, l.y, l.color, 230, 0.6); } light(L.x, L.y, d.colors[3], 420, 0.7);
    f.globalAlpha = 1; f.globalCompositeOperation = "source-over"; for (const [rad, w] of [[210, 4], [180, 1.5], [96, 1.5], [44, 4]]) { f.strokeStyle = rgba(d.colors[3], 0.55); f.lineWidth = w; f.beginPath(); f.arc(L.x, L.y, rad, 0, TAU); f.stroke(); }
    this._paintDetails(f, r);
    f.globalCompositeOperation = "destination-in"; f.drawImage(mask, 0, 0);
    f.globalCompositeOperation = "destination-over"; f.save(); f.scale(U, U);
    const rimSpec = d.id === "inkhall"
      ? { col: "#5b6a94", blur: 5, grow: 0.24 }
      : ({
        metal:  { col: d.colors[2], blur: 16, grow: 0.34 },
        glass:  { col: d.colors[2], blur: 11, grow: 0.28 },
        tiles:  { col: d.colors[2], blur: 12, grow: 0.30 },
        grass:  { col: "#2c6158",   blur: 7,  grow: 0.24 },
        stone:  { col: "#3c5058",   blur: 4,  grow: 0.24 },
        planks: { col: "#684b36",   blur: 5,  grow: 0.22 },
        sand:   { col: "#594534",   blur: 4,  grow: 0.24 },
        brass:  { col: "#7a592b",   blur: 6,  grow: 0.25 },
      }[d.ground] || { col: d.colors[2], blur: 12, grow: 0.3 });
    f.fillStyle = f.strokeStyle = rimSpec.col; f.shadowColor = rimSpec.col; f.shadowBlur = rimSpec.blur; for (const s of map.floor) trace(f, s, rimSpec.grow);
    f.shadowBlur = 0; f.fillStyle = f.strokeStyle = "rgba(4,6,14,0.95)"; for (const s of map.floor) trace(f, s, 0.88);
    f.restore(); f.globalCompositeOperation = "source-over"; return out;
  }

  // V0083：十二图各自的地面与天气细节（只画一次进缓存），打散重复贴图与大片纯色
  _paintDetails(f, r) {
    const d = this.def, map = this.map, cols = d.colors, W = map.W, H = map.H, g = d.ground;
    const weather = getAtmosphere(map.id).weather;
    let count = 0;
    const land = (x, y, m = 34) => map.depth(x, y) > m;
    const pick = () => { for (let i = 0; i < 12; i++) { const x = r() * W, y = r() * H; if (land(x, y)) return [x, y]; } return null; };
    // 1) 通用：裂缝、污渍、修补砖、铆钉与边角磨损
    for (let i = 0; i < 300; i++) {
      const pt = pick(); if (!pt) continue;
      const [x, y] = pt; count++;
      if (i % 5 === 0 || (g === "stone" && i % 3 === 0)) {
        f.strokeStyle = g === "glass" ? "rgba(180,210,255,0.2)" : "rgba(0,0,0,0.38)"; f.lineWidth = 1.5;
        f.beginPath(); let a = r() * TAU, px = x, py = y; f.moveTo(px, py);
        for (let k = 0; k < 5; k++) { a += (r() - 0.5) * 1.4; px += Math.cos(a) * (12 + r() * 20); py += Math.sin(a) * (12 + r() * 20); f.lineTo(px, py); }
        f.stroke();
      } else if (i % 5 === 1) {
        const s = 34 + r() * 80, q = f.createRadialGradient(x, y, 2, x, y, s);
        q.addColorStop(0, "rgba(0,0,0,0.3)"); q.addColorStop(1, "rgba(0,0,0,0)");
        f.fillStyle = q; f.fillRect(x - s, y - s, s * 2, s * 2);
      } else if (i % 5 === 2) {
        const w = 16 + r() * 32, h = 12 + r() * 24;
        f.fillStyle = `rgba(255,255,255,${0.04 + r() * 0.08})`; f.fillRect(x - w / 2, y - h / 2, w, h);
        f.strokeStyle = rgba(cols[2 + i % 2], 0.26); f.lineWidth = 1.2; f.strokeRect(x - w / 2, y - h / 2, w, h);
      } else if (i % 5 === 3) {
        f.fillStyle = "rgba(0,0,0,0.36)"; f.beginPath(); f.arc(x, y, 2.2 + r() * 2, 0, TAU); f.fill();
        f.strokeStyle = "rgba(255,255,255,0.18)"; f.lineWidth = 1; f.beginPath(); f.arc(x, y, 7 + r() * 4, 0, TAU); f.stroke();
      } else {
        f.strokeStyle = rgba(cols[2], 0.2 + r() * 0.2); f.lineWidth = 1.4;
        f.beginPath(); f.moveTo(x - 14, y); f.lineTo(x + 14, y); f.stroke();
      }
    }
    // 2) 按地面材质补细节
    if (g === "metal") {
      for (let i = 0; i < 22; i++) {
        const pt = pick(); if (!pt) continue; const [x, y] = pt; count++;
        const w = 70 + r() * 110, h = 20 + r() * 26; f.save(); f.translate(x, y); f.rotate(r() < 0.3 ? Math.PI / 2 : 0);
        f.fillStyle = "rgba(8,10,16,0.34)"; f.fillRect(-w / 2, -h / 2, w, h);
        f.strokeStyle = rgba(cols[3], 0.4); f.lineWidth = 1.4; f.strokeRect(-w / 2, -h / 2, w, h);
        f.save(); f.beginPath(); f.rect(-w / 2, -h / 2, w, h); f.clip(); f.strokeStyle = "rgba(255,200,90,0.28)"; f.lineWidth = 5; for (let k = -w; k < w; k += 18) { f.beginPath(); f.moveTo(k, h); f.lineTo(k + h * 1.4, -h); f.stroke(); } f.restore();
        f.restore();
      }
      for (let i = 0; i < 12; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; for (const [dx, dy] of [[-16, -10], [16, -10], [-16, 10], [16, 10]]) { f.fillStyle = "rgba(230,240,255,0.3)"; f.beginPath(); f.arc(x + dx, y + dy, 1.6, 0, TAU); f.fill(); } }
    } else if (g === "planks") {
      for (let i = 0; i < 24; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; const w = 60 + r() * 130; f.strokeStyle = "rgba(255,240,215,0.14)"; f.lineWidth = 1.2; f.beginPath(); for (let k = 0; k <= 6; k++) { const px = x - w / 2 + (w * k) / 6, py = y + Math.sin(k * 1.3 + i) * 4; k ? f.lineTo(px, py) : f.moveTo(px, py); } f.stroke(); f.fillStyle = "rgba(0,0,0,0.3)"; f.fillRect(x - w / 2, y + 7, w, 3); }
    } else if (g === "grass") {
      for (let i = 0; i < 150; i++) {
        const pt = pick(); if (!pt) continue; const [x, y] = pt; count++;
        if (i % 3 === 0) { f.fillStyle = i % 6 ? rgba(cols[2], 0.5) : rgba(cols[3], 0.55); f.beginPath(); f.arc(x, y, 1.8 + r() * 2.8, 0, TAU); f.fill(); f.fillStyle = "rgba(255,255,255,0.5)"; f.beginPath(); f.arc(x - 1, y - 1, 1.1, 0, TAU); f.fill(); }
        else { f.strokeStyle = i % 2 ? "rgba(210,255,200,0.3)" : "rgba(0,30,16,0.4)"; f.lineWidth = 1.6; f.beginPath(); f.moveTo(x, y); f.quadraticCurveTo(x + (r() - 0.5) * 8, y - 10, x + (r() - 0.5) * 12, y - 16 - r() * 8); f.stroke(); }
      }
      for (let i = 0; i < 16; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; const s = 40 + r() * 80; f.fillStyle = rgba(cols[3], 0.14); f.beginPath(); f.ellipse(x, y, s, s * 0.55, r() * 3, 0, TAU); f.fill(); }
    } else if (g === "tiles") {
      for (let i = 0; i < 26; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; const c2 = [cols[2], cols[3], "#5ef2c2", "#ffd166"][i % 4]; f.save(); f.translate(x, y); f.rotate(Math.PI / 4); f.fillStyle = rgba(c2, 0.16); f.fillRect(-16, -16, 32, 32); f.strokeStyle = rgba(c2, 0.4); f.lineWidth = 1.4; f.strokeRect(-16, -16, 32, 32); f.restore(); }
    } else if (g === "stone") {
      for (let i = 0; i < 60; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; f.fillStyle = i % 3 ? "rgba(120,200,140,0.18)" : "rgba(255,210,120,0.16)"; f.beginPath(); f.ellipse(x, y, 12 + r() * 30, 7 + r() * 16, r() * 3, 0, TAU); f.fill(); if (i % 5 === 0) { f.fillStyle = rgba(cols[3], 0.5); f.beginPath(); f.arc(x, y, 2.2, 0, TAU); f.fill(); } }
    } else if (g === "sand") {
      for (let i = 0; i < 120; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; f.strokeStyle = i % 2 ? "rgba(255,235,200,0.24)" : "rgba(50,26,10,0.28)"; f.lineWidth = 1.4; f.beginPath(); f.moveTo(x - 18, y); f.quadraticCurveTo(x, y - 8, x + 18, y); f.stroke(); if (i % 10 === 0) { f.fillStyle = rgba(cols[3], 0.35); f.beginPath(); f.ellipse(x, y, 16, 8, 0.4, 0, TAU); f.fill(); } }
    } else if (g === "brass") {
      for (let i = 0; i < 40; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; f.strokeStyle = i % 2 ? "rgba(255,225,150,0.24)" : "rgba(40,22,4,0.34)"; f.lineWidth = 2.4; f.beginPath(); f.arc(x, y, 24 + r() * 50, 0, TAU); f.stroke(); f.strokeStyle = "rgba(255,225,150,0.28)"; f.lineWidth = 1.2; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; f.beginPath(); f.moveTo(x + Math.cos(a) * 20, y + Math.sin(a) * 20); f.lineTo(x + Math.cos(a) * 28, y + Math.sin(a) * 28); f.stroke(); } }
    } else if (g === "glass") {
      for (let i = 0; i < 34; i++) {
        const pt = pick(); if (!pt) continue; const [x, y] = pt; count++;
        f.save(); f.translate(x, y); f.rotate((i % 2 ? -1 : 1) * 0.65);
        const q = f.createLinearGradient(-40, 0, 40, 0); q.addColorStop(0, "rgba(255,255,255,0)"); q.addColorStop(0.5, rgba(cols[2], 0.24)); q.addColorStop(1, "rgba(255,255,255,0)");
        f.fillStyle = q; f.fillRect(-40, -5, 80, 10); f.restore();
      }
    }
    // 3) 天气落在地面的痕迹
    if (weather === "rain") {
      for (let i = 0; i < 70; i++) {
        const pt = pick(); if (!pt) continue; const [x, y] = pt; count++;
        const rx = 26 + r() * 62, ry = 10 + r() * 22, near = this.lamps.length ? this.lamps.reduce((a, l) => Math.hypot(l.x - x, l.y - y) < Math.hypot(a.x - x, a.y - y) ? l : a) : null;
        const path = new Path2D(); for (let k = 0; k < 4; k++) path.ellipse(x + (r() - 0.5) * rx, y + (r() - 0.5) * ry * 0.7, rx * (0.4 + r() * 0.4), ry * (0.45 + r() * 0.4), 0, 0, TAU);
        f.save(); f.clip(path); f.fillStyle = "rgba(5,8,20,0.34)"; f.fillRect(x - rx * 1.6, y - ry * 1.6, rx * 3.2, ry * 3.2);
        f.globalCompositeOperation = "lighter"; f.globalAlpha = 0.5; if (near) f.drawImage(glow(near.color), x - rx * 0.7, y - ry * 1.7, rx * 1.4, ry * 3.4); f.restore();
        f.strokeStyle = "rgba(190,230,255,0.24)"; f.lineWidth = 1.2; f.beginPath(); f.ellipse(x, y, rx * 0.8, ry * 0.7, 0, 0, TAU); f.stroke();
      }
    } else if (weather === "ash") {
      for (let i = 0; i < 90; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; f.fillStyle = i % 3 ? rgba(cols[3], 0.45) : rgba(cols[2], 0.5); f.beginPath(); f.arc(x, y, 1.4 + r() * 1.8, 0, TAU); f.fill(); if (i % 6 === 0) { f.strokeStyle = rgba(cols[2], 0.26); f.lineWidth = 1.4; f.beginPath(); let a = r() * TAU, px = x, py = y; f.moveTo(px, py); for (let k = 0; k < 4; k++) { a += (r() - 0.5) * 1.2; px += Math.cos(a) * 12; py += Math.sin(a) * 12; f.lineTo(px, py); } f.stroke(); } }
    } else if (weather === "snow") {
      for (let i = 0; i < 54; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; const s = 26 + r() * 54, q = f.createRadialGradient(x, y, 2, x, y, s); q.addColorStop(0, "rgba(235,250,255,0.28)"); q.addColorStop(0.55, "rgba(190,230,255,0.12)"); q.addColorStop(1, "rgba(190,230,255,0)"); f.fillStyle = q; f.fillRect(x - s, y - s, s * 2, s * 2); }
    } else if (weather === "fog") {
      for (let i = 0; i < 46; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; const s = 30 + r() * 60, q = f.createRadialGradient(x, y, 2, x, y, s); q.addColorStop(0, "rgba(205,225,245,0.12)"); q.addColorStop(0.6, "rgba(170,200,225,0.05)"); q.addColorStop(1, "rgba(170,200,225,0)"); f.fillStyle = q; f.fillRect(x - s, y - s, s * 2, s * 2); }
    } else if (d.dust) {
      for (let i = 0; i < 48; i++) { const pt = pick(); if (!pt) continue; const [x, y] = pt; count++; f.fillStyle = d.dust; f.globalAlpha = 0.22; f.beginPath(); f.arc(x, y, 1 + r() * 1.4, 0, TAU); f.fill(); f.globalAlpha = 1; }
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
    const hasStem = o.z > 0 && (o.kind === "tree" || o.kind === "bamboo" || o.kind === "mast" || o.kind === "coil" || o.kind === "carousel" || o.kind === "mirror" || o.kind === "eye");
    if (hasStem) { const q = this.point(o.x, o.y, -160); ctx.strokeStyle = "#050812"; ctx.lineWidth = Math.max(6, o.size * 0.11); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); ctx.strokeStyle = this.def.stem || this.def.colors[0]; ctx.lineWidth = Math.max(3.2, o.size * 0.065); ctx.stroke(); }
    else if (o.z > 0 && o.kind === "lantern" && !o.big) { const q = this.point(o.x, o.y, 0); ctx.strokeStyle = "#050812"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); ctx.strokeStyle = "#3a2e28"; ctx.lineWidth = 2.4; ctx.stroke(); }
    if (o.z >= 0 && o.kind !== "lantern") { const q = this.point(o.x, o.y, 0); ctx.save(); ctx.fillStyle = "rgba(0,0,0,0.32)"; ctx.beginPath(); ctx.ellipse(q[0] + s * 0.06, q[1] + s * 0.1, s * 0.46, s * 0.24, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(o.turn + o.spin * time + Math.sin(time * 1.1 + o.x) * o.sway);
    if (o.z < 0 && !o.big) ctx.globalAlpha *= 0.62;
    if (o.big && this.map.play?.fade) ctx.globalAlpha *= this.map.play.fade;
    const near = Math.hypot(p[0] - this.cam.x, p[1] - this.cam.y); if (near < s) ctx.globalAlpha *= 0.35 + 0.65 * near / s;
    ctx.drawImage(o.art, -s, -s, s * 2, s * 2); ctx.restore();
  }
}
export { FONT };
// 名字和颜色随时能查；真正的地图走进去才造，只留最近一张
export const regions = DEFS.map(d => ({ id: d.id, name: d.name, tier: d.tier, tint: d.colors[2], gates: d.gates.map(([to]) => to) }));
export const hiddenRegions = HIDDEN_DEFS.map(d => ({ id: d.id, name: d.name, tint: d.colors[2], gates: d.gates.map(([to]) => to), hidden: true }));
const ALL_DEFS = [...DEFS, ...HIDDEN_DEFS];
const cache = new Map();
export const openRegion = id => { if (cache.has(id)) return cache.get(id); const def = ALL_DEFS.find(d => d.id === id); if (!def) return null; if (cache.size > 3) cache.clear(); const region = makeRegion(def); cache.set(id, region); return region; };
