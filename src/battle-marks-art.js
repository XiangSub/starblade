// 战后痕迹的画法：每种痕迹先画好几张小图，之后只贴图。都是暗的墨色凹痕加一条冷灰的边，不发光，不跟人和红色预警抢。
import { mulberry32 } from "./rng.js";

export const VARIANTS = 3;
const SIZE = 256, TAU = Math.PI * 2;
const INK = "rgba(3,5,11,0.92)", EDGE = "rgba(104,126,156,0.36)", DUST = "rgba(86,104,130,0.34)";

const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
const path = (c, points) => { c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); };

// 一道两头尖、中间宽的口子，先画亮边再压墨色
function gash(c, x1, y1, x2, y2, bow, wide) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, d = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / d, ny = (x2 - x1) / d;
  const cut = (shift, w, color) => {
    c.fillStyle = color; c.beginPath(); c.moveTo(x1 + shift, y1 + shift);
    c.quadraticCurveTo(mx + nx * (bow + w) + shift, my + ny * (bow + w) + shift, x2 + shift, y2 + shift);
    c.quadraticCurveTo(mx + nx * (bow - w) + shift, my + ny * (bow - w) + shift, x1 + shift, y1 + shift); c.fill();
  };
  cut(1.6, wide * 1.15, EDGE); cut(0, wide, INK);
}

// 一条越走越细、会拐弯的裂缝
function fissure(c, r, angle, from, to, wide) {
  const steps = 5, left = [], right = []; let a = angle;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps, d = from + (to - from) * k, w = wide * (1 - k) * 0.5; a += i ? (r() - 0.5) * 0.34 : 0;
    const x = Math.cos(a) * d, y = Math.sin(a) * d; left.push([x - Math.sin(a) * w, y + Math.cos(a) * w]); right.unshift([x + Math.sin(a) * w, y - Math.cos(a) * w]);
  }
  c.save(); c.translate(1.5, 1.5); path(c, [...left, ...right]); c.fillStyle = c.strokeStyle = EDGE; c.lineWidth = 0.8; c.fill(); c.stroke(); c.restore();
  path(c, [...left, ...right]); c.fillStyle = c.strokeStyle = INK; c.lineWidth = 0.6; c.fill(); c.stroke();
  return left[3];
}

const chips = (c, r, count, near, far, size, color) => {
  for (let i = 0; i < count; i++) {
    const a = r() * TAU, d = near + r() * (far - near), s = size * (0.5 + r()), t = r() * TAU, x = Math.cos(a) * d, y = Math.sin(a) * d;
    const tri = shift => [0, 2.2, 4].map(k => [x + Math.cos(t + k) * s + shift, y + Math.sin(t + k) * s * (k ? 1 : 0.6) + shift]);
    path(c, tri(1.4)); c.closePath(); c.fillStyle = INK; c.fill(); path(c, tri(0)); c.closePath(); c.fillStyle = color; c.fill();
  }
};

const ART = {
  // 刀路是朝右砍的，口子竖着
  slash(c, r, look) {
    gash(c, -6, -88, -2, 86, -22, 5.2);
    if (look > 0) gash(c, 14, -60, 16, 48, -15, 3);
    if (look > 1) gash(c, -34, 52, 40, -38, 6, 3.2);
    chips(c, r, 6, 24, 70, 3, DUST);
  },
  crack(c, r) {
    const count = 8, spin = r() * TAU;
    for (let i = 0; i < count; i++) {
      const a = spin + i / count * TAU + (r() - 0.5) * 0.3, mid = fissure(c, r, a, 12, 58 + r() * 40, 7.5);
      if (i % 2) { c.save(); c.translate(mid[0], mid[1]); fissure(c, r, a + (r() < 0.5 ? 0.8 : -0.8), 0, 20 + r() * 16, 3.6); c.restore(); }
    }
    // 中间砸塌的一块，边上翘起几片石板
    const rim = Array.from({ length: 11 }, (_, i) => { const a = i / 11 * TAU, d = 17 + r() * 9; return [Math.cos(a) * d, Math.sin(a) * d]; });
    c.save(); c.translate(2, 2); path(c, rim); c.closePath(); c.fillStyle = EDGE; c.fill(); c.restore(); path(c, rim); c.closePath(); c.fillStyle = INK; c.fill();
    chips(c, r, 12, 26, 66, 5.5, DUST);
  },
  scorch(c, r) {
    for (let i = 0; i < 9; i++) {
      const a = r() * TAU, d = r() * 30, x = Math.cos(a) * d, y = Math.sin(a) * d, s = 34 + r() * 30, g = c.createRadialGradient(x, y, 2, x, y, s);
      g.addColorStop(0, "rgba(4,4,6,0.42)"); g.addColorStop(0.6, "rgba(5,5,8,0.24)"); g.addColorStop(1, "rgba(5,5,8,0)"); c.fillStyle = g; c.beginPath(); c.arc(x, y, s, 0, TAU); c.fill();
    }
    for (let i = 0; i < 13; i++) { const a = i / 13 * TAU + r() * 0.3; c.save(); c.globalAlpha = 0.55; c.rotate(a); gash(c, 30, 0, 66 + r() * 28, 0, 0, 2.4); c.restore(); }
    for (let i = 0; i < 8; i++) { const a = r() * TAU, d = r() * 42; c.fillStyle = "rgba(150,74,40,0.5)"; c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d, 1 + r() * 1.4, 0, TAU); c.fill(); }
  },
  glass(c, r) {
    chips(c, r, 26, 4, 62, 5, "rgba(98,132,156,0.62)"); chips(c, r, 14, 30, 92, 3, "rgba(112,146,168,0.5)");
  },
  // 一片薄冰：边缘不齐，里面有细白的裂纹，外圈是湿的。化的时候整片缩小变淡
  frost(c, r) {
    const wet = c.createRadialGradient(0, 0, 30, 0, 0, 98); wet.addColorStop(0, "rgba(5,12,22,0.55)"); wet.addColorStop(0.7, "rgba(5,12,22,0.36)"); wet.addColorStop(1, "rgba(5,12,22,0)");
    c.fillStyle = wet; c.beginPath(); c.arc(0, 0, 98, 0, TAU); c.fill();
    const phase = r() * TAU, rim = d => { c.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU, k = d * (1 + 0.13 * Math.sin(a * 3 + phase) + 0.08 * Math.sin(a * 7 - phase) + 0.05 * Math.sin(a * 13 + phase * 2)); c.lineTo(Math.cos(a) * k, Math.sin(a) * k); } c.closePath(); };
    rim(66); c.fillStyle = "rgba(66,100,128,0.34)"; c.fill(); c.strokeStyle = "rgba(100,132,156,0.3)"; c.lineWidth = 1.4; c.stroke();
    rim(46); c.fillStyle = "rgba(78,112,138,0.18)"; c.fill();
    c.save(); rim(66); c.clip(); c.strokeStyle = "rgba(122,156,178,0.34)"; c.lineWidth = 0.9;
    for (let i = 0; i < 7; i++) {
      let a = r() * TAU, x = Math.cos(a) * r() * 26, y = Math.sin(a) * r() * 26; c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 4; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 16; y += Math.sin(a) * 16; c.lineTo(x, y); }
      c.stroke();
    }
    c.restore();
    for (let i = 0; i < 7; i++) { const a = r() * TAU, d = 74 + r() * 18; c.fillStyle = "rgba(96,136,164,0.34)"; c.beginPath(); c.ellipse(Math.cos(a) * d, Math.sin(a) * d, 2 + r() * 4, 1.6 + r() * 2.4, a, 0, TAU); c.fill(); }
  },
};

// 灯灭了，把地上那圈光也盖暗
ART.dark = c => { const g = c.createRadialGradient(0, 0, 10, 0, 0, 98); g.addColorStop(0, "rgba(2,4,9,0.62)"); g.addColorStop(0.5, "rgba(2,4,9,0.4)"); g.addColorStop(1, "rgba(2,4,9,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 98, 0, TAU); c.fill(); };

const stamps = new Map();
export function stamp(kind, look) {
  const key = kind + look;
  if (!stamps.has(key)) {
    const image = canvas(SIZE, SIZE), c = image.getContext("2d");
    c.translate(SIZE / 2, SIZE / 2); c.scale(SIZE / 200, SIZE / 200); c.lineJoin = "round"; c.lineCap = "round";
    ART[kind](c, mulberry32(97 + look * 131 + kind.length * 17), look);
    stamps.set(key, image);
  }
  return stamps.get(key);
}

// 坏掉的路灯：灯头歪下来，不亮了，偶尔闪一下火花
export function drawBrokenLamp(ctx, l, time) {
  const { x, y } = l, side = Math.round(x) % 2 ? 1 : -1, hx = x + side * 13, hy = y - 25;
  ctx.save();
  ctx.fillStyle = "rgba(3,6,14,0.56)"; ctx.beginPath(); ctx.ellipse(x, y + 2, 10, 4.5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "#182233"; ctx.strokeStyle = "#060a14"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.roundRect(x - 5.5, y - 4, 11, 7, 2); ctx.fill(); ctx.stroke();
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [w, color] of [[5.2, "#060a14"], [2.6, "#2b3b52"]]) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y - 2); ctx.lineTo(x + side * 2, y - 24); ctx.lineTo(hx, hy); ctx.stroke(); }
  ctx.translate(hx, hy); ctx.rotate(side * 0.95);
  ctx.fillStyle = "#1a2536"; ctx.strokeStyle = "#060a14"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.roundRect(-7, -4, 15, 7, 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#0a0f18"; ctx.fillRect(-4, 2, 9, 2);
  if (Math.sin(time * 2.3 + x) > 0.93 && Math.sin(time * 41) > 0) { ctx.fillStyle = "#cfe9ff"; for (const [dx, dy] of [[1, 6], [4, 9], [-3, 8]]) ctx.fillRect(dx, dy, 1.6, 1.6); }
  ctx.restore();
}

// 汽车的损坏：一级是挡风玻璃裂成蛛网，二级车顶瘪下去、车门凹进去、车灯灭了
export function paintDents(ctx, o, w, h) {
  // 玻璃碎了：中间一个黑窟窿，裂缝长短不一，断断续续
  const belt = h * 0.48, web = (x, y, size) => {
    const r = mulberry32(Math.round(x * 7 + size)), at = (a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.62];
    ctx.strokeStyle = "rgba(150,184,206,0.62)"; ctx.lineWidth = 0.9;
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * TAU + r() * 0.5, d = size * (0.45 + r() * 0.8), bend = a + (r() - 0.5) * 0.5; ctx.beginPath(); ctx.moveTo(...at(a, 3)); ctx.lineTo(...at(bend, d * 0.55)); ctx.lineTo(...at(a, d)); ctx.stroke();
      if (r() < 0.45) { ctx.beginPath(); ctx.moveTo(...at(bend, d * 0.55)); ctx.lineTo(...at(bend + 0.6, d * (0.4 + r() * 0.3))); ctx.stroke(); }
    }
    path(ctx, Array.from({ length: 7 }, (_, i) => at(i / 7 * TAU, size * (0.2 + r() * 0.2)))); ctx.closePath(); ctx.fillStyle = "#04070d"; ctx.fill();
  };
  ctx.save(); web(w * 0.67, belt * 0.5, 19);
  if (o.dents > 1) {
    web(w * 0.24, belt * 0.55, 15);
    ctx.fillStyle = "rgba(4,7,14,0.72)"; ctx.strokeStyle = "rgba(120,146,178,0.5)"; ctx.lineWidth = 1.1;
    for (const [x, y, rx, ry, a] of [[w * 0.44, belt * 0.5, 22, 9, 0.2], [w * 0.36, h * 0.68, 17, 6, -0.12], [w * 0.88, belt * 0.55, 10, 9, 0]]) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, a, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(x, y, rx, ry, a, 0.2, 1.9); ctx.stroke(); }
    ctx.fillStyle = "#070b13"; ctx.fillRect(w - 9, 5, 6, belt - 10);
  }
  ctx.restore();
}
