// 工坊里的「新手引导」：一块空地上练五招，每招做到一次就往下走，不会倒下，卡久了能只跳过那一步。
// 底下那行提示和城里的木人教学共用（src/world/lesson-line.js）。右键教什么跟着兵器走，所以靶机是真的扑过来：弹开也好、用自己的招式打断也好，都算
import { iconSvg } from "./icons.js";
import { STEP } from "./content/dagger-step.js";
import { PUNCH } from "./content/gauntlet-punch.js";
import { createEnemy } from "./enemies.js";
import { actionLabel } from "./settings.js";
import { drawGroundRing, drawLessonLine } from "./world/lesson-line.js";
import { RIGHT_STEPS, STEPS as LESSON } from "./world/lesson-steps.js";

const SAVE_KEY = "starblade_tutorial_v1", REWARD = 50, CYAN = "#38f2ff";
const NEXT_DELAY = 0.75, STUCK = 20, SKIP_HOLD = 1.2; // 秒：做到以后多久换下一招、卡多久能跳过这一步、长按多久全部跳过
const START = { x: 0.36, y: 0.52 }, NEAR = 0.16, FAR = 0.3; // 场地宽高的比例
const RING = 46, ENDLESS = 9999;
const SLOW_WINDUP = 0.9, OPEN = 3; // 靶机蓄力、破防后露出破绽，都比实战长，看得清
const SHOT = { every: 1.7, speed: 240, r: 9, color: "#ff9f1c" };

const LEFT_CLICK = { bow: ["按住左键", "拉满弓再松手，射倒靶机"], chainsaw: ["按住左键", "靠近靶机，别松手，一直锯"] };
const isOpen = e => e.breakDuration > 0 && e.stunTimer > 0;
// 练的时候右键不用等：冷却清掉，影步次数和拳劲补上
function refill(p) {
  for (const s of Object.values(p)) if (s?.readyAt > 0) s.readyAt = -Infinity;
  if (p.shadowStep) p.shadowStep.charges = STEP.charges;
  if (p.gauntletFury) p.gauntletFury.ki = Math.max(p.gauntletFury.ki, PUNCH.tiers[0].ki);
}

// enter 摆好这一招要用的东西，update 每一帧看着，tip 是底下那句话。做到了由 score 记
const STEPS = [
  {
    id: "move", done: "到达光圈",
    enter(t) { t.ring = { x: t.game.arenaW * 0.56, y: t.game.arenaH * 0.5 }; },
    update(t) { if (t.away(t.ring) < RING + 12) t.score(); },
    tip: () => ({ keys: ["up", "left", "down", "right"].map(actionLabel), text: "走到光圈里" }),
  },
  {
    id: "slash", done: "打倒了",
    enter(t) { t.spawn("rusher", 0.13, { hp: 70 }); },
    update(t) { for (const e of t.game.enemies) { e.stateTimer = 2; e.vx *= 0.85; e.vy *= 0.85; } }, // 站着挨打
    tip(t) { const [key, text] = LEFT_CLICK[t.weapon.id] || ["左键", "靠近靶机，连着打"]; return { keys: [key], text }; },
  },
  {
    id: "parry", done: "打断了，它晕住了",
    enter(t) { t.spawn("rusher", NEAR); },
    update(t) {
      refill(t.game.player);
      for (const e of t.game.enemies) {
        if (e.state === "windup" && !e.slowed) e.stateTimer = SLOW_WINDUP;
        e.slowed = e.state === "windup";
      }
    },
    tip(t) {
      const { keys, text } = RIGHT_STEPS[t.weapon.id]?.lunge || LESSON.lunge, now = t.game.enemies.some(e => e.state === "windup");
      return { keys: t.stuck ? [...keys(), actionLabel("parry")] : keys(), tone: now ? "now" : "", text };
    },
  },
  {
    id: "graze", done: "擦身闪过，时间变慢",
    enter(t) { t.spawn("spread", FAR); t.reload = 0.6; },
    update(t, dt) {
      const g = t.game, e = g.enemies[0], p = g.player;
      if (!e) return;
      e.vx = e.vy = 0; e.stateTimer = ENDLESS;
      if ((t.reload -= dt) > 0) return;
      t.reload = SHOT.every;
      g.spawnBullet(e.x, e.y, Math.atan2(p.y - e.y, p.x - e.x), SHOT.speed, 0, SHOT.color, SHOT.r);
      g.audio.playEnemyShoot();
    },
    tip: () => ({ keys: [actionLabel("dash")], text: "子弹飞到身边再冲刺，贴着它闪开" }),
  },
  {
    id: "finisher", done: "终结了",
    enter(t) { t.spawnElite(); },
    update(t) {
      const e = t.game.enemies[0];
      if (!e) { t.spawnElite(); return; } // 没终结就打倒了，换一台
      e.hp = Math.max(e.hp, 120);
      if (isOpen(e)) { if (!e.opened) e.stunTimer = e.breakDuration = OPEN; } else e.stateTimer = Math.max(e.stateTimer, 0.9);
      e.opened = isOpen(e);
    },
    tip: t => (t.game.enemies.some(isOpen) ? { keys: [actionLabel("finisher")], tone: "now", text: "它露出破绽了，贴近终结它" } : { keys: [LEFT_CLICK[t.weapon.id]?.[0] || "左键"], text: "连着打，打空它脚下那条蓝色的韧性条" }),
  },
];
export const TUTORIAL_STEPS = STEPS.map(({ id }) => id);

export class CombatTutorial {
  constructor(game) {
    this.game = game;
    game.tutorial = this; // 练习时别的提示牌都收起来（prompt-board.js）
    this.active = this.completed = this.starting = false;
    this.stepIdx = 0; this.age = 0; this.wait = 0; this.reload = 0;
    this.held = null; // 回车按住多久了，没按就是 null
    this.ring = null;
    this.done = this._load(); // 以前练过没有：星尘只给一次
    this.justDone = false; // 这次打开游戏每招都亲手练过：进城不用从走路教起。换个人重新开始就照常教
    this._mountButton();
    this._listen();
  }

  get weapon() { return this.game.weapon; }
  get stepId() { return STEPS[this.stepIdx].id; }
  get stuck() { return this.age > STUCK; }
  away({ x, y }) { return Math.hypot(this.game.player.x - x, this.game.player.y - y); }

  _load() {
    try { return !!JSON.parse(localStorage.getItem(SAVE_KEY))?.done; } catch { return false; } // 记录坏了就当没做过
  }

  _saveDone() {
    this.done = true;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ done: true, completedAt: Date.now() })); } catch { /* 存不进去也不影响这次练习，下次再问一遍 */ }
    this._labelButton();
  }

  _mountButton() {
    const row = document.querySelector(".title-btns");
    if (!row || document.getElementById("btn-tutorial")) return;
    this.button = Object.assign(document.createElement("button"), { id: "btn-tutorial", type: "button", className: "btn-secondary" });
    this.button.addEventListener("click", () => this.start());
    row.appendChild(this.button);
    this._labelButton();
  }

  _labelButton() {
    if (this.button) this.button.innerHTML = `${iconSvg("blade")} 新手引导${this.done ? "" : ` <b style="color:#ffcf5c">+${REWARD} ✦</b>`}`;
  }

  _listen() {
    const { events } = this.game, on = (id, fn) => events.on(id, d => { if (this.active) fn(d); });
    on("step", ({ dt, realDt }) => this.update(dt, realDt));
    on("draw:ground", ({ ctx }) => { if (this.stepId === "move" && !this.completed) drawGroundRing(ctx, this.ring.x, this.ring.y, RING, this.game.time, CYAN, "#26ddff26"); });
    on("draw:overlay", ({ ctx }) => this._drawLine(ctx));
    on("before:advance", d => { d.handled = true; }); // 靶场空了会自己放怪，练习的时候不要
    on("start", () => { if (!this.starting) this.stop(false); });
    on("title", () => this.stop(false));
    for (const [event, id] of [["kill", "slash"], ["parry", "parry"], ["dodge", "graze"], ["finisher:execute", "finisher"]]) on(event, () => { if (this.stepId === id) this.score(); });

    const listening = e => this.active && this.game.mode === "playing" && e.code === "Enter";
    window.addEventListener("keydown", e => {
      if (!listening(e)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) this.held = 0;
    }, true);
    window.addEventListener("keyup", e => { // 按着的时候暂停了，松开也要算松开，不然回来会自己跳过
      if (!this.active || e.code !== "Enter" || this.held === null) return;
      this.held = null;
      if (this.game.mode === "playing") this.confirm();
    }, true);
    window.addEventListener("blur", () => { this.held = null; });
  }

  start() {
    const g = this.game;
    window.__STARBLADE_HORDE__?.stop?.(false);
    window.__STARBLADE_BOSSRUSH__?.abort?.();
    this.starting = true;
    try { g.startRun(true); } finally { this.starting = false; }
    document.getElementById("sandbox-bar")?.classList.add("hidden");
    document.body.classList.add("lesson-on"); // 和木人教学一样，画面上只留一句话
    Object.assign(g, { pillars: [], barrels: [] });
    Object.assign(g.player, { x: g.arenaW * START.x, y: g.arenaH * START.y, energy: 0 });
    this.active = true; this.completed = this.skipped = false; this.held = null;
    this._enter(0);
  }

  stop(returnHome = true) {
    if (!this.active) return;
    this.active = this.completed = false;
    document.body.classList.remove("lesson-on");
    if (returnHome) this.game.returnToTitle();
  }

  skip() {
    if (!this.active) return;
    this.stop(true);
    this.game.ui?.showToast?.("新手引导先跳过了", "想练的时候，星刃工坊的「强化与玩法」里还有");
  }

  _enter(idx) {
    const g = this.game;
    this.age = this.wait = 0;
    Object.assign(g, { enemies: [], mines: [], hazards: [] });
    g._clearBullets();
    if (idx >= STEPS.length) { this._finish(); return; }
    this.stepIdx = idx;
    Object.assign(g.player, { hp: g.player.maxHp, stamina: g.player.maxDashes, parryCd: 0 });
    STEPS[idx].enter(this);
  }

  // away：离主角多远，按场地宽度算。放在主角右边，右边不够就放左边
  spawn(type, away, { hp = ENDLESS, ...opts } = {}) {
    const g = this.game, { x, y } = g.player, gap = away * g.arenaW, side = x + gap < g.arenaW - 120 ? 1 : -1;
    const e = createEnemy(type, x + side * gap, Math.max(140, Math.min(g.arenaH - 140, y)), 1, opts);
    e.hp = e.maxHp = hp;
    g.enemies.push(e);
    g.vfx.addRing(e.x, e.y, 70, CYAN, 4, 0.3);
    return e;
  }
  spawnElite() { Object.assign(this.spawn("rusher", 0.18, { hp: 460, elite: true, affixId: "frenzied" }), { speed: 45, guard: 3 }); }

  score() {
    if (this.wait > 0 || this.completed) return;
    this.wait = NEXT_DELAY;
    this.game.audio.playPickup(true);
  }

  _finish() {
    const g = this.game, first = !this.done && !this.skipped;
    this.completed = true;
    this.note = this.skipped ? "跳过的招，进城以后木人还会教" : first ? `五招都会了 · 星尘 +${REWARD}` : "五招都会了";
    if (!this.skipped) { this.justDone = true; this._saveDone(); }
    if (first) { g.meta.addShards(REWARD); g.ui.syncMeta(g.meta); }
    g.audio.playSynergy();
  }

  // 短按回车（手柄是 A 和 Y）：练完了就进城，卡久了只跳过这一步
  confirm() {
    if (this.completed) { this.stop(true); document.getElementById("btn-adventure").click(); }
    else if (this.stuck && this.wait <= 0) { this.skipped = true; this._enter(this.stepIdx + 1); }
  }

  update(dt, realDt) {
    const g = this.game, p = g.player;
    if (this.held !== null && !this.completed && (this.held += realDt) >= SKIP_HOLD) { this.skip(); return; }
    if (p.hp < p.maxHp * 0.6) p.hp = p.maxHp; // 练习不会倒下
    window.__STARBLADE_COMPANION__?.rest();
    if (this.completed) return;
    if (this.wait > 0) { if ((this.wait -= realDt) <= 0) this._enter(this.stepIdx + 1); return; }
    this.age += realDt;
    STEPS[this.stepIdx].update(this, dt);
  }

  _line() {
    const step = STEPS[this.stepIdx];
    if (this.completed) return { keys: [{ text: "回车" }], text: "进入裂渊城", above: this.note, corner: window.__STARBLADE_GAMEPAD__?.getStatus().connected ? "手柄按 A 也行    想回标题按 Esc" : "想回标题按 Esc" };
    const corner = `${this.stepIdx + 1} / ${STEPS.length}    长按回车跳过引导`, held = this.held === null ? null : Math.min(1, this.held / SKIP_HOLD);
    if (this.wait > 0) return { text: step.done, tone: "done", corner, held };
    const { keys, ...tip } = step.tip(this);
    return { ...tip, keys: keys.map(text => ({ text })), below: this.stuck ? "不想练这个？按一下回车跳过这一步" : "", corner, held };
  }

  _drawLine(ctx) {
    const g = this.game, k = ctx.canvas.width / g.viewW;
    ctx.save();
    ctx.setTransform(k, 0, 0, k, 0, 0); // 这里的画布跟着镜头走，换回屏幕坐标
    drawLessonLine(ctx, g.viewW, g.viewH, this._line());
    ctx.restore();
  }
}
