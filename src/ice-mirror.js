// V0109 冰镜反弹：子弹打到冰镜面/冰墙按严格反射角(入射角=反射角)弹开，玩家可借冰墙打台球拐角狙击并享受连弹增伤与台球瞄准反射线。
import { fxRandom } from "./rng.js";

export const ICE_MIRROR_MAX_BOUNCES = 3;
export const ICE_MIRROR_DMG_MULT_PER_BOUNCE = 1.35;
export const ICE_MIRROR_BOUNCE_COOLDOWN = 0.055;

// 冰封水厂天然冰镜面（紧贴镜面冰区边缘，不挡走位，构成天然冰镜台球场）
export const CITY_ICE_MIRRORS = [
  { id: "ice_mirror_north", x: 445, y: 248, nx: 0, ny: 1, tx: 1, ty: 0, halfLen: 150, thickness: 14, label: "北侧冰镜" },
  { id: "ice_mirror_west",  x: 256, y: 380, nx: 1, ny: 0, tx: 0, ty: 1, halfLen: 105, thickness: 14, label: "西侧冰镜" },
  { id: "ice_mirror_east",  x: 634, y: 380, nx: -1, ny: 0, tx: 0, ty: 1, halfLen: 105, thickness: 14, label: "东侧冰镜" },
];

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function reflectVector(vx, vy, nx, ny) {
  const nlen = Math.hypot(nx, ny) || 1;
  const unx = nx / nlen, uny = ny / nlen;
  const dot = vx * unx + vy * uny;
  const rx = vx - 2 * dot * unx;
  const ry = vy - 2 * dot * uny;
  return { vx: rx, vy: ry, angle: Math.atan2(ry, rx), dot };
}

export function pointDistanceToMirror(m, x, y) {
  if (!m) return Infinity;
  const dx = x - m.x, dy = y - m.y;
  const along = clamp(dx * m.tx + dy * m.ty, -m.halfLen, m.halfLen);
  const cx = m.x + m.tx * along;
  const cy = m.y + m.ty * along;
  return Math.hypot(x - cx, y - cy);
}

export function raycastMirror(m, ox, oy, dx, dy, maxDist = 640) {
  if (!m) return null;
  const denom = dx * m.nx + dy * m.ny;
  if (Math.abs(denom) < 1e-5) return null;
  const t = ((m.x - ox) * m.nx + (m.y - oy) * m.ny) / denom;
  if (t <= 8 || t >= maxDist) return null;
  const hx = ox + dx * t, hy = oy + dy * t;
  const along = (hx - m.x) * m.tx + (hy - m.y) * m.ty;
  if (Math.abs(along) > m.halfLen + 4) return null;
  // 始终朝入射方选择法线方向（双面冰墙两面都能镜面反射）
  const sign = denom < 0 ? 1 : -1;
  const rnx = m.nx * sign, rny = m.ny * sign;
  const ref = reflectVector(dx, dy, rnx, rny);
  return { dist: t, x: hx, y: hy, nx: rnx, ny: rny, rdx: ref.vx, rdy: ref.vy, mirror: m };
}

export function tryBounceBulletOffMirror(b, m, dt = 1 / 60) {
  if (!b || !m) return { bounced: false };
  if ((b.mirrorBounces || 0) >= ICE_MIRROR_MAX_BOUNCES) return { bounced: false };
  if ((b._mirrorCd || 0) > 0) return { bounced: false };

  const spd = Math.hypot(b.vx || 0, b.vy || 0);
  if (spd < 10) return { bounced: false };
  const prevX = b.x - b.vx * dt;
  const prevY = b.y - b.vy * dt;

  // 检查是否穿过了镜面或贴近镜面（精确贴合台球瞄准预览虚线！）
  const signedPrev = (prevX - m.x) * m.nx + (prevY - m.y) * m.ny;
  const signedNow = (b.x - m.x) * m.nx + (b.y - m.y) * m.ny;
  const dist = pointDistanceToMirror(m, b.x, b.y);
  const crossed = (signedPrev * signedNow <= 0) && Math.abs((b.x - m.x) * m.tx + (b.y - m.y) * m.ty) <= m.halfLen + (b.r || 7) + 4;
  const touched = dist <= (b.r || 7) + 4;
  if (!crossed && !touched) return { bounced: false };

  // 选择朝向来弹侧的法线，并确保子弹正朝向镜面飞行（避免离去时误弹）
  const side = signedPrev >= 0 ? 1 : -1;
  const rnx = m.nx * side, rny = m.ny * side;
  const dot = b.vx * rnx + b.vy * rny;
  if (dot >= 0) return { bounced: false };

  const ref = reflectVector(b.vx, b.vy, rnx, rny);
  const along = clamp((b.x - m.x) * m.tx + (b.y - m.y) * m.ty, -m.halfLen, m.halfLen);
  const hitX = m.x + m.tx * along;
  const hitY = m.y + m.ty * along;
  b.vx = ref.vx;
  b.vy = ref.vy;
  b.angle = ref.angle;
  // 严格从镜面交点沿反射方向离面，确保实弹轨与台球预测虚线完全重合！
  const outLen = Math.hypot(ref.vx, ref.vy) || 1;
  b.x = hitX + (ref.vx / outLen) * 6;
  b.y = hitY + (ref.vy / outLen) * 6;
  b.mirrorBounces = (b.mirrorBounces || 0) + 1;
  b._mirrorCd = ICE_MIRROR_BOUNCE_COOLDOWN;
  b.life = Math.max(b.life || 0, 1.35);
  if (b.hitSet?.clear) b.hitSet.clear();

  if (b.friendly) {
    b.dmg = Math.round((b.dmg || 24) * ICE_MIRROR_DMG_MULT_PER_BOUNCE);
    b.color = b.mirrorBounces >= 2 ? "#ffd166" : "#38f2ff";
    b.isMirrorShot = true;
  }

  return {
    bounced: true,
    hitX, hitY,
    nx: rnx, ny: rny,
    bounces: b.mirrorBounces,
    outAngle: ref.angle,
    dmg: b.dmg,
  };
}

export class IceMirrorMode {
  constructor(game) {
    this.game = game;
    this.customMirrors = [];
    this.traces = []; // 清晰展示入射->反弹折线的激光台球轨迹
    this.flashes = [];
    this.stats = { totalBounces: 0, friendlyBounces: 0, enemyBounces: 0, multiBounces: 0, billiardHits: 0 };
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_ICE_MIRROR__ = this;
  }

  _reset() {
    this.customMirrors.length = 0;
    this.traces.length = 0;
    this.flashes.length = 0;
  }

  addMirror(x, y, normalAngle, halfLen = 84) {
    const nx = Math.cos(normalAngle), ny = Math.sin(normalAngle);
    const m = {
      id: `mirror_${this.customMirrors.length + 1}`,
      x, y, nx, ny, tx: -ny, ty: nx,
      halfLen, thickness: 14, isEnvMirror: true,
    };
    this.customMirrors.push(m);
    return m;
  }

  getActiveMirrors({ includeIceWalls = true } = {}) {
    const g = this.game;
    const list = [...this.customMirrors];
    // 在裂渊城冰封水厂内自动启用天然晶镜冰壁
    if (g?.world?.map?.id === "city") {
      const p = g.player;
      if (p && p.x < 1340 && p.y < 1040) {
        for (const cm of CITY_ICE_MIRRORS) list.push({ ...cm, isEnvMirror: true });
      }
    }
    if (includeIceWalls && typeof window !== "undefined" && window.__STARBLADE_ICE_WALL__?.walls?.length) {
      for (const w of window.__STARBLADE_ICE_WALL__.walls) {
        if (!w.shattered && w.life > 0) list.push(w);
      }
    }
    return list;
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("start", () => this._reset());
    g.events.on("title", () => this._reset());

    // 统计冰镜台球子弹命中敌人
    g.events.on("hit", ev => {
      if (ev?.enemy && ev?.cause?.mirrorShot) {
        this.stats.billiardHits++;
      }
    });

    g.events.on("step", ({ dt = 1 / 60 } = {}) => {
      if (g.mode !== "playing") return;
      const bullets = g.bullets || [];
      const mirrors = this.getActiveMirrors({ includeIceWalls: true });

      if (bullets.length && mirrors.length) {
        for (let i = 0; i < bullets.length; i++) {
          const b = bullets[i];
          if (!b) continue;
          if (b._mirrorCd > 0) b._mirrorCd = Math.max(0, b._mirrorCd - dt);
          if (!b._mirrorOriginX) { b._mirrorOriginX = b.x; b._mirrorOriginY = b.y; }

          for (const m of mirrors) {
            // V0105 防护冰墙：敌弹由 V0105 拦截挡弹，友军子弹全部按镜面角度弹开实现「借冰墙打台球」！
            // 天然冰镜面 (isEnvMirror)：敌我双方子弹都按入射角=反射角弹开！
            if (!m.isEnvMirror && !b.friendly) continue;

            const prevOriginX = b._mirrorOriginX, prevOriginY = b._mirrorOriginY;
            const res = tryBounceBulletOffMirror(b, m, dt);
            if (res.bounced) {
              this.stats.totalBounces++;
              if (b.friendly) this.stats.friendlyBounces++;
              else this.stats.enemyBounces++;
              if (res.bounces >= 2) this.stats.multiBounces++;

              // 记录清晰折线视觉轨迹
              this.traces.push({
                x1: prevOriginX, y1: prevOriginY,
                x2: res.hitX, y2: res.hitY,
                x3: res.hitX + Math.cos(res.outAngle) * 140,
                y3: res.hitY + Math.sin(res.outAngle) * 140,
                color: b.friendly ? (res.bounces >= 2 ? "#ffd166" : "#38f2ff") : "#ff5fa2",
                life: 0.65, maxLife: 0.65,
              });
              if (this.traces.length > 24) this.traces.shift();

              this.flashes.push({ x: res.hitX, y: res.hitY, nx: res.nx, ny: res.ny, life: 0.34, maxLife: 0.34, friendly: !!b.friendly });
              if (this.flashes.length > 24) this.flashes.shift();

              b._mirrorOriginX = res.hitX;
              b._mirrorOriginY = res.hitY;

              g.audio?.playPickup?.(true);
              g.vfx?.spawnSparks?.(res.hitX, res.hitY, 10, b.friendly ? "#e0f7ff" : "#ff8fab", res.outAngle, 0.7, 130, 310);
              g.vfx?.addRing?.(res.hitX, res.hitY, 36, b.friendly ? "#38f2ff" : "#ff5fa2", 3, 0.22);
              if (b.friendly) {
                const pct = Math.round((Math.pow(ICE_MIRROR_DMG_MULT_PER_BOUNCE, res.bounces) - 1) * 100);
                g.vfx?.addText?.(res.hitX, res.hitY - 30, `冰镜台球 ×${res.bounces} (+${pct}%)`, res.bounces >= 2 ? "#ffd166" : "#38f2ff", 15, -36, 0.65);
              }
              g.events?.emit?.("ice_mirror:bounce", { bullet: b, mirror: m, bounces: res.bounces, hitX: res.hitX, hitY: res.hitY, outAngle: res.outAngle });
              break;
            }
          }
        }
      }

      for (let i = this.traces.length - 1; i >= 0; i--) {
        this.traces[i].life -= dt;
        if (this.traces[i].life <= 0) this.traces.splice(i, 1);
      }
      for (let i = this.flashes.length - 1; i >= 0; i--) {
        this.flashes[i].life -= dt;
        if (this.flashes[i].life <= 0) this.flashes.splice(i, 1);
      }
    });

    g.events.on("draw", ({ ctx, isBloom }) => {
      if (isBloom || !ctx || g.mode !== "playing") return;
      this._drawMirrorsAndTrails(ctx);
    });
  }

  _drawMirrorsAndTrails(ctx) {
    const g = this.game;
    const p = g.player;
    const envMirrors = this.getActiveMirrors({ includeIceWalls: false });

    // 1. 绘制天然晶面冰镜带（漫改深蓝描边 + 镜面斜光高光）
    for (const m of envMirrors) {
      ctx.save();
      ctx.translate(m.x, m.y);
      const ang = Math.atan2(m.ty, m.tx);
      ctx.rotate(ang);
      const hl = m.halfLen, ht = (m.thickness || 14) * 0.5;
      ctx.fillStyle = "rgba(186, 236, 255, 0.55)";
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.roundRect(-hl, -ht, hl * 2, ht * 2, 4); ctx.fill(); ctx.stroke();
      // 镜面斜向反光纹
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let sx = -hl + 18; sx <= hl - 18; sx += 34) {
        ctx.moveTo(sx - 6, -ht + 2);
        ctx.lineTo(sx + 6, ht - 2);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 2. 绘制台球瞄准反射虚线（当准星指向任一冰镜或冰墙时预览反射路径！）
    const allMirrors = this.getActiveMirrors({ includeIceWalls: true });
    if (p && allMirrors.length) {
      const aim = p.aimAngle || 0;
      const dx = Math.cos(aim), dy = Math.sin(aim);
      let bestHit = null;
      for (const m of allMirrors) {
        const hit = raycastMirror(m, p.x, p.y, dx, dy, 460);
        if (hit && (!bestHit || hit.dist < bestHit.dist)) bestHit = hit;
      }
      if (bestHit) {
        ctx.save();
        ctx.setLineDash([7, 6]);
        ctx.lineCap = "round";
        // 入射瞄准虚线
        ctx.strokeStyle = "rgba(125, 211, 252, 0.55)";
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(p.x + dx * 22, p.y + dy * 22); ctx.lineTo(bestHit.x, bestHit.y); ctx.stroke();
        // 反射台球预测虚线
        ctx.strokeStyle = "rgba(255, 209, 102, 0.78)";
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(bestHit.x, bestHit.y); ctx.lineTo(bestHit.x + bestHit.rdx * 220, bestHit.y + bestHit.rdy * 220); ctx.stroke();
        ctx.setLineDash([]);
        // 镜面入射菱形瞄点
        ctx.fillStyle = "#ffd166";
        ctx.strokeStyle = "#082f49";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bestHit.x, bestHit.y - 6); ctx.lineTo(bestHit.x + 6, bestHit.y);
        ctx.lineTo(bestHit.x, bestHit.y + 6); ctx.lineTo(bestHit.x - 6, bestHit.y);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }

    // 3. 绘制已触发的折线反弹激光轨迹与镜面火花点
    if (this.traces.length) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const tr of this.traces) {
        const a = clamp(tr.life / tr.maxLife, 0, 1);
        ctx.strokeStyle = "#082f49";
        ctx.globalAlpha = a * 0.7;
        ctx.lineWidth = 5.5;
        ctx.beginPath(); ctx.moveTo(tr.x1, tr.y1); ctx.lineTo(tr.x2, tr.y2); ctx.lineTo(tr.x3, tr.y3); ctx.stroke();

        ctx.strokeStyle = tr.color;
        ctx.globalAlpha = a * 0.92;
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(tr.x1, tr.y1); ctx.lineTo(tr.x2, tr.y2); ctx.lineTo(tr.x3, tr.y3); ctx.stroke();
      }
      ctx.restore();
    }

    for (const fl of this.flashes) {
      const a = clamp(fl.life / fl.maxLife, 0, 1);
      ctx.save();
      ctx.translate(fl.x, fl.y);
      ctx.globalAlpha = a;
      ctx.fillStyle = fl.friendly ? "#e0f7ff" : "#ff8fab";
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 2;
      const s = 9 * a + 3;
      ctx.beginPath();
      ctx.moveTo(0, -s); ctx.lineTo(s * 0.4, -s * 0.4); ctx.lineTo(s, 0);
      ctx.lineTo(s * 0.4, s * 0.4); ctx.lineTo(0, s); ctx.lineTo(-s * 0.4, s * 0.4);
      ctx.lineTo(-s, 0); ctx.lineTo(-s * 0.4, -s * 0.4);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  getDiagnostics() {
    return {
      activeMirrors: this.getActiveMirrors({ includeIceWalls: true }).length,
      activeTraces: this.traces.length,
      stats: { ...this.stats },
    };
  }
}
