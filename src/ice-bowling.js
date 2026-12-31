// V0104 冰雕保龄：全冻的敌人可以按 [F] 或冲刺撞踢出去，沿路高速滑行撞倒一排敌人，撞墙粉碎并可连锁撞飞其他冰雕。
import { fxRandom } from "./rng.js";
import { remapKey } from "./settings.js";

export const BOWLING_KICK_RANGE = 108;
export const BOWLING_LAUNCH_SPEED = 760;
export const BOWLING_ICE_LAUNCH_SPEED = 880;
export const BOWLING_STOP_SPEED = 95;
export const BOWLING_WALL_SHATTER_SPEED = 240;
export const BOWLING_BASE_DAMAGE = 58;
export const BOWLING_CHAIN_STEP_BONUS = 18;
export const BOWLING_KNOCKDOWN_SEC = 1.25;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function distPointToSeg(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

export function launchFrozenBowling(e, dirX, dirY, { onIce = false } = {}) {
  if (!e || !e.frozen || e.isBoss || e.hp <= 0) return { ok: false, reason: "not_kickable" };
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len, ny = dirY / len;
  const spd = onIce ? BOWLING_ICE_LAUNCH_SPEED : BOWLING_LAUNCH_SPEED;
  e.bowlingActive = true;
  e.bowlingDirX = nx;
  e.bowlingDirY = ny;
  e.vx = nx * spd;
  e.vy = ny * spd;
  e.bowlingHits = 0;
  e.bowlingHitSet = new Set([e]);
  e.bowlingTrail = [];
  e.freezeTimer = Math.max(e.freezeTimer || 0, 1.85);
  return { ok: true, speed: spd, dirX: nx, dirY: ny };
}

export function stepBowlingStatue(e, enemies, dt, { arenaW = 1600, arenaH = 900, onIce = false, walkable = null } = {}) {
  if (!e || !e.bowlingActive || e.hp <= 0) return { stopped: true, wallHit: false, struck: [] };
  const d = Math.max(0, Math.min(0.05, Number(dt) || 0));
  const prevX = e.x, prevY = e.y;
  const speed = Math.hypot(e.vx || 0, e.vy || 0);
  if (speed < BOWLING_STOP_SPEED || !e.frozen) {
    e.bowlingActive = false;
    return { stopped: true, wallHit: false, struck: [] };
  }

  const nextX = e.x + e.vx * d;
  const nextY = e.y + e.vy * d;
  const pad = (e.r || 18) + 12;
  let wallHit = false;
  if (nextX < pad || nextX > arenaW - pad || nextY < pad || nextY > arenaH - pad) {
    wallHit = true;
  } else if (walkable && !walkable(nextX, nextY, e.r || 18)) {
    wallHit = true;
  }

  if (wallHit) {
    e.x = clamp(prevX, pad, arenaW - pad);
    e.y = clamp(prevY, pad, arenaH - pad);
    e.bowlingActive = false;
    return { stopped: true, wallHit: true, impactSpeed: speed, struck: [] };
  }

  e.x = nextX;
  e.y = nextY;
  const drag = onIce ? 0.92 : 1.45;
  e.vx *= Math.exp(-drag * d);
  e.vy *= Math.exp(-drag * d);

  const struck = [];
  const hitSet = e.bowlingHitSet || (e.bowlingHitSet = new Set([e]));
  for (const other of enemies || []) {
    if (!other || other === e || other.hp <= 0 || hitSet.has(other)) continue;
    const dist = distPointToSeg(other.x, other.y, prevX, prevY, e.x, e.y);
    if (dist <= (e.r || 18) + (other.r || 16) + 22) {
      hitSet.add(other);
      e.bowlingHits = (e.bowlingHits || 0) + 1;
      const dmg = BOWLING_BASE_DAMAGE + (e.bowlingHits - 1) * BOWLING_CHAIN_STEP_BONUS;
      struck.push({ enemy: other, count: e.bowlingHits, dmg });
      // 每撞倒一名敌人只轻微衰减速度，保持能一口气撞翻整排！
      e.vx *= 0.94;
      e.vy *= 0.94;
    }
  }

  if (!e.bowlingTrail) e.bowlingTrail = [];
  const last = e.bowlingTrail[e.bowlingTrail.length - 1];
  if (!last || Math.hypot(e.x - last.x, e.y - last.y) >= 12) {
    e.bowlingTrail.push({ x: e.x, y: e.y, life: 0.72, maxLife: 0.72 });
    if (e.bowlingTrail.length > 26) e.bowlingTrail.shift();
  }

  return { stopped: false, wallHit: false, speed: Math.hypot(e.vx, e.vy), struck };
}

export class IceBowlingMode {
  constructor(game) {
    this.game = game;
    this.kickCd = 0;
    this.stats = { kicks: 0, totalKnocked: 0, bestStrike: 0, wallShatters: 0 };
    this._skids = [];
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._hookGame();
    if (typeof window !== "undefined") {
      window.addEventListener("keydown", this._onKeyDown);
      window.__STARBLADE_ICE_BOWLING__ = this;
    }
  }

  _reset() {
    this.kickCd = 0;
    this._skids.length = 0;
  }

  _handleKeyDown(ev) {
    if (remapKey(ev.code) !== "KeyV" || ev.repeat) return;
    if (this.game?.mode !== "playing") return;
    const res = this.kickNearest();
    if (res.ok) ev.preventDefault();
  }

  findKickTarget() {
    const g = this.game;
    const p = g?.player;
    if (!p) return null;
    let best = null, bestD = BOWLING_KICK_RANGE;
    for (const e of g.enemies || []) {
      if (!e || !e.frozen || e.isBoss || e.bowlingActive || e.hp <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= bestD + (e.r || 16)) { bestD = d; best = e; }
    }
    return best;
  }

  kickNearest(dirAngle = null) {
    const g = this.game;
    const p = g?.player;
    if (!p || this.kickCd > 0) return { ok: false, reason: "cooldown" };
    const target = this.findKickTarget();
    if (!target) return { ok: false, reason: "no_frozen_target" };
    return this.kickStatue(target, dirAngle);
  }

  kickStatue(e, dirAngle = null) {
    const g = this.game;
    const p = g?.player;
    if (!e || !p) return { ok: false, reason: "invalid" };
    let ang = dirAngle;
    if (ang == null) {
      const toStatue = Math.hypot(e.x - p.x, e.y - p.y) > 8 ? Math.atan2(e.y - p.y, e.x - p.x) : (p.aimAngle || 0);
      const aim = Number.isFinite(p.aimAngle) ? p.aimAngle : toStatue;
      let diff = aim - toStatue;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      // 玩家朝冰雕方向瞄准时严格按准星方向踢出（打保龄精准可控！），背身时沿人->冰雕踢出
      ang = Math.abs(diff) <= 1.35 ? aim : toStatue;
    }
    const onIce = !!p.onIceSheet;
    const res = launchFrozenBowling(e, Math.cos(ang), Math.sin(ang), { onIce });
    if (!res.ok) return res;

    this.kickCd = 0.24;
    this.stats.kicks++;
    g.audio?.playParry?.();
    g.hitstop = Math.max(g.hitstop || 0, 0.042);
    g.vfx?.addShake?.(8, Math.cos(ang), Math.sin(ang));
    g.vfx?.addRing?.(e.x, e.y, 78, "#38f2ff", 5, 0.24);
    g.vfx?.spawnSparks?.(e.x, e.y, 16, "#bae6fd", ang, 0.9, 180, 420);
    g.vfx?.addText?.(e.x, e.y - (e.r || 18) - 46, "冰雕踢飞!", "#38f2ff", 19, -46, 0.72);
    g.events?.emit?.("ice:bowling_kick", { enemy: e, angle: ang, speed: res.speed });
    return { ok: true, enemy: e, angle: ang, speed: res.speed };
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("start", () => this._reset());
    g.events.on("title", () => this._reset());
    g.events.on("ice:kick", ev => this.kickNearest(ev?.angle ?? null));
    g.events.on("bow:kick", () => this.kickNearest());

    g.events.on("step", ({ dt = 1 / 60 } = {}) => {
      if (g.mode !== "playing" || !g.player) return;
      const p = g.player;
      if (this.kickCd > 0) this.kickCd = Math.max(0, this.kickCd - dt);

      // 冲刺撞击全冻敌人直接自动顺势飞踢！
      if (p.dashTimer > 0 && this.kickCd <= 0) {
        for (const e of g.enemies || []) {
          if (!e || !e.frozen || e.isBoss || e.bowlingActive || e.hp <= 0) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= (p.r || 15) + (e.r || 18) + 22) {
            this.kickStatue(e, Math.atan2(p.dashDirY || 0, p.dashDirX || 1));
            break;
          }
        }
      }

      const walkable = g.world?.map?.walkable ? (x, y, r) => g.world.map.walkable(x, y, r) : null;
      const onIce = !!p.onIceSheet;

      for (const e of (g.enemies || []).slice()) {
        if (!e || e.hp <= 0) continue;
        if (e.knockdownTimer > 0) {
          e.knockdownTimer = Math.max(0, e.knockdownTimer - dt);
        }
        if (!e.bowlingActive) continue;

        const prevX = e.x, prevY = e.y;
        const step = stepBowlingStatue(e, g.enemies, dt, {
          arenaW: g.arenaW || 1600,
          arenaH: g.arenaH || 900,
          onIce,
          walkable,
        });

        // 记录冰道拖痕与飞溅冰屑
        if (Math.hypot(e.x - prevX, e.y - prevY) > 2) {
          this._skids.push({ x1: prevX, y1: prevY, x2: e.x, y2: e.y, r: (e.r || 18) * 0.9, life: 0.95, maxLife: 0.95 });
          if (this._skids.length > 90) this._skids.shift();
          if (fxRandom() < 0.55) {
            const ang = Math.atan2(e.vy, e.vx);
            g.vfx?.spawnSparks?.(e.x, e.y + 6, 2, "#bae6fd", ang + Math.PI, 1.1, 60, 170);
          }
        }

        // 处理沿途撞倒的整排敌人
        for (const hit of step.struck) {
          const o = hit.enemy;
          const cnt = hit.count;
          this.stats.totalKnocked++;
          if (cnt > this.stats.bestStrike) this.stats.bestStrike = cnt;

          // 如果撞上另一座全冻冰雕，连锁把它也撞飞！
          if (o.frozen && !o.isBoss && !o.bowlingActive) {
            const chainAng = Math.atan2(o.y - e.y, o.x - e.x);
            launchFrozenBowling(o, Math.cos(chainAng), Math.sin(chainAng), { onIce });
          }

          const a = Math.atan2(o.y - e.y, o.x - e.x);
          const sideSign = ((cnt % 2 === 0 ? 1 : -1) * 0.52);
          const kbAng = a + sideSign;
          o.stunTimer = Math.max(o.stunTimer || 0, BOWLING_KNOCKDOWN_SEC);
          o.knockdownTimer = BOWLING_KNOCKDOWN_SEC;
          o.knockdownDir = cnt % 2 === 0 ? 1 : -1;

          // 直接施加速度击飞并传 0 冲量给 damageEnemy，避免被击飞同伴反向碰撞弹偏保龄冰雕轨迹
          g.damageEnemy?.(o, hit.dmg, true, 0, 0, false, false, { iceBowling: true });
          if (!o.knockImmune && !o.bowlingActive) {
            o.vx = (o.vx || 0) + Math.cos(kbAng) * 360;
            o.vy = (o.vy || 0) + Math.sin(kbAng) * 360;
          }
          if (o.hp > 0) window.__STARBLADE_FREEZE__?.applyFrost?.(o, 36);

          g.audio?.playHit?.(true, g.combo || 1, { style: "hammer", x: o.x, y: o.y });
          g.hitstop = Math.max(g.hitstop || 0, 0.022);
          g.vfx?.addShake?.(6.5);
          g.vfx?.addRing?.(o.x, o.y, 68, "#7dd3fc", 4, 0.24);
          g.vfx?.spawnSparks?.(o.x, o.y, 12, "#e0f7ff", kbAng, 1.2, 120, 320);
          const label = cnt >= 3 ? `保龄全倒 ×${cnt}!!` : `冰雕撞倒 ×${cnt}`;
          g.vfx?.addText?.(o.x, o.y - (o.r || 18) - 44, label, cnt >= 3 ? "#ffd166" : "#38f2ff", cnt >= 3 ? 20 : 16, -52, 0.85);
          g.events?.emit?.("ice:bowling_strike", { statue: e, target: o, count: cnt, dmg: hit.dmg });
        }

        // 高速撞墙粉碎！
        if (step.wallHit && (step.impactSpeed || 0) >= BOWLING_WALL_SHATTER_SPEED) {
          this.stats.wallShatters++;
          window.__STARBLADE_FREEZE__?.shatter?.(e);
        }
      }

      for (let i = this._skids.length - 1; i >= 0; i--) {
        this._skids[i].life -= dt;
        if (this._skids[i].life <= 0) this._skids.splice(i, 1);
      }
    });

    g.events.on("draw", ({ ctx, isBloom }) => {
      if (isBloom || !ctx || g.mode !== "playing") return;
      this._drawBowlingWorld(ctx);
    });
    g.events.on("draw:overlay", ({ ctx }) => {
      if (!ctx || g.mode !== "playing") return;
      this._drawBowlingPrompts(ctx);
    });
  }

  _drawBowlingWorld(ctx) {
    const g = this.game;

    // 1. 冰雕滑行宽冰道拖痕
    if (this._skids.length > 0) {
      ctx.save();
      ctx.lineCap = "round";
      for (const s of this._skids) {
        const a = clamp(s.life / s.maxLife, 0, 1);
        ctx.strokeStyle = `rgba(14, 116, 144, ${(a * 0.28).toFixed(2)})`;
        ctx.lineWidth = s.r * 1.45;
        ctx.beginPath(); ctx.moveTo(s.x1, s.y1 + 6); ctx.lineTo(s.x2, s.y2 + 6); ctx.stroke();

        ctx.strokeStyle = `rgba(218, 246, 255, ${(a * 0.62).toFixed(2)})`;
        ctx.lineWidth = 3.0;
        ctx.beginPath(); ctx.moveTo(s.x1, s.y1 + 2); ctx.lineTo(s.x2, s.y2 + 2); ctx.stroke();
      }
      ctx.restore();
    }

    // 2. 滑行中冰雕前方冲击楔形气浪
    for (const e of g.enemies || []) {
      if (!e || e.hp <= 0 || !e.bowlingActive) continue;
      const r = e.r || 18;
      const ang = Math.atan2(e.vy || 0, e.vx || 1);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(ang);
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.moveTo(r + 4, -r - 12); ctx.lineTo(r + 24, 0); ctx.lineTo(r + 4, r + 12);
      ctx.stroke();
      ctx.strokeStyle = "#38f2ff";
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(r + 4, -r - 12); ctx.lineTo(r + 24, 0); ctx.lineTo(r + 4, r + 12);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawBowlingPrompts(ctx) {
    const g = this.game;
    const p = g.player;
    const kickable = this.findKickTarget();

    // 1. 先绘制击倒眩晕星环与「击倒」标（在 3D 液氮罐/屋顶之上，清晰不被遮挡）
    for (const e of g.enemies || []) {
      if (!e || e.hp <= 0 || !(e.knockdownTimer > 0)) continue;
      const r = e.r || 18;
      const t = Number(g.time) || 0;
      ctx.save();
      ctx.translate(e.x, e.y - r - 12);
      ctx.strokeStyle = "rgba(255, 209, 102, 0.85)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 3; k++) {
        const a = t * 6.5 + (k * Math.PI * 2) / 3;
        const sx = Math.cos(a) * 15, sy = Math.sin(a) * 5.5;
        ctx.fillStyle = "#ffd166";
        ctx.strokeStyle = "#082f49";
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }

    // 2. 能踢的冰雕报一块提示牌
    if (kickable && p && !kickable.knockdownTimer) {
      this.game.prompts?.offer({ kind: "strike", text: "[V] 踢飞冰雕", x: kickable.x, y: kickable.y - (kickable.r || 18) - 44, color: "#ffd166" });
    }
  }

  getDiagnostics() {
    const activeStatues = (this.game?.enemies || []).filter(e => e.bowlingActive).length;
    const knockedEnemies = (this.game?.enemies || []).filter(e => (e.knockdownTimer || 0) > 0).length;
    return { activeStatues, knockedEnemies, stats: { ...this.stats } };
  }
}
