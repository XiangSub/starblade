// 战锤的右键：蓄力震地。按住抡起锤子，松手砸在脚下，蓄得越久震得越开。冷却六秒，砸完有收招硬直；打完一套左键能提前好。
// 震到正在出手的敌人算看破，和弹反一样的回报。蓄着力还能冲刺换位置，力道不会散
import { throwHeldEnemyWeapon } from "./hammer-anvil.js";
import { getActiveHammerRoute, performHammerThrow } from "./hammer-mastery.js";
import { hitGuard } from "../finisher.js";
import { isPressed, isStriking, clearBullets, inCircle } from "./right-click.js";

export const QUAKE = Object.freeze({
  cooldown: 6, combo: 1.5, // 打完一套左键，冷却少这么多秒
  drop: 0.1, // 松手到锤子落地
  recover: 0.45, slow: 0.45,
  chain: 0.9, // 震完这么久内，左键直接是重砸
  levels: Object.freeze([
    Object.freeze({ at: 0, radius: 120, damage: 34, stun: 0.35, push: 340 }),
    Object.freeze({ at: 0.45, radius: 175, damage: 66, stun: 0.65, push: 520 }),
    Object.freeze({ at: 1, radius: 240, damage: 112, stun: 1, push: 760 }),
  ]),
});
const TAP = 0.22, HOT = "#ff6b35", GOLD = "#ffd166", FULL = QUAKE.levels.at(-1).at;

const fresh = () => ({ charging: false, t: 0, level: 0, drop: 0, readyAt: -Infinity, recover: 0, flash: 0, told: true });
export const quakeState = p => (p.quake ||= fresh());
export const cooldownLeft = game => Math.max(0, quakeState(game.player).readyAt - game.time);

// 按下右键。手里有捡来的敌械就先扔出去。返回 true 表示这次按键用掉了
export function pressQuake(game, st) {
  const p = game.player, s = quakeState(p), lesson = game.world?.lesson;
  if (p.frozen || p.guard?.broken > 0) return false;
  if (st.heldWeapon) { throwHeldEnemyWeapon(game, st); return true; }
  if (s.charging || s.drop > 0 || s.recover > 0 || p.slashSwingTimer > 0) return s.charging; // 挥到一半先留着这次按键
  if (cooldownLeft(game) > 0 && !lesson?.punchingDummy) { game.audio.playParryWhiff(); return true; }
  Object.assign(s, { charging: true, t: 0, level: 0 });
  p.slashCd = Math.max(p.slashCd, 0.1);
  return true;
}

export function updateQuake(game, dt, st) {
  const p = game.player, s = quakeState(p);
  s.recover = Math.max(0, s.recover - dt);
  s.flash = Math.max(0, s.flash - dt);
  if (!s.told && cooldownLeft(game) <= 0) { s.told = true; s.flash = 0.35; game.audio.playGuardReady(); }
  if (s.drop > 0 && (s.drop -= dt) <= 0) { s.drop = 0; slam(game, st, QUAKE.levels[s.level], s.level, game.world?.lesson?.punchingDummy); }
  if (!s.charging) return;
  if (p.frozen || game.world?.down > 0) { s.charging = false; return; }
  if (p.dashTimer > 0) return; // 冲刺的时候先憋着
  p.slashCd = Math.max(p.slashCd, 0.1);
  s.t = Math.min(FULL, s.t + dt);
  const level = QUAKE.levels.findLastIndex(o => s.t >= o.at);
  if (level > s.level) {
    s.level = level;
    game.audio.playQuakeCharge(level);
    game.vfx.addRing(p.x, p.y, 44 + level * 22, level === 2 ? GOLD : HOT, 5, 0.24);
    game.vfx.spawnSparks(p.x, p.y - 26, 10 + level * 6, level === 2 ? GOLD : HOT);
  }
  if (!isPressed(game)) release(game, st);
}

function release(game, st) {
  const p = game.player, s = quakeState(p), tapped = s.t < TAP, dummy = game.world?.lesson?.punchingDummy;
  s.charging = false;
  // 投锤路线：轻点是把锤子扔出去，按住才是震地
  if (tapped && !dummy && getActiveHammerRoute() === "throw") { performHammerThrow(game, st); return; }
  s.drop = QUAKE.drop;
  p.slashSwingTimer = 0.22; // 抡下来的动作
  p.slashCd = Math.max(p.slashCd, QUAKE.drop + 0.02);
}

function slam(game, st, power, level, dummy) {
  const p = game.player, s = quakeState(p), { x, y } = p, radius = power.radius * p.rangeMult;
  s.recover = QUAKE.recover;
  p.slashCd = Math.max(p.slashCd, QUAKE.recover);
  p.vx = p.vy = 0;
  // 收完招，左键直接接重砸
  p.comboStep = 1; p.comboReset = QUAKE.recover + QUAKE.chain;
  st.shockwaves.push({ x, y, radius, angle: p.aimAngle, isHeavy: level > 0, life: 0.5, maxLife: 0.5 });
  game.vfx.spawnSparks(x, y + 10, 18 + level * 14, level === 2 ? GOLD : HOT, null, Math.PI * 2, 140, 320 + level * 110);
  game.vfx.addShake(8 + level * 6);
  game.hitstop = Math.max(game.hitstop, 0.035 + level * 0.025);
  game.audio.playQuake(level);
  if (dummy) { game.world.lesson.countered(); return; }
  s.readyAt = game.time + QUAKE.cooldown; s.told = false;
  const shaken = clearBullets(game, inCircle(x, y, radius));
  for (const br of game.barrels.slice()) if (br.hp > 0 && Math.hypot(br.x - x, br.y - y) <= radius + br.r) game.hitBarrel(br, 24);
  const reached = game.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - x, e.y - y) <= radius + e.r), caught = reached.filter(isStriking);
  for (const e of reached) {
    if (caught.includes(e)) continue;
    const a = Math.atan2(e.y - y, e.x - x);
    game.damageEnemy(e, Math.round(power.damage * p.dmgMult), level === 2, Math.cos(a) * power.push, Math.sin(a) * power.push, false, false, { hammerQuake: true, angle: a });
    if (e.hp > 0 && !e.isBoss) e.stunTimer = Math.max(e.stunTimer, power.stun);
    hitGuard(game, e, "heavy");
  }
  if (caught.length || shaken.some(b => b.gold)) game.counterFoes(caught, "看破", shaken);
}

// 打完一套（重砸砸中了人），震地提前好
export function rewardCombo(game, attack, hits) {
  const s = quakeState(game.player);
  if (attack.isHeavy && hits > 0 && cooldownLeft(game) > 0) s.readyAt -= QUAKE.combo;
}

export function quakeStatus(game) {
  const s = game.player.quake;
  if (!s) return null;
  if (s.charging) return { icon: "hammer", label: `震地 ${s.level + 1}`, frac: s.t / FULL, bright: s.level === 2 };
  const left = cooldownLeft(game);
  return left > 0 || s.flash > 0 ? { icon: "hammer", label: "震地", frac: 1 - left / QUAKE.cooldown, bright: s.flash > 0 } : null;
}
