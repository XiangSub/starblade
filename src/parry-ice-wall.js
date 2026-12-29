// V0105 弹反结冰墙：完美弹反激光时身前结出一面冰墙，挡弹 3.0 秒，也可以自己挥刀砍碎成 7 枚高伤寒霜散弹。
import { fxRandom } from "./rng.js";

export const ICE_WALL_DURATION = 3.0;
export const ICE_WALL_OFFSET = 64;
export const ICE_WALL_HALF_LEN = 74;
export const ICE_WALL_THICKNESS = 22;
export const ICE_WALL_SHATTER_PELLETS = 7;
export const ICE_WALL_PELLET_SPREAD = 0.78; // 总扇面角度 (约 45 度)
export const ICE_WALL_PELLET_SPEED = 860;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function createIceWall(px, py, normalAngle, opts = {}) {
  const nx = Math.cos(normalAngle), ny = Math.sin(normalAngle);
  const tx = -ny, ty = nx;
  const dist = opts.offset ?? ICE_WALL_OFFSET;
  const halfLen = opts.halfLen ?? ICE_WALL_HALF_LEN;
  const thickness = opts.thickness ?? ICE_WALL_THICKNESS;
  const dur = opts.duration ?? ICE_WALL_DURATION;
  const cx = px + nx * dist;
  const cy = py + ny * dist;
  return {
    id: opts.id || `icewall_${Math.round(cx)}_${Math.round(cy)}_${Math.round((opts.time || 0) * 1000)}`,
    x: cx, y: cy,
    nx, ny, tx, ty,
    angle: normalAngle,
    halfLen, thickness,
    ax: cx - tx * halfLen, ay: cy - ty * halfLen,
    bx: cx + tx * halfLen, by: cy + ty * halfLen,
    life: dur, maxLife: dur,
    blockedBullets: 0,
    blockedLasers: 0,
    hitFlash: 0,
    shattered: false,
  };
}

export function pointDistanceToIceWall(wall, x, y) {
  if (!wall) return Infinity;
  const dx = x - wall.x, dy = y - wall.y;
  const along = clamp(dx * wall.tx + dy * wall.ty, -wall.halfLen, wall.halfLen);
  const cx = wall.x + wall.tx * along;
  const cy = wall.y + wall.ty * along;
  return Math.hypot(x - cx, y - cy);
}

export function rayHitIceWall(wall, ox, oy, angle, maxDist = 1400) {
  if (!wall || wall.shattered || wall.life <= 0) return null;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const denom = dx * wall.nx + dy * wall.ny;
  if (Math.abs(denom) < 1e-5) return null;
  const t = ((wall.x - ox) * wall.nx + (wall.y - oy) * wall.ny) / denom;
  if (t <= 8 || t >= maxDist) return null;
  const hx = ox + dx * t, hy = oy + dy * t;
  const along = (hx - wall.x) * wall.tx + (hy - wall.y) * wall.ty;
  if (Math.abs(along) > wall.halfLen + 6) return null;
  return { dist: t, x: hx, y: hy, wall };
}

export function computeShotgunPelletAngles(aimAngle, count = ICE_WALL_SHATTER_PELLETS, spread = ICE_WALL_PELLET_SPREAD) {
  if (count <= 1) return [aimAngle];
  const out = [];
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1) - 0.5;
    out.push(aimAngle + u * spread);
  }
  return out;
}

export class ParryIceWallMode {
  constructor(game) {
    this.game = game;
    this.walls = [];
    this.shards = [];
    this.stats = { wallsCreated: 0, bulletsBlocked: 0, lasersBlocked: 0, wallsShattered: 0, pelletsFired: 0 };
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_ICE_WALL__ = this;
  }

  _reset() {
    this.walls.length = 0;
    this.shards.length = 0;
  }

  spawnWallInFront(normalAngle, opts = {}) {
    const g = this.game;
    const p = g?.player;
    if (!p) return null;
    const ang = Number.isFinite(normalAngle) ? normalAngle : (p.aimAngle || 0);
    const wall = createIceWall(p.x, p.y, ang, { ...opts, time: g.time || 0 });
    this.walls.push(wall);
    if (this.walls.length > 3) this.walls.shift();
    this.stats.wallsCreated++;

    g.audio?.playShieldBreak?.();
    g.vfx?.addRing?.(wall.x, wall.y, 92, "#38f2ff", 5, 0.28);
    g.vfx?.spawnSparks?.(wall.x, wall.y, 18, "#bae6fd", ang, 1.5, 90, 260);
    g.vfx?.addText?.(wall.x, wall.y - 46, "完美弹反 · 结冰墙 3 秒!", "#38f2ff", 19, -46, 0.85);
    g.events?.emit?.("ice_wall:spawn", { wall });
    return wall;
  }

  clipLaserDistance(x1, y1, angle, maxDist) {
    let best = maxDist;
    let hitWall = null;
    for (const w of this.walls) {
      const hit = rayHitIceWall(w, x1, y1, angle, best);
      if (hit && hit.dist < best) {
        best = hit.dist;
        hitWall = w;
      }
    }
    if (hitWall) {
      hitWall.blockedLasers++;
      hitWall.hitFlash = 0.22;
      this.stats.lasersBlocked++;
    }
    return best;
  }

  shatterWall(wall, aimAngle) {
    if (!wall || wall.shattered) return { ok: false, pellets: 0 };
    const g = this.game;
    const p = g?.player;
    wall.shattered = true;
    const idx = this.walls.indexOf(wall);
    if (idx >= 0) this.walls.splice(idx, 1);

    const ang = Number.isFinite(aimAngle) ? aimAngle : wall.angle;
    const angles = computeShotgunPelletAngles(ang, ICE_WALL_SHATTER_PELLETS, ICE_WALL_PELLET_SPREAD);
    const pelletDmg = Math.round(42 * (p?.dmgMult || 1));

    for (const a of angles) {
      if (g.bulletPool?.acquire && Array.isArray(g.bullets)) {
        const b = g.bulletPool.acquire();
        b.x = wall.x + Math.cos(a) * 14;
        b.y = wall.y + Math.sin(a) * 14;
        b.vx = Math.cos(a) * ICE_WALL_PELLET_SPEED;
        b.vy = Math.sin(a) * ICE_WALL_PELLET_SPEED;
        b.r = 9;
        b.dmg = pelletDmg;
        b.color = "#38f2ff";
        b.friendly = true;
        b.gold = false;
        b.pierce = false;
        b.isCounter = true;
        b.isIceWallPellet = true;
        b.life = 0.92;
        b.angle = a;
        g.bullets.push(b);
      }
    }

    // 漫改描边碎冰片飞散视觉
    for (let i = 0; i < 12; i++) {
      const a = ang + (fxRandom() - 0.5) * 1.45;
      const spd = 220 + fxRandom() * 320;
      this.shards.push({
        x: wall.x + wall.tx * (fxRandom() - 0.5) * wall.halfLen * 1.6,
        y: wall.y + wall.ty * (fxRandom() - 0.5) * wall.halfLen * 1.6,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        rot: a, vrot: (fxRandom() - 0.5) * 16,
        size: 7 + fxRandom() * 6, life: 0.45 + fxRandom() * 0.18, maxLife: 0.63,
      });
    }

    this.stats.wallsShattered++;
    this.stats.pelletsFired += angles.length;
    g.audio?.playShieldBreak?.();
    g.hitstop = Math.max(g.hitstop || 0, 0.044);
    g.vfx?.addShake?.(10, Math.cos(ang), Math.sin(ang));
    g.vfx?.addRing?.(wall.x, wall.y, 118, "#38f2ff", 6, 0.28);
    g.vfx?.spawnSparks?.(wall.x, wall.y, 20, "#e0f7ff", ang, 1.1, 160, 420);
    g.vfx?.addText?.(wall.x, wall.y - 54, `冰墙碎散弹 ×${angles.length}!`, "#38f2ff", 20, -52, 0.85);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("starblade:ice-shatter", { detail: { source: "ice_wall_shatter", x: wall.x, y: wall.y } }));
    }
    g.events?.emit?.("ice_wall:shatter", { wall, pellets: angles.length, angle: ang, pelletDmg });
    return { ok: true, pellets: angles.length, pelletDmg };
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("start", () => this._reset());
    g.events.on("title", () => this._reset());

    // 1. 完美弹反激光 -> 立刻在身前面对来袭激光方向结出一面 3.0 秒冰墙！
    g.events.on("parry:laser", ev => {
      if (!ev?.perfect) return;
      const p = g.player;
      if (!p) return;
      const toLaserOrigin = (ev.x1 != null && ev.y1 != null)
        ? Math.atan2(ev.y1 - p.y, ev.x1 - p.x)
        : (p.aimAngle || 0);
      this.spawnWallInFront(toLaserOrigin);
    });

    // 2. 玩家自己挥刀砍中冰墙 -> 瞬间碎成 7 枚寒霜散弹！
    g.events.on("slash", ({ player: p, attack, radius }) => {
      if (!p || !this.walls.length) return;
      const aim = attack?.aim ?? p.aimAngle ?? 0;
      const reach = (radius || 110) + 28;
      for (const wall of this.walls.slice()) {
        if (wall.shattered) continue;
        // 检查玩家与冰墙最近点是否在本次挥刀范围与前方扇角内
        const dist = pointDistanceToIceWall(wall, p.x, p.y);
        if (dist > reach + wall.thickness * 0.5) continue;
        const toWall = Math.atan2(wall.y - p.y, wall.x - p.x);
        let diff = toWall - aim;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) <= 1.25 || dist <= 46) {
          this.shatterWall(wall, aim);
        }
      }
    });

    // 3. 冰墙碎散弹命中敌人时顺带叠加寒霜（联动 V0103 冻结三段！）
    g.events.on("hit", ev => {
      if (ev?.enemy && ev?.cause?.iceWallPellet) {
        window.__STARBLADE_FREEZE__?.applyFrost?.(ev.enemy, 28);
      }
    });

    // 4. 每帧推进冰墙 3 秒寿命、拦截所有敌方弹幕、更新冰片动画
    g.events.on("step", ({ dt = 1 / 60 } = {}) => {
      if (g.mode !== "playing") return;

      for (let i = this.walls.length - 1; i >= 0; i--) {
        const w = this.walls[i];
        w.life -= dt;
        if (w.hitFlash > 0) w.hitFlash = Math.max(0, w.hitFlash - dt);
        if (w.life <= 0) {
          g.vfx?.spawnSparks?.(w.x, w.y, 10, "#bae6fd", null, Math.PI * 2, 40, 130);
          this.walls.splice(i, 1);
        }
      }

      if (this.walls.length > 0 && Array.isArray(g.bullets)) {
        for (let bi = g.bullets.length - 1; bi >= 0; bi--) {
          const b = g.bullets[bi];
          if (!b || b.friendly) continue;
          let blockedBy = null;
          for (const w of this.walls) {
            if (w.shattered) continue;
            const d = pointDistanceToIceWall(w, b.x, b.y);
            if (d <= (b.r || 6) + w.thickness * 0.5 + 4) {
              blockedBy = w;
              break;
            }
          }
          if (blockedBy) {
            blockedBy.blockedBullets++;
            blockedBy.hitFlash = 0.16;
            this.stats.bulletsBlocked++;
            g.vfx?.spawnSparks?.(b.x, b.y, 7, "#bae6fd", blockedBy.angle, 1.3, 80, 220);
            g.vfx?.addRing?.(b.x, b.y, 26, "#7dd3fc", 2.5, 0.16);
            g.audio?.playPickup?.(false);
            g._removeBullet?.(bi);
            g.events?.emit?.("ice_wall:block", { wall: blockedBy, bulletX: b.x, bulletY: b.y });
          }
        }
      }

      for (let i = this.shards.length - 1; i >= 0; i--) {
        const s = this.shards[i];
        s.x += s.vx * dt; s.y += s.vy * dt;
        s.vx *= Math.exp(-3.2 * dt); s.vy *= Math.exp(-3.2 * dt);
        s.rot += s.vrot * dt;
        s.life -= dt;
        if (s.life <= 0) this.shards.splice(i, 1);
      }
    });

    g.events.on("draw", ({ ctx, isBloom }) => {
      if (isBloom || !ctx || g.mode !== "playing") return;
      this._drawWallsAndShards(ctx);
    });

    g.events.on("draw:overlay", ({ ctx }) => {
      if (!ctx || g.mode !== "playing") return;
      this._offerWallHint();
    });
  }

  _drawWallsAndShards(ctx) {
    for (const w of this.walls) {
      const ratio = clamp(w.life / w.maxLife, 0, 1);
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.rotate(w.angle + Math.PI * 0.5);
      const hl = w.halfLen;
      const ht = w.thickness * 0.5;

      // 地面冷霜投影
      ctx.fillStyle = "rgba(8, 47, 73, 0.36)";
      ctx.beginPath();
      ctx.roundRect(-hl - 4, -ht + 5, hl * 2 + 8, ht * 2 + 4, 6);
      ctx.fill();

      // 锯齿结晶棱面冰墙主体（深蓝漫画描边 + 通透冰蓝渐变，不糊白）
      ctx.beginPath();
      ctx.moveTo(-hl, ht * 0.65);
      ctx.lineTo(-hl + 12, -ht - 5);
      ctx.lineTo(-hl * 0.42, -ht - 9);
      ctx.lineTo(0, -ht - 13);
      ctx.lineTo(hl * 0.44, -ht - 8);
      ctx.lineTo(hl - 10, -ht - 4);
      ctx.lineTo(hl, ht * 0.65);
      ctx.lineTo(hl * 0.65, ht + 3);
      ctx.lineTo(-hl * 0.65, ht + 3);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, -ht - 12, 0, ht + 4);
      grad.addColorStop(0, w.hitFlash > 0 ? "rgba(224, 249, 255, 0.92)" : "rgba(186, 236, 255, 0.78)");
      grad.addColorStop(0.55, "rgba(56, 189, 248, 0.56)");
      grad.addColorStop(1, "rgba(12, 74, 110, 0.78)");
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 4.4;
      ctx.stroke();
      ctx.strokeStyle = "#e0f7ff";
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // 冰晶折面高光棱线
      ctx.strokeStyle = "rgba(224, 249, 255, 0.75)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-hl * 0.42, -ht - 9); ctx.lineTo(-hl * 0.25, ht);
      ctx.moveTo(0, -ht - 13); ctx.lineTo(6, ht + 2);
      ctx.moveTo(hl * 0.44, -ht - 8); ctx.lineTo(hl * 0.30, ht);
      ctx.stroke();

      // 临近消散裂纹线
      if (ratio < 0.45) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-22, -6); ctx.lineTo(-8, 2); ctx.lineTo(14, -4); ctx.lineTo(26, 5);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (this.shards.length) {
      ctx.save();
      for (const s of this.shards) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.globalAlpha = clamp(s.life / s.maxLife, 0, 1);
        ctx.beginPath();
        ctx.moveTo(s.size * 1.4, 0);
        ctx.lineTo(-s.size * 0.5, -s.size * 0.55);
        ctx.lineTo(-s.size * 0.9, 0);
        ctx.lineTo(-s.size * 0.5, s.size * 0.55);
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
  }

  _offerWallHint() {
    for (const w of this.walls) {
      this.game.prompts?.offer({ kind: "weak", text: `冰墙 ${w.life.toFixed(1)} 秒 · 挥刀碎散弹`, key: "ice-wall", x: w.x, y: w.y + 40, color: "#e0f7ff", ratio: w.life / w.maxLife });
    }
  }

  getDiagnostics() {
    return {
      activeWalls: this.walls.length,
      walls: this.walls.map(w => ({ id: w.id, life: +w.life.toFixed(2), blockedBullets: w.blockedBullets, blockedLasers: w.blockedLasers })),
      stats: { ...this.stats },
    };
  }
}
