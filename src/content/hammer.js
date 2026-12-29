// V0211 熔锻战锤基础 + V0212 锻打 + V0213 铁砧弹反 + V0214 擦弹反击 + V0215 精通三路线（地震/投锤/附魔）
import { hitGuard } from "../finisher.js";
import { ensureAnvilState, onAnvilParry, tryPickupDroppedWeapon, throwHeldEnemyWeapon, updateAnvilWeapons, drawAnvilWeapons } from "./hammer-anvil.js";
import { ensureCounterState, performHammerGrazeCounter, updateHammerCounters, drawHammerCounters } from "./hammer-counter.js";
import { ensureMasteryState, getActiveHammerRoute, scheduleQuakeAftershocks, performHammerThrow, igniteHammerEnchant, triggerEnchantOnSlam, updateHammerMastery, drawHammerMastery, HAMMER_MASTERY_CONFIG } from "./hammer-mastery.js";

export const HAMMER_CONFIG = Object.freeze({
  comboLen: 2,
  baseDmg: 52,
  heavyDmg: 94,
  baseRange: 112,
  heavyRange: 138,
  baseArc: 2.15,
  heavyArc: 2.45,
  cd: 0.48,
  heavyCd: 0.68,
  lunge: 150,
  heavyLunge: 215,
  knock: 420,
  heavyKnock: 740,
  impactOffset: [64, 78],
  shockwaveRadius: [122, 184],
  shockwaveDmgMult: [0.46, 0.64],
  shockwaveKnock: [290, 520],
  shockwaveStun: [0.16, 0.38],
  whiffStagger: [0.34, 0.52],
  whiffCdFactor: 0.85,
  whiffDrag: 9.5,
  // V0212 锻打节拍窗口：连砸同一目标，落在 [forgeBeatMin, forgeBeatMax] 内记为精准节拍，第 3 下直接碎甲！
  forgeBeatMin: 0.44,
  forgeBeatMax: 1.25,
  forgeBeat2DmgMult: 1.25,
  forgeShatterBonusDmg: 92,
  forgeShatterDuration: 8.0,
  forgeShatterVulnMult: 1.35,
});

export function getHammerState(p) {
  if (!p.hammerState) {
    p.hammerState = {
      whiffTimer: 0,
      whiffMax: 0,
      whiffCount: 0,
      hitCount: 0,
      slamCount: 0,
      shockwaves: [],
      lastSlam: null,
      slamLog: [],
      // V0212 锻打状态
      forgeTargetId: null,
      forgeTarget: null,
      forgeStacks: 0,
      forgeLastHitTime: -99,
      forgeShards: [],
      forgeShatters: 0,
      forgeOnBeatHits: 0,
      forgeOffBeatResets: 0,
      lastForge: null,
      forgeLog: [],
      _inSwing: false,
      _swingHitEnemies: [],
    };
  }
  return ensureMasteryState(ensureCounterState(ensureAnvilState(p.hammerState)));
}

export function ensureHammerHooks(game) {
  if (!game || game.__HAMMER_HOOKS__ || !game.events?.on) return;
  game.__HAMMER_HOOKS__ = true;

  game.events.on("start", ({ player }) => {
    if (!player) return;
    player.hammerState = null;
    player.hammerWhiffActive = false;
    getHammerState(player);
  });

  // Track direct melee targets hit during an active hammer swing
  game.events.on("hit", ({ enemy }) => {
    if (game.weapon?.id !== "hammer" || !game.player || !enemy) return;
    const st = getHammerState(game.player);
    if (st._inSwing && !st._swingHitEnemies.includes(enemy)) {
      st._swingHitEnemies.push(enemy);
    }
  });

  // V0213: Anvil Parry disarms enemy weapon onto the ground so player can pick it up and hurl it!
  game.events.on("parry", payload => {
    if (game.weapon?.id !== "hammer" || !game.player) return;
    const st = getHammerState(game.player);
    st._lastParryTime = game.time || 0;
    onAnvilParry(game, st, payload);
  });

  // V0212: Armor-shattered targets take +35% vulnerability damage from all sources!
  game.events.on("before:hit", payload => {
    const e = payload?.enemy;
    if (e && e.armorShatterTimer > 0 && typeof payload.damage === "number") {
      payload.damage = Math.round(payload.damage * HAMMER_CONFIG.forgeShatterVulnMult);
    }
  });

  game.events.on("draw", ({ ctx, isBloom }) => {
    if (!ctx || !game.player) return;
    const p = game.player;

    // Draw molten armor-fracture cracks on any armor-shattered enemy (visible even if player swaps weapons!)
    if (!isBloom && game.enemies?.length) {
      for (let i = 0; i < game.enemies.length; i++) {
        const e = game.enemies[i];
        if (!e || e.hp <= 0 || !(e.armorShatterTimer > 0)) continue;
        const pulse = 0.65 + Math.sin((game.time || 0) * 10 + i) * 0.25;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.strokeStyle = "#ffd166";
        ctx.globalAlpha = pulse;
        ctx.lineWidth = 2.2;
        const r = (e.r || 20) + 5;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        // Compact armor-shattered debuff pill below enemy (stays 100% clear of upward damage popups!)
        const ly = (e.r || 20) + 34;
        ctx.fillStyle = "rgba(8, 12, 24, 0.84)";
        ctx.strokeStyle = "#ffd166";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-30, ly - 10, 60, 16, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#ffd166";
        ctx.font = "bold 10.5px system-ui";
        ctx.textAlign = "center";
        ctx.fillText("碎甲 +35%", 0, ly + 1.5);
        ctx.restore();
      }
    }

    if (game.weapon?.id !== "hammer") return;
    const st = getHammerState(p);

    // 1. Render lingering molten ground shockwave craters & expanding seismic rings
    for (let i = 0; i < st.shockwaves.length; i++) {
      const sw = st.shockwaves[i];
      const t = 1 - Math.max(0, sw.life / sw.maxLife);
      const alpha = Math.max(0, 1 - t);
      const curR = sw.radius * (0.28 + 0.72 * Math.pow(t, 0.55));
      ctx.save();
      ctx.translate(sw.x, sw.y);

      // Scorched molten crater glow on floor (balanced opacity so hero & warhammer silhouette stay razor-sharp!)
      const grad = ctx.createRadialGradient(0, 0, curR * 0.14, 0, 0, curR);
      grad.addColorStop(0, `rgba(255, 209, 102, ${(isBloom ? 0.22 : 0.15) * alpha})`);
      grad.addColorStop(0.55, `rgba(255, 107, 53, ${(isBloom ? 0.20 : 0.13) * alpha})`);
      grad.addColorStop(1, "rgba(255, 107, 53, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, Math.PI * 2);
      ctx.fill();

      // Primary expanding seismic shockwave ring
      ctx.strokeStyle = sw.isHeavy ? "#ffd166" : "#ff6b35";
      ctx.globalAlpha = (isBloom ? 0.85 : 0.92) * alpha;
      ctx.lineWidth = (sw.isHeavy ? (isBloom ? 11 : 5.5) : (isBloom ? 8 : 4)) * (1 - t * 0.45);
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, Math.PI * 2);
      ctx.stroke();

      // Secondary inner fracture ring + radial molten fissures
      if (!isBloom) {
        ctx.strokeStyle = "#fff1c2";
        ctx.globalAlpha = 0.65 * alpha;
        ctx.lineWidth = sw.isHeavy ? 2.4 : 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, curR * 0.68, 0, Math.PI * 2);
        ctx.stroke();

        const cracks = sw.isHeavy ? 8 : 5;
        ctx.strokeStyle = "#ff8c42";
        ctx.globalAlpha = 0.78 * alpha;
        ctx.lineWidth = sw.isHeavy ? 2.2 : 1.5;
        for (let c = 0; c < cracks; c++) {
          const a = sw.angle + (c / cracks) * Math.PI * 2;
          const len = curR * (0.48 + (c % 2) * 0.34);
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
          ctx.lineTo(Math.cos(a + 0.08) * (len * 0.55), Math.sin(a + 0.08) * (len * 0.55));
          ctx.lineTo(Math.cos(a - 0.04) * len, Math.sin(a - 0.04) * len);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 2. V0212 Blacksmith Rhythm Ring & 3-Pip Anvil Seal on active forge target!
    const ft = st.forgeTarget;
    if (st.forgeStacks > 0 && ft && ft.hp > 0 && game.enemies?.includes(ft)) {
      const elapsed = (game.time || 0) - st.forgeLastHitTime;
      if (elapsed >= 0 && elapsed <= HAMMER_CONFIG.forgeBeatMax) {
        const inBeat = elapsed >= HAMMER_CONFIG.forgeBeatMin;
        const frac = Math.max(0, Math.min(1, elapsed / HAMMER_CONFIG.forgeBeatMax));
        const baseR = (ft.r || 20) + 12;
        const shrinkR = baseR + (1 - frac) * 38;
        ctx.save();
        ctx.translate(ft.x, ft.y);

        // Sweet-spot inner target ring
        ctx.strokeStyle = inBeat ? "#ffd166" : "rgba(255, 138, 66, 0.55)";
        ctx.lineWidth = inBeat ? (isBloom ? 6 : 3) : 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, baseR, 0, Math.PI * 2);
        ctx.stroke();

        // Shrinking beat cue ring (turns bright gold-white inside the beat window!)
        ctx.strokeStyle = inBeat ? "#fff7d6" : "#ff6b35";
        ctx.globalAlpha = inBeat ? 0.95 : 0.72;
        ctx.lineWidth = inBeat ? (isBloom ? 7 : 3.2) : 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, shrinkR, 0, Math.PI * 2);
        ctx.stroke();

        // 3 Anvil Forge Pips above enemy ([● ○ ○] / [● ● ○])
        if (!isBloom) {
          const py = -(ft.r || 20) - 34;
          for (let k = 0; k < 3; k++) {
            const px = (k - 1) * 14;
            const filled = k < st.forgeStacks;
            ctx.fillStyle = filled ? (st.forgeStacks === 2 ? "#ffd166" : "#ff6b35") : "rgba(15, 23, 42, 0.85)";
            ctx.strokeStyle = inBeat && k === st.forgeStacks ? "#fff7d6" : "#ff9f43";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(px, py - 5);
            ctx.lineTo(px + 5, py);
            ctx.lineTo(px, py + 5);
            ctx.lineTo(px - 5, py);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // 3. Flying shattered armor plate shards
    for (let i = 0; i < st.forgeShards.length; i++) {
      const sh = st.forgeShards[i];
      const a = Math.max(0, sh.life / sh.maxLife);
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.globalAlpha = a;
      ctx.fillStyle = isBloom ? "#ffd166" : sh.color;
      ctx.strokeStyle = "#fff5d6";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-sh.sz, -sh.sz * 0.55);
      ctx.lineTo(sh.sz * 0.9, -sh.sz * 0.25);
      ctx.lineTo(sh.sz * 0.45, sh.sz * 0.7);
      ctx.lineTo(-sh.sz * 0.75, sh.sz * 0.4);
      ctx.closePath();
      ctx.fill();
      if (!isBloom) ctx.stroke();
      ctx.restore();
    }

    // 4. V0213 Anvil Parry + V0214 Forge Master Phantom Counter + V0215 Mastery Routes!
    drawAnvilWeapons(game, st, ctx, isBloom);
    drawHammerCounters(game, st, ctx, isBloom);
    drawHammerMastery(game, st, ctx, isBloom);

    // 5. Render clear visual whiff recovery gauge around player when 砸空硬直 is active
    if (st.whiffTimer > 0 && st.whiffMax > 0) {
      const frac = Math.max(0, Math.min(1, st.whiffTimer / st.whiffMax));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.strokeStyle = "#ff9f43";
      ctx.globalAlpha = isBloom ? 0.55 : 0.85;
      ctx.lineWidth = isBloom ? 7 : 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 16, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
      ctx.stroke();
      ctx.restore();
    }
  });
}

function resolveForgeCadence(game, p, st, target, now) {
  if (!target || target.hp <= 0) return null;
  const elapsed = now - st.forgeLastHitTime;
  const sameTarget = st.forgeTargetId != null && target.id === st.forgeTargetId && st.forgeStacks > 0;
  const inBeatWindow = elapsed >= HAMMER_CONFIG.forgeBeatMin && elapsed <= HAMMER_CONFIG.forgeBeatMax;
  let onBeat = false;
  let reason = "start";
  let armorShattered = false;
  let bonusDmg = 0;

  if (sameTarget && inBeatWindow) {
    st.forgeStacks++;
    onBeat = true;
    st.forgeOnBeatHits++;
    reason = st.forgeStacks >= 3 ? "shatter" : "rhythm";
  } else {
    if (sameTarget && !inBeatWindow) {
      st.forgeOffBeatResets++;
      reason = elapsed < HAMMER_CONFIG.forgeBeatMin ? "too_early" : "too_late";
      game.vfx?.addText?.(target.x, target.y - (target.r || 20) - 34, elapsed < HAMMER_CONFIG.forgeBeatMin ? "过急 · 节拍重置" : "超时 · 节拍重置", "#94a3b8", 14, -36, 0.65);
    } else if (st.forgeTargetId != null && target.id !== st.forgeTargetId && st.forgeStacks > 0) {
      reason = "target_switch";
    }
    st.forgeStacks = 1;
  }

  st.forgeTargetId = target.id;
  st.forgeTarget = target;
  st.forgeLastHitTime = now;

  if (st.forgeStacks === 1) {
    game.vfx?.addRing?.(target.x, target.y, (target.r || 20) + 26, "#ff6b35", 3, 0.22);
  } else if (st.forgeStacks === 2) {
    // 2nd on-beat forge strike: metallic chime + heated anvil damage boost!
    bonusDmg = Math.round(HAMMER_CONFIG.baseDmg * (HAMMER_CONFIG.forgeBeat2DmgMult - 1) * (p.dmgMult || 1));
    target.hp -= bonusDmg;
    target.hitFlash = 0.14;
    if (getActiveHammerRoute() === "enchant") igniteHammerEnchant(game, st, { cycle: false });
    game.audio?.playPickup?.(true);
    game.vfx?.addRing?.(target.x, target.y, (target.r || 20) + 46, "#ffd166", 5, 0.28);
    game.vfx?.spawnSparks?.(target.x, target.y, 18, "#ffd166", null, Math.PI * 2, 120, 340);
    game.vfx?.addText?.(target.x, target.y - (target.r || 20) - 34, `锻打 II · 节拍精准 +${bonusDmg}`, "#ffd166", 18, -48, 0.78);
    if (target.hp <= 0) game._killEnemy?.(target);
  } else if (st.forgeStacks >= 3) {
    // 3rd on-beat forge strike: ARMOR DIRECTLY SHATTERED!
    armorShattered = true;
    st.forgeShatters++;
    st.forgeStacks = 0;
    st.forgeTargetId = null;
    st.forgeTarget = null;
    const hadArmor = !!target.armor;
    target.armor = false;
    target.armorBroken = true;
    target.armorShatterTimer = HAMMER_CONFIG.forgeShatterDuration;
    if (!target.knockImmune) {
      target.stunTimer = Math.max(target.stunTimer || 0, 1.2);
    }
    // Directly break guard / stagger bar on elites & bosses too!
    hitGuard(game, target, "parry");
    if (getActiveHammerRoute() === "enchant") igniteHammerEnchant(game, st, { cycle: false });

    // Shatter explosion damage + flying armor fragments
    bonusDmg = Math.round(HAMMER_CONFIG.forgeShatterBonusDmg * (p.dmgMult || 1));
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + (k % 2) * 0.22;
      const spd = 190 + (k % 4) * 75;
      st.forgeShards.push({
        x: target.x + Math.cos(a) * 10,
        y: target.y + Math.sin(a) * 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        rot: a,
        vrot: (k % 2 ? 1 : -1) * (8 + (k % 5) * 2),
        sz: 6 + (k % 3) * 2.5,
        color: k % 2 ? "#ff6b35" : "#64748b",
        life: 0.58,
        maxLife: 0.58,
      });
    }
    game.hitstop = Math.max(game.hitstop || 0, 0.092);
    game.audio?.playShieldBreak?.({ style: "hammer", x: target.x, y: target.y });
    game.audio?.playExecute?.();
    game.vfx?.addFlash?.("#ffd166", 0.30, 0.16);
    game.vfx?.addShake?.(18);
    game.vfx?.addRing?.(target.x, target.y, (target.r || 20) + 128, "#ffd166", 10, 0.44);
    game.vfx?.addRing?.(target.x, target.y, (target.r || 20) + 76, "#ff6b35", 7, 0.34);
    game.vfx?.spawnSparks?.(target.x, target.y, 38, "#ffd166", null, Math.PI * 2, 160, 520);
    game.vfx?.addText?.(target.x, target.y - (target.r || 20) - 42, hadArmor ? "三拍锻碎 · 护甲直接碎裂!!" : "三拍锻碎 · 破防崩裂!!", "#ffd166", 22, -56, 1.05);

    if (target.hp > 0) {
      target.hp -= bonusDmg;
      target.hitFlash = 0.2;
      if (target.hp <= 0) game._killEnemy?.(target);
    }
  }

  const forgeRec = {
    targetId: target.id,
    targetType: target.type,
    stacks: armorShattered ? 3 : st.forgeStacks,
    elapsed: +(sameTarget ? elapsed : 0).toFixed(3),
    onBeat,
    reason,
    armorShattered,
    armorAfter: !!target.armor,
    armorBroken: !!target.armorBroken,
    bonusDmg,
    time: +now.toFixed(3),
  };
  st.lastForge = forgeRec;
  st.forgeLog.push(forgeRec);
  if (st.forgeLog.length > 30) st.forgeLog.shift();
  game.lastHammerForge = forgeRec;
  game.events?.emit?.("hammer:forge", { player: p, enemy: target, forge: forgeRec });
  return forgeRec;
}

function triggerHammerShockwave(game, p, st, attack, isHeavy) {
  const idx = isHeavy ? 1 : 0;
  const aim = attack.aim ?? p.aimAngle ?? 0;
  const offset = HAMMER_CONFIG.impactOffset[idx] * (p.rangeMult || 1);
  const rawX = p.x + Math.cos(aim) * offset;
  const rawY = p.y + Math.sin(aim) * offset;
  const impactX = Math.max(24, Math.min((game.arenaW || 1440) - 24, rawX));
  const impactY = Math.max(24, Math.min((game.arenaH || 860) - 24, rawY));
  const routeMult = getActiveHammerRoute() === "quake" ? HAMMER_MASTERY_CONFIG.quakeRadiusMult : 1;
  const radius = HAMMER_CONFIG.shockwaveRadius[idx] * (p.moveMods?.hammerWave || 1) * routeMult * (p.rangeMult || 1) * (attack.rangeMult || 1);
  const baseSlam = (isHeavy ? HAMMER_CONFIG.heavyDmg : HAMMER_CONFIG.baseDmg) * (p.dmgMult || 1) * (attack.damageMult || 1);
  const waveDmg = Math.max(8, Math.round(baseSlam * HAMMER_CONFIG.shockwaveDmgMult[idx]));
  const kb = HAMMER_CONFIG.shockwaveKnock[idx] * (p.knockMult || 1);
  const stun = HAMMER_CONFIG.shockwaveStun[idx];

  // Record expanding molten shockwave ring for rendering
  st.shockwaves.push({
    x: impactX,
    y: impactY,
    radius,
    angle: aim,
    isHeavy,
    life: isHeavy ? 0.46 : 0.34,
    maxLife: isHeavy ? 0.46 : 0.34,
  });
  if (st.shockwaves.length > 10) st.shockwaves.shift();

  // Tactile VFX + low-end anvil slam audio
  game.vfx?.addRing?.(impactX, impactY, radius, isHeavy ? "#ffd166" : "#ff6b35", isHeavy ? 9 : 6, isHeavy ? 0.36 : 0.26);
  if (isHeavy) {
    game.vfx?.addRing?.(impactX, impactY, radius * 0.62, "#ff6b35", 6, 0.28);
  }
  game.vfx?.spawnSparks?.(impactX, impactY, isHeavy ? 32 : 18, isHeavy ? "#ffd166" : "#ff6b35", null, Math.PI * 2, 130, isHeavy ? 460 : 320);
  game.vfx?.addShake?.(isHeavy ? 14 : 7.5, Math.cos(aim), Math.sin(aim));
  game.audio?.playWallSlam?.({ style: "hammer", x: impactX, y: impactY });

  // Detonate volatile barrels within shockwave blast
  let shockHits = 0;
  const shockEnemies = [];
  for (const br of (game.barrels || []).slice().reverse()) {
    if (!br || br.hp <= 0) continue;
    if (Math.hypot(br.x - impactX, br.y - impactY) <= radius + br.r) {
      game.hitBarrel(br, 24);
      shockHits++;
    }
  }

  // Damage & radially push enemies inside shockwave radius (uses SpatialGrid when available!)
  const candidates = game.enemyGrid
    ? game.enemyGrid.queryRadius(impactX, impactY, radius + 8, []).slice().reverse()
    : (game.enemies || []).slice().reverse();

  for (const e of candidates) {
    if (!e || e.hp <= 0) continue;
    const dx = e.x - impactX, dy = e.y - impactY;
    const dist = Math.hypot(dx, dy);
    if (dist > radius + (e.r || 18)) continue;
    const a = dist > 1e-4 ? Math.atan2(dy, dx) : aim;
    const falloff = 1 - Math.min(0.32, (dist / Math.max(1, radius + (e.r || 18))) * 0.32);
    const dmg = Math.max(6, Math.round(waveDmg * falloff));
    game.damageEnemy(e, dmg, isHeavy && !!attack.forceCrit, Math.cos(a) * kb, Math.sin(a) * kb, false, false, {
      hammerShockwave: true,
      angle: a,
    });
    if (e.hp > 0 && !e.knockImmune) {
      e.stunTimer = Math.max(e.stunTimer || 0, stun);
    }
    hitGuard(game, e, isHeavy ? "heavy" : "light");
    shockEnemies.push(e);
    shockHits++;
  }

  return { impactX, impactY, radius, waveDmg, shockHits, shockEnemies };
}

export const hammer = {
  id: "hammer",
  name: "熔锻战锤",
  en: "FORGE WARHAMMER",
  icon: "hammer",
  color: "#ff6b35",
  heavyColor: "#ffd166",
  tag: "两段重砸 · 三拍碎甲 · 铁砧落锤",
  desc: "地心熔炉铸造的重型两段战锤：落地爆开熔岩冲击波，砸空有硬直；按节拍连砸三下直接碎甲；弹反震落敌械可拾取投掷；擦弹反击在身后唤出巨匠虚影，隔空落下熔金巨锤！",
  comboLen: HAMMER_CONFIG.comboLen,
  baseDmg: HAMMER_CONFIG.baseDmg,
  heavyDmg: HAMMER_CONFIG.heavyDmg,
  baseRange: HAMMER_CONFIG.baseRange,
  heavyRange: HAMMER_CONFIG.heavyRange,
  baseArc: HAMMER_CONFIG.baseArc,
  heavyArc: HAMMER_CONFIG.heavyArc,
  cd: HAMMER_CONFIG.cd,
  heavyCd: HAMMER_CONFIG.heavyCd,
  lunge: HAMMER_CONFIG.lunge,
  heavyLunge: HAMMER_CONFIG.heavyLunge,
  knock: HAMMER_CONFIG.knock,
  heavyKnock: HAMMER_CONFIG.heavyKnock,
  critBonus: 0.04,
  speedMult: 0.90,
  armorBonus: 0.30,
  style: "hammer",
  riposte: { name: "巨匠虚影 · 落锤", range: 1.45, color: "#ffd166" },

  onEquip(game) {
    ensureHammerHooks(game);
  },

  onTKey(game) {
    ensureHammerHooks(game);
    const p = game.player;
    if (!p || game.mode !== "playing") return null;
    const st = getHammerState(p);
    if (st.heldWeapon) return throwHeldEnemyWeapon(game, st);
    const picked = tryPickupDroppedWeapon(game, st);
    if (picked) return picked;
    const route = getActiveHammerRoute();
    if (route === "throw") return performHammerThrow(game, st);
    if (route === "enchant") return igniteHammerEnchant(game, st, { cycle: true });
    return null;
  },

  onRightClick(game, opts = {}) {
    if (!opts.short) return null;
    ensureHammerHooks(game);
    const p = game.player;
    if (!p || game.mode !== "playing") return null;
    const st = getHammerState(p);
    // Avoid throwing on the exact same click that just succeeded a parry
    if ((game.time || 0) - (st._lastParryTime ?? -9) < 0.24) return null;
    if (st.heldWeapon) return throwHeldEnemyWeapon(game, st);
    if (getActiveHammerRoute() === "throw") return performHammerThrow(game, st);
    return null;
  },

  onSlash(game, attack) {
    ensureHammerHooks(game);
    const p = game.player;
    if (!p) return;
    const st = getHammerState(p);
    p.slashSwingTimer = Math.max(p.slashSwingTimer, attack.isHeavy ? 0.30 : 0.20);
    st.slamCount++;
    st._inSwing = true;
    st._swingHitEnemies.length = 0;
  },

  onAfterSlash(game, attack, { hitCount = 0, barrelHits = 0 } = {}) {
    ensureHammerHooks(game);
    const p = game.player;
    if (!p) return;
    const st = getHammerState(p);
    st._inSwing = false;
    const directTargets = st._swingHitEnemies.slice();
    st._swingHitEnemies.length = 0;

    const isHeavy = !!attack.isHeavy;
    const idx = isHeavy ? 1 : 0;

    // Every slam lands with a ground shockwave!
    const wave = triggerHammerShockwave(game, p, st, attack, isHeavy);
    // V0215 Route 1 (地震): heavy slam or graze counter schedules 3 cascading aftershock eruptions!
    const activeRoute = getActiveHammerRoute();
    if (activeRoute === "quake" && (isHeavy || attack.riposte)) {
      scheduleQuakeAftershocks(game, st, wave.impactX, wave.impactY, attack.aim ?? p.aimAngle ?? 0, HAMMER_CONFIG.heavyDmg * (p.dmgMult || 1));
    }
    // V0214: Graze Riposte summons the Forge Master Phantom behind hero to drop a colossal remote hammer!
    const phantomStrike = attack.riposte ? performHammerGrazeCounter(game, st, { aim: attack.aim }) : null;
    const totalHits = hitCount + barrelHits + wave.shockHits + (phantomStrike ? 1 : 0);

    // V0212: Pick primary target for blacksmith forge rhythm — direct melee smash takes priority over shockwave splash!
    const primaryPool = directTargets.filter(e => e && e.hp > 0);
    const fallbackPool = primaryPool.length > 0 ? primaryPool : wave.shockEnemies.filter(e => e && e.hp > 0);
    // V0215 Route 3 (附魔): apply active rune proc across hit targets!
    if (activeRoute === "enchant" && fallbackPool.length > 0) {
      triggerEnchantOnSlam(game, st, wave.impactX, wave.impactY, fallbackPool, (isHeavy ? HAMMER_CONFIG.heavyDmg : HAMMER_CONFIG.baseDmg) * (p.dmgMult || 1));
    }

    let forgeRec = null;
    if (fallbackPool.length > 0) {
      let primary = null;
      let bestD = Infinity;
      for (const e of fallbackPool) {
        const d = Math.hypot(e.x - wave.impactX, e.y - wave.impactY);
        if (d < bestD) { bestD = d; primary = e; }
      }
      if (primary) {
        forgeRec = resolveForgeCadence(game, p, st, primary, game.time || 0);
      }
    }

    let whiffed = false;
    let whiffTimer = 0;
    if (totalHits === 0) {
      whiffed = true;
      whiffTimer = HAMMER_CONFIG.whiffStagger[idx] * (p.moveMods?.hammerWhiff || 1);
      st.whiffTimer = whiffTimer;
      st.whiffMax = whiffTimer;
      st.whiffCount++;
      p.hammerWhiffActive = true;
      p.slashCd += whiffTimer * HAMMER_CONFIG.whiffCdFactor;
      p.vx *= 0.32;
      p.vy *= 0.32;
      game.vfx?.spawnSparks?.(wave.impactX, wave.impactY, 10, "#94a3b8", -Math.PI * 0.5, 1.8, 50, 140);
      game.vfx?.addText?.(p.x, p.y - 46, isHeavy ? "重锤砸空 · 硬直!" : "砸空硬直", "#ff9f43", 17, -34, 0.72);
    } else {
      st.whiffTimer = 0;
      st.whiffMax = 0;
      st.hitCount++;
      p.hammerWhiffActive = false;
      game.hitstop = Math.max(game.hitstop || 0, isHeavy ? 0.068 : 0.036);
    }

    const rec = {
      step: attack.step,
      isHeavy,
      impactX: +wave.impactX.toFixed(1),
      impactY: +wave.impactY.toFixed(1),
      shockRadius: +wave.radius.toFixed(1),
      meleeHits: hitCount,
      shockHits: wave.shockHits,
      barrelHits,
      totalHits,
      whiffed,
      whiffTimer: +whiffTimer.toFixed(3),
      slashCdAfter: +p.slashCd.toFixed(3),
      forgeStacks: forgeRec ? forgeRec.stacks : st.forgeStacks,
      armorShattered: !!forgeRec?.armorShattered,
      time: +(game.time || 0).toFixed(3),
    };
    st.lastSlam = rec;
    st.slamLog.push(rec);
    if (st.slamLog.length > 30) st.slamLog.shift();
    game.lastHammerSlam = rec;
    game.events?.emit?.("hammer:slam", { player: p, weapon: hammer, slam: rec });
  },

  update(game, dt) {
    ensureHammerHooks(game);
    const p = game.player;
    if (!p) return;
    const st = getHammerState(p);

    // Advance shockwave visual rings
    for (let i = st.shockwaves.length - 1; i >= 0; i--) {
      st.shockwaves[i].life -= dt;
      if (st.shockwaves[i].life <= 0) st.shockwaves.splice(i, 1);
    }

    // Advance flying armor shatter shards
    for (let i = st.forgeShards.length - 1; i >= 0; i--) {
      const sh = st.forgeShards[i];
      sh.life -= dt;
      if (sh.life <= 0) { st.forgeShards.splice(i, 1); continue; }
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.vx *= Math.exp(-3.2 * dt);
      sh.vy = sh.vy * Math.exp(-2.8 * dt) + 240 * dt;
      sh.rot += sh.vrot * dt;
    }

    // Tick armor shatter vulnerability timers on enemies
    for (let i = 0; i < (game.enemies?.length || 0); i++) {
      const e = game.enemies[i];
      if (e && e.armorShatterTimer > 0) {
        e.armorShatterTimer = Math.max(0, e.armorShatterTimer - dt);
      }
    }

    // Expire stale forge rhythm lock automatically if player stopped hitting past forgeBeatMax
    if (st.forgeStacks > 0 && (game.time || 0) - st.forgeLastHitTime > HAMMER_CONFIG.forgeBeatMax + 0.05) {
      st.forgeStacks = 0;
      st.forgeTargetId = null;
      st.forgeTarget = null;
    }

    // V0213–V0215: Update anvil weapons, Forge Master Phantom counters & mastery routes (quake/throw/enchant)
    updateAnvilWeapons(game, st, dt);
    updateHammerCounters(game, st, dt);
    updateHammerMastery(game, st, dt);

    // Apply whiff recovery drag while recovering from a missed heavy slam
    if (st.whiffTimer > 0) {
      st.whiffTimer = Math.max(0, st.whiffTimer - dt);
      p.hammerWhiffActive = st.whiffTimer > 0;
      const damp = Math.exp(-HAMMER_CONFIG.whiffDrag * dt);
      p.vx *= damp;
      p.vy *= damp;
    } else if (p.hammerWhiffActive) {
      p.hammerWhiffActive = false;
    }
  },
};
