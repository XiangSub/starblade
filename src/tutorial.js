// V0061: Interactive 3-Minute Combat Tutorial (Move -> Combo Slash -> Parry -> Graze Slow-Mo -> Guard Break & X Finisher)
// Self-contained module with zero edits to game.js/enemies.js/index.html; uses vector SVG icons from icons.js.

import { iconSvg } from "./icons.js";
import { createEnemy, createStageTerrain } from "./enemies.js";

const TUT_SAVE_KEY = "starblade_tutorial_v1";

export const TUTORIAL_STEPS = [
  {
    id: "move",
    title: "步骤 1/5 · 霓虹走位",
    icon: "sprint",
    color: "#38f2ff",
    hint: "使用 W A S D 或方向键，依次抵达场上两个青色全息信标。",
    goalText: s => `抵达信标 ${s.waypointsHit} / 2`,
  },
  {
    id: "slash",
    title: "步骤 2/5 · 兵器三段连斩",
    icon: "blade",
    color: "#38f2ff",
    hint: "移动鼠标瞄准训练靶机，按住鼠标左键打出连斩并击破 2 台靶机。",
    goalText: s => `击破靶机 ${s.stepKills} / 2`,
  },
  {
    id: "parry",
    title: "步骤 3/5 · 弹反劈弹",
    icon: "parry",
    color: "#f5c451",
    hint: "金色菱形能量球靠近身前光环时，按下 鼠标右键 或 E 将其劈回！成功瞬间刷新冷却。",
    goalText: s => `成功弹反 ${s.stepParries} / 2`,
  },
  {
    id: "graze",
    title: "步骤 4/5 · 残影擦弹慢放",
    icon: "dodge",
    color: "#c084fc",
    hint: "炮台发射的红色三角弹幕临近时，按 空格 (Space) 或 Shift 贴身冲刺擦过，触发子弹时间！",
    goalText: s => `擦弹慢放 ${s.stepDodges} / 1`,
  },
  {
    id: "finisher",
    title: "步骤 5/5 · 破防与 X 终结斩",
    icon: "clash",
    color: "#ff3b6b",
    hint: "用左键重击或弹反打空精英怪脚下韧性条使其破防，贴近后按 [X] 发动黄金终结斩！",
    goalText: s => `破防终结 ${s.stepFinishers} / 1`,
  },
];

const TUT_CSS = `
.sbtut-card{
  position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:34;
  width:min(620px,92vw);padding:12px 16px;border-radius:16px;
  background:rgba(8,14,26,.94);border:1.5px solid rgba(56,242,255,.55);
  box-shadow:0 18px 46px rgba(0,0,0,.72),0 0 28px rgba(56,242,255,.22);
  color:#eef6ff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
  display:none;flex-direction:column;gap:8px;backdrop-filter:blur(12px);
}
.sbtut-card.show{display:flex}
.sbtut-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.sbtut-head{display:flex;align-items:center;gap:9px}
.sbtut-ic{width:28px;height:28px;border-radius:8px;background:rgba(56,242,255,.14);border:1px solid rgba(56,242,255,.4);display:flex;align-items:center;justify-content:center;color:#38f2ff;flex:none}
.sbtut-ic .ic{width:18px;height:18px}
.sbtut-title{font-size:15px;font-weight:900;letter-spacing:.03em;color:#fff}
.sbtut-goal{font-size:12px;font-weight:900;padding:3px 10px;border-radius:999px;background:rgba(245,196,81,.16);color:#f5c451;border:1px solid rgba(245,196,81,.4);white-space:nowrap}
.sbtut-hint{font-size:12.5px;color:#cbd5e1;line-height:1.45}
.sbtut-foot{display:flex;align-items:center;justify-content:space-between;gap:10px}
.sbtut-dots{display:flex;gap:6px;flex:1}
.sbtut-dot{height:5px;flex:1;border-radius:99px;background:rgba(255,255,255,.12);transition:background .2s}
.sbtut-dot.done{background:#1ed760}
.sbtut-dot.cur{background:#38f2ff;box-shadow:0 0 10px #38f2ff}
.sbtut-actions{display:flex;gap:6px}
.sbtut-btn{
  border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:4px 10px;
  background:rgba(255,255,255,.06);color:#cbd5e1;font-size:11.5px;font-weight:800;cursor:pointer;
}
.sbtut-btn:hover{border-color:#38f2ff;color:#fff}
.sbtut-btn.primary{background:linear-gradient(135deg,#38f2ff,#17b8ff);border-color:transparent;color:#041019}
.sbtut-title-btn{display:inline-flex;align-items:center;gap:6px}
.sbtut-title-btn .ic{width:14px;height:14px}
`;

export class CombatTutorial {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.completed = false;
    this.stepIdx = 0;
    this.stepElapsed = 0;
    this.fireTimer = 0;
    this.waypoints = [];
    this.waypointsHit = 0;
    this.stepKills = 0;
    this.stepParries = 0;
    this.stepDodges = 0;
    this.stepFinishers = 0;
    this.baseParries = 0;
    this.baseDodges = 0;
    this.baseKills = 0;
    this.done = this._load();

    this._injectStyles();
    this._mountDom();
    this._mountTitleButton();
    this._hookLoop();
  }

  _load() {
    try {
      const raw = localStorage.getItem(TUT_SAVE_KEY);
      return raw ? !!JSON.parse(raw).done : false;
    } catch {
      return false;
    }
  }

  _saveDone() {
    this.done = true;
    try { localStorage.setItem(TUT_SAVE_KEY, JSON.stringify({ done: true, completedAt: Date.now() })); } catch {}
    this._updateTitleBtnLabel();
  }

  _injectStyles() {
    if (document.getElementById("sbtut-style")) return;
    const st = document.createElement("style");
    st.id = "sbtut-style";
    st.textContent = TUT_CSS;
    document.head.appendChild(st);
  }

  _mountDom() {
    if (document.getElementById("sbtut-card")) {
      this.card = document.getElementById("sbtut-card");
      return;
    }
    const card = document.createElement("div");
    card.id = "sbtut-card";
    card.className = "sbtut-card";
    document.body.appendChild(card);
    this.card = card;
  }

  _mountTitleButton() {
    const row = document.querySelector(".title-btns");
    if (!row || document.getElementById("btn-tutorial")) return;
    const btn = document.createElement("button");
    btn.id = "btn-tutorial";
    btn.type = "button";
    btn.className = "btn-secondary sbtut-title-btn";
    btn.addEventListener("click", () => this.start());
    const quitBtn = document.getElementById("btn-quit");
    if (quitBtn) row.insertBefore(btn, quitBtn);
    else row.appendChild(btn);
    this.titleBtn = btn;
    this._updateTitleBtnLabel();
  }

  _updateTitleBtnLabel() {
    if (!this.titleBtn) return;
    const tag = this.done ? "" : `<span class="btn-pill-tag" style="background:rgba(56,242,255,.18);color:#38f2ff">+50✦</span>`;
    this.titleBtn.innerHTML = `${iconSvg("blade")}<span>新手引导</span>${tag}`;
  }

  _hookLoop() {
    if (this.game.__SBTUT_HOOKED__) return;
    this.game.__SBTUT_HOOKED__ = true;

    const g = this.game;
    let startingSelf = false;
    const rawStart = this.start.bind(this);
    this.start = () => {
      startingSelf = true;
      try { rawStart(); } finally { startingSelf = false; }
    };

    if (g.events?.on) {
      g.events.on("step", ({ realDt }) => { if (this.active) this.update(realDt); });
      g.events.on("draw", ({ ctx, isBloom }) => { if (this.active) this.drawWorldGuides(ctx, isBloom); });
      g.events.on("start", () => { if (!startingSelf && this.active) this.stop(false); });
      g.events.on("title", () => { if (this.active) this.stop(false); });
      return;
    }

    const origStep = g._stepPlaying.bind(g);
    g._stepPlaying = realDt => {
      origStep(realDt);
      if (this.active) this.update(realDt);
    };

    const origDraw = g._drawHazardsAndPickups.bind(g);
    g._drawHazardsAndPickups = (ctx, isBloom) => {
      origDraw(ctx, isBloom);
      if (this.active) this.drawWorldGuides(ctx, isBloom);
    };

    const origStart = g.startRun.bind(g);
    g.startRun = (...args) => {
      if (!startingSelf && this.active) this.stop(false);
      return origStart(...args);
    };

    const origTitle = g.returnToTitle.bind(g);
    g.returnToTitle = (...args) => {
      if (this.active) this.stop(false);
      return origTitle(...args);
    };
  }

  start() {
    const g = this.game;
    window.__STARBLADE_HORDE__?.stop?.(false);
    window.__STARBLADE_BOSSRUSH__?.abort?.();
    this.active = true;
    this.completed = false;
    this.stepIdx = 0;

    g.startRun(true);
    g.sandbox = true;
    // Hide sandbox toolbar while guided tutorial runs
    document.getElementById("sandbox-bar")?.classList.add("hidden");
    const terrain = createStageTerrain("open_barrels", g.arenaW, g.arenaH);
    g.pillars = [];
    g.barrels = [];
    g.enemies = [];
    g.bullets = [];
    g.player.x = g.arenaW * 0.35;
    g.player.y = g.arenaH * 0.55;
    g.player.hp = g.player.maxHp;
    g.player.energy = 0;

    this._enterStep(0);
    this.card.classList.add("show");
  }

  stop(returnHome = true) {
    this.active = false;
    this.completed = false;
    this.waypoints = [];
    this.card?.classList.remove("show");
    if (returnHome) this.game.returnToTitle();
  }

  skip() {
    if (!this.active) return;
    this.game.ui?.showToast?.("已跳过新手引导", "随时可在标题页点击「新手引导」重温教学", "#94a3b8");
    this.stop(true);
  }

  _enterStep(idx) {
    const g = this.game;
    this.stepIdx = idx;
    this.stepElapsed = 0;
    this.fireTimer = 0.55;
    this.waypoints = [];
    this.waypointsHit = 0;
    this.stepKills = 0;
    this.stepParries = 0;
    this.stepDodges = 0;
    this.stepFinishers = 0;
    this.baseParries = g.stats.parries;
    this.baseDodges = g.stats.perfectDodges;
    this.baseKills = g.stats.kills;

    g.enemies = [];
    g.bullets = [];
    g.mines = [];
    g.hazards = [];
    g.player.hp = g.player.maxHp;
    g.player.dashes = g.player.maxDashes;
    g.player.parryCd = 0;
    g.audio?.playUpgradePick?.();

    const step = TUTORIAL_STEPS[idx];
    if (!step) {
      this._finishTutorial();
      return;
    }

    if (step.id === "move") {
      g.player.x = g.arenaW * 0.35;
      g.player.y = g.arenaH * 0.55;
      this.waypoints = [
        { x: g.arenaW * 0.58, y: g.arenaH * 0.42, r: 58, hit: false },
        { x: g.arenaW * 0.68, y: g.arenaH * 0.66, r: 58, hit: false },
      ];
    } else if (step.id === "slash") {
      this._spawnTrainingTarget("rusher", g.player.x + 210, g.player.y - 60, 70, false);
      this._spawnTrainingTarget("rusher", g.player.x + 230, g.player.y + 70, 70, false);
    } else if (step.id === "parry") {
      g.player.x = g.arenaW * 0.36;
      g.player.y = g.arenaH * 0.52;
      const t = this._spawnTrainingTarget("shooter", g.arenaW * 0.68, g.arenaH * 0.52, 9999, false);
      t.speed = 0;
      t.stateTimer = 999; // Tutorial controller fires steady parryable golden orbs!
    } else if (step.id === "graze") {
      g.player.x = g.arenaW * 0.36;
      g.player.y = g.arenaH * 0.52;
      const t = this._spawnTrainingTarget("spread", g.arenaW * 0.68, g.arenaH * 0.52, 9999, false);
      t.speed = 0;
      t.stateTimer = 999;
    } else if (step.id === "finisher") {
      g.player.x = g.arenaW * 0.38;
      g.player.y = g.arenaH * 0.52;
      const elite = this._spawnTrainingTarget("rusher", g.arenaW * 0.56, g.arenaH * 0.52, 460, true);
      elite.speed = 45;
      elite.guard = 2; // Easy 1 heavy or 2 light hits to guard-break!
      this._finisherTarget = elite;
    }

    this._renderCard();
    g.vfx.addRing(g.player.x, g.player.y, 130, step.color, 5, 0.35);
    g.vfx.addText(g.player.x, g.player.y - 54, step.title, step.color, 22, -40, 1.1);
  }

  _spawnTrainingTarget(type, x, y, hp, elite) {
    const g = this.game;
    const cx = Math.max(120, Math.min(g.arenaW - 120, x));
    const cy = Math.max(120, Math.min(g.arenaH - 120, y));
    const e = createEnemy(type, cx, cy, 1, { elite });
    e.hp = e.maxHp = hp;
    e.tutTarget = true;
    g.enemies.push(e);
    g.vfx.addRing(cx, cy, 70, "#38f2ff", 4, 0.3);
    return e;
  }

  _finishTutorial() {
    const g = this.game;
    this.completed = true;
    g.enemies = [];
    g.bullets = [];
    const firstTime = !this.done;
    this._saveDone();
    if (firstTime) {
      g.meta?.addShards?.(50);
      g.ui?.syncMeta?.(g.meta);
    }
    g.audio?.playSynergy?.();
    g.vfx.addFlash("#1ed760", 0.32, 0.2);
    g.vfx.addRing(g.player.x, g.player.y, 260, "#1ed760", 8, 0.55);

    this.card.innerHTML = `
      <div class="sbtut-top">
        <div class="sbtut-head">
          <div class="sbtut-ic" style="color:#1ed760;border-color:#1ed760;background:rgba(30,215,96,.16)">${iconSvg("nova")}</div>
          <div class="sbtut-title">新手引导完成 · 你已掌握星刃核心五技</div>
        </div>
        <span class="sbtut-goal" style="color:#1ed760;border-color:rgba(30,215,96,.5);background:rgba(30,215,96,.15)">
          ${firstTime ? "首通奖励 +50 ✦ 星尘!" : "全部 5 步完成"}
        </span>
      </div>
      <div class="sbtut-hint">移动、三段连斩、弹反劈弹、擦弹慢放与破防终结均已通过实战检验。准备好进入裂渊战场了吗？</div>
      <div class="sbtut-foot">
        <div class="sbtut-dots">${TUTORIAL_STEPS.map(() => `<span class="sbtut-dot done"></span>`).join("")}</div>
        <div class="sbtut-actions">
          <button type="button" class="sbtut-btn" id="sbtut-home">返回标题</button>
          <button type="button" class="sbtut-btn primary" id="sbtut-play">立即开始 10 关闯关</button>
        </div>
      </div>
    `;
    this.card.querySelector("#sbtut-home")?.addEventListener("click", () => this.stop(true));
    this.card.querySelector("#sbtut-play")?.addEventListener("click", () => {
      this.stop(false);
      g.startRun(false);
    });
  }

  _renderCard() {
    const step = TUTORIAL_STEPS[this.stepIdx];
    if (!step || !this.card) return;
    this.card.innerHTML = `
      <div class="sbtut-top">
        <div class="sbtut-head">
          <div class="sbtut-ic" style="color:${step.color};border-color:${step.color}">${iconSvg(step.icon)}</div>
          <div class="sbtut-title">${step.title}</div>
        </div>
        <span class="sbtut-goal" id="sbtut-goal-txt">${step.goalText(this)}</span>
      </div>
      <div class="sbtut-hint">${step.hint}</div>
      <div class="sbtut-foot">
        <div class="sbtut-dots">
          ${TUTORIAL_STEPS.map((_, i) => `<span class="sbtut-dot ${i < this.stepIdx ? "done" : i === this.stepIdx ? "cur" : ""}"></span>`).join("")}
        </div>
        <div class="sbtut-actions">
          <button type="button" class="sbtut-btn" id="sbtut-skip">跳过引导</button>
        </div>
      </div>
    `;
    this.card.querySelector("#sbtut-skip")?.addEventListener("click", () => this.skip());
  }

  _syncGoalLabel() {
    const step = TUTORIAL_STEPS[this.stepIdx];
    const el = this.card?.querySelector("#sbtut-goal-txt");
    if (step && el) el.textContent = step.goalText(this);
  }

  update(dt) {
    if (!this.active || this.completed) return;
    const g = this.game;
    if (g.mode !== "playing") return;

    // Keep player safe during tutorial and stop companion drone from stealing training targets!
    if (g.player.hp < g.player.maxHp * 0.6) g.player.hp = g.player.maxHp;
    if (window.__STARBLADE_COMPANION__) window.__STARBLADE_COMPANION__.fireCd = 2.0;

    this.stepElapsed += dt;
    const step = TUTORIAL_STEPS[this.stepIdx];
    if (!step) return;

    if (step.id === "move") {
      const cur = this.waypoints[this.waypointsHit];
      if (cur && Math.hypot(g.player.x - cur.x, g.player.y - cur.y) <= cur.r + g.player.r) {
        cur.hit = true;
        this.waypointsHit++;
        g.audio?.playUpgradePick?.();
        g.vfx.addRing(cur.x, cur.y, 110, "#1ed760", 6, 0.35);
        g.vfx.addText(cur.x, cur.y - 36, "信标已抵达!", "#1ed760", 20, -45, 0.8);
        this._syncGoalLabel();
        if (this.waypointsHit >= 2) this._enterStep(this.stepIdx + 1);
      }
    } else if (step.id === "slash") {
      for (const e of g.enemies) {
        e.vx *= 0.85; e.vy *= 0.85;
        e.stateTimer = 2; // docile training targets
      }
      this.stepKills = Math.max(this.stepKills, g.stats.kills - this.baseKills);
      this._syncGoalLabel();
      if (this.stepKills >= 2) {
        this._enterStep(this.stepIdx + 1);
      } else if (g.enemies.length === 0) {
        this._spawnTrainingTarget("rusher", g.player.x + 200, g.player.y, 70, false);
      }
    } else if (step.id === "parry") {
      const turret = g.enemies[0];
      if (turret) {
        turret.vx = turret.vy = 0;
        turret.stateTimer = 999;
        turret.hp = turret.maxHp;
        this.fireTimer -= dt;
        if (this.fireTimer <= 0) {
          this.fireTimer = 1.45;
          const ang = Math.atan2(g.player.y - turret.y, g.player.x - turret.x);
          g.spawnBullet(turret.x, turret.y, ang, 255, 8, "#f5c451", 11, false, true);
          g.audio?.playEnemyShoot?.();
        }
      }
      this.stepParries = g.stats.parries - this.baseParries;
      this._syncGoalLabel();
      if (this.stepParries >= 2) this._enterStep(this.stepIdx + 1);
    } else if (step.id === "graze") {
      const turret = g.enemies[0];
      if (turret) {
        turret.vx = turret.vy = 0;
        turret.stateTimer = 999;
        turret.hp = turret.maxHp;
        this.fireTimer -= dt;
        if (this.fireTimer <= 0) {
          this.fireTimer = 1.25;
          const ang = Math.atan2(g.player.y - turret.y, g.player.x - turret.x);
          for (let k = -1; k <= 1; k++) {
            g.spawnBullet(turret.x, turret.y, ang + k * 0.2, 290, 8, "#c084fc", 9, false, false);
          }
          g.audio?.playEnemyShoot?.();
        }
      }
      this.stepDodges = g.stats.perfectDodges - this.baseDodges;
      this._syncGoalLabel();
      if (this.stepDodges >= 1) this._enterStep(this.stepIdx + 1);
    } else if (step.id === "finisher") {
      // Track direct reference because tryFinisher sets finisherUsed=true and immediately splices enemy on kill!
      const ref = this._finisherTarget;
      if (ref && ref.finisherUsed) {
        this.stepFinishers = 1;
      } else {
        const elite = g.enemies.find(e => e.elite);
        if (elite) {
          if (!elite.finisherUsed && elite.hp < 120) elite.hp = 120;
          elite.stateTimer = Math.max(elite.stateTimer, 0.9);
        } else {
          // Killed without finisher — respawn training elite cleanly
          g.vfx.addText(g.player.x, g.player.y - 46, "需破防后按 [X] 终结! 重新刷靶", "#f5c451", 18, -40, 1.0);
          const ne = this._spawnTrainingTarget("rusher", g.arenaW * 0.56, g.arenaH * 0.52, 460, true);
          ne.speed = 45;
          ne.guard = 2;
          this._finisherTarget = ne;
        }
      }
      this._syncGoalLabel();
      if (this.stepFinishers >= 1) {
        this._finisherTarget = null;
        this._enterStep(this.stepIdx + 1);
      }
    }
  }

  drawWorldGuides(ctx, isBloom) {
    const step = TUTORIAL_STEPS[this.stepIdx];
    if (!step || this.completed) return;
    const g = this.game;
    ctx.save();
    if (step.id === "move") {
      const cur = this.waypoints[this.waypointsHit];
      if (cur) {
        const pulse = 1 + Math.sin(g.time * 6) * 0.08;
        ctx.strokeStyle = "#38f2ff";
        ctx.lineWidth = isBloom ? 7 : 3;
        ctx.beginPath();
        ctx.arc(cur.x, cur.y, cur.r * pulse, 0, Math.PI * 2);
        ctx.stroke();
        if (!isBloom) {
          ctx.fillStyle = "rgba(56,242,255,0.14)";
          ctx.fill();
          ctx.font = "900 13px -apple-system, sans-serif";
          ctx.fillStyle = "#38f2ff";
          ctx.textAlign = "center";
          ctx.fillText(`抵达此处 (${this.waypointsHit + 1}/2)`, cur.x, cur.y + 4);
        }
      }
    } else if (step.id === "parry" && !isBloom) {
      // Visual parry zone indicator around hero
      ctx.strokeStyle = "rgba(245,196,81,0.48)";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(g.player.x, g.player.y, 108, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}
