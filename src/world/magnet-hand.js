// V0044 磁力手（按住 G 吸引铁箱与磁锁、轻按 G 磁力反推炮弹与发射铁箱；靶场同样可练！）
import { actionLabel, remapKey } from "../settings.js";
import { glow, FONT } from "./city.js";
import { isReady } from "./pacing.js";

const TAU = Math.PI * 2;
const HAND_REACH = 120; // 离铁箱、磁锁这么近，算站在跟前

export const MAG_CRATES_INIT = [
  { id: "crate_harbor_1", x: 920,  y: 1790, lockId: "lock_harbor_1" },
  { id: "crate_harbor_2", x: 1280, y: 1820, lockId: null },
  { id: "crate_market_1", x: 2680, y: 1775, lockId: "lock_market_1" },
  { id: "crate_forge_1",  x: 2825, y: 620,  lockId: "lock_forge_1" },
  { id: "crate_ice_1",    x: 700,  y: 620,  lockId: "lock_ice_1" },
  { id: "crate_core_1",   x: 1640, y: 585,  lockId: null },
];

export const MAG_LOCKS = [
  { id: "lock_harbor_1", name: "雨港磁力货闸", x: 760,  y: 1790, crateId: "crate_harbor_1", reward: "hp",  color: "#c084fc" },
  { id: "lock_market_1", name: "集市磁锁金库", x: 2880, y: 1775, crateId: "crate_market_1", reward: "dmg", color: "#ffb347" },
  { id: "lock_forge_1",  name: "熔炉磁感密闸", x: 2825, y: 830,  crateId: "crate_forge_1",  reward: "hp",  color: "#ff7a2e" },
  { id: "lock_ice_1",    name: "水厂磁力阀锁", x: 700,  y: 760,  crateId: "crate_ice_1",    reward: "dmg", color: "#9be8ff" },
];

export class MagnetHand {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.crates = [];
    this.sandboxCrate = null;
    this.sandboxLock = null;
    this.holdingG = false;
    this.holdTime = 0;
    this.pulledCrate = null;
    this.pulseCd = 0;
    this.waves = [];
    this.resetCityCrates();
    this._bindInput();
    this._bindSandbox();
    window.__STARBLADE_MAGNET__ = this;
  }

  resetCityCrates() {
    this.crates = MAG_CRATES_INIT.map(c => ({ ...c, vx: 0, vy: 0, r: 19, snapped: false, lifted: 0 }));
    this.pulledCrate = null;
  }

  applyOwnedLocks() {
    const unlocked = this.adv?.save?.magLocks || [];
    const p = this.game?.player;
    if (!p) return;
    for (const id of unlocked) {
      const lk = MAG_LOCKS.find(l => l.id === id);
      if (!lk) continue;
      if (lk.reward === "hp") p.maxHp += 5;
      else if (lk.reward === "dmg") p.dmgMult *= 1.025;
    }
    p.hp = p.maxHp;
  }

  _hasHigherPriorityInteract() {
    if (!this.adv.active) return false;
    const w = this.adv;
    if (w.isModalOpen?.()) return true;
    if (w.shop?.open || w.shop?.nearKeeper) return true;
    if (w.dialogue?.open || w.dialogue?.nearNpcId) return true;
    if (w.askGate || w.map?.play?.nearShortcut || w.map?.play?.nearSecret || w.map?.play?.nearSwitch || w.map?.play?.nearGrapple) return true;
    if (w.trialGate?.open || w.trialGate?.nearKind) return true;
    const pl = w.map?.play;
    if (pl?.nearShortcut || pl?.nearSecret || pl?.nearSwitch || (pl?.nearGrapple && w.save.grapple)) return true;
    return false;
  }

  _bindInput() {
    window.addEventListener("keydown", e => {
      if (remapKey(e.code) !== "KeyG" || e.repeat || this.game.mode !== "playing") return;
      if (!this.adv.active && !this.game.sandbox) return;
      if (this.adv.active && (this.adv.blocksCombatInput || this.adv.lesson?.active || this.adv.lesson?.offer)) return; // 木人旁按 G 是练招
      if (this._hasHigherPriorityInteract()) return;
      this.holdingG = true;
      this.holdTime = 0;
      // Instant projectile repulse on G press when enemy shells are threatening nearby!
      const pushed = this.pushProjectiles();
      if (pushed > 0) this.holdingG = false;
    });
    window.addEventListener("keyup", e => {
      if (remapKey(e.code) !== "KeyG" || !this.holdingG) return;
      const wasShort = this.holdTime < 0.24;
      const crate = this.pulledCrate;
      this.holdingG = false;
      this.pulledCrate = null;
      if (this.game.mode !== "playing" || this.game.world?.blocksCombatInput) return;
      if (crate) {
        this.launchCrate(crate);
      } else if (wasShort) {
        this.pulse();
      }
    });
  }

  _bindSandbox() {
    const g = this.game;
    g.events.on("start", d => {
      if (d.kind === "sandbox") {
        this.sandboxCrate = { id: "sb_crate", x: 520, y: 420, vx: 0, vy: 0, r: 19, snapped: false, lifted: 0 };
        this.sandboxLock = { id: "sb_lock", name: "靶场磁锁", x: 920, y: 420, unlocked: false, color: "#c084fc" };
      }
    });
    g.events.on("step", d => {
      if (!this.adv.active && g.sandbox) this.updateSandbox(d.dt);
    });
    g.events.on("draw", d => {
      if (!this.adv.active && g.sandbox && !d.isBloom) this.drawSandbox(d.ctx, g.time);
    });
  }

  // 身边有没有用得上磁力手的：站在跟前的铁箱和磁锁、飞过来的子弹、追着打的人。手柄上没有就改成开地图
  get isOut() { return isReady(this.game, "magnet"); } // 还没轮到它的时候，街上看不见铁箱和六角槽
  get inReach() {
    const g = this.game, p = g.player, near = (o, r) => Math.hypot(o.x - p.x, o.y - p.y) < r, done = this.adv.save.magLocks || [];
    if (g.bullets.some(b => !b.friendly && near(b, 330)) || g.enemies.some(e => e.hp > 0 && e.alert && near(e, 240))) return true;
    return this.adv.map.id === "city" && this.isOut && isReady(g, "sideTools") &&
      (this.crates.some(c => !c.snapped && near(c, HAND_REACH)) || MAG_LOCKS.some(lk => !done.includes(lk.id) && near(lk, HAND_REACH)));
  }
  letGo() { this.holdingG = false; this.pulledCrate = null; } // 不算按过：松手时不推

  // Push enemy shells/bullets back! Returns number of reflected projectiles.
  pushProjectiles() {
    const g = this.game, p = g.player;
    if (this.pulseCd > 0) return 0;
    const aim = p.aimAngle || 0;
    let count = 0;
    for (const b of g.bullets) {
      if (b.friendly) continue;
      const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy);
      if (d > 330) continue;
      const ang = Math.atan2(dy, dx);
      const diff = Math.abs(Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim)));
      if (d > 140 && diff > 1.25) continue;
      const spd = Math.max(660, Math.hypot(b.vx || 0, b.vy || 0) * 1.65);
      const outAng = Math.hypot(dx, dy) > 20 ? ang : aim;
      b.vx = Math.cos(outAng) * spd;
      b.vy = Math.sin(outAng) * spd;
      b.friendly = true;
      b.isCounter = true;
      b.dmg = Math.max(50, Math.round((b.dmg || 20) * 2.4));
      b.color = "#c084fc";
      b.life = Math.max(b.life || 1.5, 2.2);
      count++;
    }
    if (count > 0) {
      this.pulseCd = 0.72;
      this.waves.push({ x: p.x, y: p.y, aim, t: 0, dur: 0.34, r: 310, color: "#c084fc" });
      g.audio?.playParry?.();
      g.vfx?.addShake?.(7);
      g.vfx?.addRing?.(p.x, p.y, 180, "#c084fc", 6, 0.3);
      g.vfx?.addText?.(p.x, p.y - 44, `磁力反推炮弹 ×${count}!`, "#e2b8ff", 20, -46, 0.95);
    }
    return count;
  }

  // Full Magnetic Repulse pulse (pushes shells, launches nearby crate, shoves enemies, triggers adjacent mag-lock bolt!)
  pulse() {
    const g = this.game, p = g.player;
    if (this.pulseCd > 0) return { shells: 0, pushedCrates: 0, unlockedLock: false };
    const shells = this.pushProjectiles();
    const aim = p.aimAngle || 0;
    let pushedCrates = 0, unlockedLock = false;

    const list = this.adv.active ? (this.adv.map.id === "city" ? this.crates : []) : (this.sandboxCrate ? [this.sandboxCrate] : []);
    for (const c of list) {
      if (c.snapped) continue;
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < 210) {
        this.launchCrate(c);
        pushedCrates++;
      }
    }

    // Direct magnetic bolt unlock if standing close to an unlocked Magnetic Lock!
    if (this.adv.active && this.adv.map.id === "city") {
      const done = this.adv.save.magLocks || [];
      for (const lk of MAG_LOCKS) {
        if (done.includes(lk.id)) continue;
        if (Math.hypot(lk.x - p.x, lk.y - p.y) < 135) {
          this.unlockMagLock(lk);
          unlockedLock = true;
          break;
        }
      }
    } else if (this.sandboxLock && !this.sandboxLock.unlocked && Math.hypot(this.sandboxLock.x - p.x, this.sandboxLock.y - p.y) < 135) {
      this.sandboxLock.unlocked = true;
      unlockedLock = true;
      g.audio?.playPickup?.(true);
      g.vfx?.addRing?.(this.sandboxLock.x, this.sandboxLock.y, 120, "#5ef2c2", 6, 0.35);
    }

    // Magnetic shove on nearby light enemies (combos with Abyss Fall!)
    for (const e of g.enemies) {
      if (e.hp <= 0 || e.isBoss || e.isLord || e.knockImmune) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
      if (d > 240) continue;
      const ang = Math.atan2(dy, dx);
      const diff = Math.abs(Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim)));
      if (d > 110 && diff > 1.2) continue;
      e.vx += Math.cos(ang) * 420;
      e.vy += Math.sin(ang) * 420;
      e.hitFlash = Math.max(e.hitFlash || 0, 0.14);
      e._abyssKnockedUntil = g.time + 0.5;
    }

    if (shells === 0) {
      this.pulseCd = 0.72;
      this.waves.push({ x: p.x, y: p.y, aim, t: 0, dur: 0.32, r: 285, color: "#c084fc" });
      g.audio?.playDash?.(true);
      g.vfx?.addRing?.(p.x, p.y, 145, "#c084fc", 5, 0.28);
    }
    return { shells, pushedCrates, unlockedLock };
  }

  launchCrate(c) {
    const g = this.game, p = g.player;
    const ang = p.aimAngle || Math.atan2(c.y - p.y, c.x - p.x);
    c.vx = Math.cos(ang) * 640;
    c.vy = Math.sin(ang) * 640;
    c.lifted = 0;
    this.waves.push({ x: p.x, y: p.y, aim: ang, t: 0, dur: 0.28, r: 220, color: "#c084fc" });
    g.audio?.playWallSlam?.();
    g.vfx?.spawnSparks?.(c.x, c.y, 14, "#c084fc", ang, 1.2, 100, 260);
    g.vfx?.addText?.(c.x, c.y - 30, "磁力推射铁箱!", "#e2b8ff", 17, -38, 0.75);
  }

  unlockMagLock(lk, snappedCrate = null) {
    const w = this.adv, g = this.game, p = g.player;
    if ((w.save.magLocks || []).includes(lk.id)) return false;
    if (snappedCrate) {
      snappedCrate.x = lk.x; snappedCrate.y = lk.y;
      snappedCrate.vx = 0; snappedCrate.vy = 0;
      snappedCrate.snapped = true;
    }
    let rewardText = "";
    if (lk.reward === "hp") {
      p.maxHp += 5; p.hp = Math.min(p.maxHp, p.hp + 30);
      rewardText = "永久最大生命 +5 · 星尘 +50✦";
    } else {
      p.dmgMult *= 1.025;
      rewardText = "永久斩击伤害 +2.5% · 星尘 +50✦";
    }
    w.earn(50, save => { save.magLocks = [...(save.magLocks || []), lk.id]; });
    g.audio?.playSynergy?.();
    g.vfx?.addShake?.(8);
    g.vfx?.addRing?.(lk.x, lk.y, 155, "#5ef2c2", 7, 0.44);
    g.vfx?.spawnSparks?.(lk.x, lk.y, 26, "#c084fc", null, TAU, 100, 300);
    g.vfx?.addText?.(lk.x, lk.y - 42, `${lk.name}已解锁!`, "#5ef2c2", 20, -44, 1.25);
    g.ui?.showToast?.("磁铁槽打开了", rewardText, "#5ef2c2");
    return true;
  }

  _findPullCrate(list) {
    const p = this.game.player;
    let best = null, bestD = 385;
    for (const c of list) {
      if (c.snapped) continue;
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  _stepCrates(list, dt, isCity) {
    const g = this.game, p = g.player, map = isCity ? this.adv.map : null;
    const doneLocks = isCity ? (this.adv.save.magLocks || []) : [];

    // Magnetic attraction while holding G!
    if (this.holdingG) {
      this.holdTime += dt;
      if (!this.pulledCrate || this.pulledCrate.snapped) this.pulledCrate = this._findPullCrate(list);
      const c = this.pulledCrate;
      if (c) {
        const tx = p.x + Math.cos(p.aimAngle || 0) * 64;
        const ty = p.y + Math.sin(p.aimAngle || 0) * 64;
        const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy);
        c.lifted = Math.min(1, c.lifted + dt * 6);
        if (d > 8) {
          const pullSpd = Math.min(390, d * 6.5);
          c.vx = (dx / d) * pullSpd;
          c.vy = (dy / d) * pullSpd;
        } else {
          c.vx *= 0.6; c.vy *= 0.6;
        }
      }
    } else {
      for (const c of list) c.lifted = Math.max(0, c.lifted - dt * 5);
    }

    for (const c of list) {
      if (c.snapped) continue;
      const spd = Math.hypot(c.vx, c.vy);
      if (spd > 2) {
        const nx = c.x + c.vx * dt, ny = c.y + c.vy * dt;
        const ok = !map || map.walkable(nx, ny, c.r);
        if (ok) {
          c.x = nx; c.y = ny;
        } else {
          if (map && map.walkable(nx, c.y, c.r)) { c.x = nx; c.vy *= -0.3; }
          else if (map && map.walkable(c.x, ny, c.r)) { c.y = ny; c.vx *= -0.3; }
          else { c.vx *= -0.35; c.vy *= -0.35; }
        }
        if (!this.holdingG || c !== this.pulledCrate) {
          const drag = Math.exp(-4.6 * dt);
          c.vx *= drag; c.vy *= drag;
        }
        // Launched crate smashes enemies!
        if (spd > 240) {
          for (const e of g.enemies.slice()) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - c.x, e.y - c.y) <= e.r + c.r + 8) {
              const a = Math.atan2(c.vy, c.vx);
              g.damageEnemy(e, 110, true, Math.cos(a) * 520, Math.sin(a) * 520, true);
              g.audio?.playWallSlam?.();
              g.vfx?.spawnSparks?.(e.x, e.y, 16, "#c084fc");
              c.vx *= 0.35; c.vy *= 0.35;
              break;
            }
          }
        }
      }

      // Check snapping onto paired Magnetic Lock!
      if (isCity) {
        for (const lk of MAG_LOCKS) {
          if (doneLocks.includes(lk.id)) continue;
          if (Math.hypot(c.x - lk.x, c.y - lk.y) < 52) {
            if (this.pulledCrate === c) this.pulledCrate = null;
            this.unlockMagLock(lk, c);
            break;
          }
        }
      } else if (this.sandboxLock && !this.sandboxLock.unlocked && Math.hypot(c.x - this.sandboxLock.x, c.y - this.sandboxLock.y) < 52) {
        this.sandboxLock.unlocked = true;
        c.x = this.sandboxLock.x; c.y = this.sandboxLock.y; c.vx = 0; c.vy = 0; c.snapped = true;
        if (this.pulledCrate === c) this.pulledCrate = null;
        g.audio?.playSynergy?.();
        g.vfx?.addRing?.(this.sandboxLock.x, this.sandboxLock.y, 130, "#5ef2c2", 6, 0.4);
      }
    }
  }

  _tickWaves(dt) {
    if (this.pulseCd > 0) this.pulseCd = Math.max(0, this.pulseCd - dt);
    for (let i = this.waves.length - 1; i >= 0; i--) {
      this.waves[i].t += dt;
      if (this.waves[i].t >= this.waves[i].dur) this.waves.splice(i, 1);
    }
  }

  update(dt) {
    this._tickWaves(dt);
    if (this.adv.map.id === "city" && this.isOut) this._stepCrates(this.crates, dt, true);
  }

  updateSandbox(dt) {
    this._tickWaves(dt);
    if (this.sandboxCrate) this._stepCrates([this.sandboxCrate], dt, false);
  }

  drawBelow(ctx, t) {
    if (this.adv.map.id !== "city" || !this.isOut) return;
    const v = this.adv.view, doneLocks = this.adv.save.magLocks || [];
    ctx.save();
    for (const lk of MAG_LOCKS) {
      if (!v.sees(lk.x, lk.y, 260)) continue;
      const unlocked = doneLocks.includes(lk.id);
      const focus = !unlocked && (this.pulledCrate?.id === lk.crateId ||
        (isReady(this.game, "sideTools") && Math.hypot(this.game.player.x - lk.x, this.game.player.y - lk.y) < 200));
      const col = unlocked ? "#3a6258" : focus ? "#c084fc" : "#2e374d";
      // Only link the crate while the socket is relevant.
      if (focus) {
        const cr = this.crates.find(c => c.id === lk.crateId);
        if (cr && !cr.snapped) {
          ctx.strokeStyle = "rgba(192, 132, 252, 0.38)";
          ctx.lineWidth = 2.0;
          ctx.setLineDash([8, 8]);
          ctx.beginPath(); ctx.moveTo(lk.x, lk.y); ctx.lineTo(cr.x, cr.y); ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      // Hexagonal recessed iron floor socket (quiet dark steel when far, illuminates in violet only when usable nearby)
      ctx.save();
      ctx.translate(lk.x, lk.y);
      ctx.scale(1, 0.62);
      ctx.fillStyle = unlocked ? "rgba(16, 36, 34, 0.72)" : focus ? "rgba(28, 16, 44, 0.85)" : "rgba(14, 19, 32, 0.78)";
      ctx.strokeStyle = col;
      ctx.lineWidth = focus ? 2.4 : 1.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = i * (TAU / 6) + Math.PI / 6;
        const px = Math.cos(a) * 26, py = Math.sin(a) * 26;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.rotate(focus ? t * 1.8 : -0.4);
      ctx.strokeStyle = focus ? "#d8a8ff" : "rgba(62,76,104,0.45)";
      ctx.lineWidth = focus ? 2.2 : 1.3;
      ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU * 0.72); ctx.stroke();
      ctx.restore();
      if (!focus) continue;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.22 + Math.sin(t * 4.5 + lk.x) * 0.06;
      ctx.drawImage(glow(col), lk.x - 46, lk.y - 46, 92, 92);
      ctx.restore();
    }
    // A magnetic crate is a ground object. Draw the body before actors and
    // their attack warnings, but keep the live tractor beam above them.
    for (const c of this.crates) {
      if (v.sees(c.x, c.y, 180)) this._drawCrate3D(ctx, v, c, t);
    }
    ctx.restore();
  }

  _drawCrate3D(ctx, v, c, t) {
    const p = this.game.player;
    const focus = !v || c.lifted > 0.05 || (!c.snapped && isReady(this.game, "sideTools") &&
      Math.hypot(p.x - c.x, p.y - c.y) < 200);
    const zBase = c.lifted * 16;
    const half = 18, h = 28;
    const x0 = c.x - half, x1 = c.x + half, y0 = c.y - half, y1 = c.y + half;
    // Shadow shrinks slightly when lifted by magnet beam
    ctx.fillStyle = "rgba(0,0,0,0.48)";
    ctx.fillRect(x0 - 3, y0 + 2, half * 2 + 6, half * 2 + 5);

    const pt = v ? (x, y, z) => v.point(x, y, z) : (x, y, z) => [x, y - z * 0.5, 1];
    const bL = pt(x0, y1, zBase), bR = pt(x1, y1, zBase);
    const tL = pt(x0, y1 - h, zBase + 22), tR = pt(x1, y1 - h, zBase + 22);
    const topBL = pt(x0, y0 - h, zBase + 22), topBR = pt(x1, y0 - h, zBase + 22);

    // Front dark-steel industrial face (quiet matte iron when idle; lights up coil & indicator only when focus/usable)
    ctx.fillStyle = c.snapped ? "#193432" : "#182030";
    ctx.beginPath(); ctx.moveTo(bL[0], bL[1]); ctx.lineTo(bR[0], bR[1]); ctx.lineTo(tR[0], tR[1]); ctx.lineTo(tL[0], tL[1]); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = c.snapped ? "#3b6662" : focus ? "#6c7c98" : "#070b14";
    ctx.lineWidth = 1.5; ctx.stroke();

    // 顶面：暗钢板包边与凹槽磁环（平时压暗融入街景，走近可用时才亮紫环）
    const accent = c.snapped ? "#468a7c" : focus ? "#c084fc" : "#2f3a52", at = (u, v2) => [tL[0] + (tR[0] - tL[0]) * u + (topBL[0] - tL[0]) * v2, tL[1] + (tR[1] - tL[1]) * u + (topBL[1] - tL[1]) * v2];
    const face = (inset, fill) => { ctx.fillStyle = fill; ctx.beginPath(); for (const [u, v2] of [[inset, inset], [1 - inset, inset], [1 - inset, 1 - inset], [inset, 1 - inset]]) ctx.lineTo(...at(u, v2)); ctx.closePath(); ctx.fill(); };
    face(0, "#070b14"); face(0.05, focus ? "#3a4862" : "#252f42"); face(0.16, c.snapped ? "#1d3e3a" : focus ? "#283348" : "#1c2434");
    ctx.fillStyle = focus ? "#9eb2cc" : "#3a4860"; for (const [u, v2] of [[0.11, 0.11], [0.89, 0.11], [0.11, 0.89], [0.89, 0.89]]) { const q = at(u, v2); ctx.beginPath(); ctx.arc(q[0], q[1], 1.4, 0, Math.PI * 2); ctx.fill(); }
    const mid = at(0.5, 0.5);
    ctx.save(); ctx.translate(mid[0], mid[1]); ctx.scale(1, 0.68);
    ctx.lineWidth = 3.6; ctx.strokeStyle = "#080c16"; ctx.beginPath(); ctx.arc(0, 0, 8.2, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = focus ? 2.4 : 1.4; ctx.strokeStyle = accent; ctx.stroke();
    ctx.restore();
    // 正面：平时是低调暗铁加强筋，走近可用时才亮出克制警示条
    ctx.save(); ctx.beginPath(); ctx.moveTo(bL[0], bL[1]); ctx.lineTo(bR[0], bR[1]); ctx.lineTo(tR[0], tR[1]); ctx.lineTo(tL[0], tL[1]); ctx.closePath(); ctx.clip();
    const bandY = (bL[1] + tL[1]) / 2;
    ctx.fillStyle = "#101624"; ctx.fillRect(tL[0] - 4, bandY - 4, tR[0] - tL[0] + 8, 8);
    if (focus) {
      ctx.fillStyle = "rgba(218, 174, 78, 0.72)";
      for (let i = -1; i < 7; i++) { const sx = tL[0] + i * 10; ctx.beginPath(); ctx.moveTo(sx, bandY + 4); ctx.lineTo(sx + 4.5, bandY + 4); ctx.lineTo(sx + 9.5, bandY - 4); ctx.lineTo(sx + 5, bandY - 4); ctx.fill(); }
    } else {
      ctx.fillStyle = "#263146"; ctx.fillRect(tL[0] + 4, bandY - 1.5, tR[0] - tL[0] - 8, 3);
    }
    ctx.restore();

    if (c.lifted > 0.05) {
      const midX = (tL[0] + topBR[0]) * 0.5, midY = (tL[1] + topBR[1]) * 0.5;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.72 + Math.sin(t * 14) * 0.2;
      ctx.drawImage(glow("#c084fc"), midX - 54, midY - 54, 108, 108);
      ctx.restore();
    }
  }

  _drawTractorBeam(ctx, x1, y1, x2, y2, t) {
    ctx.save();
    ctx.strokeStyle = "rgba(192, 132, 252, 0.42)";
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

    // Pulsing magnetic attraction rings travelling from crate -> player!
    const dx = x1 - x2, dy = y1 - y2, d = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    for (let i = 0; i < 4; i++) {
      const u = ((t * 2.2 + i / 4) % 1);
      const rx = x2 + dx * u, ry = y2 + dy * u;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(ang);
      ctx.strokeStyle = "#e2b8ff";
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = Math.sin(u * Math.PI);
      ctx.beginPath(); ctx.ellipse(0, 0, 6, 15 * (1 - u * 0.3), 0, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
  }

  _drawWaves(ctx) {
    for (const wv of this.waves) {
      const k = wv.t / wv.dur;
      const rad = 36 + wv.r * (1 - Math.pow(1 - k, 2));
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.strokeStyle = wv.color;
      ctx.lineWidth = 10 * (1 - k * 0.6);
      ctx.beginPath(); ctx.arc(wv.x, wv.y, rad, wv.aim - 1.1, wv.aim + 1.1); ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(wv.x, wv.y, rad - 4, wv.aim - 0.95, wv.aim + 0.95); ctx.stroke();
      ctx.restore();
    }
  }

  drawAbove(ctx, t) {
    const p = this.game.player, v = this.adv.view;
    ctx.save();
    if (this.adv.map.id === "city" && this.isOut) {
      const doneLocks = this.adv.save.magLocks || [];
      // Tractor beam when holding G!
      if (this.pulledCrate) {
        this._drawTractorBeam(ctx, p.x, p.y, this.pulledCrate.x, this.pulledCrate.y - 12, t);
      }
      // Clean contextual pill on nearby unlocked Magnetic Lock
      for (const lk of MAG_LOCKS) {
        if (doneLocks.includes(lk.id) || !v.sees(lk.x, lk.y, 200)) continue;
        if (Math.hypot(p.x - lk.x, p.y - lk.y) < HAND_REACH && isReady(this.game, "sideTools")) {
          const msg = "磁铁槽 · 按住 G 把铁箱吸过来推进去";
          this.game.prompts.offer({ kind: "use", text: msg, x: lk.x, y: lk.y + 49, color: "#e8c8ff" });
        }
      }
    }
    this._drawWaves(ctx);
    ctx.restore();
  }

  drawSandbox(ctx, t) {
    const p = this.game.player;
    ctx.save();
    if (this.sandboxLock) {
      const lk = this.sandboxLock;
      ctx.fillStyle = lk.unlocked ? "rgba(18,48,42,0.8)" : "rgba(32,16,48,0.85)";
      ctx.strokeStyle = lk.unlocked ? "#5ef2c2" : "#c084fc";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(lk.x, lk.y, 26, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.font = `800 12px ${FONT}`; ctx.textAlign = "center"; ctx.fillStyle = "#e8c8ff";
      ctx.fillText(lk.unlocked ? "磁锁已开" : `靶场磁锁(吸箱/${actionLabel("interact")})`, lk.x, lk.y + 42);
    }
    if (this.sandboxCrate) this._drawCrate3D(ctx, null, this.sandboxCrate, t);
    if (this.pulledCrate) this._drawTractorBeam(ctx, p.x, p.y, this.pulledCrate.x, this.pulledCrate.y - 10, t);
    this._drawWaves(ctx);
    ctx.restore();
  }
}
