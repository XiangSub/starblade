// V0070 裂渊试炼门与 1.0 怀旧终端：将十关、无尽、狂潮、Boss Rush、每日与每周挑战统一收进试炼门，并独立保留 1.0 六关规则与纯几何矢量画风！
import { remapKey, actionLabel, inputText, padName } from "../settings.js";
import { iconSvg } from "../icons.js";
import { gate, nameplate } from "./landmark-art.js";

const TAU = Math.PI * 2;

export const TRIAL_GATE_POS = { x: 736, y: 1650, label: "裂渊试炼门" };
export const RETRO_TERMINAL_POS = { x: 632, y: 1650, label: "1.0 怀旧终端" };

// 1.0 原典六关规则（纯几何矢量画风）
export const RETRO_STAGES = [
  {
    name: "第 1 关 · 初阵裂隙", sub: "怀旧终端 1.0 · 第 1 / 6 关",
    desc: "1.0 六关原典规则 · 几何霓虹矢量战场", layout: "open_barrels",
    waves: [
      [{ type: "rusher", n: 4 }, { type: "shooter", n: 2 }],
      [{ type: "rusher", n: 5 }, { type: "shooter", n: 3 }],
    ],
  },
  {
    name: "第 2 关 · 弹幕星廊", sub: "怀旧终端 1.0 · 第 2 / 6 关",
    desc: "用右键打掉敌方几何弹幕", layout: "twin_pillars",
    waves: [
      [{ type: "shooter", n: 3 }, { type: "spread", n: 2 }, { type: "rusher", n: 3 }],
      [{ type: "spread", n: 3 }, { type: "rusher", n: 5 }],
    ],
  },
  {
    name: "第 3 关 · 影刃伏击", sub: "怀旧终端 1.0 · 第 3 / 6 关",
    desc: "闪避刺客突袭，反手斩断狙击激光", layout: "quad_cover",
    waves: [
      [{ type: "assassin", n: 3 }, { type: "sniper", n: 2 }, { type: "rusher", n: 3 }],
      [{ type: "assassin", n: 4 }, { type: "shooter", n: 3 }],
    ],
  },
  {
    name: "第 4 关 · 盾卫防线", sub: "怀旧终端 1.0 · 第 4 / 6 关",
    desc: "绕后破防盾卫，引爆星雷清理轰炸机", layout: "cross_arena",
    waves: [
      [{ type: "warden", n: 2 }, { type: "bomber", n: 3 }, { type: "spread", n: 2 }],
      [{ type: "warden", n: 2 }, { type: "assassin", n: 3 }, { type: "bomber", n: 2 }],
    ],
  },
  {
    name: "第 5 关 · 深渊前哨", sub: "怀旧终端 1.0 · 第 5 / 6 关",
    desc: "突破终战前最后一道几何防线", layout: "furnace",
    waves: [
      [{ type: "summoner", n: 2 }, { type: "warden", n: 2 }, { type: "sniper", n: 2 }],
      [{ type: "assassin", n: 4 }, { type: "spread", n: 3 }, { type: "bomber", n: 3 }],
    ],
  },
  {
    name: "第 6 关 · 星渊巨像 1.0", sub: "怀旧终端 1.0 · 最终关",
    desc: "原典六关终局首领 · 击败几何星渊核心通关！", layout: "boss_pillars",
    boss: true, bossName: "星渊巨像 · 1.0 几何原典",
    waves: [[{ type: "boss", n: 1 }]],
  },
];

export const TRIAL_MODES = [
  {
    id: "campaign",
    title: "十关经典战役",
    tag: "10 关 · 三选一",
    icon: "blade",
    color: "#38f2ff",
    desc: "一关一关往下打，每关挑一项强化，最后迎战三位首领。",
    launch(game) {
      game.setWorld(null);
      game.startRun(false, false, "campaign");
    },
  },
  {
    id: "endless",
    title: "无尽深渊",
    tag: "打不完的波次",
    icon: "nova",
    color: "#ffd166",
    desc: "跳过前十关直接进深渊，一波比一波狠，看你能撑到第几层。",
    launch(game) {
      game.setWorld(null);
      game.startRun(false, false, "campaign");
      game.enterEndless();
    },
  },
  {
    id: "horde",
    title: "永动狂潮",
    tag: "敌人不停地来",
    icon: "rapid",
    color: "#ff5a78",
    desc: "没有停顿，边打边选强化，拼连杀和存活时间。",
    launch(game) {
      game.setWorld(null);
      if (window.__STARBLADE_HORDE__?.start) window.__STARBLADE_HORDE__.start();
      else game.startRun(false, false, "horde");
    },
  },
  {
    id: "boss_rush",
    title: "首领连战",
    tag: "6 场首领战",
    icon: "clash",
    color: "#ff9f43",
    desc: "六位首领一个接一个，记下每一场的用时。",
    launch(game) {
      game.setWorld(null);
      if (window.__STARBLADE_BOSSRUSH__?.start) window.__STARBLADE_BOSSRUSH__.start();
      else game.startRun(false, false, "bossRush");
    },
  },
  {
    id: "daily", shelved: true, // 兵器是当天指定的，和「一直用开局那把」冲突，先收起来（用户 2027-01-01）
    title: "每日试炼",
    tag: "每天换一场",
    icon: "sprint",
    color: "#5ef2c2",
    desc: "兵器和场地当天固定，90 秒内打出最高分。",
    launch(game) {
      game.setWorld(null);
      game.startRun(false, true, "campaign");
    },
  },
  {
    id: "weekly", shelved: true,
    title: "每周挑战",
    tag: "每周换规则",
    icon: "lightning",
    color: "#c084fc",
    desc: "每周一套特别规则，刷新自己的本周最好成绩。",
    launch(game) {
      game.setWorld(null);
      if (window.__STARBLADE_WEEKLY__?.start) window.__STARBLADE_WEEKLY__.start();
      else game.startRun(false, false, "campaign");
    },
  },
];

const OPEN_MODES = TRIAL_MODES.filter(m => !m.shelved);

const RETRO_CARD = {
  id: "retro", title: "1.0 怀旧终端", tag: "6 关 · 线条画风", color: "#ffd166",
  desc: "最早那一版：六关，主角和敌人都是几何线条。",
};

const posterOf = mode => `assets/portraits/duel-trial_${mode.id}.png`;

const GATE_CSS = `
.sbtg-prompt{
  position:fixed;left:50%;bottom:calc(76px + var(--prompt-lift,0px));transform:translateX(-50%);z-index:25;
  display:none;align-items:center;gap:10px;padding:8px 16px;border-radius:999px;
  background:rgba(12,10,28,.93);border:1.5px solid rgba(192,132,252,.8);color:#fff;
  font:800 13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
  box-shadow:0 12px 30px rgba(0,0,0,.65),0 0 22px rgba(192,132,252,.28);cursor:pointer;
}
.sbtg-prompt.show{display:inline-flex}
.sbtg-prompt .ic{width:16px;height:16px;color:#c084fc}
.sbtg-overlay{
  position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;padding:20px;
  background:rgba(4,5,14,.82);backdrop-filter:blur(7px);
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
}
.sbtg-overlay.open{display:flex}
`;

export function drawRetro10Floor(ctx, W, H, time) {
  ctx.save();
  ctx.fillStyle = "#050712";
  ctx.fillRect(0, 0, W, H);
  // Iconic 1.0 cyan wireframe grid
  const step = 64;
  ctx.strokeStyle = "rgba(56,242,255,0.12)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y <= H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();

  // Concentric geometric center arena rings (1.0 minimal cyber vibe)
  const cx = W * 0.5, cy = H * 0.5;
  ctx.strokeStyle = "rgba(255,209,102,0.2)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + time * 0.12;
    const px = cx + Math.cos(a) * 260, py = cy + Math.sin(a) * 260;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = "rgba(56,242,255,0.28)";
  ctx.beginPath();
  ctx.arc(cx, cy, 140, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

export function drawRetro10Player(ctx, p, weaponColor, isBloom, time) {
  const c = p.energy >= 100 ? "#ffd166" : (weaponColor || "#38f2ff");
  ctx.save();
  ctx.fillStyle = p.hitFlash > 0 ? "#ffffff" : (isBloom ? c : "#0c1428");
  ctx.strokeStyle = p.hitFlash > 0 ? "#ffffff" : c;
  ctx.lineWidth = isBloom ? 5 : 2.8;
  // Geometric 1.0 Star-Chevron
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-14, -15);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-14, 15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (!isBloom) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(12, 0); ctx.lineTo(-4, -5); ctx.lineTo(-4, 5); ctx.closePath();
    ctx.fill();
    // Geometric glowing vector blade resting on right flank
    ctx.strokeStyle = c;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-2, 12); ctx.lineTo(28 + Math.sin(time * 8) * 1.5, 16);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawRetro10Enemy(ctx, e, isBloom, time) {
  const r = e.r || 18;
  const col = e.hitFlash > 0 ? "#ffffff" : (e.color || "#ff5a78");
  ctx.save();
  ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : (isBloom ? col : "#121024");
  ctx.strokeStyle = col;
  ctx.lineWidth = isBloom ? 4.5 : 2.6;

  if (e.isBoss) {
    // Octagonal 1.0 Apex Core with rotating inner square
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + time * 0.8;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.rotate(-time * 1.6);
    ctx.strokeStyle = "#ffd166";
    ctx.strokeRect(-r * 0.48, -r * 0.48, r * 0.96, r * 0.96);
  } else if (e.type === "warden") {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (e.type === "shooter" || e.type === "spread" || e.type === "sniper") {
    ctx.beginPath();
    ctx.moveTo(r * 1.15, 0); ctx.lineTo(0, -r * 0.88); ctx.lineTo(-r * 1.0, 0); ctx.lineTo(0, r * 0.88);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (e.type === "bomber" || e.type === "summoner") {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + time * 1.5;
      const rr = i % 2 === 0 ? r * 1.1 : r * 0.55;
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    // Classic sharp geometric dart triangle (rusher / assassin)
    ctx.beginPath();
    ctx.moveTo(r * 1.25, 0); ctx.lineTo(-r * 0.95, -r * 0.9); ctx.lineTo(-r * 0.5, 0); ctx.lineTo(-r * 0.95, r * 0.9);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

export class TrialGateSystem {
  constructor(game, adventure = null) {
    this.game = game;
    this.adv = adventure;
    this.open = false;
    this.nearKind = null; // "gate" | null
    this.lit = null; // 街上的门上一次看是亮还是暗，变亮时说一声
    this.fromCity = false;
    // 从城里进的试炼，打完回城里，不把人丢在标题页
    this.game.events?.on("title", () => {
      if (!this.fromCity) return;
      this._setReturn(false);
      queueMicrotask(() => this.adv?.start());
    });
    // 「去星刃工坊」就是要离开，不再拉回城里
    document.getElementById("btn-end-armory")?.addEventListener("click", () => this._setReturn(false), true);
    this._injectStyles();
    this._mountDom();
    this._bindKeys();
    window.__STARBLADE_TRIAL_GATE__ = this;
  }

  attachAdventure(adventure) {
    this.adv = adventure;
  }

  _injectStyles() {
    if (document.getElementById("sbtg-style")) return;
    const st = document.createElement("style");
    st.id = "sbtg-style";
    st.textContent = GATE_CSS;
    document.head.appendChild(st);
  }

  _mountDom() {
    if (!document.getElementById("sbtg-prompt")) {
      const p = document.createElement("button");
      p.id = "sbtg-prompt";
      p.type = "button";
      p.className = "sbtg-prompt";
      p.innerHTML = `${iconSvg("nova")}<span></span>`;
      p.addEventListener("click", () => {
        this.toggle(true);
      });
      document.body.appendChild(p);
      this.promptEl = p;
    } else {
      this.promptEl = document.getElementById("sbtg-prompt");
    }

    for (const type of ["pointerenter", "focus"]) document.getElementById("btn-trial-gate")?.addEventListener(type, () => this._fetchPosters());

    if (!document.getElementById("sbtg-overlay")) {
      const ov = document.createElement("div");
      ov.id = "sbtg-overlay";
      ov.className = "sbtg-overlay";
      ov.addEventListener("click", e => { if (e.target === ov) this.toggle(false); });
      document.body.appendChild(ov);
      this.overlay = ov;
    } else {
      this.overlay = document.getElementById("sbtg-overlay");
    }
  }

  _bindKeys() {
    window.addEventListener("keydown", e => {
      if (this.open && e.code === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.toggle(false);
        return;
      }
      if (this.open && (e.code === "ArrowLeft" || e.code === "ArrowRight")) {
        e.preventDefault();
        this._moveFocus(e.code === "ArrowRight" ? 1 : -1);
        return;
      }
      if (!this.adv?.active || this.game.mode !== "playing") return;
      if (remapKey(e.code) === "KeyG" && !e.repeat && this.nearKind && !this.open && !this.adv.mapOpen && !this.adv.shop?.open && !this.adv.dialogue?.open && !this.adv.smithy?.open && !this.adv.sideQuests?.boardOpen && this.adv.down <= 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.toggle(true);
      }
    }, true);
  }

  // 第一章做完之前，街上的门是暗的：新玩家还在学怎么打，不该一按 G 就进了别的玩法。第一次看见时 news.js 会说它是什么
  get inStreet() {
    const save = this.adv?.save;
    return !!save && (save.done || save.known?.includes("trialGate") || save.ch1Done);
  }

  _setReturn(toCity) {
    this.fromCity = toCity;
    for (const id of ["btn-home-pause", "btn-end-home"]) {
      const button = document.getElementById(id);
      if (button) button.textContent = toCity ? "回到裂渊城" : "返回标题";
    }
  }

  setProximity(near) {
    const lit = this.inStreet, kind = lit && near === "gate" ? near : null; // 怀旧终端只在面板里进
    const valid = kind && this.adv?.active && this.game.mode === "playing" && !this.adv.mapOpen && !this.adv.shop?.open && !this.adv.dialogue?.open && !this.adv.smithy?.open && !this.adv.sideQuests?.boardOpen && this.adv.down <= 0;
    this.nearKind = valid ? kind : null;
    if (this.nearKind) this._fetchPosters();
    if (this.promptEl) {
      this.promptEl.classList.toggle("show", !!this.nearKind && !this.open);
      if (this.nearKind) {
        const key = actionLabel("interact");
        const text = `可选 · 裂渊试炼门　[${key}] 或点击进入`;
        if (this.promptEl.textContent !== text) this.promptEl.querySelector("span").textContent = text;
      }
    }
  }

  // 网页版的海报要现下载：鼠标移到菜单上、或者走到门边时就先取，点开时已经是齐的
  _fetchPosters() {
    this.posters ??= [...OPEN_MODES, RETRO_CARD].map(m => Object.assign(new Image(), { src: posterOf(m) }));
  }

  toggle(force) {
    const next = typeof force === "boolean" ? force : !this.open;
    this.open = next;
    if (next) {
      this.game.duelIntro?.hide?.();
      this.adv?.dialogue?.close?.();
      this.adv?.shop?.toggle?.(false);
      this.adv?.smithy?.toggle?.(false);
      this.adv?.sideQuests?.toggleBoard?.(false);
      this.game._clearInputs?.();
      this.render();
      this.overlay?.classList.add("open");
      this.promptEl?.classList.remove("show");
    } else {
      this.overlay?.classList.remove("open");
      if (this.nearKind) this.promptEl?.classList.add("show");
    }
  }

  launchMode(id) {
    const mode = OPEN_MODES.find(m => m.id === id);
    if (!mode) return false;
    this.toggle(false);
    this.setProximity(null);
    const ts = document.getElementById("toast-stack"); if (ts) ts.innerHTML = "";
    this._setReturn(!!this.adv?.active);
    mode.launch(this.game);
    this.game.duelIntro?.showFor("trial", id, { venue: `裂渊试炼门 · ${mode.title}` });
    return true;
  }

  launchRetroV1() {
    this.toggle(false);
    this.setProximity(null);
    const ts = document.getElementById("toast-stack"); if (ts) ts.innerHTML = "";
    this._setReturn(!!this.adv?.active);
    this.game.setWorld(null);
    this.game.startRun(false, false, "retroV1");
    this.game.duelIntro?.showFor("trial", "retroV1", { venue: "裂渊试炼门 · 1.0 怀旧终端" });
    return true;
  }

  drawCityLandmarks(ctx, t) {
    const v = this.adv?.view;
    if (!v || !this.inStreet || !v.sees(TRIAL_GATE_POS.x, TRIAL_GATE_POS.y, 120)) return;
    ctx.save();
    ctx.translate(TRIAL_GATE_POS.x, TRIAL_GATE_POS.y);
    ctx.scale(0.8, 0.8);
    gate(ctx, true, "#c084fc", t, true);
    ctx.restore();
  }

  drawCityLabels(ctx) {
    const v = this.adv?.view, g = this.game, p = g?.player;
    if (!v || !p || !this.inStreet || p.slashSwingTimer > 0 || this.adv?.isModalOpen?.() || g.duelIntro?.active) return;
    if (g.enemies?.some(e => e.hp > 0 && e.alert && Math.hypot(e.x - p.x, e.y - p.y) < 420)) return;
    const { x, y, label } = TRIAL_GATE_POS;
    if (!v.sees(x, y, 140) || Math.hypot(p.x - x, p.y - y) >= 185) return;
    nameplate(ctx, g, label, x, y - 56, "#d8b4fe", y + 40); // 按哪个键，底下的牌子会说
  }

  render() {
    if (!this.overlay) return;
    this.overlay.innerHTML = `
      <div class="sbtg-panel">
        <div class="sbtg-head">
          <div>
            <div class="sbtg-title">裂渊试炼门</div>
            <div class="sbtg-sub">挑一种打法练手，打完会回到${this.adv?.active ? "裂渊城" : "标题"}</div>
          </div>
          <button type="button" class="sbtg-close" id="sbtg-close">${inputText("关闭 [ESC]")}</button>
        </div>
        <div class="sbtg-grid">
          ${[...OPEN_MODES, RETRO_CARD].map(m => `
            <button type="button" class="sbtg-card" style="--mode:${m.color}" ${m === RETRO_CARD ? 'id="sbtg-retro-launch"' : `data-trial-mode="${m.id}"`}>
              <img class="sbtg-art" src="${posterOf(m)}" alt="" draggable="false">
              <span class="sbtg-text">
                <strong>${m.title}</strong>
                <small>${m.tag}</small>
                <span class="sbtg-desc">${m.desc}</span>
              </span>
            </button>
          `).join("")}
        </div>
        <div class="sbtg-keys"><kbd>←</kbd><kbd>→</kbd>选择 <kbd>${padName("confirm") ?? "回车"}</kbd>开打 <kbd>${inputText("ESC")}</kbd>关闭</div>
      </div>
    `;
    this.overlay.querySelector("#sbtg-close")?.addEventListener("click", () => this.toggle(false));
    this.overlay.querySelector("#sbtg-retro-launch")?.addEventListener("click", () => this.launchRetroV1());
    this.overlay.querySelectorAll("[data-trial-mode]").forEach(btn => {
      btn.addEventListener("click", () => this.launchMode(btn.dataset.trialMode));
    });
  }

  // 左右键在海报之间移动；一开始不选中，免得在街上按惯了空格直接开打
  _moveFocus(step) {
    const cards = [...this.overlay.querySelectorAll(".sbtg-card")], at = cards.indexOf(document.activeElement);
    const next = at < 0 ? (step > 0 ? 0 : cards.length - 1) : (at + step + cards.length) % cards.length;
    cards[next].focus();
  }
}
