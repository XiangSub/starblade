// V0170 冰海通关奖励：完成一次冰海远征后解锁新称号、剑姬外观、冰海版标题画面。
import { iconSvg } from "./icons.js";

export const ICE_CLEAR_SAVE_KEY = "starblade_ice_clear_rewards_v1";

export const ICE_CLEAR_REWARDS = Object.freeze([
  {
    id: "title", name: "新称号 · 冰海归航者", en: "TITLE · FROST SEA WAYFARER", icon: "nova", color: "#f5c451",
    desc: "在标题角色名牌旁佩戴「冰海归航者」称号，记录你从霜原入口走完二十站、把信标重新点亮的旅程。",
  },
  {
    id: "swordMaiden", name: "剑姬外观 · 霜刃剑姬", en: "LOOK · FROSTBLADE MAIDEN", icon: "parry", color: "#7dd3fc",
    desc: "解锁冰海剑姬外观：标题角色卡追加霜刃剑姬立绘与冰蓝剑纹，出战时头像框与界面染上霜刃光泽。",
  },
  {
    id: "titleTheme", name: "冰海版标题画面", en: "TITLE SCREEN · FROST SEA", icon: "frost", color: "#a5f3ff",
    desc: "标题画面切换为冰海版：霜寂星海极光、冰峰剪影、落雪与冷色标题卡，副标题也换成冰海版。",
  },
]);
export const ICE_CLEAR_REWARD_IDS = Object.freeze(ICE_CLEAR_REWARDS.map(r => r.id));
export const ICE_CLEAR_REWARD_BY_ID = Object.freeze(Object.fromEntries(ICE_CLEAR_REWARDS.map(r => [r.id, r])));

export function createIceClearData(raw) {
  const out = {
    unlocked: false, unlockedAt: 0, source: "",
    title: { unlocked: false, equipped: true },
    swordMaiden: { unlocked: false, equipped: true },
    titleTheme: { unlocked: false, equipped: true },
    updatedAt: 0,
  };
  if (!raw || typeof raw !== "object") return out;
  out.unlocked = !!raw.unlocked;
  out.unlockedAt = Number(raw.unlockedAt) || 0;
  out.source = String(raw.source || "").slice(0, 60);
  for (const id of ICE_CLEAR_REWARD_IDS) {
    const r = raw[id];
    if (r && typeof r === "object") {
      out[id] = {
        unlocked: out.unlocked ? (r.unlocked !== false) : !!r.unlocked,
        equipped: out.unlocked ? (r.equipped !== false) : !!r.equipped,
      };
    } else if (out.unlocked) {
      out[id] = { unlocked: true, equipped: true };
    }
  }
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}
export function unlockIceClearRewards(data, opts = {}) {
  if (!data || typeof data !== "object") return { ok: false };
  const first = !data.unlocked;
  const now = Number(opts.time) || Date.now();
  if (first) {
    data.unlocked = true;
    data.unlockedAt = now;
    data.source = String(opts.source || "expedition_victory").slice(0, 60);
    for (const id of ICE_CLEAR_REWARD_IDS) data[id] = { unlocked: true, equipped: true };
  } else {
    for (const id of ICE_CLEAR_REWARD_IDS) {
      data[id] ||= { unlocked: true, equipped: true };
      data[id].unlocked = true;
    }
  }
  data.updatedAt = now;
  return { ok: true, firstTime: first, unlocked: true };
}
export function toggleIceClearReward(data, id) {
  if (!data?.unlocked || !ICE_CLEAR_REWARD_BY_ID[id] || !data[id]?.unlocked) return { ok: false, reason: "locked" };
  data[id].equipped = !data[id].equipped;
  data.updatedAt = Date.now();
  return { ok: true, id, equipped: data[id].equipped };
}
export function isIceRewardEquipped(data, id) {
  return !!(data?.unlocked && data[id]?.unlocked && data[id]?.equipped);
}

export class IceClearStore {
  constructor() {
    this.data = this._load();
  }
  _load() {
    try { return createIceClearData(JSON.parse(localStorage.getItem(ICE_CLEAR_SAVE_KEY) || "null")); }
    catch { return createIceClearData(null); }
  }
  save() {
    try { localStorage.setItem(ICE_CLEAR_SAVE_KEY, JSON.stringify(this.data)); } catch {}
  }
  unlock(opts) {
    const res = unlockIceClearRewards(this.data, opts);
    if (res.ok) this.save();
    return res;
  }
  toggle(id) {
    const res = toggleIceClearReward(this.data, id);
    if (res.ok) this.save();
    return res;
  }
}
export const iceClearStore = new IceClearStore();

const ICE_CLEAR_CSS = `
.title-overlay.ice-title-theme{
  background:
    radial-gradient(ellipse at 18% 12%,rgba(56,242,255,.26),transparent 52%),
    radial-gradient(ellipse at 80% 8%,rgba(125,211,252,.22),transparent 46%),
    linear-gradient(170deg,rgba(5,22,42,.68),rgba(3,12,26,.86) 58%,rgba(2,8,18,.94))!important;
}
.title-overlay.ice-title-theme .title-card{
  border-color:rgba(125,211,252,.58)!important;
  box-shadow:0 26px 80px rgba(0,10,26,.72),0 0 42px rgba(56,242,255,.16),inset 0 0 0 1px rgba(165,243,255,.1)!important;
  background:linear-gradient(165deg,rgba(8,26,46,.9),rgba(4,14,28,.94))!important;
}
.title-overlay.ice-title-theme .title-kicker{color:#a5f3ff!important;text-shadow:0 0 12px rgba(125,211,252,.5);}
.title-overlay.ice-title-theme .game-title{color:#eafcff!important;text-shadow:0 0 20px rgba(125,211,252,.5);}
.title-overlay.ice-title-theme .game-title span{color:#7dd3fc!important;}
.title-overlay.ice-title-theme .game-tagline{color:#bfe6ff!important;}
.title-overlay.ice-title-theme .btn-hero{background:linear-gradient(120deg,#0b6f95,#38d8ff)!important;border-color:#a5f3ff!important;color:#03131f!important;}
#ice-title-scene{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0;display:none;}
.title-overlay.ice-title-theme #ice-title-scene{display:block;}
#ice-title-scene .ice-aurora{position:absolute;left:-10%;right:-10%;top:4%;height:36%;background:linear-gradient(100deg,transparent 8%,rgba(56,242,255,.2) 28%,rgba(192,132,252,.16) 48%,rgba(125,211,252,.22) 68%,transparent 92%);filter:blur(26px);transform:rotate(-5deg);animation:iceAurora 9s ease-in-out infinite alternate;}
#ice-title-scene .ice-peak{position:absolute;bottom:0;width:46%;height:38%;background:linear-gradient(180deg,rgba(125,211,252,.28),rgba(6,20,38,.75));clip-path:polygon(8% 100%,34% 26%,48% 48%,62% 12%,96% 100%);opacity:.75;}
#ice-title-scene .ice-peak.p1{left:-6%;}
#ice-title-scene .ice-peak.p2{right:-8%;height:44%;opacity:.55;transform:scaleX(-1);}
#ice-title-scene .ice-sea{position:absolute;left:0;right:0;bottom:0;height:16%;background:repeating-linear-gradient(180deg,rgba(165,243,255,.14) 0 1px,transparent 1px 16px),linear-gradient(180deg,rgba(56,152,196,.18),rgba(2,10,22,.7));}
#ice-title-scene .ice-snow{position:absolute;inset:0;background-image:radial-gradient(circle,rgba(224,246,255,.85) 0 1.2px,transparent 1.6px),radial-gradient(circle,rgba(165,243,255,.6) 0 1px,transparent 1.4px);background-size:64px 64px,41px 41px;background-position:0 0,17px 23px;opacity:.55;animation:iceSnow 12s linear infinite;}
@keyframes iceAurora{from{opacity:.65;transform:translateY(-6px) rotate(-5deg);}to{opacity:1;transform:translateY(8px) rotate(-2deg);}}
@keyframes iceSnow{from{background-position:0 0,17px 23px;}to{background-position:0 128px,17px 105px;}}
#title-ice-title-badge{display:none;margin-top:4px;padding:3px 8px;border-radius:999px;border:1px solid rgba(245,196,81,.5);background:rgba(245,196,81,.12);color:#fff3c4;font-size:10.5px;font-weight:900;letter-spacing:.4px;box-shadow:0 0 12px rgba(245,196,81,.15);width:fit-content;}
.title-overlay.ice-has-title #title-ice-title-badge{display:inline-flex;align-items:center;gap:4px;}
#title-ice-maiden{display:none;margin-top:8px;align-items:center;gap:8px;padding:6px 9px;border-radius:12px;border:1px solid rgba(125,211,252,.45);background:linear-gradient(135deg,rgba(56,242,255,.14),rgba(5,15,30,.85));width:fit-content;max-width:100%;}
.sword-maiden-look #title-ice-maiden{display:flex;}
#title-ice-maiden img{width:46px;height:46px;border-radius:10px;object-fit:cover;border:1px solid rgba(165,243,255,.55);box-shadow:0 0 14px rgba(56,242,255,.28);}
#title-ice-maiden .ice-maiden-meta{display:flex;flex-direction:column;gap:1px;}
#title-ice-maiden b{font-size:11.5px;color:#eafcff;font-weight:900;}
#title-ice-maiden small{font-size:9px;color:#9ed6f7;line-height:1.3;}
.sword-maiden-look #title-hero-badge{border-color:rgba(125,211,252,.6)!important;box-shadow:0 0 0 1px rgba(165,243,255,.18),0 0 22px rgba(56,242,255,.22);}
.sword-maiden-look #hero-avatar-frame{border-color:#a5f3ff!important;box-shadow:0 0 14px rgba(56,242,255,.45)!important;position:relative;}
.sword-maiden-look #title-hero-img{filter:saturate(1.08) drop-shadow(0 0 8px rgba(125,211,252,.45));}
#ice-maiden-aura{position:fixed;inset:0;pointer-events:none;z-index:5;display:none;box-shadow:inset 0 0 90px rgba(56,242,255,.16),inset 0 0 24px rgba(165,243,255,.12);}
.sword-maiden-look #ice-maiden-aura{display:block;}

#ice-reward-overlay{position:fixed;inset:0;z-index:104;background:rgba(2,6,14,.86);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:14px;}
#ice-reward-overlay.hidden{display:none!important;}
.icr-modal{width:min(980px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:9px;padding:14px 17px;border-radius:18px;background:radial-gradient(circle at 50% 0%,rgba(14,52,78,.62),rgba(7,13,24,.98) 48%,rgba(4,8,16,.99));border:1px solid rgba(125,211,252,.45);box-shadow:0 24px 90px rgba(0,0,0,.65),inset 0 0 0 1px rgba(255,255,255,.03);color:#e8f2ff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.icr-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.icr-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#a5f3ff;}
.icr-title{margin:2px 0 0;font-size:20px;font-weight:900;}
.icr-head-right{display:flex;align-items:center;gap:7px;margin-left:auto;flex-wrap:wrap;}
.icr-stat{display:flex;align-items:center;gap:5px;padding:6px 10px;border-radius:10px;background:rgba(125,211,252,.1);border:1px solid rgba(125,211,252,.3);font-size:10.5px;color:#cfeaff;}
.icr-stat b{font:900 13px/1 ui-monospace,Menlo,monospace;color:#fff;}
.icr-x{width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#cfe3ff;font-size:18px;line-height:1;cursor:pointer;}
.icr-banner{padding:9px 11px;border-radius:11px;border:1px solid rgba(125,211,252,.26);background:rgba(6,14,26,.76);font-size:11px;line-height:1.55;color:#cfe3ff;}
.icr-banner.locked{border-color:rgba(255,255,255,.14);color:#9db1cc;}
.icr-banner.unlocked{border-color:rgba(245,196,81,.45);background:rgba(245,196,81,.08);color:#fff3c4;}
.icr-banner b{color:#fff3c4;}
.icr-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;}
.icr-card{padding:10px 11px;border-radius:13px;border:1px solid rgba(255,255,255,.11);background:rgba(7,14,26,.82);display:flex;flex-direction:column;gap:6px;min-width:0;}
.icr-card.unlocked{border-color:color-mix(in srgb,var(--rc,#7dd3fc) 48%,transparent);background:linear-gradient(155deg,color-mix(in srgb,var(--rc,#7dd3fc) 10%,rgba(7,14,26,.9)),rgba(5,10,20,.92));}
.icr-card.equipped{box-shadow:inset 0 0 20px color-mix(in srgb,var(--rc,#7dd3fc) 9%,transparent);}
.icr-card-head{display:flex;gap:8px;align-items:center;}
.icr-ic{width:32px;height:32px;flex:0 0 32px;border-radius:9px;display:flex;align-items:center;justify-content:center;border:1px solid color-mix(in srgb,var(--rc,#7dd3fc) 45%,transparent);color:var(--rc,#7dd3fc);background:color-mix(in srgb,var(--rc,#7dd3fc) 11%,rgba(7,14,26,.9));}
.icr-card:not(.unlocked) .icr-ic{border-style:solid;border-color:rgba(148,163,184,.28);color:#94a3b8;background:#131c2e;}
.icr-ic .ic{width:18px;height:18px;}
.icr-name{font-size:12.5px;font-weight:900;line-height:1.25;color:#eef7ff;}
.icr-desc{font-size:10.5px;line-height:1.55;color:#a9bdd7;flex:1;}
.icr-status{font-size:10px;font-weight:900;color:#94a3b8;}
.icr-card.unlocked .icr-status{color:#7dffb4;}
.icr-btn{padding:7px 10px;border-radius:8px;border:1px solid rgba(125,211,252,.42);background:rgba(125,211,252,.14);color:#dff6ff;font-size:11px;font-weight:900;cursor:pointer;}
.icr-btn:hover:not(:disabled){border-color:#7dd3fc;background:rgba(125,211,252,.24);}
.icr-btn:disabled{opacity:1;cursor:not-allowed;background:#172033;border-color:rgba(148,163,184,.28);color:#94a3b8;}
.icr-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:10px;color:#7d93b2;}
.icr-foot small{margin-right:auto;}
.icr-close-btn{padding:7px 13px;border-radius:9px;border:1px solid rgba(125,211,252,.32);background:rgba(125,211,252,.11);color:#dff6ff;font-size:11px;font-weight:900;cursor:pointer;}
@media (max-width:900px){.icr-cards{grid-template-columns:1fr;}}
`;

export class IceClearRewardsMode {
  constructor(game) {
    this.game = game;
    this.store = iceClearStore;
    this.overlay = null;
    this._from = "stronghold";
    this._titleOriginals = null;
    this._injectStyles();
    this._mountDom();
    this._bind();
    this._hookEvents();
    this.applyTitleRewards();
    if (typeof window !== "undefined") window.__STARBLADE_ICE_REWARDS__ = this;
  }
  _injectStyles() {
    if (document.getElementById("ice-reward-style")) return;
    const st = document.createElement("style");
    st.id = "ice-reward-style";
    st.textContent = ICE_CLEAR_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (!document.getElementById("ice-maiden-aura")) {
      const aura = document.createElement("div");
      aura.id = "ice-maiden-aura";
      document.body.appendChild(aura);
    }
    if (document.getElementById("ice-reward-overlay")) { this.overlay = document.getElementById("ice-reward-overlay"); return; }
    const el = document.createElement("div");
    el.id = "ice-reward-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="icr-modal">
        <header class="icr-head">
          <div>
            <div class="icr-kicker">冰海通关奖励</div>
            <h2 class="icr-title">冰海通关礼</h2>
          </div>
          <div class="icr-head-right">
            <span class="icr-stat">状态 <b id="ice-reward-state">未解锁</b></span>
            <button id="ice-reward-close-x" class="icr-x" type="button" title="返回据点">×</button>
          </div>
        </header>
        <div id="ice-reward-banner" class="icr-banner locked"></div>
        <div id="ice-reward-cards" class="icr-cards"></div>
        <div class="icr-foot">
          <small>完成一次冰海远征（二十节点抵达归航信标）即可解锁全部三件奖励 · 可随时启用/停用 · Esc 返回据点</small>
          <button id="ice-reward-close-btn" class="icr-close-btn" type="button">关闭</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      const btn = e.target?.closest?.("[data-ice-toggle]");
      if (btn && !btn.disabled) { this.toggle(btn.dataset.iceToggle); return; }
      if (e.target?.closest?.("#ice-reward-close-x") || e.target?.closest?.("#ice-reward-close-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
      else if (e.code === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }
  _hookEvents() {
    window.addEventListener("starblade:expedition-finish", e => {
      const result = e.detail?.result;
      if (!result?.victory) return;
      const first = this.unlockNow("expedition_victory");
      if (first) {
        this.game?.ui?.showToast?.("冰海通关奖励解锁！", "新称号「冰海归航者」· 剑姬外观 · 冰海版标题画面", "#7dd3fc");
        this.game?.audio?.playSynergy?.();
      }
    });
    this.game?.events?.on?.("title", () => this.applyTitleRewards());
  }
  unlockNow(source = "expedition_victory") {
    const res = this.store.unlock({ source });
    if (res.ok && res.firstTime) {
      this.applyTitleRewards();
      if (this.isOpen()) this.render();
    }
    return res.firstTime;
  }
  toggle(id) {
    const res = this.store.toggle(id);
    if (res.ok) {
      this.game?.audio?.playUpgradePick?.();
      this.applyTitleRewards();
      this.render();
    }
    return res;
  }
  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open(from) {
    const shOpen = !document.getElementById("stronghold-overlay")?.classList.contains("hidden");
    const armOpen = !document.getElementById("armory-overlay")?.classList.contains("hidden");
    this._from = from || (shOpen ? "stronghold" : armOpen ? "armory" : "title");
    for (const id of ["title-overlay", "armory-overlay", "expedition-overlay", "stronghold-overlay", "fishing-overlay", "showroom-overlay", "crafting-overlay", "double-overlay", "companion-quest-overlay", "journal-overlay"]) {
      document.getElementById(id)?.classList.add("hidden");
    }
    this.overlay?.classList.remove("hidden");
    this.render();
    return this.store.data;
  }
  close() {
    this.overlay?.classList.add("hidden");
    if (this._from === "stronghold") {
      document.getElementById("stronghold-overlay")?.classList.remove("hidden");
      window.__STARBLADE_STRONGHOLD__?.render?.();
    } else if (this._from === "armory") {
      document.getElementById("title-overlay")?.classList.remove("hidden");
      document.getElementById("armory-overlay")?.classList.remove("hidden");
    } else {
      document.getElementById("title-overlay")?.classList.remove("hidden");
    }
  }
  _ensureTitleDom() {
    const title = document.getElementById("title-overlay");
    if (!title) return null;
    const card = title.querySelector(".title-card");
    if (!card) return null;
    if (!this._titleOriginals) {
      this._titleOriginals = {
        kicker: title.querySelector(".title-kicker")?.textContent || "雨夜屋顶 · 裂渊城",
        titleSub: title.querySelector(".game-title span")?.textContent || "STARBLADE · ABYSSAL OVERDRIVE",
      };
    }
    if (!document.getElementById("ice-title-scene")) {
      const scene = document.createElement("div");
      scene.id = "ice-title-scene";
      scene.innerHTML = `<div class="ice-aurora"></div><div class="ice-peak p1"></div><div class="ice-peak p2"></div><div class="ice-sea"></div><div class="ice-snow"></div>`;
      title.insertBefore(scene, card);
    }
    if (!document.getElementById("title-ice-title-badge")) {
      const badge = document.createElement("div");
      badge.id = "title-ice-title-badge";
      badge.innerHTML = `${iconSvg("nova")}<span>称号 · 冰海归航者</span>`;
      title.querySelector(".title-kicker")?.insertAdjacentElement("afterend", badge);
    }
    if (!document.getElementById("title-ice-maiden")) {
      const maiden = document.createElement("div");
      maiden.id = "title-ice-maiden";
      maiden.innerHTML = `<img src="assets/portraits/hero-yuki-katana-arctic_zero.png" alt="霜刃剑姬外观" draggable="false"><div class="ice-maiden-meta"><b>剑姬外观 · 霜刃剑姬</b><small>冰海远征通关限定外观</small></div>`;
      title.querySelector(".title-hero-badge")?.insertAdjacentElement("afterend", maiden);
    }
    return title;
  }
  applyTitleRewards() {
    const d = this.store.data;
    if (!d.unlocked) {
      const lockedTitle = document.getElementById("title-overlay");
      lockedTitle?.classList.remove("ice-title-theme", "ice-has-title");
      document.body.classList.remove("sword-maiden-look", "ice-theme-active");
      return;
    }
    const title = this._ensureTitleDom();
    if (!title) return;
    const themeOn = isIceRewardEquipped(d, "titleTheme");
    const titleOn = isIceRewardEquipped(d, "title");
    const maidenOn = isIceRewardEquipped(d, "swordMaiden");
    title.classList.toggle("ice-title-theme", themeOn);
    title.classList.toggle("ice-has-title", titleOn);
    document.body.classList.toggle("sword-maiden-look", maidenOn);
    document.body.classList.toggle("ice-theme-active", themeOn);
    const kicker = title.querySelector(".title-kicker");
    if (kicker) kicker.textContent = themeOn ? "霜寂星海 · 远征归航" : this._titleOriginals.kicker;
    const sub = title.querySelector(".game-title span");
    if (sub) sub.textContent = themeOn ? "STARBLADE · FROST SEA EDITION" : this._titleOriginals.titleSub;
    const scene = document.getElementById("ice-title-scene");
    if (scene) scene.style.display = themeOn ? "block" : "none";
    const maiden = document.getElementById("title-ice-maiden");
    if (maiden) maiden.style.display = maidenOn ? "flex" : "none";
    const badge = document.getElementById("title-ice-title-badge");
    if (badge) badge.style.display = titleOn ? "inline-flex" : "none";
  }
  render() {
    if (!this.overlay) return;
    const $ = id => this.overlay.querySelector("#" + id);
    const d = this.store.data;
    $("ice-reward-state").textContent = d.unlocked ? "已解锁" : "未解锁";
    const banner = $("ice-reward-banner");
    banner.className = `icr-banner ${d.unlocked ? "unlocked" : "locked"}`;
    banner.innerHTML = d.unlocked
      ? `<b>冰海通关达成：</b>三项奖励已解锁并生效！可在下方切换启用/停用；当前称号「冰海归航者」、剑姬外观「霜刃剑姬」与冰海版标题画面均会同步到标题界面与出战界面。`
      : `<b>尚未解锁：</b>完成一次冰海远征（二十节点抵达归航信标）后，自动解锁<b>新称号「冰海归航者」</b>、<b>剑姬外观「霜刃剑姬」</b>与<b>冰海版标题画面</b>。`;
    $("ice-reward-cards").innerHTML = ICE_CLEAR_REWARDS.map(r => {
      const unlocked = !!d[r.id]?.unlocked;
      const equipped = isIceRewardEquipped(d, r.id);
      return `<article class="icr-card ${unlocked ? "unlocked" : ""} ${equipped ? "equipped" : ""}" data-ice-reward="${r.id}" style="--rc:${r.color}">
        <div class="icr-card-head">
          <span class="icr-ic">${iconSvg(r.icon)}</span>
          <div><div class="icr-name">${r.name}</div></div>
        </div>
        <div class="icr-desc">${r.desc}</div>
        <div class="icr-status" data-ice-status="${r.id}">${unlocked ? (equipped ? "已解锁 · 已启用" : "已解锁 · 已停用") : "未解锁 · 冰海远征通关奖励"}</div>
        <button type="button" class="icr-btn" data-ice-toggle="${r.id}" ${unlocked ? "" : "disabled"}>${unlocked ? (equipped ? "停用" : "启用") : "未解锁"}</button>
      </article>`;
    }).join("");
  }
}
