// V0281 热浪：熔岩槽、熔炉核心与红热兵器上方空气实时折射扭曲（Canvas 2D 扫描线像素折射 + 上升热浪折射波纹），低画质自动关闭保帧率。
import { LAVA } from "./world/city-data.js";

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// Compute player's current weapon heat intensity [0..1] across Chainsaw, Warhammer, and high-combo/lava blades
export function computeWeaponHeat(game) {
  const p = game?.player;
  if (!p) return { heat: 0, source: "none", x: 0, y: 0 };
  const wid = game.weapon?.id || "blade";
  const aim = Number(p.aimAngle) || 0;
  let heat = Math.max(0, Math.min(1, Number(p.weaponHeat) || 0));
  let source = heat > 0.15 ? "override" : "none";
  let reach = 42;

  if (wid === "chainsaw" && p.chainsawState) {
    const cs = p.chainsawState;
    const h = cs.sawing || cs.wallSliding
      ? clamp(0.45 + ((cs.heatMult || 1) - 1) * 0.45 + (cs.grindTime || 0) * 0.25, 0.45, 1)
      : clamp((cs.grindTime || 0) * 0.4, 0, 0.6);
    if (h > heat) { heat = h; source = "chainsaw_blade"; reach = 56; }
  } else if (wid === "hammer" && p.hammerState) {
    const hs = p.hammerState;
    const sinceSlam = (game.time || 0) - (hs.lastSlam?.time ?? -99);
    const slamGlow = sinceSlam >= 0 && sinceSlam < 3.2 ? (1 - sinceSlam / 3.2) * 0.85 : 0;
    const forgeGlow = (hs.forgeStacks || 0) * 0.34;
    const h = clamp(Math.max(slamGlow, forgeGlow, hs.mastery?.enchant === "fire" ? 0.85 : 0), 0, 1);
    if (h > heat) { heat = h; source = "hammer_head"; reach = 52; }
  }

  // High combo / riposte / lava coating radiates subtle weapon heat on any weapon
  const comboHeat = (game.combo || 0) >= 6 ? clamp(((game.combo || 0) - 5) / 14, 0, 0.72) : 0;
  const riposteHeat = (p.riposte || 0) > 0 ? 0.85 : 0;
  if (Math.max(comboHeat, riposteHeat) > heat) {
    heat = Math.max(comboHeat, riposteHeat);
    source = riposteHeat >= comboHeat ? "riposte_blade" : "combo_blade";
  }

  return {
    heat: +heat.toFixed(3),
    source,
    x: p.x + Math.cos(aim) * reach,
    y: p.y + Math.sin(aim) * reach,
  };
}

// Pure mathematical horizontal scanline refraction offset (zero seam at top/bottom via sin(pi*u) envelope)
export function heatRefractionOffset(rowFrac, timeSec, ampPx = 5.0, phase = 0) {
  const u = clamp(Number(rowFrac) || 0, 0, 1);
  const env = Math.sin(u * Math.PI); // Strictly 0 at top & bottom boundaries -> seamless blend!
  const wave = Math.sin(timeSec * 10.5 - u * 11.0 + phase) * 0.72 + Math.sin(timeSec * 17.3 - u * 19.0 + phase * 1.7) * 0.28;
  return +(wave * env * ampPx).toFixed(3);
}

// Collect active world-space heat plume boxes visible to the camera
export function collectHeatPlumes(game) {
  const plumes = [];
  if (!game) return plumes;
  const t = Number(game.time) || 0;

  // 1) City Forge Lava Trenches (visible within camera bounds)
  if (game.world && game.world.map?.id === "city") {
    const cx = game.camX || 0, cy = game.camY || 0;
    const halfW = (game.viewW || 1280) * 0.65 / (game.camScale || 1);
    const halfH = (game.viewH || 720) * 0.65 / (game.camScale || 1);
    for (let i = 0; i < LAVA.length; i++) {
      const [rx, ry, rw, rh] = LAVA[i];
      if (rx + rw < cx - halfW || rx > cx + halfW || ry + rh < cy - halfH || ry > cy + halfH) continue;
      const isHoriz = rw >= rh;
      // Split long horizontal trenches into overlapping plume columns for organic rising convection
      if (isHoriz) {
        const segW = Math.min(180, rw);
        for (let sx = rx; sx < rx + rw - 10; sx += segW * 0.85) {
          const w = Math.min(segW, rx + rw - sx);
          plumes.push({
            kind: "lava",
            x: sx - 12,
            y: ry - 68,
            w: w + 24,
            h: rh + 76,
            intensity: 0.92,
            phase: i * 1.37 + sx * 0.015,
          });
        }
      } else {
        plumes.push({
          kind: "lava",
          x: rx - 34,
          y: ry - 48,
          w: rw + 68,
          h: rh + 58,
          intensity: 0.9,
          phase: i * 1.91,
        });
      }
    }
  }

  // 2) Furnace Defense Central Molten Furnace
  const fdef = typeof window !== "undefined" ? window.__STARBLADE_FURNACE_DEFENSE__ : null;
  if (fdef?.active && fdef.state?.furnace) {
    const fn = fdef.state.furnace;
    plumes.push({
      kind: "furnace",
      x: fn.x - 74,
      y: fn.y - 118,
      w: 148,
      h: 132,
      intensity: 1.0,
      phase: 0.6,
    });
  }

  // 3) Red-Hot Weapon Plume rising directly above heated blade/hammer/chainsaw!
  const wh = computeWeaponHeat(game);
  if (wh.heat >= 0.25) {
    const pw = 64 + wh.heat * 36;
    const ph = 72 + wh.heat * 44;
    plumes.push({
      kind: "weapon",
      source: wh.source,
      x: wh.x - pw * 0.5,
      y: wh.y - ph + 18,
      w: pw,
      h: ph,
      intensity: wh.heat,
      phase: 2.4 + (t * 0.1 % 1),
    });
  }

  // 4) Extra explicit hot arena hazards (molten craters / forge shockwaves)
  const hs = game.player?.hammerState;
  if (hs?.shockwaves?.length) {
    for (let i = 0; i < Math.min(3, hs.shockwaves.length); i++) {
      const sw = hs.shockwaves[i];
      const frac = Math.max(0, sw.life / Math.max(0.01, sw.maxLife));
      if (frac > 0.15) {
        const r = Math.min(110, sw.radius * 0.62);
        plumes.push({
          kind: "crater",
          x: sw.x - r,
          y: sw.y - r * 1.15,
          w: r * 2,
          h: r * 1.35,
          intensity: frac * 0.85,
          phase: i * 2.1,
        });
      }
    }
  }

  return plumes;
}

export class HeatHazeRenderer {
  constructor() {
    this.enabled = true;
    this._scratch = null;
    this._sCtx = null;
    this.lastPlumeCount = 0;
    this.lastRefractedSlices = 0;
    this.lastPlumes = [];
    this.framesRendered = 0;
  }
  _ensureScratch(w, h) {
    if (typeof document === "undefined") return null;
    if (!this._scratch) {
      this._scratch = document.createElement("canvas");
      this._sCtx = this._scratch.getContext("2d");
    }
    const tw = Math.max(64, Math.ceil(w));
    const th = Math.max(64, Math.ceil(h));
    if (this._scratch.width < tw) this._scratch.width = Math.min(1024, tw + 64);
    if (this._scratch.height < th) this._scratch.height = Math.min(1024, th + 64);
    return this._sCtx;
  }

  render(ctx, game, isBloom = false) {
    if (!this.enabled || !ctx || !game) return 0;
    if (game.vfx?.quality === "low") {
      this.lastPlumeCount = 0;
      this.lastRefractedSlices = 0;
      return 0;
    }
    const plumes = collectHeatPlumes(game);
    this.lastPlumeCount = plumes.length;
    this.lastPlumes = plumes;
    if (!plumes.length) {
      this.lastRefractedSlices = 0;
      return 0;
    }

    const t = Number(game.time) || 0;

    // On Bloom pass: draw subtle warm incandescent mirage glow above heat plumes
    if (isBloom) {
      ctx.save();
      for (const pl of plumes) {
        const cx = pl.x + pl.w * 0.5;
        const cy = pl.y + pl.h * 0.68;
        const rx = pl.w * 0.5;
        const grad = ctx.createRadialGradient(cx, cy, 6, cx, cy, Math.max(rx, pl.h * 0.65));
        grad.addColorStop(0, `rgba(255, 168, 56, ${(0.22 * pl.intensity).toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(255, 90, 38, ${(0.11 * pl.intensity).toFixed(3)})`);
        grad.addColorStop(1, "rgba(255, 90, 38, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, pl.h * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return plumes.length;
    }

    // Main pass: REAL horizontal-scanline pixel refraction + rising translucent thermal shimmer arcs!
    const canvas = ctx.canvas;
    const mat = ctx.getTransform ? ctx.getTransform() : null;
    const cw = canvas?.width || 0;
    const ch = canvas?.height || 0;
    let totalSlices = 0;

    if (canvas && mat && cw > 0 && ch > 0) {
      const scaleX = Math.hypot(mat.a, mat.b) || 1;
      const scaleY = Math.hypot(mat.c, mat.d) || 1;

      for (const pl of plumes) {
        // Transform world plume rect into device-pixel coordinates
        const dx0 = Math.floor(pl.x * mat.a + pl.y * mat.c + mat.e);
        const dy0 = Math.floor(pl.x * mat.b + pl.y * mat.d + mat.f);
        const dw = Math.ceil(pl.w * scaleX);
        const dh = Math.ceil(pl.h * scaleY);
        const pad = Math.ceil(10 * scaleX);

        const sx = clamp(dx0 - pad, 0, cw - 2);
        const sy = clamp(dy0, 0, ch - 2);
        const sw = clamp(dw + pad * 2, 0, cw - sx);
        const sh = clamp(dh, 0, ch - sy);
        if (sw < 12 || sh < 12) continue;

        const sCtx = this._ensureScratch(sw, sh);
        if (!sCtx) continue;
        sCtx.clearRect(0, 0, sw, sh);
        sCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);

        // Draw displaced horizontal strips clipped to an elliptical rising thermal plume!
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath();
        ctx.ellipse(sx + sw * 0.5, sy + sh * 0.54, Math.max(4, dw * 0.48), Math.max(4, sh * 0.48), 0, 0, Math.PI * 2);
        ctx.clip();

        const stripCount = Math.max(10, Math.min(24, Math.round(sh / (4 * scaleY))));
        const stripH = sh / stripCount;
        const ampPx = (3.4 + pl.intensity * 4.4) * scaleX;
        for (let r = 0; r < stripCount; r++) {
          const u = (r + 0.5) / stripCount;
          const shiftX = heatRefractionOffset(u, t, ampPx, pl.phase);
          const ry = r * stripH;
          ctx.drawImage(
            this._scratch,
            0, ry, sw, stripH + 0.8,
            sx + shiftX, sy + ry, sw, stripH + 0.8,
          );
          totalSlices++;
        }
        ctx.restore();
      }
    }

    // Overlay delicate rising translucent convective heat waves (clearly readable optical shimmer lines!)
    ctx.save();
    for (const pl of plumes) {
      const cx = pl.x + pl.w * 0.5;
      const waves = pl.kind === "weapon" ? 4 : 5;
      for (let wIdx = 0; wIdx < waves; wIdx++) {
        const life = ((t * 1.15 + wIdx / waves + pl.phase * 0.19) % 1);
        const env = Math.sin(life * Math.PI);
        const wy = pl.y + pl.h * (0.94 - life * 0.84);
        const wx = cx + Math.sin(t * 4.2 + wIdx * 1.8 + pl.phase) * (pl.w * 0.24);
        const span = pl.w * (0.28 + 0.22 * (1 - life));

        ctx.strokeStyle = wIdx % 2 === 0 ? "rgba(255, 232, 168, 0.42)" : "rgba(255, 138, 66, 0.36)";
        ctx.globalAlpha = env * pl.intensity * 0.72;
        ctx.lineWidth = pl.kind === "weapon" ? 1.8 : 2.1;
        ctx.beginPath();
        for (let s = 0; s <= 12; s++) {
          const f = s / 12;
          const px = wx - span * 0.5 + f * span;
          const py = wy + Math.sin(f * Math.PI * 2.5 + t * 9.5 + wIdx) * (2.8 * pl.intensity);
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
    ctx.restore();

    this.lastRefractedSlices = totalSlices;
    this.framesRendered++;
    return totalSlices;
  }

  getDiagnostics() {
    return {
      enabled: this.enabled,
      lastPlumeCount: this.lastPlumeCount,
      lastRefractedSlices: this.lastRefractedSlices,
      framesRendered: this.framesRendered,
      plumeKinds: this.lastPlumes.map(p => p.kind),
    };
  }
}

export class HeatHazeMode {
  constructor(game) {
    this.game = game;
    this.renderer = new HeatHazeRenderer();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_HEAT_HAZE__ = this;
  }
  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("draw", ({ ctx, isBloom }) => {
      this.renderer.render(ctx, g, !!isBloom);
    });
  }
  getDiagnostics() { return this.renderer.getDiagnostics(); }
}
