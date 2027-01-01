// 镇岳巨盾：整面盾就是兵器。左键三下：顶（整面盾撞出去）、掀（盾从下往上兜起来）、砸（从头顶砸到地上）。盾到哪打到哪，没有刀光。
// 打的时候盾也挡在前面，挡得住迎面来的一下（学《艾尔登法环》的决斗盾，边打边挡）；右键按住架盾，正面挡得最宽最久，可是走不快、转身也慢，侧后全是破绽。
// 右键刚按下是把盾往地上一顿，顿住正在出手的人算看破。架着盾按左键是冲撞（学《哈迪斯》的盾）：把一路上的人顶在盾前面推着走，撞上墙再吃一记
import { hitGuard } from "../finisher.js";
import { isOpen } from "./dagger-step.js";
import { glideTo } from "./glide.js";
import { reachMult } from "./reach.js";
import { blockHit, guardOf, guardPrecise, guardStatus, inFront, restGuard, stepGuard } from "./guard.js";
import { clash, pushAir, slamGround } from "./blunt-hit.js";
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
export const CHARGE = Object.freeze({ cost: 34, distance: 200, time: 0.26, reach: 62, damage: 74, push: 880, stun: 0.5, rest: 0.72, wall: 60, hold: 34 });
const MOVE = [{ arc: 0.9, far: 60 }, { arc: 1.25, far: 56 }, { arc: 1, far: 62 }]; // 顶、掀、砸：各打多宽，盾面到了多远
const COVER = 0.1; // 打出去以后，盾还在前面挡着多久

const perk = id => !!globalThis.window?.__STARBLADE_MASTERY__?.hasVariant(ID, id); // 熟练度词条
const wallOf = p => (p.wall ||= { ...freshCooldown(), t: 0, hit: null, face: null, run: 0, aim: 0, ran: null, freeUntil: 0, coverUntil: 0 });
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function pressWall(game) {
  const p = game.player, s = wallOf(p), { wait, off, dummy } = pressing(game);
  if (wait) return false;
  if (off || (cooldownLeft(game, s) > 0 && !dummy)) return true; // 还没好，这一下就只是架盾
  const a = p.aimAngle, x = p.x + Math.cos(a) * 40, y = p.y + Math.sin(a) * 40;
  Object.assign(s, { t: PLANT.time, hit: new Set() });
  slamGround(game, x, y + 22, 50);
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
    if (perk("echo_plant")) quake(game, p.x, p.y, 110, 80);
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
  for (const e of met) { s.ran.add(e); shove(game, e, s.aim, CHARGE, p.moveMods?.chargeDamage || 1); }
  if (met.length) { clash(game, s.aim, met, true); game.hitstop = Math.max(game.hitstop, 0.045); }
  if (s.run > 0) carry(game, s, cos, sin); else release(game, s, cos, sin);
  if (s.run <= 0 && p.moveMods?.chargeBlast) quake(game, p.x + cos * 50, p.y + sin * 50, 100, p.moveMods.chargeBlast);
}

const carried = (game, s) => [...(s.ran || [])].filter(e => e.hp > 0 && !e.isBoss && !e.elite && !e.knockImmune && game.enemies.includes(e));

// 撞上的小怪顶在盾前面，跟着一起往前走
function carry(game, s, cos, sin) {
  const p = game.player;
  for (const e of carried(game, s)) {
    const side = Math.max(-24, Math.min(24, (e.y - p.y) * cos - (e.x - p.x) * sin)), far = CHARGE.hold + e.r, x = p.x + cos * far - sin * side, y = p.y + sin * far + cos * side;
    if (!isOpen(game, x, y)) continue;
    e.x += (x - e.x) * 0.6; e.y += (y - e.y) * 0.6; e.vx = e.vy = 0;
  }
}

// 冲到头：往前一搡；正好顶在墙上的，夹在盾和墙中间再吃一记
function release(game, s, cos, sin) {
  const p = game.player, foes = carried(game, s), pinned = foes.filter(e => !isOpen(game, e.x + cos * (e.r + 30), e.y + sin * (e.r + 30)));
  for (const e of foes) { e.vx = cos * CHARGE.push; e.vy = sin * CHARGE.push; }
  for (const e of pinned) shove(game, e, s.aim, { damage: CHARGE.wall, push: 0, stun: 1 });
  pushAir(game, s.aim, 58, 1.15);
  if (!pinned.length) return;
  slamGround(game, pinned[0].x + cos * pinned[0].r, pinned[0].y + sin * pinned[0].r, 84);
  game.hitstop = Math.max(game.hitstop, 0.07);
}

export const bulwark = {
  id: ID,
  name: "镇岳巨盾",
  en: "MOUNTAIN BULWARK",
  icon: "bulwark",
  color: IRON,
  heavyColor: PALE,
  tag: "拿盾砸人 · 顶着人冲",
  desc: "整面盾撞出去：顶、掀、砸，推得远，打的时候盾也替你挡着前面。右键顿盾，顿住正在出手的人；按住架盾，正面挡得最宽最久，走得慢、转身也慢。架着盾按左键冲撞，把人顶在盾前推到墙上。",
  comboLen: 3,
  baseDmg: 42,
  heavyDmg: 88,
  baseRange: 84,
  heavyRange: 86,
  baseArc: 1.5,
  heavyArc: 1.9,
  cd: 0.4,
  heavyCd: 0.62,
  lunge: 290,
  heavyLunge: 190,
  knock: 780,
  heavyKnock: 600, // 砸是往地上按，人留在盾前面
  speedMult: 0.94,
  armorBonus: 0.1,
  style: ID,
  riposte: { name: "推山", range: 1.15, color: PALE },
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
    attack.arcMult = MOVE[attack.step]?.arc;
    s.coverUntil = game.time + p.slashSwingTimer + COVER;
    if (!guard.up) return;
    p.comboStep = 0;
    const free = game.time < s.freeUntil, cost = free ? 0 : perk("heavy_charge") ? 24 : CHARGE.cost;
    if (guard.value <= cost) { attack.damageMult *= 0.6; return; } // 撑不住了，只推得动一下
    guard.value -= cost;
    if (free) s.freeUntil = 0;
    startCharge(game, s, attack);
  },

  // 出手的画面：盾自己动（hero-anim.js 的 shield 那几下），这里只补被顶开的空气和砸地
  swing(game, { aim, isHeavy, step, radius, attack }) {
    const p = game.player;
    if (attack.charge) return true;
    if (isHeavy) slamGround(game, p.x + Math.cos(aim) * radius * 0.56, p.y + Math.sin(aim) * radius * 0.52 + 18, radius * 0.5);
    else if (step === 0) pushAir(game, aim, MOVE[0].far);
    return true;
  },

  onAfterSlash(game, attack, { hitCount }) {
    const s = guardOf(game.player, ID), p = game.player;
    if (hitCount && !attack.charge) {
      const reach = (attack.isHeavy ? bulwark.heavyRange : bulwark.baseRange) * reachMult(p, attack.rangeMult);
      clash(game, attack.aim, game.enemies.filter(e => inFront(p, e.x, e.y, WALL.arc) && Math.hypot(e.x - p.x, e.y - p.y) < reach + e.r), attack.isHeavy);
      game.hitstop = Math.max(game.hitstop, attack.isHeavy ? 0.075 : 0.045);
    }
    if (hitCount && !attack.charge && !s.up && s.broken <= 0) s.value = Math.min(100, s.value + (attack.isHeavy ? WALL.heavyRest : WALL.hitRest) * (perk("wall_mender") ? 1.5 : 1));
  },

  // 打出去的那一下，盾正好在前面，也挡得住
  onHurt(game, dmg, fromX, fromY) {
    const p = game.player, s = guardOf(p, ID), covering = !s.up && s.broken <= 0 && s.value > 0 && game.time < wallOf(p).coverUntil;
    if (covering) s.up = true;
    const left = blockHit(game, WALL, dmg, fromX, fromY);
    if (covering) s.up = false;
    return left;
  },

  status: game => guardStatus(game, WALL, "bulwark", "架盾") || cooldownStatus(game, wallOf(game.player), "bulwark", "顿盾"),
};
