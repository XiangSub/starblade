// 玉阙剑盾：边走边挡，挡完就刺。左键两下刺、一下盾缘横拍；举着盾也能从盾后面刺，轻一点，耗一点防御值。
// 右键刚按下是往前一撞的盾击，撞上正在出手的人算看破；按住就是举盾，走得动，正面的都挡得住。
// 盾只管面前那么宽，侧后和脚下挡不住；干等恢复得慢，打中人才恢复得快，不能缩着过关
import { hitGuard } from "../finisher.js";
import { clash, pushAir } from "./blunt-hit.js";
import { reachMult } from "./reach.js";
import { blockHit, guardOf, guardPrecise, guardStatus, inFront, restGuard, stepGuard } from "./guard.js";
import { clearBullets, cooldownLeft, cooldownStatus, freshCooldown, isStriking, landed, pressing, startCooldown, stepCooldown } from "./right-click.js";

const JADE = "#5fe0b4", PALE = "#dcfff2", ID = "swordshield";

export const SHIELD = Object.freeze({
  owner: ID,
  cost: Object.freeze({ light: 12, heavy: 28, boss: 40 }), // 每挡一下花多少，太刀的八成
  tireAfter: 2.4, tire: 15,
  restAfter: 0.8, rest: 20, // 干等，恢复得比太刀慢
  hitRest: 4, heavyRest: 9, // 放下盾打中人，一下补回来这么多
  full: 70, half: 40, halfCut: 0.8, weakCut: 0.5,
  precise: 20, counter: 0.9, broken: 0.8,
  arc: 1.05, // 左右各这么宽，合起来 120°
  through: true, // 出手不用放下盾
  push: 0.7, color: JADE, walk: 0.8,
});
export const BASH = Object.freeze({ cooldown: 0.9, time: 0.18, reach: 78, sweep: 70, step: 230, damage: 26, push: 460, stun: 0.45 });
export const STAB = Object.freeze({ damage: 0.6, cost: 8 }); // 从盾后面刺

const perk = id => !!globalThis.window?.__STARBLADE_MASTERY__?.hasVariant(ID, id); // 熟练度词条
const bashOf = p => (p.bash ||= { ...freshCooldown(), t: 0, hit: null });
// 词条会改的几样
const spec = () => ({ ...SHIELD, tireAfter: perk("long_hold") ? 3.6 : SHIELD.tireAfter, restAfter: perk("quick_rest") ? 0.4 : SHIELD.restAfter });

function pressShield(game) {
  const p = game.player, s = bashOf(p), { wait, off, dummy } = pressing(game);
  if (wait) return false;
  if (off || (cooldownLeft(game, s) > 0 && !dummy)) return true; // 盾击还没好，这一下就只是举盾
  const a = p.aimAngle, x = p.x + Math.cos(a) * 34, y = p.y + Math.sin(a) * 34;
  Object.assign(s, { t: BASH.time, hit: new Set() });
  pushAir(game, a, 46, 0.62);
  game.audio.playWallSlam({ style: ID, x, y });
  if (dummy) { game.world.lesson.countered(); return true; }
  p.vx += Math.cos(a) * BASH.step; p.vy += Math.sin(a) * BASH.step;
  startCooldown(game, s, BASH.cooldown * (p.moveMods?.bashCool || 1));
  return true;
}

function bash(game, s, dt) {
  const p = game.player, a = p.aimAngle;
  s.t -= dt;
  const swept = clearBullets(game, b => Math.hypot(b.x - p.x, b.y - p.y) <= BASH.sweep && inFront(p, b.x, b.y, SHIELD.arc));
  const met = game.enemies.filter(e => e.hp > 0 && !s.hit.has(e) && Math.hypot(e.x - p.x, e.y - p.y) <= BASH.reach + e.r && inFront(p, e.x, e.y, SHIELD.arc)), caught = met.filter(isStriking);
  for (const e of met) {
    s.hit.add(e);
    if (caught.includes(e)) continue;
    if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, BASH.stun);
    game.damageEnemy(e, Math.round(BASH.damage * p.dmgMult), false, Math.cos(a) * BASH.push, Math.sin(a) * BASH.push, false, false, { slash: true, angle: a });
    hitGuard(game, e, "light");
  }
  if (caught.length || swept.some(b => b.gold)) {
    game.counterFoes(caught, "看破 · 盾击!!", swept);
    guardPrecise(game, SHIELD);
    Object.assign(s, { t: 0, readyAt: game.time, strong: perk("sharp_answer") }); // 看破了，马上能再撞
  }
  if (!met.length) return;
  landed(game, met);
  clash(game, a, met, true);
  game.hitstop = Math.max(game.hitstop, 0.035);
}

export const swordshield = {
  id: ID,
  name: "玉阙剑盾",
  en: "JADE BASTION",
  icon: "swordshield",
  color: JADE,
  heavyColor: PALE,
  tag: "边走边挡 · 盾后刺击",
  desc: "两下刺、一下盾缘横拍。右键刚按下是盾击，撞断正在出手的人；按住举盾，走得动，还能从盾后面刺。只挡得住正面，举久了会累，打中人恢复得快。",
  comboLen: 3,
  baseDmg: 24,
  heavyDmg: 47,
  baseRange: 88,
  heavyRange: 84,
  baseArc: 0.9,
  heavyArc: 2.3,
  cd: 0.175,
  heavyCd: 0.32,
  lunge: 190,
  heavyLunge: 230,
  knock: 210,
  heavyKnock: 520,
  speedMult: 1.0,
  style: ID,
  riposte: { name: "盾后一剑", range: 1.15, color: PALE },
  rightClick: pressShield,
  rightName: "盾击",
  guardArc: SHIELD.arc,
  onStow: ({ player: p }) => { const s = guardOf(p, ID); s.up = false; if (p.bash) p.bash.t = 0; },
  onReturn: ({ player: p }, seconds) => restGuard(guardOf(p, ID), seconds, SHIELD), // 收着的时候一样在恢复
  isGuarding: ({ player: { guard: s } }) => s?.owner === ID && s.up,
  moveMult: ({ player: { guard: s, moveMods } }) => (s?.owner !== ID ? 1 : s.up ? moveMods?.shieldWalk || SHIELD.walk : s.broken > 0 ? 0.35 : 1),

  update(game, dt) {
    const p = game.player, s = bashOf(p);
    stepCooldown(game, s, dt);
    stepGuard(game, spec(), dt);
    if (p.guard.up) p.comboStep = 0; // 举着盾只会刺，不会拍
    if (s.t > 0) bash(game, s, dt);
  },

  onSlash(game, attack) {
    const p = game.player, s = guardOf(p, ID), b = bashOf(p), { aim } = attack;
    if (attack.riposte && b.strong) { attack.damageMult *= 1.25; b.strong = false; }
    if (s.up) {
      attack.guarded = true;
      attack.damageMult *= p.moveMods?.shieldStab || STAB.damage;
      s.value = Math.max(1, s.value - STAB.cost); // 自己刺不会把自己刺崩
      p.comboStep = 0;
    }
    if (attack.isHeavy) return;
    const reach = swordshield.baseRange * reachMult(p, attack.rangeMult);
    game.vfx.addBeam(p.x + Math.cos(aim) * 26, p.y + Math.sin(aim) * 26, p.x + Math.cos(aim) * reach, p.y + Math.sin(aim) * reach, attack.guarded ? JADE : PALE, 9, 0.13);
  },

  // 第三下是拿盾拍，没有刀光；前两下刺还是剑
  swing(game, { aim, isHeavy }) {
    if (isHeavy) pushAir(game, aim, 48, 0.66);
    return isHeavy;
  },

  onAfterSlash(game, attack, { hitCount }) {
    const s = guardOf(game.player, ID), p = game.player;
    if (hitCount && attack.isHeavy) clash(game, attack.aim, game.enemies.filter(e => inFront(p, e.x, e.y, 1.2) && Math.hypot(e.x - p.x, e.y - p.y) < swordshield.heavyRange * reachMult(p, attack.rangeMult) + e.r), true);
    if (hitCount && !attack.guarded && s.broken <= 0) s.value = Math.min(100, s.value + (attack.isHeavy ? SHIELD.heavyRest : SHIELD.hitRest));
  },

  onHurt(game, dmg, fromX, fromY) {
    const p = game.player, s = guardOf(p, ID), before = s.value, left = blockHit(game, SHIELD, dmg, fromX, fromY);
    if (s.value < before && perk("borrow_force")) p.energy = Math.min(100, p.energy + 3);
    if (s.broken > 0 && before > 0 && perk("last_stand") && !(game.time < p.bash?.stoodAt)) { // 快被打崩时撑住一次
      Object.assign(s, { broken: 0, value: 25 }); p.slashCd = 0; bashOf(p).stoodAt = game.time + 20;
      game.vfx.addText(p.x, p.y - 84, "撑住了", PALE, 20, -40, 0.8);
    }
    return left;
  },

  status(game) {
    return guardStatus(game, SHIELD, "swordshield", "举盾") || cooldownStatus(game, bashOf(game.player), "swordshield", "盾击");
  },
};
