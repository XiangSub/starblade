// V0282 熔岩表面：双层差速流动（底层炽热岩浆快流 46px/s + 表层冷却玄武岩结壳慢漂 14px/s），结壳裂缝透出底层脉冲炽光并接入泛光通道。
import { LAVA } from "./world/city-data.js";

export const LAVA_DEEP_SPEED = 46;    // px/s fast incandescent deep magma undercurrent
export const LAVA_CRUST_SPEED = 14;   // px/s slower drifting cooled basalt crust plates
export const LAVA_MOAT_DEEP_RAD = 0.85;  // rad/s fast swirling circular moat deep flow
export const LAVA_MOAT_CRUST_RAD = 0.26; // rad/s slower drifting circular basalt crust

export function lavaFlowOffsets(timeSec = 0) {
  const t = Number(timeSec) || 0;
  return {
    time: +t.toFixed(4),
    deepOffsetPx: +(t * LAVA_DEEP_SPEED).toFixed(2),
    crustOffsetPx: +(t * LAVA_CRUST_SPEED).toFixed(2),
    speedRatio: +(LAVA_DEEP_SPEED / LAVA_CRUST_SPEED).toFixed(2),
    moatDeepRad: +(t * LAVA_MOAT_DEEP_RAD).toFixed(4),
    moatCrustRad: +(t * LAVA_MOAT_CRUST_RAD).toFixed(4),
  };
}

// Compute live glowing intensity inside a crust fissure as the faster deep magma passes beneath it
export function crackLuminance(alongPx, timeSec = 0, seed = 0) {
  const t = Number(timeSec) || 0;
  const wave1 = 0.5 + 0.5 * Math.sin((alongPx - t * LAVA_DEEP_SPEED) * 0.085 + seed);
  const wave2 = 0.5 + 0.5 * Math.sin((alongPx - t * LAVA_DEEP_SPEED * 1.35) * 0.043 - seed * 1.7);
  return +(0.48 + 0.52 * (wave1 * 0.65 + wave2 * 0.35)).toFixed(3);
}

// Render a single rectangular lava trench with differential 2-layer flow & glowing crust cracks
export function drawDualLayerLavaRect(ctx, rect, timeSec, { isBloom = false, seed = 0, pad = 5 } = {}) {
  const [rx, ry, rw, rh] = rect;
  const vertical = rh > rw;
  const x = vertical ? rx - pad : rx;
  const y = vertical ? ry : ry - pad;
  const w = vertical ? rw + pad * 2 : rw;
  const h = vertical ? rh : rh + pad * 2;
  const length = vertical ? h : w;
  const thick = vertical ? w : h;

  const flow = lavaFlowOffsets(timeSec);
  const deepOff = flow.deepOffsetPx;
  const crustOff = flow.crustOffsetPx;

  ctx.save();
  // Normalize into local horizontal flow coordinates [0..length] x [0..thick]
  ctx.translate(x, y);
  if (vertical) {
    ctx.translate(w, 0);
    ctx.rotate(Math.PI * 0.5);
  }

  // Bloom pass: emit additive golden-orange luminance strictly from exposed magma cracks & central glowing core
  if (isBloom) {
    ctx.globalCompositeOperation = "lighter";
    const segLen = 36;
    const shift = ((crustOff + seed * 19) % segLen + segLen) % segLen;
    for (let u = -segLen + shift; u < length + segLen; u += segLen) {
      const gapX = u + segLen - 3;
      if (gapX < -8 || gapX > length + 8) continue;
      const lum = crackLuminance(gapX, timeSec, seed);
      const g = ctx.createRadialGradient(gapX, thick * 0.5, 1, gapX, thick * 0.5, thick * 1.1);
      g.addColorStop(0, `rgba(255, 240, 168, ${(0.55 * lum).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(255, 118, 32, ${(0.34 * lum).toFixed(3)})`);
      g.addColorStop(1, "rgba(255, 72, 16, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gapX, thick * 0.5, thick * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // Recessed cast-iron slag trough bevel border
  ctx.fillStyle = "#140d0f";
  ctx.fillRect(-1.5, -2.5, length + 3, thick + 5);
  ctx.strokeStyle = "rgba(255, 136, 48, 0.42)";
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-1, -2, length + 2, thick + 4);

  ctx.beginPath();
  ctx.rect(0, 0, length, thick);
  ctx.clip();

  // ===== LAYER 1: Deep Fast Incandescent Magma Undercurrent (46 px/s) =====
  const baseGrad = ctx.createLinearGradient(0, 0, 0, thick);
  baseGrad.addColorStop(0, "#b8240c");
  baseGrad.addColorStop(0.28, "#ff6218");
  baseGrad.addColorStop(0.5, "#ffe48a");
  baseGrad.addColorStop(0.72, "#ff6218");
  baseGrad.addColorStop(1, "#b8240c");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, length, thick);

  // Fast-moving bright convection veins inside Layer 1
  const veinSpacing = 44;
  const vShift = ((deepOff + seed * 31) % veinSpacing + veinSpacing) % veinSpacing;
  for (let u = -veinSpacing + vShift; u < length + veinSpacing; u += veinSpacing) {
    const lum = crackLuminance(u, timeSec, seed);
    ctx.strokeStyle = `rgba(255, 250, 205, ${(0.55 + 0.35 * lum).toFixed(2)})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(u - 16, thick * 0.25 + Math.sin(u * 0.08 + seed) * 2.4);
    ctx.quadraticCurveTo(u, thick * 0.52, u + 18, thick * 0.72 - Math.cos(u * 0.09) * 2.2);
    ctx.stroke();
  }

  // ===== LAYER 2: Slower Drifting Cooled Basalt Crust Islands (14 px/s) + Glowing Cracks =====
  const platePitch = 36;
  const cShift = ((crustOff + seed * 19) % platePitch + platePitch) % platePitch;
  let plateIdx = Math.floor((crustOff + seed * 19) / platePitch);

  for (let u = -platePitch + cShift; u < length + platePitch; u += platePitch) {
    plateIdx--;
    const jitter = Math.sin(plateIdx * 2.31 + seed) * 2.4;
    const gapW = 5.2 + (Math.sin(plateIdx * 1.7 + seed) * 1.4); // Exposed glowing magma seam between crusts!
    const pLen = Math.max(18, platePitch - gapW);
    const yTop = 2.0 + Math.abs(Math.sin(plateIdx * 1.13)) * 1.6;
    const yBot = thick - 2.0 - Math.abs(Math.cos(plateIdx * 1.47)) * 1.6;
    const yMid = (yTop + yBot) * 0.5 + jitter * 0.4;

    // Jagged dark cooled basalt crust polygon floating on top of Layer 1
    ctx.fillStyle = "#1c1215";
    ctx.beginPath();
    ctx.moveTo(u + 2, yTop);
    ctx.lineTo(u + pLen * 0.45, yTop - 0.8);
    ctx.lineTo(u + pLen - 2, yTop + 1.2);
    ctx.lineTo(u + pLen + 1, yMid);
    ctx.lineTo(u + pLen - 3, yBot);
    ctx.lineTo(u + pLen * 0.42, yBot + 0.7);
    ctx.lineTo(u + 1, yBot - 1.1);
    ctx.lineTo(u - 1, yMid);
    ctx.closePath();
    ctx.fill();

    // Subtle dark volcanic ridge highlight on basalt surface
    ctx.strokeStyle = "rgba(86, 52, 54, 0.65)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Hot glowing rim bleeding along crust edges + internal thermal fracture crack letting Layer 1 shine through!
    const lum = crackLuminance(u + pLen * 0.5, timeSec, seed);
    ctx.strokeStyle = `rgba(255, 214, 102, ${(0.58 + 0.38 * lum).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(u + pLen * 0.22, yTop + 0.4);
    ctx.lineTo(u + pLen * 0.54, yMid);
    ctx.lineTo(u + pLen * 0.74, yBot - 0.4);
    ctx.stroke();

    // White-hot core glint inside the wide seam between this crust plate and the next!
    const seamX = u + pLen + gapW * 0.45;
    const seamLum = crackLuminance(seamX, timeSec, seed + 0.8);
    ctx.strokeStyle = `rgba(255, 250, 212, ${(0.65 + 0.35 * seamLum).toFixed(2)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(seamX - 1.5, 1.5);
    ctx.lineTo(seamX + 1.5, thick * 0.5);
    ctx.lineTo(seamX - 1.2, thick - 1.5);
    ctx.stroke();
  }

  ctx.restore();
}

// Render a circular dual-layer lava moat around the Furnace Defense reactor core
export function drawCircularLavaMoat(ctx, cx, cy, rInner, rOuter, timeSec, { isBloom = false } = {}) {
  const flow = lavaFlowOffsets(timeSec);
  ctx.save();
  ctx.translate(cx, cy);

  if (isBloom) {
    ctx.globalCompositeOperation = "lighter";
    const segs = 12;
    for (let i = 0; i < segs; i++) {
      const a = flow.moatCrustRad + (i / segs) * Math.PI * 2;
      const lum = crackLuminance(i * 42, timeSec, 1.4);
      const rm = (rInner + rOuter) * 0.5;
      const gx = Math.cos(a) * rm, gy = Math.sin(a) * rm;
      const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, (rOuter - rInner) * 0.9);
      g.addColorStop(0, `rgba(255, 236, 152, ${(0.52 * lum).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(255, 102, 28, ${(0.28 * lum).toFixed(3)})`);
      g.addColorStop(1, "rgba(255, 72, 16, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, (rOuter - rInner) * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // Layer 1: Fast swirling incandescent deep magma ring
  const rg = ctx.createRadialGradient(0, 0, rInner, 0, 0, rOuter);
  rg.addColorStop(0, "#b8220c");
  rg.addColorStop(0.35, "#ff6a1a");
  rg.addColorStop(0.55, "#ffea94");
  rg.addColorStop(0.78, "#ff5514");
  rg.addColorStop(1, "#6b120a");
  ctx.beginPath();
  ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
  ctx.arc(0, 0, rInner, 0, Math.PI * 2, true);
  ctx.fillStyle = rg;
  ctx.fill();

  // Fast bright spiral magma veins (0.85 rad/s)
  for (let k = 0; k < 8; k++) {
    const a = flow.moatDeepRad + (k / 8) * Math.PI * 2;
    const rm = (rInner + rOuter) * 0.5;
    ctx.strokeStyle = "rgba(255, 248, 198, 0.72)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, rm + Math.sin(timeSec * 3 + k) * 3, a, a + 0.36);
    ctx.stroke();
  }

  // Layer 2: Slower drifting dark basalt crust arcs (0.26 rad/s) with glowing radial cracks between them!
  const plates = 12;
  const span = (Math.PI * 2) / plates;
  for (let i = 0; i < plates; i++) {
    const a0 = flow.moatCrustRad + i * span + 0.06;
    const a1 = a0 + span - 0.14;
    const ri = rInner + 3.2;
    const ro = rOuter - 3.2;
    ctx.fillStyle = "#1b1114";
    ctx.beginPath();
    ctx.arc(0, 0, ro, a0, a1);
    ctx.arc(0, 0, ri, a1, a0, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(110, 62, 54, 0.55)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Glowing crack across plate + bright fissure between adjacent plates
    const lum = crackLuminance(i * 42, timeSec, 1.4);
    const aMid = (a0 + a1) * 0.5;
    ctx.strokeStyle = `rgba(255, 224, 120, ${(0.58 + 0.38 * lum).toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(aMid - 0.04) * ri, Math.sin(aMid - 0.04) * ri);
    ctx.lineTo(Math.cos(aMid + 0.05) * ro, Math.sin(aMid + 0.05) * ro);
    ctx.stroke();

    const aSeam = a1 + 0.07;
    ctx.strokeStyle = `rgba(255, 250, 210, ${(0.68 + 0.32 * lum).toFixed(2)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(aSeam) * (rInner + 1), Math.sin(aSeam) * (rInner + 1));
    ctx.lineTo(Math.cos(aSeam) * (rOuter - 1), Math.sin(aSeam) * (rOuter - 1));
    ctx.stroke();
  }
  ctx.restore();
}

export class LavaSurfaceMode {
  constructor(game) {
    this.game = game;
    this.lastCityTrenchesDrawn = 0;
    this.lastMoatDrawn = false;
    this.framesRendered = 0;
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_LAVA_SURFACE__ = this;
  }
  drawCityFloor(ctx, world, timeSec) {
    if (!ctx || !world?.view) return 0;
    let drawn = 0;
    for (let i = 0; i < LAVA.length; i++) {
      const r = LAVA[i];
      if (!world.view.sees(r[0] + r[2] * 0.5, r[1] + r[3] * 0.5, Math.max(r[2], r[3]) * 0.6 + 60)) continue;
      drawDualLayerLavaRect(ctx, r, timeSec, { isBloom: false, seed: i * 1.73, pad: 5 });
      drawn++;
    }
    this.lastCityTrenchesDrawn = drawn;
    this.framesRendered++;
    return drawn;
  }
  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("draw", ({ ctx, isBloom }) => {
      if (!ctx) return;
      const t = Number(g.time) || 0;
      // City lava trenches bloom glow pass
      if (isBloom && g.world?.map?.id === "city" && g.world.view) {
        for (let i = 0; i < LAVA.length; i++) {
          const r = LAVA[i];
          if (!g.world.view.sees(r[0] + r[2] * 0.5, r[1] + r[3] * 0.5, Math.max(r[2], r[3]) * 0.6 + 60)) continue;
          drawDualLayerLavaRect(ctx, r, t, { isBloom: true, seed: i * 1.73, pad: 5 });
        }
      }
      // Furnace Defense circular dual-layer lava moat around central reactor!
      const fdef = typeof window !== "undefined" ? window.__STARBLADE_FURNACE_DEFENSE__ : null;
      if (fdef?.active && fdef.state?.furnace) {
        const fn = fdef.state.furnace;
        drawCircularLavaMoat(ctx, fn.x, fn.y, 56, 88, t, { isBloom: !!isBloom });
        if (!isBloom) {
          this.lastMoatDrawn = true;
          this.framesRendered++;
        }
      } else if (!isBloom) {
        this.lastMoatDrawn = false;
      }
    });
  }
  getDiagnostics() {
    const t = Number(this.game?.time) || 0;
    return {
      flow: lavaFlowOffsets(t),
      lastCityTrenchesDrawn: this.lastCityTrenchesDrawn,
      lastMoatDrawn: this.lastMoatDrawn,
      framesRendered: this.framesRendered,
    };
  }
}
