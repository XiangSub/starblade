// V0106 低姿滑行：冲刺末尾按住方向键自动衔接低姿膝滑，从敌方弹幕下方钻过不受伤，并可顺势滑刃出刀或切入冰面惯性。
import { fxRandom } from "./rng.js";

export const LOW_SLIDE_DURATION = 0.44;
export const LOW_SLIDE_ICE_DURATION = 0.58;
export const LOW_SLIDE_SPEED = 520;
export const LOW_SLIDE_ICE_SPEED = 600;
export const LOW_SLIDE_MIN_SPEED = 240;
export const LOW_SLIDE_ENERGY_PER_BULLET = 4;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function readMoveInput(keys) {
  if (!keys || typeof keys.has !== "function") return { ix: 0, iy: 0, held: false };
  const ix = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
  const iy = (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0);
  return { ix, iy, held: ix !== 0 || iy !== 0 };
}

export function startLowSlide(p, ix, iy, onIce = false) {
  if (!p) return false;
  const len = Math.hypot(ix, iy);
  const dirX = len > 0 ? ix / len : (p.dashDirX || Math.cos(p.aimAngle || 0));
  const dirY = len > 0 ? iy / len : (p.dashDirY || Math.sin(p.aimAngle || 0));
  const spd = onIce ? LOW_SLIDE_ICE_SPEED : LOW_SLIDE_SPEED;
  p.lowSliding = true;
  p.lowSlideTimer = onIce ? LOW_SLIDE_ICE_DURATION : LOW_SLIDE_DURATION;
  p.lowSlideMax = p.lowSlideTimer;
  p.lowSlideDirX = dirX;
  p.lowSlideDirY = dirY;
  p.lowSlideDuckedThisRun = 0;
  p.vx = dirX * spd;
  p.vy = dirY * spd;
  return true;
}

export function stepLowSlideVelocity(p, ix, iy, dt, onIce = false) {
  if (!p || !p.lowSliding) return false;
  const d = Math.max(0, Math.min(0.05, Number(dt) || 0));
  const held = ix !== 0 || iy !== 0;
  p.lowSlideTimer = Math.max(0, (p.lowSlideTimer || 0) - d);
  if (!held || p.lowSlideTimer <= 0) {
    p.lowSliding = false;
    p.lowSlideTimer = 0;
    return false;
  }
  const len = Math.hypot(ix, iy) || 1;
  const tx = ix / len, ty = iy / len;
  // 柔和转向，让低姿滑行可以沿着弧线钻过弹幕缝隙
  const steer = Math.min(1, d * (onIce ? 3.2 : 5.2));
  const nx = (p.lowSlideDirX || tx) + (tx - (p.lowSlideDirX || tx)) * steer;
  const ny = (p.lowSlideDirY || ty) + (ty - (p.lowSlideDirY || ty)) * steer;
  const nlen = Math.hypot(nx, ny) || 1;
  p.lowSlideDirX = nx / nlen;
  p.lowSlideDirY = ny / nlen;

  const curSpd = Math.hypot(p.vx || 0, p.vy || 0);
  const targetSpd = Math.max(LOW_SLIDE_MIN_SPEED, curSpd * Math.exp(-(onIce ? 0.72 : 1.35) * d));
  p.vx = p.lowSlideDirX * targetSpd;
  p.vy = p.lowSlideDirY * targetSpd;
  return true;
}

export class LowSlideMode {
  constructor(game) {
    this.game = game;
    this.trails = [];
    this.duckFlashes = [];
    this._calloutCd = 0;
    this.stats = { slidesStarted: 0, bulletsDucked: 0, maxDuckedSingleSlide: 0 };
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_LOW_SLIDE__ = this;
  }

  _reset() {
    this.trails.length = 0;
    this.duckFlashes.length = 0;
    this._calloutCd = 0;
  }

  onSlideStart(p) {
    const g = this.game;
    this.stats.slidesStarted++;
    const ang = Math.atan2(p.lowSlideDirY || 0, p.lowSlideDirX || 1);
    g?.audio?.playDash?.(false);
    g?.vfx?.spawnSparks?.(p.x, p.y + 8, 10, "#bae6fd", ang + Math.PI, 1.1, 80, 220);
    g?.vfx?.addRing?.(p.x, p.y + 6, 46, "#38f2ff", 3, 0.20);
    g?.events?.emit?.("slide:start", { player: p, onIce: !!p.onIceSheet });
  }

  onDuckBullet(b) {
    const g = this.game;
    const p = g?.player;
    if (!b || !p || b._lowSlideDucked) return false;
    b._lowSlideDucked = true;
    this.stats.bulletsDucked++;
    p.lowSlideDuckedThisRun = (p.lowSlideDuckedThisRun || 0) + 1;
    if (p.lowSlideDuckedThisRun > this.stats.maxDuckedSingleSlide) {
      this.stats.maxDuckedSingleSlide = p.lowSlideDuckedThisRun;
    }
    p.energy = Math.min(100, (p.energy || 0) + LOW_SLIDE_ENERGY_PER_BULLET * (p.energyGainMult || 1));
    this.duckFlashes.push({ x: b.x, y: b.y, life: 0.28, maxLife: 0.28 });
    g?.vfx?.spawnSparks?.(p.x, p.y - 10, 5, "#38f2ff", Math.atan2(b.vy || 0, b.vx || 1), 0.9, 90, 210);
    if (this._calloutCd <= 0) {
      this._calloutCd = 0.22;
      const n = p.lowSlideDuckedThisRun;
      g?.vfx?.addText?.(p.x, p.y - 46, n > 1 ? `低姿钻弹 ×${n}!` : "低姿钻弹!", "#38f2ff", 17, -42, 0.65);
      g?.audio?.playPickup?.(true);
    }
    g?.events?.emit?.("slide:duck_bullet", { bullet: b, player: p, count: p.lowSlideDuckedThisRun });
    return true;
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("start", () => this._reset());
    g.events.on("title", () => this._reset());

    // 挥刀时结束低姿滑行（保留当前高滑速，自动享受 V0102 滑行动量增伤！）
    g.events.on("before:slash", ({ player: p }) => {
      if (p?.lowSliding) {
        p.lowSliding = false;
        p.lowSlideTimer = 0;
      }
    });

    g.events.on("step", ({ dt = 1 / 60 } = {}) => {
      if (g.mode !== "playing" || !g.player) return;
      const p = g.player;
      if (this._calloutCd > 0) this._calloutCd = Math.max(0, this._calloutCd - dt);

      if (p.lowSliding) {
        if (p.onIceSheet) {
          p.__iceSlideX = p.vx;
          p.__iceSlideY = p.vy;
        }
        const last = this.trails[this.trails.length - 1];
        if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 8) {
          this.trails.push({
            x: p.x, y: p.y + 10,
            dx: p.lowSlideDirX || 1, dy: p.lowSlideDirY || 0,
            life: 0.42, maxLife: 0.42,
          });
          if (this.trails.length > 36) this.trails.shift();
        }
        if (p.onIceSheet && fxRandom() < 0.45) {
          const ang = Math.atan2(p.vy || 0, p.vx || 1);
          g.vfx?.spawnSparks?.(p.x, p.y + 10, 1, "#e0f7ff", ang + Math.PI, 0.7, 45, 130);
        }
      }

      for (let i = this.trails.length - 1; i >= 0; i--) {
        this.trails[i].life -= dt;
        if (this.trails[i].life <= 0) this.trails.splice(i, 1);
      }
      for (let i = this.duckFlashes.length - 1; i >= 0; i--) {
        this.duckFlashes[i].life -= dt;
        if (this.duckFlashes[i].life <= 0) this.duckFlashes.splice(i, 1);
      }
    });

    g.events.on("draw", ({ ctx, isBloom }) => {
      if (isBloom || !ctx || g.mode !== "playing" || !g.player) return;
      this._drawSlideVfx(ctx, g.player);
    });

    g.events.on("draw:overlay", ({ ctx }) => {
      if (!ctx || g.mode !== "playing" || !g.player?.lowSliding) return;
      this._offerSlideStatus(g.player);
    });
  }

  _drawSlideVfx(ctx, p) {
    // 1. 地面低姿膝滑宽擦痕（深蓝墨线边 + 清爽冰青高光，不发白）
    if (this.trails.length >= 2) {
      ctx.save();
      ctx.lineCap = "round";
      for (let i = 1; i < this.trails.length; i++) {
        const a = this.trails[i - 1], b = this.trails[i];
        if (Math.hypot(b.x - a.x, b.y - a.y) > 46) continue;
        const alpha = clamp(b.life / b.maxLife, 0, 1);
        ctx.strokeStyle = `rgba(8, 47, 73, ${(alpha * 0.45).toFixed(2)})`;
        ctx.lineWidth = 10;
        ctx.beginPath(); ctx.moveTo(a.x, a.y + 2); ctx.lineTo(b.x, b.y + 2); ctx.stroke();
        ctx.strokeStyle = `rgba(125, 211, 252, ${(alpha * 0.72).toFixed(2)})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.restore();
    }

    // 2. 低姿压顶破风弧线（示意头顶安全空隙，弹幕从弧线上方掠过！）
    if (p.lowSliding) {
      const ang = Math.atan2(p.lowSlideDirY || 0, p.lowSlideDirX || 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      // 头顶破风流线双弧
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(-24, -15); ctx.quadraticCurveTo(4, -22, 24, -10);
      ctx.stroke();
      ctx.strokeStyle = "#38f2ff";
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-24, -15); ctx.quadraticCurveTo(4, -22, 24, -10);
      ctx.stroke();
      ctx.restore();
    }

    // 3. 钻过弹幕瞬间的头顶掠过星闪环
    for (const f of this.duckFlashes) {
      const a = clamp(f.life / f.maxLife, 0, 1);
      const rad = 10 + (1 - a) * 20;
      ctx.save();
      ctx.strokeStyle = `rgba(56, 242, 255, ${(a * 0.85).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(f.x, f.y, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  // 真的从弹幕底下钻过去了才报数，平常滑一下不出字
  _offerSlideStatus(p) {
    if (!p.lowSlideDuckedThisRun) return;
    const ratio = clamp((p.lowSlideTimer || 0) / Math.max(0.1, p.lowSlideMax || LOW_SLIDE_DURATION), 0, 1);
    const text = `低姿滑行 · 钻弹 ×${p.lowSlideDuckedThisRun}`;
    this.game.prompts?.offer({ kind: "status", text, key: "low-slide", x: p.x, y: p.y + 78, color: "#e0f7ff", ratio });
  }

  getDiagnostics() {
    const p = this.game?.player;
    return {
      lowSliding: !!p?.lowSliding,
      timer: +(p?.lowSlideTimer || 0).toFixed(3),
      duckedThisRun: p?.lowSlideDuckedThisRun || 0,
      stats: { ...this.stats },
    };
  }
}
