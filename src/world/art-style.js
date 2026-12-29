// V0081 统一画风基准工具：雨夜霓虹垂直都市（docs/concept/city-preview.html）的描边、亮边、金属渐变与发光。
// 只提供绘制原语，不改任何数值、碰撞或判定；主角、敌人、首领、住民、建筑、道具和图标共用同一套线宽与亮边规则。
export const TAU = Math.PI * 2;
export const ART_FONT = '"PingFang SC","Microsoft YaHei",sans-serif';
export const OUTLINE = "rgba(3,5,12,0.78)";
export const RIM_ALPHA = 0.92;
export const ART_SPEC = Object.freeze({ rimWidth: 2.1, darkWidth: 4.2, rimAlpha: RIM_ALPHA });

export function hexRgba(hex, a) {
  if (!hex || hex[0] !== "#") return hex || `rgba(255,255,255,${a})`;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}

export function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ar = pa >> 16 & 255, ag = pa >> 8 & 255, ab = pa & 255;
  const br = pb >> 16 & 255, bg = pb >> 8 & 255, bb = pb & 255;
  const c = v => Math.round(v).toString(16).padStart(2, "0");
  return "#" + c(ar + (br - ar) * t) + c(ag + (bg - ag) * t) + c(ab + (bb - ab) * t);
}

export function metalGradient(g, x0, y0, x1, y1, light = "#93a0ba", mid = "#3b4660", dark = "#0d1220") {
  const q = g.createLinearGradient(x0, y0, x1, y1);
  q.addColorStop(0, light);
  q.addColorStop(0.42, mid);
  q.addColorStop(1, dark);
  return q;
}

export function radialMetal(g, cx, cy, r, light = "#a6b4cc", mid = "#39445e", dark = "#0b101d") {
  const q = g.createRadialGradient(cx - r * 0.36, cy - r * 0.42, r * 0.08, cx, cy, r * 1.2);
  q.addColorStop(0, light);
  q.addColorStop(0.46, mid);
  q.addColorStop(1, dark);
  return q;
}

export function polyPath(g, pts, close = true) {
  g.beginPath();
  pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  if (close) g.closePath();
}

export function mirrorPts(pts) {
  return [...pts, ...pts.slice().reverse().map(([x, y]) => [x, -y])];
}

// 统一亮边：先垫深色外轮廓，再压一道高饱和亮边，最后叠内侧高光。
export function strokeRim(g, color, width = ART_SPEC.rimWidth, alpha = ART_SPEC.rimAlpha) {
  g.save();
  g.lineJoin = "round";
  g.lineCap = "round";
  g.strokeStyle = OUTLINE;
  g.lineWidth = width + ART_SPEC.darkWidth * 0.55;
  g.stroke();
  g.strokeStyle = hexRgba(color, alpha);
  g.lineWidth = width;
  g.stroke();
  g.strokeStyle = "rgba(255,255,255,0.42)";
  g.lineWidth = Math.max(0.6, width * 0.32);
  g.stroke();
  g.restore();
}

export function fillRim(g, build, fill, rim, width = ART_SPEC.rimWidth, alpha = ART_SPEC.rimAlpha) {
  g.beginPath();
  build(g);
  if (fill) { g.fillStyle = fill; g.fill(); }
  strokeRim(g, rim, width, alpha);
}

export function glowEye(g, x, y, r, color, blur = 14) {
  // 不用 shadowBlur（软渲染下逐帧建模糊层太吃帧），主层用双色实心点，泛光交给 Bloom 通道。
  g.save();
  g.fillStyle = hexRgba(color, 0.34);
  g.beginPath(); g.arc(x, y, r * 1.75, 0, TAU); g.fill();
  g.fillStyle = color;
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.fillStyle = "#ffffff";
  g.beginPath(); g.arc(x - r * 0.18, y - r * 0.18, Math.max(0.8, r * 0.38), 0, TAU); g.fill();
  g.restore();
}

export function glowSlit(g, x, y, w, h, color, blur = 14) {
  g.save();
  g.fillStyle = hexRgba(color, 0.28);
  g.beginPath(); g.roundRect(x - w * 0.8, y - h * 0.6, w * 1.6, h * 1.2, Math.min(w, h) * 0.5); g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x - w / 2, y - h / 2, w, h, Math.min(w, h) * 0.48);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.86)";
  g.beginPath();
  g.roundRect(x - w * 0.24, y - h * 0.2, w * 0.34, Math.max(1, h * 0.34), 2);
  g.fill();
  g.restore();
}

export function rimArc(g, r, a0, a1, color, width = 2.2, alpha = 0.9) {
  g.save();
  g.lineCap = "round";
  g.strokeStyle = hexRgba(color, alpha);
  g.lineWidth = width;
  g.beginPath();
  g.arc(0, 0, r, a0, a1);
  g.stroke();
  g.restore();
}

export function panelLine(g, x1, y1, x2, y2, color = "rgba(255,255,255,0.22)", width = 1.2) {
  g.save();
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
  g.restore();
}

export function glowOrb(g, x, y, r, color, alpha = 0.9) {
  g.save();
  g.globalCompositeOperation = "lighter";
  const q = g.createRadialGradient(x, y, 0, x, y, r * 2.6);
  q.addColorStop(0, hexRgba(color, alpha));
  q.addColorStop(0.35, hexRgba(color, alpha * 0.38));
  q.addColorStop(1, hexRgba(color, 0));
  g.fillStyle = q;
  g.beginPath();
  g.arc(x, y, r * 2.6, 0, TAU);
  g.fill();
  g.restore();
}

// 竖着看得到多少个世界单位。主角 72，所以大约占屏幕高度的八分之一，周围的街道看得全
export const VIEW_UNITS = 560;
