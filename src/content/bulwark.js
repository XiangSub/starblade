// 镇岳巨盾：占住一条路，把人推出去。左键平推、盾缘下砸，伤害不高，推得远，撞墙的人自己吃亏。
// 右键刚按下是把盾往地上一顿，顿住正在出手的人算看破；按住就是架盾，正面挡得最宽最久，可是走不快、转身也慢，侧后全是破绽。
// 架着盾按左键是冲撞：顶着盾往前冲一段，一路上的人都推走，要花掉三分之一的防御值
import { hitGuard } from "../finisher.js";
import { isOpen } from "./dagger-step.js";
import { glideTo } from "./glide.js";
import { blockHit, guardOf, guardPrecise, guardStatus, inFront, restGuard, stepGuard } from "./guard.js";
import { clearBullets, cooldownLeft, cooldownStatus, freshCooldown, inCircle, isStriking, landed, pressing, startCooldown, stepCooldown } from "./right-click.js";

const IRON = "#8ea6ff", PALE = "#e6ecff", ID = "bulwark";

export const WALL = Object.freeze({
  owner: ID,
  cost: Object.freeze({ light: 9, heavy: 21, boss: 30 }), // 太刀的六成
  tireAfter: 2, tire: 14,
  restAfter: 1, rest: 16, hitRest: 7, heavyRest: 13, // 干等最慢，打中人才快
  full: 60, half: 30, halfCut: 0.85, weakCut: 0.6,
  precise: 20, counter: 0.9, broken: 1.2, // 崩了要站得更久
  arc: 1.31, // 左右各这么宽，合起来 150°
  through: true, push: 0.2, color: IRON,
  walk: 0.3, turn: 2.6, // 架着的时候走多快；每秒最多转这么多弧度
});
export const PLANT = Object.freeze({ cooldown: 1.5, time: 0.16, reach: 88, damage: 34, push: 620, stun: 0.6 });
export const CHARGE = Object.freeze({ cost: 34, distance: 200, time: 0.26, reach: 62, damage: 74, push: 880, stun: 0.5, rest: 0.72 });

const perk = id => !!globalThis.window?.__STARBLADE_MASTERY__?.hasVariant(ID, id); // 熟练度词条
const wallOf = p => (p.wall ||= { ...freshCooldown(), t: 0, hit: null, face: null, run: 0, aim: 0, ran: null, freeUntil: 0 });
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function pressWall(game) {
  const p = game.player, s = wallOf(p), { wait, off, dummy } = pressing(game);
  if (wait) return false;
  if (off || (cooldownLeft(game, s) > 0 && !dummy)) return true; // 还没好，这一下就只是架盾
  const a = p.aimAngle, x = p.x + Math.cos(a) * 40, y = p.y + Math.sin(a) * 40;
  Object.assign(s, { t: PLANT.time, hit: new Set() });
  game.vfx.addRing(x, y + 14, 74, IRON, 6, 0.26);
  game.vfx.spawnSparks(x, y + 18, 12, PALE, null, Math.PI * 2, 90, 260);
  game.vfx.addShake(6);
  game.audio.playWallSlam({ style: ID, x, y });
  if (dummy) { game.world.lesson.countered(); return true; }
  startCooldown(game, s, PLANT.cooldown);
  return true;
}

// 往地上一顿：面前正在出手的人被顿住，别的人推开
function plant(game, s, dt) {
  const p = game.player, a = p.aimAngle;
  s.t -= dt;
  const swept = clearBullets(game, b => inCircle(p.x, p.y, 76)(b) && inFront(p, b.x, b.y, WALL.arc));
  const met = game.enemies.filter(e => e.hp > 0 && !s.hit.has(e) && Math.hypot(e.x - p.x, e.y - p.y) <= PLANT.reach + e.r && inFront(p, e.x, e.y, WALL.arc)), caught = met.filter(isStriking);
  for (const e of met) { s.hit.add(e); if (!caught.includes(e)) shove(game, e, a, PLANT); }
  if (caught.length || swept.some(b => b.gold)) {
    game.counterFoes(caught, "看破 · 镇!!", swept);
    guardPrecise(game, WALL);
    s.t = 0;
    if (perk("echo_plant")) quake(game, p.x, p.y, 160, 80);
  }
  if (met.length) landed(game, met);
}

function shove(game, e, a, { damage, push, stun }, times = 1) {
  if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, stun);
  game.damageEnemy(e, Math.round(damage * times * game.player.dmgMult), false, Math.cos(a) * push, Math.sin(a) * push, false, false, { slash: true, angle: a });
  hitGuard(game, e, "heavy");
}

function quake(game, x, y, radius, damage) {
  for (const e of game.enemies.slice()) if (e.hp > 0 && Math.hypot(e.x - x, e.y - y) <= radius + e.r) shove(game, e, Math.atan2(e.y - y, e.x - x), { damage, push: 520, stun: 0.5 });
  game.vfx.addRing(x, y, radius, IRON, 8, 0.34);
  game.vfx.addShake(10);
  game.audio.playQuake(1);
}

// 架着盾冲出去
function startCharge(game, s, attack) {
  const p = game.player, a = p.aimAngle, spot = [1, 0.75, 0.5, 0.25].map(k => ({ x: p.x + Math.cos(a) * CHARGE.distance * k, y: p.y + Math.sin(a) * CHARGE.distance * k })).find(o => isOpen(game, o.x, o.y));
  attack.charge = true;
  attack.damageMult = 0; attack.rangeMult = 0.01; // 不挥盾，伤害都算在冲撞那一下里
  Object.assign(s, { run: CHARGE.time, aim: a, ran: new Set() });
  p.slashCd = Math.max(p.slashCd, CHARGE.rest);
  if (spot) glideTo(p, spot, CHARGE.time, "dash");
  game.audio.playDash(true);
}

function charge(game, s, dt) {
  const p = game.player, cos = Math.cos(s.aim), sin = Math.sin(s.aim);
  s.run -= dt;
  p.aimAngle = s.aim;
  clearBullets(game, b => inCircle(p.x, p.y, 70)(b) && inFront(p, b.x, b.y, WALL.arc));
  const met = game.enemies.filter(e => e.hp > 0 && !s.ran.has(e) && Math.hypot(e.x - p.x, e.y - p.y) <= CHARGE.reach + e.r && inFront(p, e.x, e.y, 1.5));
  for (const e of met) { s.ran.add(e); shove(game, e, s.aim, CHARGE, p.moveMods?.chargeDamage || 1); game.vfx.impact(e.x, e.y, s.aim, IRON, true); }
  if (met.length) { game.vfx.addShake(9, cos, sin); game.hitstop = Math.max(game.hitstop, 0.045); }
  if (s.run <= 0 && p.moveMods?.chargeBlast) quake(game, p.x + cos * 50, p.y + sin * 50, 170, p.moveMods.chargeBlast);
}

export const bulwark = {
  id: ID,
  name: "镇岳巨盾",
  en: "MOUNTAIN BULWARK",
  icon: "bulwark",
  color: IRON,
  heavyColor: PALE,
  tag: "架盾镇守 · 顶盾冲撞",
  desc: "平推、盾缘下砸，伤害不高，推得远。右键顿盾，顿住正在出手的人；按住架盾，正面挡得最宽最久，走得慢、转身也慢。架着盾按左键往前冲撞，把人推到墙上。",
  comboLen: 2,
  baseDmg: 42,
  heavyDmg: 76,
  baseRange: 98,
  heavyRange: 122,
  baseArc: 1.5,
  heavyArc: 1.9,
  cd: 0.4,
  heavyCd: 0.58,
  lunge: 200,
  heavyLunge: 150,
  knock: 780,
  heavyKnock: 980,
  speedMult: 0.94,
  armorBonus: 0.1,
  style: ID,
  riposte: { name: "推山", range: 1.25, color: PALE },
  rightClick: pressWall,
  rightName: "顿盾",
  guardArc: WALL.arc,
  onStow: ({ player: p }) => { guardOf(p, ID).up = false; if (p.wall) Object.assign(p.wall, { t: 0, run: 0, face: null }); },
  onReturn: ({ player: p }, seconds) => restGuard(guardOf(p, ID), seconds, WALL), // 收着的时候一样在恢复
  isGuarding: ({ player: { guard: s } }) => s?.owner === ID && s.up,
  moveMult: ({ player: { guard: s } }) => (s?.owner !== ID ? 1 : s.up ? (perk("steady_feet") ? 0.42 : WALL.walk) : s.broken > 0 ? 0.25 : 1),

  update(game, dt) {
    const p = game.player, s = wallOf(p);
    stepCooldown(game, s, dt);
    stepGuard(game, WALL, dt);
    if (p.guard.up) { // 架着的时候转得慢，绕到侧面就打得着
      const most = (perk("quick_turn") ? 4.2 : WALL.turn) * dt;
      s.face = s.face === null ? p.aimAngle : wrap(s.face + Math.max(-most, Math.min(most, wrap(p.aimAngle - s.face))));
      p.aimAngle = s.face;
      p.comboStep = 0;
    } else s.face = null;
    if (s.t > 0) plant(game, s, dt);
    if (s.run > 0) charge(game, s, dt);
  },

  onSlash(game, attack) {
    const p = game.player, s = wallOf(p), guard = guardOf(p, ID);
    attack.rangeMult *= p.moveMods?.wallReach || 1;
    if (!guard.up) return;
    p.comboStep = 0;
    const free = game.time < s.freeUntil, cost = free ? 0 : perk("heavy_charge") ? 24 : CHARGE.cost;
    if (guard.value <= cost) { attack.damageMult *= 0.6; return; } // 撑不住了，只推得动一下
    guard.value -= cost;
    if (free) s.freeUntil = 0;
    startCharge(game, s, attack);
  },

  onAfterSlash(game, attack, { hitCount }) {
    const s = guardOf(game.player, ID);
    if (hitCount && !attack.charge && !s.up && s.broken <= 0) s.value = Math.min(100, s.value + (attack.isHeavy ? WALL.heavyRest : WALL.hitRest) * (perk("wall_mender") ? 1.5 : 1));
  },

  onHurt: (game, dmg, fromX, fromY) => { guardOf(game.player, ID); return blockHit(game, WALL, dmg, fromX, fromY); },

  status: game => guardStatus(game, WALL, "bulwark", "架盾") || cooldownStatus(game, wallOf(game.player), "bulwark", "顿盾"),
};
