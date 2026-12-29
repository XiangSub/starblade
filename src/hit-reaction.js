// V0023 方向受击：敌人按受击方向后仰、转身、踉跄，不再只有闪白和位移。
// 依据命中方向与档位生成方向性受击姿态：位置后仰偏移 + 侧向踉跄晃动 + 身体倾角 + 实际转身（朝向受击来源/侧扭）。
// 不修改 game.js 绘制与敌人 AI：运行时包装 _drawEnemies 施加姿态再还原，包装 _updateEnemies 推进/回收反应并落转身。

import { HIT_FEEDBACK_TABLE, classifyHitFeedback } from "./hit-feedback.js";

export const HIT_REACTION_ORDER = Object.freeze(["graze", "solid", "heavy", "kill"]);
export const HIT_REACTION_TABLE = Object.freeze({
  graze: Object.freeze({
    tier: "graze", label: "轻晃", recoil: 5, tilt: 0.10, turn: 0.14,
    stagger: 0.12, staggerAmp: 3, staggerCycles: 1.6, desc: "擦中：小幅后仰、轻微转身与短促踉跄。",
  }),
  solid: Object.freeze({
    tier: "solid", label: "后仰踉跄", recoil: 10, tilt: 0.20, turn: 0.26,
    stagger: 0.18, staggerAmp: 6, staggerCycles: 1.8, desc: "实中：明显后仰、转身回望受击方向并踉跄两步。",
  }),
  heavy: Object.freeze({
    tier: "heavy", label: "重击失衡", recoil: 20, tilt: 0.34, turn: 0.42,
    stagger: 0.28, staggerAmp: 11, staggerCycles: 2.0, desc: "重击：大幅后仰、强烈转身与明显踉跄摆动。",
  }),
  kill: Object.freeze({
    tier: "kill", label: "击飞踉跄", recoil: 24, tilt: 0.40, turn: 0.50,
    stagger: 0.32, staggerAmp: 13, staggerCycles: 2.2, desc: "击杀：最强后仰与失衡摆动。",
  }),
});
export const HIT_REACTION_RULES = Object.freeze({
  defaultFacingTwist: 0.38, // 正面受击时的确定性侧扭比例（避免完全无转身）
  sideFallback: 1,
  minDirectionEps: 1e-4,
});

export const wrapAngle = a => {
  let x = Number.isFinite(Number(a)) ? Number(a) : 0;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function normalizeHitDirection(dirX, dirY, fallbackAngle = 0) {
  let x = Number(dirX) || 0, y = Number(dirY) || 0;
  let len = Math.hypot(x, y);
  if (len < HIT_REACTION_RULES.minDirectionEps) {
    // 无击退向量时：按敌人朝向后仰（朝身后被推）
    const a = (Number(fallbackAngle) || 0) + Math.PI;
    x = Math.cos(a); y = Math.sin(a); len = 1;
  } else { x /= len; y /= len; }
  return { dirX: x, dirY: y, angle: Math.atan2(y, x) };
}
export function computeHitReaction({ enemyAngle = 0, dirX = 1, dirY = 0, tier = "solid", damage = 0, isCrit = false, hitCount = 1 } = {}) {
  const cfg = HIT_REACTION_TABLE[tier] || HIT_REACTION_TABLE.solid;
  const baseAngle = Number.isFinite(Number(enemyAngle)) ? Number(enemyAngle) : 0;
  const dir = normalizeHitDirection(dirX, dirY, baseAngle);
  const sourceAngle = Math.atan2(-dir.dirY, -dir.dirX); // 受击来源方向（敌人面向来源即“转身”）
  const faceX = Math.cos(baseAngle), faceY = Math.sin(baseAngle);
  const cross = faceX * dir.dirY - faceY * dir.dirX;
  let side = Math.abs(cross) > 0.05 ? Math.sign(cross) : 0;
  if (!side) side = Math.cos(dir.angle - baseAngle) >= 0 ? HIT_REACTION_RULES.sideFallback : -HIT_REACTION_RULES.sideFallback;
  let deltaToSource = wrapAngle(sourceAngle - baseAngle);
  // 正背后受击时 ±π 等价，用受击侧决定转身方向，避免左右受击转成同向
  if (Math.abs(Math.abs(deltaToSource) - Math.PI) < 0.08) deltaToSource = Math.PI * side;
  const maxTurn = cfg.turn;
  const turnBase = clamp(deltaToSource, -maxTurn, maxTurn);
  const twist = side * maxTurn * HIT_REACTION_RULES.defaultFacingTwist;
  const turn = turnBase + twist;
  const lean = side * cfg.tilt;
  return {
    tier: cfg.tier, label: cfg.label, desc: cfg.desc,
    dirX: +dir.dirX.toFixed(4), dirY: +dir.dirY.toFixed(4), angle: +dir.angle.toFixed(4),
    sourceAngle: +sourceAngle.toFixed(4), facingBefore: +baseAngle.toFixed(4),
    side, turn: +turn.toFixed(4), lean: +lean.toFixed(4),
    recoil: cfg.recoil, tilt: cfg.tilt, staggerAmp: cfg.staggerAmp, staggerCycles: cfg.staggerCycles,
    duration: cfg.stagger, damage: Number(damage) || 0, isCrit: !!isCrit, hitCount: Math.max(1, Math.floor(Number(hitCount) || 1)),
  };
}
export function reactionPose(reaction, age = 0) {
  if (!reaction) return { active: false, t: 0, envelope: 0, turnAngle: 0, leanAngle: 0, staggerAngle: 0, angleOffset: 0, offsetX: 0, offsetY: 0, stage: "idle", activeName: "无" };
  const duration = Math.max(0.01, Number(reaction.duration) || 0.18);
  const t = clamp((Number(age) || 0) / duration, 0, 1);
  // 后仰主包络：受击瞬间最大，随后弹性回落（轻微回弹）
  const envelope = Math.pow(1 - t, 1.12) * (1 + 0.26 * t * Math.sin(t * Math.PI * 3));
  // 踉跄摆动：在持续时间内来回失衡 1.5~2.2 次
  const cycles = Number(reaction.staggerCycles) || 1.8;
  const staggerEnv = Math.sin(t * Math.PI * 2 * cycles) * Math.pow(1 - t, 1.05);
  const active = t < 0.9999;
  const turnAngle = active ? +(reaction.turn * envelope).toFixed(5) : 0;
  const leanAngle = active ? +(reaction.lean * envelope).toFixed(5) : 0;
  const tilt = Number(reaction.tilt) || 0.2;
  const staggerAngle = active ? +(tilt * 0.38 * staggerEnv).toFixed(5) : 0;
  const angleOffset = +(leanAngle + staggerAngle).toFixed(5);
  const rawDirX = Number(reaction.dirX), rawDirY = Number(reaction.dirY);
  const dirX = Number.isFinite(rawDirX) ? rawDirX : 1;
  const dirY = Number.isFinite(rawDirY) ? rawDirY : 0;
  const perpX = -dirY, perpY = dirX;
  const recoil = (Number(reaction.recoil) || 0) * envelope;
  const lateral = (Number(reaction.staggerAmp) || 0) * staggerEnv;
  const offsetX = active ? +(dirX * recoil + perpX * lateral).toFixed(4) : 0;
  const offsetY = active ? +(dirY * recoil + perpY * lateral).toFixed(4) : 0;
  const stage = !active ? "回稳" : t < 0.24 ? "后仰" : t < 0.72 ? "转身踉跄" : "收势";
  return {
    active, t: +t.toFixed(4), envelope: +envelope.toFixed(4),
    turnAngle, leanAngle, staggerAngle, angleOffset, offsetX, offsetY,
    stage, activeName: active ? stage : "回稳", staggerEnv: +staggerEnv.toFixed(4),
    dirX, dirY,
  };
}

const nowMs = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());

export class HitReactionSystem {
  constructor(game, hub = null) {
    this.game = game;
    this.hub = hub || (typeof window !== "undefined" ? window.__STARBLADE_HUB__ : null);
    this.table = HIT_REACTION_TABLE;
    this.counts = { graze: 0, solid: 0, heavy: 0, kill: 0 };
    this.history = [];
    this.maxHistory = 80;
    this.lastReaction = null;
    this.lastRenderPoses = [];
    this.lastUpdatePoses = [];
    this.renderPasses = 0;
    this.totalReactions = 0;
    this.expiredCount = 0;
    this.maxObservedPose = { offset: 0, angle: 0, stagger: 0 };
    this._hitStack = [];
    this._off = [];
    this._orig = {};
    this._hookEvents();
    this._patchDamage();
    this._patchUpdate();
    this._patchDraw();
    if (typeof window !== "undefined") window.__STARBLADE_HIT_REACTION__ = this;
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    this._off.push(g.events.on("hit", payload => this._onHit(payload || {})));
    this._off.push(g.events.on("slash", () => {
      // 受击时若上一刀命中方向缺失，仍以实际 kb 为准；保留监听点便于后续扩展
    }));
  }
  _patchDamage() {
    const g = this.game;
    if (!g || typeof g.damageEnemy !== "function") return;
    const prev = g.damageEnemy;
    this._orig.damageEnemy = prev.bind(g);
    const self = this;
    g.damageEnemy = function (e, dmg, isCrit, kbX, kbY, triggerChains, isBarrelKill, cause) {
      const ctx = {
        enemy: e, preHp: e?.hp, damage: dmg, isCrit: !!isCrit,
        kbX: Number(kbX) || 0, kbY: Number(kbY) || 0,
        cause: cause || null, triggerChains: !!triggerChains, isBarrelKill: !!isBarrelKill,
      };
      self._hitStack.push(ctx);
      try {
        return prev.apply(this, arguments);
      } finally {
        const idx = self._hitStack.lastIndexOf(ctx);
        if (idx >= 0) self._hitStack.splice(idx, 1);
      }
    };
  }
  _patchUpdate() {
    const g = this.game;
    if (!g || typeof g._updateEnemies !== "function" || g.__hitReactionHooked) return;
    g.__hitReactionHooked = true;
    const orig = g._updateEnemies;
    this._orig.updateEnemies = orig.bind(g);
    const self = this;
    g._updateEnemies = function (dt) {
      self._preEnemies(dt);
      const ret = orig.call(this, dt);
      self._postEnemies(dt);
      return ret;
    };
  }
  _patchDraw() {
    const g = this.game;
    if (!g || typeof g._drawEnemies !== "function" || g.__hitReactionDrawHooked) return;
    g.__hitReactionDrawHooked = true;
    const orig = g._drawEnemies;
    this._orig.drawEnemies = orig.bind(g);
    const self = this;
    g._drawEnemies = function (ctx, isBloom) {
      const applied = self._applyDrawPose(this);
      try {
        return orig.call(this, ctx, isBloom);
      } finally {
        self._restoreDrawPose(applied);
        if (!isBloom) self._drawReactionCues(ctx, applied);
        self.lastRenderPoses = applied.map(a => ({
          enemyId: a.enemy.id ?? null, enemyType: a.enemy.type || "unknown", tier: a.reaction.tier,
          hitDirX: a.reaction.dirX, hitDirY: a.reaction.dirY,
          offsetX: a.pose.offsetX, offsetY: a.pose.offsetY,
          angleOffset: a.pose.angleOffset, turnAngle: a.pose.turnAngle,
          leanAngle: a.pose.leanAngle, staggerAngle: a.pose.staggerAngle,
          age: +a.reaction.age.toFixed(4), stage: a.pose.stage, active: a.pose.active,
          angleAtDraw: a.appliedAngle, baseAngle: a.savedAngle, xAtDraw: a.appliedX, yAtDraw: a.appliedY,
        }));
        self.renderPasses++;
      }
    };
  }
  _resolveDirection(ctx, enemy) {
    let dx = ctx?.kbX || 0, dy = ctx?.kbY || 0;
    if (Math.hypot(dx, dy) < HIT_REACTION_RULES.minDirectionEps) {
      const p = this.game?.player;
      if (p) { dx = (Number(enemy.x) || 0) - p.x; dy = (Number(enemy.y) || 0) - p.y; }
    }
    const facing = Number.isFinite(Number(enemy.angle)) ? Number(enemy.angle) : 0;
    const dir = normalizeHitDirection(dx, dy, facing);
    return dir;
  }
  _onHit(payload) {
    const g = this.game;
    const enemy = payload.enemy;
    if (!g || !enemy) return null;
    let ctx = null;
    for (let i = this._hitStack.length - 1; i >= 0; i--) {
      if (this._hitStack[i].enemy === enemy) { ctx = this._hitStack[i]; break; }
    }
    const prevReaction = enemy.hitReaction || null;
    // 若上一次反应还在生效，先撤掉它施加的转身，避免角度叠加漂移
    if (prevReaction?.appliedTurn) {
      enemy.angle = (Number.isFinite(Number(enemy.angle)) ? Number(enemy.angle) : 0) - prevReaction.appliedTurn;
    }
    const baseAngle = Number.isFinite(Number(enemy.angle)) ? Number(enemy.angle) : 0;
    const dir = this._resolveDirection(ctx, enemy);
    // 优先沿用 HitFeedback 已判定的档位，确保与命中反馈表一致；否则本地按同一规则判档
    let tier = null;
    const fb = (typeof window !== "undefined" ? window.__STARBLADE_HIT_FEEDBACK__ : null)?.lastFeedback;
    if (fb && fb.enemyId === (enemy.id ?? null) && Math.abs((fb.damage ?? 0) - (Number(payload.damage) || 0)) < 1e-6) tier = fb.tier;
    if (!tier) {
      tier = classifyHitFeedback({
        hpBefore: ctx?.preHp ?? (Number(enemy.hp) + (Number(payload.damage) || 0)),
        hpAfter: enemy.hp, maxHp: enemy.maxHp, damage: Number(payload.damage) || 0,
        isCrit: !!payload.isCrit, isKill: enemy.hp <= 0 || !!ctx?.isBarrelKill, isBarrelKill: !!ctx?.isBarrelKill,
      });
    }
    const profile = computeHitReaction({
      enemyAngle: baseAngle, dirX: dir.dirX, dirY: dir.dirY, tier,
      damage: Number(payload.damage) || 0, isCrit: !!payload.isCrit,
      hitCount: (prevReaction?.hitCount || 0) + 1,
    });
    const initialPose = reactionPose(profile, 0);
    const tick = Number(this.game?.clock?.ticks) || 0;
    const reaction = {
      ...profile,
      id: `${tick}:${enemy.id ?? "e"}:${profile.hitCount}`,
      age: 0, startedAtTick: tick, stage: initialPose.stage, pose: initialPose,
      appliedTurn: initialPose.turnAngle,
      baseAngle: +baseAngle.toFixed(4),
      enemyId: enemy.id ?? null, enemyType: enemy.type || "unknown",
      isBoss: !!enemy.isBoss, isKill: enemy.hp <= 0,
    };
    enemy.hitReaction = reaction;
    // 立即落一次转身，让受击当帧/静止画面就能看到身体朝受击方向转动
    enemy.angle = baseAngle + initialPose.turnAngle;
    this.totalReactions++;
    this.counts[tier] = (this.counts[tier] || 0) + 1;
    const entry = {
      id: reaction.id, at: nowMs(), startedAtTick: tick, enemyId: reaction.enemyId, enemyType: reaction.enemyType,
      tier, label: reaction.label, dirX: reaction.dirX, dirY: reaction.dirY, angle: reaction.angle,
      sourceAngle: reaction.sourceAngle, turn: reaction.turn, lean: reaction.lean,
      recoil: reaction.recoil, stagger: reaction.duration, staggerAmp: reaction.staggerAmp,
      pose0: initialPose, hitCount: reaction.hitCount, isKill: reaction.isKill, isBoss: reaction.isBoss,
    };
    this.lastReaction = entry;
    this.history.push(entry);
    if (this.history.length > this.maxHistory) this.history.shift();
    return entry;
  }
  _preEnemies() {
    const list = this.game?.enemies;
    if (!Array.isArray(list)) return;
    for (const e of list) {
      const r = e?.hitReaction;
      if (r?.appliedTurn) {
        e.angle = (Number.isFinite(Number(e.angle)) ? Number(e.angle) : 0) - r.appliedTurn;
        r.appliedTurn = 0;
      }
    }
  }
  _postEnemies(dt) {
    const list = this.game?.enemies;
    if (!Array.isArray(list)) return;
    const step = Math.max(0, Number(dt) || 0);
    const updatePoses = [];
    for (const e of list) {
      const r = e?.hitReaction;
      if (!r) continue;
      r.age = Math.max(0, (Number(r.age) || 0) + step);
      if (e.hp <= 0 || r.age >= r.duration) {
        if (r.appliedTurn) {
          e.angle = (Number.isFinite(Number(e.angle)) ? Number(e.angle) : 0) - r.appliedTurn;
          r.appliedTurn = 0;
        }
        delete e.hitReaction;
        this.expiredCount++;
        continue;
      }
      const pose = reactionPose(r, r.age);
      r.pose = pose;
      r.stage = pose.stage;
      const current = Number.isFinite(Number(e.angle)) ? Number(e.angle) : 0;
      e.angle = current + pose.turnAngle;
      r.appliedTurn = pose.turnAngle;
      updatePoses.push({ enemyId: e.id ?? null, tier: r.tier, age: +r.age.toFixed(4), offsetX: pose.offsetX, offsetY: pose.offsetY, angleOffset: pose.angleOffset, turnAngle: pose.turnAngle, stage: pose.stage });
      this.maxObservedPose.offset = Math.max(this.maxObservedPose.offset, Math.hypot(pose.offsetX, pose.offsetY));
      this.maxObservedPose.angle = Math.max(this.maxObservedPose.angle, Math.abs(pose.angleOffset));
      this.maxObservedPose.stagger = Math.max(this.maxObservedPose.stagger, Math.abs(pose.staggerAngle));
    }
    if (updatePoses.length) this.lastUpdatePoses = updatePoses;
  }
  _applyDrawPose(game) {
    const applied = [];
    const list = game?.enemies;
    if (!Array.isArray(list)) return applied;
    for (const e of list) {
      const r = e?.hitReaction;
      if (!r || e.hp <= 0) continue;
      const pose = r.pose && Math.abs((r.pose.t || 0) - ((Number(r.age) || 0) / Math.max(0.01, r.duration))) < 0.2 ? r.pose : reactionPose(r, r.age);
      if (!pose.active) continue;
      const savedX = e.x, savedY = e.y, savedAngle = Number.isFinite(Number(e.angle)) ? Number(e.angle) : 0;
      e.x = savedX + pose.offsetX;
      e.y = savedY + pose.offsetY;
      e.angle = savedAngle + pose.angleOffset;
      applied.push({
        enemy: e, reaction: r, pose,
        baseX: savedX, baseY: savedY, savedAngle,
        appliedX: e.x, appliedY: e.y, appliedAngle: e.angle,
      });
    }
    return applied;
  }
  _restoreDrawPose(applied) {
    for (const a of applied) {
      a.enemy.x = a.baseX; a.enemy.y = a.baseY; a.enemy.angle = a.savedAngle;
    }
  }
  _drawReactionCues(ctx, applied) {
    if (!ctx || !applied?.length) return;
    for (const a of applied) {
      const { pose, reaction: r, baseX: x, baseY: y, enemy: e } = a;
      if (!pose.active || pose.envelope <= 0.015) continue;
      const color = HIT_FEEDBACK_TABLE[r.tier]?.color || "#38f2ff";
      const r0 = (Number(e.r) || 18) + 5;
      ctx.save();
      ctx.translate(x + pose.offsetX, y + pose.offsetY);
      ctx.rotate(r.angle);
      ctx.globalAlpha = Math.min(0.78, 0.18 + pose.envelope * 0.58);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      // 受击来源侧弧（位于来向，显示方向）
      ctx.beginPath(); ctx.arc(0, 0, r0, Math.PI - 0.85, Math.PI + 0.85); ctx.stroke();
      // 击退方向拖影线
      const trail = 8 + pose.envelope * 16;
      ctx.beginPath(); ctx.moveTo(r0 * 0.55, -5); ctx.lineTo(r0 * 0.55 + trail, -5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r0 * 0.55, 5); ctx.lineTo(r0 * 0.55 + trail * 0.8, 5); ctx.stroke();
      // 踉跄侧向摆动标记
      if (Math.abs(pose.staggerEnv) > 0.12) {
        const sideY = Math.sign(pose.staggerEnv) * (r0 + 4);
        ctx.globalAlpha *= 0.75;
        ctx.beginPath(); ctx.arc(0, sideY, 2.4, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
      }
      ctx.restore();
    }
  }
  getReaction(enemy) { return enemy?.hitReaction || null; }
  getPose(enemy, age = null) {
    const r = enemy?.hitReaction;
    if (!r) return reactionPose(null, 0);
    return reactionPose(r, age == null ? (r.age || 0) : age);
  }
  getTable() { return HIT_REACTION_TABLE; }
  resetLog() {
    this.history.length = 0; this.counts = { graze: 0, solid: 0, heavy: 0, kill: 0 };
    this.lastReaction = null; this.lastRenderPoses = []; this.lastUpdatePoses = [];
    this.totalReactions = 0; this.expiredCount = 0; this.renderPasses = 0;
    this.maxObservedPose = { offset: 0, angle: 0, stagger: 0 };
    return this.getDiagnostics();
  }
  getDiagnostics() {
    const active = (this.game?.enemies || []).filter(e => e?.hitReaction).map(e => ({
      enemyId: e.id ?? null, enemyType: e.type || "unknown", tier: e.hitReaction.tier,
      dirX: e.hitReaction.dirX, dirY: e.hitReaction.dirY, age: +(e.hitReaction.age || 0).toFixed(4),
      duration: e.hitReaction.duration, turn: e.hitReaction.turn, lean: e.hitReaction.lean,
      recoil: e.hitReaction.recoil, staggerAmp: e.hitReaction.staggerAmp,
      appliedTurn: +(e.hitReaction.appliedTurn || 0).toFixed(4), stage: e.hitReaction.stage || "",
      angle: +(Number(e.angle) || 0).toFixed(4), x: +(Number(e.x) || 0).toFixed(2), y: +(Number(e.y) || 0).toFixed(2),
      pose: e.hitReaction.pose ? JSON.parse(JSON.stringify(e.hitReaction.pose)) : null,
    }));
    return {
      table: this.table, order: [...HIT_REACTION_ORDER], counts: { ...this.counts },
      totalReactions: this.totalReactions, activeCount: active.length, active,
      lastReaction: this.lastReaction ? JSON.parse(JSON.stringify(this.lastReaction)) : null,
      history: this.history.slice(-12).map(h => JSON.parse(JSON.stringify(h))),
      lastRenderPoses: this.lastRenderPoses.map(p => ({ ...p })),
      lastUpdatePoses: this.lastUpdatePoses.map(p => ({ ...p })),
      renderPasses: this.renderPasses, expiredCount: this.expiredCount,
      maxObservedPose: { ...this.maxObservedPose },
      hooked: { updateEnemies: !!this._orig.updateEnemies, drawEnemies: !!this._orig.drawEnemies, damageEnemy: !!this._orig.damageEnemy },
      note: "受击时按击退/来向计算方向：立即转身（实际 e.angle），绘制时叠加后仰+踉跄位移/倾角并在绘制后还原；_updateEnemies 推进与回收。",
    };
  }
  destroy() {
    for (const off of this._off) { try { off?.(); } catch {} }
    this._off.length = 0;
  }
}
