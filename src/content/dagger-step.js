// 双刀的右键：影步闪击。闪到准星前的敌人背后补一刀，紧接着的左键必暴击。存两次，每四秒回一次，打在背上回得更快。
// 正好赶上他出手，就算看破，和弹反一样的回报（所以旧的弹反加成、合约都照样有用）
import { dashSilhouette } from "../world/ronin.js";
import { ink } from "../combat-art.js";
import { reachMult } from "./reach.js";
import { landed, rightSpeed } from "./right-click.js";

export const STEP = Object.freeze({
  charges: 2, refill: 4, backstab: 1.5, // 打在背上，恢复提前这么多秒
  reach: 300, wide: 0.75, close: 130, // 准星左右多宽算瞄着；贴身的不用瞄
  behind: 14, blink: 150, // 没有目标时往前闪这么远
  damage: 40, invuln: 0.3, follow: 0.7,
});
const PURPLE = "#c084fc", CYAN = "#38f2ff";

const freshStep = () => ({ charges: STEP.charges, t: 0, follow: 0, targetId: null, flash: 0 });
const stateOf = p => (p.shadowStep ||= freshStep());
const turn = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
const isStriking = e => e.state === "windup" || e.state === "lunge" || e.state === "arming";

export function updateStep(game, dt) {
  const s = game.player.shadowStep;
  s.flash = Math.max(0, s.flash - dt);
  if (s.trail && (s.trail.life -= dt) <= 0) s.trail = null;
  s.follow = game.weapon.id === "daggers" ? Math.max(0, s.follow - dt) : 0;
  if (s.charges >= STEP.charges) { s.t = 0; return; }
  recharge(game, s, dt * rightSpeed(game.player));
}

function recharge(game, s, dt) {
  s.t += dt;
  if (s.t + 1e-8 < STEP.refill) return;
  s.charges++; s.t = s.charges === STEP.charges ? 0 : Math.max(0, s.t - STEP.refill);
  if (game.weapon.id === "daggers") { s.flash = 0.32; game.audio.playGuardReady(); }
}

// 位移只在出招时采样。铁门与裂墙独立于地图碰撞，落点也不能在断桥缺口。
export function isOpen(game, x, y) {
  const w = game.world, map = w?.map, p = game.player, r = p.r || 15;
  const steps = Math.max(1, Math.ceil(Math.hypot(x - p.x, y - p.y) / 10));
  for (let i = 1; i <= steps; i++) {
    const px = p.x + (x - p.x) * i / steps, py = p.y + (y - p.y) * i / steps;
    if (px < 30 || py < 30 || px > game.arenaW - 30 || py > game.arenaH - 30) return false;
    if (map && (!map.walkable(px, py, r) || map.isAbyss?.(px, py))) return false;
    if (map?.id === "city" && (map.play?.isShortcutClosed?.(w, px, py, r) || w.wallBreaker?.isWallClosed?.(w, px, py, r))) return false;
    if (game.pillars.some(o => Math.hypot(o.x - px, o.y - py) < o.r + r)) return false;
  }
  return true;
}

function pickTarget(game) {
  const p = game.player;
  let best = null, score = Infinity;
  for (const e of game.enemies) {
    if (e.hp <= 0 || e.disguised || (e.veil != null && e.veil < 0.35) || (game.world && !game.world.sees(e))) continue;
    const away = Math.hypot(e.x - p.x, e.y - p.y), off = turn(Math.atan2(e.y - p.y, e.x - p.x) - p.aimAngle);
    if (away > STEP.reach || (away > STEP.close && off > STEP.wide)) continue;
    const value = away + off * 160 - (isStriking(e) ? 120 : 0); // 正要出手的优先
    if (value < score && isOpen(game, e.x, e.y)) { best = e; score = value; }
  }
  return best;
}

// 先试正背后，背后是墙就试两侧
function landing(game, target) {
  const p = game.player, through = Math.atan2(target.y - p.y, target.x - p.x), gap = target.r + STEP.behind + (p.r || 15);
  for (const bend of [0, 0.7, -0.7, 1.4, -1.4]) {
    const x = target.x + Math.cos(through + bend) * gap, y = target.y + Math.sin(through + bend) * gap;
    if (isOpen(game, x, y)) return { x, y };
  }
  return null;
}

function blinkTo(game, { x, y }, training = false) {
  const p = game.player, from = { x: p.x, y: p.y };
  const dx = x - from.x, dy = y - from.y;
  const sprite = game.retroV1 ? null : dashSilhouette(game, PURPLE);
  game.vfx.addGhost(from.x, from.y, 0, PURPLE, 0.23, sprite, 384);
  if (Math.hypot(dx, dy) > 105) game.vfx.addGhost(from.x + dx * 0.43, from.y + dy * 0.43, 0, PURPLE, 0.13, sprite, 384);
  p.shadowStep.trail = { x: from.x, y: from.y, angle: Math.atan2(dy, dx), length: Math.hypot(dx, dy), life: 0.19 };
  Object.assign(p, { x, y, safeX: x, safeY: y, vx: 0, vy: 0, slashCd: 0 });
  if (!training) {
    p.invuln = Math.max(p.invuln, STEP.invuln);
    p.shadowStep.charges--; p.shadowStep.flash = 0;
    p.shadowStep.follow = 0; p.shadowStep.targetId = null;
  }
  game.vfx.spawnSparks(from.x, from.y, 6, PURPLE, p.shadowStep.trail.angle + Math.PI, 0.6, 60, 210);
  game.audio.playDash(false);
}

// 两把刀的轨迹在落点前相交。固定路径随位移缩放，收尾往落点缩回。
export function drawStep(ctx, trail, bloom) {
  const k = trail.life / 0.19;
  ctx.save();
  ctx.translate(trail.x, trail.y);
  ctx.rotate(trail.angle);
  ctx.translate(trail.length * (1 - k), 0);
  ctx.scale(trail.length * k / 100, Math.min(1, trail.length / 130));
  ctx.globalAlpha *= k * (bloom ? 0.45 : 0.88);
  for (const side of [1, -1]) {
    ctx.save();
    ctx.scale(1, side);
    ink(ctx, "M0 -6Q55 -24 98 13Q55 -13 0 -6Z", side > 0 ? PURPLE : CYAN);
    ink(ctx, "M15 -9Q53 -18 94 10Q55 -14 15 -9Z", "#fffaff");
    ctx.restore();
  }
  ctx.restore();
}

// 没有目标就往准星方向闪一段
function blinkForward(game) {
  const p = game.player;
  const spot = [1, 0.7, 0.4].map(k => ({ x: p.x + Math.cos(p.aimAngle) * STEP.blink * k, y: p.y + Math.sin(p.aimAngle) * STEP.blink * k })).find(o => isOpen(game, o.x, o.y));
  if (spot) blinkTo(game, spot);
}

// 返回 true 表示这次按键用掉了
export function shadowStep(game) {
  const p = game.player, s = stateOf(p);
  if (p.dashTimer > 0 || p.frozen || p.guard?.broken > 0) return false;
  const lesson = game.world?.lesson;
  // 木人示范和练习都不扣实战次数，也不返还星核或触发合约奖励。
  const dummy = lesson?.punchingDummy;
  if (lesson?.active && !dummy) return true;
  if (game.world?.hop || game.world?.abyssFall?.playerFall || game.world?.down > 0) return true;
  if (!dummy && s.charges < 1) { game.audio.playParryWhiff(); return true; }
  const target = dummy || pickTarget(game), spot = target && landing(game, target);
  if (!spot) { if (!dummy) blinkForward(game); return true; }
  blinkTo(game, spot, !!dummy);
  const aim = Math.atan2(target.y - p.y, target.x - p.x);
  p.aimAngle = aim;
  game.vfx.addSlash({ x: target.x, y: target.y, angle: aim, arc: 2.4, radius: target.r + 34, dir: 1, color: PURPLE, core: "#ffffff", width: 22, life: 0.16 });
  if (dummy) { lesson.countered(); return true; }
  s.targetId = target.id; s.follow = STEP.follow;
  const counter = isStriking(target);
  if (turn(target.angle - aim) < 1.2) { // 他背对着我
    recharge(game, s, STEP.backstab);
    if (!counter) game.vfx.addText(target.x, target.y - target.r - 30, "背刺", CYAN, 20, -46, 0.6);
  }
  if (counter) game.counterFoes([target], "看破");
  else game.damageEnemy(target, Math.round(STEP.damage * p.dmgMult), true, Math.cos(aim) * 120, Math.sin(aim) * 120, false, false, { slash: true, angle: aim });
  landed(game, [target]);
  return true;
}

// 影步之后马上出刀，必定暴击
export function sharpen(game, attack) {
  const s = game.player.shadowStep;
  if (!s || s.follow <= 0) return;
  s.follow = 0;
  // 穿身后准星可能还在旧方向。只为紧接着的一刀回身，不扩大攻击距离。
  const p = game.player, e = game.enemies.find(o => o.id === s.targetId && o.hp > 0);
  if (e && Math.hypot(e.x - p.x, e.y - p.y) <= game.weapon.baseRange * reachMult(p) + e.r &&
      isOpen(game, e.x, e.y)) p.aimAngle = attack.aim = Math.atan2(e.y - p.y, e.x - p.x);
  attack.forceCrit = true;
}
