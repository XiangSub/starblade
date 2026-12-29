// V0277 蠕龙低频：地下潜行移动时仅保留纯低频震动（硬限 <= 120Hz 低通，零中高频），距离越近震幅与脉动越强，破土后立刻切断地底震动！
import { iconSvg } from "./icons.js";

export const WYRM_MAX_HEAR_DIST = 900;
export const WYRM_MAX_CUTOFF_HZ = 120; // Strictly low-frequency only!

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function wyrmSubbassProfile(dist = 400, { burrowing = true, speed = 180, dx = 0 } = {}) {
  const d = Math.max(0, Number(dist) || 0);
  const spd = Math.max(0, Number(speed) || 0);
  const moving = spd > 5;
  if (!burrowing || !moving || d >= WYRM_MAX_HEAR_DIST) {
    return {
      active: false,
      burrowing: !!burrowing,
      dist: +d.toFixed(1),
      proximity: 0,
      gain: 0,
      subHz: 36,
      rumbleHz: 72,
      cutoffHz: 70,
      pulseRateHz: 0,
      cameraTremor: 0,
      pan: 0,
    };
  }
  const prox = clamp(1 - d / WYRM_MAX_HEAR_DIST, 0, 1);
  const speedScale = clamp(spd / 160, 0.35, 1.25);
  const gain = +clamp(Math.pow(prox, 1.75) * speedScale, 0, 1).toFixed(4);
  const subHz = +(34 + prox * 18).toFixed(1);             // 34..52 Hz chest seismic core
  const rumbleHz = +(64 + prox * 28).toFixed(1);          // 64..92 Hz tectonic crawl overtone
  const cutoffHz = Math.round(clamp(68 + prox * 50, 65, WYRM_MAX_CUTOFF_HZ)); // Strictly <= 120 Hz!
  const pulseRateHz = +(1.4 + prox * 6.4).toFixed(2);     // Faster shudder as wyrm closes in
  const cameraTremor = +(Math.pow(prox, 2.2) * 3.2).toFixed(2);
  const pan = +clamp((Number(dx) || 0) / 380, -0.85, 0.85).toFixed(3);
  return {
    active: true,
    burrowing: true,
    dist: +d.toFixed(1),
    proximity: +prox.toFixed(4),
    gain,
    subHz,
    rumbleHz,
    cutoffHz,
    pulseRateHz,
    cameraTremor,
    pan,
  };
}

export class WyrmSubbassEngine {
  constructor(sound) {
    this.sound = sound;
    this.running = false;
    this.profile = wyrmSubbassProfile(999, { burrowing: false });
    this.nodes = null;
    this.nodesCreated = 0;
    this.updateCount = 0;
    this.peakGain = 0;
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

    const subOsc = ac.createOscillator();
    subOsc.type = "sine";
    subOsc.frequency.value = 40;

    const rumbleOsc = ac.createOscillator();
    rumbleOsc.type = "triangle";
    rumbleOsc.frequency.value = 76;

    const subG = ac.createGain(); subG.gain.value = 0.72;
    const rumbleG = ac.createGain(); rumbleG.gain.value = 0.34;

    // Cascaded 2-stage lowpass (24dB/oct) strictly eliminating all mid/high frequencies > 120Hz!
    const lp1 = ac.createBiquadFilter(); lp1.type = "lowpass"; lp1.frequency.value = 95; lp1.Q.value = 1.4;
    const lp2 = ac.createBiquadFilter(); lp2.type = "lowpass"; lp2.frequency.value = 110; lp2.Q.value = 0.9;

    const master = ac.createGain();
    master.gain.value = 0.0001;

    // Tectonic subterranean crawl modulation LFO
    const lfo = ac.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 3.5;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 0;

    const panner = ac.createStereoPanner ? ac.createStereoPanner() : null;

    subOsc.connect(subG); subG.connect(lp1);
    rumbleOsc.connect(rumbleG); rumbleG.connect(lp1);
    lp1.connect(lp2); lp2.connect(master);
    if (panner) { master.connect(panner); panner.connect(a.sfxGain); }
    else master.connect(a.sfxGain);
    lfo.connect(lfoGain); lfoGain.connect(master.gain);

    subOsc.start(); rumbleOsc.start(); lfo.start();
    this.nodesCreated += 3;
    this.nodes = { subOsc, rumbleOsc, lp1, lp2, master, lfo, lfoGain, panner };
    return true;
  }
  update(dist, opts = {}) {
    const prof = wyrmSubbassProfile(dist, opts);
    this.profile = prof;
    this.updateCount++;
    if (prof.gain > this.peakGain) this.peakGain = prof.gain;

    const a = this.sound;
    if (!a?.ctx || a.muted) return prof;
    if (!prof.active) {
      if (this.nodes) {
        const t = a.ctx.currentTime;
        this.nodes.master.gain.setTargetAtTime(0.0001, t, 0.04);
        this.nodes.lfoGain.gain.setTargetAtTime(0, t, 0.04);
      }
      this.running = false;
      return prof;
    }
    if (!this.nodes && !this._buildGraph()) return prof;
    this.running = true;
    const t = a.ctx.currentTime;
    const n = this.nodes;
    const amp = prof.gain * 0.34;
    n.subOsc.frequency.setTargetAtTime(prof.subHz, t, 0.05);
    n.rumbleOsc.frequency.setTargetAtTime(prof.rumbleHz, t, 0.05);
    n.lp1.frequency.setTargetAtTime(prof.cutoffHz, t, 0.05);
    n.lp2.frequency.setTargetAtTime(Math.min(WYRM_MAX_CUTOFF_HZ, prof.cutoffHz + 8), t, 0.05);
    n.master.gain.setTargetAtTime(amp, t, 0.05);
    n.lfo.frequency.setTargetAtTime(prof.pulseRateHz, t, 0.05);
    n.lfoGain.gain.setTargetAtTime(amp * 0.35, t, 0.05);
    if (n.panner) n.panner.pan.setTargetAtTime(prof.pan, t, 0.05);
    return prof;
  }
  stop() {
    this.running = false;
    this.update(9999, { burrowing: false });
  }
  getDiagnostics() {
    return {
      running: this.running,
      ctxState: this.sound?.ctx?.state || "none",
      profile: { ...this.profile },
      maxCutoffHz: WYRM_MAX_CUTOFF_HZ,
      updateCount: this.updateCount,
      peakGain: this.peakGain,
      nodesCreated: this.nodesCreated,
    };
  }
}

const WS_CSS = `
.sbws-panel{margin-top:10px;padding:10px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(20,16,28,.92),rgba(10,10,16,.96));border:1px solid rgba(192,132,252,.36);}
.sbws-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
.sbws-title{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:900;color:#efe2ff;}
.sbws-title .ic{width:15px;height:15px;color:#c084fc;}
.sbws-sub{font-size:10px;color:#b2a0c8;margin-top:2px;}
.sbws-row{display:flex;gap:7px;align-items:center;flex-wrap:wrap;}
.sbws-btn{padding:5px 10px;border-radius:8px;border:1px solid rgba(192,132,252,.45);background:rgba(192,132,252,.14);color:#f3e8ff;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbws-btn.on{border-color:#ffd166;background:rgba(192,132,252,.3);}
.sbws-meta{margin-top:7px;font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#c7b5de;}
`;

export class WyrmSubbassMode {
  constructor(game) {
    this.game = game;
    this.engine = new WyrmSubbassEngine(game?.audio);
    this._previewMode = false;
    this._previewDist = 180;
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_WYRM_SUBBASS__ = this;
  }
  _injectStyles() {
    if (document.getElementById("wyrm-subbass-style")) return;
    const st = document.createElement("style");
    st.id = "wyrm-subbass-style";
    st.textContent = WS_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("step", () => {
      if (this._previewMode) return;
      const p = g.player;
      if (!p || g.mode !== "playing") {
        if (this.engine.running) this.engine.stop();
        return;
      }
      // Find closest actively burrowing subterranean enemy/wyrm
      let best = null;
      let bestD = Infinity;
      for (const e of g.enemies || []) {
        if (!e || e.hp <= 0) continue;
        if (!(e.burrowing || e.underground || e.submerged)) continue;
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < bestD) { bestD = d; best = e; }
      }
      if (!best) {
        if (this.engine.running) this.engine.stop();
        return;
      }
      const rawSpd = Math.hypot(best.vx || 0, best.vy || 0);
      const spd = Math.max(rawSpd, Number(best.burrowSpeed) || 0, rawSpd === 0 ? 180 : 0);
      const prof = this.engine.update(bestD, { burrowing: true, speed: spd, dx: best.x - p.x });
      if (prof.cameraTremor > 0.4) g.vfx?.addShake?.(prof.cameraTremor * 0.25);
    });
    g.events.on("wyrm:burrow_move", ev => {
      this.engine.update(ev?.dist ?? 200, { burrowing: true, speed: ev?.speed ?? 180, dx: ev?.dx ?? 0 });
    });
    g.events.on("wyrm:emerge", () => this.engine.stop());
    g.events.on("title", () => { this._previewMode = false; this.engine.stop(); });
  }
  togglePreview() {
    this._previewMode = !this._previewMode;
    if (this._previewMode) this.engine.update(this._previewDist, { burrowing: true, speed: 200, dx: 0 });
    else this.engine.stop();
    return this.getDiagnostics();
  }
  setPreviewDistance(dist) {
    this._previewDist = Math.max(10, Math.min(900, Number(dist) || 10));
    if (this._previewMode) this.engine.update(this._previewDist, { burrowing: true, speed: 200, dx: 0 });
    return this.getDiagnostics();
  }
  getDiagnostics() { return this.engine.getDiagnostics(); }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    return `<section class="sbws-panel" id="sbws-panel">
      <div class="sbws-head">
        <div>
          <div class="sbws-title">${iconSvg("wave")}<span>V0277 蠕龙低频 · 地下潜行纯低频震动（越近越强）</span></div>
          <div class="sbws-sub">双级 24dB/oct 低通硬限 &le;${WYRM_MAX_CUTOFF_HZ}Hz（零中高频），仅潜地移动时响起，破土瞬断</div>
        </div>
        <div class="sbws-row">
          <label style="font-size:10px;color:#e6d6ff">潜行距离 ${Math.round(this._previewDist / 10)} 米 <input id="sbws-dist" type="range" min="20" max="880" value="${Math.round(this._previewDist)}" style="width:80px;vertical-align:middle"></label>
          <button type="button" class="sbws-btn${this._previewMode ? " on" : ""}" id="sbws-toggle">${this._previewMode ? "破土静音" : "试听潜地低频"}</button>
        </div>
      </div>
      <div class="sbws-meta">状态：${d.profile.active ? "潜地震动中" : "静默"} · 振幅 ${Math.round(d.profile.gain * 100)}% · 基频 ${d.profile.subHz}Hz · 低通截止 ${d.profile.cutoffHz}Hz · 脉动 ${d.profile.pulseRateHz}Hz · 节点 ${d.nodesCreated}</div>
    </section>`;
  }
  bindPanelEvents(host) {
    host?.querySelector("#sbws-dist")?.addEventListener("input", e => { this.setPreviewDistance(Number(e.target.value)); window.__STARBLADE_HUB__?.renderBody?.(); });
    host?.querySelector("#sbws-toggle")?.addEventListener("click", () => { this.togglePreview(); window.__STARBLADE_HUB__?.renderBody?.(); });
  }
}
