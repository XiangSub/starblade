// 走进一个区时的地名，和倒下时的整屏
import { actionLabel } from "../settings.js";
import { FONT } from "./city.js";
import { DIM, GOLD, heading, PAPER, quad, RED, slab, slanted, unitOf } from "./slant-art.js";

// info：name 地名，note 这里的敌人比你强还是弱（可以不写），tone 那行字的颜色，hint 这里要注意什么；top 从多高开始画，不压左上角的目标
export function drawZoneBanner(ctx, w, h, info, alpha, top = h * 0.1) {
  const u = unitOf(w, h), lines = [...(info.note ? [[info.note, info.tone, 20]] : []), ...(info.hint ? [[info.hint, PAPER, 20]] : [])];
  ctx.save();
  ctx.globalAlpha = alpha; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.font = `900 ${50 * u}px ${FONT}`;
  let width = ctx.measureText(info.name).width;
  for (const [text, , size] of lines) { ctx.font = `700 ${size * u}px ${FONT}`; width = Math.max(width, ctx.measureText(text).width); }
  const height = (84 + lines.length * 30) * u, x = w / 2 - width / 2 - 40 * u - (1 - alpha) * 40 * u, y = top;
  slab(ctx, x, y, width + 150 * u, height);
  slanted(ctx, info.name, x + 56 * u, y + 44 * u, 50 * u);
  lines.forEach(([text, color, size], i) => { ctx.font = `700 ${size * u}px ${FONT}`; ctx.fillStyle = color; ctx.fillText(text, x + 48 * u, y + (90 + i * 30) * u); });
  ctx.restore();
}

// progress 0 到 1：走满就自己站起来
export function drawFallen(ctx, w, h, { place, progress }) {
  const u = unitOf(w, h), x = w * 0.2, y = h * 0.42;
  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(6,8,16,0.93)"; ctx.fillRect(0, 0, w, h);
  quad(ctx, RED, [[w * 0.8, 0], [w * 0.815, 0], [w * 0.6, h], [w * 0.585, h]]);
  quad(ctx, "rgba(244,33,69,0.16)", [[w * 0.815, 0], [w, 0], [w, h], [w * 0.6, h]]);
  heading(ctx, "倒下了", x, y, 104 * u);
  ctx.font = `600 ${24 * u}px ${FONT}`; ctx.fillStyle = PAPER; ctx.fillText(`从${place}重新站起来`, x + 30 * u, y + 108 * u);
  ctx.font = `500 ${19 * u}px ${FONT}`; ctx.fillStyle = DIM; ctx.fillText("物品、钥匙和变强的部分都还在", x + 30 * u, y + 146 * u);
  const width = 420 * u, bar = (color, k) => quad(ctx, color, [[x + 36 * u, y + 186 * u], [x + 36 * u + width * k, y + 186 * u], [x + 30 * u + width * k, y + 198 * u], [x + 30 * u, y + 198 * u]]);
  bar("rgba(255,255,255,0.16)", 1); bar(RED, progress);
  ctx.font = `800 ${19 * u}px ${FONT}`; ctx.fillStyle = GOLD; ctx.fillText(`按 ${actionLabel("dash")} 马上起身`, x + 30 * u, y + 232 * u);
  ctx.restore();
}
