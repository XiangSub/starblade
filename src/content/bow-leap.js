// 冰弦弓的右键：蹬踢后撤。往身前蹬一脚，借力往后跳开，插着的箭跟着一起爆。冷却四秒，完美箭射中人快一秒；跳完的第一箭拉得特别快。
// 蹬到正在出手的敌人算看破，和弹反一样的回报。跳还没好的时候，插着的箭照样踢得爆
import { isOpen } from "./dagger-step.js";
import { hitGuard } from "../finisher.js";
import { glideTo } from "./glide.js";
import { isStriking, clearBullets, inCircle } from "./right-click.js";

export const LEAP = Object.freeze({
  cooldown: 4, perfect: 1, // 完美箭射中人，冷却少这么多秒
  distance: 190, time: 0.22, invuln: 0.28,
  reach: 84, arc: 1.1, damage: 24, push: 620, stun: 0.5,
  follow: 1.2, draw: 2.2, // 跳完这么久内开始拉弓，拉得这么快
});
const ICE = "#bae6fd", GOLD = "#fff3b0";
const BENDS = [0, 0.5, -0.5, 1, -1]; // 正后方是墙，就往两边偏一点跳

const fresh = () => ({ follow: 0, readyAt: -Infinity, told: true, flash: 0, paidShot: null });
const stateOf = p => (p.leap ||= fresh());
export const cooldownLeft = game => Math.max(0, stateOf(game.player).readyAt - game.time);
export const drawSpeed = p => (p.leap?.follow > 0 ? LEAP.draw : 1);

// popArrows：踢爆插着的箭，没有箭可爆就返回 false。整个函数返回 true 表示这次按键用掉了
export function pressLeap(game, popArrows) {
  const p = game.player, s = stateOf(p), lesson = game.world?.lesson, dummy = lesson?.punchingDummy;
  if (p.frozen || p.guard?.broken > 0 || p.dashTimer > 0 || p.bowState?.slide || p.glide) return false;
  if ((lesson?.active && !dummy) || game.world?.hop || game.world?.abyssFall?.playerFall || game.world?.down > 0) return true;
  if (dummy) { kickArt(game); jump(game); lesson.countered(); return true; }
  if (cooldownLeft(game) > 0) { if (!popArrows()) game.audio.playParryWhiff(); return true; }
  kickArt(game);
  const { x, y, aimAngle: aim } = p;
  const kicked = clearBullets(game, inCircle(x + Math.cos(aim) * 40, y + Math.sin(aim) * 40, LEAP.reach));
  const reached = game.enemies.filter(e => inReach(game, e)), caught = reached.filter(isStriking);
  for (const e of reached) if (!caught.includes(e)) shove(game, e);
  if (caught.length || kicked.some(b => b.gold)) game.counterFoes(caught, "看破", kicked);
  popArrows();
  s.readyAt = game.time + LEAP.cooldown; s.told = false; s.follow = LEAP.follow;
  jump(game);
  return true;
}

function inReach(game, e) {
  const p = game.player, dx = e.x - p.x, dy = e.y - p.y, away = Math.hypot(dx, dy) - e.r;
  if (e.hp <= 0 || away > LEAP.reach) return false;
  const off = Math.atan2(dy, dx) - p.aimAngle;
  return away < 24 || Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= LEAP.arc;
}

function shove(game, e) {
  const p = game.player, a = Math.atan2(e.y - p.y, e.x - p.x);
  if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, LEAP.stun);
  game.damageEnemy(e, Math.round(LEAP.damage * p.dmgMult), false, Math.cos(a) * LEAP.push, Math.sin(a) * LEAP.push);
  hitGuard(game, e, "heavy");
}

function kickArt(game) {
  const p = game.player, a = p.aimAngle, x = p.x + Math.cos(a) * 40, y = p.y + Math.sin(a) * 40;
  game.vfx.addSlash({ x: p.x, y: p.y, angle: a, arc: 1.5, radius: 72, dir: 1, color: ICE, width: 20, life: 0.18 });
  game.vfx.spawnSparks(x, y, 14, ICE, a, 1, 160, 420);
  game.vfx.addShake(6, Math.cos(a), Math.sin(a));
  game.audio.playWallSlam();
  game.audio.playDash(false);
}

// 能跳多远跳多远，不会跳进墙里或者断桥里
function jump(game) {
  const p = game.player, back = p.aimAngle + Math.PI;
  const spots = [1, 0.7, 0.4].flatMap(k => BENDS.map(bend => ({ x: p.x + Math.cos(back + bend) * LEAP.distance * k, y: p.y + Math.sin(back + bend) * LEAP.distance * k })));
  glideTo(p, spots.find(o => isOpen(game, o.x, o.y)) || { x: p.x, y: p.y }, LEAP.time, "leap");
  p.invuln = Math.max(p.invuln, LEAP.invuln);
}

export function updateLeap(game, dt) {
  const p = game.player, s = p.leap;
  if (!s) return;
  s.flash = Math.max(0, s.flash - dt);
  if (!p.bowState?.drawing) s.follow = Math.max(0, s.follow - dt); // 弓已经拉起来了就等他射完
  if (!s.told && cooldownLeft(game) <= 0) { s.told = true; s.flash = 0.35; game.audio.playGuardReady(); }
}

// 完美箭射中人，后撤早一点好。一箭穿几个人也只算一次
export function rewardPrecision(game, arrow) {
  const s = game.player.leap;
  if (!s || !arrow.bowPerfect || arrow.bowAttackId == null || arrow.bowAttackId === s.paidShot || cooldownLeft(game) <= 0) return;
  s.paidShot = arrow.bowAttackId;
  s.readyAt -= LEAP.perfect;
}

export const spendDraw = p => { if (p.leap) p.leap.follow = 0; };

export function leapStatus(game) {
  const s = game.player.leap;
  if (!s) return null;
  const left = cooldownLeft(game);
  return left > 0 || s.flash > 0 ? { icon: "bow", label: "后撤", frac: 1 - left / LEAP.cooldown, bright: s.flash > 0 } : null;
}
