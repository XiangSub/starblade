// V0215 熔锻战锤精通三路线运行时逻辑（地震级联余震 / 回旋投锤 / 炎狱霜铁雷锻三符文附魔）
import { hitGuard } from "../finisher.js";
import { hammerRouteStore, HAMMER_RUNES } from "./hammer-routes.js";

export const HAMMER_MASTERY_CONFIG = Object.freeze({
  quakeRadiusMult: 1.30,
  quakeAftershockDelays: [0.16, 0.34, 0.52],
  quakeAftershockStepDist: 96,
  quakeAftershockRadius: [112, 134, 158],
  quakeAftershockDmgMult: 0.42,
  throwSpeed: 1040,
  throwOutSec: 0.36,
  throwMaxLife: 1.85,
  throwRadius: 28,
  throwDmg: 84,
  enchantDuration: 6.5,
  enchantFireBonusMult: 0.28,
  enchantFrostRadius: 136,
  enchantBoltRange: 250,
  enchantBoltDmg: 34,
});

export function ensureMasteryState(st) {
  if (!st.aftershocks) st.aftershocks = [];
  if (st.thrownHammer === undefined) st.thrownHammer = null;
  if (!st.enchant) st.enchant = { runeIdx: 0, rune: HAMMER_RUNES[0], timer: 0, procs: 0, ignites: 0 };
  if (!st.masteryStats) st.masteryStats = { aftershocks: 0, hammerThrows: 0, hammerCatches: 0, enchantProcs: 0 };
  return st;
}

export function getActiveHammerRoute() {
  return hammerRouteStore.getActiveId();
}

// Route 1: 地震 — schedule 3 cascading seismic aftershock eruptions along aim direction
export function scheduleQuakeAftershocks(game, st, originX, originY, aim, baseDmg) {
  ensureMasteryState(st);
  const aw = game.arenaW || 1440, ah = game.arenaH || 860;
  const ax = Math.cos(aim), ay = Math.sin(aim);
  for (let k = 0; k < HAMMER_MASTERY_CONFIG.quakeAftershockDelays.length; k++) {
    const dist = (k + 1) * HAMMER_MASTERY_CONFIG.quakeAftershockStepDist;
    const x = Math.max(32, Math.min(aw - 32, originX + ax * dist));
    const y = Math.max(32, Math.min(ah - 32, originY + ay * dist));
    st.aftershocks.push({
      waveIndex: k + 1,
      x, y,
      angle: aim,
      delay: HAMMER_MASTERY_CONFIG.quakeAftershockDelays[k],
      radius: HAMMER_MASTERY_CONFIG.quakeAftershockRadius[k],
      dmg: Math.max(12, Math.round(baseDmg * HAMMER_MASTERY_CONFIG.quakeAftershockDmgMult)),
    });
  }
}

// Route 2: 投锤 — launch boomerang molten warhammer that pierces out, explodes at apex, and boomerangs back!
export function performHammerThrow(game, st, opts = {}) {
  ensureMasteryState(st);
  const p = game.player;
  if (!p || st.thrownHammer) return null;
  const aim = opts.aim ?? p.aimAngle ?? 0;
  const spd = HAMMER_MASTERY_CONFIG.throwSpeed;
  const dmg = Math.round(HAMMER_MASTERY_CONFIG.throwDmg * (p.dmgMult || 1));
  const th = {
    x: p.x + Math.cos(aim) * 28,
    y: p.y + Math.sin(aim) * 28,
    vx: Math.cos(aim) * spd,
    vy: Math.sin(aim) * spd,
    angle: aim,
    spin: aim,
    r: HAMMER_MASTERY_CONFIG.throwRadius,
    dmg,
    outTimer: HAMMER_MASTERY_CONFIG.throwOutSec,
    returning: false,
    life: HAMMER_MASTERY_CONFIG.throwMaxLife,
    hitSet: new Set(),
    outHits: 0,
    returnHits: 0,
  };
  st.thrownHammer = th;
  st.masteryStats.hammerThrows++;
  game.lastHammerRouteOp = { route: "throw", op: "throw", dmg, angle: +aim.toFixed(3), time: +(game.time || 0).toFixed(3) };
  game.audio?.playSlash?.(2, game.combo || 0, "hammer", { x: p.x, y: p.y });
  game.vfx?.addRing?.(p.x, p.y, 78, "#ffd166", 5, 0.24);
  game.vfx?.spawnSparks?.(th.x, th.y, 14, "#ffd166", aim, 0.8, 160, 420);
  game.vfx?.addText?.(p.x, p.y - 52, "回旋投锤!!", "#ffd166", 19, -46, 0.78);
  game.events?.emit?.("hammer:throw", { player: p, hammer: th });
  return th;
}

// Route 3: 附魔 — cycle & ignite elemental forge rune (炎狱 / 霜铁 / 雷锻)
export function igniteHammerEnchant(game, st, { cycle = true } = {}) {
  ensureMasteryState(st);
  const p = game.player;
  if (!p) return null;
  if (cycle) {
    st.enchant.runeIdx = (st.enchant.runeIdx + 1) % HAMMER_RUNES.length;
  }
  const rune = HAMMER_RUNES[st.enchant.runeIdx] || HAMMER_RUNES[0];
  st.enchant.rune = rune;
  st.enchant.timer = HAMMER_MASTERY_CONFIG.enchantDuration;
  st.enchant.ignites++;
  game.lastHammerRouteOp = { route: "enchant", op: "ignite", rune: rune.id, name: rune.name, timer: st.enchant.timer, time: +(game.time || 0).toFixed(3) };
  game.audio?.playPickup?.(true);
  game.vfx?.addRing?.(p.x, p.y, 92, rune.color, 6, 0.30);
  game.vfx?.spawnSparks?.(p.x, p.y, 18, rune.accent, null, Math.PI * 2, 110, 320);
  game.vfx?.addText?.(p.x, p.y - 54, `符文附魔 · ${rune.name}!`, rune.color, 19, -44, 0.82);
  game.events?.emit?.("hammer:enchant", { player: p, rune: rune.id, name: rune.name, timer: st.enchant.timer });
  return rune;
}

export function triggerEnchantOnSlam(game, st, impactX, impactY, targets, baseDmg) {
  ensureMasteryState(st);
  if (getActiveHammerRoute() !== "enchant" || st.enchant.timer <= 0 || !targets.length) return 0;
  const p = game.player;
  const rune = st.enchant.rune || HAMMER_RUNES[0];
  let hits = 0;

  if (rune.id === "fire") {
    const bonus = Math.max(10, Math.round(baseDmg * HAMMER_MASTERY_CONFIG.enchantFireBonusMult));
    game.vfx?.addRing?.(impactX, impactY, 142, rune.color, 6, 0.32);
    game.vfx?.spawnSparks?.(impactX, impactY, 22, rune.color, null, Math.PI * 2, 120, 380);
    for (const e of targets) {
      if (!e || e.hp <= 0) continue;
      e.burnTimer = Math.max(e.burnTimer || 0, 4.0);
      e.hp -= bonus;
      e.hitFlash = 0.12;
      if (e.hp <= 0) game._killEnemy?.(e);
      hits++;
    }
  } else if (rune.id === "frost") {
    const rad = HAMMER_MASTERY_CONFIG.enchantFrostRadius;
    game.vfx?.addRing?.(impactX, impactY, rad, rune.color, 7, 0.34);
    game.vfx?.spawnSparks?.(impactX, impactY, 20, rune.accent, null, Math.PI * 2, 100, 320);
    const near = game.enemyGrid ? game.enemyGrid.queryRadius(impactX, impactY, rad, []).slice() : (game.enemies || []).slice();
    for (const e of near) {
      if (!e || e.hp <= 0) continue;
      if (Math.hypot(e.x - impactX, e.y - impactY) <= rad + (e.r || 18)) {
        e.chillTimer = Math.max(e.chillTimer || 0, 4.5);
        if (!e.knockImmune) e.stunTimer = Math.max(e.stunTimer || 0, 0.45);
        hits++;
      }
    }
  } else {
    // bolt: chain lightning arcs from primary target to up to 2 nearby enemies!
    const origin = targets[0];
    const dmg = Math.round(HAMMER_MASTERY_CONFIG.enchantBoltDmg * (p?.dmgMult || 1));
    const visited = new Set([origin.id]);
    let curr = origin;
    for (let j = 0; j < 2; j++) {
      const next = game.enemyGrid
        ? game.enemyGrid.queryNearest(curr.x, curr.y, HAMMER_MASTERY_CONFIG.enchantBoltRange, o => !visited.has(o.id))
        : (game.enemies || []).find(o => o && o.hp > 0 && !visited.has(o.id) && Math.hypot(o.x - curr.x, o.y - curr.y) <= HAMMER_MASTERY_CONFIG.enchantBoltRange);
      if (!next) break;
      visited.add(next.id);
      game.vfx?.addBolt?.(curr.x, curr.y, next.x, next.y, rune.color, 4, 0.24);
      next.hp -= dmg;
      next.hitFlash = 0.1;
      if (next.hp <= 0) game._killEnemy?.(next);
      curr = next;
      hits++;
    }
    if (hits === 0 && origin && origin.hp > 0) {
      game.vfx?.addRing?.(origin.x, origin.y, 88, rune.color, 5, 0.24);
      origin.hp -= dmg;
      if (origin.hp <= 0) game._killEnemy?.(origin);
      hits = 1;
    }
    game.audio?.playLightning?.();
  }

  if (hits > 0) {
    st.enchant.procs++;
    st.masteryStats.enchantProcs++;
    game.lastHammerRouteOp = { route: "enchant", op: "hit", rune: rune.id, name: rune.name, hits, time: +(game.time || 0).toFixed(3) };
    game.events?.emit?.("hammer:enchant_hit", { player: p, rune: rune.id, name: rune.name, hits });
  }
  return hits;
}

export function updateHammerMastery(game, st, dt) {
  ensureMasteryState(st);
  const p = game.player;
  if (!p) return;

  // Tick enchant rune timer
  if (st.enchant.timer > 0) {
    st.enchant.timer = Math.max(0, st.enchant.timer - dt);
  }

  // Tick Route 1: Quake cascading aftershocks
  for (let i = st.aftershocks.length - 1; i >= 0; i--) {
    const as = st.aftershocks[i];
    as.delay -= dt;
    if (as.delay > 0) continue;
    st.aftershocks.splice(i, 1);

    st.shockwaves.push({
      x: as.x, y: as.y, radius: as.radius, angle: as.angle,
      isHeavy: as.waveIndex === 3, life: 0.34, maxLife: 0.34,
    });
    if (st.shockwaves.length > 14) st.shockwaves.shift();

    game.audio?.playWallSlam?.({ style: "hammer", x: as.x, y: as.y });
    game.vfx?.addRing?.(as.x, as.y, as.radius, "#ff6b35", 7, 0.30);
    game.vfx?.spawnSparks?.(as.x, as.y, 16, "#ffd166", null, Math.PI * 2, 110, 340);
    game.vfx?.addShake?.(7);

    const cands = game.enemyGrid
      ? game.enemyGrid.queryRadius(as.x, as.y, as.radius + 8, []).slice().reverse()
      : (game.enemies || []).slice().reverse();
    let hits = 0;
    for (const e of cands) {
      if (!e || e.hp <= 0) continue;
      const dx = e.x - as.x, dy = e.y - as.y;
      if (Math.hypot(dx, dy) > as.radius + (e.r || 18)) continue;
      const a = Math.atan2(dy, dx);
      game.damageEnemy(e, as.dmg, as.waveIndex === 3, Math.cos(a) * 320, Math.sin(a) * 320, false, false, { hammerAftershock: true });
      if (e.hp > 0 && !e.knockImmune) e.stunTimer = Math.max(e.stunTimer || 0, 0.32);
      hitGuard(game, e, "light");
      hits++;
    }
    st.masteryStats.aftershocks++;
    game.lastHammerRouteOp = { route: "quake", op: "aftershock", waveIndex: as.waveIndex, hits, radius: as.radius, time: +(game.time || 0).toFixed(3) };
    game.events?.emit?.("hammer:aftershock", { player: p, waveIndex: as.waveIndex, hits, radius: as.radius, x: as.x, y: as.y });
  }

  // Tick Route 2: Boomerang Thrown Warhammer
  const th = st.thrownHammer;
  if (th) {
    th.life -= dt;
    th.spin += dt * 24;
    if (!th.returning) {
      th.outTimer -= dt;
      th.vx *= Math.exp(-2.2 * dt);
      th.vy *= Math.exp(-2.2 * dt);
      th.x += th.vx * dt;
      th.y += th.vy * dt;
      const aw = game.arenaW || 1440, ah = game.arenaH || 860;
      const hitEdge = th.x < 22 || th.x > aw - 22 || th.y < 22 || th.y > ah - 22 || !!game.world?.solid?.(th.x, th.y);
      if (th.outTimer <= 0 || hitEdge) {
        th.x = Math.max(22, Math.min(aw - 22, th.x));
        th.y = Math.max(22, Math.min(ah - 22, th.y));
        th.returning = true;
        th.hitSet.clear(); // Slice every enemy a 2nd time on the way back!
        game.audio?.playWallSlam?.({ style: "hammer", x: th.x, y: th.y });
        game.vfx?.addRing?.(th.x, th.y, 118, "#ffd166", 7, 0.30);
        game.vfx?.spawnSparks?.(th.x, th.y, 20, "#ff6b35", null, Math.PI * 2, 120, 360);
      }
    } else {
      const dx = p.x - th.x, dy = p.y - th.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d <= 44 || th.life <= 0) {
        const totalHits = th.outHits + th.returnHits;
        st.thrownHammer = null;
        st.masteryStats.hammerCatches++;
        p.slashCd = 0; // Catching instantly refreshes slam cooldown!
        game.audio?.playPickup?.(true);
        game.vfx?.addRing?.(p.x, p.y, 68, "#ffd166", 4, 0.22);
        game.vfx?.addText?.(p.x, p.y - 48, "接锤刷新!", "#ffd166", 17, -42, 0.7);
        game.lastHammerRouteOp = { route: "throw", op: "catch", outHits: th.outHits, returnHits: th.returnHits, totalHits, time: +(game.time || 0).toFixed(3) };
        game.events?.emit?.("hammer:throw_catch", { player: p, outHits: th.outHits, returnHits: th.returnHits, totalHits });
        return;
      }
      const sp = 1140;
      th.vx += ((dx / d) * sp - th.vx) * Math.min(1, dt * 11);
      th.vy += ((dy / d) * sp - th.vy) * Math.min(1, dt * 11);
      th.x += th.vx * dt;
      th.y += th.vy * dt;
    }

    // Thrown hammer hits enemies along both outbound & return paths!
    const targets = game.enemyGrid
      ? game.enemyGrid.queryRadius(th.x, th.y, th.r + 8, []).slice().reverse()
      : (game.enemies || []).slice().reverse();
    for (const e of targets) {
      if (!e || e.hp <= 0 || th.hitSet.has(e.id)) continue;
      const dx = e.x - th.x, dy = e.y - th.y, rad = th.r + (e.r || 18);
      if (dx * dx + dy * dy > rad * rad) continue;
      th.hitSet.add(e.id);
      if (th.returning) th.returnHits++;
      else th.outHits++;
      const a = Math.atan2(th.vy, th.vx);
      game.damageEnemy(e, th.dmg, th.returning, Math.cos(a) * 340, Math.sin(a) * 340, false, false, { hammerThrow: true });
      hitGuard(game, e, "heavy");
      game.vfx?.impact?.(e.x, e.y, a, "#ffd166", th.returning);
    }
  }
}

export function drawHammerMastery(game, st, ctx, isBloom) {
  ensureMasteryState(st);
  const p = game.player;
  const now = game.time || 0;

  // Draw active Elemental Rune Enchant aura around player (Route 3: 附魔)
  if (p && getActiveHammerRoute() === "enchant" && st.enchant.timer > 0) {
    const rune = st.enchant.rune || HAMMER_RUNES[0];
    const frac = Math.max(0, Math.min(1, st.enchant.timer / HAMMER_MASTERY_CONFIG.enchantDuration));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.strokeStyle = rune.color;
    ctx.globalAlpha = isBloom ? 0.55 : 0.85;
    ctx.lineWidth = isBloom ? 7 : 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, p.r + 22, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
    ctx.stroke();
    // 3 orbiting rune sparks
    for (let k = 0; k < 3; k++) {
      const a = now * 4.2 + (k * Math.PI * 2) / 3;
      ctx.fillStyle = rune.accent;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (p.r + 22), Math.sin(a) * (p.r + 22), isBloom ? 4.5 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw spinning boomerang Molten Warhammer in flight (Route 2: 投锤)
  const th = st.thrownHammer;
  if (th) {
    ctx.save();
    ctx.translate(th.x, th.y);
    // Fiery spin halo
    ctx.strokeStyle = th.returning ? "#ffd166" : "#ff6b35";
    ctx.globalAlpha = isBloom ? 0.72 : 0.85;
    ctx.lineWidth = isBloom ? 10 : 4;
    ctx.beginPath();
    ctx.arc(0, 0, th.r + 6, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(th.spin);
    ctx.globalAlpha = 1;
    // Spinning warhammer haft + massive molten anvil head
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = isBloom ? 7 : 4.5;
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(18, 0); ctx.stroke();
    ctx.fillStyle = isBloom ? "#ffd166" : "#ff6b35";
    ctx.strokeStyle = "#fff8dc";
    ctx.lineWidth = isBloom ? 4 : 2.2;
    ctx.beginPath();
    ctx.roundRect(6, -18, 22, 36, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff8dc";
    ctx.beginPath(); ctx.arc(17, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}
