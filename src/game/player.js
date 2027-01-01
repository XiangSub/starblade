import { startFocus, wearing } from "../content/uniques.js";
import { raised, shieldDamage, stepShield, wearsShield } from "../content/off-shield.js";
import { updateUlt, ultWalk } from "./ult.js";
import { updateSpirit } from "./spirit.js";
import { stepGlides } from "../content/glide.js";
import { onHeroLoss } from "../content/elite-traits.js";
// V0096 玩家实体、移动输入、受击复活与连击风格（从 src/game.js 拆分）
import { updateStep } from "../content/dagger-step.js";
import { stepStowedGuard } from "../content/guard.js";
import { dropWard, isPerfectWard, isWarded, raiseWard, tellWard } from "./laser-ward.js";
import { landDash } from "../content/relics.js";
import { dashSilhouette } from "../world/ronin.js";
import { fxRandom } from "../rng.js";
import { getWeapon, getDifficulty } from "../weapons.js";
import { finishTrial } from "../challenges.js";
import { dodgeStyle, stepDodge } from "./dodge-styles.js";
import { withStamina, updateStamina, STAMINA } from "./stamina.js";
import { tryFinisher, inkTargetValid, landFinisher } from "../finisher.js";
import { stepPlayerVelocity, ICE_DASH_EXIT_KEEP } from "../ice-inertia.js";
import { readMoveInput, startLowSlide, stepLowSlideVelocity } from "../low-slide.js";

export const STYLE_TIERS = [
  { grade: "D", min: 0 },
  { grade: "C", min: 15 },
  { grade: "B", min: 34 },
  { grade: "A", min: 58 },
  { grade: "S", min: 86 },
  { grade: "SS", min: 120 },
  { grade: "SSS", min: 162 },
];

export const playerMethods = {
  _makePlayer() {
    const scarf = Array.from({ length: 8 }, () => ({ x: this.arenaW * 0.5, y: this.arenaH * 0.65 }));
    const m = this.trial ? null : this.meta;
    const w = this.weapon || getWeapon("katana");
    const d = this.difficulty || getDifficulty("normal");

    const vitRank = m ? m.getTalentRank("vitality") : 0;
    const ocRank = m ? m.getTalentRank("overclock") : 0;
    const thrRank = m ? m.getTalentRank("thrusters") : 0;
    const reaRank = m ? m.getTalentRank("reactor") : 0;
    const parRank = m ? m.getTalentRank("parryMaster") : 0;
    const revRank = m ? m.getTalentRank("revive") : 0;

    const maxHp = 100 + vitRank * 15;
    const maxDashes = 2 + (thrRank >= 2 ? 1 : 0);
    const dashCdMult = thrRank >= 3 ? 0.76 : thrRank >= 1 ? 0.88 : 1.0;

    return withStamina({
      x: this.arenaW * 0.5,
      y: this.arenaH * 0.68,
      vx: 0, vy: 0,
      r: 15,
      aimAngle: -Math.PI * 0.5,
      hp: maxHp, maxHp,
      energy: Math.min(100, reaRank * 20),
      invuln: 0,
      hitFlash: 0,
      // Combo blade state
      comboStep: 0,
      comboReset: 0,
      slashCd: 0,
      slashSwingTimer: 0,
      // V0019 换刃连携：同一把兵器 5 秒冷却，继承上一把连段数
      swapChainCd: {},
      swapPending: null,
      lastSwapInherited: 0,
      bladeSide: 1,
      hitCounter: 0,
      // Parry state
      parryActive: 0,
      parryCd: 0,
      parryWindowMult: 1 + parRank * 0.16,
      parryWindowBonus: 0,
      parryDmgMult: 1 + parRank * 0.25,
      parryFrenzyTimer: 0,
      // Dash state
      maxDashes,
      dashTimer: 0,
      dashDirX: 0, dashDirY: 0,
      dashCdMult,
      perfectWindowUsed: false, riposte: 0,
      // Shield & Revive
      shieldReady: false,
      shieldCd: 0,
      revivesLeft: revRank,
      // Multipliers & roguelike mods
      dmgMult: (1 + ocRank * 0.08) * d.playerDmgMult,
      rangeMult: 1,
      knockMult: 1,
      atkSpeedMult: 1,
      speedMult: w.speedMult || 1,
      energyGainMult: 1 + reaRank * 0.14,
      critChance: 0.14 + (w.critBonus || 0),
      critMult: 1.55,
      killHealCounter: 0,
      orbitAngle: 0,
      orbitHitTimers: new Map(),
      mods: {
        lightning: 0, wave: 0, parryNova: 0, dashBomb: 0, comet: 0,
        vamp: 0, frost: 0, chrono: 0, ultStorm: 0,
        orbitBlades: 0, execute: 0, parryClock: 0, aegis: 0,
        blaze: 0, piercer: 0, comboFrenzy: 0, holoDecoy: 0,
      },
      synergies: new Set(),
      pickedCounts: {},
      relics: [],
      scarf,
    });
  },

  _updatePlayer(dt, realDt) {
    const p = this.player;
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - realDt);
    if (p.riposte > 0) p.riposte = Math.max(0, p.riposte - realDt);
    if (p.slashCd > 0) p.slashCd = Math.max(0, p.slashCd - dt);
    if (p.slashSwingTimer > 0) p.slashSwingTimer = Math.max(0, p.slashSwingTimer - dt);
    if (p.comboReset > 0) p.comboReset = Math.max(0, p.comboReset - dt);
    if (p.parryCd > 0) p.parryCd = Math.max(0, p.parryCd - dt);
    if (p.parryFrenzyTimer > 0) p.parryFrenzyTimer = Math.max(0, p.parryFrenzyTimer - dt);
    if (p.speedBoostTimer > 0) p.speedBoostTimer = Math.max(0, p.speedBoostTimer - dt);
    if (p.mods.aegis > 0 && !p.shieldReady) {
      p.shieldCd -= dt;
      if (p.shieldCd <= 0) {
        p.shieldReady = true;
        this.vfx.addRing(p.x, p.y, 72, "#38f2ff", 4, 0.25);
        this.audio.playPickup(true);
      }
    }

    if (p.parryActive > 0) {
      p.parryActive = Math.max(0, p.parryActive - dt);
      this._resolveParryInstant();
    }

    updateStamina(this, dt);
    updateSpirit(this, dt);
    updateUlt(this, dt);
    if (p.shadowStep) updateStep(this, dt); // 切走双刀也照常计时
    if (wearsShield(this)) stepShield(this, dt);
    else stepStowedGuard(this, dt);
    const guarding = raised(p);

    // Execute buffered combat inputs (priority: Ult > Parry > Dash > Slash)
    if (!guarding && this.buffers.ult > 0 && this._tryUlt()) this.buffers.ult = 0;
    // 有自己右键招式的兵器走自己的，别的先用弹反
    if (!guarding && this.buffers.parry > 0) raiseWard(this);
    if (!guarding && this.buffers.parry > 0 && (this.weapon.rightClick ? this.weapon.rightClick(this) : this._tryParry())) this.buffers.parry = 0;
    if (this.buffers.dash > 0 && this._tryDash()) {
      this.buffers.dash = 0;
      if (guarding) { p.guard.up = false; p.guard.press = null; }
    }
    if (this.buffers.finisher > 0 && tryFinisher(this)) {
      this.buffers.finisher = 0;
      this._countFinisher();
    }
    if (!guarding && this.buffers.slash > 0 && !this.weapon?.chargePrimary && this._trySlash()) this.buffers.slash = 0;

    if (p.dashTimer > 0) {
      const style = dodgeStyle(this);
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.vx = p.dashDirX * 890;
      p.vy = p.dashDirY * 890;
      if (p.dashTimer <= 0) {
        const mv = readMoveInput(this.keys);
        if (landDash(this)) {
          p.vx = p.vy = 0;
          p.iceDashBoosted = false;
        } else if (mv.held && !p.frozen) {
          startLowSlide(p, mv.ix, mv.iy, !!p.onIceSheet);
          p.lowSlideTimer = p.lowSlideMax = p.lowSlideTimer * style.slide;
          p.iceDashBoosted = false;
          if (typeof window !== "undefined") window.__STARBLADE_LOW_SLIDE__?.onSlideStart?.(p);
        } else if (p.iceDashBoosted) {
          p.vx = p.dashDirX * ICE_DASH_EXIT_KEEP;
          p.vy = p.dashDirY * ICE_DASH_EXIT_KEEP;
          p.iceDashBoosted = false;
        }
      }
      if (fxRandom() < 0.78) {
        const color = this.slowMoTimer > 0 || p.energy >= 100 ? "#f5c451" : style.color;
        if (this.retroV1) this.vfx.addGhost(p.x, p.y, p.aimAngle, color);
        else this.vfx.addGhost(p.x, p.y, 0, color, 0.26, dashSilhouette(this, color), 384);
      }
      stepDodge(this, style);
      // Also allow mid-dash graze detection!
      if (!p.perfectWindowUsed) {
        const grazePad = 48 + p.mods.chrono * 22 + style.graze;
        for (const b of this.bullets) {
          if (!b.friendly && Math.hypot(b.x - p.x, b.y - p.y) <= grazePad + b.r) {
            this._triggerPerfectDodge();
            break;
          }
        }
      }
    } else {
      const ix = (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) - (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
      const iy = (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0) - (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0);
      if (p.lowSliding) {
        stepLowSlideVelocity(p, ix, iy, dt, !!p.onIceSheet);
      } else {
        const len = Math.hypot(ix, iy);
        const maxSpd = 340 * (guarding ? 0.72 : 1) * p.speedMult * (p.speedBoostTimer > 0 ? 1.25 : 1) * (p.sprinting ? STAMINA.runSpeed : 1) * (p.slashSwingTimer > 0 ? 0.72 : 1) * (this.weapon.moveMult?.(this) ?? 1) * ultWalk(p);
        const tvx = len ? (ix / len) * maxSpd : 0;
        const tvy = len ? (iy / len) * maxSpd : 0;
        const nv = stepPlayerVelocity(p.vx, p.vy, tvx, tvy, dt, !!p.onIceSheet);
        p.vx = nv.vx;
        p.vy = nv.vy;
        if (len && !p.onIceSheet && fxRandom() < (p.sprinting ? 0.5 : 0.22)) this.vfx.spawnDust(p.x, p.y + 8);
      }
    }

    p.x = Math.max(30, Math.min(this.arenaW - 30, p.x + p.vx * dt));
    p.y = Math.max(30, Math.min(this.arenaH - 30, p.y + p.vy * dt));
    this.world?.collide(p, p.r);
    const ink = p.glide?.kind === "ink" ? p.glide : null;
    if (ink && !inkTargetValid(this, ink.foe)) p.glide = null;
    stepGlides(this, dt);
    if (ink && ink.t <= 0 && landFinisher(this, ink.foe)) this._countFinisher();
    // Smooth circle collision with Cyber Pillars
    for (const pl of this.pillars) {
      const pdx = p.x - pl.x, pdy = p.y - pl.y;
      const dist = Math.hypot(pdx, pdy) || 1;
      const minD = pl.r + p.r;
      if (dist < minD) {
        p.x = pl.x + (pdx / dist) * minD;
        p.y = pl.y + (pdy / dist) * minD;
      }
    }

    // Update animated neon cloak/scarf chain
    p.scarf[0].x = p.x - Math.cos(p.aimAngle) * 6;
    p.scarf[0].y = p.y - Math.sin(p.aimAngle) * 6;
    for (let i = 1; i < p.scarf.length; i++) {
      const prev = p.scarf[i - 1], cur = p.scarf[i];
      const dx = prev.x - cur.x, dy = prev.y - cur.y;
      const d = Math.hypot(dx, dy) || 1;
      const segLen = 6.5;
      if (d > segLen) {
        cur.x = prev.x - (dx / d) * segLen;
        cur.y = prev.y - (dy / d) * segLen;
      }
    }
  },

  _countFinisher() {
    this.stats.finishers++;
    this.audio.beatSync?.trigger?.("finisher", { x: this.player.x, y: this.player.y });
  },

  checkLaserDamage(x1, y1, x2, y2, width, dmg) {
    const p = this.player;
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.y - y1) * dy) / lenSq));
    const px = x1 + t * dx, py = y1 + t * dy;
    if (Math.hypot(p.x - px, p.y - py) <= width * 0.5 + p.r) {
      if (p.parryActive > 0 || isWarded(this)) {
        const pp = typeof window !== "undefined" ? window.__STARBLADE_PERFECT_PARRY__ : null;
        const winDur = 0.25 * (p.parryWindowMult || 1);
        const perfect = !(p.parryActive > 0) ? isPerfectWard(this) : pp?.parryWindow?.active
          ? (pp.parryWindow.elapsed <= (pp.config?.windowSec ?? 0.09) + 1e-6)
          : (p.parryActive >= winDur - 0.11);
        p.parryActive = 0;
        p.parryCd = 0;
        dropWard(p, this.time);
        p.invuln = Math.max(p.invuln, 0.30);
        this.stats.parries++;
        this.hitstop = Math.max(this.hitstop, 0.068);
        this.audio.playParry({ perfect });
        this.vfx.impact(p.x, p.y, Math.atan2(y1 - p.y, x1 - p.x), perfect ? "#38f2ff" : "#ffda73", true);
        this.vfx.addShake(12);
        if (wearing(this, "relic_bell")) startFocus(this);
        this.events.emit("parry:laser", { player: p, x1, y1, x2, y2, dmg, perfect });
        return;
      }
      const hp = p.hp;
      this.damagePlayer(dmg, x1, y1);
      if (p.hp < hp) tellWard(this);
    }
  },

  damagePlayer(dmg, fromX, fromY) {
    const p = this.player;
    if (p.invuln > 0 || this.mode !== "playing") return;
    if (raised(p) && wearsShield(this)) { dmg = shieldDamage(this, dmg, fromX, fromY); if (dmg <= 0) return; }
    if (this.weapon.onHurt) { dmg = this.weapon.onHurt(this, dmg, fromX, fromY); if (dmg <= 0) return; }

    if (p.mods.aegis > 0 && p.shieldReady) {
      p.shieldReady = false;
      p.shieldCd = Math.max(6.5, 14.5 - (p.mods.aegis - 1) * 2.5);
      p.invuln = 0.85;
      this.audio.playShieldBreak({ style: this.weapon?.style, x: this.player.x, y: this.player.y });
      this.vfx.addRing(p.x, p.y, 190, "#38f2ff", 8, 0.38);
      this.vfx.addFlash("#38f2ff", 0.26, 0.12);
      this.vfx.addText(p.x, p.y - 32, "盾 星盾抵挡!", "#38f2ff", 20, -56, 0.85);
      for (const e of this.enemies) {
        if (!e.knockImmune && Math.hypot(e.x - p.x, e.y - p.y) <= 210) {
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          e.vx += Math.cos(a) * 480; e.vy += Math.sin(a) * 480;
          e.stunTimer = Math.max(e.stunTimer, 0.55);
        }
      }
      return;
    }

    dmg = this.events.emit("before:hurt", { damage: dmg }).damage;
    const previousHp = p.hp;
    const scaledDmg = Math.round(dmg * this.difficulty.dmgTakenMult);
    if (this.sandbox) {
      p.hp = Math.max(Math.min(15, p.maxHp), p.hp - Math.round(dmg * 0.5));
    } else {
      p.hp = Math.max(0, p.hp - scaledDmg);
    }
    p.invuln = 0.72;
    p.hitFlash = 0.2;
    this.stats.hitsTaken++;
    onHeroLoss(this, previousHp - p.hp);
    this.events.emit("hurt", { damage: previousHp - p.hp, fromX, fromY });
    this.streak = this.streakTime = 0;
    this.stageDamageTaken++;
    this.combo = 0;
    this.comboTimer = 0;
    this.stylePoints = Math.max(0, this.stylePoints - 35);

    const a = Math.atan2(p.y - fromY, p.x - fromX);
    p.vx += Math.cos(a) * 340;
    p.vy += Math.sin(a) * 340;
    this.audio.playPlayerHurt();
    this.hitstop = Math.max(this.hitstop, 0.06);
    this.vfx.addShake(16, Math.cos(a), Math.sin(a));
    this.vfx.addFlash("#ff3b6b", 0.38, 0.2);
    this.vfx.spawnSparks(p.x, p.y, 20, "#ff3b6b");
    this.vfx.addText(p.x, p.y - 26, `-${scaledDmg}`, "#ff3b6b", 22, -62, 0.75);

    if (p.hp <= 0) {
      if (p.revivesLeft > 0) {
        p.revivesLeft--;
        p.hp = Math.max(1, Math.round(p.maxHp * 0.55));
        p.invuln = 2.0;
        this.audio.playUlt();
        this.hitstop = 0.12;
        this.vfx.addRing(p.x, p.y, 340, "#f5c451", 11, 0.55);
        this.vfx.addFlash("#f5c451", 0.5, 0.28);
        this.vfx.addText(p.x, p.y - 44, "✦ 星核复苏 ✦", "#f5c451", 26, -42, 1.35);
        for (let i = this.bullets.length - 1; i >= 0; i--) {
          if (!this.bullets[i].friendly) this._removeBullet(i);
        }
        for (const e of this.enemies) {
          if (!e.knockImmune) {
            const ea = Math.atan2(e.y - p.y, e.x - p.x);
            e.vx += Math.cos(ea) * 620; e.vy += Math.sin(ea) * 620;
            e.stunTimer = Math.max(e.stunTimer, 1.2);
          }
        }
        return;
      }

      if (this.world) return this.world.fall();
      if (this.trial) return finishTrial(this, false);
      this.mode = "gameover";
      this.audio.setSlowMo(true);
      this.audio.setBossMode(false);
      const sum = this._buildSummary();
      this.meta.recordRunEnd({
        victory: false, score: sum.score, stageNum: this.stageIdx + 1,
        kills: this.stats.kills, maxCombo: this.stats.maxCombo, parries: this.stats.parries,
        runSec: this.runTime, weaponId: this.weapon.id,
      });
      this.ui.syncMeta?.(this.meta);
      this.ui.showEnd(false, sum);
    }
  },

  _addCombo(hits, styleGain) {
    this.combo += hits;
    this.comboTimer = 4.2 * (this.player.mods.comboFrenzy > 0 ? 1.4 : 1);
    if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo;
    this.stylePoints = Math.min(200, this.stylePoints + styleGain);
    if (STYLE_TIERS[this._gradeIndex()].grade === "SSS") this.meta.unlockAchievement("sss_style");
  },

  _gradeIndex() {
    let idx = 0;
    for (let i = 0; i < STYLE_TIERS.length; i++) {
      if (this.stylePoints >= STYLE_TIERS[i].min) idx = i;
    }
    return idx;
  },
};
