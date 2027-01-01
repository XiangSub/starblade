import { characterStore } from "../characters.js";
import { drawSpeech, FONT, GOLD, CYAN } from "./guide-panels.js";
import { actionLabel } from "../settings.js";
// 任务与目标指引：开场四句话（可跳过）、左上角唯一的主目标、目标头上的名字、往哪走的箭头、走反了的提醒。
// 目标是什么写在 objective.js，左上角怎么画写在 objective-card.js，怎么绕路写在 route.js
import { FOLK } from "./city-data.js";
import { taskRise } from "./task-art.js";
import { folkPortrait } from "./folk.js";
import { heroIdentity } from "../portraits.js";
import { buildObjective } from "./objective.js";
import { ObjectiveCard, drawLabel, drawPointer, safeArea } from "./objective-card.js";
import { wayTo } from "./route.js";
import { drawGuideMarker, wrapLines } from "./guide-ink.js";

export { GUIDE_LEGEND, drawGuideMarker, drawShade, wrapLines } from "./guide-ink.js";
export { nextSealRoute, isRiskyGate } from "./seal-route.js";

export const INTRO_LINES = Object.freeze([
  { who: "星刃行者", text: "我是从裂渊底下爬出来的最后一名浪人。\n只要我还站得住，就不能让这座城沉下去。" },
  { who: "裂渊城", text: "四名暴走首领各守一把钥匙，城心的星渊巨像正在吞掉最后的光。" },
  { who: "目标", text: "集齐四把钥匙，带回八道封印，王座之门就会打开。\n趁巨像还没彻底醒来，斩碎它的核心。" },
  { who: "雨港", text: "今天先在雨港跟木人练几招，点亮存档点。\n打退街头混混，去修刀铺找老铁。第一次淬火免费。" },
]);

// 第一句是主角自己说的，三个人的来历不一样
const OWN_WORDS = Object.freeze({
  shura: "雨港刀街的名号，是我一刀一刀砍出来的。\n如今首领占了我的街，这笔账今晚算。",
  yuki: "天上的月亮，被裂渊吞得只剩一弯。\n趁它还没全黑，我去把那颗核心摘下来。",
});
const openingLines = id => (OWN_WORDS[id] ? [{ ...INTRO_LINES[0], text: OWN_WORDS[id] }, ...INTRO_LINES.slice(1)] : INTRO_LINES);

const SHUT_ROOM = 17; // 铁门、裂墙关着时，人离它这么近就过不去
const HUSH_SECONDS = 0.5; // 说完话以后这么久，还在连点的空格不算冲刺
const LINE_GUARD_SECONDS = 0.6; // 结局的对白刚换句时，收尾还在连点的键不算数
const ROUTE_EVERY = 0.25; // 隔多久重新看一次该往哪走
const NEAR_TARGET = 60, BEHIND = 0.6; // 走到跟前就不画箭头；目标看得见、但要绕开这么大的弯时还画

export class GuideSystem {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.introActive = false;
    this.introIndex = 0;
    this.introTimer = 0;
    this.introDuration = 4.4;
    this.lines = INTRO_LINES;
    this.onLinesDone = () => {};
    this.lineImages = new Map();
    this.objective = null;
    this.card = new ObjectiveCard(this.game);
    this.route = null;
    this.hush = 0;
    this.stillHeld = false;
  }

  // ---------- 说完话，手还在连按空格 ----------
  hushDash() { this.hush = HUSH_SECONDS; this.game.buffers.dash = 0; }
  // 这一下空格是跳对话多按的，不冲刺。那半秒里按下去、一直没松开的也不算；重新按一下就照常
  eatsDash(isRepeat) {
    this.stillHeld = this.hush > 0 || (isRepeat && this.stillHeld);
    return this.stillHeld;
  }

  // ---------- 开场四句话（结局也用这套画面） ----------
  maybeStartIntro() {
    if (this.adv.save.introSeen) return;
    this.playLines(openingLines(characterStore.getActive().id), () => { this.adv.save.introSeen = true; this.adv._persist(); });
  }
  preload(lines) { for (const line of lines) this._linePortrait(line); }
  playLines(lines, onDone) {
    this.preload(lines);
    this.lines = lines;
    this.onLinesDone = onDone;
    this.introActive = true;
    document.body.classList.add("intro-on"); // 先收起道具框，别挡住对白
    this.introIndex = 0;
    this.introTimer = 0;
  }
  get isOpening() { return this.lines.at(-1) === INTRO_LINES.at(-1); }
  advanceIntro() {
    if (!this.introActive || (!this.isOpening && this.introTimer < LINE_GUARD_SECONDS)) return;
    if (this.introIndex >= this.lines.length - 1) { this.finishIntro(); this.hushDash(); return; }
    this.introIndex++;
    this.introTimer = 0;
    this.game.audio?.playUpgradePick?.();
  }
  skipIntro() {
    if (!this.introActive) return;
    this.finishIntro();
  }
  finishIntro() {
    this.clearIntroUi();
    this.onLinesDone();
  }
  clearIntroUi() {
    this.introActive = false;
    document.body.classList.remove("intro-on");
    this.introIndex = 0;
    this.introTimer = 0;
  }
  // 住民说的话配住民的头像，其余配主角
  _linePortrait(line) {
    const src = line.folk ? folkPortrait(line.folk, FOLK[line.folk]) : heroIdentity(this.game).portrait;
    if (!this.lineImages.has(src)) this.lineImages.set(src, Object.assign(new Image(), { src }));
    const img = this.lineImages.get(src);
    return img.complete && img.naturalWidth > 0 ? img : null;
  }
  // 只在远离同一个静止目标时提醒。短暂绕障、后撤一小步、换目标都不算走反。
  _trackCourse(dt) {
    const a = this.adv, p = this.game.player;
    if (a.map.id !== "city" || a.save.ch1Done || a.lesson.active || a.down > 0 || a.fight.running || a.fighting) {
      this.course = null;
      return;
    }
    if (a.isModalOpen() || a.abyssFall.playerFall) return;
    const goal = a.story.spot;
    if (!goal) { this.course = null; return; }
    const distance = this.way?.length ?? Math.hypot(goal.x - p.x, goal.y - p.y); // 按要走的路算：绕路不算走反
    const c = this.course;
    if (!c || c.x !== goal.x || c.y !== goal.y || c.step !== a.save.ch1Step) {
      this.course = { x: goal.x, y: goal.y, step: a.save.ch1Step, closest: distance, farthest: distance, previous: distance, elapsed: 0, away: false };
      return;
    }
    // 玩家出生、瞬移和测试切场景不属于走错方向。
    const change = distance - c.previous;
    c.previous = distance;
    if (Math.abs(change) > 100) { this.course = null; return; }
    c.elapsed = change > 0.1 ? c.elapsed + dt : Math.max(0, c.elapsed - dt);
    c.closest = Math.min(c.closest, distance);
    if (c.away) {
      c.farthest = Math.max(c.farthest, distance);
      if (distance < 145 || c.farthest - distance > 95) {
        c.away = false; c.closest = distance;
      }
    } else if (c.elapsed >= 0.48 && distance > 260 && distance - c.closest >= 225) {
      c.away = true; c.farthest = distance;
    }
  }

  get offCourse() {
    const a = this.adv, c = this.course;
    return !!c?.away && c.step === a.save.ch1Step && !a.blocksCombatInput && !a.abyssFall.playerFall &&
      !a.fight.running && !a.fighting && !a.lesson.active && !this.game.duelIntro?.active;
  }

  _drawTurn(ctx, w, h, obj, way = obj.target) {
    const p = this.game.player, dx = way.x - p.x, dy = way.y - p.y;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const dir = horizontal ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
    const where = { left: "左", right: "右", up: "上", down: "下" }[dir];
    const goal = obj.mark?.name || obj.title;
    const text = `${goal}在${where}方　按 ${actionLabel(dir)} 折返`;
    ctx.save();
    const scale = Math.max(1, Math.min(1.6, h / 820));
    ctx.translate(w / 2, h * 0.25);
    ctx.scale(scale, scale);
    ctx.textBaseline = "middle"; ctx.font = `850 19px ${FONT}`; ctx.textAlign = "left";
    const width = Math.min(ctx.measureText(text).width, w / scale - 120);
    ctx.transform(1, 0, -0.23, 1, 0, 0);
    ctx.fillStyle = "#060b1bee"; ctx.fillRect(-width / 2 - 42, -20, width + 65, 40);
    ctx.fillStyle = GOLD; ctx.fillRect(-width / 2 - 46, -20, 4, 40);
    ctx.transform(1, 0, 0.23, 1, 0, 0);
    ctx.fillStyle = "#fff9ef"; ctx.fillText(text, -width / 2 + 4, 1, width);
    ctx.translate(-width / 2 - 20, 0); ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-9, -10);
    ctx.lineTo(-4, 0); ctx.lineTo(-9, 10); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  update(realDt) {
    this.hush = Math.max(0, this.hush - realDt);
    if (!this.introActive) { this._trackCourse(realDt); return; }
    const g = this.game, p = g.player, start = this.adv?.map?.start;
    const movedAway = p && start && Math.hypot(p.x - start.x, p.y - start.y) > 200;
    // 移动/攻击/冲刺/弹反/点击或瞬移离场都可跳过，不卡住老玩家与回归测试
    if (this.isOpening && (movedAway || (g.keys && g.keys.size > 0) || g.lmbDown || (g.buffers && (g.buffers.slash > 0 || g.buffers.dash > 0 || g.buffers.parry > 0 || g.buffers.ult > 0)))) {
      this.skipIntro();
      this.hushDash();
      return;
    }
    this.introTimer += realDt;
    if (this.introTimer >= this.introDuration) this.advanceIntro();
  }
  drawIntro(ctx, w, h) {
    if (!this.introActive) return;
    const line = this.lines[this.introIndex];
    const heroImg = this._linePortrait(line);
    ctx.save();
    if (!this.shade || this.shade.height !== h || this.shade.ctx !== ctx) {
      const paint = ctx.createLinearGradient(0, 0, 0, h);
      paint.addColorStop(0, "rgba(4,7,16,0.18)");
      paint.addColorStop(0.55, "rgba(4,7,16,0.22)");
      paint.addColorStop(1, "rgba(3,5,12,0.92)");
      this.shade = { ctx, height: h, paint };
    }
    ctx.fillStyle = this.shade.paint; ctx.fillRect(0, 0, w, h);
    const scale = Math.min(1.32, Math.max(1, h / 960));
    const width = Math.min(880, (w - 70) / scale);
    ctx.font = `600 19px ${FONT}`;
    const lines = wrapLines(ctx, line.text, width - 218);
    const height = 158 + Math.max(0, lines.length - 2) * 27;
    ctx.translate((w - width * scale) / 2, h - (height + 40) * scale);
    ctx.scale(scale, scale);
    const hero = heroIdentity(this.game);
    const speaking = !line.folk && line.who === INTRO_LINES[0].who;
    drawSpeech(ctx, {
      width, height, lines, image: heroImg, name: speaking ? hero.name : line.who,
      accent: line.folk ? FOLK[line.folk].hat || GOLD : speaking ? CYAN : GOLD,
      index: this.introIndex, count: this.lines.length, opening: this.isOpening,
    });
    ctx.restore();
  }

  // ---------- 唯一主目标 ----------
  buildObjective() { this.objective = buildObjective(this.adv); return this.objective; }

  // 照着走不会撞墙、不会掉下去的方向：{ x, y } 是眼前该去的拐弯处，length 是走过去一共多远。没有目标时是 null
  get way() {
    const { adv, game } = this, { map, save } = adv, p = game.player, target = (this.objective || this.buildObjective()).target;
    if (!target) return null;
    const now = game.time, old = this.route, same = old && old.map === map && Math.hypot(old.to.x - target.x, old.to.y - target.y) < 30;
    if (!same || now < old.at || now - old.at >= ROUTE_EVERY) {
      const shut = map.id === "city" ? (x, y) => !!map.play?.isShortcutClosed?.(adv, x, y, SHUT_ROOM) || !!adv.wallBreaker?.isWallClosed?.(adv, x, y, SHUT_ROOM) : undefined, straight = Math.hypot(target.x - p.x, target.y - p.y);
      const turn = wayTo(map, p, target, shut, `${save.shortcuts?.length || 0}|${save.brokenWalls?.length || 0}`) || { x: target.x, y: target.y, length: straight, direct: true };
      this.route = { ...turn, rest: turn.length - Math.hypot(turn.x - p.x, turn.y - p.y), at: now, map, to: target };
    }
    const { x, y, rest, direct } = this.route;
    return { x, y, direct, length: Math.hypot(x - p.x, y - p.y) + rest };
  }
  _straightTo({ x, y }) { const p = this.game.player; return { x, y, direct: true, length: Math.hypot(x - p.x, y - p.y) }; } // 打架时目标就是眼前那几个，不用绕路

  drawBelow(ctx, t) {
    if (this.introActive) return;
    const obj = this.buildObjective();
    const target = obj?.target;
    if (!target) return;
    const adv = this.adv;
    if (adv.fighting || adv.fight.running || adv.pathTrial?.running || adv.rematch?.running || adv.mapOpen || !adv.view.sees(target.x, target.y, 220)) return; // 已经打起来了，不用在敌人身上再套一个圈
    ctx.save();
    ctx.strokeStyle = "#f5c451"; ctx.lineWidth = 3;
    const k = (t * 0.8) % 1;
    ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(target.x, target.y, 24 + k * 42, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
    drawGuideMarker(ctx, target.x, target.y - this._rise(obj) + Math.sin(t * 4) * 5, "main", 10);
    ctx.restore();
  }

  get cardBottom() { return this.card.bottom; }
  /** 顶上的横幅从哪里往下放，才不压着左上角的字 */
  below(y) { return Math.max(y, this.card.bottom + 14); }

  // 左上角的目标、目标头上的名字、屏幕边上的箭头
  drawScreen(ctx, w, h) {
    if (this.introActive) return;
    const adv = this.adv, g = this.game;
    if (adv.mapOpen || adv.shop?.open || adv.down > 0 || adv.dialogue?.open || adv.smithy?.open || adv.sideQuests?.boardOpen) return;
    const obj = this.buildObjective(), way = obj.target ? (adv.fight.running ? this._straightTo(obj.target) : this.way) : null, lost = this.offCourse && obj.phase === "chapter1" && obj.target;
    this.card.draw(ctx, w, h, adv, obj, way);
    this._makeRoom(h);
    if (lost && g.mode === "playing" && g.prompts.lets("turn", adv)) this._drawTurn(ctx, w, h, obj, way);
    if (!way || adv.fighting || adv.pathTrial?.running || adv.rematch?.running) return;
    const area = safeArea(w, h, this.card, adv.map.H * Math.min(230, w * 0.18) / adv.map.W);
    const shown = !adv.fight.running && drawLabel(ctx, g, obj, this._rise(obj), area), p = g.player;
    if (lost || way.length < NEAR_TARGET || (shown && way.direct)) return;
    if (shown && this._turnBetween(way, obj.target) < BEHIND && way.length < 420) return;
    if (!shown && adv.fight.running && way.length < 260) return;
    drawPointer(ctx, g, obj, way, area);
  }
  // 网页画的大横幅（拿到钥匙、升级）也从这块字下面开始
  _makeRoom(h) {
    const top = Math.round(this.below(h * 0.11));
    if (top === this.bannerTop) return;
    this.bannerTop = top; document.documentElement.style.setProperty("--banner-top", `${top}px`);
  }
  _turnBetween(a, b) { const p = this.game.player, d = Math.atan2(a.y - p.y, a.x - p.x) - Math.atan2(b.y - p.y, b.x - p.x); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); }
  _rise(obj) { return /_task$/.test(obj.phase) && !obj.destination ? taskRise(this.adv.map.id) : obj.mark?.rise ?? 44; }
}
