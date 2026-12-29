// V0026 完美弹反：弹反窗口最初 80 毫秒算完美，反击弹伤害翻倍，声音更亮。
// 规则全部集中在 PERFECT_PARRY_CONFIG / PARRY_SOUND_PRESETS；运行时包装 _tryParry/_resolveParryInstant/_updatePlayer，
// 在完美窗口内成功弹反时临时将 parryDmgMult 翻倍（反击弹与近战弹反伤害同时翻倍）并播放更亮的完美弹反音色。

export const PERFECT_PARRY_CONFIG = Object.freeze({
  windowSec: 0.08,
  windowMs: 80,
  counterDamageMult: 2,
  soundBrightnessMult: 1.55,
  colors: Object.freeze({ normal: "#f5c451", perfect: "#fff3c4" }),
  labels: Object.freeze({ normal: "普通弹反", perfect: "完美弹反" }),
});
export const PARRY_SOUND_PRESETS = Object.freeze({
  normal: Object.freeze({
    key: "normal", brightness: 1.0,
    freqs: Object.freeze([1180, 1790, 2670, 3920]),
    volume: 0.22, gainStep: 0.55, attack: 0.004, release: 0.45, releaseStep: 0.05, stopPad: 0.46, freqFall: 0.96,
    sub: Object.freeze({ f0: 180, f1: 48, dur: 0.22, vol: 0.55 }),
    snap: Object.freeze({ vol: 0.9, freq: 760, dur: 0.18, jump: 420, noise: 0.25 }),
    highTone: null,
  }),
  perfect: Object.freeze({
    key: "perfect", brightness: 1.55,
    freqs: Object.freeze([1480, 2240, 3360, 4900, 6600]),
    volume: 0.30, gainStep: 0.45, attack: 0.002, release: 0.38, releaseStep: 0.035, stopPad: 0.39, freqFall: 0.98,
    sub: Object.freeze({ f0: 210, f1: 58, dur: 0.20, vol: 0.62 }),
    snap: Object.freeze({ vol: 1.05, freq: 980, dur: 0.16, jump: 540, noise: 0.22 }),
    highTone: Object.freeze({ f0: 3136, f1: 4699, dur: 0.14, vol: 0.18 }),
  }),
});
const nowMs = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());

export function parryTiming(elapsedSec, { windowSec = PERFECT_PARRY_CONFIG.windowSec } = {}) {
  const win = Math.max(0, Number.isFinite(Number(windowSec)) ? Number(windowSec) : PERFECT_PARRY_CONFIG.windowSec);
  const elapsed = Math.max(0, Number.isFinite(Number(elapsedSec)) ? Number(elapsedSec) : 0);
  const perfect = elapsed <= win + 1e-9;
  const cfg = PERFECT_PARRY_CONFIG;
  return {
    elapsedSec: +elapsed.toFixed(4), elapsedMs: Math.round(elapsed * 1000),
    windowSec: win, windowMs: Math.round(win * 1000),
    perfect, label: perfect ? cfg.labels.perfect : cfg.labels.normal,
    damageMultiplier: perfect ? cfg.counterDamageMult : 1,
    remainingPerfectMs: perfect ? Math.max(0, Math.round((win - elapsed) * 1000)) : 0,
    color: perfect ? cfg.colors.perfect : cfg.colors.normal,
  };
}
export function perfectCounterDamage(baseDamage, { perfect = true, multiplier = PERFECT_PARRY_CONFIG.counterDamageMult, parryDmgMult = 1, dmgMult = 1 } = {}) {
  const base = Number(baseDamage) || 0;
  const mult = perfect ? Math.max(1, Number(multiplier) || PERFECT_PARRY_CONFIG.counterDamageMult) : 1;
  return Math.round(base * (Number(dmgMult) || 1) * (Number(parryDmgMult) || 1) * mult);
}
export function parrySoundProfile(perfect = false) {
  const p = perfect ? PARRY_SOUND_PRESETS.perfect : PARRY_SOUND_PRESETS.normal;
  const freqs = [...p.freqs];
  return {
    key: p.key, perfect: !!perfect, brightness: p.brightness,
    freqs, partials: freqs.length, maxFreq: Math.max(...freqs),
    avgFreq: Math.round(freqs.reduce((a, b) => a + b, 0) / freqs.length),
    volume: p.volume, attack: p.attack, release: p.release,
    sub: { ...p.sub }, snap: { ...p.snap }, highTone: p.highTone ? { ...p.highTone } : null,
  };
}

export class PerfectParrySystem {
  constructor(game, hub = null) {
    this.game = game;
    this.hub = hub || (typeof window !== "undefined" ? window.__STARBLADE_HUB__ : null);
    this.config = PERFECT_PARRY_CONFIG;
    this.soundPresets = PARRY_SOUND_PRESETS;
    this.parryWindow = { active: false, elapsed: 0, duration: 0, perfectWindow: PERFECT_PARRY_CONFIG.windowSec, startedAt: 0, startedTick: 0, closed: false };
    this.counts = { attempts: 0, parryEvents: 0, perfect: 0, normal: 0 };
    this.history = [];
    this.maxHistory = 60;
    this.lastParry = null;
    this.lastPerfect = null;
    this.lastSound = null;
    this._seq = 0;
    this._resolvingPerfect = false;
    this._orig = {};
    this._off = [];
    this._hookEvents();
    this._patchAudio();
    this._patchTryParry();
    this._patchResolve();
    this._patchUpdatePlayer();
    if (typeof window !== "undefined") window.__STARBLADE_PERFECT_PARRY__ = this;
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    this._off.push(g.events.on("start", () => this._onRunStart()));
  }
  _onRunStart() {
    this._closeWindow();
    this.parryWindow.elapsed = 0;
    this.counts = { attempts: 0, parryEvents: 0, perfect: 0, normal: 0 };
    this.history.length = 0;
    this.lastParry = null; this.lastPerfect = null; this.lastSound = null;
    try { if (this.game?.audio?.parryLog) this.game.audio.parryLog.length = 0; } catch {}
  }
  _patchAudio() {
    const a = this.game?.audio;
    if (!a || typeof a.playParry !== "function" || a.__perfectParryWrapped) return;
    a.__perfectParryWrapped = true;
    const orig = a.playParry.bind(a);
    this._orig.playParry = orig;
    const self = this;
    a.playParry = function (opts = {}) {
      const perfect = self._resolvingPerfect === true || opts?.perfect === true;
      const res = orig({ ...(opts || {}), perfect });
      self.lastSound = res || a.lastParryInfo || null;
      return res;
    };
  }
  _patchTryParry() {
    const g = this.game;
    if (!g || typeof g._tryParry !== "function" || g.__perfectParryTryHooked) return;
    g.__perfectParryTryHooked = true;
    const orig = g._tryParry;
    this._orig.tryParry = orig.bind(g);
    const self = this;
    g._tryParry = function (...args) {
      const p = this.player;
      const ready = !!p && (Number(p.parryCd) || 0) <= 0;
      if (ready) self._openWindow(this);
      self.counts.attempts++;
      let ret = false;
      try {
        ret = orig.apply(this, args);
      } catch (err) {
        if (ready) self._closeWindow();
        throw err;
      }
      if (!ret && ready) self._closeWindow();
      return ret;
    };
  }
  _patchResolve() {
    const g = this.game;
    if (!g || typeof g._resolveParryInstant !== "function" || g.__perfectParryResolveHooked) return;
    g.__perfectParryResolveHooked = true;
    const orig = g._resolveParryInstant;
    this._orig.resolveParryInstant = orig.bind(g);
    const self = this;
    g._resolveParryInstant = function (...args) {
      const p = this.player;
      const w = self.parryWindow;
      const elapsed = w ? Number(w.elapsed) || 0 : 0;
      const timing = parryTiming(elapsed, { windowSec: self.config.windowSec });
      const perfect = !!(w && w.active && timing.perfect);
      const beforeBullets = new Set(this.bullets || []);
      const enemyHpBefore = new Map((this.enemies || []).map(e => [e, Number(e.hp) || 0]));
      const parryMultBefore = p ? p.parryDmgMult : 1;
      if (perfect && p) p.parryDmgMult = (Number(parryMultBefore) || 1) * self.config.counterDamageMult;
      self._resolvingPerfect = perfect;
      let success = false;
      try {
        success = orig.apply(this, args);
      } finally {
        self._resolvingPerfect = false;
        if (p) p.parryDmgMult = parryMultBefore;
      }
      if (success) {
        const newBullets = (this.bullets || []).filter(b => !beforeBullets.has(b) && b.isCounter);
        if (perfect) {
          for (const b of newBullets) { b.perfectParry = true; b.perfectCounter = true; }
        }
        const enemiesHit = [];
        let enemyDamageTotal = 0;
        for (const [e, hpBefore] of enemyHpBefore) {
          const nowHp = Number(e.hp);
          if (Number.isFinite(nowHp) && nowHp < hpBefore) {
            const dmg = hpBefore - nowHp;
            enemyDamageTotal += dmg;
            enemiesHit.push({ id: e.id ?? null, type: e.type || "unknown", damage: dmg, hpBefore, hpAfter: nowHp });
          }
        }
        const soundRaw = self.lastSound || this.audio?.lastParryInfo || null;
        const sound = soundRaw ? {
          perfect: !!soundRaw.perfect, key: soundRaw.key, brightness: soundRaw.brightness,
          freqs: Array.isArray(soundRaw.freqs) ? [...soundRaw.freqs] : [], partials: soundRaw.partials,
          maxFreq: soundRaw.maxFreq, avgFreq: soundRaw.avgFreq, volume: soundRaw.volume, attack: soundRaw.attack,
        } : null;
        const rec = {
          seq: ++self._seq, at: nowMs(), tick: Number(this.clock?.ticks) || 0,
          perfect, label: timing.label, elapsedMs: Math.round(elapsed * 1000), windowMs: self.config.windowMs,
          elapsedSec: +elapsed.toFixed(4),
          damageMultiplier: perfect ? self.config.counterDamageMult : 1,
          parryDmgMultBefore: Number(parryMultBefore) || 1,
          parryDmgMultAfter: (Number(parryMultBefore) || 1) * (perfect ? self.config.counterDamageMult : 1),
          counterBullets: newBullets.map(b => {
            const scale = (Number(p?.dmgMult) || 1) * ((Number(parryMultBefore) || 1) * (perfect ? self.config.counterDamageMult : 1));
            const baseDmg = scale > 0 ? Math.round(b.dmg / scale) : b.dmg;
            return { dmg: b.dmg, baseDmg, gold: baseDmg >= 145, isCounter: true, perfectParry: !!b.perfectParry, color: b.color };
          }),
          enemyDamageTotal, enemiesHit, sound,
        };
        self.counts.parryEvents++;
        if (perfect) self.counts.perfect++; else self.counts.normal++;
        self.lastParry = rec;
        if (perfect) self.lastPerfect = rec;
        self.history.push(rec);
        if (self.history.length > self.maxHistory) self.history.shift();
        self._closeWindow();
        if (perfect && this.vfx) {
          this.vfx.addFlash?.("#fff3c4", 0.36, 0.18);
          this.vfx.addRing?.(p.x, p.y, 210, "#fff3c4", 7, 0.34);
          this.vfx.addText?.(p.x, p.y - 48, "完美弹反 ×2", "#fff3c4", 20, -64, 0.8);
        }
        try { this.events?.emit?.(perfect ? "perfectParry" : "parryResolved", { player: p, record: rec, perfect }); } catch {}
        return success;
      }
      return false;
    };
  }
  _patchUpdatePlayer() {
    const g = this.game;
    if (!g || typeof g._updatePlayer !== "function" || g.__perfectParryUpdateHooked) return;
    g.__perfectParryUpdateHooked = true;
    const orig = g._updatePlayer;
    this._orig.updatePlayer = orig.bind(g);
    const self = this;
    g._updatePlayer = function (dt, realDt) {
      self._advance(this, dt);
      return orig.call(this, dt, realDt);
    };
  }
  _openWindow(game) {
    const p = game?.player;
    const mult = Number(p?.parryWindowMult) || 1;
    this.parryWindow = {
      active: true, elapsed: 0, duration: Math.max(this.config.windowSec, 0.25 * mult),
      perfectWindow: this.config.windowSec,
      startedAt: +(Number(game?.time) || 0).toFixed(4),
      startedTick: Number(game?.clock?.ticks) || 0, closed: false, resolvedPerfect: false,
    };
    return this.parryWindow;
  }
  _advance(game, dt) {
    const w = this.parryWindow;
    if (!w.active) return;
    const step = Math.max(0, Number(dt) || 0);
    w.elapsed = +(w.elapsed + step).toFixed(6);
    if (w.elapsed >= w.duration - 1e-9) {
      w.elapsed = w.duration;
      w.active = false; w.closed = true;
    }
  }
  _closeWindow() {
    if (this.parryWindow) { this.parryWindow.active = false; this.parryWindow.closed = true; }
  }
  getWindowInfo() {
    const w = this.parryWindow;
    const elapsed = Number(w.elapsed) || 0;
    const timing = parryTiming(elapsed, { windowSec: this.config.windowSec });
    return {
      active: !!w.active, elapsedSec: +elapsed.toFixed(4), elapsedMs: Math.round(elapsed * 1000),
      durationMs: Math.round((Number(w.duration) || 0) * 1000), perfectWindowMs: this.config.windowMs,
      perfectNow: !!w.active && timing.perfect, perfectRemainingMs: w.active && timing.perfect ? timing.remainingPerfectMs : 0,
      label: w.active ? timing.label : "窗口关闭", color: timing.color,
      startedTick: w.startedTick || 0,
    };
  }
  evaluateTiming(elapsedSec) { return parryTiming(elapsedSec, { windowSec: this.config.windowSec }); }
  isPerfectActive() {
    const w = this.parryWindow;
    return !!(w.active && (Number(w.elapsed) || 0) <= this.config.windowSec + 1e-9);
  }
  resetLog() {
    this.counts = { attempts: 0, parryEvents: 0, perfect: 0, normal: 0 };
    this.history.length = 0; this.lastParry = null; this.lastPerfect = null; this.lastSound = null;
    return this.getDiagnostics();
  }
  getDiagnostics() {
    return {
      config: { ...this.config, colors: { ...this.config.colors }, labels: { ...this.config.labels } },
      window: this.getWindowInfo(),
      counts: { ...this.counts },
      lastParry: this.lastParry ? JSON.parse(JSON.stringify(this.lastParry)) : null,
      lastPerfect: this.lastPerfect ? JSON.parse(JSON.stringify(this.lastPerfect)) : null,
      lastSound: this.lastSound ? JSON.parse(JSON.stringify(this.lastSound)) : null,
      history: this.history.slice(-10).map(h => JSON.parse(JSON.stringify(h))),
      soundProfiles: { normal: parrySoundProfile(false), perfect: parrySoundProfile(true) },
      hooked: { tryParry: !!this._orig.tryParry, resolveParryInstant: !!this._orig.resolveParryInstant, updatePlayer: !!this._orig.updatePlayer, playParry: !!this._orig.playParry },
      note: "弹反按下后的最初 80 毫秒内成功弹反判定为完美：弹反伤害临时 ×2（反击弹与近战弹反伤害翻倍），并播放更亮的 5 分音高泛音 + 高频点缀音色。",
    };
  }
  destroy() {
    for (const off of this._off) { try { off?.(); } catch {} }
    this._off.length = 0;
  }
}
