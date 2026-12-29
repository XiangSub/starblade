// V0070 裂渊试炼门与 1.0 怀旧终端：将十关、无尽、狂潮、Boss Rush、每日与每周挑战统一收进试炼门，并独立保留 1.0 六关规则与纯几何矢量画风！
import { remapKey } from "../settings.js";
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
    desc: "右键弹反劈碎敌方几何弹幕", layout: "twin_pillars",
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
    tag: "10 关 · 三选一构筑",
    icon: "blade",
    color: "#38f2ff",
    desc: "经典 10 关线性闯关、20 种试炼强化与 6 种双流派传奇共鸣，挑战三大终极首领。",
    launch(game) {
      game.setWorld(null);
      game.startRun(false, false, "campaign");
    },
  },
  {
    id: "endless",
    title: "无尽深渊",
    tag: "无限波次 · 保留强化",
    icon: "nova",
    color: "#ffd166",
    desc: "跳过常规前十关直接踏入无尽深渊，每波递增精英与双子/巨像首领，冲击极限层数。",
    launch(game) {
      game.setWorld(null);
      game.startRun(false, false, "campaign");
      game.enterEndless();
    },
  },
  {
    id: "horde",
    title: "永动狂潮",
    tag: "无尽连杀 · 永不停歇",
    icon: "rapid",
    color: "#ff5a78",
    desc: "零间隔持续刷怪与威胁升阶，在密不透风的霓虹弹雨中刷新最高连杀与生存纪录。",
    launch(game) {
      game.setWorld(null);
      if (window.__STARBLADE_HORDE__?.start) window.__STARBLADE_HORDE__.start();
      else game.startRun(false, false, "horde");
    },
  },
  {
    id: "boss_rush",
    title: "首领连战",
    tag: "6 场首领连战 · 速通",
    icon: "clash",
    color: "#ff9f43",
    desc: "连续迎战六位强化首领，记录每回合分段耗时，考验极致弹反与破防终结。",
    launch(game) {
      game.setWorld(null);
      if (window.__STARBLADE_BOSSRUSH__?.start) window.__STARBLADE_BOSSRUSH__.start();
      else game.startRun(false, false, "bossRush");
    },
  },
  {
    id: "daily",
    title: "每日试炼 90 秒",
    tag: "同日同种子 · 冲分赛",
    icon: "sprint",
    color: "#5ef2c2",
    desc: "固定武器与当日同种子竞技场，90 秒内极限刷分并刷新本地最高纪录。",
    launch(game) {
      game.setWorld(null);
      game.startRun(false, true, "campaign");
    },
  },
  {
    id: "weekly",
    title: "每周挑战",
    tag: "每周词缀 · 榜单冲刺",
    icon: "lightning",
    color: "#c084fc",
    desc: "每周轮换专属词缀与固定种子，争夺本周榜首。",
    launch(game) {
      game.setWorld(null);
      if (window.__STARBLADE_WEEKLY__?.start) window.__STARBLADE_WEEKLY__.start();
      else game.startRun(false, false, "campaign");
    },
  },
];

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
.sbtg-panel{
  width:min(1020px,95vw);max-height:90vh;display:flex;flex-direction:column;border-radius:16px;overflow:hidden;
  background:linear-gradient(155deg,rgba(12,18,36,.98),rgba(6,10,20,.99));
  border:1.5px solid rgba(56,242,255,.42);box-shadow:0 26px 76px rgba(0,0,0,.92),0 0 36px rgba(56,242,255,.14);
  color:#f5f7ff;
}
.sbtg-head{
  display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 20px;
  border-bottom:1px solid rgba(56,242,255,.2);background:linear-gradient(90deg,rgba(56,242,255,.09),rgba(192,132,252,.07));
}
.sbtg-title{display:flex;align-items:center;gap:10px;font-size:19px;font-weight:900;color:#fff}
.sbtg-title .ic{width:20px;height:20px;color:#38f2ff;filter:none}
.sbtg-sub{font-size:12px;color:#cbd5e1;margin-top:2px;font-weight:600}
.sbtg-close{
  border:1px solid rgba(148,163,184,.34);background:rgba(255,255,255,.06);color:#e2e8f0;
  border-radius:9px;padding:6px 12px;font-size:12px;font-weight:800;cursor:pointer;
}
.sbtg-close:hover{border-color:#ff5a78;color:#ff5a78}
.sbtg-grid{
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:14px 20px 12px;
}
.sbtg-card{
  display:flex;flex-direction:column;justify-content:space-between;gap:8px;padding:12px 14px;border-radius:12px;
  background:rgba(255,255,255,.04);border:1px solid rgba(120,180,255,.18);
  transition:border-color .15s,background .15s;
}
.sbtg-card:hover{border-color:rgba(56,242,255,.5);background:rgba(56,242,255,.07)}
.sbtg-top{display:flex;align-items:center;justify-content:space-between;gap:6px}
.sbtg-name{display:flex;align-items:center;gap:7px;font-size:14.5px;font-weight:900}
.sbtg-name .ic{width:16px;height:16px;flex:none;filter:none}
.sbtg-tag{font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.08);color:#e2e8f0}
.sbtg-desc{font-size:11.5px;line-height:1.42;color:#cbd5e1;margin:0}
.sbtg-launch{
  align-self:flex-start;border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.09);color:#fff;
  border-radius:8px;padding:5px 12px;font-size:12px;font-weight:900;cursor:pointer;
}
.sbtg-retro{
  margin:0 20px 16px;padding:13px 16px;border-radius:13px;display:flex;align-items:center;justify-content:space-between;gap:16px;
  background:linear-gradient(135deg,rgba(12,24,38,.96),rgba(28,18,10,.92));
  border:1.5px solid rgba(255,209,102,.65);box-shadow:inset 0 0 28px rgba(56,242,255,.12);
}
.sbtg-retro-left{display:flex;align-items:center;gap:14px;min-width:0}
.sbtg-crt{
  width:58px;height:52px;flex:none;border-radius:10px;background:#050914;border:1.5px solid #38f2ff;
  display:flex;align-items:center;justify-content:center;box-shadow:0 0 16px rgba(56,242,255,.28);
}
.sbtg-retro-kicker{font:900 10.5px/1 ui-monospace,monospace;letter-spacing:1.4px;color:#38f2ff;margin-bottom:4px}
.sbtg-retro-title{font-size:16px;font-weight:900;color:#ffd166}
.sbtg-retro-desc{font-size:12px;color:#dbeafe;margin-top:3px;line-height:1.4}
.sbtg-retro-btn{
  flex:none;border:1.5px solid #ffd166;background:linear-gradient(135deg,rgba(255,209,102,.28),rgba(56,242,255,.18));
  color:#fff;border-radius:10px;padding:10px 16px;font-size:13px;font-weight:900;cursor:pointer;
}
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
      p.addEventListener("click", () => {
        this.toggle(true);
      });
      document.body.appendChild(p);
      this.promptEl = p;
    } else {
      this.promptEl = document.getElementById("sbtg-prompt");
    }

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
      if (!this.adv?.active || this.game.mode !== "playing") return;
      if (remapKey(e.code) === "KeyG" && !e.repeat && this.nearKind && !this.open && !this.adv.mapOpen && !this.adv.shop?.open && !this.adv.dialogue?.open && !this.adv.smithy?.open && !this.adv.sideQuests?.boardOpen && this.adv.down <= 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.toggle(true);
      }
    }, true);
  }

  // 拿到第一把钥匙之前，街上的门是暗的：新玩家还在学怎么打，不该一按 G 就进了别的玩法
  get inStreet() {
    const save = this.adv?.save;
    return !!save && (save.ch1Done || save.done || save.keys.length > 0);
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
    if (this.lit === false && lit) this.game.ui?.showToast?.("雨港的试炼门亮了", "想练手随时去，打完会回到城里", "#c084fc");
    this.lit = lit;
    const valid = kind && this.adv?.active && this.game.mode === "playing" && !this.adv.mapOpen && !this.adv.shop?.open && !this.adv.dialogue?.open && !this.adv.smithy?.open && !this.adv.sideQuests?.boardOpen && this.adv.down <= 0;
    this.nearKind = valid ? kind : null;
    if (this.promptEl) {
      this.promptEl.classList.toggle("show", !!this.nearKind && !this.open);
      if (this.nearKind) this.promptEl.innerHTML = `${iconSvg("nova")}<span>打开试炼门，挑一种玩法 · 按 [G] 或点击</span>`;
    }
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
    const mode = TRIAL_MODES.find(m => m.id === id);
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
    nameplate(ctx, g, label + (this.nearKind ? " [G]" : ""), x, y - 56, "#d8b4fe", y + 40);
  }

  render() {
    if (!this.overlay) return;
    this.overlay.innerHTML = `
      <div class="sbtg-panel">
        <div class="sbtg-head">
          <div>
            <div class="sbtg-title">${iconSvg("nova")}<span>裂渊试炼门 · 六大可选挑战与 1.0 怀旧终端</span></div>
            <div class="sbtg-sub">主线冒险请留在「裂渊城」自由探索；以下为独立平衡的可选肉鸽与竞速试炼玩法</div>
          </div>
          <button type="button" class="sbtg-close" id="sbtg-close">关闭 [ESC]</button>
        </div>
        <div class="sbtg-grid">
          ${TRIAL_MODES.map(m => `
            <div class="sbtg-card" style="border-color:${m.color}44">
              <div>
                <div class="sbtg-top">
                  <span class="sbtg-name" style="color:${m.color}">${iconSvg(m.icon)}<span>${m.title}</span></span>
                  <span class="sbtg-tag" style="color:${m.color}">${m.tag}</span>
                </div>
                <p class="sbtg-desc" style="margin-top:6px">${m.desc}</p>
              </div>
              <button type="button" class="sbtg-launch" style="border-color:${m.color}88;background:${m.color}22" data-trial-mode="${m.id}">进入${/^[A-Za-z]/.test(m.title) ? " " : ""}${m.title}</button>
            </div>
          `).join("")}
        </div>
        <div class="sbtg-retro">
          <div class="sbtg-retro-left">
            <div class="sbtg-crt">
              <svg viewBox="0 0 60 50" width="44" height="38" aria-hidden="true">
                <polygon points="44,25 16,11 22,25 16,39" fill="none" stroke="#38f2ff" stroke-width="2.6"/>
                <polygon points="44,25 32,20 32,30" fill="#ffd166"/>
              </svg>
            </div>
            <div>
              <div class="sbtg-retro-kicker">怀旧终端 1.0 · 典藏</div>
              <div class="sbtg-retro-title">1.0 怀旧终端（原版 6 关规则 · 纯几何矢量画风）</div>
              <div class="sbtg-retro-desc">完整保留星刃裂渊 1.0 的六关节奏与纯霓虹几何矢量画面——极简星刃三角战机、几何多边形敌阵与经典第 6 关星渊巨像！</div>
            </div>
          </div>
          <button type="button" class="sbtg-retro-btn" id="sbtg-retro-launch">启动 1.0 怀旧终端</button>
        </div>
      </div>
    `;
    this.overlay.querySelector("#sbtg-close")?.addEventListener("click", () => this.toggle(false));
    this.overlay.querySelector("#sbtg-retro-launch")?.addEventListener("click", () => this.launchRetroV1());
    this.overlay.querySelectorAll("[data-trial-mode]").forEach(btn => {
      btn.addEventListener("click", () => this.launchMode(btn.dataset.trialMode));
    });
  }
}
