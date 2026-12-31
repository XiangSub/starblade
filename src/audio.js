import { PARRY_SOUND_PRESETS } from "./perfect-parry.js";
import { soundRandom } from "./rng.js";
import { ThemeSynthEngine, THEME_SCORE, ARRANGEMENTS, renderThemeOpening } from "./music/theme.js";
import { SituationCueSystem, SITUATION_CUES, renderSituationCue } from "./music/situations.js";
import { BeatSyncEngine, computeBeatDrop, scheduleBeatDropAudio } from "./music/beat-sync.js";
import { AdaptiveLayerMixer } from "./music/layers.js";
import { CinematicBgm } from "./music/cinematic-bgm.js";
import { WEAPON_SFX, SFX_CATEGORIES, getWeaponPreset, spatialParams } from "./audio-weapons.js";
import { buildMonoDownmix } from "./audio-accessibility.js";
import { IceSeaSynthEngine, ICE_SEA_SCORE } from "./music/ice-sea.js";
import { REVERB_SPACES, generateImpulseResponse, impulseToAudioBuffer, getReverbSpace } from "./reverb-spaces.js";
import { CEILING_DRIVE, ceilingCurve } from "./music/levels.js";
// Starblade Combat Audio Engine
// Incorporates ZzFX v1.4 micro-synth algorithm (MIT License, Copyright 2019 Frank Force)
// + layered FM Metallic Parry Clang, Combo Pitch Escalation, and the Original Starblade Theme Engine (V0071).

const nowMs = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());
const BG_FADE_OUT = 0.008, BG_FADE_IN = 0.06, FADE_SETTLE = 9; // 秒；淡到约万分之一再暂停
const PENTATONIC = [1.0, 1.122, 1.26, 1.498, 1.682, 2.0, 2.245, 2.52];

const DASH_SFX = [0.45, 0.06, 320, 0.005, 0.02, 0.11, 1, 1.5, 16, 0, 0, 0, 0, 0.35, 0, 0, 0, 0.5];
const GRAZE_SFX = [0.75, 0.02, 640, 0.01, 0.06, 0.24, 0, 1, 12, 0, 260, 0.05, 0, 0.1];
function riposteSfx(style) {
  const pitch = { arc: 640, twin: 920, scythe: 280, lance: 1200, chakram: 780, gauntlets: 215 }[style] ?? 640;
  return [0.73, 0.02, pitch, 0.001, 0.018, 0.16, 1, 1.4, -24, 0, 420, 0.028, 0, 0.09];
}

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this._bgSuspended = false;
    this._bgTimer = null;
    this.masterLevel = 0.85;
    this.master = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this.bgmFilter = null;
    this.muted = false;
    this.bgmRunning = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.nextNoteTime = 0;
    this.bossMode = false;
    this.musicMode = "title";
    this._nonBossMode = "battle";
    this.slowMoAmount = 0;
    this.theme = new ThemeSynthEngine(this);
    this.themeScore = THEME_SCORE;
    this.arrangements = ARRANGEMENTS;
    this.renderThemeOpening = renderThemeOpening;
    this.situations = new SituationCueSystem(this);
    this.situationCues = SITUATION_CUES;
    this.renderSituationCue = renderSituationCue;
    this.beatSync = new BeatSyncEngine(this);
    this.layers = new AdaptiveLayerMixer(this);
    this.cinematic = new CinematicBgm(this);
    this.scoreActive = false;
    this.scoreThin = false;
    this.lowHpCut = false;
    this.slowMoActive = false;
    this.scheduledShape = null;
    // V0078 兵器音色与定位
    this.game = null;
    this.lastWeaponStyle = "arc";
    this.lastSpatial = null;
    // V0026 完美弹反音色记录
    this.parryLog = [];
    this.lastParryInfo = null;
    // V0028 受伤手感：音乐瞬断 + 心跳
    this.bgmBaseGain = 0.30;
    this.musicGap = null;
    this.musicGapLog = [];
    this.musicGapCount = 0;
    this.lastMusicGap = null;
    this._musicGapTimer = null;
    this.heartbeatLog = [];
    this.heartbeatCount = 0;
    this.lastHeartbeatInfo = null;
    this.lastPanner = null;
    this.weaponSoundLog = [];
    this.threatLog = [];
    this._noiseCache = new Map();
    // V0079 四条独立音量总线 + 单声道
    this.volumes = { music: 0.8, sfx: 0.9, ui: 0.8, announce: 0.85 };
    this.mono = false;
    this.monoConnected = false;
    this.uiLog = [];
    this.announceLog = [];
    this.lastVolumeApply = null;
    this.comp = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.uiGain = null;
    this.announceGain = null;
    this.computeBeatDrop = computeBeatDrop;
    this.scheduleBeatDropAudio = scheduleBeatDropAudio;
    this.iceSea = null;
    this.iceSeaScore = ICE_SEA_SCORE;
    this.reverbSpace = "ice_cave";
    this.reverbSpaceInfo = null;
    if (typeof window !== "undefined") window.__STARBLADE_THEME__ = this.theme;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC({ latencyHint: "interactive" });

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.002;
      comp.release.value = 0.14;

      this.comp = comp;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted || document.hidden ? 0 : this.masterLevel;
      this.master.connect(comp);

      // V0177 环境声淡出总线 + 独立体温心跳/呼吸总线（不被环境淡出吞掉）
      this.worldFadeGain = this.ctx.createGain(); this.worldFadeGain.gain.value = 1; this.worldFadeGain.connect(this.master);
      this.bodyGain = this.ctx.createGain(); this.bodyGain.gain.value = 1; this.bodyGain.connect(this.master);
      this.environmentFade = 1;
      // V0079 分轨总线：sfxGain→sfxBus→worldFadeGain→master；bgm 链→musicBus→worldFadeGain→master；uiGain/announceGain→master
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.9;
      this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = this.volumes.sfx;
      this.sfxGain.connect(this.sfxBus); this.sfxBus.connect(this.worldFadeGain);
      this.uiGain = this.ctx.createGain(); this.uiGain.gain.value = this.volumes.ui; this.uiGain.connect(this.master);
      this.announceGain = this.ctx.createGain(); this.announceGain.gain.value = this.volumes.announce; this.announceGain.connect(this.master);
      this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = this.volumes.music; this.musicBus.connect(this.worldFadeGain);
      // 单声道下混节点（立体声 -> 单声道）：monoFeed → splitter → 0.5L/0.5R → merger → destination
      this.monoFeed = this.ctx.createGain(); this.monoFeed.gain.value = 1;
      // 压限器挡不住瞬间的尖峰，最后再过一道软顶
      const drive = this.ctx.createGain(); drive.gain.value = CEILING_DRIVE;
      this.ceiling = this.ctx.createWaveShaper(); this.ceiling.curve = ceilingCurve();
      this.comp.connect(drive); drive.connect(this.ceiling);
      this.monoNodes = buildMonoDownmix(this.ctx, this.monoFeed, this.ctx.destination);
      try { this.monoNodes.merger?.disconnect(); } catch {}
      this._applyOutputRouting();

      // V0172 程序混响：自生成空间脉冲的 SFX 卷积发送（冰洞/甲板/旷野）
      this.spaceConvolver = this.ctx.createConvolver();
      this.reverbSend = this.ctx.createGain();
      this.reverbReturn = this.ctx.createGain();
      this.reverbReturn.gain.value = 1;
      this.sfxGain.connect(this.reverbSend);
      this.reverbSend.connect(this.spaceConvolver);
      this.spaceConvolver.connect(this.reverbReturn);
      this.reverbReturn.connect(this.sfxBus);
      this.setReverbSpace(this.reverbSpace);

      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = "lowpass";
      this.bgmFilter.frequency.value = 18000;
      this.bgmFilter.Q.value = 1.1;

      // V0075 分层音色链：bgmGain -> 低架（探索抽掉鼓/低音）-> 高架（残血抽高频）-> 低通滤镜 -> 总线
      this.musicLowShelf = this.ctx.createBiquadFilter();
      this.musicLowShelf.type = "lowshelf"; this.musicLowShelf.frequency.value = 160; this.musicLowShelf.gain.value = 0;
      this.musicHighShelf = this.ctx.createBiquadFilter();
      this.musicHighShelf.type = "highshelf"; this.musicHighShelf.frequency.value = 4200; this.musicHighShelf.gain.value = 0;

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.30;
      this.bgmGain.connect(this.musicLowShelf);
      this.musicLowShelf.connect(this.musicHighShelf);
      this.musicHighShelf.connect(this.bgmFilter);
      this.musicTrim = this.ctx.createGain(); // 各区音乐的音量校准
      this.bgmFilter.connect(this.musicTrim); this.musicTrim.connect(this.musicBus);
      this._applyChannelVolumes();
      this.layers?.configure({ bpm: this.theme?.bpm || 132 });
      this._warmCombatSamples();
    }
    // 切换区域或音乐模式也会调用 unlock，后台不能因此重新出声。
    if (document.hidden) this.suspendForBackground();
    else if (this._bgSuspended) this.resumeFromBackground();
    else if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  }
  // 切出窗口：先把声音收掉再停，直接停会「啪」一声；切回来同样慢慢放出来
  suspendForBackground() {
    if (this._bgSuspended || !this.ctx || this.ctx.state === "closed") return;
    this._bgSuspended = true;
    this._fadeMaster(0, BG_FADE_OUT);
    this._bgTimer = setTimeout(() => {
      this._bgTimer = null;
      if (this._bgSuspended) this.ctx.suspend().catch(() => {});
    }, BG_FADE_OUT * FADE_SETTLE * 1000);
  }
  resumeFromBackground() {
    if (!this._bgSuspended || document.hidden) return;
    this._bgSuspended = false;
    clearTimeout(this._bgTimer);
    this._bgTimer = null;
    // suspend 可能已经提交给音频线程，此时 state 仍可能是 running。
    this.ctx.resume().catch(() => {});
    this._fadeMaster(this.muted ? 0 : this.masterLevel, BG_FADE_IN);
  }
  _fadeMaster(level, seconds) {
    const gain = this.master.gain, now = this.ctx.currentTime;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else gain.cancelScheduledValues(now);
    gain.setTargetAtTime(level, now, seconds);
  }

  _applyChannelVolumes(at = null) {
    if (!this.ctx) return;
    const now = at == null ? this.ctx.currentTime : at;
    const set = (node, v) => {
      if (!node) return;
      try {
        if (node.gain.cancelScheduledValues) node.gain.cancelScheduledValues(now);
        if (node.gain.setTargetAtTime) node.gain.setTargetAtTime(v, now, 0.015);
        node.gain.value = v;
      } catch { node.gain.value = v; }
    };
    set(this.musicBus, this.volumes.music);
    set(this.sfxBus, this.volumes.sfx);
    set(this.uiGain, this.volumes.ui);
    set(this.announceGain, this.volumes.announce);
    this.lastVolumeApply = { ...this.volumes, at: now };
  }
  setChannelVolumes(v = {}) {
    for (const k of ["music", "sfx", "ui", "announce"]) {
      if (v[k] != null && Number.isFinite(Number(v[k]))) this.volumes[k] = Math.max(0, Math.min(1, Number(v[k])));
    }
    this._applyChannelVolumes();
    if (this.musicBus) this.musicBus.gain.value = this.volumes.music;
    if (this.sfxBus) this.sfxBus.gain.value = this.volumes.sfx;
    if (this.uiGain) this.uiGain.gain.value = this.volumes.ui;
    if (this.announceGain) this.announceGain.gain.value = this.volumes.announce;
    return { ...this.volumes };
  }
  _applyOutputRouting() {
    if (!this.ctx || !this.ceiling) return;
    try { this.ceiling.disconnect(); } catch { /* 未连接 */ }
    try { this.monoNodes?.merger?.disconnect(); } catch { /* 未连接 */ }
    if (this.mono) {
      this.ceiling.connect(this.monoFeed);
      if (this.monoNodes?.merger) this.monoNodes.merger.connect(this.ctx.destination);
      else { this.monoNodes.left.connect(this.ctx.destination); this.monoNodes.right.connect(this.ctx.destination); }
      this.monoConnected = true;
    } else {
      this.ceiling.connect(this.ctx.destination);
      this.monoConnected = false;
    }
  }
  setMono(on) {
    this.mono = !!on;
    if (this.ctx) this._applyOutputRouting();
    return this.mono;
  }
  setMonoOutput(on) { return this.setMono(on); }
  _toneBus(f0, f1, dur, type, vol, bus) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime, out = bus || this.sfxGain;
    if (!out) return;
    const safeVol = Math.max(0.0012, Number(vol) || 0.0012);
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), now); osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
    g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(safeVol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(g); g.connect(out); osc.start(now); osc.stop(now + dur + 0.02);
  }
  playUi(kind = "click") {
    const entry = { kind, at: this.ctx ? this.ctx.currentTime : 0 };
    this.uiLog.push(entry); if (this.uiLog.length > 80) this.uiLog.shift();
    if (!this.ctx || this.muted) return entry;
    const bus = this.uiGain || this.master || this.sfxGain;
    const presets = { click: [620, 880, 0.055, "triangle", 0.16], select: [500, 720, 0.06, "sine", 0.14], confirm: [523, 1046, 0.13, "triangle", 0.2], cancel: [440, 220, 0.11, "sine", 0.15], open: [360, 720, 0.1, "triangle", 0.16] };
    const p = presets[kind] || presets.click;
    this._toneBus(p[0], p[1], p[2], p[3], p[4], bus);
    return entry;
  }
  playAnnounce(kind = "streak", pitch = 1) {
    const entry = { kind, pitch, at: this.ctx ? this.ctx.currentTime : 0 };
    this.announceLog.push(entry); if (this.announceLog.length > 80) this.announceLog.shift();
    if (!this.ctx || this.muted) return entry;
    const bus = this.announceGain || this.master || this.sfxGain;
    const base = kind === "achievement" ? 523 : kind === "boss" ? 180 : 440;
    this._toneBus(base * pitch, base * pitch * 1.5, 0.14, "triangle", 0.18, bus);
    return entry;
  }

  // 响度预设只决定恢复时的目标。静音和后台状态都优先于它。
  setMasterLevel(level) {
    if (this.masterLevel === level) return;
    this.masterLevel = level;
    if (this.master && !this.muted && !this._bgSuspended) this._fadeMaster(level, 0.04);
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.master && !this._bgSuspended) this._fadeMaster(this.muted ? 0 : this.masterLevel, 0.02);
    return this.muted;
  }

  toggleMute() { return this.setMuted(!this.muted); }

  setSlowMo(active) {
    const was = this.slowMoActive;
    this.slowMoActive = !!active;
    if (this.slowMoActive && !was && (this.game?.world?.down > 0 || this.game?.mode === "gameover")) {
      this.situations?.trigger?.("fallen_elegy");
    }
    if (!this.bgmFilter || !this.ctx) return;
    this.bgmFilter.frequency.setTargetAtTime(this._bgmCutoff(), this.ctx.currentTime, active ? 0.03 : 0.12);
  }
  // 极限反杀瞬间将残血低通滤镜从 1400 Hz 干脆掀开至 18000 Hz 全频，制造绝境释放爽感
  snapFilterOpen() {
    this.lowHpCut = false;
    if (!this.bgmFilter || !this.ctx) return false;
    const now = this.ctx.currentTime;
    try {
      this.bgmFilter.frequency.cancelScheduledValues?.(now);
      this.bgmFilter.frequency.setValueAtTime?.(this.bgmFilter.frequency.value, now);
      this.bgmFilter.frequency.exponentialRampToValueAtTime?.(18000, now + 0.09);
      this.musicHighShelf?.gain?.setTargetAtTime?.(0, now, 0.04);
    } catch {
      this.bgmFilter.frequency.value = 18000;
    }
    return true;
  }
  _bgmCutoff() { return this.slowMoActive ? 460 : (this.lowHpCut ? 1400 : 18000); }

  // V0075：在指定小节线时间点调度分层音色（探索低架/高架衰减、残血低通切高频）
  applyAdaptiveShape(target, at) {
    const cutoff = this.slowMoActive ? 460 : target.lowpassHz;
    this.scheduledShape = { at, lowShelfDb: target.lowShelfDb, highShelfDb: target.highShelfDb, lowpassHz: cutoff, explore: target.explore, lowHp: target.lowHp };
    const ac = this.ctx; if (!ac) return;
    const schedule = (param, value) => {
      if (!param) return;
      try {
        param.cancelScheduledValues?.(Math.max(0, at)); // 前面排好、还没到点的不要了，不然它到点又盖回来
        if (param.setValueAtTime) param.setValueAtTime(param.value, Math.max(0, at));
        if (param.linearRampToValueAtTime) param.linearRampToValueAtTime(value, Math.max(0, at) + 0.08);
        else param.value = value;
      } catch { param.value = value; }
    };
    const recorded = this.scoreActive && target.explore && !this.scoreThin; // 城里平时那首完整地放；城外的（index.json 里写了 thin）留着削薄的声音，用户 2026-12-31 对比着选的
    schedule(this.musicLowShelf?.gain, recorded ? 0 : target.lowShelfDb);
    schedule(this.musicHighShelf?.gain, recorded && !target.lowHp ? 0 : target.highShelfDb);
    schedule(this.bgmFilter?.frequency, cutoff);
  }
  setMusicTrim(db = 0, at = 0) {
    if (!this.musicTrim) return;
    const gain = this.musicTrim.gain, when = Math.max(this.ctx.currentTime, at || 0);
    gain.cancelScheduledValues?.(when);
    gain.setTargetAtTime(10 ** (db / 20), when, 0.12);
  }
  setAdaptiveMusicState(state) { return this.layers?.setState(state); }

  setMusicMode(mode) {
    if (!ARRANGEMENTS[mode]) return;
    this.musicMode = mode;
    if (mode !== "boss") this._nonBossMode = mode;
    this.bossMode = (mode === "boss");
    this.theme.setMode(mode);
    if (this.iceSea?.running) this.iceSea.setMode(mode);
  }
  // V0076 当前城区（雨港/集市/熔炉/水厂/中枢）决定主题编曲的领奏音色
  setMusicZone(zone) {
    this.musicZone = zone || null;
    this.theme?.setZone?.(this.musicZone);
  }

  setBossMode(isBoss) {
    this.bossMode = !!isBoss;
    this.musicMode = this.bossMode ? "boss" : (this._nonBossMode || "battle");
    this.theme.setMode(this.musicMode);
    if (this.iceSea?.running) this.iceSea.setMode(this.musicMode);
  }
  // V0171 冰海配乐：稀疏钢琴 + 长混响铺底 + 低频脉冲，战斗加冰裂打击乐
  startIceSea(mode = "explore") {
    this.unlock();
    if (!this.ctx) return null;
    if (!this.iceSea) this.iceSea = new IceSeaSynthEngine(this);
    this.bgmRunning = true;
    this.iceSea.start(mode || this.musicMode || "explore");
    if (typeof window !== "undefined") window.__STARBLADE_ICE_SEA__ = this.iceSea;
    return this.iceSea;
  }
  stopIceSea() {
    if (this.iceSea?.running) this.iceSea.stop();
  }
  setIceSeaCombat(on) {
    if (!this.iceSea) return false;
    return this.iceSea.setCombat(!!on);
  }
  // V0177 环境声渐隐（体温低于三成时）与独立 body 总线
  setEnvironmentalFade(level, opts = {}) {
    const v = Math.max(0, Math.min(1, Number.isFinite(Number(level)) ? Number(level) : 1));
    this.environmentFade = v;
    if (this.worldFadeGain && this.ctx) {
      const t = this.ctx.currentTime;
      try { this.worldFadeGain.gain.cancelScheduledValues(t); this.worldFadeGain.gain.setTargetAtTime(v, t, 0.16); } catch {}
      this.worldFadeGain.gain.value = v;
    }
    if (typeof window !== "undefined") window.__STARBLADE_ENV_FADE__ = { level: v, source: opts?.source || "api" };
    return this.getEnvironmentalFade();
  }
  getEnvironmentalFade() {
    return {
      level: Number.isFinite(Number(this.environmentFade)) ? this.environmentFade : 1,
      gain: this.worldFadeGain ? Number(this.worldFadeGain.gain.value) : null,
      hasWorldBus: !!this.worldFadeGain, hasBodyBus: !!this.bodyGain,
    };
  }
  // V0172 程序混响：自己生成空间脉冲，冰洞 / 甲板 / 旷野
  getReverbSpaces() { return REVERB_SPACES.map(s => ({ id: s.id, name: s.name, en: s.en, rt60: s.rt60, preDelay: s.preDelay, sendGain: s.sendGain, earlyReflections: s.early.length, stereoWidth: s.width })); }
  setReverbSpace(spaceId) {
    const p = getReverbSpace(spaceId);
    this.reverbSpace = p.id;
    const info = {
      space: p.id, name: p.name, en: p.en, rt60: p.rt60, preDelay: p.preDelay,
      sendGain: p.sendGain, earlyReflections: p.early.length, stereoWidth: p.width,
      duration: p.preDelay + p.rt60 * 1.08,
    };
    if (this.ctx && this.sfxGain) {
      const impulse = generateImpulseResponse(p.id, this.ctx.sampleRate);
      const buf = impulseToAudioBuffer(this.ctx, impulse);
      if (this.spaceConvolver) this.spaceConvolver.buffer = buf;
      if (this.reverbSend) {
        const now = this.ctx.currentTime;
        try { this.reverbSend.gain.cancelScheduledValues(now); this.reverbSend.gain.setValueAtTime(p.sendGain, now); } catch {}
        this.reverbSend.gain.value = p.sendGain;
      }
      info.duration = impulse.duration;
      info.impulseMs = Math.round(impulse.duration * 1000);
      info.sampleRate = impulse.sampleRate;
      info.peak = impulse.peak;
      info.rms = impulse.rms;
    }
    this.reverbSpaceInfo = info;
    if (typeof window !== "undefined") window.__STARBLADE_REVERB_INFO__ = info;
    return { ...info };
  }
  getReverbSpaceInfo() {
    return this.reverbSpaceInfo ? { ...this.reverbSpaceInfo } : { space: this.reverbSpace };
  }

  // Reuse sample data only. Every hit still starts a fresh voice immediately,
  // with its own spatial output, volume envelope and low-pass routing.
  _weaponNoise(sr, length) {
    const key = sr + "/" + length;
    const bank = this._noiseBank ??= new Map();
    let variants = bank.get(key);
    if (!variants) {
      if (bank.size >= 32) bank.delete(bank.keys().next().value);
      variants = [];
      bank.set(key, variants);
    }
    if (variants.length >= 4) return variants[Math.floor(soundRandom() * variants.length)];
    const buffer = this.ctx.createBuffer(1, length, sr);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (soundRandom() * 2 - 1) * (1 - i / length);
    variants.push(buffer);
    return buffer;
  }

  _playSample(buffer) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.sfxGain);
    src.start();
  }

  // Prepare one existing sound at a time between frames. No source nodes are
  // started here. A cold or unsupported browser can still synthesize on demand.
  _warmCombatSamples() {
    if (typeof requestIdleCallback !== "function" || this.muted) return;
    const style = this.game?.weapon?.style || "arc";
    const sr = this.ctx.sampleRate || 44100;
    const jobs = [];
    for (let take = 0; take < 4; take++) {
      for (const args of [GRAZE_SFX, DASH_SFX, riposteSfx(style)]) {
        jobs.push(() => this._effectSample(take, ...args));
      }
      for (const category of ["miss", "hit", "armorBreak"]) {
        const { dur } = getWeaponPreset(style, category);
        jobs.push(() => this._weaponNoise(sr, Math.max(1, Math.floor(sr * dur))));
      }
    }
    const expires = nowMs() + 3000;
    const warm = deadline => {
      if (nowMs() > expires || !this.ctx || this.muted || this.ctx.state === "closed") return;
      if (deadline.timeRemaining() >= 4) jobs.shift()();
      if (jobs.length) requestIdleCallback(warm);
    };
    requestIdleCallback(warm);
  }

  zzfx(...args) {
    if (!this.ctx || this.muted) return;
    const take = (args[1] ?? 0.05) ? Math.floor(soundRandom() * 4) : 0;
    const buffer = this._effectSample(take, ...args);
    if (buffer) this._playSample(buffer);
  }

  // ZzFX v1.4 sample generator routed to shared sfxGain
  _effectSample(take,
    volume = 1, randomness = 0.05, frequency = 220, attack = 0, sustain = 0, release = 0.1,
    shape = 0, shapeCurve = 1, slide = 0, deltaSlide = 0, pitchJump = 0, pitchJumpTime = 0,
    repeatTime = 0, noise = 0, modulation = 0, bitCrush = 0, delay = 0, sustainVolume = 1,
    decay = 0, tremolo = 0, filter = 0
  ) {
    // Keep a bounded bank of actual synthesized takes for repeated effects.
    const samples = this._effectSamples ??= new Map();
    const key = Array.prototype.join.call(arguments, ",");
    const cached = samples.get(key);
    if (cached) return cached;
    const sampleRate = 44100;
    const PI2 = Math.PI * 2;
    const abs = Math.abs;
    const sign = v => (v < 0 ? -1 : 1);
    let startSlide = (slide *= 500 * PI2 / sampleRate / sampleRate);
    let startFrequency = (frequency *= (1 + randomness * 2 * soundRandom() - randomness) * PI2 / sampleRate);
    let modOffset = 0, repeat = 0, crush = 0, jump = 1;
    let t = 0, i = 0, s = 0, f;

    const quality = 2, w = PI2 * abs(filter) * 2 / sampleRate;
    const cos = Math.cos(w), alpha = Math.sin(w) / 2 / quality;
    const a0 = 1 + alpha, a1 = -2 * cos / a0, a2 = (1 - alpha) / a0;
    const b0 = (1 + sign(filter) * cos) / 2 / a0, b1 = -(sign(filter) + cos) / a0, b2 = b0;
    let x2 = 0, x1 = 0, y2 = 0, y1 = 0;

    attack = attack * sampleRate || 9;
    decay *= sampleRate;
    sustain *= sampleRate;
    release *= sampleRate;
    delay *= sampleRate;
    deltaSlide *= 500 * PI2 / sampleRate ** 3;
    modulation *= PI2 / sampleRate;
    pitchJump *= PI2 / sampleRate;
    pitchJumpTime *= sampleRate;
    repeatTime = (repeatTime * sampleRate) | 0;
    volume *= 0.34;

    const length = Math.min((attack + decay + sustain + release + delay) | 0, sampleRate * 1.4);
    if (length <= 0) return;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const b = buffer.getChannelData(0);

    for (; i < length; b[i++] = s * volume) {
      if (!(++crush % ((bitCrush * 100) | 0))) {
        s = shape
          ? shape > 1
            ? shape > 2
              ? shape > 3
                ? shape > 4
                  ? (t / PI2 % 1 < shapeCurve / 2) * 2 - 1
                  : Math.sin(t ** 3)
                : Math.max(Math.min(Math.tan(t), 1), -1)
              : 1 - (2 * t / PI2 % 2 + 2) % 2
            : 1 - 4 * abs(Math.round(t / PI2) - t / PI2)
          : Math.sin(t);

        s =
          (repeatTime ? 1 - tremolo + tremolo * Math.sin(PI2 * i / repeatTime) : 1) *
          (shape > 4 ? s : sign(s) * abs(s) ** shapeCurve) *
          (i < attack
            ? i / attack
            : i < attack + decay
            ? 1 - ((i - attack) / decay) * (1 - sustainVolume)
            : i < attack + decay + sustain
            ? sustainVolume
            : i < length - delay
            ? ((length - i - delay) / release) * sustainVolume
            : 0);

        s = delay
          ? s / 2 + (delay > i ? 0 : (i < length - delay ? 1 : (length - i) / delay) * b[(i - delay) | 0] / 2 / volume)
          : s;

        if (filter) s = y1 = b2 * x2 + b1 * (x2 = x1) + b0 * (x1 = s) - a2 * y2 - a1 * (y2 = y1);
      }

      f = (frequency += slide += deltaSlide) * Math.cos(modulation * modOffset++);
      t += f + f * noise * ((i * i * PI2) % 2 - 1);

      if (jump && ++jump > pitchJumpTime) {
        frequency += pitchJump;
        startFrequency += pitchJump;
        jump = 0;
      }
      if (repeatTime && !(++repeat % repeatTime)) {
        frequency = startFrequency;
        slide = startSlide;
        jump ||= 1;
      }
    }

    if (samples.size >= 80) samples.delete(samples.keys().next().value);
    samples.set(key, buffer);
    return buffer;
  }

  // --- Signature Combat Foley & Foley Layers ---

  // V0078：六把兵器各自的挥空/命中/破甲/撞墙音色 + 左右声像与距离衰减
  _spatialOut(pan, gain, at = null, bus = null) {
    if (!this.ctx || !this.sfxGain) return null;
    const now = at == null ? this.ctx.currentTime : at;
    const outBus = bus || this.sfxGain;
    const g = this.ctx.createGain(); g.gain.value = gain;
    let panner = null;
    if (typeof this.ctx.createStereoPanner === "function") {
      panner = this.ctx.createStereoPanner(); panner.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(panner); panner.connect(outBus);
    } else g.connect(outBus);
    this.lastPanner = { pan: Math.max(-1, Math.min(1, pan)), gain, at: now };
    return { node: g, panner, when: now };
  }
  _spatialCtx(opts = {}) {
    const g = this.game, p = g?.player, cam = { camX: g?.camX, camY: g?.camY, viewW: g?.viewW, viewH: g?.viewH, scale: g?.camScale ?? 1 };
    return spatialParams({ x: opts.x, y: opts.y, px: opts.px ?? p?.x ?? 0, py: opts.py ?? p?.y ?? 0, camX: opts.camX ?? cam.camX ?? p?.x ?? 0, camY: opts.camY ?? cam.camY ?? p?.y ?? 0, viewW: opts.viewW ?? cam.viewW ?? 1280, viewH: opts.viewH ?? cam.viewH ?? 720, scale: opts.scale ?? cam.scale, boost: opts.boost });
  }
  playWeaponSFX(style = "arc", category = "miss", opts = {}) {
    if (category === "swing") category = "miss";
    if (!SFX_CATEGORIES.includes(category)) category = "miss";
    if (!WEAPON_SFX[style]) style = WEAPON_SFX[this.lastWeaponStyle] ? this.lastWeaponStyle : "arc";
    const preset = getWeaponPreset(style, category);
    const volScale = Number.isFinite(Number(opts.volume)) ? Math.max(0, Math.min(2, Number(opts.volume))) : 1;
    const sp = this._spatialCtx({ ...opts, boost: (category === "armorBreak" ? 1.14 : category === "hit" ? 1.05 : 1) * (opts.boost || 1) });
    const outGain = Math.max(0.01, Math.min(1.5, sp.gain * volScale));
    const entry = {
      style, category, weapon: WEAPON_SFX[style].name, pan: sp.pan, gain: +outGain.toFixed(4), baseGain: sp.gain, volumeScale: volScale, dist: sp.dist, side: sp.side,
      offscreen: sp.offscreen, screenDx: sp.screenDx, screenDy: sp.screenDy,
      preset: { wave: preset.wave, f0: preset.f0, f1: preset.f1, dur: preset.dur, noise: preset.noise, bp: preset.bp, sub: preset.sub },
      at: this.ctx ? this.ctx.currentTime : 0,
    };
    this.lastWeaponStyle = style; this.lastSpatial = sp;
    this.weaponSoundLog.push(entry); if (this.weaponSoundLog.length > 160) this.weaponSoundLog.shift();
    if (!this.ctx || this.muted) return entry;
    const ac = this.ctx, now = ac.currentTime;
    if (category === "hit" && now - (this._lastHitSfxAt ?? -1) < 0.022) return entry;
    if (category === "hit") this._lastHitSfxAt = now;
    const out = this._spatialOut(sp.pan, outGain);
    if (!out) return entry;
    const dest = out.node;
    // 主音色振荡器
    const osc = ac.createOscillator(), og = ac.createGain();
    osc.type = preset.wave;
    osc.frequency.setValueAtTime(preset.f0, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, preset.f1), now + preset.dur);
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(preset.vol * 0.55, now + Math.min(0.012, preset.dur * 0.25));
    og.gain.exponentialRampToValueAtTime(0.0005, now + preset.dur);
    osc.connect(og); og.connect(dest); osc.start(now); osc.stop(now + preset.dur + 0.04);
    // 噪声层
    const sr = ac.sampleRate || 44100;
    const buf = this._weaponNoise(sr, Math.max(1, Math.floor(sr * preset.dur)));
    const ns = ac.createBufferSource(); ns.buffer = buf;
    const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.setValueAtTime(preset.bp, now); bp.Q.value = preset.q || 2;
    const ng = ac.createGain(); ng.gain.setValueAtTime(preset.vol * preset.noise * 0.7, now); ng.gain.exponentialRampToValueAtTime(0.0005, now + preset.dur);
    ns.connect(bp); bp.connect(ng); ng.connect(dest); ns.start(now);
    // 低频冲击（命中/破甲/撞墙）
    if (preset.sub) {
      const so = ac.createOscillator(), sg = ac.createGain();
      so.type = "sine"; so.frequency.setValueAtTime(preset.sub, now); so.frequency.exponentialRampToValueAtTime(Math.max(24, preset.sub * 0.35), now + preset.dur * 1.15);
      sg.gain.setValueAtTime(0.001, now); sg.gain.linearRampToValueAtTime(preset.vol * (category === "hit" ? 0.36 : 0.55), now + 0.01); sg.gain.exponentialRampToValueAtTime(0.0005, now + preset.dur * 1.2);
      so.connect(sg); sg.connect(dest); so.start(now); so.stop(now + preset.dur * 1.25 + 0.02);
    }
    return entry;
  }
  playSlash(step = 0, combo = 0, weaponStyle = "arc", opts = {}) {
    const entry = this.playWeaponSFX(weaponStyle, "miss", { ...opts, step, combo });
    if (weaponStyle === "pistols" || weaponStyle === "whipsword") return entry; // 开枪没有挥刀的风声
    if (this.ctx && !this.muted) this._tone((step === 2 ? 320 : 460) * (1 + step * 0.06), (step === 2 ? 920 : 1280) * (1 + step * 0.06), step === 2 ? 0.14 : 0.09, weaponStyle === "lance" ? "square" : "triangle", step === 2 ? 0.16 : 0.09);
    return entry;
  }
  // 屏幕外/任意位置的危险提示：按左右声像与距离衰减
  playDirectionalDanger(kind = "warning", x = 0, y = 0, opts = {}) {
    const sp = this._spatialCtx({ ...opts, x, y, boost: (opts.boost || 1) * 1.18 });
    const entry = { kind, x, y, pan: sp.pan, gain: sp.gain, dist: sp.dist, side: sp.side, offscreen: sp.offscreen, dirX: sp.dirX, dirY: sp.dirY, source: opts.source || "", at: this.ctx ? this.ctx.currentTime : 0 };
    this.threatLog.push(entry); if (this.threatLog.length > 120) this.threatLog.shift();
    this.lastSpatial = sp;
    if (!this.ctx || this.muted) return entry;
    const ac = this.ctx, now = ac.currentTime, out = this._spatialOut(sp.pan, sp.gain, null, this.announceGain || this.sfxGain);
    if (!out) return entry;
    const dest = out.node;
    const base = kind === "bullet" ? 760 : kind === "laser" ? 320 : kind === "boss" ? 180 : 480;
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = kind === "boss" ? "sawtooth" : "triangle";
    osc.frequency.setValueAtTime(base, now); osc.frequency.exponentialRampToValueAtTime(base * (kind === "bullet" ? 0.72 : 1.9), now + 0.16);
    g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(0.34 * (sp.offscreen ? 1 : 0.72), now + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, now + 0.19);
    osc.connect(g); g.connect(dest); osc.start(now); osc.stop(now + 0.22);
    if (sp.offscreen) {
      const o2 = ac.createOscillator(), g2 = ac.createGain();
      o2.type = "sine"; o2.frequency.setValueAtTime(base * 0.5, now + 0.07);
      g2.gain.setValueAtTime(0.001, now + 0.07); g2.gain.linearRampToValueAtTime(0.22, now + 0.08); g2.gain.exponentialRampToValueAtTime(0.0005, now + 0.22);
      o2.connect(g2); g2.connect(dest); o2.start(now + 0.07); o2.stop(now + 0.25);
    }
    return entry;
  }
  playWarning(opts = {}) {
    if (opts && opts.x != null) return this.playDirectionalDanger(opts.kind || "warning", opts.x, opts.y ?? opts.py ?? 0, opts);
    this._tone(430, 880, 0.19, "triangle", 0.18);
    this.zzfx(0.25, 0, 770, 0.003, 0.04, 0.18, 0, 1, 3, 0, 260, 0.09);
  }

  playRiposte(style) {
    this.zzfx(...riposteSfx(style));
    this._subThump(175, 39, 0.17, 0.42);
  }

  playHit(crit = false, combo = 0, opts = {}) {
    const style = opts.style || this.lastWeaponStyle || "arc";
    const category = opts.category === "armorBreak" || crit ? "armorBreak" : "hit";
    const volScale = Number.isFinite(Number(opts.volume)) ? Math.max(0, Math.min(2, Number(opts.volume))) : 1;
    const entry = this.playWeaponSFX(style, category, { ...opts, crit, volume: volScale });
    if (this.ctx && !this.muted && crit) this._tone(1046 * (0.95 + soundRandom() * 0.1), 1568, 0.16, "triangle", 0.20 * volScale);
    return entry;
  }
  playParry(opts = {}) {
    const perfect = opts?.perfect === true;
    const preset = perfect ? PARRY_SOUND_PRESETS.perfect : PARRY_SOUND_PRESETS.normal;
    const freqList = [...preset.freqs];
    const info = {
      perfect, key: preset.key, brightness: preset.brightness, volume: preset.volume, attack: preset.attack,
      freqs: freqList, partials: freqList.length, maxFreq: Math.max(...freqList),
      avgFreq: Math.round(freqList.reduce((a, b) => a + b, 0) / freqList.length),
      sub: { ...preset.sub }, snap: { ...preset.snap }, highTone: preset.highTone ? { ...preset.highTone } : null,
      at: this.ctx ? this.ctx.currentTime : 0,
    };
    this.lastParryInfo = info;
    if (!Array.isArray(this.parryLog)) this.parryLog = [];
    this.parryLog.push(info);
    if (this.parryLog.length > 60) this.parryLog.shift();
    if (!this.ctx || this.muted) return info;
    const now = this.ctx.currentTime;
    if (now - (this._lastParrySfxAt ?? -1) < 0.022) return info;
    this._lastParrySfxAt = now;
    // Signature Sekiro/Furi metallic "SHING!!" bell partials（完美弹反：更高更亮五重泛音）
    freqList.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * preset.freqFall, now + preset.release - 0.03);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(preset.volume / (idx * preset.gainStep + 1), now + preset.attack);
      g.gain.exponentialRampToValueAtTime(0.0008, now + preset.release - idx * preset.releaseStep);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + preset.stopPad);
    });
    // Sub punch + bright snap
    this._subThump(preset.sub.f0, preset.sub.f1, preset.sub.dur, preset.sub.vol);
    this.zzfx(preset.snap.vol, 0.03, preset.snap.freq, 0.002, 0.03, preset.snap.dur, 2, 1.2, 8, 0, preset.snap.jump, 0.02, 0, preset.snap.noise);
    if (preset.highTone) this._tone(preset.highTone.f0, preset.highTone.f1, preset.highTone.dur, "triangle", preset.highTone.vol);
    return info;
  }

  // 架刀挡住：金属相碰。越累声音越闷（tired 0 到 1）
  playGuard(tired = 0) {
    if (!this.ctx || this.muted) return;
    const bright = 1 - tired * 0.45;
    this._tone(1850 * bright, 1240 * bright, 0.16, "triangle", 0.2);
    this._tone(2760 * bright, 2300 * bright, 0.1, "sine", 0.1 * bright);
    this._subThump(170 - tired * 50, 60, 0.12, 0.34 + tired * 0.2);
  }

  // 战锤蓄力每上一级响一声，越来越高；砸下去是闷雷
  playQuakeCharge(level) { if (this.ctx && !this.muted) this._tone(220 * level, 330 * level, 0.16, "triangle", 0.16); }
  playQuake(level) {
    if (!this.ctx || this.muted) return;
    this._subThump(120 - level * 20, 26, 0.3 + level * 0.12, 0.6 + level * 0.14);
    this.zzfx(0.7 + level * 0.25, 0.05, 90 - level * 14, 0.01, 0.06, 0.28 + level * 0.1, 4, 2.2, -2, 0, 0, 0, 0, 1.2);
  }

  // 链锯轰油门：低吼着往上拉
  playRev() {
    if (!this.ctx || this.muted) return;
    this._tone(78, 210, 0.3, "sawtooth", 0.2);
    this._tone(156, 330, 0.22, "square", 0.07);
    this._subThump(110, 40, 0.2, 0.42);
  }

  playGuardReady() { if (this.ctx && !this.muted) this._tone(1320, 1760, 0.14, "sine", 0.07); }

  playParryWhiff() {
    this.zzfx(0.35, 0.05, 520, 0.004, 0.01, 0.07, 1, 1.2, -10, 0, 0, 0, 0, 0.1);
  }

  playDash(perfect = false) {
    if (!this.ctx || this.muted) return;
    if (perfect) {
      // Dramatic bullet-time bass drop + crystalline chime
      this._subThump(220, 36, 0.34, 0.62);
      this._tone(880, 1760, 0.28, "sine", 0.26);
      this.zzfx(...GRAZE_SFX);
    } else {
      this.zzfx(...DASH_SFX);
    }
  }

  playKill(isBoss = false, opts = {}) {
    const volScale = Number.isFinite(Number(opts.volume)) ? Math.max(0, Math.min(2, Number(opts.volume))) : 1;
    this.lastKillInfo = { isBoss: !!isBoss, volume: volScale, at: this.ctx ? this.ctx.currentTime : 0 };
    if (!this.ctx || this.muted) return;
    if (!isBoss && this.ctx.currentTime - this.lastKill < 0.03) return;
    this.lastKill = this.ctx.currentTime;
    if (isBoss) {
      this._subThump(140, 24, 0.85, 0.85 * volScale);
      this.zzfx(1.3 * volScale, 0.04, 160, 0.02, 0.18, 0.65, 4, 2.2, -4, 0, -40, 0.1, 0, 0.9, 0, 0.2, 0.12, 0.8);
      setTimeout(() => this._tone(523, 1046, 0.45, "triangle", 0.25 * volScale), 180);
      setTimeout(() => this._tone(659, 1318, 0.45, "triangle", 0.25 * volScale), 310);
      setTimeout(() => this._tone(784, 1568, 0.65, "triangle", 0.28 * volScale), 440);
    } else {
      this.zzfx(0.85 * volScale, 0.08, 220, 0.005, 0.03, 0.19, 4, 1.8, -8, 0, 90, 0.04, 0, 0.65, 0, 0.1, 0.04, 0.65);
      this._subThump(120, 34, 0.16, 0.38 * volScale);
    }
  }

  playLightning() {
    this.zzfx(0.65, 0.12, 1280, 0.002, 0.03, 0.13, 2, 2.1, -24, 0, 220, 0.02, 0.03, 0.85, 0, 0.25);
  }

  playUlt() {
    if (!this.ctx || this.muted) return;
    this._subThump(190, 28, 0.6, 0.85);
    this.zzfx(1.2, 0.03, 180, 0.02, 0.16, 0.48, 2, 1.7, 14, -4, 380, 0.09, 0, 0.6, 0, 0.12, 0.08, 0.85);
  }

  playGun(big = false) {
    if (!this.ctx || this.muted) return;
    this._subThump(big ? 190 : 150, 44, big ? 0.16 : 0.07, big ? 0.5 : 0.24);
    this.zzfx(big ? 0.7 : 0.4, 0.05, big ? 170 : 260, 0, 0.02, big ? 0.16 : 0.07, 4, 1.6, -6, 0, 0, 0, 0, 1.3);
  }
  // 打空了：咔哒一声；装好：两声上膛，掐准的更亮
  playGunEmpty() { if (this.ctx && !this.muted) this.zzfx(0.3, 0.02, 520, 0, 0.01, 0.05, 1, 1.4, -18, 0, 0, 0, 0, 0.5); }
  playGunLoad(sharp) {
    if (!this.ctx || this.muted) return;
    this.zzfx(0.34, 0.02, 380, 0, 0.02, 0.06, 1, 1.6, 9, 0, 240, 0.04, 0, 0.5);
    if (sharp) this._tone(1320, 1980, 0.16, "triangle", 0.16);
  }

  // 鞭子破空：先呼一声，末了啪一下
  playWhip(big = false) {
    if (!this.ctx || this.muted) return;
    this.zzfx(big ? 0.34 : 0.24, 0.05, 240, 0.02, 0.05, 0.1, 4, 1.4, 11, 0, 0, 0, 0, 1.1);
    this.zzfx(big ? 0.5 : 0.32, 0.04, big ? 1250 : 1600, 0.1, 0.004, 0.05, 1, 1.9, -30, 0, 0, 0, 0, 0.7);
  }

  // 飞剑归来：几把就响几声，一声比一声高
  playSwordCall(count = 1) {
    if (!this.ctx || this.muted) return;
    for (let i = 0; i < Math.min(4, count); i++) this.zzfx(0.26, 0.02, 900 + i * 210, i * 0.045, 0.02, 0.18, 1, 1.5, 7, 0, 0, 0, 0, 0.12);
  }

  // 巨剑的剑尖在地上拖着走：很轻的一声
  playBladeDrag() {
    if (!this.ctx || this.muted) return;
    this.zzfx(0.1, 0.12, 74, 0.05, 0.1, 0.16, 4, 0.7, -0.6, 0, 0, 0, 0, 1.6);
  }

  // V0028 受伤手感：掉血瞬间音乐断 0.1 秒，然后恢复
  cutMusicForGap(durationSec = 0.1, opts = {}) {
    const durationMs = Math.max(1, Math.round((Number(durationSec) || 0.1) * 1000));
    const now = nowMs();
    const base = Number.isFinite(Number(this.bgmBaseGain)) ? Number(this.bgmBaseGain) : 0.30;
    const ctxNow = this.ctx ? this.ctx.currentTime : 0;
    const rec = {
      at: now, durationMs, durationSec: durationMs / 1000,
      gainBefore: base, gainDuring: 0, restoreGain: base,
      ctxTime: +ctxNow.toFixed(4), reason: opts?.reason || "hurt", active: true,
      count: (this.musicGapCount || 0) + 1,
    };
    if (this.ctx && this.bgmGain) {
      try {
        const g = this.bgmGain.gain;
        g.cancelScheduledValues(ctxNow);
        g.setValueAtTime(g.value, ctxNow);
        g.linearRampToValueAtTime(0, ctxNow + 0.004);
        g.setValueAtTime(0, ctxNow + durationMs / 1000);
        g.linearRampToValueAtTime(base, ctxNow + durationMs / 1000 + 0.015);
      } catch {}
    }
    this.musicGapCount = (this.musicGapCount || 0) + 1;
    this.musicGap = { ...rec, endsAtMs: now + durationMs, endsAtCtx: ctxNow + durationMs / 1000 + 0.012 };
    this.lastMusicGap = rec;
    if (!Array.isArray(this.musicGapLog)) this.musicGapLog = [];
    this.musicGapLog.push({ ...rec });
    if (this.musicGapLog.length > 40) this.musicGapLog.shift();
    clearTimeout(this._musicGapTimer);
    this._musicGapTimer = setTimeout(() => { this.endMusicGap("timer"); }, durationMs + 16);
    return rec;
  }
  endMusicGap(reason = "restore") {
    if (!this.musicGap || !this.musicGap.active) return false;
    this.musicGap.active = false;
    this.musicGap.endedAtMs = nowMs();
    this.musicGap.endedReason = reason;
    if (this.ctx && this.bgmGain) {
      try {
        const g = this.bgmGain.gain;
        g.cancelScheduledValues(this.ctx.currentTime);
        g.value = Number(this.bgmBaseGain) || 0.30;
        g.setValueAtTime(Number(this.bgmBaseGain) || 0.30, this.ctx.currentTime);
      } catch {}
    }
    if (this.lastMusicGap) this.lastMusicGap = { ...this.musicGap };
    return true;
  }
  getMusicGapState() {
    const active = !!(this.musicGap && this.musicGap.active && nowMs() < (this.musicGap.endsAtMs || 0));
    return {
      active, count: this.musicGapCount || 0, gapMs: this.musicGap?.durationMs ?? 0,
      gain: this.bgmGain ? Number(this.bgmGain.gain.value) : null,
      gainDuring: 0, restoreGain: Number(this.bgmBaseGain) || 0.30,
      last: this.musicGap ? { ...this.musicGap } : null,
      log: Array.isArray(this.musicGapLog) ? this.musicGapLog.slice(-8).map(r => ({ ...r })) : [],
    };
  }
  // V0028 受伤心跳：一声 lub-dub 低频双搏
  playHeartbeat(opts = {}) {
    const lubHz = Number(opts.lubHz) || 64;
    const dubHz = Number(opts.dubHz) || 50;
    const gain = Number.isFinite(Number(opts.gain)) ? Number(opts.gain) : 0.58;
    const gapSec = Number.isFinite(Number(opts.gapSec)) ? Number(opts.gapSec) : 0.14;
    const durationSec = Number.isFinite(Number(opts.durationSec)) ? Number(opts.durationSec) : 0.42;
    const source = opts.source || "heartbeat";
    const rec = {
      kind: "hurtHeartbeat", source, thumps: 2, lubHz, dubHz, gapSec, durationSec, gain,
      at: nowMs(), ctxTime: this.ctx ? +this.ctx.currentTime.toFixed(4) : 0,
      count: (this.heartbeatCount || 0) + 1,
    };
    this.heartbeatCount = (this.heartbeatCount || 0) + 1;
    this.lastHeartbeatInfo = rec;
    if (!Array.isArray(this.heartbeatLog)) this.heartbeatLog = [];
    this.heartbeatLog.push(rec);
    if (this.heartbeatLog.length > 40) this.heartbeatLog.shift();
    if (!this.ctx || this.muted) return { ...rec };
    const out = this.bodyGain || this.sfxGain || this.master;
    if (!out) return { ...rec };
    const c = this.ctx;
    const now = c.currentTime;
    const thump = (f0, f1, when, vol, dur) => {
      try {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f0, when);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), when + dur * 0.82);
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(vol, when + 0.016);
        g.gain.exponentialRampToValueAtTime(0.0008, when + dur);
        osc.connect(g); g.connect(out);
        osc.start(when); osc.stop(when + dur + 0.015);
      } catch {}
    };
    thump(lubHz, lubHz * 0.58, now, gain, 0.17);
    thump(dubHz, dubHz * 0.55, now + gapSec, gain * 0.68, 0.20);
    return { ...rec };
  }
  playPlayerHurt() {
    this._subThump(160, 32, 0.26, 0.72);
    this.zzfx(1.0, 0.05, 130, 0.005, 0.05, 0.22, 3, 2.0, -10, 0, -60, 0.04, 0, 0.7, 0, 0.25);
  }

  playEnemyShoot(opts = {}) {
    if (opts && opts.x != null) return this.playDirectionalDanger("bullet", opts.x, opts.y ?? 0, opts);
    this.zzfx(0.32, 0.08, 520, 0.003, 0.01, 0.08, 2, 1.3, -16, 0, 0, 0, 0, 0.1);
  }

  playLaser(opts = {}) {
    if (opts && opts.x != null) return this.playDirectionalDanger("laser", opts.x, opts.y ?? 0, opts);
    this.zzfx(0.75, 0.04, 360, 0.02, 0.18, 0.25, 2, 1.9, -4, 0, 0, 0, 0, 0.45, 8);
  }

  playWallSlam(styleOrOpts = {}, maybeOpts = null) {
    const opts = typeof styleOrOpts === "string" ? { ...(maybeOpts || {}), style: styleOrOpts } : (styleOrOpts || {});
    const style = opts.style || this.lastWeaponStyle || "arc";
    return this.playWeaponSFX(style, "wall", opts);
  }

  playUpgradePick() {
    if (!this.ctx || this.muted) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      setTimeout(() => this._tone(f, f * 1.01, 0.18, "triangle", 0.2), idx * 55);
    });
  }

  playBossRoar() {
    this._subThump(115, 26, 0.65, 0.78);
    this.zzfx(1.0, 0.04, 110, 0.05, 0.22, 0.42, 2, 2.3, -2, 0, -28, 0.15, 0, 0.55, 6);
  }

  playBarrelBoom() {
    if (!this.ctx || this.muted) return;
    this._subThump(155, 24, 0.48, 0.82);
    this.zzfx(1.15, 0.05, 145, 0.004, 0.1, 0.36, 4, 2.1, -9, 0, -45, 0.06, 0, 0.9, 0, 0.18, 0.05, 0.75);
  }

  playShieldBreak(styleOrOpts = {}, maybeOpts = null) {
    const opts = typeof styleOrOpts === "string" ? { ...(maybeOpts || {}), style: styleOrOpts } : (styleOrOpts || {});
    const style = opts.style || this.lastWeaponStyle || "arc";
    const entry = this.playWeaponSFX(style, "armorBreak", opts);
    if (this.ctx && !this.muted) this._tone(1320, 440, 0.26, "triangle", 0.22);
    return entry;
  }

  playExecute() {
    if (!this.ctx || this.muted) return;
    this._subThump(170, 32, 0.26, 0.66);
    this._tone(784, 1568, 0.22, "triangle", 0.28);
    setTimeout(() => this._tone(1174, 2349, 0.24, "sine", 0.22), 55);
  }

  playSynergy() {
    if (!this.ctx || this.muted) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, idx) => {
      setTimeout(() => this._tone(f, f * 1.015, 0.26, "triangle", 0.24), idx * 62);
    });
    this._subThump(180, 46, 0.38, 0.55);
  }

  playPickup(isHeal = false) {
    if (!this.ctx || this.muted) return;
    if (isHeal) {
      this._tone(587, 880, 0.16, "sine", 0.2);
      setTimeout(() => this._tone(880, 1174, 0.2, "triangle", 0.2), 70);
    } else {
      this._tone(987 + soundRandom() * 140, 1480, 0.09, "sine", 0.14);
    }
  }

  playAchievement() {
    if (!this.ctx || this.muted) return;
    [659.25, 880, 1318.5].forEach((f, idx) => {
      setTimeout(() => this._tone(f, f, 0.22, "triangle", 0.22), idx * 75);
    });
  }

  _subThump(f0, f1, dur, vol) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const safeVol = Math.max(0.0012, Number(vol) || 0.0012);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(Math.max(20, f0), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(safeVol, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  _tone(f0, f1, dur, type, vol, bus = null) { this._toneBus(f0, f1, dur, type, vol, bus || this.sfxGain); }

  // --- Original Starblade Theme Sequencer (V0071: Title / Explore / Battle / Boss arrangements) ---
  startBgm(mode = null) {
    this.unlock();
    if (mode) this.setMusicMode(mode);
    if (!this.ctx) return;
    const targetMode = mode || this.musicMode || "title";
    this.bgmRunning = true;
    if (this.iceSea?.running) this.iceSea.stop();
    if (targetMode === "title") {
      // 同步拉起 theme 状态兼容 V0071 状态检查；未开门真实 .m4a 解码就绪后由 cinematic 接管并停掉合成器
      this.theme.start("title");
      this.cinematic?.playTitle?.();
      this.layers?.configure({ bpm: this.theme.bpm, origin: this.ctx.currentTime + 0.04 });
      this.layers?.reset({ explore: false, combat: false, lowHp: false });
      return;
    }
    // 从标题进入游戏时播放推门星光过门桥并等功率柔滑淡出标题曲
    this.cinematic?.leaveTitle?.({ bridge: true, fadeSec: 1.35 });
    // 若外部测试或主题预览直接调用 startBgm 切换合成编曲，先让真实音轨（含加载中）退场避免两套音乐重叠或回杀
    if (this.game?.world?.score?.on || this.game?.world?.score?.token) this.game.world.score.leave();
    this.theme.start(this.musicMode);
    // 主题编曲与分层网格从小节线同一起点出发
    this.layers?.configure({ bpm: this.theme.bpm, origin: this.ctx.currentTime + 0.04 });
    this.layers?.reset({ explore: targetMode === "explore", combat: targetMode !== "explore", lowHp: false });
  }

  stopBgm() {
    this.bgmRunning = false;
    this.theme.stop();
    this.cinematic?.leaveTitle?.({ bridge: false, fadeSec: 0.45 });
    if (this.iceSea?.running) this.iceSea.stop();
  }
}
