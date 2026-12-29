// V0071 主题旋律引擎：源自 docs/concept/theme.js 的《裂渊》原创 12 小节 A 小调五声主旋律，全作唯一主旋律。
// 标题（title）、探索（explore）、战斗（battle）、首领（boss）四套编曲实时循环演奏同一条主旋律，并提供精确拍点时钟与离线/片头渲染接口。
import { musicTrim } from "./levels.js";

const midiToHz = m => 440 * (2 ** ((m - 69) / 12));

// Canonical 12-bar A-minor pentatonic melody from docs/concept/theme.js
const BPM_BASE = 132;
const S_BASE = 60 / BPM_BASE / 4;
const BAR_BASE = S_BASE * 16;
const BARS = 12;

const CALL  = [[0, 76, 3], [3, 76, 3], [6, 74, 2], [8, 76, 4], [12, 81, 4]];
const REPLY = [[0, 79, 3], [3, 76, 3], [6, 74, 2], [8, 72, 2], [10, 74, 6]];
const LEAP  = [[0, 76, 3], [3, 76, 3], [6, 74, 2], [8, 76, 4], [12, 84, 4]];
const HANG  = [[0, 83, 3], [3, 81, 3], [6, 80, 2], [8, 76, 2]];
const TURN  = [[0, 83, 3], [3, 81, 3], [6, 80, 2], [8, 83, 8]];
const HIGH  = [[0, 88, 3], [3, 86, 3], [6, 84, 2], [8, 81, 4], [12, 84, 4]];
const FALL  = [[0, 81, 3], [3, 79, 3], [6, 76, 2], [8, 79, 2], [10, 81, 6]];
const PEAK  = [[0, 88, 3], [3, 88, 3], [6, 91, 2], [8, 88, 4], [12, 84, 4]];
const HOME  = [[0, 83, 3], [3, 84, 3], [6, 80, 2], [8, 81, 8]];

export const LEAD_BARS = [CALL, REPLY, LEAP, HANG, CALL, REPLY, LEAP, TURN, HIGH, FALL, PEAK, HOME];
export const THEME_CHORDS = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [52, 56, 59]];
export const THEME_ROOTS = [33, 29, 36, 28]; // A1, F1, C2, E1
export const KICK_STEPS = [0, 6, 10]; // 3-3-2 syncopated kick

const NOTES_FLAT = [];
LEAD_BARS.forEach((bar, b) => bar.forEach(([s, m, l]) => NOTES_FLAT.push({ bar: b, step: s, t: b * BAR_BASE + s * S_BASE, m, lenSteps: l, l: l * S_BASE, b })));

const KICKS_FLAT = [];
for (let b = 4; b < 11; b++) for (const s of b % 2 ? [0, 6, 10, 14] : KICK_STEPS) KICKS_FLAT.push(b * BAR_BASE + s * S_BASE);
for (const s of [0, 3, 6]) KICKS_FLAT.push(11 * BAR_BASE + s * S_BASE);

export const THEME_SCORE = {
  id: "starblade_abyss_theme",
  name: "星刃裂渊 · 原创主旋律",
  key: "A minor pentatonic",
  BPM: BPM_BASE,
  S: S_BASE,
  BAR: BAR_BASE,
  BARS,
  LENGTH: BARS * BAR_BASE + 1.6,
  DROP: 4 * BAR_BASE,
  CUT: 3 * BAR_BASE + 10 * S_BASE,
  BLADE: 3 * BAR_BASE + 14 * S_BASE,
  lead: LEAD_BARS,
  chords: THEME_CHORDS,
  roots: THEME_ROOTS,
  notes: NOTES_FLAT,
  kicks: KICKS_FLAT,
  midiToHz,
};

// Four canonical arrangements of the exact same 12-bar melody
export const ARRANGEMENTS = {
  title: {
    id: "title",
    label: "标题 · 暮雨回响",
    bpm: 112,
    leadVoice: "reed",
    leadOctave: 0,
    leadVol: 0.22,
    pluck: true,
    pluckDense: false,
    choir: true,
    choirVol: 0.032,
    bass: true,
    bassVol: 0.08,
    drums: false,
    hats: false,
    taiko: true,
    taikoVol: 0.14,
    bladeAccent: false,
  },
  explore: {
    id: "explore",
    label: "探索 · 霓虹独行（旋律 + 铺底）",
    bpm: 118,
    leadVoice: "reed",
    leadOctave: 0,
    leadVol: 0.21,
    // V0075：探索只剩主旋律与铺底和声，不加拨弦/低音/鼓
    pluck: false,
    pluckDense: false,
    choir: true,
    choirVol: 0.036,
    bass: false,
    bassVol: 0,
    drums: false,
    hats: false,
    taiko: false,
    taikoVol: 0,
    bladeAccent: false,
  },
  battle: {
    id: "battle",
    label: "战斗 · 刃光切分",
    bpm: 132,
    leadVoice: "bow",
    leadOctave: 0,
    leadVol: 0.24,
    pluck: true,
    pluckDense: true,
    choir: true,
    choirVol: 0.024,
    bass: true,
    bassVol: 0.18,
    drums: true,
    hats: true,
    taiko: true,
    taikoVol: 0.28,
    bladeAccent: false,
  },
  boss: {
    id: "boss",
    label: "首领 · 裂渊终鸣",
    bpm: 142,
    leadVoice: "bow_octave",
    leadOctave: 0,
    leadVol: 0.28,
    pluck: true,
    pluckDense: true,
    choir: true,
    choirVol: 0.052,
    bass: true,
    bassVol: 0.24,
    drums: true,
    hats: true,
    taiko: true,
    taikoVol: 0.42,
    bladeAccent: true,
  },
};

// V0076 五个区五种编曲：同一句主旋律（THEME_SCORE.lead 不变），换不同主奏音色：
// 雨港=箫，集市=弹拨，熔炉=重鼓，水厂=钟，中枢=合唱。探索仍遵守 V0075：主奏+铺底，遇敌后由自适应层加鼓/低音。
export const CITY_ZONE_ARRANGEMENTS = {
  harbor: {
    id: "harbor", zone: "harbor", instrument: "箫", label: "雨港 · 夜雨吹箫", bpm: 92,
    leadVoice: "xiao", leadOctave: 0, leadVol: 0.23,
    pluck: false, pluckDense: false, choir: true, choirVol: 0.022, bass: false, bassVol: 0,
    drums: false, hats: false, taiko: false, taikoVol: 0, bladeAccent: false,
  },
  market: {
    id: "market", zone: "market", instrument: "弹拨", label: "集市 · 雨棚弹拨", bpm: 106,
    leadVoice: "pluck", leadOctave: 0, leadVol: 0.26,
    pluck: false, pluckDense: false, choir: true, choirVol: 0.018, bass: false, bassVol: 0,
    drums: false, hats: false, taiko: false, taikoVol: 0, bladeAccent: false,
  },
  forge: {
    id: "forge", zone: "forge", instrument: "重鼓", label: "熔炉 · 锻火重鼓", bpm: 114,
    leadVoice: "drum", leadOctave: 0, leadVol: 0.26,
    pluck: false, pluckDense: false, choir: true, choirVol: 0.016, bass: false, bassVol: 0,
    drums: false, hats: false, taiko: false, taikoVol: 0, bladeAccent: false,
  },
  ice: {
    id: "ice", zone: "ice", instrument: "钟", label: "水厂 · 冰钟回响", bpm: 100,
    leadVoice: "bell", leadOctave: 0, leadVol: 0.21,
    pluck: false, pluckDense: false, choir: true, choirVol: 0.02, bass: false, bassVol: 0,
    drums: false, hats: false, taiko: false, taikoVol: 0, bladeAccent: false,
  },
  core: {
    id: "core", zone: "core", instrument: "合唱", label: "中枢 · 裂渊圣咏", bpm: 122,
    leadVoice: "choir", leadOctave: 0, leadVol: 0.23,
    pluck: false, pluckDense: false, choir: true, choirVol: 0.032, bass: false, bassVol: 0,
    drums: false, hats: false, taiko: false, taikoVol: 0, bladeAccent: false,
  },
};

// Exact full 23-second opening theme renderer ported from docs/concept/theme.js (used by V0072 opening & V0080 self-test!)
export function renderThemeOpening(ac, out, t0 = ac.currentTime + 0.05) {
  const { S, BAR, CUT, BLADE, notes, kicks, chords, roots } = THEME_SCORE;
  const sr = ac.sampleRate, hz = midiToHz, at = (b, s = 0) => t0 + b * BAR + s * S;
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (type, f, q, to) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; };
  const buffer = (sec, fn, ch = 1) => {
    const b = ac.createBuffer(ch, Math.max(1, Math.round(sec * sr)), sr);
    for (let c = 0; c < ch; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = fn(i / sr, i, d, c); }
    return b;
  };
  const shot = (buf, t, v, to, rate = 1) => {
    const s = ac.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    s.connect(gain(v, to)); s.start(t); return s;
  };

  const clip = ac.createWaveShaper();
  clip.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.35) / Math.tanh(1.35));
  clip.connect(out);
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 3.5; comp.attack.value = 0.006; comp.release.value = 0.18; comp.connect(clip);
  const gate = gain(1, comp);
  gate.gain.setValueAtTime(1, t0 + CUT);
  gate.gain.linearRampToValueAtTime(0.012, t0 + CUT + 0.03);
  gate.gain.setValueAtTime(0.012, t0 + BLADE - 0.006);
  gate.gain.linearRampToValueAtTime(1, t0 + BLADE);
  const master = gain(0.66, gate), duck = gain(1, master);
  const verb = ac.createConvolver();
  verb.buffer = buffer(2.2, t => (Math.random() * 2 - 1) * Math.exp(-t * 2.4) * Math.min(1, t * 90), 2);
  const wet = gain(0.5, verb); verb.connect(gain(0.85, duck));
  const echo = ac.createDelay(1), back = gain(0.3);
  echo.delayTime.value = S * 3;
  const dark = filter("lowpass", 2600, 0.5);
  echo.connect(dark); dark.connect(back); back.connect(echo); dark.connect(gain(0.32, duck));
  for (const k of kicks) {
    duck.gain.setValueAtTime(1, t0 + k);
    duck.gain.linearRampToValueAtTime(0.5, t0 + k + 0.012);
    duck.gain.linearRampToValueAtTime(1, t0 + k + 0.2);
  }
  const noise = buffer(2, () => Math.random() * 2 - 1);

  const voice = (list, kind, level) => {
    const o = ac.createOscillator(), env = gain(0);
    const tone = filter("lowpass", kind === "bow" ? 3600 : 5200, 0.6, env);
    const vib = ac.createOscillator(), depth = gain(0);
    vib.frequency.value = kind === "bow" ? 5.9 : 5.2; vib.connect(depth); depth.connect(o.detune);
    const im = kind === "bow" ? [0, 1, 0.72, 0.62, 0.36, 0.3, 0.16, 0.13, 0.08, 0.06] : [0, 1, 0.34, 0.2, 0.07, 0.035];
    o.setPeriodicWave(ac.createPeriodicWave(new Float32Array(im.length), Float32Array.from(im)));
    if (kind === "bow") {
      const a = filter("peaking", 1150, 1.4, tone), b = filter("peaking", 2700, 2, a);
      a.gain.value = 6; b.gain.value = 5; o.connect(b);
    } else o.connect(tone);
    env.connect(gain(level, duck)); env.connect(gain(level * 0.9, wet)); env.connect(gain(level * 0.5, echo));
    const breath = ac.createBufferSource(), bp = filter("bandpass", 1200, 1.1), bg = gain(0);
    breath.buffer = noise; breath.loop = true; breath.connect(bp); bp.connect(bg);
    bg.connect(gain(kind === "bow" ? 0.05 : 0.16, duck));
    const t1 = t0 + list[0].t; o.frequency.setValueAtTime(hz(list[0].m - 2), t1);
    list.forEach((n, i) => {
      const t = t0 + n.t, prev = list[i - 1], same = prev && prev.m === n.m;
      if (same) { o.frequency.setTargetAtTime(hz(n.m + 2), t - 0.03, 0.006); o.frequency.setTargetAtTime(hz(n.m), t + 0.025, 0.012); }
      else o.frequency.setTargetAtTime(hz(n.m), t, prev && Math.abs(prev.m - n.m) > 4 ? 0.03 : 0.016);
      env.gain.cancelScheduledValues(t);
      env.gain.setTargetAtTime(same ? 0.35 : 0.72, t - 0.02, 0.008);
      env.gain.setTargetAtTime(1, t + 0.012, 0.028);
      env.gain.setTargetAtTime(0.74, t + 0.12, 0.16);
      const next = list[i + 1];
      if (!next || next.t - n.t - n.l > 0.02) env.gain.setTargetAtTime(0, t + n.l - 0.03, 0.05);
      depth.gain.setTargetAtTime(0, t, 0.01);
      if (n.l > S * 3.5) depth.gain.setTargetAtTime(kind === "bow" ? 34 : 24, t + 0.16, 0.12);
      bp.frequency.setValueAtTime(hz(n.m) * 1.6, t);
      bg.gain.setTargetAtTime(1, t - 0.02, 0.01); bg.gain.setTargetAtTime(0.28, t + 0.06, 0.07);
    });
    const end = t0 + list.at(-1).t + list.at(-1).l + 0.5;
    bg.gain.setTargetAtTime(0, end - 0.5, 0.05);
    for (const n of [o, vib, breath]) { n.start(Math.max(ac.currentTime, t1 - 0.02)); n.stop(end); }
  };
  voice(notes.filter(n => n.b < 4), "reed", 0.3);
  voice(notes.filter(n => n.b >= 4), "bow", 0.42);
  voice(notes.filter(n => n.b >= 4), "reed", 0.26);

  const strings = {};
  const pluck = (t, m, v) => {
    const n = Math.round(sr / hz(m));
    strings[m] ||= buffer(1.4, (x, i, d) => i < n ? (Math.random() * 2 - 1) * 0.9 : 0.4985 * (d[i - n] + d[i - n + (i > n ? -1 : 0)]));
    const g = gain(v, duck), s = ac.createBufferSource(); s.buffer = strings[m]; s.connect(g); g.connect(gain(0.6, wet)); s.start(t);
  };
  for (let b = 0; b < 4; b++) {
    const c = chords[b];
    [[11], [13]].forEach(([s], i) => b < 3 && pluck(at(b, s), c[i + 1] + 12, 0.13));
    pluck(at(b, 0), c[0], 0.2); pluck(at(b, 0) + 0.03, c[1], 0.14);
  }
  for (let b = 4; b < 11; b++) {
    const c = chords[b % 4], a = [c[0], c[1], c[2], c[1] + 12, c[2], c[0] + 12, c[2], c[1] + 12];
    for (let s = 0; s < 16; s++) if (s % 4 !== 0) pluck(at(b, s), a[s % 8] + 12, s % 2 ? 0.055 : 0.085);
  }

  const choir = (b, len, c, v) => {
    const g = gain(0), t = at(b), e = t + len;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.5, len * 0.3));
    g.gain.setValueAtTime(v, e - 0.12); g.gain.linearRampToValueAtTime(0, e + 0.1);
    g.connect(duck); g.connect(gain(1.1, wet));
    const f = [[620, 5, 1], [1060, 7, 0.62], [2650, 9, 0.3]].map(([fr, q, a]) => { const n = filter("bandpass", fr, q); n.connect(gain(a, g)); return n; });
    for (const m of c) for (const [cents, p] of [[-11, -0.5], [2, 0], [10, 0.5]]) {
      const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz(m); o.detune.value = cents;
      const pan = ac.createStereoPanner(); pan.pan.value = p; o.connect(pan); f.forEach(n => pan.connect(n)); o.start(t); o.stop(e + 0.15);
    }
  };
  choir(1, BAR, [53, 60], 0.012); choir(2, BAR, [55, 60, 64], 0.026); choir(3, 10 * S, [52, 59, 64, 68], 0.06);
  for (let b = 4; b < 11; b++) choir(b, BAR, [...chords[b % 4], chords[b % 4][0] + 12, chords[b % 4][2] + 12], 0.036);
  choir(11, 6 * S, [52, 56, 59, 64, 68], 0.06); choir(11.5, 8 * S, [57, 60, 64, 69], 0.075);

  const sub = (t, m, len, v, slide) => {
    const o = ac.createOscillator(), g = gain(0), d = ac.createWaveShaper();
    d.curve = Float32Array.from({ length: 513 }, (_, i) => Math.tanh((i / 256 - 1) * 2.6));
    o.frequency.setValueAtTime(hz(m) * 2.1, t); o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.05);
    if (slide) o.frequency.exponentialRampToValueAtTime(hz(slide), t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.setTargetAtTime(0, t + len * 0.72, len * 0.14);
    o.connect(d); d.connect(g); g.connect(master); o.start(t); o.stop(t + len + 0.2);
  };
  for (let b = 0; b < 3; b++) sub(at(b), roots[b] + 12, BAR * 0.95, 0.018); sub(at(3), roots[3] + 12, 10 * S, 0.03);
  for (let b = 4; b < 11; b++) {
    const r = roots[b % 4], n = roots[(b + 1) % 4];
    sub(at(b, 0), r, S * 5.6, 0.17); sub(at(b, 6), r, S * 3.7, 0.15); sub(at(b, 10), r, S * 5.6, 0.17, b % 2 ? n : 0);
  }
  for (const s of [0, 3, 6]) sub(at(11, s), roots[3], S * 2.4, 0.2); sub(at(11, 8), roots[0], S * 8, 0.2);

  const kick = buffer(0.42, t => Math.sin(6.2832 * (46 * t + 5.4 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * 9) + (Math.random() * 2 - 1) * Math.exp(-t * 420) * 0.5);
  const snare = buffer(0.34, t => (Math.random() * 2 - 1) * Math.exp(-t * 17) * 0.8 + Math.sin(6.2832 * 188 * t) * Math.exp(-t * 26) * 0.7);
  const drum = buffer(1.3, t => Math.sin(6.2832 * (56 * t + 2.4 * (1 - Math.exp(-t * 16)))) * Math.exp(-t * 3.4) + (Math.random() * 2 - 1) * Math.exp(-t * 46) * 0.34);
  for (const k of kicks) shot(kick, t0 + k, 0.46, master);
  for (let b = 4; b < 11; b++) {
    const s = shot(snare, at(b, 8), 0.36, master); s.connect(gain(0.2, wet));
    if (b % 2) for (const q of [13, 14, 15]) shot(snare, at(b, q), 0.07 + (q - 12) * 0.035, master, 1.15);
  }
  const hat = filter("highpass", 7800, 0.7, gain(1, master));
  const tick = buffer(0.05, t => (Math.random() * 2 - 1) * Math.exp(-t * 90));
  for (let b = 4; b < 11; b++) for (let s = 0; s < 16; s++) {
    shot(tick, at(b, s), s % 4 === 2 ? 0.17 : s % 2 ? 0.06 : 0.1, hat);
    if (b % 4 === 3 && s > 11) shot(tick, at(b, s + 0.5), 0.08, hat);
  }
  for (const [b, s, v] of [[0, 0, 0.1], [1, 0, 0.09], [2, 0, 0.12], [2, 12, 0.1], [3, 0, 0.16], [3, 6, 0.14], [4, 0, 0.5], [6, 0, 0.36], [8, 0, 0.58], [10, 0, 0.4], [11, 0, 0.5], [11, 3, 0.5], [11, 6, 0.55], [11, 8, 0.7]]) {
    const d = shot(drum, at(b, s), v, master); d.connect(gain(v * 0.5, wet));
  }
  const rise = ac.createBufferSource(), rf = filter("bandpass", 400, 1.4), rg = gain(0, duck);
  rise.buffer = noise; rise.loop = true; rise.connect(rf); rf.connect(rg);
  rf.frequency.setValueAtTime(400, at(2, 8)); rf.frequency.exponentialRampToValueAtTime(6500, at(3, 10));
  rg.gain.setValueAtTime(0, at(2, 8)); rg.gain.linearRampToValueAtTime(0.2, at(3, 9.6)); rg.gain.linearRampToValueAtTime(0, at(3, 10));
  rise.start(at(2, 8)); rise.stop(at(3, 10.2));
  const blade = (t, v) => {
    [[1180, 1], [1790, 0.7], [2670, 0.52], [3920, 0.36], [5310, 0.22]].forEach(([f, a], i) => {
      const o = ac.createOscillator(), g = gain(0);
      o.frequency.setValueAtTime(f * 1.01, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.3);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0004, t + 1.5 - i * 0.2);
      o.connect(g); g.connect(master); g.connect(gain(0.8, wet)); o.start(t); o.stop(t + 1.6);
    });
    shot(buffer(0.16, x => (Math.random() * 2 - 1) * Math.exp(-x * 44)), t, v * 1.1, filter("highpass", 3000, 0.7, master));
  };
  blade(at(3, 14), 0.2); blade(at(8), 0.07); blade(at(11, 8), 0.1);
  return { gate, master, stop() { try { gate.gain.setValueAtTime(0, ac.currentTime); } catch {} } };
}

// Live continuous 12-bar looping Theme Engine shared across Title / Explore / Battle / Boss!
export class ThemeSynthEngine {
  constructor(soundEngine) {
    this.sound = soundEngine;
    this.mode = "title";
    this.playMode = "title";
    this.zone = null;
    this.playZone = null;
    this.running = false;
    this.timer = null;
    this.step = 0; // 0..191 (12 bars * 16 sixteenth-notes)
    this.nextStepTime = 0;
    this.lastBeatTime = 0;
    this._waves = null;
    this._drums = null;
    this._plucks = new Map();
    this._noteMap = new Map();
    for (const n of NOTES_FLAT) this._noteMap.set(n.bar * 16 + n.step, n);
  }

  _resolveArrangement(mode, zone) {
    if (zone && CITY_ZONE_ARRANGEMENTS[zone] && mode !== "boss" && mode !== "title") return CITY_ZONE_ARRANGEMENTS[zone];
    return ARRANGEMENTS[mode] || ARRANGEMENTS.battle;
  }
  get arrangement() {
    return this._resolveArrangement(this.mode, this.zone);
  }
  get playArrangement() {
    return this._resolveArrangement(this.playMode, this.playZone) || ARRANGEMENTS[this.playMode] || ARRANGEMENTS.battle;
  }
  setZone(zone) { this.zone = zone && CITY_ZONE_ARRANGEMENTS[zone] ? zone : null; }

  get bpm() {
    return this.arrangement.bpm;
  }
  get playBpm() { return this.playArrangement.bpm; }

  get stepDur() {
    return 60 / this.playBpm / 4;
  }

  // V0075 模式切换落在小节线上：mode 仍即时反映请求状态，真正演奏的编曲每小节第一步才切换
  syncBarMode(step = this.step, time = null) {
    if (step % 16 !== 0) return false;
    if (this.playMode === this.mode && (this.playZone || null) === (this.zone || null)) return false;
    this.playMode = this.mode;
    this.playZone = this.zone || null;
    if (time != null && this.sound?.layers) this.sound.layers.rebase(time, this.playArrangement.bpm || 132);
    this.sound?.setMusicTrim?.(musicTrim(this.playMode, this.playZone), time);
    return true;
  }

  setMode(mode) {
    if (!ARRANGEMENTS[mode]) return;
    this.mode = mode;
  }

  start(mode = null) {
    if (mode) this.setMode(mode);
    const ac = this.sound.ctx;
    if (!ac) return;
    if (this.running) return;
    this._ensureResources(ac);
    this.running = true;
    this.step = 0;
    this.playMode = this.mode;
    this.playZone = this.zone || null;
    this.sound.setMusicTrim?.(musicTrim(this.playMode, this.playZone));
    this.nextStepTime = ac.currentTime + 0.04;
    this.lastBeatTime = this.nextStepTime;
    this.timer = setInterval(() => this._schedule(), 25);
  }

  stop() {
    if (this.running) this.sound?.setMusicTrim?.(0); // 录音曲有自己的音量，写在 index.json
    this.running = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  // Exact beat grid helper (also forms foundation for V0074 beat-aligned finishers & V0075 bar-aligned transitions)
  getBeatInfo() {
    const ac = this.sound.ctx;
    const now = ac ? ac.currentTime : 0;
    const beatDur = 60 / this.bpm;
    const bar = Math.floor(this.step / 16);
    const stepInBar = this.step % 16;
    const stepsToNextBeat = (4 - (stepInBar % 4)) % 4 || 4;
    const nextBeatTime = this.nextStepTime + (stepsToNextBeat - 1) * this.stepDur;
    return { mode: this.mode, bpm: this.bpm, bar, stepInBar, beatDur, now, nextBeatTime };
  }

  _ensureResources(ac) {
    if (this._waves && this._waves.ctx === ac) return;
    const mkWave = im => ac.createPeriodicWave(new Float32Array(im.length), Float32Array.from(im));
    this._waves = {
      ctx: ac,
      reed: mkWave([0, 1, 0.34, 0.2, 0.07, 0.035]),
      bow: mkWave([0, 1, 0.72, 0.62, 0.36, 0.3, 0.16, 0.13, 0.08, 0.06]),
    };
    const sr = ac.sampleRate;
    const mkBuf = (sec, fn) => {
      const b = ac.createBuffer(1, Math.max(1, Math.round(sec * sr)), sr);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = fn(i / sr, i, d);
      return b;
    };
    const noiseLong = mkBuf(0.8, t => Math.random() * 2 - 1);
    this._noise = noiseLong;
    this._drums = {
      kick: mkBuf(0.36, t => Math.sin(6.2832 * (46 * t + 5.4 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * 9.5) + (Math.random() * 2 - 1) * Math.exp(-t * 420) * 0.45),
      snare: mkBuf(0.28, t => (Math.random() * 2 - 1) * Math.exp(-t * 17) * 0.75 + Math.sin(6.2832 * 188 * t) * Math.exp(-t * 26) * 0.65),
      hat: mkBuf(0.045, t => (Math.random() * 2 - 1) * Math.exp(-t * 95)),
      taiko: mkBuf(0.85, t => Math.sin(6.2832 * (56 * t + 2.4 * (1 - Math.exp(-t * 16)))) * Math.exp(-t * 4.2) + (Math.random() * 2 - 1) * Math.exp(-t * 46) * 0.28),
    };
    this._plucks.clear();
  }

  // ring 是主奏用的长余音；伴奏的短拨弦保持原样
  _pluckBuf(ac, midi, ring = false) {
    const key = ring ? `ring${midi}` : midi, keep = ring ? 0.4996 : 0.498;
    if (this._plucks.has(key)) return this._plucks.get(key);
    const sr = ac.sampleRate, n = Math.max(2, Math.round(sr / midiToHz(midi)));
    const len = Math.round(sr * (ring ? 2.2 : 1));
    const b = ac.createBuffer(1, len, sr), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = i < n ? (Math.random() * 2 - 1) * 0.85 : keep * (d[i - n] + d[i - n + (i > n ? -1 : 0)]);
    }
    this._plucks.set(key, b);
    return b;
  }

  _schedule() {
    const ac = this.sound.ctx;
    if (!this.running || !ac || ac.state !== "running") return;
    if (this.nextStepTime < ac.currentTime - 0.18) {
      this.nextStepTime = ac.currentTime + 0.02;
    }
    let guard = 0;
    while (this.nextStepTime < ac.currentTime + 0.14 && guard++ < 8) {
      if (this.step % 16 === 0) this.syncBarMode(this.step, this.nextStepTime);
      const dur = 60 / this.playBpm / 4;
      this._triggerStep(this.step, this.nextStepTime, dur);
      if (this.step % 4 === 0) this.lastBeatTime = this.nextStepTime;
      this.nextStepTime += dur;
      this.step = (this.step + 1) % (BARS * 16);
    }
  }

  _shot(ac, buf, t, vol, out, hpHz = 0) {
    const s = ac.createBufferSource();
    s.buffer = buf;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    if (hpHz > 0) {
      const f = ac.createBiquadFilter(); f.type = "highpass"; f.frequency.value = hpHz;
      s.connect(f); f.connect(g);
    } else {
      s.connect(g);
    }
    g.connect(out);
    s.start(t);
  }

  _triggerStep(globalStep, t, dur) {
    const ac = this.sound.ctx;
    const out = this.sound.bgmGain;
    if (!ac || !out) return;
    this._ensureResources(ac);
    if (globalStep % 16 === 0) this.syncBarMode(globalStep, t);

    const arr = this.playArrangement;
    const mode = this.playMode;
    const layers = this.sound.layers?.applied || { drums: mode !== "explore", bass: false, lowHp: false };
    const percussionOn = mode === "title" || layers.drums;
    const bar = Math.floor(globalStep / 16);
    const step = globalStep % 16;
    const chord = THEME_CHORDS[bar % 4];
    const root = THEME_ROOTS[bar % 4];

    // 1. Canonical A-minor pentatonic Lead Melody (same exact notes across ALL 4 modes!)
    const note = this._noteMap.get(globalStep);
    if (note) {
      const nDur = Math.max(dur * 1.4, note.lenSteps * dur);
      const isBow = arr.leadVoice === "bow" || arr.leadVoice === "bow_octave";
      const playVoice = (midi, vol, wave) => {
        const osc = ac.createOscillator(), flt = ac.createBiquadFilter(), g = ac.createGain();
        osc.setPeriodicWave(wave);
        const targetHz = midiToHz(midi);
        osc.frequency.setValueAtTime(targetHz * 0.985, t);
        osc.frequency.exponentialRampToValueAtTime(targetHz, t + 0.025);
        flt.type = "lowpass";
        flt.frequency.setValueAtTime(isBow ? 3600 : 4400, t);
        flt.Q.value = 0.7;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.018);
        g.gain.setValueAtTime(vol * 0.78, t + Math.min(0.11, nDur * 0.5));
        g.gain.exponentialRampToValueAtTime(0.0006, t + nDur + 0.08);
        osc.connect(flt); flt.connect(g); g.connect(out);
        osc.start(t); osc.stop(t + nDur + 0.12);
      };
      const midi = note.m + arr.leadOctave * 12, hz = midiToHz(midi);
      if (arr.leadVoice === "xiao") {
        // 雨港：箫——气声 + 三角波 + 轻颤音，长音圆润
        const osc = ac.createOscillator(), osc2 = ac.createOscillator(), g = ac.createGain(), flt = ac.createBiquadFilter(), lfoG = ac.createGain();
        const len = Math.max(nDur, 0.5);
        osc.type = "triangle"; osc.frequency.value = hz; osc2.type = "sine"; osc2.frequency.value = hz * 2.005;
        const vibr = ac.createOscillator(); vibr.frequency.value = 4.8; lfoG.gain.value = hz * 0.006; vibr.connect(lfoG); lfoG.connect(osc.frequency); vibr.start(t); vibr.stop(t + len + 0.2);
        flt.type = "lowpass"; flt.frequency.setValueAtTime(2600, t);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(arr.leadVol, t + 0.075);
        g.gain.setValueAtTime(arr.leadVol * 0.82, t + len * 0.55); g.gain.exponentialRampToValueAtTime(0.0005, t + len + 0.18);
        osc.connect(flt); osc2.connect(flt); flt.connect(g); g.connect(out); osc.start(t); osc.stop(t + len + 0.2); osc2.start(t); osc2.stop(t + len + 0.2);
        if (this._noise) {
          const n = ac.createBufferSource(), bp = ac.createBiquadFilter(), ng = ac.createGain();
          n.buffer = this._noise; bp.type = "bandpass"; bp.frequency.value = hz * 2.4; bp.Q.value = 1.4;
          ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(arr.leadVol * 0.25, t + 0.06); ng.gain.exponentialRampToValueAtTime(0.0004, t + len);
          n.connect(bp); bp.connect(ng); ng.connect(out); n.start(t); n.stop(t + len + 0.05);
        }
      } else if (arr.leadVoice === "pluck") {
        // 集市：弹拨——Karplus-Strong 主奏旋律 + 高八度泛音
        this._shot(ac, this._pluckBuf(ac, midi, true), t, arr.leadVol * 2.4, out);
        if (nDur > dur * 3) this._shot(ac, this._pluckBuf(ac, midi + 12, true), t + 0.02, arr.leadVol * 0.8, out);
      } else if (arr.leadVoice === "drum") {
        // 熔炉：重鼓——有音高的皮膜鼓敲出主旋律，低音下潜与鼓皮噪声
        const len = Math.max(0.34, Math.min(nDur, 0.75)), f0 = midiToHz(midi - 12);
        const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), ng = ac.createGain();
        o.type = "sine"; o.frequency.setValueAtTime(f0 * 1.32, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.09);
        o2.type = "triangle"; o2.frequency.setValueAtTime(f0 * 1.5, t);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(arr.leadVol * 1.35, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0006, t + len);
        o.connect(g); o2.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.04); o2.start(t); o2.stop(t + len + 0.04);
        if (this._noise) {
          const n = ac.createBufferSource(), lp = ac.createBiquadFilter(); n.buffer = this._noise;
          lp.type = "lowpass"; lp.frequency.value = 420; ng.gain.setValueAtTime(arr.leadVol * 0.5, t); ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.18);
          n.connect(lp); lp.connect(ng); ng.connect(out); n.start(t); n.stop(t + 0.25);
        }
        if (this._drums?.taiko) this._shot(ac, this._drums.taiko, t, arr.leadVol * 0.55, out);
      } else if (arr.leadVoice === "bell") {
        // 水厂：钟——FM 金属钟声 + 泛音，清冷悠长
        const len = Math.max(1.1, nDur + 0.5), f0 = midiToHz(midi + 12);
        const carrier = ac.createOscillator(), mod = ac.createOscillator(), modG = ac.createGain(), g = ac.createGain();
        carrier.type = "sine"; carrier.frequency.value = f0;
        mod.type = "sine"; mod.frequency.value = f0 * 3.01; modG.gain.setValueAtTime(f0 * 1.6, t); modG.gain.exponentialRampToValueAtTime(f0 * 0.08, t + 0.6);
        mod.connect(modG); modG.connect(carrier.frequency);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(arr.leadVol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
        carrier.connect(g); g.connect(out); carrier.start(t); carrier.stop(t + len + 0.05); mod.start(t); mod.stop(t + len + 0.05);
        const p2 = ac.createOscillator(), g2 = ac.createGain(); p2.type = "sine"; p2.frequency.value = f0 * 2.76;
        g2.gain.setValueAtTime(arr.leadVol * 0.28, t); g2.gain.exponentialRampToValueAtTime(0.0004, t + len * 0.6);
        p2.connect(g2); g2.connect(out); p2.start(t); p2.stop(t + len);
      } else if (arr.leadVoice === "choir") {
        // 中枢：合唱——多声部锯齿波过双共振峰 + 弱颤音
        const len = Math.max(nDur, 0.55), g = ac.createGain(), bp1 = ac.createBiquadFilter(), bp2 = ac.createBiquadFilter();
        bp1.type = "bandpass"; bp1.frequency.value = 760; bp1.Q.value = 2.4; bp2.type = "bandpass"; bp2.frequency.value = 1180; bp2.Q.value = 3.1;
        bp1.connect(g); bp2.connect(g); g.connect(out);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(arr.leadVol * 1.6, t + 0.09); g.gain.setValueAtTime(arr.leadVol * 1.3, t + len * 0.7); g.gain.exponentialRampToValueAtTime(0.0005, t + len + 0.2);
        for (const [det, formant] of [[0.995, bp1], [1.006, bp2], [0.5, bp1]]) {
          const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz * det; o.connect(formant); o.start(t); o.stop(t + len + 0.25);
        }
      } else {
        playVoice(midi, arr.leadVol, isBow ? this._waves.bow : this._waves.reed);
        if (arr.leadVoice === "bow_octave") playVoice(note.m - 12, arr.leadVol * 0.45, this._waves.reed);
      }
    }

    // 2. Karplus-Strong Guzheng Pluck accompaniment (sparse in title/explore, shimmering 16ths in battle/boss)
    if (arr.pluck) {
      if (!arr.pluckDense) {
        if (step === 0) {
          this._shot(ac, this._pluckBuf(ac, chord[0]), t, 0.19, out);
          this._shot(ac, this._pluckBuf(ac, chord[1]), t + 0.03, 0.13, out);
        } else if (step === 11 || step === 13) {
          const ci = step === 11 ? 1 : 2;
          this._shot(ac, this._pluckBuf(ac, chord[ci] + 12), t, 0.11, out);
        }
      } else if (step % 4 !== 0) {
        const arp = [chord[0], chord[1], chord[2], chord[1] + 12, chord[2], chord[0] + 12, chord[2], chord[1] + 12];
        this._shot(ac, this._pluckBuf(ac, arp[step % 8] + 12), t, step % 2 ? 0.055 : 0.085, out);
      }
    }

    // 3. Formant Choir Pad on bar downbeats (title warmth, battle lift, boss grandeur)
    if (arr.choir && step === 0) {
      const padDur = dur * 15.8;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(arr.choirVol, t + 0.35);
      g.gain.setValueAtTime(arr.choirVol, t + padDur - 0.2);
      g.gain.linearRampToValueAtTime(0.0001, t + padDur + 0.1);
      const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 920; bp.Q.value = 2.6;
      bp.connect(g); g.connect(out);
      for (const m of chord) {
        const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.value = midiToHz(m);
        o.connect(bp); o.start(t); o.stop(t + padDur + 0.15);
      }
    }

    // 4. Sub-Bass progression (A1 -> F1 -> C2 -> E1) + V0075 连杀低音层
    if (arr.bass) {
      const bassGain = layers.bass ? 1.35 : 1;
      if (!arr.drums && step === 0) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = "sine"; o.frequency.setValueAtTime(midiToHz(root + 12), t);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(arr.bassVol * bassGain, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0008, t + dur * 15);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + dur * 15.5);
      } else if (arr.drums && (step === 0 || step === 6 || step === 10)) {
        const len = step === 6 ? dur * 3.6 : dur * 5.4;
        const o = ac.createOscillator(), flt = ac.createBiquadFilter(), g = ac.createGain();
        o.type = "sawtooth"; o.frequency.setValueAtTime(midiToHz(root), t);
        flt.type = "lowpass"; flt.frequency.setValueAtTime(mode === "boss" ? 560 : 380, t);
        flt.frequency.exponentialRampToValueAtTime(110, t + len);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(arr.bassVol * bassGain, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0008, t + len);
        o.connect(flt); flt.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.04);
      }
    }
    // 连杀时额外叠一层更低更重的推进低音（每小节 4 拍）
    if (layers.bass && mode !== "title" && [0, 4, 8, 12].includes(step)) {
      const o = ac.createOscillator(), flt = ac.createBiquadFilter(), g = ac.createGain();
      o.type = "sawtooth"; o.frequency.setValueAtTime(midiToHz(root - 12), t);
      flt.type = "lowpass"; flt.frequency.setValueAtTime(190, t);
      const len = dur * 3.0;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0006, t + len);
      o.connect(flt); flt.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.03);
    }

    // 5. Taiko Downbeat Pulse & 3-3-2 Syncopated Combat Percussion（遇敌才加鼓）
    if (arr.taiko && percussionOn && (step === 0 && (arr.drums || bar % 2 === 0))) {
      this._shot(ac, this._drums.taiko, t, arr.taikoVol, out);
    }
    if ((arr.drums || (arr.zone && layers.drums)) && percussionOn) {
      const kickPattern = (mode === "boss" || bar % 2 === 1) ? [0, 6, 10, 14] : KICK_STEPS;
      if (kickPattern.includes(step)) this._shot(ac, this._drums.kick, t, mode === "boss" ? 0.44 : 0.38, out);
      if (step === 8) this._shot(ac, this._drums.snare, t, 0.30, out);
      if (bar % 2 === 1 && step >= 13) this._shot(ac, this._drums.snare, t, 0.07 + (step - 12) * 0.03, out);
      if (arr.hats && !layers.lowHp) this._shot(ac, this._drums.hat, t, step % 4 === 2 ? 0.13 : step % 2 ? 0.045 : 0.08, out, 7400);
    }

    // 6. Boss-mode signature metallic blade shimmer on Bar 1 & Bar 9
    if (arr.bladeAccent && step === 0 && (bar === 0 || bar === 8)) {
      for (const [f, a] of [[1180, 0.055], [1790, 0.038], [2670, 0.024]]) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.setValueAtTime(f * 1.01, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.25);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(a, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0004, t + 0.9);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.95);
      }
    }
  }
}
