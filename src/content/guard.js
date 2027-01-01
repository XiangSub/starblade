// 架刀、举盾共用的防御：挡得住几下、举多久会累、被打崩多久。每把兵器一份数值（spec），各存各的量。
// 太刀的数值在 katana-guard.js，盾的在各自的兵器文件里
import { isPressed, landed } from "./right-click.js";

const FULL = 100, HEAVY_HIT = 20, BOSS_NEAR = 260;
const SAME_HIT = 0.2, FAR_SOURCE = 60; // 盾：同一个敌人、同一道激光这么久内只算一次
const RED = "#ff3b6b", TIRED = "#ffb070";
const ownerOf = s => s.owner || "katana";

export const freshGuard = (owner = "katana") => ({ owner, value: FULL, held: 0, idle: 0, up: false, broken: 0, flash: 0 });

// 手里这把的防御值。换了兵器，上一把的收起来，不能靠换兵器补满，也不会互相连累
export function guardOf(p, owner) {
  const s = p.guard;
  if (s && ownerOf(s) === owner) return s;
  if (s) p.guards = { ...p.guards, [ownerOf(s)]: s };
  p.guard = p.guards?.[owner] || freshGuard(owner);
  return p.guard;
}

const offAim = (p, x, y) => { const d = Math.atan2(y - p.y, x - p.x) - p.aimAngle; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); };
export const inFront = (p, x, y, arc) => offAim(p, x, y) <= arc;

export function breakGuard(game, spec) {
  const p = game.player;
  Object.assign(p.guard, { value: 0, up: false, held: 0, idle: 0, broken: spec.broken });
  p.slashCd = Math.max(p.slashCd, spec.broken);
  game.audio.playShieldBreak();
  game.vfx.addShake(12);
  game.vfx.addRing(p.x, p.y, 96, RED, 6, 0.3);
  game.vfx.addText(p.x, p.y - 58, "被打崩了", RED, 22, -44, 0.9);
}

// 花掉一些防御值；花光了就崩
export function spendGuard(game, spec, cost) {
  const s = game.player.guard;
  s.value = Math.max(0, s.value - cost);
  if (s.value <= 0) breakGuard(game, spec);
}

// 架着的时候：太刀一出刀就放下；盾（through）可以从后面刺
export function stepGuard(game, spec, dt, pressed = isPressed(game)) {
  const p = game.player, s = guardOf(p, spec.owner);
  s.broken = Math.max(0, s.broken - dt);
  s.flash = Math.max(0, s.flash - dt);
  const busy = p.dashTimer > 0 || (!spec.through && p.slashSwingTimer > 0) || !!p.lowSliding || !!p.frozen;
  s.up = pressed && !busy && s.broken <= 0 && s.value > 0;
  if (s.up) {
    s.held += dt; s.idle = 0;
    if (s.held > spec.tireAfter) spendGuard(game, spec, spec.tire * dt);
    return;
  }
  s.idle += dt;
  if (s.idle < spec.restAfter) return; // 快速点按不算休息，疲劳照旧
  s.held = 0;
  const before = s.value;
  s.value = Math.min(FULL, s.value + spec.rest * dt);
  if (before < FULL && s.value >= FULL) { s.flash = 0.35; game.audio.playGuardReady(); }
}

// 不在手里的时候，打崩的硬直也要走完，不然别的兵器的右键和 Q 会一直锁着
export function stepStowedGuard({ player: { guard: s }, weapon }, dt) {
  if (s?.broken > 0 && weapon.id !== ownerOf(s)) s.broken = Math.max(0, s.broken - dt);
}

// 收着的这段时间一次补上
export function restGuard(s, seconds, spec) {
  if (!s) return;
  s.broken = Math.max(0, s.broken - seconds);
  const rest = Math.max(0, seconds - Math.max(0, spec.restAfter - s.idle));
  s.idle += seconds;
  if (rest > 0) { s.held = 0; s.value = Math.min(FULL, s.value + spec.rest * rest); }
}

function weigh(game, dmg, x, y) {
  if (dmg < HEAVY_HIT) return "light";
  return game.enemies.some(e => e.isBoss && e.hp > 0 && Math.hypot(e.x - x, e.y - y) < BOSS_NEAR) ? "boss" : "heavy";
}

// 这一下和刚挡掉的是不是同一下：同一个敌人，或者远处同一个地方射来的
function isSameHit(game, s, foes, x, y) {
  const last = s.last;
  if (!last || game.time > last.until) return false;
  if (foes.some(e => last.foes.includes(e))) return true;
  return !foes.length && Math.hypot(x - game.player.x, y - game.player.y) > FAR_SOURCE && Math.hypot(x - last.x, y - last.y) < FAR_SOURCE / 2;
}

// 有人打过来。返回还剩多少伤害要吃；0 就是全挡下了。脚下冒出来的（没有方向）和背后的挡不住
export function blockHit(game, spec, dmg, fromX, fromY) {
  const p = game.player, s = p.guard, dx = fromX - p.x, dy = fromY - p.y;
  if (!s?.up || Math.hypot(dx, dy) < 1 || !inFront(p, fromX, fromY, spec.arc)) return dmg;
  const foes = game.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - fromX, e.y - fromY) <= e.r + 12); // 挡住的是谁
  if (!spec.passes && isSameHit(game, s, foes, fromX, fromY)) return 0;
  const angle = Math.atan2(dy, dx), before = s.value, kind = weigh(game, dmg, fromX, fromY), light = kind === "light";
  s.value = Math.max(0, before - spec.cost[kind]);
  const cut = before >= spec.full ? 1 : before >= spec.half ? spec.halfCut : spec.weakCut;
  const push = (light ? 130 : 300) * (spec.push ?? 1);
  p.vx -= Math.cos(angle) * push; p.vy -= Math.sin(angle) * push;
  game.hitstop = Math.max(game.hitstop, light ? 0.03 : 0.055);
  game.audio.playGuard(1 - before / FULL);
  game.vfx.spawnSparks(p.x + Math.cos(angle) * 26, p.y + Math.sin(angle) * 26 - 8, light ? 10 : 20, cut === 1 ? spec.color : TIRED, angle, 1.2, 150, 420);
  game.vfx.addShake(light ? 3 : 8, Math.cos(angle), Math.sin(angle));
  game.events.emit("guard", { player: p, kind, cut, value: s.value });
  if (spec.passes) landed(game, foes); // 太刀：挡住也算右键打中了人
  else if (cut === 1) s.last = { foes, x: fromX, y: fromY, until: game.time + SAME_HIT };
  if (s.value <= 0) breakGuard(game, spec);
  if (spec.passes && cut === 1) p.invuln = Math.max(p.invuln, SAME_HIT); // 太刀：同一下不会连着算两次
  return Math.round(dmg * (1 - cut));
}

// 精准挡住：不花防御值，还回来一些，马上能接反击
export function guardPrecise(game, spec) {
  const p = game.player, s = guardOf(p, spec.owner);
  s.value = Math.min(FULL, s.value + spec.precise);
  s.broken = 0;
  p.riposte = Math.max(p.riposte, spec.counter);
}

// 血条旁边显示的状态：满着又没在用就不显示
export function guardStatus({ player: { guard: s } }, spec, icon, label) {
  if (!s || ownerOf(s) !== spec.owner || (s.value >= FULL && !s.up && s.flash <= 0)) return null;
  const low = s.value < spec.half, frac = s.value / FULL;
  return { icon, label: s.broken > 0 ? "被打崩" : label, frac, low, bright: s.flash > 0 };
}
