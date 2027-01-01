// 指引共用的画法：图例上的那几种记号、文字断行、垫在字底下的暗影
import { drawShapeCue } from "../a11y-shapes.js";

const SHORT_LAST_LINE = 0.4; // 最后一行不到这么宽就重新分行

export const GUIDE_LEGEND = Object.freeze([
  { kind: "main", color: "#f5c451", label: "主线目标（金色菱形）" },
  { kind: "optional", color: "#38f2ff", label: "可选目标（青色圆圈）" },
  { kind: "shrine", color: "#5ef2c2", label: "存档点（绿色方块）" },
  { kind: "gate", color: "#b58cff", label: "区域入口 / 城门（紫色三角）" },
  { kind: "shop", color: "#ffb347", label: "商店 / 修刀铺（琥珀六边）" },
  { kind: "danger", color: "#ff5a48", label: "危险预警（红色三角 + !）" },
  { kind: "parry", color: "#f5c451", label: "可用右键打断（金色菱形）" },
  { kind: "ally", color: "#5ef2c2", label: "街坊（青色方块 + 十字）" },
]);

export function drawGuideMarker(ctx, x, y, kind, size = 8, color = null, opts = {}) {
  const col = color || (GUIDE_LEGEND.find(e => e.kind === kind)?.color) || "#f5c451";
  const c = ctx;
  c.save();
  c.translate(x, y);
  if (kind === "main") {
    const r = size * 1.15;
    c.fillStyle = "rgba(4,7,14,0.72)"; c.strokeStyle = col; c.lineWidth = Math.max(1.4, size * 0.24);
    c.beginPath(); c.moveTo(0, -r * 1.25); c.lineTo(r * 1.05, 0); c.lineTo(0, r * 1.25); c.lineTo(-r * 1.05, 0); c.closePath();
    c.fill(); c.stroke();
    c.fillStyle = col; c.beginPath(); c.moveTo(0, -r * 0.55); c.lineTo(r * 0.46, 0); c.lineTo(0, r * 0.55); c.lineTo(-r * 0.46, 0); c.closePath(); c.fill();
    c.fillStyle = "#ffffff"; c.beginPath(); c.arc(0, 0, Math.max(1.2, r * 0.18), 0, Math.PI * 2); c.fill();
  } else if (kind === "optional") {
    c.strokeStyle = col; c.lineWidth = Math.max(1.4, size * 0.24);
    c.fillStyle = "rgba(4,7,14,0.55)";
    c.beginPath(); c.arc(0, 0, size, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = col; c.beginPath(); c.arc(0, 0, Math.max(1.4, size * 0.28), 0, Math.PI * 2); c.fill();
  } else if (kind === "shrine") {
    c.strokeStyle = col; c.lineWidth = Math.max(1.4, size * 0.22);
    c.fillStyle = "rgba(4,7,14,0.55)";
    c.beginPath(); c.rect(-size * 0.85, -size * 0.85, size * 1.7, size * 1.7); c.fill(); c.stroke();
    c.fillStyle = col; c.beginPath(); c.rect(-size * 0.36, -size * 0.36, size * 0.72, size * 0.72); c.fill();
  } else if (kind === "gate") {
    c.strokeStyle = col; c.lineWidth = Math.max(1.4, size * 0.24);
    c.fillStyle = "rgba(4,7,14,0.55)";
    c.beginPath(); c.moveTo(0, -size * 1.05); c.lineTo(size * 0.95, size * 0.8); c.lineTo(-size * 0.95, size * 0.8); c.closePath(); c.fill(); c.stroke();
    if (opts.locked) {
      c.strokeStyle = "#ff6b81"; c.lineWidth = Math.max(1.6, size * 0.3);
      c.beginPath(); c.moveTo(-size * 0.7, size * 0.35); c.lineTo(size * 0.7, size * 0.35); c.stroke();
    } else {
      c.fillStyle = col; c.beginPath(); c.arc(0, size * 0.2, Math.max(1.3, size * 0.24), 0, Math.PI * 2); c.fill();
    }
  } else if (kind === "shop") {
    c.strokeStyle = col; c.lineWidth = Math.max(1.4, size * 0.22);
    c.fillStyle = "rgba(4,7,14,0.55)";
    c.beginPath();
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; const px = Math.cos(a) * size, py = Math.sin(a) * size; i ? c.lineTo(px, py) : c.moveTo(px, py); }
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = col; c.beginPath(); c.arc(0, 0, Math.max(1.4, size * 0.26), 0, Math.PI * 2); c.fill();
  } else if (kind === "danger" || kind === "parry" || kind === "ally") {
    drawShapeCue(c, 0, 0, size * 1.15, kind, col, Math.max(1.4, size * 0.24));
  } else {
    c.fillStyle = col; c.beginPath(); c.arc(0, 0, size * 0.7, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

const CLOSING = "，。？！、；：）》」"; // 这些标点不能放在一行的开头
// Wrap by glyph, keeping closing punctuation with the preceding word.
function wrapParagraph(ctx, paragraph, width) {
  const lines = [];
  let line = "";
  for (const ch of paragraph) {
    if (line && ctx.measureText(line + ch).width > width && !CLOSING.includes(ch)) {
      lines.push(line);
      line = "";
    }
    line += ch;
  }
  return line ? [...lines, line] : lines;
}

// 两行放得下时在标点后面换行，挑两行最接近一样长的那个标点；没有合适的标点返回 null
function splitAtPause(ctx, paragraph, width) {
  let best = null, narrowest = width;
  for (let i = 0; i < paragraph.length - 1; i++) {
    if (!"，。？！；".includes(paragraph[i]) || CLOSING.includes(paragraph[i + 1])) continue;
    const pair = [paragraph.slice(0, i + 1), paragraph.slice(i + 1)], wide = Math.max(...pair.map(line => ctx.measureText(line).width));
    if (wide <= narrowest) { narrowest = wide; best = pair; }
  }
  return best;
}

// 不把词拆成两行，也不让最后一行只剩一两个字
export function wrapLines(ctx, text, width) {
  return String(text || "").split("\n").flatMap(paragraph => {
    const lines = wrapParagraph(ctx, paragraph, width), paused = lines.length === 2 && splitAtPause(ctx, paragraph, width);
    if (paused) return paused;
    if (lines.length < 2 || ctx.measureText(lines.at(-1)).width > width * SHORT_LAST_LINE) return lines;
    for (let narrow = ctx.measureText(paragraph).width / lines.length; narrow < width; narrow += 10) {
      const even = wrapParagraph(ctx, paragraph, narrow);
      if (even.length === lines.length) return even;
    }
    return lines;
  });
}

// 任务文字底下垫一片边缘化开的暗影，后面有发光招牌也读得清。没有框。字要落在 SHADE_SOLID 这一段里，再往右就化开了
export const SHADE_SOLID = 0.74;
let shade = null;
export function drawShade(ctx, x, y, w, h) {
  if (!shade) {
    shade = Object.assign(document.createElement("canvas"), { width: 256, height: 64 });
    const g = shade.getContext("2d"), across = g.createLinearGradient(0, 0, 256, 0), down = g.createLinearGradient(0, 0, 0, 64);
    across.addColorStop(0, "rgba(5,8,16,0.94)"); across.addColorStop(SHADE_SOLID, "rgba(5,8,16,0.9)"); across.addColorStop(1, "rgba(5,8,16,0)");
    down.addColorStop(0, "rgba(0,0,0,0)"); down.addColorStop(0.16, "#000"); down.addColorStop(0.82, "#000"); down.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = across; g.fillRect(0, 0, 256, 64);
    g.globalCompositeOperation = "destination-in"; g.fillStyle = down; g.fillRect(0, 0, 256, 64);
  }
  ctx.drawImage(shade, x, y, w, h);
}
