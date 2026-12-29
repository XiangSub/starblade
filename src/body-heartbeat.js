// V0177 体温心跳：体温低于三成时环境声渐隐，只剩心跳和呼吸。
// 体温 0..1；<0.30 进入失温：环境声按体温线性渐隐到 0，心跳与呼吸增益上升、频率加快，心跳/呼吸走独立 body 总线不被环境淡出吞掉。
import { iconSvg } from "./icons.js";

export const BODY_TEMP_THRESHOLD = 0.3;
export const BODY_TEMP_DEFAULT = 0.75;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function temperatureAudioMix(temperature = BODY_TEMP_DEFAULT) {
  const raw = Number.isFinite(Number(temperature)) ? Number(temperature) : BODY_TEMP_DEFAULT;
  const t = clamp(raw, 0, 1);
  const cold = t >= BODY_TEMP_THRESHOLD ? 0 : clamp((BODY_TEMP_THRESHOLD - t) / BODY_TEMP_THRESHOLD, 0, 1);
  const hypothermic = t < BODY_TEMP_THRESHOLD;
  const ambientGain = t >= BODY_TEMP_THRESHOLD ? 1 : +Math.max(0, Math.min(1, (t - 0.02) / (BODY_TEMP_THRESHOLD - 0.02))).toFixed(4);
  const heartbeatGain = t >= BODY_TEMP_THRESHOLD ? 0 : +Math.min(1, Math.pow(cold, 0.55) * 0.96).toFixed(4);
  const breathingGain = t >= BODY_TEMP_THRESHOLD ? 0 : +Math.min(0.92, Math.pow(cold, 0.8) * 0.88).toFixed(4);
  const heartBpm = Math.round(58 + 38 * cold);
  const breathRate = Math.round(14 + 14 * cold);
  const ambientCutoff = Math.round(18000 - 16000 * cold);
  const stage = !hypothermic ? "体温正常 · 环境声清晰" : t >= 0.12 ? "失温：环境声渐隐，心跳呼吸浮现" : "重度失温：只剩心跳与呼吸";
  return {
    temperature: +t.toFixed(3), percent: Math.round(t * 100), threshold: BODY_TEMP_THRESHOLD,
    hypothermic, cold: +cold.toFixed(3),
    ambientGain, ambientFadeAmount: +(1 - ambientGain).toFixed(3),
    heartbeatGain, breathingGain, heartBpm, breathRate, ambientCutoff, stage,
    onlyHeartbeatBreath: hypothermic && ambientGain <= 0.05,
  };
}
export function bodyTempStage(temperature) { return temperatureAudioMix(temperature).stage; }
export function buildColdBodyEvents({ temperature = 0.15, duration = 2, seed = 1 } = {}) {
  const mix = temperatureAudioMix(temperature);
  if (!mix.hypothermic || mix.heartbeatGain <= 0) return { mix, heartbeats: [], breaths: [] };
  const dur = Math.max(0.1, Number(duration) || 2);
  const rngSeed = ((Number(seed) || 1) ^ (mix.percent * 2654435761)) >>> 0;
  let a = rngSeed;
  const rng = () => { a = (a + 0x6D2B79F5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const beatDur = 60 / mix.heartBpm;
  const heartCount = Math.max(1, Math.round(dur / beatDur));
  const heartbeats = [];
  for (let i = 0; i < heartCount; i++) {
    const slot = dur / heartCount;
    const t = Math.round((i + 0.08 + rng() * 0.55) * slot * 1000) / 1000;
    heartbeats.push({
      index: i, t, bpm: mix.heartBpm, gain: +(mix.heartbeatGain * (0.86 + rng() * 0.14)).toFixed(3),
      thumps: 2, lubHz: 64, dubHz: 52, lubGain: +(mix.heartbeatGain * 0.9).toFixed(3), dubGain: +(mix.heartbeatGain * 0.58).toFixed(3),
    });
  }
  const breathHalf = 60 / mix.breathRate / 2;
  const breathCount = Math.max(1, Math.round(dur / breathHalf));
  const breaths = [];
  for (let i = 0; i < breathCount; i++) {
    const slot = dur / breathCount;
    const t = Math.round((i + 0.06 + rng() * 0.5) * slot * 1000) / 1000;
    breaths.push({
      index: i, t, phase: i % 2 === 0 ? "inhale" : "exhale", ratePerMin: mix.breathRate,
      gain: +(mix.breathingGain * (0.82 + rng() * 0.18)).toFixed(3),
      dur: +(breathHalf * (0.82 + rng() * 0.2)).toFixed(3),
      filterHz: i % 2 === 0 ? 620 : 410,
    });
  }
  return { mix, heartbeats, breaths };
}

export class BodyHeartbeatAudioEngine {
  constructor(sound) {
    this.sound = sound;
    this.temperature = BODY_TEMP_DEFAULT;
    this.mix = temperatureAudioMix(this.temperature);
    this.running = false;
    this.timer = null;
    this.nextHeartAt = 0;
    this.nextBreathAt = 0;
    this.breathFlip = 0;
    this.heartbeatEvents = 0;
    this.breathEvents = 0;
    this.heartThumps = 0;
    this.breathNodes = 0;
    this.eventLog = [];
    this.stateLog = [];
    this._noise = null;
    this._rng = (() => { let a = 0xb0d7e001; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  }
  _ensureAudio() {
    const a = this.sound;
    if (!a) return null;
    try { a.unlock?.(); } catch {}
    if (!a.ctx) return null;
    if (!a.bodyGain) {
      // 兜底：若音频尚未建立专属 body 总线，则直连 master，避免环境淡出吞掉心跳
      a.bodyGain = a.ctx.createGain();
      a.bodyGain.gain.value = 1;
      if (a.master) a.bodyGain.connect(a.master);
    }
    return a;
  }
  _log(entry) {
    this.eventLog.push({ at: this.sound?.ctx?.currentTime ?? 0, ...entry });
    if (this.eventLog.length > 160) this.eventLog.splice(0, this.eventLog.length - 160);
  }
  _logState(source = "api") {
    this.stateLog.push({
      at: this.sound?.ctx?.currentTime ?? 0, source, temperature: this.mix.temperature, percent: this.mix.percent,
      ambientGain: this.mix.ambientGain, heartbeatGain: this.mix.heartbeatGain, breathingGain: this.mix.breathingGain,
      heartBpm: this.mix.heartBpm, breathRate: this.mix.breathRate, hypothermic: this.mix.hypothermic, stage: this.mix.stage,
    });
    if (this.stateLog.length > 60) this.stateLog.shift();
  }
  _applyMix() {
    const a = this.sound;
    if (!a) return;
    a.setEnvironmentalFade?.(this.mix.ambientGain, { source: "body" });
  }
  setTemperature(temperature, { source = "api" } = {}) {
    const prevHypo = this.mix.hypothermic;
    this.temperature = clamp(Number.isFinite(Number(temperature)) ? Number(temperature) : this.temperature, 0, 1);
    this.mix = temperatureAudioMix(this.temperature);
    this._applyMix();
    this._logState(source);
    if (this.running && this.mix.hypothermic && !prevHypo) {
      const now = this.sound?.ctx?.currentTime ?? 0;
      this.nextHeartAt = now + 0.05;
      this.nextBreathAt = now + 0.09;
      this.breathFlip = 0;
    }
    return this.getDiagnostics();
  }
  start() {
    const a = this._ensureAudio();
    if (!a) return false;
    if (this.running) return true;
    this.running = true;
    this._applyMix();
    const now = a.ctx.currentTime;
    this.nextHeartAt = now + 0.06;
    this.nextBreathAt = now + 0.12;
    this.breathFlip = 0;
    this._log({ kind: "bodyStart", temperature: this.mix.temperature, percent: this.mix.percent, ambientGain: this.mix.ambientGain });
    this._tick();
    this.timer = setInterval(() => this._tick(), 35);
    return true;
  }
  stop() {
    this.running = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.sound?.setEnvironmentalFade?.(1, { source: "body_stop" });
    this._log({ kind: "bodyStop" });
  }
  _noiseBuf(ac) {
    if (this._noise && this._noise.sampleRate === ac.sampleRate) return this._noise;
    const sr = ac.sampleRate || 44100;
    const len = Math.round(sr * 1.2);
    const b = ac.createBuffer(1, len, sr);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noise = b;
    return b;
  }
  _playHeartbeat(t, beat) {
    const a = this.sound, ac = a?.ctx, out = a?.bodyGain;
    if (!ac || !out) return;
    const beatDur = 60 / Math.max(30, beat.bpm || this.mix.heartBpm);
    const thumps = [
      { delay: 0, f0: 68, f1: 44, dur: 0.15, gain: 0.26 * beat.gain },
      { delay: Math.min(0.18, beatDur * 0.28), f0: 60, f1: 38, dur: 0.13, gain: 0.165 * beat.gain },
    ];
    for (const th of thumps) {
      const st = t + th.delay;
      const o = ac.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(th.f0, st);
      o.frequency.exponentialRampToValueAtTime(th.f1, st + th.dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(Math.max(0.001, th.gain), st + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0004, st + th.dur);
      o.connect(g); g.connect(out);
      o.start(st); o.stop(st + th.dur + 0.03);
      this.heartThumps++;
    }
    this.heartbeatEvents++;
    const entry = { kind: "heartbeat", t, bpm: beat.bpm || this.mix.heartBpm, gain: beat.gain, thumps: 2, temperature: this.mix.percent };
    this._log(entry);
  }
  _playBreath(t, phase, gain) {
    const a = this.sound, ac = a?.ctx, out = a?.bodyGain;
    if (!ac || !out) return;
    const dur = clamp(0.42 + (phase === "exhale" ? 0.16 : 0), 0.3, 0.85);
    const src = ac.createBufferSource(); src.buffer = this._noiseBuf(ac);
    const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.setValueAtTime(phase === "inhale" ? 620 : 410, t); bp.Q.value = 1.15;
    const g = ac.createGain();
    const peak = Math.max(0.0008, 0.075 * gain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + (phase === "inhale" ? 0.2 : 0.1));
    g.gain.setValueAtTime(peak * 0.78, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(t, Math.random() * 0.4, Math.min(1.0, dur + 0.08));
    this.breathNodes++;
    this.breathEvents++;
    this._log({ kind: "breath", t, phase, gain, ratePerMin: this.mix.breathRate, filterHz: phase === "inhale" ? 620 : 410, temperature: this.mix.percent });
  }
  _tick() {
    const a = this.sound;
    if (!this.running || !a?.ctx || a.ctx.state !== "running" || !a.bodyGain) return;
    const ac = a.ctx;
    const now = ac.currentTime;
    if (a.muted || this.mix.heartbeatGain <= 0) {
      this.nextHeartAt = Math.max(this.nextHeartAt, now + 0.08);
      this.nextBreathAt = Math.max(this.nextBreathAt, now + 0.12);
      return;
    }
    if (this.nextHeartAt < now - 0.18) this.nextHeartAt = now + 0.02;
    if (this.nextBreathAt < now - 0.24) this.nextBreathAt = now + 0.04;
    const look = now + 0.24;
    let guard = 0;
    while (this.nextHeartAt <= look && guard++ < 6) {
      const when = Math.max(now + 0.004, this.nextHeartAt);
      const gain = +(this.mix.heartbeatGain * (0.9 + this._rng() * 0.1)).toFixed(3);
      this._playHeartbeat(when, { bpm: this.mix.heartBpm, gain });
      this.nextHeartAt += 60 / Math.max(30, this.mix.heartBpm);
    }
    guard = 0;
    while (this.nextBreathAt <= look && guard++ < 6) {
      const when = Math.max(now + 0.004, this.nextBreathAt);
      const phase = this.breathFlip % 2 === 0 ? "inhale" : "exhale";
      this.breathFlip++;
      const gain = +(this.mix.breathingGain * (0.85 + this._rng() * 0.15)).toFixed(3);
      this._playBreath(when, phase, gain);
      this.nextBreathAt += 60 / Math.max(6, this.mix.breathRate) / 2;
    }
  }
  getDiagnostics() {
    const a = this.sound;
    return {
      running: this.running, ctxState: a?.ctx?.state || "none",
      temperature: this.mix.temperature, percent: this.mix.percent, hypothermic: this.mix.hypothermic,
      mix: { ...this.mix }, stage: this.mix.stage,
      audioFade: a?.getEnvironmentalFade?.() || null,
      heartbeatEvents: this.heartbeatEvents, breathEvents: this.breathEvents,
      heartThumps: this.heartThumps, breathNodes: this.breathNodes,
      eventCount: this.eventLog.length, lastHeart: this.eventLog.filter(e => e.kind === "heartbeat").at(-1) || null,
      lastBreath: this.eventLog.filter(e => e.kind === "breath").at(-1) || null,
      recentEvents: this.eventLog.slice(-6).map(e => ({ kind: e.kind, t: e.t, gain: e.gain, phase: e.phase, bpm: e.bpm, temperature: e.temperature })),
      stateCount: this.stateLog.length, lastState: this.stateLog.at(-1) || null,
      hasBodyBus: !!a?.bodyGain, hasWorldFade: !!a?.worldFadeGain,
    };
  }
}

const BODY_CSS = `
.sbbh-panel{margin-top:12px;padding:11px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(28,12,18,.86),rgba(10,10,20,.93));border:1px solid rgba(255,150,170,.3);}
.sbbh-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;}
.sbbh-title{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:900;color:#ffe1e8;}
.sbbh-title .ic{width:16px;height:16px;}
.sbbh-sub{font-size:10px;color:#a995a8;}
.sbbh-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.sbbh-btn{padding:5px 9px;border-radius:8px;border:1px solid rgba(255,160,180,.34);background:rgba(255,140,160,.08);color:#ffe1e8;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbbh-btn:hover{border-color:#ffb3c1;background:rgba(255,140,160,.18);}
.sbbh-btn.on{border-color:#ffb3c1;background:rgba(255,140,160,.25);box-shadow:0 0 12px rgba(255,120,150,.25);}
.sbbh-btn.cold{border-color:rgba(125,211,252,.45);background:rgba(125,211,252,.12);color:#dff6ff;}
.sbbh-btn.ghost{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.15);color:#cbbdca;}
.sbbh-slider{flex:1;min-width:140px;accent-color:#ff9fb0;height:4px;cursor:pointer;}
.sbbh-stage{margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(6,8,16,.8);border:1px solid rgba(255,150,170,.16);display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.sbbh-meters{display:flex;flex-direction:column;gap:4px;min-width:120px;flex:1;}
.sbbh-meter{display:flex;align-items:center;gap:5px;font:800 9px/1 ui-monospace,Menlo,monospace;color:#a995a8;}
.sbbh-meter span{flex:0 0 46px;}
.sbbh-meter .track{flex:1;height:7px;border-radius:999px;background:rgba(255,255,255,.07);overflow:hidden;}
.sbbh-meter .track i{display:block;height:100%;width:0%;border-radius:999px;}
.sbbh-meter.ambient .track i{background:linear-gradient(90deg,#7dd3fc,#a5f3ff);}
.sbbh-meter.heart .track i{background:linear-gradient(90deg,#ff5a78,#ffb3c1);}
.sbbh-meter.breath .track i{background:linear-gradient(90deg,#c084fc,#e5d4ff);}
.sbbh-meter b{flex:0 0 34px;text-align:right;color:#f2e6ee;}
.sbbh-status{font-size:10.5px;line-height:1.45;color:#f0dbe3;flex:1;min-width:230px;}
.sbbh-status b{color:#fff3c4;}
.sbbh-status.cold b{color:#ffd3da;}
.sbbh-meta{font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#b79aaa;}
`;

export class BodyHeartbeatMode {
  constructor(game) {
    this.game = game;
    this.engine = new BodyHeartbeatAudioEngine(game?.audio);
    this._lastStatus = "";
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_BODY_HEARTBEAT__ = this;
  }
  _injectStyles() {
    if (document.getElementById("body-heartbeat-style")) return;
    const st = document.createElement("style");
    st.id = "body-heartbeat-style";
    st.textContent = BODY_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    this.game?.events?.on?.("step", () => this._onGameStep());
    window.addEventListener("starblade:temperature", e => {
      const t = e.detail && typeof e.detail === "object" ? e.detail.temperature : e.detail;
      if (Number.isFinite(Number(t))) this.setTemperature(Number(t), { source: "event" });
    });
  }
  _onGameStep() {
    const p = this.game?.player;
    if (!p) return;
    const raw = [p.bodyTemperature, p.temperature, p.bodyTemp, this.game?.weather?.temperature].find(v => Number.isFinite(Number(v)));
    if (raw === undefined) return;
    const t = clamp(Number(raw), 0, 1);
    if (Math.abs(t - this.engine.temperature) > 0.004) this.setTemperature(t, { source: "game" });
  }
  setTemperature(v, { source = "ui" } = {}) {
    this.engine.setTemperature(v, { source });
    const d = this.engine.getDiagnostics();
    this._lastStatus = d.hypothermic
      ? `体温 ${d.percent}% · ${d.stage} · 环境声 ${Math.round(d.mix.ambientGain * 100)}% · 心跳 ${d.mix.heartBpm} 拍/分 · 呼吸 ${d.mix.breathRate}/分。`
      : `体温 ${d.percent}% · ${d.stage} · 环境声 100% · 心跳 ${d.mix.heartBpm} 拍/分 · 呼吸 ${d.mix.breathRate}/分。`;
    this.rerenderPanel();
    return d;
  }
  togglePlay() {
    if (this.engine.running) this.engine.stop();
    else {
      const ok = this.engine.start();
      this._lastStatus = ok ? (this.engine.mix.hypothermic ? "体温心跳声场已启动：环境声渐隐，只剩心跳和呼吸。" : "体温心跳声场已启动：体温正常，环境声清晰。") : "音频尚未解锁，无法启动。";
    }
    this.rerenderPanel();
    return this.engine.running;
  }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    const m = d.mix;
    return `<div class="sbbh-panel" id="sbx-body-panel" data-body-temp="${d.percent}" data-body-hypo="${m.hypothermic ? "1" : "0"}" data-body-running="${d.running ? "1" : "0"}" data-body-ambient="${m.ambientGain}" data-body-heart="${m.heartbeatGain}" data-body-breath="${m.breathingGain}">
      <div class="sbbh-head">
        <div class="sbbh-title">${iconSvg("heart")}<span>体温心跳 · 低于三成环境声渐隐</span></div>
        <div class="sbbh-sub">体温 &lt;30% 环境声渐隐 · 独立 body 总线只剩心跳与呼吸</div>
      </div>
      <div class="sbbh-row">
        <span class="sbbh-sub">体温</span>
        <input type="range" id="body-temp-slider" class="sbbh-slider" min="0" max="100" step="1" value="${d.percent}" aria-label="体温">
        <span class="sbbh-sub" id="body-temp-readout" style="min-width:38px;color:#ffe1e8;font-weight:900">${d.percent}%</span>
        ${[80, 45, 29, 15, 5].map(p => `<button type="button" class="sbbh-btn ${p < 30 ? "cold" : ""} ${d.percent === p ? "on" : ""}" data-temp-set="${p}">${p === 80 ? "正常80%" : p === 45 ? "偏冷45%" : p === 29 ? "临界29%" : p === 15 ? "失温15%" : "危重5%"}</button>`).join("")}
        <button type="button" class="sbbh-btn ${d.running ? "on" : ""}" data-body-toggle>${d.running ? "■ 停止体温声场" : "启动体温声场"}</button>
      </div>
      <div class="sbbh-stage">
        <div class="sbbh-meters">
          <div class="sbbh-meter ambient"><span>环境声</span><div class="track"><i style="width:${Math.round(m.ambientGain * 100)}%"></i></div><b>${Math.round(m.ambientGain * 100)}%</b></div>
          <div class="sbbh-meter heart"><span>心跳</span><div class="track"><i style="width:${Math.round(m.heartbeatGain * 100)}%"></i></div><b>${Math.round(m.heartbeatGain * 100)}%</b></div>
          <div class="sbbh-meter breath"><span>呼吸</span><div class="track"><i style="width:${Math.round(m.breathingGain * 100)}%"></i></div><b>${Math.round(m.breathingGain * 100)}%</b></div>
        </div>
        <div class="sbbh-status ${m.hypothermic ? "cold" : ""}" id="body-temp-status">${this._lastStatus || (m.hypothermic ? `体温 ${d.percent}% · ${m.stage} · 环境声渐隐，心跳与呼吸浮现。` : `体温 ${d.percent}% · ${m.stage}。降低体温到 30% 以下会触发环境声渐隐与心跳呼吸。`)}</div>
        <div class="sbbh-meta">体温 ${d.percent}% · 环境 ${Math.round(m.ambientGain * 100)}% · 心跳 ${m.heartBpm} 拍/分 · 呼吸 ${m.breathRate}/分 · 闷度 ${Math.round((1 - m.ambientGain) * 100)}%</div>
      </div>
    </div>`;
  }
  bindPanelEvents(host) {
    if (!host) return;
    host.querySelectorAll("button[data-temp-set]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.setTemperature(Number(btn.dataset.tempSet) / 100);
        this._refreshHost(host);
      });
    });
    const slider = host.querySelector("#body-temp-slider");
    if (slider) {
      slider.addEventListener("input", () => {
        const v = Number(slider.value);
        const read = host.querySelector("#body-temp-readout");
        if (read) read.textContent = `${v}%`;
        this.engine.setTemperature(v / 100, { source: "slider" });
        const d = this.engine.getDiagnostics();
        this._lastStatus = d.hypothermic
          ? `体温 ${d.percent}% · ${d.stage} · 环境声 ${Math.round(d.mix.ambientGain * 100)}% · 心跳 ${d.mix.heartBpm} 拍/分 · 呼吸 ${d.mix.breathRate}/分。`
          : `体温 ${d.percent}% · ${d.stage} · 环境声 100% · 心跳 ${d.mix.heartBpm} 拍/分 · 呼吸 ${d.mix.breathRate}/分。`;
        this._updateLiveDom(host);
      });
      slider.addEventListener("change", () => { this.setTemperature(Number(slider.value) / 100); this._refreshHost(host); });
    }
    host.querySelector("[data-body-toggle]")?.addEventListener("click", () => { this.togglePlay(); this._refreshHost(host); });
  }
  _updateLiveDom(host) {
    const panel = host?.id === "sbx-body-panel" ? host : (host?.querySelector?.("#sbx-body-panel") || document.getElementById("sbx-body-panel"));
    if (!panel) return;
    const d = this.engine.getDiagnostics();
    const m = d.mix;
    panel.dataset.bodyTemp = String(d.percent); panel.dataset.bodyHypo = m.hypothermic ? "1" : "0";
    panel.dataset.bodyAmbient = String(m.ambientGain); panel.dataset.bodyHeart = String(m.heartbeatGain); panel.dataset.bodyBreath = String(m.breathingGain);
    const read = panel.querySelector("#body-temp-readout"); if (read) read.textContent = `${d.percent}%`;
    const status = panel.querySelector("#body-temp-status");
    if (status) { status.textContent = this._lastStatus; status.classList.toggle("cold", m.hypothermic); }
    const meta = panel.querySelector(".sbbh-meta");
    if (meta) meta.textContent = `体温 ${d.percent}% · 环境 ${Math.round(m.ambientGain * 100)}% · 心跳 ${m.heartBpm} 拍/分 · 呼吸 ${m.breathRate}/分 · 闷度 ${Math.round((1 - m.ambientGain) * 100)}%`;
    const bars = panel.querySelectorAll(".sbbh-meter");
    if (bars[0]) { bars[0].querySelector("i").style.width = `${Math.round(m.ambientGain * 100)}%`; bars[0].querySelector("b").textContent = `${Math.round(m.ambientGain * 100)}%`; }
    if (bars[1]) { bars[1].querySelector("i").style.width = `${Math.round(m.heartbeatGain * 100)}%`; bars[1].querySelector("b").textContent = `${Math.round(m.heartbeatGain * 100)}%`; }
    if (bars[2]) { bars[2].querySelector("i").style.width = `${Math.round(m.breathingGain * 100)}%`; bars[2].querySelector("b").textContent = `${Math.round(m.breathingGain * 100)}%`; }
  }
  _refreshHost(host) {
    const old = host?.id === "sbx-body-panel" ? host : (host?.querySelector?.("#sbx-body-panel") || document.getElementById("sbx-body-panel"));
    if (!old) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = this.renderPanelHtml();
    const panel = wrap.firstElementChild;
    old.replaceWith(panel);
    this.bindPanelEvents(panel);
  }
  rerenderPanel() {
    const host = document.querySelector(".sbx-overlay:not(.sbx-hidden) #sbx-body") || document.getElementById("sbx-body");
    if (!host || !host.querySelector("#sbx-body-panel")) return;
    this._refreshHost(host);
  }
  getDiagnostics() { return { ...this.engine.getDiagnostics(), status: this._lastStatus }; }
}
