// V0024 出刀吸附：准星 15 度内有敌人时刀路自动修正，强度可调，也能关掉。
// 只修正本次挥刀方向（attack.aim / 命中判定 / 刀光 / 突进），挥刀结束后还原玩家准星；可在设置面板或 API 调节开关与强度。

export const AIM_ASSIST_MAX_ANGLE_DEG = 15;
export const AIM_ASSIST_DEFAULT_STRENGTH = 0.75;
export const AIM_ASSIST_DEFAULT_ENABLED = true;
export const AIM_ASSIST_MAX_RANGE = 900;
const DEG = 180 / Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const wrapAimRad = a => {
  let x = Number.isFinite(Number(a)) ? Number(a) : 0;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
};
export const aimDeltaRad = (from, to) => wrapAimRad(Number(to) - Number(from));
export const aimDeltaDeg = (from, to) => aimDeltaRad(from, to) * DEG;

export function selectAimAssistTarget({
  aimAngle = 0, originX = 0, originY = 0, enemies = [],
  maxAngleDeg = AIM_ASSIST_MAX_ANGLE_DEG, preferRange = Infinity, maxRange = AIM_ASSIST_MAX_RANGE,
} = {}) {
  const aim = Number.isFinite(Number(aimAngle)) ? Number(aimAngle) : 0;
  const ox = Number(originX) || 0, oy = Number(originY) || 0;
  const maxDeg = Math.max(0.01, Number(maxAngleDeg) || AIM_ASSIST_MAX_ANGLE_DEG);
  const maxR = Number.isFinite(Number(maxRange)) ? Number(maxRange) : AIM_ASSIST_MAX_RANGE;
  const prefR = Number.isFinite(Number(preferRange)) ? Number(preferRange) : Infinity;
  const cands = [];
  if (Array.isArray(enemies)) {
    for (const e of enemies) {
      if (!e || e.hp <= 0 || e.dead || e.targetable === false || e.untargetable === true) continue;
      const ex = Number(e.x), ey = Number(e.y);
      if (!Number.isFinite(ex) || !Number.isFinite(ey)) continue;
      const dx = ex - ox, dy = ey - oy;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-6 || dist > maxR) continue;
      const targetAngle = Math.atan2(dy, dx);
      const delta = aimDeltaRad(aim, targetAngle);
      const absDeg = Math.abs(delta * DEG);
      if (absDeg > maxDeg + 1e-6) continue;
      const r = Math.max(0, Number(e.r) || 0);
      cands.push({
        enemy: e, targetAngle, delta, deltaDeg: +(delta * DEG).toFixed(4),
        absDeltaDeg: +absDeg.toFixed(4), angleDeg: +(targetAngle * DEG).toFixed(4),
        distance: +dist.toFixed(2), inPreferredRange: dist <= prefR + r,
        targetId: e.id ?? null, targetType: e.type || "unknown",
      });
    }
  }
  if (!cands.length) return { target: null, delta: 0, deltaDeg: 0, targetAngle: null, targetAngleDeg: null, distance: null, inCone: false, candidatesInCone: 0, preferredOnly: false, targetId: null, targetType: null };
  const pref = cands.filter(c => c.inPreferredRange);
  const pool = pref.length ? pref : cands;
  pool.sort((a, b) => a.absDeltaDeg - b.absDeltaDeg || a.distance - b.distance);
  const best = pool[0];
  return {
    target: best.enemy, delta: best.delta, deltaDeg: best.deltaDeg, targetAngle: best.targetAngle, targetAngleDeg: best.angleDeg,
    distance: best.distance, inCone: true, candidatesInCone: cands.length, preferredOnly: pref.length > 0,
    targetId: best.targetId, targetType: best.targetType,
  };
}

export function computeAimAssistAngle(aimAngle, deltaRad, {
  strength = AIM_ASSIST_DEFAULT_STRENGTH, enabled = AIM_ASSIST_DEFAULT_ENABLED, maxAngleDeg = AIM_ASSIST_MAX_ANGLE_DEG,
} = {}) {
  const aim = Number.isFinite(Number(aimAngle)) ? Number(aimAngle) : 0;
  const st = clamp(Number.isFinite(Number(strength)) ? Number(strength) : AIM_ASSIST_DEFAULT_STRENGTH, 0, 1);
  const maxDeg = Math.max(0.01, Number(maxAngleDeg) || AIM_ASSIST_MAX_ANGLE_DEG);
  const delta = Number.isFinite(Number(deltaRad)) ? wrapAimRad(Number(deltaRad)) : 0;
  const deltaDeg = +(delta * DEG).toFixed(4);
  const inCone = Number.isFinite(Number(deltaRad)) && Math.abs(deltaDeg) <= maxDeg + 1e-4;
  const base = {
    enabled: !!enabled, strength: st, maxAngleDeg: maxDeg,
    originalAim: aim, originalAimDeg: +(wrapAimRad(aim) * DEG).toFixed(4),
    deltaRad: +delta.toFixed(6), deltaDeg, inCone,
    targetAngleDeg: null, correctionRad: 0, correctionDeg: 0,
    assistedAim: aim, assistedAimDeg: +(wrapAimRad(aim) * DEG).toFixed(4),
    remainingErrorDeg: 0, assisted: false, reason: "idle",
  };
  if (!enabled) return { ...base, reason: "disabled" };
  if (!Number.isFinite(Number(deltaRad))) return { ...base, reason: "no_target" };
  if (!inCone) return { ...base, reason: "out_of_cone" };
  if (st <= 0) return { ...base, reason: "zero_strength" };
  const corr = delta * st;
  const assistedAim = wrapAimRad(aim + corr);
  const remDeg = deltaDeg - corr * DEG;
  return {
    ...base,
    correctionRad: Math.abs(corr) < 1e-12 ? 0 : +corr.toFixed(6),
    correctionDeg: Math.abs(corr) < 1e-12 ? 0 : +(corr * DEG).toFixed(4),
    assistedAim, assistedAimDeg: +(assistedAim * DEG).toFixed(4),
    remainingErrorDeg: Math.abs(remDeg) < 1e-9 ? 0 : +remDeg.toFixed(4),
    assisted: Math.abs(corr) > 1e-9,
    reason: Math.abs(corr) > 1e-9 ? "applied" : "zero_strength",
  };
}

export function computeAimAssist({
  aimAngle = 0, originX = 0, originY = 0, enemies = [],
  strength = AIM_ASSIST_DEFAULT_STRENGTH, enabled = AIM_ASSIST_DEFAULT_ENABLED,
  maxAngleDeg = AIM_ASSIST_MAX_ANGLE_DEG, preferRange = Infinity, maxRange = AIM_ASSIST_MAX_RANGE,
} = {}) {
  const aim = Number.isFinite(Number(aimAngle)) ? Number(aimAngle) : 0;
  const sel = selectAimAssistTarget({ aimAngle: aim, originX, originY, enemies, maxAngleDeg, preferRange, maxRange });
  if (!sel.target) {
    const base = computeAimAssistAngle(aim, NaN, { strength, enabled, maxAngleDeg });
    if (!enabled) {
      return { ...base, target: null, targetId: null, targetType: null, targetAngleDeg: null, distance: null, candidatesInCone: 0, preferredOnly: false, reason: "disabled" };
    }
    // 锥内有目标但因超出角度窗未被选中时，给出 out_of_cone 诊断
    const ox = Number(originX) || 0, oy = Number(originY) || 0;
    const maxR = Number.isFinite(Number(maxRange)) ? Number(maxRange) : AIM_ASSIST_MAX_RANGE;
    let nearest = null;
    if (Array.isArray(enemies)) {
      for (const e of enemies) {
        if (!e || e.hp <= 0 || e.dead || e.targetable === false || e.untargetable === true) continue;
        const dx = Number(e.x) - ox, dy = Number(e.y) - oy;
        const dist = Math.hypot(dx, dy);
        if (!Number.isFinite(dist) || dist < 1e-6 || dist > maxR) continue;
        const targetAngle = Math.atan2(dy, dx);
        const delta = aimDeltaRad(aim, targetAngle);
        const absDeg = Math.abs(delta * DEG);
        if (!nearest || absDeg < nearest.absDeg) nearest = { delta, absDeg, targetAngle, targetAngleDeg: +(targetAngle * DEG).toFixed(4), distance: +dist.toFixed(2) };
      }
    }
    if (nearest) {
      const res = computeAimAssistAngle(aim, nearest.delta, { strength, enabled, maxAngleDeg });
      return { ...res, target: null, targetId: null, targetType: null, targetAngle: nearest.targetAngle, targetAngleDeg: nearest.targetAngleDeg, distance: nearest.distance, candidatesInCone: 0, preferredOnly: false, reason: "out_of_cone" };
    }
    return { ...base, target: null, targetId: null, targetType: null, targetAngleDeg: null, distance: null, candidatesInCone: 0, preferredOnly: false, reason: "no_target" };
  }
  const res = computeAimAssistAngle(aim, sel.delta, { strength, enabled, maxAngleDeg });
  return {
    ...res, target: sel.target, targetId: sel.targetId, targetType: sel.targetType,
    targetAngle: sel.targetAngle, targetAngleDeg: sel.targetAngleDeg, distance: sel.distance,
    candidatesInCone: sel.candidatesInCone, preferredOnly: sel.preferredOnly,
  };
}

const nowMs = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());

export class AimAssistSystem {
  constructor(game, hub = null) {
    this.game = game;
    this.hub = hub || (typeof window !== "undefined" ? window.__STARBLADE_HUB__ : null);
    this.maxAngleDeg = AIM_ASSIST_MAX_ANGLE_DEG;
    this.maxRange = AIM_ASSIST_MAX_RANGE;
    this.enabled = AIM_ASSIST_DEFAULT_ENABLED;
    this.strength = AIM_ASSIST_DEFAULT_STRENGTH;
    this.assistCount = 0;
    this.missedCount = 0;
    this.attempts = 0;
    this.history = [];
    this.maxHistory = 80;
    this.lastAssist = null;
    this.lastCheck = null;
    this._orig = {};
    this._settingsListener = null;
    this.syncFromSettings();
    this._hookSettings();
    this._patchSlash();
    if (typeof window !== "undefined") window.__STARBLADE_AIM_ASSIST__ = this;
  }
  _settingsData() {
    if (typeof window !== "undefined" && window.__STARBLADE_SETTINGS__?.data) return window.__STARBLADE_SETTINGS__.data;
    return null;
  }
  syncFromSettings() {
    const d = this._settingsData();
    if (!d) return this.getConfig();
    if (typeof d.aimAssist === "boolean") this.enabled = d.aimAssist;
    if (Number.isFinite(Number(d.aimAssistStrength))) this.strength = clamp(Number(d.aimAssistStrength), 0, 1);
    // V0030 手感实验台：训练场里拖动吸附强度时实时覆盖（未拖动过则跟随设置）
    try {
      const lab = typeof window !== "undefined" ? window.__STARBLADE_FEEL_LAB__ : null;
      if (lab?.isOverrideActive?.("aimAssistStrength")) {
        const v = Number(lab.getScales?.()?.aimAssistStrength);
        if (Number.isFinite(v)) this.strength = clamp(v, 0, 1);
      }
    } catch {}
    return this.getConfig();
  }
  _hookSettings() {
    const st = typeof window !== "undefined" ? window.__STARBLADE_SETTINGS__ : null;
    if (st?.listeners?.add) {
      this._settingsListener = () => this.syncFromSettings();
      st.listeners.add(this._settingsListener);
    }
  }
  setEnabled(on, { persist = true } = {}) {
    this.enabled = !!on;
    if (persist) {
      const st = typeof window !== "undefined" ? window.__STARBLADE_SETTINGS__ : null;
      if (st?.update) st.update({ aimAssist: this.enabled });
      else if (st?.data) st.data.aimAssist = this.enabled;
    }
    this._lastConfigChange = { at: nowMs(), enabled: this.enabled, strength: this.strength, source: persist ? "settings" : "api" };
    return this.getConfig();
  }
  setStrength(v, { persist = true } = {}) {
    const n = Number(v);
    this.strength = clamp(Number.isFinite(n) ? n : AIM_ASSIST_DEFAULT_STRENGTH, 0, 1);
    if (persist) {
      const st = typeof window !== "undefined" ? window.__STARBLADE_SETTINGS__ : null;
      if (st?.update) st.update({ aimAssistStrength: this.strength });
      else if (st?.data) st.data.aimAssistStrength = this.strength;
    }
    this._lastConfigChange = { at: nowMs(), enabled: this.enabled, strength: this.strength, source: persist ? "settings" : "api" };
    return this.getConfig();
  }
  configure({ enabled, strength } = {}, opts) {
    if (typeof enabled === "boolean") this.setEnabled(enabled, opts);
    if (strength != null) this.setStrength(strength, opts);
    return this.getConfig();
  }
  toggle(opts) { return this.setEnabled(!this.enabled, opts); }
  getConfig() {
    return { enabled: this.enabled, strength: +this.strength.toFixed(4), maxAngleDeg: this.maxAngleDeg, maxRange: this.maxRange, persisted: !!this._settingsData() };
  }
  _visibleEnemies(game = this.game) {
    const list = game?.enemies;
    if (!Array.isArray(list)) return [];
    if (!game?.world?.sees) return list;
    try { return list.filter(e => !e || game.world.sees(e) !== false); } catch { return list; }
  }
  computeFor(game = this.game) {
    this.syncFromSettings();
    const p = game?.player;
    const aim = Number.isFinite(Number(p?.aimAngle)) ? Number(p.aimAngle) : 0;
    const w = game?.weapon || {};
    const reach = Math.max(Number(w.heavyRange) || 0, Number(w.baseRange) || 0, 110) + 90;
    const enemies = this._visibleEnemies(game);
    return computeAimAssist({
      aimAngle: aim, originX: Number(p?.x) || 0, originY: Number(p?.y) || 0, enemies,
      strength: this.strength, enabled: this.enabled, maxAngleDeg: this.maxAngleDeg,
      preferRange: reach, maxRange: this.maxRange,
    });
  }
  evaluate(aimAngle, enemies = null, opts = {}) {
    this.syncFromSettings();
    const p = this.game?.player;
    const w = this.game?.weapon || {};
    const reach = opts.preferRange ?? (Math.max(Number(w.heavyRange) || 0, Number(w.baseRange) || 0, 110) + 90);
    const list = enemies || this._visibleEnemies();
    return computeAimAssist({
      aimAngle, originX: opts.originX ?? (Number(p?.x) || 0), originY: opts.originY ?? (Number(p?.y) || 0),
      enemies: list, strength: opts.strength ?? this.strength, enabled: opts.enabled ?? this.enabled,
      maxAngleDeg: opts.maxAngleDeg ?? this.maxAngleDeg, preferRange: opts.preferRange ?? reach, maxRange: opts.maxRange ?? this.maxRange,
    });
  }
  _patchSlash() {
    const g = this.game;
    if (!g || typeof g._trySlash !== "function" || g.__aimAssistHooked) return;
    g.__aimAssistHooked = true;
    const orig = g._trySlash;
    this._orig.trySlash = orig.bind(g);
    const self = this;
    g._trySlash = function (...args) {
      const p = this.player;
      const prevAim = Number.isFinite(Number(p?.aimAngle)) ? Number(p.aimAngle) : 0;
      let res = null;
      try { res = self.computeFor(this); } catch (err) { self.lastError = String(err?.message || err); res = null; }
      let applied = false;
      if (res?.assisted && p) { p.aimAngle = res.assistedAim; applied = true; }
      let ret = false;
      try {
        ret = orig.apply(this, args);
      } finally {
        if (applied && p) p.aimAngle = prevAim;
      }
      if (ret) self._recordAttempt(this, res, prevAim);
      return ret;
    };
  }
  _recordAttempt(game, res, prevAim) {
    if (!res) return null;
    const rec = {
      at: nowMs(), tick: Number(game?.clock?.ticks) || 0,
      weaponId: game?.weapon?.id || null, succeeded: true,
      enabled: res.enabled, strength: res.strength, maxAngleDeg: res.maxAngleDeg,
      originalAim: prevAim, originalAimDeg: res.originalAimDeg,
      targetId: res.targetId ?? null, targetType: res.targetType ?? null,
      targetAngleDeg: res.targetAngleDeg, distance: res.distance ?? null,
      deltaDeg: res.deltaDeg, correctionDeg: res.correctionDeg,
      assistedAim: res.assisted ? res.assistedAim : prevAim,
      assistedAimDeg: res.assisted ? res.assistedAimDeg : +(wrapAimRad(prevAim) * DEG).toFixed(4),
      remainingErrorDeg: res.remainingErrorDeg,
      candidatesInCone: res.candidatesInCone ?? 0, preferredOnly: !!res.preferredOnly,
      assisted: !!res.assisted, reason: res.reason,
    };
    this.attempts++;
    let entry = rec;
    if (rec.assisted) {
      this.assistCount++;
      this.lastAssist = rec;
    } else {
      this.missedCount++;
    }
    this.lastCheck = rec;
    entry = { ...rec };
    this.history.push(entry);
    if (this.history.length > this.maxHistory) this.history.shift();
    try {
      const { at, ...stable } = entry;
      game.__lastAimAssist = stable;
    } catch {}
    return entry;
  }
  stripRes(res) {
    if (!res) return null;
    const { target, ...rest } = res;
    return { ...rest, targetId: target?.id ?? null, targetType: target?.type ?? null };
  }
  getDiagnostics() {
    return {
      config: this.getConfig(), maxAngleDeg: this.maxAngleDeg, maxRange: this.maxRange,
      attempts: this.attempts, assistCount: this.assistCount, missedCount: this.missedCount,
      lastAssist: this.lastAssist ? { ...this.lastAssist } : null,
      lastCheck: this.lastCheck ? { ...this.lastCheck } : null,
      history: this.history.slice(-12).map(h => ({ ...h })),
      hooked: { trySlash: !!this._orig.trySlash },
      lastError: this.lastError || null,
      note: `准星 ±${this.maxAngleDeg}° 内有敌人时按当前强度修正本次刀路；关闭或强度 0 时刀路不变，挥刀后准星方向还原。`,
    };
  }
  resetLog() {
    this.assistCount = 0; this.missedCount = 0; this.attempts = 0;
    this.history.length = 0; this.lastAssist = null; this.lastCheck = null;
    return this.getDiagnostics();
  }
  destroy() {
    const st = typeof window !== "undefined" ? window.__STARBLADE_SETTINGS__ : null;
    if (st?.listeners?.delete && this._settingsListener) st.listeners.delete(this._settingsListener);
  }
}
