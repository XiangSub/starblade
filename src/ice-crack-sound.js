// V0174 冰裂颗粒声：裂纹越多，声音越密。
// 冰面裂纹场 + 颗粒化冰裂声引擎：每道裂纹按密度生成 3~12ms 高频噪声/晶体颗粒，裂纹越多颗粒速率越高、间隔越短。
import { iconSvg } from "./icons.js";

export const ICE_CRACK_MAX = 24;
export const ICE_CRACK_SAVE_KEY = "starblade_ice_cracks_v1";

export function createIceCrackField() {
  return { cracks: [], nextId: 1, stress: 0, totalCracks: 0 };
}
export function addIceCrack(field, opts = {}) {
  if (!field || !Array.isArray(field.cracks)) return null;
  if (field.cracks.length >= ICE_CRACK_MAX) return field.cracks[field.cracks.length - 1] || null;
  const id = field.nextId || (field.cracks.length + 1);
  const crack = {
    id,
    x: Number(opts.x) || 0, y: Number(opts.y) || 0,
    size: Math.max(4, Math.min(60, Number(opts.size) || 18)),
    angle: Number.isFinite(Number(opts.angle)) ? Number(opts.angle) : ((id * 1.618) % 6.283),
    severity: Math.max(0.1, Math.min(1, Number(opts.severity) || 0.5)),
    createdAt: Date.now(),
  };
  field.cracks.push(crack);
  field.nextId = id + 1;
  field.totalCracks = (field.totalCracks || 0) + 1;
  return crack;
}
export function resetIceCrackField(field) {
  if (!field) return;
  field.cracks.length = 0; field.stress = 0; field.nextId = 1; field.totalCracks = 0;
}
export function iceCrackDensity(count) {
  return Math.max(0, Math.min(1, (Number(count) || 0) / ICE_CRACK_MAX));
}
export function crackleRate(crackCount) {
  const c = Math.max(0, Math.floor(Number(crackCount) || 0));
  if (c <= 0) return 0;
  return Math.min(20, +(c * 0.8).toFixed(3));
}
export function crackleAverageGap(crackCount) {
  const r = crackleRate(crackCount);
  return r > 0 ? +(1 / r).toFixed(4) : Infinity;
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
export function generateCrackleGrains({ crackCount = 0, duration = 1, seed = 1, fieldCracks = null } = {}) {
  const count = Math.max(0, Math.floor(Number(crackCount) || 0));
  const dur = Math.max(0.05, Number(duration) || 1);
  if (count <= 0) return [];
  const rate = crackleRate(count);
  const total = Math.max(0, Math.round(rate * dur));
  const density = iceCrackDensity(count);
  const rng = mulberry32((Number(seed) || 1) ^ (count * 2654435761));
  const grains = [];
  for (let i = 0; i < total; i++) {
    const slot = dur / total;
    const t = (i + 0.15 + rng() * 0.7) * slot;
    const durMs = +((3.2 + 7.8 * (1 - density)) * (0.72 + rng() * 0.56)).toFixed(1);
    const freq = Math.round(1650 + rng() * 2500 + density * 1150);
    const gain = +((0.13 + rng() * 0.2) * (0.62 + density * 0.62)).toFixed(3);
    const crackList = Array.isArray(fieldCracks) && fieldCracks.length ? fieldCracks : null;
    const crack = crackList ? crackList[Math.min(crackList.length - 1, Math.floor(rng() * crackList.length))] : null;
    let pan = rng() * 1.8 - 0.9;
    if (crack && Number.isFinite(Number(crack.x))) pan = Math.max(-1, Math.min(1, (Number(crack.x) - (Number(crack.y) || 0)) / 260));
    grains.push({
      index: i, t: +t.toFixed(4), durMs, freq, gain, pan: +pan.toFixed(3),
      density: +density.toFixed(3), crackCount: count, rate,
      crackId: crack?.id ?? null,
    });
  }
  return grains;
}
export function iceCrackStats(crackCount) {
  const c = Math.max(0, Math.min(ICE_CRACK_MAX, Math.floor(Number(crackCount) || 0)));
  return {
    crackCount: c, max: ICE_CRACK_MAX, density: +iceCrackDensity(c).toFixed(3),
    rate: crackleRate(c), avgGap: crackleAverageGap(c) === Infinity ? null : crackleAverageGap(c),
    grainsPerSecond: crackleRate(c), grainsPerMinute: Math.round(crackleRate(c) * 60),
    label: c <= 0 ? "冰面完整" : c < 6 ? "零星冰裂" : c < 14 ? "冰裂蔓延" : "密布冰裂",
  };
}

export class IceCrackAudioEngine {
  constructor(sound) {
    this.sound = sound;
    this.crackCount = 0;
    this.running = false;
    this.timer = null;
    this.nextGrainAt = 0;
    this.grainsLog = [];
    this.previewLog = [];
    this.nextId = 1;
    this.pannerCount = 0;
    this.nodesCreated = 0;
    this.noiseBuffer = null;
    this._seed = 0x51ce0001;
    this._rng = mulberry32(this._seed);
  }
  _unlock() {
    const a = this.sound;
    if (!a) return null;
    try { a.unlock?.(); } catch {}
    return a.ctx && a.sfxGain ? a : null;
  }
  _noise(ac) {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ac.sampleRate) return this.noiseBuffer;
    const len = Math.round((ac.sampleRate || 44100) * 0.5);
    const buf = ac.createBuffer(1, len, ac.sampleRate || 44100);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      d[i] = (Math.random() * 2 - 1) * (0.4 + 0.6 * (1 - t));
    }
    this.noiseBuffer = buf;
    return buf;
  }
  setCrackCount(n) {
    this.crackCount = Math.max(0, Math.min(ICE_CRACK_MAX, Math.floor(Number(n) || 0)));
    return { crackCount: this.crackCount, rate: crackleRate(this.crackCount), ...iceCrackStats(this.crackCount) };
  }
  _logGrain(grain, extra = {}) {
    const ac = this.sound?.ctx;
    const entry = {
      id: this.nextId++, at: ac?.currentTime ?? 0, t: grain.t ?? 0, durMs: grain.durMs,
      freq: grain.freq, gain: grain.gain, pan: grain.pan, crackCount: this.crackCount,
      rate: crackleRate(this.crackCount), ...extra,
    };
    this.grainsLog.push(entry);
    if (this.grainsLog.length > 180) this.grainsLog.splice(0, this.grainsLog.length - 180);
    return entry;
  }
  _scheduleGrain(t, grain) {
    const a = this._unlock();
    if (!a) return false;
    const ac = a.ctx;
    const dur = Math.max(0.003, (grain.durMs || 6) / 1000);
    const src = ac.createBufferSource();
    src.buffer = this._noise(ac);
    const offset = Math.min(0.4, Math.random() * 0.36);
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(grain.freq || 2600, t);
    bp.Q.value = 1.25;
    const hp = ac.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 950;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime((grain.gain || 0.2) * 0.9, t + 0.0018);
    g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    const panner = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (panner) { panner.pan.setValueAtTime(grain.pan || 0, t); this.pannerCount++; }
    // 冰晶泛音：颗粒越密/越强，高频冰晶点越亮
    const ping = ac.createOscillator(); ping.type = "triangle";
    ping.frequency.setValueAtTime(Math.min(5200, (grain.freq || 2600) * 1.12), t);
    const pg = ac.createGain();
    pg.gain.setValueAtTime(0.0001, t);
    pg.gain.linearRampToValueAtTime((grain.gain || 0.2) * 0.22, t + 0.002);
    pg.gain.exponentialRampToValueAtTime(0.0004, t + dur + 0.01);
    src.connect(bp); bp.connect(hp); hp.connect(g);
    ping.connect(pg); pg.connect(g);
    if (panner) { g.connect(panner); panner.connect(a.sfxGain); } else g.connect(a.sfxGain);
    src.start(t, offset, Math.min(0.48, dur + 0.03));
    ping.start(t); ping.stop(t + dur + 0.03);
    this.nodesCreated += 2;
    return true;
  }
  _nextGap() {
    const rate = crackleRate(this.crackCount);
    if (rate <= 0) return 0.25;
    const u = Math.max(1e-6, this._rng());
    return Math.min(1.5, -Math.log(u) / rate);
  }
  start() {
    const a = this._unlock();
    if (!a) return false;
    if (this.running) return true;
    this.running = true;
    this.nextGrainAt = a.ctx.currentTime + 0.03;
    this.timer = setInterval(() => this._schedule(), 25);
    this._schedule();
    return true;
  }
  stop() {
    this.running = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }
  _schedule() {
    const a = this._unlock();
    if (!this.running || !a || a.ctx.state !== "running") return;
    const ac = a.ctx;
    const look = ac.currentTime + 0.14;
    let guard = 0;
    while (this.nextGrainAt <= look && guard++ < 24) {
      if (this.crackCount > 0 && !a.muted) {
        const density = iceCrackDensity(this.crackCount);
        const grain = {
          durMs: (3.2 + 7.8 * (1 - density)) * (0.75 + this._rng() * 0.5),
          freq: Math.round(1650 + this._rng() * 2500 + density * 1150),
          gain: (0.13 + this._rng() * 0.2) * (0.62 + density * 0.62),
          pan: this._rng() * 1.8 - 0.9,
        };
        if (this._scheduleGrain(this.nextGrainAt, grain)) this._logGrain(grain, { source: "stream" });
      }
      this.nextGrainAt += this._nextGap();
    }
  }
  playPreview(crackCount = this.crackCount, duration = 0.9, seed = 0x174 + (Number(crackCount) || 0) * 13) {
    const a = this._unlock();
    this.setCrackCount(crackCount);
    if (!a) return { ok: false, reason: "no_audio", crackCount: this.crackCount, grains: 0, rate: crackleRate(this.crackCount) };
    const grains = generateCrackleGrains({ crackCount: this.crackCount, duration, seed });
    const t0 = a.ctx.currentTime + 0.03;
    if (!a.muted) {
      for (const gr of grains) {
        const when = Math.max(a.ctx.currentTime + 0.005, t0 + gr.t);
        if (this._scheduleGrain(when, gr)) this._logGrain(gr, { source: "preview", preview: true });
      }
    } else {
      for (const gr of grains) this._logGrain(gr, { source: "preview", preview: true, muted: true });
    }
    const entry = { crackCount: this.crackCount, rate: crackleRate(this.crackCount), grains: grains.length, duration, seed };
    this.previewLog.push(entry);
    if (this.previewLog.length > 30) this.previewLog.shift();
    return { ok: true, ...entry };
  }
  triggerCrack(severity = 0.5, pan = 0) {
    const a = this._unlock();
    if (!a) return null;
    const t = a.ctx.currentTime + 0.01;
    const grains = [];
    const count = 2 + Math.round(severity * 3);
    for (let i = 0; i < count; i++) {
      const g = {
        durMs: (6 + (1 - severity) * 9) * (0.8 + this._rng() * 0.4),
        freq: Math.round(2100 + this._rng() * 2500),
        gain: 0.22 + severity * 0.22,
        pan,
      };
      if (!a.muted) this._scheduleGrain(t + i * 0.022, g);
      grains.push(this._logGrain(g, { source: "trigger" }));
    }
    return { grains: grains.length, crackCount: this.crackCount, rate: crackleRate(this.crackCount) };
  }
  getDiagnostics() {
    const previews = this.grainsLog.filter(g => g.source === "preview");
    return {
      crackCount: this.crackCount, rate: crackleRate(this.crackCount), density: +iceCrackDensity(this.crackCount).toFixed(3),
      running: this.running, grainsLogged: this.grainsLog.length, nodesCreated: this.nodesCreated, pannerCount: this.pannerCount,
      previewLog: this.previewLog.map(p => ({ ...p })),
      lastGrains: this.grainsLog.slice(-6).map(g => ({ ...g })),
      previewGrains: previews.length,
    };
  }
}

const CRACK_CSS = `
.sbic-panel{margin-top:12px;padding:11px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(9,20,34,.86),rgba(8,12,22,.92));border:1px solid rgba(165,243,255,.26);}
.sbic-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;}
.sbic-title{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:900;color:#dffaff;}
.sbic-title .ic{width:16px;height:16px;}
.sbic-sub{font-size:10px;color:#8aa0c0;}
.sbic-btns{display:flex;align-items:center;gap:5px;flex-wrap:wrap;}
.sbic-btn{padding:5px 9px;border-radius:8px;border:1px solid rgba(165,243,255,.3);background:rgba(125,211,252,.08);color:#dff6ff;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbic-btn:hover{border-color:#a5f3ff;background:rgba(125,211,252,.18);}
.sbic-btn.on{border-color:#a5f3ff;background:rgba(165,243,255,.24);box-shadow:0 0 12px rgba(125,211,252,.25);}
.sbic-btn.warn{border-color:rgba(255,160,180,.46);background:rgba(255,120,150,.12);color:#ffd8e0;}
.sbic-btn.ghost{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.15);color:#b9cbe4;}
.sbic-meter{display:flex;align-items:center;gap:9px;margin-top:7px;flex-wrap:wrap;}
.sbic-bar{position:relative;flex:1;min-width:160px;height:12px;border-radius:999px;background:rgba(255,255,255,.06);overflow:hidden;border:1px solid rgba(125,211,252,.16);}
.sbic-bar i{display:block;height:100%;width:0%;background:linear-gradient(90deg,#38f2ff,#a5f3ff,#ffffff);box-shadow:0 0 12px rgba(125,211,252,.45);transition:width .15s ease;}
.sbic-stat{font:800 10px/1.5 ui-monospace,Menlo,monospace;color:#9cc7e8;}
.sbic-stat b{color:#fff3c4;}
.sbic-status{margin-top:6px;font-size:10.5px;line-height:1.45;color:#cfe3ff;}
.sbic-status b{color:#fff3c4;}
`;

export class IceCrackMode {
  constructor(game) {
    this.game = game;
    this.field = createIceCrackField();
    this.engine = new IceCrackAudioEngine(game?.audio);
    this._manualRunning = false;
    this._autoOnIce = false;
    this._lastStatus = "";
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_ICE_CRACK__ = this;
  }
  _injectStyles() {
    if (document.getElementById("ice-crack-style")) return;
    const st = document.createElement("style");
    st.id = "ice-crack-style";
    st.textContent = CRACK_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    this.game?.events?.on?.("step", ({ realDt, dt } = {}) => this._onGameStep(Number(realDt ?? dt) || 0.016));
  }
  _onGameStep(dt) {
    const p = this.game?.player;
    if (!p) return;
    const slide = Math.hypot(Number(p.__iceSlideX) || 0, Number(p.__iceSlideY) || 0);
    const moving = Math.hypot(Number(p.vx) || 0, Number(p.vy) || 0);
    const onIce = !!p.onIceSheet || slide > 18;
    if (!onIce) {
      if (this._autoOnIce && !this._manualRunning) {
        this.engine.stop();
        this._autoOnIce = false;
        this._lastStatus = "离开冰面：颗粒声停止，裂纹仍留在冰面上。";
        this.rerenderPanel();
      }
      return;
    }
    const speed = Math.max(slide, moving);
    const stressRate = 0.35 + Math.min(2.4, speed / 280);
    this.field.stress += Math.max(0, dt) * stressRate;
    let added = 0;
    while (this.field.stress >= 1 && this.field.cracks.length < ICE_CRACK_MAX) {
      this.field.stress -= 1;
      const ang = this.field.cracks.length * 1.618 + 0.4;
      const crack = addIceCrack(this.field, {
        x: (p.x || 0) + Math.cos(ang) * (18 + (this.field.cracks.length % 5) * 12),
        y: (p.y || 0) + Math.sin(ang) * (12 + (this.field.cracks.length % 4) * 9),
        size: 14 + (this.field.cracks.length % 4) * 6,
        angle: ang, severity: Math.min(1, 0.35 + speed / 560),
      });
      if (crack) added++;
      this.engine.setCrackCount(this.field.cracks.length);
    }
    if (this.field.cracks.length > 0) {
      if (added > 0) this.engine.triggerCrack(Math.min(1, 0.35 + speed / 520), Math.max(-1, Math.min(1, (p.x - (p.__prevIceX ?? p.x)) / 90)));
      if (!this.engine.running && !this._manualRunning) {
        this.engine.setCrackCount(this.field.cracks.length);
        this.engine.start();
        this._autoOnIce = true;
      }
      if (this.engine.running) this.engine.setCrackCount(this.field.cracks.length);
      this._lastStatus = `冰面滑行：裂纹 ${this.field.cracks.length}/${ICE_CRACK_MAX} · 颗粒速率 ${crackleRate(this.field.cracks.length).toFixed(1)}/s（裂纹越多声音越密）。`;
      this.rerenderPanel();
    }
  }
  setCrackCount(count, { preview = false, source = "ui" } = {}) {
    const target = Math.max(0, Math.min(ICE_CRACK_MAX, Math.floor(Number(count) || 0)));
    this.field.cracks.length = 0;
    for (let i = 0; i < target; i++) {
      const ang = i * 1.618 + 0.4;
      addIceCrack(this.field, { x: Math.cos(ang) * (20 + (i % 5) * 15), y: Math.sin(ang) * (14 + (i % 4) * 11), size: 14 + (i % 4) * 6, angle: ang, severity: 0.4 + (i % 5) * 0.12 });
    }
    this.field.stress = 0;
    this.engine.setCrackCount(target);
    let previewRes = null;
    if (preview && target > 0) {
      previewRes = this.engine.playPreview(target, 0.9);
      this._lastStatus = `冰裂颗粒预览：${target} 道裂纹 · 密度 ${Math.round(iceCrackDensity(target) * 100)}% · 颗粒速率 ${crackleRate(target).toFixed(1)}/s · 本次调度 ${previewRes.grains} 粒。`;
    } else if (target <= 0) {
      this._lastStatus = "冰面完整：暂无裂纹，颗粒声静止。";
    } else {
      this._lastStatus = `裂纹 ${target}/${ICE_CRACK_MAX} · 颗粒速率 ${crackleRate(target).toFixed(1)}/s（每 ${(1 / crackleRate(target)).toFixed(2)} 秒一粒）。`;
    }
    if (source === "game") this._autoOnIce = true;
    this.rerenderPanel();
    return previewRes || { crackCount: target, rate: crackleRate(target), ...iceCrackStats(target) };
  }
  addCrack() {
    if (this.field.cracks.length >= ICE_CRACK_MAX) {
      this._lastStatus = `冰面裂纹已满 ${ICE_CRACK_MAX}/${ICE_CRACK_MAX}，颗粒声达到最高密度 ${crackleRate(ICE_CRACK_MAX).toFixed(1)}/s。`;
      this.rerenderPanel();
      return null;
    }
    const crack = addIceCrack(this.field, {
      x: Math.cos(this.field.cracks.length * 0.9) * 120, y: Math.sin(this.field.cracks.length * 0.9) * 80,
      size: 18 + (this.field.cracks.length % 4) * 6, severity: 0.65,
    });
    this.engine.setCrackCount(this.field.cracks.length);
    const res = this.engine.triggerCrack(0.7, Math.cos(this.field.cracks.length) * 0.6);
    this._lastStatus = `新增一道裂纹（${this.field.cracks.length}/${ICE_CRACK_MAX}）· 颗粒速率升至 ${crackleRate(this.field.cracks.length).toFixed(1)}/s · 触发 ${res?.grains || 0} 粒。`;
    this.rerenderPanel();
    return { crack, res };
  }
  resetCracks() {
    resetIceCrackField(this.field);
    this.engine.setCrackCount(0);
    if (this._autoOnIce) { this.engine.stop(); this._autoOnIce = false; }
    this._lastStatus = "冰面裂纹已重置为 0，颗粒声停止。";
    this.rerenderPanel();
    return 0;
  }
  toggleRun(force = null) {
    const want = force == null ? !this.engine.running : !!force;
    if (want) {
      if (this.field.cracks.length <= 0) this.setCrackCount(4, { preview: false });
      this.engine.setCrackCount(this.field.cracks.length);
      this._manualRunning = true;
      this.engine.start();
      this._lastStatus = `连续颗粒声播放中：${this.field.cracks.length} 道裂纹 · 密度 ${Math.round(iceCrackDensity(this.field.cracks.length) * 100)}% · 速率 ${crackleRate(this.field.cracks.length).toFixed(1)}/s。`;
      this._autoOnIce = false;
    } else {
      this._manualRunning = false;
      this.engine.stop();
      this._lastStatus = "已暂停连续颗粒声。";
    }
    this.rerenderPanel();
    return this.engine.running;
  }
  renderPanelHtml() {
    const c = this.field.cracks.length;
    const st = iceCrackStats(c);
    const counts = [0, 2, 5, 10, 16, 24];
    return `<div class="sbic-panel" id="sbx-ice-crack-panel" data-crack-count="${c}" data-crack-rate="${st.rate}">
      <div class="sbic-head">
        <div class="sbic-title">${iconSvg("frost")}<span>冰裂颗粒声 · 裂纹越多，声音越密</span></div>
        <div class="sbic-sub">颗粒合成 3~12 毫秒高频冰晶噪声 · 裂纹数量决定颗粒速率与密度</div>
      </div>
      <div class="sbic-btns">
        <span class="sbic-sub">裂纹</span>
        ${counts.map(n => `<button type="button" class="sbic-btn ${c === n ? "on" : ""}" data-ice-crack-set="${n}">${n === 0 ? "0 完整" : n + " 道"}</button>`).join("")}
        <button type="button" class="sbic-btn warn" data-ice-crack-add>敲裂一道 +1</button>
        <button type="button" class="sbic-btn ghost" data-ice-crack-reset>重置</button>
        <button type="button" class="sbic-btn ${this.engine.running ? "on" : ""}" data-ice-crack-toggle>${this.engine.running ? "■ 暂停颗粒声" : "连续播放颗粒声"}</button>
      </div>
      <div class="sbic-meter">
        <div class="sbic-bar"><i style="width:${Math.round(st.density * 100)}%"></i></div>
        <div class="sbic-stat">裂纹 <b>${c}/${ICE_CRACK_MAX}</b> · 密度 <b>${Math.round(st.density * 100)}%</b> · 颗粒速率 <b>${st.rate.toFixed(1)}/s</b> · ${st.label}</div>
      </div>
      <div class="sbic-status" id="ice-crack-status">${this._lastStatus || "冰面完整：点击裂纹数量试听颗粒密度，或在冰面滑行自动踩出更多裂纹。"}</div>
    </div>`;
  }
  bindPanelEvents(host) {
    if (!host) return;
    host.querySelectorAll("[data-ice-crack-set]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.setCrackCount(Number(btn.dataset.iceCrackSet), { preview: true });
        this._refreshHost(host);
      });
    });
    host.querySelector("[data-ice-crack-add]")?.addEventListener("click", () => { this.addCrack(); this._refreshHost(host); });
    host.querySelector("[data-ice-crack-reset]")?.addEventListener("click", () => { this.resetCracks(); this._refreshHost(host); });
    host.querySelector("[data-ice-crack-toggle]")?.addEventListener("click", () => { this.toggleRun(); this._refreshHost(host); });
  }
  _refreshHost(host) {
    const old = host.querySelector?.("#sbx-ice-crack-panel");
    if (!old) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = this.renderPanelHtml();
    const panel = wrap.firstElementChild;
    old.replaceWith(panel);
    this.bindPanelEvents({ querySelectorAll: s => panel.querySelectorAll(s), querySelector: s => panel.querySelector(s) });
  }
  rerenderPanel() {
    const host = document.querySelector(".sbx-overlay:not(.sbx-hidden) #sbx-body") || document.getElementById("sbx-body");
    if (!host || !host.querySelector("#sbx-ice-crack-panel")) return;
    this._refreshHost(host);
  }
  getDiagnostics() {
    return { ...this.engine.getDiagnostics(), fieldCracks: this.field.cracks.length, fieldTotal: this.field.totalCracks, stress: +this.field.stress.toFixed(3), manualRunning: this._manualRunning, autoOnIce: this._autoOnIce, status: this._lastStatus };
  }
}
