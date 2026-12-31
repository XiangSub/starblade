// 冰弦弓的右键：蹬踢后撤。往身前蹬一脚，借力往后跳开，插着的箭跟着一起爆。冷却四秒，完美箭射中人快一秒；跳完的第一箭拉得特别快。
// 蹬到正在出手的敌人算看破，和弹反一样的回报。跳还没好的时候，插着的箭照样踢得爆
import { isOpen } from "./dagger-step.js";
import { glideTo } from "./glide.js";
import { strikeFront, freshCooldown, startCooldown, stepCooldown, cooldownStatus, cooldownLeft as leftOf } from "./right-click.js";

export const LEAP = Object.freeze({
  cooldown: 4, perfect: 1, // 完美箭射中人，冷却少这么多秒
  distance: 190, time: 0.22, invuln: 0.28,
  reach: 84, arc: 1.1, damage: 24, push: 620, stun: 0.5,
  follow: 1.2, draw: 2.2, // 跳完这么久内开始拉弓，拉得这么快
});
const ICE = "#bae6fd", GOLD = "#fff3b0";
const BENDS = [0, 0.5, -0.5, 1, -1]; // 正后方是墙，就往两边偏一点跳

const fresh = () => ({ ...freshCooldown(), follow: 0, paidShot: null });
const stateOf = p => (p.leap ||= fresh());
export const cooldownLeft = game => leftOf(game, stateOf(game.player));
export const drawSpeed = p => (p.leap?.follow > 0 ? LEAP.draw : 1);

// popArrows：踢爆插着的箭，没有箭可爆就返回 false。整个函数返回 true 表示这次按键用掉了
export function pressLeap(game, popArrows) {
  const p = game.player, s = stateOf(p), lesson = game.world?.lesson, dummy = lesson?.punchingDummy;
  if (p.frozen || p.guard?.broken > 0 || p.dashTimer > 0 || p.bowState?.slide || p.glide) return false;
  if ((lesson?.active && !dummy) || game.world?.hop || game.world?.abyssFall?.playerFall || game.world?.down > 0) return true;
  if (dummy) { kickArt(game); jump(game); lesson.countered(); return true; }
  if (cooldownLeft(game) > 0) { if (!popArrows()) game.audio.playParryWhiff(); return true; }
  kickArt(game);
  strikeFront(game, LEAP);
  popArrows();
  startCooldown(game, s, LEAP.cooldown); s.follow = LEAP.follow;
  jump(game);
  return true;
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
  if (!p.bowState?.drawing) s.follow = Math.max(0, s.follow - dt); // 弓已经拉起来了就等他射完
  stepCooldown(game, s, dt);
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
  return game.player.leap ? cooldownStatus(game, game.player.leap, "bow", "后撤") : null;
}
