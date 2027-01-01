import { chargeBonus, chargeOnHit } from "./ult.js";
import { onAllyDeath, traitDamage } from "../content/elite-traits.js";
import { secondaryDamage } from "./secondary-damage.js";
import { holdLastStand } from "../content/lord-techniques.js";
// V0096 敌人更新、空间分离、伤害击杀、自爆蜂、油桶与激光（从 src/game.js 拆分）
import { renderUnitImage } from "../content/unit-image.js";
import { random } from "../rng.js";
import { createEnemy, updateEnemyAI } from "../enemies.js";
import { hitGuard } from "../finisher.js";

export const enemyMethods = {
  damageEnemy(e, dmg, isCrit, kbX, kbY, triggerChains = false, isBarrelKill = false, cause = null) {
    if (!e || e.hp <= 0) return;
    const p = this.player;
    dmg = this.events.emit("before:hit", { enemy: e, damage: dmg, cause }).damage;
    const bossStaggerMult = e.isBoss && e.staggerTimer > 0 ? 2.5 : 1;
    const thermalProc = p.synergies.has("thermal_shatter") && e.chillTimer > 0 && (triggerChains || e.burnTimer > 0);
    const finalDmg = holdLastStand(this, e, traitDamage(this, e, Math.round(dmg * bossStaggerMult * (thermalProc ? 1.85 : 1))));
    if (finalDmg === 0 && e.standAt !== undefined && !e.stood) return;
    if (e.hp <= finalDmg && this.finale.begin(e, () => this.damageEnemy(e, dmg, isCrit, kbX, kbY, triggerChains, isBarrelKill, cause))) return;
    e.hp -= finalDmg;
    this.events.emit("hit", { enemy: e, damage: finalDmg, isCrit, isBarrelKill, cause });
    e.hitFlash = 0.11;
    if (p.mods.frost > 0) e.chillTimer = 2.8;

    if (!e.knockImmune) {
      e.vx += kbX;
      e.vy += kbY;
    }

    this.audio.playHit(isCrit || bossStaggerMult > 1, this.combo, { style: this.weapon?.style, category: bossStaggerMult > 1 ? "armorBreak" : "hit", x: e.x, y: e.y });
    this._addCombo(1, isCrit ? 7 : 4.5);
    chargeOnHit(this);

    const hitAng = Math.atan2(kbY || e.y - p.y, kbX || e.x - p.x);
    this.vfx.spawnSparks(e.x, e.y, isCrit ? 16 : 9, isCrit ? "#f5c451" : "#38f2ff", hitAng, 1.35, 140, 440);
    if (finalDmg > 0) this.vfx.addText(e.x, e.y - e.r - 8, isCrit ? `${finalDmg}!` : String(finalDmg), bossStaggerMult > 1 ? "#ff8a3d" : isCrit ? "#f5c451" : "#ffffff", isCrit ? 22 : 16, -72, 0.65);

    if (thermalProc) {
      e.chillTimer = 0;
      this.vfx.addRing(e.x, e.y, 145, "#f97316", 7, 0.34);
      this.vfx.addText(e.x, e.y - e.r - 28, "冰火碎裂!", "#f97316", 19, -58, 0.78);
      for (const o of this.enemies.slice().reverse()) {
        if (o.hp <= 0) continue;
        if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) <= 145 + o.r) {
          if (secondaryDamage(this, o, Math.round(finalDmg * 0.65), isBarrelKill)) o.hitFlash = 0.09;
        }
      }
    }

    if (!e.isBoss && e.hp > 0 && p.mods.execute > 0) {
      const thresh = 0.24 + (p.mods.execute - 1) * 0.05;
      if (e.hp / e.maxHp <= thresh) {
        e.hp = 0;
        chargeBonus(this, 4);
        this.audio.playExecute();
        this.vfx.addRing(e.x, e.y, 130, "#f5c451", 7, 0.32);
        this.vfx.addText(e.x, e.y - e.r - 22, "处决!", "#f5c451", 21, -55, 0.85);
        if (p.synergies.has("comet_reaper")) {
          const targets = this.enemies.filter(o => o !== e && o.hp > 0).slice(0, 3);
          for (const t of targets) this._strikeComet(t.x, t.y, Math.round(68 * p.dmgMult));
        }
      }
    }

    if ((triggerChains || isCrit) && p.mods.lightning > 0) {
      this._chainLightning(e, 2 + p.mods.lightning, Math.round((24 + p.mods.lightning * 14) * p.dmgMult));
    }
    if (isCrit && p.mods.comet > 0 && random() < 0.72) {
      this._strikeComet(e.x, e.y, Math.round((46 + p.mods.comet * 24) * p.dmgMult));
    }

    if (e.hp <= 0) this._killEnemy(e, isBarrelKill, cause);
  },

  _chainLightning(origin, jumps, dmg) {
    this.enemyGrid.ensureSynced(this.enemies);
    const visited = new Set([origin.id]);
    let curr = origin;
    let jumped = false;
    for (let j = 0; j < jumps; j++) {
      const best = this.enemyGrid.queryNearest(curr.x, curr.y, 270, other => !visited.has(other.id));
      if (!best) break;
      visited.add(best.id);
      jumped = true;
      this.vfx.addBolt(curr.x, curr.y, best.x, best.y, "#38f2ff", 3.5, 0.24);
      const dealt = secondaryDamage(this, best, dmg);
      if (dealt > 0) best.hitFlash = 0.09;
      if (dealt > 0) this.vfx.addText(best.x, best.y - best.r - 6, String(dealt), "#38f2ff", 15, -60, 0.55);
      curr = best;
    }
    if (jumped) this.audio.playLightning();
  },

  _strikeComet(x, y, dmg) {
    this.vfx.addBeam(x + 65, y - 340, x, y, "#f5c451", 20, 0.26);
    this.vfx.addRing(x, y, 108, "#f5c451", 5, 0.32);
    this.vfx.spawnSparks(x, y, 18, "#f5c451");
    this.enemyGrid.ensureSynced(this.enemies);
    for (const e of this.enemyGrid.queryRadius(x, y, 108, []).reverse()) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - x, e.y - y) <= 108 + e.r) {
        const dealt = secondaryDamage(this, e, dmg);
        if (!dealt) continue;
        e.hitFlash = 0.1;
        this.vfx.addText(e.x, e.y - 24, `★${dealt}`, "#f5c451", 17, -64, 0.6);
      }
    }
  },

  _killEnemy(e, isBarrelKill = false, cause = null) {
    const idx = this.enemies.indexOf(e);
    if (idx < 0) return;
    this.enemies.splice(idx, 1);
    onAllyDeath(this, e);

    if (e.type === "bomber" && (e.state === "arming" || e.parriedBomb)) {
      this._bomberBlast(e.x, e.y, true);
    }

    const p = this.player;
    this.stats.kills++;
    this.streak++;
    this.streakTime = 2;
    this.stats.bestStreak = Math.max(this.stats.bestStreak, this.streak);
    if (this.streak % 3 === 0) {
      const canRefill = p.dashes < p.maxDashes;
      if (canRefill) p.stamina = Math.min(p.maxDashes, p.stamina + 1);
      const bonus = Math.min(500, this.streak * 30);
      this.score += bonus;
      this.vfx.addRing(p.x, p.y, 85, "#77ffcf", 3, 0.24);
      this.vfx.addText(p.x, p.y + 65, canRefill ? "体力 +1 段" : "+" + bonus, "#77ffcf", 16, 38, 0.6);
    }
    if (!this.sandbox) this.meta.addCareerKill(isBarrelKill);

    const mult = 1 + this._gradeIndex() * 0.25;
    this.score += Math.round(e.score * mult);
    this._addCombo(1, e.isBoss ? 60 : e.elite ? 22 : 12);
    chargeBonus(this, e.isBoss ? 100 : e.elite ? 8 : 3);

    if (!this.sandbox) {
      const shardAmt = Math.max(1, Math.round((e.shardDrop || 2) * this.difficulty.shardMult));
      const orbCount = e.replay ? 0 : e.isBoss ? 10 : e.elite ? 4 : 1; // 首领回忆里重打的不给
      const perOrb = Math.max(1, Math.round(shardAmt / orbCount));
      for (let k = 0; k < orbCount; k++) {
        const a = random() * Math.PI * 2;
        const spd = 80 + random() * 140;
        this.pickups.push({
          kind: "shard", x: e.x, y: e.y,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
          val: perOrb, life: 16,
        });
      }
      if (e.elite || random() < 0.11) {
        this.pickups.push({ kind: "heal", x: e.x, y: e.y, vx: (random() - 0.5) * 90, vy: -90, val: 16, life: 16 });
      }
    }

    if (e.elite && e.affix?.id === "splitter" && this.enemies.length < 16) {
      for (let s = -1; s <= 1; s += 2) {
        const sx = Math.max(60, Math.min(this.arenaW - 60, e.x + s * 28));
        const sy = Math.max(60, Math.min(this.arenaH - 60, e.y + s * 16));
        this.enemies.push(createEnemy("rusher", sx, sy, 0.9, { mini: true, speedMult: this.difficulty.speedMult }));
        this.vfx.addRing(sx, sy, 36, "#c084fc", 3, 0.25);
      }
    }

    if (p.mods.vamp > 0) {
      p.killHealCounter++;
      if (p.killHealCounter >= 4) {
        p.killHealCounter = 0;
        p.hp = Math.min(p.maxHp, p.hp + 8 * p.mods.vamp);
        this.vfx.addText(p.x, p.y - 28, `+${8 * p.mods.vamp} 生命`, "#1ed760", 15, -52, 0.7);
      }
    }

    if (p.mods.frost > 0 && e.chillTimer > 0) {
      this.vfx.addRing(e.x, e.y, 130, "#7dd3fc", 6, 0.34);
      for (const o of this.enemies.slice().reverse()) {
        if (o.hp <= 0) continue;
        if (Math.hypot(o.x - e.x, o.y - e.y) <= 130 + o.r) {
          o.chillTimer = 3.0;
          secondaryDamage(this, o, Math.round(28 * p.mods.frost * p.dmgMult));
        }
      }
    }

    this.events.emit("kill", { enemy: e, isBarrelKill });
    this.audio.playKill(e.isBoss);
    // V0085：刀斩沿刀路分成两半滑开；爆炸与其它击杀碎成飞片
    const cleaved = !isBarrelKill && cause && cause.slash;
    if (cleaved) {
      const extent = Math.ceil(e.r * 5);
      const detailed = !this.retroV1 && !this.vfx.soft && this.vfx.quality !== "low" &&
        (this.vfx.deaths.length < 10 || e.isBoss) && (!this.world || this.world.sees(e));
      const image = detailed ? renderUnitImage(e, this.time, extent, e.isBoss ? 448 : 160) : null;
      this.vfx.addDeathCleave(e.x, e.y, cause.angle ?? 0, e.color, Math.max(16, e.r * 1.05), e.isBoss, image, extent);
    }
    this.vfx.spawnShatter(e.x, e.y, e.isBoss ? 48 : (cleaved ? 8 : 18), e.color, e.isBoss ? 14 : (cleaved ? 5 : 7));
    this.vfx.addRing(e.x, e.y, e.isBoss ? 320 : e.r * 3.8, e.color, e.isBoss ? 10 : 4.5, e.isBoss ? 0.6 : 0.28);
    if (e.isBoss) {
      this.hitstop = 0.14;
      this.slowMoTimer = 1.05;
      this.vfx.addShake(28);
      this.vfx.addFlash("#f5c451", 0.55, 0.35);
      this.vfx.addText(e.x, e.y - 40, e.isTwinBoss ? "✦ 双影击破 ✦" : "✦ 首领击破 ✦", "#f5c451", 30, -32, 1.5);
      if (this.difficulty.id === "shura" && !this.sandbox) this.meta.unlockAchievement("shura_win");
      if (!this.sandbox && e.isTwinBoss && !this.enemies.some(o => o.isTwinBoss)) this.meta.unlockAchievement("mid_boss");
      if (e.type === "boss" && !this.sandbox) this.meta.unlockAchievement("boss_slayer");
    } else {
      this.hitstop = Math.max(this.hitstop, 0.032);
      this.vfx.addShake(7);
    }

    if (this.enemies.length === 0) {
      this.waveDelay = this.sandbox ? 1.2 : e.isBoss ? 1.65 : 0.85;
    }
  },

  detonateBomber(e, friendlyBlast = false) {
    const idx = this.enemies.indexOf(e);
    if (idx < 0) return;
    this.enemies.splice(idx, 1);
    e.hp = 0;
    this._bomberBlast(e.x, e.y, friendlyBlast);
    if (this.enemies.length === 0) this.waveDelay = this.sandbox ? 1.2 : 0.85;
  },

  _bomberBlast(x, y, friendlyBlast) {
    this.audio.playBarrelBoom();
    this.vfx.addRing(x, y, 138, "#ff5c33", 8, 0.38);
    this.vfx.addRing(x, y, 92, "#f5c451", 5, 0.28);
    this.vfx.spawnSparks(x, y, 28, "#ff5c33", null, Math.PI * 2, 160, 480);
    this.vfx.addShake(13);
    if (!friendlyBlast && Math.hypot(this.player.x - x, this.player.y - y) <= 122 + this.player.r) {
      this.damagePlayer(18, x, y);
    }
    const splashDmg = Math.round((friendlyBlast ? 138 : 70) * this.player.dmgMult);
    for (const o of this.enemies.slice().reverse()) {
      if (o.hp <= 0) continue;
      if (Math.hypot(o.x - x, o.y - y) <= 145 + o.r) {
        const a = Math.atan2(o.y - y, o.x - x);
        this.damageEnemy(o, splashDmg, friendlyBlast, Math.cos(a) * 420, Math.sin(a) * 420, false);
      }
    }
    for (const br of this.barrels.slice().reverse()) {
      if (br.hp <= 0) continue;
      if (Math.hypot(br.x - x, br.y - y) <= 145) this.detonateBarrel(br);
    }
  },

  hitBarrel(barrel, dmg) {
    if (!barrel || barrel.hp <= 0) return;
    barrel.hp -= dmg;
    barrel.hitFlash = 0.12;
    this.vfx.spawnSparks(barrel.x, barrel.y, 10, "#ff9f1c");
    if (barrel.hp <= 0) this.detonateBarrel(barrel);
  },

  detonateBarrel(barrel) {
    const idx = this.barrels.indexOf(barrel);
    if (idx < 0) return;
    this.barrels.splice(idx, 1);
    barrel.hp = 0;
    this.events.emit("barrel", { barrel });
    const { x, y } = barrel;
    this.audio.playBarrelBoom();
    this.vfx.addRing(x, y, 195, "#ff5c33", 10, 0.44);
    this.vfx.addRing(x, y, 130, "#f5c451", 6, 0.34);
    this.vfx.spawnShatter(x, y, 22, "#ff9f1c", 9);
    this.vfx.addShake(16);
    this.vfx.addFlash("#ff9f1c", 0.24, 0.12);
    this.vfx.addText(x, y - 34, "连锁爆破!", "#f5c451", 21, -55, 0.85);
    this.vfx.markDecal(x, y, 66);
    const dc = this.vfx.decalCtx;
    dc.save();
    // V0083：爆炸只留放射细刀痕与焦点，不再铺一大片橙色光斑
    dc.lineCap = "round";
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + 0.3, r0 = 12 + (i % 3) * 3, r1 = 34 + (i % 4) * 9;
      dc.strokeStyle = "rgba(3,5,12,0.35)"; dc.lineWidth = 3.2;
      dc.beginPath(); dc.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); dc.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); dc.stroke();
      dc.strokeStyle = "rgba(255,120,70,0.34)"; dc.lineWidth = 1.4;
      dc.beginPath(); dc.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); dc.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); dc.stroke();
    }
    dc.fillStyle = "rgba(0,0,0,0.3)"; dc.beginPath(); dc.arc(x, y, 14, 0, Math.PI * 2); dc.fill();
    dc.fillStyle = "rgba(255,209,102,0.5)"; dc.beginPath(); dc.arc(x, y, 2.6, 0, Math.PI * 2); dc.fill();
    dc.restore();

    const blastDmg = Math.round(165 * this.player.dmgMult);
    for (const e of this.enemies.slice().reverse()) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - x, e.y - y) <= 190 + e.r) {
        const a = Math.atan2(e.y - y, e.x - x);
        e.stunTimer = Math.max(e.stunTimer, 0.65);
        this.damageEnemy(e, blastDmg, true, Math.cos(a) * 520, Math.sin(a) * 520, false, true);
      }
    }
    for (const br of this.barrels.slice().reverse()) {
      if (br.hp <= 0) continue;
      if (Math.hypot(br.x - x, br.y - y) <= 195) this.detonateBarrel(br);
    }
  },

  fireEnemyLaser(x1, y1, angle, color, width, dmg) {
    let maxDist = 1400;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    for (const pl of this.pillars) {
      const fx = pl.x - x1, fy = pl.y - y1;
      const proj = fx * dx + fy * dy;
      if (proj <= 0 || proj >= maxDist) continue;
      const perpSq = fx * fx + fy * fy - proj * proj;
      const rSq = (pl.r + 4) * (pl.r + 4);
      if (perpSq <= rSq) {
        const hitDist = Math.max(10, proj - Math.sqrt(rSq - perpSq));
        if (hitDist < maxDist) {
          maxDist = hitDist;
          pl.hitFlash = 0.25;
        }
      }
    }
    if (this.world) maxDist = this.world.reach(x1, y1, angle, maxDist);
    if (typeof window !== "undefined" && window.__STARBLADE_ICE_WALL__) {
      maxDist = window.__STARBLADE_ICE_WALL__.clipLaserDistance(x1, y1, angle, maxDist);
    }
    const x2 = x1 + dx * maxDist;
    const y2 = y1 + dy * maxDist;
    this.audio.playLaser();
    this.vfx.addBeam(x1, y1, x2, y2, color, width, 0.34);
    this.vfx.addShake(9, dx, dy);
    if (maxDist < 1390) this.vfx.spawnSparks(x2, y2, 16, "#38f2ff", angle + Math.PI, 1.3, 120, 340);
    this.checkLaserDamage(x1, y1, x2, y2, width * 0.85, dmg);
  },

  _nearestEnemy(x, y, maxRange = Infinity, filterFn = null) {
    this.enemyGrid.ensureSynced(this.enemies);
    return this.enemyGrid.queryNearest(x, y, maxRange, filterFn);
  },

  _updateEnemies(dt) {
    const p = this.player;
    const active = this.enemies.slice();
    for (let i = active.length - 1; i >= 0; i--) {
      const e = active[i];
      if (e.hp <= 0) continue;
      if (e.bowlingActive) continue;
      if (this.world && !this.world.awake(e, dt)) continue;
      updateEnemyAI(e, dt, this);
      if (e.hp <= 0) continue;
      if (e.breakDuration && !(e.isBoss ? e.staggerTimer : e.stunTimer)) e.breakDuration = 0;

      // Integrate velocity + check wall slam!
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      const spd = Math.hypot(e.vx, e.vy);
      const pad = e.r + 14;
      let slammed = false;
      if (e.x < pad) { e.x = pad; if (e.vx < -280 && !e.knockImmune) slammed = true; e.vx *= -0.5; }
      if (e.x > this.arenaW - pad) { e.x = this.arenaW - pad; if (e.vx > 280 && !e.knockImmune) slammed = true; e.vx *= -0.5; }
      if (e.y < pad) { e.y = pad; if (e.vy < -280 && !e.knockImmune) slammed = true; e.vy *= -0.5; }
      if (e.y > this.arenaH - pad) { e.y = this.arenaH - pad; if (e.vy > 280 && !e.knockImmune) slammed = true; e.vy *= -0.5; }

      // 城里到处是墙，只有刚被打飞时撞上才算粉碎，追人时自己撞墙不算。
      if (this.world?.collide(e, e.r)) { if (spd > 280 && !e.knockImmune && e.hitFlash > 0) slammed = true; e.vx *= -0.45; e.vy *= -0.45; }

      // Pillar Collision + PILLAR SLAM!
      let pillarSlam = false;
      for (const pl of this.pillars) {
        const pdx = e.x - pl.x, pdy = e.y - pl.y;
        const dist = Math.hypot(pdx, pdy) || 1;
        const minD = pl.r + e.r;
        if (dist < minD) {
          const nx = pdx / dist, ny = pdy / dist;
          e.x = pl.x + nx * minD;
          e.y = pl.y + ny * minD;
          if (spd > 280 && !e.knockImmune) {
            pillarSlam = true;
            pl.hitFlash = 0.22;
          }
          e.vx *= -0.45; e.vy *= -0.45;
        }
      }

      // Parried bomber slamming into another enemy explodes immediately!
      if (e.parriedBomb) {
        const near = this.enemyGrid.queryRadius(e.x, e.y, e.r + 12, this._sepBuf);
        let hitOther = false;
        for (let k = 0; k < near.length; k++) {
          const o = near[k];
          if (o === e || o.hp <= 0) continue;
          const dx = o.x - e.x, dy = o.y - e.y, rad = o.r + e.r + 12;
          if (dx * dx + dy * dy <= rad * rad) { hitOther = true; break; }
        }
        if (hitOther || slammed || pillarSlam) {
          this.detonateBomber(e, true);
          continue;
        }
      }

      if ((slammed || pillarSlam) && e.state !== "lunge") {
        this.stats.wallSlams++;
        if (this.stats.wallSlams >= 8) this.meta.unlockAchievement("wall_crusher");
        const slamDmg = secondaryDamage(this, e, Math.round(30 * p.dmgMult * p.knockMult));
        this.audio.playWallSlam({ style: this.weapon?.style, x: e.x, y: e.y });
        this.vfx.addShake(8);
        this.vfx.spawnSparks(e.x, e.y, 18, "#f5c451");
        if (slamDmg > 0) this.vfx.addText(e.x, e.y - e.r - 12, `撞墙 ${slamDmg}`, "#f5c451", 17, -65, 0.78);
        if (e.hp <= 0) continue;
        hitGuard(this, e, "slam");
        e.stunTimer = Math.max(e.stunTimer, 0.55);
      }
    }

    // Pass 2: Rebuild spatial grid with moved enemy positions for O(N) soft separation & bullet collisions
    this.enemyGrid.rebuild(this.enemies);
    const living = this.enemies;
    for (let i = living.length - 1; i >= 0; i--) {
      const e = living[i];
      if (!e || e.hp <= 0 || e.bowlingActive) continue;
      if (this.world && e.post && !e.alert) continue;

      const neighbors = this.enemyGrid.queryRadius(e.x, e.y, e.r + 4, this._sepBuf);
      for (let j = 0, nLen = neighbors.length; j < nLen; j++) {
        const o = neighbors[j];
        if (o._sgIdx >= e._sgIdx || o.hp <= 0 || o.bowlingActive) continue;
        const dx = e.x - o.x, dy = e.y - o.y;
        const minD = e.r + o.r + 4;
        const dSq = dx * dx + dy * dy;
        if (dSq > 0 && dSq < minD * minD) {
          const d = Math.sqrt(dSq);
          const push = (minD - d) * 0.4;
          const nx = dx / d, ny = dy / d;
          if (!e.knockImmune) { e.x += nx * push; e.y += ny * push; }
          if (!o.knockImmune) { o.x -= nx * push; o.y -= ny * push; }
        }
      }

      // Contact damage check with player
      const cdx = e.x - p.x, cdy = e.y - p.y, crad = e.r + p.r - 2;
      if (cdx * cdx + cdy * cdy < crad * crad) {
        if (p.parryActive > 0 && (e.state === "lunge" || e.state === "windup")) {
          this._resolveParryInstant();
        } else {
          const brushed = (e.isLord || (e.isBoss && this.world)) && e.state !== "lunge" && (e.state !== "act" || e.slump); // 首领没在出招、或者瘫着时只是蹭到，不该和撞上来一样痛
          this.damagePlayer(brushed ? 10 : e.isBoss ? 22 : e.state === "lunge" ? 16 : 11, e.x, e.y);
        }
      }
    }
  },
};
