// V0171 冰海配乐：稀疏钢琴、长混响铺底、低频脉冲，战斗时加冰裂打击乐。
// 冰海（霜寂星海）专属配乐：12 小节慢板，A 小调，78 BPM，钢琴稀疏留白，长混响铺底，低频脉冲贯穿，战斗加入冰裂打击乐。

const midiToHz = m => 440 * (2 ** ((m - 69) / 12));

export const ICE_SEA_BPM = 78;
export const ICE_SEA_BARS = 12;
export const ICE_SEA_BEATS = ICE_SEA_BARS * 4;
export const ICE_SEA_REVERB_SECONDS = 4.2;
export const ICE_SEA_BEAT = 60 / ICE_SEA_BPM; // 0.7692s
export const ICE_SEA_BAR = ICE_SEA_BEAT * 4;  // 3.0769s
export const ICE_SEA_CYCLE = ICE_SEA_BAR * ICE_SEA_BARS; // 36.923s

// 稀疏钢琴：每小节 1~2 个音，长音留白，取自 A 小调五声（与主旋律同调，但更慢更疏）
export const ICE_SEA_PIANO = Object.freeze([
  { bar: 0, beat: 0, midi: 76, beats: 2.6, vel: 0.62 },
  { bar: 0, beat: 2.75, midi: 74, beats: 1.4, vel: 0.34 },
  { bar: 1, beat: 0, midi: 72, beats: 2.8, vel: 0.5 },
  { bar: 2, beat: 0.5, midi: 69, beats: 2.4, vel: 0.46 },
  { bar: 3, beat: 0, midi: 74, beats: 3.0, vel: 0.5 },
  { bar: 3, beat: 3, midi: 76, beats: 1.6, vel: 0.32 },
  { bar: 4, beat: 0, midi: 79, beats: 2.6, vel: 0.55 },
  { bar: 5, beat: 1.5, midi: 76, beats: 2.2, vel: 0.4 },
  { bar: 6, beat: 0, midi: 72, beats: 3.2, vel: 0.48 },
  { bar: 7, beat: 0.75, midi: 74, beats: 2.2, vel: 0.42 },
  { bar: 8, beat: 0, midi: 76, beats: 2.8, vel: 0.52 },
  { bar: 8, beat: 2.5, midi: 81, beats: 1.8, vel: 0.34 },
  { bar: 9, beat: 0, midi: 79, beats: 3.0, vel: 0.5 },
  { bar: 10, beat: 0.5, midi: 76, beats: 2.4, vel: 0.44 },
  { bar: 10, beat: 2.75, midi: 72, beats: 1.6, vel: 0.32 },
  { bar: 11, beat: 0, midi: 69, beats: 3.4, vel: 0.46 },
]);

// 长混响铺底：4 组和弦各延展 3 小节，慢起慢落，主体送进 4.2s 长混响
export const ICE_SEA_PAD = Object.freeze([
  { bar: 0, bars: 3, midis: [57, 60, 64, 69] },
  { bar: 3, bars: 3, midis: [53, 57, 60, 65] },
  { bar: 6, bars: 3, midis: [48, 55, 64, 72] },
  { bar: 9, bars: 3, midis: [52, 56, 59, 64] },
]);

// 低频脉冲：每小节第 1 拍与第 3 拍轻推一次，A1/F1/C2/E1 轮转，始终低于 70Hz
export const ICE_SEA_PULSE = Object.freeze(
  Array.from({ length: ICE_SEA_BARS }, (_, i) => {
    const root = [33, 29, 36, 28][Math.floor(i / 3) % 4];
    return [
      { bar: i, beat: 0, midi: root, beats: 0.9, vel: 0.26 },
      { bar: i, beat: 2, midi: root, beats: 0.7, vel: 0.16 },
    ];
  }).flat()
);

// 战斗时加入的冰裂打击乐：冰裂擦响、冰晶高频点、玻璃军鼓、冰下闷响
export const ICE_SEA_PERCUSSION = Object.freeze([
  { bar: 0, beat: 0, kind: "iceCrack", vel: 0.62 },
  { bar: 0, beat: 0.75, kind: "iceTick", vel: 0.3 },
  { bar: 0, beat: 1.5, kind: "glassSnare", vel: 0.36 },
  { bar: 0, beat: 2.5, kind: "iceCrack", vel: 0.42 },
  { bar: 0, beat: 3, kind: "iceTick", vel: 0.28 },
  { bar: 1, beat: 0, kind: "iceThud", vel: 0.5 },
  { bar: 1, beat: 0.5, kind: "iceTick", vel: 0.24 },
  { bar: 1, beat: 1.75, kind: "iceCrack", vel: 0.5 },
  { bar: 1, beat: 2.5, kind: "glassSnare", vel: 0.34 },
  { bar: 1, beat: 3.25, kind: "iceTick", vel: 0.26 },
]);
function battlePercussionForBars() {
  const base = [...ICE_SEA_PERCUSSION];
  const out = [];
  for (let pair = 0; pair < ICE_SEA_BARS / 2; pair++) {
    for (const p of base) {
      const bar = pair * 2 + p.bar;
      const lift = pair % 2 === 1 && p.kind === "iceCrack" ? 0.05 : 0;
      out.push({ bar, beat: p.beat, kind: p.kind, vel: Math.min(0.9, p.vel + lift) });
    }
  }
  return out;
}
export const ICE_SEA_BATTLE_PERCUSSION = Object.freeze(battlePercussionForBars());

export const ICE_SEA_SCORE = Object.freeze({
  id: "ice_sea", name: "冰海 · 冰下回响", en: "FROST SEA · ECHOES UNDER ICE",
  bpm: ICE_SEA_BPM, bars: ICE_SEA_BARS, beats: ICE_SEA_BEATS,
  beatSeconds: ICE_SEA_BEAT, barSeconds: ICE_SEA_BAR, cycleSeconds: ICE_SEA_CYCLE,
  reverbSeconds: ICE_SEA_REVERB_SECONDS,
  piano: ICE_SEA_PIANO, pad: ICE_SEA_PAD, pulse: ICE_SEA_PULSE,
  percussion: ICE_SEA_BATTLE_PERCUSSION,
  layers: { calm: ["sparsePiano", "longReverbPad", "lowPulse"], battle: ["sparsePiano", "longReverbPad", "lowPulse", "iceCrackPercussion"] },
});

export function getIceSeaArrangement(combat = false) {
  const on = !!combat;
  return {
    id: "ice_sea", name: ICE_SEA_SCORE.name, bpm: ICE_SEA_BPM, bars: ICE_SEA_BARS, combat: on,
    reverbSeconds: ICE_SEA_REVERB_SECONDS,
    percussionLayer: on ? "iceCrackPercussion" : "none",
    counts: {
      piano: ICE_SEA_PIANO.length,
      pad: ICE_SEA_PAD.length,
      pulse: ICE_SEA_PULSE.length,
      percussion: on ? ICE_SEA_BATTLE_PERCUSSION.length : 0,
    },
  };
}
export function buildIceSeaSchedule(combat = false) {
  const events = [];
  for (const p of ICE_SEA_PIANO) events.push({ type: "piano", beat: p.bar * 4 + p.beat, midi: p.midi, freq: midiToHz(p.midi), seconds: p.beats * ICE_SEA_BEAT, vel: p.vel });
  for (const p of ICE_SEA_PAD) events.push({ type: "pad", beat: p.bar * 4, midis: [...p.midis], seconds: p.bars * ICE_SEA_BAR, vel: 0.2 });
  for (const p of ICE_SEA_PULSE) events.push({ type: "pulse", beat: p.bar * 4 + p.beat, midi: p.midi, freq: midiToHz(p.midi), seconds: p.beats * ICE_SEA_BEAT, vel: p.vel });
  if (combat) for (const p of ICE_SEA_BATTLE_PERCUSSION) events.push({ type: "iceCrack", beat: p.bar * 4 + p.beat, variant: p.kind, vel: p.vel });
  return events.sort((a, b) => a.beat - b.beat || ({ pad: 0, pulse: 1, piano: 2, iceCrack: 3 }[a.type] ?? 9) - ({ pad: 0, pulse: 1, piano: 2, iceCrack: 3 }[b.type] ?? 9));
}
export const ICE_SEA_CALM_SCHEDULE = Object.freeze(buildIceSeaSchedule(false));
export const ICE_SEA_BATTLE_SCHEDULE = Object.freeze(buildIceSeaSchedule(true));

export class IceSeaSynthEngine {
  constructor(sound) {
    this.sound = sound;
    this.mode = "explore";
    this.combat = false;
    this.running = false;
    this.timer = null;
    this.score = ICE_SEA_SCORE;
    this.bpm = ICE_SEA_BPM;
    this.reverbSeconds = ICE_SEA_REVERB_SECONDS;
    this.eventLog = [];
    this._active = [];
    this._resources = null;
    this._cycleStart = 0;
    this._nextCycleStart = 0;
    this._evIdx = 0;
    this._nextEventTime = 0;
    this._events = ICE_SEA_CALM_SCHEDULE;
    this._scheduledTo = 0; // 已经排到哪一刻
    this._scheduleCount = 0;
    this._schedule = this._schedule.bind(this);
  }
  setMode(mode) {
    const combat = mode === "battle" || mode === "boss";
    return this.setCombat(combat, mode);
  }
  setCombat(on, mode = null) {
    const next = !!on;
    this.mode = mode || (next ? "battle" : (this.mode === "boss" || this.mode === "battle" ? "explore" : this.mode));
    const changed = this.combat !== next;
    this.combat = next;
    this._rebuildEvents();
    if (next && (changed || this.running)) this._accentCombat();
    return this.combat;
  }
  _rebuildEvents() {
    const next = this.combat ? ICE_SEA_BATTLE_SCHEDULE : ICE_SEA_CALM_SCHEDULE;
    if (next === this._events) return;
    this._events = next;
    if (this.running) this._seek(Math.max(this._scheduledTo, this.sound.ctx.currentTime));
  }
  // 两份谱的音数不一样，换谱时要按时间重新找到该接哪一个音；不然会空一大段，或者把漏掉的音一次挤出来
  _seek(from) {
    const beat = (from - this._nextCycleStart) / ICE_SEA_BEAT, idx = this._events.findIndex(ev => ev.beat >= beat);
    if (idx < 0) this._nextCycleStart += ICE_SEA_CYCLE;
    this._evIdx = Math.max(0, idx);
    this._nextEventTime = this._nextCycleStart + this._events[this._evIdx].beat * ICE_SEA_BEAT;
  }
  _target() {
    return this.sound?.bgmGain || this.sound?.master || null;
  }
  start(mode = null) {
    if (mode) this.setMode(mode);
    const ac = this.sound?.ctx;
    if (!ac) return false;
    if (this.running) return true;
    this._ensureResources(ac);
    this.running = true;
    this._rebuildEvents();
    this.eventLog.length = 0;
    this._cycleStart = ac.currentTime + 0.05;
    this._nextCycleStart = this._cycleStart;
    this._evIdx = 0;
    this._scheduledTo = 0;
    this._nextEventTime = this._cycleStart + (this._events[0]?.beat || 0) * ICE_SEA_BEAT;
    this._schedule();
    this.timer = setInterval(this._schedule, 40);
    return true;
  }
  stop() {
    this.running = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    for (const node of this._active.splice(0)) {
      try { node.stop?.(); } catch {}
      try { node.disconnect?.(); } catch {}
    }
  }
  _ensureResources(ac) {
    if (this._resources && this._resources.ctx === ac) return this._resources;
    const sr = ac.sampleRate || 44100;
    const out = ac.createGain();
    out.gain.value = 1;
    const target = this._target();
    if (target) out.connect(target);
    const reverb = ac.createConvolver();
    const len = Math.max(1, Math.round(ICE_SEA_REVERB_SECONDS * sr));
    const impulse = ac.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 1.05) * Math.min(1, t * 10);
        const n = (Math.random() * 2 - 1);
        lp = lp * 0.72 + n * 0.28;
        d[i] = lp * env * (t < 0.012 ? t / 0.012 : 1);
      }
    }
    reverb.buffer = impulse;
    const wet = ac.createGain(); wet.gain.value = 0.72;
    const dry = ac.createGain(); dry.gain.value = 1.0;
    reverb.connect(wet); wet.connect(out);
    dry.connect(out);
    const pianoBus = ac.createGain(); pianoBus.gain.value = 1;
    const pianoFilter = ac.createBiquadFilter(); pianoFilter.type = "lowpass"; pianoFilter.frequency.value = 3600; pianoFilter.Q.value = 0.4;
    pianoBus.connect(pianoFilter); pianoFilter.connect(dry);
    const pianoWet = ac.createGain(); pianoWet.gain.value = 0.56;
    pianoFilter.connect(pianoWet); pianoWet.connect(reverb);
    const padBus = ac.createGain(); padBus.gain.value = 1;
    const padFilter = ac.createBiquadFilter(); padFilter.type = "lowpass"; padFilter.frequency.value = 900; padFilter.Q.value = 0.26;
    padBus.connect(padFilter); padFilter.connect(dry);
    const padWet = ac.createGain(); padWet.gain.value = 0.92;
    padFilter.connect(padWet); padWet.connect(reverb);
    const pulseBus = ac.createGain(); pulseBus.gain.value = 1;
    const pulseFilter = ac.createBiquadFilter(); pulseFilter.type = "lowpass"; pulseFilter.frequency.value = 130; pulseFilter.Q.value = 0.5;
    pulseBus.connect(pulseFilter); pulseFilter.connect(dry);
    const crackBus = ac.createGain(); crackBus.gain.value = 1;
    const crackFilter = ac.createBiquadFilter(); crackFilter.type = "highpass"; crackFilter.frequency.value = 720; crackFilter.Q.value = 0.4;
    crackBus.connect(crackFilter); crackFilter.connect(dry);
    const crackWet = ac.createGain(); crackWet.gain.value = 0.34;
    crackFilter.connect(crackWet); crackWet.connect(reverb);
    const noise = ac.createBuffer(1, Math.round(sr * 2), sr);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this._resources = { ctx: ac, out, reverb, wet, dry, pianoBus, padBus, pulseBus, crackBus, noise, reverbBufferSeconds: impulse.duration };
    return this._resources;
  }
  _log(kind, extra = {}) {
    this.eventLog.push({ kind, at: this.sound?.ctx?.currentTime ?? 0, combat: this.combat, ...extra });
    if (this.eventLog.length > 160) this.eventLog.splice(0, this.eventLog.length - 160);
  }
  _track(node) {
    this._active.push(node);
    if (this._active.length > 64) this._active.splice(0, this._active.length - 64);
    return node;
  }
  _accentCombat() {
    const ac = this.sound?.ctx;
    if (!ac || ac.state !== "running" || !this.running) return;
    const r = this._ensureResources(ac);
    const t = ac.currentTime + 0.03;
    this._playIceCrack(t, { variant: "iceCrack", vel: 0.5 }, r);
    this._playIceCrack(t + 0.12, { variant: "iceTick", vel: 0.26 }, r);
    this._playIceCrack(t + 0.2, { variant: "iceThud", vel: 0.42 }, r);
  }
  _schedule() {
    const ac = this.sound?.ctx;
    if (!this.running || !ac || ac.state !== "running") return;
    const r = this._ensureResources(ac);
    const lookahead = this._scheduledTo = ac.currentTime + 0.4;
    let guard = 0;
    while (guard++ < 64) {
      if (this._nextEventTime > lookahead) break;
      const ev = this._events[this._evIdx];
      if (!ev) {
        this._nextCycleStart += ICE_SEA_CYCLE;
        this._evIdx = 0;
        this._nextEventTime = this._nextCycleStart + (this._events[0]?.beat || 0) * ICE_SEA_BEAT;
        continue;
      }
      const when = Math.max(ac.currentTime + 0.005, this._nextEventTime);
      if (ev.type !== "iceCrack" || this.combat) this._playEvent(when, ev, r);
      this._evIdx++;
      if (this._evIdx >= this._events.length) {
        this._nextCycleStart += ICE_SEA_CYCLE;
        this._evIdx = 0;
        this._nextEventTime = this._nextCycleStart + (this._events[0]?.beat || 0) * ICE_SEA_BEAT;
      } else {
        this._nextEventTime = this._nextCycleStart + (this._events[this._evIdx]?.beat || 0) * ICE_SEA_BEAT;
      }
    }
    this._scheduleCount++;
  }
  _playEvent(t, ev, r) {
    if (ev.type === "piano") return this._playPiano(t, ev, r);
    if (ev.type === "pad") return this._playPad(t, ev, r);
    if (ev.type === "pulse") return this._playPulse(t, ev, r);
    if (ev.type === "iceCrack") return this._playIceCrack(t, ev, r);
  }
  _playPiano(t, ev, r) {
    const ac = r.ctx;
    const hz = ev.freq;
    const dur = Math.max(0.9, ev.seconds);
    const osc = ac.createOscillator(); osc.type = "sine"; osc.frequency.setValueAtTime(hz, t);
    const osc2 = ac.createOscillator(); osc2.type = "triangle"; osc2.frequency.setValueAtTime(hz * 2.003, t);
    const osc3 = ac.createOscillator(); osc3.type = "sine"; osc3.frequency.setValueAtTime(hz * 3.008, t);
    const g = ac.createGain();
    const peak = 0.22 * ev.vel;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.012);
    g.gain.setValueAtTime(peak * 0.72, t + 0.16);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.8);
    const g2 = ac.createGain(); g2.gain.value = 0.24;
    const g3 = ac.createGain(); g3.gain.value = 0.1;
    osc.connect(g); osc2.connect(g2); g2.connect(g); osc3.connect(g3); g3.connect(g);
    g.connect(r.pianoBus);
    osc.start(t); osc2.start(t); osc3.start(t);
    const stopAt = t + dur + 0.95;
    osc.stop(stopAt); osc2.stop(stopAt); osc3.stop(stopAt);
    this._track(osc); this._track(osc2); this._track(osc3);
    this._log("piano", { freq: Math.round(hz * 10) / 10, vel: ev.vel, seconds: Math.round(dur * 10) / 10 });
  }
  _playPad(t, ev, r) {
    const ac = r.ctx;
    const dur = Math.max(1, ev.seconds);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.055, t + Math.min(1.6, dur * 0.28));
    g.gain.setValueAtTime(0.05, t + dur * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 1.5);
    g.connect(r.padBus);
    for (const m of ev.midis) {
      for (const [mult, type, gainVal] of [[1, "sine", 0.5], [1.006, "triangle", 0.34], [2, "sine", 0.14]]) {
        const o = ac.createOscillator();
        o.type = type; o.frequency.setValueAtTime(midiToHz(m) * mult, t);
        const og = ac.createGain(); og.gain.value = gainVal;
        o.connect(og); og.connect(g);
        o.start(t); o.stop(t + dur + 1.7);
        this._track(o);
      }
    }
    this._log("pad", { chord: ev.midis, seconds: Math.round(dur * 10) / 10, reverbSeconds: this.reverbSeconds });
  }
  _playPulse(t, ev, r) {
    const ac = r.ctx;
    const dur = Math.max(0.35, ev.seconds);
    const osc = ac.createOscillator(); osc.type = "sine"; osc.frequency.setValueAtTime(ev.freq, t);
    const sub = ac.createOscillator(); sub.type = "triangle"; sub.frequency.setValueAtTime(ev.freq * 1.5, t);
    const g = ac.createGain();
    const peak = (this.combat ? 0.34 : 0.22) * ev.vel * 1.8;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.035);
    g.gain.setValueAtTime(peak * 0.6, t + Math.min(0.3, dur * 0.6));
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.35);
    osc.connect(g);
    const sg = ac.createGain(); sg.gain.value = 0.2; sub.connect(sg); sg.connect(g);
    g.connect(r.pulseBus);
    osc.start(t); sub.start(t); osc.stop(t + dur + 0.45); sub.stop(t + dur + 0.45);
    this._track(osc); this._track(sub);
    this._log("pulse", { freq: Math.round(ev.freq * 10) / 10, vel: ev.vel, combat: this.combat });
  }
  _playIceCrack(t, ev, r) {
    const ac = r.ctx;
    const variant = ev.variant || "iceCrack";
    const v = ev.vel || 0.4;
    if (variant === "iceThud") {
      const o = ac.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.18);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.34 * v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.26);
      o.connect(g); g.connect(r.crackBus); o.start(t); o.stop(t + 0.3); this._track(o);
    }
    const noiseDur = variant === "glassSnare" ? 0.2 : variant === "iceTick" ? 0.045 : 0.14;
    const src = ac.createBufferSource(); src.buffer = r.noise;
    const bp = ac.createBiquadFilter();
    bp.type = variant === "glassSnare" ? "bandpass" : "highpass";
    bp.frequency.value = variant === "glassSnare" ? 2400 : variant === "iceTick" ? 5200 : 2100;
    bp.Q.value = variant === "glassSnare" ? 1.1 : 0.7;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime((variant === "iceTick" ? 0.18 : 0.26) * (0.6 + v), t + 0.004);
    ng.gain.exponentialRampToValueAtTime(0.0004, t + noiseDur);
    src.connect(bp); bp.connect(ng); ng.connect(r.crackBus);
    src.start(t); src.stop(t + noiseDur + 0.03);
    this._track(src);
    // 冰晶玻璃泛音
    const pingFreq = variant === "iceTick" ? 3100 : variant === "glassSnare" ? 1180 : variant === "iceThud" ? 620 : 2450;
    const p = ac.createOscillator(); p.type = "triangle"; p.frequency.setValueAtTime(pingFreq, t);
    p.frequency.exponentialRampToValueAtTime(pingFreq * (variant === "iceTick" ? 1.06 : 0.94), t + 0.08);
    const pg = ac.createGain();
    pg.gain.setValueAtTime(0.0001, t);
    pg.gain.linearRampToValueAtTime((variant === "iceTick" ? 0.1 : 0.075) * (0.6 + v), t + 0.003);
    pg.gain.exponentialRampToValueAtTime(0.0004, t + (variant === "glassSnare" ? 0.14 : 0.1));
    p.connect(pg); pg.connect(r.crackBus); p.start(t); p.stop(t + 0.16); this._track(p);
    this._log("iceCrack", { variant, vel: v });
  }
  getDiagnostics() {
    const kinds = {};
    for (const e of this.eventLog) kinds[e.kind] = (kinds[e.kind] || 0) + 1;
    return {
      running: this.running, mode: this.mode, combat: this.combat, bpm: this.bpm,
      reverbSeconds: this._resources?.reverbBufferSeconds || this.reverbSeconds,
      kinds, eventCount: this.eventLog.length, scheduleCount: this._scheduleCount,
      layer: this.combat ? "iceCrackPercussion" : "sparsePiano+longReverbPad+lowPulse",
      lastEvents: this.eventLog.slice(-8).map(e => ({ ...e })),
    };
  }
}
