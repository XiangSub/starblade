// V0216 咆哮链锯基础 + V0217 燃料 + V0218 锯墙滑行 + V0219 擦弹反击 + V0220 精通三路线（过载/双锯/屠夫）：
import { hitGuard } from "../finisher.js";
import { moonDrag } from "./moon-sheath.js";
import { reachMult } from "./reach.js";
import { METER, slantBar } from "../weapon-heat-tint.js";
import { pressRev, updateRev, isStalled, revBoost, revStatus, drawRev, coolRev, roar } from "./chainsaw-rev.js";
import { CHAINSAW_WALL_CONFIG, ensureWallSlideState, stepWallSlideProjectiles, updateChainsawWallSlide, drawWallSlideEffects } from "./chainsaw-slide.js";
import { ensureChainsawCounterState, launchChainsawGrazeCounter, updateChainsawCounter, drawChainsawCounter } from "./chainsaw-counter.js";
import {
  CHAINSAW_MASTERY_CONFIG,
  ensureChainsawMasteryState,
  getActiveChainsawRoute,
  activateChainsawOverload,
  onOverloadSawHit,
  performDualCrossShear,
  tryButcherExecute,
  triggerButcherBloodrush,
  performButcherDash,
  updateChainsawMastery,
  drawChainsawMastery,
} from "./chainsaw-mastery.js";

const LOW_FUEL = 0.28; // 油剩这么多就提醒
export const CHAINSAW_CONFIG = Object.freeze({
  tickInterval: 0.095,
  bladeLength: 100,
  bladeHalfWidth: 34,
  baseTickDmg: 14,
  rampPerSec: 0.75,
  maxRampMult: 2.8,
  rampDecayPerSec: 1.45,
  critHeatThreshold: 1.2,
  sawSpeedCapMult: 0.50,
  biteSpeedCapMult: 0.44,
  baseRange: 100,
  heavyRange: 104,
  knock: 72,
  // V0217 燃料与钝器模式参数
  fuelMax: 100,
  idleDrainPerSec: 28,
  biteDrainPerSec: 7,
  killFuelGain: 26,
  eliteKillFuelGain: 45,
  parryFuelGain: 20,
  bluntCd: 0.56,
  bluntDmg: 24,
  bluntRange: 96,
  bluntArc: 1.95,
  bluntKnock: 340,
});

// 每秒热起来多少。熟练度「瞬转拉锯」快三成半
const PRIME_HEAT = 1.75; // 倍率过 2.7 的那一口算末击
const rampOf = overloading => (overloading ? CHAINSAW_MASTERY_CONFIG.overloadRampPerSec : CHAINSAW_CONFIG.rampPerSec) * (globalThis.window?.__STARBLADE_MASTERY__?.hasVariant("chainsaw", "rev_boost") ? 1.35 : 1);

export function getChainsawState(p) {
  if (!p.chainsawState) {
    p.chainsawState = {
      sawing: false,
      tickAcc: 0,
      grindTime: 0,
      heatMult: 1.0,
      maxHeatMult: 1.0,
      biting: false,
      chainPhase: 0,
      totalTicks: 0,
      totalHits: 0,
      firstTickDmg: null,
      lastTickDmg: 0,
      tickLog: [],
      // V0217 燃料与钝器状态
      fuel: CHAINSAW_CONFIG.fuelMax,
      maxFuel: CHAINSAW_CONFIG.fuelMax,
      outOfFuel: false,
      bluntCd: 0,
      bluntSwings: 0,
      bluntHits: 0,
      fuelRefills: 0,
      fuelStalls: 0,
      lastRefill: null,
    };
  }
  const tank = CHAINSAW_CONFIG.fuelMax * (p.moveMods?.sawTank || 1); // 招式树可以加大油箱；多出来的部分直接装满
  if (p.chainsawState.maxFuel !== tank) { p.chainsawState.fuel = Math.min(tank, p.chainsawState.fuel + Math.max(0, tank - p.chainsawState.maxFuel)); p.chainsawState.maxFuel = tank; }
  return ensureChainsawMasteryState(ensureChainsawCounterState(ensureWallSlideState(p.chainsawState)));
}

export function refillChainsawFuel(game, st, amount, reason = "kill") {
  const p = game?.player;
  if (!p || !st || amount <= 0) return 0;
  const before = st.fuel;
  const wasDry = st.outOfFuel;
  st.fuel = Math.min(st.maxFuel, st.fuel + amount);
  const gained = +(st.fuel - before).toFixed(1);
  if (st.fuel > 0 && st.outOfFuel) {
    st.outOfFuel = false;
    p.chainsawBlunt = false;
  }
  st.fuelRefills++;
  st.lastRefill = { amount: gained, fuel: +st.fuel.toFixed(1), reason, reignited: wasDry && !st.outOfFuel, time: +(game.time || 0).toFixed(3) };
  p.chainsawFuel = +st.fuel.toFixed(1);
  if (gained > 0) {
    game.audio?.playPickup?.(true);
    game.vfx?.addRing?.(p.x, p.y, wasDry ? 96 : 62, wasDry ? "#ffd166" : "#22c55e", wasDry ? 6 : 4, 0.28);
    game.vfx?.spawnSparks?.(p.x, p.y, wasDry ? 18 : 10, wasDry ? "#ffd166" : "#22c55e", null, Math.PI * 2, 90, 260);
    game.vfx?.addText?.(p.x, p.y - 54, wasDry ? `补油 +${Math.round(gained)} · 重新点火!!` : `${reason === "parry" ? "看破" : "击杀"}补油 +${Math.round(gained)}`, wasDry ? "#ffd166" : "#4ade80", wasDry ? 19 : 16, -44, 0.85);
    game.events?.emit?.("chainsaw:fuel_refill", { player: p, gained, fuel: st.fuel, reason, reignited: wasDry && !st.outOfFuel });
  }
  return gained;
}

export function ensureChainsawHooks(game) {
  if (!game || game.__CHAINSAW_HOOKS__ || !game.events?.on) return;
  game.__CHAINSAW_HOOKS__ = true;

  game.events.on("start", ({ player }) => {
    if (!player) return;
    player.chainsawState = null;
    player.sawRev = null;
    player.chainsawSawing = false;
    player.chainsawHeat = 0;
    player.chainsawFuel = CHAINSAW_CONFIG.fuelMax;
    player.chainsawBlunt = false;
    player.chainsawWallSlide = false;
    player.chainsawThrown = false;
    player.chainsawBloodrush = false;
    getChainsawState(player);
  });

  // V0217 / V0220: Killing enemies refills chainsaw fuel (Butcher route doubles refill & ignites Bloodrush!)
  game.events.on("kill", ({ enemy }) => {
    if (game.weapon?.id !== "chainsaw" || !game.player) return;
    const st = getChainsawState(game.player);
    const isButcher = getActiveChainsawRoute() === "butcher";
    const gain = isButcher
      ? ((enemy?.isBoss || enemy?.elite) ? CHAINSAW_MASTERY_CONFIG.butcherEliteFuelGain : CHAINSAW_MASTERY_CONFIG.butcherKillFuelGain)
      : ((enemy?.isBoss || enemy?.elite) ? CHAINSAW_CONFIG.eliteKillFuelGain : CHAINSAW_CONFIG.killFuelGain);
    refillChainsawFuel(game, st, gain + (game.player.moveMods?.sawKill || 0), "kill");
    if (isButcher) triggerButcherBloodrush(game, game.player, st);
  });

  // Safety valve for 1v1 boss duels: parrying also siphons a spark of fuel
  game.events.on("parry", () => {
    if (game.weapon?.id !== "chainsaw" || !game.player) return;
    const st = getChainsawState(game.player);
    refillChainsawFuel(game, st, CHAINSAW_CONFIG.parryFuelGain + (game.player.moveMods?.sawParry || 0), "parry");
  });

  game.events.on("draw", ({ ctx, isBloom }) => {
    if (!ctx || game.weapon?.id !== "chainsaw" || !game.player) return;
    const p = game.player;
    const st = getChainsawState(p);
    const aim = p.aimAngle || 0;
    const route = getActiveChainsawRoute();
    const overloading = route === "overload" && (st.mastery?.overloadTimer || 0) > 0;
    const isDual = route === "dual";
    const maxRamp = overloading ? CHAINSAW_MASTERY_CONFIG.overloadMaxRampMult : CHAINSAW_CONFIG.maxRampMult;
    const heat = Math.max(0, Math.min(1, (st.heatMult - 1) / (maxRamp - 1)));
    const fuelFrac = Math.max(0, Math.min(1, st.fuel / Math.max(1, st.maxFuel)));
    const len = (CHAINSAW_CONFIG.bladeLength + (isDual ? CHAINSAW_MASTERY_CONFIG.dualLengthBonus : 0)) * reachMult(p);
    const col = p.chainsawBlunt ? "#94a3b8" : overloading ? "#38f2ff" : heat > 0.65 ? "#ffd166" : heat > 0.25 ? "#ff5a36" : "#ff3b5c";

    // V0218: World-space wall-grind molten trails, contact flare & flying damaging sparks
    drawWallSlideEffects(ctx, isBloom, st);
    // V0219: World-space 2-loop spinning boomerang chainsaw & orbital ribbon trail
    drawChainsawCounter(ctx, isBloom, p, st);
    // V0220: World-space mastery effects (overload bursts, dual cross-shear, butcher brackets/aura)
    drawChainsawMastery(ctx, isBloom, game, p, st);
    if (!st.boomerang) drawRev(ctx, p, len, game.time);

    ctx.save();
    ctx.translate(p.x, p.y);

    // 1. 聚焦在真实链锯导板前端的高速灼热切割焰弧（不再用大圆角矩形挡住精致链锯实体）
    if (st.sawing && !st.outOfFuel) {
      const bladeAngles = isDual ? [aim - 0.30, aim + 0.30] : [aim];
      for (let bi = 0; bi < bladeAngles.length; bi++) {
        ctx.save();
        ctx.rotate(bladeAngles[bi]);
        const startX = isDual ? 34 : 52;
        const tipX = len;

        // 高速切削气浪锥
        const grad = ctx.createLinearGradient(startX, 0, tipX, 0);
        if (overloading) {
          grad.addColorStop(0, "rgba(56, 242, 255, 0.05)");
          grad.addColorStop(0.6, "rgba(56, 242, 255, 0.28)");
          grad.addColorStop(1, "rgba(224, 250, 255, 0.52)");
        } else {
          grad.addColorStop(0, "rgba(255, 59, 92, 0.04)");
          grad.addColorStop(0.6, heat > 0.55 ? "rgba(255, 209, 102, 0.28)" : "rgba(255, 90, 54, 0.22)");
          grad.addColorStop(1, "rgba(255, 244, 198, 0.48)");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(startX, -8 - heat * 4);
        ctx.quadraticCurveTo(tipX + 6, 0, startX, 8 + heat * 4);
        ctx.closePath();
        ctx.fill();

        // 高速齿链切割辉线（紧贴锯链前端与侧刃外沿）
        ctx.strokeStyle = isDual ? (bi === 0 ? "#ff9f1c" : "#ff3b5c") : col;
        ctx.globalAlpha = isBloom ? 0.8 : 0.9;
        ctx.lineWidth = isBloom ? 6 + heat * 4 : 2.2 + heat * 1.4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(startX + 4, -9 - heat * 2);
        ctx.quadraticCurveTo(tipX + 4, 0, startX + 4, 9 + heat * 2);
        ctx.stroke();

        // 沿切刃甩出的几道高速锐光屑
        if (!isBloom) {
          ctx.strokeStyle = overloading ? "#e0faff" : "#fff8dc";
          ctx.lineWidth = 1.6;
          for (let k = 0; k < 4; k++) {
            const prog = ((k / 4) + st.chainPhase) % 1;
            const sx = startX + 6 + prog * (tipX - startX - 10);
            const side = k % 2 === 0 ? -1 : 1;
            const sy = side * (9 + heat * 3);
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx - 9, sy + side * 4.5);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    // 2. 油量条：和热度条同一套斜角细条。满油又没在锯时不画，快没油才出字
    if (!isBloom && (st.sawing || st.boomerang || fuelFrac < 0.99)) {
      const low = fuelFrac < LOW_FUEL, bloodrush = (st.mastery?.bloodrushTimer || 0) > 0, x = -METER.w / 2;
      const color = st.outOfFuel ? "#ef4444" : low ? "#f59e0b" : overloading ? "#38f2ff" : st.boomerang || st.wallSliding ? "#ffd166" : bloodrush ? "#ff3b5c" : "#4ad9aa";
      slantBar(ctx, x, METER.drop, 0, METER.w, 1.6, "rgba(5,8,18,0.82)");
      slantBar(ctx, x, METER.drop, 0, METER.w * fuelFrac, 0, color);
      if (low) game.prompts?.offer({ kind: "weak", text: `${st.outOfFuel ? "没油了" : "油快没了"} · 打倒敌人或看破能补油`, key: "saw-fuel", teach: "saw-fuel", x: p.x, y: p.y + 84, color: "#ffd166" });
    }

    ctx.restore();
  });
}

function pointInSawCapsule(tx, ty, tr, ox, oy, aim, length, halfW) {
  const dx = tx - ox, dy = ty - oy;
  const ax = Math.cos(aim), ay = Math.sin(aim);
  const proj = dx * ax + dy * ay;
  if (proj < -tr * 0.4 || proj > length + tr) return false;
  const clamped = Math.max(12, Math.min(length, proj));
  const cx = ox + ax * clamped, cy = oy + ay * clamped;
  return Math.hypot(tx - cx, ty - cy) <= halfW + tr;
}

function performBluntClub(game, p, st) {
  const aim = p.aimAngle || 0;
  const range = CHAINSAW_CONFIG.bluntRange * reachMult(p);
  const arc = CHAINSAW_CONFIG.bluntArc;
  const dmg = Math.max(8, Math.round(CHAINSAW_CONFIG.bluntDmg * (p.dmgMult || 1)));
  const kb = CHAINSAW_CONFIG.bluntKnock * (p.knockMult || 1);

  st.bluntCd = CHAINSAW_CONFIG.bluntCd / (p.atkSpeedMult || 1);
  st.bluntSwings++;
  const lesson = game.world?.lesson, target = lesson?.attackTarget;
  if (target && game._pointInAttack(target.x, target.y, target.r, p.x, p.y, aim, range, arc, false)) lesson.hitDummy();
  p.slashSwingTimer = 0.24;

  // Dull iron-gray blunt club swing arc (zero fiery saw teeth!)
  game.vfx?.addSlash?.({
    x: p.x + Math.cos(aim) * 14,
    y: p.y + Math.sin(aim) * 14,
    angle: aim,
    arc,
    radius: range - 14,
    dir: st.bluntSwings % 2 === 0 ? -1 : 1,
    color: "#94a3b8",
    core: "#cbd5e1",
    width: 24,
    life: 0.20,
  });
  game.audio?.playSlash?.(0, 0, "arc", { x: p.x, y: p.y });

  let hits = 0;
  for (const br of (game.barrels || []).slice().reverse()) {
    if (!br || br.hp <= 0) continue;
    if (game._pointInAttack(br.x, br.y, br.r, p.x, p.y, aim, range, arc, false)) {
      game.hitBarrel(br, 20);
      hits++;
    }
  }

  const cands = game.enemyGrid
    ? game.enemyGrid.queryRadius(p.x, p.y, range + 14, []).slice().reverse()
    : (game.enemies || []).slice().reverse();
  for (const e of cands) {
    if (!e || e.hp <= 0) continue;
    if (!game._pointInAttack(e.x, e.y, e.r || 18, p.x, p.y, aim, range, arc, false)) continue;
    game.damageEnemy(e, dmg, false, Math.cos(aim) * kb, Math.sin(aim) * kb, false, false, {
      chainsawBlunt: true,
      angle: aim,
    });
    if (e.hp > 0 && !e.knockImmune) e.stunTimer = Math.max(e.stunTimer || 0, 0.24);
    game.vfx?.spawnSparks?.(e.x, e.y, 7, "#94a3b8", aim, 1.2, 110, 260);
    hits++;
  }

  if (hits > 0) {
    st.bluntHits += hits;
    game.vfx?.addShake?.(6, Math.cos(aim), Math.sin(aim));
    game.audio?.playWallSlam?.({ style: "chainsaw", x: p.x, y: p.y });
  }
  game.events?.emit?.("chainsaw:blunt", { player: p, dmg, hits });
  return hits;
}

function performSawTick(game, p, st) {
  if (st.outOfFuel || st.fuel <= 0 || isStalled(p)) return;
  const aim = p.aimAngle || 0;
  const route = getActiveChainsawRoute();
  const overloading = route === "overload" && (st.mastery?.overloadTimer || 0) > 0;
  const isDual = route === "dual";
  const isButcher = route === "butcher";
  const len = (CHAINSAW_CONFIG.bladeLength + (isDual ? CHAINSAW_MASTERY_CONFIG.dualLengthBonus : 0)) * reachMult(p);
  const halfW = CHAINSAW_CONFIG.bladeHalfWidth * (isDual ? CHAINSAW_MASTERY_CONFIG.dualWidthMult : 1) * reachMult(p);
  const tipX = p.x + Math.cos(aim) * (len * 0.65);
  const tipY = p.y + Math.sin(aim) * (len * 0.65);

  st.totalTicks++;
  game.world?.strikeTargets?.saw((o, r) => pointInSawCapsule(o.x, o.y, r, p.x, p.y, aim, len, halfW), game.time);
  const lesson = game.world?.lesson, target = lesson?.attackTarget;
  if (target && pointInSawCapsule(target.x, target.y, target.r, p.x, p.y, aim, len, halfW)) lesson.hitDummy();

  for (const br of (game.barrels || []).slice().reverse()) {
    if (!br || br.hp <= 0) continue;
    if (pointInSawCapsule(br.x, br.y, br.r, p.x, p.y, aim, len, halfW)) {
      game.hitBarrel(br, 12);
    }
  }

  const maxRamp = overloading ? CHAINSAW_MASTERY_CONFIG.overloadMaxRampMult : CHAINSAW_CONFIG.maxRampMult;
  const rampRate = rampOf(overloading);
  const mult = Math.min(maxRamp, 1 + st.grindTime * rampRate);
  st.heatMult = +mult.toFixed(3);
  if (st.heatMult > st.maxHeatMult) st.maxHeatMult = st.heatMult;
  const isHotCrit = overloading || st.grindTime >= CHAINSAW_CONFIG.critHeatThreshold;
  const frenzyDmg = p.mods?.comboFrenzy > 0 ? 1 + Math.min(50, game.combo || 0) * 0.012 * p.mods.comboFrenzy : 1;
  const dmg = Math.max(4, Math.round(CHAINSAW_CONFIG.baseTickDmg * mult * revBoost(p) * (p.dmgMult || 1) * frenzyDmg));

  const cands = game.enemyGrid
    ? game.enemyGrid.queryRadius(tipX, tipY, len * 0.75 + halfW + 14, []).slice().reverse()
    : (game.enemies || []).slice().reverse();

  let enemyHits = 0;
  for (const e of cands) {
    if (!e || e.hp <= 0) continue;
    if (!pointInSawCapsule(e.x, e.y, e.r || 18, p.x, p.y, aim, len, halfW)) continue;
    const kb = CHAINSAW_CONFIG.knock * (p.knockMult || 1);
    const bossRend = isButcher && e.isBoss && e.hp / Math.max(1, e.maxHp) <= 0.25 ? CHAINSAW_MASTERY_CONFIG.butcherBossBonusMult : 1;
    const crit = game.rollCrit();
    const finalDmg = Math.max(4, Math.round(dmg * bossRend * (crit ? p.critMult : 1)));
    game.damageEnemy(e, finalDmg, crit || isHotCrit, Math.cos(aim) * kb, Math.sin(aim) * kb, isHotCrit && st.totalTicks % 3 === 0, false, {
      chainsaw: true,
      heatMult: st.heatMult,
      angle: aim,
    });
    if (isButcher && e.hp > 0) tryButcherExecute(game, p, st, e);
    if (overloading) onOverloadSawHit(game, p, st, e.x, e.y);
    if (st.totalTicks % 3 === 0) hitGuard(game, e, isHotCrit ? "heavy" : "light");
    const sparkCol = overloading ? "#38f2ff" : isHotCrit ? "#ffd166" : "#ff6b35";
    game.vfx?.spawnSparks?.(e.x, e.y, isHotCrit ? 9 : 5, sparkCol, aim + Math.PI * 0.78, 0.85, 160, 420);
    enemyHits++;
  }

  st.biting = enemyHits > 0;
  if (enemyHits > 0) {
    st.totalHits += enemyHits;
    if (st.firstTickDmg == null) st.firstTickDmg = dmg;
    st.lastTickDmg = dmg;
    st.tickLog.push({ tick: st.totalTicks, grindTime: +st.grindTime.toFixed(3), mult: st.heatMult, dmg, enemyHits });
    if (st.tickLog.length > 40) st.tickLog.shift();
    game.vfx?.addShake?.(isHotCrit ? 3.2 : 1.6, Math.cos(aim), Math.sin(aim));
    if (st.totalTicks % 2 === 0) {
      game.audio?.playSlash?.(isHotCrit ? 2 : 0, game.combo || 0, "twin", { x: tipX, y: tipY });
    }
    game.events?.emit?.("chainsaw:tick", { player: p, dmg, mult: st.heatMult, grindTime: st.grindTime, hits: enemyHits });
  } else {
    if (st.totalTicks % 2 === 0) {
      game.vfx?.spawnSparks?.(tipX, tipY, 2, "#ff9f1c", aim + Math.PI, 0.6, 80, 180);
    }
  }
}

export const chainsaw = {
  id: "chainsaw",
  name: "咆哮链锯",
  en: "ROARING CHAINSAW",
  icon: "chainsaw",
  color: "#ff3b5c",
  heavyColor: "#ff9f1c",
  tag: "按住连锯 · 锯墙滑行 · 双环回旋反击",
  desc: "地心工坊改装的重型工业链锯：按住左键持续切割并贴身升温（最高 2.8×）；右键轰油门震开眼前的人，按住锯得更狠，烧到头会熄火两秒；空转掉油、击杀补油、没油变钝器；贴墙/柱高速滑行喷射伤人火花；擦弹蓄能后掷出链锯回旋两圈，接住瞬间加满油。",
  comboLen: 1,
  baseDmg: CHAINSAW_CONFIG.baseTickDmg,
  heavyDmg: Math.round(CHAINSAW_CONFIG.baseTickDmg * CHAINSAW_CONFIG.maxRampMult),
  baseRange: CHAINSAW_CONFIG.baseRange,
  heavyRange: CHAINSAW_CONFIG.heavyRange,
  baseArc: 1.25,
  heavyArc: 1.5,
  cd: 0.14,
  heavyCd: 0.14,
  lunge: 35,
  heavyLunge: 35,
  knock: CHAINSAW_CONFIG.knock,
  heavyKnock: 140,
  critBonus: 0.04,
  speedMult: 0.96,
  armorBonus: 0.18,
  style: "chainsaw",
  chargePrimary: true,
  riposte: { name: "双环回旋锯", range: 1.15, color: "#ffd166" },

  onEquip(game) {
    ensureChainsawHooks(game);
  },

  onTKey(game) {
    ensureChainsawHooks(game);
    const p = game.player;
    if (!p || game.mode !== "playing") return null;
    const st = getChainsawState(p);
    if (st.boomerang) return null;
    const route = getActiveChainsawRoute();
    if (route === "overload") return activateChainsawOverload(game, p, st);
    if (route === "dual") return performDualCrossShear(game, p, st);
    if (route === "butcher") return performButcherDash(game, p, st);
    return null;
  },

  rightClick(game) {
    ensureChainsawHooks(game);
    return pressRev(game, getChainsawState(game.player));
  },
  rightName: "轰油门",
  onStow(game) { this.onPrimaryUp(game); if (game.player.sawRev) game.player.sawRev.on = false; },
  onReturn: (game, seconds) => coolRev(game.player.sawRev, seconds),
  swapStrike: game => { roar(game); return null; }, // 换到链锯：先轰一声震开
  primeFinisher({ player }) { const st = getChainsawState(player); st.grindTime = Math.max(st.grindTime, PRIME_HEAT / rampOf(false)); }, // 武极：截断、看破以后，锯片已经是热的，第一口就算末击
  status: revStatus,

  onPrimaryDown(game) {
    ensureChainsawHooks(game);
    const p = game.player;
    if (!p || game.mode !== "playing") return;
    window.__STARBLADE_SHEATHE__?.onPrimaryHoldStart?.("chainsaw");
    const st = getChainsawState(p);
    // V0219: Graze riposte launches the 2-loop boomerang chainsaw (works even when dry so catching refills to 100%!)
    if (p.riposte > 0 && !st.boomerang) {
      launchChainsawGrazeCounter(game, p, st);
      return;
    }
    if (st.boomerang) return;
    if (st.outOfFuel || st.fuel <= 0 || isStalled(p)) {
      st.sawing = false;
      p.chainsawSawing = false;
      if (st.bluntCd <= 0) performBluntClub(game, p, st);
      return;
    }
    st.sawing = true;
    p.chainsawSawing = true;
    st.tickAcc = 0;
    performSawTick(game, p, st);
  },

  onPrimaryUp(game) {
    const p = game?.player;
    if (!p) return;
    const st = getChainsawState(p);
    st.sawing = false;
    st.biting = false;
    p.chainsawSawing = false;
  },

  onPrimaryCancel(game) {
    this.onPrimaryUp(game);
  },

  update(game, dt) {
    ensureChainsawHooks(game);
    const p = game.player;
    if (!p) return;
    const st = getChainsawState(p);

    if (st.bluntCd > 0) st.bluntCd = Math.max(0, st.bluntCd - dt);
    if (game.mode === "playing") updateRev(game, dt, st);

    if (game.mode !== "playing") {
      st.sawing = false;
      st.biting = false;
      st.wallSliding = false;
      p.chainsawSawing = false;
      p.chainsawWallSlide = false;
      return;
    }

    // Advance existing wall-grind spark projectiles & scorch trails even after player releases LMB!
    stepWallSlideProjectiles(game, p, st, dt);
    updateChainsawMastery(game, p, st, dt);

    // V0219: While chainsaw is orbiting on its 2-loop graze boomerang, update flight & skip handheld sawing!
    if (st.boomerang) {
      updateChainsawCounter(game, p, st, dt);
      st.sawing = false;
      st.biting = false;
      st.wallSliding = false;
      p.chainsawSawing = false;
      p.chainsawWallSlide = false;
      p.chainsawFuel = +st.fuel.toFixed(1);
      return;
    }

    const holding = !!game.lmbDown;
    if (st.outOfFuel || st.fuel <= 0 || isStalled(p)) {
      if (st.fuel <= 0) st.outOfFuel = true; // 熄火的时候油还在，只是点不着
      st.sawing = false;
      st.biting = false;
      st.wallSliding = false;
      st.grindTime = 0;
      st.heatMult = 1.0;
      p.chainsawSawing = false;
      p.chainsawBlunt = true;
      p.chainsawWallSlide = false;
      p.chainsawFuel = +st.fuel.toFixed(1);
      p.chainsawHeat = 0;
      // Holding LMB while dry swings as a slow heavy blunt iron club!
      if (holding && st.bluntCd <= 0) {
        performBluntClub(game, p, st);
      }
      return;
    }

    st.sawing = holding;
    p.chainsawSawing = st.sawing;
    p.chainsawBlunt = false;

    const route = getActiveChainsawRoute();
    const overloading = route === "overload" && (st.mastery?.overloadTimer || 0) > 0;
    const isDual = route === "dual";
    const maxRamp = overloading ? CHAINSAW_MASTERY_CONFIG.overloadMaxRampMult : CHAINSAW_CONFIG.maxRampMult;
    const rampRate = rampOf(overloading);

    if (st.sawing) {
      const bladeLen = (CHAINSAW_CONFIG.bladeLength + (isDual ? CHAINSAW_MASTERY_CONFIG.dualLengthBonus : 0)) * reachMult(p);
      const isWallSliding = updateChainsawWallSlide(game, p, st, dt, bladeLen);

      st.chainPhase = (st.chainPhase + dt * (6.5 + st.grindTime * 2.4 + (isWallSliding ? 4.5 : 0) + (overloading ? 3.5 : 0))) % 1;
      // V0217/V0218/V0220: Empty-air drains fastest; Overload raises burn +65%!
      const baseDrain = st.biting
        ? CHAINSAW_CONFIG.biteDrainPerSec
        : isWallSliding
        ? CHAINSAW_WALL_CONFIG.slideFuelDrainPerSec
        : CHAINSAW_CONFIG.idleDrainPerSec * (p.moveMods?.sawIdle || 1);
      const drainRate = p.ult?.free || (p.sheathe?.sawFreeFuelT || 0) > 0
        ? 0
        : (overloading ? baseDrain * CHAINSAW_MASTERY_CONFIG.overloadFuelDrainMult : baseDrain);
      st.fuel = Math.max(0, st.fuel - drainRate * dt);
      if (st.fuel <= 0) {
        st.fuel = 0;
        st.outOfFuel = true;
        st.sawing = false;
        st.biting = false;
        st.wallSliding = false;
        st.grindTime = 0;
        st.heatMult = 1.0;
        st.fuelStalls++;
        p.chainsawSawing = false;
        p.chainsawBlunt = true;
        p.chainsawWallSlide = false;
        p.chainsawFuel = 0;
        p.chainsawHeat = 0;
        game.vfx?.spawnSparks?.(p.x, p.y, 12, "#94a3b8", -Math.PI * 0.5, 1.8, 40, 130);
        game.vfx?.addText?.(p.x, p.y - 52, "燃料耗尽 · 钝器模式!", "#f87171", 19, -40, 0.95);
        game.events?.emit?.("chainsaw:fuel_empty", { player: p, stalls: st.fuelStalls });
        return;
      }

      if (st.biting) {
        st.grindTime = Math.min(2.8, st.grindTime + dt * moonDrag(game));
      } else if (!isWallSliding) {
        st.grindTime = Math.max(0, st.grindTime - dt * CHAINSAW_CONFIG.rampDecayPerSec * 0.55);
      }

      st.tickAcc += dt * p.atkSpeedMult;
      while (st.tickAcc >= CHAINSAW_CONFIG.tickInterval && !st.outOfFuel) {
        st.tickAcc -= CHAINSAW_CONFIG.tickInterval;
        performSawTick(game, p, st);
      }

      // Sawing movement slowdown (bypassed during wall-slide & Butcher Bloodrush; lighter in Dual route!)
      if (!isWallSliding && !(st.mastery?.bloodrushTimer > 0) && p.dashTimer <= 0) {
        const capMult = isDual
          ? (st.biting ? CHAINSAW_MASTERY_CONFIG.dualBiteSpeedMult : CHAINSAW_MASTERY_CONFIG.dualSawSpeedMult)
          : (st.biting ? CHAINSAW_CONFIG.biteSpeedCapMult : CHAINSAW_CONFIG.sawSpeedCapMult);
        const maxSawSpd = 340 * (p.speedMult || 1) * capMult;
        const curSpd = Math.hypot(p.vx, p.vy);
        if (curSpd > maxSawSpd) {
          const s = maxSawSpd / curSpd;
          p.vx *= s;
          p.vy *= s;
        }
      }
    } else {
      st.biting = false;
      st.wallSliding = false;
      p.chainsawWallSlide = false;
      st.tickAcc = 0;
      st.grindTime = Math.max(0, st.grindTime - dt * CHAINSAW_CONFIG.rampDecayPerSec);
    }

    st.heatMult = +Math.min(maxRamp, 1 + st.grindTime * rampRate).toFixed(3);
    p.chainsawHeat = +Math.max(0, Math.min(1, (st.heatMult - 1) / (maxRamp - 1))).toFixed(3);
    p.chainsawFuel = +st.fuel.toFixed(1);
  },
};
