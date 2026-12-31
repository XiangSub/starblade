// V0108 屏息：站定 1.0 秒进入屏息态，下一击零前摇瞬发（增幅并瞬满蓄力/居合），但屏息期间体温下降严格加倍（×2）。
import { fxRandom } from "./rng.js";
import { isColdPlace } from "./world/pacing.js";

const BREATH_HINT_TIME = 2.5, HINT_DROP = 78;
export const BREATH_HOLD_STILL_SEC = 1.0;
export const BREATH_HOLD_MOVE_EPS = 20;
export const BREATH_HOLD_TEMP_DRAIN_MULT = 2.0;
export const BREATH_HOLD_BASE_CHILL_RATE = 4.5; // 非寒区屏息时的静滞失温速率
export const BREATH_HOLD_DAMAGE_MULT = 1.30;
export const BREATH_HOLD_RANGE_MULT = 1.18;
export const BREATH_HOLD_CD_MULT = 0.45;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function createBreathHoldState() {
  return {
    stillTimer: 0,
    holding: false,
    holdDuration: 0,
    tempDrainMult: 1.0,
    entries: 0,
    strikes: 0,
  };
}

export function stepBreathHold(st, dt, { isMoving = false, isBusy = false } = {}) {
  if (!st) return { entered: false, exited: false };
  const d = Math.max(0, Math.min(0.1, Number(dt) || 0));
  if (isMoving || isBusy) {
    const wasHolding = st.holding;
    st.stillTimer = 0;
    st.holding = false;
    st.holdDuration = 0;
    st.tempDrainMult = 1.0;
    return { entered: false, exited: wasHolding };
  }

  st.stillTimer = Math.min(BREATH_HOLD_STILL_SEC, st.stillTimer + d);
  if (!st.holding && st.stillTimer >= BREATH_HOLD_STILL_SEC - 1e-6) {
    st.stillTimer = BREATH_HOLD_STILL_SEC;
    st.holding = true;
    st.holdDuration = 0;
    st.tempDrainMult = BREATH_HOLD_TEMP_DRAIN_MULT;
    st.entries++;
    return { entered: true, exited: false };
  }
  if (st.holding) {
    st.holdDuration += d;
    st.tempDrainMult = BREATH_HOLD_TEMP_DRAIN_MULT;
  }
  return { entered: false, exited: false };
}

export function consumeBreathHoldStrike(st) {
  if (!st || !st.holding) return { consumed: false };
  const dur = st.holdDuration;
  st.holding = false;
  st.stillTimer = 0;
  st.holdDuration = 0;
  st.tempDrainMult = 1.0;
  st.strikes++;
  return {
    consumed: true,
    zeroWindup: true,
    holdDuration: +dur.toFixed(3),
    damageMult: BREATH_HOLD_DAMAGE_MULT,
    rangeMult: BREATH_HOLD_RANGE_MULT,
    cdMult: BREATH_HOLD_CD_MULT,
  };
}

export class BreathHoldMode {
  constructor(game) {
    this.game = game;
    this.state = createBreathHoldState();
    this.wisps = [];
    this.lastStrike = null;
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_BREATH_HOLD__ = this;
  }

  _reset() {
    this.state = createBreathHoldState();
    this.wisps.length = 0;
    this.lastStrike = null;
    const p = this.game?.player;
    if (p) {
      p.breathHolding = false;
      p.breathTempDrainMult = 1.0;
    }
  }

  _hasMoveKeys() {
    const k = this.game?.keys;
    if (!k) return false;
    return k.has("KeyW") || k.has("KeyA") || k.has("KeyS") || k.has("KeyD")
      || k.has("ArrowUp") || k.has("ArrowDown") || k.has("ArrowLeft") || k.has("ArrowRight");
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("start", () => this._reset());
    g.events.on("title", () => this._reset());

    // 受伤打断屏息
    g.events.on("hurt", () => {
      if (this.state.holding || this.state.stillTimer > 0) {
        stepBreathHold(this.state, 0, { isBusy: true });
        if (g.player) { g.player.breathHolding = false; g.player.breathTempDrainMult = 1.0; }
      }
    });

    // 下一击零前摇瞬发！
    g.events.on("before:slash", ({ player: p, attack }) => {
      if (!p || !attack || !this.state.holding) return;
      const res = consumeBreathHoldStrike(this.state);
      if (!res.consumed) return;

      p.breathHolding = false;
      p.breathTempDrainMult = 1.0;
      p.slashSwingTimer = 0.04; // 零前摇瞬切挥刃！
      p.slashCd = Math.max(0.05, (p.slashCd || 0.16) * res.cdMult);

      attack.zeroWindup = true;
      attack.windupSec = 0;
      attack.breathHold = true;
      attack.forceCrit = true;
      attack.damageMult *= res.damageMult;
      attack.rangeMult *= res.rangeMult;

      const aim = attack.aim ?? p.aimAngle ?? 0;
      this.lastStrike = { ...res, time: +(g.time || 0).toFixed(3), aim: +aim.toFixed(3) };

      g.audio?.playParry?.({ perfect: true });
      g.vfx?.addRing?.(p.x, p.y, 88, "#e0f7ff", 4.5, 0.22);
      g.vfx?.addBeam?.(p.x, p.y, p.x + Math.cos(aim) * 145, p.y + Math.sin(aim) * 145, "#e0f7ff", 14, 0.16);
      g.vfx?.spawnSparks?.(p.x, p.y, 16, "#bae6fd", aim, 0.55, 210, 440);
      g.vfx?.addText?.(p.x - 18, p.y - 72, "屏息瞬斩 · 零前摇!", "#e0f7ff", 20, -48, 0.85);
      g.events?.emit?.("breath:strike", { player: p, attack, result: res });
    });

    g.events.on("step", ({ dt = 1 / 60, realDt = 1 / 60 } = {}) => {
      if (g.mode !== "playing" || !g.player) return;
      const p = g.player;
      const spd = Math.hypot(p.vx || 0, p.vy || 0);
      const isMoving = this._hasMoveKeys() || spd > BREATH_HOLD_MOVE_EPS;
      const isBusy = !!(!isColdPlace(g) || p.frozen || p.dashTimer > 0 || p.lowSliding || (p.plungeZ || 0) > 0 || g.world?.hop || p.slashSwingTimer > 0.05);

      const ev = stepBreathHold(this.state, realDt, { isMoving, isBusy });
      p.breathHolding = this.state.holding;
      p.breathTempDrainMult = this.state.tempDrainMult;

      if (ev.entered) {
        g.audio?.playPickup?.(true);
        g.vfx?.addRing?.(p.x, p.y, 64, "#bae6fd", 3.5, 0.28);
        g.vfx?.addText?.(p.x, p.y - 50, "屏息 · 零前摇就绪", "#e0f7ff", 16, -34, 0.72);
        g.events?.emit?.("breath:enter", { player: p });
      } else if (ev.exited) {
        g.events?.emit?.("breath:exit", { player: p });
      }

      // 屏息态飘出细微白气雾丝（绝不遮脸发白）
      if (this.state.holding && fxRandom() < 0.24) {
        const face = Math.cos(p.aimAngle || 0) >= 0 ? 1 : -1;
        this.wisps.push({
          x: p.x + face * 8 + (fxRandom() - 0.5) * 4,
          y: p.y - 24,
          vx: face * (14 + fxRandom() * 14),
          vy: -(16 + fxRandom() * 18),
          r: 2.6 + fxRandom() * 2.4,
          life: 0.65, maxLife: 0.65,
        });
        if (this.wisps.length > 24) this.wisps.shift();
      }

      for (let i = this.wisps.length - 1; i >= 0; i--) {
        const w = this.wisps[i];
        w.x += w.vx * dt; w.y += w.vy * dt;
        w.r += 3.2 * dt;
        w.life -= dt;
        if (w.life <= 0) this.wisps.splice(i, 1);
      }
    });

    g.events.on("draw", ({ ctx, isBloom }) => {
      if (isBloom || !ctx || g.mode !== "playing" || !g.player) return;
      this._drawFocusVisuals(ctx, g.player);
    });

    g.events.on("draw:overlay", ({ ctx }) => {
      if (!ctx || g.mode !== "playing" || !g.player) return;
      if (this.state.holding) this._offerBreathHint(g.player);
    });
  }

  _drawFocusVisuals(ctx, p) {
    const st = this.state;
    const t = Number(this.game?.time) || 0;

    // 1. 站定蓄息缩圈 (0.2s -> 1.0s)
    if (!st.holding && st.stillTimer >= 0.2) {
      const prog = clamp(st.stillTimer / BREATH_HOLD_STILL_SEC, 0, 1);
      const rad = 36 - prog * 15;
      ctx.save();
      ctx.translate(p.x, p.y + 4);
      ctx.strokeStyle = `rgba(186, 236, 255, ${(0.3 + prog * 0.5).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, rad, -Math.PI * 0.5, -Math.PI * 0.5 + prog * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 屏息就绪态：脚下凝霜静心圆环 + 刀柄瞬斩星芒（墨线包边，清晰克制）
    if (st.holding) {
      const pulse = Math.sin(t * 7) * 1.5;
      ctx.save();
      ctx.translate(p.x, p.y + 4);
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.ellipse(0, 0, 26 + pulse, 15 + pulse * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = "#e0f7ff";
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(0, 0, 26 + pulse, 15 + pulse * 0.5, 0, 0, Math.PI * 2); ctx.stroke();

      // 准星方向刀锋微光四芒星
      const aim = p.aimAngle || 0;
      const gx = Math.cos(aim) * 24, gy = Math.sin(aim) * 20 - 12;
      ctx.fillStyle = "#e0f7ff";
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 9); ctx.lineTo(gx + 3, gy - 3); ctx.lineTo(gx + 11, gy);
      ctx.lineTo(gx + 3, gy + 3); ctx.lineTo(gx, gy + 9); ctx.lineTo(gx - 3, gy + 3);
      ctx.lineTo(gx - 11, gy); ctx.lineTo(gx - 3, gy - 3);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 3. 轻柔冷白哈气雾丝
    if (this.wisps.length) {
      ctx.save();
      for (const w of this.wisps) {
        const a = clamp(w.life / w.maxLife, 0, 1) * 0.48;
        ctx.fillStyle = `rgba(224, 248, 255, ${a.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  // 刚屏住的几秒说明一下，之后只留脚下的光环；体温条上本来就写着 ×2
  _offerBreathHint(p) {
    if (this.state.holdDuration > BREATH_HINT_TIME) return;
    this.game.prompts?.offer({ kind: "status", text: p.tempDrains === false ? "屏息 · 零前摇" : "屏息 · 零前摇（体温 ×2）", x: p.x, y: p.y + HINT_DROP, color: "#e0f7ff" });
  }

  getDiagnostics() {
    return {
      ...this.state,
      holdDuration: +this.state.holdDuration.toFixed(3),
      stillTimer: +this.state.stillTimer.toFixed(3),
      lastStrike: this.lastStrike,
    };
  }
}
