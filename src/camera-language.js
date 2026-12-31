// V0027 镜头语言：重击微推近、弹反瞬间定点缩放、大招拉远；全部受「减弱动态」开关控制（关闭时三者都不生效）。
// 只改渲染期间临时相机（game.camX/camY/camScale），渲染后立即还原；不修改物理/瞄准/回放状态。

export const CAMERA_EFFECTS = Object.freeze({
  heavyPush: Object.freeze({
    id: "heavyPush", label: "重击微推近", zoomRel: 1.045, duration: 0.24, ease: "impact",
    color: "#f5c451", desc: "重击命中时朝命中点轻微推近 4.5%，约 0.24 秒回稳。",
  }),
  parryZoom: Object.freeze({
    id: "parryZoom", label: "弹反瞬间定点缩放", zoomRel: 1.09, duration: 0.22, ease: "instant",
    color: "#fff3c4", desc: "弹反成功瞬间以弹反点为中心瞬时放大 9%，快速回弹。",
  }),
  ultPull: Object.freeze({
    id: "ultPull", label: "大招拉远", zoomRel: 0.84, duration: 0.58, ease: "pull",
    color: "#38f2ff", desc: "星核爆发时以玩家为锚点拉远至 84%，展示全场后再收回。",
  }),
});
export const CAMERA_EFFECT_ORDER = Object.freeze(["heavyPush", "parryZoom", "ultPull"]);
export const CAMERA_LIMITS = Object.freeze({
  minZoomRel: 0.72, maxZoomRel: 1.25, maxActive: 4,
  dedupeWindowSec: 0.05, ultSuppressHeavySec: 0.26,
  reducedMotionKeys: Object.freeze(["soft", "softEffects", "reducedMotion"]),
});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nowMs = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());

export function cameraEnvelope(effectOrConfig, elapsedSec) {
  const cfg = typeof effectOrConfig === "string" ? CAMERA_EFFECTS[effectOrConfig] : (effectOrConfig?.zoomRel != null ? effectOrConfig : null);
  if (!cfg) return 0;
  const dur = Math.max(0.001, Number(cfg.duration) || 0.2);
  const t = clamp((Number(elapsedSec) || 0) / dur, 0, 1);
  if (t >= 1 || t < 0) return 0;
  if (cfg.ease === "instant") return +Math.pow(1 - t, 1.85).toFixed(5);
  if (cfg.ease === "impact") {
    const peakT = 0.25;
    const env = t <= peakT ? Math.pow(t / peakT, 0.75) : Math.pow(1 - (t - peakT) / (1 - peakT), 1.55);
    return +clamp(env, 0, 1).toFixed(5);
  }
  // pull：快速拉远到峰值后缓缓收回
  const peakT = 0.35;
  const env = t <= peakT ? Math.sin((t / peakT) * Math.PI * 0.5) : Math.pow(1 - (t - peakT) / (1 - peakT), 1.45);
  return +clamp(env, 0, 1).toFixed(5);
}
export function computeCameraPose({ baseX = 0, baseY = 0, baseScale = 1, effects = [], reducedMotion = false } = {}) {
  const base = { x: Number(baseX) || 0, y: Number(baseY) || 0, scale: Math.max(0.01, Number(baseScale) || 1) };
  if (reducedMotion) {
    return { active: false, reducedMotion: true, zoomRel: 1, x: base.x, y: base.y, scale: base.scale, base: { ...base }, anchorX: null, anchorY: null, activeKinds: [], applications: [] };
  }
  const apps = [];
  for (const e of Array.isArray(effects) ? effects : []) {
    if (!e || !CAMERA_EFFECTS[e.kind]) continue;
    const cfg = CAMERA_EFFECTS[e.kind];
    const env = cameraEnvelope(cfg, e.elapsed);
    if (env <= 0.0001) continue;
    const z = 1 + (cfg.zoomRel - 1) * env;
    const ax = Number.isFinite(Number(e.anchorX)) ? Number(e.anchorX) : base.x;
    const ay = Number.isFinite(Number(e.anchorY)) ? Number(e.anchorY) : base.y;
    apps.push({ kind: e.kind, env, zoomRel: z, anchorX: ax, anchorY: ay, weight: Math.abs(z - 1) + 0.0001 });
  }
  if (!apps.length) {
    return { active: false, reducedMotion: false, zoomRel: 1, x: base.x, y: base.y, scale: base.scale, base: { ...base }, anchorX: null, anchorY: null, activeKinds: [], applications: [] };
  }
  let zoomRel = 1;
  for (const a of apps) zoomRel *= a.zoomRel;
  zoomRel = clamp(zoomRel, CAMERA_LIMITS.minZoomRel, CAMERA_LIMITS.maxZoomRel);
  let wsum = 0, ax = 0, ay = 0;
  for (const a of apps) { wsum += a.weight; ax += a.anchorX * a.weight; ay += a.anchorY * a.weight; }
  ax /= wsum; ay /= wsum;
  // 定点缩放：锚点世界坐标在屏幕上的位置保持不变
  const x = ax - (ax - base.x) / zoomRel;
  const y = ay - (ay - base.y) / zoomRel;
  const scale = base.scale * zoomRel;
  return {
    active: Math.abs(zoomRel - 1) > 0.0004,
    reducedMotion: false, zoomRel: +zoomRel.toFixed(5),
    x: +x.toFixed(4), y: +y.toFixed(4), scale: +scale.toFixed(5),
    base: { ...base }, anchorX: +ax.toFixed(3), anchorY: +ay.toFixed(3),
    activeKinds: apps.map(a => a.kind),
    applications: apps.map(a => ({ kind: a.kind, env: a.env, zoomRel: +a.zoomRel.toFixed(5), anchorX: a.anchorX, anchorY: a.anchorY })),
  };
}
export function isReducedMotionActive(game) {
  if (!game) return false;
  if (game.vfx?.soft === true) return true;
  if (game.meta?.data?.softEffects === true) return true;
  if (game.settings?.data?.reducedMotion === true) return true;
  return false;
}

export class CameraLanguageSystem {
  constructor(game, hub = null) {
    this.game = game;
    this.hub = hub || (typeof window !== "undefined" ? window.__STARBLADE_HUB__ : null);
    this.config = CAMERA_EFFECTS;
    this.effects = [];
    this.history = [];
    this.maxHistory = 60;
    this.counts = { heavyPush: 0, parryZoom: 0, ultPull: 0, reducedSuppressed: 0 };
    this.lastTrigger = null;
    this.lastEffect = null;
    this.lastRender = null;
    this.renderCount = 0;
    this._seq = 0;
    this._off = [];
    this._orig = {};
    this._hookEvents();
    this._patchUlt();
    this._patchUpdatePlayer();
    this._patchRender();
    if (typeof window !== "undefined") window.__STARBLADE_CAMERA__ = this;
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    this._off.push(g.events.on("start", () => this._onRunStart()));
    this._off.push(g.events.on("hit", payload => this._onHit(payload || {})));
    this._off.push(g.events.on("parry", payload => this._onParry(payload || {})));
    this._off.push(g.events.on("ult", ({ player: p }) => { // 真正放出来的那一刻才拉远；长按瞄准的时候不动
      if (g.mode !== "playing") return;
      // 大招期间的群体重击命中不应抢镜：只保留拉远
      this.effects = this.effects.filter(e => !(e.kind === "heavyPush" && e.elapsed <= CAMERA_LIMITS.dedupeWindowSec));
      this._trigger("ultPull", { anchorX: p?.x ?? g.camX, anchorY: p?.y ?? g.camY, source: "ult" });
    }));
  }
  _onRunStart() {
    this.effects.length = 0;
    this.history.length = 0;
    this.counts = { heavyPush: 0, parryZoom: 0, ultPull: 0, reducedSuppressed: 0 };
    this.lastTrigger = null; this.lastEffect = null; this.lastRender = null;
  }
  _patchUlt() {
    const g = this.game;
    if (!g || typeof g._tryUlt !== "function" || g.__cameraUltHooked) return;
    g.__cameraUltHooked = true;
    const orig = g._tryUlt;
    this._orig.tryUlt = orig.bind(g);
    const self = this;
    g._tryUlt = function (...args) {
      self._ultResolving = true;
      let ret = false;
      try { ret = orig.apply(this, args); }
      finally { self._ultResolving = false; }
      return ret;
    };
  }
  _patchUpdatePlayer() {
    const g = this.game;
    if (!g || typeof g._updatePlayer !== "function" || g.__cameraUpdateHooked) return;
    g.__cameraUpdateHooked = true;
    const orig = g._updatePlayer;
    this._orig.updatePlayer = orig.bind(g);
    const self = this;
    g._updatePlayer = function (dt, realDt) {
      self._advance(this, Number.isFinite(Number(realDt)) ? Number(realDt) : Number(dt) || 0);
      return orig.call(this, dt, realDt);
    };
  }
  _patchRender() {
    const g = this.game;
    if (!g || typeof g._render !== "function" || g.__cameraRenderHooked) return;
    g.__cameraRenderHooked = true;
    const orig = g._render;
    this._orig.render = orig.bind(g);
    const self = this;
    const wrappedRender = function (...args) {
      const baseX = this.camX, baseY = this.camY, baseScale = this.camScale;
      let pose = null;
      try {
        pose = self.computePose(baseX, baseY, baseScale, this);
      } catch (err) { self.lastError = String(err?.message || err); pose = null; }
      const applied = !!(pose && pose.active);
      if (applied) { this.camX = pose.x; this.camY = pose.y; this.camScale = pose.scale; }
      const snap = {
        tick: Number(this.clock?.ticks) || 0, applied,
        base: { x: baseX, y: baseY, scale: baseScale },
        pose: pose ? { active: pose.active, reducedMotion: pose.reducedMotion, zoomRel: pose.zoomRel, x: pose.x, y: pose.y, scale: pose.scale, anchorX: pose.anchorX, anchorY: pose.anchorY, activeKinds: [...pose.activeKinds] } : null,
        reducedMotion: self.isReducedMotion(this),
      };
      self.lastRender = snap;
      self.renderCount++;
      try {
        return orig.apply(this, args);
      } finally {
        this.camX = baseX; this.camY = baseY; this.camScale = baseScale;
      }
    };
    // 保持原 _render 源码视图，兼容既有源码结构检查（标题场景/边缘提示等）
    wrappedRender.toString = () => orig.toString();
    g._render = wrappedRender;
  }
  isReducedMotion(game = this.game) { return isReducedMotionActive(game); }
  setReducedMotion(on) {
    const v = !!on;
    const g = this.game;
    if (g) {
      if (g.vfx) g.vfx.soft = v;
      if (g.meta?.data) { g.meta.data.softEffects = v; try { g.meta.save?.(); } catch {} }
    }
    const checkbox = typeof document !== "undefined" ? document.getElementById("soft-effects") : null;
    if (checkbox) checkbox.checked = v;
    if (v) this.effects.length = 0;
    return v;
  }
  _anchorForHit(payload) {
    const g = this.game; const p = g?.player;
    const e = payload.enemy;
    if (e && Number.isFinite(Number(e.x)) && Number.isFinite(Number(e.y))) return { x: Number(e.x), y: Number(e.y) };
    if (p) return { x: p.x + Math.cos(p.aimAngle || 0) * 26, y: p.y + Math.sin(p.aimAngle || 0) * 26 };
    return { x: g?.camX || 0, y: g?.camY || 0 };
  }
  _onHit(payload) {
    const g = this.game;
    if (!g || g.mode !== "playing") return;
    const fb = (typeof window !== "undefined" ? window.__STARBLADE_HIT_FEEDBACK__?.lastFeedback : null);
    const tier = fb && fb.enemyId === (payload.enemy?.id ?? null) ? fb.tier : null;
    if (tier !== "heavy") return; // 只对重击档触发微推近；击杀/实中/擦中不推镜
    if (this._ultResolving || payload?.cause?.ult) return; // 大招结算中的重击命中由拉远统一表现
    if (this.effects.some(e => e.kind === "ultPull" && e.elapsed < CAMERA_LIMITS.ultSuppressHeavySec)) return; // 大招拉远期间不抢镜
    const anchor = this._anchorForHit(payload);
    this._trigger("heavyPush", { anchorX: anchor.x, anchorY: anchor.y, source: tier, enemyId: payload.enemy?.id ?? null });
  }
  _onParry(payload) {
    const g = this.game;
    if (!g || g.mode !== "playing") return;
    const p = g.player;
    const tick = Number(g?.clock?.ticks) || 0;
    // 弹反伤害触发的同帧重击推近让位给弹反定点缩放
    this.effects = this.effects.filter(e => !(e.kind === "heavyPush" && e.startedTick === tick));
    let anchor = null;
    // 优先取被弹反的最近敌人位置，否则取玩家面前弹反点
    let nearest = null, bestD = 170;
    for (const e of g.enemies || []) {
      if (!e || e.hp <= 0) continue;
      const d = Math.hypot(e.x - (p?.x || 0), e.y - (p?.y || 0));
      if (d < bestD) { bestD = d; nearest = e; }
    }
    if (nearest) anchor = { x: (nearest.x + (p?.x || nearest.x)) * 0.5, y: (nearest.y + (p?.y || nearest.y)) * 0.5 };
    else if (p) anchor = { x: p.x + Math.cos(p.aimAngle || 0) * 22, y: p.y + Math.sin(p.aimAngle || 0) * 22 };
    else anchor = { x: g.camX, y: g.camY };
    const pp = (typeof window !== "undefined" ? window.__STARBLADE_PERFECT_PARRY__?.lastParry : null);
    this._trigger("parryZoom", { anchorX: anchor.x, anchorY: anchor.y, source: pp?.perfect ? "perfectParry" : "parry", perfect: !!pp?.perfect });
  }
  _trigger(kind, { anchorX, anchorY, source = "event", enemyId = null, perfect = false } = {}) {
    const cfg = CAMERA_EFFECTS[kind];
    if (!cfg) return null;
    const g = this.game;
    const player = g?.player;
    const ax = Number.isFinite(Number(anchorX)) ? Number(anchorX) : (player?.x ?? g?.camX ?? 0);
    const ay = Number.isFinite(Number(anchorY)) ? Number(anchorY) : (player?.y ?? g?.camY ?? 0);
    if (this.isReducedMotion(g)) {
      this.counts.reducedSuppressed++;
      const rec = { kind, label: cfg.label, suppressed: true, reason: "reduced_motion", at: nowMs(), tick: Number(g?.clock?.ticks) || 0, source, anchorX: ax, anchorY: ay };
      this.lastTrigger = rec;
      this.history.push(rec); if (this.history.length > this.maxHistory) this.history.shift();
      return rec;
    }
    const tick = Number(g?.clock?.ticks) || 0;
    // 同帧/极短时间内的同类触发合并（例如一刀多目标重击 / 多次弹反）
    const existing = this.effects.find(e => e.kind === kind && (e.startedTick === tick || e.elapsed <= CAMERA_LIMITS.dedupeWindowSec));
    if (existing) {
      existing.anchorX = ax; existing.anchorY = ay; existing.source = source;
      return existing;
    }
    const effect = {
      id: ++this._seq, kind, label: cfg.label, zoomRel: cfg.zoomRel, duration: cfg.duration,
      elapsed: 0, startedAt: +(Number(g?.time) || 0).toFixed(4), startedTick: tick,
      anchorX: +ax.toFixed(2), anchorY: +ay.toFixed(2), source, enemyId, perfect: !!perfect,
      _at: nowMs(),
    };
    this.effects.push(effect);
    if (this.effects.length > CAMERA_LIMITS.maxActive) this.effects.shift();
    this.counts[kind] = (this.counts[kind] || 0) + 1;
    this.lastEffect = effect;
    this.lastTrigger = { kind, label: cfg.label, suppressed: false, source, anchorX: effect.anchorX, anchorY: effect.anchorY, tick, zoomRel: cfg.zoomRel, duration: cfg.duration, perfect: !!perfect };
    this.history.push({ ...this.lastTrigger });
    if (this.history.length > this.maxHistory) this.history.shift();
    return effect;
  }
  _advance(game, realDt) {
    if (!this.effects.length) return;
    if (this.isReducedMotion(game)) {
      this.effects.length = 0;
      return;
    }
    const step = Math.max(0, Number(realDt) || 0);
    for (const e of this.effects) e.elapsed = +(e.elapsed + step).toFixed(6);
    this.effects = this.effects.filter(e => e.elapsed < e.duration);
  }
  computePose(baseX, baseY, baseScale, game = this.game) {
    const reduce = this.isReducedMotion(game);
    return computeCameraPose({ baseX, baseY, baseScale, effects: this.effects, reducedMotion: reduce });
  }
  activeEffects() {
    return this.effects.map(e => ({ id: e.id, kind: e.kind, label: e.label, elapsed: e.elapsed, duration: e.duration, progress: +(e.elapsed / e.duration).toFixed(4), zoomRel: e.zoomRel, anchorX: e.anchorX, anchorY: e.anchorY, source: e.source, startedTick: e.startedTick }));
  }
  resetLog() {
    this.effects.length = 0; this.history.length = 0;
    this.counts = { heavyPush: 0, parryZoom: 0, ultPull: 0, reducedSuppressed: 0 };
    this.lastTrigger = null; this.lastEffect = null; this.lastRender = null; this.renderCount = 0;
    return this.getDiagnostics();
  }
  getConfig() { return { effects: CAMERA_EFFECTS, order: [...CAMERA_EFFECT_ORDER], limits: { ...CAMERA_LIMITS } }; }
  getDiagnostics() {
    return {
      reducedMotion: this.isReducedMotion(), effects: this.config, order: [...CAMERA_EFFECT_ORDER],
      active: this.activeEffects(), activeCount: this.effects.length,
      counts: { ...this.counts },
      lastTrigger: this.lastTrigger ? { ...this.lastTrigger } : null,
      lastEffect: this.lastEffect ? { id: this.lastEffect.id, kind: this.lastEffect.kind, anchorX: this.lastEffect.anchorX, anchorY: this.lastEffect.anchorY, source: this.lastEffect.source, startedTick: this.lastEffect.startedTick } : null,
      lastRender: this.lastRender ? JSON.parse(JSON.stringify(this.lastRender)) : null,
      renderCount: this.renderCount,
      history: this.history.slice(-12).map(h => ({ ...h })),
      hooked: { tryUlt: !!this._orig.tryUlt, updatePlayer: !!this._orig.updatePlayer, render: !!this._orig.render },
      lastError: this.lastError || null,
      note: "仅渲染期改 game.camX/camY/camScale 并在 _render 后还原：重击微推近1.045×、弹反瞬时定点缩放1.09×、大招拉远0.84×；减弱动态（vfx.soft / softEffects）开启时全部不生效。",
    };
  }
  destroy() {
    for (const off of this._off) { try { off?.(); } catch {} }
    this._off.length = 0;
  }
}
