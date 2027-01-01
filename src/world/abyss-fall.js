// V0042 深渊坠落：敌人被打飞出桥边直接坠入深渊，玩家冲刺/被击飞/硬推坠落时扣血并弹回安全边缘，靠近深渊边缘有清晰警示！
import { glow, clamp } from "./city.js";

const TAU = Math.PI * 2;
const PUSH_HOLD = 0.34; // 朝深渊硬推这么久才会掉下去
const GLIDE_SPEED = 110; // 每秒还能沿着边走这么远，就是在贴边走路，不算硬推
const FALL_SHARE = 0.05, KNOCKED_SHARE = 0.03, MIN_FALL = 5, MIN_KNOCKED = 3; // 掉一次按最大生命扣这么多；被打飞的那一下已经扣过血，再少扣一点

export class AbyssFall {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.falls = [];      // plunging enemies animation list
    this.playerFall = null; // active player fall-and-recover animation
    this.edgeWarn = null; // { ax, ay, nx, ny, dist } when standing near an abyss drop-off
    this.edgePush = 0;    // sustained walk-push timer toward an abyss drop-off
    this.wasAt = null;    // where the player stood last step, to tell gliding along the rim from pushing off it
    this._recoverCd = 0;
    this.game.events.on("hit", d => {
      if (d?.enemy) d.enemy._abyssKnockedUntil = this.game.time + 0.52;
    });
    window.__STARBLADE_ABYSS__ = this;
  }

  reset() {
    this.falls.length = 0;
    this.playerFall = null;
    this.edgeWarn = null;
    this.edgePush = 0;
    this._recoverCd = 0;
  }

  // Called from adventure.collide(o, r) with the exact pre-clamp proposed position (rawX, rawY)!
  // Returns true if o was handled as an abyss fall (so wall-slam does not fire).
  checkCollide(o, r, rawX = o.x, rawY = o.y) {
    const map = this.adv.map;
    if (!map?.isAbyss) return false;
    const g = this.game, p = g.player;

    // 1. Enemy knocked off bridge / platform edge into open abyss!
    if (o !== p) {
      if (o.hp <= 0 || o.isBoss || o.isLord || o.knockImmune) return false;
      const spd = Math.hypot(o.vx || 0, o.vy || 0);
      const recentlyHit = o.hitFlash > 0 || (o._abyssKnockedUntil || 0) >= g.time;
      if (!recentlyHit || spd < 170) return false;
      const ux = o.vx / (spd || 1), uy = o.vy / (spd || 1);
      const probeX = rawX + ux * (r + 18), probeY = rawY + uy * (r + 18);
      if (!map.isAbyss(rawX, rawY) && !map.isAbyss(probeX, probeY)) return false;
      this.plungeEnemy(o, probeX, probeY, o.vx, o.vy);
      return true;
    }

    // 2. Player dashing / knocked back / persistently pushing off an open abyss edge!
    if (p.rounded) return false; // 贴着桥角绕上桥了，不是往深渊里冲
    if (this.adv.hop || this.adv.down > 0 || this.adv.travel || this.playerFall || this._recoverCd > 0) return false;
    const spd = Math.hypot(p.vx || 0, p.vy || 0);
    const ux = spd > 10 ? p.vx / spd : Math.cos(p.aimAngle || 0);
    const uy = spd > 10 ? p.vy / spd : Math.sin(p.aimAngle || 0);
    const probeX = rawX + ux * (r + 18), probeY = rawY + uy * (r + 18);
    const overAbyss = map.isAbyss(rawX, rawY) || map.isAbyss(probeX, probeY);
    if (!overAbyss) return false;

    const forcedOff = p.dashTimer > 0 || (p.hitFlash > 0 && spd > 180) || this.edgePush >= PUSH_HOLD;
    if (!forcedOff) return false;

    // Only trigger real fall damage outside god-mode collision fuzzers (invuln > 1e6 skips fall interruption!)
    if (p.invuln > 1e6) return false;

    const edgeX = map.walkable(p.x, p.y, r) ? p.x : (p.safeX !== undefined && map.walkable(p.safeX, p.safeY, r) ? p.safeX : map.street(rawX, rawY)[0]);
    const edgeY = map.walkable(p.x, p.y, r) ? p.y : (p.safeY !== undefined && map.walkable(p.safeX, p.safeY, r) ? p.safeY : map.street(rawX, rawY)[1]);
    const knocked = p.dashTimer <= 0 && p.hitFlash > 0;
    this.triggerPlayerFall(edgeX, edgeY, probeX, probeY, ux, uy, knocked);
    return true;
  }

  plungeEnemy(e, fx, fy, vx = 0, vy = 0) {
    const g = this.game, p = g.player;
    const spd = Math.hypot(vx, vy) || 1;
    const ux = vx / spd, uy = vy / spd;
    this.falls.push({ x: fx, y: fy, r: e.r || 18, color: e.color || "#ff5a78", t: 0, dur: 0.56, vx: ux * 145, vy: uy * 145 });
    e.vx = 0; e.vy = 0;
    p.energy = Math.min(100, (p.energy || 0) + 15);
    g.audio?.playShieldBreak?.();
    g.vfx?.addShake?.(7);
    g.vfx?.addRing?.(fx, fy, 115, "#38f2ff", 6, 0.38);
    g.vfx?.spawnSparks?.(fx, fy, 20, "#ffd166", null, TAU, 95, 260);
    g.vfx?.addText?.(fx, fy - 30, "打下深渊! +15能量", "#ffd166", 20, -44, 1.0);
    g.damageEnemy(e, Math.max(e.hp, Math.round(e.maxHp || 100)), true, 0, 0, false);
  }

  triggerPlayerFall(edgeX, edgeY, fallX, fallY, ux = 0, uy = 1, knocked = false) {
    const g = this.game, p = g.player, learning = this.adv.lesson.active; // 学招的时候掉下去只送回边上，不扣血
    const dmg = learning ? 0 : knocked ? Math.max(MIN_KNOCKED, Math.round(p.maxHp * KNOCKED_SHARE)) : Math.max(MIN_FALL, Math.round(p.maxHp * FALL_SHARE));
    p.x = edgeX; p.y = edgeY; p.vx = 0; p.vy = 0;
    p.safeX = edgeX; p.safeY = edgeY;
    p.dashTimer = 0;
    this.edgePush = 0;
    this._recoverCd = 0.95;

    this.playerFall = {
      edgeX, edgeY, fallX, fallY,
      vx: ux * 115, vy: uy * 115,
      t: 0, dur: 0.58,
    };

    if (!learning) g.audio?.playHurt?.();
    g.audio?.playWarning?.();
    g.vfx?.addShake?.(11);
    g.vfx?.addRing?.(fallX, fallY, 110, "#ff5a78", 7, 0.42);
    g.vfx?.spawnSparks?.(fallX, fallY, 18, "#ff8a7a", null, TAU, 90, 240);

    if (p.hp <= dmg) {
      p.hp = 1;
      g.vfx?.addText?.(edgeX, edgeY - 40, `坠落深渊 -${dmg}`, "#ff5a78", 22, -46, 1.1);
      this.adv.fall();
    } else {
      p.hp = Math.max(1, p.hp - dmg);
      if (!learning) p.hitFlash = 0.4;
      p.invuln = Math.max(p.invuln || 0, 1.15);
      g.vfx?.addText?.(edgeX, edgeY - 42, learning ? "掉下去了 · 送你回来" : `坠落深渊 -${dmg} · 返回边缘`, "#ff8a7a", 20, -46, 1.25);
    }
  }

  update(dt, recoveryDt = dt) {
    const g = this.game, p = g.player, map = this.adv.map;
    const gliding = this.wasAt && Math.hypot(p.x - this.wasAt.x, p.y - this.wasAt.y) > GLIDE_SPEED * dt;
    this.wasAt = { x: p.x, y: p.y };
    if (this._recoverCd > 0) this._recoverCd = Math.max(0, this._recoverCd - recoveryDt);

    // 1. Update enemy plunge visuals
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const f = this.falls[i];
      f.t += dt;
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.vx *= Math.exp(-2.8 * dt); f.vy *= Math.exp(-2.8 * dt);
      if (f.t >= f.dur) this.falls.splice(i, 1);
    }

    // 2. Update player fall & edge-return animation
    if (this.playerFall) {
      const pf = this.playerFall;
      // The return animation is in real seconds; combat slow motion only slows debris.
      pf.t += recoveryDt;
      p.x = p.safeX = pf.edgeX; p.y = p.safeY = pf.edgeY;
      p.vx = p.vy = p.dashTimer = 0;
      if (pf.t >= pf.dur) {
        this.playerFall = null;
        g.vfx?.addRing?.(p.x, p.y, 92, "#5ef2c2", 5, 0.34);
      }
      this.edgeWarn = null;
      return;
    }

    // 3. Detect proximity to open abyss rim (8-ray radial scan within 56px!)
    if (!map?.isAbyss || this.adv.hop || this.adv.down > 0 || this.adv.mapOpen) {
      this.edgeWarn = null;
      this.edgePush = 0;
      return;
    }
    let sx = 0, sy = 0, hits = 0, minDist = 999;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      for (const dist of [26, 40, 56]) {
        if (map.isAbyss(p.x + ca * dist, p.y + sa * dist)) {
          sx += ca; sy += sa; hits++;
          if (dist < minDist) minDist = dist;
          break;
        }
      }
    }
    if (hits > 0) {
      const len = Math.hypot(sx, sy) || 1;
      const nx = sx / len, ny = sy / len;
      this.edgeWarn = { ax: p.x + nx * (minDist - 6), ay: p.y + ny * (minDist - 6), nx, ny, dist: minDist };

      // Check if player is actively holding movement keys pushing straight into the abyss!
      const ix = (g.keys.has("KeyD") || g.keys.has("ArrowRight") ? 1 : 0) - (g.keys.has("KeyA") || g.keys.has("ArrowLeft") ? 1 : 0);
      const iy = (g.keys.has("KeyS") || g.keys.has("ArrowDown") ? 1 : 0) - (g.keys.has("KeyW") || g.keys.has("ArrowUp") ? 1 : 0);
      const pushingOut = !gliding && ix * nx + iy * ny > 0.55 && minDist <= 34;
      this.edgePush = pushingOut ? this.edgePush + dt : Math.max(0, this.edgePush - dt * 3);
    } else {
      this.edgeWarn = null;
      this.edgePush = 0;
    }
  }

  // Draws hero plunging into abyss then warping back to edge during playerFall!
  drawHeroOverride(ctx, isBloom) {
    const pf = this.playerFall;
    if (!pf) return false;
    const k = clamp(pf.t / pf.dur, 0, 1);
    ctx.save();
    if (k < 0.72) {
      const u = k / 0.72;
      const sc = Math.max(0.15, 1 - u * 0.85);
      const px = pf.fallX + pf.vx * u * 0.42;
      const py = pf.fallY + pf.vy * u * 0.42 + u * 44;
      ctx.globalAlpha = 1 - u * 0.85;
      ctx.translate(px, py);
      ctx.rotate(u * 8);
      ctx.fillStyle = "#38f2ff";
      ctx.beginPath(); ctx.arc(0, 0, 16 * sc, 0, TAU); ctx.fill();
      ctx.strokeStyle = "#ff5a78";
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (!isBloom) {
      const u = (k - 0.72) / 0.28;
      ctx.strokeStyle = "#5ef2c2";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(pf.edgeX, pf.edgeY, 34 * (1 - u * 0.55), 0, TAU); ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.globalAlpha = u;
      ctx.beginPath(); ctx.arc(pf.edgeX, pf.edgeY, 14 * u, 0, TAU); ctx.fill();
    }
    ctx.restore();
    return true;
  }

  drawBelow(ctx, t) {
    ctx.save();
    // 1. Tumbling enemies plunging into the glowing neon abyss below the deck!
    for (const f of this.falls) {
      const k = clamp(f.t / f.dur, 0, 1);
      const sc = Math.max(0.12, 1 - k * 0.88);
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.translate(f.x, f.y + k * 46);
      ctx.rotate(k * 9.5);
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(0, 0, f.r * sc, 0, TAU); ctx.fill();
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Pulsing Abyss Rim Warning Arc + Danger Chevrons right beside the drop-off!
    const ew = this.edgeWarn;
    if (ew) {
      const p = this.game.player;
      const ang = Math.atan2(ew.ny, ew.nx);
      const pulse = 0.62 + Math.sin(t * 10) * 0.28;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      // Glowing crimson-amber warning arc facing the drop-off
      ctx.strokeStyle = `rgba(255, 92, 118, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 4.5;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, ew.dist - 4, -0.78, 0.78);
      ctx.stroke();
      ctx.setLineDash([]);
      // Three bold animated warning chevrons pointing toward the cliff edge!
      const shift = (Math.sin(t * 9) + 1) * 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const offset of [-0.46, 0, 0.46]) {
        const rx = Math.cos(offset) * (ew.dist + 5 + shift);
        const ry = Math.sin(offset) * (ew.dist + 5 + shift);
        ctx.strokeStyle = "rgba(8, 10, 20, 0.85)";
        ctx.lineWidth = 6.2;
        ctx.beginPath();
        ctx.moveTo(rx - 6, ry - 7); ctx.lineTo(rx + 6, ry); ctx.lineTo(rx - 6, ry + 7);
        ctx.stroke();
        ctx.strokeStyle = "#ffe066";
        ctx.lineWidth = 3.4;
        ctx.stroke();
      }
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.42 * pulse;
      ctx.drawImage(glow("#ff5a78"), ew.ax - 44, ew.ay - 44, 88, 88);
      ctx.restore();
    }
    ctx.restore();
  }

  drawAbove() {
    const ew = this.edgeWarn;
    if (!ew) return;
    const p = this.game.player;
    // 牌子放在远离悬崖的一侧，别挡住边缘的箭头
    this.game.prompts.offer({ kind: "danger", brief: 3, text: "边上是深渊，别掉下去", x: p.x - ew.nx * 14, y: ew.ny < -0.3 ? p.y + 78 : p.y - 78, color: "#ffb3c1", cue: "danger", teach: "edge" }); // 箭头一直有，字看过几次就不再出现
  }
}
