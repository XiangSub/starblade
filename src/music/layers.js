// V0075 音乐随战况分层：探索只剩旋律与铺底，遇敌加鼓，连杀加低音，残血抽掉高频；所有切换对齐到下一小节线。
// 本模块提供可测试的纯函数（adaptiveTargets / nextBarBoundary）与 WebAudio 自适应分层混音器（AdaptiveLayerMixer）。
// 当游戏使用录制的冒险配乐时，混音器在其上叠加合成鼓/低音并按小节线自动化滤波与增益；主题合成器运行时由 ThemeSynthEngine 读取同一份 applied 状态。

export const ADAPTIVE_BEATS_PER_BAR = 4;

// 纯状态映射：探索 = 只有旋律+铺底（无鼓无低音）；遇敌 = 加鼓；连杀（streak）= 加低音；残血 = 抽高频（低通+高架衰减）
export function adaptiveTargets(state = {}) {
  const explore = !!state.explore && !state.combat && !state.battle && !state.boss;
  const combat = !explore && !!(state.combat || state.battle || state.boss);
  const drums = combat;
  const bass = combat && (!!state.streak || Number(state.streak || 0) >= 3);
  const lowHp = !!state.lowHp;
  const lowShelfDb = explore ? -16 : 0;
  const highShelfDb = lowHp ? -17 : (explore ? -7 : 0);
  const lowpassHz = lowHp ? 1400 : 18000;
  return { explore, combat, drums, bass, lowHp, lowShelfDb, highShelfDb, lowpassHz };
}
export function sameTarget(a, b) {
  return !!a && !!b && a.explore === b.explore && a.combat === b.combat && a.drums === b.drums && a.bass === b.bass && a.lowHp === b.lowHp;
}

export function barLengthOf(bpm = 132) {
  return (ADAPTIVE_BEATS_PER_BAR * 60) / Math.max(40, Number(bpm) || 132);
}
// 严格落到当前小节线之后的下一小节线；返回的 at 一定能写成 origin + k * barLen
export function nextBarBoundary(now, origin = 0, bpm = 132) {
  const barLen = barLengthOf(bpm);
  const k = Math.floor((now - origin) / barLen + 1e-7) + 1;
  return { at: origin + k * barLen, barLen, bpm, beats: ADAPTIVE_BEATS_PER_BAR };
}

const midiHz = m => 440 * (2 ** ((m - 69) / 12));
const BASS_ROOTS = [33, 29, 36, 28];

export class AdaptiveLayerMixer {
  constructor(sound) {
    this.sound = sound;
    this.bpm = 132;
    this.barLength = barLengthOf(132);
    this.barOrigin = 0;
    this.applied = adaptiveTargets({ explore: true });
    this.appliedAt = 0;
    this.pending = null;
    this.lastRequest = null;
    this.shapeLog = [];
    this.hitLog = [];
    this.switchLog = [];
    this.enabled = false;
    this.clock = 0;
    this._pendingKey = "";
    this._lastStep = -1;
    this._nodes = null;
    this._token = 0;
  }

  _now() { return this.sound.ctx ? this.sound.ctx.currentTime : this.clock; }

  configure({ bpm = this.bpm, origin = null } = {}) {
    const ac = this.sound.ctx;
    const now = this._now();
    this.bpm = Math.max(40, Number(bpm) || 132);
    this.barLength = barLengthOf(this.bpm);
    this.barOrigin = origin != null ? origin : (ac ? now + 0.02 : now);
    this.pending = null; this._pendingKey = "";
    this._lastStep = -1;
    if (ac) { this._ensureNodes(); }
  }
  // 小节线切换时同步新编曲 BPM 与原点（不改变已生效的分层）
  rebase(origin, bpm = this.bpm) {
    const now = this._now();
    this.bpm = Math.max(40, Number(bpm) || this.bpm);
    this.barLength = barLengthOf(this.bpm);
    this.barOrigin = origin != null ? origin : now;
    if (this.pending) {
      const target = this.pending.target;
      const grid = nextBarBoundary(this._now(), this.barOrigin, this.bpm);
      this.pending = { target, at: grid.at, key: this._pendingKey };
      this.lastRequest = { ...this.lastRequest, at: grid.at };
    }
  }
  reset(state = { explore: true }) {
    const t = adaptiveTargets(state);
    this.applied = t; this.pending = null; this._pendingKey = "";
    this.appliedAt = this._now(); this._lastStep = -1;
    if (this.sound.ctx) { this._ensureNodes(); this._scheduleAudio(t, this._now(), true); }
    return t;
  }

  // 请求目标分层：不立即切换，一律排到下一小节线
  setState(state, { immediate = false } = {}) {
    const target = adaptiveTargets(state);
    const key = `${target.drums}|${target.bass}|${target.lowHp}|${target.explore}`;
    const sameAsApplied = sameTarget(target, this.applied) && !this.pending;
    const sameAsPending = this.pending && this.pending.key === key;
    if (sameAsApplied || sameAsPending) return false;
    const now = this._now();
    const grid = nextBarBoundary(now, this.barOrigin, this.bpm);
    const at = immediate ? now : grid.at;
    this.pending = { target, at, key };
    this._pendingKey = key;
    this.lastRequest = { target, from: this.applied, at, barLength: this.barLength, bpm: this.bpm, aligned: !immediate };
    if (this.sound.ctx) { this._ensureNodes(); this._scheduleAudio(target, at, false); }
    return true;
  }

  update(dt = 0, state = null) {
    this.clock += dt;
    if (state) this.setState(state);
    const now = this._now();
    if (this.pending && now >= this.pending.at - 0.001) {
      const from = this.applied, target = this.pending.target, at = this.pending.at;
      this.applied = target; this.appliedAt = at;
      this.switchLog.push({ from, to: target, at, aligned: true });
      if (this.switchLog.length > 40) this.switchLog.shift();
      this.pending = null; this._pendingKey = "";
      this.sound.lowHpCut = !!target.lowHp;
    }
    if (this.sound.ctx && this._nodes) this._scheduleHits(now);
  }

  _ensureNodes() {
    const sound = this.sound, ac = sound.ctx;
    if (!ac || !sound.bgmGain) return;
    if (this._nodes && this._nodes.ctx === ac) return;
    const drumGain = ac.createGain(); drumGain.gain.value = 0; drumGain.connect(sound.bgmGain);
    const bassGain = ac.createGain(); bassGain.gain.value = 0; bassGain.connect(sound.bgmGain);
    // 噪声缓冲用于军鼓/踩镲
    let noise = null;
    if (typeof ac.createBuffer === "function") {
      const sr = ac.sampleRate || 44100;
      noise = ac.createBuffer(1, Math.round(sr * 0.25), sr);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    this._nodes = { ctx: ac, drumGain, bassGain, noise };
    // 初始自动化
    drumGain.gain.value = this.applied.drums ? 1 : 0;
    bassGain.gain.value = this.applied.bass ? 1 : 0;
    this._lastStep = -1;
  }

  _scheduleAudio(target, at, immediate) {
    const sound = this.sound, ac = sound.ctx, n = this._nodes;
    if (!ac || !n) return;
    const drumsTo = target.drums ? 1 : 0, bassTo = target.bass ? 1 : 0;
    for (const [param, to] of [[n.drumGain.gain, drumsTo], [n.bassGain.gain, bassTo]]) {
      try {
        if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(at);
        parameterSmooth(param, immediate ? at : Math.max(ac.currentTime, at), to, immediate ? 0.02 : 0.06);
      } catch { param.value = to; }
    }
    sound.applyAdaptiveShape?.(target, immediate ? ac.currentTime : at);
    this.shapeLog.push({ at, target: { ...target }, immediate });
    if (this.shapeLog.length > 40) this.shapeLog.shift();
  }

  _scheduleHits(now) {
    // 播放真实录制 .m4a 音轨时不再叠加廉价合成器鼓点/锯齿贝斯，保留干净滤波与原音混音
    if (this.sound?.scoreActive) return;
    if (!this.applied.drums && !this.applied.bass) return;
    const ac = this.sound.ctx;
    if (!ac || ac.state === "suspended") return;
    const sixteenth = this.barLength / (ADAPTIVE_BEATS_PER_BAR * 4);
    const horizon = now + 0.15;
    const startIdx = Math.floor((now - this.barOrigin) / sixteenth) - 1;
    const endIdx = Math.floor((horizon - this.barOrigin) / sixteenth);
    for (let step = startIdx; step <= endIdx; step++) {
      if (step <= this._lastStep) continue;
      const t = this.barOrigin + step * sixteenth;
      if (t < now - 0.03 || t > horizon) continue;
      const sib = ((step % 16) + 16) % 16, bar = Math.floor(step / 16);
      if (this.applied.drums) {
        if ([0, 6, 10, 14].includes(sib)) this._hitDrum("kick", t, sib);
        if (sib === 8 || sib === 15) this._hitDrum("snare", t, sib);
        if (sib % 2 === 0) this._hitDrum("hat", t, sib);
      }
      if (this.applied.bass) {
        const root = BASS_ROOTS[((bar % 4) + 4) % 4];
        if ([0, 3, 6, 10, 12].includes(sib)) this._hitBass(root, t, sib);
      }
      this._lastStep = step;
      if (this.hitLog.length > 80) this.hitLog.shift();
    }
  }

  _hitDrum(kind, t, step) {
    const ac = this.sound.ctx, n = this._nodes; if (!ac || !n) return;
    let src, gain = ac.createGain(), out = n.drumGain;
    if (kind === "kick") {
      src = ac.createOscillator(); src.type = "sine";
      src.frequency.setValueAtTime(128, t); src.frequency.exponentialRampToValueAtTime(44, t + 0.16);
      gain.gain.setValueAtTime(0.0001, t); gain.gain.linearRampToValueAtTime(0.42, t + 0.006); gain.gain.exponentialRampToValueAtTime(0.0006, t + 0.24);
      src.connect(gain); src.start(t); src.stop(t + 0.27);
    } else {
      if (!n.noise) return;
      src = ac.createBufferSource(); src.buffer = n.noise;
      const flt = ac.createBiquadFilter(); flt.type = kind === "hat" ? "highpass" : "bandpass"; flt.frequency.value = kind === "hat" ? 7600 : 1800;
      const vol = kind === "hat" ? 0.055 : 0.16;
      gain.gain.setValueAtTime(vol, t); gain.gain.exponentialRampToValueAtTime(0.0005, t + (kind === "hat" ? 0.055 : 0.16));
      src.connect(flt); flt.connect(gain); src.start(t); src.stop(t + 0.2);
    }
    gain.connect(out);
    this.hitLog.push({ kind, layer: "drums", at: t, step, barOrigin: this.barOrigin, barLength: this.barLength });
  }

  _hitBass(root, t, step) {
    const ac = this.sound.ctx, n = this._nodes; if (!ac || !n) return;
    const osc = ac.createOscillator(), flt = ac.createBiquadFilter(), gain = ac.createGain();
    osc.type = "sawtooth"; osc.frequency.setValueAtTime(midiHz(root - 12), t);
    flt.type = "lowpass"; flt.frequency.setValueAtTime(240, t);
    const dur = this.barLength / 16 * (step === 0 ? 3.4 : 2.1);
    gain.gain.setValueAtTime(0.0001, t); gain.gain.linearRampToValueAtTime(0.20, t + 0.012); gain.gain.exponentialRampToValueAtTime(0.0007, t + dur);
    osc.connect(flt); flt.connect(gain); gain.connect(n.bassGain);
    osc.start(t); osc.stop(t + dur + 0.03);
    this.hitLog.push({ kind: "bass", layer: "bass", at: t, step, root, barOrigin: this.barOrigin, barLength: this.barLength });
  }
}

function parameterSmooth(param, at, to, dur) {
  if (param.setValueAtTime) {
    param.setValueAtTime(param.value, Math.max(0, at));
    if (param.linearRampToValueAtTime) param.linearRampToValueAtTime(to, Math.max(0, at) + dur);
    else param.value = to;
  } else param.value = to;
}
