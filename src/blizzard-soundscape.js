// V0176 暴风雪声场：风声跟着能见度起伏，滑行时变闷。
// 能见度越低 → 风噪增益/阵风频率/阵风深度/低通/低频咆哮/高频哨音全面上升；冰面滑行时低通大幅压低、哨音被吸走，风声变闷。
import { iconSvg } from "./icons.js";

export const BLIZZARD_DEFAULT_VISIBILITY = 0.65;
export const BLIZZARD_MIN_CUTOFF = 140;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function visibilityWindProfile(visibility = BLIZZARD_DEFAULT_VISIBILITY) {
  const v = clamp(Number.isFinite(Number(visibility)) ? Number(visibility) : BLIZZARD_DEFAULT_VISIBILITY, 0, 1);
  const intensity = 1 - v;
  const windGain = 0.06 + 0.46 * Math.pow(intensity, 1.15);
  const gustRate = 0.22 + 1.55 * intensity;
  const gustDepth = 0.12 + 0.58 * intensity;
  const bandCenter = 360 + 520 * intensity;
  const lowpassHz = 950 + 1150 * intensity;
  const rumbleGain = 0.05 + 0.32 * intensity;
  const whistleGain = 0.015 + 0.16 * Math.pow(intensity, 1.25);
  const label = v >= 0.75 ? "能见度良好 · 微风" : v >= 0.5 ? "风雪渐起" : v >= 0.25 ? "白毛风逼近" : "暴风雪肆虐";
  return {
    visibility: +v.toFixed(3), intensity: +intensity.toFixed(3), percent: Math.round(v * 100),
    windGain: +windGain.toFixed(4), gustRate: +gustRate.toFixed(3), gustDepth: +gustDepth.toFixed(3),
    bandCenter: Math.round(bandCenter), lowpassHz: Math.round(lowpassHz),
    rumbleGain: +rumbleGain.toFixed(4), whistleGain: +whistleGain.toFixed(4),
    label,
  };
}
export function applySlideMuffle(profile, sliding = false, slideSpeed = 0) {
  const p = profile && Number.isFinite(Number(profile.visibility)) ? profile : visibilityWindProfile();
  if (!sliding) {
    return {
      ...p, sliding: false, slideSpeed: 0, muffleAmount: 0,
      effectiveCutoff: p.lowpassHz, effectiveBandCenter: p.bandCenter,
      effectiveGain: p.windGain, effectiveRumble: p.rumbleGain, effectiveWhistle: p.whistleGain,
      muffled: false, soundLabel: p.label,
    };
  }
  const speed = Math.max(0, Number(slideSpeed) || 0);
  const speedFactor = clamp(speed / 320, 0, 1);
  const muffleAmount = clamp(0.68 + 0.32 * speedFactor, 0, 1);
  const effectiveCutoff = Math.max(BLIZZARD_MIN_CUTOFF, Math.round(p.lowpassHz * (1 - 0.72 * muffleAmount)));
  const effectiveBandCenter = Math.max(120, Math.round(p.bandCenter * (1 - 0.34 * muffleAmount)));
  const effectiveGain = +(p.windGain * (1 - 0.24 * muffleAmount)).toFixed(4);
  const effectiveRumble = +(p.rumbleGain * (1 + 0.38 * muffleAmount)).toFixed(4);
  const effectiveWhistle = +(p.whistleGain * (1 - 0.88 * muffleAmount)).toFixed(4);
  return {
    ...p, sliding: true, slideSpeed: Math.round(speed), muffleAmount: +muffleAmount.toFixed(3),
    effectiveCutoff, effectiveBandCenter, effectiveGain, effectiveRumble, effectiveWhistle,
    muffled: true, soundLabel: `${p.label} · 滑行闷响`,
  };
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function buildBlizzardGusts({ visibility = BLIZZARD_DEFAULT_VISIBILITY, duration = 2, seed = 1 } = {}) {
  const p = visibilityWindProfile(visibility);
  const dur = Math.max(0.1, Number(duration) || 2);
  const total = Math.max(0, Math.round(p.gustRate * dur));
  if (p.gustRate <= 0 || total <= 0) return [];
  const rng = mulberry32((Number(seed) || 1) ^ (p.percent * 2654435761));
  const gusts = [];
  for (let i = 0; i < total; i++) {
    const slot = dur / total;
    const t = (i + 0.12 + rng() * 0.76) * slot;
    const amp = +(p.gustDepth * (0.55 + rng() * 0.45)).toFixed(3);
    const g = {
      index: i, t: +t.toFixed(4), amp,
      dur: +((0.16 + rng() * 0.32) * (0.8 + p.intensity * 0.5)).toFixed(3),
      freq: Math.round(p.bandCenter * (0.82 + rng() * 0.46)),
      pan: +(rng() * 1.4 - 0.7).toFixed(3),
      visibility: p.visibility, label: p.label,
    };
    gusts.push(g);
  }
  return gusts;
}
export function blizzardSummary(visibility, sliding = false, slideSpeed = 0) {
  const base = visibilityWindProfile(visibility);
  const eff = applySlideMuffle(base, sliding, slideSpeed);
  return {
    visibility: base.visibility, percent: base.percent, label: eff.soundLabel, windGain: eff.effectiveGain, cutoffHz: eff.effectiveCutoff,
    gustRate: base.gustRate, gustDepth: base.gustDepth, rumbleGain: eff.effectiveRumble, whistleGain: eff.effectiveWhistle,
    sliding: eff.sliding, muffleAmount: eff.muffleAmount, muffled: eff.muffled,
  };
}

export class BlizzardAudioEngine {
  constructor(sound) {
    this.sound = sound;
    this.visibility = BLIZZARD_DEFAULT_VISIBILITY;
    this.sliding = false;
    this.slideSpeed = 0;
    this.profile = visibilityWindProfile(this.visibility);
    this.effective = applySlideMuffle(this.profile, false, 0);
    this.running = false;
    this.timer = null;
    this.nextGustAt = 0;
    this.nodes = null;
    this.stateLog = [];
    this.gustLog = [];
    this.noiseBuffer = null;
    this._rng = mulberry32(0xb11a7a2d);
    this._ensureAudio = this._ensureAudio.bind(this);
    this._tick = this._tick.bind(this);
  }
  _ensureAudio() {
    const a = this.sound;
    if (!a) return null;
    try { a.unlock?.(); } catch {}
    return a.ctx && a.sfxGain ? a : null;
  }
  _noise(ac) {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ac.sampleRate) return this.noiseBuffer;
    const sr = ac.sampleRate || 44100;
    const len = Math.round(sr * 2.4);
    const buf = ac.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      lp = lp * 0.72 + w * 0.28;
      d[i] = lp * 0.8 + w * 0.2;
    }
    // 首尾交叉淡化避免循环咔哒
    const fade = Math.round(sr * 0.05);
    for (let i = 0; i < fade; i++) { const k = i / fade; d[i] *= k; d[len - 1 - i] *= k; }
    this.noiseBuffer = buf;
    return buf;
  }
  _buildNodes(ac) {
    if (this.nodes && this.nodes.ctx === ac) return this.nodes;
    const a = this.sound;
    const buf = this._noise(ac);
    const mkNoise = (rate) => {
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = rate; return src;
    };
    const windSrc = mkNoise(1.0);
    const windFilter = ac.createBiquadFilter(); windFilter.type = "lowpass"; windFilter.frequency.value = this.effective.effectiveCutoff; windFilter.Q.value = 0.55;
    const windGain = ac.createGain(); windGain.gain.value = this.effective.effectiveGain;
    windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(a.sfxGain);
    const rumbleSrc = mkNoise(0.5);
    const rumbleFilter = ac.createBiquadFilter(); rumbleFilter.type = "lowpass"; rumbleFilter.frequency.value = 170; rumbleFilter.Q.value = 0.7;
    const rumbleGain = ac.createGain(); rumbleGain.gain.value = this.effective.effectiveRumble;
    rumbleSrc.connect(rumbleFilter); rumbleFilter.connect(rumbleGain); rumbleGain.connect(a.sfxGain);
    const whistleSrc = mkNoise(1.17);
    const whistleFilter = ac.createBiquadFilter(); whistleFilter.type = "bandpass"; whistleFilter.frequency.value = this.effective.effectiveBandCenter; whistleFilter.Q.value = 3.4;
    const whistleGain = ac.createGain(); whistleGain.gain.value = this.effective.effectiveWhistle;
    whistleSrc.connect(whistleFilter); whistleFilter.connect(whistleGain); whistleGain.connect(a.sfxGain);
    const bus = ac.createGain(); bus.gain.value = 1; // 预留总控
    windSrc.start(); rumbleSrc.start(); whistleSrc.start();
    this.nodes = { ctx: ac, srcs: [windSrc, rumbleSrc, whistleSrc], windFilter, windGain, rumbleFilter, rumbleGain, whistleFilter, whistleGain, bus };
    return this.nodes;
  }
  _applyToNodes(smooth = 0.05) {
    const ac = this.sound?.ctx;
    const n = this.nodes;
    if (!ac || !n) return;
    const t = ac.currentTime;
    const e = this.effective;
    const set = (param, v) => {
      if (!param) return;
      try { param.cancelScheduledValues(t); param.setTargetAtTime(v, t, scoreTimeConstant(smooth)); } catch {}
    };
    set(n.windGain.gain, e.effectiveGain);
    set(n.windFilter.frequency, e.effectiveCutoff);
    set(n.rumbleGain.gain, e.effectiveRumble);
    set(n.whistleGain.gain, e.effectiveWhistle);
    set(n.whistleFilter.frequency, e.effectiveBandCenter);
    // 同时写入 value，保证无渲染帧时诊断/读取与目标一致
    for (const [param, v] of [[n.windGain.gain, e.effectiveGain], [n.windFilter.frequency, e.effectiveCutoff], [n.rumbleGain.gain, e.effectiveRumble], [n.whistleGain.gain, e.effectiveWhistle], [n.whistleFilter.frequency, e.effectiveBandCenter]]) {
      try { if (param) param.value = v; } catch {}
    }
  }
  _logState(source = "api") {
    this.stateLog.push({
      at: this.sound?.ctx?.currentTime ?? 0, source,
      visibility: this.profile.visibility, percent: this.profile.percent, sliding: this.sliding, slideSpeed: this.slideSpeed,
      windGain: this.effective.effectiveGain, cutoff: this.effective.effectiveCutoff, bandCenter: this.effective.effectiveBandCenter,
      rumbleGain: this.effective.effectiveRumble, whistleGain: this.effective.effectiveWhistle,
      muffleAmount: this.effective.muffleAmount, gustRate: this.profile.gustRate, label: this.effective.soundLabel,
    });
    if (this.stateLog.length > 60) this.stateLog.shift();
  }
  setVisibility(v, { source = "api" } = {}) {
    this.visibility = clamp(Number.isFinite(Number(v)) ? Number(v) : this.visibility, 0, 1);
    this.profile = visibilityWindProfile(this.visibility);
    this.effective = applySlideMuffle(this.profile, this.sliding, this.slideSpeed);
    this._applyToNodes();
    this._logState(source);
    return this.getDiagnostics();
  }
  setSliding(on, speed = this.slideSpeed, { source = "api" } = {}) {
    this.sliding = !!on;
    this.slideSpeed = this.sliding ? Math.max(0, Number(speed) || 0) : 0;
    this.profile = visibilityWindProfile(this.visibility);
    this.effective = applySlideMuffle(this.profile, this.sliding, this.slideSpeed);
    this._applyToNodes();
    this._logState(source);
    return this.getDiagnostics();
  }
  setState({ visibility = this.visibility, sliding = this.sliding, slideSpeed = this.slideSpeed, source = "api" } = {}) {
    this.visibility = clamp(Number.isFinite(Number(visibility)) ? Number(visibility) : this.visibility, 0, 1);
    this.sliding = !!sliding;
    this.slideSpeed = this.sliding ? Math.max(0, Number(slideSpeed) || 0) : 0;
    this.profile = visibilityWindProfile(this.visibility);
    this.effective = applySlideMuffle(this.profile, this.sliding, this.slideSpeed);
    this._applyToNodes();
    this._logState(source);
    return this.getDiagnostics();
  }
  start() {
    const a = this._ensureAudio();
    if (!a) return false;
    if (this.running) return true;
    this._buildNodes(a.ctx);
    this._applyToNodes();
    this.running = true;
    this.nextGustAt = a.ctx.currentTime + 0.12;
    this.timer = setInterval(this._tick, 45);
    return true;
  }
  stop() {
    this.running = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    const ac = this.sound?.ctx, n = this.nodes;
    if (ac && n) {
      const t = ac.currentTime;
      for (const g of [n.windGain, n.rumbleGain, n.whistleGain]) {
        try { g?.gain.cancelScheduledValues(t); g?.gain.setTargetAtTime(0.0001, t, 0.03); } catch {}
      }
    }
  }
  _tick() {
    const a = this.sound;
    if (!this.running || !a?.ctx || a.ctx.state !== "running" || !this.nodes) return;
    const now = a.ctx.currentTime;
    if (this.profile.gustRate <= 0) return;
    let guard = 0;
    while (this.nextGustAt <= now + 0.18 && guard++ < 8) {
      const when = Math.max(now + 0.005, this.nextGustAt);
      const p = this.profile, e = this.effective;
      const amp = p.gustDepth * (0.5 + this._rng() * 0.5);
      const freq = Math.round(e.effectiveBandCenter * (0.82 + this._rng() * 0.48));
      const dur = (0.18 + this._rng() * 0.34) * (0.8 + p.intensity * 0.5);
      const n = this.nodes;
      try {
        if (n.windGain) {
          n.windGain.gain.setValueAtTime(e.effectiveGain, when);
          n.windGain.gain.linearRampToValueAtTime(e.effectiveGain * (1 + amp * 0.9), when + dur * 0.35);
          n.windGain.gain.linearRampToValueAtTime(e.effectiveGain, when + dur);
        }
        if (n.windFilter) {
          n.windFilter.frequency.setValueAtTime(e.effectiveCutoff, when);
          n.windFilter.frequency.linearRampToValueAtTime(Math.min(4200, e.effectiveCutoff * (1 + amp * 0.45)), when + dur * 0.35);
          n.windFilter.frequency.linearRampToValueAtTime(e.effectiveCutoff, when + dur);
        }
        if (n.whistleFilter) n.whistleFilter.frequency.setTargetAtTime(freq, when, Math.max(0.02, dur * 0.25));
      } catch {}
      const entry = { at: when, amp: +amp.toFixed(3), freq, dur: +dur.toFixed(3), visibility: p.percent, sliding: this.sliding, cutoff: e.effectiveCutoff, gain: e.effectiveGain };
      this.gustLog.push(entry);
      if (this.gustLog.length > 80) this.gustLog.shift();
      const gap = Math.max(0.08, (0.65 + this._rng() * 0.7) / Math.max(0.15, p.gustRate));
      this.nextGustAt += gap;
    }
  }
  getDiagnostics() {
    const n = this.nodes;
    const a = this.sound;
    return {
      running: this.running, ctxState: a?.ctx?.state || "none",
      visibility: this.profile.visibility, percent: this.profile.percent, sliding: this.sliding, slideSpeed: this.slideSpeed,
      profile: { ...this.profile }, effective: { ...this.effective },
      windGain: this.effective.effectiveGain, cutoff: this.effective.effectiveCutoff,
      bandCenter: this.effective.effectiveBandCenter, rumbleGain: this.effective.effectiveRumble, whistleGain: this.effective.effectiveWhistle,
      muffleAmount: this.effective.muffleAmount, gustRate: this.profile.gustRate, gustDepth: this.profile.gustDepth, label: this.effective.soundLabel,
      nodes: n ? {
        windGain: +Number(n.windGain?.gain?.value || 0).toFixed(4),
        windCutoff: Math.round(Number(n.windFilter?.frequency?.value || 0)),
        rumbleGain: +Number(n.rumbleGain?.gain?.value || 0).toFixed(4),
        whistleGain: +Number(n.whistleGain?.gain?.value || 0).toFixed(4),
        whistleFreq: Math.round(Number(n.whistleFilter?.frequency?.value || 0)),
        sourceCount: n.srcs.length,
      } : null,
      stateCount: this.stateLog.length, lastState: this.stateLog.at(-1) || null, gustCount: this.gustLog.length,
      recentGusts: this.gustLog.slice(-4).map(g => ({ ...g })),
      reverbSpace: a?.reverbSpace || null,
      nodesCreated: !!n,
    };
  }
}
function scoreTimeConstant(s) { return Math.max(0.01, Number(s) || 0.05); }

const BLIZZARD_CSS = `
.sbbz-panel{margin-top:12px;padding:11px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(10,22,36,.88),rgba(9,11,22,.93));border:1px solid rgba(190,230,255,.28);}
.sbbz-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;}
.sbbz-title{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:900;color:#eaf7ff;}
.sbbz-title .ic{width:16px;height:16px;}
.sbbz-sub{font-size:10px;color:#8aa0c0;}
.sbbz-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.sbbz-btn{padding:5px 9px;border-radius:8px;border:1px solid rgba(190,230,255,.32);background:rgba(160,215,255,.08);color:#e3f5ff;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbbz-btn:hover{border-color:#c8f0ff;background:rgba(160,215,255,.18);}
.sbbz-btn.on{border-color:#e8fbff;background:rgba(160,215,255,.26);box-shadow:0 0 12px rgba(160,215,255,.25);}
.sbbz-btn.warn{border-color:rgba(255,170,190,.5);background:rgba(255,130,160,.12);color:#ffe0e8;}
.sbbz-btn.ghost{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.15);color:#b9cbe4;}
.sbbz-slider{flex:1;min-width:140px;accent-color:#a5f3ff;height:4px;cursor:pointer;}
.sbbz-stage{margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(4,10,20,.78);border:1px solid rgba(190,230,255,.15);display:flex;align-items:center;gap:9px;flex-wrap:wrap;}
.sbbz-vis{display:flex;gap:3px;align-items:flex-end;height:26px;}
.sbbz-bar{width:9px;border-radius:4px 4px 2px 2px;background:linear-gradient(180deg,#e8fbff,#5aa9ff);transition:height .15s ease,opacity .15s ease;opacity:.55;}
.sbbz-bar.slide{background:linear-gradient(180deg,#9db7cc,#3d5670);}
.sbbz-status{font-size:10.5px;line-height:1.45;color:#d3e8f8;flex:1;min-width:230px;}
.sbbz-status b{color:#fff3c4;}
.sbbz-status.muffled b{color:#a9c4da;}
.sbbz-meta{font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#8fb4d0;}
`;

export class BlizzardSoundscapeMode {
  constructor(game) {
    this.game = game;
    this.engine = new BlizzardAudioEngine(game?.audio);
    this._lastStatus = "";
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_BLIZZARD__ = this;
  }
  _injectStyles() {
    if (document.getElementById("blizzard-sound-style")) return;
    const st = document.createElement("style");
    st.id = "blizzard-sound-style";
    st.textContent = BLIZZARD_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    this.game?.events?.on?.("step", ({ realDt, dt } = {}) => this._onGameStep(Number(realDt ?? dt) || 0.016));
  }
  _onGameStep() {
    const p = this.game?.player;
    if (!p) return;
    const slide = Math.hypot(Number(p.__iceSlideX) || 0, Number(p.__iceSlideY) || 0);
    const onIce = !!p.onIceSheet || slide > 18;
    if (onIce !== this.engine.sliding) {
      this.setSliding(onIce, Math.max(slide, Math.hypot(Number(p.vx) || 0, Number(p.vy) || 0)), { source: "game" });
    } else if (onIce) {
      const sp = Math.max(slide, Math.hypot(Number(p.vx) || 0, Number(p.vy) || 0));
      if (Math.abs(sp - this.engine.slideSpeed) > 70) this.setSliding(true, sp, { source: "game" });
    }
  }
  setVisibility(v, { source = "ui" } = {}) {
    const vis = clamp(Number(v) || 0, 0, 1);
    this.engine.setVisibility(vis, { source });
    const d = this.engine.getDiagnostics();
    this._lastStatus = `能见度 ${d.percent}% · ${d.label} · 风噪 ${Math.round(d.windGain * 100)}% · 阵风 ${d.gustRate.toFixed(2)}/s · 低通 ${d.cutoff}Hz。`;
    this.rerenderPanel();
    return d;
  }
  setSliding(on, speed = 0, { source = "ui" } = {}) {
    this.engine.setSliding(on, speed, { source });
    const d = this.engine.getDiagnostics();
    if (on) this._lastStatus = `冰面滑行：风声变闷（低通 ${d.cutoff}Hz · 闷度 ${Math.round(d.muffleAmount * 100)}% · 哨音 ${Math.round(d.whistleGain / Math.max(0.0001, d.profile.whistleGain) * 100)}%）。`;
    else this._lastStatus = `停止滑行：风声恢复清晰（低通 ${d.cutoff}Hz · ${d.label}）。`;
    this.rerenderPanel();
    return d;
  }
  togglePlay() {
    if (this.engine.running) this.engine.stop();
    else {
      const ok = this.engine.start();
      this._lastStatus = ok ? "暴风雪声场已启动：风声随能见度起伏，滑行时变闷。" : "音频尚未解锁，无法启动声场。";
    }
    this.rerenderPanel();
    return this.engine.running;
  }
  _bars(d) {
    const n = 12;
    return Array.from({ length: n }, (_, i) => {
      const k = i / (n - 1);
      const level = d.sliding ? (1 - k) * 0.85 + 0.15 : (1 - d.percent / 100) * (0.4 + k * 0.6) + 0.12;
      const h = Math.max(3, Math.round(level * 24));
      return `<span class="sbbz-bar ${d.sliding ? "slide" : ""}" style="height:${h}px;opacity:${(0.35 + (d.sliding ? (1 - k) * 0.6 : (1 - d.percent / 100) * 0.6)).toFixed(2)}"></span>`;
    }).join("");
  }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    return `<div class="sbbz-panel" id="sbx-blizzard-panel" data-blizzard-vis="${d.percent}" data-blizzard-sliding="${d.sliding ? "1" : "0"}" data-blizzard-running="${d.running ? "1" : "0"}" data-blizzard-cutoff="${d.cutoff}" data-blizzard-gain="${d.windGain}">
      <div class="sbbz-head">
        <div class="sbbz-title">${iconSvg("frost")}<span>暴风雪声场 · 能见度与滑行</span></div>
        <div class="sbbz-sub">能见度越低风声越急 · 冰面滑行低通压低变闷</div>
      </div>
      <div class="sbbz-row">
        <span class="sbbz-sub">能见度</span>
        <input type="range" id="blizzard-visibility" class="sbbz-slider" min="0" max="100" step="1" value="${d.percent}" aria-label="能见度">
        <span class="sbbz-sub" id="blizzard-vis-readout" style="min-width:34px;color:#eaf7ff;font-weight:900">${d.percent}%</span>
        ${[100, 65, 30, 5].map(p => `<button type="button" class="sbbz-btn ${d.percent === p ? "on" : ""}" data-blizzard-vis="${p}">${p === 100 ? "晴朗" : p === 65 ? "风雪渐起" : p === 30 ? "白毛风" : "暴风雪"}</button>`).join("")}
        <button type="button" class="sbbz-btn warn ${d.sliding ? "on" : ""}" data-blizzard-slide>${d.sliding ? "滑行中 · 变闷 ON" : "滑行变闷 OFF"}</button>
        <button type="button" class="sbbz-btn ${d.running ? "on" : ""}" data-blizzard-play>${d.running ? "■ 停止声场" : "启动声场"}</button>
      </div>
      <div class="sbbz-stage">
        <div class="sbbz-vis" title="风声频谱示意">${this._bars(d)}</div>
        <div class="sbbz-status ${d.sliding ? "muffled" : ""}" id="blizzard-status">${this._lastStatus || `当前能见度 ${d.percent}%：${d.label}。调整能见度可听风声强弱与阵风起伏；进入冰面滑行后风声变闷。`}</div>
        <div class="sbbz-meta">风噪 ${d.windGain.toFixed(2)} · 低通 ${d.cutoff}Hz · 阵风 ${d.gustRate.toFixed(2)}/s · 闷度 ${Math.round(d.muffleAmount * 100)}%</div>
      </div>
    </div>`;
  }
  bindPanelEvents(host) {
    if (!host) return;
    host.querySelectorAll("button[data-blizzard-vis]").forEach(btn => {
      btn.addEventListener("click", () => { this.setVisibility(Number(btn.dataset.blizzardVis) / 100); this._refreshHost(host); });
    });
    const slider = host.querySelector("#blizzard-visibility");
    if (slider) {
      slider.addEventListener("input", () => {
        const v = Number(slider.value);
        const read = host.querySelector("#blizzard-vis-readout");
        if (read) read.textContent = `${v}%`;
        this.engine.setVisibility(v / 100, { source: "slider" });
        this._lastStatus = `能见度 ${v}% · ${this.engine.getDiagnostics().label} · 风噪 ${Math.round(this.engine.getDiagnostics().windGain * 100)}%。`;
        this._updateLiveDom(host);
      });
      slider.addEventListener("change", () => { this.setVisibility(Number(slider.value) / 100); this._refreshHost(host); });
    }
    host.querySelector("[data-blizzard-slide]")?.addEventListener("click", () => {
      this.setSliding(!this.engine.sliding, this.engine.sliding ? 0 : 220);
      this._refreshHost(host);
    });
    host.querySelector("[data-blizzard-play]")?.addEventListener("click", () => { this.togglePlay(); this._refreshHost(host); });
  }
  _updateLiveDom(host) {
    const panel = host?.id === "sbx-blizzard-panel" ? host : (host?.querySelector?.("#sbx-blizzard-panel") || document.getElementById("sbx-blizzard-panel"));
    if (!panel) return;
    const d = this.engine.getDiagnostics();
    panel.dataset.blizzardVis = String(d.percent); panel.dataset.blizzardCutoff = String(d.cutoff); panel.dataset.blizzardGain = String(d.windGain);
    const status = panel.querySelector("#blizzard-status");
    if (status) status.textContent = this._lastStatus;
    const meta = panel.querySelector(".sbbz-meta");
    if (meta) meta.textContent = `风噪 ${d.windGain.toFixed(2)} · 低通 ${d.cutoff}Hz · 阵风 ${d.gustRate.toFixed(2)}/s · 闷度 ${Math.round(d.muffleAmount * 100)}%`;
    const read = panel.querySelector("#blizzard-vis-readout");
    if (read) read.textContent = `${d.percent}%`;
  }
  _refreshHost(host) {
    const old = host?.id === "sbx-blizzard-panel" ? host : (host?.querySelector?.("#sbx-blizzard-panel") || document.getElementById("sbx-blizzard-panel"));
    if (!old) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = this.renderPanelHtml();
    const panel = wrap.firstElementChild;
    old.replaceWith(panel);
    this.bindPanelEvents(panel);
  }
  rerenderPanel() {
    const host = document.querySelector(".sbx-overlay:not(.sbx-hidden) #sbx-body") || document.getElementById("sbx-body");
    if (!host || !host.querySelector("#sbx-blizzard-panel")) return;
    this._refreshHost(host);
  }
  getDiagnostics() { return { ...this.engine.getDiagnostics(), status: this._lastStatus }; }
}
