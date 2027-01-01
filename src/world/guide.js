import { characterStore } from "../characters.js";
import { drawSpeech, objectiveFrame, FONT, GOLD, MINT, CYAN } from "./guide-panels.js";
import { controlHint, actionLabel } from "../settings.js";
// V0088 任务与目标指引：开场四句话（可跳过）、唯一主目标卡（含去哪/怎么做/完成后）、
// 第一章之后自动接第二章「四钥八封」与王座决战；支线与街头事件明确标为可选；路标/小地图/大地图/教学统一图标与说法。
import { KEYS, THRONE, FOLK } from "./city-data.js";
import { regions } from "./region.js";
import { nextCrossing } from "./crossings.js";
import { CHAPTER_1_STEPS } from "./story-ch1.js";
import { fightHint } from "../content/right-hints.js";
import { nextSealRoute, wantsMoreSeals } from "./seal-route.js";
import { taskRise } from "./task-art.js";
import { freeGoal, hiddenPlace } from "./free-goals.js";
import { folkPortrait } from "./folk.js";
import { unit } from "../registry.js";
import { drawShapeCue } from "../a11y-shapes.js";
import { heroIdentity } from "../portraits.js";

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

export const GUIDE_LEGEND = Object.freeze([
  { kind: "main", color: "#f5c451", label: "主线目标（金色菱形）" },
  { kind: "optional", color: "#38f2ff", label: "可选目标（青色圆圈）" },
  { kind: "shrine", color: "#5ef2c2", label: "存档点（绿色方块）" },
  { kind: "gate", color: "#b58cff", label: "区域入口 / 城门（紫色三角）" },
  { kind: "shop", color: "#ffb347", label: "商店 / 修刀铺（琥珀六边）" },
  { kind: "danger", color: "#ff5a48", label: "危险预警（红色三角 + !）" },
  { kind: "parry", color: "#f5c451", label: "可用右键打断（金色菱形）" },
  { kind: "ally", color: "#5ef2c2", label: "友方 / 住民（青色方块 + 十字）" },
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

const PICK_UP = key => `首领倒下了，去捡起掉在地上的「${key.name}」`;
const CH1_OUTCOME = {
  save: "倒下后从这里满血起身",
  smith: "刀从此更锋利，之后有材料还能接着锻造",
  luo: "结识机修师阿洛，弄清四把钥匙与王座之门",
  shop: "带上装备，去灯笼主街帮忙",
  lantern: "点亮集市存档点，补给与复活点前移",
  duelist: "练熟看破，首领也会这一招",
  guards: "手下散了，刽子手才会露面",
  lord_harbor: "拿到第一把钥匙，开启地铁环线",
  lord_market: "拿到第二把钥匙，再往北就是熔炉区",
  forge_gate: "点亮熔炉存档点，缩短重跑路线",
  switch: "唤醒熔心监工，开启熔炉决战",
  lord_forge: "夺得火钥匙与永久能力「电磁抓钩」，解锁城外探索",
};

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
const SHADE_SOLID = 0.74;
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

const HUSH_SECONDS = 0.5; // 说完话以后这么久，还在连点的空格不算冲刺
const LINE_GUARD_SECONDS = 0.6; // 结局的对白刚换句时，收尾还在连点的键不算数
const SHORT_LAST_LINE = 0.4; // 最后一行不到这么宽就重新分行
const CARD_OPEN_SECONDS = 8, COMPACT_CARD_HEIGHT = 40, FIGHT_RANGE = 620;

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
    const distance = Math.hypot(goal.x - p.x, goal.y - p.y);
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

  _drawTurn(ctx, w, h, obj) {
    const p = this.game.player, target = obj.target;
    const dx = target.x - p.x, dy = target.y - p.y;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const dir = horizontal ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
    const where = { left: "左", right: "右", up: "上", down: "下" }[dir];
    const step = this.adv.story.current, spot = this.adv.story.spot;
    const goal = spot.lord ? spot.name : spot !== step ? "存档点" :
      ({ save: "存档点", luo: "阿洛", shop: "老陈", first_fight: "街头混混", guards: "雨港桥头", switch: "总闸" })[step.id] || obj.title.split(" · ")[0];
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

  // ---------- 唯一主目标卡 ----------
  buildObjective() {
    const adv = this.adv, g = this.game, p = g.player, map = adv.map, s = adv.save;
    const cityMode = map === adv.city || map.id === "city";
    const dist = t => t && Number.isFinite(t.x) && Number.isFinite(t.y) ? Math.round(Math.hypot(t.x - p.x, t.y - p.y) / 10) : null;
    let obj;
    if (adv.pathTrial?.running) obj = adv.pathTrial.goal;
    else if (cityMode) {
      if (adv.story?.isActive) {
        const cur = adv.story.current, { goal } = adv.story;
        const zone = map.area(cur.x, cur.y);
        const zoneName = map.info(zone)?.name || "裂渊城";
        const hint = fightHint(cur.id, g.weapon?.id) || goal.hint;
        const spot = adv.story.spot, target = { x: spot.x, y: spot.y }, status = adv.fight.status;
        obj = {
          kind: "main", phase: "chapter1",
          tag: `主线 第一章 · 第 ${cur.step} / ${CHAPTER_1_STEPS.length} 步`,
          title: spot.lord ? `捡起${spot.name}` : goal.title,
          where: `${zoneName}`,
          how: spot.lord ? PICK_UP(spot) : hint, status,
          outcome: CH1_OUTCOME[cur.id] || `获得 +${cur.reward} 星尘并推进主线`,
          reward: `+${cur.reward} 星尘`,
          target, distance: adv.fighting || adv.fight.running ? null : dist(target),
        };
      } else if (!s.done && s.keys.length < 4) {
        const key = KEYS.find(k => !s.keys.includes(k.id)) || KEYS[0];
        const zone = map.area(key.x, key.y);
        const zoneName = map.info(zone)?.name || "裂渊城";
        const lordName = unit(key.lord)?.name || "区域首领";
        const fallen = adv.droppedKey(key.id), target = { x: (fallen || key).x, y: (fallen || key).y };
        obj = {
          kind: "main", phase: "chapter2_keys",
          tag: "主线 第二章 · 四钥八封",
          title: fallen ? `捡起${key.name}` : `夺取钥匙：${key.name}`,
          where: `${zoneName}`,
          how: fallen ? PICK_UP(key) : `找到并击败镇守首领「${lordName}」，拾取掉落的「${key.name}」`,
          outcome: `钥匙进度 ${s.keys.length}/4，解锁对应城门与通往城外的路`,
          reward: "钥匙 +1",
          target, distance: dist(target),
        };
      } else if (!s.done && s.seals.length < 8) {
        const route = nextSealRoute(map.id, s.seals), next = route?.goal || regions[0], via = route?.via || next;
        const gate = map.gates?.find(k => k.to === via.id) || null;
        const target = gate ? { x: gate.x, y: gate.y } : null;
        obj = {
          kind: "main", phase: "chapter2_seals",
          tag: `主线 第二章 · 四钥八封 · 封印 ${s.seals.length}/8`,
          title: `带回封印：${next.name}`,
          where: `城外 · ${next.name}`,
          how: via.id !== next.id ? `先进${via.name}，再从那里的门去${next.name}` : gate ? "从裂渊城对应城门进入，完成地图目标并击败首领，带走封印" : "从相邻区域或城门进入，完成地图目标并击败首领，带走封印",
          outcome: `封印进度 ${s.seals.length + 1}/8，集齐 8 道后王座之门开启`,
          reward: "封印 +1",
          target, distance: dist(target),
        };
      } else if (!s.done) {
        const target = { x: THRONE.x, y: THRONE.y };
        obj = {
          kind: "main", phase: "chapter2_throne",
          tag: "主线 第二章 · 王座决战",
          title: "王座之门 · 星渊巨像",
          where: "裂渊中枢 · 王座圆台",
          how: "走上王座圆台迎战星渊巨像；它会叫来你击败过的首领投影",
          outcome: "击败它，裂渊城安静下来，解锁自由探索与剩余收集",
          reward: "主线完成",
          target, distance: dist(target),
        };
      } else {
        const goal = freeGoal(adv);
        obj = { ...goal, distance: dist(goal.target) };
      }
    } else {
      const total = map.task?.at?.length || 0;
      const left = adv._tasks ? adv._tasks() : [];
      if (map.hidden) {
        if (total && left.length) {
          const target = left[0];
          obj = {
            kind: "main", phase: "hidden_task",
            tag: `隐藏区域 · ${map.name}`,
            title: `${map.task.label}（剩余 ${left.length} 处）`,
            where: map.name,
            how: (map.info?.().hint) || map.hint || "跟着金色菱形标记，按本地图的独有玩法完成机关",
            outcome: `完成「${map.task.label}」，揭开隐藏结局`,
            reward: "隐藏结局", target, distance: dist(target),
          };
        } else {
          const exit = map.gates?.find(k => k.to === "city" || adv._open(k)) || map.start;
          const target = exit ? { x: exit.x, y: exit.y } : null;
          obj = {
            kind: "free", phase: "hidden_done",
            tag: `隐藏区域 · ${map.name}`,
            title: "隐藏结局已揭开",
            where: "返回入口",
            how: "隐藏玩法已完成，可从任意已开启入口返回裂渊城或相邻区域",
            outcome: "隐藏见闻与地图记录永久保留",
            reward: "隐藏见闻", target, distance: dist(target),
          };
        }
      } else if (total && left.length) {
        const target = left[0];
        obj = {
          kind: "main", phase: "map_task",
          tag: `当前地图目标 · ${map.name}`,
          title: `${map.task.label}（剩余 ${left.length} 处）`,
          where: map.name,
          how: map.id === "garden" ? "打败星花旁的看守，再走近花心采下星花。" :
            map.id === "mirror" ? "打败看守，再靠近金色标记取得真名牌。" :
            map.info?.()?.hint || map.hint || `跟着金色菱形标记前往并完成「${map.task.label}」`,
          outcome: `完成后首领现身，击败夺取「${map.name}」封印`,
          reward: "封印 ×1",
          target, distance: dist(target),
        };
      } else if (!adv._has(map.id)) {
        const lord = map.lords[0];
        const lordName = unit(lord.lord)?.name || "区域首领";
        const fallen = adv.droppedKey(lord.id), target = { x: (fallen || lord).x, y: (fallen || lord).y };
        obj = {
          kind: "main", phase: "map_lord",
          tag: `当前地图目标 · ${map.name}`,
          title: fallen ? `捡起${map.name}的封印` : `击败首领：${lordName}`,
          where: map.name,
          how: fallen ? `首领倒下了，去捡起掉在地上的「${map.name}」封印` : "地图目标已完成，跟随金色菱形标记找到首领并击败它",
          outcome: `拾取「${map.name}」封印带回裂渊城`,
          reward: "封印 ×1",
          target, distance: adv.fighting ? null : dist(target),
        };
      } else {
        const stop = wantsMoreSeals(s) ? nextSealRoute(map.id, s.seals)?.via : null, onward = stop && stop.id !== "city" ? stop : null; // 下一站就在隔壁时直接过去，不用先回城
        const hidden = s.done && !stop ? hiddenPlace(adv) : null; // 封印拿齐以后，城外只剩暗门可找
        const gate = map.gates?.find(k => k.to === (onward?.id || "city")) || map.start;
        const target = gate ? { x: gate.x, y: gate.y } : null;
        obj = {
          kind: "main", phase: "map_done",
          tag: `当前地图目标 · ${map.name}`,
          title: onward ? `封印已到手 · 前往${onward.name}` : "封印已到手 · 返回裂渊城",
          where: onward ? onward.name : "回城城门",
          how: onward ? `跟着箭头走到通往${onward.name}的门，不用先回城` : "封印已取得，从城门返回裂渊城或继续探索本图",
          outcome: onward ? `进入${onward.name}，继续找下一道封印` : "回城后可前往下一个城外区域",
          reward: "已获得封印",
          target, distance: dist(target),
          ...(hidden && { ...hidden, kind: "free", tag: `自由探索 · ${map.name}`, distance: dist(hidden.target) }),
        };
      }
    }
    if (map.task?.kind === "strike" && (obj.phase === "map_task" || obj.phase === "hidden_task")) {
      const action = g.weapon?.id === "bow" ? "射中" : g.weapon?.id === "chainsaw" ? "用链锯击中" : "攻击";
      if (map.id === "park") obj.how = action + "戴金冠的红气球。普通气球能回复生命和能量。";
      if (map.id === "inkhall") obj.how = action + "金色标记，站在攻击留下的墨痕上躲避墨雨。";
      if (map.id === "lantern") obj.how = action + "岸边的灯，趁灯亮过桥。灯灭后可以再次点亮。";
      if (map.id === "power") obj.how = action + "高塔，留在亮处躲避雷击。";
    }
    // 跨岛时，眼前能走到的跳台或镜面才是行动目标。保留终点供地图标注。
    const crossing = nextCrossing(map, adv.hop?.to || p, obj.target);
    if (crossing) {
      const mirror = crossing.kind === "mirror";
      const action = mirror ? "先到镜面" : "先踩跳台";
      obj.destination = obj.target;
      obj.target = crossing;
      obj.distance = dist(crossing);
      obj.how = mirror ? "站上金色标记下的镜面，按 G 与倒影换位。" :
        "走上金色标记下的跳台，自动飞到对岸。不要朝深渊冲刺。";
      obj.title = action + " · " + obj.title;
    }

    // 可选内容只做一行说明，绝不抢主目标卡
    const opt = [], journal = actionLabel("journal"), chart = actionLabel("map");
    if (cityMode) {
      const sq = adv.sideQuests?.activeQuest;
      if (adv.pathTrial?.waiting) opt.push("街头剑客在集市南街等你");
      if (sq) opt.push(`支线「${sq.title}」[${journal}]`);
      if (adv.streetEvents?.active?.def?.name) opt.push(`街头事件「${adv.streetEvents.active.def.name}」`);
    }
    obj.optional = obj.kind === "free" ? `[${journal}] 全部委托 · [${chart}] 大地图` :
      opt.length ? `可选：${opt.join(" · ")}` : `可选：[${journal}] 支线委托 · 街头事件 · 收集`;
    obj.how = controlHint(obj.how || "");
    this.objective = obj;
    return obj;
  }

  drawBelow(ctx, t) {
    if (this.introActive) return;
    const obj = this.buildObjective();
    const target = obj?.target;
    if (!target) return;
    const adv = this.adv;
    if (adv.fighting || adv.fight.running || adv.mapOpen || !adv.view.sees(target.x, target.y, 220)) return; // 已经打起来了，不用在敌人身上再套一个圈
    ctx.save();
    ctx.strokeStyle = "#f5c451"; ctx.lineWidth = 3;
    const k = (t * 0.8) % 1;
    ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(target.x, target.y, 24 + k * 42, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
    const rise = /_task$/.test(obj.phase) && !obj.destination ? taskRise(adv.map.id) : 44;
    drawGuideMarker(ctx, target.x, target.y - rise + Math.sin(t * 4) * 5, "main", 10);
    ctx.restore();
  }

  // 目标刚换时展开讲清楚；平时和打架时只留一行，鼠标移上去再展开
  _cardOpen(obj, x, y, width) {
    const g = this.game, now = g.time, p = g.player;
    const identity = obj.phase + "/" + obj.tag + "/" + obj.title;
    if (this.cardTitle !== identity || now < this.cardSince) {
      this.cardTitle = identity;
      this.cardSince = now;
      this.cardBottom = y + COMPACT_CARD_HEIGHT;
    }
    // Keep it open when the cursor moves down to read the instructions.
    if (g.mouseX > x && g.mouseX < x + width && g.mouseY > y &&
        g.mouseY < Math.max(y + COMPACT_CARD_HEIGHT, this.cardBottom || 0)) return true;
    const fighting = g.enemies.some(e => (e.alert || !e.post) && Math.hypot(e.x - p.x, e.y - p.y) < FIGHT_RANGE);
    return !fighting && now - this.cardSince < CARD_OPEN_SECONDS;
  }

  // 左上角一行字：去哪、还有多远。目标刚换时多说一句怎么做，几秒后收起。没有框
  drawScreen(ctx, w, h) {
    if (this.introActive) return;
    const adv = this.adv;
    if (adv.mapOpen || adv.shop?.open || adv.down > 0 || adv.dialogue?.open || adv.smithy?.open || adv.sideQuests?.boardOpen) return;
    const obj = this.buildObjective();
    if (!obj) return;
    const turn = this.offCourse && obj.phase === "chapter1" && obj.target;
    if (turn && this.game.mode === "playing" && this.game.prompts.lets("turn", adv)) this._drawTurn(ctx, w, h, obj);
    const x = 30, y = 26, width = Math.min(440, w * 0.36), open = this.cardOpen = !turn && this._cardOpen(obj, x, y, width), accent = obj.kind === "free" ? MINT : GOLD;
    ctx.save();
    ctx.font = `500 14px ${FONT}`;
    const how = open ? wrapLines(ctx, obj.how, width - 30).slice(0, 2) : [], howW = Math.max(0, ...how.map(line => ctx.measureText(line).width));
    const aside = obj.status || (obj.distance != null ? `距目标 ${obj.distance} 米` : "");
    ctx.font = `700 13px ${FONT}`; const asideW = aside ? ctx.measureText(aside).width + 12 : 0;
    ctx.font = `800 17px ${FONT}`; const titleW = Math.min(width - 90, ctx.measureText(obj.title).width);
    drawShade(ctx, 0, y - 20, (x + 24 + Math.max(howW, titleW + asideW)) / SHADE_SOLID, 66 + how.length * 22);
    ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.shadowColor = "rgba(0,0,0,0.9)"; ctx.shadowBlur = 6;
    drawGuideMarker(ctx, x + 7, y + 8, obj.kind === "free" ? "shrine" : "main", 6);
    ctx.font = `800 17px ${FONT}`; ctx.fillStyle = "#ffffff"; ctx.fillText(obj.title, x + 24, y + 9, width - 90);
    if (aside) { ctx.font = `700 13px ${FONT}`; ctx.fillStyle = accent; ctx.fillText(aside, x + 36 + titleW, y + 9); }
    this.cardBottom = y + 24;
    if (open) {
      ctx.font = `500 14px ${FONT}`; ctx.fillStyle = "rgba(255,255,255,0.82)";
      how.forEach((line, i) => ctx.fillText(line, x + 24, y + 34 + i * 20));
      this.cardBottom = y + 34 + how.length * 20;
    }
    ctx.restore();
  }
}
