import { emberGlow } from "./light-stamps.js";
// V0286 火花弹跳：2.5D 弹道重力弹跳（落地弹跳 2~4 次并产生接触闪点）→ 静止后邻近火星聚拢融合为炽亮熔滴亮点 → 暗红冷却熄灭。
import { fxRandom } from "./rng.js";

export const SPARK_GRAVITY = 880;        // px/s^2 downward vertical acceleration
export const SPARK_RESTITUTION = 0.56;   // bounce energy retention per floor impact
export const SPARK_CLUSTER_RADIUS = 24;  // px merge distance for settled floor sparks

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function createBouncingSpark(x, y, opts = {}) {
  const ang = opts.angle != null ? Number(opts.angle) : fxRandom() * Math.PI * 2;
  const spd = opts.speed != null ? Number(opts.speed) : (95 + fxRandom() * 210);
  const vz = opts.vz != null ? Number(opts.vz) : (120 + fxRandom() * 190);
  const z = opts.z != null ? Number(opts.z) : (16 + fxRandom() * 18);
  const settleLife = opts.settleLife != null ? Number(opts.settleLife) : (0.95 + fxRandom() * 0.55);
  return {
    x: Number(x) || 0,
    y: Number(y) || 0,
    px: Number(x) || 0,
    py: Number(y) || 0,
    z,
    pz: z,
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd,
    vz,
    bounces: 0,
    bounceFlash: 0,
    phase: "flying", // "flying" | "settled" | "extinguished"
    radius: opts.radius || (1.8 + fxRandom() * 1.1),
    clusterMass: 1,
    life: settleLife,
    maxLife: settleLife,
    color: opts.color || "#ffd166",
  };
}

export function stepBouncingSpark(sp, dt) {
  if (!sp || sp.phase === "extinguished") return sp;
  const d = Math.max(0, Math.min(0.05, Number(dt) || 0));
  sp.px = sp.x; sp.py = sp.y; sp.pz = sp.z;
  if (sp.bounceFlash > 0) sp.bounceFlash = Math.max(0, sp.bounceFlash - d * 6.5);

  if (sp.phase === "flying") {
    sp.x += sp.vx * d;
    sp.y += sp.vy * d;
    sp.vz -= SPARK_GRAVITY * d;
    sp.z += sp.vz * d;

    if (sp.z <= 0) {
      sp.z = 0;
      sp.bounces++;
      sp.bounceFlash = 1.0;
      const rebound = -sp.vz * SPARK_RESTITUTION;
      sp.vx *= 0.72;
      sp.vy *= 0.72;
      if (sp.bounces >= 4 || (sp.bounces >= 2 && rebound < 55)) {
        sp.vz = 0;
        sp.vx *= 0.25;
        sp.vy *= 0.25;
        sp.phase = "settled";
      } else {
        sp.vz = rebound;
      }
    }
  } else if (sp.phase === "settled") {
    sp.x += sp.vx * d;
    sp.y += sp.vy * d;
    sp.vx *= Math.exp(-9 * d);
    sp.vy *= Math.exp(-9 * d);
    sp.life -= d;
    if (sp.life <= 0) {
      sp.life = 0;
      sp.phase = "extinguished";
    }
  }
  return sp;
}

// Coalesce nearby settled sparks on the floor into bright glowing molten ember beads!
export function clusterSettledSparks(sparks, dt = 1 / 60) {
  let merges = 0;
  for (let i = 0; i < sparks.length; i++) {
    const a = sparks[i];
    if (!a || a.phase !== "settled") continue;
    for (let j = i + 1; j < sparks.length; j++) {
      const b = sparks[j];
      if (!b || b.phase !== "settled") continue;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dist = Math.hypot(dx, dy);
      if (dist > SPARK_CLUSTER_RADIUS) continue;
      if (dist < 6.5) {
        // Fuse into one brighter, hotter glowing bead!
        const tot = a.clusterMass + b.clusterMass;
        a.x = (a.x * a.clusterMass + b.x * b.clusterMass) / tot;
        a.y = (a.y * a.clusterMass + b.y * b.clusterMass) / tot;
        a.clusterMass = Math.min(8, tot);
        a.radius = Math.min(5.6, 2.2 + Math.sqrt(a.clusterMass) * 1.25);
        a.life = Math.min(a.maxLife * 1.35, Math.max(a.life, b.life) + 0.16);
        a.bounceFlash = 0.85;
        b.phase = "extinguished";
        merges++;
      } else {
        // Gentle magnetic capillary pull toward nearest bead before merging
        const pull = 36 * dt;
        const ux = dx / dist, uy = dy / dist;
        b.x += ux * pull;
        b.y += uy * pull;
      }
    }
  }
  return merges;
}

export class BouncingSparksEngine {
  constructor() {
    this.sparks = [];
    this.totalSpawned = 0;
    this.totalBounces = 0;
    this.totalMerges = 0;
    this.totalExtinguished = 0;
  }
  spawnBurst(x, y, count = 10, opts = {}) {
    const maxCap = opts.lowQuality ? 50 : 110; // 再多就成了满地光点，盖住人
    const baseAng = opts.angle != null ? Number(opts.angle) : null;
    const spread = opts.spread != null ? Number(opts.spread) : Math.PI * 2;
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= maxCap) this.sparks.shift();
      const ang = baseAng != null ? baseAng + (fxRandom() - 0.5) * spread : fxRandom() * Math.PI * 2;
      this.sparks.push(createBouncingSpark(x, y, {
        angle: ang,
        speed: (opts.minSpeed || 90) + fxRandom() * ((opts.maxSpeed || 270) - (opts.minSpeed || 90)),
        vz: (opts.minVz || 130) + fxRandom() * ((opts.maxVz || 260) - (opts.minVz || 130)),
        color: i % 3 === 0 ? "#fff6c8" : (opts.color || "#ffd166"),
      }));
      this.totalSpawned++;
    }
  }
  step(dt) {
    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i];
      const b0 = sp.bounces;
      stepBouncingSpark(sp, dt);
      if (sp.bounces > b0) this.totalBounces += (sp.bounces - b0);
    }
    this.totalMerges += clusterSettledSparks(this.sparks, dt);
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      if (this.sparks[i].phase === "extinguished") {
        this.sparks.splice(i, 1);
        this.totalExtinguished++;
      }
    }
  }
  clear() { this.sparks.length = 0; }
  render(ctx, isBloom = false) {
    if (!ctx || !this.sparks.length) return 0;
    ctx.save();
    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i];
      if (sp.phase === "flying") {
        const sx = sp.x, sy = sp.y - sp.z;
        const psx = sp.px, psy = sp.py - sp.pz;

        // Subtle floor reflection dot showing exact 2.5D height above ground
        if (!isBloom && sp.z > 3) {
          ctx.fillStyle = "rgba(255, 168, 56, 0.24)";
          ctx.beginPath();
          ctx.ellipse(sp.x, sp.y + 2, sp.radius * 1.2, sp.radius * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Floor contact impact flash ring on bounce
        if (sp.bounceFlash > 0.15) {
          ctx.fillStyle = `rgba(255, 242, 180, ${(sp.bounceFlash * (isBloom ? 0.85 : 0.72)).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, (isBloom ? 7.5 : 4.2) * sp.bounceFlash, 0, Math.PI * 2);
          ctx.fill();
        }

        // Blazing ballistic spark streak
        ctx.strokeStyle = sp.color;
        ctx.lineCap = "round";
        ctx.lineWidth = isBloom ? sp.radius * 2.3 : sp.radius * 1.25;
        ctx.globalAlpha = isBloom ? 0.86 : 0.96;
        ctx.beginPath();
        ctx.moveTo(psx, psy);
        ctx.lineTo(sx, sy);
        ctx.stroke();

        if (!isBloom) {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(sx, sy, sp.radius * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (sp.phase === "settled") {
        // Settled floor glowing ember bead -> bright white-gold -> molten orange -> cherry red -> extinguished!
        const frac = clamp(sp.life / Math.max(0.05, sp.maxLife), 0, 1);
        const heatCol = frac > 0.65 ? "#fff4b8" : frac > 0.35 ? "#ff9f1c" : "#dc2626";
        const glowR = sp.radius * (isBloom ? 2.4 : 1.7) * (0.65 + 0.35 * frac);
        ctx.globalAlpha = frac;
        ctx.drawImage(emberGlow(frac > 0.55), sp.x - glowR, sp.y - glowR, 2 * glowR, 2 * glowR);

        if (!isBloom) {
          ctx.fillStyle = heatCol;
          ctx.globalAlpha = clamp(frac * 1.2, 0.15, 1);
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.radius * (0.55 + 0.45 * frac), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
    return this.sparks.length;
  }
  getDiagnostics() {
    let flying = 0, settled = 0, clustered = 0;
    for (const s of this.sparks) {
      if (s.phase === "flying") flying++;
      else if (s.phase === "settled") { settled++; if (s.clusterMass > 1) clustered++; }
    }
    return {
      active: this.sparks.length,
      flying,
      settled,
      clustered,
      totalSpawned: this.totalSpawned,
      totalBounces: this.totalBounces,
      totalMerges: this.totalMerges,
      totalExtinguished: this.totalExtinguished,
    };
  }
}

export class BouncingSparksMode {
  constructor(game) {
    this.game = game;
    this.engine = new BouncingSparksEngine();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_SPARKS__ = this;
  }
  spawnBurst(x, y, count, opts = {}) {
    return this.engine.spawnBurst(x, y, count, { ...opts, lowQuality: this.game?.vfx?.quality === "low" });
  }
  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("start", () => this.engine.clear());
    g.events.on("title", () => this.engine.clear());
    g.events.on("hit", ev => {
      const e = ev?.enemy;
      if (!e) return;
      this.spawnBurst(e.x, e.y, ev.isCrit ? 12 : 6, { color: ev.isCrit ? "#ffd166" : "#ff9f1c" });
    });
    g.events.on("parry", () => {
      if (g.player) this.spawnBurst(g.player.x, g.player.y, 18, { color: "#fff2a8", minSpeed: 120, maxSpeed: 310 });
    });
    g.events.on("hammer:slam", ev => {
      const s = ev?.slam;
      if (s) this.spawnBurst(s.impactX, s.impactY, s.isHeavy ? 26 : 16, { color: "#ffd166", minSpeed: 110, maxSpeed: 320 });
    });
    g.events.on("chainsaw:wall_slide", ev => {
      if (ev?.contactX != null) this.spawnBurst(ev.contactX, ev.contactY, 6, { color: "#ff9f1c" });
    });
    g.events.on("kill", ev => {
      if (ev?.enemy) this.spawnBurst(ev.enemy.x, ev.enemy.y, ev.enemy.isBoss ? 32 : 14, { color: "#ff6b35" });
    });
    g.events.on("step", ({ realDt = 1 / 60 } = {}) => this.engine.step(realDt));
    // 火星落在地上，画在角色脚下
    g.events.on("draw:ground", ({ ctx }) => this.engine.render(ctx, false));
    g.events.on("draw", ({ ctx, isBloom }) => { if (isBloom) this.engine.render(ctx, true); });
  }
  getDiagnostics() { return this.engine.getDiagnostics(); }
}
