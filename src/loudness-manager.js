// V0279 响度管理：实时监控战场大场面负荷（敌群/弹幕/爆炸/Boss）自动压限防止爆音削波，并提供「耳机 / 外放」两套持久化母带预设。
import { iconSvg } from "./icons.js";

export const LOUDNESS_SAVE_KEY = "starblade_loudness_preset_v1";

export const LOUDNESS_PRESETS = Object.freeze({
  headphones: Object.freeze({
    id: "headphones",
    name: "耳机预设",
    en: "HEADPHONES · EAR-SAFE WIDE",
    color: "#38f2ff",
    threshold: -14,
    knee: 16,
    ratio: 6,
    attack: 0.003,
    release: 0.16,
    masterGain: 0.84,
    crowdThresholdShift: -8,
    crowdRatioBoost: 8,
    maxCrowdDuckDb: -4.5,
    desc: "宽动态与护耳峰值天花板（-14dB / 6:1），大场面平滑压限防刺耳。",
  }),
  speakers: Object.freeze({
    id: "speakers",
    name: "外放预设",
    en: "SPEAKERS · PUNCHY BROADCAST",
    color: "#ffd166",
    threshold: -20,
    knee: 10,
    ratio: 10,
    attack: 0.0015,
    release: 0.11,
    masterGain: 0.96,
    crowdThresholdShift: -7,
    crowdRatioBoost: 8,
    maxCrowdDuckDb: -6.5,
    desc: "更紧密的广播级压限与响度补偿（-20dB / 10:1），桌面外放清晰饱满不破音。",
  }),
});

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function computeSceneChaos({ enemies = 0, bullets = 0, bursts = 0, hasBoss = false } = {}) {
  const eTerm = clamp((Number(enemies) || 0) / 22, 0, 1) * 0.45;
  const bTerm = clamp((Number(bullets) || 0) / 48, 0, 1) * 0.35;
  const xTerm = clamp((Number(bursts) || 0) / 14, 0, 1) * 0.25;
  const bossBonus = hasBoss ? 0.18 : 0;
  return +clamp(eTerm + bTerm + xTerm + bossBonus, 0, 1).toFixed(3);
}

export function computeLoudnessProfile(presetId = "headphones", scene = {}) {
  const p = LOUDNESS_PRESETS[presetId] || LOUDNESS_PRESETS.headphones;
  const chaos = typeof scene === "number" ? clamp(scene, 0, 1) : computeSceneChaos(scene);
  // Auto-limiter ramps smoothly once chaos crosses 0.35 (big combat set-piece)
  const crowdFactor = +clamp((chaos - 0.35) / 0.65, 0, 1).toFixed(3);
  const crowdLimiting = crowdFactor > 0.05;
  const threshold = +(p.threshold + p.crowdThresholdShift * crowdFactor).toFixed(1);
  const ratio = +(p.ratio + p.crowdRatioBoost * crowdFactor).toFixed(1);
  const duckDb = +(p.maxCrowdDuckDb * crowdFactor).toFixed(2);
  const sfxScale = +Math.pow(10, duckDb / 20).toFixed(3);
  return {
    presetId: p.id,
    presetName: p.name,
    chaos,
    crowdFactor,
    crowdLimiting,
    threshold,
    knee: p.knee,
    ratio,
    attack: p.attack,
    release: p.release,
    masterGain: p.masterGain,
    duckDb,
    sfxScale,
  };
}

export class LoudnessManagerEngine {
  constructor(sound) {
    this.sound = sound;
    this.presetId = this._loadPreset();
    this.profile = computeLoudnessProfile(this.presetId, 0);
    this.applyCount = 0;
    this.crowdEngageCount = 0;
    this._wasCrowd = false;
  }
  _loadPreset() {
    try {
      const saved = localStorage.getItem(LOUDNESS_SAVE_KEY);
      return LOUDNESS_PRESETS[saved] ? saved : "headphones";
    } catch { return "headphones"; }
  }
  _savePreset() {
    try { localStorage.setItem(LOUDNESS_SAVE_KEY, this.presetId); } catch {}
  }
  setPreset(presetId) {
    if (!LOUDNESS_PRESETS[presetId]) return { ok: false, reason: "unknown_preset" };
    this.presetId = presetId;
    this._savePreset();
    this.applyScene(this.profile.chaos);
    return { ok: true, presetId, profile: { ...this.profile } };
  }
  applyScene(sceneOrChaos = 0) {
    const prof = computeLoudnessProfile(this.presetId, sceneOrChaos);
    this.profile = prof;
    if (prof.crowdLimiting && !this._wasCrowd) this.crowdEngageCount++;
    this._wasCrowd = prof.crowdLimiting;
    this.applyCount++;

    const a = this.sound;
    if (!a?.ctx || !a.comp) return prof;
    if (this._appliedOnce && this._lastPresetId === this.presetId && Math.abs((this._lastAppliedChaos ?? -1) - prof.chaos) < 0.012) {
      return prof;
    }
    this._appliedOnce = true;
    this._lastPresetId = this.presetId;
    this._lastAppliedChaos = prof.chaos;
    const t = a.ctx.currentTime;
    try {
      a.comp.threshold.setTargetAtTime(prof.threshold, t, 0.04);
      a.comp.knee.setTargetAtTime(prof.knee, t, 0.04);
      a.comp.ratio.setTargetAtTime(prof.ratio, t, 0.04);
      a.comp.attack.setTargetAtTime(prof.attack, t, 0.02);
      a.comp.release.setTargetAtTime(prof.release, t, 0.05);
      if (a.master && !a.muted) {
        a.master.gain.setTargetAtTime(prof.masterGain, t, 0.04);
      }
      if (a.sfxGain) {
        a.sfxGain.gain.setTargetAtTime(0.9 * prof.sfxScale, t, 0.05);
      }
    } catch {}
    return prof;
  }
  getDiagnostics() {
    const comp = this.sound?.comp;
    return {
      presetId: this.presetId,
      presetName: LOUDNESS_PRESETS[this.presetId]?.name || this.presetId,
      profile: { ...this.profile },
      liveCompressor: comp ? {
        threshold: +comp.threshold.value.toFixed(1),
        ratio: +comp.ratio.value.toFixed(1),
        reductionDb: +(comp.reduction || 0).toFixed(2),
      } : null,
      applyCount: this.applyCount,
      crowdEngageCount: this.crowdEngageCount,
    };
  }
}

const LM_CSS = `
.sblm-panel{margin-top:10px;padding:10px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(16,22,32,.92),rgba(10,12,20,.96));border:1px solid rgba(56,242,255,.36);}
.sblm-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
.sblm-title{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:900;color:#eaf8ff;}
.sblm-title .ic{width:15px;height:15px;color:#38f2ff;}
.sblm-sub{font-size:10px;color:#9eb6cf;margin-top:2px;}
.sblm-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;}
.sblm-btn{padding:5px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#cfe2f7;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sblm-btn.on{border-color:#ffd166;background:rgba(255,209,102,.2);color:#fff8dc;}
.sblm-meta{margin-top:7px;font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#b2c9e0;}
`;

export class LoudnessManagerMode {
  constructor(game) {
    this.game = game;
    this.engine = new LoudnessManagerEngine(game?.audio);
    this._burstEnergy = 0;
    this._simulateBigScene = false;
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_LOUDNESS__ = this;
  }
  _injectStyles() {
    if (document.getElementById("loudness-mgr-style")) return;
    const st = document.createElement("style");
    st.id = "loudness-mgr-style";
    st.textContent = LM_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("hit", () => { this._burstEnergy = Math.min(20, this._burstEnergy + 0.9); });
    g.events.on("kill", () => { this._burstEnergy = Math.min(20, this._burstEnergy + 1.8); });
    g.events.on("step", ({ realDt = 1 / 60 } = {}) => {
      this._burstEnergy = Math.max(0, this._burstEnergy - realDt * 4.5);
      if (this._simulateBigScene) {
        this.engine.applyScene(0.95);
        return;
      }
      const enemies = g.enemies?.length || 0;
      const bullets = (g.bullets?.length || 0) + (g.enemyBullets?.length || 0);
      const hasBoss = (g.enemies || []).some(e => e && e.hp > 0 && (e.isBoss || e.isLord));
      this.engine.applyScene({ enemies, bullets, bursts: this._burstEnergy, hasBoss });
    });
    g.events.on("title", () => {
      this._burstEnergy = 0;
      if (!this._simulateBigScene) this.engine.applyScene(0);
    });
  }
  setPreset(presetId) {
    const res = this.engine.setPreset(presetId);
    this.game?.events?.emit?.("audio:loudness_preset", res);
    return res;
  }
  toggleBigSceneSim() {
    this._simulateBigScene = !this._simulateBigScene;
    this.engine.applyScene(this._simulateBigScene ? 0.95 : 0);
    return this.getDiagnostics();
  }
  getDiagnostics() { return this.engine.getDiagnostics(); }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    const p = d.profile;
    return `<section class="sblm-panel" id="sblm-panel">
      <div class="sblm-head">
        <div>
          <div class="sblm-title">${iconSvg("wave")}<span>V0279 响度管理 · 大场面自动压限 × 耳机/外放预设</span></div>
          <div class="sblm-sub">实时根据同屏敌群/弹幕/爆裂密度拉深压限阈值并柔和压低音效防止爆音，预设跨刷新自动保存</div>
        </div>
        <div class="sblm-row">
          <button type="button" class="sblm-btn${d.presetId === "headphones" ? " on" : ""}" data-sblm-preset="headphones">耳机预设</button>
          <button type="button" class="sblm-btn${d.presetId === "speakers" ? " on" : ""}" data-sblm-preset="speakers">外放预设</button>
          <button type="button" class="sblm-btn${this._simulateBigScene ? " on" : ""}" id="sblm-sim">${this._simulateBigScene ? "退出大场面模拟" : "模拟大场面压限"}</button>
        </div>
      </div>
      <div class="sblm-meta">当前：${d.presetName} · 场面负荷 ${Math.round(p.chaos * 100)}%（${p.crowdLimiting ? "自动压限激活" : "常规动态"}） · 阈值 ${p.threshold}dB / ${p.ratio}:1 · 音效衰减 ${p.duckDb}dB · 压限触发 ${d.crowdEngageCount} 次</div>
    </section>`;
  }
  bindPanelEvents(host) {
    host?.querySelectorAll("[data-sblm-preset]").forEach(b => b.addEventListener("click", () => {
      this.setPreset(b.dataset.sblmPreset);
      window.__STARBLADE_HUB__?.renderBody?.();
    }));
    host?.querySelector("#sblm-sim")?.addEventListener("click", () => {
      this.toggleBigSceneSim();
      window.__STARBLADE_HUB__?.renderBody?.();
    });
  }
}
