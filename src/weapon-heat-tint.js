// V0285 兵器变色：黑体辐射升温变色（暗红 → 亮橙 → 炽黄 → 白热），冷却后在钢刃/锤头留下真实回火氧化色（金麦 → 紫铜 → 孔雀蓝）！

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * clamp(t, 0, 1); }

function lerpRgb(c1, c2, t) {
  const k = clamp(t, 0, 1);
  return [
    Math.round(lerp(c1[0], c2[0], k)),
    Math.round(lerp(c1[1], c2[1], k)),
    Math.round(lerp(c1[2], c2[2], k)),
  ];
}

function rgbToHex(rgb) {
  return "#" + rgb.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");
}

// Pure metallurgical blackbody incandescence + cooling temper-oxide color solver
export function weaponThermalColors(temp = 0, oxidation = 0) {
  const T = clamp(Number(temp) || 0, 0, 1);
  const ox = clamp(Number(oxidation) || 0, 0, 1);
  const celsius = Math.round(25 + T * 1245); // 25°C -> 1270°C

  // 5-stop authentic blackbody steel glow curve: cold -> dark red -> bright orange -> yellow -> white-hot
  let stage = "cold";
  let label = "常温冷钢";
  let coreRgb = [120, 140, 168];
  let edgeRgb = [72, 92, 118];
  let glowAlpha = 0;

  if (T > 0.08) {
    if (T <= 0.36) {
      const k = (T - 0.08) / 0.28;
      stage = "dark_red";
      label = "暗红发烫";
      coreRgb = lerpRgb([118, 22, 22], [208, 42, 24], k);
      edgeRgb = lerpRgb([74, 14, 16], [150, 24, 18], k);
      glowAlpha = +(0.24 + k * 0.28).toFixed(3);
    } else if (T <= 0.66) {
      const k = (T - 0.36) / 0.30;
      stage = "bright_orange";
      label = "亮橙红热";
      coreRgb = lerpRgb([208, 42, 24], [255, 152, 32], k);
      edgeRgb = lerpRgb([150, 24, 18], [235, 84, 20], k);
      glowAlpha = +(0.52 + k * 0.24).toFixed(3);
    } else if (T <= 0.88) {
      const k = (T - 0.66) / 0.22;
      stage = "yellow_glow";
      label = "炽黄高热";
      coreRgb = lerpRgb([255, 152, 32], [255, 238, 128], k);
      edgeRgb = lerpRgb([235, 84, 20], [255, 178, 44], k);
      glowAlpha = +(0.76 + k * 0.16).toFixed(3);
    } else {
      const k = (T - 0.88) / 0.12;
      stage = "white_hot";
      label = "白热极限";
      coreRgb = lerpRgb([255, 238, 128], [255, 255, 248], k);
      edgeRgb = lerpRgb([255, 178, 44], [255, 232, 150], k);
      glowAlpha = +(0.92 + k * 0.08).toFixed(3);
    }
  }

  // Temper oxidation patina becomes visibly iridescent once weapon cools below incandescent orange (T < 0.44)
  const oxVis = +(ox * clamp((0.48 - T) / 0.38, 0, 1)).toFixed(3);
  if (stage === "cold" && oxVis >= 0.15) {
    stage = "oxidized";
    label = "冷却氧化色";
  }

  return {
    temp: +T.toFixed(3),
    celsius,
    oxidation: +ox.toFixed(3),
    oxideVisible: oxVis,
    stage,
    label,
    coreHex: rgbToHex(coreRgb),
    edgeHex: rgbToHex(edgeRgb),
    coreRgb,
    edgeRgb,
    glowAlpha,
    // Authentic temper-steel iridescent stops (220°C straw -> 260°C bronze -> 285°C violet -> 310°C peacock blue)
    oxideStops: Object.freeze(["#eab308", "#d97706", "#a855f7", "#38bdf8"]),
  };
}

// Trace local weapon metal silhouette matching src/world/ronin.js BLADES coordinates
function traceWeaponMetalPath(g, weaponId) {
  g.beginPath();
  if (weaponId === "hammer") {
    g.moveTo(24, -17); g.lineTo(43, -19); g.lineTo(48, -12); g.lineTo(48, 12);
    g.lineTo(43, 19); g.lineTo(24, 17); g.lineTo(21, 9); g.lineTo(21, -9);
    g.closePath();
    return { x0: 21, x1: 48, cy: 0, span: 36 };
  }
  if (weaponId === "chainsaw") {
    g.roundRect(10, -7, 37, 14, 6);
    return { x0: 10, x1: 47, cy: 0, span: 37 };
  }
  if (weaponId === "lance" || weaponId === "spear") {
    g.moveTo(51, -6); g.lineTo(63, -4); g.lineTo(56, -12); g.lineTo(94, 0);
    g.lineTo(56, 12); g.lineTo(63, 4); g.lineTo(51, 6); g.closePath();
    return { x0: 51, x1: 94, cy: 0, span: 43 };
  }
  if (weaponId === "scythe") {
    g.moveTo(35, -5); g.lineTo(58, -17); g.lineTo(57, -5);
    g.quadraticCurveTo(73, 11, 36, 44);
    g.quadraticCurveTo(51, 22, 45, 8);
    g.closePath();
    return { x0: 35, x1: 68, cy: 10, span: 42 };
  }
  if (weaponId === "daggers") {
    g.moveTo(5, -3); g.lineTo(30, -4); g.lineTo(40, 0); g.lineTo(30, 4); g.lineTo(5, 3); g.closePath();
    return { x0: 5, x1: 40, cy: 0, span: 35 };
  }
  // Default / katana / blade / greatsword curved blade profile
  g.moveTo(7, -2.5);
  g.quadraticCurveTo(38, -0.5, 69, -8.5);
  g.lineTo(62, -1.5);
  g.quadraticCurveTo(36, 4.5, 7, 2.5);
  g.closePath();
  return { x0: 7, x1: 69, cy: -2, span: 62 };
}

export class WeaponHeatTintEngine {
  constructor() {
    this.temp = 0;
    this.peakTemp = 0;
    this.oxidation = 0;
    this.cooling = false;
    this.drawCount = 0;
    this.lastProfile = weaponThermalColors(0, 0);
    this._holdTimer = 0;
  }
  addHeat(amount = 0.18, { holdSec = 0.65 } = {}) {
    const add = Math.max(0, Number(amount) || 0);
    this.temp = clamp(this.temp + add, 0, 1);
    if (this.temp > this.peakTemp) this.peakTemp = this.temp;
    this._holdTimer = Math.max(this._holdTimer, holdSec);
    this.cooling = false;
    this.lastProfile = weaponThermalColors(this.temp, this.oxidation);
    return this.lastProfile;
  }
  setThermalState({ temp = null, oxidation = null, peakTemp = null } = {}) {
    if (temp != null) this.temp = clamp(Number(temp) || 0, 0, 1);
    if (peakTemp != null) this.peakTemp = clamp(Number(peakTemp) || 0, 0, 1);
    if (oxidation != null) this.oxidation = clamp(Number(oxidation) || 0, 0, 1);
    this.lastProfile = weaponThermalColors(this.temp, this.oxidation);
    return this.lastProfile;
  }
  reset() {
    this.temp = 0;
    this.peakTemp = 0;
    this.oxidation = 0;
    this.cooling = false;
    this._holdTimer = 0;
    this.lastProfile = weaponThermalColors(0, 0);
  }
  step(dt, player = null) {
    const stepDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    if (this._holdTimer > 0) {
      this._holdTimer = Math.max(0, this._holdTimer - stepDt);
    } else if (this.temp > 0) {
      this.cooling = true;
      // Exponential Newton-style steel cooling (faster from white-hot, slower at dull red)
      const coolRate = 0.16 + this.temp * 0.24;
      this.temp = Math.max(0, this.temp - coolRate * stepDt);
      // Cooling from >= 0.45 heat forms lasting iridescent temper oxidation!
      if (this.peakTemp >= 0.45 && this.temp < 0.52) {
        const targetOx = clamp(this.peakTemp * 1.05, 0.45, 1);
        this.oxidation = Math.min(targetOx, this.oxidation + stepDt * 1.15);
      }
    } else {
      this.cooling = false;
      if (this.oxidation > 0) {
        // Oxidation patina lingers visibly on cooled steel for ~10s before gradually wearing off
        this.oxidation = Math.max(0, this.oxidation - stepDt * 0.08);
      }
      if (this.oxidation <= 0.01) this.peakTemp = 0;
    }

    // Sync unified weapon heat into player for V0281 Heat Haze & V0283 Dynamic Lights!
    if (player && this.temp > 0.05) {
      player.weaponHeat = Math.max(Number(player.weaponHeat) || 0, +this.temp.toFixed(3));
    }
    this.lastProfile = weaponThermalColors(this.temp, this.oxidation);
    return this.lastProfile;
  }

  drawOnWeapon(g, weaponId = "katana", timeSec = 0, isBloom = false) {
    const prof = this.lastProfile;
    if (prof.temp <= 0.08 && prof.oxideVisible <= 0.06) return false;
    this.drawCount++;

    g.save();
    const bounds = traceWeaponMetalPath(g, weaponId);

    // 1. Heating Blackbody Incandescence (Dark Red -> Bright Orange -> Yellow -> White-Hot!)
    if (prof.temp > 0.08) {
      const pulse = 0.9 + Math.sin(timeSec * 12) * 0.1;
      const grad = g.createLinearGradient(bounds.x0, bounds.cy - 8, bounds.x1, bounds.cy + 8);
      grad.addColorStop(0, prof.edgeHex);
      grad.addColorStop(0.55, prof.coreHex);
      grad.addColorStop(1, prof.temp > 0.82 ? "#ffffff" : prof.coreHex);

      if (isBloom) {
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = clamp(prof.glowAlpha * 0.4 * pulse, 0.08, 0.4);
        g.fillStyle = grad;
        g.fill();
        g.strokeStyle = prof.coreHex;
        g.lineWidth = 2 + prof.temp * 2;
        g.stroke();
      } else {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = clamp(prof.glowAlpha * 0.36 * pulse, 0.08, 0.36); // 只透一层热色，兵器本来的样子要认得出
        g.fillStyle = grad;
        g.fill();

        // Blazing incandescent hot edge & white-hot core spine
        g.strokeStyle = prof.temp > 0.82 ? "#ffffff" : prof.coreHex;
        g.lineWidth = prof.temp > 0.82 ? 2.4 : 1.6;
        g.globalAlpha = clamp(prof.glowAlpha * 0.98, 0.25, 1);
        g.stroke();
      }
    }

    // 2. Cooling Iridescent Temper Oxidation Patina (Straw Gold -> Bronze -> Violet -> Peacock Blue!)
    if (prof.oxideVisible > 0.06 && !isBloom) {
      const oxGrad = g.createLinearGradient(bounds.x0, bounds.cy - 6, bounds.x1, bounds.cy + 6);
      oxGrad.addColorStop(0.0, "rgba(234, 179, 8, 0.92)");   // 220°C Straw Gold
      oxGrad.addColorStop(0.32, "rgba(217, 119, 6, 0.92)");  // 260°C Temper Bronze
      oxGrad.addColorStop(0.64, "rgba(168, 85, 247, 0.95)"); // 285°C Oxidized Violet
      oxGrad.addColorStop(1.0, "rgba(56, 189, 248, 0.95)");  // 310°C Peacock Temper Blue

      g.globalCompositeOperation = "source-over";
      g.globalAlpha = clamp(prof.oxideVisible * 0.84, 0.1, 0.86);
      g.fillStyle = oxGrad;
      g.fill();

      // Subtle iridescent violet-blue metallic specular highlight edge
      g.strokeStyle = "#c084fc";
      g.lineWidth = 1.6;
      g.globalAlpha = clamp(prof.oxideVisible * 0.9, 0.15, 0.92);
      g.stroke();
    }

    g.restore();
    return true;
  }

  getDiagnostics() {
    return {
      temp: +this.temp.toFixed(3),
      peakTemp: +this.peakTemp.toFixed(3),
      oxidation: +this.oxidation.toFixed(3),
      cooling: this.cooling,
      drawCount: this.drawCount,
      profile: { ...this.lastProfile },
    };
  }
}

export class WeaponHeatTintMode {
  constructor(game) {
    this.game = game;
    this.engine = new WeaponHeatTintEngine();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_WEAPON_TINT__ = this;
  }
  drawOnWeapon(ctx, weaponId, timeSec, isBloom) {
    return this.engine.drawOnWeapon(ctx, weaponId, timeSec, isBloom);
  }
  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("start", () => this.engine.reset());
    g.events.on("title", () => this.engine.reset());
    g.events.on("hit", ev => {
      this.engine.addHeat(ev?.isCrit ? 0.24 : 0.15, { holdSec: 0.7 });
    });
    g.events.on("hammer:slam", ev => {
      const s = ev?.slam || {};
      if (s.armorShattered) this.engine.addHeat(0.85, { holdSec: 1.2 });
      else this.engine.addHeat(s.isHeavy ? 0.36 : 0.22, { holdSec: 0.85 });
    });
    g.events.on("chainsaw:tick", () => this.engine.addHeat(0.11, { holdSec: 0.5 }));
    g.events.on("chainsaw:wall_slide", () => this.engine.addHeat(0.16, { holdSec: 0.55 }));
    g.events.on("parry", () => this.engine.addHeat(0.24, { holdSec: 0.8 }));
    g.events.on("step", ({ realDt = 1 / 60 } = {}) => {
      this.engine.step(realDt, g.player);
    });
  }
  getDiagnostics() { return this.engine.getDiagnostics(); }
}
