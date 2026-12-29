// V0282 熔岩表面：守炉模式环形熔岩护城河双层差速流动（底层炽热岩浆快流 + 表层玄武岩结壳慢漂），裂缝透出脉冲炽光并接入泛光通道。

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
    this.lastMoatDrawn = false;
    this.framesRendered = 0;
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_LAVA_SURFACE__ = this;
  }
  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("draw", ({ ctx, isBloom }) => {
      if (!ctx) return;
      const t = Number(g.time) || 0;
      // Furnace Defense circular dual-layer lava moat around central reactor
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
      lastMoatDrawn: this.lastMoatDrawn,
      framesRendered: this.framesRendered,
    };
  }
}
