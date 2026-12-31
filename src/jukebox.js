import { soundRandom } from "./rng.js";
import { unifiedSave } from "./unified-save.js";
// 4-Track Procedural Combat Music Jukebox (Web Audio API) + Live Frequency Visualizer + 'N' Hotkey Switch
// Integrates cleanly with SoundEngine's bgmGain & bgmFilter (so slow-mo low-pass & mute work seamlessly!)

const JUKE_SAVE_KEY = "starblade_jukebox_v1";

export const TRACKS = [
  {
    id: "synthwave",
    name: "原声配乐",
    en: "ORIGINAL SCORE",
    bpm: 124,
    color: "#38f2ff",
    desc: "跟着地图和战斗换曲：标题、城里、城外、首领、最后一战各有各的。",
  },
  {
    id: "phonk",
    name: "赛博鬼步电音",
    en: "CYBER PHONK",
    bpm: 136,
    color: "#c084fc",
    desc: "招牌 808 牛铃暗黑旋律 + 重型低音滑音 + 高速滚奏踩镲，刀刀带感！",
  },
  {
    id: "metal",
    name: "机甲工业重金属",
    en: "MECHA INDUSTRIAL",
    bpm: 148,
    color: "#ff3b6b",
    desc: "狂暴失真锯齿波强力和弦连复段 + 双踩战鼓 + 撕裂高频琶音，首领战绝配！",
  },
  {
    id: "trance",
    name: "星海霓虹脉冲",
    en: "NEON PSY-TRANCE",
    bpm: 128,
    color: "#f5c451",
    desc: "滚动 16 分星际贝斯 + 晶莹星光琶音与宽广合成器铺底，畅快连斩节奏！",
  },
  {
    id: "ice_sea",
    name: "冰海 · 冰下回响",
    en: "FROST SEA · ECHOES UNDER ICE",
    bpm: 78,
    color: "#a5f3ff",
    desc: "稀疏钢琴、4.2 秒长混响铺底与低频脉冲；进入战斗后叠加冰裂打击乐。",
  },
  // V0280 工业风曲目四首（铁与火专辑）
  {
    id: "anvil_march",
    name: "铁砧行军",
    en: "ANVIL MARCH · INDUSTRIAL",
    bpm: 110,
    color: "#ff9f1c",
    desc: "重型液压踏步与锻铁砧击反拍，搭配低音大号铜管齐奏，宛如百吨冲压线全速推进。",
  },
  {
    id: "slag_techno",
    name: "熔渣电音",
    en: "SLAG TECHNO · INDUSTRIAL",
    bpm: 134,
    color: "#ff5a36",
    desc: "冷峻柏林工业铁克诺四四底鼓 + 酸性锯齿低音线 + 金属铁片打击乐，熔炉连斩绝配。",
  },
  {
    id: "piston_break",
    name: "活塞碎拍",
    en: "PISTON BREAKBEAT · INDUSTRIAL",
    bpm: 144,
    color: "#ffd166",
    desc: "高速错位液压碎拍鼓组 + 链锯失真合成低音与高压电弧切音，节奏凌厉狂暴。",
  },
  {
    id: "molten_requiem",
    name: "地心挽歌",
    en: "MOLTEN REQUIEM · INDUSTRIAL",
    bpm: 122,
    color: "#f43f5e",
    desc: "哥特铸铁管风琴和弦撞击慢速重锤砧击，高音钢钟琶音贯穿熔岩王座的悲壮终章。",
  },
];

export class MusicJukebox {
  constructor(game) {
    this.game = game;
    this.trackId = this._load();
    this.timer = null;
    this.step = 0;
    this.nextTime = 0;
    this.analyser = null;
    this.freqData = null;
    this._hookAudio();
  }

  _load() {
    try {
      const id = unifiedSave.readSection("jukebox");
      return TRACKS.some(t => t.id === id) ? id : "synthwave";
    } catch {
      return "synthwave";
    }
  }

  _save() {
    const res = unifiedSave.writeSection("jukebox", this.trackId, { source: "jukebox" });
    if (!res.ok) { try { localStorage.setItem(JUKE_SAVE_KEY, this.trackId); } catch {} }
  }

  getTrack() {
    return TRACKS.find(t => t.id === this.trackId) || TRACKS[0];
  }

  _ensureAnalyser() {
    const a = this.game.audio;
    if (!a || !a.ctx || !a.master) return null;
    if (!this.analyser) {
      this.analyser = a.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      try { a.master.connect(this.analyser); } catch {}
    }
    return this.analyser;
  }

  getSpectrum() {
    const an = this._ensureAnalyser();
    if (!an || !this.freqData) return null;
    an.getByteFrequencyData(this.freqData);
    return this.freqData;
  }

  _hookAudio() {
    const a = this.game.audio;
    if (!a || a.__jukeboxHooked) return;
    a.__jukeboxHooked = true;
    this.origStartBgm = a.startBgm.bind(a);
    this.origStopBgm = a.stopBgm.bind(a);

    a.startBgm = (...args) => {
      if (args[0]) a.setMusicMode?.(args[0]);
      if (this.trackId === "synthwave") {
        this._stopCustom();
        a.stopIceSea?.();
        // 冒险里的「原版」是这张图的录音，不是标题那套合成器；录音载不到才用合成器
        const { world } = this.game;
        if (world?.map && args[0] !== "title" && !world.score.missing) return world.score.token ? undefined : void world.score.enter(world.map.id, world.zone);
        return this.origStartBgm(...args);
      }
      if (this.trackId === "ice_sea") {
        this._stopCustom();
        this.origStopBgm();
        a.startIceSea?.(args[0] || a.musicMode || "explore");
        this._ensureAnalyser();
        return;
      }
      this._stopCustom();
      this.origStopBgm();
      a.stopIceSea?.();
      this._startCustom();
    };
    a.stopBgm = () => {
      this._stopCustom();
      a.stopIceSea?.();
      return this.origStopBgm();
    };
  }

  setTrack(id, notify = true) {
    const found = TRACKS.find(t => t.id === id);
    if (!found) return;
    const prevId = this.trackId;
    this.trackId = found.id;
    this._save();
    const a = this.game.audio;
    a.unlock();
    if (prevId === "ice_sea" && found.id !== "ice_sea") a.stopIceSea?.();
    if (this.game.mode === "playing" || this.timer || a.bgmRunning) {
      a.startBgm();
    }
    if (notify) {
      this.game.ui?.showToast?.(`战斗配乐切换：${found.name}`, `${found.en} · ${found.bpm} 拍/分`, found.color);
    }
  }

  nextTrack() {
    const idx = TRACKS.findIndex(t => t.id === this.trackId);
    const next = TRACKS[(idx + 1) % TRACKS.length];
    this.setTrack(next.id, true);
    return next;
  }

  _stopCustom() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  _startCustom() {
    const a = this.game.audio;
    if (!a.ctx) return;
    if (this.trackId === "ice_sea") return;
    this._stopCustom();
    this._ensureAnalyser();
    this.step = 0;
    this.nextTime = a.ctx.currentTime + 0.05;
    this.timer = setInterval(() => this._schedule(), 25);
  }

  _schedule() {
    const a = this.game.audio;
    if (!a.ctx || a.ctx.state !== "running") return;
    if (a.muted) { this.nextTime = a.ctx.currentTime + 0.04; return; }
    const track = this.getTrack();
    if (track.id === "ice_sea") return;
    const bpm = track.bpm + (a.bossMode ? 10 : 0);
    const stepDur = 60 / bpm / 4; // 16th note
    if (this.nextTime < a.ctx.currentTime - 0.18) this.nextTime = a.ctx.currentTime + 0.02;
    let guard = 0;
    while (this.nextTime < a.ctx.currentTime + 0.14 && guard++ < 8) {
      this._playStep(this.step, this.nextTime, stepDur, track.id);
      this.nextTime += stepDur;
      this.step = (this.step + 1) % 64;
    }
  }

  _osc(freq, t, dur, type, vol, endFreq = null, detune = 0) {
    const a = this.game.audio;
    const ctx = a.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    if (detune) o.detune.value = detune;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g);
    g.connect(a.bgmGain);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  _noiseHat(t, dur, vol, hpFreq = 7500) {
    const a = this.game.audio;
    const ctx = a.ctx;
    const len = Math.max(64, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (soundRandom() * 2 - 1) * Math.pow(1 - i / len, 1.8);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = hpFreq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(hp); hp.connect(g); g.connect(a.bgmGain);
    src.start(t);
  }

  _playStep(step, t, d, style) {
    const s16 = step % 16;
    const bar = Math.floor(step / 16);

    if (style === "phonk") {
      // Punchy 808 Kick + Snare + Trap Hi-Hat Rolls + Iconic Phonk Cowbell Lead!
      if ([0, 3, 6, 10].includes(s16)) this._osc(130, t, 0.22, "sine", 0.55, 36);
      if (s16 === 4 || s16 === 12) {
        this._noiseHat(t, 0.14, 0.28, 1800);
        this._osc(195, t, 0.09, "triangle", 0.24, 95);
      }
      if (s16 % 2 === 0 || s16 === 13 || s16 === 15) this._noiseHat(t, 0.045, s16 % 4 === 2 ? 0.14 : 0.08, 9200);
      // 808 Sub Bass
      const bassRoots = [49, 49, 43.65, 46.25];
      if (s16 === 0 || s16 === 6 || s16 === 10) this._osc(bassRoots[bar], t, d * 3.5, "sawtooth", 0.22, bassRoots[bar] * 0.98);
      // Iconic Phonk Metallic Cowbell Melody (540Hz/800Hz dual-square)
      const cowNotes = [587.3, 0, 587.3, 698.5, 0, 523.3, 587.3, 0, 880, 0, 784, 698.5, 587.3, 0, 523.3, 440];
      const f = cowNotes[s16];
      if (f) {
        const shift = bar === 2 ? 0.89 : bar === 3 ? 0.94 : 1;
        this._osc(f * shift, t, 0.12, "square", 0.11);
        this._osc(f * shift * 1.48, t, 0.08, "square", 0.06);
      }
      return;
    }

    if (style === "metal") {
      // Industrial Double-Kick + Snare + Palm-Muted Chug Power Chords + Shred Arp!
      if (s16 % 2 === 0 && (s16 < 6 || s16 === 8 || s16 === 10 || s16 === 14)) this._osc(145, t, 0.13, "sine", 0.5, 38);
      if (s16 === 4 || s16 === 12) {
        this._noiseHat(t, 0.16, 0.34, 1400);
        this._osc(220, t, 0.11, "triangle", 0.26, 85);
      }
      if (s16 % 2 === 0) this._noiseHat(t, 0.055, 0.1, 7800);
      // Chugging industrial power chord fifths
      const riff = [73.4, 73.4, 0, 73.4, 87.3, 0, 82.4, 73.4, 73.4, 0, 98.0, 0, 87.3, 82.4, 73.4, 65.4];
      const rf = riff[s16] * (bar === 3 ? 1.122 : 1);
      if (rf) {
        this._osc(rf, t, d * 0.9, "sawtooth", 0.22);
        this._osc(rf * 1.498, t, d * 0.9, "sawtooth", 0.15, null, 8);
      }
      if (bar >= 2 && s16 % 2 === 0) {
        const shred = [587.3, 698.5, 880, 698.5, 1046.5, 880, 784, 659.3];
        this._osc(shred[(s16 / 2) % shred.length], t, d * 1.2, "sawtooth", 0.085);
      }
      return;
    }

    // V0280 INDUSTRIAL TRACK 1: ANVIL MARCH (110 BPM)
    if (style === "anvil_march") {
      if ([0, 4, 8, 10, 14].includes(s16)) this._osc(122, t, 0.2, "sine", 0.56, 36);
      if (s16 === 4 || s16 === 12) {
        // Forged iron anvil clang (inharmonic dual square/triangle)
        this._osc(520, t, 0.24, "square", 0.16);
        this._osc(842, t, 0.2, "triangle", 0.14);
        this._noiseHat(t, 0.12, 0.26, 2200);
      }
      if (s16 % 2 === 1) this._noiseHat(t, 0.05, 0.09, 5200);
      const brass = [73.42, 0, 0, 0, 77.78, 0, 73.42, 0, 65.41, 0, 73.42, 0, 58.27, 0, 65.41, 0];
      const bf = brass[s16] * (bar === 3 ? 1.06 : 1);
      if (bf) {
        this._osc(bf, t, d * 2.8, "sawtooth", 0.24);
        this._osc(bf * 0.5, t, d * 2.8, "triangle", 0.2);
      }
      return;
    }

    // V0280 INDUSTRIAL TRACK 2: SLAG TECHNO (134 BPM)
    if (style === "slag_techno") {
      if (s16 % 4 === 0) this._osc(140, t, 0.16, "sine", 0.58, 38);
      if (s16 % 4 === 2) this._noiseHat(t, 0.07, 0.16, 6800);
      if (s16 === 4 || s16 === 12) this._noiseHat(t, 0.13, 0.28, 1600);
      if (s16 === 3 || s16 === 11 || s16 === 15) this._osc(920, t, 0.06, "square", 0.09, 640);
      const acid = [82.41, 82.41, 98.0, 82.41, 110.0, 82.41, 116.54, 98.0, 82.41, 0, 123.47, 110.0, 98.0, 82.41, 73.42, 82.41];
      const af = acid[s16] * (bar % 2 === 1 ? 1.122 : 1);
      if (af) {
        this._osc(af, t, d * 0.85, "sawtooth", 0.21, af * 1.15);
        this._osc(af * 2, t, d * 0.55, "square", 0.08, af * 1.6);
      }
      return;
    }

    // V0280 INDUSTRIAL TRACK 3: PISTON BREAKBEAT (144 BPM)
    if (style === "piston_break") {
      if ([0, 6, 10].includes(s16)) this._osc(152, t, 0.15, "sine", 0.54, 40);
      if (s16 === 4 || s16 === 12 || s16 === 15) {
        this._noiseHat(t, 0.14, 0.32, 1900);
        this._osc(240, t, 0.09, "triangle", 0.22, 92);
      }
      if (s16 % 2 === 0 || s16 === 13) this._noiseHat(t, 0.04, 0.11, 8800);
      // Reese bass growl
      const reeseRoots = [55.0, 55.0, 49.0, 61.74];
      if (s16 === 0 || s16 === 8) {
        this._osc(reeseRoots[bar], t, d * 6.5, "sawtooth", 0.2, null, -12);
        this._osc(reeseRoots[bar], t, d * 6.5, "sawtooth", 0.2, null, +12);
      }
      if ([2, 7, 11, 14].includes(s16)) {
        const stabs = [440, 523.25, 587.33, 659.25];
        this._osc(stabs[(s16 + bar) % 4], t, d * 0.9, "square", 0.11);
      }
      return;
    }

    // V0280 INDUSTRIAL TRACK 4: MOLTEN REQUIEM (122 BPM)
    if (style === "molten_requiem") {
      if (s16 === 0 || s16 === 8) this._osc(110, t, 0.26, "sine", 0.52, 34);
      if (s16 === 4 || s16 === 12) {
        this._osc(440, t, 0.28, "triangle", 0.16);
        this._osc(698.5, t, 0.22, "square", 0.1);
        this._noiseHat(t, 0.15, 0.22, 2400);
      }
      // Cathedral iron organ chord progression (Dm -> Bb -> Gm -> A)
      const chords = [[146.83, 174.61, 220.0], [116.54, 146.83, 174.61], [98.0, 116.54, 146.83], [110.0, 138.59, 164.81]];
      if (s16 === 0 || s16 === 8) {
        for (const f of chords[bar % 4]) {
          this._osc(f, t, d * 7.2, "square", 0.085);
          this._osc(f * 2, t, d * 6.5, "sine", 0.06);
        }
      }
      // Steel bell gothic arpeggio
      if (s16 % 2 === 0) {
        const ch = chords[bar % 4];
        const bf = ch[(s16 / 2) % ch.length] * 4;
        this._osc(bf, t, d * 1.5, "triangle", 0.09);
      }
      return;
    }

    // NEON PSY-TRANCE (128 BPM)
    if (s16 % 4 === 0) this._osc(135, t, 0.17, "sine", 0.52, 42);
    if (s16 % 4 === 2) this._noiseHat(t, 0.075, 0.14, 8400);
    if (s16 === 4 || s16 === 12) this._noiseHat(t, 0.12, 0.2, 2400);
    // Rolling off-beat 16th Psy-Bass (K-B-B-B pattern)
    const tranceRoots = [65.41, 58.27, 51.91, 58.27];
    if (s16 % 4 !== 0) {
      this._osc(tranceRoots[bar], t, d * 0.82, "sawtooth", 0.22);
    }
    // Uplifting shimmering arpeggio
    const arp = [261.6, 329.6, 392.0, 523.3, 659.3, 523.3, 392.0, 329.6];
    const mult = bar === 1 ? 0.891 : bar === 2 ? 0.794 : bar === 3 ? 0.891 : 1;
    this._osc(arp[s16 % 8] * mult, t, d * 1.35, "triangle", 0.11);
    if (s16 === 0) {
      this._osc(tranceRoots[bar] * 4, t, d * 14, "sine", 0.09);
      this._osc(tranceRoots[bar] * 6, t, d * 14, "triangle", 0.055, null, 7);
    }
  }
}
