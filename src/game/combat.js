import { startFocus, wearing } from "../content/uniques.js";
import { chargeBonus, pressUlt } from "./ult.js";
import { dodgeStyle, startDodge } from "./dodge-styles.js";
import { cutWalls } from "../content/warden-wall.js";
// V0096 斩击、弹反、闪避、擦弹与星核爆发战斗动作（从 src/game.js 拆分）
import { dashSilhouette } from "../world/ronin.js";
import { random } from "../rng.js";
import { SWAP_CHAIN_RANGE_MULT, SWAP_CHAIN_DAMAGE_MULT } from "../swap-chain.js";
import { releaseRiposte } from "../riposte.js";
import { hitGuard } from "../finisher.js";
import { ICE_DASH_DISTANCE_MULT } from "../ice-inertia.js";
import { heatedColor } from "../weapon-heat-tint.js";
import { reachMult } from "../content/reach.js";

const TIP_RING = 26; // 矛尖上迸的那一小圈

export const combatMethods = {
  // A single hit may recursively remove several targets or spawn splitters.
  // Take a stable attack order and skip enemies already killed by another proc.
  _trySlash() {
    const p = this.player;
    const w = this.weapon;
    if (p.slashCd > 0) return false;
    const comboLen = w.comboLen || 3;
    const step = p.comboReset > 0 ? p.comboStep : 0;
    const isHeavy = step === comboLen - 1;
    const swapChain = p.swapPending || null;
    p.swapPending = null;
    const dir = step % 2 === 1 ? -1 : 1;
    p.bladeSide = -dir;
    p.comboStep = (step + 1) % comboLen;
    p.comboReset = 0.68;

    const frenzySpd = p.mods.comboFrenzy > 0 ? 1 + Math.min(50, this.combo) * 0.006 * p.mods.comboFrenzy : 1;
    const parrySpd = p.parryFrenzyTimer > 0 ? 1.38 : 1;
    const effAtkSpd = p.atkSpeedMult * frenzySpd * parrySpd;
    p.slashCd = (isHeavy ? w.heavyCd : w.cd) / effAtkSpd;
    p.slashSwingTimer = isHeavy ? 0.22 : 0.13;

    let aim = p.aimAngle;
    const riposte = p.riposte > 0 ? releaseRiposte(this, aim) : null;
    const attack = { step, isHeavy, aim, riposte, rangeMult: riposte?.range ?? 1, damageMult: 1, forceCrit: false, chargedFinisher: false };
    if (swapChain) {
      attack.swapChain = swapChain;
      attack.rangeMult *= SWAP_CHAIN_RANGE_MULT;
      attack.damageMult *= SWAP_CHAIN_DAMAGE_MULT;
    }
    this.events.emit("before:slash", { player: p, weapon: w, attack });
    w.onSlash?.(this, attack);
    aim = attack.aim; // 影步追击和影钉换位后按转身方向判定命中
    const grow = reachMult(p, attack.rangeMult), radius = (w.rangeOf?.(step) ?? (isHeavy ? w.heavyRange : w.baseRange)) * (attack.shorten || 1) * grow;
    Object.assign(p, { slashReach: radius, slashGrow: grow }); // 画的时候照着来：矛和锚伸多长，别的兵器大几倍
    this.events.emit("slash", { player: p, weapon: w, attack, radius });
    const edge = off => Math.max(1, radius - off); // 刀光的圆心往前挪了 off，外沿正好停在打得到的地方
    const pull = riposte && w.style === "scythe";
    const arc = (pull ? Math.PI * 2 : isHeavy ? w.heavyArc : w.baseArc) * (attack.arcMult || 1);
    const color = heatedColor(riposte?.color ?? (isHeavy ? w.heavyColor : w.color), this.vfx.heat);
    if (swapChain) {
      const logEntry = this.swapChainLog?.[this.swapChainLog.length - 1];
      if (logEntry && logEntry.to === w.id) { logEntry.slashStep = step; logEntry.isHeavy = isHeavy; logEntry.range = Math.round(radius); }
      this.lastSwapSlash = { time: +this.time.toFixed(3), from: swapChain.from, to: w.id, inheritedCombo: swapChain.inheritedCombo, slashStep: step, isHeavy, range: +radius.toFixed(1), savedHitCombo: swapChain.savedHitCombo, savedHitComboAfter: this.combo };
      this.vfx?.addRing?.(p.x, p.y, radius, w.heavyColor || color, 7, 0.3);
      this.vfx?.addRing?.(p.x, p.y, radius * 0.62, color, 4, 0.2);
      this.vfx?.addFlash?.(w.color || color, 0.16, 0.12);
      this.audio?.playSynergy?.();
    }

    const lunge = isHeavy ? w.heavyLunge : w.lunge;
    p.vx += Math.cos(aim) * lunge;
    p.vy += Math.sin(aim) * lunge;

    if (!riposte) this.audio.playSlash(isHeavy ? 2 : step, this.combo, w.style, { x: p.x + Math.cos(aim) * radius * 0.55, y: p.y + Math.sin(aim) * radius * 0.55 });

    if (w.swing?.(this, { aim, radius, isHeavy, step, attack })) { /* 自己画好了：盾、锚这些不是刀，不带刀光 */ }
    else if (w.style === "lance") {
      const x2 = p.x + Math.cos(aim) * radius;
      const y2 = p.y + Math.sin(aim) * radius;
      this.vfx.addBeam(p.x + Math.cos(aim) * 18, p.y + Math.sin(aim) * 18, x2, y2, color, isHeavy ? 32 : 18, isHeavy ? 0.24 : 0.16);
      this.vfx.addSlash({ x: p.x + Math.cos(aim) * 24, y: p.y + Math.sin(aim) * 24, angle: aim, arc: isHeavy ? 1.15 : 0.72, radius: radius * 0.5, dir, color, core: "#ffffff", width: isHeavy ? 32 : 20, life: 0.16 });
      if (isHeavy) {
        this.vfx.addRing(p.x + Math.cos(aim) * (radius - TIP_RING), p.y + Math.sin(aim) * (radius - TIP_RING), TIP_RING, "#f5c451", 5, 0.22);
        this.vfx.addShake(8, Math.cos(aim), Math.sin(aim));
      }
    } else if (w.style === "twin" && isHeavy) {
      this.vfx.addSlash({ x: p.x + Math.cos(aim) * 14, y: p.y + Math.sin(aim) * 14, angle: aim, arc, radius: edge(14), dir: 1, color: w.color, core: "#ffffff", width: 26, life: 0.2 });
      this.vfx.addSlash({ x: p.x + Math.cos(aim) * 14, y: p.y + Math.sin(aim) * 14, angle: aim, arc, radius: edge(14), dir: -1, color: w.heavyColor, core: "#ffffff", width: 28, life: 0.22 });
    } else if (w.style === "scythe" && (isHeavy || pull)) {
      this.vfx.addSlash({ x: p.x, y: p.y, angle: aim, arc: 6.1, radius, dir, color: "#ff3b6b", core: "#ffffff", width: 42, life: 0.28 });
      this.vfx.addShake(9, Math.cos(aim), Math.sin(aim));
    } else if (w.style === "chakram") {
      this.vfx.addSlash({ x: p.x + Math.cos(aim) * 14, y: p.y + Math.sin(aim) * 14, angle: aim, arc, radius: edge(14), dir, color, core: "#ffffff", width: isHeavy ? 30 : 22, life: 0.18 });
      const count = isHeavy ? 3 : 1;
      const frenzyDmgCk = p.mods.comboFrenzy > 0 ? 1 + Math.min(50, this.combo) * 0.012 * p.mods.comboFrenzy : 1;
      const ckDmg = Math.round((isHeavy ? w.heavyDmg : w.baseDmg) * 0.82 * p.dmgMult * frenzyDmgCk);
      for (let k = 0; k < count; k++) {
        const a = aim + (k - (count - 1) / 2) * 0.34;
        const b = this.bulletPool.acquire();
        b.x = p.x + Math.cos(a) * 26; b.y = p.y + Math.sin(a) * 26;
        b.vx = Math.cos(a) * (isHeavy ? 880 : 790); b.vy = Math.sin(a) * (isHeavy ? 880 : 790);
        b.r = isHeavy ? 22 : 17; b.dmg = ckDmg; b.color = color;
        b.friendly = true; b.gold = false; b.pierce = true;
        b._hitSet.clear(); b.hitSet = b._hitSet;
        b.life = 1.55; b.angle = a; b.spin = 0; b.isChakram = true;
        b.outTimer = isHeavy ? 0.28 : 0.26; b.returning = false;
        this.bullets.push(b);
      }
      if (isHeavy) {
        this.vfx.addShake(6, Math.cos(aim), Math.sin(aim));
      }
    } else if (w.style === "gauntlets") {
      const fx = p.x + Math.cos(aim) * (isHeavy ? 26 : 36);
      const fy = p.y + Math.sin(aim) * (isHeavy ? 26 : 36);
      if (isHeavy) {
        this.vfx.addRing(p.x, p.y, radius, "#f5c451", 9, 0.32);
        this.vfx.spawnSparks(p.x, p.y, 26, "#fb923c", null, Math.PI * 2, 160, 440);
        this.vfx.addShake(13, Math.cos(aim), Math.sin(aim));
      } else {
        this.vfx.addSlash({ x: fx, y: fy, angle: aim, arc: 1.85, radius: edge(36), dir, color, core: "#ffffff", width: 32, life: 0.16 });
        this.vfx.spawnSparks(fx, fy, 12, color, aim, 0.9, 130, 320);
      }
    } else if (w.style === "hammer") {
      this.vfx.addSlash({
        x: p.x + Math.cos(aim) * 18,
        y: p.y + Math.sin(aim) * 18,
        angle: aim, arc, radius: edge(18), dir, color, core: "#fff2c2",
        width: isHeavy ? 46 : 34,
        life: isHeavy ? 0.28 : 0.21,
      });
    } else {
      this.vfx.addSlash({
        x: p.x + Math.cos(aim) * 14,
        y: p.y + Math.sin(aim) * 14,
        angle: aim, arc, radius: edge(14), dir, color, core: "#ffffff",
        width: isHeavy ? 36 : w.style === "scythe" ? 30 : 24,
        life: isHeavy ? 0.24 : 0.17,
      });
      if (isHeavy) {
        this.vfx.addShake(5.5, Math.cos(aim), Math.sin(aim));
      }
    }

    cutWalls(this, aim, radius, arc, w.style === "lance");
    if (p.mods.wave > 0) {
      const dmg = Math.round((20 + p.mods.wave * 12) * p.dmgMult * (isHeavy ? 1.4 : 1));
      const b = this.bulletPool.acquire();
      b.x = p.x + Math.cos(aim) * 26;
      b.y = p.y + Math.sin(aim) * 26;
      b.vx = Math.cos(aim) * 760;
      b.vy = Math.sin(aim) * 760;
      b.r = isHeavy ? 22 : 16;
      b.dmg = dmg;
      b.color = isHeavy ? "#f5c451" : color;
      b.friendly = true;
      b.gold = false;
      b.pierce = true;
      b._hitSet.clear();
      b.hitSet = b._hitSet;
      b.life = 0.3 + p.mods.wave * 0.02;
      b.angle = aim;
      b.isWave = true;
      b.zapAcc = 0;
      this.bullets.push(b);
    }

    if (p.synergies.has("orbital_storm")) {
      const shots = isHeavy ? 3 : 1;
      for (let k = 0; k < shots; k++) {
        const a = aim + (k - (shots - 1) / 2) * 0.3;
        const b = this.bulletPool.acquire();
        b.x = p.x + Math.cos(a) * 22; b.y = p.y + Math.sin(a) * 22;
        b.vx = Math.cos(a) * 680; b.vy = Math.sin(a) * 680;
        b.r = 8; b.dmg = Math.round(18 * p.dmgMult); b.color = "#38f2ff";
        b.friendly = true; b.gold = false; b.homing = true; b.life = 0.85; b.angle = a;
        this.bullets.push(b);
      }
    }

    let barrelHits = 0;
    for (const br of this.barrels.slice().reverse()) {
      if (br.hp <= 0) continue;
      if (this._pointInAttack(br.x, br.y, br.r, p.x, p.y, aim, radius, arc, w.style === "lance")) {
        this.hitBarrel(br, 24);
        barrelHits++;
      }
    }

    let hitCount = 0;
    const frenzyDmg = p.mods.comboFrenzy > 0 ? 1 + Math.min(50, this.combo) * 0.012 * p.mods.comboFrenzy : 1;
    const baseDmg = (isHeavy ? w.heavyDmg : w.baseDmg) * p.dmgMult * frenzyDmg * attack.damageMult;

    this.enemyGrid.ensureSynced(this.enemies);
    const slashCandidates = this.enemyGrid.queryRadius(p.x, p.y, radius + 12, this._slashBuf).slice().reverse();
    for (const e of slashCandidates) {
      if (e.hp <= 0) continue;
      if (!this._pointInAttack(e.x, e.y, e.r, p.x, p.y, aim, radius, arc, w.style === "lance")) continue;

      hitCount++;
      p.hitCounter++;
      const piercerProc = p.mods.piercer > 0 && p.hitCounter % 4 === 0;
      const isCrit = attack.forceCrit || !!riposte || this.rollCrit() || isHeavy || piercerProc;
      let dmg = baseDmg * (piercerProc ? Math.max(2.1, p.critMult) : isCrit ? p.critMult : 1);
      if (w.armorBonus && (e.armor || e.isBoss || e.elite)) dmg *= 1 + w.armorBonus;
      if (p.mods.piercer > 0 && (e.armor || e.isBoss || e.elite)) dmg *= 1 + 0.35 * p.mods.piercer;

      const pushAngle = w.style === "scythe" && (isHeavy || pull) ? Math.atan2(e.y - p.y, e.x - p.x) : aim;
      if (riposte && w.style === "lance") dmg *= 1.85;
      const kb = pull ? -320 : (isHeavy ? w.heavyKnock : w.knock) * p.knockMult;
      if (w.style === "scythe" && (isHeavy || pull) && !e.knockImmune) {
        e.x = p.x + (e.x - p.x) * 0.72;
        e.y = p.y + (e.y - p.y) * 0.72;
      }
      if (piercerProc) this.vfx.addRing(e.x, e.y, 72, "#f5c451", 4, 0.22);
      const isHeavyHit = !!(isHeavy || riposte || w.style === "hammer" || w.style === "gauntlets" || attack.chargedFinisher);
      this.damageEnemy(e, Math.round(dmg), isCrit, Math.cos(pushAngle) * kb, Math.sin(pushAngle) * kb, isHeavy || piercerProc, false, { slash: true, angle: aim, isHeavy: isHeavyHit });
      hitGuard(this, e, isHeavyHit ? "heavy" : "light");
      this.vfx.impact(e.x, e.y, aim + dir * 0.6, color, isHeavy || riposte);
    }

    if (hitCount > 0) {
      const heavyStop = w.style === "scythe" || w.style === "gauntlets" || w.style === "hammer" || w.style === "greatsword" || w.style === "bulwark" ? 0.062 : 0.048;
      this.hitstop = Math.max(this.hitstop, riposte ? 0.068 : isHeavy ? heavyStop : 0.022);
      this.vfx.addShake(isHeavy ? (w.style === "scythe" || w.style === "gauntlets" || w.style === "hammer" || w.style === "greatsword" || w.style === "bulwark" ? 15 : 11) : 4.5, Math.cos(aim), Math.sin(aim));
    }
    w.onAfterSlash?.(this, attack, { hitCount, barrelHits, radius, arc });
    return true;
  },

  _pointInAttack(tx, ty, tr, ox, oy, aim, radius, arc, isLance) {
    const dx = tx - ox, dy = ty - oy;
    const dist = Math.hypot(dx, dy);
    if (dist > radius + tr + 8) return false;
    if (arc >= 6.0) return true;
    if (isLance) {
      const lx = Math.cos(aim) * radius, ly = Math.sin(aim) * radius;
      const t = Math.max(0, Math.min(1, (dx * lx + dy * ly) / (radius * radius || 1)));
      const px = ox + t * lx, py = oy + t * ly;
      return Math.hypot(tx - px, ty - py) <= 30 + tr;
    }
    let angDiff = Math.atan2(dy, dx) - aim;
    while (angDiff > Math.PI) angDiff -= Math.PI * 2;
    while (angDiff < -Math.PI) angDiff += Math.PI * 2;
    return Math.abs(angDiff) <= arc * 0.54 || dist <= tr + 24;
  },

  // 掷一次暴击。出刀、箭、链锯都用它，暴击率才对每把兵器都算数
  rollCrit() {
    const p = this.player;
    return random() < p.critChance + (p.parryFrenzyTimer > 0 ? 0.30 : 0);
  },

  _tryParry() {
    const p = this.player;
    if (p.parryCd > 0 || p.guard?.broken > 0) return false;
    p.parryActive = 0.25 * p.parryWindowMult + p.parryWindowBonus;
    p.parryCd = 0.54;
    this.vfx.addRing(p.x, p.y, 76, "#f5c451", 4, 0.24, 24);
    const reflected = this._resolveParryInstant();
    if (!reflected) this.audio.playParryWhiff();
    return true;
  },

  _resolveParryInstant() {
    const p = this.player;
    let success = false;
    const parriedEnemies = [];
    const parriedBullets = [];
    const chronoParry = p.synergies.has("chrono_parry");

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (b.friendly) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d <= 108 + b.r) {
        success = true;
        parriedBullets.push({ x: b.x, y: b.y, gold: !!b.gold, color: b.color });
        const target = this._nearestEnemy(b.x, b.y);
        const refAngle = target ? Math.atan2(target.y - b.y, target.x - b.x) : p.aimAngle;
        const count = chronoParry ? 5 : p.mods.parryNova > 0 ? 3 : 1;
        for (let k = 0; k < count; k++) {
          const spread = count > 1 ? (k - (count - 1) / 2) * 0.18 : 0;
          const a = refAngle + spread;
          const nb = this.bulletPool.acquire();
          nb.x = b.x; nb.y = b.y;
          nb.vx = Math.cos(a) * 950;
          nb.vy = Math.sin(a) * 950;
          nb.r = 11;
          nb.dmg = Math.round((b.gold ? 145 : 92) * p.dmgMult * p.parryDmgMult * (1 + p.mods.parryNova * 0.35));
          nb.color = "#f5c451";
          nb.friendly = true;
          nb.gold = false;
          nb.homing = true;
          nb.isCounter = true;
          nb.life = 1.5;
          nb.angle = a;
          this.bullets.push(nb);
        }
        this.vfx.spawnSparks(b.x, b.y, 20, "#f5c451", refAngle, 1.3, 180, 540);
        this._removeBullet(i);
      }
    }

    for (const e of this.enemies.slice()) {
      if (e.hp <= 0) continue;
      if (e.state !== "lunge" && e.state !== "windup" && e.state !== "arming") continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= 122 + e.r) {
        success = true;
        parriedEnemies.push(e);
        this._interruptFoe(e);
      }
    }

    if (success) this._rewardCounter(parriedEnemies, parriedBullets, chronoParry ? "✦ 时停看破!! ✦" : p.perfectParrying ? "看破 · 完美弹反 ×2" : "看破 · 弹反!!");
    return success;
  },

  // 敌人出手的瞬间被打断：小怪晕住，首领破防
  _interruptFoe(e) {
    const p = this.player;
    const a = Math.atan2(e.y - p.y, e.x - p.x);
    if (e.type === "bomber") {
      e.vx = Math.cos(a) * 920;
      e.vy = Math.sin(a) * 920;
      e.parriedBomb = true;
      e.stateTimer = Math.min(e.stateTimer, 0.35);
      this.vfx.addText(e.x, e.y - 30, "炸弹踢飞!", "#f5c451", 19, -58, 0.75);
      return;
    }
    if (e.isBoss) {
      e.staggerTimer = 3.5;
      e.state = "idle";
      e.stateTimer = 1.0;
      this.vfx.addText(e.x, e.y - 68, "破防 2.5×!", "#f5c451", 25, -45, 1.25);
    } else {
      e.stunTimer = 1.9;
      e.state = "idle";
      e.stateTimer = 1.2;
    }
    this.damageEnemy(e, Math.round(78 * p.dmgMult * p.parryDmgMult), true, Math.cos(a) * 560, Math.sin(a) * 560, true);
    hitGuard(this, e, "parry");
  },

  // 弹反或别的右键正好赶上敌人出手，都拿同一份回报。招式树、合约、成就这些都听 parry 事件
  _rewardCounter(enemies, bullets, label) {
    const p = this.player;
    p.parryCd = 0;
    p.parryActive = 0;
    p.invuln = Math.max(p.invuln, 0.36);
    chargeBonus(this, 8);
    if (p.mods.vamp > 0) p.hp = Math.min(p.maxHp, p.hp + 5 * p.mods.vamp);
    if (p.mods.parryClock > 0) {
      p.parryFrenzyTimer = 4.0 + p.mods.parryClock;
      this.slowMoTimer = Math.max(this.slowMoTimer, 0.52);
      this.audio.setSlowMo(true);
    }
    if (p.synergies.has("chrono_parry")) {
      p.dashes = p.maxDashes;
      this.slowMoTimer = Math.max(this.slowMoTimer, 0.65);
      this.audio.setSlowMo(true);
    }
    if (wearing(this, "relic_bell")) startFocus(this);
    this.stats.parries++;
    this.meta.addCareerParry();
    if (this.stats.parries >= 8) this.meta.unlockAchievement("parry_god");
    this._addCombo(3, 18);
    this.hitstop = Math.max(this.hitstop, 0.072);
    this.events.emit("parry", { player: p, enemies, bullets });
    this.audio.playParry();
    this.vfx.impact(p.x, p.y, p.aimAngle, "#ffda73", true);
    this.vfx.addShake(15);
    this.vfx.addFlash("#f5c451", 0.30, 0.16);
    this.vfx.addRing(p.x, p.y, p.mods.parryNova > 0 ? 220 : p.perfectParrying ? 210 : 145, "#f5c451", 8, 0.36);
    this.vfx.addText(p.x, p.y - 36, label, "#f5c451", 23, -68, 0.85);
    if (p.mods.parryNova > 0) {
      for (const e of this.enemies.slice().reverse()) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= 220 + e.r) {
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          this.damageEnemy(e, Math.round(54 * p.mods.parryNova * p.dmgMult), true, Math.cos(a) * 440, Math.sin(a) * 440, false);
        }
      }
    }
  },

  counterFoes(foes, label, bullets = []) {
    for (const e of foes) this._interruptFoe(e);
    this._rewardCounter(foes, bullets, label);
  },

  _tryDash() {
    const p = this.player;
    if (p.dashes <= 0 || p.dashTimer > 0) return false;
    p.stamina -= 1;
    const onIceDash = !!p.onIceSheet, style = dodgeStyle(this);
    p.dashTimer = p.dashTotal = onIceDash ? style.time * ICE_DASH_DISTANCE_MULT : style.time;
    p.iceDashBoosted = onIceDash;
    p.invuln = Math.max(p.invuln, style.invuln + (onIceDash ? 0.04 : 0));
    p.perfectWindowUsed = false;
    if (onIceDash) {
      if (window.__STARBLADE_ICE_INERTIA__) window.__STARBLADE_ICE_INERTIA__.stats.iceDashes++;
      this.vfx.addRing(p.x, p.y, 74, "#7dd3fc", 3.5, 0.24);
      this.vfx.addText(p.x, p.y - 38, "冰面滑冲 +40%", "#7dd3fc", 14, -36, 0.55);
    }

    const ix = (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) - (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    const iy = (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0) - (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0);
    const ang = ix || iy ? Math.atan2(iy, ix) : p.aimAngle;
    p.dashDirX = Math.cos(ang);
    p.dashDirY = Math.sin(ang);
    startDodge(this, style);

    // Leave dash echo mine if upgraded
    if (p.mods.dashBomb > 0) {
      this.mines.push({ x: p.x, y: p.y, timer: 0.45, dmg: Math.round((52 + p.mods.dashBomb * 26) * p.dmgMult), r: 125 });
    }
    if (p.mods.holoDecoy > 0) {
      this.decoys.push({
        silhouette: dashSilhouette(this, "#38f2ff"),
        x: p.x, y: p.y, angle: p.aimAngle,
        timer: 1.45, maxTimer: 1.45,
        dmg: Math.round((48 + p.mods.holoDecoy * 28) * p.dmgMult),
        r: 140,
      });
    }
    if (p.mods.blaze > 0) {
      for (let k = 0; k < 3; k++) {
        this.hazards.push({
          x: p.x + Math.cos(ang) * (k * 46),
          y: p.y + Math.sin(ang) * (k * 46),
          r: 44 + p.mods.blaze * 7,
          life: 3.1, maxLife: 3.1,
          dmg: Math.round((15 + p.mods.blaze * 9) * p.dmgMult),
          tickAcc: 0,
        });
      }
    }

    // Check Perfect Dodge graze against nearby enemy bullets or lunging monsters!
    const grazePad = 56 + p.mods.chrono * 26 + style.graze;
    let grazed = false;
    for (const b of this.bullets) {
      if (!b.friendly && Math.hypot(b.x - p.x, b.y - p.y) <= grazePad + b.r) { grazed = true; break; }
    }
    if (!grazed) {
      for (const e of this.enemies) {
        if ((e.state === "lunge" || e.state === "windup") && Math.hypot(e.x - p.x, e.y - p.y) <= grazePad + e.r + 18) { grazed = true; break; }
      }
    }

    if (grazed) {
      this._triggerPerfectDodge();
    } else {
      this.audio.playDash(false);
    }
    this.vfx.spawnSparks(p.x, p.y, 12, grazed ? "#f5c451" : style.color, ang + Math.PI, 1.2, 120, 320);
    return true;
  },

  _triggerPerfectDodge() {
    const p = this.player;
    p.perfectWindowUsed = true;
    this.stats.perfectDodges++;
    this.events.emit("dodge", { player: p });
    p.riposte = 1.5;
    p.slashCd = 0;
    if (this.stats.perfectDodges >= 5) this.meta.unlockAchievement("bullet_time");
    this.audio.playDash(true);
    if (!wearing(this, "relic_bell")) startFocus(this);
    chargeBonus(this, 6);
    this._addCombo(2, 16);
    this.vfx.addFlash("#38f2ff", 0.24, 0.14);
    this.vfx.addRing(p.x, p.y, 155, "#38f2ff", 6, 0.36);
    this.vfx.addText(p.x, p.y - 34, "极限擦弹 · 左键反击", "#38f2ff", 20, -56, 0.9);
    if (p.mods.chrono > 0) {
      p.dashes = p.maxDashes;
      for (const e of this.enemies.slice().reverse()) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= 185 + e.r) {
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          this.damageEnemy(e, Math.round(32 * p.mods.chrono * p.dmgMult), false, Math.cos(a) * 380, Math.sin(a) * 380, false);
        }
      }
    }
  },

  _tryUlt() { return this.retroV1 ? this._nova() : pressUlt(this); },

  // 1.0 的星核裂变，只有怀旧终端还用
  _nova() {
    const p = this.player;
    if (p.energy < 100) return false;
    p.energy = 0;
    this.stats.ultimates++;
    p.invuln = Math.max(p.invuln, 0.75);
    this.audio.playUlt();
    this.hitstop = Math.max(this.hitstop, 0.085);
    this.vfx.addShake(24);
    this.vfx.addFlash("#f5c451", 0.42, 0.26);
    this.vfx.addRing(p.x, p.y, 440, "#f5c451", 12, 0.52);
    this.vfx.addRing(p.x, p.y, 330, "#38f2ff", 7, 0.44);
    this.vfx.addRing(p.x, p.y, 240, "#b366ff", 5, 0.36);
    this.vfx.spawnSparks(p.x, p.y, 56, "#f5c451", null, Math.PI * 2, 220, 680);
    this.vfx.addText(p.x, p.y - 48, "✦ 星核裂变 ✦", "#f5c451", 26, -42, 1.1);

    // Clear all enemy projectiles!
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      if (!this.bullets[i].friendly) {
        this.vfx.spawnSparks(this.bullets[i].x, this.bullets[i].y, 4, "#f5c451");
        this._removeBullet(i);
      }
    }

    const rad = p.mods.ultStorm > 0 ? 540 : 410;
    const dmg = Math.round((135 + p.mods.ultStorm * 95) * p.dmgMult);
    for (const e of this.enemies.slice().reverse()) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= rad + e.r) {
        if (p.mods.ultStorm > 0 && !e.knockImmune) {
          e.x = p.x + (e.x - p.x) * 0.35;
          e.y = p.y + (e.y - p.y) * 0.35;
        }
        this.vfx.addBolt(p.x, p.y, e.x, e.y, "#f5c451", 4, 0.28);
        const a = Math.atan2(e.y - p.y, e.x - p.x);
        this.damageEnemy(e, dmg, true, Math.cos(a) * 540, Math.sin(a) * 540, true);
      }
    }
    for (const br of this.barrels.slice().reverse()) {
      if (br.hp <= 0) continue;
      if (Math.hypot(br.x - p.x, br.y - p.y) <= rad) {
        this.detonateBarrel(br);
      }
    }
    if (p.synergies.has("nova_minefield")) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + this.time;
        const mx = Math.max(80, Math.min(this.arenaW - 80, p.x + Math.cos(a) * 195));
        const my = Math.max(80, Math.min(this.arenaH - 80, p.y + Math.sin(a) * 195));
        this.mines.push({ x: mx, y: my, timer: 0.55 + k * 0.08, dmg: Math.round(92 * p.dmgMult), r: 145 });
      }
    }
    this.events.emit("ult", { player: p });
    return true;
  },
};
