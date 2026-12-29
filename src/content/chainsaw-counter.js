// V0219 咆哮链锯擦弹反击：擦弹蓄能后掷出链锯回旋两圈（总转角 4π），切割沿途敌人并清弹，接住时瞬间加满油！
import { hitGuard } from "../finisher.js";
import { releaseRiposte } from "../riposte.js";

export const CHAINSAW_COUNTER_CONFIG = Object.freeze({
  loops: 2,
  totalSweepRad: Math.PI * 4,
  durationSec: 1.24,
  outerRadius: 238,
  sawHitRadius: 42,
  bulletClearRadius: 48,
  hitCooldownPerEnemy: 0.22,
  baseDamage: 54,
  knockback: 185,
  catchPrewarmGrind: 0.65,
});

export function ensureChainsawCounterState(st) {
  if (!st) return st;
  if (st.boomerang === undefined) {
    st.boomerang = null;
    st.counterStats = {
      throws: 0,
      catches: 0,
      loopsCompletedTotal: 0,
      totalHits: 0,
      loop1Hits: 0,
      loop2Hits: 0,
      bulletsCleared: 0,
      lastRun: null,
      seq: 0,
    };
  }
  return st;
}

function computeOrbitRadius(u) {
  const clamped = Math.max(0, Math.min(1, u));
  const env = Math.sin(Math.PI * Math.pow(clamped, 0.85));
  const wave = 176 + 66 * Math.sin(clamped * Math.PI * 1.5);
  return Math.max(0, Math.min(CHAINSAW_COUNTER_CONFIG.outerRadius + 14, 24 * (1 - clamped) + env * wave));
}

export function launchChainsawGrazeCounter(game, p, st) {
  ensureChainsawCounterState(st);
  if (!p || st.boomerang) return null;

  const aim = p.aimAngle || 0;
  releaseRiposte(game, aim);

  st.sawing = false;
  st.biting = false;
  st.wallSliding = false;
  p.chainsawSawing = false;
  p.chainsawWallSlide = false;
  p.chainsawThrown = true;

  st.counterStats.seq++;
  st.counterStats.throws++;

  const bm = {
    id: `csb_${st.counterStats.seq}`,
    launchAngle: aim,
    age: 0,
    duration: CHAINSAW_COUNTER_CONFIG.durationSec,
    angleSwept: 0,
    spinAngle: aim,
    loopIndex: 1,
    loopsCompleted: 0,
    x: p.x + Math.cos(aim) * 28,
    y: p.y + Math.sin(aim) * 28,
    vx: 0,
    vy: 0,
    trail: [],
    hitTimers: new Map(),
    totalHits: 0,
    loop1Hits: 0,
    loop2Hits: 0,
    bulletsCleared: 0,
    fuelAtThrow: +st.fuel.toFixed(1),
    caught: false,
    createdAt: +(game.time || 0).toFixed(3),
  };

  st.boomerang = bm;
  st.counterStats.lastRun = {
    id: bm.id,
    fuelAtThrow: bm.fuelAtThrow,
    fuelAfterCatch: bm.fuelAtThrow,
    loopsCompleted: 0,
    totalAngleRad: 0,
    totalHits: 0,
    loop1Hits: 0,
    loop2Hits: 0,
    bulletsCleared: 0,
    caught: false,
  };
  game.lastChainsawCounter = st.counterStats.lastRun;

  game.audio?.playSlash?.(2, game.combo || 0, "chainsaw", { x: p.x, y: p.y });
  game.vfx?.spawnSparks?.(p.x, p.y, 18, "#ffd166", aim, 1.4, 140, 360);
  game.events?.emit?.("chainsaw:graze_throw", { player: p, id: bm.id, fuelAtThrow: bm.fuelAtThrow });
  return bm;
}

function finishBoomerangCatch(game, p, st, bm) {
  const fuelBefore = +st.fuel.toFixed(1);
  const wasDry = st.outOfFuel;
  bm.caught = true;
  bm.loopsCompleted = CHAINSAW_COUNTER_CONFIG.loops;
  st.boomerang = null;
  p.chainsawThrown = false;

  // Refill chainsaw fuel straight to 100% on catch (reigniting even from 0% blunt mode!)
  st.fuel = st.maxFuel;
  st.outOfFuel = false;
  p.chainsawBlunt = false;
  p.chainsawFuel = st.maxFuel;
  st.grindTime = Math.max(st.grindTime || 0, CHAINSAW_COUNTER_CONFIG.catchPrewarmGrind);
  st.fuelRefills = (st.fuelRefills || 0) + 1;
  st.lastRefill = {
    amount: +(st.maxFuel - fuelBefore).toFixed(1),
    fuel: st.maxFuel,
    reason: "graze_catch",
    reignited: wasDry,
    time: +(game.time || 0).toFixed(3),
  };

  st.counterStats.catches++;
  st.counterStats.loopsCompletedTotal += bm.loopsCompleted;
  if (st.counterStats.lastRun && st.counterStats.lastRun.id === bm.id) {
    Object.assign(st.counterStats.lastRun, {
      fuelAfterCatch: st.maxFuel,
      loopsCompleted: bm.loopsCompleted,
      totalAngleRad: +bm.angleSwept.toFixed(3),
      totalHits: bm.totalHits,
      loop1Hits: bm.loop1Hits,
      loop2Hits: bm.loop2Hits,
      bulletsCleared: bm.bulletsCleared,
      caught: true,
    });
  }

  game.audio?.playPickup?.(true);
  game.vfx?.addRing?.(p.x, p.y, 110, "#4ade80", 6, 0.32);
  game.vfx?.addRing?.(p.x, p.y, 74, "#ffd166", 4, 0.24);
  game.vfx?.spawnSparks?.(p.x, p.y, 24, "#ffd166", null, Math.PI * 2, 110, 320);
  game.vfx?.addText?.(p.x, p.y - 62, "接锯满油!!", "#4ade80", 21, -46, 0.92);
  game.events?.emit?.("chainsaw:graze_catch", {
    player: p,
    id: bm.id,
    fuelBefore,
    fuelAfter: st.fuel,
    loopsCompleted: bm.loopsCompleted,
    totalHits: bm.totalHits,
    loop1Hits: bm.loop1Hits,
    loop2Hits: bm.loop2Hits,
    bulletsCleared: bm.bulletsCleared,
  });
}

export function updateChainsawCounter(game, p, st, dt) {
  ensureChainsawCounterState(st);
  const bm = st.boomerang;
  if (!bm || !p) return false;

  bm.age += dt;
  const u = Math.min(1, bm.age / bm.duration);
  const prevX = bm.x, prevY = bm.y;

  // Sweep exact 4π radians (2 full revolutions) around the moving hero
  bm.angleSwept = u * CHAINSAW_COUNTER_CONFIG.totalSweepRad;
  bm.loopIndex = bm.angleSwept >= Math.PI * 2 ? 2 : 1;
  bm.loopsCompleted = Math.min(CHAINSAW_COUNTER_CONFIG.loops, Math.floor(bm.angleSwept / (Math.PI * 2)));
  bm.spinAngle += dt * 28;

  const orbitAng = bm.launchAngle + bm.angleSwept;
  const radius = computeOrbitRadius(u);
  const W = game.arenaW || 1680;
  const H = game.arenaH || 960;
  bm.x = Math.max(24, Math.min(W - 24, p.x + Math.cos(orbitAng) * radius));
  bm.y = Math.max(24, Math.min(H - 24, p.y + Math.sin(orbitAng) * radius));
  bm.vx = dt > 0 ? (bm.x - prevX) / dt : 0;
  bm.vy = dt > 0 ? (bm.y - prevY) / dt : 0;

  bm.trail.push({ x: bm.x, y: bm.y, loop: bm.loopIndex, life: 0.56, maxLife: 0.56 });
  if (bm.trail.length > 72) bm.trail.shift();
  for (let i = bm.trail.length - 1; i >= 0; i--) {
    bm.trail[i].life -= dt;
    if (bm.trail[i].life <= 0) bm.trail.splice(i, 1);
  }

  // Decay per-enemy hit cooldowns so both Loop 1 and Loop 2 shred enemies cleanly
  for (const [enemy, tLeft] of bm.hitTimers.entries()) {
    const next = tLeft - dt;
    if (next <= 0 || !enemy || enemy.hp <= 0) bm.hitTimers.delete(enemy);
    else bm.hitTimers.set(enemy, next);
  }

  // Clear hostile projectiles along the spinning saw path
  const bRad = CHAINSAW_COUNTER_CONFIG.bulletClearRadius;
  for (let i = (game.bullets?.length || 0) - 1; i >= 0; i--) {
    const b = game.bullets[i];
    if (!b || b.friendly) continue;
    if (Math.hypot(b.x - bm.x, b.y - bm.y) <= bRad + (b.r || 8)) {
      game.vfx?.spawnSparks?.(b.x, b.y, 6, "#ffd166");
      if (typeof game._removeBullet === "function") game._removeBullet(i);
      else game.bullets.splice(i, 1);
      bm.bulletsCleared++;
      st.counterStats.bulletsCleared++;
    }
  }

  // Detonate volatile barrels along the saw orbit
  for (const br of (game.barrels || []).slice().reverse()) {
    if (!br || br.hp <= 0) continue;
    if (Math.hypot(br.x - bm.x, br.y - bm.y) <= CHAINSAW_COUNTER_CONFIG.sawHitRadius + (br.r || 18)) {
      game.hitBarrel(br, 24);
    }
  }

  // Shred enemies along both boomerang loops!
  const hitR = CHAINSAW_COUNTER_CONFIG.sawHitRadius * (p.rangeMult || 1);
  const dmg = Math.max(12, Math.round(CHAINSAW_COUNTER_CONFIG.baseDamage * (p.dmgMult || 1)));
  const cands = game.enemyGrid
    ? game.enemyGrid.queryRadius(bm.x, bm.y, hitR + 28, []).slice().reverse()
    : (game.enemies || []).slice().reverse();

  const moveAng = Math.atan2(bm.vy, bm.vx);
  const kb = CHAINSAW_COUNTER_CONFIG.knockback * (p.knockMult || 1);
  for (const e of cands) {
    if (!e || e.hp <= 0 || bm.hitTimers.has(e)) continue;
    if (Math.hypot(e.x - bm.x, e.y - bm.y) > hitR + (e.r || 18)) continue;
    bm.hitTimers.set(e, CHAINSAW_COUNTER_CONFIG.hitCooldownPerEnemy);
    game.damageEnemy(e, dmg, true, Math.cos(moveAng) * kb, Math.sin(moveAng) * kb, bm.loopIndex === 2, false, {
      chainsawBoomerang: true,
      loopIndex: bm.loopIndex,
      angle: moveAng,
    });
    hitGuard(game, e, "heavy");
    bm.totalHits++;
    st.counterStats.totalHits++;
    if (bm.loopIndex === 1) {
      bm.loop1Hits++;
      st.counterStats.loop1Hits++;
    } else {
      bm.loop2Hits++;
      st.counterStats.loop2Hits++;
    }
    game.vfx?.spawnSparks?.(e.x, e.y, 10, bm.loopIndex === 2 ? "#ffd166" : "#ff5a36", moveAng + Math.PI * 0.65, 1.1, 150, 380);
    game.vfx?.addShake?.(3.2, Math.cos(moveAng), Math.sin(moveAng));
    game.audio?.playSlash?.(bm.loopIndex, game.combo || 0, "chainsaw", { x: bm.x, y: bm.y });
  }

  if (st.counterStats.lastRun && st.counterStats.lastRun.id === bm.id) {
    st.counterStats.lastRun.loopsCompleted = bm.loopsCompleted;
    st.counterStats.lastRun.totalAngleRad = +bm.angleSwept.toFixed(3);
    st.counterStats.lastRun.totalHits = bm.totalHits;
    st.counterStats.lastRun.loop1Hits = bm.loop1Hits;
    st.counterStats.lastRun.loop2Hits = bm.loop2Hits;
    st.counterStats.lastRun.bulletsCleared = bm.bulletsCleared;
  }

  if (u >= 1) {
    finishBoomerangCatch(game, p, st, bm);
  }
  return true;
}

export function drawChainsawCounter(ctx, isBloom, p, st) {
  if (!ctx || !st?.boomerang) return;
  const bm = st.boomerang;

  // 1. Twin-loop glowing orbital ribbon trail (Loop 1 crimson-orange, Loop 2 molten gold!)
  if (bm.trail.length >= 2) {
    ctx.save();
    ctx.lineCap = "round";
    for (let i = 1; i < bm.trail.length; i++) {
      const a = bm.trail[i - 1];
      const b = bm.trail[i];
      const frac = Math.max(0, b.life / b.maxLife);
      const isSecond = b.loop === 2;
      ctx.strokeStyle = isSecond ? "#ffd166" : "#ff4d5a";
      ctx.globalAlpha = (isBloom ? 0.62 : 0.84) * frac;
      ctx.lineWidth = (isBloom ? 14 : 6.5) * frac;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      if (!isBloom) {
        ctx.strokeStyle = "#fff7d6";
        ctx.globalAlpha = 0.65 * frac;
        ctx.lineWidth = 2.2 * frac;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 2. Subtle tether arc linking spinning chainsaw back toward hero's catching hand
  if (!isBloom && p) {
    ctx.save();
    ctx.strokeStyle = bm.loopIndex === 2 ? "rgba(255, 209, 102, 0.34)" : "rgba(255, 90, 54, 0.26)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(bm.x, bm.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 3. Spinning Roaring Chainsaw Disc + Body
  ctx.save();
  ctx.translate(bm.x, bm.y);

  // Outer whirling saw-blur aura
  const r = CHAINSAW_COUNTER_CONFIG.sawHitRadius;
  const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, r + 10);
  grad.addColorStop(0, "rgba(255, 245, 200, 0.45)");
  grad.addColorStop(0.55, bm.loopIndex === 2 ? "rgba(255, 209, 102, 0.34)" : "rgba(255, 59, 92, 0.32)");
  grad.addColorStop(1, "rgba(255, 59, 92, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(bm.spinAngle);

  // Whirling serrated buzz-ring
  ctx.strokeStyle = bm.loopIndex === 2 ? "#ffd166" : "#ff4d5a";
  ctx.globalAlpha = isBloom ? 0.88 : 0.96;
  ctx.lineWidth = isBloom ? 8 : 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
  ctx.stroke();

  if (!isBloom) {
    // 12 radial jagged chainsaw teeth around perimeter
    ctx.fillStyle = "#fff8dc";
    const teeth = 12;
    for (let k = 0; k < teeth; k++) {
      const a = (k / teeth) * Math.PI * 2;
      const rIn = r * 0.78;
      const rOut = r * 1.04;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      ctx.lineTo(Math.cos(a + 0.14) * rOut, Math.sin(a + 0.14) * rOut);
      ctx.lineTo(Math.cos(a + 0.28) * rIn, Math.sin(a + 0.28) * rIn);
      ctx.closePath();
      ctx.fill();
    }

    // Industrial chainsaw chassis spinning at core
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-28, -9, 56, 18, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ff3b5c";
    ctx.beginPath();
    ctx.roundRect(-14, -7, 20, 14, 3);
    ctx.fill();

    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(18, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
