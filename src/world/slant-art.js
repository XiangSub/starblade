// 画布上的整屏和横幅共用的画法：深底、绯红斜切、大斜体字。和标题、工坊、商店（panel-skin.css）同一套
import { FONT } from "./city.js";

export const RED = "#f42145", PAPER = "#fff9f0", DIM = "#aeb7ca", GOLD = "#ffcf5c", DEEP = "#090c17";
const DESIGN_WIDTH = 1700, DESIGN_HEIGHT = 1080, SLANT = 0.19;

// 所有尺寸按 1080 高来写，乘上这个数，换分辨率时一起放大缩小
export const unitOf = (w, h) => Math.max(0.62, Math.min(h / DESIGN_HEIGHT, w / DESIGN_WIDTH));

export function quad(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); ctx.fill();
}

export function backdrop(ctx, w, h, u) {
  ctx.fillStyle = DEEP; ctx.fillRect(0, 0, w, h);
  quad(ctx, "#101626", [[0, 0], [150 * u, 0], [0, 370 * u]]);
  quad(ctx, RED, [[150 * u, 0], [158 * u, 0], [0, 390 * u], [0, 370 * u]]);
  quad(ctx, "#111629", [[w, h], [w - 190 * u, h], [w, h - 470 * u]]);
  quad(ctx, RED, [[w - 190 * u, h], [w - 214 * u, h], [w, h - 530 * u], [w, h - 470 * u]]);
}

export function slanted(ctx, text, x, y, size, color = PAPER) {
  ctx.save();
  ctx.translate(x, y); ctx.transform(1, 0, -SLANT, 1, 0, 0);
  ctx.font = `900 ${size}px ${FONT}`; ctx.fillStyle = color; ctx.fillText(text, 0, 0);
  ctx.restore();
}

// 斜体大字，左边一道红杠
export function heading(ctx, text, x, y, size) {
  quad(ctx, RED, [[x + size * 0.2, y - size * 0.55], [x + size * 0.34, y - size * 0.55], [x + size * 0.1, y + size * 0.5], [x - size * 0.04, y + size * 0.5]]);
  slanted(ctx, text, x + size * 0.5, y, size);
}

// 横幅的底：左边一道红，右边淡出
export function slab(ctx, x, y, width, height) {
  const lean = height * 0.36, fade = ctx.createLinearGradient(x, 0, x + width, 0);
  fade.addColorStop(0, "rgba(9,12,23,0.94)"); fade.addColorStop(0.72, "rgba(9,12,23,0.86)"); fade.addColorStop(1, "rgba(9,12,23,0)");
  quad(ctx, fade, [[x + lean, y], [x + width + lean, y], [x + width, y + height], [x, y + height]]);
  quad(ctx, RED, [[x + lean, y], [x + lean + 8, y], [x + 8, y + height], [x, y + height]]);
}
