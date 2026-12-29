// V0284 实时阴影：柱子与大型敌人（Boss/首领/精英/重型单位）在强光（熔岩/爆炸/炉芯/强刀光）下实时投射方向性渐变地面阴影，低画质自动关闭。
import { collectDynamicLights } from "./dynamic-lights.js";

const LARGE_ENEMY_TYPES = new Set(["boss", "warden", "carrier", "twin_a", "twin_b", "juggernaut", "crusher", "forge_lord"]);

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function isLargeEnemy(enemy) {
  if (!enemy || enemy.hp <= 0) return false;
  if (enemy.isBoss || enemy.isLord || enemy.elite) return true;
  if ((Number(enemy.r) || 0) >= 22) return true;
  return LARGE_ENEMY_TYPES.has(String(enemy.type || "").toLowerCase());
}

// Pure geometric shadow projection from a bright point light past a circular caster (pillar or large enemy)
export function computeCastShadow(caster, light) {
  if (!caster || !light) return null;
  const r = Math.max(10, Number(caster.r) || 20);
  const dx = caster.x - light.x;
  const dy = caster.y - light.y;
  const dist = Math.hypot(dx, dy);
  const maxDist = (Number(light.radius) || 240) * 1.18;
  if (dist < r * 0.55 || dist >= maxDist) return null;

  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy;
  const py = ux;

  const proximity = clamp(1 - dist / maxDist, 0, 1);
  const heightScale = Number(caster.heightScale) || 1.0;
  const length = +clamp((44 + proximity * 165) * heightScale, 32, 235).toFixed(1);
  const nearHalfW = r * 0.96;
  const farHalfW = r * (1.06 + (length / 220) * 0.52);

  // Tangent anchor points along caster silhouette + far tip points
  const ax = caster.x + ux * (r * 0.25);
  const ay = caster.y + uy * (r * 0.25);
  const tipX = caster.x + ux * (r + length);
  const tipY = caster.y + uy * (r + length);

  const alpha = +clamp((0.36 + proximity * 0.36) * clamp(light.intensity || 0.8, 0.4, 1.25), 0.16, 0.76).toFixed(3);
  return {
    casterKind: caster.kind || "pillar",
    angle: Math.atan2(uy, ux),
    dist: +dist.toFixed(1),
    length,
    alpha,
    p1: { x: ax + px * nearHalfW, y: ay + py * nearHalfW },
    p2: { x: ax - px * nearHalfW, y: ay - py * nearHalfW },
    p3: { x: tipX - px * farHalfW, y: tipY - py * farHalfW },
    p4: { x: tipX + px * farHalfW, y: tipY + py * farHalfW },
    base: { x: ax, y: ay },
    tip: { x: tipX, y: tipY },
  };
}

export class RealtimeShadowsRenderer {
  constructor() {
    this.enabled = true;
    this.lastShadowCount = 0;
    this.lastPillarShadows = 0;
    this.lastEnemyShadows = 0;
    this.lastStrongLights = 0;
    this.lastShadows = [];
    this.framesRendered = 0;
  }

  _collectStrongLights(game) {
    const lm = typeof window !== "undefined" ? window.__STARBLADE_LIGHTS__ : null;
    const raw = lm?.engine
      ? collectDynamicLights(game, lm.engine.transients)
      : collectDynamicLights(game, []);
    const strong = raw.filter(L => L.castShadow && L.intensity >= 0.42 && L.radius >= 140);
    strong.sort((a, b) => (b.intensity * b.radius) - (a.intensity * a.radius));
    return strong.slice(0, 8);
  }

  drawFloorShadows(ctx, game) {
    if (!this.enabled || !ctx || !game) return 0;
    // Strict Low-Quality shutoff ("低画质关闭")!
    if (game.vfx?.quality === "low") {
      this.lastShadowCount = 0;
      this.lastPillarShadows = 0;
      this.lastEnemyShadows = 0;
      this.lastStrongLights = 0;
      this.lastShadows = [];
      return 0;
    }

    const strongLights = this._collectStrongLights(game);
    this.lastStrongLights = strongLights.length;
    if (!strongLights.length) {
      this.lastShadowCount = 0;
      this.lastPillarShadows = 0;
      this.lastEnemyShadows = 0;
      this.lastShadows = [];
      return 0;
    }

    // Gather casters: Arena/City Pillars + Large Enemies (Bosses, Elites, Heavy units)
    const casters = [];
    for (let i = 0; i < (game.pillars?.length || 0); i++) {
      const pl = game.pillars[i];
      if (!pl) continue;
      casters.push({ kind: "pillar", x: pl.x, y: pl.y, r: pl.r || 28, heightScale: 1.25 });
    }
    for (let i = 0; i < (game.enemies?.length || 0); i++) {
      const e = game.enemies[i];
      if (!isLargeEnemy(e)) continue;
      casters.push({
        kind: "enemy",
        x: e.x,
        y: e.y,
        r: Math.max(20, e.r || 24),
        heightScale: e.isBoss || e.isLord ? 1.38 : 1.05,
      });
    }

    const shadows = [];
    let pillarCount = 0;
    let enemyCount = 0;

    ctx.save();
    for (let c = 0; c < casters.length; c++) {
      const caster = casters[c];
      // Project from up to the 2 strongest lights influencing this caster so overlapping shadows stay crisp and fast
      let castForThis = 0;
      for (let li = 0; li < strongLights.length && castForThis < 2; li++) {
        const sh = computeCastShadow(caster, strongLights[li]);
        if (!sh) continue;
        castForThis++;
        shadows.push(sh);
        if (caster.kind === "pillar") pillarCount++;
        else enemyCount++;

        const grad = ctx.createLinearGradient(sh.base.x, sh.base.y, sh.tip.x, sh.tip.y);
        grad.addColorStop(0, `rgba(2, 4, 10, ${sh.alpha})`);
        grad.addColorStop(0.58, `rgba(2, 4, 10, ${(sh.alpha * 0.48).toFixed(3)})`);
        grad.addColorStop(1, "rgba(2, 4, 10, 0)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(sh.p1.x, sh.p1.y);
        ctx.lineTo(sh.p2.x, sh.p2.y);
        ctx.lineTo(sh.p3.x, sh.p3.y);
        ctx.lineTo(sh.p4.x, sh.p4.y);
        ctx.closePath();
        ctx.fill();

        // Crisp dark contact-occlusion core hugging caster's back hemisphere
        ctx.fillStyle = `rgba(2, 4, 10, ${(sh.alpha * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(
          caster.x + Math.cos(sh.angle) * (caster.r * 0.35),
          caster.y + Math.sin(sh.angle) * (caster.r * 0.35),
          caster.r * 0.92,
          caster.r * 0.62,
          sh.angle,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.restore();

    this.lastShadowCount = shadows.length;
    this.lastPillarShadows = pillarCount;
    this.lastEnemyShadows = enemyCount;
    this.lastShadows = shadows;
    this.framesRendered++;
    return shadows.length;
  }

  getDiagnostics() {
    return {
      enabled: this.enabled,
      lastStrongLights: this.lastStrongLights,
      lastShadowCount: this.lastShadowCount,
      lastPillarShadows: this.lastPillarShadows,
      lastEnemyShadows: this.lastEnemyShadows,
      framesRendered: this.framesRendered,
    };
  }
}

export class RealtimeShadowsMode {
  constructor(game) {
    this.game = game;
    this.renderer = new RealtimeShadowsRenderer();
    if (typeof window !== "undefined") window.__STARBLADE_SHADOWS__ = this;
  }
  drawFloorShadows(ctx, game = this.game) {
    return this.renderer.drawFloorShadows(ctx, game);
  }
  getDiagnostics() { return this.renderer.getDiagnostics(); }
}
