// 太刀的右键。刚按下的一瞬是精准格挡（就是原来的弹反），接着按住不放是架刀：
// 前几下挡得干干净净，举得越久越撑不住，撑到零就被打崩。数值照 docs/URGENT.md 的首轮试玩参数
import { isPressed, landed } from "./right-click.js";

export const GUARD = Object.freeze({
  max: 100,
  cost: Object.freeze({ light: 15, heavy: 35, boss: 50 }),
  tireAfter: 1.5, tire: 15, // 连续举这么久以后，每秒自己往下掉
  restAfter: 0.6, rest: 35, // 放下这么久以后，每秒恢复
  full: 70, half: 40, halfCut: 0.8, weakCut: 0.5, // 受击前还剩多少，决定这一下挡掉几成
  precise: 15, // 精准格挡还回来多少
  counter: 0.9, // 精准格挡以后，这么久内按左键是反斩
  broken: 0.8,
  arc: 1.95, // 只挡得住面前这么宽（弧度，左右各这么多）
});
const HEAVY_HIT = 20, BOSS_NEAR = 260;
const STEEL = "#bfeaff", RED = "#ff3b6b";

export const freshGuard = () => ({ value: GUARD.max, held: 0, idle: 0, up: false, broken: 0, flash: 0 });

const isBusy = p => p.dashTimer > 0 || p.slashSwingTimer > 0 || !!p.lowSliding || !!p.frozen;

export function updateGuard(game, dt) {
  const p = game.player, s = (p.guard ||= freshGuard());
  s.broken = Math.max(0, s.broken - dt);
  s.flash = Math.max(0, s.flash - dt);
  s.up = isPressed(game) && !isBusy(p) && s.broken <= 0 && s.value > 0;
  if (s.up) {
    s.held += dt; s.idle = 0;
    if (s.held > GUARD.tireAfter) { s.value = Math.max(0, s.value - GUARD.tire * dt); if (s.value <= 0) breakGuard(game); }
    return;
  }
  s.idle += dt;
  if (s.idle < GUARD.restAfter) return; // 快速点按不算休息，疲劳照旧
  s.held = 0;
  const before = s.value;
  s.value = Math.min(GUARD.max, s.value + GUARD.rest * dt);
  if (before < GUARD.max && s.value >= GUARD.max) { s.flash = 0.35; game.audio.playGuardReady(); }
}

// 太刀不在手里的时候，打崩的硬直也要走完，不然别的兵器的右键和 Q 会一直锁着
export function stepStowedGuard({ player: { guard: s }, weapon }, dt) {
  if (s?.broken > 0 && weapon.id !== "katana") s.broken = Math.max(0, s.broken - dt);
}

export function restGuard(s, seconds) {
  if (!s) return;
  s.broken = Math.max(0, s.broken - seconds);
  const rest = Math.max(0, seconds - Math.max(0, GUARD.restAfter - s.idle));
  s.idle += seconds;
  if (rest > 0) { s.held = 0; s.value = Math.min(GUARD.max, s.value + GUARD.rest * rest); }
}

function breakGuard(game) {
  const p = game.player, s = p.guard;
  Object.assign(s, { value: 0, up: false, held: 0, idle: 0, broken: GUARD.broken });
  p.slashCd = Math.max(p.slashCd, GUARD.broken);
  game.audio.playShieldBreak();
  game.vfx.addShake(12);
  game.vfx.addRing(p.x, p.y, 96, RED, 6, 0.3);
  game.vfx.addText(p.x, p.y - 58, "被打崩了", RED, 22, -44, 0.9);
}

function weigh(game, dmg, x, y) {
  if (dmg < HEAVY_HIT) return "light";
  return game.enemies.some(e => e.isBoss && e.hp > 0 && Math.hypot(e.x - x, e.y - y) < BOSS_NEAR) ? "boss" : "heavy";
}

// 有人打过来。返回还剩多少伤害要吃；0 就是全挡下了。脚下冒出来的（没有方向）和背后的挡不住
export function guardHit(game, dmg, fromX, fromY) {
  const p = game.player, s = p.guard, dx = fromX - p.x, dy = fromY - p.y;
  if (!s?.up || Math.hypot(dx, dy) < 1) return dmg;
  const angle = Math.atan2(dy, dx), off = Math.abs(Math.atan2(Math.sin(angle - p.aimAngle), Math.cos(angle - p.aimAngle)));
  if (off > GUARD.arc) return dmg;
  const before = s.value, kind = weigh(game, dmg, fromX, fromY), light = kind === "light";
  s.value = Math.max(0, before - GUARD.cost[kind]);
  const cut = before >= GUARD.full ? 1 : before >= GUARD.half ? GUARD.halfCut : GUARD.weakCut;
  const push = light ? 130 : 300;
  p.vx -= Math.cos(angle) * push; p.vy -= Math.sin(angle) * push;
  game.hitstop = Math.max(game.hitstop, light ? 0.03 : 0.055);
  game.audio.playGuard(1 - before / GUARD.max);
  game.vfx.spawnSparks(p.x + Math.cos(angle) * 26, p.y + Math.sin(angle) * 26 - 8, light ? 10 : 20, cut === 1 ? STEEL : "#ffb070", angle, 1.2, 150, 420);
  game.vfx.addShake(light ? 3 : 8, Math.cos(angle), Math.sin(angle));
  game.events.emit("guard", { player: p, kind, cut, value: s.value });
  landed(game, game.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - fromX, e.y - fromY) <= e.r + 12)); // 挡住的是谁
  if (s.value <= 0) breakGuard(game);
  if (cut === 1) p.invuln = Math.max(p.invuln, 0.2); // 同一下不会连着算两次
  return Math.round(dmg * (1 - cut));
}

// 精准格挡成功：不花防御值，还回来一些，马上能接反斩
export function onPrecise(game) {
  const p = game.player, s = (p.guard ||= freshGuard());
  s.value = Math.min(GUARD.max, s.value + GUARD.precise);
  s.broken = 0;
  p.riposte = Math.max(p.riposte, GUARD.counter);
}
