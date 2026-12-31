// V0029 击飞连撞：被打飞的敌人撞上同伴，两边都受伤并一起倒地。
// 不改 game.js：包装 damageEnemy 记录击飞速度与时间，包装 _updateEnemies 在敌人移动/分离后检测
// 「高速被击飞敌人 × 同伴」碰撞（含扫掠防穿透），双方扣血、进入倒地眩晕并共享冲击方向滑倒。

export const KNOCKBACK_COLLISION_CONFIG = Object.freeze({
  minLaunchSpeed: 160,
  minKbImpulse: 160,
  maxLaunchAgeSec: 0.55,
  collidePad: 8,
  damageBase: 26,
  damageSpeedFactor: 0.045,
  damageMin: 18,
  damageMax: 120,
  victimDamageMult: 1,
  launcherDamageMult: 0.8,
  knockdownSec: 1.15,
  bossStaggerSec: 0.85,
  fallBaseSpeed: 120,
  fallLauncherFactor: 0.34,
  fallVictimFactor: 0.62,
  fallMaxSpeed: 820,
  lockSec: 0.98,
  maxCollisionsPerTick: 4,
  colors: Object.freeze({ spark: "#f5c451", ring: "#38f2ff", text: "#f5c451" }),
  labels: Object.freeze({ knockback: "击飞连撞", knockdown: "倒地" }),
});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nowMs = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());

export function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const dx = Number(bx) - Number(ax), dy = Number(by) - Number(ay);
  const len2 = dx * dx + dy * dy;
  if (!Number.isFinite(len2) || len2 < 1e-9) return Math.hypot(Number(px) - Number(ax), Number(py) - Number(ay));
  const t = clamp(((Number(px) - Number(ax)) * dx + (Number(py) - Number(ay)) * dy) / len2, 0, 1);
  return Math.hypot(Number(px) - (Number(ax) + dx * t), Number(py) - (Number(ay) + dy * t));
}
export function sweptEnemyCollision({ prevX, prevY, x, y, r = 16, otherX, otherY, otherR = 16, pad = KNOCKBACK_COLLISION_CONFIG.collidePad } = {}) {
  const minD = (Number(r) || 0) + (Number(otherR) || 0) + (Number(pad) || 0);
  const nowD = Math.hypot(Number(otherX) - Number(x), Number(otherY) - Number(y));
  if (nowD <= minD) return { hit: true, mode: "overlap", distance: +nowD.toFixed(3), minD };
  if (!Number.isFinite(Number(prevX)) || !Number.isFinite(Number(prevY))) return { hit: false, mode: "none", distance: +nowD.toFixed(3), minD };
  const sweepD = pointSegmentDistance(otherX, otherY, prevX, prevY, x, y);
  if (sweepD <= minD) return { hit: true, mode: "sweep", distance: +sweepD.toFixed(3), minD };
  return { hit: false, mode: "none", distance: +nowD.toFixed(3), minD };
}
export function computeKnockbackCollisionDamage(speed = 300, { playerDmgMult = 1, playerKnockMult = 1, role = "victim", config = KNOCKBACK_COLLISION_CONFIG } = {}) {
  const spd = Math.max(0, Number(speed) || 0);
  const raw = (config.damageBase + spd * config.damageSpeedFactor) * (Number(playerDmgMult) || 1) * (Number(playerKnockMult) || 1);
  const base = clamp(Math.round(raw), config.damageMin, config.damageMax);
  const mult = role === "launcher" ? config.launcherDamageMult : config.victimDamageMult;
  return Math.max(1, Math.round(base * mult));
}
export function computeKnockbackCollisionVelocity({ speed = 300, vx = 1, vy = 0, dirX = null, dirY = null, role = "victim", config = KNOCKBACK_COLLISION_CONFIG } = {}) {
  let dx = dirX != null && Number.isFinite(Number(dirX)) ? Number(dirX) : Number(vx) || 0;
  let dy = dirY != null && Number.isFinite(Number(dirY)) ? Number(dirY) : Number(vy) || 0;
  let len = Math.hypot(dx, dy);
  if (len < 1e-6) { dx = 1; dy = 0; len = 1; }
  dx /= len; dy /= len;
  const baseSpd = Math.max(0, Number(speed) || 0);
  const launcher = role === "launcher";
  const factor = launcher ? config.fallLauncherFactor : config.fallVictimFactor;
  const fallBase = launcher ? config.fallBaseSpeed * 0.72 : config.fallBaseSpeed * 1.4;
  const spd = clamp(Math.round(baseSpd * factor + fallBase), launcher ? 110 : 170, config.fallMaxSpeed);
  return { x: +dx.toFixed(4), y: +dy.toFixed(4), speed: spd, vx: +(dx * spd).toFixed(3), vy: +(dy * spd).toFixed(3), role };
}

export class KnockbackCollisionSystem {
  constructor(game, hub = null) {
    this.game = game;
    this.hub = hub || (typeof window !== "undefined" ? window.__STARBLADE_HUB__ : null);
    this.config = KNOCKBACK_COLLISION_CONFIG;
    this.launchInfo = new WeakMap();
    this.collisionLock = new WeakMap();
    this.collisions = [];
    this.maxHistory = 40;
    this.counts = { collisions: 0, bothDown: 0, kills: 0, launchesTracked: 0, sweeps: 0, lowSpeedHits: 0 };
    this.lastCollision = null;
    this.lastLaunch = null;
    this._seq = 0;
    this._resolvingCollision = false;
    this._off = [];
    this._orig = {};
    this._hookEvents();
    this._patchDamageEnemy();
    this._patchUpdateEnemies();
    if (typeof window !== "undefined") window.__STARBLADE_KNOCKBACK_COLLISION__ = this;
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    this._off.push(g.events.on("start", () => this._onRunStart()));
    this._off.push(g.events.on("title", () => this._onRunStart()));
  }
  _onRunStart() {
    this.launchInfo = new WeakMap();
    this.collisionLock = new WeakMap();
    this.collisions.length = 0;
    this.counts = { collisions: 0, bothDown: 0, kills: 0, launchesTracked: 0, sweeps: 0, lowSpeedHits: 0 };
    this.lastCollision = null; this.lastLaunch = null;
    this._resolvingCollision = false;
  }
  _patchDamageEnemy() {
    const g = this.game;
    if (!g || typeof g.damageEnemy !== "function" || g.__knockbackCollisionDamageHooked) return;
    g.__knockbackCollisionDamageHooked = true;
    const orig = g.damageEnemy;
    this._orig.damageEnemy = orig.bind(g);
    const self = this;
    g.damageEnemy = function (e, dmg, isCrit, kbX, kbY, ...rest) {
      const ret = orig.call(this, e, dmg, isCrit, kbX, kbY, ...rest);
      if (self._resolvingCollision) return ret;
      if (!e || !(e.hp > 0) || e.knockImmune) return ret;
      const kbSpd = Math.hypot(Number(kbX) || 0, Number(kbY) || 0);
      if (kbSpd < self.config.minKbImpulse) {
        self.counts.lowSpeedHits++;
        return ret;
      }
      const tick = Number(this.clock?.ticks) || 0;
      const info = {
        tick, time: Number(this.time) || 0, kbX: Number(kbX) || 0, kbY: Number(kbY) || 0,
        kbSpeed: +kbSpd.toFixed(2), enemyId: e.id ?? null, enemyType: e.type || "unknown",
        hpBefore: null, hpAfter: e.hp,
      };
      self.launchInfo.set(e, info);
      self.collisionLock.delete(e);
      self.counts.launchesTracked++;
      self.lastLaunch = { ...info };
      return ret;
    };
  }
  _patchUpdateEnemies() {
    const g = this.game;
    if (!g || typeof g._updateEnemies !== "function" || g.__knockbackCollisionUpdateHooked) return;
    g.__knockbackCollisionUpdateHooked = true;
    const orig = g._updateEnemies;
    this._orig.updateEnemies = orig.bind(g);
    this._queryBuf = [];
    const self = this;
    g._updateEnemies = function (dt) {
      const list = this.enemies;
      if (list && list.length) {
        for (let i = 0, len = list.length; i < len; i++) {
          const e = list[i];
          if (!e) continue;
          if (e._kbPrevX === undefined) {
            Object.defineProperty(e, "_kbPrevX", { value: Number(e.x) || 0, writable: true, enumerable: false });
            Object.defineProperty(e, "_kbPrevY", { value: Number(e.y) || 0, writable: true, enumerable: false });
          } else {
            e._kbPrevX = Number(e.x) || 0;
            e._kbPrevY = Number(e.y) || 0;
          }
        }
      }
      const ret = orig.call(this, dt);
      try { self._resolveCollisions(this, dt); } catch (err) { self.lastError = String(err?.message || err); }
      return ret;
    };
  }
  _isLocked(game, e) {
    const until = this.collisionLock.get(e);
    return until != null && until > (Number(game.time) || 0);
  }
  _launchedState(game, e) {
    if (!e || e.hp <= 0 || e.knockImmune) return null;
    if (this._isLocked(game, e)) return null;
    const cfg = this.config;
    const nowT = Number(game.time) || 0;
    const info = this.launchInfo.get(e);
    const fresh = info && (nowT - info.time) <= cfg.maxLaunchAgeSec;
    const vx = Number(e.vx) || 0, vy = Number(e.vy) || 0;
    const speedSq = vx * vx + vy * vy;
    if (speedSq < cfg.minLaunchSpeed * cfg.minLaunchSpeed) return null;
    const manualFlying = (Number(e.hitFlash) || 0) > 0 || (Number(e.stunTimer) || 0) > 0;
    if (!fresh && !manualFlying) return null;
    return { speed: +Math.sqrt(speedSq).toFixed(2), vx, vy, info, fresh };
  }
  _resolveCollisions(game, dt) {
    if (game.mode !== "playing" || !game.enemies?.length) return;
    const cfg = this.config;
    const list = game.enemies;
    const grid = game.enemyGrid;
    let resolvedThisTick = 0;
    for (let idx = 0; idx < list.length; idx++) {
      if (resolvedThisTick >= cfg.maxCollisionsPerTick) break;
      const e = list[idx];
      if (!e || e.hp <= 0) continue;
      const launched = this._launchedState(game, e);
      if (!launched || e.carriedUntil > game.time || e.bowlingActive) continue; // 滚着的冰雕有自己的撞法（ice-bowling.js），在这里再撞一次会被弹歪
      const prevX = e._kbPrevX, prevY = e._kbPrevY;
      const prev = prevX !== undefined ? { x: prevX, y: prevY } : null;
      const ex = Number(e.x) || 0, ey = Number(e.y) || 0, er = Number(e.r) || 16;
      const midX = prev ? (prevX + ex) * 0.5 : ex;
      const midY = prev ? (prevY + ey) * 0.5 : ey;
      const halfMove = prev ? Math.hypot(ex - prevX, ey - prevY) * 0.5 : 0;
      const candidates = grid ? grid.queryRadius(midX, midY, halfMove + er + cfg.collidePad, this._queryBuf) : list;
      let victim = null, hitInfo = null, bestDist = Infinity;
      for (let j = 0, cLen = candidates.length; j < cLen; j++) {
        const o = candidates[j];
        if (!o || o === e || o.hp <= 0 || o.bowlingActive) continue;
        if (this._isLocked(game, o)) continue;
        const res = sweptEnemyCollision({
          prevX, prevY, x: ex, y: ey, r: er,
          otherX: Number(o.x) || 0, otherY: Number(o.y) || 0, otherR: Number(o.r) || 16, pad: cfg.collidePad,
        });
        if (!res.hit) continue;
        const d = res.distance;
        if (!victim || d < bestDist) { victim = o; hitInfo = res; bestDist = d; }
        if (res.mode === "overlap" && d <= er + (Number(o.r) || 0) + 2) break;
      }
      if (!victim) continue;
      const rec = this._resolvePair(game, e, victim, launched, prev, hitInfo);
      if (rec) resolvedThisTick++;
    }
  }
  _resolvePair(game, launcher, victim, launched, prev, hitInfo) {
    const cfg = this.config;
    const p = game.player;
    const tick = Number(game.clock?.ticks) || 0;
    const nowT = Number(game.time) || 0;
    const lx = Number(launcher.x) || 0, ly = Number(launcher.y) || 0;
    const vx0 = Number(victim.x) || 0, vy0 = Number(victim.y) || 0;
    const midX = (lx + vx0) * 0.5, midY = (ly + vy0) * 0.5;
    const speed = Math.max(launched.speed, Number(launched.info?.kbSpeed) || 0);
    const dirX = launched.vx || (vx0 - lx) || 1, dirY = launched.vy || (vy0 - ly) || 0;
    const launcherDmg = computeKnockbackCollisionDamage(speed, { playerDmgMult: p?.dmgMult, playerKnockMult: p?.knockMult, role: "launcher", config: cfg });
    const victimDmg = computeKnockbackCollisionDamage(speed, { playerDmgMult: p?.dmgMult, playerKnockMult: p?.knockMult, role: "victim", config: cfg });
    const launcherVel = computeKnockbackCollisionVelocity({ speed, vx: dirX, vy: dirY, role: "launcher", config: cfg });
    const victimVel = computeKnockbackCollisionVelocity({ speed, vx: dirX, vy: dirY, role: "victim", config: cfg });
    const lockUntil = nowT + cfg.lockSec;
    this.collisionLock.set(launcher, lockUntil);
    this.collisionLock.set(victim, lockUntil);
    this.launchInfo.delete(launcher);
    this.launchInfo.delete(victim);
    const lHp0 = launcher.hp, vHp0 = victim.hp;
    this._resolvingCollision = true;
    try {
      if (launcher.hp > 0) game.damageEnemy(launcher, launcherDmg, false, launcherVel.vx, launcherVel.vy, false, false, { knockbackCollision: "launcher" });
      if (victim.hp > 0) game.damageEnemy(victim, victimDmg, false, victimVel.vx, victimVel.vy, false, false, { knockbackCollision: "victim" });
    } finally {
      this._resolvingCollision = false;
    }
    const applyDown = (e, vel) => {
      if (!e || !(e.hp > 0)) return { down: false, stunTimer: Number(e?.stunTimer) || 0 };
      e.stunTimer = Math.max(Number(e.stunTimer) || 0, cfg.knockdownSec);
      e.state = "idle";
      e.stateTimer = Math.max(Number(e.stateTimer) || 0, cfg.knockdownSec);
      if (e.isBoss) e.staggerTimer = Math.max(Number(e.staggerTimer) || 0, cfg.bossStaggerSec);
      e.hitFlash = Math.max(Number(e.hitFlash) || 0, 0.16);
      e.vx = vel.vx; e.vy = vel.vy;
      return { down: true, stunTimer: e.stunTimer };
    };
    const lDown = applyDown(launcher, launcherVel);
    const vDown = applyDown(victim, victimVel);
    this.collisionLock.set(launcher, Math.max(lockUntil, nowT + cfg.knockdownSec * 0.85));
    this.collisionLock.set(victim, Math.max(lockUntil, nowT + cfg.knockdownSec * 0.85));
    const launcherApplied = Math.max(0, lHp0 - Math.max(0, Number(launcher.hp) || 0));
    const victimApplied = Math.max(0, vHp0 - Math.max(0, Number(victim.hp) || 0));
    const bothAliveDown = lDown.down && vDown.down;
    const bothKnockedDown = bothAliveDown && lDown.stunTimer >= cfg.knockdownSec - 1e-6 && vDown.stunTimer >= cfg.knockdownSec - 1e-6;
    const seq = ++this._seq;
    const rec = {
      seq, at: nowMs(), tick, time: +nowT.toFixed(4),
      kind: "knockbackCollision", label: cfg.labels.knockback,
      launcherId: launcher.id ?? null, victimId: victim.id ?? null,
      launcherType: launcher.type || "unknown", victimType: victim.type || "unknown",
      launcherX: +lx.toFixed(2), launcherY: +ly.toFixed(2), victimX: +vx0.toFixed(2), victimY: +vy0.toFixed(2),
      meetingX: +midX.toFixed(2), meetingY: +midY.toFixed(2), hitMode: hitInfo?.mode || "overlap",
      speed: +speed.toFixed(2),
      launcherDamage: launcherApplied, victimDamage: victimApplied,
      launcherKnockDamage: launcherDmg, victimKnockDamage: victimDmg,
      launcherHpBefore: lHp0, launcherHpAfter: Number(launcher.hp) || 0,
      victimHpBefore: vHp0, victimHpAfter: Number(victim.hp) || 0,
      launcherVelocity: { vx: launcherVel.vx, vy: launcherVel.vy, speed: launcherVel.speed },
      victimVelocity: { vx: victimVel.vx, vy: victimVel.vy, speed: victimVel.speed },
      launcherStunTimer: Number(launcher.stunTimer) || 0, victimStunTimer: Number(victim.stunTimer) || 0,
      knockdownSec: cfg.knockdownSec,
      launcherDown: lDown.down, victimDown: vDown.down, bothKnockedDown,
      lockUntil: +this.collisionLock.get(launcher).toFixed(4),
    };
    this.collisions.push(rec);
    if (this.collisions.length > this.maxHistory) this.collisions.shift();
    this.counts.collisions++;
    if (bothKnockedDown) this.counts.bothDown++;
    if (launcher.hp <= 0 || victim.hp <= 0) this.counts.kills++;
    if (hitInfo?.mode === "sweep") this.counts.sweeps++;
    this.lastCollision = rec;
    const vfx = game.vfx;
    if (vfx) {
      vfx.addRing?.(midX, midY, 92, cfg.colors.ring, 5, 0.26);
      vfx.addRing?.(midX, midY, 56, cfg.colors.spark, 4, 0.2);
      vfx.spawnSparks?.(midX, midY, 18, cfg.colors.spark, null, Math.PI * 2, 150, 430);
      vfx.addShake?.(8);
      vfx.addText?.(midX, midY - 36, `连撞! ${launcherApplied}+${victimApplied}`, cfg.colors.text, 18, -58, 0.78);
    }
    try { game.audio?.playWallSlam?.({ style: game.weapon?.style, x: midX, y: midY }); } catch {}
    try { game.events?.emit?.("knockbackCollision", { launcher, victim, record: rec }); } catch {}
    return rec;
  }
  getDiagnostics() {
    return {
      config: { ...this.config, colors: { ...this.config.colors }, labels: { ...this.config.labels } },
      counts: { ...this.counts },
      lastCollision: this.lastCollision ? JSON.parse(JSON.stringify(this.lastCollision)) : null,
      lastLaunch: this.lastLaunch ? { ...this.lastLaunch } : null,
      collisions: this.collisions.slice(-10).map(c => JSON.parse(JSON.stringify(c))),
      hooked: { damageEnemy: !!this._orig.damageEnemy, updateEnemies: !!this._orig.updateEnemies },
      lastError: this.lastError || null,
      note: "被击飞（速度≥160）的敌人撞上同伴：双方按碰撞速度扣血（同伴100%/击飞者80%），同时进入 1.15 秒倒地眩晕并沿冲击方向滑倒；0.98 秒内不可重复连撞。",
    };
  }
  resetLog() {
    this.collisions.length = 0;
    this.counts = { collisions: 0, bothDown: 0, kills: 0, launchesTracked: 0, sweeps: 0, lowSpeedHits: 0 };
    this.lastCollision = null; this.lastLaunch = null;
    this.launchInfo = new WeakMap(); this.collisionLock = new WeakMap();
    return this.getDiagnostics();
  }
  destroy() {
    for (const off of this._off) { try { off?.(); } catch {} }
    this._off.length = 0;
  }
}
