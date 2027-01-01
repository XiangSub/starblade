// 地铁列车：和雨港的汽车、门、路灯一套画法。斜着往下看，看得见朝南的侧面、车头或车尾，和整个车顶；粗黑描边，一块一块平涂，没有荧光边。
// 车身在地上占的地方和撞人的范围（mechanics.js）一样大，只有车顶往上抬
const EDGE = "#070b19";
export const CARRIAGE = Object.freeze({ long: 82, wide: 37, tall: 39, bevel: 7, skirt: 7, nose: 34 });
const BODY = Object.freeze({ side: "#2f4058", sideDark: "#1a2436", end: "#253449", endDark: "#141c2b", roof: "#46586f", roofDark: "#34445a", ridge: "#60748f", lip: "#53667f", shade: "#28364a" });
const BAND = "#3c8f7e", GOLD = "#c8a454", LAMP = "#ffe9b0", GLASS = "#0e1624", GLINT = "#35506b", TAIL = "#b8404f";
const WINDOWS = ["#d3a862", "#8f7550", "#d3a862", "#5c5344", "#d3a862"]; // 车厢里有的灯亮、有的暗

function shape(ctx, points, fill, width = 0) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (width) { ctx.strokeStyle = EDGE; ctx.lineWidth = width; ctx.stroke(); }
}

// u 顺着车走，v 横着，z 离地多高 → 画面上的点
const frame = ({ x, y, a }) => { const cos = Math.cos(a), sin = Math.sin(a); return (u, v, z) => [x + u * cos - v * sin, y + u * sin + v * cos - z]; };

// 朝着镜头的是哪一侧、哪一头。1 或 -1
export const facing = a => ({ side: Math.cos(a) >= 0 ? 1 : -1, end: Math.sin(a) >= 0 ? 1 : -1 });

// 侧面：裙板、一条色带、车窗和两扇门
function paintSide(ctx, at, side, front) {
  const { long, wide, tall, skirt } = CARRIAGE, v = side * wide, quad = (u0, u1, z0, z1, fill, width) => shape(ctx, [at(u0, v, z0), at(u1, v, z0), at(u1, v, z1), at(u0, v, z1)], fill, width);
  for (const u of [-52, 46]) quad(u - 15, u + 15, 0, skirt + 3, "#0b101b", 2.4); // 轮架
  quad(-long, front, skirt, tall, BODY.side, 3.4);
  quad(-long + 1, front - 1, skirt + 1, skirt + 8, BODY.sideDark);
  quad(-long + 1, front - 1, skirt + 9, skirt + 13, BAND);
  WINDOWS.forEach((color, i) => { const u = -long + 9 + i * 30; if (u + 17 < front) quad(u, u + 17, tall * 0.52, tall - 5, color, 2.2); });
  for (const u of [-long + 58, front - 36]) { quad(u - 1.5, u + 9, skirt + 2, tall - 2, BODY.sideDark, 2); quad(u + 1.5, u + 6, tall * 0.55, tall - 7, GLASS); }
}

// 车头：斜的风挡、两盏灯和黄黑条；从哪边看都露出一部分
function paintNose(ctx, at, side) {
  const { long, wide, tall, skirt, bevel, nose } = CARRIAGE, back = long - nose, w = wide - 5, mid = tall * 0.52;
  const cheek = (z0, z1, fill, width) => shape(ctx, [at(back, side * wide, z0), at(long - (z0 > skirt + 1 ? 2 : 0), side * (w - 2), z0), at(long - (z1 > mid ? 7 : 3), side * w, Math.min(z1, mid)), at(back, side * wide, z1)], fill, width); // 朝着镜头的那半边脸
  cheek(skirt, tall, BODY.side, 3.4); cheek(skirt + 1, skirt + 8, BODY.sideDark); cheek(skirt + 9, skirt + 13, BAND);
  shape(ctx, [at(back, -wide + bevel, tall + bevel), at(back, wide - bevel, tall + bevel), at(long - 7, w, mid), at(long, w - 4, skirt), at(long, -w + 4, skirt), at(long - 7, -w, mid)], BODY.end, 3.4);
  shape(ctx, [at(back + 4, -wide + 12, tall + 5), at(back + 4, wide - 12, tall + 5), at(long - 10, w - 5, mid + 4), at(long - 10, -w + 5, mid + 4)], GLASS, 2.4);
  shape(ctx, [at(back + 5, -wide + 14, tall + 4), at(back + 5, -4, tall + 4), at(long - 14, -14, mid + 9), at(long - 14, -w + 8, mid + 9)], GLINT);
  shape(ctx, [at(long - 6, w, mid - 1), at(long, w - 4, skirt), at(long, -w + 4, skirt), at(long - 6, -w, mid - 1)], BODY.endDark, 2.4);
  for (let i = -2; i <= 2; i++) shape(ctx, [at(long - 1, i * 12 - 5, skirt + 1), at(long - 1, i * 12 + 1, skirt + 1), at(long - 4, i * 12 + 5, mid - 7), at(long - 4, i * 12 - 1, mid - 7)], GOLD);
  for (const v of [-w + 9, w - 9]) shape(ctx, [at(long - 6, v - 6, mid + 1), at(long - 6, v + 6, mid + 1), at(long - 3, v + 5, mid - 7), at(long - 3, v - 5, mid - 7)], LAMP, 2.2);
}

// 朝南的那一头（车头以外）：一扇通道门；最后一节有两盏尾灯
function paintEnd(ctx, at, end, tail) {
  const { long, wide, tall, skirt } = CARRIAGE, u = end * long, quad = (v0, v1, z0, z1, fill, width) => shape(ctx, [at(u, v0, z0), at(u, v1, z0), at(u, v1, z1), at(u, v0, z1)], fill, width);
  quad(-wide, wide, skirt, tall, BODY.end, 3.4);
  quad(-wide + 1, wide - 1, skirt + 1, skirt + 8, BODY.endDark);
  quad(-10, 10, skirt + 2, tall - 4, GLASS, 2.2);
  if (tail) for (const v of [-wide + 9, wide - 9]) quad(v - 5, v + 5, tall * 0.5, tall * 0.5 + 8, TAIL, 2);
}

// 车顶：四边斜下去一圈，中间一条脊，两个空调箱
function paintRoof(ctx, at, front, side) {
  const { long, wide, tall, bevel } = CARRIAGE, top = tall + bevel, w = wide - bevel, back = -long + bevel, ahead = front === long ? long - bevel : front;
  shape(ctx, [at(-long, -wide, tall), at(front, -wide, tall), at(front, wide, tall), at(-long, wide, tall)], BODY.shade, 3.4);
  shape(ctx, [at(-long, side * wide, tall), at(front, side * wide, tall), at(ahead, side * w, top), at(back, side * w, top)], BODY.lip);
  shape(ctx, [at(back, -w, top), at(ahead, -w, top), at(ahead, w, top), at(back, w, top)], BODY.roof, 2.2);
  shape(ctx, [at(back + 2, side * 7, top), at(ahead - 2, side * 7, top), at(ahead - 2, side * (w - 2), top), at(back + 2, side * (w - 2), top)], BODY.roofDark);
  for (const u of [back + 20, ahead - 46]) { // 空调箱
    const box = (z, grow, fill, width) => shape(ctx, [at(u - grow, -13 - grow, z), at(u + 28 + grow, -13 - grow, z), at(u + 28 + grow, 13 + grow, z), at(u - grow, 13 + grow, z)], fill, width);
    box(top, 1, EDGE, 2); box(top + 7, 0, BODY.ridge, 2.2);
    for (const k of [7, 14, 21]) shape(ctx, [at(u + k, -9, top + 7), at(u + k + 2.4, -9, top + 7), at(u + k + 2.4, 9, top + 7), at(u + k, 9, top + 7)], BODY.shade);
  }
}

/** 画一节车。lead：车头；tail：最后一节 */
export function drawCarriage(ctx, { x, y, a, lead = false, tail = false }) {
  const { long, wide } = CARRIAGE, at = frame({ x, y, a }), { side, end } = facing(a), front = lead ? long - CARRIAGE.nose : long, noseUp = lead && end < 0;
  ctx.save(); ctx.lineJoin = "round";
  shape(ctx, [at(-long - 3, -wide - 3, -5), at(long + 3, -wide - 3, -5), at(long + 3, wide + 3, -5), at(-long - 3, wide + 3, -5)], "rgba(3,6,14,0.62)");
  if (!tail) shape(ctx, [at(-long - 9, -16, 12), at(-long + 2, -16, 12), at(-long + 2, 16, 12), at(-long - 9, 16, 12)], "#0b101b", 2.4); // 两节之间的风挡
  if (noseUp) paintNose(ctx, at, side); // 车头朝上开，它在车身后面
  if (Math.abs(Math.sin(a)) > 0.03 && !(lead && end > 0)) paintEnd(ctx, at, end, tail);
  if (Math.abs(Math.cos(a)) > 0.03) paintSide(ctx, at, side, front);
  paintRoof(ctx, at, front, side);
  if (lead && !noseUp) paintNose(ctx, at, side);
  ctx.restore();
}

// 一圈点的外轮廓（都按同一个方向绕）
function hull(points) {
  const sorted = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]), turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const half = list => { const out = []; for (const p of list) { while (out.length > 1 && turn(out.at(-2), out.at(-1), p) <= 0) out.pop(); out.push(p); } return out.slice(0, -1); };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** 把几节车的外轮廓加进当前路径，给裁剪用 */
export function traceCarriages(ctx, cars) {
  const { long, wide, tall, bevel } = CARRIAGE;
  for (const o of cars) {
    const at = frame(o), rim = hull([[-long, -wide], [long, -wide], [long, wide], [-long, wide]].flatMap(([u, v]) => [at(u, v, 0), at(u, v, tall), at(u * 0.9, v * 0.78, tall + bevel)]));
    rim.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
  }
}

/** 车灯照在前面的轨道上：两层平涂的光，越远越宽。spots 是沿着轨道往前的一串 [x, y, 方向] */
export function drawTrainLight(ctx, spots) {
  ctx.save();
  for (const [near, grow, alpha] of [[16, 62, 0.13], [10, 34, 0.17]]) {
    const rim = spots.map(([x, y, a], i) => { const w = near + grow * (i / (spots.length - 1)); return [[x - Math.sin(a) * w, y + Math.cos(a) * w], [x + Math.sin(a) * w, y - Math.cos(a) * w]]; });
    ctx.globalAlpha = alpha;
    shape(ctx, [...rim.map(o => o[0]), ...rim.map(o => o[1]).reverse()], LAMP);
  }
  ctx.restore();
}

/** 这个人是不是站在这节车前面（离镜头更近）、身子和车叠在一起。是的话车要先画 */
export function standsBefore({ x, y, a }, o) {
  const { long, wide, tall, bevel } = CARRIAGE, cos = Math.cos(a), sin = Math.sin(a), dx = o.x - x, dy = o.y - y, reach = 60;
  if (Math.abs(dx) > long + reach || Math.abs(dy) > long + tall + reach) return false;
  const { side, end } = facing(a), across = (-dx * sin + dy * cos) * side, ahead = (dx * cos + dy * sin) * end;
  if (across > wide * 0.5) return across < wide + tall + bevel + reach;
  return Math.abs(sin) > 0.3 && ahead > long * 0.8;
}
