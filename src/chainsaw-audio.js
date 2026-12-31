// V0273 链锯音色：双冲程实时引擎合成，转速与音高随油量动态变化（低油量咳喘失速），切到金属护甲或锯墙时触发高频金属啸叫！
import { iconSvg } from "./icons.js";
import { soundRandom } from "./rng.js";

export const METALLIC_ENEMY_TYPES = Object.freeze(new Set([
  "warden", "boss", "carrier", "twin_a", "twin_b", "turret", "juggernaut", "crusher", "forge_lord", "shield",
]));

export function isMetallicTarget(target) {
  if (!target) return false;
  if (typeof target === "string") return target === "wall" || target === "pillar" || METALLIC_ENEMY_TYPES.has(target);
  if (target.isBoss || target.elite || (target.armor || 0) > 0 || (target.shield || 0) > 0 || (target.guardMax || 0) > 0) return true;
  return METALLIC_ENEMY_TYPES.has(String(target.type || "").toLowerCase());
}

// Pure RPM & harmonic profile strictly monotonic with fuelRatio [0..1]
export function chainsawRpmProfile(fuelRatio = 1, { sawing = false, wallSliding = false, heatMult = 1 } = {}) {
  const f = Math.max(0, Math.min(1, Number.isFinite(Number(fuelRatio)) ? Number(fuelRatio) : 0));
  if (f <= 0.001) {
    return {
      fuelRatio: 0,
      state: "stalled",
      rpm: 0,
      engineHz: 0,
      chainHz: 0,
      cutoffHz: 320,
      sputterDepth: 0,
      metalScreechHz: 0,
    };
  }
  const heatBoost = Math.max(0, Math.min(0.35, ((Number(heatMult) || 1) - 1) * 0.25));
  const active = !!(sawing || wallSliding);
  const rpm = active
    ? Math.round(2400 + f * 7200 * (1 + heatBoost))
    : Math.round(950 + f * 1450);
  const engineHz = +(active ? (66 + f * 154 * (1 + heatBoost)) : (38 + f * 36)).toFixed(1);
  const chainHz = +(active ? (210 + f * 540 * (1 + heatBoost)) : (110 + f * 95)).toFixed(1);
  const cutoffHz = Math.round(active ? (950 + f * 2950) : (420 + f * 520));
  const sputterDepth = f < 0.22 ? +((0.22 - f) / 0.22).toFixed(3) : 0;
  const metalScreechHz = Math.round(2350 + f * 1950 + (wallSliding ? 320 : 0));
  return {
    fuelRatio: +f.toFixed(3),
    state: wallSliding ? "metal_grind" : sawing ? (sputterDepth > 0 ? "low_fuel_saw" : "sawing") : (sputterDepth > 0 ? "low_fuel_idle" : "idle"),
    rpm,
    engineHz,
    chainHz,
    cutoffHz,
    sputterDepth,
    metalScreechHz,
  };
}

export class ChainsawAudioEngine {
  constructor(sound) {
    this.sound = sound;
    this.running = false;
    this.profile = chainsawRpmProfile(1, { sawing: false });
    this.nodes = null;
    this.nodesCreated = 0;
    this.screechCount = 0;
    this.stallCount = 0;
    this.refillCount = 0;
    this._lastScreechAt = -9;
    this.screechLog = [];
  }
  _ensureAudio() {
    const a = this.sound;
    if (!a) return null;
    try { a.unlock?.(); } catch {}
    return a?.ctx && a?.sfxGain ? a : null;
  }
  _buildGraph() {
    const a = this._ensureAudio();
    if (!a || this.nodes) return !!this.nodes;
    const ac = a.ctx;
    const engOsc = ac.createOscillator();
    engOsc.type = "sawtooth";
    const chainOsc = ac.createOscillator();
    chainOsc.type = "square";
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 2.8;
    const master = ac.createGain();
    master.gain.value = 0.0001;
    const engGain = ac.createGain();
    engGain.gain.value = 0.65;
    const chainGain = ac.createGain();
    chainGain.gain.value = 0.32;

    // Low-fuel sputter LFO modulating master amplitude
    const lfo = ac.createOscillator();
    lfo.type = "square";
    lfo.frequency.value = 9.5;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 0;

    engOsc.connect(engGain); engGain.connect(lp);
    chainOsc.connect(chainGain); chainGain.connect(lp);
    lp.connect(master); master.connect(a.sfxGain);
    lfo.connect(lfoGain); lfoGain.connect(master.gain);

    engOsc.start(); chainOsc.start(); lfo.start();
    this.nodesCreated += 3;
    this.nodes = { engOsc, chainOsc, lp, master, lfo, lfoGain };
    return true;
  }
  updateEngine(fuelRatio = 1, opts = {}) {
    const prof = chainsawRpmProfile(fuelRatio, opts);
    this.profile = prof;
    const a = this.sound;
    if (!this.running || !a?.ctx || a.muted) return prof;
    if (!this.nodes && !this._buildGraph()) return prof;
    const t = a.ctx.currentTime;
    const n = this.nodes;
    if (prof.state === "stalled") {
      n.master.gain.setTargetAtTime(0.0001, t, 0.04);
      n.lfoGain.gain.setTargetAtTime(0, t, 0.03);
      return prof;
    }
    const active = !!(opts.sawing || opts.wallSliding);
    const vol = active ? 0.14 : 0.045;
    n.engOsc.frequency.setTargetAtTime(prof.engineHz, t, 0.035);
    n.chainOsc.frequency.setTargetAtTime(prof.chainHz, t, 0.03);
    n.lp.frequency.setTargetAtTime(prof.cutoffHz, t, 0.04);
    n.master.gain.setTargetAtTime(vol, t, 0.04);
    n.lfoGain.gain.setTargetAtTime(prof.sputterDepth * vol * 0.6, t, 0.04);
    return prof;
  }
  start(fuelRatio = 1, opts = { sawing: true }) {
    const a = this._ensureAudio();
    if (!a) return false;
    this.running = true;
    this._buildGraph();
    this.updateEngine(fuelRatio, opts);
    return true;
  }
  stop() {
    this.running = false;
    const a = this.sound;
    if (this.nodes && a?.ctx) {
      const t = a.ctx.currentTime;
      this.nodes.master.gain.setTargetAtTime(0.0001, t, 0.025);
      this.nodes.lfoGain?.gain.setTargetAtTime(0, t, 0.015);
    }
  }
  triggerMetalScreech({ fuelRatio = null, intensity = 1, surface = "metal" } = {}) {
    const a = this._ensureAudio();
    const fr = fuelRatio != null ? fuelRatio : this.profile.fuelRatio;
    const prof = chainsawRpmProfile(Math.max(0.15, fr), { sawing: true, wallSliding: surface === "wall" || surface === "pillar" });
    const now = a?.ctx?.currentTime ?? (Date.now() / 1000);
    if (now - this._lastScreechAt < 0.07) return { throttled: true, hz: prof.metalScreechHz };
    this._lastScreechAt = now;
    this.screechCount++;
    const rec = { at: +now.toFixed(3), surface, hz: prof.metalScreechHz, rpm: prof.rpm, intensity: +intensity.toFixed(2) };
    this.screechLog.push(rec);
    if (this.screechLog.length > 40) this.screechLog.shift();

    if (!a || a.muted) return rec;
    const ac = a.ctx;
    const out = a.sfxGain;
    const dur = Math.min(0.28, 0.14 + intensity * 0.08);

    // Dual inharmonic metal-grinding shriek oscillators (FM bite)
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(prof.metalScreechHz, now);
    bp.frequency.linearRampToValueAtTime(prof.metalScreechHz * 1.18, now + dur * 0.65);
    bp.Q.value = 8.5;

    const env = ac.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.19 * Math.min(1.2, intensity), now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    bp.connect(env); env.connect(out);

    for (const mult of [1.0, 1.37]) {
      const o = ac.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(prof.metalScreechHz * mult, now);
      o.frequency.exponentialRampToValueAtTime(prof.metalScreechHz * mult * 1.14, now + dur);
      o.connect(bp);
      o.start(now); o.stop(now + dur + 0.02);
      this.nodesCreated++;
    }

    // High-frequency metallic spark grit burst
    const len = Math.max(64, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (soundRandom() * 2 - 1) * Math.pow(1 - i / len, 1.2);
    const nSrc = ac.createBufferSource();
    nSrc.buffer = buf;
    const hp = ac.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 3400;
    const nG = ac.createGain();
    nG.gain.value = 0.14 * Math.min(1.2, intensity);
    nSrc.connect(hp); hp.connect(nG); nG.connect(out);
    nSrc.start(now);
    this.nodesCreated++;
    return rec;
  }
  playStallChoke() {
    this.stallCount++;
    const a = this._ensureAudio();
    if (!a || a.muted) return;
    const ac = a.ctx, t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(84, t);
    o.frequency.exponentialRampToValueAtTime(24, t + 0.34);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);
    o.connect(g); g.connect(a.sfxGain);
    o.start(t); o.stop(t + 0.38);
    this.nodesCreated++;
  }
  playRefillRev() {
    this.refillCount++;
    const a = this._ensureAudio();
    if (!a || a.muted) return;
    const ac = a.ctx, t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(62, t);
    o.frequency.exponentialRampToValueAtTime(195, t + 0.22);
    g.gain.setValueAtTime(0.13, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.26);
    o.connect(g); g.connect(a.sfxGain);
    o.start(t); o.stop(t + 0.28);
    this.nodesCreated++;
  }
  getDiagnostics() {
    return {
      running: this.running,
      ctxState: this.sound?.ctx?.state || "none",
      profile: { ...this.profile },
      screechCount: this.screechCount,
      stallCount: this.stallCount,
      refillCount: this.refillCount,
      nodesCreated: this.nodesCreated,
      lastScreech: this.screechLog[this.screechLog.length - 1] || null,
    };
  }
}

const CS_CSS = `
.sbcs-panel{margin-top:10px;padding:10px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(28,16,14,.9),rgba(10,12,18,.95));border:1px solid rgba(255,90,54,.4);}
.sbcs-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
.sbcs-title{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:900;color:#ffe4d6;}
.sbcs-title .ic{width:15px;height:15px;color:#ff5a36;}
.sbcs-sub{font-size:10px;color:#c7a496;margin-top:2px;}
.sbcs-row{display:flex;gap:7px;align-items:center;flex-wrap:wrap;}
.sbcs-btn{padding:5px 10px;border-radius:8px;border:1px solid rgba(255,90,54,.46);background:rgba(255,90,54,.14);color:#ffe8dc;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbcs-btn.on{border-color:#ffd166;background:rgba(255,90,54,.3);}
.sbcs-meta{margin-top:7px;font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#dfb9a8;}
`;

export class ChainsawAudioMode {
  constructor(game) {
    this.game = game;
    this.engine = new ChainsawAudioEngine(game?.audio);
    this._previewFuel = 0.85;
    this._previewMode = false;
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_CHAINSAW_AUDIO__ = this;
  }
  _injectStyles() {
    if (document.getElementById("chainsaw-audio-style")) return;
    const st = document.createElement("style");
    st.id = "chainsaw-audio-style";
    st.textContent = CS_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("title", () => { if (this.engine.running) this.engine.stop(); });
    window.addEventListener("blur", () => { if (this.engine.running) this.engine.stop(); });
    g.events.on("step", () => {
      if (this._previewMode) return;
      const p = g.player;
      const isChainsaw = g.mode === "playing" && g.weapon?.id === "chainsaw" && !!p;
      if (!isChainsaw) {
        if (this.engine.running) this.engine.stop();
        return;
      }
      const st = p.chainsawState;
      const rev = p.sawRev, fuelRatio = rev?.stall > 0 ? 0 : st ? (st.fuel / Math.max(1, st.maxFuel || 100)) : ((p.chainsawFuel ?? 100) / 100);
      const sawing = !!(st?.sawing || st?.holding || rev?.on);
      const heatMult = Math.max(st?.heatMult || 1, 1 + (rev?.heat || 0) * 1.4); // 越热转得越尖
      const wallSliding = !!st?.wallSliding;
      if (!this.engine.running && (sawing || wallSliding || fuelRatio > 0)) {
        this.engine.start(fuelRatio, { sawing, wallSliding, heatMult });
      } else {
        this.engine.updateEngine(fuelRatio, { sawing, wallSliding, heatMult });
      }
    });
    g.events.on("chainsaw:wall_slide", ev => {
      const p = g.player;
      const st = p?.chainsawState;
      const fr = st ? (st.fuel / Math.max(1, st.maxFuel || 100)) : 0.8;
      const rec = this.engine.triggerMetalScreech({ fuelRatio: fr, intensity: 1.1, surface: ev?.type || "wall" });
      g.events.emit("chainsaw:metal_screech", rec);
    });
    g.events.on("chainsaw:tick", () => {
      const p = g.player;
      if (!p || g.weapon?.id !== "chainsaw") return;
      // Check if any nearby damaged enemy is armored/mechanical metal
      const metallic = (g.enemies || []).some(e => e && e.hp > 0 && isMetallicTarget(e) && Math.hypot(e.x - p.x, e.y - p.y) <= 170);
      if (metallic) {
        const st = p.chainsawState;
        const fr = st ? (st.fuel / Math.max(1, st.maxFuel || 100)) : 0.8;
        const rec = this.engine.triggerMetalScreech({ fuelRatio: fr, intensity: 0.95, surface: "metal_enemy" });
        g.events.emit("chainsaw:metal_screech", rec);
      }
    });
    g.events.on("chainsaw:fuel_empty", () => this.engine.playStallChoke());
    g.events.on("chainsaw:fuel_refill", () => this.engine.playRefillRev());
    g.events.on("title", () => { this._previewMode = false; this.engine.stop(); });
  }
  togglePreview() {
    this._previewMode = !this._previewMode;
    if (this._previewMode) this.engine.start(this._previewFuel, { sawing: true });
    else this.engine.stop();
    return this.getDiagnostics();
  }
  setPreviewFuel(ratio) {
    this._previewFuel = Math.max(0, Math.min(1, Number(ratio) || 0));
    this.engine.updateEngine(this._previewFuel, { sawing: true });
    return this.getDiagnostics();
  }
  testMetalScreech() {
    return this.engine.triggerMetalScreech({ fuelRatio: this._previewFuel, intensity: 1.15, surface: "metal_test" });
  }
  getDiagnostics() { return this.engine.getDiagnostics(); }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    const pct = Math.round(this._previewFuel * 100);
    return `<section class="sbcs-panel" id="sbcs-panel">
      <div class="sbcs-head">
        <div>
          <div class="sbcs-title">${iconSvg("rapid")}<span>V0273 链锯音色 · 转速随油量变化 × 切金属高频啸叫</span></div>
          <div class="sbcs-sub">油量 100%→10% 转速与音高实时跌落，低于 22% 触发咳喘失速；锯墙或切重甲/首领触发高频啸叫</div>
        </div>
        <div class="sbcs-row">
          <label style="font-size:10px;color:#ffd8c2">试听油量 ${pct}% <input id="sbcs-fuel" type="range" min="0" max="100" value="${pct}" style="width:76px;vertical-align:middle"></label>
          <button type="button" class="sbcs-btn${this._previewMode ? " on" : ""}" id="sbcs-toggle">${this._previewMode ? "熄火停止" : "拉绳试锯"}</button>
          <button type="button" class="sbcs-btn" id="sbcs-screech">试切金属啸叫</button>
        </div>
      </div>
      <div class="sbcs-meta">当前转速 每分 ${d.profile.rpm} 转 · 引擎 ${d.profile.engineHz} Hz · 金属啸叫 ${d.screechCount} 次${d.lastScreech ? `（最近 ${d.lastScreech.hz} Hz · ${d.lastScreech.surface}）` : ""} · 断油熄火 ${d.stallCount} 次</div>
    </section>`;
  }
  bindPanelEvents(host) {
    host?.querySelector("#sbcs-fuel")?.addEventListener("input", e => {
      this.setPreviewFuel(Number(e.target.value) / 100);
      window.__STARBLADE_HUB__?.renderBody?.();
    });
    host?.querySelector("#sbcs-toggle")?.addEventListener("click", () => {
      this.togglePreview();
      window.__STARBLADE_HUB__?.renderBody?.();
    });
    host?.querySelector("#sbcs-screech")?.addEventListener("click", () => {
      this.testMetalScreech();
      window.__STARBLADE_HUB__?.renderBody?.();
    });
  }
}
