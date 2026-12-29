// V0289 熔炉界面皮肤：铸铁锤纹面板 + 四角三维金属铆钉边框，支持自动适配熔炉区/守炉模式或在暂停/设置菜单中全局开启并持久化。

export const FORGE_UI_SKIN_SAVE_KEY = "starblade_forge_ui_skin_v1";

// 4-corner 3D metallic rivet bolts (gleaming forged iron-brass dome + dark recessed bolt collar)
const RIVETS_4 = `
  radial-gradient(circle at 9px 9px, #ffe6b8 0 1.4px, #8c786c 1.6px 3.6px, #120d0e 3.8px 4.8px, transparent 5.2px),
  radial-gradient(circle at calc(100% - 9px) 9px, #ffe6b8 0 1.4px, #8c786c 1.6px 3.6px, #120d0e 3.8px 4.8px, transparent 5.2px),
  radial-gradient(circle at 9px calc(100% - 9px), #ffe6b8 0 1.4px, #8c786c 1.6px 3.6px, #120d0e 3.8px 4.8px, transparent 5.2px),
  radial-gradient(circle at calc(100% - 9px) calc(100% - 9px), #ffe6b8 0 1.4px, #8c786c 1.6px 3.6px, #120d0e 3.8px 4.8px, transparent 5.2px)`;

const RIVETS_6 = `${RIVETS_4},
  radial-gradient(circle at 50% 9px, #ffe6b8 0 1.3px, #8c786c 1.5px 3.3px, #120d0e 3.5px 4.5px, transparent 4.9px),
  radial-gradient(circle at 50% calc(100% - 9px), #ffe6b8 0 1.3px, #8c786c 1.5px 3.3px, #120d0e 3.5px 4.5px, transparent 4.9px)`;

const CAST_IRON_SURFACE = `
  repeating-linear-gradient(135deg, rgba(255,220,180,.028) 0 2px, rgba(0,0,0,.09) 2px 5px),
  radial-gradient(ellipse at 50% 110%, rgba(255,108,38,.18), transparent 62%),
  linear-gradient(175deg, #2b2527 0%, #1c1719 52%, #130f11 100%)`;

const FORGE_UI_CSS = `
/* ===== V0289 熔炉铸铁界面皮肤：铸铁锤纹面板 + 三维金属铆钉边框 ===== */
body.forge-ui-skin .vital-card,
body.forge-ui-skin .rank-panel,
body.forge-ui-skin .boss-hud-inner,
body.forge-ui-skin .score-row,
body.forge-ui-skin .stage-pill,
body.forge-ui-skin .skill-slot,
body.forge-ui-skin .icon-btn{
  background: ${RIVETS_4}, ${CAST_IRON_SURFACE}!important;
  border: 2px solid #75645c!important;
  border-radius: 6px!important;
  box-shadow:
    inset 0 1px 0 rgba(255,224,172,.26),
    inset 0 -2px 0 rgba(0,0,0,.78),
    inset 0 0 14px rgba(255,96,36,.12),
    0 0 0 1.5px #0e0a0b,
    0 8px 22px rgba(0,0,0,.62)!important;
}
body.forge-ui-skin .stage-pill{
  padding-left: 20px!important;
  padding-right: 20px!important;
  color: #ffe8cc!important;
}
body.forge-ui-skin .stage-dot{
  background: #ff7a28!important;
  box-shadow: 0 0 10px #ff7a28!important;
}
body.forge-ui-skin .vital-card{
  padding: 10px 16px!important;
}
body.forge-ui-skin .hero-avatar-frame{
  border: 2px solid #b5895a!important;
  box-shadow: inset 0 0 10px rgba(0,0,0,.65), 0 0 12px rgba(255,132,48,.3)!important;
}
body.forge-ui-skin .hud-hero-line{color:#ffe6c2!important;}
body.forge-ui-skin .bar-track{
  background: #0d0a0b!important;
  border: 1px solid #594a44!important;
  box-shadow: inset 0 2px 4px rgba(0,0,0,.8)!important;
}
body.forge-ui-skin .hp-fill{
  background: linear-gradient(90deg, #b91c1c, #ff6b35, #ffd166)!important;
}
body.forge-ui-skin .energy-fill{
  background: linear-gradient(90deg, #d97706, #ffd166, #fff6c8)!important;
}
body.forge-ui-skin .boss-hud-inner{
  background: ${RIVETS_6}, ${CAST_IRON_SURFACE}!important;
  border-color: #9e6b48!important;
  padding: 10px 18px!important;
}
body.forge-ui-skin .boss-tag{color:#ff9f1c!important;}
body.forge-ui-skin .boss-name, body.forge-ui-skin #boss-name{color:#fff3dc!important;}
body.forge-ui-skin .boss-bar{
  background: #0d090a!important;
  border: 1.5px solid #6b554b!important;
}
body.forge-ui-skin .boss-fill{
  background: linear-gradient(90deg, #991b1b, #ef4444, #ff9f1c)!important;
}
body.forge-ui-skin .skill-slot{
  border-color: #7d685d!important;
}
body.forge-ui-skin .skill-key{
  background: #141012!important;
  border: 1px solid #9c7c60!important;
  color: #ffd89a!important;
}
body.forge-ui-skin .skill-name{color:#e8d6c4!important;}
body.forge-ui-skin .score-v{color:#ffd166!important;}

/* Ensure Pause & Settings overlays always sit strictly above Boss VS intro cards */
#pause-overlay{z-index:220!important;}
#settings-overlay{z-index:225!important;}

/* Heavy Riveted Cast-Iron Modal Frames */
body.forge-ui-skin .modal-box,
body.forge-ui-skin .fd-modal,
body.forge-ui-skin .mk-modal,
body.forge-ui-skin .dcr-modal,
body.forge-ui-skin .sbx-modal,
body.forge-ui-skin .bsq-modal,
body.forge-ui-skin .gl-modal,
body.forge-ui-skin .bw-modal,
body.forge-ui-skin .dw-modal,
body.forge-ui-skin .title-card{
  background: ${RIVETS_6}, ${CAST_IRON_SURFACE}!important;
  border: 2.5px solid #8a7468!important;
  border-radius: 10px!important;
  box-shadow:
    inset 0 2px 0 rgba(255,222,168,.24),
    inset 0 -3px 0 rgba(0,0,0,.82),
    inset 0 0 34px rgba(255,96,36,.12),
    0 0 0 2px #0f0b0c,
    0 24px 72px rgba(0,0,0,.82)!important;
}
body.forge-ui-skin .up-kicker{color:#ffd166!important;}
body.forge-ui-skin .up-title{color:#fff5e2!important;text-shadow:0 2px 10px rgba(255,112,42,.35)!important;}
body.forge-ui-skin .btn-primary{
  background: linear-gradient(180deg, #d9521e, #9c2b14)!important;
  border: 1.5px solid #ffd166!important;
  color: #fff8e6!important;
  box-shadow: inset 0 1px 0 rgba(255,240,196,.4), 0 4px 16px rgba(255,90,34,.34)!important;
}
body.forge-ui-skin .btn-secondary{
  background: linear-gradient(180deg, #3a3133, #231d1f)!important;
  border: 1.5px solid #8c766b!important;
  color: #f4e4d2!important;
}
.forge-skin-badge{
  display:inline-flex;align-items:center;gap:6px;margin-left:8px;padding:2px 8px;
  border-radius:4px;border:1px solid #9e7c5a;background:rgba(42,32,28,.85);
  font:900 9.5px/1.3 ui-monospace,Menlo,monospace;color:#ffd166;letter-spacing:.6px;
}
`;

export function normalizeSkinMode(mode) {
  return mode === "on" || mode === "off" || mode === "auto" ? mode : "auto";
}

export function shouldApplyForgeSkin(mode = "auto", { inForgeZone = false, inFurnaceDefense = false, inFoundryOverlay = false } = {}) {
  const m = normalizeSkinMode(mode);
  if (m === "on") return true;
  if (m === "off") return false;
  return !!(inForgeZone || inFurnaceDefense || inFoundryOverlay);
}

export class ForgeUiSkinMode {
  constructor(game) {
    this.game = game;
    this.mode = this._load(); // "auto" | "on" | "off"
    this.active = false;
    this._injectStyles();
    this._mountSettingsToggle();
    this._hookGame();
    this.sync();
    if (typeof window !== "undefined") window.__STARBLADE_FORGE_UI_SKIN__ = this;
  }
  _load() {
    try { return normalizeSkinMode(localStorage.getItem(FORGE_UI_SKIN_SAVE_KEY)); }
    catch { return "auto"; }
  }
  _save() {
    try { localStorage.setItem(FORGE_UI_SKIN_SAVE_KEY, this.mode); } catch {}
  }
  _injectStyles() {
    if (typeof document === "undefined" || document.getElementById("forge-ui-skin-style")) return;
    const st = document.createElement("style");
    st.id = "forge-ui-skin-style";
    st.textContent = FORGE_UI_CSS;
    document.head.appendChild(st);
  }
  _mountSettingsToggle() {
    if (typeof document === "undefined") return;
    // 仅收纳在设置面板底部，避免污染暂停菜单的简洁布局
    const setGrid = document.querySelector("#settings-overlay .settings-grid");
    if (setGrid && !document.getElementById("set-forge-ui-skin")) {
      const lbl = document.createElement("label");
      lbl.className = "setting-check";
      lbl.innerHTML = `<input type="checkbox" id="set-forge-ui-skin"> 熔炉铸铁界面皮肤（铸铁面板与铆钉边框）`;
      setGrid.appendChild(lbl);
      lbl.querySelector("input")?.addEventListener("change", e => {
        this.setMode(e.target.checked ? "on" : "auto");
      });
    }
  }
  setMode(mode) {
    this.mode = normalizeSkinMode(mode);
    this._save();
    this.sync();
    this.game?.events?.emit?.("ui:forge_skin_change", { mode: this.mode, active: this.active });
    return this.getDiagnostics();
  }
  _detectContext() {
    const g = this.game;
    const inForgeZone = !!(g?.world?.map?.id === "city" && g.player && g.world.map?.area?.(g.player.x, g.player.y) === "forge");
    const inFurnaceDefense = !!window.__STARBLADE_FURNACE_DEFENSE__?.active;
    const inFoundryOverlay = ["foundry-overlay", "mkt-overlay", "bsq-overlay", "dynasty-reward-overlay"]
      .some(id => {
        const el = document.getElementById(id);
        return el && !el.classList.contains("hidden");
      });
    return { inForgeZone, inFurnaceDefense, inFoundryOverlay };
  }
  sync() {
    if (typeof document === "undefined") return false;
    const ctx = this._detectContext();
    const nextActive = shouldApplyForgeSkin(this.mode, ctx);
    this.active = nextActive;
    document.body.classList.toggle("forge-ui-skin", nextActive);
    const cb1 = document.getElementById("toggle-forge-ui-skin");
    if (cb1) cb1.checked = this.mode === "on";
    const cb2 = document.getElementById("set-forge-ui-skin");
    if (cb2) cb2.checked = this.mode === "on";
    return nextActive;
  }
  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("step", () => this.sync());
    g.events.on("title", () => this.sync());
    g.events.on("start", () => this.sync());
  }
  getDiagnostics() {
    return {
      mode: this.mode,
      active: this.active,
      bodyHasClass: typeof document !== "undefined" ? document.body.classList.contains("forge-ui-skin") : false,
    };
  }
}
