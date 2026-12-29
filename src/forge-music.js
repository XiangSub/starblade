// V0271 熔炉配乐：工业打击乐（液压底鼓/锻铁砧击/蒸汽踩镲）+ 低音铜管（大号/低音长号），节拍与熔炉冲压机 4.4s 周期严格锁相。
import { iconSvg } from "./icons.js";
import { soundRandom } from "./rng.js";

export const FORGE_PRESS_PERIOD = 4.4;       // Matches FORGE_PRESSES[i].period in src/world/city-mechanics.js
export const FORGE_PRESS_SLAM_AT = 3.35;     // Matches pressState() slam onset in src/world/city-mechanics.js
export const FORGE_BEATS_PER_CYCLE = 8;      // 2 bars of 4/4 = 8 quarter-note beats per 4.4s press cycle
export const FORGE_STEPS_PER_CYCLE = 32;     // 32 sixteenth-notes per cycle
export const FORGE_BEAT_SEC = FORGE_PRESS_PERIOD / FORGE_BEATS_PER_CYCLE;    // 0.55s per beat
export const FORGE_STEP_SEC = FORGE_BEAT_SEC / 4;                            // 0.1375s per 16th-note
export const FORGE_MUSIC_BPM = +(60 / FORGE_BEAT_SEC).toFixed(2);            // 109.09 BPM

export const FORGE_MUSIC_LAYERS = Object.freeze([
  { id: "kick", name: "液压重底鼓", en: "HYDRAULIC KICK", color: "#ff5a36" },
  { id: "anvil", name: "铁砧打击乐", en: "ANVIL PERCUSSION", color: "#ffd166" },
  { id: "steam_hat", name: "高压蒸汽镲", en: "STEAM HI-HAT", color: "#38f2ff" },
  { id: "low_brass", name: "低音铜管组", en: "LOW BRASS SECTION", color: "#ff9f1c" },
]);

// Convert city-mechanics clock t into exact musical position locked so press #0 slam (c=3.35s) hits Step 0 downbeat!
export function pressCycleToMusicPos(pressTime = 0, pressPhase = 0, period = FORGE_PRESS_PERIOD) {
  const p = Number(period) > 0 ? Number(period) : FORGE_PRESS_PERIOD;
  const rawCycle = (((Number(pressTime) || 0) + (Number(pressPhase) || 0)) % p + p) % p;
  const shifted = ((rawCycle - FORGE_PRESS_SLAM_AT) % p + p) % p;
  const frac = shifted / p; // 0.0 == exact press slam downbeat!
  const stepFloat = frac * FORGE_STEPS_PER_CYCLE;
  const step = Math.floor(stepFloat) % FORGE_STEPS_PER_CYCLE;
  const beat = Math.floor(step / 4) % FORGE_BEATS_PER_CYCLE;
  const bar = Math.floor(beat / 4) % 2;
  const nextSlamIn = rawCycle <= FORGE_PRESS_SLAM_AT
    ? FORGE_PRESS_SLAM_AT - rawCycle
    : (p - rawCycle) + FORGE_PRESS_SLAM_AT;
  return {
    cycleTime: +rawCycle.toFixed(4),
    musicTime: +shifted.toFixed(4),
    frac: +frac.toFixed(4),
    step,
    beat,
    bar,
    isDownbeat: step === 0,
    nextSlamIn: +nextSlamIn.toFixed(4),
  };
}

// Compute exact phase-locked offset (in ms) between a press slam timestamp and musical downbeat
export function pressSyncErrorMs(pressTime = 0, pressPhase = 0) {
  const pos = pressCycleToMusicPos(pressTime, pressPhase);
  const distToDownbeatSec = Math.min(pos.musicTime, FORGE_PRESS_PERIOD - pos.musicTime);
  return +(distToDownbeatSec * 1000).toFixed(2);
}

// Deterministic 2-bar (32-step) industrial percussion + low brass score
export function buildForgeMusicPattern(intensity = 1) {
  const high = Number(intensity) >= 0.65;
  // Dark D-Phrygian low brass riff (MIDI notes: D1=26, Eb1=27, F1=29, G1=31, A1=33, Bb1=34, D2=38, F2=41)
  const brassSteps = {
    0: { midi: 38, sub: 26, durSteps: 4, accent: 1.0 },   // Press Slam Downbeat: massive D2+D1 brass stab!
    6: { midi: 39, sub: 27, durSteps: 2, accent: 0.72 },  // Eb2 tension stab
    8: { midi: 38, sub: 26, durSteps: 3, accent: 0.85 },  // D2 growl
    12: { midi: 33, sub: 26, durSteps: 3, accent: 0.78 }, // A1 dark fifth
    16: { midi: 41, sub: 29, durSteps: 4, accent: 0.96 }, // Bar 2 downbeat: F2+F1 surge
    22: { midi: 39, sub: 27, durSteps: 2, accent: 0.76 }, // Eb2
    24: { midi: 38, sub: 26, durSteps: 3, accent: 0.88 }, // D2
    28: { midi: 34, sub: 27, durSteps: 3, accent: 0.92 }, // Bb1->D turnaround swell
  };
  const events = [];
  for (let step = 0; step < FORGE_STEPS_PER_CYCLE; step++) {
    const s16 = step % 16;
    if (s16 === 0 || s16 === 4 || s16 === 8 || s16 === 10 || (high && (s16 === 14 || s16 === 15))) {
      events.push({ layer: "kick", step, vel: step === 0 ? 1.0 : s16 % 4 === 0 ? 0.85 : 0.62 });
    }
    if (step === 0 || s16 === 4 || s16 === 12 || (high && (s16 === 6 || s16 === 14))) {
      events.push({ layer: "anvil", step, vel: step === 0 ? 1.0 : s16 === 4 || s16 === 12 ? 0.88 : 0.55, pressLock: step === 0 });
    }
    if (s16 % 2 === 1 || (high && s16 % 4 === 2)) {
      events.push({ layer: "steam_hat", step, vel: s16 % 4 === 2 ? 0.65 : 0.38 });
    }
    if (brassSteps[step]) {
      events.push({ layer: "low_brass", step, ...brassSteps[step] });
    }
  }
  return {
    bpm: FORGE_MUSIC_BPM,
    periodSec: FORGE_PRESS_PERIOD,
    beatSec: FORGE_BEAT_SEC,
    stepSec: FORGE_STEP_SEC,
    steps: FORGE_STEPS_PER_CYCLE,
    events,
    counts: {
      kick: events.filter(e => e.layer === "kick").length,
      anvil: events.filter(e => e.layer === "anvil").length,
      steam_hat: events.filter(e => e.layer === "steam_hat").length,
      low_brass: events.filter(e => e.layer === "low_brass").length,
    },
  };
}

function midiToHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

export class ForgeMusicEngine {
  constructor(sound) {
    this.sound = sound;
    this.bpm = FORGE_MUSIC_BPM;
    this.stepSec = FORGE_STEP_SEC;
    this.beatSec = FORGE_BEAT_SEC;
    this.running = false;
    this.intensity = 1.0;
    this.pressSyncEnabled = true;
    this.step = 0;
    this.nextStepTime = 0;
    this.anchorAudioTime = 0;
    this.timer = null;
    this.nodesCreated = 0;
    this.pressSyncHits = 0;
    this.lastPressSyncErrorMs = 0;
    this.layerCounts = { kick: 0, anvil: 0, steam_hat: 0, low_brass: 0 };
    this.eventLog = [];
    this._pattern = buildForgeMusicPattern(1.0);
  }
  _ensureAudio() {
    const a = this.sound;
    if (!a) return null;
    try { a.unlock?.(); } catch {}
    return a?.ctx && a?.bgmGain ? a : null;
  }
  setIntensity(v = 1) {
    this.intensity = Math.max(0.25, Math.min(1, Number(v) || 1));
    this._pattern = buildForgeMusicPattern(this.intensity);
  }
  start({ pressTime = null, intensity = 1 } = {}) {
    const a = this._ensureAudio();
    if (!a) return false;
    this.setIntensity(intensity);
    if (this.running) {
      if (pressTime != null) this.syncToPressClock(pressTime);
      return true;
    }
    this.running = true;
    const now = a.ctx.currentTime;
    if (pressTime != null) {
      const pos = pressCycleToMusicPos(pressTime, 0);
      this.step = pos.step;
      const fracInStep = (pos.musicTime % this.stepSec);
      this.nextStepTime = now + Math.max(0.01, this.stepSec - fracInStep);
      this.anchorAudioTime = now - pos.musicTime;
    } else {
      this.step = 0;
      this.nextStepTime = now + 0.03;
      this.anchorAudioTime = this.nextStepTime;
    }
    this._schedule();
    this.timer = setInterval(() => this._schedule(), 25);
    return true;
  }
  stop() {
    this.running = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }
  // Phase-lock the live sequencer directly to the city stamping press clock (zero long-term drift!)
  syncToPressClock(pressTime, pressPhase = 0) {
    const a = this.sound;
    if (!this.pressSyncEnabled || !a?.ctx) return null;
    const pos = pressCycleToMusicPos(pressTime, pressPhase);
    const now = a.ctx.currentTime;
    this.anchorAudioTime = now - pos.musicTime;
    if (this.running) {
      const expectedStep = pos.step;
      const driftSteps = Math.abs(expectedStep - this.step);
      if (driftSteps > 1 && driftSteps < FORGE_STEPS_PER_CYCLE - 1) {
        this.step = expectedStep;
        this.nextStepTime = now + 0.01;
      }
    }
    this.lastPressSyncErrorMs = pressSyncErrorMs(pressTime, pressPhase);
    return pos;
  }
  // Triggered whenever a live stamping press slams in the Forge district
  onPressSlam({ index = 0, t = 0, phase = 0 } = {}) {
    const a = this._ensureAudio();
    this.pressSyncHits++;
    this.lastPressSyncErrorMs = pressSyncErrorMs(t, phase);
    if (!a || a.muted) return { synced: true, index, errMs: this.lastPressSyncErrorMs };
    const now = a.ctx.currentTime;
    if (index === 0 && this.running && this.pressSyncEnabled) {
      // Lock beat 0 straight onto Press #0 slam!
      this.anchorAudioTime = now;
      this.step = 1;
      this.nextStepTime = now + this.stepSec;
    }
    this._playAnvil(now, 1.0, true);
    this._playKick(now, 1.0);
    this._playLowBrass(now, 38, 26, this.stepSec * 3.8, 0.95);
    this._log("press_slam_sync", 0, { index, errMs: this.lastPressSyncErrorMs });
    return { synced: true, index, errMs: this.lastPressSyncErrorMs };
  }
  // Expose exact 16th-note musical grid anchor for V0272 Hammer Beat-Snap!
  getClockSnapshot() {
    const now = this.sound?.ctx?.currentTime ?? 0;
    const elapsed = this.running ? Math.max(0, now - this.anchorAudioTime) : 0;
    const cyclePos = elapsed % FORGE_PRESS_PERIOD;
    const stepFloat = cyclePos / this.stepSec;
    return {
      running: this.running,
      now,
      anchorAudioTime: this.anchorAudioTime,
      bpm: this.bpm,
      beatSec: this.beatSec,
      stepSec: this.stepSec,
      cyclePos: +cyclePos.toFixed(4),
      stepFloat: +stepFloat.toFixed(4),
      step: Math.floor(stepFloat) % FORGE_STEPS_PER_CYCLE,
    };
  }
  _schedule() {
    const a = this.sound;
    if (!this.running || !a?.ctx || a.ctx.state !== "running") return;
    const now = a.ctx.currentTime;
    if (a.muted) {
      if (this.nextStepTime < now) this.nextStepTime = now + 0.05;
      return;
    }
    if (this.nextStepTime < now - 0.18) this.nextStepTime = now + 0.02;
    const look = now + 0.14;
    let guard = 0;
    while (this.nextStepTime <= look && guard++ < 8) {
      this._triggerStep(this.step, this.nextStepTime);
      this.nextStepTime += this.stepSec;
      this.step = (this.step + 1) % FORGE_STEPS_PER_CYCLE;
    }
  }
  _triggerStep(step, t) {
    const evs = this._pattern.events.filter(e => e.step === step);
    for (const ev of evs) {
      if (ev.layer === "kick") this._playKick(t, ev.vel);
      else if (ev.layer === "anvil") this._playAnvil(t, ev.vel, !!ev.pressLock);
      else if (ev.layer === "steam_hat") this._playSteamHat(t, ev.vel);
      else if (ev.layer === "low_brass") this._playLowBrass(t, ev.midi, ev.sub, this.stepSec * ev.durSteps, ev.accent);
      this._log(ev.layer, step, ev);
    }
  }
  _playKick(t, vel = 0.85) {
    const a = this.sound, ac = a?.ctx, out = a?.bgmGain;
    if (!ac || !out) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(118, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.14);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.46 * vel, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.24);
    osc.connect(g); g.connect(out);
    osc.start(t); osc.stop(t + 0.26);
    this.nodesCreated++;
    this.layerCounts.kick++;
  }
  _playAnvil(t, vel = 0.85, pressLock = false) {
    const a = this.sound, ac = a?.ctx, out = a?.bgmGain;
    if (!ac || !out) return;
    const freqs = pressLock ? [520, 842, 1390] : [640, 1028, 1690];
    const dur = pressLock ? 0.32 : 0.16;
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(pressLock ? 980 : 1280, t);
    bp.Q.value = 3.2;
    const master = ac.createGain();
    master.gain.setValueAtTime(0.001, t);
    master.gain.linearRampToValueAtTime(0.24 * vel, t + 0.003);
    master.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    bp.connect(master); master.connect(out);
    for (let i = 0; i < freqs.length; i++) {
      const o = ac.createOscillator();
      o.type = i === 0 ? "square" : "triangle";
      o.frequency.setValueAtTime(freqs[i], t);
      o.connect(bp);
      o.start(t); o.stop(t + dur + 0.02);
      this.nodesCreated++;
    }
    this.layerCounts.anvil++;
  }
  _playSteamHat(t, vel = 0.45) {
    const a = this.sound, ac = a?.ctx, out = a?.bgmGain;
    if (!ac || !out) return;
    const dur = 0.075;
    const len = Math.max(64, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (soundRandom() * 2 - 1) * Math.pow(1 - i / len, 1.6);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 3900;
    bp.Q.value = 1.4;
    const g = ac.createGain();
    g.gain.value = 0.18 * vel;
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(t);
    this.nodesCreated++;
    this.layerCounts.steam_hat++;
  }
  _playLowBrass(t, midi = 38, subMidi = 26, dur = 0.48, accent = 0.9) {
    const a = this.sound, ac = a?.ctx, out = a?.bgmGain;
    if (!ac || !out) return;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 2.4;
    lp.frequency.setValueAtTime(220, t);
    lp.frequency.linearRampToValueAtTime(860 * accent, t + 0.065);
    lp.frequency.exponentialRampToValueAtTime(280, t + Math.max(0.16, dur));

    const env = ac.createGain();
    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(0.26 * accent, t + 0.032);
    env.gain.setValueAtTime(0.21 * accent, t + Math.max(0.06, dur * 0.72));
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    lp.connect(env); env.connect(out);

    const fMain = midiToHz(midi);
    const fSub = midiToHz(subMidi);
    const voices = [
      { type: "sawtooth", freq: fMain, detune: -7 },
      { type: "sawtooth", freq: fMain, detune: +7 },
      { type: "triangle", freq: fSub, detune: 0 },
    ];
    for (const v of voices) {
      const o = ac.createOscillator();
      o.type = v.type;
      o.frequency.setValueAtTime(v.freq, t);
      if (v.detune) o.detune.setValueAtTime(v.detune, t);
      o.connect(lp);
      o.start(t); o.stop(t + dur + 0.04);
      this.nodesCreated++;
    }
    this.layerCounts.low_brass++;
  }
  _log(layer, step, detail = null) {
    this.eventLog.push({ at: this.sound?.ctx?.currentTime ?? 0, layer, step, detail });
    if (this.eventLog.length > 160) this.eventLog.shift();
  }
  getDiagnostics() {
    return {
      running: this.running,
      ctxState: this.sound?.ctx?.state || "none",
      bpm: this.bpm,
      pressPeriodSec: FORGE_PRESS_PERIOD,
      beatSec: this.beatSec,
      stepSec: this.stepSec,
      step: this.step,
      intensity: this.intensity,
      pressSyncEnabled: this.pressSyncEnabled,
      pressSyncHits: this.pressSyncHits,
      lastPressSyncErrorMs: this.lastPressSyncErrorMs,
      layerCounts: { ...this.layerCounts },
      totalTriggers: Object.values(this.layerCounts).reduce((a, b) => a + b, 0),
      nodesCreated: this.nodesCreated,
      eventLogSize: this.eventLog.length,
    };
  }
}

const FM_CSS = `
.sbfm-panel{margin-top:12px;padding:11px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(32,16,12,.9),rgba(12,10,16,.95));border:1px solid rgba(255,140,66,.42);}
.sbfm-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;}
.sbfm-title{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:900;color:#ffe6c2;}
.sbfm-title .ic{width:16px;height:16px;color:#ff9f1c;}
.sbfm-sub{font-size:10px;color:#c9a68b;}
.sbfm-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.sbfm-btn{padding:5px 10px;border-radius:8px;border:1px solid rgba(255,159,28,.45);background:rgba(255,159,28,.12);color:#fff2d6;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbfm-btn:hover{border-color:#ffd166;background:rgba(255,159,28,.24);}
.sbfm-btn.on{border-color:#ffd166;background:rgba(255,90,54,.28);box-shadow:0 0 12px rgba(255,90,54,.3);}
.sbfm-layers{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;}
.sbfm-pill{display:flex;align-items:center;gap:5px;padding:4px 8px;border-radius:7px;border:1px solid color-mix(in srgb,var(--lc,#ff9f1c) 45%,transparent);background:color-mix(in srgb,var(--lc,#ff9f1c) 11%,rgba(12,10,16,.88));font-size:10px;font-weight:800;color:#ffe8cc;}
.sbfm-meta{margin-top:8px;font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#cfa98b;}
`;

export class ForgeMusicMode {
  constructor(game) {
    this.game = game;
    this.engine = new ForgeMusicEngine(game?.audio);
    this._inForgeZone = false;
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_FORGE_MUSIC__ = this;
  }
  _injectStyles() {
    if (document.getElementById("forge-music-style")) return;
    const st = document.createElement("style");
    st.id = "forge-music-style";
    st.textContent = FM_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("forge:press_slam", ev => {
      this.engine.onPressSlam({ index: ev?.index ?? 0, t: ev?.t ?? 0, phase: ev?.phase ?? 0 });
    });
    g.events.on("step", () => {
      const world = g.world;
      const play = world?.map?.play;
      if (!world?.active || !play) return;
      const zone = world.zoneOf?.(g.player?.x || 0, g.player?.y || 0);
      const inForge = zone?.id === "forge";
      if (inForge && !this._inForgeZone) {
        this._inForgeZone = true;
        this.engine.start({ pressTime: play.t, intensity: 1.0 });
      } else if (!inForge && this._inForgeZone) {
        this._inForgeZone = false;
        this.engine.stop();
      } else if (inForge && this.engine.running) {
        this.engine.syncToPressClock(play.t, 0);
      }
    });
    g.events.on("title", () => {
      if (this._inForgeZone) { this._inForgeZone = false; this.engine.stop(); }
    });
  }
  togglePlay() {
    if (this.engine.running) this.engine.stop();
    else this.engine.start({ intensity: 1.0 });
    return this.getDiagnostics();
  }
  triggerPressDemo() {
    return this.engine.onPressSlam({ index: 0, t: FORGE_PRESS_SLAM_AT, phase: 0 });
  }
  getDiagnostics() { return this.engine.getDiagnostics(); }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    return `<section class="sbfm-panel" id="sbfm-panel">
      <div class="sbfm-head">
        <div>
          <div class="sbfm-title">${iconSvg("heavy")}<span>V0271 熔炉配乐 · 工业打击乐 × 低音铜管（冲压机锁相）</span></div>
          <div class="sbfm-sub">${FORGE_MUSIC_BPM} 拍/分 · 8 拍 = ${FORGE_PRESS_PERIOD} 秒冲压机整周期 · 进入熔炉区自动锁相开奏</div>
        </div>
        <div class="sbfm-row">
          <button type="button" class="sbfm-btn${d.running ? " on" : ""}" id="sbfm-toggle">${d.running ? "停止试听" : "试听熔炉配乐"}</button>
          <button type="button" class="sbfm-btn" id="sbfm-slam-test">触发冲压同步重音</button>
        </div>
      </div>
      <div class="sbfm-layers">
        ${FORGE_MUSIC_LAYERS.map(l => `<span class="sbfm-pill" style="--lc:${l.color}">${l.name} <b>${d.layerCounts[l.id] || 0}</b></span>`).join("")}
      </div>
      <div class="sbfm-meta" id="sbfm-meta">状态：${d.running ? "演奏中" : "待命"} · 冲压同步命中 ${d.pressSyncHits} 次 · 锁相误差 ${d.lastPressSyncErrorMs} 毫秒 · 合成节点 ${d.nodesCreated}</div>
    </section>`;
  }
  bindPanelEvents(host) {
    host?.querySelector("#sbfm-toggle")?.addEventListener("click", () => {
      this.togglePlay();
      window.__STARBLADE_HUB__?.renderBody?.();
    });
    host?.querySelector("#sbfm-slam-test")?.addEventListener("click", () => {
      this.triggerPressDemo();
      window.__STARBLADE_HUB__?.renderBody?.();
    });
  }
}
