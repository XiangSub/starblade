import { RECALL } from "../content/chakram-recall.js";
import { fadeDecoy } from "./dodge-styles.js";
import { blocksWave } from "../content/warden-wall.js";
// V0096 子弹对象池、弹道更新、地雷、地形道具与磁吸掉落（从 src/game.js 拆分）
import { bowOnArrowHit, bowOnArrowWall } from "../content/bow.js";
import { hitGuard } from "../finisher.js";

function turnBowReturn(b, p) {
  b.bowReturning = true;
  b.hitSet?.clear();
  const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1;
  const sp = Math.max(560, Math.hypot(b.vx, b.vy) || 0);
  b.vx = dx / d * sp; b.vy = dy / d * sp; b.angle = Math.atan2(b.vy, b.vx);
}

export function createPooledBullet() {
  const b = {
    x: 0, y: 0, vx: 0, vy: 0,
    r: 7.5, dmg: 10, color: "#ff3b6b",
    friendly: false, gold: false, life: 0, angle: 0,
    pierce: undefined, hitSet: undefined,
    isChakram: undefined, spin: undefined, outTimer: undefined, returning: undefined, recalled: undefined,
    __caughtByMastery: undefined, __masteryChecked: undefined,
    isWave: undefined, zapAcc: undefined,
    homing: undefined, isCounter: undefined,
    isBowArrow: undefined, bowType: undefined, bowReturning: undefined,
    grazed: undefined,
  };
  Object.defineProperty(b, "_pooled", { value: true, enumerable: false });
  Object.defineProperty(b, "_hitSet", { value: new Set(), enumerable: false });
  return b;
}

export function resetPooledBullet(b) {
  b.x = 0; b.y = 0; b.vx = 0; b.vy = 0;
  b.r = 7.5; b.dmg = 10; b.color = "#ff3b6b";
  b.friendly = false; b.gold = false; b.life = 0; b.angle = 0;
  b.pierce = undefined;
  b.isIceWallPellet = undefined;
  b._lowSlideDucked = undefined;
  b.mirrorBounces = undefined;
  b._mirrorCd = undefined;
  b._mirrorOriginX = undefined;
  b._mirrorOriginY = undefined;
  b.isMirrorShot = undefined;
  b.isFrostSniperShot = undefined;
  b.sniperBounce = undefined;
  if (b._hitSet && b._hitSet.size) b._hitSet.clear();
  b.hitSet = undefined;
  b.isChakram = undefined; b.spin = undefined; b.outTimer = undefined; b.returning = undefined; b.recalled = undefined;
  b.__caughtByMastery = undefined; b.__masteryChecked = undefined; // 不清掉的话，回收再用的回旋刃接住了也不算
  b.isWave = undefined; b.zapAcc = undefined;
  b.homing = undefined; b.isCounter = undefined;
  b.isBowArrow = undefined; b.bowType = undefined; b.bowReturning = undefined;
  b.grazed = undefined;
}

export const bulletMethods = {
  _removeBullet(idx) {
    const b = this.bullets[idx];
    this.bullets.splice(idx, 1);
    if (b && b._pooled) this.bulletPool.release(b);
    return b;
  },

  _clearBullets() {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (b && b._pooled) this.bulletPool.release(b);
    }
    this.bullets.length = 0;
  },

  spawnBullet(x, y, angle, speed, dmg, color = "#ff3b6b", r = 7.5, friendly = false, gold = false) {
    const b = this.bulletPool.acquire();
    b.x = x; b.y = y;
    b.vx = Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
    b.r = r; b.dmg = dmg; b.color = color;
    b.friendly = friendly; b.gold = gold;
    b.life = 3.4;
    b.angle = angle;
    this.bullets.push(b);
  },

  _updateMines(dt) {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      m.timer -= dt;
      if (m.timer <= 0) {
        this.mines.splice(i, 1);
        this.audio.playKill(false);
        this.vfx.addRing(m.x, m.y, m.r, "#38f2ff", 7, 0.34);
        this.vfx.spawnSparks(m.x, m.y, 24, "#38f2ff");
        this.vfx.addShake(9);
        for (const e of this.enemies.slice().reverse()) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - m.x, e.y - m.y) <= m.r + e.r) {
            const a = Math.atan2(e.y - m.y, e.x - m.x);
            this.damageEnemy(e, m.dmg, false, Math.cos(a) * 440, Math.sin(a) * 440, false);
          }
        }
        for (const br of this.barrels.slice().reverse()) {
          if (br.hp <= 0) continue;
          if (Math.hypot(br.x - m.x, br.y - m.y) <= m.r + 18) this.detonateBarrel(br);
        }
      }
    }
  },

  _updateTerrainAndExtras(dt) {
    const p = this.player;
    for (const pl of this.pillars) {
      if (pl.hitFlash > 0) pl.hitFlash = Math.max(0, pl.hitFlash - dt);
    }
    for (const br of this.barrels) {
      if (br.hitFlash > 0) br.hitFlash = Math.max(0, br.hitFlash - dt);
    }

    // 1. Blaze Trail Fire Hazards
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i];
      hz.life -= dt;
      if (hz.life <= 0) { this.hazards.splice(i, 1); continue; }
      hz.tickAcc += dt;
      if (hz.tickAcc >= 0.34) {
        hz.tickAcc = 0;
        for (const e of this.enemies.slice().reverse()) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - hz.x, e.y - hz.y) <= hz.r + e.r) {
            e.burnTimer = 1.6;
            this.damageEnemy(e, hz.dmg, false, 0, 0, false);
          }
        }
      }
    }

    // 2. Holo Decoy Taunt Clones -> EMP detonation!
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      d.timer -= dt;
      if (d.timer <= 0) {
        this.decoys.splice(i, 1);
        if (d.quiet) { fadeDecoy(this, d); continue; }
        this.audio.playLightning();
        this.vfx.addRing(d.x, d.y, d.r, "#38f2ff", 7, 0.34);
        this.vfx.spawnSparks(d.x, d.y, 24, "#38f2ff");
        this.vfx.addShake(10);
        for (const e of this.enemies.slice().reverse()) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - d.x, e.y - d.y) <= d.r + e.r) {
            e.stunTimer = Math.max(e.stunTimer, 0.9);
            const a = Math.atan2(e.y - d.y, e.x - d.x);
            this.damageEnemy(e, d.dmg, true, Math.cos(a) * 420, Math.sin(a) * 420, false);
          }
        }
      }
    }

    // 3. Orbiting Plasma Blades (slices nearby enemies & shreds normal enemy bullets!)
    if (p.mods.orbitBlades > 0) {
      const count = Math.min(6, 1 + p.mods.orbitBlades);
      const speed = p.synergies.has("orbital_storm") ? 7.4 : 4.1;
      p.orbitAngle += dt * speed;
      const orbitR = 76;
      for (const [id, t] of p.orbitHitTimers.entries()) {
        if (t - dt <= 0) p.orbitHitTimers.delete(id);
        else p.orbitHitTimers.set(id, t - dt);
      }
      for (let k = 0; k < count; k++) {
        const a = p.orbitAngle + (k / count) * Math.PI * 2;
        const bx = p.x + Math.cos(a) * orbitR;
        const by = p.y + Math.sin(a) * orbitR;
        // Shred non-gold enemy bullets
        for (let bIdx = this.bullets.length - 1; bIdx >= 0; bIdx--) {
          const b = this.bullets[bIdx];
          if (!b.friendly && !b.gold && Math.hypot(b.x - bx, b.y - by) <= 22 + b.r) {
            this.vfx.spawnSparks(b.x, b.y, 6, "#38f2ff");
            this._removeBullet(bIdx);
          }
        }
        // Slice nearby enemies
        const orbitHits = this.enemyGrid.queryRadius(bx, by, 24, this._orbitBuf);
        for (let oi = orbitHits.length - 1; oi >= 0; oi--) {
          const e = orbitHits[oi];
          if (e.hp <= 0) continue;
          if (p.orbitHitTimers.has(e.id)) continue;
          const dx = e.x - bx, dy = e.y - by, rad = 24 + e.r;
          if (dx * dx + dy * dy <= rad * rad) {
            p.orbitHitTimers.set(e.id, 0.28);
            const ka = Math.atan2(e.y - p.y, e.x - p.x);
            this.damageEnemy(e, Math.round((16 + p.mods.orbitBlades * 8) * p.dmgMult), false, Math.cos(ka) * 180, Math.sin(ka) * 180, false);
          }
        }
      }
    }

    // 4. Magnetic Star Shards & HP Cores
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      if (pk.life <= 0) { this.pickups.splice(i, 1); continue; }
      const dx = p.x - pk.x, dy = p.y - pk.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 220) {
        const pull = 780 * (1 - dist / 260) + 260;
        pk.vx += ((dx / dist) * pull - pk.vx) * Math.min(1, dt * 11);
        pk.vy += ((dy / dist) * pull - pk.vy) * Math.min(1, dt * 11);
      } else {
        pk.vx *= Math.exp(-5 * dt);
        pk.vy *= Math.exp(-5 * dt);
      }
      pk.x = Math.max(20, Math.min(this.arenaW - 20, pk.x + pk.vx * dt));
      pk.y = Math.max(20, Math.min(this.arenaH - 20, pk.y + pk.vy * dt));
      if (dist < p.r + 18) {
        this.pickups.splice(i, 1);
        const val = Number.isFinite(pk.val) && pk.val > 0 ? pk.val : (pk.kind === "shard" ? 3 : 16);
        if (pk.kind === "shard") {
          this.runShards += val;
          this.meta.addShards(val);
          this.audio.playPickup(false);
          this.vfx.spawnSparks(pk.x, pk.y, 6, "#f5c451");
        } else {
          p.hp = Math.min(p.maxHp, p.hp + val);
          this.audio.playPickup(true);
          this.vfx.addText(p.x, p.y - 30, `+${val} 生命`, "#1ed760", 16, -54, 0.72);
        }
      }
    }
  },

  _updateBullets(dt) {
    // Share snapshots across all friendly projectiles this frame.
    let targets, barrels;
    const p = this.player;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (!b) continue; // 刚才那一发打过了道场的一课，场上的子弹已经清掉了
      b.life -= dt;
      if (b.life <= 0) { this._removeBullet(i); continue; }

      // Homing golden parried counter-shots
      if (b.homing && b.friendly) {
        const t = this._nearestEnemy(b.x, b.y);
        if (t) {
          const desired = Math.atan2(t.y - b.y, t.x - b.x);
          const cur = Math.atan2(b.vy, b.vx);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const next = cur + diff * Math.min(1, dt * 8.5);
          const spd = Math.hypot(b.vx, b.vy);
          b.vx = Math.cos(next) * spd;
          b.vy = Math.sin(next) * spd;
          b.angle = next;
        }
      }

      // Boomerang Phase Chakram return curve!
      if (b.isChakram) {
        b.spin = (b.spin || 0) + dt * 22;
        if (!b.returning) {
          b.outTimer -= dt;
          b.vx *= Math.exp(-2.8 * dt);
          b.vy *= Math.exp(-2.8 * dt);
          if (b.outTimer <= 0) {
            b.returning = true;
            b.hitSet?.clear(); // Slice every enemy a 2nd time on the way back!
            this.vfx.addRing(b.x, b.y, 44, b.color, 3, 0.16);
          }
        } else {
          const rx = p.x - b.x, ry = p.y - b.y;
          const rd = Math.hypot(rx, ry) || 1;
          if (rd < 36) {
            this.vfx.spawnSparks(p.x, p.y, 6, b.color);
            this._removeBullet(i);
            continue;
          }
          const back = b.recalled ? RECALL.speed : 1020, turn = Math.min(1, dt * (b.recalled ? 20 : 8.5));
          b.vx += ((rx / rd) * back - b.vx) * turn;
          b.vy += ((ry / rd) * back - b.vy) * turn;
        }
      }

      const fromX = b.x, fromY = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.isWave && blocksWave(this, b, fromX, fromY)) {
        this._removeBullet(i);
        continue;
      }
      if (b.x < 10 || b.x > this.arenaW - 10 || b.y < 10 || b.y > this.arenaH - 10) {
        if (b.isChakram) {
          if (b.x < 10 || b.x > this.arenaW - 10) { b.x = Math.max(12, Math.min(this.arenaW - 12, b.x)); b.vx *= -0.7; }
          if (b.y < 10 || b.y > this.arenaH - 10) { b.y = Math.max(12, Math.min(this.arenaH - 12, b.y)); b.vy *= -0.7; }
          b.returning = true;
          b.hitSet?.clear();
          this.vfx.spawnSparks(b.x, b.y, 8, b.color);
        } else if (b.isBowArrow && b.bowType === "return") {
          b.x = Math.max(12, Math.min(this.arenaW - 12, b.x));
          b.y = Math.max(12, Math.min(this.arenaH - 12, b.y));
          turnBowReturn(b, p);
          this.vfx.spawnSparks(b.x, b.y, 5, b.color);
        } else {
          if (b.isBowArrow) {
            const wx = Math.max(12, Math.min(this.arenaW - 12, b.x));
            const wy = Math.max(12, Math.min(this.arenaH - 12, b.y));
            bowOnArrowWall(this, b, wx, wy);
          }
          this.vfx.spawnSparks(b.x, b.y, 5, b.color);
          this._removeBullet(i);
          continue;
        }
      }

      if (this.world?.solid(b.x, b.y)) {
        if (b.isBowArrow && b.bowType === "return") {
          turnBowReturn(b, p);
          this.vfx.spawnSparks(b.x, b.y, 6, b.color);
          continue;
        }
        if (b.isBowArrow) {
          bowOnArrowWall(this, b, b.x, b.y);
          this.vfx.spawnSparks(b.x, b.y, 6, b.color);
          this._removeBullet(i);
          continue;
        }
        this.vfx.spawnSparks(b.x, b.y, 6, b.color);
        if (!b.isChakram) { this._removeBullet(i); continue; }
        b.returning = true;
        b.hitSet?.clear();
      }

      // SYNERGY: Thunder-Wave (lightning + wave) zaps nearby enemies as the blade wave flies!
      if (b.isWave && p.synergies.has("thunder_wave")) {
        b.zapAcc = (b.zapAcc || 0) + dt;
        if (b.zapAcc >= 0.085) {
          b.zapAcc = 0;
          const t = this._nearestEnemy(b.x, b.y, 170);
          if (t) {
            this.vfx.addBolt(b.x, b.y, t.x, t.y, "#38f2ff", 3, 0.16);
            this.audio.playLightning();
            this.damageEnemy(t, Math.round(22 * p.dmgMult), false, 0, 0, false);
          }
        }
      }

      // 冰弦箭插柱：无论是否完美穿透，撞柱都留在柱面上等待踢爆
      if (b.isBowArrow) {
        let arrowPillarHit = false;
        for (const pl of this.pillars) {
          if (Math.hypot(b.x - pl.x, b.y - pl.y) <= pl.r + b.r) {
            pl.hitFlash = 0.12;
            if (b.bowType === "return") {
              turnBowReturn(b, p);
              this.vfx.spawnSparks(b.x, b.y, 6, b.color);
              arrowPillarHit = true;
              break;
            }
            bowOnArrowWall(this, b, b.x, b.y);
            this.vfx.spawnSparks(b.x, b.y, 6, b.color);
            arrowPillarHit = true;
            break;
          }
        }
        if (arrowPillarHit) { if (b.bowType !== "return") this._removeBullet(i); continue; }
      }

      // Cyber Pillars block non-piercing bullets!
      if (!b.pierce) {
        let hitPillar = false;
        for (const pl of this.pillars) {
          if (Math.hypot(b.x - pl.x, b.y - pl.y) <= pl.r + b.r) {
            pl.hitFlash = 0.12;
            this.vfx.spawnSparks(b.x, b.y, 6, b.color);
            hitPillar = true;
            break;
          }
        }
        if (hitPillar) { this._removeBullet(i); continue; }
      }

      if (b.friendly) {
        // Friendly bullets/waves can shoot Volatile Barrels!
        barrels ??= this.barrels.slice().reverse();
        for (const br of barrels) {
          if (br.hp <= 0) continue;
          if (Math.hypot(b.x - br.x, b.y - br.y) <= b.r + br.r) {
            this.hitBarrel(br, 24);
            if (!b.pierce) { b.life = 0; break; }
          }
        }
        if (b.life <= 0) { this._removeBullet(i); continue; }
        const targets = this.enemyGrid.queryRadius(b.x, b.y, b.r, this._bulletHitBuf);
        for (let ti = targets.length - 1; ti >= 0; ti--) {
          const e = targets[ti];
          if (e.hp <= 0) continue;
          if (b.hitSet && b.hitSet.has(e.id)) continue;
          const dx = b.x - e.x, dy = b.y - e.y, rad = b.r + e.r;
          if (dx * dx + dy * dy <= rad * rad) {
            if (b.hitSet) b.hitSet.add(e.id);
            const a = Math.atan2(b.vy, b.vx);
            const arrowCrit = !!b.isBowArrow && this.rollCrit();
            this.damageEnemy(e, arrowCrit ? Math.round(b.dmg * this.player.critMult) : b.dmg, arrowCrit || !!b.isCounter || !!b.isMirrorShot || !!b.cause?.crit, Math.cos(a) * (b.isCounter ? 380 : 160), Math.sin(a) * (b.isCounter ? 380 : 160), !!b.isCounter, false, b.isMirrorShot ? { mirrorShot: true } : b.isBowArrow ? { arrow: b, angle: a } : b.cause || null);
            if (b.isBowArrow) { bowOnArrowHit(this, b, e); this.events.emit("bow:arrow_hit", { arrow: b, enemy: e, first: !b._landed }); b._landed = true; }
            if (b.isIceWallPellet && typeof window !== "undefined") window.__STARBLADE_FREEZE__?.applyFrost?.(e, 28);
            if (b.isCounter) {
              hitGuard(this, e, "counter");
              this.vfx.addRing(b.x, b.y, 76, "#f5c451", 5, 0.28);
              this.vfx.addShake(9);
            }
            if (!b.pierce) { this._removeBullet(i); break; }
          }
        }
      } else {
        if (Math.hypot(b.x - p.x, b.y - p.y) <= b.r + p.r - 2) {
          if (p.parryActive > 0) {
            if (this._resolveParryInstant()) break;
          } else if (p.lowSliding && !b.groundHazard) {
            if (typeof window !== "undefined") window.__STARBLADE_LOW_SLIDE__?.onDuckBullet?.(b);
          } else {
            this._removeBullet(i);
            this.damagePlayer(b.dmg, b.x, b.y);
            if (this.bullets.length < i) break;
          }
        }
      }
    }
  },
};
