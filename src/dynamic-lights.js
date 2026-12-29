import { lightPool } from "./light-stamps.js";
// V0283 动态光源：熔岩、刀光、爆炸实时照亮周围地面并向角色/敌怪受光面投射方向性边缘高光（同时暴露活跃光源列表供 V0284 实时阴影投影复用）。
import { LAVA } from "./world/city-data.js";

const GROUND_BOOST = 0.3;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return [255, 168, 72];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbaStr(rgb, a) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(a, 0, 1).toFixed(3)})`;
}

// Pure lighting attenuation & directional rim-light angle calculation for an entity at (ex, ey)
export function computeEntityLighting(ex, ey, lights = []) {
  let totalIntensity = 0;
  let strongest = null;
  let strongestWeight = 0;
  for (let i = 0; i < lights.length; i++) {
    const L = lights[i];
    const dx = L.x - ex;
    const dy = L.y - ey;
    const dist = Math.hypot(dx, dy);
    if (dist >= L.radius) continue;
    const att = Math.pow(1 - dist / L.radius, 1.45) * L.intensity;
    totalIntensity += att;
    if (att > strongestWeight) {
      strongestWeight = att;
      strongest = { light: L, dist: +dist.toFixed(1), angle: Math.atan2(dy, dx), weight: +att.toFixed(3) };
    }
  }
  return {
    lit: totalIntensity > 0.04,
    totalIntensity: +clamp(totalIntensity, 0, 1.5).toFixed(3),
    strongest,
  };
}

// Collect active world-space dynamic lights from Lava, Weapon Slashes, Explosions, and Hot Weapons
export function collectDynamicLights(game, transientLights = []) {
  const lights = [];
  if (!game) return lights;
  const t = Number(game.time) || 0;
  const cx = game.camX || 0, cy = game.camY || 0;
  const halfW = (game.viewW || 1280) * 0.72 / (game.camScale || 1);
  const halfH = (game.viewH || 720) * 0.72 / (game.camScale || 1);
  const inView = (x, y, pad = 260) => Math.abs(x - cx) <= halfW + pad && Math.abs(y - cy) <= halfH + pad;

  // 1) Transient explosion / hammer slam / kill / barrel blast lights
  for (let i = 0; i < transientLights.length; i++) {
    const tl = transientLights[i];
    if (tl.life <= 0) continue;
    const f = clamp(tl.life / Math.max(0.01, tl.maxLife), 0, 1);
    lights.push({
      kind: tl.kind || "explosion",
      x: tl.x,
      y: tl.y,
      radius: tl.radius * (0.78 + 0.28 * Math.sin((1 - f) * Math.PI * 0.65)),
      intensity: tl.intensity * Math.pow(f, 0.7),
      color: tl.color,
      rgb: tl.rgb || hexToRgb(tl.color),
      castShadow: tl.intensity * f >= 0.45,
    });
  }

  // 2) Live Weapon Slash Arcs (from game.vfx.slashes!)
  const slashes = game.vfx?.slashes || [];
  for (let i = 0; i < slashes.length; i++) {
    const s = slashes[i];
    if (!s || s.life <= 0) continue;
    const f = clamp(s.life / Math.max(0.01, s.maxLife || 0.2), 0, 1);
    const col = s.color || "#38f2ff";
    const rad = (s.radius || 96) * 1.35; // 只照亮刀光附近，背景要保持暗，刀光才显亮
    const lx = s.x + Math.cos(s.angle || 0) * (s.radius || 80) * 0.48;
    const ly = s.y + Math.sin(s.angle || 0) * (s.radius || 80) * 0.48;
    lights.push({
      kind: "slash",
      x: lx,
      y: ly,
      radius: rad,
      intensity: 0.8 * f,
      color: col,
      rgb: hexToRgb(col),
      castShadow: f > 0.35,
    });
  }

  // 3) Active VFX explosion rings / shockwaves
  const rings = game.vfx?.rings || [];
  for (let i = 0; i < Math.min(6, rings.length); i++) {
    const r = rings[i];
    if (!r || r.life <= 0 || (r.maxR || 0) < 60) continue;
    const f = clamp(r.life / Math.max(0.01, r.maxLife || 0.3), 0, 1);
    const col = r.color || "#ff9f1c";
    lights.push({
      kind: "explosion",
      x: r.x,
      y: r.y,
      radius: Math.min(200, (r.maxR || 120) * 1.1), // 圈一多，整块地面就被染成一种颜色
      intensity: 0.42 * f,
      color: col,
      rgb: hexToRgb(col),
      castShadow: f > 0.35 && (r.maxR || 0) >= 95,
    });
  }

  // 4) City Forge Lava Trenches (sampled emitter nodes along visible molten channels)
  if (game.world && game.world.map?.id === "city") {
    for (let i = 0; i < LAVA.length; i++) {
      const [rx, ry, rw, rh] = LAVA[i];
      if (!inView(rx + rw * 0.5, ry + rh * 0.5, Math.max(rw, rh) * 0.5 + 180)) continue;
      const horiz = rw >= rh;
      const len = horiz ? rw : rh;
      const count = Math.max(1, Math.min(3, Math.round(len / 170)));
      for (let k = 0; k < count; k++) {
        const frac = (k + 0.5) / count;
        const lx = horiz ? rx + len * frac : rx + rw * 0.5;
        const ly = horiz ? ry + rh * 0.5 : ry + len * frac;
        const flicker = 0.86 + 0.14 * Math.sin(t * 7.4 + i * 1.9 + k * 2.3);
        lights.push({
          kind: "lava",
          x: lx,
          y: ly,
          radius: 88,
          intensity: 0.24 * flicker,
          color: "#d9581e",
          rgb: [217, 88, 30],
          castShadow: true,
        });
      }
    }
  }

  // 5) Furnace Defense Central Molten Furnace Hearth Light
  const fdef = typeof window !== "undefined" ? window.__STARBLADE_FURNACE_DEFENSE__ : null;
  if (fdef?.active && fdef.state?.furnace) {
    const fn = fdef.state.furnace;
    const flicker = 0.88 + 0.12 * Math.sin(t * 6.2);
    lights.push({
      kind: "lava",
      x: fn.x,
      y: fn.y,
      radius: 290,
      intensity: 0.96 * flicker,
      color: "#ff8c30",
      rgb: [255, 140, 48],
      castShadow: true,
    });
  }

  // 6) Player Red-Hot Weapon / Chainsaw Sawing Light
  const p = game.player;
  if (p && game.mode === "playing") {
    const sawing = !!p.chainsawSawing;
    const hot = Number(p.weaponHeat) || 0;
    if (sawing || hot >= 0.3) {
      const aim = Number(p.aimAngle) || 0;
      const str = sawing ? 0.74 : clamp(hot * 0.78, 0.25, 0.78);
      lights.push({
        kind: "slash",
        x: p.x + Math.cos(aim) * 44,
        y: p.y + Math.sin(aim) * 44,
        radius: 175,
        intensity: str,
        color: "#ff9f1c",
        rgb: [255, 159, 28],
        castShadow: str > 0.55,
      });
    }
  }

  const maxLights = game.vfx?.quality === "low" ? 6 : 24;
  if (lights.length > maxLights) {
    lights.sort((a, b) => (b.intensity * b.radius) - (a.intensity * a.radius));
    lights.length = maxLights;
  }
  return lights;
}

export class DynamicLightEngine {
  constructor() {
    this.enabled = true;
    this.transients = [];
    this.activeLights = [];
    this.lastLitEntities = 0;
    this.framesRendered = 0;
  }
  spawnFlash({ x, y, radius = 240, color = "#ff9f1c", intensity = 1.0, life = 0.34, kind = "explosion" }) {
    this.transients.push({
      kind,
      x: Number(x) || 0,
      y: Number(y) || 0,
      radius: Math.max(80, Number(radius) || 220),
      color,
      rgb: hexToRgb(color),
      intensity: clamp(Number(intensity) || 1, 0.2, 1.5),
      life: Math.max(0.08, Number(life) || 0.32),
      maxLife: Math.max(0.08, Number(life) || 0.32),
    });
    if (this.transients.length > 24) this.transients.shift();
  }
  step(dt) {
    for (let i = this.transients.length - 1; i >= 0; i--) {
      this.transients[i].life -= dt;
      if (this.transients[i].life <= 0) this.transients.splice(i, 1);
    }
  }
  // 地面的光在角色下面画，角色身上只留一道受光边
  renderGround(ctx, game) {
    if (!this.enabled || !ctx || !game) return 0;
    const lights = collectDynamicLights(game, this.transients);
    this.activeLights = lights;
    if (!lights.length) return 0;
    const m = ctx.getTransform();
    const width = ctx.canvas.width, height = ctx.canvas.height;
    // Screen blending is associative. Accumulate overlapping soft pools in a
    // small buffer and composite their visible bounds once at native resolution.
    const scale = Math.min(1, 480 / Math.max(width, height));
    let pixels = 0, x0 = width, y0 = height, x1 = 0, y1 = 0;
    for (const light of lights) {
      const x = m.a * light.x + m.e, y = m.d * light.y + m.f;
      const r = m.a * light.radius;
      const l = Math.max(0, x - r), t = Math.max(0, y - r);
      const right = Math.min(width, x + r), bottom = Math.min(height, y + r);
      if (l >= right || t >= bottom) continue;
      pixels += (right - l) * (bottom - t);
      x0 = Math.min(x0, l); y0 = Math.min(y0, t);
      x1 = Math.max(x1, right); y1 = Math.max(y1, bottom);
    }
    const batch = scale < 1 && !m.b && !m.c && pixels > (x1 - x0) * (y1 - y0) * 1.35;
    let pen = ctx;
    if (batch) {
      const image = this.poolLayer ??= document.createElement("canvas");
      const w = Math.ceil(width * scale), h = Math.ceil(height * scale);
      if (image.width !== w) image.width = w;
      if (image.height !== h) image.height = h;
      pen = image.getContext("2d");
      pen.clearRect(0, 0, w, h);
    }
    pen.save();
    if (batch) pen.setTransform(m.a * scale, 0, 0, m.d * scale, m.e * scale, m.f * scale);
    pen.globalCompositeOperation = "screen";
    for (const light of lights) {
      pen.globalAlpha = clamp(light.intensity * GROUND_BOOST, 0.04, 0.4);
      pen.drawImage(lightPool(light.rgb), light.x - light.radius, light.y - light.radius, 2 * light.radius, 2 * light.radius);
    }
    pen.restore();
    if (batch) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "screen";
      // Reserve headroom for the bright cores over overlapping pools.
      ctx.globalAlpha *= 0.76;
      ctx.drawImage(pen.canvas, x0 * scale, y0 * scale, (x1 - x0) * scale, (y1 - y0) * scale,
        x0, y0, x1 - x0, y1 - y0);
      ctx.restore();
    }
    return lights.length;
  }

  renderRims(ctx, game) {
    if (!this.enabled || !ctx || !game) return 0;
    const lights = collectDynamicLights(game, this.transients);
    this.activeLights = lights;
    if (!lights.length) {
      this.lastLitEntities = 0;
      return 0;
    }

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Character & Enemy Directional Rim-Lighting (illuminating the exact light-facing side!)
    let litCount = 0;
    const extentX = game.viewW / (2 * game.camScale) + 160;
    const extentY = game.viewH / (2 * game.camScale) + 160;
    const entities = [];
    if (game.player && game.mode !== "title") entities.push({ x: game.player.x, y: game.player.y, r: (game.player.r || 17) + 4, isPlayer: true });
    for (let i = 0; i < (game.enemies?.length || 0); i++) {
      const e = game.enemies[i];
      if (!e || e.hp <= 0) continue;
      if (Math.abs(e.x - game.camX) > extentX || Math.abs(e.y - game.camY) > extentY) continue;
      entities.push({ x: e.x, y: e.y, r: (e.r || 18) + 3, isPlayer: false });
    }

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      const info = computeEntityLighting(ent.x, ent.y, lights);
      if (!info.lit || !info.strongest) continue;
      litCount++;
      const { light, angle, weight } = info.strongest;
      const rimAlpha = clamp(weight * 0.45, 0.06, 0.4);

      // Directional rim-light highlight arc on the light-facing edge of character/enemy
      ctx.strokeStyle = rgbaStr(light.rgb, rimAlpha);
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(ent.x, ent.y, ent.r, angle - 1.05, angle + 1.05);
      ctx.stroke();
    }

    ctx.restore();
    this.lastLitEntities = litCount;
    this.framesRendered++;
    return lights.length;
  }
  getDiagnostics() {
    const byKind = { lava: 0, slash: 0, explosion: 0 };
    for (const L of this.activeLights) byKind[L.kind] = (byKind[L.kind] || 0) + 1;
    return {
      enabled: this.enabled,
      activeCount: this.activeLights.length,
      byKind,
      lastLitEntities: this.lastLitEntities,
      framesRendered: this.framesRendered,
    };
  }
}

export class DynamicLightsMode {
  constructor(game) {
    this.game = game;
    this.engine = new DynamicLightEngine();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_LIGHTS__ = this;
  }
  getActiveLights() { return this.engine.activeLights; }
  spawnFlash(opts) { return this.engine.spawnFlash(opts); }
  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("step", ({ realDt = 1 / 60 } = {}) => this.engine.step(realDt));
    g.events.on("kill", ev => {
      const e = ev?.enemy;
      if (!e) return;
      const isBarrel = !!ev?.isBarrelKill;
      this.engine.spawnFlash({
        kind: "explosion",
        x: e.x,
        y: e.y,
        radius: isBarrel ? 330 : (e.isBoss ? 380 : e.elite ? 260 : 185),
        color: isBarrel ? "#ff6b35" : (e.isBoss ? "#ffd166" : "#ff8c42"),
        intensity: isBarrel || e.isBoss ? 1.25 : 0.85,
        life: isBarrel || e.isBoss ? 0.45 : 0.28,
      });
    });
    g.events.on("hammer:slam", ev => {
      const s = ev?.slam;
      if (!s) return;
      this.engine.spawnFlash({
        kind: "explosion",
        x: s.impactX,
        y: s.impactY,
        radius: s.isHeavy ? 300 : 210,
        color: s.isHeavy ? "#ffd166" : "#ff7a2e",
        intensity: s.isHeavy ? 1.15 : 0.85,
        life: s.isHeavy ? 0.4 : 0.28,
      });
    });
    g.events.on("parry", () => {
      const p = g.player;
      if (!p) return;
      this.engine.spawnFlash({ kind: "slash", x: p.x, y: p.y, radius: 220, color: "#ffd166", intensity: 1.05, life: 0.24 });
    });
    g.events.on("draw:ground", ({ ctx }) => this.engine.renderGround(ctx, g));
    g.events.on("draw", ({ ctx, isBloom }) => { if (!isBloom) this.engine.renderRims(ctx, g); });
    g.events.on("title", () => { this.engine.transients.length = 0; });
  }
  getDiagnostics() { return this.engine.getDiagnostics(); }
}
