import { fxRandom } from "../rng.js";
// 裂渊城的画面与碰撞。所有绘制都在世界坐标里进行，高度用「离镜头中心越高越往外偏」表现。
import { CITY_W, CITY_H, ZONES, PLATES, THRONE, BUILDINGS, STREETS, CROSSINGS, PROPS, LAVA, SHRINES, KEYS, PATROLS, MATES, BARRELS, GATES, START } from "./city-data.js";
import { createCityMechanics, SHORTCUT_GATES } from "./city-mechanics.js";
import { BREAKABLE_WALLS, wallCenter } from "./wall-breaker.js";
import { CITY_ZONE_TIERS } from "./zone-tier.js";
import { OUTLINE as ART_OUTLINE, hexRgba } from "./art-style.js";

const TAU = Math.PI * 2;
export const EYE = 1150; // 镜头离地高度，越小楼越歪
export const FONT = '"PingFang SC","Microsoft YaHei",sans-serif';
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const rng = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
export const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
export const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };

const glows = new Map();
export function glow(color) {
  if (!glows.has(color)) {
    const [c, g] = canvas(128, 128), q = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    q.addColorStop(0, rgba(color, 1)); q.addColorStop(0.35, rgba(color, 0.42)); q.addColorStop(1, rgba(color, 0));
    g.fillStyle = q; g.fillRect(0, 0, 128, 128); glows.set(color, c);
  }
  return glows.get(color);
}

// Fixed-altitude surfaces translate with the camera but keep their projected size.
// Bake just their paint, leaving perspective, lighting and animation in the live pass.
const surfaces = new Map();
function surface(ctx, key, x, y, w, h, paint) {
  let image = surfaces.get(key);
  if (!image) {
    const [cv, pen] = canvas(Math.ceil(w * 3), Math.ceil(h * 3));
    pen.scale(cv.width / w, cv.height / h);
    pen.translate(-x, -y);
    paint(pen);
    image = cv;
    surfaces.set(key, image);
  }
  ctx.drawImage(image, x, y, w, h);
}

// Each wall is a plane. With u along the wall and s = EYE / (EYE - z),
// projection is affine in (u*s, s-1), so all windows can share four paths.
function windows(b, offset, n) {
  b.windows ??= new Map();
  if (b.windows.has(offset)) return b.windows.get(offset);
  const panes = Array.from({ length: 5 }, () => new Path2D());
  function pane(path, a, end, bottom, top) {
    const lo = EYE / (EYE - bottom), hi = EYE / (EYE - top);
    path.moveTo(lo * a, lo - 1); path.lineTo(lo * end, lo - 1);
    path.lineTo(hi * end, hi - 1); path.lineTo(hi * a, hi - 1); path.closePath();
  }
  for (let i = 0; i < n; i += 3) {
    pane(panes[0], (i + 0.25) / n, (i + 2.6) / n, 5, 30);
    pane(panes[1], (i + 0.5) / n, (i + 2.35) / n, 8, 22);
  }
  for (let j = 0; j < b.rows; j++) for (let i = 0; i < n; i++) {
    const light = b.lit[offset + j * 24 + i];
    if (light >= 1 && light <= 3) pane(panes[1 + light], (i + 0.24) / n, (i + 0.78) / n, 44 + j * 25, 57 + j * 25);
  }
  b.windows.set(offset, panes);
  return panes;
}

const inRect = (o, d, x, y, m) => x > o.x - m && x < o.x + o.w + m && y > o.y - m && y < o.y + d + m;
const onPlate = (x, y, m) => PLATES.some(p => {
  const mx = p.bridge === "x" ? -30 : m, my = p.bridge === "y" ? -30 : m;
  return x > p.x + mx && x < p.x + p.w - mx && y > p.y + my && y < p.y + p.h - my;
}) || Math.hypot(x - THRONE.x, y - THRONE.y) < THRONE.r - m;

export function zoneAt(x, y) {
  if (Math.hypot(x - THRONE.x, y - THRONE.y) < THRONE.r) return "core";
  return PLATES.find(p => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h)?.zone;
}
export const solid = (x, y) => BUILDINGS.some(b => inRect(b, b.d, x, y, 0));
export const walkable = (x, y, r) => onPlate(x, y, r * 0.6) && !BUILDINGS.some(b => inRect(b, b.d, x, y, r)) && !PROPS.some(p => inRect(p, p.d, x, y, r * 0.8));
export const isAbyss = (x, y) => !onPlate(x, y, 0) || (x >= 616 && x <= 738 && y >= 1096 && y <= 1158);

// 给定「哪里能走、哪里挡子弹、哪些点一定站得住」，得到一张地图的全部碰撞能力。
export function physics(walkable, solid, anchors) {
  const street = (x, y) => anchors.reduce((a, p) => Math.hypot(p[0] - x, p[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? p : a);
  return {
    walkable, solid, street,
    // 撞墙时沿墙滑动，返回是否碰到东西。safeX、safeY 记住上一个能站的位置。
    collide(o, r) {
      if (walkable(o.x, o.y, r)) { o.safeX = o.x; o.safeY = o.y; return false; }
      if (o.safeX === undefined) [o.safeX, o.safeY] = street(o.x, o.y);
      if (walkable(o.safeX, o.y, r)) o.x = o.safeX;
      else if (walkable(o.x, o.safeY, r)) o.y = o.safeY;
      else { o.x = o.safeX; o.y = o.safeY; }
      o.safeX = o.x; o.safeY = o.y;
      return true;
    },
    sight(x1, y1, x2, y2) {
      const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 40);
      for (let i = 1; i < n; i++) if (solid(lerp(x1, x2, i / n), lerp(y1, y2, i / n))) return false;
      return true;
    },
    reach(x, y, a, max) { for (let d = 24; d < max; d += 24) if (solid(x + Math.cos(a) * d, y + Math.sin(a) * d)) return d; return max; },
  };
}
const anchors = STREETS.flatMap(([x1, y1, x2, y2]) => Array.from({ length: 40 }, (_, i) => [lerp(x1, x2, i / 39), lerp(y1, y2, i / 39)])).filter(([x, y]) => walkable(x, y, 40));
export const cityPhysics = physics(walkable, solid, anchors);

export class CityView {
  constructor(map) {
    const r = rng(7);
    this.cam = { x: 0, y: 0, vw: 1280, vh: 720 };
    this.drops = Array.from({ length: 190 }, () => ({ x: r(), y: r(), z: r() * 620 }));
    this.ripples = []; this.people = []; this.cars = [];
    [this.abyss, this.abyssCtx] = canvas(2, 2);
    this.W = map?.W || CITY_W; this.H = map?.H || CITY_H; this.props = map ? [] : PROPS;
    this.floorPlates = map ? [] : PLATES;
    if (map) return; // 别的地图自己准备楼、灯和地面
    this.lamps = [];
    for (const [x1, y1, x2, y2] of STREETS) {
      const n = Math.round(Math.hypot(x2 - x1, y2 - y1) / 230), flat = y1 === y2;
      for (let i = 0; i <= n; i++) {
        const side = i % 2 ? 68 : -68, x = lerp(x1, x2, i / n) + (flat ? 0 : side), y = lerp(y1, y2, i / n) + (flat ? side : 0);
        if (onPlate(x, y, 8) && !BUILDINGS.some(b => inRect(b, b.d, x, y, 4))) this.lamps.push({ x, y, color: ZONES[zoneAt(x, y)].neon[i % 3 === 0 ? 1 : 0] });
      }
    }
    this.signs = BUILDINGS.flatMap((b, i) => {
      const n = ZONES[b.zone].neon, c = n[i % 3], c2 = n[(i + 1) % 3];
      return [{ x: b.x + b.w / 2, y: b.y + b.d + 26, c, r: 258 }, { x: b.x + b.w / 4, y: b.y - 26, c: c2, r: 206 }, { x: b.x - 26, y: b.y + b.d * 0.6, c: c2, r: 198 }, { x: b.x + b.w + 26, y: b.y + b.d * 0.4, c, r: 198 }];
    });
    this.blocks = BUILDINGS.map((b, i) => this._dress(b, i));
    this.floor = this._paintFloor();
    this.deep = [31, 57].map(seed => this._paintDeep(seed));
    this.rift = Array.from({ length: 70 }, (_, i) => [lerp(-500, CITY_W + 500, i / 69), 1150 + Math.sin(i * 0.42) * 170 + Math.sin(i * 1.13) * 60 + (r() - 0.5) * 46]);
    this.people = Array.from({ length: 34 }, (_, i) => { const block = BUILDINGS[Math.floor(r() * 12)]; return { block, at: r(), speed: (r() < 0.5 ? -1 : 1) * (0.011 + r() * 0.012), color: ZONES[block.zone].neon[i % 3] }; });
    this.cars = Array.from({ length: 9 }, (_, i) => ({ y: [420, 1120, 1990, 760, 1460][i % 5] + i * 14, x: r() * CITY_W, v: (i % 2 ? 1 : -1) * (330 + r() * 260), z: 330 + i % 3 * 40, color: ["#35e6ff", "#ffb347", "#ff5fa2"][i % 3] }));
  }

  look(x, y, vw, vh) { Object.assign(this.cam, { x, y, vw, vh }); }
  point(x, y, z = 0) { const s = EYE / (EYE - z), c = this.cam; return [c.x + (x - c.x) * s, c.y + (y - c.y) * s, s]; }
  sees(x, y, m = 0) { const c = this.cam; return Math.abs(x - c.x) < c.vw / 2 + m && Math.abs(y - c.y) < c.vh / 2 + m; }

  update(dt, air) {
    this.air = air;
    for (const c of this.cars) { c.x += c.v * dt; if (c.x > CITY_W + 500) c.x = -500; if (c.x < -500) c.x = CITY_W + 500; }
    for (let i = this.ripples.length - 1; i >= 0; i--) if ((this.ripples[i].life -= dt) <= 0) this.ripples.splice(i, 1);
    const wet = this.air === "rain";
    if (this.air === "fog") return;
    for (const d of this.drops) {
      d.z += dt * (wet ? -1500 : this.air === "snow" ? -70 : this.air === "ash" ? 52 : 130);
      if (d.z < 0) { if (wet && this.ripples.length < 70) this.ripples.push({ x: this.cam.x + (d.x - 0.5) * this.cam.vw * 1.1, y: this.cam.y + (d.y - 0.5) * this.cam.vh * 1.1, life: 0.35 }); d.z += wet ? 620 : 500; d.x = fxRandom(); d.y = fxRandom(); }
      if (d.z > 620) d.z = 0;
    }
  }

  // ---------- 角色脚下的一切 ----------
  below(ctx, time) {
    const c = this.cam;
    // The city floor is opaque inside each slab. Retain a margin for filtered edge pixels.
    const covered = this.floorPlates.some(p =>
      c.x - c.vw / 2 > p.x + 2 && c.x + c.vw / 2 < p.x + p.w - 2 &&
      c.y - c.vh / 2 > p.y + 2 && c.y + c.vh / 2 < p.y + p.h - 2);
    if (!covered) {
      this._drawAbyss(time);
      ctx.drawImage(this.abyss, c.x - c.vw / 2, c.y - c.vh / 2, c.vw, c.vh);
      this._drawSlabs(ctx);
    }
    const x = clamp(c.x - c.vw / 2, 0, this.W - 1), y = clamp(c.y - c.vh / 2, 0, this.H - 1), w = clamp(c.x + c.vw / 2, 1, this.W) - x, h = clamp(c.y + c.vh / 2, 1, this.H) - y;
    if (w > 0 && h > 0) ctx.drawImage(this.floor, x, y, w, h, x, y, w, h);
    ctx.save(); ctx.strokeStyle = "rgba(190,225,255,0.4)"; ctx.lineWidth = 1.2;
    // Rain splashes created on the same simulation tick share opacity and a stroke.
    let life = -1;
    for (const r of this.ripples) {
      if (!this.sees(r.x, r.y, 14)) continue;
      if (r.life !== life) {
        if (life >= 0) ctx.stroke();
        life = r.life; ctx.globalAlpha = life / 0.35; ctx.beginPath();
      }
      const age = 0.35 - life;
      ctx.moveTo(r.x + age * 34, r.y);
      ctx.ellipse(r.x, r.y, age * 34, age * 26, 0, 0, TAU);
    }
    if (life >= 0) ctx.stroke();
    ctx.restore();
    for (const p of this.props) this._drawProp(ctx, p);
  }

  // ---------- 比角色高的一切 ----------
  above(ctx, time, player = null) {
    const c = this.cam;
    for (const p of this.people) this._drawUmbrella(ctx, p, time);
    for (const l of this.lamps) this._drawLamp(ctx, l);
    this._drawMarketLanterns(ctx, time);
    const far = b => Math.hypot(Math.max(b.x - c.x, 0, c.x - b.x - b.w), Math.max(b.y - c.y, 0, c.y - b.y - b.d));
    this.blocks.filter(b => b.x < c.x + c.vw * 0.62 && b.x + b.w > c.x - c.vw * 0.62 && b.y < c.y + c.vh * 0.66 && b.y + b.d > c.y - c.vh * 0.66)
      .sort((p, q) => far(q) - far(p)).forEach(b => this._drawBuilding(ctx, b, time, player));
    this._drawTraffic(ctx);
    this._drawAir(ctx, time);
  }

  // 给泛光层用的简化版，只画会发光的东西
  shine(ctx) {
    ctx.save();
    for (const l of this.lamps) if (this.sees(l.x, l.y, 60)) { const p = this.point(l.x, l.y, 96); ctx.fillStyle = l.color; ctx.beginPath(); ctx.arc(p[0], p[1], 9, 0, TAU); ctx.fill(); }
    ctx.lineWidth = 5;
    for (const b of this.blocks) if (this.sees(b.x + b.w / 2, b.y + b.d / 2, 420)) { const p = this.point(b.x, b.y, b.h); ctx.globalAlpha = 0.5; ctx.strokeStyle = b.color; ctx.strokeRect(p[0], p[1], b.w * p[2], b.d * p[2]); }
    ctx.restore();
  }

  _dress(b, i) {
    const t = b.theme || ZONES[b.zone], r = rng(100 + i * 37), [roof, g] = canvas(b.w, b.d), color = t.neon[i % 3];
    g.fillStyle = t.wall[1]; g.fillRect(0, 0, b.w, b.d);
    const q = g.createLinearGradient(0, 0, b.w, b.d); q.addColorStop(0, "rgba(255,255,255,0.10)"); q.addColorStop(1, "rgba(0,0,0,0.42)"); g.fillStyle = q; g.fillRect(0, 0, b.w, b.d);
    g.strokeStyle = "rgba(0,0,0,0.5)"; g.lineWidth = 16; g.strokeRect(8, 8, b.w - 16, b.d - 16); g.strokeStyle = "rgba(255,255,255,0.16)"; g.lineWidth = 2; g.strokeRect(17, 17, b.w - 34, b.d - 34);
    const signSafeBottom = Math.min(b.d * 0.48, 72);
    for (let k = 0; k < 7; k++) {
      const w = 28 + r() * 44, h = 24 + r() * 34;
      const spanX = Math.max(0, b.w - w - 52), spanY = Math.max(0, b.d - h - signSafeBottom - 30);
      if (spanY < 6 && k > 1) continue;
      const x = 26 + r() * spanX, y = 24 + r() * spanY;
      g.fillStyle = "rgba(0,0,0,0.42)"; g.fillRect(x + 5, y + 6, w, h); g.fillStyle = k % 2 ? "#54617c" : "#3d475e"; g.fillRect(x, y, w, h);
      g.strokeStyle = "rgba(3,5,12,0.75)"; g.lineWidth = 2.4; g.strokeRect(x, y, w, h); g.strokeStyle = "rgba(255,255,255,0.28)"; g.lineWidth = 1.2; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
      if (k % 2) { g.fillStyle = "rgba(0,0,0,0.6)"; g.beginPath(); g.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.34, 0, TAU); g.fill(); } else { g.fillStyle = rgba(t.neon[k % 3], 0.7); g.fillRect(x + 5, y + h - 7, w - 10, 3); }
    }
    // V0081：屋顶通风管、天线、检修口与霓虹边条，避开底部霓虹招牌区
    for (let k = 0; k < 4; k++) {
      const w = 16 + r() * 18, h = 12 + r() * 12;
      const spanY = Math.max(0, b.d - h - signSafeBottom - 36);
      if (spanY < 6) continue;
      const x = 32 + r() * Math.max(0, b.w - w - 64), y = 28 + r() * spanY;
      g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(x + 3, y + 4, w, h);
      g.fillStyle = k % 2 ? "#66748e" : "#2c3548"; g.fillRect(x, y, w, h);
      g.strokeStyle = rgba(color, 0.55); g.lineWidth = 1.4; g.strokeRect(x, y, w, h);
      g.strokeStyle = "rgba(0,0,0,0.55)"; g.lineWidth = 1.2; for (let s = 3; s < w - 2; s += 5) { g.beginPath(); g.moveTo(x + s, y + 2); g.lineTo(x + s, y + h - 2); g.stroke(); }
    }
    for (let k = 0; k < 2; k++) {
      const spanY = Math.max(0, b.d - signSafeBottom - 46);
      if (spanY < 8) continue;
      const ax = 30 + r() * Math.max(0, b.w - 60), ay = 34 + r() * spanY, ah = 20 + r() * 22;
      g.strokeStyle = "rgba(3,5,12,0.8)"; g.lineWidth = 3.6; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax, ay - ah); g.stroke();
      g.strokeStyle = "#8ea2be"; g.lineWidth = 1.8; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax, ay - ah); g.stroke();
      g.fillStyle = rgba(color, 0.95); g.beginPath(); g.arc(ax, ay - ah, 3.2, 0, TAU); g.fill();
      g.strokeStyle = rgba(color, 0.5); g.lineWidth = 1.2; g.beginPath(); g.moveTo(ax - 6, ay - ah + 5); g.lineTo(ax + 6, ay - ah + 5); g.stroke();
    }
    // 屋顶四角包边亮线 + 粗黑外轮廓 + 霓虹边线（烘焙在静态屋顶缓存里，每帧零额外开销）
    g.strokeStyle = rgba(color, 0.42); g.lineWidth = 2.2; g.strokeRect(21, 21, b.w - 42, b.d - 42);
    g.strokeStyle = "rgba(255,255,255,0.16)"; g.lineWidth = 1; g.beginPath(); g.moveTo(22, 23); g.lineTo(b.w * 0.58, 23); g.stroke();
    g.strokeStyle = ART_OUTLINE; g.lineWidth = 4.5; g.strokeRect(2, 2, b.w - 4, b.d - 4);
    g.strokeStyle = rgba(color, 0.56); g.lineWidth = 1.8; g.strokeRect(4, 4, b.w - 8, b.d - 8);
    const [sign, s] = canvas(300, 110); s.textAlign = "center"; s.textBaseline = "middle"; s.font = `900 72px ${FONT}`; s.shadowColor = color;
    s.shadowBlur = 0; s.strokeStyle = "rgba(4,7,16,0.85)"; s.lineWidth = 7; s.strokeText(b.text, 150, 57);
    for (const [blur, fill] of [[34, color], [16, color], [5, "#ffffff"]]) { s.shadowBlur = blur; s.fillStyle = fill; s.fillText(b.text, 150, 57); }
    const lit = Array.from({ length: 1400 }, () => { const v = r(); return v < 0.16 ? 1 : v < 0.29 ? 2 : v < 0.34 ? 3 : 0; });
    return { ...b, color, roof, sign, lit, theme: t, colsX: Math.max(3, Math.floor(b.w / 27)), colsY: Math.max(3, Math.floor(b.d / 27)), rows: Math.max(3, Math.floor((b.h - 44) / 25)), phase: i * 1.7 };
  }

  // 地面只画一次：材质、街道、污渍，再压成夜色，用灯把纹理提亮
  _paintFloor() {
    const [out, f] = canvas(CITY_W, CITY_H), r = rng(3), [nc, n] = canvas(256, 256);
    for (let i = 0; i < 5200; i++) { n.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.07})` : `rgba(0,0,0,${r() * 0.16})`; const s = 1 + r() * 2.4; n.fillRect(r() * 256, r() * 256, s, s); }
    const noise = f.createPattern(nc, "repeat"), ground = new Path2D(), lay = (path, color) => { f.fillStyle = color; f.fill(path); f.fillStyle = noise; f.fill(path); };
    for (const p of PLATES) { const q = new Path2D(); q.rect(p.x, p.y, p.w, p.h); ground.addPath(q); lay(q, ZONES[p.zone].floor); }
    const disc = new Path2D(); disc.arc(THRONE.x, THRONE.y, THRONE.r, 0, TAU); ground.addPath(disc); lay(disc, ZONES.core.floor);
    f.save(); f.clip(ground);
    for (const b of BUILDINGS) {
      const m = 34, x = b.x - m, y = b.y - m, w = b.w + m * 2, h = b.d + m * 2, path = new Path2D(); path.rect(x, y, w, h); lay(path, ZONES[b.zone].walk);
      f.strokeStyle = "rgba(0,0,0,0.22)"; f.lineWidth = 1.5; f.beginPath(); for (let i = x; i <= x + w; i += 30) { f.moveTo(i, y); f.lineTo(i, y + h); } for (let i = y; i <= y + h; i += 30) { f.moveTo(x, i); f.lineTo(x + w, i); } f.stroke();
      f.strokeStyle = "rgba(255,255,255,0.3)"; f.lineWidth = 3; f.strokeRect(x, y, w, h); f.strokeStyle = "rgba(0,0,0,0.5)"; f.lineWidth = 4; f.strokeRect(x - 4, y - 4, w + 8, h + 8);
      f.strokeStyle = rgba(ZONES[b.zone].neon[0], 0.34); f.lineWidth = 1.6; f.strokeRect(x + 5, y + 5, w - 10, h - 10);
    }
    f.setLineDash([42, 30]); f.lineWidth = 5; f.strokeStyle = "rgba(255,255,255,0.34)"; f.beginPath(); for (const s of STREETS) { f.moveTo(s[0], s[1]); f.lineTo(s[2], s[3]); } f.stroke(); f.setLineDash([]);
    for (const [x, y] of CROSSINGS) { f.fillStyle = ZONES[zoneAt(x, y)].floor; f.fillRect(x - 82, y - 82, 164, 164); f.fillStyle = "rgba(255,255,255,0.38)"; for (let i = -3; i <= 3; i++) for (const s of [-112, 72]) { f.fillRect(x + s, y + i * 21 - 5, 40, 11); f.fillRect(x + i * 21 - 5, y + s, 11, 40); } }
    // V0081：路面箭头、排水格栅、路缘灯带与裂缝高光
    for (const s of STREETS) {
      const flat = s[1] === s[3], len = Math.hypot(s[2] - s[0], s[3] - s[1]), dir = flat ? Math.sign(s[2] - s[0]) : Math.sign(s[3] - s[1]);
      const dx = flat ? dir : 0, dy = flat ? 0 : dir, step = 210;
      for (let d = 120; d < len - 90; d += step) {
        const x = s[0] + (flat ? dir * d : 0) + (flat ? 0 : 26), y = s[1] + (flat ? 0 : dir * d) + (flat ? 26 : 0);
        if (!onPlate(x, y, 46)) continue;
        const z = zoneAt(x, y) || "harbor", col = ZONES[z].neon[0];
        f.save(); f.translate(x, y); f.rotate(Math.atan2(dy, dx));
        f.fillStyle = "rgba(255,255,255,0.26)"; f.beginPath(); f.moveTo(26, 0); f.lineTo(6, -11); f.lineTo(6, -3); f.lineTo(-20, -3); f.lineTo(-20, 3); f.lineTo(6, 3); f.lineTo(6, 11); f.closePath(); f.fill();
        f.fillStyle = rgba(col, 0.35); f.fillRect(-24, -13, 3, 26); f.fillRect(-24, 16, 3, 8);
        f.restore();
      }
      // 路缘灯带与排水口
      const perp = flat ? [0, 44] : [44, 0], span = Math.round(len / 180);
      for (let i = 1; i < span; i++) {
        const u = i / span, bx = lerp(s[0], s[2], u), by = lerp(s[1], s[3], u);
        for (const side of [-1, 1]) {
          const x = bx + perp[0] * side, y = by + perp[1] * side;
          if (!onPlate(x, y, 26)) continue;
          const z = zoneAt(x, y) || "harbor", col = ZONES[z].neon[i % 3 === 0 ? 1 : 0];
          f.fillStyle = "rgba(0,0,0,0.42)"; f.beginPath(); f.roundRect(flat ? x - 18 : x - 7, flat ? y - 7 : y - 18, flat ? 36 : 14, flat ? 14 : 36, 4); f.fill();
          f.strokeStyle = "rgba(180,210,240,0.28)"; f.lineWidth = 1.2; f.stroke();
          if (flat) { for (let k = -2; k <= 2; k++) { f.fillStyle = "rgba(200,230,255,0.22)"; f.fillRect(x - 14, y + k * 2.4 - 0.8, 28, 1.4); } }
          else { for (let k = -2; k <= 2; k++) { f.fillStyle = "rgba(200,230,255,0.22)"; f.fillRect(x + k * 2.4 - 0.8, y - 14, 1.4, 28); } }
          f.fillStyle = rgba(col, 0.85); f.beginPath(); f.arc(x, y, 2.4, 0, TAU); f.fill();
        }
      }
    }
    for (let i = 0; i < 260; i++) this._scuff(f, r, i);
    for (const [radius, color, w] of [[THRONE.r - 20, "#f5c451", 5], [THRONE.r - 60, "#b58cff", 2], [170, "#35e6ff", 2], [70, "#f5c451", 4]]) { f.strokeStyle = rgba(color, 0.75); f.lineWidth = w; f.beginPath(); f.arc(THRONE.x, THRONE.y, radius, 0, TAU); f.stroke(); }
    f.shadowColor = "rgba(0,0,0,0.9)"; f.shadowBlur = 46; f.fillStyle = "#000"; for (const b of BUILDINGS) f.fillRect(b.x + 3, b.y + 3, b.w - 6, b.d - 6); f.shadowBlur = 0;
    f.globalCompositeOperation = "multiply"; f.fillStyle = "#6c78a6"; f.fillRect(0, 0, CITY_W, CITY_H);
    const light = (x, y, color, radius, a) => { f.globalCompositeOperation = "overlay"; f.globalAlpha = a; f.drawImage(glow(color), x - radius, y - radius, radius * 2, radius * 2); f.globalCompositeOperation = "lighter"; f.globalAlpha = a * 0.09; f.drawImage(glow(color), x - radius, y - radius, radius * 2, radius * 2); };
    for (const l of this.lamps) { light(l.x, l.y, "#ffffff", 140, 0.7); light(l.x, l.y, l.color, 200, 0.6); }
    for (const s of this.signs) light(s.x, s.y, s.c, s.r, 0.62);
    light(THRONE.x, THRONE.y, "#f5c451", 420, 0.8); light(THRONE.x, THRONE.y, "#b58cff", 520, 0.7);
    f.globalAlpha = 1; f.globalCompositeOperation = "source-over";
    for (let i = 0; i < 120; i++) this._puddle(f, r);
    for (const [x, y, w, h] of LAVA) { const up = w < h; f.fillStyle = "#ff8a30"; f.fillRect(x, y, w, h); f.fillStyle = "#fff0b8"; f.fillRect(x + (up ? 3 : 0), y + (up ? 0 : 3), up ? 3 : w, up ? h : 3); f.globalCompositeOperation = "lighter"; f.globalAlpha = 0.17; for (let k = 0; k < Math.max(w, h); k += 60) f.drawImage(glow("#ff6a1e"), x + (up ? w / 2 : k) - 90, y + (up ? k : h / 2) - 90, 180, 180); f.globalAlpha = 1; f.globalCompositeOperation = "source-over"; }
    this._paintZoneDetails(f, r);
    f.restore();
    f.lineWidth = 7; f.setLineDash([20, 20]); f.strokeStyle = "rgba(245,196,81,0.55)";
    for (const p of PLATES.filter(p => p.bridge)) { f.beginPath(); if (p.bridge === "x") for (const y of [p.y + 4, p.y + p.h - 4]) { f.moveTo(p.x, y); f.lineTo(p.x + p.w, y); } else for (const x of [p.x + 4, p.x + p.w - 4]) { f.moveTo(x, p.y); f.lineTo(x, p.y + p.h); } f.stroke(); }
    return out;
  }

  _scuff(f, r, i) {
    const x = r() * CITY_W, y = r() * CITY_H; if (!onPlate(x, y, 30)) return;
    if (i % 3 === 0) { f.strokeStyle = "rgba(0,0,0,0.35)"; f.lineWidth = 1.5; f.beginPath(); let a = r() * TAU, px = x, py = y; f.moveTo(px, py); for (let k = 0; k < 6; k++) { a += (r() - 0.5) * 1.3; px += Math.cos(a) * 16; py += Math.sin(a) * 16; f.lineTo(px, py); } f.stroke(); }
    else if (i % 3 === 1) { const s = 30 + r() * 70, q = f.createRadialGradient(x, y, 4, x, y, s); q.addColorStop(0, "rgba(0,0,0,0.32)"); q.addColorStop(1, "rgba(0,0,0,0)"); f.fillStyle = q; f.fillRect(x - s, y - s, s * 2, s * 2); }
    else { f.fillStyle = "rgba(0,0,0,0.42)"; f.beginPath(); f.arc(x, y, 15, 0, TAU); f.fill(); f.strokeStyle = "rgba(255,255,255,0.16)"; f.lineWidth = 2; f.stroke(); }
  }

  // V0083：五城区各自的地面细节，全部在地面缓存里只画一次，零每帧开销
  _paintZoneDetails(f, r) {
    const inside = (p, m = 40) => { const x = p.x + m + r() * (p.w - m * 2), y = p.y + m + r() * (p.h - m * 2); return x > 0 && y > 0 && x < CITY_W && y < CITY_H && onPlate(x, y, 28) && !BUILDINGS.some(b => inRect(b, b.d, x, y, 16)) ? [x, y] : null; };
    for (const p of PLATES) {
      const z = ZONES[p.zone];
      if (p.zone === "harbor") {
        // 雨港：混凝土板缝、积水光圈、霓虹倒影点
        f.save();
        f.strokeStyle = "rgba(200,225,255,0.10)"; f.lineWidth = 1.4;
        for (let x = p.x + 90; x < p.x + p.w - 20; x += 150) { f.beginPath(); f.moveTo(x, p.y + 20); f.lineTo(x, p.y + p.h - 20); f.stroke(); }
        for (let y = p.y + 110; y < p.y + p.h - 20; y += 140) { f.beginPath(); f.moveTo(p.x + 20, y); f.lineTo(p.x + p.w - 20, y); f.stroke(); }
        for (let i = 0; i < 26; i++) { const pt = inside(p); if (!pt) continue; f.fillStyle = i % 3 ? "rgba(6,12,26,0.22)" : "rgba(180,225,255,0.14)"; f.beginPath(); f.ellipse(pt[0], pt[1], 18 + r() * 44, 8 + r() * 18, r() * 3, 0, TAU); f.fill(); }
        for (let i = 0; i < 16; i++) { const pt = inside(p); if (!pt) continue; f.strokeStyle = i % 2 ? "rgba(150,230,255,0.32)" : "rgba(255,120,180,0.26)"; f.lineWidth = 1.6; f.beginPath(); f.ellipse(pt[0], pt[1], 13 + r() * 24, 7 + r() * 11, r() * 3, 0, TAU); f.stroke(); f.fillStyle = rgba(z.neon[i % 3], 0.55); f.beginPath(); f.arc(pt[0], pt[1], 2.4, 0, TAU); f.fill(); }
        f.restore();
      } else if (p.zone === "market") {
        // 集市：暖色菱形地砖带、摊位灯斑、彩色纸屑
        f.save();
        for (let x = p.x + 60; x < p.x + p.w - 40; x += 72) for (const y of [p.y + p.h - 250, p.y + p.h - 170]) {
          if (!onPlate(x, y, 24)) continue;
          const cols = [z.neon[0], z.neon[1], z.neon[2], "#ffd166"];
          f.fillStyle = rgba(cols[Math.floor(x / 72) % 4], 0.18); f.beginPath(); f.moveTo(x, y - 20); f.lineTo(x + 22, y); f.lineTo(x, y + 20); f.lineTo(x - 22, y); f.closePath(); f.fill();
          f.strokeStyle = "rgba(255,230,180,0.24)"; f.lineWidth = 1.2; f.stroke();
        }
        for (let i = 0; i < 30; i++) { const pt = inside(p); if (!pt) continue; f.fillStyle = i % 2 ? "rgba(255,179,71,0.22)" : "rgba(255,95,162,0.18)"; f.beginPath(); f.arc(pt[0], pt[1], 14 + r() * 26, 0, TAU); f.fill(); if (r() < 0.5) { f.fillStyle = "rgba(255,224,150,0.52)"; f.beginPath(); f.arc(pt[0] + (r() - 0.5) * 26, pt[1] + (r() - 0.5) * 20, 2, 0, TAU); f.fill(); } }
        f.restore();
      } else if (p.zone === "forge") {
        // 熔炉：警示斜纹、铸铁格栅与余烬裂纹
        f.save();
        for (const [cx, cy, horiz] of [[p.x + 16, p.y + 16, 0], [p.x + p.w - 16, p.y + 16, 0], [p.x + 16, p.y + p.h - 16, 1], [p.x + p.w - 16, p.y + p.h - 16, 1]]) {
          for (let k = 0; k < 6; k++) {
            f.save(); f.translate(cx + (horiz ? k * 26 : 0) + (horiz ? 0 : (k % 2) * 6), cy + (horiz ? (k % 2) * 6 : k * 26)); f.rotate(horiz ? 0.3 : 0.85);
            f.fillStyle = k % 2 ? "rgba(255,180,60,0.34)" : "rgba(15,12,14,0.5)"; f.fillRect(-14, -6, 28, 12); f.restore();
          }
        }
        for (let i = 0; i < 18; i++) { const pt = inside(p); if (!pt) continue; const w = 26 + r() * 40, h = 12 + r() * 16; f.fillStyle = "rgba(8,8,12,0.55)"; f.fillRect(pt[0] - w / 2, pt[1] - h / 2, w, h); f.strokeStyle = "rgba(255,160,80,0.4)"; f.lineWidth = 1.5; f.strokeRect(pt[0] - w / 2, pt[1] - h / 2, w, h); for (let k = -1; k <= 1; k++) { f.fillStyle = "rgba(255,140,60,0.55)"; f.fillRect(pt[0] - w / 2 + 4, pt[1] + k * 4 - 1, w - 8, 2); } }
        for (let i = 0; i < 22; i++) { const pt = inside(p); if (!pt) continue; f.strokeStyle = i % 3 ? "rgba(255,122,46,0.30)" : "rgba(255,209,102,0.34)"; f.lineWidth = 1.8; f.beginPath(); let a = r() * TAU, px = pt[0], py = pt[1]; f.moveTo(px, py); for (let k = 0; k < 4; k++) { a += (r() - 0.5) * 1.4; px += Math.cos(a) * (10 + r() * 14); py += Math.sin(a) * (10 + r() * 14); f.lineTo(px, py); } f.stroke(); }
        f.restore();
      } else if (p.zone === "ice") {
        // 冰封水厂：霜斑、冰裂纹与积雪边缘
        f.save();
        for (let i = 0; i < 20; i++) { const pt = inside(p); if (!pt) continue; const s = 34 + r() * 60, q = f.createRadialGradient(pt[0], pt[1], 2, pt[0], pt[1], s); q.addColorStop(0, "rgba(210,245,255,0.22)"); q.addColorStop(0.55, "rgba(155,220,255,0.10)"); q.addColorStop(1, "rgba(155,220,255,0)"); f.fillStyle = q; f.fillRect(pt[0] - s, pt[1] - s, s * 2, s * 2); }
        for (let i = 0; i < 18; i++) { const pt = inside(p); if (!pt) continue; f.strokeStyle = "rgba(235,252,255,0.42)"; f.lineWidth = 1.4; f.beginPath(); let a = r() * TAU, px = pt[0], py = pt[1]; f.moveTo(px, py); for (let k = 0; k < 4; k++) { a += (r() - 0.5) * 1.5; px += Math.cos(a) * (12 + r() * 18); py += Math.sin(a) * (12 + r() * 16); f.lineTo(px, py); } f.stroke(); }
        for (let i = 0; i < 14; i++) { const pt = inside(p); if (!pt) continue; f.strokeStyle = "rgba(200,240,255,0.24)"; f.lineWidth = 1.1; f.beginPath(); f.arc(pt[0], pt[1], 12 + r() * 20, 0, TAU); f.stroke(); }
        f.restore();
      } else if (p.zone === "core") {
        // 中枢：王座外圈刻度、符文弧与星点
        f.save();
        for (let i = 0; i < 32; i++) { const a = i / 32 * TAU; f.strokeStyle = rgba(i % 4 === 0 ? "#f5c451" : "#b58cff", 0.56); f.lineWidth = i % 4 === 0 ? 3.2 : 1.6; f.beginPath(); f.moveTo(THRONE.x + Math.cos(a) * (THRONE.r - 36), THRONE.y + Math.sin(a) * (THRONE.r - 36)); f.lineTo(THRONE.x + Math.cos(a) * (THRONE.r - (i % 4 === 0 ? 12 : 22)), THRONE.y + Math.sin(a) * (THRONE.r - (i % 4 === 0 ? 12 : 22))); f.stroke(); }
        for (let i = 0; i < 8; i++) { const a0 = i / 8 * TAU; f.strokeStyle = "rgba(245,196,81,0.42)"; f.lineWidth = 2.6; f.beginPath(); f.arc(THRONE.x, THRONE.y, 245, a0, a0 + 0.42); f.stroke(); }
        for (let i = 0; i < 18; i++) { const x = p.x + 60 + r() * (p.w - 120), y = p.y + 24 + r() * (p.h - 48); if (!onPlate(x, y, 20) || Math.hypot(x - THRONE.x, y - THRONE.y) > THRONE.r - 12) continue; f.fillStyle = rgba(i % 2 ? "#f5c451" : "#8df3ff", 0.35 + r() * 0.3); f.beginPath(); f.arc(x, y, 1.4 + r() * 2, 0, TAU); f.fill(); }
        f.restore();
      }
    }
  }

  _puddle(f, r) {
    const x = r() * CITY_W, y = r() * CITY_H, zone = zoneAt(x, y); if (!zone || zone === "forge" || !onPlate(x, y, 60) || BUILDINGS.some(b => inRect(b, b.d, x, y, 20))) return;
    const rx = 34 + r() * 70, ry = 14 + r() * 26, near = this.signs.reduce((a, s) => Math.hypot(s.x - x, s.y - y) < Math.hypot(a.x - x, a.y - y) ? s : a), path = new Path2D();
    for (let k = 0; k < 4; k++) path.ellipse(x + (r() - 0.5) * rx, y + (r() - 0.5) * ry * 0.7, rx * (0.4 + r() * 0.4), ry * (0.45 + r() * 0.4), 0, 0, TAU);
    f.save(); f.clip(path); f.fillStyle = zone === "ice" ? "rgba(170,220,255,0.3)" : "rgba(5,8,20,0.34)"; f.fillRect(x - rx * 1.6, y - ry * 1.6, rx * 3.2, ry * 3.2); f.globalCompositeOperation = "lighter"; f.globalAlpha = 0.5; f.drawImage(glow(near.c), x - rx * 0.7, y - ry * 1.7, rx * 1.4, ry * 3.4); f.restore();
  }

  _paintDeep(seed) {
    // V0083：深渊远景重画：成片楼群 + 成排窗灯 + 霓虹路网与塔尖，消除重复贴图与拼接感
    const [c, g] = canvas(900, 900), r = rng(seed), edges = ["rgba(127,233,255,0.52)", "rgba(255,122,192,0.46)", "rgba(169,155,255,0.46)"], lights = ["#7fe9ff", "#ffc27a", "#ff7ac0", "#a99bff"];
    const wrap = (x, y, w, h, fn) => { for (const ox of [-900, 0, 900]) for (const oy of [-900, 0, 900]) if (x + ox < 900 + w && x + ox + w > -w && y + oy < 900 + h && y + oy + h > -h) fn(x + ox, y + oy); };
    // 远景霓虹路网
    g.lineCap = "round";
    for (let k = 0; k < 4; k++) {
      const y = 110 + k * 220 + r() * 40;
      wrap(0, y, 900, 8, (x, yy) => { g.strokeStyle = k % 2 ? "rgba(86,230,255,0.20)" : "rgba(255,120,190,0.16)"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + 900, yy); g.stroke(); g.fillStyle = "rgba(255,255,255,0.18)"; for (let d = 0; d < 900; d += 46) g.fillRect(x + d, yy - 1, 16, 2); });
    }
    for (let k = 0; k < 3; k++) {
      const x = 150 + k * 300 + r() * 40;
      wrap(x, 0, 8, 900, (xx, y) => { g.strokeStyle = "rgba(169,155,255,0.16)"; g.lineWidth = 2; g.beginPath(); g.moveTo(xx, y); g.lineTo(xx, y + 900); g.stroke(); });
    }
    const blocks = [];
    for (let i = 0; i < 58; i++) {
      const w = 48 + r() * 120, h = 48 + r() * 120, x = r() * 900, y = r() * 900, tall = r() < 0.22, hh = tall ? h * 1.6 : h;
      blocks.push({ x, y, w, h: hh, tall, seed: i });
    }
    blocks.sort((a, b) => a.h - b.h);
    for (const b of blocks) {
      const edge = edges[b.seed % 3], floorH = 11 + r() * 5;
      wrap(b.x, b.y, b.w, b.h, (x, y) => {
        g.globalAlpha = 1;
        const grad = g.createLinearGradient(x, y, x + b.w, y + b.h);
        grad.addColorStop(0, `rgb(${30 + r() * 18},${44 + r() * 22},${96 + r() * 44})`);
        grad.addColorStop(1, `rgb(${12 + r() * 10},${20 + r() * 14},${54 + r() * 28})`);
        g.fillStyle = grad; g.beginPath(); g.roundRect(x, y, b.w, b.h, 4); g.fill();
        g.strokeStyle = edge; g.lineWidth = b.tall ? 2.2 : 1.4; g.stroke();
        g.fillStyle = "rgba(255,255,255,0.09)"; g.fillRect(x + 4, y + 3, b.w - 8, 2);
        // 成排窗灯
        const cols = Math.max(2, Math.floor(b.w / 15)), rows = Math.max(2, Math.floor(b.h / floorH));
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          const lit = r();
          if (lit < 0.34) continue;
          g.globalAlpha = 0.25 + r() * 0.65;
          g.fillStyle = lights[Math.floor(r() * 4)];
          g.fillRect(x + 5 + i * ((b.w - 10) / cols), y + 7 + j * floorH, 3 + (lit > 0.86 ? 2.5 : 0), 4);
        }
        g.globalAlpha = 1;
        if (b.tall) {
          g.strokeStyle = "rgba(160,230,255,0.45)"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x + b.w * 0.5, y); g.lineTo(x + b.w * 0.5, y - 22); g.stroke();
          g.fillStyle = edge; g.beginPath(); g.arc(x + b.w * 0.5, y - 24, 2.6, 0, TAU); g.fill();
        } else if (b.seed % 7 === 0) {
          g.fillStyle = edge; g.fillRect(x + b.w * 0.2, y + b.h - 14, b.w * 0.6, 2.5);
        }
      });
    }
    // 远处霓虹光雾，打散拼接边界
    g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.2;
    for (let i = 0; i < 7; i++) { const x = r() * 900, y = r() * 900, s = 150 + r() * 180; wrap(x, y, s, s, (xx, yy) => g.drawImage(glow(edges[i % 3].startsWith("rgba") ? lights[i % 4] : lights[0]), xx - s, yy - s, s * 2, s * 2)); }
    return c;
  }

  // 深渊用半分辨率画，它本来就该是朦胧的，省下大半开销
  _drawAbyss(time) {
    const c = this.cam, g = this.abyssCtx;
    // Camera punch changes the viewport continuously. Reuse the backing store
    // across small zoom changes and map its exact dimensions back to world units.
    const w = Math.ceil(c.vw / 128) * 64, h = Math.ceil(c.vh / 128) * 64;
    if (this.abyss.width !== w) this.abyss.width = w;
    if (this.abyss.height !== h) this.abyss.height = h;
    g.setTransform(w / c.vw, 0, 0, h / c.vh, w * (0.5 - c.x / c.vw), h * (0.5 - c.y / c.vh));
    const q = g.createRadialGradient(c.x, c.y, 60, c.x, c.y, c.vw * 0.64); q.addColorStop(0, "#16204a"); q.addColorStop(0.55, "#0b1130"); q.addColorStop(1, "#060818"); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.fillStyle = q; g.fillRect(c.x - c.vw / 2, c.y - c.vh / 2, c.vw, c.vh);
    g.globalCompositeOperation = "lighter"; g.lineJoin = "round"; const line = this.rift.map(([x, y]) => this.point(x, y, -1300));
    for (const [width, color, a] of [[84, "#6a43ff", 0.24], [28, "#35c6ff", 0.42], [7, "#eafcff", 0.9]]) { g.strokeStyle = rgba(color, a * (0.85 + 0.15 * Math.sin(time * 2))); g.lineWidth = width; g.beginPath(); g.moveTo(line[0][0], line[0][1]); for (let i = 1; i < line.length - 1; i++) g.quadraticCurveTo(line[i][0], line[i][1], (line[i][0] + line[i + 1][0]) / 2, (line[i][1] + line[i + 1][1]) / 2); g.stroke(); }
    g.globalCompositeOperation = "source-over";
    this.deep.forEach((tile, i) => {
      const s = EYE / (EYE + (i ? 380 : 820)); g.save(); g.translate(c.x, c.y); g.scale(s, s); g.translate(-c.x, -c.y); g.globalAlpha = i ? 0.72 : 0.85; g.beginPath(); for (let k = 0; k < 9; k++) g.rect(-500 + k * 560, -600, i ? 210 : 330, 4000); g.clip(); g.fillStyle = g.createPattern(tile, "repeat"); g.fillRect(c.x - c.vw / s, c.y - c.vh / s, c.vw * 2 / s, c.vh * 2 / s); g.restore();
      g.fillStyle = i ? "rgba(12,18,52,0.12)" : "rgba(20,30,84,0.36)"; g.fillRect(c.x - c.vw / 2, c.y - c.vh / 2, c.vw, c.vh);
    });
    // 桥下深渊穿梭快车：南北双轨从雨港-集市天桥正下方呼啸穿过，东西双轨从集市-熔炉天桥下穿过！
    for (const [y, v, color] of [[1130, 520, "#ffd9a0"], [1215, -430, "#a8f0ff"]]) for (let k = 0; k < 7; k++) { const span = CITY_W + 1600, x = ((time * v + k * 172) % span + span) % span - 800, a = this.point(x, y, -230), b = this.point(x + 160, y + 46, -230); g.fillStyle = "#1a2340"; g.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); g.fillStyle = color; for (let j = 0; j < 7; j++) g.fillRect(a[0] + 8 + j * 18, a[1] + 14, 10, 9); }
    // 天桥正下方的南北向深渊双轨快车（站上雨港→集市天桥 x:1500..1950 低头清晰可见！）
    for (const [tx, v, winCol, headCol] of [[1640, -540, "#ffd9a0", "#fff3cc"], [1795, 480, "#9be8ff", "#d4f7ff"]]) {
      // 双轨金属轨道与发光枕木
      for (const rx of [tx + 8, tx + 40]) {
        const r0 = this.point(rx, 1180, -248), r1 = this.point(rx, 2450, -248);
        g.strokeStyle = rgba(winCol, 0.42); g.lineWidth = 3; g.beginPath(); g.moveTo(r0[0], r0[1]); g.lineTo(r1[0], r1[1]); g.stroke();
      }
      g.strokeStyle = "rgba(150,195,245,0.22)"; g.lineWidth = 2;
      g.beginPath();
      for (let ty = 1220; ty < 2420; ty += 36) {
        const t0 = this.point(tx + 4, ty, -248), t1 = this.point(tx + 44, ty, -248);
        g.moveTo(t0[0], t0[1]); g.lineTo(t1[0], t1[1]);
      }
      g.stroke();
      const span = 1800;
      for (let k = 0; k < 6; k++) {
        const y = ((time * v + k * 186) % span + span) % span + 1060;
        const a = this.point(tx, y, -230), b = this.point(tx + 48, y + 158, -230);
        const w = b[0] - a[0], h = b[1] - a[1];
        g.fillStyle = "#18223d"; g.fillRect(a[0], a[1], w, h);
        g.strokeStyle = rgba(winCol, 0.65); g.lineWidth = 2; g.strokeRect(a[0], a[1], w, h);
        g.fillStyle = winCol;
        for (let j = 0; j < 6; j++) { g.fillRect(a[0] + 6, a[1] + 12 + j * 22, 8, 12); g.fillRect(b[0] - 14, a[1] + 12 + j * 22, 8, 12); }
        if (k === 0) {
          g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.78;
          const hy = v > 0 ? b[1] + 10 : a[1] - 10;
          g.drawImage(glow(headCol), (a[0] + b[0]) / 2 - 62, hy - 62, 124, 124);
          g.restore();
        }
      }
    }
  }

  _drawSlabs(ctx) {
    const c = this.cam;
    for (const p of PLATES) {
      if (!this.sees(p.x + p.w / 2, p.y + p.h / 2, Math.max(p.w, p.h) / 2 + Math.max(c.vw, c.vh) * 0.06)) continue;
      const x2 = p.x + p.w, y2 = p.y + p.h, sides = [];
      if (c.y < p.y) sides.push([p.x, p.y, x2, p.y]); if (c.y > y2) sides.push([p.x, y2, x2, y2]); if (c.x < p.x) sides.push([p.x, p.y, p.x, y2]); if (c.x > x2) sides.push([x2, p.y, x2, y2]);
      for (const [ax, ay, bx, by] of sides) { const a = this.point(ax, ay, -110), b = this.point(bx, by, -110), q = ctx.createLinearGradient(ax, ay, a[0], a[1]); q.addColorStop(0, ZONES[p.zone].wall[1]); q.addColorStop(1, "#070a18"); ctx.fillStyle = q; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(b[0], b[1]); ctx.lineTo(a[0], a[1]); ctx.fill(); }
    }
  }

  _drawProp(ctx, o) {
    if (!this.sees(o.x + o.w / 2, o.y + o.d / 2, 130)) return;
    const x2 = o.x + o.w, y2 = o.y + o.d, a = this.point(o.x, o.y, o.h), b = this.point(x2, y2, o.h), w = b[0] - a[0], h = b[1] - a[1], side = { stall: "#2a1a2c", crate: "#3a2a1a", tank: "#2c4c66", car: "#0c111d" }[o.kind];
    const rim = { stall: o.color || "#ffb347", crate: "#ffd28a", tank: "#9be8ff", car: o.color || "#5ef2c2" }[o.kind] || "#8df3ff";
    ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.beginPath(); ctx.roundRect(o.x - 7, o.y - 5, o.w + 14, o.d + 14, 10); ctx.fill();
    ctx.save(); ctx.globalAlpha = 0.35;
    ctx.strokeStyle = rim; ctx.lineWidth = 2; ctx.strokeRect(o.x + 4, o.y + 4, o.w - 8, o.d - 8);
    ctx.restore();
    ctx.fillStyle = side; ctx.beginPath(); for (const [p, q, r, s] of [[[o.x, o.y], [x2, o.y], [b[0], a[1]], a], [[o.x, y2], [x2, y2], b, [a[0], b[1]]], [[o.x, o.y], [o.x, y2], [a[0], b[1]], a], [[x2, o.y], [x2, y2], b, [b[0], a[1]]]]) { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.lineTo(r[0], r[1]); ctx.lineTo(s[0], s[1]); ctx.closePath(); } ctx.fill();
    ctx.save(); ctx.translate(a[0], a[1]);
    surface(ctx, o, -3, -3, w + 6, h + 10, pen => this._paintProp(pen, o, w, h, rim));
    if (o.kind === "stall") {
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5; ctx.drawImage(glow("#ffcf8a"), w / 2 - 58, h - 46, 116, 104);
    }
    ctx.restore();
  }

  _paintProp(ctx, o, w, h, rim) {
    if (o.kind === "tank") {
      const r = w / 2;
      ctx.fillStyle = "#1d2e45"; ctx.beginPath(); ctx.arc(r, h / 2, r, 0, TAU); ctx.fill();
      // Hard cel-shaded lower-right shadow half + upper-left steel bevel
      ctx.save(); ctx.beginPath(); ctx.arc(r, h / 2, r - 1, 0, TAU); ctx.clip();
      ctx.fillStyle = "#101b2e"; ctx.beginPath(); ctx.arc(r + r * 0.24, h / 2 + r * 0.24, r * 0.92, 0, TAU); ctx.fill();
      ctx.fillStyle = "#3f6587"; ctx.beginPath(); ctx.arc(r - r * 0.32, h / 2 - r * 0.32, r * 0.54, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = ART_OUTLINE; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.arc(r, h / 2, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = "rgba(125,211,252,0.58)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(r, h / 2, r - 2.5, -2.5, -0.7); ctx.stroke();
      ctx.strokeStyle = ART_OUTLINE; ctx.lineWidth = 2.0; ctx.beginPath(); ctx.arc(r, h / 2, r * 0.62, 0, TAU); ctx.stroke();
      // 4 bolted flange ribs
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.4;
        ctx.strokeStyle = ART_OUTLINE; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(r + Math.cos(a) * r * 0.28, h / 2 + Math.sin(a) * r * 0.28); ctx.lineTo(r + Math.cos(a) * r * 0.92, h / 2 + Math.sin(a) * r * 0.92); ctx.stroke();
      }
      ctx.fillStyle = "#0e1726"; ctx.strokeStyle = rim; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(r, h / 2, r * 0.24, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#7dd3fc"; ctx.beginPath(); ctx.arc(r, h / 2, r * 0.08, 0, TAU); ctx.fill();
    }
    else if (o.kind === "stall") {
      for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? "#f6eedf" : o.color; ctx.fillRect(i * w / 8, 0, w / 8 + 0.5, h); }
      for (let i = 0; i < 8; i++) { ctx.fillStyle = "rgba(0,0,0,0.16)"; ctx.fillRect(i * w / 8, 0, 1.5, h); }
      // 扇贝形雨棚边与支柱
      for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? "#f6eedf" : o.color; ctx.beginPath(); ctx.arc((i + 0.5) * w / 8, h, w / 16, 0, Math.PI); ctx.fill(); ctx.strokeStyle = "rgba(3,5,12,0.45)"; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.fillStyle = "rgba(10,12,24,0.55)"; ctx.fillRect(0, h * 0.6, w, h * 0.34);
      ctx.fillStyle = "rgba(255,255,255,0.16)"; ctx.fillRect(0, 2, w, 2.4);
      ctx.fillStyle = "#ffd166"; ctx.strokeStyle = ART_OUTLINE; ctx.lineWidth = 1.2; for (const s of [0.12, 0.88]) { ctx.beginPath(); ctx.arc(w * s, h * 0.72, 3.2, 0, TAU); ctx.fill(); ctx.stroke(); }
    }
    else if (o.kind === "car") {
      ctx.fillStyle = o.color; ctx.strokeStyle = ART_OUTLINE; ctx.lineWidth = 4; ctx.beginPath(); ctx.roundRect(0, 0, w, h, 13); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 1.6; ctx.stroke();
      const bodyGrad = ctx.createLinearGradient(0, 0, 0, h); bodyGrad.addColorStop(0, "rgba(255,255,255,0.28)"); bodyGrad.addColorStop(0.5, "rgba(255,255,255,0.02)"); bodyGrad.addColorStop(1, "rgba(0,0,0,0.4)");
      ctx.fillStyle = bodyGrad; ctx.beginPath(); ctx.roundRect(1.5, 1.5, w - 3, h - 3, 12); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.fillRect(7, 4, w - 14, 4);
      ctx.fillStyle = "#0b1322"; ctx.strokeStyle = "rgba(140,220,255,0.38)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(w * 0.26, h * 0.13, w * 0.42, h * 0.74, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(150,225,255,0.28)"; ctx.beginPath(); ctx.moveTo(w * 0.3, h * 0.16); ctx.lineTo(w * 0.44, h * 0.16); ctx.lineTo(w * 0.36, h * 0.5); ctx.lineTo(w * 0.28, h * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ff5a5a"; ctx.fillRect(1, 6, 4, 9); ctx.fillRect(1, h - 15, 4, 9);
      ctx.fillStyle = "#fff4d6"; ctx.fillRect(w - 5, 6, 4, 9); ctx.fillRect(w - 5, h - 15, 4, 9);
      ctx.fillStyle = "#05080f"; for (const wy of [6, h - 12]) ctx.fillRect(w * 0.18, wy, w * 0.14, 6);
    }
    else {
      const cg = ctx.createLinearGradient(0, 0, w, h); cg.addColorStop(0, "#b98a5a"); cg.addColorStop(1, "#5a3e24");
      ctx.fillStyle = cg; ctx.beginPath(); ctx.roundRect(0, 0, w, h, 4); ctx.fill();
      ctx.strokeStyle = ART_OUTLINE; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = rim; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(2.5, 2.5, w - 5, h - 5, 3); ctx.stroke();
      ctx.strokeStyle = "rgba(0,0,0,0.55)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(3, 3); ctx.lineTo(w - 3, h - 3); ctx.moveTo(w - 3, 3); ctx.lineTo(3, h - 3); ctx.stroke();
      ctx.fillStyle = "rgba(255,230,180,0.25)"; ctx.fillRect(3, 3, w - 6, 4);
      ctx.fillStyle = "#ffd166"; ctx.fillRect(w * 0.42, h * 0.42, w * 0.16, h * 0.16);
    }
  }

  _drawBuilding(ctx, b, time, player = null) {
    const pRoof = this.point(b.x, b.y, b.h), rw = b.w * pRoof[2], rh = b.d * pRoof[2];
    const hidesPlayer = !!(player && player.x > pRoof[0] - 28 && player.x < pRoof[0] + rw + 28 && player.y > pRoof[1] - 32 && player.y < pRoof[1] + rh + 28);
    if (hidesPlayer) { ctx.save(); ctx.globalAlpha *= 0.28; }
    const c = this.cam, x2 = b.x + b.w, y2 = b.y + b.d, faces = [];
    if (c.y < b.y) faces.push([b.x, b.y, x2, b.y, 0.55, b.colsX, 0]); if (c.x < b.x) faces.push([b.x, b.y, b.x, y2, 0.8, b.colsY, 300]); if (c.x > x2) faces.push([x2, b.y, x2, y2, 0.8, b.colsY, 600]); if (c.y > y2) faces.push([b.x, y2, x2, y2, 1, b.colsX, 900]);
    const tint = ["", "#ffd79a", "#9fdcff", b.color];
    for (const [ax, ay, bx, by, shade, n, offset] of faces) {
      const low1 = this.point(ax, ay, b.base || 0), low2 = this.point(bx, by, b.base || 0), top1 = this.point(ax, ay, b.h), top2 = this.point(bx, by, b.h), q = ctx.createLinearGradient((ax + bx) / 2, (ay + by) / 2, (top1[0] + top2[0]) / 2, (top1[1] + top2[1]) / 2); q.addColorStop(0, b.theme.wall[0]); q.addColorStop(1, b.theme.wall[1]);
      ctx.fillStyle = q; ctx.beginPath(); ctx.moveTo(low1[0], low1[1]); ctx.lineTo(low2[0], low2[1]); ctx.lineTo(top2[0], top2[1]); ctx.lineTo(top1[0], top1[1]); ctx.fill(); if (shade < 1) { ctx.fillStyle = `rgba(0,0,8,${(1 - shade) * 0.55})`; ctx.fill(); }
      // Share depth factors across each quad and avoid four point arrays per window.
      const quad = (u0, u1, z0, z1) => {
        const x0 = ax + (bx - ax) * u0 - c.x, y0 = ay + (by - ay) * u0 - c.y;
        const x1 = ax + (bx - ax) * u1 - c.x, y1 = ay + (by - ay) * u1 - c.y;
        const low = EYE / (EYE - z0), high = EYE / (EYE - z1);
        ctx.moveTo(c.x + x0 * low, c.y + y0 * low);
        ctx.lineTo(c.x + x1 * low, c.y + y1 * low);
        ctx.lineTo(c.x + x1 * high, c.y + y1 * high);
        ctx.lineTo(c.x + x0 * high, c.y + y0 * high);
        ctx.closePath();
      };
      const panes = windows(b, offset, n);
      ctx.save();
      ctx.transform(bx - ax, by - ay, ax - c.x, ay - c.y, ax, ay);
      ctx.fillStyle = rgba(b.color, 0.55 * shade); ctx.fill(panes[0]);
      ctx.fillStyle = "rgba(255,246,225,0.5)"; ctx.fill(panes[1]);
      for (let k = 1; k <= 3; k++) {
        ctx.fillStyle = rgba(tint[k], (k === 3 ? 0.95 : 0.8) * (0.55 + shade * 0.45));
        ctx.fill(panes[1 + k]);
      }
      ctx.restore();
      // V0081：窗框水平分隔线 + 楼体竖向霓虹边条，让立面有层次而不是一片渐变
      ctx.save();
      ctx.strokeStyle = "rgba(3,5,12,0.38)"; ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let j = 1; j <= b.rows; j++) { const z = 40 + j * 25; const A = this.point(ax, ay, z), B = this.point(bx, by, z); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); }
      ctx.stroke();
      const cLow = this.point(ax, ay, b.base || 0), cTop = this.point(ax, ay, b.h), dLow = this.point(bx, by, b.base || 0), dTop = this.point(bx, by, b.h);
      ctx.strokeStyle = rgba(b.color, 0.42 * shade); ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(cLow[0], cLow[1]); ctx.lineTo(cTop[0], cTop[1]); ctx.moveTo(dLow[0], dLow[1]); ctx.lineTo(dTop[0], dTop[1]); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(cTop[0], cTop[1]); ctx.lineTo(dTop[0], dTop[1]); ctx.stroke();
      // V0083：立面落水管、空调外机与竖挂霓虹招牌，补齐大面积渐变墙的细节
      ctx.fillStyle = "rgba(3,5,12,0.5)";
      ctx.beginPath(); quad(0.11, 0.132, 0, b.h - 24); quad(0.868, 0.89, 0, b.h - 24); ctx.fill();
      ctx.fillStyle = "rgba(150,185,225,0.22)";
      ctx.beginPath(); quad(0.116, 0.126, 0, b.h - 24); quad(0.874, 0.884, 0, b.h - 24); ctx.fill();
      for (let j = 0; j < b.rows; j += 2) {
        const key = (offset + j * 3 + Math.floor(b.x)) % 4;
        if (key > 1) continue;
        const u0 = key === 0 ? 0.34 : 0.66, u1 = u0 + 0.13, z0 = 50 + j * 25, z1 = z0 + 15;
        if (z1 > b.h - 12) continue;
        ctx.fillStyle = "rgba(4,7,14,0.55)"; ctx.beginPath(); quad(u0, u1, z0, z1); ctx.fill();
        ctx.fillStyle = rgba(b.color, 0.24); ctx.beginPath(); quad(u0 + 0.012, u1 - 0.012, z0 + 1, z0 + 4); ctx.fill();
        ctx.strokeStyle = "rgba(185,215,250,0.22)"; ctx.lineWidth = 1; ctx.beginPath(); quad(u0 + 0.012, u0 + 0.04, z0 + 6, z1 - 2); ctx.stroke();
      }
      if ((offset === 300 || offset === 600) && b.h > 120) {
        const z0 = 64, z1 = Math.min(b.h - 40, 190);
        ctx.fillStyle = "rgba(4,7,14,0.76)"; ctx.beginPath(); quad(0.43, 0.57, z0, z1); ctx.fill();
        ctx.strokeStyle = rgba(b.color, 0.62); ctx.lineWidth = 1.5; ctx.beginPath(); quad(0.43, 0.57, z0, z1); ctx.stroke();
        ctx.fillStyle = rgba(b.color, 0.62);
        for (let k = 0; k < 4; k++) { const zz = z0 + 16 + k * 24; if (zz + 9 < z1 - 4) { ctx.beginPath(); quad(0.47, 0.53, zz, zz + 9); ctx.fill(); } }
        ctx.strokeStyle = hexRgba(b.color, 0.35); ctx.lineWidth = 1; for (let k = 0; k < 4; k++) { const zz = z0 + 16 + k * 24; if (zz + 9 < z1 - 4) { ctx.beginPath(); quad(0.465, 0.535, zz, zz + 9); ctx.stroke(); } }
      }
      ctx.restore();
    }
    const p = pRoof, w = rw, h = rh, sw = Math.min(w * 0.62, 240); ctx.drawImage(b.roof, p[0], p[1], w, h);
    const flicker = Math.sin(time * 9 + b.phase) > -0.96 ? 0.88 : 0.4;
    if (flicker < 1) { ctx.save(); ctx.globalAlpha *= flicker; ctx.drawImage(b.sign, p[0] + (w - sw) / 2, p[1] + h - sw * 0.366 - 12, sw, sw * 0.366); ctx.restore(); }
    else ctx.drawImage(b.sign, p[0] + (w - sw) / 2, p[1] + h - sw * 0.366 - 12, sw, sw * 0.366);
    if (hidesPlayer) ctx.restore();
  }

  _drawUmbrella(ctx, p, time) {
    const b = p.block, m = 18, w = b.w + m * 2, h = b.d + m * 2, loop = 2 * (w + h); let d = ((p.at + time * p.speed) % 1 + 1) % 1 * loop, x = b.x - m, y = b.y - m;
    if (d < w) x += d; else if (d < w + h) { x += w; y += d - w; } else if (d < w * 2 + h) { x += w * 2 + h - d; y += h; } else y += loop - d;
    if (!this.sees(x, y, 60) || !onPlate(x, y, 22)) return;
    if (SHORTCUT_GATES.some(sg => x >= sg.x1 - 26 && x <= sg.x2 + 26 && Math.abs(y - sg.y) < 95)) return;
    if (BREAKABLE_WALLS.some(bw => { const [cx, cy] = wallCenter(bw); return Math.hypot(x - cx, y - cy) < 88; })) return;
    const q = this.point(x, y, 34); ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.48)"; ctx.beginPath(); ctx.ellipse(x, y + 3, 18, 12, 0, 0, TAU); ctx.fill();
    ctx.translate(q[0], q[1]); ctx.rotate(p.at * 6 + time * 0.2);
    surface(ctx, "umbrella2:" + p.color, -26, -26, 52, 52, pen => this._paintUmbrella(pen, p));
    ctx.restore();
  }

  _paintUmbrella(ctx, p) {
    // 烘焙肩部阴影 + 粗墨夜色雨伞（静态缓存零额外帧耗）
    ctx.fillStyle = "#141c2e"; ctx.strokeStyle = ART_OUTLINE; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(0, 6, 15, 9, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ART_OUTLINE; ctx.beginPath(); ctx.arc(0, 0, 22.5, 0, TAU); ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a0 = i * TAU / 8, a1 = (i + 1) * TAU / 8;
      ctx.fillStyle = i % 2 ? hexRgba(p.color, 0.78) : hexRgba(p.color, 0.52);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 20, a0, a1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ART_OUTLINE; ctx.lineWidth = 1.6; ctx.stroke();
    }
    ctx.fillStyle = "rgba(5,8,23,0.26)"; ctx.beginPath(); ctx.arc(0, 0, 20, 0.4, Math.PI + 0.4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = ART_OUTLINE; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.arc(0, 0, 20.5, 0, TAU); ctx.stroke();
    ctx.strokeStyle = "rgba(235,248,255,0.42)"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(0, 0, 19, -2.5, -0.6); ctx.stroke();
    ctx.fillStyle = "#e8f0ff"; ctx.strokeStyle = ART_OUTLINE; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, 0, 3.0, 0, TAU); ctx.fill(); ctx.stroke();
  }

  // 雪片：近的是小六角，远的只是一个点
  _drawFlake(ctx, p, d, time) {
    const near = d.y > 0.72, r = (near ? 3.4 : 1.5) * p[2] * (0.75 + d.x * 0.5);
    ctx.fillStyle = ctx.strokeStyle = near ? "rgba(240,250,255,0.85)" : "rgba(214,234,250,0.6)";
    if (!near) { ctx.fillRect(p[0] - r / 2, p[1] - r / 2, r, r); return; }
    ctx.lineWidth = 1.1; ctx.beginPath();
    for (let i = 0; i < 3; i++) { const a = time * 0.6 + d.x * 9 + i * TAU / 6, dx = Math.cos(a) * r, dy = Math.sin(a) * r; ctx.moveTo(p[0] - dx, p[1] - dy); ctx.lineTo(p[0] + dx, p[1] + dy); }
    ctx.stroke();
  }

  _drawLamp(ctx, l) {
    if (!this.sees(l.x, l.y, 120)) return;
    const p = this.point(l.x, l.y, 96), base = this.point(l.x, l.y, 0);
    // 灯杆与底座
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.beginPath(); ctx.ellipse(l.x, l.y + 2, 10, 6, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#050912"; ctx.lineWidth = 9; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
    ctx.strokeStyle = "#263650"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
    ctx.strokeStyle = "rgba(160,200,240,0.4)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(base[0] - 1.5, base[1]); ctx.lineTo(p[0] - 1.5, p[1]); ctx.stroke();
    ctx.fillStyle = "#0a1020"; ctx.beginPath(); ctx.arc(base[0], base[1], 6, 0, TAU); ctx.fill();
    // 灯头
    const lantern = (size, fill) => { ctx.fillStyle = fill; ctx.beginPath(); for (let i = 0; i < 6; i++) ctx.lineTo(p[0] + Math.cos(i * TAU / 6) * size, p[1] + Math.sin(i * TAU / 6) * size); ctx.closePath(); ctx.fill(); };
    lantern(12, "#050912"); lantern(9, l.color); lantern(4.6, "#f8fdff");
    ctx.restore();
    ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = 0.6; ctx.drawImage(glow(l.color), p[0] - 24, p[1] - 24, 48, 48); // 只留灯头一圈；地上的光已经画在地面里，不罩住路过的人
    ctx.globalAlpha = 0.32; ctx.drawImage(glow(l.color), l.x - 118, l.y - 100, 236, 200); ctx.restore();
  }

  // 天桥集市高空灯笼串：横跨集市主街与摊位区，营造暖橙绯粉夜市氛围
  _paintLantern(ctx, col) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(0, 0, 7, 9, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = "rgba(3,5,12,0.65)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.ellipse(0, 0, 5, 6.5, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = "#fff8e8";
    ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill();
    // 上下灯帽与垂穗
    ctx.fillStyle = "#ffd166"; ctx.fillRect(-2.6, -12, 5.2, 3); ctx.fillRect(-2.2, 9, 4.4, 2.6);
  }

  _drawMarketLanterns(ctx, time) {
    if (!this.sees(2560, 1730, 860)) return;
    const strings = [
      [2000, 1606, 2000, 1838],
      [2260, 1606, 2260, 1838],
      [2520, 1606, 2520, 1838],
      [2960, 1620, 3260, 1885],
    ];
    const palette = ["#ffb347", "#ff5fa2", "#5ef2c2", "#ffd166"];
    const visible = [];
    ctx.save();
    ctx.strokeStyle = "rgba(255,210,160,0.28)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let sIdx = 0; sIdx < strings.length; sIdx++) {
      const [x1, y1, x2, y2] = strings[sIdx];
      const a = this.point(x1, y1, 138), b = this.point(x2, y2, 138);
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      for (let k = 1; k <= 5; k++) {
        const u = k / 6;
        const sway = Math.sin(time * 2.4 + sIdx + k) * 4;
        const lx = lerp(x1, x2, u) + sway, ly = lerp(y1, y2, u);
        const lp = this.point(lx, ly, 128 - Math.sin(u * Math.PI) * 14);
        if (!this.sees(lp[0], lp[1], 36)) continue;
        visible.push([lp, palette[(sIdx + k) % palette.length], k]);
      }
    }
    ctx.stroke();
    if (visible.length) {
      // Single batched glow pass (saves ~38 save/restore & composite switches per frame in Market!)
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.55;
      for (const [lp, col] of visible) ctx.drawImage(glow(col), lp[0] - 34, lp[1] - 34, 68, 68);
      ctx.restore();
      ctx.lineWidth = 1.2;
      for (const [lp, col, k] of visible) {
        ctx.save(); ctx.translate(lp[0], lp[1]); ctx.scale(lp[2], lp[2]);
        surface(ctx, "lantern:" + col, -10, -14, 20, 28, pen => this._paintLantern(pen, col));
        ctx.restore();
        ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(lp[0], lp[1] + 12 * lp[2]); ctx.lineTo(lp[0] + Math.sin(time * 3 + k) * 2, lp[1] + 18 * lp[2]); ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawTraffic(ctx) {
    for (const c of this.cars) {
      const p = this.point(c.x, c.y, c.z); if (Math.abs(p[0] - this.cam.x) > this.cam.vw / 2 + 200 || Math.abs(p[1] - this.cam.y) > this.cam.vh / 2 + 80) continue;
      ctx.save(); ctx.translate(p[0], p[1]); ctx.scale(Math.sign(c.v) * p[2], p[2]);
      ctx.globalCompositeOperation = "lighter";
      const q = ctx.createLinearGradient(-170, 0, -22, 0); q.addColorStop(0, "rgba(255,74,90,0)"); q.addColorStop(1, "rgba(255,74,90,0.78)"); ctx.fillStyle = q; ctx.fillRect(-170, -7, 148, 14);
      ctx.globalAlpha = 0.85; ctx.drawImage(glow("#e8f6ff"), -20, -58, 132, 116); ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.beginPath(); ctx.ellipse(0, 16, 34, 9, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#141c30"; ctx.strokeStyle = ART_OUTLINE; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.roundRect(-31, -14, 62, 28, 10); ctx.fill(); ctx.stroke();
      const body = ctx.createLinearGradient(0, -14, 0, 14); body.addColorStop(0, "rgba(255,255,255,0.28)"); body.addColorStop(0.45, "rgba(255,255,255,0.03)"); body.addColorStop(1, "rgba(0,0,0,0.42)");
      ctx.fillStyle = body; ctx.beginPath(); ctx.roundRect(-29.5, -12.5, 59, 25, 8.5); ctx.fill();
      ctx.fillStyle = c.color; ctx.strokeStyle = hexRgba(c.color, 0.85); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(-13, -10, 24, 20, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(-8, -8, 11, 4);
      ctx.fillStyle = "#05090f"; ctx.fillRect(-22, -17, 10, 5); ctx.fillRect(-22, 12, 10, 5); ctx.fillRect(12, -17, 10, 5); ctx.fillRect(12, 12, 10, 5);
      ctx.fillStyle = "#fff"; ctx.fillRect(27, -10, 4, 6); ctx.fillRect(27, 4, 4, 6);
      ctx.fillStyle = "#ff5a5a"; ctx.fillRect(-31, -10, 3, 5); ctx.fillRect(-31, 5, 3, 5);
      ctx.restore();
    }
  }

  _drawAir(ctx, time) {
    const c = this.cam; ctx.save();
    if (this.air === "fog") {
      // V0086：雾——多层漂移雾团 + 雾中微尘，不遮挡角色与预警
      ctx.save();
      for (let i = 0; i < 4; i++) {
        const fx = c.x + (i - 1.5) * c.vw * 0.34 + Math.sin(time * 0.35 + i * 1.7) * c.vw * 0.12;
        const fy = c.y + Math.cos(time * 0.27 + i * 2.1) * c.vh * 0.22;
        const rad = c.vw * (0.34 + i * 0.04);
        const q = ctx.createRadialGradient(fx, fy, rad * 0.12, fx, fy, rad);
        q.addColorStop(0, "rgba(198,220,255,0.12)"); q.addColorStop(0.55, "rgba(170,200,240,0.055)"); q.addColorStop(1, "rgba(170,200,240,0)");
        ctx.fillStyle = q; ctx.beginPath(); ctx.ellipse(fx, fy, rad, rad * 0.62, 0, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = "rgba(225,240,255,0.42)";
      for (const d of this.drops) {
        if (d.x > 0.3) continue;
        const x = c.x + (d.x * 3.2 - 0.5) * c.vw + Math.sin(time * 0.5 + d.y * 30) * 46;
        const y = c.y + (d.y - 0.5) * c.vh * 1.05;
        const p = this.point(x, y, 170 + d.z * 0.42);
        ctx.fillRect(p[0], p[1], 1.8 * p[2], 1.8 * p[2]);
      }
      ctx.restore();
    } else if (this.air === "rain") {
      // V0083：雨幕分远近两层并带风斜，落点涟漪仍由 update 生成
      ctx.lineCap = "round";
      for (const [far, lw, alpha, len] of [[true, 1.05, 0.2, 34], [false, 1.65, 0.4, 58]]) {
        ctx.strokeStyle = `rgba(190,225,255,${alpha})`; ctx.lineWidth = lw; ctx.beginPath();
        for (const d of this.drops) {
          if ((d.x < 0.5) !== far) continue;
          const x = c.x + (d.x - 0.5) * c.vw * 1.1, y = c.y + (d.y - 0.5) * c.vh * 1.1, a = this.point(x, y, d.z), b = this.point(x - 12 - d.y * 6, y, d.z + len * (0.7 + d.y * 0.7));
          ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        }
        ctx.stroke();
      }
    } else {
      const snow = this.air === "snow"; if (!snow) ctx.globalCompositeOperation = "lighter"; const ash = this.air === "ash" || this.air === "ember";
      for (const d of this.drops) {
        const sway = Math.sin(time * 1.3 + d.y * 30) * (snow ? 26 : ash ? 34 : 10);
        const p = this.point(c.x + (d.x - 0.5) * c.vw * 1.1 + sway, c.y + (d.y - 0.5) * c.vh * 1.1, d.z);
        if (snow) { this._drawFlake(ctx, p, d, time); continue; }
        const s = (snow ? 2 + d.x * 2.4 : ash ? 1.6 + d.x * 2.2 : 1.5 + d.x * 2) * p[2];
        ctx.fillStyle = this.dust ? this.dust : snow ? "rgba(225,243,255,0.85)" : ash ? `rgba(255,${Math.round(196 + d.x * 30)},${Math.round(150 + d.x * 30)},${(0.35 + Math.sin(time * 5 + d.y * 20) * 0.18).toFixed(2)})` : `rgba(255,${Math.round(120 + d.x * 90)},50,${Math.max(0, 0.8 - d.z / 700)})`;
        const turn = time * (0.8 + d.y) + d.x * 9, wide = s * Math.max(0.25, Math.abs(Math.cos(turn))); ctx.beginPath(); ctx.moveTo(p[0], p[1] - s); ctx.lineTo(p[0] + wide, p[1]); ctx.lineTo(p[0], p[1] + s); ctx.lineTo(p[0] - wide, p[1]); ctx.fill();
      }
    }
    ctx.restore();
  }
}

// 裂渊城作为一张地图交给冒险模式。每张地图都是这个形状，见 region.js。
const TIER = Object.fromEntries(Object.entries(CITY_ZONE_TIERS).map(([k, v]) => [k, v.tier]));
const pack = ([type, x, y, x2, y2], i) => { // 每处巡逻带一两个同伴，错开站
  const mates = MATES[zoneAt(x, y)], across = Math.abs(x2 - x) > Math.abs(y2 - y), out = [[type, x, y, x2, y2]];
  for (let k = 0; k < 1 + i % 2; k++) { const o = k ? -46 : 46, q = across ? [x - 30, y + o, x2 - 30, y2 + o] : [x + o, y - 30, x2 + o, y2 - 30]; if (walkable(q[0], q[1], 26) && walkable(q[2], q[3], 26)) out.push([mates[(i + k) % 2], ...q]); }
  return out;
};
export const city = {
  id: "city", name: "裂渊城", W: CITY_W, H: CITY_H, ...cityPhysics, isAbyss,
  tier: (x, y) => TIER[zoneAt(x, y)] || 1, area: (x, y) => zoneAt(x, y), info: id => ZONES[id],
  start: START, shrines: SHRINES, lords: KEYS, gates: GATES, barrels: BARRELS, patrols: PATROLS.flatMap(pack), view: () => new CityView(),
  play: createCityMechanics(),
  labels: [["harbor", 850, 1720], ["market", 2670, 1770], ["forge", 2850, 600], ["ice", 725, 575], ["core", 1775, 585]].map(([id, x, y]) => [ZONES[id].name, x, y]),
  chart(ctx, s, big) {
    for (const p of PLATES) {
      const color = ZONES[p.zone].neon[0];
      ctx.fillStyle = rgba(color, big ? 0.30 : 0.56);
      ctx.fillRect(p.x * s, p.y * s, p.w * s, p.h * s);
      ctx.strokeStyle = rgba(color, big ? 0.72 : 0.65);
      ctx.lineWidth = big ? 1.5 : 1.0;
      ctx.strokeRect(p.x * s, p.y * s, p.w * s, p.h * s);
    }
    ctx.fillStyle = rgba("#f5c451", big ? 0.38 : 0.68); ctx.beginPath(); ctx.arc(THRONE.x * s, THRONE.y * s, THRONE.r * s, 0, TAU); ctx.fill();
    ctx.fillStyle = big ? "rgba(255,255,255,0.16)" : "rgba(6,10,22,0.45)";
    for (const b of BUILDINGS) ctx.fillRect(b.x * s, b.y * s, b.w * s, b.d * s);
  },
};
