// 冰弦弓：和人差不多高的长弓，上长下短（和弓的样子），弓臂往前弓、弓梢再翻回来，臂前缘嵌一排冰刃。
// 箭也在这里：手里搭着的、飞出去的、扎在人身上的是同一支。路径都是静态的
import { ink as paint } from "../combat-art.js";

const BLACK = "#050817", WHITE = "#f2feff", GOLD = "#ffcc75", GOLD_HI = "#fff4bf", NAVY = "#29324e", DEEP = "#161d33", IRON = "#3b4b6b", STEEL = "#6f83a3", RIM = "#b9cede", RED = "#ff3656", DULL = "#4987ad", FULL = "#ffe28a";
let weight = 1; // 描边粗细。工坊大图放大好几倍，描边要按比例收细
const ink = (g, d, fill, stroke, width = 1) => paint(g, d, fill, stroke, width * weight);
const UPPER = 1.2, LOWER = 0.86, PULL = 14.5;
export const nockAt = draw => -12.4 - draw * PULL;

function limb(g, light, stowed, lower = false) {
  const ice = stowed ? DULL : light;
  const deep = stowed ? "#2f5f7c" : "#3f9fd0"; // 顺着弓臂往上扬的冰刃，上面两片、下面一片，下面那片不挡脚
  ink(g, "M7 -9.4L19.4 -17.4L23.8 -29.6L13.4 -23.6L6.6 -20.6Z", deep, BLACK, 1.8); ink(g, "M9.4 -11L18.4 -17.4L22.2 -27.4L12.4 -18.4Z", ice);
  if (!lower) { ink(g, "M8.6 -20.4L15.2 -29.2L14.4 -42L5.6 -34L-1 -28Z", deep, BLACK, 1.8); ink(g, "M8.8 -22.6L14 -29.8L13.4 -39.4L8 -29.6Z", ice); }
  ink(g, "M-3 -4L-1.6 -13L-3.6 -21L-9.6 -28.4L-16 -33.4L-17.6 -39.6L-10.4 -44.6L-11.4 -38.6L-6.6 -34.8L3.6 -27.4L9.6 -17.6L9.4 -4Z", IRON, BLACK, 2.2);     // 弓臂
  ink(g, "M7.4 -4.6L7.6 -17L2.2 -25.8L-7.8 -33L-13.4 -37.4L-13 -41L-12.2 -37.8L-6 -33.6L3 -27L8.4 -17.4L8.2 -4.6Z", RIM);
  ink(g, "M1.4 -5L2 -14.6L-1.2 -22.8L-8 -29.8L-13.4 -34L-9.2 -32L0.4 -24.6L5 -16L5 -5Z", STEEL);
  ink(g, "M3.4 -7L3.6 -15L0 -23.4L-7.4 -30.4", null, ice, 1.5);
  ink(g, "M-1.8 -10.6L9.4 -11.6V-8.2L-1.9 -7.4ZM-4.4 -22.6L3.4 -28L5.6 -25L-2.2 -19.6Z", GOLD, BLACK, 1.2);
}

// 一支箭：原点在箭尾，箭头朝 +x。glow 是箭头的颜色
export const ARROW_LENGTH = 47;
export function drawArrow(g, glow, { full = false, head = true } = {}) {
  const tip = full ? FULL : glow;
  ink(g, "M1 -1.5H35V1.5H1Z", "#3d2f3a", BLACK, 1.9);
  ink(g, "M2 -0.9H34", null, RIM, 1);
  ink(g, "M3 -1.4L-4.4 -7.2L6.6 -6.4L13 -1.4ZM3 1.4L-4.4 7.2L6.6 6.4L13 1.4Z", RED, BLACK, 1.4); // 箭羽
  ink(g, "M4.6 -2.2L0.4 -5.8L6 -5.3L9.8 -2.2Z", "#ff9aa9");
  ink(g, "M-2.4 -1.9H2.2V1.9H-2.4L-0.8 0Z", GOLD, BLACK, 1.1);
  if (!head) return;
  ink(g, "M30 -2.6H35V2.6H30Z", GOLD, BLACK, 1.2);
  ink(g, "M34 -2.6L29.4 -8.2L38.6 -6.4L50 0L38.6 6.4L29.4 8.2L34 2.6Z", IRON, BLACK, 1.8); // 冰棱箭头，带倒刺
  ink(g, "M33 -6L38.2 -4.9L47 0L36 -0.2Z", WHITE);
  ink(g, "M33 6L38.2 4.9L47 0L36 0.2Z", tip);
}

// 飞着的箭：原点在箭尖，后面拖一道越来越淡的寒气
export function drawFlyingArrow(g, color, { speed = 900, full = false, bloom = false } = {}) {
  const tail = Math.min(96, 26 + speed * 0.055);
  if (bloom) { g.fillStyle = full ? FULL : color; g.beginPath(); g.moveTo(6, 0); g.lineTo(-ARROW_LENGTH - tail * 0.6, -2.4); g.lineTo(-ARROW_LENGTH - tail * 0.6, 2.4); g.closePath(); g.fill(); return; }
  g.save();
  g.fillStyle = full ? FULL : color;
  for (const [y, long, alpha] of [[0, 1, 0.42], [-5.4, 0.62, 0.26], [5.4, 0.62, 0.26]]) { g.globalAlpha = alpha; g.beginPath(); g.moveTo(-14, y - 2.6); g.lineTo(-ARROW_LENGTH - tail * long, y); g.lineTo(-14, y + 2.6); g.closePath(); g.fill(); }
  g.restore();
  g.translate(-ARROW_LENGTH, 0); drawArrow(g, color, { full });
}

export function drawBow(g, light, { draw = 0, stowed = false, line = 1 } = {}) {
  weight = line;
  const nock = nockAt(stowed ? 0 : draw), full = draw > 0.85;
  const string = (color, width) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(-14, -37 * UPPER); g.lineTo(nock, 0); g.lineTo(-14, 37 * LOWER); g.stroke(); };
  string(BLACK, stowed ? 2 : 1.8 + 1.6 * line);
  string(stowed ? STEEL : full ? FULL : "#dcf9ff", stowed ? 0.9 : 1.8);
  g.save(); g.scale(1, UPPER); limb(g, light, stowed); g.restore();
  g.save(); g.scale(1, -LOWER); limb(g, light, stowed, true); g.restore();
  ink(g, "M-3.6 -8.4L8 -9.4L10.6 -4V4L8 9.4L-3.6 8.4Z", DEEP, BLACK, 2);        // 握把
  ink(g, "M-2.6 -5.2L8.8 -5.8M-2.8 -1.8H9.6M-2.8 1.8H9.6M-2.6 5.2L8.8 5.8", null, NAVY, 1.7);
  ink(g, "M-3.8 -10L8.4 -11V-7.6L-3.8 -6.8ZM-3.8 10L8.4 11V7.6L-3.8 6.8Z", GOLD, BLACK, 1.3);
  ink(g, "M-2.8 -9.2L7.6 -10", null, GOLD_HI, 0.9);
  ink(g, "M9 0L13.4 -5.4L18.6 0L13.4 5.4Z", GOLD, BLACK, 1.5); ink(g, "M10.9 0L13.4 -3.2L16.4 0L13.4 3.2Z", stowed ? DULL : light);
  if (!stowed && draw > 0.04) { g.save(); g.translate(nock + 1.5, 0); drawArrow(g, light, { full }); g.restore(); }
  weight = 1;
}
