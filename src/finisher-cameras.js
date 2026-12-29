// V0288 处决镜头：24 种处决（6 类兵器 × 4 种战局构图）各配一段不超过 1 秒（0.58s~0.94s）的电影级镜头构图、缩放曲线、宽银幕黑边与速度线。

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

const WEAPON_FAMILIES = [
  { id: "katana",     cn: "太刀",   color: "#38f2ff", accent: "#e0f9ff" },
  { id: "hammer",     cn: "战锤",   color: "#ffd166", accent: "#ff6b35" },
  { id: "chainsaw",   cn: "链锯",   color: "#ff5a36", accent: "#ffd166" },
  { id: "blade",      cn: "星刃",   color: "#c084fc", accent: "#38f2ff" },
  { id: "greatsword", cn: "巨剑",   color: "#f43f5e", accent: "#ffd166" },
  { id: "spear",      cn: "星枪",   color: "#7dd3fc", accent: "#f5c451" },
];

const SCENE_SPECS = [
  // 4 distinct cinematic archetypes per weapon = 24 unique compositions, ALL strictly <= 0.94s (< 1.0s)!
  {
    key: "elite",
    names: ["居合·一闪切镜", "天砧·碎岳落镜", "链齿·横锯推镜", "星刃·双弧定格", "重渊·断浪斜镜", "长虹·破甲直镜"],
    framing: "thirds_left",
    durBase: 0.68, zoomPeak: 1.32, leadX: -62, leadY: -14, tiltDeg: -2.4, barH: 46, speedLines: true, slashBand: false,
  },
  {
    key: "boss",
    names: ["明镜·斩神长镜", "地心·崩穹震镜", "暴锯·裂心狂镜", "苍穹·绝影双镜", "巨渊·弑君俯镜", "星陨·贯日绝镜"],
    framing: "center_punch",
    durBase: 0.88, zoomPeak: 1.46, leadX: 0, leadY: -18, tiltDeg: 3.2, barH: 58, speedLines: true, slashBand: true,
  },
  {
    key: "backstab",
    names: ["残月·背斩暗镜", "回旋·背砸压镜", "死角·穿脊切镜", "幻影·瞬背闪镜", "逆刃·斩首侧镜", "暗枪·透心疾镜"],
    framing: "whip_right",
    durBase: 0.62, zoomPeak: 1.28, leadX: 68, leadY: 10, tiltDeg: -3.8, barH: 42, speedLines: false, slashBand: true,
  },
  {
    key: "crisis",
    names: ["血樱·绝境反镜", "熔魂·死斗重镜", "狂血·过载锯镜", "星爆·逆命闪镜", "焚天·孤注断镜", "极光·破晓终镜"],
    framing: "diagonal_low",
    durBase: 0.78, zoomPeak: 1.40, leadX: -36, leadY: 22, tiltDeg: 4.2, barH: 52, speedLines: true, slashBand: true,
  },
];

export const FINISHER_COMPOSITIONS = Object.freeze(
  WEAPON_FAMILIES.flatMap((wf, wi) =>
    SCENE_SPECS.map((sc, si) => {
      const idx = wi * 4 + si + 1;
      const durationSec = +Math.min(0.94, sc.durBase + wi * 0.012).toFixed(3);
      return Object.freeze({
        index: idx,
        id: `fin_${String(idx).padStart(2, "0")}_${wf.id}_${sc.key}`,
        weapon: wf.id,
        weaponCn: wf.cn,
        archetype: sc.key,
        name: sc.names[wi],
        framing: sc.framing,
        durationSec,
        zoomPeak: +(sc.zoomPeak + (wi % 3) * 0.03).toFixed(2),
        leadX: sc.leadX + (wi % 2 === 0 ? -8 : 8),
        leadY: sc.leadY,
        tiltDeg: +(sc.tiltDeg * (wi % 2 === 0 ? 1 : -1)).toFixed(2),
        barH: sc.barH,
        speedLines: sc.speedLines,
        slashBand: sc.slashBand,
        color: wf.color,
        accent: wf.accent,
      });
    })
  )
);

export const FINISHER_BY_ID = Object.freeze(Object.fromEntries(FINISHER_COMPOSITIONS.map(c => [c.id, c])));

function normalizeWeaponFamily(weaponId) {
  const w = String(weaponId || "katana").toLowerCase();
  if (w === "katana" || w === "hammer" || w === "chainsaw" || w === "blade" || w === "greatsword" || w === "spear") return w;
  if (w === "scythe" || w === "anchor") return "greatsword";
  if (w === "lance" || w === "bow") return "spear";
  if (w === "daggers" || w === "twin" || w === "chakram") return "blade";
  if (w === "gauntlets") return "hammer";
  return "katana";
}

export function selectFinisherComposition({ weaponId = "katana", enemy = null, player = null, angle = 0 } = {}) {
  const wf = normalizeWeaponFamily(weaponId);
  let archetype = "elite";
  if (enemy?.isBoss || enemy?.isLord) {
    archetype = "boss";
  } else if (player && player.hp > 0 && player.maxHp > 0 && (player.hp / player.maxHp) <= 0.38) {
    archetype = "crisis";
  } else if (enemy && Number.isFinite(enemy.aimAngle)) {
    const diff = Math.abs(Math.atan2(Math.sin(angle - enemy.aimAngle), Math.cos(angle - enemy.aimAngle)));
    if (diff < 0.85) archetype = "backstab";
  }
  return FINISHER_COMPOSITIONS.find(c => c.weapon === wf && c.archetype === archetype) || FINISHER_COMPOSITIONS[0];
}

// Pure sub-second kinetic camera interpolation curve (fast punch-in, crisp hold, smooth snap-out)
export function evaluateFinisherCut(comp, elapsedSec) {
  if (!comp) return null;
  const dur = Math.min(0.98, Math.max(0.4, comp.durationSec));
  const u = clamp(elapsedSec / dur, 0, 1);
  // Punch-in over first 22%, hold drama 22%..72%, snap smoothly back to 1.0 over final 28%
  let weight;
  if (u < 0.22) {
    const k = u / 0.22;
    weight = 1 - Math.pow(1 - k, 3);
  } else if (u < 0.72) {
    weight = 1.0;
  } else {
    const k = (u - 0.72) / 0.28;
    weight = 1 - k * k;
  }
  return {
    u: +u.toFixed(4),
    weight: +weight.toFixed(4),
    zoom: +(1 + (comp.zoomPeak - 1) * weight).toFixed(4),
    barH: +(comp.barH * weight).toFixed(1),
    offsetX: +(comp.leadX * weight).toFixed(1),
    offsetY: +(comp.leadY * weight).toFixed(1),
    tiltDeg: +(comp.tiltDeg * weight).toFixed(2),
    done: elapsedSec >= dur,
  };
}

export class FinisherCamerasMode {
  constructor(game) {
    this.game = game;
    this.active = null;
    this.canvas = null;
    this.ctx = null;
    this.baseCamScale = 1;
    this.playCount = 0;
    this.playedIds = new Set();
    this.history = [];
    this._mountOverlay();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_FINISHER_CAM__ = this;
  }
  _mountOverlay() {
    if (typeof document === "undefined") return;
    let cv = document.getElementById("finisher-cam-overlay");
    if (!cv) {
      cv = document.createElement("canvas");
      cv.id = "finisher-cam-overlay";
      cv.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:42;display:none;";
      document.body.appendChild(cv);
    }
    this.canvas = cv;
    this.ctx = cv.getContext("2d");
  }
  trigger(compOrId, { x = 640, y = 360, angle = 0 } = {}) {
    const comp = typeof compOrId === "string"
      ? (FINISHER_BY_ID[compOrId] || FINISHER_COMPOSITIONS[0])
      : (compOrId || FINISHER_COMPOSITIONS[0]);
    if (!this.active) {
      this.baseCamScale = Number(this.game?.camScale) || 1;
    }
    this.active = {
      comp,
      elapsed: 0,
      focusX: Number(x) || (this.game?.player?.x || 640),
      focusY: Number(y) || (this.game?.player?.y || 360),
      angle: Number(angle) || 0,
    };
    this.playCount++;
    this.playedIds.add(comp.id);
    this.history.push({ id: comp.id, name: comp.name, durationSec: comp.durationSec, at: this.game?.time || 0 });
    if (this.history.length > 40) this.history.shift();
    if (this.canvas) this.canvas.style.display = "block";
    this._renderOverlay();
    this.game?.events?.emit?.("finisher:camera_start", { comp });
    return comp;
  }
  stop() {
    if (this.active && this.game) {
      this.game.camScale = this.baseCamScale || 1;
    }
    this.active = null;
    if (this.canvas) {
      this.canvas.style.display = "none";
      if (this.ctx) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
  _step(realDt) {
    if (!this.active) return;
    const g = this.game;
    this.active.elapsed += Math.max(0.001, Math.min(0.05, Number(realDt) || (1 / 60)));
    const ev = evaluateFinisherCut(this.active.comp, this.active.elapsed);
    if (!ev || ev.done) {
      this.stop();
      return;
    }
    // Apply smooth kinetic zoom & rule-of-thirds framing focus during the < 1s cut!
    if (g) {
      g.camScale = (this.baseCamScale || 1) * ev.zoom;
      g.camX = this.active.focusX + ev.offsetX;
      g.camY = this.active.focusY + ev.offsetY;
    }
    this._renderOverlay(ev);
  }
  _renderOverlay(evOverride = null) {
    if (!this.active || !this.canvas || !this.ctx) return;
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    const { comp, elapsed, angle } = this.active;
    const ev = evOverride || evaluateFinisherCut(comp, elapsed);
    if (!ev || ev.weight <= 0.02) return;

    ctx.save();
    // 1. Dramatic radial anime speed lines around outer perimeter (keeps center 100% clear!)
    if (comp.speedLines) {
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      const count = 28;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + elapsed * 1.4;
        const rIn = Math.min(w, h) * (0.37 + (i % 3) * 0.05);
        const rOut = Math.max(w, h) * 0.78;
        ctx.strokeStyle = i % 3 === 0 ? comp.color : "rgba(255,255,255,0.55)";
        ctx.globalAlpha = ev.weight * (i % 3 === 0 ? 0.34 : 0.16);
        ctx.lineWidth = i % 2 === 0 ? 2.4 : 1.2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
        ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Diagonal kinetic slash-frame accent band for Boss / Backstab / Crisis cuts
    if (comp.slashBand) {
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.rotate(angle * 0.25 + (comp.tiltDeg * Math.PI) / 180);
      const grad = ctx.createLinearGradient(-w * 0.6, 0, w * 0.6, 0);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(0.5, comp.color);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.globalAlpha = ev.weight * 0.22;
      ctx.fillStyle = grad;
      ctx.fillRect(-w * 0.65, -24, w * 1.3, 48);
      ctx.restore();
    }

    // 3. Cinema 2.39:1 Letterbox Bars (top & bottom) with subtle neon accent hairline
    const barH = Math.round(ev.barH);
    ctx.globalAlpha = 0.94 * ev.weight;
    ctx.fillStyle = "#04060c";
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
    ctx.fillStyle = comp.color;
    ctx.globalAlpha = 0.78 * ev.weight;
    ctx.fillRect(0, barH - 2, w, 2);
    ctx.fillRect(0, h - barH, w, 2);

    // 4. Rule-of-thirds tactical viewfinder corner brackets framing the execution
    const bx0 = Math.round(w * 0.14), by0 = barH + 22;
    const bx1 = Math.round(w * 0.86), by1 = h - barH - 22;
    const cLen = 22;
    ctx.strokeStyle = comp.color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.72 * ev.weight;
    ctx.beginPath();
    ctx.moveTo(bx0, by0 + cLen); ctx.lineTo(bx0, by0); ctx.lineTo(bx0 + cLen, by0);
    ctx.moveTo(bx1 - cLen, by0); ctx.lineTo(bx1, by0); ctx.lineTo(bx1, by0 + cLen);
    ctx.moveTo(bx0, by1 - cLen); ctx.lineTo(bx0, by1); ctx.lineTo(bx0 + cLen, by1);
    ctx.moveTo(bx1 - cLen, by1); ctx.lineTo(bx1, by1); ctx.lineTo(bx1, by1 - cLen);
    ctx.stroke();

    // 5. 简洁中文终结镜头落款（隐藏开发期英文调试编号）
    if (barH >= 24) {
      ctx.globalAlpha = ev.weight;
      ctx.font = '800 12px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillStyle = comp.color;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`破防终结 · ${comp.weaponCn}`, 26, h - barH * 0.5);

      ctx.font = '900 17px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillStyle = "#fff8eb";
      ctx.textAlign = "right";
      ctx.fillText(`${comp.weaponCn}处决 · ${comp.name}`, w - 26, h - barH * 0.5);
    }
    ctx.restore();
  }
  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("finisher:execute", ev => {
      const comp = selectFinisherComposition({
        weaponId: ev?.weapon?.id || g.weapon?.id,
        enemy: ev?.enemy,
        player: ev?.player || g.player,
        angle: ev?.angle || 0,
      });
      const fx = ev?.enemy ? (ev.enemy.x * 0.65 + (ev.player?.x || ev.enemy.x) * 0.35) : (g.player?.x || 640);
      const fy = ev?.enemy ? (ev.enemy.y * 0.65 + (ev.player?.y || ev.enemy.y) * 0.35) : (g.player?.y || 360);
      this.trigger(comp, { x: fx, y: fy, angle: ev?.angle || 0 });
    });
    g.events.on("step", ({ realDt = 1 / 60 } = {}) => this._step(realDt));
    g.events.on("title", () => this.stop());
    g.events.on("start", () => this.stop());
  }
  getDiagnostics() {
    return {
      totalCompositions: FINISHER_COMPOSITIONS.length,
      activeId: this.active?.comp?.id || null,
      activeName: this.active?.comp?.name || null,
      elapsed: this.active ? +this.active.elapsed.toFixed(3) : 0,
      playCount: this.playCount,
      uniquePlayed: this.playedIds.size,
      maxDurationSec: Math.max(...FINISHER_COMPOSITIONS.map(c => c.durationSec)),
    };
  }
}
