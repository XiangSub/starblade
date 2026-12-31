// 电影级无缝循环 BGM 控制器（未开门登录曲 + 主线落幕曲 + 推门共鸣过门桥）
// 严格执行 docs/BGM_PLAN.md 规范：
// 1. Intro（只播一次）+ 2 拍等功率混响尾音回绕（cos/sin weave）实现无限无缝循环；
// 2. 切歌一律采用 64 点等功率（cos/sin）淡入淡出曲线，消除线性交叉淡化的中段 -3 dB 音量凹陷；
// 3. 点击「开始 / 进入裂渊城」离开登录页时播放清澈星光过门桥，柔滑衔接游戏世界。

const ROOT = "assets/music/";

export const CINEMATIC_TRACKS = Object.freeze({
  title: Object.freeze({
    id: "title",
    file: "title-threshold.m4a",
    bpm: 68,
    start: 2.15,
    end: 62.1153,
    gain: 1.48,
    overlapBeats: 2,
    loop: true,
    fadeIn: 1.2,
  }),
  ending: Object.freeze({
    id: "ending",
    file: "ending-curtain-call.m4a",
    bpm: 74,
    start: 35.0332, // 前半段是给对白垫底的慢钢琴，只放一遍；之后从高潮前的小节线循环，不会突然又轻下去
    lift: Object.freeze({ times: 3.2, until: 27, ease: 8 }), // 开头比后面轻 15 分贝，对白时几乎听不见：先抬起来，再慢慢放平
    end: 60.9779,
    gain: 1.68,
    overlapBeats: 2,
    loop: true,
    fadeIn: 1.6,
  }),
});

// 2 拍等功率混响尾音回绕：将 loopStart 之前的一段平滑编织到 loopEnd 结尾，跳回起点零咔哒、零能量凹陷
export function weaveSeamlessLoop(buffer, { start = 0, end = 0, bpm = 72, overlapBeats = 2 } = {}) {
  if (!buffer || !start || !end || end <= start) return buffer;
  const sr = buffer.sampleRate || 48000;
  const beatSec = 60 / Math.max(40, Number(bpm) || 72);
  const maxSamples = Math.min(
    Math.floor(start * sr),
    Math.floor((end - start) * 0.25 * sr),
    Math.round(beatSec * Math.max(1, overlapBeats) * sr)
  );
  if (maxSamples < 64) return buffer;
  const a = Math.round(start * sr) - maxSamples;
  const b = Math.round(end * sr) - maxSamples;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < maxSamples && b + i < d.length; i++) {
      const k = (i / maxSamples) * (Math.PI * 0.5);
      d[b + i] = d[b + i] * Math.cos(k) + d[a + i] * Math.sin(k);
    }
  }
  return buffer;
}

// 64 点等功率（cos/sin）淡入淡出曲线，避免交叉淡化中段变小声
export function scheduleEqualPowerFade(param, from, to, startAt, dur, steps = 64) {
  if (!param) return;
  const d = Math.max(0.02, Number(dur) || 0.4);
  try {
    // 上一条渐变还没走完就停在当时的音量上，不然两条曲线叠在一起浏览器会报错，音量直接跳
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(startAt);
    else if (param.cancelScheduledValues) param.cancelScheduledValues(startAt);
    if (typeof param.setValueCurveAtTime === "function") {
      const curve = new Float32Array(steps);
      const rising = to >= from;
      for (let i = 0; i < steps; i++) {
        const u = i / (steps - 1);
        const w = rising ? Math.sin(u * Math.PI * 0.5) : 1 - Math.cos(u * Math.PI * 0.5);
        curve[i] = from + (to - from) * w;
      }
      param.setValueCurveAtTime(curve, startAt, d);
      return;
    }
    if (param.setValueAtTime) param.setValueAtTime(from, startAt);
    if (param.linearRampToValueAtTime) param.linearRampToValueAtTime(to, startAt + d);
    else param.value = to;
  } catch {
    param.value = to;
  }
}

export class CinematicBgm {
  constructor(sound) {
    this.sound = sound;
    this.buffers = new Map();
    this.lanes = {};
    this.activeTrack = null;
    this.token = null;
    this.endingOn = false;
    this.bridgeCount = 0;
    this.lastBridgeAt = 0;
    this.fadeCurve = "equal-power";
    if (typeof window !== "undefined") window.__STARBLADE_CINEMATIC_BGM__ = this;
  }

  _load(spec) {
    const ac = this.sound?.ctx;
    if (!ac || !spec || typeof fetch !== "function") return Promise.resolve(null);
    if (!this.buffers.has(spec.file)) {
      const p = fetch(ROOT + spec.file)
        .then(r => { if (!r.ok) throw Error(String(r.status)); return r.arrayBuffer(); })
        .then(ab => ac.decodeAudioData(ab))
        .then(buf => weaveSeamlessLoop(buf, spec))
        .catch(() => { this.buffers.delete(spec.file); return null; });
      this.buffers.set(spec.file, p);
    }
    return this.buffers.get(spec.file);
  }

  _stopLane(id, fadeSec = 0.8) {
    const lane = this.lanes[id];
    const ac = this.sound?.ctx;
    if (!lane) return;
    delete this.lanes[id];
    if (ac && lane.gain) {
      const now = ac.currentTime;
      scheduleEqualPowerFade(lane.gain.gain, lane.gain.gain.value || 0, 0, now, fadeSec);
      if (lane.source) {
        try { lane.source.stop(now + fadeSec + 0.08); } catch { /* 已停止 */ }
      }
    } else if (lane.source) {
      try { lane.source.stop(); } catch { /* 已停止 */ }
    }
    if (this.activeTrack === id) this.activeTrack = null;
  }

  async _play(spec, { fadeIn = spec.fadeIn || 1.2, stopSynth = true } = {}) {
    const s = this.sound;
    if (!s) return false;
    s.unlock?.();
    const ac = s.ctx;
    if (!ac || !s.bgmGain) return false;
    if (this.activeTrack === spec.id && this.lanes[spec.id]?.source) return true;

    const tok = Symbol(spec.id);
    this.token = tok;
    const buf = await this._load(spec);
    if (!buf || this.token !== tok) return false;

    for (const otherId of Object.keys(this.lanes)) {
      if (otherId !== spec.id) this._stopLane(otherId, 0.9);
    }
    if (stopSynth) {
      s.theme?.stop?.();
      if (s.iceSea?.running) s.iceSea.stop();
    }

    const src = ac.createBufferSource();
    const gain = ac.createGain();
    src.buffer = buf;
    src.loop = !!spec.loop;
    if (spec.loop && spec.start && spec.end && spec.end <= buf.duration) {
      src.loopStart = spec.start;
      src.loopEnd = spec.end;
    }
    const now = ac.currentTime + 0.02;
    gain.gain.value = 0;
    const level = ac.createGain();
    if (spec.lift) {
      const { times, until, ease } = spec.lift;
      level.gain.setValueAtTime(times, now);
      level.gain.setValueAtTime(times, now + until);
      level.gain.linearRampToValueAtTime(1, now + until + ease);
    }
    src.connect(level);
    level.connect(gain);
    gain.connect(s.bgmGain);
    try { src.start(now, 0); } catch { src.start(0, 0); }
    scheduleEqualPowerFade(gain.gain, 0, spec.gain || 1.4, now, fadeIn);

    this.lanes[spec.id] = { source: src, gain, spec, startedAt: now };
    this.activeTrack = spec.id;
    s.scoreActive = true;
    return true;
  }

  // 未开门登录曲（标题画面）
  async playTitle() {
    if (this.activeTrack === "ending") this._stopLane("ending", 0.9);
    const ok = await this._play(CINEMATIC_TRACKS.title, { fadeIn: 1.1, stopSynth: true });
    if (!ok && this.sound?.musicMode === "title" && this.sound?.bgmRunning && !this.sound.theme?.running) {
      // 离线/加载失败兜底，确保绝不静音
      this.sound.theme?.start?.("title");
    }
    return ok;
  }

  // 离开标题画面（点击「进入游戏 / 裂渊城」时播放推门星光共鸣桥，柔滑淡出标题曲）
  leaveTitle({ bridge = true, fadeSec = 1.35 } = {}) {
    const hadTitle = this.activeTrack === "title" || !!this.lanes.title;
    if (hadTitle) {
      this._stopLane("title", fadeSec);
      if (this.sound && !this.sound.game?.world?.score?.on) this.sound.scoreActive = false;
    }
    if (this.token && !this.endingOn) this.token = null;
    if (hadTitle && bridge) this.playGateOpenBridge();
    return hadTitle;
  }

  // 推开巨门过门桥：清澈星光竖琴泛音 + 极轻风息共鸣，把 B 小调登录曲余韵自然过渡到主城
  playGateOpenBridge() {
    const s = this.sound, ac = s?.ctx;
    this.bridgeCount++;
    this.lastBridgeAt = ac ? +ac.currentTime.toFixed(3) : 0;
    if (!ac || s.muted) return false;
    const out = s.sfxGain || s.master;
    if (!out) return false;
    const t0 = ac.currentTime + 0.01;
    // B 小调清澈星光挂留和弦泛音（B4 -> F#5 -> C#6 -> D6 -> A6）
    const notes = [[0, 493.88, 0.09], [0.055, 739.99, 0.08], [0.11, 1108.73, 0.07], [0.17, 1174.66, 0.075], [0.24, 1760.0, 0.045]];
    for (const [off, hz, vol] of notes) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(hz, t0 + off);
      g.gain.setValueAtTime(0.0001, t0 + off);
      g.gain.linearRampToValueAtTime(vol, t0 + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + off + 1.35);
      o.connect(g); g.connect(out);
      o.start(t0 + off); o.stop(t0 + off + 1.4);
    }
    return true;
  }

  // 主线通关落幕曲（星渊巨像倒下 -> 4 句结局台词 -> 结算卡）
  async playEnding() {
    const s = this.sound;
    if (s?.game?.world?.score?.on) s.game.world.score.leave();
    s?.theme?.stop?.();
    if (this.lanes.title) this._stopLane("title", 0.9);
    this.endingOn = true; // 从这里到收场，冒险那边不会再开别的音乐（adventure.js 每帧都在看）
    const ok = await this._play(CINEMATIC_TRACKS.ending, { fadeIn: 1.5, stopSynth: true });
    if (!ok && this.activeTrack !== "ending") this.endingOn = false; // 载不到就让平时的音乐接着放，不能没声音
    return ok;
  }

  stopEnding(fadeSec = 1.2) {
    if (this.endingOn && this.activeTrack !== "ending") this.token = null; // 还在载入就收场了
    this.endingOn = false;
    if (!this.lanes.ending && this.activeTrack !== "ending") return false;
    this._stopLane("ending", fadeSec);
    if (this.sound && !this.sound.game?.world?.score?.on) this.sound.scoreActive = false;
    return true;
  }

  getDiagnostics() {
    return {
      activeTrack: this.activeTrack,
      loadedFiles: [...this.buffers.keys()],
      bridgeCount: this.bridgeCount,
      lastBridgeAt: this.lastBridgeAt,
      fadeCurve: this.fadeCurve,
      tracks: CINEMATIC_TRACKS,
    };
  }
}
