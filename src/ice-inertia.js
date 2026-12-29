// V0102 冰面惯性：冰上起步慢、刹车滑、冲刺距离 +40%，滑行中出刀按当前滑速获得动量伤害加成与冰刀刻痕表现。
import { fxRandom } from "./rng.js";

export const GROUND_ACCEL_RATE = 16.0;
export const ICE_ACCEL_RATE = 3.6;          // 冰上起步明显更慢（~4.4x 慢于普通路面）
export const ICE_BRAKE_RATE = 1.85;         // 冰上松手刹车长距离惯性滑行
export const ICE_REVERSE_RATE = 2.65;       // 冰上急转/反向切刃漂移
export const ICE_DASH_DISTANCE_MULT = 1.40; // 冰面冲刺距离加四成 (+40%)
export const ICE_DASH_EXIT_KEEP = 540;      // 冰上冲刺结束衔接高滑速
export const ICE_MOMENTUM_MIN_SPEED = 115;
export const ICE_MOMENTUM_MAX_BONUS = 0.65;
export const ICE_SLIDE_CARRY_SEC = 0.38;    // 离冰短暂延续惯性出刀窗口

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function stepPlayerVelocity(vx, vy, tvx, tvy, dt, onIce) {
  const d = Math.max(0, Number(dt) || 0);
  if (!onIce) {
    const k = Math.min(1, d * GROUND_ACCEL_RATE);
    return { vx: vx + (tvx - vx) * k, vy: vy + (tvy - vy) * k };
  }
  const hasInput = Math.hypot(tvx, tvy) > 1;
  const dot = vx * tvx + vy * tvy;
  const rate = !hasInput ? ICE_BRAKE_RATE : (dot < -10 ? ICE_REVERSE_RATE : ICE_ACCEL_RATE);
  const k = Math.min(1, d * rate);
  return { vx: vx + (tvx - vx) * k, vy: vy + (tvy - vy) * k };
}

export function computeIceMomentumDamageMult(speed, onIce, slideCarry = 0) {
  if ((!onIce && slideCarry <= 0) || speed < ICE_MOMENTUM_MIN_SPEED) return 1.0;
  const bonus = clamp((speed - ICE_MOMENTUM_MIN_SPEED) / 520, 0, ICE_MOMENTUM_MAX_BONUS);
  return +(1 + bonus).toFixed(3);
}

export class IceInertiaMode {
  constructor(game) {
    this.game = game;
    this.tracks = [];
    this.forceOnIce = false;
    this.lastMomentumSlash = null;
    this.stats = { momentumSlashes: 0, iceDashes: 0, maxSlideSpeed: 0 };
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_ICE_INERTIA__ = this;
  }

  _reset() {
    this.tracks.length = 0;
    this.forceOnIce = false;
    this.lastMomentumSlash = null;
  }

  _isOnIce(p) {
    if (!p) return false;
    if (this.forceOnIce) return true;
    if (p.onIceSheet) return true;
    const map = this.game?.world?.map;
    if (map && map.id !== "city" && (map.surface === "ice" || /ice_lake|frozen_sea/i.test(map.id || ""))) {
      return true;
    }
    return false;
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("start", () => this._reset());
    g.events.on("title", () => this._reset());

    // 滑行中出刀叠加动量伤害（最高 +65%）
    g.events.on("before:slash", ({ player: p, attack }) => {
      if (!p || !attack) return;
      const onIce = this._isOnIce(p);
      const speed = Math.hypot(p.vx || 0, p.vy || 0);
      const mult = computeIceMomentumDamageMult(speed, onIce, p.iceSlideCarry || 0);
      if (mult > 1.01) {
        attack.damageMult *= mult;
        attack.iceMomentumMult = mult;
        attack.iceSlideSpeed = +speed.toFixed(1);
        const pct = Math.round((mult - 1) * 100);
        this.stats.momentumSlashes++;
        this.lastMomentumSlash = { mult, pct, speed: +speed.toFixed(1), time: +(g.time || 0).toFixed(3) };
        g.vfx?.spawnSparks?.(p.x, p.y, 10 + Math.min(10, Math.floor(pct / 6)), "#bae6fd", attack.aim, 0.85, 160, 380);
        if (pct >= 12) {
          g.vfx?.addRing?.(p.x, p.y, 68 + pct * 0.7, "#7dd3fc", 3.5, 0.22);
          g.vfx?.addText?.(p.x - 16, p.y - 58, `冰滑动量 +${pct}%`, "#7dd3fc", 17, -46, 0.65);
        }
        g.events.emit("ice:momentum_slash", { mult, pct, speed });
      }
    });

    g.events.on("step", ({ dt = 1 / 60, realDt = 1 / 60 } = {}) => {
      if (g.mode !== "playing" || !g.player) return;
      const p = g.player;
      p._nativeIcePhysics = true;
      const onIce = this._isOnIce(p);
      if (this.forceOnIce) p.onIceSheet = true;

      const speed = Math.hypot(p.vx || 0, p.vy || 0);
      if (onIce) {
        p.iceSlideCarry = ICE_SLIDE_CARRY_SEC;
        p.__iceSlideX = p.vx;
        p.__iceSlideY = p.vy;
        if (speed > this.stats.maxSlideSpeed) this.stats.maxSlideSpeed = +speed.toFixed(1);
        if (speed >= 85) {
          const ang = Math.atan2(p.vy, p.vx);
          const nx = -Math.sin(ang) * 5.5;
          const ny = Math.cos(ang) * 5.5;
          const last = this.tracks[this.tracks.length - 1];
          if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 10) {
            this.tracks.push({ x: p.x, y: p.y + 8, nx, ny, life: 1.15, maxLife: 1.15, fast: speed >= 260 });
            if (this.tracks.length > 44) this.tracks.shift();
          }
          if (fxRandom() < (speed >= 320 ? 0.45 : 0.18)) {
            g.vfx?.spawnSparks?.(p.x, p.y + 8, 1, "#e0f7ff", ang + Math.PI, 0.75, 40, 125);
          }
        }
      } else {
        p.iceSlideCarry = Math.max(0, (p.iceSlideCarry || 0) - realDt);
      }
      p.iceMomentumMult = computeIceMomentumDamageMult(speed, onIce, p.iceSlideCarry || 0);

      for (let i = this.tracks.length - 1; i >= 0; i--) {
        this.tracks[i].life -= dt;
        if (this.tracks[i].life <= 0) this.tracks.splice(i, 1);
      }
    });

    g.events.on("draw", ({ ctx, isBloom }) => {
      if (isBloom || !ctx || g.mode !== "playing" || !g.player) return;
      this._drawTracksAndGauge(ctx, g.player);
    });
  }

  _drawTracksAndGauge(ctx, p) {
    // 1. 冰面双刃滑痕（清晰暗蓝刻槽 + 浅冰高光，不发白遮挡）
    if (this.tracks.length >= 2) {
      ctx.save();
      ctx.lineCap = "round";
      for (let i = 1; i < this.tracks.length; i++) {
        const a = this.tracks[i - 1], b = this.tracks[i];
        if (Math.hypot(b.x - a.x, b.y - a.y) > 48) continue;
        const alpha = clamp(b.life / b.maxLife, 0, 1) * 0.62;
        for (const side of [-1, 1]) {
          const ax = a.x + a.nx * side, ay = a.y + a.ny * side;
          const bx = b.x + b.nx * side, by = b.y + b.ny * side;
          ctx.strokeStyle = `rgba(12, 74, 110, ${(alpha * 0.65).toFixed(2)})`;
          ctx.lineWidth = b.fast ? 3.2 : 2.2;
          ctx.beginPath(); ctx.moveTo(ax, ay + 1); ctx.lineTo(bx, by + 1); ctx.stroke();
          ctx.strokeStyle = `rgba(218, 246, 255, ${alpha.toFixed(2)})`;
          ctx.lineWidth = b.fast ? 1.7 : 1.1;
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 2. 高速冰滑蓄势箭头与动量倍率微标（位于脚后跟外侧，不遮挡角色轮廓）
    const speed = Math.hypot(p.vx || 0, p.vy || 0);
    const mult = p.iceMomentumMult || 1;
    if ((p.onIceSheet || (p.iceSlideCarry || 0) > 0) && mult > 1.08 && speed >= 150) {
      const ang = Math.atan2(p.vy, p.vx);
      const pct = Math.round((mult - 1) * 100);
      ctx.save();
      ctx.translate(p.x, p.y);
      // 滑行尾流双折线风切纹
      ctx.save();
      ctx.rotate(ang);
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(-26, -12); ctx.lineTo(-16, 0); ctx.lineTo(-26, 12);
      ctx.stroke();
      ctx.strokeStyle = "#7dd3fc";
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-26, -12); ctx.lineTo(-16, 0); ctx.lineTo(-26, 12);
      ctx.stroke();
      ctx.restore();

      this.game.prompts?.offer({ kind: "status", text: `滑刃 +${pct}%`, key: "ice-slide", x: p.x, y: p.y + 78, color: "#e0f7ff" });
      ctx.restore();
    }
  }

  getDiagnostics() {
    const p = this.game?.player;
    return {
      onIce: this._isOnIce(p),
      speed: p ? +Math.hypot(p.vx || 0, p.vy || 0).toFixed(1) : 0,
      momentumMult: p?.iceMomentumMult || 1,
      trackCount: this.tracks.length,
      lastMomentumSlash: this.lastMomentumSlash,
      stats: { ...this.stats },
    };
  }
}
