// V0175 剑姬主题：三拍子弦乐，拼刀时乐队骤停，胜负落在重音上。
// 3/4 拍 D 小调弦乐圆舞曲：每小节「低音—和弦—和弦」；拼刀瞬间乐队硬切静音，结算时在下一小节强拍落下胜负重音。
import { iconSvg } from "./icons.js";

export const MAIDEN_THEME_BPM = 126;
export const MAIDEN_BEATS_PER_BAR = 3;
export const MAIDEN_BARS = 8;
export const MAIDEN_TOTAL_BEATS = MAIDEN_BARS * MAIDEN_BEATS_PER_BAR;
export const MAIDEN_BEAT_SECONDS = 60 / MAIDEN_THEME_BPM;
export const MAIDEN_BAR_SECONDS = MAIDEN_BEAT_SECONDS * MAIDEN_BEATS_PER_BAR;
const midiToHz = m => 440 * (2 ** ((m - 69) / 12));

// 8 小节 D 小调三拍子旋律（每小节 1~3 个旋律音）
export const MAIDEN_MELODY = Object.freeze([
  { bar: 0, beat: 0, midi: 74, beats: 1, vel: 0.72 }, { bar: 0, beat: 1, midi: 77, beats: 1, vel: 0.56 }, { bar: 0, beat: 2, midi: 81, beats: 1, vel: 0.64 },
  { bar: 1, beat: 0, midi: 79, beats: 1, vel: 0.66 }, { bar: 1, beat: 1, midi: 77, beats: 1, vel: 0.52 }, { bar: 1, beat: 2, midi: 76, beats: 1, vel: 0.58 },
  { bar: 2, beat: 0, midi: 74, beats: 2, vel: 0.68 }, { bar: 2, beat: 2, midi: 72, beats: 1, vel: 0.5 },
  { bar: 3, beat: 0, midi: 73, beats: 1, vel: 0.68 }, { bar: 3, beat: 1, midi: 76, beats: 1, vel: 0.56 }, { bar: 3, beat: 2, midi: 81, beats: 1, vel: 0.7 },
  { bar: 4, beat: 0, midi: 82, beats: 1, vel: 0.76 }, { bar: 4, beat: 1, midi: 81, beats: 1, vel: 0.58 }, { bar: 4, beat: 2, midi: 77, beats: 1, vel: 0.56 },
  { bar: 5, beat: 0, midi: 76, beats: 1, vel: 0.62 }, { bar: 5, beat: 1, midi: 74, beats: 1, vel: 0.54 }, { bar: 5, beat: 2, midi: 72, beats: 1, vel: 0.52 },
  { bar: 6, beat: 0, midi: 76, beats: 1, vel: 0.66 }, { bar: 6, beat: 1, midi: 79, beats: 1, vel: 0.6 }, { bar: 6, beat: 2, midi: 84, beats: 1, vel: 0.7 },
  { bar: 7, beat: 0, midi: 81, beats: 1, vel: 0.68 }, { bar: 7, beat: 1, midi: 76, beats: 1, vel: 0.56 }, { bar: 7, beat: 2, midi: 73, beats: 1, vel: 0.6 },
]);
export const MAIDEN_BASS = Object.freeze([
  { bar: 0, midi: 38, vel: 0.55 }, { bar: 1, midi: 38, vel: 0.55 }, { bar: 2, midi: 34, vel: 0.55 }, { bar: 3, midi: 33, vel: 0.6 },
  { bar: 4, midi: 38, vel: 0.58 }, { bar: 5, midi: 38, vel: 0.55 }, { bar: 6, midi: 36, vel: 0.55 }, { bar: 7, midi: 33, vel: 0.62 },
]);
export const MAIDEN_CHORDS = Object.freeze([
  { bar: 0, midis: [62, 65, 69], name: "Dm" }, { bar: 1, midis: [62, 65, 69], name: "Dm" },
  { bar: 2, midis: [58, 62, 65], name: "Bb" }, { bar: 3, midis: [57, 61, 64], name: "A" },
  { bar: 4, midis: [62, 65, 69], name: "Dm" }, { bar: 5, midis: [62, 65, 69], name: "Dm" },
  { bar: 6, midis: [60, 64, 67], name: "C" }, { bar: 7, midis: [57, 61, 64], name: "A" },
]);
export const MAIDEN_SCORE = Object.freeze({
  id: "maiden_theme", name: "霜刃剑姬 · 三拍子弦乐", en: "FROSTBLADE MAIDEN · WALTZ IN THREE",
  timeSignature: "3/4", beatsPerBar: MAIDEN_BEATS_PER_BAR, bpm: MAIDEN_THEME_BPM,
  bars: MAIDEN_BARS, totalBeats: MAIDEN_TOTAL_BEATS,
  beatSeconds: MAIDEN_BEAT_SECONDS, barSeconds: MAIDEN_BAR_SECONDS,
  loopSeconds: MAIDEN_BEAT_SECONDS * MAIDEN_TOTAL_BEATS,
  key: "D minor", instrumentation: ["violin", "viola", "cello"],
  layers: ["3/4 waltz strings (bass-chord-chord)", "clash band hard-stop", "downbeat resolution accent (player D major high / maiden D minor low)"],
});

export const MAIDEN_RESOLUTIONS = Object.freeze({
  player: Object.freeze({
    winner: "player", label: "玩家胜 · D 大调高音重音", chordName: "D major", mode: "major", register: "high",
    notes: Object.freeze([74, 78, 81, 86]), vel: 0.82, durationBeats: 2, strongAccent: true,
  }),
  maiden: Object.freeze({
    winner: "maiden", label: "剑姬胜 · D 小调低音重音", chordName: "D minor", mode: "minor", register: "low",
    notes: Object.freeze([38, 41, 45, 50, 53]), vel: 0.86, durationBeats: 2, strongAccent: true,
  }),
});
export function maidenBeatSeconds(bpm = MAIDEN_THEME_BPM) { return 60 / Math.max(40, Number(bpm) || MAIDEN_THEME_BPM); }
export function maidenBarSeconds(bpm = MAIDEN_THEME_BPM) { return maidenBeatSeconds(bpm) * MAIDEN_BEATS_PER_BAR; }
export function maidenBeatIndex(bar, beat) { return bar * MAIDEN_BEATS_PER_BAR + beat; }
export function nextDownbeat(cutBeat) {
  const b = Math.max(0, Number(cutBeat) || 0);
  const bar = Math.floor((b + 0.0001) / MAIDEN_BEATS_PER_BAR);
  let accent = (bar + (b - bar * MAIDEN_BEATS_PER_BAR >= MAIDEN_BEATS_PER_BAR - 0.04 ? 1 : 0)) * MAIDEN_BEATS_PER_BAR;
  if (accent <= b + 0.05) accent += MAIDEN_BEATS_PER_BAR;
  return accent;
}
export function buildMaidenResolution(winner = "player", { bpm = MAIDEN_THEME_BPM, cutBeat = 0 } = {}) {
  const res = MAIDEN_RESOLUTIONS[winner] || MAIDEN_RESOLUTIONS.player;
  const beatDur = maidenBeatSeconds(bpm);
  const accentBeat = nextDownbeat(cutBeat);
  const delayBeats = +(accentBeat - cutBeat).toFixed(3);
  return {
    winner: res.winner, label: res.label, chordName: res.chordName, mode: res.mode, register: res.register,
    notes: res.notes.map((midi, i) => ({ midi, freq: +midiToHz(midi).toFixed(2), vel: +(res.vel - i * 0.04).toFixed(3) })),
    midis: [...res.notes], noteCount: res.notes.length,
    accentBeat, bar: Math.floor(accentBeat / MAIDEN_BEATS_PER_BAR), beatInBar: accentBeat % MAIDEN_BEATS_PER_BAR,
    alignedToDownbeat: accentBeat % MAIDEN_BEATS_PER_BAR === 0,
    delayBeats, delayMs: Math.round(delayBeats * beatDur * 1000),
    durationBeats: res.durationBeats, durationMs: Math.round(res.durationBeats * beatDur * 1000),
    strongAccent: true, cutBeat: +Number(cutBeat).toFixed(3),
    avgFreq: +(res.notes.reduce((a, m) => a + midiToHz(m), 0) / res.notes.length).toFixed(1),
  };
}
export function createMaidenDuelState(bpm = MAIDEN_THEME_BPM) {
  return { bpm, bar: 0, beatInBar: 0, beat: 0, phase: "idle", clashCount: 0, accentCount: 0, lastCut: null, lastAccent: null, history: [] };
}
export function startMaidenDuel(state) {
  state.phase = "playing"; state.beat = 0; state.bar = 0; state.beatInBar = 0;
  return state;
}
export function tickMaidenDuel(state, dt) {
  if (state.phase !== "playing") return state; // 拼刀骤停/重音期间三拍子不前进
  const beatDur = maidenBeatSeconds(state.bpm);
  state.beat += Math.max(0, dt) / beatDur;
  const loopBeats = MAIDEN_TOTAL_BEATS;
  state.beat %= loopBeats;
  state.bar = Math.floor(state.beat / MAIDEN_BEATS_PER_BAR) % MAIDEN_BARS;
  state.beatInBar = state.beat % MAIDEN_BEATS_PER_BAR;
  return state;
}
export function triggerMaidenClash(state) {
  if (state.phase !== "playing") return { ok: false, reason: state.phase };
  const cutBeat = +state.beat.toFixed(3);
  state.phase = "clash";
  state.clashCount++;
  state.lastCut = { cutBeat, bar: state.bar, beatInBar: state.beatInBar, at: Date.now() };
  state.history.push({ kind: "clashCut", beat: cutBeat });
  return { ok: true, cutBeat, bar: state.bar, beatInBar: state.beatInBar };
}
export function resolveMaidenClash(state, winner = "player") {
  if (state.phase !== "clash") return { ok: false, reason: state.phase };
  const accent = buildMaidenResolution(winner, { bpm: state.bpm, cutBeat: state.beat });
  state.phase = winner === "player" ? "victory" : "defeat";
  state.accentCount++;
  state.lastAccent = { ...accent };
  state.history.push({ kind: "accent", winner: accent.winner, accentBeat: accent.accentBeat, label: accent.label });
  return { ok: true, accent };
}
export function finishMaidenAccent(state, { continueWaltz = true } = {}) {
  if (state.phase !== "victory" && state.phase !== "defeat") return { ok: false, reason: state.phase };
  if (continueWaltz && state.lastAccent) {
    state.phase = "playing";
    state.beat = state.lastAccent.accentBeat % MAIDEN_TOTAL_BEATS;
    state.bar = Math.floor(state.beat / MAIDEN_BEATS_PER_BAR);
    state.beatInBar = state.beat % MAIDEN_BEATS_PER_BAR;
    state.history.push({ kind: "resume", beat: state.beat });
  } else {
    state.phase = "idle";
  }
  return { ok: true, phase: state.phase, beat: state.beat };
}

export class MaidenSynthEngine {
  constructor(sound) {
    this.sound = sound;
    this.running = false;
    this.phase = "idle"; // idle | playing | clash | victory | defeat
    this.bar = 0; this.beatInBar = 0; this.beatFloat = 0;
    this.timer = null;
    this.autoTimer = null;
    this.resumeTimer = null;
    this.nextBeatTime = 0;
    this.activeNodes = [];
    this.eventLog = [];
    this.clashLog = [];
    this.accentLog = [];
    this.nextBeatIndex = 0;
    this._rng = (() => { let a = 0x175b1ade; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  }
  _log(entry) {
    const ac = this.sound?.ctx;
    this.eventLog.push({ at: ac?.currentTime ?? 0, ...entry });
    if (this.eventLog.length > 240) this.eventLog.splice(0, this.eventLog.length - 240);
  }
  _target() { return this.sound?.bgmGain || this.sound?.master || null; }
  start() {
    const a = this.sound;
    try { a?.unlock?.(); } catch {}
    if (!a?.ctx) return false;
    if (this.running) return true;
    this.running = true;
    this.phase = "playing";
    this.bar = 0; this.beatInBar = 0; this.beatFloat = 0; this.nextBeatIndex = 0;
    this.nextBeatTime = a.ctx.currentTime + 0.06;
    this.eventLog.length = 0; this.clashLog.length = 0; this.accentLog.length = 0;
    this._log({ kind: "themeStart", bpm: MAIDEN_THEME_BPM, timeSignature: MAIDEN_SCORE.timeSignature });
    this._schedule();
    this.timer = setInterval(() => this._schedule(), 30);
    return true;
  }
  stop() {
    this.running = false;
    this.phase = "idle";
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.autoTimer) { clearTimeout(this.autoTimer); this.autoTimer = null; }
    if (this.resumeTimer) { clearTimeout(this.resumeTimer); this.resumeTimer = null; }
    this._stopAllBand();
  }
  _stopAllBand() {
    for (const node of this.activeNodes.splice(0)) {
      try { node.stop?.(this.sound?.ctx?.currentTime || 0); } catch {}
      try { node.disconnect?.(); } catch {}
    }
  }
  _schedule() {
    const a = this.sound;
    if (!this.running || this.phase !== "playing" || !a?.ctx || a.ctx.state !== "running") return;
    const ac = a.ctx;
    const beatDur = MAIDEN_BEAT_SECONDS;
    const look = ac.currentTime + 0.18;
    let guard = 0;
    while (this.nextBeatTime <= look && guard++ < 12) {
      this._triggerBeat(this.nextBeatTime);
      this.nextBeatTime += beatDur;
      this.beatFloat += 1;
      this.nextBeatIndex = (this.nextBeatIndex + 1) % MAIDEN_TOTAL_BEATS;
      this.bar = Math.floor(this.nextBeatIndex / MAIDEN_BEATS_PER_BAR);
      this.beatInBar = this.nextBeatIndex % MAIDEN_BEATS_PER_BAR;
    }
  }
  _playString(midi, t, dur, vel, voice = "violin") {
    const a = this.sound, ac = a?.ctx, out = this._target();
    if (!ac || !out || a.muted) return;
    const hz = midiToHz(midi);
    const osc1 = ac.createOscillator(), osc2 = ac.createOscillator();
    osc1.type = voice === "cello" ? "sawtooth" : "triangle";
    osc2.type = voice === "cello" ? "triangle" : "sawtooth";
    osc1.frequency.setValueAtTime(hz, t);
    osc2.frequency.setValueAtTime(hz * 1.004, t);
    osc1.detune.value = voice === "violin" ? -4 : -7;
    osc2.detune.value = voice === "violin" ? 5 : 7;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(voice === "cello" ? 720 : voice === "viola" ? 1500 : 2600, t);
    lp.Q.value = 0.8;
    const g = ac.createGain();
    const peak = Math.max(0.008, 0.15 * vel);
    const atk = voice === "cello" ? 0.035 : 0.045;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + atk);
    g.gain.setValueAtTime(peak * 0.82, t + Math.max(atk + 0.02, dur * 0.55));
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.12);
    const o2g = ac.createGain(); o2g.gain.value = 0.42;
    osc1.connect(lp); osc2.connect(o2g); o2g.connect(lp); lp.connect(g); g.connect(out);
    osc1.start(t); osc2.start(t);
    const stopAt = t + dur + 0.16;
    osc1.stop(stopAt); osc2.stop(stopAt);
    this.activeNodes.push(osc1, osc2);
    if (this.activeNodes.length > 90) this.activeNodes.splice(0, this.activeNodes.length - 90);
    return { start: t, stopAt };
  }
  _triggerBeat(t) {
    const bar = Math.floor(this.nextBeatIndex / MAIDEN_BEATS_PER_BAR);
    const beatInBar = this.nextBeatIndex % MAIDEN_BEATS_PER_BAR;
    const beatDur = MAIDEN_BEAT_SECONDS;
    const bass = MAIDEN_BASS[bar], chord = MAIDEN_CHORDS[bar];
    const played = [];
    if (beatInBar === 0) {
      this._playString(bass.midi, t, beatDur * 0.92, bass.vel, "cello");
      played.push({ voice: "cello", midi: bass.midi, role: "bass" });
    } else {
      for (const m of chord.midis) {
        this._playString(m, t, beatDur * 0.72, 0.38 + (beatInBar === 2 ? 0.05 : 0), "viola");
        played.push({ voice: "viola", midi: m, role: "chord" });
      }
    }
    for (const n of MAIDEN_MELODY) {
      if (n.bar === bar && Math.floor(n.beat) === beatInBar) {
        this._playString(n.midi, t, n.beats * beatDur * 0.94, n.vel, "violin");
        played.push({ voice: "violin", midi: n.midi, role: "melody" });
      }
    }
    this._log({ kind: "waltz", bar, beatInBar, beatIndex: this.nextBeatIndex, notes: played, chord: chord.name, strong: beatInBar === 0 });
    if (typeof this.onBeat === "function") this.onBeat(bar, beatInBar, this.nextBeatIndex);
  }
  triggerClash({ autoResolve = null, autoResolveMs = 520, source = "manual" } = {}) {
    const a = this.sound;
    if (!this.running || this.phase !== "playing" || !a?.ctx) return { ok: false, reason: !this.running ? "not_running" : this.phase };
    const cutBeat = +this.beatFloat.toFixed(3);
    const cutBar = this.bar, cutBeatInBar = this.beatInBar;
    this.phase = "clash";
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this._stopAllBand();
    const cut = {
      cutBeat, bar: cutBar, beatInBar: cutBeatInBar, cutAt: a.ctx.currentTime,
      source, silenceMs: 0, bandStopped: true,
    };
    this.clashLog.push(cut);
    if (this.clashLog.length > 40) this.clashLog.shift();
    this._log({ kind: "clashCut", cutBeat, bar: cutBar, beatInBar: cutBeatInBar, source, bandStopped: true });
    if (autoResolve) {
      if (this.autoTimer) clearTimeout(this.autoTimer);
      this.autoTimer = setTimeout(() => { this.autoTimer = null; if (this.phase === "clash") this.resolveClash(autoResolve, { source: "auto_" + (source || "manual") }); }, Math.max(120, autoResolveMs));
    }
    return { ok: true, ...cut };
  }
  resolveClash(winner = "player", { continueAfterAccent = true, source = "manual" } = {}) {
    const a = this.sound;
    if (this.phase !== "clash" || !a?.ctx) return { ok: false, reason: this.phase };
    if (this.autoTimer) { clearTimeout(this.autoTimer); this.autoTimer = null; }
    this._stopAllBand();
    const accent = buildMaidenResolution(winner, { bpm: MAIDEN_THEME_BPM, cutBeat: this.beatFloat });
    this.phase = winner === "player" ? "victory" : "defeat";
    const now = a.ctx.currentTime;
    const accentTime = now + Math.max(0.03, accent.delayMs / 1000);
    const durSec = accent.durationMs / 1000;
    for (const n of accent.notes) {
      const voice = accent.register === "high" ? "violin" : "cello";
      this._playString(n.midi, accentTime + (accent.register === "high" ? 0 : (n.midi % 3) * 0.012), durSec, n.vel, voice);
    }
    if (accent.register === "high") {
      // 玩家胜：明亮高音区再加一道清亮大调泛音
      this._playString(accent.midis[accent.midis.length - 1] + 12, accentTime + 0.015, durSec * 0.78, 0.62, "violin");
    }
    const entry = {
      kind: "accent", winner: accent.winner, label: accent.label, chordName: accent.chordName, mode: accent.mode,
      register: accent.register, notes: accent.midis, accentBeat: accent.accentBeat, bar: accent.bar, beatInBar: accent.beatInBar,
      alignedToDownbeat: accent.alignedToDownbeat, strongAccent: true, delayMs: accent.delayMs,
      accentTime, cutBeat: +this.beatFloat.toFixed(3), source,
    };
    this.accentLog.push(entry);
    if (this.accentLog.length > 40) this.accentLog.shift();
    this._log(entry);
    const finishAt = accentTime + durSec + 0.18;
    const delayToResume = Math.max(0.05, (finishAt - now) * 1000);
    if (this.resumeTimer) clearTimeout(this.resumeTimer);
    this.resumeTimer = setTimeout(() => {
      this.resumeTimer = null;
      if (!this.running) return;
      for (const node of this.activeNodes.splice(0)) { try { node.stop?.(a.ctx.currentTime); } catch {} try { node.disconnect?.(); } catch {} }
      if (continueAfterAccent) {
        this.phase = "playing";
        this.bar = accent.bar;
        this.beatInBar = accent.beatInBar;
        this.beatFloat = accent.accentBeat;
        this.nextBeatIndex = ((accent.accentBeat % MAIDEN_TOTAL_BEATS) + MAIDEN_TOTAL_BEATS) % MAIDEN_TOTAL_BEATS;
        this.nextBeatTime = a.ctx.currentTime + 0.09;
        this._log({ kind: "resumeWaltz", beat: this.beatFloat, bar: this.bar, beatInBar: this.beatInBar });
        if (typeof this.onResume === "function") this.onResume(this.bar, this.beatInBar);
        this._schedule();
        this.timer = setInterval(() => this._schedule(), 30);
      } else {
        this.phase = "idle"; this.running = false;
        this._log({ kind: "themeEnd", winner: accent.winner });
      }
    }, delayToResume);
    return { ok: true, accent: entry, resumeInMs: Math.round(delayToResume) };
  }
  getDiagnostics() {
    const counts = {};
    for (const e of this.eventLog) counts[e.kind] = (counts[e.kind] || 0) + 1;
    const waltzEvents = this.eventLog.filter(e => e.kind === "waltz");
    const lastWaltz = waltzEvents.at(-1) || null;
    return {
      running: this.running, phase: this.phase, bpm: MAIDEN_THEME_BPM, timeSignature: MAIDEN_SCORE.timeSignature,
      beatsPerBar: MAIDEN_BEATS_PER_BAR, bar: this.bar, beatInBar: this.beatInBar, beatFloat: +this.beatFloat.toFixed(2),
      bandScheduled: !!this.timer, activeNodes: this.activeNodes.length,
      eventCounts: counts, clashCount: this.clashLog.length, accentCount: this.accentLog.length,
      lastClash: this.clashLog.at(-1) || null, lastAccent: this.accentLog.at(-1) || null,
      lastWaltz: lastWaltz ? { bar: lastWaltz.bar, beatInBar: lastWaltz.beatInBar, chord: lastWaltz.chord, strong: lastWaltz.strong } : null,
      recent: this.eventLog.slice(-8).map(e => ({ kind: e.kind, bar: e.bar, beatInBar: e.beatInBar, winner: e.winner, accentBeat: e.accentBeat })),
    };
  }
}

const MAIDEN_CSS = `
.sbmd-panel{margin-top:12px;padding:11px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(24,10,24,.86),rgba(10,10,22,.92));border:1px solid rgba(245,196,81,.3);}
.sbmd-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;}
.sbmd-title{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:900;color:#ffe6a8;}
.sbmd-title .ic{width:16px;height:16px;}
.sbmd-sub{font-size:10px;color:#a995b8;}
.sbmd-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.sbmd-btn{padding:6px 10px;border-radius:9px;border:1px solid rgba(245,196,81,.36);background:rgba(245,196,81,.09);color:#fff3c4;font-size:10.5px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbmd-btn:hover{border-color:#f5c451;background:rgba(245,196,81,.18);}
.sbmd-btn.on{border-color:#ffe08a;background:rgba(245,196,81,.24);box-shadow:0 0 12px rgba(245,196,81,.24);}
.sbmd-btn.cut{border-color:rgba(255,110,145,.6);background:rgba(255,90,120,.14);color:#ffd3da;}
.sbmd-btn.ghost{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.16);color:#c7b9d6;}
.sbmd-stage{margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(6,8,18,.78);border:1px solid rgba(245,196,81,.16);display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.sbmd-dots{display:flex;gap:5px;align-items:center;}
.sbmd-dot{width:14px;height:8px;border-radius:999px;background:rgba(255,255,255,.12);}
.sbmd-dot.on{background:#f5c451;box-shadow:0 0 10px rgba(245,196,81,.65);}
.sbmd-dot.strong{width:20px;}
.sbmd-status{font-size:10.5px;line-height:1.45;color:#d8c9e6;flex:1;min-width:220px;}
.sbmd-status b{color:#ffe6a8;}
.sbmd-status.cut b{color:#ffb3c1;}
.sbmd-meta{font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#a790b8;}
`;

export class MaidenThemeMode {
  constructor(game) {
    this.game = game;
    this.engine = new MaidenSynthEngine(game?.audio);
    this._lastStatus = "";
    this.engine.onBeat = (bar, beat) => this._onBeat(bar, beat);
    this.engine.onResume = (bar, beat) => { this._lastStatus = `重音落定，三拍子恢复：第 ${bar + 1} 小节 · 第 ${beat + 1} 拍。`; this.rerenderPanel(); };
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_MAIDEN_THEME__ = this;
  }
  _onBeat(bar, beat) {
    const panel = document.getElementById("sbx-maiden-panel");
    if (!panel) return;
    panel.dataset.maidenPhase = this.engine.phase;
    panel.dataset.maidenBar = String(bar);
    panel.dataset.maidenBeat = String(beat);
    const dots = panel.querySelectorAll(".sbmd-dot");
    dots.forEach((d, i) => d.classList.toggle("on", i === beat));
    const status = panel.querySelector("#maiden-status");
    if (status && this.engine.phase === "playing") {
      status.classList.remove("cut");
      status.innerHTML = `三拍子进行中：第 ${bar + 1} 小节 · 第 ${beat + 1} 拍${beat === 0 ? "（强拍低音）" : "（弱拍和弦）"}。`;
    }
    const meta = panel.querySelector(".sbmd-meta");
    if (meta) {
      const d = this.engine.getDiagnostics();
      meta.innerHTML = `相位 <b>${d.phase}</b> · 拼刀 ${d.clashCount} · 重音 ${d.accentCount}`;
    }
  }
  _injectStyles() {
    if (document.getElementById("maiden-theme-style")) return;
    const st = document.createElement("style");
    st.id = "maiden-theme-style";
    st.textContent = MAIDEN_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("parry", () => {
      if (!this.engine.running || this.engine.phase !== "playing") return;
      this.triggerClash({ autoResolve: "player", autoResolveMs: 480, source: "game_parry" });
    });
    g.events.on("hurt", () => {
      if (!this.engine.running || this.engine.phase !== "clash") return;
      this.resolveClash("maiden", { source: "game_hurt" });
    });
  }
  startTheme() {
    const ok = this.engine.start();
    this._lastStatus = ok ? "三拍子弦乐起拍：3/4 拍 · 低音—和弦—和弦。" : "音频尚未解锁，无法起拍。";
    this.rerenderPanel();
    return ok;
  }
  stopTheme() {
    this.engine.stop();
    this._lastStatus = "剑姬主题已停止。";
    this.rerenderPanel();
  }
  triggerClash(opts = {}) {
    const res = this.engine.triggerClash({ source: "panel", ...opts });
    if (res.ok) {
      this._lastStatus = `拼刀！乐队骤停（第 ${res.bar + 1} 小节 · 第 ${res.beatInBar + 1} 拍）——等待胜负重音落下。`;
      this.rerenderPanel();
    }
    return res;
  }
  resolveClash(winner = "player", opts = {}) {
    const res = this.engine.resolveClash(winner, { source: "panel", ...opts });
    if (res.ok) {
      const a = res.accent;
      const dirWord = a.register === "high" ? "高音明亮" : "低音压迫";
      this._lastStatus = `${a.label}：${a.chordName}（${dirWord}）落在第 ${a.bar + 1} 小节强拍，延迟 ${a.delayMs} 毫秒 · ${a.notes.join(" / ")}。`;
      this.rerenderPanel();
    }
    return res;
  }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    const cut = d.phase === "clash";
    const beat = d.beatInBar;
    return `<div class="sbmd-panel" id="sbx-maiden-panel" data-maiden-phase="${d.phase}" data-maiden-bpm="${MAIDEN_THEME_BPM}" data-maiden-beats="3" data-maiden-bar="${d.bar}" data-maiden-beat="${beat}">
      <div class="sbmd-head">
        <div class="sbmd-title">${iconSvg("clash")}<span>剑姬主题 · 三拍子弦乐</span></div>
        <div class="sbmd-sub">3/4 拍 · ${MAIDEN_THEME_BPM} 拍/分 · 拼刀骤停 · 强拍胜负重音</div>
      </div>
      <div class="sbmd-row">
        <button type="button" class="sbmd-btn ${d.running ? "on" : ""}" data-maiden-action="start">起拍三拍子</button>
        <button type="button" class="sbmd-btn ghost" data-maiden-action="stop">■ 停止</button>
        <button type="button" class="sbmd-btn cut" data-maiden-action="clash">拼刀 · 乐队骤停</button>
        <button type="button" class="sbmd-btn" data-maiden-action="win">玩家胜 · D 大调高音</button>
        <button type="button" class="sbmd-btn cut" data-maiden-action="lose">剑姬胜 · D 小调低音</button>
      </div>
      <div class="sbmd-stage">
        <div class="sbmd-dots" title="三拍子：强-弱-弱">
          <span class="sbmd-dot strong ${d.phase === "playing" && beat === 0 ? "on" : ""}"></span>
          <span class="sbmd-dot ${d.phase === "playing" && beat === 1 ? "on" : ""}"></span>
          <span class="sbmd-dot ${d.phase === "playing" && beat === 2 ? "on" : ""}"></span>
        </div>
        <div class="sbmd-status ${cut ? "cut" : ""}" id="maiden-status">${this._lastStatus || (d.phase === "playing" ? `三拍子进行中：第 ${d.bar + 1} 小节 · 第 ${beat + 1} 拍。` : "三拍子弦乐待命：起拍后可随时拼刀，让乐队骤停并在强拍落下胜负重音。")}</div>
        <div class="sbmd-meta">相位 <b>${d.phase}</b> · 拼刀 ${d.clashCount} · 重音 ${d.accentCount}</div>
      </div>
    </div>`;
  }
  bindPanelEvents(host) {
    if (!host) return;
    host.querySelectorAll("[data-maiden-action]").forEach(btn => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.maidenAction;
        if (act === "start") this.startTheme();
        else if (act === "stop") this.stopTheme();
        else if (act === "clash") this.triggerClash();
        else if (act === "win") this.resolveClash("player");
        else if (act === "lose") this.resolveClash("maiden");
        this._refreshHost(host);
      });
    });
  }
  _refreshHost(host) {
    const old = host.querySelector?.("#sbx-maiden-panel");
    if (!old) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = this.renderPanelHtml();
    const panel = wrap.firstElementChild;
    old.replaceWith(panel);
    this.bindPanelEvents({ querySelectorAll: s => panel.querySelectorAll(s), querySelector: s => panel.querySelector(s) });
  }
  rerenderPanel() {
    const host = document.querySelector(".sbx-overlay:not(.sbx-hidden) #sbx-body") || document.getElementById("sbx-body");
    if (!host || !host.querySelector("#sbx-maiden-panel")) return;
    this._refreshHost(host);
  }
  getDiagnostics() { return { ...this.engine.getDiagnostics(), status: this._lastStatus }; }
}
