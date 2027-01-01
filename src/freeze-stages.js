// V0103 冻结三段：减速(Stage 1) -> 冰壳(Stage 2) -> 全冻(Stage 3)。全冻敌人挨下一次重击必碎，飞溅冰片打伤周围并联动 V0178 碎冰连音。
import { secondaryDamage } from "./game/secondary-damage.js";
import { fxRandom } from "./rng.js";

export const FREEZE_STAGE = {
  NONE: 0,
  CHILL: 1,   // 减速 (1..39)
  SHELL: 2,   // 冰壳 (40..79)
  FROZEN: 3,  // 全冻 (>= 80)
};

export const FREEZE_SHELL_THRESHOLD = 40;
const STAGE_BAR = 42; // 敌人脚下冻结进度条的宽度
export const FREEZE_FULL_THRESHOLD = 80;
export const FREEZE_MAX_BUILDUP = 100;
export const FREEZE_DURATION_NORMAL = 3.6;
export const FREEZE_DURATION_BOSS = 2.0;
export const FREEZE_BOSS_GRACE = 8; // 首领解冻或碎冰后，这么多秒内冻不住
export const FREEZE_DECAY_DELAY = 1.6;
export const FREEZE_DECAY_PER_SEC = 14;
export const FREEZE_SHATTER_RADIUS = 195;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function stageFromBuildup(buildup, isFrozen = false) {
  if (isFrozen || buildup >= FREEZE_FULL_THRESHOLD) return FREEZE_STAGE.FROZEN;
  if (buildup >= FREEZE_SHELL_THRESHOLD) return FREEZE_STAGE.SHELL;
  if (buildup > 0) return FREEZE_STAGE.CHILL;
  return FREEZE_STAGE.NONE;
}

export function speedMultForFreezeStage(stage) {
  if (stage >= FREEZE_STAGE.FROZEN) return 0;
  if (stage === FREEZE_STAGE.SHELL) return 0.28;
  if (stage === FREEZE_STAGE.CHILL) return 0.56;
  return 1.0;
}

export function ensureFreezeFields(e) {
  if (!e) return null;
  if (typeof e.frostBuildup !== "number") e.frostBuildup = 0;
  if (typeof e.freezeStage !== "number") e.freezeStage = FREEZE_STAGE.NONE;
  if (typeof e.freezeTimer !== "number") e.freezeTimer = 0;
  if (typeof e.frostDecayHold !== "number") e.frostDecayHold = 0;
  if (typeof e.refreezeGrace !== "number") e.refreezeGrace = 0;
  if (typeof e.frozen !== "boolean") e.frozen = false;
  return e;
}

// 首领挨一次碎冰的伤害：明显比普通一刀痛，但不能靠它几下打完
export function bossShatterDamage(maxHp) { return Math.round(maxHp * 0.05 + 160); }

export function applyFrostBuildup(e, amount = 26) {
  ensureFreezeFields(e);
  if (!e || amount <= 0) return { stage: e?.freezeStage || 0, becameFrozen: false, stageUp: false };
  if (e.refreezeGrace > 0 && !e.frozen) {
    if (e.isBoss) return { stage: e.freezeStage, becameFrozen: false, stageUp: false };
    amount *= 0.35;
  }
  const prevStage = e.freezeStage;
  const eff = e.isBoss ? amount * 0.55 : amount;
  e.frostDecayHold = FREEZE_DECAY_DELAY;

  if (e.frozen) {
    // 已全冻时轻微续一点时间；首领不续，否则能一直冻住
    if (!e.isBoss) e.freezeTimer = Math.min(FREEZE_DURATION_NORMAL, e.freezeTimer + 0.28);
    e.frostBuildup = FREEZE_MAX_BUILDUP;
    e.freezeStage = FREEZE_STAGE.FROZEN;
    return { stage: FREEZE_STAGE.FROZEN, becameFrozen: false, stageUp: false };
  }

  e.frostBuildup = clamp(e.frostBuildup + eff, 0, FREEZE_MAX_BUILDUP);
  const nextStage = stageFromBuildup(e.frostBuildup, false);
  e.freezeStage = nextStage;
  e.chillTimer = Math.max(e.chillTimer || 0, nextStage >= FREEZE_STAGE.SHELL ? 2.6 : 1.8);

  if (nextStage === FREEZE_STAGE.FROZEN) {
    e.frozen = true;
    e.freezeTimer = e.isBoss ? FREEZE_DURATION_BOSS : FREEZE_DURATION_NORMAL;
    e.frostBuildup = FREEZE_MAX_BUILDUP;
    if (!e.bowlingActive) { e.vx = 0; e.vy = 0; }
    return { stage: FREEZE_STAGE.FROZEN, becameFrozen: true, stageUp: prevStage < FREEZE_STAGE.FROZEN };
  }
  return { stage: nextStage, becameFrozen: false, stageUp: nextStage > prevStage };
}

export function stepEnemyFreeze(e, dt) {
  ensureFreezeFields(e);
  const d = Math.max(0, Math.min(0.1, Number(dt) || 0));
  if (e.refreezeGrace > 0) e.refreezeGrace = Math.max(0, e.refreezeGrace - d);

  if (e.frozen) {
    e.freezeStage = FREEZE_STAGE.FROZEN;
    e.chillTimer = Math.max(e.chillTimer || 0, 0.2);
    e.freezeTimer = Math.max(0, e.freezeTimer - d);
    if (e.freezeTimer <= 0) {
      e.frozen = false;
      e.freezeStage = FREEZE_STAGE.NONE;
      e.frostBuildup = 0;
      e.refreezeGrace = e.isBoss ? FREEZE_BOSS_GRACE : 0.85;
      return { thawed: true };
    }
    return { thawed: false };
  }

  if (e.frostBuildup > 0) {
    if (e.frostDecayHold > 0) {
      e.frostDecayHold = Math.max(0, e.frostDecayHold - d);
    } else {
      e.frostBuildup = Math.max(0, e.frostBuildup - FREEZE_DECAY_PER_SEC * d);
    }
    e.freezeStage = stageFromBuildup(e.frostBuildup, false);
    if (e.freezeStage >= FREEZE_STAGE.CHILL) {
      e.chillTimer = Math.max(e.chillTimer || 0, 0.15);
    }
  } else {
    e.freezeStage = FREEZE_STAGE.NONE;
  }
  return { thawed: false };
}

export class FreezeStagesMode {
  constructor(game) {
    this.game = game;
    this.shards = [];
    this.stats = { chills: 0, shells: 0, freezes: 0, shatters: 0, shardHits: 0 };
    this._shattering = new Set();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_FREEZE__ = this;
  }

  _reset() {
    this.shards.length = 0;
    this._shattering.clear();
  }

  applyFrost(e, amount = 28) {
    if (!e || e.hp <= 0) return null;
    const g = this.game;
    const res = applyFrostBuildup(e, amount);
    if (res.stageUp) {
      if (res.stage === FREEZE_STAGE.CHILL) {
        this.stats.chills++;
      } else if (res.stage === FREEZE_STAGE.SHELL) {
        this.stats.shells++;
        g.vfx?.addRing?.(e.x, e.y, (e.r || 18) + 28, "#7dd3fc", 3.5, 0.24);
        g.vfx?.addText?.(e.x, e.y - (e.r || 18) - 24, "冰壳凝结", "#bae6fd", 14, -36, 0.55);
      } else if (res.stage === FREEZE_STAGE.FROZEN) {
        this.stats.freezes++;
        g.audio?.playShieldBreak?.();
        g.vfx?.addRing?.(e.x, e.y, (e.r || 18) + 46, "#38f2ff", 5, 0.30);
        g.vfx?.spawnSparks?.(e.x, e.y, 14, "#e0f7ff", null, Math.PI * 2, 80, 210);
        g.vfx?.addText?.(e.x, e.y - (e.r || 18) - 28, "全冻! 重击必碎", "#38f2ff", 17, -42, 0.78);
        g.events?.emit?.("enemy:frozen", { enemy: e });
      }
    }
    return res;
  }

  shatter(e, opts = {}) {
    if (!e || this._shattering.has(e)) return { shattered: false, hitNeighbors: 0, shardDmg: 0 };
    const g = this.game;
    this._shattering.add(e);
    try {
      const ex = e.x, ey = e.y, er = e.r || 18;
      e.frozen = false;
      e.freezeStage = FREEZE_STAGE.NONE;
      e.frostBuildup = 0;
      e.freezeTimer = 0;
      e.refreezeGrace = e.isBoss ? FREEZE_BOSS_GRACE : 0.9;

      this.stats.shatters++;
      const shardDmg = Math.min(180, Math.max(48, Math.round(52 + (e.maxHp || 100) * 0.2)));

      // 全冻目标必碎：非 Boss 立即粉碎，Boss 承受巨额脆冰爆裂伤害
      if (e.hp > 0) {
        if (e.isBoss) {
          const bossChunk = secondaryDamage(g, e, bossShatterDamage(e.maxHp), false, { iceShatter: true });
          if (bossChunk > 0) g.vfx?.addText?.(ex, ey - er - 18, `碎冰重创 -${bossChunk}!`, "#38f2ff", 22, -62, 0.85);
        } else {
          e.hp = 0;
          g._killEnemy?.(e, false, { iceShatter: true });
        }
      }

      // 爆裂冰片飞溅动画（带深蓝漫改描边，不发白糊屏）
      const count = 11;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (fxRandom() - 0.5) * 0.35;
        const spd = 240 + fxRandom() * 260;
        this.shards.push({
          x: ex + Math.cos(ang) * (er * 0.4),
          y: ey + Math.sin(ang) * (er * 0.4),
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          rot: ang,
          vrot: (fxRandom() - 0.5) * 14,
          size: 7 + fxRandom() * 7,
          life: 0.48 + fxRandom() * 0.2,
          maxLife: 0.68,
        });
      }

      // 冰片打伤周围敌人并传递寒意
      let hitNeighbors = 0;
      const radius = opts.radius || FREEZE_SHATTER_RADIUS;
      for (const other of (g.enemies || []).slice().reverse()) {
        if (!other || other === e || other.hp <= 0) continue;
        const dist = Math.hypot(other.x - ex, other.y - ey);
        if (dist <= radius + (other.r || 16)) {
          hitNeighbors++;
          this.stats.shardHits++;
          const a = Math.atan2(other.y - ey, other.x - ex);
          g.damageEnemy?.(other, shardDmg, true, Math.cos(a) * 260, Math.sin(a) * 260, false, false, { iceShard: true });
          if (other.hp > 0) this.applyFrost(other, 28);
        }
      }

      g.audio?.playShieldBreak?.();
      g.hitstop = Math.max(g.hitstop || 0, 0.056);
      g.vfx?.addShake?.(11);
      g.vfx?.addRing?.(ex, ey, radius, "#7dd3fc", 6, 0.32);
      g.vfx?.addRing?.(ex, ey, radius * 0.52, "#e0f7ff", 4, 0.22);
      g.vfx?.spawnSparks?.(ex, ey, 22, "#bae6fd", null, Math.PI * 2, 130, 360);
      g.vfx?.addText?.(ex, ey - er - 74, hitNeighbors > 0 ? `冰雕粉碎 · 溅射 ${hitNeighbors} 敌!` : "冰雕粉碎!", "#38f2ff", 21, -56, 0.92);

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("starblade:ice-shatter", { detail: { source: "freeze_shatter", x: ex, y: ey, hitNeighbors } }));
      }
      g.events?.emit?.("freeze:shatter", { enemy: e, hitNeighbors, shardDmg, x: ex, y: ey });
      return { shattered: true, hitNeighbors, shardDmg };
    } finally {
      this._shattering.delete(e);
    }
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("start", () => this._reset());
    g.events.on("title", () => this._reset());

    // 外部冰系事件直接叠霜
    g.events.on("enemy:frost", ev => {
      if (ev?.enemy) this.applyFrost(ev.enemy, ev.amount ?? 30);
    });

    // 命中检测：1) 若目标已全冻且为重击 -> 必碎爆冰片；2) 冰系强化/寒刃/冰面动量刀叠霜
    g.events.on("hit", ev => {
      const e = ev?.enemy;
      if (!e || ev?.cause?.iceShard || ev?.cause?.iceShatter) return;
      const isHeavy = !!(ev?.cause?.isHeavy || ev?.cause?.heavy || ev?.isHeavy);

      if (e.frozen && isHeavy) {
        this.shatter(e);
        return;
      }

      if (e.hp <= 0) return;
      const p = g.player;
      let frostAmt = 0;
      if ((p?.mods?.frost || 0) > 0) frostAmt += 26 + p.mods.frost * 12;
      if (g.weapon?.id === "anchor" || g.weapon?.id === "bow") frostAmt += isHeavy ? 34 : 20;
      if (p?.onIceSheet && (p?.iceMomentumMult || 1) > 1.15) frostAmt += 18;
      if (frostAmt > 0) this.applyFrost(e, frostAmt);
    });

    // 同步推进所有敌人冻结三段状态 & 冰片粒子物理
    g.events.on("step", ({ dt = 1 / 60 } = {}) => {
      if (g.mode !== "playing") return;
      for (const e of g.enemies || []) {
        if (!e || e.hp <= 0) continue;
        // 兼容外部只设 chillTimer 的老招式，自动折算至少进入 Stage 1 减速
        if (e.chillTimer > 0 && (!e.frostBuildup || e.frostBuildup <= 0) && !e.frozen) {
          e.frostBuildup = 22;
          e.freezeStage = FREEZE_STAGE.CHILL;
          e.frostDecayHold = 0.4;
        }
        stepEnemyFreeze(e, dt);
      }

      for (let i = this.shards.length - 1; i >= 0; i--) {
        const s = this.shards[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= Math.exp(-3.4 * dt);
        s.vy *= Math.exp(-3.4 * dt);
        s.rot += s.vrot * dt;
        s.life -= dt;
        if (s.life <= 0) this.shards.splice(i, 1);
      }
    });

    g.events.on("draw", ({ ctx, isBloom }) => {
      if (isBloom || !ctx || g.mode !== "playing") return;
      this._drawFreezeOverlays(ctx);
      this._drawShards(ctx);
    });
  }

  _drawFreezeOverlays(ctx) {
    const g = this.game;
    const t = Number(g.time) || 0;
    for (const e of g.enemies || []) {
      if (!e || e.hp <= 0 || !e.freezeStage) continue;
      const r = e.r || 18;
      ctx.save();
      ctx.translate(e.x, e.y);

      if (e.freezeStage === FREEZE_STAGE.CHILL) {
        // Stage 1: 减速 — 脚下霜蓝虚环 + 3 枚小冰晶菱形
        ctx.strokeStyle = "rgba(125, 211, 252, 0.72)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.arc(0, 0, r + 9, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        for (let k = 0; k < 3; k++) {
          const a = t * 1.9 + (k * Math.PI * 2) / 3;
          const mx = Math.cos(a) * (r + 12), my = Math.sin(a) * (r + 12);
          ctx.fillStyle = "#bae6fd";
          ctx.strokeStyle = "#082f49";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(mx, my - 4); ctx.lineTo(mx + 3.5, my); ctx.lineTo(mx, my + 4); ctx.lineTo(mx - 3.5, my);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        }
        this._drawStageBar(ctx, r, "#bae6fd", e.frostBuildup / FREEZE_FULL_THRESHOLD);
      } else if (e.freezeStage === FREEZE_STAGE.SHELL) {
        // Stage 2: 冰壳 — 两侧尖锐半包覆冰甲棱片（深蓝描边 + 通透冰蓝）
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * (r * 0.45), -r - 8);
          ctx.lineTo(side * (r + 11), -r * 0.35);
          ctx.lineTo(side * (r + 9), r * 0.65);
          ctx.lineTo(side * (r * 0.35), r + 7);
          ctx.lineTo(side * (r * 0.68), 0);
          ctx.closePath();
          ctx.fillStyle = "rgba(56, 189, 248, 0.34)";
          ctx.fill();
          ctx.strokeStyle = "#082f49";
          ctx.lineWidth = 3.4;
          ctx.stroke();
          ctx.strokeStyle = "#bae6fd";
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        this._drawStageBar(ctx, r, "#7dd3fc", e.frostBuildup / FREEZE_FULL_THRESHOLD);
      } else if (e.freezeStage === FREEZE_STAGE.FROZEN) {
        // Stage 3: 全冻 — 通透六角棱面冰雕包裹（清晰保留内部敌人剪影）+ 顶部重击碎冰提示
        const pad = r + 11;
        ctx.beginPath();
        ctx.moveTo(0, -pad - 9);
        ctx.lineTo(pad * 0.92, -pad * 0.48);
        ctx.lineTo(pad * 0.85, pad * 0.62);
        ctx.lineTo(0, pad + 6);
        ctx.lineTo(-pad * 0.85, pad * 0.62);
        ctx.lineTo(-pad * 0.92, -pad * 0.48);
        ctx.closePath();

        const grad = ctx.createLinearGradient(-pad, -pad, pad, pad);
        grad.addColorStop(0, "rgba(224, 248, 255, 0.42)");
        grad.addColorStop(0.5, "rgba(56, 189, 248, 0.25)");
        grad.addColorStop(1, "rgba(14, 116, 144, 0.46)");
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = "#082f49";
        ctx.lineWidth = 4.4;
        ctx.stroke();
        ctx.strokeStyle = "#e0f7ff";
        ctx.lineWidth = 2.1;
        ctx.stroke();

        // 冰雕内部折面裂纹线
        ctx.strokeStyle = "rgba(224, 248, 255, 0.68)";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(0, -pad - 9); ctx.lineTo(-4, -2); ctx.lineTo(pad * 0.85, pad * 0.62);
        ctx.moveTo(pad * 0.92, -pad * 0.48); ctx.lineTo(-4, -2); ctx.lineTo(-pad * 0.85, pad * 0.62);
        ctx.stroke();

        const maxDur = e.isBoss ? FREEZE_DURATION_BOSS : FREEZE_DURATION_NORMAL;
        this._drawStageBar(ctx, r, "#38f2ff", clamp(e.freezeTimer / maxDur, 0, 1));
        this.game?.prompts?.offer({ kind: "weak", text: "全冻 · 用重击砸碎", key: `ice${e.id}`, x: e.x, y: e.y + r + 40, color: "#8df7ff" });
      }
      ctx.restore();
    }
  }

  _drawStageBar(ctx, r, color, ratio) {
    const y = r + 20;
    ctx.fillStyle = "#070e20ef";
    ctx.fillRect(-STAGE_BAR / 2 - 2, y - 2, STAGE_BAR + 4, 7);
    ctx.fillStyle = color;
    ctx.fillRect(-STAGE_BAR / 2, y, STAGE_BAR * clamp(ratio, 0, 1), 3);
  }

  _drawShards(ctx) {
    if (!this.shards.length) return;
    ctx.save();
    for (const s of this.shards) {
      const a = clamp(s.life / s.maxLife, 0, 1);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.moveTo(s.size * 1.35, 0);
      ctx.lineTo(-s.size * 0.55, -s.size * 0.62);
      ctx.lineTo(-s.size * 0.9, 0);
      ctx.lineTo(-s.size * 0.45, s.size * 0.58);
      ctx.closePath();
      ctx.fillStyle = "#bae6fd";
      ctx.fill();
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  getDiagnostics() {
    const enemies = this.game?.enemies || [];
    const byStage = { 0: 0, 1: 0, 2: 0, 3: 0 };
    for (const e of enemies) byStage[e.freezeStage || 0] = (byStage[e.freezeStage || 0] || 0) + 1;
    return { byStage, activeShards: this.shards.length, stats: { ...this.stats } };
  }
}
