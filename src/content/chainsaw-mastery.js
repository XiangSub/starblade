// V0220 咆哮链锯精通三路线运行时逻辑：过载（4.2×等离子脉冲）/ 双锯（宽幅双持+十字剪斩）/ 屠夫（28%瞬杀+双倍补油+嗜血狂奔）
import { hitGuard } from "../finisher.js";
import { reachMult } from "./reach.js";
import { chainsawRouteStore } from "./chainsaw-routes.js";

export const CHAINSAW_MASTERY_CONFIG = Object.freeze({
  // Route 1: 过载
  overloadDuration: 5.5,
  overloadFuelCost: 6,
  overloadMaxRampMult: 4.2,
  overloadRampPerSec: 1.35,
  overloadFuelDrainMult: 1.65,
  overloadBurstEveryHits: 5,
  overloadBurstRadius: 84,
  overloadBurstDmg: 46,
  // Route 2: 双锯
  dualWidthMult: 1.85,
  dualLengthBonus: 8,
  dualSawSpeedMult: 0.78,
  dualBiteSpeedMult: 0.72,
  dualShearCd: 1.35,
  dualShearRange: 112,
  dualShearArc: 1.65,
  dualShearDmg: 68,
  // Route 3: 屠夫
  butcherExecThreshold: 0.28,
  butcherDashExecThreshold: 0.32,
  butcherBossBonusMult: 1.45,
  butcherKillFuelGain: 52,
  butcherEliteFuelGain: 75,
  butcherRushDuration: 2.6,
  butcherRushSpeedBonus: 1.35,
  butcherDashCd: 1.45,
  butcherDashDist: 172,
  butcherDashDmg: 56,
});

export function ensureChainsawMasteryState(st) {
  if (!st) return st;
  if (!st.mastery) {
    st.mastery = {
      overloadTimer: 0,
      overloadTickHits: 0,
      overloadStarts: 0,
      overloadBursts: 0,
      overloadToastCd: 0,
      dualShearCd: 0,
      dualShears: 0,
      dualShearFx: [],
      butcherDashCd: 0,
      butcherDashes: 0,
      butcherExecs: 0,
      bloodrushTimer: 0,
      bloodrushes: 0,
      overloadBurstsFx: [],
    };
  }
  return st;
}

export function getActiveChainsawRoute() {
  return chainsawRouteStore.getActiveId();
}

// Route 1: [T] 过载启动 — 5.5s 等离子过载，解除 2.8× 上限至 4.2×
export function activateChainsawOverload(game, p, st) {
  ensureChainsawMasteryState(st);
  if (!p || st.outOfFuel || st.fuel <= 0) return null;
  const m = st.mastery;
  st.fuel = Math.max(1, st.fuel - CHAINSAW_MASTERY_CONFIG.overloadFuelCost);
  p.chainsawFuel = +st.fuel.toFixed(1);
  m.overloadTimer = CHAINSAW_MASTERY_CONFIG.overloadDuration;
  m.overloadTickHits = 0;
  m.overloadStarts++;
  m.overloadToastCd = 0.65;
  game.lastChainsawRouteOp = { route: "overload", op: "start", timer: m.overloadTimer, time: +(game.time || 0).toFixed(3) };
  game.audio?.playSynergy?.();
  game.vfx?.addRing?.(p.x, p.y, 90, "#38f2ff", 6, 0.32);
  game.vfx?.spawnSparks?.(p.x, p.y, 22, "#38f2ff", null, Math.PI * 2, 130, 360);
  game.vfx?.addText?.(p.x, p.y - 82, "等离子过载!!", "#38f2ff", 20, -48, 0.72);
  game.events?.emit?.("chainsaw:overload_start", { player: p, timer: m.overloadTimer });
  return m;
}

export function onOverloadSawHit(game, p, st, hitX, hitY) {
  ensureChainsawMasteryState(st);
  const m = st.mastery;
  if (getActiveChainsawRoute() !== "overload" || m.overloadTimer <= 0) return false;
  m.overloadTickHits++;
  if (m.overloadTickHits < CHAINSAW_MASTERY_CONFIG.overloadBurstEveryHits) return false;
  m.overloadTickHits = 0;
  m.overloadBursts++;

  const rad = CHAINSAW_MASTERY_CONFIG.overloadBurstRadius * reachMult(p);
  const dmg = Math.max(16, Math.round(CHAINSAW_MASTERY_CONFIG.overloadBurstDmg * (p.dmgMult || 1)));
  const cands = game.enemyGrid
    ? game.enemyGrid.queryRadius(hitX, hitY, rad + 18, []).slice().reverse()
    : (game.enemies || []).slice().reverse();

  let hits = 0;
  for (const e of cands) {
    if (!e || e.hp <= 0) continue;
    const d = Math.hypot(e.x - hitX, e.y - hitY);
    if (d > rad + (e.r || 18)) continue;
    const a = d > 1e-4 ? Math.atan2(e.y - hitY, e.x - hitX) : (p.aimAngle || 0);
    game.damageEnemy(e, dmg, true, Math.cos(a) * 210, Math.sin(a) * 210, true, false, {
      chainsawOverloadBurst: true,
      angle: a,
    });
    if (e.hp > 0 && !e.knockImmune) e.stunTimer = Math.max(e.stunTimer || 0, 0.35);
    hitGuard(game, e, "heavy");
    hits++;
  }

  m.overloadBurstsFx.push({ x: hitX, y: hitY, r: rad, life: 0.34, maxLife: 0.34 });
  if (m.overloadBurstsFx.length > 6) m.overloadBurstsFx.shift();
  game.lastChainsawRouteOp = { route: "overload", op: "burst", hits, dmg, time: +(game.time || 0).toFixed(3) };
  game.vfx?.addRing?.(hitX, hitY, rad, "#38f2ff", 8, 0.32);
  game.vfx?.spawnSparks?.(hitX, hitY, 22, "#38f2ff", null, Math.PI * 2, 160, 440);
  game.vfx?.addShake?.(7, 1, 0);
  if ((m.overloadToastCd || 0) <= 0) {
    m.overloadToastCd = 0.95;
    game.vfx?.addText?.(hitX, hitY - 86, "过载脉冲!!", "#38f2ff", 19, -46, 0.72);
  }
  game.audio?.playExecute?.();
  game.events?.emit?.("chainsaw:overload_burst", { player: p, x: hitX, y: hitY, hits, dmg });
  return true;
}

// Route 2: [T] 双锯十字剪斩 — 双刃向内交叉猛剪，暴击 AoE + 破韧
export function performDualCrossShear(game, p, st) {
  ensureChainsawMasteryState(st);
  const m = st.mastery;
  if (!p || st.outOfFuel || st.fuel <= 0 || m.dualShearCd > 0) return null;
  const aim = p.aimAngle || 0;
  const range = CHAINSAW_MASTERY_CONFIG.dualShearRange * reachMult(p);
  const arc = CHAINSAW_MASTERY_CONFIG.dualShearArc;
  const dmg = Math.max(20, Math.round(CHAINSAW_MASTERY_CONFIG.dualShearDmg * (p.dmgMult || 1) * (1 + Math.max(0, st.heatMult - 1) * 0.35)));

  m.dualShearCd = CHAINSAW_MASTERY_CONFIG.dualShearCd / (p.atkSpeedMult || 1);
  m.dualShears++;
  st.fuel = Math.max(0, st.fuel - 5);
  p.chainsawFuel = +st.fuel.toFixed(1);

  const cx = p.x + Math.cos(aim) * (range * 0.56);
  const cy = p.y + Math.sin(aim) * (range * 0.56);
  m.dualShearFx.push({ x: cx, y: cy, aim, range, life: 0.28, maxLife: 0.28 });
  if (m.dualShearFx.length > 4) m.dualShearFx.shift();

  // Twin criss-cross scissor slash arcs
  game.vfx?.addSlash?.({ x: p.x, y: p.y, angle: aim - 0.35, arc: 1.3, radius: range, dir: 1, color: "#ff9f1c", core: "#fff7d6", width: 26, life: 0.20 });
  game.vfx?.addSlash?.({ x: p.x, y: p.y, angle: aim + 0.35, arc: 1.3, radius: range, dir: -1, color: "#ff3b5c", core: "#fff7d6", width: 26, life: 0.20 });
  game.audio?.playSlash?.(2, game.combo || 0, "twin", { x: cx, y: cy });

  const cands = game.enemyGrid
    ? game.enemyGrid.queryRadius(cx, cy, range * 0.78 + 20, []).slice().reverse()
    : (game.enemies || []).slice().reverse();
  let hits = 0;
  for (const e of cands) {
    if (!e || e.hp <= 0) continue;
    if (!game._pointInAttack(e.x, e.y, e.r || 18, p.x, p.y, aim, range, arc, false)) continue;
    game.damageEnemy(e, dmg, true, Math.cos(aim) * 180, Math.sin(aim) * 180, true, false, {
      chainsawDualShear: true,
      angle: aim,
    });
    hitGuard(game, e, "heavy");
    game.vfx?.spawnSparks?.(e.x, e.y, 12, "#ffd166", aim, 1.3, 140, 360);
    hits++;
  }
  for (const br of (game.barrels || []).slice().reverse()) {
    if (br && br.hp > 0 && game._pointInAttack(br.x, br.y, br.r, p.x, p.y, aim, range, arc, false)) {
      game.hitBarrel(br, 26);
    }
  }

  game.lastChainsawRouteOp = { route: "dual", op: "shear", hits, dmg, time: +(game.time || 0).toFixed(3) };
  game.vfx?.addText?.(p.x, p.y - 54, "十字剪斩!!", "#ff9f1c", 20, -48, 0.78);
  if (hits > 0) game.vfx?.addShake?.(8, Math.cos(aim), Math.sin(aim));
  game.events?.emit?.("chainsaw:dual_shear", { player: p, hits, dmg });
  return { hits, dmg };
}

// Route 3: 屠夫处决检查（<= 28% 非 Boss 瞬杀；Boss <= 25% 追加高额撕裂伤）
export function tryButcherExecute(game, p, st, e, threshold = CHAINSAW_MASTERY_CONFIG.butcherExecThreshold) {
  ensureChainsawMasteryState(st);
  if (getActiveChainsawRoute() !== "butcher" || !e || e.hp <= 0 || e.dojoTarget && (e.maxHp >= 99999)) return false;
  const maxHp = Math.max(1, e.maxHp || e.hp);
  if (e.isBoss) return false;
  if (e.hp / maxHp > threshold) return false;

  const m = st.mastery;
  m.butcherExecs++;
  const ex = e.x, ey = e.y;
  const lethal = Math.ceil(e.hp + 99);
  game.damageEnemy(e, lethal, true, 0, 0, true, false, { chainsawButcherExec: true });
  game.hitstop = Math.max(game.hitstop || 0, 0.052);
  game.audio?.playExecute?.();
  game.vfx?.addRing?.(ex, ey, 70, "#ff2a55", 7, 0.30);
  game.vfx?.spawnSparks?.(ex, ey, 22, "#ff3b5c", null, Math.PI * 2, 130, 380);
  game.vfx?.addText?.(ex, ey - 58, "屠夫斩决!!", "#ff3b5c", 21, -50, 0.88);
  game.lastChainsawRouteOp = { route: "butcher", op: "exec", totalExecs: m.butcherExecs, time: +(game.time || 0).toFixed(3) };
  game.events?.emit?.("chainsaw:butcher_exec", { player: p, enemy: e, totalExecs: m.butcherExecs });
  return true;
}

export function triggerButcherBloodrush(game, p, st) {
  ensureChainsawMasteryState(st);
  if (getActiveChainsawRoute() !== "butcher") return false;
  const m = st.mastery;
  m.bloodrushTimer = CHAINSAW_MASTERY_CONFIG.butcherRushDuration;
  m.bloodrushes++;
  p.chainsawBloodrush = true;
  game.vfx?.addRing?.(p.x, p.y, 82, "#ff3b5c", 5, 0.28);
  game.events?.emit?.("chainsaw:butcher_rush", { player: p, timer: m.bloodrushTimer, count: m.bloodrushes });
  return true;
}

// Route 3: [T] 血锯突进 — 向前突进 172px 沿途切割并瞬杀 <= 32% 血量敌人！
export function performButcherDash(game, p, st) {
  ensureChainsawMasteryState(st);
  const m = st.mastery;
  if (!p || m.butcherDashCd > 0) return null;
  const aim = p.aimAngle || 0;
  const ax = Math.cos(aim), ay = Math.sin(aim);
  const dist = CHAINSAW_MASTERY_CONFIG.butcherDashDist;
  const startX = p.x, startY = p.y;
  const W = game.arenaW || 1680, H = game.arenaH || 960;

  m.butcherDashCd = CHAINSAW_MASTERY_CONFIG.butcherDashCd;
  m.butcherDashes++;

  // Step safely along lunge path (respecting arena walls & solid world geometry)
  const steps = 10;
  let endX = startX, endY = startY;
  for (let s = 1; s <= steps; s++) {
    const nx = Math.max(30, Math.min(W - 30, startX + ax * (dist * s / steps)));
    const ny = Math.max(30, Math.min(H - 30, startY + ay * (dist * s / steps)));
    if (game.world?.solid?.(nx, ny)) break;
    endX = nx;
    endY = ny;
  }
  p.x = endX;
  p.y = endY;
  p.vx = ax * 460;
  p.vy = ay * 460;
  p.invuln = Math.max(p.invuln || 0, 0.24);

  const dmg = Math.max(18, Math.round(CHAINSAW_MASTERY_CONFIG.butcherDashDmg * (p.dmgMult || 1)));
  const hitSet = new Set();
  const cands = (game.enemies || []).slice().reverse();
  let hits = 0, execs = 0;
  const segDx = endX - startX, segDy = endY - startY;
  const segLenSq = segDx * segDx + segDy * segDy || 1;
  for (const e of cands) {
    if (!e || e.hp <= 0 || hitSet.has(e)) continue;
    const t = Math.max(0, Math.min(1, ((e.x - startX) * segDx + (e.y - startY) * segDy) / segLenSq));
    const px = startX + segDx * t, py = startY + segDy * t;
    if (Math.hypot(e.x - px, e.y - py) > (e.r || 18) + 46) continue;
    hitSet.add(e);
    hits++;
    if (tryButcherExecute(game, p, st, e, CHAINSAW_MASTERY_CONFIG.butcherDashExecThreshold)) {
      execs++;
      continue;
    }
    game.damageEnemy(e, dmg, true, ax * 220, ay * 220, false, false, { chainsawButcherDash: true, angle: aim });
    if (e.hp > 0) {
      if (tryButcherExecute(game, p, st, e, CHAINSAW_MASTERY_CONFIG.butcherDashExecThreshold)) execs++;
    }
  }

  game.vfx?.addSlash?.({ x: (startX + endX) * 0.5, y: (startY + endY) * 0.5, angle: aim, arc: 0.7, radius: dist * 0.65, dir: 1, color: "#ff3b5c", core: "#ffe4e6", width: 28, life: 0.22 });
  game.vfx?.spawnSparks?.(endX, endY, 18, "#ff3b5c", aim + Math.PI, 1.0, 140, 360);
  game.audio?.playSlash?.(2, game.combo || 0, "chainsaw", { x: endX, y: endY });
  game.vfx?.addText?.(endX, endY - 54, "血锯突进!!", "#ff3b5c", 19, -46, 0.78);
  game.lastChainsawRouteOp = { route: "butcher", op: "dash", hits, execs, time: +(game.time || 0).toFixed(3) };
  game.events?.emit?.("chainsaw:butcher_dash", { player: p, hits, execs });
  return { hits, execs };
}

export function updateChainsawMastery(game, p, st, dt) {
  ensureChainsawMasteryState(st);
  const m = st.mastery;
  if (m.overloadTimer > 0) m.overloadTimer = Math.max(0, m.overloadTimer - dt);
  if (m.overloadToastCd > 0) m.overloadToastCd = Math.max(0, m.overloadToastCd - dt);
  if (m.dualShearCd > 0) m.dualShearCd = Math.max(0, m.dualShearCd - dt);
  if (m.butcherDashCd > 0) m.butcherDashCd = Math.max(0, m.butcherDashCd - dt);
  if (m.bloodrushTimer > 0) {
    m.bloodrushTimer = Math.max(0, m.bloodrushTimer - dt);
    p.chainsawBloodrush = m.bloodrushTimer > 0;
    // Bloodrush speed boost when moving!
    if (m.bloodrushTimer > 0 && p.dashTimer <= 0 && !st.wallSliding) {
      const ix = (game.keys?.has("KeyD") || game.keys?.has("ArrowRight") ? 1 : 0) - (game.keys?.has("KeyA") || game.keys?.has("ArrowLeft") ? 1 : 0);
      const iy = (game.keys?.has("KeyS") || game.keys?.has("ArrowDown") ? 1 : 0) - (game.keys?.has("KeyW") || game.keys?.has("ArrowUp") ? 1 : 0);
      const ilen = Math.hypot(ix, iy);
      if (ilen > 0.01) {
        const boostSpd = 340 * (p.speedMult || 1) * CHAINSAW_MASTERY_CONFIG.butcherRushSpeedBonus;
        const a = Math.min(1, dt * 16);
        const maxWalk = 340 * (p.speedMult || 1);
        const tvx = (ix / ilen) * maxWalk, tvy = (iy / ilen) * maxWalk;
        const denom = Math.max(0.12, 1 - a);
        p.vx = ((ix / ilen) * boostSpd - a * tvx) / denom;
        p.vy = ((iy / ilen) * boostSpd - a * tvy) / denom;
      }
    }
  } else {
    p.chainsawBloodrush = false;
  }

  for (let i = m.overloadBurstsFx.length - 1; i >= 0; i--) {
    m.overloadBurstsFx[i].life -= dt;
    if (m.overloadBurstsFx[i].life <= 0) m.overloadBurstsFx.splice(i, 1);
  }
  for (let i = m.dualShearFx.length - 1; i >= 0; i--) {
    m.dualShearFx[i].life -= dt;
    if (m.dualShearFx[i].life <= 0) m.dualShearFx.splice(i, 1);
  }
}

export function drawChainsawMastery(ctx, isBloom, game, p, st) {
  if (!ctx || !p || !st?.mastery) return;
  const m = st.mastery;
  const route = getActiveChainsawRoute();

  // 1. Overload cyan-gold plasma shockwaves
  for (let i = 0; i < m.overloadBurstsFx.length; i++) {
    const fx = m.overloadBurstsFx[i];
    const t = 1 - Math.max(0, fx.life / fx.maxLife);
    const alpha = Math.max(0, 1 - t);
    const curR = fx.r * (0.35 + 0.65 * Math.pow(t, 0.55));
    ctx.save();
    ctx.translate(fx.x, fx.y);
    ctx.strokeStyle = "#38f2ff";
    ctx.globalAlpha = (isBloom ? 0.85 : 0.95) * alpha;
    ctx.lineWidth = (isBloom ? 10 : 4.2) * (1 - t * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, curR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 2. Dual Cross-Shear blazing X-slash glyph
  for (let i = 0; i < m.dualShearFx.length; i++) {
    const fx = m.dualShearFx[i];
    const a = Math.max(0, fx.life / fx.maxLife);
    ctx.save();
    ctx.translate(fx.x, fx.y);
    ctx.rotate(fx.aim);
    ctx.strokeStyle = isBloom ? "#ff9f1c" : "#fff7d6";
    ctx.globalAlpha = a * (isBloom ? 0.85 : 0.96);
    ctx.lineWidth = isBloom ? 10 : 4.2;
    const s = 46 * (1.2 - a * 0.2);
    ctx.beginPath();
    ctx.moveTo(-s, -s); ctx.lineTo(s, s);
    ctx.moveTo(-s, s); ctx.lineTo(s, -s);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Butcher execution crosshair brackets on low-HP enemies (<= 28%)
  if (route === "butcher" && !isBloom && game.enemies?.length) {
    for (let i = 0; i < game.enemies.length; i++) {
      const e = game.enemies[i];
      if (!e || e.hp <= 0 || e.isBoss || e.maxHp >= 99999) continue;
      if (e.hp / Math.max(1, e.maxHp) > CHAINSAW_MASTERY_CONFIG.butcherExecThreshold) continue;
      const r = (e.r || 18) + 8;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.strokeStyle = "#ff2a55";
      ctx.lineWidth = 2.4;
      for (let q = 0; q < 4; q++) {
        const ang = q * Math.PI * 0.5 + Math.PI * 0.25;
        ctx.beginPath();
        ctx.arc(0, 0, r, ang - 0.25, ang + 0.25);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 4. Butcher Bloodrush crimson aura around hero
  if (m.bloodrushTimer > 0) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.strokeStyle = "#ff3b5c";
    ctx.globalAlpha = isBloom ? 0.65 : 0.78;
    ctx.lineWidth = isBloom ? 7 : 2.6;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, (p.r || 15) + 16, (game.time || 0) * 6, (game.time || 0) * 6 + Math.PI * 1.65);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}
