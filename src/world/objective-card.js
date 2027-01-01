// 左上角固定的一块：现在做什么、往哪走多远、到了怎么做。平时一直写着；打架时收成一行，打完马上展开。
// 做完一件先说「完成了」，下一件同时写在下面。目标在画面里时，它头上写着名字和要按的键；不在画面里，屏幕边上有箭头
import { FONT, GOLD, MINT } from "./guide-panels.js";
import { drawGuideMarker, drawShade, SHADE_SOLID, wrapLines } from "./guide-ink.js";
import { settingsStore } from "../settings.js";

const DONE_SECONDS = 3.2, FRESH_SECONDS = 1.4; // 「完成了」亮几秒；新目标刚出来时金字亮几秒
const READ_SECONDS = 7; // 一换目标就开打的话，做法至少露出来这么久才收
const FIGHT_RANGE = 620;
const LEFT = 30, TOP = 22, INDENT = 26, WIDE = 430;
const TITLE = 20, HOW = 15, ASIDE = 15, DONE = 15; // 字号，按 720 高写
const LABEL = 16, LABEL_GAP = 30;
const SIDE_DONE = /^(free|rematch|path_)/; // 这些不是一步一步往下走的，换了不算完成

// 大屏上字跟着放大
export const cardScale = h => Math.max(1, Math.min(1.7, h / 760));

const inkText = (ctx, text, x, y, color, width) => { ctx.strokeStyle = "rgba(4,8,18,0.92)"; ctx.lineJoin = "round"; ctx.strokeText(text, x, y, width); ctx.fillStyle = color; ctx.fillText(text, x, y, width); };

function pointer(ctx, x, y, angle, size, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = color; ctx.strokeStyle = "#0a0e1a"; ctx.lineWidth = size * 0.34; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(size, 0); ctx.lineTo(-size * 0.66, -size * 0.72); ctx.lineTo(-size * 0.28, 0); ctx.lineTo(-size * 0.66, size * 0.72); ctx.closePath();
  ctx.stroke(); ctx.fill(); ctx.restore();
}

export class ObjectiveCard {
  constructor(game) { Object.assign(this, { game, id: null, map: null, title: "", since: 0, read: 0, seenAt: 0, done: null, open: true, bottom: TOP + 30, right: 300 }); }

  // 换目标的那一刻：同一张图上从一件换到下一件，就是上一件做完了
  follow(obj) {
    const now = this.game.time, map = this.game.world?.map;
    if (now < this.seenAt) this.id = null; // 重新开局，时间归零
    const gap = Math.min(0.1, Math.max(0, now - this.seenAt));
    this.seenAt = now;
    if (this.id === obj.id) { if (this.open) this.read += gap; this.title = obj.title; return; }
    const stepped = this.id !== null && this.map === map && !SIDE_DONE.test(obj.phase) && !SIDE_DONE.test(this.phase);
    this.done = stepped ? { text: this.title, at: now } : null;
    Object.assign(this, { id: obj.id, map, phase: obj.phase, title: obj.title, since: now, read: 0 });
  }

  get isFresh() { return this.game.time - this.since < FRESH_SECONDS; }
  /** 目标刚换没多久：别的新东西先等等 */
  isSettled(seconds) { return this.id !== null && this.game.time - this.since >= seconds; }

  isFighting(world) {
    const { enemies, player: p } = this.game;
    return !!world.fighting || !!world.fight?.running || enemies.some(e => e.hp > 0 && (e.alert || !e.post) && Math.hypot(e.x - p.x, e.y - p.y) < FIGHT_RANGE);
  }

  // 鼠标移上来随时能再看一眼；往下挪着看也不会收
  get isHovered() { const g = this.game; return LEFT < g.mouseX && g.mouseX < this.right && TOP < g.mouseY && g.mouseY < this.bottom; }

  draw(ctx, w, h, world, obj, way) {
    this.follow(obj);
    const k = cardScale(h), width = Math.min(WIDE, w * 0.36 / k), now = this.game.time, accent = obj.kind === "free" ? MINT : GOLD;
    this.open = !this.isFighting(world) || this.read < READ_SECONDS || this.isHovered;
    const done = this.done && now - this.done.at < DONE_SECONDS ? this.done : null, title = obj.more ? `${obj.title} · ${obj.more}` : obj.title;
    ctx.save(); ctx.scale(k, k); ctx.textBaseline = "middle"; ctx.textAlign = "left";
    ctx.font = `600 ${HOW}px ${FONT}`;
    const how = this.open ? wrapLines(ctx, obj.how, width - INDENT).slice(0, 2) : [], howWidth = Math.max(0, ...how.map(line => ctx.measureText(line).width));
    const meters = obj.distance == null ? "" : `${way ? Math.round(way.length / 10) : obj.distance} 米`, aside = obj.status || meters;
    ctx.font = `800 ${ASIDE}px ${FONT}`; const asideWidth = aside ? ctx.measureText(aside).width + (obj.status ? 14 : 34) : 0;
    ctx.font = `900 ${TITLE}px ${FONT}`; const titleWidth = Math.min(width - INDENT - asideWidth, ctx.measureText(title).width);
    const textWidth = Math.max(howWidth, titleWidth + asideWidth, done ? 190 : 0), x = LEFT + INDENT, rows = [];
    let y = TOP + 12;
    if (done) { rows.push(["done", y]); y += 27; }
    rows.push(["title", y]); y += 27;
    for (const line of how) { rows.push(["how", y, line]); y += 21; }
    const bottom = y - 8;
    drawShade(ctx, 0, TOP - 18, (x + textWidth) / SHADE_SOLID, bottom - TOP + 34);
    ctx.shadowColor = "rgba(0,0,0,0.9)"; ctx.shadowBlur = 5;
    for (const [kind, at, line] of rows) {
      if (kind === "done") this._drawDone(ctx, done, x, at, width - INDENT, now);
      else if (kind === "how") { ctx.font = `600 ${HOW}px ${FONT}`; ctx.fillStyle = "#e3eaf6"; ctx.fillText(line, x, at); }
      else {
        drawGuideMarker(ctx, LEFT + 8, at - 1, obj.kind === "free" ? "shrine" : "main", 7);
        ctx.font = `900 ${TITLE}px ${FONT}`; ctx.fillStyle = this.isFresh ? accent : "#ffffff"; ctx.fillText(title, x, at, width - INDENT - asideWidth);
        ctx.font = `800 ${ASIDE}px ${FONT}`; ctx.fillStyle = accent;
        if (obj.status) ctx.fillText(aside, x + titleWidth + 14, at);
        else if (aside) { const p = this.game.player, to = way || obj.target; pointer(ctx, x + titleWidth + 20, at, Math.atan2(to.y - p.y, to.x - p.x), 8, accent); ctx.fillText(aside, x + titleWidth + 34, at); }
      }
    }
    ctx.restore();
    this.bottom = bottom * k; this.right = (x + textWidth) * k;
  }

  _drawDone(ctx, done, x, y, width, now) {
    const k = Math.min(1, (now - done.at) / 0.2, (DONE_SECONDS - now + done.at) / 0.4);
    ctx.save(); ctx.globalAlpha *= Math.max(0, k);
    ctx.strokeStyle = MINT; ctx.lineWidth = 3; ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(LEFT + 2, y); ctx.lineTo(LEFT + 7, y + 5); ctx.lineTo(LEFT + 15, y - 6); ctx.stroke();
    ctx.font = `800 ${DONE}px ${FONT}`; ctx.fillStyle = MINT; ctx.fillText(`完成了：${done.text}`, x, y, width);
    ctx.restore();
  }
}

// 屏幕上哪些地方能放箭头和名字：不压左上角的字、左下的血条、右下的小地图、底下的提示
export function safeArea(w, h, card, mapHeight) {
  const k = cardScale(h), floor = h - Math.max(176, 150 * k), chart = Math.min(230, w * 0.18) + 64;
  return {
    clamp(x, y, rise = 0) {
      const cx = Math.max(70, Math.min(w - 70, x)), low = cx > w - chart - 20 ? Math.min(floor, h - mapHeight - (settingsStore.data.minimalHud !== false ? 88 : 192)) : floor;
      return [cx, Math.max((cx < card.right + 60 ? card.bottom + 26 : 56) + rise, Math.min(low, y))];
    },
  };
}

const onScreen = (game, { x, y }) => [game.viewW / 2 + (x - game.camX) * game.camScale, game.viewH / 2 + (y - game.camY) * game.camScale];

/** 目标在画面里：头上写「老铁 · 按 G」。返回是不是画了 */
export function drawLabel(ctx, game, obj, rise, area) {
  const { target, mark } = obj, [sx, top] = onScreen(game, { x: target.x, y: target.y - rise }), foot = onScreen(game, target)[1];
  if (!mark || sx < 40 || sx > game.viewW - 40 || foot < 40 || foot > game.viewH - 24) return false;
  const k = cardScale(game.viewH), text = `${mark.name} · ${mark.act}`, y = top - LABEL_GAP * k, [x, at] = area.clamp(sx, y);
  ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `900 ${LABEL * k}px ${FONT}`; ctx.lineWidth = 5 * k;
  const half = ctx.measureText(text).width / 2 + 10;
  if (Math.abs(at - y) < 60) inkText(ctx, text, Math.max(half, Math.min(game.viewW - half, x)), at, GOLD);
  ctx.restore();
  return Math.abs(at - y) < 60;
}

/** 屏幕边上的箭头：往 way 那边走，还有多远到谁那里 */
export function drawPointer(ctx, game, obj, way, area) {
  const { viewW: w, viewH: h } = game, k = cardScale(h), p = game.player, [px, py] = onScreen(game, p), angle = Math.atan2(way.y - p.y, way.x - p.x), dx = Math.cos(angle), dy = Math.sin(angle);
  const reach = Math.min((w / 2 - 70) / Math.abs(dx || 1e-6), (h / 2 - 70) / Math.abs(dy || 1e-6)), [x, y] = area.clamp(px + dx * reach, py + dy * reach);
  ctx.save(); pointer(ctx, x, y, angle, 18 * k, GOLD);
  const text = `${obj.mark ? `${obj.mark.name} ` : ""}${Math.round(way.length / 10)} 米`;
  ctx.font = `800 ${15 * k}px ${FONT}`; ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.lineWidth = 5 * k;
  const half = ctx.measureText(text).width / 2; inkText(ctx, text, Math.max(half + 12, Math.min(w - half - 12, x)), y + LABEL_GAP * k, "#ffffff");
  ctx.restore();
}
