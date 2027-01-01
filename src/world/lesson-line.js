// 教学时屏幕底下那一行：按键、一句话、右下角的进度和长按跳过，还有地上的光圈。
// 城里的木人教学和工坊里的「新手引导」共用，两边一个样
import { inputText } from "../settings.js";

const TAU = Math.PI * 2, FONT = '"PingFang SC","Microsoft YaHei",sans-serif';
const INK = "#050817", GOLD = "#ffd166", TONES = { "": "#fff9ef", now: GOLD, done: "#76f7ce" };
const KEY_FONT = `750 17px ${FONT}`, TEXT_FONT = `800 25px ${FONT}`;
const KEY = { half: 16, pad: 19, least: 34, gap: 6, slant: -0.14 }, BEFORE_TEXT = 18;

// 手柄的四个方向都是同一根摇杆，只画一个
const merge = keys => keys.map(o => ({ ...o, text: inputText(o.text) })).filter((o, i, all) => all.findIndex(k => k.text === o.text) === i);

// keys：[{ text, lit }]。tone：now 就是现在，done 做到了。above、below：上下各一行小字。held：长按跳过按到哪了（0 到 1），没按着就是 null
export function drawLessonLine(ctx, w, h, { keys: caps = [], text: line, tone = "", above = "", below = "", corner = "", held = null }) {
  const keys = merge(caps), text = inputText(line);
  ctx.save();
  ctx.textBaseline = "middle"; ctx.textAlign = "left";
  const shade = ctx.createLinearGradient(0, h * 0.66, 0, h);
  shade.addColorStop(0, "rgba(2,5,14,0)"); shade.addColorStop(1, "rgba(2,5,14,0.82)");
  ctx.fillStyle = shade; ctx.fillRect(0, h * 0.66, w, h * 0.34);

  ctx.font = KEY_FONT;
  const widths = keys.map(o => Math.max(KEY.least, ctx.measureText(o.text).width + KEY.pad)), gap = keys.length ? BEFORE_TEXT : 0;
  ctx.font = TEXT_FONT;
  const width = widths.reduce((a, b) => a + b, 0) + Math.max(0, widths.length - 1) * KEY.gap + gap + ctx.measureText(text).width;
  const k = Math.min(Math.max(1, h / 900), (w - 60) / width);

  ctx.save();
  ctx.translate(w / 2, h * 0.82); ctx.scale(k, k);
  let x = -width / 2;
  keys.forEach((o, i) => { drawKey(ctx, x + widths[i] / 2, widths[i], o); x += widths[i] + KEY.gap; });
  ctx.textAlign = "left"; ctx.font = TEXT_FONT; ctx.fillStyle = TONES[tone];
  ctx.fillText(text, x + (keys.length ? gap - KEY.gap : 0), 1);
  ctx.textAlign = "center"; ctx.font = KEY_FONT;
  if (above) { ctx.fillStyle = GOLD; ctx.fillText(above, 0, -40); }
  if (below) { ctx.fillStyle = "#c9d2e4"; ctx.fillText(inputText(below), 0, 42); }
  ctx.restore();

  if (corner) drawCorner(ctx, w - 26 * k, h - 26 * k, k, inputText(corner), held);
  ctx.restore();
}

function drawKey(ctx, x, width, { text, lit }) {
  ctx.save();
  ctx.translate(x, 0); ctx.transform(1, 0, KEY.slant, 1, 0, 0);
  ctx.fillStyle = lit ? GOLD : "#11172cf0"; ctx.fillRect(-width / 2, -KEY.half, width, KEY.half * 2);
  ctx.lineWidth = 1.4; ctx.strokeStyle = lit ? "#fff5d8" : "#e4edf9"; ctx.strokeRect(-width / 2, -KEY.half, width, KEY.half * 2);
  ctx.restore();
  ctx.textAlign = "center"; ctx.font = KEY_FONT; ctx.fillStyle = lit ? INK : "#fff";
  ctx.fillText(text, x, 1);
}

function drawCorner(ctx, right, y, k, text, held) {
  ctx.textAlign = "right"; ctx.font = `600 ${14 * k}px ${FONT}`; ctx.fillStyle = "#b0b8ca";
  ctx.fillText(text, right, y);
  if (held === null) return;
  const width = 116 * k;
  ctx.fillStyle = "#ffffff44"; ctx.fillRect(right - width, y + 13 * k, width, 3 * k);
  ctx.fillStyle = GOLD; ctx.fillRect(right - width, y + 13 * k, width * held, 3 * k);
}

// 地上的光圈：走到这里
export function drawGroundRing(ctx, x, y, r, t, color, fill) {
  ctx.save();
  ctx.globalAlpha = 0.6 + Math.sin(t * 5) * 0.25;
  ctx.strokeStyle = color; ctx.fillStyle = fill; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.42, 0, 0, TAU);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}
