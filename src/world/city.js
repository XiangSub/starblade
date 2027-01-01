import { fxRandom } from "../rng.js";
// 裂渊城的画面与碰撞。所有绘制都在世界坐标里进行，高度用「离镜头中心越高越往外偏」表现。
import { drawBrokenLamp, paintDents } from "../battle-marks-art.js";
import { CITY_W, CITY_H, ZONES, PLATES, THRONE, BUILDINGS, STREETS, CROSSINGS, PROPS, LAVA, SHRINES, KEYS, PATROLS, MATES, BARRELS, GATES, START } from "./city-data.js";
import { createCityMechanics, SHORTCUT_GATES } from "./city-mechanics.js";
import { BREAKABLE_WALLS, wallCenter } from "./wall-breaker.js";
import { CITY_ZONE_TIERS } from "./zone-tier.js";
import { OUTLINE as ART_OUTLINE, hexRgba } from "./art-style.js";

const TAU = Math.PI * 2;
export const EYE = 1150; // 镜头离地高度，越小楼越歪
export const FONT = '"PingFang SC","Microsoft YaHei",sans-serif';
// docs/ART_DIRECTION.md §2 + 主导反馈：五城区参照《苍翼：混沌效应》暗底霓虹夜色（街面 V=18%–26% 保留清晰主色，深渊薄雾楼影 V=14%–20%，每屏 2–3 块招牌含 1 处对比色，湿润反光仅落于招牌与路灯下方）
const ZONE_THEMES = {
  harbor: {
    floor: "#2c465c", walk: "#365466", roof: "#142238", wall: ["#0e1a2e", "#1e324d"],
    neon: ["#38d9f5", "#f04894", "#2498c8"], wash: "#1c7eb8",
    sky: ["#0c1a2e", "#081324", "#050c18"], mist: "rgba(14,42,76,0.13)",
    winBase: "rgba(44,102,138,", win: ["", "#3a789e", "#2b5c82", "#784464"],
  },
  market: {
    floor: "#58354e", walk: "#6c425e", roof: "#1e152c", wall: ["#140e20", "#2b1d3d"],
    neon: ["#f05494", "#f5b642", "#38d9f5"], wash: "#8e2858",
    sky: ["#1a0f24", "#120a1a", "#0b0612"], mist: "rgba(68,18,48,0.13)",
    winBase: "rgba(128,58,92,", win: ["", "#94426a", "#6b3860", "#8a623c"],
  },
  forge: {
    floor: "#4d2a1d", walk: "#5e3525", roof: "#201414", wall: ["#150d0d", "#2c1b18"],
    neon: ["#ff7e36", "#38d9f5", "#d46228"], wash: "#9c4016",
    sky: ["#1e100d", "#140a08", "#0c0605"], mist: "rgba(88,30,14,0.13)",
    winBase: "rgba(132,68,34,", win: ["", "#984d24", "#6e381e", "#38647e"],
  },
  ice: {
    floor: "#243d4e", walk: "#2b475a", roof: "#09111c", wall: ["#09121f", "#142538"],
    neon: ["#68cef5", "#f5a642", "#4298cc"], wash: "#1e6490",
    sky: ["#0a1728", "#07101d", "#050a14"], mist: "rgba(20,52,80,0.12)",
    winBase: "rgba(56,112,148,", win: ["", "#3e7ea4", "#2c5e80", "#82623a"],
  },
  core: {
    floor: "#2b2345", walk: "#362d54", roof: "#161229", wall: ["#0f0c20", "#221b3c"],
    neon: ["#a87dff", "#e8b44c", "#5a45a6"], wash: "#56349a",
    sky: ["#130e24", "#0d091b", "#080612"], mist: "rgba(48,30,88,0.13)",
    winBase: "rgba(88,68,138,", win: ["", "#664ba0", "#4b387c", "#82693a"],
  },
};
// 每屏 2–3 块彩色招牌点缀（含 1 处对比色），光晕仅照亮招牌下方一小圈湿润路面
const FOCAL_SIGN_COLORS = {
  // 雨港：冷青主色 + 洋红对比点缀（起点屏可见 雨港青 + 鱼档洋红，东街可见 拉面青 + 修刀洋红）
  "雨港": "#38d9f5", "鱼档": "#f04894", "旅店": "#f04894", "拉面": "#38d9f5", "修刀": "#f04894", "深夜": "#38d9f5",
  // 集市：绯红主色 + 暖金/青对比点缀
  "集市": "#f05494", "黑市": "#f5b642", "义体": "#38d9f5", "烤串": "#f05494", "典当": "#f5b642",
  // 熔炉：熔橙主色 + 工业冷青对比
  "熔炉": "#ff7e36", "锻造": "#ff7e36", "危险": "#38d9f5",
  // 水厂：冰蓝主色 + 暖琥珀对比
  "水塔": "#7fdcff", "泵站": "#f5a642", "封锁": "#52b8f0",
};
const CITY_LAMPS = [
  // 雨港下城 (5)
  { x: 398, y: 1612, color: "#38d9f5", wash: "#1b6fa8" },
  { x: 804, y: 1612, color: "#38d9f5", wash: "#1b6fa8" },
  { x: 1128, y: 1612, color: "#38d9f5", wash: "#1b6fa8" },
  { x: 594, y: 1858, color: "#38d9f5", wash: "#1b6fa8" },
  { x: 1128, y: 1858, color: "#38d9f5", wash: "#1b6fa8" },
  // 天桥集市 (4)
  { x: 2080, y: 1612, color: "#e84f8e", wash: "#7a224d" },
  { x: 2660, y: 1612, color: "#e84f8e", wash: "#7a224d" },
  { x: 2740, y: 1860, color: "#e84f8e", wash: "#7a224d" },
  { x: 3240, y: 1852, color: "#e84f8e", wash: "#7a224d" },
  // 熔炉区 (3)
  { x: 2530, y: 476, color: "#ff7e36", wash: "#8c3a14" },
  { x: 2930, y: 434, color: "#ff7e36", wash: "#8c3a14" },
  { x: 2734, y: 830, color: "#ff7e36", wash: "#8c3a14" },
  // 冰封水厂 (3) — 避开蓄水池边缘、冷库西南角与液氮桶
  { x: 636, y: 706, color: "#7fdcff", wash: "#24648c" },
  { x: 752, y: 488, color: "#7fdcff", wash: "#24648c" },
  { x: 1224, y: 476, color: "#7fdcff", wash: "#24648c" },
  // 裂渊中枢 (2)
  { x: 1470, y: 508, color: "#a87dff", wash: "#4c2e8a" },
  { x: 2080, y: 508, color: "#a87dff", wash: "#4c2e8a" },
];
const zoneTheme = z => ZONE_THEMES[z] || ZONE_THEMES.harbor;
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
  // 全城与城外建筑统一人类比例楼层（主角 H=72）：一楼门面高 76，上层每层高 74，压暗非重点窗
  for (let i = 0; i < n; i++) {
    pane(panes[0], (i + 0.14) / n, (i + 0.86) / n, 6, 82);
    if ((offset + i) % 4 === 1) pane(panes[1], (i + 0.22) / n, (i + 0.78) / n, 18, 60);
  }
  for (let j = 0; j < b.rows; j++) for (let i = 0; i < n; i++) {
    const z0 = 104 + j * 74, z1 = z0 + 34;
    if (z1 > b.h - 14) continue;
    pane(panes[0], (i + 0.16) / n, (i + 0.84) / n, z0, z1);
    const light = b.lit[offset + j * 24 + i];
    if (light >= 1 && light <= 3) pane(panes[1 + light], (i + 0.2) / n, (i + 0.8) / n, z0 + 3, z1 - 3);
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
const BODY_SIDE = 44, BODY_UP = 84; // 一个人连斗笠、披风、兵器在画面上占的半边宽和高
const CAMERA_LEAD = 120; // 镜头最多会比主角往前看这么远
const GHOST_ALPHA = 0.28, GHOST_SPEED = 12; // 盖住主角的楼淡到多少、每秒变多快
const LANTERN_Y = 1598; // 集市沿檐灯笼挂在这条线上
export const HIDING_ALPHA = 0.42; // 站在主角前面、把主角挡住的墙和铁门画这么淡，始终看得见自己在哪
export const solid = (x, y) => BUILDINGS.some(b => inRect(b, b.d, x, y, 0));
export const walkable = (x, y, r) => onPlate(x, y, r * 0.6) && !BUILDINGS.some(b => inRect(b, b.d, x, y, r)) && !PROPS.some(p => inRect(p, p.d, x, y, r * 0.8));
export const isAbyss = (x, y) => !onPlate(x, y, 0) || (x >= 616 && x <= 738 && y >= 1096 && y <= 1158);

const CORNER_REACH = 60; // 一步超过这么远的是传送或瞬移，不是在走路，不绕拐角
// 被拐角绊住、旁边不到半个身子就有路时，用原来的速度往旁边让，绕过去。返回新位置，绕不过去返回 null。
// 半个身子照 Celeste 的比例：人宽 8，冲刺和起跳各让 4（NoelFB/Celeste 的 Player.cs）。
function roundCorner(walkable, x, y, r, dx, dy) {
  const sideways = Math.abs(dx) >= Math.abs(dy), step = Math.hypot(dx, dy), lean = sideways ? dy : dx;
  const sides = Math.abs(lean) > step * 0.25 ? [Math.sign(lean)] : [1, -1]; // 斜着推时只往推的那边让，不往回走
  for (let gap = 1; gap <= r; gap += 2) for (const side of sides) {
    const gx = sideways ? 0 : side * gap, gy = sideways ? side * gap : 0, k = Math.min(1, step / gap);
    if (walkable(x + dx + gx, y + dy + gy, r) && walkable(x + gx * k, y + gy * k, r)) return [x + gx * k, y + gy * k];
  }
  return null;
}

// 给定「哪里能走、哪里挡子弹、哪些点一定站得住」，得到一张地图的全部碰撞能力。
// 地面有斜边、弯边的地图再给一个 nudge：把出界的点推回边缘内侧，人就顺着边滑，不会粘住。
export function physics(walkable, solid, anchors, nudge = null) {
  const street = (x, y) => anchors.reduce((a, p) => Math.hypot(p[0] - x, p[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? p : a);
  return {
    walkable, solid, street,
    // 撞墙时沿墙滑动，返回是否碰到东西。safeX、safeY 记住上一个能站的位置，rounded 记住这一下是不是绕过了拐角。
    collide(o, r) {
      o.rounded = false;
      if (walkable(o.x, o.y, r)) { o.safeX = o.x; o.safeY = o.y; return false; }
      if (o.safeX === undefined) [o.safeX, o.safeY] = street(o.x, o.y);
      const dx = o.x - o.safeX, dy = o.y - o.safeY, along = nudge?.(o.x, o.y, r);
      if (along && walkable(along[0], along[1], r)) [o.x, o.y] = along;
      else if (walkable(o.safeX, o.y, r)) o.x = o.safeX;
      else if (walkable(o.x, o.safeY, r)) o.y = o.safeY;
      else { o.x = o.safeX; o.y = o.safeY; }
      const step = Math.hypot(dx, dy), moved = Math.hypot(o.x - o.safeX, o.y - o.safeY);
      const around = step < CORNER_REACH && moved < step * 0.3 ? roundCorner(walkable, o.safeX, o.safeY, r, dx, dy) : null;
      if (around) { [o.x, o.y] = around; o.rounded = true; }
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
// 王座是圆的，贴着圆边也要滑得动
const alongThrone = (x, y, r) => {
  const dx = x - THRONE.x, dy = y - THRONE.y, far = Math.hypot(dx, dy), edge = THRONE.r - r * 0.6 - 0.2;
  return far > edge && far < edge + 26 ? [THRONE.x + dx / far * edge, THRONE.y + dy / far * edge] : null;
};
export const cityPhysics = physics(walkable, solid, anchors, alongThrone);

export class CityView {
  constructor(map) {
    const r = rng(7);
    this.cam = { x: 0, y: 0, vw: 1280, vh: 720 };
    this.drops = Array.from({ length: 190 }, () => ({ x: r(), y: r(), z: r() * 620 }));
    this.ripples = []; this.people = []; this.cars = [];
    [this.abyss, this.abyssCtx] = canvas(2, 2);
    this.W = map?.W || CITY_W; this.H = map?.H || CITY_H; this.props = map ? [] : PROPS;
    this.floorPlates = map ? [] : PLATES;
    this.isCity = !map;
    if (map) return; // 别的地图自己准备楼、灯和地面
    // 五城区统一采用稀疏斜俯视矮灯柱（总高 <= 42）与每屏 2–3 块主招牌局部柔光+湿润倒影，彻底移除纯顶视圆伞与迷你飞车
    this.lamps = [...CITY_LAMPS];
    this.signs = BUILDINGS.flatMap(b => {
      const col = FOCAL_SIGN_COLORS[b.text];
      if (!col) return [];
      return [{ x: b.x + b.w / 2, y: b.y + b.d + 28, c: col, r: 120 }];
    });
    this.blocks = BUILDINGS.map((b, i) => this._dress(b, i));
    this.floor = this._paintFloor();
    this.deep = [31, 57].map(seed => this._paintDeep(seed));
    this.rift = Array.from({ length: 70 }, (_, i) => [lerp(-500, CITY_W + 500, i / 69), 1150 + Math.sin(i * 0.42) * 170 + Math.sin(i * 1.13) * 60 + (r() - 0.5) * 46]);
    this.people = [];
    this.cars = [];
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
    ctx.save(); ctx.strokeStyle = "rgba(155,195,230,0.18)"; ctx.lineWidth = 1.0;
    // Rain splashes created on the same simulation tick share opacity and a stroke.
    let life = -1;
    for (const r of this.ripples) {
      if (!this.sees(r.x, r.y, 14)) continue;
      if (r.life !== life) {
        if (life >= 0) ctx.stroke();
        life = r.life; ctx.globalAlpha = life / 0.35; ctx.beginPath();
      }
      const age = 0.35 - life;
      ctx.moveTo(r.x + age * 28, r.y);
      ctx.ellipse(r.x, r.y, age * 28, age * 19, 0, 0, TAU);
    }
    if (life >= 0) ctx.stroke();
    ctx.restore();
    this.drawMarks?.(ctx); // 战后痕迹，见 src/battle-marks.js
    for (const p of this.props) this._drawProp(ctx, p);
  }

  // ---------- 比角色高的一切 ----------
  // 站在南排建筑正北侧的路灯先画在楼后；其余临街/北侧路灯与沿檐灯笼画在楼体前，避免灯头与灯笼被建筑立面截断
  _behindBlock(l) { return this.blocks.some(b => l.x >= b.x - 16 && l.x <= b.x + b.w + 16 && l.y < b.y && b.y - l.y < 100); }

  // 画面里的楼，离镜头远的排前面
  _blocksInView() {
    const c = this.cam, far = b => Math.hypot(Math.max(b.x - c.x, 0, c.x - b.x - b.w), Math.max(b.y - c.y, 0, c.y - b.y - b.d));
    return this.blocks.filter(b => b.x < c.x + c.vw * 0.62 && b.x + b.w > c.x - c.vw * 0.62 && b.y < c.y + c.vh * 0.66 && b.y + b.d > c.y - c.vh * 0.66)
      .sort((p, q) => far(q) - far(p));
  }

  // 人 a 和楼 b 在画面上叠在一起时谁在前：1 人在楼前面，-1 人被楼挡住，0 没有叠在一起
  _order(a, b) {
    const c = this.cam, x2 = b.x + b.w, y2 = b.y + b.d, [rx, ry, s] = this.point(b.x, b.y, b.h), rx2 = rx + b.w * s, ry2 = ry + b.d * s;
    if (a.x + BODY_SIDE < Math.min(b.x, rx) || a.x - BODY_SIDE > Math.max(x2, rx2) || a.y < Math.min(b.y, ry) || a.y - BODY_UP > Math.max(y2, ry2)) return 0;
    if (a.x > rx && a.x < rx2 && a.y > ry && a.y < ry2) return -1; // 脚踩的地方被房顶盖住了
    if (a.y >= y2) return c.y > y2 - CAMERA_LEAD ? 1 : -1;
    return (a.x >= x2 && c.x > x2 - CAMERA_LEAD) || (a.x <= b.x && c.x < b.x + CAMERA_LEAD) ? 1 : -1;
  }

  // 地上的这一点是不是被哪栋楼的房顶盖住了
  underRoof(x, y) {
    return this.blocks.some(b => { const [rx, ry, s] = this.point(b.x, b.y, b.h); return x > rx && x < rx + b.w * s && y > ry && y < ry + b.d * s; });
  }

  // 每帧画人物之前算一次：有人站在前面的楼（连同更远的楼）要在人物之前画，返回躲在这些楼后面的敌人，他们要更早画。
  // 不这样分，凡是贴着楼走的人，斗笠和刀光都会被身后的楼切掉。
  plan(time, hero, foes = [], folk = []) {
    const blocks = this._blocksInView(), poles = this.lamps.filter(l => l.y <= hero.y && hero.y - l.y < BODY_UP + 40 && Math.abs(l.x - hero.x) < BODY_SIDE + 14);
    const standing = [hero, ...foes, ...folk, ...poles], last = blocks.findLastIndex(b => standing.some(a => this._order(a, b) > 0));
    const early = blocks.slice(0, last + 1), ease = clamp((time - (this.plannedAt ?? time)) * GHOST_SPEED, 0, 1);
    this.plannedAt = time; this.hero = hero;
    for (const b of blocks) b.alpha = lerp(b.alpha ?? 1, this._order(hero, b) < 0 ? GHOST_ALPHA : 1, ease); // 盖住主角的楼慢慢变淡，不是一下子没了
    this.early = { blocks: new Set(early), poles: new Set(poles), sunk: new Set(this.lamps.filter(l => l.y <= hero.y && this._behindBlock(l))), lanterns: hero.y >= LANTERN_Y };
    return foes.filter(e => early.some(b => this._order(e, b) < 0));
  }

  // 站在主角身后的那一批：远处的楼、身后的路灯和灯笼
  behind(ctx, time) {
    const early = this.early;
    if (!early) return;
    for (const l of early.sunk) if (!early.poles.has(l)) this._drawLamp(ctx, l);
    for (const b of early.blocks) this._drawBuilding(ctx, b, time);
    for (const l of early.poles) this._drawLamp(ctx, l);
    if (early.lanterns) this._drawMarketLanterns(ctx, time);
  }

  above(ctx, time) {
    const early = this.early, drawn = l => early && (early.poles.has(l) || early.sunk.has(l));
    this.early = null;
    for (const p of this.people) this._drawUmbrella(ctx, p, time);
    for (const l of this.lamps) if (this._behindBlock(l) && !drawn(l)) this._drawLamp(ctx, l);
    for (const b of this._blocksInView()) if (!early?.blocks.has(b)) this._drawBuilding(ctx, b, time);
    for (const l of this.lamps) if (!this._behindBlock(l) && !drawn(l)) this._drawLamp(ctx, l);
    if (!early?.lanterns) this._drawMarketLanterns(ctx, time);
    this._drawTraffic(ctx);
    this._drawAir(ctx, time);
  }

  // 泛光层不给背景楼顶与路灯描亮边（docs/ART_DIRECTION.md §2：背景压暗，高亮轮廓留给角色与招式）
  shine() {}

  _dress(b, i) {
    const zt = b.zone ? zoneTheme(b.zone) : null;
    const raw = b.theme || zt;
    const t = zt || {
      roof: raw?.roof || "#0c111b",
      wall: [raw?.wall?.[0] || "#090d16", "#151c2a"],
      neon: raw?.neon || ["#38d9f5", "#2498c8", "#1d78a8"],
      wash: raw?.neon?.[0] || "#1b6fa8",
      winBase: "rgba(44,70,98,",
      win: ["", raw?.neon?.[0] || "#306686", "#23405c", "#4e4030"],
    };
    const r = rng(100 + i * 37), [roof, g] = canvas(b.w, b.d);
    // 城外深渊楼块只用低饱和暗屋顶与克制次要招牌，绝不画亮过可走地面的屋顶大霓虹
    const focalCol = b.zone ? FOCAL_SIGN_COLORS[b.text] : null;
    const color = focalCol || t.neon[0];
    // 全城与城外建筑屋顶统一：深哑光分区色底（城外 V <= 14%，绝不亮于可走地面）、最多 2 块暗灰设备体块、细暗建筑线
    g.fillStyle = b.zone ? t.roof : "#0a0c14"; g.fillRect(0, 0, b.w, b.d);
    const q = g.createLinearGradient(0, 0, b.w, b.d); q.addColorStop(0, b.zone ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.12)"); q.addColorStop(1, "rgba(0,0,0,0.42)"); g.fillStyle = q; g.fillRect(0, 0, b.w, b.d);
    g.strokeStyle = "rgba(6,10,18,0.72)"; g.lineWidth = 10; g.strokeRect(5, 5, b.w - 10, b.d - 10);
    g.strokeStyle = b.zone ? "rgba(52,70,96,0.38)" : "rgba(38,50,70,0.20)"; g.lineWidth = 1.2; g.strokeRect(11, 11, b.w - 22, b.d - 22);
    const signSafeBottom = Math.min(b.d * 0.44, 62);
    const halfW = (b.w - 44) * 0.5;
    for (let k = 0; k < 2; k++) {
      const maxW = Math.max(24, halfW - 10);
      const w = Math.min(maxW, 28 + r() * 38), h = 22 + r() * 30;
      const spanY = Math.max(0, b.d - h - signSafeBottom - 26);
      if (spanY < 8 && k > 0) continue;
      if (k > 0 && b.w < 130) continue;
      const slotX = k === 0 ? 18 : 22 + halfW;
      const spanX = Math.max(0, halfW - w - 6);
      const x = slotX + r() * spanX, y = 18 + r() * spanY;
      g.fillStyle = "rgba(4,7,14,0.48)"; g.fillRect(x + 4, y + 5, w, h);
      g.fillStyle = k % 2 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.16)"; g.fillRect(x, y, w, h);
      g.strokeStyle = "rgba(7,11,20,0.8)"; g.lineWidth = 1.4; g.strokeRect(x, y, w, h);
      g.strokeStyle = "rgba(74,94,120,0.34)"; g.lineWidth = 1; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    }
    g.strokeStyle = "#080d18"; g.lineWidth = 1.6; g.strokeRect(1, 1, b.w - 2, b.d - 2);
    const focal = !!focalCol;
    const [sign, s] = canvas(240, 86); s.textAlign = "center"; s.textBaseline = "middle";
    const tLen = (b.text || "").length;
    const fSize = tLen >= 4 ? 34 : tLen === 3 ? 44 : 54;
    s.font = `900 ${fSize}px ${FONT}`;
    if (focal && b.text) {
      s.strokeStyle = "rgba(4,8,16,0.92)"; s.lineWidth = 5; s.strokeText(b.text, 120, 44);
      s.shadowColor = color; s.shadowBlur = 16; s.fillStyle = color; s.fillText(b.text, 120, 44);
      s.shadowBlur = 3; s.fillStyle = "#f2fbff"; s.fillText(b.text, 120, 44);
    } else if (b.text) {
      // 次要招牌按字宽自适应底板，绝不溢出（修复 3–4 字招牌如「射击摊」「旋转木马」穿框）
      const pw = Math.min(226, Math.max(124, Math.ceil(s.measureText(b.text).width) + 34));
      s.fillStyle = "rgba(8,14,26,0.70)"; s.beginPath(); s.roundRect(120 - pw / 2, 14, pw, 58, 6); s.fill();
      s.strokeStyle = rgba(color, 0.28); s.lineWidth = 1.3; s.stroke();
      s.fillStyle = rgba(color, 0.44); s.fillText(b.text, 120, 45);
    }
    const lit = Array.from({ length: 1400 }, () => { const v = r(); return v < 0.09 ? 1 : v < 0.19 ? 2 : v < 0.24 ? 3 : 0; });
    return {
      ...b, color, roof, sign, lit, theme: t, focalSign: focal,
      colsX: Math.max(2, Math.floor(b.w / 62)), colsY: Math.max(2, Math.floor(b.d / 62)),
      rows: Math.max(1, Math.floor((b.h - 96) / 74)), phase: i * 1.7,
    };
  }

  // 地面只画一次：五城区统一暗底单主色材质、简洁车道线与柔光，无箭头/格栅/井盖/高光水洼噪音
  _paintFloor() {
    const [out, f] = canvas(CITY_W, CITY_H), r = rng(3), [nc, n] = canvas(256, 256);
    for (let i = 0; i < 4200; i++) { n.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.045})` : `rgba(0,0,0,${r() * 0.14})`; const s = 1 + r() * 2.2; n.fillRect(r() * 256, r() * 256, s, s); }
    const noise = f.createPattern(nc, "repeat"), ground = new Path2D(), lay = (path, color) => { f.fillStyle = color; f.fill(path); f.fillStyle = noise; f.fill(path); };
    for (const p of PLATES) { const q = new Path2D(); q.rect(p.x, p.y, p.w, p.h); ground.addPath(q); lay(q, zoneTheme(p.zone).floor); }
    const disc = new Path2D(); disc.arc(THRONE.x, THRONE.y, THRONE.r, 0, TAU); ground.addPath(disc); lay(disc, zoneTheme("core").floor);
    f.save(); f.clip(ground);
    for (const b of BUILDINGS) {
      const m = 34, x = b.x - m, y = b.y - m, w = b.w + m * 2, h = b.d + m * 2, path = new Path2D(); path.rect(x, y, w, h); lay(path, zoneTheme(b.zone).walk);
      // 五城区统一人行道：细暗石板接缝 + 哑光路缘（去白框与霓虹框）
      f.strokeStyle = "rgba(6,10,18,0.28)"; f.lineWidth = 1; f.beginPath(); for (let i = x; i <= x + w; i += 48) { f.moveTo(i, y); f.lineTo(i, y + h); } for (let i = y; i <= y + h; i += 48) { f.moveTo(x, i); f.lineTo(x + w, i); } f.stroke();
      f.strokeStyle = "rgba(52,64,82,0.40)"; f.lineWidth = 1.2; f.strokeRect(x, y, w, h);
      f.strokeStyle = "rgba(4,7,14,0.65)"; f.lineWidth = 2.4; f.strokeRect(x - 2, y - 2, w + 4, h + 4);
    }
    // 全城克制细虚车道线与哑光斑马线（绝不穿过王座圆台）
    f.save();
    f.setLineDash([42, 30]); f.lineWidth = 3; f.strokeStyle = "rgba(155,180,210,0.20)";
    f.beginPath();
    for (const s of STREETS) {
      if (s[1] === 585 && s[3] === 585) {
        f.moveTo(s[0], 585); f.lineTo(THRONE.x - THRONE.r - 12, 585);
        f.moveTo(THRONE.x + THRONE.r + 12, 585); f.lineTo(s[2], 585);
      } else {
        f.moveTo(s[0], s[1]); f.lineTo(s[2], s[3]);
      }
    }
    f.stroke();
    f.setLineDash([]);
    f.restore();
    for (const [x, y] of CROSSINGS) {
      f.fillStyle = zoneTheme(zoneAt(x, y)).floor; f.fillRect(x - 82, y - 82, 164, 164);
      f.fillStyle = "rgba(130,155,188,0.14)";
      for (let i = -3; i <= 3; i++) for (const s of [-112, 72]) { f.fillRect(x + s, y + i * 21 - 5, 40, 11); f.fillRect(x + i * 21 - 5, y + s, 11, 40); }
    }
    // 王座地刻细纹：暗金与暗紫建筑镶边，绝不刺眼
    for (const [radius, color, w] of [[THRONE.r - 20, "#c89e48", 3], [THRONE.r - 60, "#7b5cc2", 1.5], [170, "#5c7a9c", 1.4], [70, "#c89e48", 2.4]]) { f.strokeStyle = rgba(color, 0.34); f.lineWidth = w; f.beginPath(); f.arc(THRONE.x, THRONE.y, radius, 0, TAU); f.stroke(); }
    f.shadowColor = "rgba(0,0,0,0.9)"; f.shadowBlur = 46; f.fillStyle = "#000"; for (const b of BUILDINGS) f.fillRect(b.x + 3, b.y + 3, b.w - 6, b.d - 6); f.shadowBlur = 0;
    // 楼变淡时会看见它脚下这块地：照旁边人行道的颜色铺、只暗一点，不能是一个黑洞
    f.globalAlpha = 0.74; for (const b of BUILDINGS) { f.fillStyle = zoneTheme(b.zone).walk; f.fillRect(b.x, b.y, b.w, b.d); } f.globalAlpha = 1;
    f.globalCompositeOperation = "multiply"; f.fillStyle = "#6c78a6"; f.fillRect(0, 0, CITY_W, CITY_H);
    const softWash = (x, y, color, radius, a) => { f.globalCompositeOperation = "lighter"; f.globalAlpha = a; f.drawImage(glow(color), x - radius, y - radius, radius * 2, radius * 2); };
    // 招牌与路灯正下方的局部湿润反光：只照亮周围一小圈地面，营造雨夜霓虹湿街层次
    const wetSheen = (x, y, color, rx, ry, a) => {
      f.save();
      f.globalCompositeOperation = "source-over";
      f.fillStyle = "rgba(5,10,22,0.28)";
      f.beginPath(); f.ellipse(x, y + 6, rx * 0.92, ry * 0.65, 0, 0, TAU); f.fill();
      f.clip();
      f.globalCompositeOperation = "lighter";
      f.globalAlpha = a;
      f.drawImage(glow(color), x - rx, y - ry * 0.8, rx * 2, ry * 2.1);
      // 细雨路面拉丝倒影纹
      f.strokeStyle = rgba(color, a * 1.15); f.lineWidth = 1.6;
      for (let k = -2; k <= 2; k++) {
        const sy = y + k * 7 + 4, sw = rx * (0.68 - Math.abs(k) * 0.14);
        f.beginPath(); f.moveTo(x - sw, sy); f.lineTo(x + sw, sy); f.stroke();
      }
      f.restore();
    };
    for (const l of this.lamps) {
      softWash(l.x, l.y, l.color, 84, 0.14);
      wetSheen(l.x, l.y + 8, l.color, 44, 18, 0.18);
    }
    for (const s of this.signs) {
      softWash(s.x, s.y, s.c, s.r, 0.17);
      wetSheen(s.x, s.y + 16, s.c, 68, 24, 0.22);
    }
    softWash(THRONE.x, THRONE.y, "#56349a", 280, 0.07);
    f.globalAlpha = 1; f.globalCompositeOperation = "source-over";
    // 熔炉区地沟：深铸铁槽边 + 暗橙熔岩流 + 克制火脉（去掉刺眼白芯与大面积爆光）
    for (const [x, y, w, h] of LAVA) {
      const up = w < h;
      f.fillStyle = "#120a0a"; f.fillRect(x - 2, y - 2, w + 4, h + 4);
      f.fillStyle = "#96300e"; f.fillRect(x, y, w, h);
      f.fillStyle = "#cf6424"; f.fillRect(x + (up ? 3 : 0), y + (up ? 0 : 3), up ? 3 : w, up ? h : 3);
      f.globalCompositeOperation = "lighter"; f.globalAlpha = 0.07;
      for (let k = 0; k < Math.max(w, h); k += 76) f.drawImage(glow("#b53c14"), x + (up ? w / 2 : k) - 56, y + (up ? k : h / 2) - 56, 112, 112);
      f.globalAlpha = 1; f.globalCompositeOperation = "source-over";
    }
    this._paintZoneDetails(f, r);
    f.restore();
    f.lineWidth = 4; f.setLineDash([20, 22]); f.strokeStyle = "rgba(186,154,84,0.34)";
    for (const p of PLATES.filter(p => p.bridge)) {
      f.beginPath();
      if (p.bridge === "x") {
        for (const y of [p.y + 4, p.y + p.h - 4]) {
          if (p.zone === "core") {
            f.moveTo(p.x, y); f.lineTo(THRONE.x - THRONE.r - 4, y);
            f.moveTo(THRONE.x + THRONE.r + 4, y); f.lineTo(p.x + p.w, y);
          } else {
            f.moveTo(p.x, y); f.lineTo(p.x + p.w, y);
          }
        }
      } else {
        for (const x of [p.x + 4, p.x + p.w - 4]) { f.moveTo(x, p.y); f.lineTo(x, p.y + p.h); }
      }
      f.stroke();
    }
    return out;
  }

  // 五城区各自的低调地面肌理（全烘焙在静态底图，V <= 27%，不杂乱、不抢角色）
  _paintZoneDetails(f, r) {
    const inside = (p, m = 56) => { const x = p.x + m + r() * (p.w - m * 2), y = p.y + m + r() * (p.h - m * 2); return x > 0 && y > 0 && x < CITY_W && y < CITY_H && onPlate(x, y, 28) && !BUILDINGS.some(b => inRect(b, b.d, x, y, 16)) ? [x, y] : null; };
    for (const p of PLATES) {
      f.save();
      // 通用极简结构接缝
      f.strokeStyle = "rgba(6,10,18,0.24)"; f.lineWidth = 1.0;
      for (let x = p.x + 120; x < p.x + p.w - 20; x += 180) { f.beginPath(); f.moveTo(x, p.y + 20); f.lineTo(x, p.y + p.h - 20); f.stroke(); }
      for (let y = p.y + 120; y < p.y + p.h - 20; y += 160) { f.beginPath(); f.moveTo(p.x + 20, y); f.lineTo(p.x + p.w - 20, y); f.stroke(); }
      if (p.zone === "harbor" || p.zone === "market") {
        // 雨港与集市：路面保持干净暗色负空间，湿润反光已精准烘焙在招牌与路灯正下方
      } else if (p.zone === "forge") {
        // 熔炉：极克制暗热裂纹（去掉满地黄黑斜纹和发光铁栅）
        for (let i = 0; i < 9; i++) {
          const pt = inside(p, 70); if (!pt) continue;
          f.strokeStyle = "rgba(186,78,32,0.20)"; f.lineWidth = 1.2;
          f.beginPath(); let a = r() * TAU, px = pt[0], py = pt[1]; f.moveTo(px, py);
          for (let k = 0; k < 3; k++) { a += (r() - 0.5) * 1.1; px += Math.cos(a) * (10 + r() * 12); py += Math.sin(a) * (10 + r() * 12); f.lineTo(px, py); }
          f.stroke();
        }
      } else if (p.zone === "ice") {
        // 冰封水厂：克制暗霜片与细冰裂纹（去掉刺眼白斑与圆环）
        for (let i = 0; i < 8; i++) {
          const pt = inside(p, 70); if (!pt) continue;
          f.fillStyle = "rgba(92,148,188,0.11)";
          f.beginPath(); f.ellipse(pt[0], pt[1], 32 + r() * 40, 12 + r() * 16, 0, 0, TAU); f.fill();
        }
        for (let i = 0; i < 10; i++) {
          const pt = inside(p, 70); if (!pt) continue;
          f.strokeStyle = "rgba(150,206,236,0.18)"; f.lineWidth = 1.1;
          f.beginPath(); let a = r() * TAU, px = pt[0], py = pt[1]; f.moveTo(px, py);
          for (let k = 0; k < 3; k++) { a += (r() - 0.5) * 1.2; px += Math.cos(a) * (12 + r() * 14); py += Math.sin(a) * (12 + r() * 14); f.lineTo(px, py); }
          f.stroke();
        }
      } else if (p.zone === "core") {
        // 中枢：低调王座外圈星盘刻度
        for (let i = 0; i < 32; i++) {
          const a = i / 32 * TAU;
          f.strokeStyle = rgba(i % 4 === 0 ? "#c89e48" : "#7c5acc", 0.30); f.lineWidth = i % 4 === 0 ? 2.2 : 1.1;
          f.beginPath(); f.moveTo(THRONE.x + Math.cos(a) * (THRONE.r - 36), THRONE.y + Math.sin(a) * (THRONE.r - 36));
          f.lineTo(THRONE.x + Math.cos(a) * (THRONE.r - (i % 4 === 0 ? 14 : 24)), THRONE.y + Math.sin(a) * (THRONE.r - (i % 4 === 0 ? 14 : 24)));
          f.stroke();
        }
      }
      f.restore();
    }
  }

  _paintDeep(seed) {
    // 参照《苍翼：混沌效应》第一关深渊远景：层次分明的深色建筑群剪影（落点 V=14%–20%，有色有层而非死黑）+ 稀疏霓虹微窗
    const [c, g] = canvas(900, 900), r = rng(seed);
    const wrap = (x, y, w, h, fn) => { for (const ox of [-900, 0, 900]) for (const oy of [-900, 0, 900]) if (x + ox < 900 + w && x + ox + w > -w && y + oy < 900 + h && y + oy + h > -h) fn(x + ox, y + oy); };
    const blocks = [];
    for (let i = 0; i < 50; i++) {
      const w = 52 + r() * 124, h = 52 + r() * 124, x = r() * 900, y = r() * 900, tall = r() < 0.28, hh = tall ? h * 1.55 : h;
      blocks.push({ x, y, w, h: hh, tall, seed: i });
    }
    blocks.sort((a, b) => a.h - b.h);
    for (const b of blocks) {
      const floorH = 14 + r() * 6;
      wrap(b.x, b.y, b.w, b.h, (x, y) => {
        g.globalAlpha = 1;
        const grad = g.createLinearGradient(x, y, x + b.w, y + b.h);
        grad.addColorStop(0, `rgb(${12 + r() * 8},${20 + r() * 9},${34 + r() * 14})`);
        grad.addColorStop(1, `rgb(${7 + r() * 5},${12 + r() * 6},${22 + r() * 10})`);
        g.fillStyle = grad; g.beginPath(); g.roundRect(x, y, b.w, b.h, 3); g.fill();
        g.strokeStyle = "rgba(56,96,142,0.22)"; g.lineWidth = 1.0; g.stroke();
        const cols = Math.max(2, Math.floor(b.w / 18)), rows = Math.max(2, Math.floor(b.h / floorH));
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          const lit = r();
          if (lit < 0.82) continue;
          g.globalAlpha = 0.14 + r() * 0.18;
          g.fillStyle = lit > 0.97 ? "#c45288" : lit > 0.91 ? "#4ca8c8" : "#28587a";
          g.fillRect(x + 6 + i * ((b.w - 12) / cols), y + 8 + j * floorH, 4, 2.8);
        }
        g.globalAlpha = 1;
        if (b.tall) {
          g.strokeStyle = "rgba(58,98,142,0.22)"; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x + b.w * 0.5, y); g.lineTo(x + b.w * 0.5, y - 16); g.stroke();
        }
      });
    }
    return c;
  }

  // 深渊用半分辨率画：叠加本区主色薄雾（14%–20% V）与淡淡楼影，绝不死黑发空
  _drawAbyss(time) {
    const c = this.cam, g = this.abyssCtx;
    const w = Math.ceil(c.vw / 128) * 64, h = Math.ceil(c.vh / 128) * 64;
    if (this.abyss.width !== w) this.abyss.width = w;
    if (this.abyss.height !== h) this.abyss.height = h;
    const z = zoneAt(c.x, c.y) || (c.x < 1650 && c.y > 1100 ? "harbor" : c.x >= 1650 && c.y > 1100 ? "market" : c.x > 2150 ? "forge" : c.x < 1350 ? "ice" : "core");
    const zt = zoneTheme(z);
    g.setTransform(w / c.vw, 0, 0, h / c.vh, w * (0.5 - c.x / c.vw), h * (0.5 - c.y / c.vh));
    const q = g.createRadialGradient(c.x, c.y, 60, c.x, c.y, c.vw * 0.68);
    q.addColorStop(0, zt.sky[0]); q.addColorStop(0.55, zt.sky[1]); q.addColorStop(1, zt.sky[2]);
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.fillStyle = q; g.fillRect(c.x - c.vw / 2, c.y - c.vh / 2, c.vw, c.vh);
    // 深渊裂隙能量雾带（克制暗沉，确保深渊明度始终 14%–19% V 低于 20%–25% V 可走街面）
    g.globalCompositeOperation = "lighter"; g.lineJoin = "round"; const line = this.rift.map(([x, y]) => this.point(x, y, -1300));
    for (const [width, color, a] of [[58, zt.wash, 0.11], [16, zt.neon[0], 0.08], [2.5, zt.neon[0], 0.11]]) { g.strokeStyle = rgba(color, a * (0.88 + 0.12 * Math.sin(time * 2))); g.lineWidth = width; g.beginPath(); g.moveTo(line[0][0], line[0][1]); for (let i = 1; i < line.length - 1; i++) g.quadraticCurveTo(line[i][0], line[i][1], (line[i][0] + line[i + 1][0]) / 2, (line[i][1] + line[i + 1][1]) / 2); g.stroke(); }
    g.globalCompositeOperation = "source-over";
    this.deep.forEach((tile, i) => {
      const s = EYE / (EYE + (i ? 380 : 820)); g.save(); g.translate(c.x, c.y); g.scale(s, s); g.translate(-c.x, -c.y); g.globalAlpha = i ? 0.72 : 0.85; g.beginPath(); for (let k = 0; k < 9; k++) g.rect(-500 + k * 560, -600, i ? 220 : 340, 4000); g.clip(); g.fillStyle = g.createPattern(tile, "repeat"); g.fillRect(c.x - c.vw / s, c.y - c.vh / s, c.vw * 2 / s, c.vh * 2 / s); g.restore();
      g.fillStyle = i ? zt.mist : "rgba(10,18,36,0.34)"; g.fillRect(c.x - c.vw / 2, c.y - c.vh / 2, c.vw, c.vh);
    });
    // 桥下深渊穿梭快车：保留深层动势，大幅压暗车灯与车窗亮度，绝不爆白抢屏
    for (const [y, v, color] of [[1130, 520, "#6c5d46"], [1215, -430, "#45748c"]]) for (let k = 0; k < 7; k++) { const span = CITY_W + 1600, x = ((time * v + k * 172) % span + span) % span - 800, a = this.point(x, y, -230), b = this.point(x + 160, y + 46, -230); g.fillStyle = "#0e1628"; g.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); g.fillStyle = color; for (let j = 0; j < 7; j++) g.fillRect(a[0] + 8 + j * 18, a[1] + 14, 10, 7); }
    for (const [tx, v, winCol, headCol] of [[1640, -540, "#6e5f4a", "#4a8cb0"], [1795, 480, "#3f748f", "#3888b0"]]) {
      for (const rx of [tx + 8, tx + 40]) {
        const r0 = this.point(rx, 1180, -248), r1 = this.point(rx, 2450, -248);
        g.strokeStyle = rgba(winCol, 0.22); g.lineWidth = 2; g.beginPath(); g.moveTo(r0[0], r0[1]); g.lineTo(r1[0], r1[1]); g.stroke();
      }
      g.strokeStyle = "rgba(80,115,155,0.14)"; g.lineWidth = 1.5;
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
        g.fillStyle = "#10182b"; g.fillRect(a[0], a[1], w, h);
        g.strokeStyle = rgba(winCol, 0.30); g.lineWidth = 1.2; g.strokeRect(a[0], a[1], w, h);
        g.fillStyle = winCol;
        for (let j = 0; j < 6; j++) { g.fillRect(a[0] + 6, a[1] + 12 + j * 22, 7, 10); g.fillRect(b[0] - 13, a[1] + 12 + j * 22, 7, 10); }
        if (k === 0) {
          g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.16;
          const hy = v > 0 ? b[1] + 10 : a[1] - 10;
          g.drawImage(glow(headCol), (a[0] + b[0]) / 2 - 36, hy - 36, 72, 72);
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
    if (!this.sees(o.x + o.w / 2, o.y + o.d / 2, 180)) return;
    // 全城道具统一斜俯视（同时可见南立面与顶面，暗钢低饱和，无亮边、无地面亮框）
    const padTop = o.kind === "tank" ? 42 : o.kind === "stall" ? 26 : 18;
    ctx.fillStyle = "rgba(3,6,14,0.68)";
    ctx.beginPath();
    if (o.kind === "tank") ctx.ellipse(o.x + o.w / 2, o.y + o.d * 0.62, o.w * 0.54, o.d * 0.48, 0, 0, TAU);
    else ctx.roundRect(o.x - 4, o.y + 4, o.w + 8, o.d + 6, o.kind === "car" ? 12 : 4);
    ctx.fill();
    ctx.save(); ctx.translate(o.x, o.y);
    surface(ctx, o, -6, -padTop, o.w + 12, o.d + padTop + 10, pen => { this._paintProp(pen, o, o.w, o.d); if (o.dents) paintDents(pen, o, o.w, o.d); });
    ctx.restore();
  }

  _paintProp(ctx, o, w, h) {
    if (o.kind === "tank") {
      // 斜俯视 3D 圆柱冷库罐（70×58 占地，总视高 ~84：暗钢圆柱立面 + 铆接加固环 + 拱顶椭盖）
      const cx = w / 2, rx = w * 0.48, ry = h * 0.34, yBot = h * 0.64, yTop = -24;
      // 圆柱侧面立面
      const cylGrad = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
      cylGrad.addColorStop(0, "#101b2a"); cylGrad.addColorStop(0.32, "#22344b"); cylGrad.addColorStop(0.75, "#152336"); cylGrad.addColorStop(1, "#0b1320");
      ctx.fillStyle = cylGrad; ctx.strokeStyle = "#060b14"; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - rx, yTop); ctx.lineTo(cx - rx, yBot);
      ctx.ellipse(cx, yBot, rx, ry, 0, Math.PI, 0, true);
      ctx.lineTo(cx + rx, yTop); ctx.closePath(); ctx.fill(); ctx.stroke();
      // 横向铆接加固钢箍与低温液位竖窗
      for (const bandY of [yTop + 16, (yTop + yBot) * 0.52, yBot - 10]) {
        ctx.strokeStyle = "#060b14"; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.ellipse(cx, bandY, rx + 0.5, ry * 0.85, 0, 0.1, Math.PI - 0.1); ctx.stroke();
        ctx.strokeStyle = "#2f4764"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(cx, bandY - 1, rx, ry * 0.85, 0, 0.15, Math.PI - 0.15); ctx.stroke();
      }
      ctx.fillStyle = "#0a1522"; ctx.fillRect(cx - 4, yTop + 18, 8, yBot - yTop - 28);
      ctx.fillStyle = "rgba(110,198,236,0.58)"; ctx.fillRect(cx - 2, yTop + 26, 4, yBot - yTop - 40);
      // 拱形顶盖面（V <= 26%）
      ctx.fillStyle = "#24374e"; ctx.strokeStyle = "#060b14"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(cx, yTop, rx, ry, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(126,184,218,0.28)"; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(cx, yTop, rx - 3, ry - 2, 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      // 顶阀盖与螺栓筋
      ctx.fillStyle = "#142030"; ctx.strokeStyle = "#060b14"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(cx, yTop - 3, rx * 0.42, ry * 0.42, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(127,220,255,0.55)"; ctx.beginPath(); ctx.ellipse(cx, yTop - 3, 4.5, 3, 0, 0, TAU); ctx.fill();
    }
    else if (o.kind === "stall") {
      // 斜俯视暗绯赛博夜市亭（76×36 占地，顶棚紧贴 -11 不压北侧居民脚底：深木格栅柜台 + 暗绯暖帘 + 斜瓦顶棚）
      const yCounter = h * 0.42, yRoofTop = -11, yRoofBot = h * 0.34;
      ctx.fillStyle = "#191220"; ctx.strokeStyle = "#060a14"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(2, yCounter, w - 4, h - yCounter, [0, 0, 3, 3]); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(56,42,68,0.55)"; ctx.lineWidth = 1.1;
      for (let x = 10; x < w - 8; x += 11) { ctx.beginPath(); ctx.moveTo(x, yCounter + 2); ctx.lineTo(x, h - 2); ctx.stroke(); }
      ctx.fillStyle = "#2d2034"; ctx.fillRect(1, yCounter - 2, w - 2, 5);
      ctx.fillStyle = "#120d18"; ctx.fillRect(3, yRoofBot, 4, h - yRoofBot); ctx.fillRect(w - 7, yRoofBot, 4, h - yRoofBot);
      const clothW = (w - 14) / 4;
      for (let i = 0; i < 4; i++) {
        const cx = 7 + i * clothW;
        ctx.fillStyle = i % 2 ? o.color : "#3a1e34";
        ctx.fillRect(cx + 1, yRoofBot - 1, clothW - 2, 9);
        ctx.strokeStyle = "#060a14"; ctx.lineWidth = 1.0; ctx.strokeRect(cx + 1, yRoofBot - 1, clothW - 2, 9);
      }
      const roofGrad = ctx.createLinearGradient(0, yRoofTop, 0, yRoofBot);
      roofGrad.addColorStop(0, "#2c1e34"); roofGrad.addColorStop(1, "#1c1324");
      ctx.fillStyle = roofGrad; ctx.strokeStyle = "#060a14"; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(3, yRoofTop); ctx.lineTo(w - 3, yRoofTop);
      ctx.lineTo(w + 1, yRoofBot); ctx.lineTo(-1, yRoofBot);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(6,8,16,0.58)"; ctx.lineWidth = 1.1;
      for (let i = 1; i < 6; i++) { const rx = (w * i) / 6; ctx.beginPath(); ctx.moveTo(rx, yRoofTop + 1); ctx.lineTo(rx, yRoofBot - 1); ctx.stroke(); }
      ctx.fillStyle = o.color; ctx.fillRect(0, yRoofBot - 3, w, 3);
      ctx.fillStyle = "rgba(232,174,116,0.72)";
      ctx.beginPath(); ctx.arc(14, yRoofBot + 3, 2.0, 0, TAU); ctx.arc(w - 14, yRoofBot + 3, 2.0, 0, TAU); ctx.fill();
    }
    else if (o.kind === "car") {
      // 斜俯视暗钢赛博工业轿车（长 174×宽 80）：分层阶梯车身（机盖→斜挡风→高车顶→侧车门→嵌式轮拱）
      const yBelt = h * 0.48, yBot = h - 5;
      ctx.fillStyle = "#131c2b"; ctx.strokeStyle = "#060a14"; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(4, yBelt); ctx.lineTo(w - 4, yBelt);
      ctx.lineTo(w - 2, yBot - 6); ctx.quadraticCurveTo(w - 2, yBot, w - 10, yBot);
      ctx.lineTo(10, yBot); ctx.quadraticCurveTo(2, yBot, 2, yBot - 6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#0c1320"; ctx.fillRect(28, yBot - 7, w - 56, 6);
      ctx.strokeStyle = "rgba(62,86,116,0.55)"; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(8, yBelt + 3); ctx.lineTo(w - 10, yBelt + 3); ctx.stroke();
      for (const wx of [w * 0.21, w * 0.77]) {
        ctx.fillStyle = "#050810";
        ctx.beginPath(); ctx.arc(wx, yBot - 2, 14, Math.PI, 0); ctx.lineTo(wx + 14, yBot + 2); ctx.lineTo(wx - 14, yBot + 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#090e18"; ctx.beginPath(); ctx.ellipse(wx, yBot - 1, 11.5, 8.5, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = "#223146"; ctx.beginPath(); ctx.ellipse(wx, yBot - 1, 5.2, 3.8, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = "#334763"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(wx, yBot - 2, 14.5, Math.PI * 1.05, -0.05); ctx.stroke();
      }
      ctx.fillStyle = "#08101c"; ctx.strokeStyle = "#23344a"; ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(w * 0.20, yBelt + 2); ctx.lineTo(w * 0.28, yBelt - 12);
      ctx.lineTo(w * 0.62, yBelt - 12); ctx.lineTo(w * 0.72, yBelt + 2);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#19263a"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(w * 0.46, yBelt - 12); ctx.lineTo(w * 0.46, yBot - 8); ctx.stroke();
      ctx.fillStyle = o.color; ctx.strokeStyle = "#070c16"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(3, 2, w - 6, yBelt - 1, [8, 12, 3, 3]); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(70,98,132,0.45)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(w * 0.72, 9); ctx.lineTo(w - 14, 11); ctx.moveTo(w * 0.72, yBelt - 9); ctx.lineTo(w - 14, yBelt - 11); ctx.stroke();
      ctx.fillStyle = "#0a1420"; ctx.strokeStyle = "#223044"; ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(w * 0.17, 5); ctx.lineTo(w * 0.69, 5);
      ctx.lineTo(w * 0.76, yBelt - 3); ctx.lineTo(w * 0.14, yBelt - 3);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // 车顶随车身色过渡（低斜流线乘员舱，不再突兀跳出冷蓝方盖）
      ctx.fillStyle = o.color; ctx.strokeStyle = "#080e18"; ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(w * 0.28, -1); ctx.lineTo(w * 0.57, -1);
      ctx.lineTo(w * 0.62, yBelt - 9); ctx.lineTo(w * 0.24, yBelt - 9);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.08)"; ctx.fill();
      ctx.strokeStyle = "rgba(180,200,224,0.22)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(w * 0.30, 0.5); ctx.lineTo(w * 0.55, 0.5); ctx.stroke();
      ctx.fillStyle = "rgba(96,175,220,0.22)";
      ctx.beginPath(); ctx.moveTo(w * 0.62, 1); ctx.lineTo(w * 0.67, 1); ctx.lineTo(w * 0.72, yBelt - 6); ctx.lineTo(w * 0.66, yBelt - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(180,232,255,0.62)"; ctx.fillRect(w - 6, 7, 4, 8); ctx.fillRect(w - 6, yBelt - 12, 4, 8);
      ctx.fillStyle = "rgba(185,48,68,0.72)"; ctx.fillRect(2, 7, 3.5, 9); ctx.fillRect(2, yBelt - 13, 3.5, 9);
    }
    else {
      // 斜俯视旧化工业货箱（低饱和暖灰褐 V<=27%，正面暗立面+微亮顶盖+金属包角，清晰可读不发光）
      const split = Math.round(h * 0.54);
      ctx.fillStyle = "#222630"; ctx.strokeStyle = "#070b14"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(0, split - 2, w, h - split + 2, [0, 0, 3, 3]); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(8,12,20,0.72)"; ctx.lineWidth = 1.1;
      for (let x = 7; x < w - 4; x += 7) { ctx.beginPath(); ctx.moveTo(x, split); ctx.lineTo(x, h - 2); ctx.stroke(); }
      ctx.fillStyle = "#453b31"; ctx.fillRect(5, split + 4, w - 10, 4);
      ctx.fillStyle = "#363b45"; ctx.strokeStyle = "#070b14"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(0, -8, w, split + 7, [3, 3, 1, 1]); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(92,102,118,0.55)"; ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(2, -6.5); ctx.lineTo(w - 2, -6.5); ctx.moveTo(2, -6.5); ctx.lineTo(2, split - 3); ctx.stroke();
      ctx.fillStyle = "#181e28";
      for (const [cx, cy] of [[1, -7], [w - 6, -7], [1, split - 6], [w - 6, split - 6]]) ctx.fillRect(cx, cy, 5, 4.5);
      ctx.strokeStyle = "rgba(8,12,20,0.52)"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(5, -4); ctx.lineTo(w - 5, split - 4); ctx.stroke();
    }
  }

  _drawBuilding(ctx, b, time) {
    const pRoof = this.point(b.x, b.y, b.h), rw = b.w * pRoof[2], rh = b.d * pRoof[2], ghost = (b.alpha ?? 1) < 0.99;
    if (ghost) { ctx.save(); ctx.globalAlpha *= b.alpha; }
    const c = this.cam, x2 = b.x + b.w, y2 = b.y + b.d, faces = [];
    if (c.y < b.y) faces.push([b.x, b.y, x2, b.y, 0.55, b.colsX, 0]); if (c.x < b.x) faces.push([b.x, b.y, b.x, y2, 0.8, b.colsY, 300]); if (c.x > x2) faces.push([x2, b.y, x2, y2, 0.8, b.colsY, 600]); if (c.y > y2) faces.push([b.x, y2, x2, y2, 1, b.colsX, 900]);
    const wTint = b.theme.win || ["", "#326486", "#254d6e", "#5e4e3b"];
    const wBase = b.theme.winBase || "rgba(42,88,118,";
    for (const [ax, ay, bx, by, shade, n, offset] of faces) {
      const low1 = this.point(ax, ay, b.base || 0), low2 = this.point(bx, by, b.base || 0), top1 = this.point(ax, ay, b.h), top2 = this.point(bx, by, b.h), q = ctx.createLinearGradient((ax + bx) / 2, (ay + by) / 2, (top1[0] + top2[0]) / 2, (top1[1] + top2[1]) / 2); q.addColorStop(0, b.theme.wall[0]); q.addColorStop(1, b.theme.wall[1]);
      ctx.fillStyle = q; ctx.beginPath(); ctx.moveTo(low1[0], low1[1]); ctx.lineTo(low2[0], low2[1]); ctx.lineTo(top2[0], top2[1]); ctx.lineTo(top1[0], top1[1]); ctx.fill(); if (shade < 1) { ctx.fillStyle = `rgba(0,0,8,${(1 - shade) * 0.55})`; ctx.fill(); }
      const panes = windows(b, offset, n);
      ctx.save();
      ctx.transform(bx - ax, by - ay, ax - c.x, ay - c.y, ax, ay);
      // 统一建筑立面窗：深暗窗洞 + 分区单色克制微弱室内光，杜绝黄窗格子与刺眼霓虹边
      ctx.fillStyle = `rgba(7,11,20,${(0.76 * shade).toFixed(2)})`; ctx.fill(panes[0]);
      ctx.fillStyle = `${wBase}${(0.30 * shade).toFixed(2)})`; ctx.fill(panes[1]);
      for (let k = 1; k <= 3; k++) {
        ctx.fillStyle = rgba(wTint[k], (k === 1 ? 0.44 : 0.34) * (0.55 + shade * 0.45));
        ctx.fill(panes[1 + k]);
      }
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = "rgba(6,10,18,0.52)"; ctx.lineWidth = 1.0;
      ctx.beginPath();
      for (let j = 1; j <= b.rows; j++) { const z = 88 + j * 74; if (z < b.h - 10) { const A = this.point(ax, ay, z), B = this.point(bx, by, z); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); } }
      ctx.stroke();
      const cLow = this.point(ax, ay, b.base || 0), cTop = this.point(ax, ay, b.h), dLow = this.point(bx, by, b.base || 0), dTop = this.point(bx, by, b.h);
      ctx.strokeStyle = "rgba(56,78,108,0.38)"; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(cLow[0], cLow[1]); ctx.lineTo(cTop[0], cTop[1]); ctx.moveTo(dLow[0], dLow[1]); ctx.lineTo(dTop[0], dTop[1]); ctx.moveTo(cTop[0], cTop[1]); ctx.lineTo(dTop[0], dTop[1]); ctx.stroke();
      // 重点招牌建筑的南立面一楼门檐加一条克制霓虹灯带（点出霓虹赛博城味道，楼顶仍保持暗色无亮边）
      if (b.focalSign && offset === 900) {
        const eL = this.point(ax + (bx - ax) * 0.14, ay, 84), eR = this.point(ax + (bx - ax) * 0.86, by, 84);
        ctx.strokeStyle = rgba(b.color, 0.78); ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(eL[0], eL[1]); ctx.lineTo(eR[0], eR[1]); ctx.stroke();
      }
      ctx.restore();
    }
    const p = pRoof, w = rw, h = rh;
    const sw = Math.min(w * 0.52, 134), sh = sw * (86 / 240);
    ctx.drawImage(b.roof, p[0], p[1], w, h);
    if (b.text && b.zone) {
      const flicker = b.focalSign ? 0.95 : 0.72;
      ctx.save(); ctx.globalAlpha *= flicker; ctx.drawImage(b.sign, p[0] + (w - sw) / 2, p[1] + h - sh - 10, sw, sh); ctx.restore();
    }
    if (ghost) ctx.restore();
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

  // 雪片：近的是克制小六角，远的只是一个淡蓝冷点（绝不和前景招式抢白）
  _drawFlake(ctx, p, d, time) {
    const near = d.y > 0.72, r = (near ? 2.6 : 1.3) * p[2] * (0.75 + d.x * 0.5);
    ctx.fillStyle = ctx.strokeStyle = near ? "rgba(186,218,242,0.44)" : "rgba(164,202,232,0.30)";
    if (!near) { ctx.fillRect(p[0] - r / 2, p[1] - r / 2, r, r); return; }
    ctx.lineWidth = 1.0; ctx.beginPath();
    for (let i = 0; i < 3; i++) { const a = time * 0.6 + d.x * 9 + i * TAU / 6, dx = Math.cos(a) * r, dy = Math.sin(a) * r; ctx.moveTo(p[0] - dx, p[1] - dy); ctx.lineTo(p[0] + dx, p[1] + dy); }
    ctx.stroke();
  }

  _drawLamp(ctx, l) {
    if (!this.sees(l.x, l.y, 120)) return;
    if (l.broken) return drawBrokenLamp(ctx, l, performance.now() / 1000);
    // 全城与城外统一斜俯视矮灯柱（总高 <= 42 <= 45）；有机/古风/木质城外图使用暗木铁艺挂灯柱，现代图用暗钢工业灯柱
    const bx = l.x, by = l.y;
    const tx = bx + (bx - this.cam.x) * 0.014, ty = by - 34;
    ctx.save();
    ctx.fillStyle = "rgba(3,6,14,0.56)"; ctx.beginPath(); ctx.ellipse(bx, by + 2, 10, 4.5, 0, 0, TAU); ctx.fill();
    if (l.style === "post") {
      ctx.fillStyle = "#1d1614"; ctx.strokeStyle = "#060810"; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.roundRect(bx - 5, by - 4, 10, 6.5, 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#060810"; ctx.lineWidth = 5.0; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(bx, by - 2); ctx.lineTo(tx, ty + 2); ctx.stroke();
      ctx.strokeStyle = "#3a2b22"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(bx, by - 2); ctx.lineTo(tx, ty + 2); ctx.stroke();
      // 小翘檐与暖灯笼箱
      ctx.fillStyle = "#1d1514"; ctx.strokeStyle = "#060810"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(tx - 8, ty + 2); ctx.lineTo(tx, ty - 4); ctx.lineTo(tx + 8, ty + 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = rgba(l.color || "#d8ab54", 0.72); ctx.strokeStyle = "#060810"; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.roundRect(tx - 4.5, ty + 2, 9, 9.5, 2.5); ctx.fill(); ctx.stroke();
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.12;
      ctx.drawImage(glow(l.color || "#d8ab54"), bx - 48, by - 38, 96, 76);
      ctx.restore();
      return;
    }
    ctx.fillStyle = "#182233"; ctx.strokeStyle = "#060a14"; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.roundRect(bx - 5.5, by - 4, 11, 7, 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#060a14"; ctx.lineWidth = 5.2; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(bx, by - 2); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.strokeStyle = "#2b3b52"; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(bx, by - 2); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.fillStyle = "#202e42"; ctx.strokeStyle = "#060a14"; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.roundRect(tx - 7, ty - 5, 16, 7, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = rgba(l.color || "#38d9f5", 0.72); ctx.fillRect(tx - 4, ty + 1, 10, 2);
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.13;
    ctx.drawImage(glow(l.wash || l.color || "#1b6fa8"), bx - 54, by - 42, 108, 84);
    ctx.restore();
  }

  // 天桥集市沿檐横挂灯笼：贴北侧商铺门檐横排（绝不横跨战斗街道或遮挡摊位/敌人，无大光晕）
  _paintLantern(ctx, col) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(0, 0, 5, 7, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = "rgba(3,5,12,0.82)"; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = "rgba(218,136,158,0.26)";
    ctx.beginPath(); ctx.ellipse(-1, -1, 2.2, 3.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "#1c1220"; ctx.fillRect(-2.2, -9, 4.4, 2.2); ctx.fillRect(-1.8, 7, 3.6, 2.0);
  }

  _drawMarketLanterns(ctx, time) {
    // 只有城里的集市挂灯笼，城外的图不能冒出来；镜头在楼北边时，灯笼在楼的另一面，看不到
    if (!this.isCity || this.cam.y < LANTERN_Y || !this.sees(2400, 1620, 820)) return;
    const strings = [
      [2020, LANTERN_Y, 2280, LANTERN_Y],
      [2385, LANTERN_Y, 2670, LANTERN_Y],
    ];
    const palette = ["#8c2e54", "#6e2444"];
    const visible = [];
    ctx.save();
    ctx.strokeStyle = "rgba(48,30,46,0.58)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let sIdx = 0; sIdx < strings.length; sIdx++) {
      const [x1, y1, x2, y2] = strings[sIdx];
      const a = this.point(x1, y1, 86), b = this.point(x2, y2, 86);
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      for (let k = 1; k <= 3; k++) {
        const u = k / 4;
        const sway = Math.sin(time * 1.8 + sIdx + k) * 2;
        const lx = lerp(x1, x2, u) + sway, ly = lerp(y1, y2, u);
        const lp = this.point(lx, ly, 80 - Math.sin(u * Math.PI) * 8);
        if (!this.sees(lp[0], lp[1], 32)) continue;
        visible.push([lp, palette[(sIdx + k) % palette.length], k]);
      }
    }
    ctx.stroke();
    if (visible.length) {
      ctx.lineWidth = 1.0;
      for (const [lp, col, k] of visible) {
        ctx.save(); ctx.translate(lp[0], lp[1]); ctx.scale(lp[2], lp[2]);
        surface(ctx, "lantern3:" + col, -8, -11, 16, 22, pen => this._paintLantern(pen, col));
        ctx.restore();
        ctx.strokeStyle = rgba(col, 0.45); ctx.beginPath(); ctx.moveTo(lp[0], lp[1] + 9 * lp[2]); ctx.lineTo(lp[0] + Math.sin(time * 2.2 + k) * 1.2, lp[1] + 13 * lp[2]); ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawTraffic(ctx) {
    for (const c of this.cars) {
      // 雨港上空禁止绘制纯顶视迷你飞车（避免穿楼顶及与路边 174×80 真实汽车比例打架）
      if (c.y >= 1220 && c.x <= 1650) continue;
      const p = this.point(c.x, c.y, c.z); if (Math.abs(p[0] - this.cam.x) > this.cam.vw / 2 + 200 || Math.abs(p[1] - this.cam.y) > this.cam.vh / 2 + 80) continue;
      ctx.save(); ctx.translate(p[0], p[1]); ctx.scale(Math.sign(c.v) * p[2], p[2]);
      ctx.globalCompositeOperation = "lighter";
      const q = ctx.createLinearGradient(-130, 0, -22, 0); q.addColorStop(0, "rgba(180,55,75,0)"); q.addColorStop(1, "rgba(180,55,75,0.28)"); ctx.fillStyle = q; ctx.fillRect(-130, -4, 108, 8);
      ctx.globalAlpha = 0.24; ctx.drawImage(glow("#38a8d8"), -10, -34, 86, 68); ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(0,0,0,0.42)"; ctx.beginPath(); ctx.ellipse(0, 14, 30, 7, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#111928"; ctx.strokeStyle = "#060b14"; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.roundRect(-28, -12, 56, 24, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#1c2b40"; ctx.beginPath(); ctx.roundRect(-11, -8, 22, 16, 4); ctx.fill();
      ctx.fillStyle = "rgba(190,235,255,0.65)"; ctx.fillRect(24, -8, 3.5, 5); ctx.fillRect(24, 3, 3.5, 5);
      ctx.fillStyle = "rgba(210,70,88,0.65)"; ctx.fillRect(-28, -8, 3, 4.5); ctx.fillRect(-28, 3.5, 3, 4.5);
      ctx.restore();
    }
  }

  _drawAir(ctx, time) {
    const c = this.cam; ctx.save();
    if (this.air === "fog") {
      // 柔和变换椭圆雾团（在缩放坐标系内画圆，彻底消除 62% 半径处被截断的硬椭圆边线）
      ctx.save();
      for (let i = 0; i < 4; i++) {
        const fx = c.x + (i - 1.5) * c.vw * 0.34 + Math.sin(time * 0.35 + i * 1.7) * c.vw * 0.12;
        const fy = c.y + Math.cos(time * 0.27 + i * 2.1) * c.vh * 0.22;
        const rad = c.vw * (0.34 + i * 0.04);
        ctx.save();
        ctx.translate(fx, fy); ctx.scale(1, 0.62);
        const q = ctx.createRadialGradient(0, 0, rad * 0.1, 0, 0, rad);
        q.addColorStop(0, "rgba(176,204,238,0.07)"); q.addColorStop(0.55, "rgba(148,180,220,0.025)"); q.addColorStop(1, "rgba(148,180,220,0)");
        ctx.fillStyle = q; ctx.beginPath(); ctx.arc(0, 0, rad, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "rgba(198,220,245,0.16)";
      for (const d of this.drops) {
        if (d.x > 0.28) continue;
        const x = c.x + (d.x * 3.4 - 0.5) * c.vw + Math.sin(time * 0.5 + d.y * 30) * 46;
        const y = c.y + (d.y - 0.5) * c.vh * 1.05;
        const p = this.point(x, y, 170 + d.z * 0.42);
        ctx.beginPath(); ctx.arc(p[0], p[1], 1.1 * p[2], 0, TAU); ctx.fill();
      }
      ctx.restore();
    } else if (this.air === "rain") {
      // 克制双层细雨幕（学习《苍翼：混沌效应》第一关，营造氛围而不干扰前景剪影）
      ctx.lineCap = "round";
      for (const [far, lw, alpha, len] of [[true, 0.9, 0.12, 32], [false, 1.35, 0.24, 52]]) {
        ctx.strokeStyle = `rgba(165,205,235,${alpha})`; ctx.lineWidth = lw; ctx.beginPath();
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
        const s = (snow ? 1.8 + d.x * 2.0 : ash ? 1.4 + d.x * 1.8 : 1.4 + d.x * 1.6) * p[2];
        ctx.fillStyle = this.dust ? this.dust : snow ? "rgba(210,234,250,0.55)" : ash ? `rgba(235,${Math.round(150 + d.x * 36)},${Math.round(92 + d.x * 26)},${(0.22 + Math.sin(time * 4 + d.y * 20) * 0.12).toFixed(2)})` : `rgba(230,${Math.round(115 + d.x * 65)},55,${Math.max(0, 0.42 - d.z / 900)})`;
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
