// V0214 熔锻战锤擦弹反击：擦弹蓄能后攻击，身后浮现巍峨巨匠虚影，隔空在远处目标上空落下一记熔金巨锤。
import { hitGuard } from "../finisher.js";
import { reachMult } from "./reach.js";

export const HAMMER_COUNTER_CONFIG = Object.freeze({
  maxLockRange: 320,
  defaultDropDist: 190,
  windupSec: 0.16,
  totalLifeSec: 0.88,
  impactRadius: 120,
  bulletClearRadius: 120,
  baseDamage: 148,
  knockback: 580,
  stunSec: 1.1,
  phantomBehindDist: 44,
});

export function ensureCounterState(st) {
  if (!st.phantomStrikes) st.phantomStrikes = [];
  if (!st.counterStats) {
    st.counterStats = {
      triggers: 0,
      impacts: 0,
      totalHits: 0,
      bulletsCleared: 0,
      lastStrike: null,
      seq: 0,
    };
  }
  return st;
}

function pickRemoteTarget(game, p, aim) {
  const maxR = HAMMER_COUNTER_CONFIG.maxLockRange;
  const ax = Math.cos(aim), ay = Math.sin(aim);
  const aw = game.arenaW || 1440, ah = game.arenaH || 860;
  let best = null;
  let bestScore = Infinity;

  for (const e of game.enemies || []) {
    if (!e || e.hp <= 0) continue;
    const dx = e.x - p.x, dy = e.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) continue;
    const dot = dist > 1 ? (dx * ax + dy * ay) / dist : 1;
    // Strongly favor enemies in front of the player's aim cone, while still locking onto nearby threats
    const anglePenalty = dot >= 0.35 ? (1 - dot) * 180 : 340 + (1 - dot) * 260;
    const score = dist * 0.65 + anglePenalty - (e.isBoss ? 90 : e.elite ? 45 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }

  if (best) {
    return { enemy: best, x: best.x, y: best.y, locked: true };
  }
  const d = HAMMER_COUNTER_CONFIG.defaultDropDist;
  return {
    enemy: null,
    x: Math.max(48, Math.min(aw - 48, p.x + ax * d)),
    y: Math.max(48, Math.min(ah - 48, p.y + ay * d)),
    locked: false,
  };
}

export function performHammerGrazeCounter(game, st, opts = {}) {
  ensureCounterState(st);
  const p = game.player;
  if (!p) return null;

  const aim = opts.aim ?? p.aimAngle ?? 0;
  const pick = pickRemoteTarget(game, p, aim);
  const behindDist = HAMMER_COUNTER_CONFIG.phantomBehindDist;
  const anchorX = p.x - Math.cos(aim) * behindDist;
  const anchorY = p.y - Math.sin(aim) * behindDist;

  st.counterStats.seq++;
  const strike = {
    id: `hgc_${st.counterStats.seq}`,
    anchorX,
    anchorY,
    originX: p.x,
    originY: p.y,
    targetX: pick.x,
    targetY: pick.y,
    targetEnemy: pick.enemy,
    locked: pick.locked,
    aim,
    age: 0,
    windup: HAMMER_COUNTER_CONFIG.windupSec,
    life: HAMMER_COUNTER_CONFIG.totalLifeSec,
    impacted: false,
    hits: 0,
    bulletsCleared: 0,
    radius: HAMMER_COUNTER_CONFIG.impactRadius * reachMult(p),
    dmg: Math.round(HAMMER_COUNTER_CONFIG.baseDamage * (p.dmgMult || 1)),
    createdAt: +(game.time || 0).toFixed(3),
  };

  st.phantomStrikes.push(strike);
  if (st.phantomStrikes.length > 4) st.phantomStrikes.shift();

  st.counterStats.triggers++;
  const summary = {
    id: strike.id,
    anchorX: +anchorX.toFixed(1),
    anchorY: +anchorY.toFixed(1),
    targetX: +strike.targetX.toFixed(1),
    targetY: +strike.targetY.toFixed(1),
    distance: +Math.hypot(strike.targetX - p.x, strike.targetY - p.y).toFixed(1),
    locked: strike.locked,
    impacted: false,
    hits: 0,
    bulletsCleared: 0,
    time: strike.createdAt,
  };
  st.counterStats.lastStrike = summary;
  game.lastHammerCounter = summary;

  // Immediate spectral summon cue behind player + target lock rune at distant drop site
  game.audio?.playPickup?.(true);
  game.vfx?.addRing?.(anchorX, anchorY, 84, "#ffd166", 5, 0.26);
  game.vfx?.addRing?.(strike.targetX, strike.targetY, strike.radius * 0.55, "#ff6b35", 4, 0.22);
  game.vfx?.spawnSparks?.(anchorX, anchorY, 16, "#ffd166", aim, 1.4, 90, 260);
  game.events?.emit?.("hammer:grazeCounter", { player: p, strike: summary });
  return strike;
}

function resolvePhantomImpact(game, st, strike) {
  const p = game.player;
  if (!p) return;
  strike.impacted = true;
  st.counterStats.impacts++;

  // Track locked target smoothly during the short 0.16s drop if it is still alive
  if (strike.targetEnemy && strike.targetEnemy.hp > 0) {
    strike.targetX = strike.targetEnemy.x;
    strike.targetY = strike.targetEnemy.y;
  }

  const ix = strike.targetX;
  const iy = strike.targetY;
  const rad = strike.radius;

  // Clear enemy projectiles caught inside the remote phantom crater!
  const bRad = HAMMER_COUNTER_CONFIG.bulletClearRadius;
  let cleared = 0;
  for (let i = (game.bullets?.length || 0) - 1; i >= 0; i--) {
    const b = game.bullets[i];
    if (!b || b.friendly) continue;
    if (Math.hypot(b.x - ix, b.y - iy) <= bRad + (b.r || 8)) {
      game.vfx?.spawnSparks?.(b.x, b.y, 5, "#ffd166");
      if (typeof game._removeBullet === "function") game._removeBullet(i);
      else game.bullets.splice(i, 1);
      cleared++;
    }
  }
  strike.bulletsCleared = cleared;
  st.counterStats.bulletsCleared += cleared;

  // Detonate volatile barrels in the impact zone
  for (const br of (game.barrels || []).slice().reverse()) {
    if (!br || br.hp <= 0) continue;
    if (Math.hypot(br.x - ix, br.y - iy) <= rad + br.r) game.hitBarrel(br, 30);
  }

  // Heavy remote AoE damage + stagger + guard crush
  const candidates = game.enemyGrid
    ? game.enemyGrid.queryRadius(ix, iy, rad + 10, []).slice().reverse()
    : (game.enemies || []).slice().reverse();
  let hits = 0;
  const kb = HAMMER_COUNTER_CONFIG.knockback * (p.knockMult || 1);
  for (const e of candidates) {
    if (!e || e.hp <= 0) continue;
    const dx = e.x - ix, dy = e.y - iy;
    const dist = Math.hypot(dx, dy);
    if (dist > rad + (e.r || 18)) continue;
    const a = dist > 1e-4 ? Math.atan2(dy, dx) : strike.aim;
    game.damageEnemy(e, strike.dmg, true, Math.cos(a) * kb, Math.sin(a) * kb, true, false, {
      hammerPhantom: true,
      angle: a,
    });
    if (e.hp > 0 && !e.knockImmune) {
      e.stunTimer = Math.max(e.stunTimer || 0, HAMMER_COUNTER_CONFIG.stunSec);
    }
    hitGuard(game, e, "heavy");
    if (e.elite || e.isBoss) hitGuard(game, e, "heavy");
    hits++;
  }
  strike.hits = hits;
  st.counterStats.totalHits += hits;

  if (st.counterStats.lastStrike && st.counterStats.lastStrike.id === strike.id) {
    st.counterStats.lastStrike.impacted = true;
    st.counterStats.lastStrike.hits = hits;
    st.counterStats.lastStrike.bulletsCleared = cleared;
    st.counterStats.lastStrike.targetX = +ix.toFixed(1);
    st.counterStats.lastStrike.targetY = +iy.toFixed(1);
  }

  // Colossal golden-molten impact spectacle!
  game.hitstop = Math.max(game.hitstop || 0, 0.088);
  game.audio?.playBossRoar?.();
  game.audio?.playWallSlam?.({ style: "hammer", x: ix, y: iy });
  game.audio?.playExecute?.();
  game.vfx?.addFlash?.("#ffd166", 0.28, 0.16);
  game.vfx?.addShake?.(18, Math.cos(strike.aim), Math.sin(strike.aim));
  game.vfx?.addRing?.(ix, iy, rad, "#ffd166", 11, 0.44);
  game.vfx?.addRing?.(ix, iy, rad * 0.64, "#ff6b35", 7, 0.34);
  game.vfx?.spawnSparks?.(ix, iy, 40, "#ffd166", null, Math.PI * 2, 160, 560);
  game.vfx?.addText?.(ix, iy - 72, "隔空重锤!!", "#ffd166", 23, -52, 0.98);
  game.events?.emit?.("hammer:grazeCounterImpact", { player: p, strike, hits, bulletsCleared: cleared });
}

export function updateHammerCounters(game, st, dt) {
  ensureCounterState(st);
  for (let i = st.phantomStrikes.length - 1; i >= 0; i--) {
    const s = st.phantomStrikes[i];
    s.age += dt;
    if (!s.impacted && s.targetEnemy && s.targetEnemy.hp > 0) {
      s.targetX = s.targetEnemy.x;
      s.targetY = s.targetEnemy.y;
    }
    if (!s.impacted && s.age >= s.windup) {
      resolvePhantomImpact(game, st, s);
    }
    if (s.age >= s.life) {
      st.phantomStrikes.splice(i, 1);
    }
  }
}

function drawForgeMasterSilhouette(ctx, x, y, facing, swingProg, alpha, isBloom) {
  ctx.save();
  ctx.translate(x, y);
  const flip = Math.cos(facing) < 0 ? -1 : 1;
  ctx.scale(flip, 1);
  ctx.globalAlpha = alpha * (isBloom ? 0.72 : 0.88);

  // Towering spectral molten-gold aura behind Forge Master (巨匠虚影)
  const aura = ctx.createRadialGradient(0, -24, 6, 0, -24, 72);
  aura.addColorStop(0, "rgba(255, 226, 138, 0.48)");
  aura.addColorStop(0.55, "rgba(255, 107, 53, 0.24)");
  aura.addColorStop(1, "rgba(255, 107, 53, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, -24, 72, 0, Math.PI * 2);
  ctx.fill();

  // Flowing spectral ember mantle & broad armored blacksmith torso
  ctx.fillStyle = isBloom ? "#ff6b35" : "rgba(255, 132, 56, 0.34)";
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = isBloom ? 4.5 : 2.2;
  ctx.beginPath();
  ctx.moveTo(-28, 22);
  ctx.quadraticCurveTo(-38, -14, -24, -42);
  ctx.lineTo(24, -42);
  ctx.quadraticCurveTo(38, -14, 28, 22);
  ctx.quadraticCurveTo(0, 12, -28, 22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Heavy forge pauldrons (shoulderguards)
  for (const sx of [-26, 26]) {
    ctx.fillStyle = isBloom ? "#ffd166" : "rgba(255, 174, 76, 0.5)";
    ctx.beginPath();
    ctx.ellipse(sx, -34, 15, 10, sx < 0 ? -0.35 : 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Horned anvil-crown helm + blazing visor slit
  ctx.fillStyle = isBloom ? "#ffd166" : "rgba(255, 196, 92, 0.45)";
  ctx.beginPath();
  ctx.arc(0, -56, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Twin forge anvil horns
  ctx.beginPath();
  ctx.moveTo(-12, -66); ctx.lineTo(-24, -84); ctx.lineTo(-6, -70);
  ctx.moveTo(12, -66); ctx.lineTo(24, -84); ctx.lineTo(6, -70);
  ctx.fill();
  ctx.stroke();
  // Glowing white-gold eyes
  ctx.fillStyle = "#fff8dc";
  ctx.fillRect(-7, -58, 16, 3.6);

  // Phantom's spectral arm & colossal warhammer swinging overhead -> forward!
  const armAngle = -2.25 + swingProg * 2.55;
  ctx.save();
  ctx.translate(14, -34);
  ctx.rotate(armAngle);
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = isBloom ? 7 : 4.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(54, 0);
  ctx.stroke();
  // Giant spectral hammer head
  ctx.fillStyle = isBloom ? "#ffd166" : "rgba(255, 120, 52, 0.65)";
  ctx.strokeStyle = "#fff5d6";
  ctx.lineWidth = isBloom ? 4 : 2.2;
  ctx.beginPath();
  ctx.roundRect(44, -22, 26, 44, 5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawRemoteSpectralHammer(ctx, strike, isBloom) {
  const ix = strike.targetX, iy = strike.targetY;
  const windT = Math.max(0, Math.min(1, strike.age / strike.windup));
  const afterT = strike.impacted ? Math.max(0, Math.min(1, (strike.age - strike.windup) / (strike.life - strike.windup))) : 0;
  const fade = strike.impacted ? Math.max(0, 1 - afterT) : 1;

  ctx.save();
  // Golden tether arc connecting Forge Master Phantom behind hero to remote drop point!
  ctx.strokeStyle = "#ffd166";
  ctx.globalAlpha = (isBloom ? 0.36 : 0.48) * fade;
  ctx.lineWidth = isBloom ? 5 : 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  const midX = (strike.anchorX + ix) * 0.5;
  const midY = Math.min(strike.anchorY, iy) - 68;
  ctx.moveTo(strike.anchorX, strike.anchorY - 38);
  ctx.quadraticCurveTo(midX, midY, ix, iy - (1 - windT) * 140);
  ctx.stroke();
  ctx.setLineDash([]);

  // Ground target rune circle & post-impact molten crater
  ctx.translate(ix, iy);
  if (!strike.impacted) {
    const r = strike.radius * (0.45 + 0.55 * (1 - windT * 0.5));
    ctx.strokeStyle = "#ffd166";
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = isBloom ? 6 : 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#ff6b35";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, strike.radius * 0.25, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Glowing golden pillar of forge light & radial fissures at impact!
    const pillarW = 54 * (1 - afterT * 0.65);
    const pGrad = ctx.createLinearGradient(0, -220, 0, 20);
    pGrad.addColorStop(0, "rgba(255, 209, 102, 0)");
    pGrad.addColorStop(0.55, `rgba(255, 209, 102, ${(isBloom ? 0.34 : 0.22) * fade})`);
    pGrad.addColorStop(1, `rgba(255, 107, 53, ${(isBloom ? 0.42 : 0.28) * fade})`);
    ctx.fillStyle = pGrad;
    ctx.fillRect(-pillarW * 0.5, -220, pillarW, 240);

    // Expanding molten shockwave rings & cracks
    const ringR = strike.radius * (0.3 + 0.7 * Math.pow(afterT, 0.5));
    ctx.strokeStyle = "#ffd166";
    ctx.globalAlpha = 0.92 * fade;
    ctx.lineWidth = (isBloom ? 12 : 5.5) * (1 - afterT * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    if (!isBloom) {
      ctx.strokeStyle = "#ff8c42";
      ctx.globalAlpha = 0.8 * fade;
      ctx.lineWidth = 2.4;
      for (let c = 0; c < 10; c++) {
        const a = (c / 10) * Math.PI * 2 + 0.15;
        const len = ringR * (0.55 + (c % 2) * 0.35);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
        ctx.lineTo(Math.cos(a + 0.06) * len * 0.55, Math.sin(a + 0.06) * len * 0.55);
        ctx.lineTo(Math.cos(a - 0.04) * len, Math.sin(a - 0.04) * len);
        ctx.stroke();
      }
    }
  }

  // Colossal descending spectral warhammer above the remote drop site!
  const skyY = strike.impacted ? 0 : -(1 - Math.pow(windT, 2.2)) * 185;
  ctx.save();
  ctx.translate(0, skyY);
  ctx.globalAlpha = fade * (isBloom ? 0.8 : 0.94);
  // Haft extending upward from the colossal hammer head
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = isBloom ? 10 : 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, -108);
  ctx.lineTo(0, -18);
  ctx.stroke();
  // Massive horizontal molten-gold warhammer head slamming flat onto the ground!
  ctx.fillStyle = isBloom ? "#ffd166" : "rgba(255, 118, 48, 0.78)";
  ctx.strokeStyle = "#fff8dc";
  ctx.lineWidth = isBloom ? 5 : 2.8;
  ctx.beginPath();
  ctx.moveTo(-48, -30);
  ctx.lineTo(48, -30);
  ctx.lineTo(58, -14);
  ctx.lineTo(52, 8);
  ctx.lineTo(-52, 8);
  ctx.lineTo(-58, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Radiant molten anvil core glyph
  ctx.fillStyle = "#fff8dc";
  ctx.beginPath();
  ctx.arc(0, -11, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

export function drawHammerCounters(game, st, ctx, isBloom) {
  ensureCounterState(st);
  const p = game.player;

  // Ready aura: while p.riposte > 0 after grazing, show the waiting Forge Master Phantom faintly behind the player!
  if (p && p.riposte > 0 && st.phantomStrikes.length === 0) {
    const aim = p.aimAngle || 0;
    const ax = p.x - Math.cos(aim) * 38;
    const ay = p.y - Math.sin(aim) * 38;
    const pulse = 0.36 + Math.sin((game.time || 0) * 11) * 0.12;
    drawForgeMasterSilhouette(ctx, ax, ay, aim, 0.08, pulse, isBloom);
  }

  // Active remote phantom strikes!
  for (let i = 0; i < st.phantomStrikes.length; i++) {
    const s = st.phantomStrikes[i];
    const swingProg = Math.min(1, s.age / Math.max(0.01, s.windup));
    const afterT = s.impacted ? Math.min(1, (s.age - s.windup) / Math.max(0.01, s.life - s.windup)) : 0;
    const alpha = s.impacted ? Math.max(0, 1 - afterT) : Math.min(1, 0.45 + swingProg * 0.55);
    drawForgeMasterSilhouette(ctx, s.anchorX, s.anchorY, s.aim, swingProg, alpha, isBloom);
    drawRemoteSpectralHammer(ctx, s, isBloom);
  }
}
