// V0022 命中四档反馈：擦中 / 实中 / 重击 / 击杀 的顿帧、震屏、音量、火花数全部集中在一张表，方便调。
// 由运行时事件与控制层统一把表里的数值落到真实战斗反馈：不再散落在各处硬编码。

export const HIT_FEEDBACK_ORDER = Object.freeze(["graze", "solid", "heavy", "kill"]);
export const HIT_FEEDBACK_TABLE = Object.freeze({
  graze: Object.freeze({
    key: "graze", label: "擦中", en: "GRAZE",
    hitstop: 0.012, shake: 2.0, volume: 0.52, sparks: 4,
    sparkSpeedMin: 110, sparkSpeedMax: 300, color: "#9fb2cc",
    desc: "低伤害擦碰：短促轻顿、小幅震屏、低声、少量火花。",
  }),
  solid: Object.freeze({
    key: "solid", label: "实中", en: "SOLID",
    hitstop: 0.028, shake: 5.5, volume: 0.74, sparks: 9,
    sparkSpeedMin: 140, sparkSpeedMax: 440, color: "#38f2ff",
    desc: "普通命中：标准顿帧、清晰震屏、正常音量与火花。",
  }),
  heavy: Object.freeze({
    key: "heavy", label: "重击", en: "HEAVY",
    hitstop: 0.072, shake: 13.0, volume: 0.92, sparks: 20,
    sparkSpeedMin: 180, sparkSpeedMax: 540, color: "#f5c451",
    desc: "重斩/暴击/看破反击：长顿帧、强震屏、高音量、大量金色火花。",
  }),
  kill: Object.freeze({
    key: "kill", label: "击杀", en: "KILL",
    hitstop: 0.096, shake: 18.0, volume: 1.0, sparks: 28,
    sparkSpeedMin: 220, sparkSpeedMax: 620, color: "#ff3b6b",
    bossHitstop: 0.14, bossShake: 28.0,
    desc: "击杀：最高档顿帧、强震屏、满音量与最多火花；首领击杀额外保留 0.14s / 28 震屏。",
  }),
});
export const HIT_FEEDBACK_TIERS = Object.freeze(HIT_FEEDBACK_ORDER.map(k => HIT_FEEDBACK_TABLE[k]));
export const HIT_FEEDBACK_RULES = Object.freeze({
  grazeUnderDamage: 16, // 非重击/非暴击且伤害 < 16 → 擦中
  heavyAtLeastDamage: 45, // 非击杀且伤害 ≥ 45 → 重击
  heavyOnCrit: true, heavyOnHeavyAttack: true, heavyOnRiposte: true, heavyOnCharged: true,
});

export function getHitFeedbackTier(tier) {
  return HIT_FEEDBACK_TABLE[tier] || null;
}
export function resolveHitFeedback(tier, { isBoss = false } = {}) {
  const cfg = HIT_FEEDBACK_TABLE[tier] || HIT_FEEDBACK_TABLE.solid;
  const bossKill = cfg.key === "kill" && !!isBoss;
  const hitstop = bossKill ? Math.max(cfg.hitstop, cfg.bossHitstop ?? cfg.hitstop) : cfg.hitstop;
  const shake = bossKill ? Math.max(cfg.shake, cfg.bossShake ?? cfg.shake) : cfg.shake;
  return {
    tier: cfg.key, label: cfg.label, en: cfg.en,
    hitstop, shake, volume: cfg.volume, sparks: cfg.sparks,
    sparkSpeedMin: cfg.sparkSpeedMin, sparkSpeedMax: cfg.sparkSpeedMax, color: cfg.color,
    isBossKill: bossKill, desc: cfg.desc,
  };
}
export function classifyHitFeedback(input = {}) {
  const {
    hpBefore, hpAfter, damage = 0, isCrit = false,
    isHeavy = false, isHeavyAttack = false, isRiposte = false, isCharged = false,
    isKill = false, isBarrelKill = false, explicitTier = null,
  } = input || {};
  if (explicitTier && HIT_FEEDBACK_TABLE[explicitTier]) return explicitTier;
  const beforeNum = Number(hpBefore), afterNum = Number(hpAfter);
  const died = isKill || isBarrelKill || (Number.isFinite(afterNum) && afterNum <= 0 && (!Number.isFinite(beforeNum) || beforeNum > 0));
  if (died) return "kill";
  const dmg = Number.isFinite(Number(damage)) ? Number(damage) : 0;
  if ((HIT_FEEDBACK_RULES.heavyOnCrit && isCrit) ||
      (HIT_FEEDBACK_RULES.heavyOnHeavyAttack && (isHeavy || isHeavyAttack)) ||
      (HIT_FEEDBACK_RULES.heavyOnRiposte && isRiposte) ||
      (HIT_FEEDBACK_RULES.heavyOnCharged && isCharged) ||
      dmg >= HIT_FEEDBACK_RULES.heavyAtLeastDamage) return "heavy";
  if (dmg < HIT_FEEDBACK_RULES.grazeUnderDamage) return "graze";
  return "solid";
}
export function formatHitFeedbackTable() {
  const rows = HIT_FEEDBACK_TIERS.map(c => `${c.label}(${c.en}): 顿帧 ${Math.round(c.hitstop * 1000)} 毫秒 · 震屏 ${c.shake} · 音量 ${c.volume} · 火花 ${c.sparks}`);
  return rows.join("\n");
}
export function summarizeHitFeedbackLog(log = []) {
  const counts = { graze: 0, solid: 0, heavy: 0, kill: 0 };
  for (const h of log) if (counts[h.tier] != null) counts[h.tier]++;
  return { total: log.length, counts };
}

const nowMs = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());
const feelLabScale = key => {
  try {
    const sc = typeof window !== "undefined" ? window.__STARBLADE_FEEL_LAB__?.getScales?.() : null;
    const v = Number(sc?.[key]);
    return Number.isFinite(v) ? Math.max(0, Math.min(3, v)) : 1;
  } catch { return 1; }
};

export class HitFeedbackSystem {
  constructor(game, hub = null) {
    this.game = game;
    this.hub = hub || (typeof window !== "undefined" ? window.__STARBLADE_HUB__ : null);
    this.table = HIT_FEEDBACK_TABLE;
    this.rules = HIT_FEEDBACK_RULES;
    this.hitLog = [];
    this.actionLog = [];
    this.audioLog = [];
    this.counts = { graze: 0, solid: 0, heavy: 0, kill: 0 };
    this.lastFeedback = null;
    this.lastAction = null;
    this.totalHits = 0;
    this.maxLog = 80;
    this.lastError = null;
    this._actionDepth = 0;
    this._action = null;
    this._hitCtx = null;
    this._audioTier = null;
    this._sparkOverride = null;
    this._currentSlash = null;
    this._slashDepth = 0;
    this._suppressShake = 0;
    this._off = [];
    this._orig = {};
    this._mountDom();
    this._hookEvents();
    this._patchGame();
    this._patchVfx();
    this._patchAudio();
    if (typeof window !== "undefined") window.__STARBLADE_HIT_FEEDBACK__ = this;
  }
  _mountDom() {
    if (typeof document === "undefined") return;
    let st = document.getElementById("sbx-hitfb-style");
    if (!st) {
      st = document.createElement("style");
      st.id = "sbx-hitfb-style";
      st.textContent = `.hitfb-tag{display:inline-flex;align-items:center;gap:4px;padding:1px 6px;border-radius:999px;border:1px solid currentColor;font:800 9px/1.4 ui-monospace,Menlo,monospace;white-space:nowrap}.hitfb-tag.graze{color:#9fb2cc}.hitfb-tag.solid{color:#38f2ff}.hitfb-tag.heavy{color:#f5c451}.hitfb-tag.kill{color:#ff3b6b}`;
      document.head.appendChild(st);
    }
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    this._off.push(g.events.on("before:slash", ({ attack, weapon }) => {
      if (!this._slashDepth) return;
      this._currentSlash = {
        attack: attack || {}, weapon,
        isHeavy: !!attack?.isHeavy, isRiposte: !!attack?.riposte, isCharged: !!attack?.chargedFinisher,
        step: attack?.step ?? 0, at: nowMs(),
      };
    }));
    this._off.push(g.events.on("slash", ({ attack, weapon }) => {
      if (!this._slashDepth) return;
      if (!this._currentSlash) this._currentSlash = {};
      this._currentSlash.attack = attack || this._currentSlash.attack || {};
      this._currentSlash.weapon = weapon || this._currentSlash.weapon;
      this._currentSlash.isHeavy = !!attack?.isHeavy;
      this._currentSlash.isRiposte = !!attack?.riposte;
      this._currentSlash.isCharged = !!attack?.chargedFinisher;
      this._currentSlash.step = attack?.step ?? 0;
      this._currentSlash.at = nowMs();
    }));
    this._off.push(g.events.on("hit", payload => this._onHit(payload || {})));
    this._off.push(g.events.on("kill", payload => this._onKill(payload || {})));
  }
  _patchGame() {
    const g = this.game;
    if (!g || g.__hitFeedbackHooked) return;
    g.__hitFeedbackHooked = true;
    const self = this;
    if (typeof g._trySlash === "function") {
      const orig = g._trySlash;
      this._orig.trySlash = orig.bind(g);
      g._trySlash = function (...args) {
        self._slashDepth++;
        if (self._slashDepth === 1) self._currentSlash = null;
        try {
          return self._runAction("slash", null, () => orig.apply(this, args));
        } finally {
          self._slashDepth = Math.max(0, self._slashDepth - 1);
          if (self._slashDepth === 0) self._currentSlash = null;
        }
      };
    }
    if (typeof g.damageEnemy === "function") {
      const orig = g.damageEnemy;
      this._orig.damageEnemy = orig.bind(g);
      g.damageEnemy = function (e, dmg, isCrit, kbX, kbY, triggerChains, isBarrelKill, cause) {
        const ctx = {
          enemy: e, preHp: e?.hp, maxHp: e?.maxHp, isCrit: !!isCrit, triggerChains: !!triggerChains,
          isBarrelKill: !!isBarrelKill, cause: cause || null,
          slashCtx: self._slashDepth > 0 ? self._currentSlash : null,
          tier: null, record: null, sparksApplied: 0, sparkSpec: null, audio: null,
        };
        const prevCtx = self._hitCtx, prevAudio = self._audioTier, prevSpark = self._sparkOverride;
        self._hitCtx = ctx;
        try {
          return self._runAction("hit", e, () => orig.call(this, e, dmg, isCrit, kbX, kbY, triggerChains, isBarrelKill, cause));
        } finally {
          self._hitCtx = prevCtx;
          self._sparkOverride = prevSpark;
          self._audioTier = prevAudio;
        }
      };
    }
    if (typeof g._killEnemy === "function") {
      const orig = g._killEnemy;
      this._orig.killEnemy = orig.bind(g);
      g._killEnemy = function (e, isBarrelKill = false, cause = null) {
        return self._runAction("kill", e, () => orig.call(this, e, isBarrelKill, cause));
      };
    }
  }
  _patchVfx() {
    const v = this.game?.vfx;
    if (!v || v.__hitFeedbackPatched) return;
    v.__hitFeedbackPatched = true;
    const self = this;
    this._orig.addShake = v.addShake.bind(v);
    this._orig.spawnSparks = v.spawnSparks.bind(v);
    v.addShake = function (mag, dx = 0, dy = 0) {
      if (self._suppressShake > 0) {
        self._suppressedShakes?.push({ mag, dx, dy });
        return;
      }
      return self._orig.addShake(mag, dx, dy);
    };
    v.spawnSparks = function (x, y, count, color, dirAngle = null, spread = Math.PI * 2, speedMin = 120, speedMax = 440) {
      const ov = self._sparkOverride;
      if (ov && (!ov.enemy || (Math.abs(x - ov.enemy.x) < 2.5 && Math.abs(y - ov.enemy.y) < 2.5))) {
        self._sparkOverride = null;
        const cfg = ov.cfg;
        const before = v.particles.length;
        const res = self._orig.spawnSparks(x, y, cfg.sparks, cfg.color, dirAngle, spread, cfg.sparkSpeedMin, cfg.sparkSpeedMax);
        const applied = Math.max(0, v.particles.length - before);
        if (ov.hitCtx) {
          ov.hitCtx.sparksApplied = applied;
          ov.hitCtx.sparkSpec = { count: cfg.sparks, color: cfg.color };
          if (ov.hitCtx.record) {
            ov.hitCtx.record.applied.sparks = applied;
            ov.hitCtx.record.sparkSpec = { count: cfg.sparks, color: cfg.color };
          }
        }
        if (ov.hitCtx === null || !ov.hitCtx) {
          const last = self.hitLog[self.hitLog.length - 1];
          if (last && last.tier === ov.tier) { last.applied.sparks = applied; last.sparkSpec = { count: cfg.sparks, color: cfg.color }; }
        }
        return res;
      }
      return self._orig.spawnSparks(x, y, count, color, dirAngle, spread, speedMin, speedMax);
    };
  }
  _patchAudio() {
    const a = this.game?.audio;
    if (!a || a.__hitFeedbackPatched) return;
    a.__hitFeedbackPatched = true;
    const self = this;
    this._orig.playHit = a.playHit.bind(a);
    this._orig.playKill = a.playKill.bind(a);
    a.playHit = function (crit = false, combo = 0, opts = {}) {
      const tier = self._audioTier;
      const cfg = tier ? HIT_FEEDBACK_TABLE[tier] : null;
      let useOpts = opts || {};
      if (cfg && useOpts.volume == null) useOpts = { ...useOpts, volume: cfg.volume };
      const entry = self._orig.playHit(crit, combo, useOpts);
      if (cfg) self._logAudio("hit", tier, { volume: cfg.volume, requestedVolume: useOpts.volume, gain: entry?.gain ?? null, baseGain: entry?.baseGain ?? null, volumeScale: entry?.volumeScale ?? null, style: entry?.style || useOpts.style || null });
      return entry;
    };
    a.playKill = function (isBoss = false, opts = {}) {
      const tier = self._audioTier || "kill";
      const cfg = HIT_FEEDBACK_TABLE[tier] || HIT_FEEDBACK_TABLE.kill;
      const useOpts = { ...(opts || {}), volume: cfg.volume };
      const ret = self._orig.playKill(isBoss, useOpts);
      self._logAudio("kill", tier, { volume: cfg.volume, requestedVolume: cfg.volume, isBoss: !!isBoss, lastKillInfo: a.lastKillInfo ? { ...a.lastKillInfo } : null });
      return ret;
    };
  }
  _logAudio(kind, tier, detail) {
    const cfg = HIT_FEEDBACK_TABLE[tier] || HIT_FEEDBACK_TABLE.solid;
    const rec = { at: nowMs(), kind, tier, volume: cfg.volume, ...detail };
    this.audioLog.push(rec);
    if (this.audioLog.length > this.maxLog) this.audioLog.shift();
    if (this._hitCtx?.record && this._hitCtx.record.audio == null) {
      this._hitCtx.record.audio = rec;
      this._hitCtx.record.applied.volume = cfg.volume;
    }
    return rec;
  }
  _runAction(kind, enemy, fn) {
    const outer = this._actionDepth === 0;
    let action = null;
    if (outer) {
      action = {
        seq: (this.actionSeq = (this.actionSeq || 0) + 1),
        kind, enemyId: enemy?.id ?? null, startedAt: nowMs(),
        hitstopBefore: Number(this.game?.hitstop) || 0,
        hits: [], suppressedShakes: [],
        appliedHitstop: null, appliedShake: null, strongestTier: null, finishedAt: null,
      };
      this._action = action;
      this._suppressedShakes = action.suppressedShakes;
      this._suppressShake++;
    }
    this._actionDepth++;
    try {
      return fn();
    } finally {
      this._actionDepth--;
      if (outer) {
        try { this._finishAction(action); }
        finally { this._suppressShake = Math.max(0, this._suppressShake - 1); this._action = null; this._suppressedShakes = null; }
      }
    }
  }
  _finishAction(action) {
    const g = this.game;
    action.finishedAt = nowMs();
    if (!action.hits.length) {
      // 未命中：把被抑制的原挥击/技能震屏补回去，保持未命中手感不变
      for (const s of action.suppressedShakes) this._orig.addShake?.(s.mag, s.dx || 0, s.dy || 0);
      action.replayedShakes = action.suppressedShakes.length;
      this.lastAction = action;
      return;
    }
    let strongest = "graze";
    let bossKill = false;
    for (const h of action.hits) {
      if (HIT_FEEDBACK_ORDER.indexOf(h.tier) > HIT_FEEDBACK_ORDER.indexOf(strongest)) strongest = h.tier;
      if (h.tier === "kill" && h.isBoss) bossKill = true;
    }
    const resolved = resolveHitFeedback(strongest, { isBoss: bossKill });
    const hitstopValue = resolved.hitstop * feelLabScale("hitstopScale");
    const shakeValue = resolved.shake * feelLabScale("shakeScale");
    if (g) {
      g.hitstop = Math.max(action.hitstopBefore, hitstopValue);
    }
    action.appliedHitstop = hitstopValue;
    action.appliedShake = shakeValue;
    action.strongestTier = strongest;
    action.bossKill = bossKill;
    // 震屏按最强档结算一次（原本散落的 addShake 已被抑制），方向朝命中点或玩家瞄准方向
    let dx = 0, dy = 0;
    if (g?.player) {
      const h = action.hits.find(x => x.tier === strongest) || action.hits[action.hits.length - 1];
      if (h?.enemy && Number.isFinite(h.enemy.x)) {
        dx = h.enemy.x - g.player.x; dy = h.enemy.y - g.player.y;
      } else {
        dx = Math.cos(g.player.aimAngle || 0); dy = Math.sin(g.player.aimAngle || 0);
      }
    }
    if (shakeValue > 0) this._orig.addShake?.(shakeValue, dx, dy);
    for (const h of action.hits) {
      h.applied.hitstop = hitstopValue;
      h.applied.shake = shakeValue;
      h.actionSeq = action.seq;
      h.actionKind = action.kind;
    }
    this.lastAction = action;
    this.actionLog.push({
      seq: action.seq, kind: action.kind, hitCount: action.hits.length, tiers: action.hits.map(h => h.tier),
      strongestTier: strongest, appliedHitstop: hitstopValue, appliedShake: shakeValue,
      bossKill, hitstopBefore: action.hitstopBefore, finishedAt: action.finishedAt,
    });
    if (this.actionLog.length > this.maxLog) this.actionLog.shift();
  }
  _onHit(payload) {
    const ctx = this._hitCtx;
    const enemy = payload.enemy || ctx?.enemy;
    if (!enemy) return null;
    const damage = Number.isFinite(Number(payload.damage)) ? Number(payload.damage) : (Number(ctx?.preHp) - Number(enemy.hp)) || 0;
    const slashCtx = ctx?.slashCtx || null;
    const tier = classifyHitFeedback({
      hpBefore: ctx?.preHp ?? (enemy.hp + damage), hpAfter: enemy.hp, maxHp: ctx?.maxHp ?? enemy.maxHp,
      damage, isCrit: !!payload.isCrit, isHeavyAttack: !!slashCtx?.isHeavy, isRiposte: !!slashCtx?.isRiposte,
      isCharged: !!slashCtx?.isCharged, isKill: enemy.hp <= 0 || !!payload.isBarrelKill,
      isBarrelKill: !!payload.isBarrelKill, source: slashCtx ? "slash" : (ctx ? "damage" : "event"),
    });
    const cfg = resolveHitFeedback(tier, { isBoss: !!enemy.isBoss && tier === "kill" });
    const record = {
      seq: (this.hitSeq = (this.hitSeq || 0) + 1), at: nowMs(), tier, label: cfg.label, en: cfg.en,
      damage, isCrit: !!payload.isCrit, isKill: tier === "kill", isBoss: !!enemy.isBoss,
      enemyId: enemy.id ?? null, enemyType: enemy.type || "unknown", enemy: { x: enemy.x, y: enemy.y, hp: enemy.hp, maxHp: enemy.maxHp },
      source: slashCtx ? "slash" : (ctx ? "damage" : "event"),
      isHeavyAttack: !!slashCtx?.isHeavy, isRiposte: !!slashCtx?.isRiposte, isCharged: !!slashCtx?.isCharged,
      config: { hitstop: cfg.hitstop, shake: cfg.shake, volume: cfg.volume, sparks: cfg.sparks },
      applied: { hitstop: null, shake: null, volume: null, sparks: null },
      audio: null, actionSeq: this._action?.seq ?? null,
    };
    if (ctx) { ctx.tier = tier; ctx.record = record; }
    this._audioTier = tier;
    // 覆盖随后的 vfx.spawnSparks 调用为表里的火花数与颜色
    this._sparkOverride = { enemy, cfg, hitCtx: ctx || null, tier };
    if (this._action) this._action.hits.push(record);
    else {
      // 事件外单独触发：立即结算
      if (this.game?.vfx) {
        const before = this.game.vfx.particles.length;
        this._orig.spawnSparks?.(enemy.x, enemy.y, cfg.sparks, cfg.color, null, Math.PI * 2, cfg.sparkSpeedMin, cfg.sparkSpeedMax);
        record.applied.sparks = Math.max(0, this.game.vfx.particles.length - before);
      }
      const hsScale = feelLabScale("hitstopScale"), shScale = feelLabScale("shakeScale");
      const appliedHitstop = cfg.hitstop * hsScale, appliedShake = cfg.shake * shScale;
      this.game && (this.game.hitstop = Math.max(Number(this.game.hitstop) || 0, appliedHitstop));
      this._orig.addShake?.(appliedShake, enemy.x - (this.game?.player?.x || 0), enemy.y - (this.game?.player?.y || 0));
      record.applied.hitstop = appliedHitstop; record.applied.shake = appliedShake;
    }
    this.hitLog.push(record);
    if (this.hitLog.length > this.maxLog) this.hitLog.shift();
    this.totalHits++;
    this.counts[tier] = (this.counts[tier] || 0) + 1;
    this.lastFeedback = record;
    return record;
  }
  _onKill(payload) {
    const enemy = payload.enemy;
    if (!enemy) return;
    this._audioTier = "kill";
    const ctx = this._hitCtx;
    if (ctx && ctx.enemy === enemy) {
      // 击杀来自刚结算的伤害：主命中记录已按 kill 档（或保留既有），不重复记录，音量改用击杀档
      if (ctx.record) {
        ctx.record.isKill = true;
        if (ctx.record.tier !== "kill") {
          // 处决等先伤后杀：补一条击杀档记录以便观察/调音，但火花在命中时已按原档结算
          const cfg = resolveHitFeedback("kill", { isBoss: !!enemy.isBoss });
          const rec = { ...ctx.record, seq: (this.hitSeq = (this.hitSeq || 0) + 1), at: nowMs(), tier: "kill", label: cfg.label, en: cfg.en, isKill: true, config: { hitstop: cfg.hitstop, shake: cfg.shake, volume: cfg.volume, sparks: cfg.sparks }, applied: { ...ctx.record.applied }, audio: null, upgradedFrom: ctx.record.tier };
          if (this._action) this._action.hits.push(rec);
          this.hitLog.push(rec); if (this.hitLog.length > this.maxLog) this.hitLog.shift();
          this.totalHits++; this.counts.kill = (this.counts.kill || 0) + 1; this.lastFeedback = rec;
        }
      }
      return;
    }
    // 独立击杀（如处决链、爆炸连锁、召唤物直接 _killEnemy）：记一条击杀档并补表里的火花
    const cfg = resolveHitFeedback("kill", { isBoss: !!enemy.isBoss });
    const rec = {
      seq: (this.hitSeq = (this.hitSeq || 0) + 1), at: nowMs(), tier: "kill", label: cfg.label, en: cfg.en,
      damage: 0, isCrit: false, isKill: true, isBoss: !!enemy.isBoss,
      enemyId: enemy.id ?? null, enemyType: enemy.type || "unknown", enemy: { x: enemy.x, y: enemy.y, hp: enemy.hp, maxHp: enemy.maxHp },
      source: "kill_event", config: { hitstop: cfg.hitstop, shake: cfg.shake, volume: cfg.volume, sparks: cfg.sparks },
      applied: { hitstop: null, shake: null, volume: null, sparks: null }, audio: null, actionSeq: this._action?.seq ?? null,
    };
    const before = this.game?.vfx?.particles?.length ?? 0;
    this._orig.spawnSparks?.(enemy.x, enemy.y, cfg.sparks, cfg.color, null, Math.PI * 2, cfg.sparkSpeedMin, cfg.sparkSpeedMax);
    rec.applied.sparks = Math.max(0, (this.game?.vfx?.particles?.length ?? 0) - before);
    if (this._action) this._action.hits.push(rec);
    else {
      if (this.game) this.game.hitstop = Math.max(Number(this.game.hitstop) || 0, cfg.hitstop);
      this._orig.addShake?.(cfg.shake, enemy.x - (this.game?.player?.x || 0), enemy.y - (this.game?.player?.y || 0));
      rec.applied.hitstop = cfg.hitstop; rec.applied.shake = cfg.shake;
    }
    this.hitLog.push(rec); if (this.hitLog.length > this.maxLog) this.hitLog.shift();
    this.totalHits++; this.counts.kill = (this.counts.kill || 0) + 1; this.lastFeedback = rec;
  }
  getTable() { return HIT_FEEDBACK_TABLE; }
  formatTable() { return formatHitFeedbackTable(); }
  getDiagnostics() {
    return {
      table: this.table, order: [...HIT_FEEDBACK_ORDER], rules: { ...HIT_FEEDBACK_RULES },
      tableText: formatHitFeedbackTable(),
      counts: { ...this.counts }, totalHits: this.totalHits,
      lastFeedback: this.lastFeedback ? JSON.parse(JSON.stringify(this.lastFeedback)) : null,
      lastAction: this.lastAction ? JSON.parse(JSON.stringify(this.lastAction)) : null,
      hitLog: this.hitLog.map(h => JSON.parse(JSON.stringify(h))),
      actionLog: this.actionLog.map(a => JSON.parse(JSON.stringify(a))),
      audioLog: this.audioLog.slice(-12).map(a => JSON.parse(JSON.stringify(a))),
      hooked: {
        trySlash: !!this._orig.trySlash, damageEnemy: !!this._orig.damageEnemy, killEnemy: !!this._orig.killEnemy,
        addShake: !!this._orig.addShake, spawnSparks: !!this._orig.spawnSparks,
        playHit: !!this._orig.playHit, playKill: !!this._orig.playKill,
      },
      lastError: this.lastError,
    };
  }
  resetLog() {
    this.hitLog.length = 0; this.actionLog.length = 0; this.audioLog.length = 0;
    this.counts = { graze: 0, solid: 0, heavy: 0, kill: 0 };
    this.lastFeedback = null; this.lastAction = null; this.totalHits = 0;
    return this.getDiagnostics();
  }
  destroy() {
    for (const off of this._off) { try { off?.(); } catch {} }
    this._off.length = 0;
  }
}
