// 大地图整屏：和标题、工坊、商店同一套画风（深底、绯红斜切、大斜体标题），字号跟着屏幕高度走。
// 左边是地图，右边依次是目标、钥匙和封印、图例。地图本身由 Adventure._chart 画，和小地图共用
import { actionLabel, padName } from "../settings.js";
import { KEYS } from "./city-data.js";
import { FONT } from "./city.js";
import { drawGuideMarker, GUIDE_LEGEND, wrapLines } from "./guide.js";
import { CITY_ZONE_TIERS } from "./zone-tier.js";
import { backdrop, DEEP, DIM, GOLD, heading, PAPER, quad, RED, unitOf } from "./slant-art.js";

const OFF = "#3b465f", SEALS = 8;

function zoneNames(ctx, map, x, y, s, u) {
  ctx.textAlign = "center"; ctx.lineJoin = "round";
  for (const [name, zx, zy] of map.labels || []) {
    const zone = map.id === "city" ? CITY_ZONE_TIERS[map.area(zx, zy)] : null, cx = x + zx * s, cy = y + zy * s;
    ctx.font = `900 ${30 * u}px ${FONT}`; ctx.lineWidth = 7 * u; ctx.strokeStyle = DEEP;
    ctx.strokeText(name, cx, cy); ctx.fillStyle = PAPER; ctx.fillText(name, cx, cy);
    if (!zone) continue;
    ctx.font = `800 ${17 * u}px ${FONT}`; ctx.lineWidth = 5 * u;
    ctx.strokeText(`${zone.rank} 级`, cx, cy + 32 * u); ctx.fillStyle = zone.color; ctx.fillText(`${zone.rank} 级`, cx, cy + 32 * u);
  }
  ctx.textAlign = "left";
}

function label(ctx, text, x, y, u) { ctx.font = `800 ${18 * u}px ${FONT}`; ctx.fillStyle = RED; ctx.fillText(text, x, y); }

// 右边一栏，返回写到了哪里
function goalBlock(ctx, objective, x, y, width, u) {
  label(ctx, "现在要做", x, y, u); y += 34 * u;
  ctx.font = `900 ${27 * u}px ${FONT}`; ctx.fillStyle = GOLD;
  for (const line of wrapLines(ctx, objective.title, width).slice(0, 2)) { ctx.fillText(line, x, y); y += 36 * u; }
  ctx.font = `500 ${18 * u}px ${FONT}`; ctx.fillStyle = DIM;
  for (const line of wrapLines(ctx, objective.how, width).slice(0, 3)) { ctx.fillText(line, x, y); y += 28 * u; }
  return y + 26 * u;
}

function progressBlock(ctx, adv, regions, x, y, width, u) {
  label(ctx, "钥匙", x, y, u); y += 36 * u;
  const step = width / 4;
  KEYS.forEach((key, i) => {
    const got = adv._has(key.id), cx = x + step * i;
    drawGuideMarker(ctx, cx + 12 * u, y, "main", 11 * u, got ? key.color : OFF);
    ctx.font = `700 ${18 * u}px ${FONT}`; ctx.fillStyle = got ? PAPER : "#6b7690"; ctx.fillText(key.name.replace("钥匙", ""), cx + 32 * u, y + u);
  });
  y += 52 * u;
  const done = regions.filter(r => adv._has(r.id));
  label(ctx, `封印 ${Math.min(done.length, SEALS)}/${SEALS}`, x, y, u); y += 32 * u;
  for (let i = 0; i < SEALS; i++) quad(ctx, i < done.length ? GOLD : OFF, [[x + (i * 34 + 6) * u, y - 8 * u], [x + (i * 34 + 30) * u, y - 8 * u], [x + (i * 34 + 24) * u, y + 8 * u], [x + i * 34 * u, y + 8 * u]]);
  y += 34 * u;
  ctx.font = `500 ${17 * u}px ${FONT}`; ctx.fillStyle = DIM;
  const visiting = regions.filter(r => !adv._has(r.id) && adv.save.been.includes(r.id)).map(r => r.name), rest = regions.length - done.length - visiting.length;
  const places = [visiting.length ? `正在探索：${visiting.join("、")}` : "", rest ? `城外还有 ${rest} 处没去过` : ""].filter(Boolean);
  for (const text of places) for (const line of wrapLines(ctx, text, width).slice(0, 2)) { ctx.fillText(line, x, y); y += 24 * u; }
  return y + 24 * u;
}

function legendBlock(ctx, x, y, width, u) {
  label(ctx, "图例", x, y, u); y += 32 * u;
  const items = [["你在这里", "player"], ...GUIDE_LEGEND.filter(e => e.kind !== "parry").map(e => [e.label.replace(/（.*/, ""), e.kind])];
  ctx.font = `500 ${17 * u}px ${FONT}`;
  items.forEach(([text, kind], i) => {
    const cx = x + (i % 2) * width * 0.48, cy = y + Math.floor(i / 2) * 34 * u;
    if (kind === "player") quad(ctx, "#ffffff", [[cx + 17 * u, cy], [cx + 3 * u, cy - 7 * u], [cx + 3 * u, cy + 7 * u]]);
    else drawGuideMarker(ctx, cx + 10 * u, cy, kind, 7 * u, null, { locked: false });
    ctx.fillStyle = "#dce1ef"; ctx.fillText(text, cx + 28 * u, cy + u);
  });
}

export function drawMapScreen(ctx, w, h, adv, regions, extra) {
  const map = adv.map, u = unitOf(w, h), side = 400 * u, left = 96 * u, top = 150 * u;
  ctx.save();
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  backdrop(ctx, w, h, u);
  heading(ctx, map.name, 168 * u, 70 * u, 50 * u);
  ctx.font = `600 ${17 * u}px ${FONT}`; ctx.fillStyle = DIM; ctx.fillText(extra, 190 * u, 116 * u);
  const s = Math.min((w - left - side - 130 * u) / map.W, (h - top - 74 * u) / map.H);
  const x = left + Math.max(0, w - left - side - 130 * u - map.W * s) / 2, y = top + Math.max(0, h - top - 74 * u - map.H * s) / 2;
  adv._chart(ctx, x, y, s, true);
  zoneNames(ctx, map, x, y, s, u);
  const px = w - side - 56 * u;
  let py = goalBlock(ctx, adv.guide.buildObjective(), px, 164 * u, side, u);
  py = progressBlock(ctx, adv, regions, px, py, side, u);
  legendBlock(ctx, px, py, side, u);
  ctx.font = `600 ${17 * u}px ${FONT}`; ctx.fillStyle = DIM; ctx.fillText(padName("back") ? `${padName("back")} 关闭　${padName("next")} 看委托` : `${actionLabel("map")} 或 Esc 关闭`, px, h - 40 * u);
  ctx.restore();
}
