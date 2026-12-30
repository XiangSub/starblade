// V0107 破冰下劈：从平台/跳板滞空或击飞追击敌人时按 [C] 跃起下砸，按实际落差增伤（最高 3.2x），并把冰面砸出持久放射裂纹冰坑。
import { remapKey } from "./settings.js";
import { fxRandom } from "./rng.js";
import { isColdPlace } from "./world/pacing.js";

export const PLUNGE_BASE_RADIUS = 132;
export const PLUNGE_MIN_MULT = 1.15;
export const PLUNGE_MAX_MULT = 3.20;
export const PLUNGE_PURSUIT_RANGE = 360;
export const PLUNGE_PURSUIT_WINDOW = 1.8;
export const PLUNGE_CRACK_DURATION = 14.0;
export const PLUNGE_COOLDOWN = 0.65;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function computePlungeDropMultiplier(dropHeight) {
  const h = Math.max(0, Number(dropHeight) || 0);
  const mult = 1 + clamp(h / 110, PLUNGE_MIN_MULT - 1, PLUNGE_MAX_MULT - 1);
  return +mult.toFixed(3);
}

export function computePlungeDamage(baseDmg, dropHeight) {
  const mult = computePlungeDropMultiplier(dropHeight);
  return {
    damage: Math.round((Number(baseDmg) || 40) * mult),
    mult,
    bonusPct: Math.round((mult - 1) * 100),
  };
}

export function createIceCrackZone(x, y, dropHeight = 120, onIce = true) {
  const radius = Math.round(62 + clamp(dropHeight * 0.22, 0, 48));
  const rays = [];
  const rayCount = 8;
  for (let i = 0; i < rayCount; i++) {
    const a = (i / rayCount) * Math.PI * 2 + (fxRandom() - 0.5) * 0.32;
    const len = radius * (0.72 + fxRandom() * 0.42);
    const midA = a + (fxRandom() - 0.5) * 0.28;
    const branchA = a + (fxRandom() > 0.5 ? 0.45 : -0.45);
    rays.push({
      x1: Math.cos(midA) * len * 0.48,
      y1: Math.sin(midA) * len * 0.48,
      x2: Math.cos(a) * len,
      y2: Math.sin(a) * len,
      bx: Math.cos(branchA) * len * 0.72,
      by: Math.sin(branchA) * len * 0.72,
    });
  }
  const chunks = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + fxRandom() * 0.5;
    const dist = radius * (0.28 + fxRandom() * 0.42);
    chunks.push({
      x: Math.cos(a) * dist,
      y: Math.sin(a) * dist,
      r: 8 + fxRandom() * 7,
      rot: fxRandom() * Math.PI,
    });
  }
  return {
    x, y, radius, onIce: !!onIce,
    dropHeight: Math.round(dropHeight),
    life: PLUNGE_CRACK_DURATION,
    maxLife: PLUNGE_CRACK_DURATION,
    rays, chunks,
  };
}

export class IcePlungeMode {
  constructor(game) {
    this.game = game;
    this.active = null; // { phase: "leap"|"dive", startX, startY, targetX, targetY, z, peakZ, dropHeight, t, dur, fromPlatform }
    this.cracks = [];
    this.cd = 0;
    this.stats = { plunges: 0, platformPlunges: 0, pursuitPlunges: 0, iceCracksCreated: 0, maxDropHeight: 0, lastDamage: 0 };
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._hookGame();
    if (typeof window !== "undefined") {
      window.addEventListener("keydown", this._onKeyDown);
      window.__STARBLADE_ICE_PLUNGE__ = this;
    }
  }

  _reset() {
    this.active = null;
    this.cracks.length = 0;
    this.cd = 0;
    if (this.game?.player) this.game.player.plungeZ = 0;
  }

  _handleKeyDown(ev) {
    if (remapKey(ev.code) !== "KeyC" || ev.repeat || ev.shiftKey || this.game?.world?.blocksCombatInput) return;
    if (this.game?.mode !== "playing" || !isColdPlace(this.game)) return;
    const res = this.tryPlunge();
    if (res.ok) ev.preventDefault();
  }

  // 冷的地方、身边有被打飞的敌人时，C 键归下劈，不会误用道具
  get wantsKey() { return isColdPlace(this.game) && !this.active && this.cd <= 0 && !!this.findPursuitTarget(); }

  findPursuitTarget() {
    const g = this.game;
    const p = g?.player;
    if (!p) return null;
    let best = null, bestD = PLUNGE_PURSUIT_RANGE;
    for (const e of g.enemies || []) {
      if (!e || e.hp <= 0) continue;
      const airborneOrKnocked = (e._pursuitTimer || 0) > 0 || (e.knockdownTimer || 0) > 0 || (e.stunTimer || 0) > 0 || Math.hypot(e.vx || 0, e.vy || 0) >= 180;
      if (!airborneOrKnocked) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= bestD) { bestD = d; best = e; }
    }
    return best;
  }

  tryPlunge(opts = {}) {
    const g = this.game;
    const p = g?.player;
    if (!p || this.active || this.cd > 0 || p.frozen) return { ok: false, reason: "busy" };

    // 路径 1：处于跳板/抓钩/平台高处滞空 -> 直接按实际落差垂直破冰下劈！
    const worldLift = g.world?.hop ? Math.max(70, (g.world.lift || 0.7) * 165) : 0;
    const explicitHeight = Number(opts.dropHeight) || Number(p.platformHeight) || 0;
    const platformZ = Math.max(worldLift, explicitHeight);

    if (platformZ >= 30 || opts.fromPlatform) {
      const dropH = Math.max(55, platformZ || 120);
      if (g.world?.hop) { g.world.hop = null; g.world.lift = 0; }
      const tx = opts.targetX ?? (p.x + Math.cos(p.aimAngle || 0) * 42);
      const ty = opts.targetY ?? (p.y + Math.sin(p.aimAngle || 0) * 42);
      this.active = {
        phase: "dive",
        fromPlatform: true,
        startX: p.x, startY: p.y,
        targetX: tx, targetY: ty,
        z: dropH, peakZ: dropH, dropHeight: dropH,
        t: 0, dur: clamp(0.16 + dropH / 950, 0.16, 0.34),
      };
      p.plungeZ = dropH;
      p.invuln = Math.max(p.invuln || 0, 0.35);
      p.lowSliding = false;
      this.stats.platformPlunges++;
      g.audio?.playDash?.(true);
      g.vfx?.addRing?.(p.x, p.y, 70, "#38f2ff", 4, 0.22);
      return { ok: true, mode: "platform", dropHeight: dropH };
    }

    // 路径 2：追击被击飞/击倒/眩晕的敌人 -> 腾空高跃追击下砸！
    const target = opts.target || this.findPursuitTarget();
    if (!target) return { ok: false, reason: "no_air_or_pursuit_target" };

    const peakZ = Math.max(110, Number(opts.peakZ) || 145);
    this.active = {
      phase: "leap",
      fromPlatform: false,
      targetRef: target,
      startX: p.x, startY: p.y,
      targetX: target.x, targetY: target.y,
      z: 0, peakZ, dropHeight: peakZ,
      t: 0, dur: 0.24,
      diveDur: 0.16,
    };
    p.plungeZ = 12;
    p.invuln = Math.max(p.invuln || 0, 0.48);
    p.lowSliding = false;
    this.stats.pursuitPlunges++;
    g.audio?.playDash?.(true);
    g.vfx?.addRing?.(p.x, p.y, 76, "#ffd166", 4, 0.24);
    g.vfx?.spawnSparks?.(p.x, p.y, 12, "#7dd3fc", -Math.PI * 0.5, 0.9, 120, 280);
    return { ok: true, mode: "pursuit", dropHeight: peakZ, target };
  }

  _impact(plunge) {
    const g = this.game;
    const p = g.player;
    const x = p.x, y = p.y;
    const dropH = plunge.dropHeight;
    const baseDmg = Math.max(46, (g.weapon?.heavyDmg || 48) * (p.dmgMult || 1));
    const calc = computePlungeDamage(baseDmg, dropH);
    const radius = Math.round(PLUNGE_BASE_RADIUS + clamp(dropH * 0.24, 0, 56));
    const onIce = !!(p.onIceSheet || g.world?.map?.area?.(x, y) === "ice" || /ice|snow|frost/i.test(g.world?.map?.id || ""));

    p.plungeZ = 0;
    p.vx = 0; p.vy = 0;
    this.cd = PLUNGE_COOLDOWN;
    this.stats.plunges++;
    this.stats.lastDamage = calc.damage;
    if (dropH > this.stats.maxDropHeight) this.stats.maxDropHeight = Math.round(dropH);

    // 1. 砸裂冰面 / 留下持久放射冰裂坑！
    const crack = createIceCrackZone(x, y, dropH, onIce);
    this.cracks.push(crack);
    if (this.cracks.length > 8) this.cracks.shift();
    this.stats.iceCracksCreated++;
    if (typeof window !== "undefined") {
      window.__STARBLADE_ICE_CRACK__?.addCrack?.(3);
      if (onIce) {
        window.dispatchEvent(new CustomEvent("starblade:ice-shatter", { detail: { source: "ice_plunge_crack", x, y, dropHeight: dropH } }));
      }
    }

    // 2. 范围内全体重击结算（自动触发 V0103 全冻必碎 + 叠霜 + 击倒冲击！）
    let hitCount = 0;
    for (const e of (g.enemies || []).slice().reverse()) {
      if (!e || e.hp <= 0) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d <= radius + (e.r || 16)) {
        hitCount++;
        const ang = Math.atan2(e.y - y, e.x - x);
        e.stunTimer = Math.max(e.stunTimer || 0, 0.75);
        g.damageEnemy?.(e, calc.damage, true, Math.cos(ang) * 340, Math.sin(ang) * 340, true, false, {
          icePlunge: true, isHeavy: true, dropHeight: dropH,
        });
        if (e.hp > 0) window.__STARBLADE_FREEZE__?.applyFrost?.(e, 42);
      }
    }

    g.audio?.playWallSlam?.({ style: "hammer", x, y });
    g.hitstop = Math.max(g.hitstop || 0, 0.064);
    g.vfx?.addShake?.(15);
    g.vfx?.addRing?.(x, y, radius, "#38f2ff", 7, 0.34);
    g.vfx?.addRing?.(x, y, radius * 0.56, "#ffd166", 4.5, 0.24);
    g.vfx?.spawnSparks?.(x, y, 26, "#bae6fd", null, Math.PI * 2, 150, 420);
    g.vfx?.addText?.(x, y - 66, `破冰下劈 · 落差 ${Math.round(dropH)} (+${calc.bonusPct}%)!`, "#38f2ff", 20, -52, 0.92);
    g.events?.emit?.("ice:plunge_impact", { x, y, dropHeight: dropH, damage: calc.damage, mult: calc.mult, hitCount, crackedIce: onIce, crack });
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("start", () => this._reset());
    g.events.on("title", () => this._reset());

    // 敌人受重击/高击飞时打开追击下劈窗口（1.8s）
    g.events.on("hit", ev => {
      const e = ev?.enemy;
      if (!e || e.hp <= 0 || ev?.cause?.icePlunge) return;
      if (ev?.isCrit || ev?.cause?.isHeavy || Math.hypot(e.vx || 0, e.vy || 0) >= 140) {
        e._pursuitTimer = PLUNGE_PURSUIT_WINDOW;
      }
    });

    // 平台滞空中直接挥刀（左键）也能顺手下劈！
    g.events.on("before:slash", ({ player: p }) => {
      if (!p || this.active) return;
      const airborne = (g.world?.hop && (g.world.lift || 0) > 0.25) || (p.platformHeight || 0) >= 30;
      if (airborne) this.tryPlunge({ fromPlatform: true });
    });

    g.events.on("step", ({ dt = 1 / 60 } = {}) => {
      if (g.mode !== "playing" || !g.player) return;
      const p = g.player;
      if (this.cd > 0) this.cd = Math.max(0, this.cd - dt);

      // 衰减追击窗口 & 冰裂坑减速叠霜效果
      for (const e of g.enemies || []) {
        if (!e || e.hp <= 0) continue;
        if (e._pursuitTimer > 0) e._pursuitTimer = Math.max(0, e._pursuitTimer - dt);
        for (const c of this.cracks) {
          if (Math.hypot(e.x - c.x, e.y - c.y) <= c.radius + (e.r || 14)) {
            e.chillTimer = Math.max(e.chillTimer || 0, 0.35);
            if (!e.frozen && dt > 0) {
              window.__STARBLADE_FREEZE__?.applyFrost?.(e, 18 * dt);
            }
            break;
          }
        }
      }

      // 衰减持久冰裂坑
      for (let i = this.cracks.length - 1; i >= 0; i--) {
        this.cracks[i].life -= dt;
        if (this.cracks[i].life <= 0) this.cracks.splice(i, 1);
      }

      // 推进破冰下劈抛物跃起与垂直下砸
      const a = this.active;
      if (!a) {
        if (p.plungeZ) p.plungeZ = 0;
        return;
      }
      if (a.phase === "leap") {
        if (a.targetRef && a.targetRef.hp > 0) {
          a.targetX = a.targetRef.x;
          a.targetY = a.targetRef.y;
        }
        a.t = Math.min(1, a.t + dt / a.dur);
        const k = a.t;
        const nx = a.startX + (a.targetX - a.startX) * k;
        const ny = a.startY + (a.targetY - a.startY) * k;
        if (!g.world?.map?.walkable || g.world.map.walkable(nx, ny, p.r || 15)) {
          p.x = clamp(nx, 36, (g.arenaW || 1600) - 36);
          p.y = clamp(ny, 36, (g.arenaH || 900) - 36);
        }
        p.vx = 0; p.vy = 0;
        a.z = Math.sin(k * Math.PI * 0.5) * a.peakZ;
        p.plungeZ = a.z;
        if (a.t >= 1) {
          a.phase = "dive";
          a.t = 0;
          a.dur = a.diveDur || 0.16;
          a.startX = p.x; a.startY = p.y;
        }
      } else if (a.phase === "dive") {
        a.t = Math.min(1, a.t + dt / a.dur);
        const ease = a.t * a.t; // 加速猛砸！
        const nx = a.startX + (a.targetX - a.startX) * ease;
        const ny = a.startY + (a.targetY - a.startY) * ease;
        if (!g.world?.map?.walkable || g.world.map.walkable(nx, ny, p.r || 15)) {
          p.x = clamp(nx, 36, (g.arenaW || 1600) - 36);
          p.y = clamp(ny, 36, (g.arenaH || 900) - 36);
        }
        p.vx = 0; p.vy = 0;
        a.z = a.peakZ * (1 - ease);
        p.plungeZ = a.z;
        if (a.t >= 1) {
          const done = this.active;
          this.active = null;
          this._impact(done);
        }
      }
    });

    // 砸裂的冰面画在地面光层（draw:ground），保证敌人和主角永远踩在裂纹上面清晰可读！
    g.events.on("draw:ground", ({ ctx }) => {
      if (!ctx || g.mode !== "playing" || !this.cracks.length) return;
      this._drawIceCracks(ctx);
    });

    // 下砸过程画垂直破风彗星刃光与地面锁圈
    g.events.on("draw", ({ ctx, isBloom }) => {
      if (isBloom || !ctx || g.mode !== "playing" || !this.active) return;
      this._drawPlungeDive(ctx);
    });

    // 能追击时报一块提示牌
    g.events.on("draw:overlay", () => {
      if (g.mode !== "playing" || !this.wantsKey) return;
      const target = this.findPursuitTarget();
      if (target) g.prompts.offer({ kind: "strike", text: "[C] 破冰追击下劈", x: target.x, y: target.y - (target.r || 18) - 44, color: "#8df7ff" });
    });
  }

  _drawIceCracks(ctx) {
    ctx.save();
    for (const c of this.cracks) {
      const alpha = clamp(c.life / Math.min(2.5, c.maxLife), 0, 1);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.globalAlpha = alpha;

      // 1. 砸陷深渊冰缝内核（暗蓝深水冰窟 + 寒霜内晕）
      const hole = ctx.createRadialGradient(0, 0, 4, 0, 0, c.radius * 0.72);
      hole.addColorStop(0, "rgba(4, 18, 34, 0.86)");
      hole.addColorStop(0.55, "rgba(8, 47, 73, 0.58)");
      hole.addColorStop(1, "rgba(14, 116, 144, 0)");
      ctx.fillStyle = hole;
      ctx.beginPath(); ctx.arc(0, 0, c.radius * 0.72, 0, Math.PI * 2); ctx.fill();

      // 2. 放射状锯齿主裂纹与支裂纹（深墨底线 + 锋利冰青高光边）
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const ray of c.rays) {
        ctx.strokeStyle = "#041626";
        ctx.lineWidth = 4.6;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ray.x1, ray.y1); ctx.lineTo(ray.x2, ray.y2); ctx.stroke();
        ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(ray.x1, ray.y1); ctx.lineTo(ray.bx, ray.by); ctx.stroke();

        ctx.strokeStyle = "#7dd3fc";
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ray.x1, ray.y1); ctx.lineTo(ray.x2, ray.y2); ctx.stroke();
      }

      // 3. 环形同心碎冰裂圈 + 翘起碎冰块
      ctx.strokeStyle = "rgba(186, 236, 255, 0.65)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.arc(0, 0, c.radius * 0.62, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);

      for (const ch of c.chunks) {
        ctx.save();
        ctx.translate(ch.x, ch.y);
        ctx.rotate(ch.rot);
        ctx.beginPath();
        ctx.moveTo(-ch.r, -ch.r * 0.45);
        ctx.lineTo(ch.r * 0.85, -ch.r * 0.7);
        ctx.lineTo(ch.r, ch.r * 0.55);
        ctx.lineTo(-ch.r * 0.6, ch.r * 0.72);
        ctx.closePath();
        ctx.fillStyle = "rgba(186, 236, 255, 0.48)";
        ctx.fill();
        ctx.strokeStyle = "#082f49";
        ctx.lineWidth = 2.0;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  _drawPlungeDive(ctx) {
    const a = this.active;
    const p = this.game.player;
    if (!a || !p) return;
    ctx.save();
    // 落点预警冰圈
    const r = PLUNGE_BASE_RADIUS * 0.72;
    ctx.strokeStyle = "#082f49";
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(a.targetX, a.targetY, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#38f2ff";
    ctx.lineWidth = 2.2;
    ctx.setLineDash([10, 7]);
    ctx.beginPath(); ctx.arc(a.targetX, a.targetY, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    // 垂直高速下劈光刃破风柱（清晰利落，不遮盖主角轮廓）
    if (a.phase === "dive" && a.z > 8) {
      const grad = ctx.createLinearGradient(p.x, p.y - a.z - 65, p.x, p.y - a.z + 18);
      grad.addColorStop(0, "rgba(56, 242, 255, 0)");
      grad.addColorStop(0.6, "rgba(125, 211, 252, 0.55)");
      grad.addColorStop(1, "rgba(255, 209, 102, 0.88)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - a.z - 65);
      ctx.lineTo(p.x, p.y - a.z + 18);
      ctx.stroke();
    }
    ctx.restore();
  }

  getDiagnostics() {
    return {
      active: this.active ? { phase: this.active.phase, z: Math.round(this.active.z), dropHeight: Math.round(this.active.dropHeight) } : null,
      crackCount: this.cracks.length,
      stats: { ...this.stats },
    };
  }
}
