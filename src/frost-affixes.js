// V0129 寒系精英词缀系统：零度光环（持续吸走周围体温并定期发寒环）、冰刺护甲（受轻击弹出可弹反冰刺，重击/处决击碎）、雪盲（释放暴雪视野收束，击中施法者立即破除）
import { fxRandom } from "./rng.js";

export const FROST_AFFIX_IDS = ["zero_aura", "ice_thorn", "snowblind"];
export const ZERO_AURA_RADIUS = 175;
export const ZERO_AURA_COLD_DPS = 26;
export const ZERO_AURA_PULSE_SEC = 2.6;
export const ZERO_AURA_PULSE_BURST = 10;

export const ICE_THORN_SHARDS = 3;
export const ICE_THORN_SPEED = 450;
export const ICE_THORN_DAMAGE = 10;
export const ICE_THORN_ICD = 0.35;
export const ICE_THORN_REGEN_SEC = 4.5;

export const SNOWBLIND_RADIUS = 460;
export const SNOWBLIND_DURATION = 3.2;
export const SNOWBLIND_PULSE_SEC = 3.8;
export const SNOWBLIND_CLEAR_RADIUS = 225;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export class FrostAffixesSystem {
  constructor(game) {
    this.game = game;
    this.snowblindTimer = 0;
    this.snowblindIntensity = 0;
    this.snowblindSource = null;
    this.playerInZeroAura = false;
    this.snowStreaks = [];
    this.stats = {
      zeroAuraTicks: 0,
      zeroAuraPulses: 0,
      thornVolleys: 0,
      thornsFired: 0,
      thornArmorBroken: 0,
      snowblindPulses: 0,
      snowblindDispersed: 0,
    };
    for (let i = 0; i < 42; i++) {
      this.snowStreaks.push({
        ang: (i / 42) * Math.PI * 2 + fxRandom() * 0.2,
        dist: 205 + fxRandom() * 480,
        len: 26 + fxRandom() * 38,
        speed: 190 + fxRandom() * 210,
        phase: fxRandom() * Math.PI * 2,
      });
    }
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_FROST_AFFIXES__ = this;
  }

  _reset() {
    this.snowblindTimer = 0;
    this.snowblindIntensity = 0;
    this.snowblindSource = null;
    this.playerInZeroAura = false;
  }

  triggerSnowblind(e) {
    const g = this.game;
    if (!g || !e) return false;
    this.snowblindTimer = SNOWBLIND_DURATION;
    this.snowblindSource = e;
    this.stats.snowblindPulses++;
    g.audio?.playWarning?.();
    g.vfx?.addRing?.(e.x, e.y, 190, "#bae6fd", 4.5, 0.36);
    g.vfx?.addText?.(e.x, e.y - (e.r || 22) - 46, "雪盲暴雪 · 视野骤缩!", "#e0f2fe", 18, -44, 0.95);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("starblade:snowblind", { detail: { active: true, duration: SNOWBLIND_DURATION, intensity: 1 } }));
    }
    g.events?.emit?.("frost:snowblind_trigger", { enemy: e, duration: SNOWBLIND_DURATION });
    return true;
  }

  clearSnowblind(e = null) {
    if (this.snowblindTimer <= 0 && this.snowblindIntensity <= 0.05) return false;
    const g = this.game;
    this.snowblindTimer = 0;
    this.snowblindIntensity = 0;
    this.snowblindSource = null;
    this.stats.snowblindDispersed++;
    if (e && g) {
      g.vfx?.addRing?.(e.x, e.y, 130, "#ffd166", 4, 0.28);
      g.vfx?.addText?.(e.x, e.y - (e.r || 22) - 44, "破除雪盲!", "#ffd166", 18, -46, 0.85);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("starblade:snowblind", { detail: { active: false, duration: 0, intensity: 0 } }));
    }
    g?.events?.emit?.("frost:snowblind_cleared", { enemy: e });
    return true;
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("start", () => this._reset());
    g.events.on("title", () => this._reset());

    // 冰刺护甲受击反击（轻击弹射 3 枚可弹反寒冰刺；重击/处决/下劈直接击碎护甲！）& 击中雪盲施法者破除雪盲
    g.events.on("hit", ev => {
      const e = ev?.enemy;
      const p = g.player;
      if (!e || !e.elite || !e.affix || !p) return;

      if (e.affix.id === "snowblind" && this.snowblindTimer > 0) {
        this.clearSnowblind(e);
      }

      if (e.affix.id === "ice_thorn" && e.hp > 0 && !(e.iceThornBrokenTimer > 0) && (e.freezeStage || 0) < 3) {
        const isHeavyBreak = !!(ev.cause?.isHeavy || ev.cause?.finisher || ev.cause?.icePlunge || ev.cause?.shatter || ev.isCrit && (ev.damage || 0) >= 75);
        if (isHeavyBreak) {
          e.iceThornBrokenTimer = ICE_THORN_REGEN_SEC;
          this.stats.thornArmorBroken++;
          g.audio?.playShieldBreak?.();
          g.vfx?.addRing?.(e.x, e.y, 98, "#ffd166", 5, 0.30);
          g.vfx?.spawnSparks?.(e.x, e.y, 16, "#bae6fd", null, Math.PI * 2, 120, 290);
          g.vfx?.addText?.(e.x, e.y - (e.r || 22) - 44, "冰刺护甲击碎!", "#ffd166", 17, -44, 0.85);
          g.events.emit("frost:ice_thorn_broken", { enemy: e });
          return;
        }
        if ((ev.damage || 0) > 0 && (g.time || 0) >= (e._thornIcdUntil || 0)) {
          e._thornIcdUntil = (g.time || 0) + ICE_THORN_ICD;
          const baseAng = Math.atan2(p.y - e.y, p.x - e.x);
          const offsets = [-0.34, 0, 0.34];
          const fired = [];
          for (const off of offsets) {
            const ang = baseAng + off;
            g.spawnBullet?.(
              e.x + Math.cos(ang) * ((e.r || 22) + 8),
              e.y + Math.sin(ang) * ((e.r || 22) + 8),
              ang,
              ICE_THORN_SPEED,
              ICE_THORN_DAMAGE,
              "#7dd3fc",
              7,
              false,
              true, // 可完美弹反！
            );
            const b = g.bullets?.[g.bullets.length - 1];
            if (b) { b.isIceThorn = true; fired.push(b); }
          }
          this.stats.thornVolleys++;
          this.stats.thornsFired += fired.length;
          g.audio?.playEnemyShoot?.();
          g.vfx?.addRing?.(e.x, e.y, 68, "#7dd3fc", 3.5, 0.22);
          g.vfx?.addText?.(e.x, e.y - (e.r || 22) - 40, "冰刺护甲反击!", "#7dd3fc", 15, -40, 0.72);
          g.events.emit("frost:ice_thorn_counter", { enemy: e, bullets: fired });
        }
      }
    });

    g.events.on("kill", ({ enemy: e } = {}) => {
      if (e && e.elite && e.affix?.id === "snowblind" && this.snowblindTimer > 0) {
        this.clearSnowblind(e);
      }
    });

    g.events.on("step", ({ dt = 1 / 60 } = {}) => {
      if (g.mode !== "playing") return;
      const p = g.player;
      this.playerInZeroAura = false;

      for (const e of g.enemies || []) {
        if (!e || e.hp <= 0 || !e.elite || !e.affix || (e.post && !e.alert)) continue; // 还没发现你的巡逻不放招
        const id = e.affix.id;

        if (id === "zero_aura" && (e.stunTimer || 0) <= 0) {
          const d = p ? Math.hypot(p.x - e.x, p.y - e.y) : 9999;
          if (d <= ZERO_AURA_RADIUS + (p?.r || 15)) {
            this.playerInZeroAura = true;
            this.stats.zeroAuraTicks++;
            g.events.emit("player:frost_hit", { amount: ZERO_AURA_COLD_DPS * dt, reason: "zero_aura" });
          }
          e.affixTimer = (e.affixTimer ?? ZERO_AURA_PULSE_SEC) - dt;
          if (e.affixTimer <= 0) {
            e.affixTimer = ZERO_AURA_PULSE_SEC;
            this.stats.zeroAuraPulses++;
            g.vfx?.addRing?.(e.x, e.y, ZERO_AURA_RADIUS, "#38f2ff", 4, 0.34);
            if (p && d <= ZERO_AURA_RADIUS + (p.r || 15)) {
              g.events.emit("player:frost_hit", { amount: ZERO_AURA_PULSE_BURST, reason: "zero_aura_pulse" });
            }
            g.events.emit("frost:zero_aura_pulse", { enemy: e });
          }
        } else if (id === "ice_thorn") {
          if (e.iceThornBrokenTimer > 0) {
            e.iceThornBrokenTimer = Math.max(0, e.iceThornBrokenTimer - dt);
            if (e.iceThornBrokenTimer === 0) {
              g.vfx?.addRing?.(e.x, e.y, 58, "#7dd3fc", 3, 0.24);
            }
          }
        } else if (id === "snowblind" && (e.stunTimer || 0) <= 0) {
          const d = p ? Math.hypot(p.x - e.x, p.y - e.y) : 9999;
          e.affixTimer = (e.affixTimer ?? SNOWBLIND_PULSE_SEC) - dt;
          if (e.affixTimer <= 0 && d <= SNOWBLIND_RADIUS) {
            e.affixTimer = SNOWBLIND_PULSE_SEC;
            this.triggerSnowblind(e);
          }
        }
      }

      if (this.snowblindTimer > 0) {
        this.snowblindTimer = Math.max(0, this.snowblindTimer - dt);
        this.snowblindIntensity = Math.min(1, this.snowblindIntensity + dt * 4.5);
        if (this.snowblindTimer === 0 && typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("starblade:snowblind", { detail: { active: false, duration: 0, intensity: 0 } }));
        }
      } else if (this.snowblindIntensity > 0) {
        this.snowblindIntensity = Math.max(0, this.snowblindIntensity - dt * 3.5);
      }
    });

    g.events.on("draw:ground", ({ ctx }) => {
      if (!ctx || g.mode !== "playing") return;
      this._drawZeroAuras(ctx);
    });

    g.events.on("draw", ({ ctx, isBloom }) => {
      if (isBloom || !ctx || g.mode !== "playing") return;
      this._drawThornAndSnowblindRings(ctx);
    });

    g.events.on("draw:overlay", ({ ctx }) => {
      if (!ctx || g.mode !== "playing") return;
      this._drawSnowblindCurtain(ctx);
    });
  }

  _drawZeroAuras(ctx) {
    const t = Number(this.game?.time) || 0;
    for (const e of this.game?.enemies || []) {
      if (!e || e.hp <= 0 || !e.elite || e.affix?.id !== "zero_aura") continue;
      ctx.save();
      ctx.translate(e.x, e.y);

      const grad = ctx.createRadialGradient(0, 0, e.r, 0, 0, ZERO_AURA_RADIUS);
      grad.addColorStop(0, "rgba(56, 242, 255, 0.24)");
      grad.addColorStop(0.65, "rgba(14, 165, 233, 0.11)");
      grad.addColorStop(1, "rgba(8, 47, 73, 0.02)");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(0, 0, ZERO_AURA_RADIUS, 0, Math.PI * 2); ctx.fill();

      // 深墨+冰青旋转六棱零度符文环
      ctx.rotate(t * 0.65);
      ctx.strokeStyle = "rgba(8, 47, 73, 0.72)";
      ctx.lineWidth = 4.2;
      ctx.setLineDash([14, 10]);
      ctx.beginPath(); ctx.arc(0, 0, ZERO_AURA_RADIUS - 2, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = "#38f2ff";
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.arc(0, 0, ZERO_AURA_RADIUS - 2, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);

      // 6 枚外环雪花晶角刻度
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const cx = Math.cos(a) * ZERO_AURA_RADIUS;
        const cy = Math.sin(a) * ZERO_AURA_RADIUS;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        ctx.fillStyle = "#e0f7ff";
        ctx.strokeStyle = "#082f49";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(7, 0); ctx.lineTo(0, -4.5); ctx.lineTo(-6, 0); ctx.lineTo(0, 4.5);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  _drawThornAndSnowblindRings(ctx) {
    const t = Number(this.game?.time) || 0;
    for (const e of this.game?.enemies || []) {
      if (!e || e.hp <= 0 || !e.elite || !e.affix) continue;
      if (e.affix.id === "ice_thorn" && !(e.iceThornBrokenTimer > 0)) {
        const orbitR = (e.r || 22) + 15;
        ctx.save();
        ctx.translate(e.x, e.y);
        for (let i = 0; i < 6; i++) {
          const a = t * 2.1 + (i / 6) * Math.PI * 2;
          ctx.save();
          ctx.rotate(a);
          ctx.translate(orbitR, 0);
          ctx.beginPath();
          ctx.moveTo(11, 0); ctx.lineTo(-3, -5.2); ctx.lineTo(-6, 0); ctx.lineTo(-3, 5.2);
          ctx.closePath();
          ctx.fillStyle = "#bae6fd";
          ctx.fill();
          ctx.strokeStyle = "#082f49";
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      } else if (e.affix.id === "snowblind") {
        // 环绕雪盲精英的三道弯月暴风雪涡流带
        const r = (e.r || 22) + 20;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(-t * 2.8);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          ctx.strokeStyle = "#082f49";
          ctx.lineWidth = 4.6;
          ctx.beginPath(); ctx.arc(0, 0, r, a, a + 1.15); ctx.stroke();
          ctx.strokeStyle = "#e0f2fe";
          ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(0, 0, r, a, a + 1.15); ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  _drawSnowblindCurtain(ctx) {
    const intensity = this.snowblindIntensity;
    const p = this.game?.player;
    if (intensity <= 0.02 || !p) return;

    const t = Number(this.game?.time) || 0;
    ctx.save();
    // 1. 以主角为清晰冷光中心、外圈深海蓝灰暴雪幕帘收束视野（冷暗幕布 + 斜掠雪线，绝不糊白主角轮廓！）
    const grad = ctx.createRadialGradient(p.x, p.y, SNOWBLIND_CLEAR_RADIUS * 0.72, p.x, p.y, 760);
    grad.addColorStop(0, "rgba(8, 22, 38, 0)");
    grad.addColorStop(0.24, `rgba(10, 26, 46, ${(0.34 * intensity).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(8, 22, 40, ${(0.76 * intensity).toFixed(3)})`);
    grad.addColorStop(1, `rgba(6, 16, 30, ${(0.90 * intensity).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(p.x - 1100, p.y - 800, 2200, 1600);

    // 2. 清晰视野边界环 + 外圈高速斜吹的暴风雪霜丝
    ctx.strokeStyle = `rgba(186, 236, 255, ${(0.45 * intensity).toFixed(3)})`;
    ctx.lineWidth = 2.0;
    ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.arc(p.x, p.y, SNOWBLIND_CLEAR_RADIUS, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = `rgba(186, 236, 255, ${(0.44 * intensity).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    for (const s of this.snowStreaks) {
      const drift = ((t * s.speed + s.phase * 90) % 900) - 450;
      const sx = p.x + Math.cos(s.ang) * s.dist + drift * 0.45;
      const sy = p.y + Math.sin(s.ang) * s.dist + drift * 0.16;
      if (Math.hypot(sx - p.x, sy - p.y) < SNOWBLIND_CLEAR_RADIUS * 0.92) continue;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - s.len, sy + s.len * 0.34);
      ctx.stroke();
    }

    ctx.restore();
    this.game.prompts?.offer({ kind: "weak", text: `雪盲 ${Math.max(0.1, this.snowblindTimer).toFixed(1)} 秒 · 打中施法者解除`, key: "snowblind", x: p.x, y: p.y - 86, color: "#e0f2fe" });
  }

  getDiagnostics() {
    return {
      snowblindTimer: +this.snowblindTimer.toFixed(2),
      snowblindIntensity: +this.snowblindIntensity.toFixed(2),
      playerInZeroAura: this.playerInZeroAura,
      stats: { ...this.stats },
    };
  }
}
