// V0287 部位破坏表现：按血量/碎甲分三阶段（左肩、右侧、下摆），零件飞出、身上裂开透光的口子，两侧飘出一点烟。
// 裂纹只走身体边缘，不盖脸：每个首领残血时仍然要看得出是谁（scripts/check-boss-visible.mjs）
import { partsOf } from "./content/lord-parts.js";
import { fxRandom } from "./rng.js";

export const PART_SLOTS = Object.freeze([
  Object.freeze({ id: "left_armor",    hpThreshold: 0.72, label: "破甲!", ox: -0.46, oy: -0.22, color: "#94a3b8", debrisKinds: ["plate", "rivet", "gear"] }),
  Object.freeze({ id: "right_conduit", hpThreshold: 0.45, label: "裂开了!", ox:  0.46, oy: -0.14, color: "#ff9f1c", debrisKinds: ["piston", "pipe", "plate"] }),
  Object.freeze({ id: "core_casing",   hpThreshold: 0.24, label: "快撑不住了!", ox:  0.0,  oy:  0.06, color: "#38f2ff", debrisKinds: ["plate", "gear", "piston", "rivet"] }),
]);

// 裂口的走向，单位是身体半径；从身体边缘往里走，边上宽、里头收尖
const CRACKS = Object.freeze({
  left_armor:    [[[-0.98, -0.3], [-0.76, -0.1], [-0.82, 0.08], [-0.56, 0.24], [-0.6, 0.44]], [[-0.78, -0.02], [-0.6, -0.1], [-0.46, -0.04]]],
  right_conduit: [[[1, 0.06], [0.78, 0.18], [0.84, 0.34], [0.58, 0.44], [0.6, 0.64]], [[0.8, 0.26], [0.62, 0.14], [0.48, 0.2]]],
  core_casing:   [[[0.1, 1.06], [-0.08, 0.86], [0.1, 0.74], [-0.06, 0.54]], [[-0.04, 0.88], [-0.26, 0.8], [-0.4, 0.6]], [[0.06, 0.78], [0.26, 0.8], [0.38, 0.68]]],
});
const CRACK_WIDTH = 0.085, CRACK_INK = "#0a0e1a", CRACK_LIGHT = "#fff3cf", CRACK_GLOW = "255,122,46";
const WISP_GAP = 0.2; // 每隔这么久，每个受损的敌人飘出一缕烟

// 沿着折线两边撑开，越往后越窄，最后收成一个尖
function wedge(path, points, width) {
  const sides = points.map(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)], [bx, by] = points[Math.min(points.length - 1, i + 1)], len = Math.hypot(bx - ax, by - ay) || 1;
    const half = width * (1 - i / (points.length - 1)), nx = -(by - ay) / len * half, ny = (bx - ax) / len * half;
    return [[x + nx, y + ny], [x - nx, y - ny]];
  });
  const outline = [...sides.map(([left]) => left), ...sides.map(([, right]) => right).reverse()];
  outline.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
}
const crackShapes = new Map();
function crackShape(id) {
  if (!crackShapes.has(id)) {
    const outer = new Path2D(), inner = new Path2D();
    CRACKS[id].forEach((line, i) => { const width = CRACK_WIDTH * (i ? 0.7 : 1); wedge(outer, line, width); wedge(inner, line, width * 0.5); });
    crackShapes.set(id, { outer, inner });
  }
  return crackShapes.get(id);
}

// 黑边、橙光、亮芯；三处都裂开时闪得更急，提醒快倒了
function drawCracks(ctx, e, r, t, isBloom) {
  const parts = PART_SLOTS.filter(slot => e._brokenParts.includes(slot.id)), last = parts.length === PART_SLOTS.length;
  const pulse = 0.78 + Math.sin(t * (last ? 13 : 5)) * 0.22;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.scale(r, r);
  ctx.lineJoin = "round";
  ctx.globalAlpha *= e.veil ?? 1;
  for (const { id } of parts) {
    const { outer, inner } = crackShape(id);
    if (!isBloom) { ctx.strokeStyle = CRACK_INK; ctx.lineWidth = 0.075; ctx.stroke(outer); }
    ctx.fillStyle = `rgba(${CRACK_GLOW},${pulse.toFixed(2)})`; ctx.fill(outer);
    if (!isBloom) { ctx.fillStyle = CRACK_LIGHT; ctx.fill(inner); }
  }
  ctx.restore();
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function evaluatePartBreaks(enemy) {
  if (!enemy || enemy.hp <= 0) return [];
  // Apply to medium/large/elite/boss enemies (r >= 16 or maxHp >= 80)
  const maxHp = Math.max(1, Number(enemy.maxHp) || Number(enemy.hp) || 1);
  if (maxHp < 60 && !enemy.elite && !enemy.isBoss) return [];
  const ratio = clamp((Number(enemy.hp) || 0) / maxHp, 0, 1);
  if (!Array.isArray(enemy._brokenParts)) enemy._brokenParts = [];
  const newlyBroken = [];
  for (const slot of PART_SLOTS) {
    const forceArmorBreak = slot.id === "left_armor" && (enemy.armorShatterTimer || 0) > 0;
    if (!enemy._brokenParts.includes(slot.id) && (ratio <= slot.hpThreshold || forceArmorBreak)) {
      enemy._brokenParts.push(slot.id);
      newlyBroken.push(slot);
    }
  }
  return newlyBroken;
}

export class PartBreakVfxEngine {
  constructor() {
    this.debris = [];   // Flying tumbling mechanical parts (plate / gear / piston / rivet)
    this.smoke = [];    // Billowing oily pipe smoke puffs from severed conduits
    this.arcs = [];     // Short-circuit electrical sparks on exposed guts
    this.totalBreaks = 0;
    this.totalDebrisSpawned = 0;
    this.totalSmokeSpawned = 0;
    this._smokeAcc = 0;
  }

  triggerBreak(enemy, slot, game = null) {
    if (!enemy || !slot) return;
    this.totalBreaks++;
    const r = Math.max(18, Number(enemy.r) || 22);
    const sx = enemy.x + slot.ox * r;
    const sy = enemy.y + slot.oy * r;

    // 1. Eject 5..8 spinning mechanical parts (gears, bolted armor plates, hydraulic pistons, rivets)
    const count = enemy.isBoss ? 8 : 5;
    for (let i = 0; i < count; i++) {
      if (this.debris.length >= 90) this.debris.shift();
      const baseAng = Math.atan2(slot.oy || -0.3, slot.ox || (i % 2 ? 1 : -1));
      const ang = baseAng + (fxRandom() - 0.5) * 1.9;
      const spd = 125 + fxRandom() * 210;
      const kind = slot.debrisKinds[i % slot.debrisKinds.length];
      this.debris.push({
        kind,
        x: sx,
        y: sy,
        z: 18 + fxRandom() * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 145 + fxRandom() * 165,
        rot: fxRandom() * Math.PI * 2,
        vrot: (fxRandom() > 0.5 ? 1 : -1) * (6 + fxRandom() * 11),
        size: (enemy.isBoss ? 1.28 : 1.0) * (7 + fxRandom() * 4.5),
        color: kind === "gear" ? "#d97706" : kind === "piston" ? "#cbd5e1" : "#64748b",
        bounces: 0,
        life: 1.65 + fxRandom() * 0.65,
        maxLife: 2.0,
      });
      this.totalDebrisSpawned++;
    }

    // 2. Immediate burst of dark industrial conduit smoke + bright short-circuit arc
    for (let k = 0; k < 6; k++) this._spawnSmokePuff(sx, sy, 1.25);
    this.arcs.push({ x: sx, y: sy, r: r * 0.65, life: 0.24, maxLife: 0.24, color: slot.color });

    // Cross-link with V0286 bouncing sparks & combat callout
    window.__STARBLADE_SPARKS__?.spawnBurst?.(sx, sy, enemy.isBoss ? 18 : 10, { color: "#ffd166" });
    if (enemy.isBoss && slot.label) game?.vfx?.addText?.(sx, sy - r - 18, slot.label, slot.color, 15, -36, 0.85); // 小怪一两刀就倒，不逐个喊
    game?.events?.emit?.("enemy:part_broken", { enemy, slotId: slot.id, label: slot.label, brokenCount: enemy._brokenParts?.length || 1 });
  }

  _spawnSmokePuff(x, y, scale = 1.0) {
    if (this.smoke.length >= 110) this.smoke.shift();
    this.smoke.push({
      x: x + (fxRandom() - 0.5) * 8,
      y: y + (fxRandom() - 0.5) * 6,
      vx: (fxRandom() - 0.5) * 28,
      vy: -(24 + fxRandom() * 34),
      r: (3.5 + fxRandom() * 3) * scale,
      grow: (8 + fxRandom() * 6) * scale,
      life: 0.85 + fxRandom() * 0.55,
      maxLife: 1.15,
      shade: fxRandom() > 0.4 ? "dark" : "steam",
    });
    this.totalSmokeSpawned++;
  }

  step(dt, enemies = []) {
    const d = Math.max(0, Math.min(0.05, Number(dt) || 0));

    // Update flying tumbling mechanical parts (2.5D gravity + metallic floor bounce)
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const p = this.debris[i];
      p.life -= d;
      if (p.life <= 0) { this.debris.splice(i, 1); continue; }
      p.x += p.vx * d;
      p.y += p.vy * d;
      p.vz -= 780 * d;
      p.z += p.vz * d;
      if (p.z <= 0) {
        p.z = 0;
        p.bounces++;
        p.vz = Math.abs(p.vz) > 65 && p.bounces < 3 ? -p.vz * 0.44 : 0;
        p.vx *= 0.62;
        p.vy *= 0.62;
        p.vrot *= 0.55;
      }
      p.rot += p.vrot * d;
    }

    // Update rising oily smoke puffs
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const s = this.smoke[i];
      s.life -= d;
      if (s.life <= 0) { this.smoke.splice(i, 1); continue; }
      s.x += s.vx * d;
      s.y += s.vy * d;
      s.r += s.grow * d;
    }

    // Update short-circuit electric arcs
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      this.arcs[i].life -= d;
      if (this.arcs[i].life <= 0) this.arcs.splice(i, 1);
    }

    this._smokeAcc += d;
    if (this._smokeAcc < WISP_GAP) return;
    this._smokeAcc = 0;
    for (const e of enemies || []) if (e?.hp > 0 && e._brokenParts?.length) this._vent(e);
  }

  // 从身体两侧往外飘，不往脸上飘
  _vent(e) {
    const r = Math.max(18, Number(e.r) || 22), right = e._brokenParts.includes("right_conduit") && fxRandom() < 0.5, side = right ? 1 : -1;
    const x = e.x + side * r * 0.95, y = e.y + r * 0.1;
    this._spawnSmokePuff(x, y, e.isBoss ? 0.9 : 0.6);
    const puff = this.smoke[this.smoke.length - 1];
    puff.vx = side * (22 + fxRandom() * 26);
    if (fxRandom() < 0.4) this.arcs.push({ x, y, r: r * 0.3, life: 0.14, maxLife: 0.14, color: "#ffd166" });
  }

  clear() {
    this.debris.length = 0;
    this.smoke.length = 0;
    this.arcs.length = 0;
  }

  render(ctx, game, isBloom = false) {
    if (!ctx || !game) return 0;
    const t = Number(game.time) || 0;
    ctx.save();
    // 1. 裂纹跟着敌人走
    const cracked = (game.enemies || []).filter(e => e?.hp > 0 && e._brokenParts?.length);
    for (const e of cracked) drawCracks(ctx, e, Math.max(18, Number(e.r) || 22), t, isBloom);

    // 2. Billowing Conduit Smoke Plumes (main pass only so bloom stays crisp)
    if (!isBloom) {
      for (let i = 0; i < this.smoke.length; i++) {
        const s = this.smoke[i];
        const f = clamp(s.life / Math.max(0.05, s.maxLife), 0, 1);
        ctx.fillStyle = s.shade === "dark"
          ? `rgba(28, 32, 42, ${(f * 0.56).toFixed(3)})`
          : `rgba(148, 163, 184, ${(f * 0.34).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Crackling Short-Circuit Electric Arcs
    for (let i = 0; i < this.arcs.length; i++) {
      const a = this.arcs[i];
      const f = clamp(a.life / Math.max(0.02, a.maxLife), 0, 1);
      ctx.strokeStyle = a.color;
      ctx.lineWidth = isBloom ? 4.5 : 2.0;
      ctx.globalAlpha = f;
      ctx.beginPath();
      let x = a.x, y = a.y;
      ctx.moveTo(x, y);
      for (let seg = 1; seg <= 4; seg++) {
        const ang = (seg * 1.9 + t * 25) % (Math.PI * 2);
        x += Math.cos(ang) * (a.r * 0.45);
        y += Math.sin(ang) * (a.r * 0.45);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 4. Flying Tumbling Mechanical Parts (Gears, Bolted Armor Plates, Hydraulic Pistons, Rivets)
    if (!isBloom) {
      for (let i = 0; i < this.debris.length; i++) {
        const p = this.debris[i];
        const alpha = clamp(p.life / 0.45, 0, 1);
        // Ground contact shadow beneath airborne chunk
        if (p.z > 2) {
          ctx.fillStyle = `rgba(2, 4, 10, ${(0.42 * alpha).toFixed(2)})`;
          ctx.beginPath(); ctx.ellipse(p.x, p.y + 3, p.size * 0.8, p.size * 0.36, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.save();
        ctx.translate(p.x, p.y - p.z);
        ctx.rotate(p.rot);
        ctx.globalAlpha = alpha;
        const sz = p.size;

        if (p.kind === "gear") {
          ctx.fillStyle = "#b45309";
          ctx.strokeStyle = "#ffd166";
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(0, 0, sz * 0.65, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          for (let k = 0; k < 6; k++) {
            const ang = (k / 6) * Math.PI * 2;
            ctx.fillRect(Math.cos(ang) * sz * 0.55 - 1.8, Math.sin(ang) * sz * 0.55 - 1.8, 3.6, 3.6);
          }
          ctx.fillStyle = "#0f172a";
          ctx.beginPath(); ctx.arc(0, 0, sz * 0.25, 0, Math.PI * 2); ctx.fill();
        } else if (p.kind === "piston") {
          ctx.fillStyle = "#94a3b8";
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.roundRect(-sz, -sz * 0.28, sz * 2, sz * 0.56, 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#ff9f1c";
          ctx.fillRect(-sz * 0.35, -sz * 0.36, sz * 0.7, sz * 0.72);
        } else {
          // Jagged bolted steel armor plate shard
          ctx.fillStyle = "#475569";
          ctx.strokeStyle = "#e2e8f0";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-sz, -sz * 0.6); ctx.lineTo(sz * 0.8, -sz * 0.4);
          ctx.lineTo(sz, sz * 0.5); ctx.lineTo(-sz * 0.5, sz * 0.7);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          // Glowing scorched fracture edge
          ctx.strokeStyle = "#ff6b35";
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(-sz, -sz * 0.6); ctx.lineTo(-sz * 0.5, sz * 0.7); ctx.stroke();
        }
        ctx.restore();
      }
    }

    ctx.restore();
    return cracked.length;
  }

  getDiagnostics() {
    return {
      totalBreaks: this.totalBreaks,
      activeDebris: this.debris.length,
      activeSmoke: this.smoke.length,
      activeArcs: this.arcs.length,
      totalDebrisSpawned: this.totalDebrisSpawned,
      totalSmokeSpawned: this.totalSmokeSpawned,
    };
  }
}

export class PartBreakVfxMode {
  constructor(game) {
    this.game = game;
    this.engine = new PartBreakVfxEngine();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_PART_BREAK__ = this;
  }
  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("start", () => this.engine.clear());
    g.events.on("title", () => this.engine.clear());
    g.events.on("hit", ev => {
      const e = ev?.enemy;
      if (!e || e.hp <= 0 || partsOf(e.type)) return; // 有真部位的首领，裂不裂看打坏了没有（boss-parts.js）
      const newly = evaluatePartBreaks(e);
      for (const slot of newly) this.engine.triggerBreak(e, slot, g);
    });
    g.events.on("step", ({ realDt = 1 / 60 } = {}) => this.engine.step(realDt, g.enemies));
    g.events.on("draw", ({ ctx, isBloom }) => this.engine.render(ctx, g, !!isBloom));
  }
  getDiagnostics() { return this.engine.getDiagnostics(); }
}
