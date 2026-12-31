// 链锯的右键：引擎过载。按下轰一声油门，把眼前的人震开；按住不放锯得更狠，同时费油、积热，四秒烧到头就熄火两秒，只能拿锯身敲。
// 提前松手慢慢散热。轰到正在出手的敌人算看破。没油的时候是拉绳打火：照样轰得出去，看破了一样补油
import { isPressed, strikeFront, rightSpeed } from "./right-click.js";

export const REV = Object.freeze({
  full: 4, kick: 0.25, // 从凉的按到烧满要几秒；每轰一下先热这么多，连着点也会熄火
  cool: 0.4, rest: 0.25, stall: 2, gap: 0.45,
  fuelKick: 4, fuel: 12, // 轰一下、按住每秒，多烧多少油
  boost: 1.35, // 按住的时候锯得多疼
  roar: Object.freeze({ reach: 104, arc: 1.15, damage: 26, push: 460, stun: 0.4 }),
});
const RATE = (1 - REV.kick) / REV.full, HOT = "#ff9f1c", RED = "#ff3b5c", ASH = "#94a3b8";

const fresh = () => ({ on: false, heat: 0, rest: 0, gap: 0, stall: 0, flash: 0 });
export const isStalled = p => p.sawRev?.stall > 0;
export const revBoost = p => (p.sawRev?.on ? REV.boost : 1);

// 返回 true 表示这次按键用掉了
export function pressRev(game, st) {
  const p = game.player, s = (p.sawRev ||= fresh()), lesson = game.world?.lesson, dummy = lesson?.punchingDummy;
  if (p.frozen || p.dashTimer > 0 || p.guard?.broken > 0) return false;
  if (lesson?.active && !dummy) return true;
  if (dummy) { roarArt(game); lesson.countered(); return true; }
  if (s.stall > 0 || st.boomerang) { game.audio.playParryWhiff(); return true; }
  if (s.gap > 0) return false; // 留着这次按键
  s.on = !st.outOfFuel; s.gap = REV.gap; s.rest = REV.rest;
  if (!st.outOfFuel) st.fuel = Math.max(1, st.fuel - REV.fuelKick);
  roarArt(game);
  strikeFront(game, REV.roar);
  heat(game, s, st, REV.kick);
  return true;
}

export function updateRev(game, dt, st) {
  const p = game.player, s = p.sawRev;
  if (!s) return;
  s.gap = Math.max(0, s.gap - dt); s.flash = Math.max(0, s.flash - dt);
  if (s.stall > 0) {
    if ((s.stall = Math.max(0, s.stall - dt)) <= 0) { s.heat = 0; s.flash = 0.35; game.audio.playGuardReady(); }
    return;
  }
  s.on = s.on && isPressed(game) && !st.outOfFuel && !st.boomerang && !p.frozen;
  if (s.on) {
    s.rest = REV.rest;
    if (!p.ult?.free) st.fuel = Math.max(0, st.fuel - REV.fuel * dt);
    heat(game, s, st, RATE * dt / rightSpeed(p));
  } else if ((s.rest -= dt) <= 0) s.heat = Math.max(0, s.heat - REV.cool * dt);
}

// 收在背后的时候一样在散热、在等重新点火
export function coolRev(s, seconds) {
  if (!s) return;
  if (s.stall > 0) { const over = seconds - s.stall; s.stall = Math.max(0, -over); if (over >= 0) s.heat = 0; return; }
  s.heat = Math.max(0, s.heat - REV.cool * seconds);
}
export function roar(game) { roarArt(game); strikeFront(game, REV.roar); }

function heat(game, s, st, more) {
  if (game.player.ult?.free) return; // 暴走的时候不积热
  s.heat += more;
  if (s.heat < 1) return;
  const p = game.player;
  Object.assign(s, { heat: 1, on: false, stall: REV.stall });
  Object.assign(st, { sawing: false, biting: false, grindTime: 0 });
  game.vfx.spawnSparks(p.x, p.y, 18, ASH, -Math.PI / 2, 1.8, 50, 170);
  game.vfx.addText(p.x, p.y - 52, "过热熄火", RED, 19, -40, 0.9);
  game.audio.playWallSlam();
}

function roarArt(game) {
  const p = game.player, a = p.aimAngle, { reach } = REV.roar, x = p.x + Math.cos(a) * 46, y = p.y + Math.sin(a) * 46;
  game.vfx.addSlash({ x: p.x, y: p.y, angle: a, arc: REV.roar.arc * 2, radius: reach, dir: 1, color: HOT, core: "#fff3c4", width: 26, life: 0.2 });
  game.vfx.spawnSparks(x, y, 22, HOT, a, 1.1, 180, 520);
  game.vfx.addShake(8, Math.cos(a), Math.sin(a));
  game.audio.playRev();
}

// 导板越热越红，按住的时候往外喷火星
export function drawRev(ctx, p, length, time) {
  const s = p.sawRev;
  if (!s || s.heat < 0.05 || s.stall > 0) return;
  ctx.save();
  ctx.translate(p.x, p.y); ctx.rotate(p.aimAngle);
  ctx.globalAlpha *= 0.25 + s.heat * 0.5; ctx.fillStyle = s.heat > 0.75 ? RED : HOT;
  const wide = 7 + s.heat * 9, lick = s.on ? Math.sin(time * 48) * 6 : 0;
  ctx.beginPath(); ctx.moveTo(30, -wide * 0.6); ctx.quadraticCurveTo(length * 0.7, -wide - lick, length + 10 + s.heat * 16 + lick, 0); ctx.quadraticCurveTo(length * 0.7, wide - lick, 30, wide * 0.6); ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function revStatus({ player: { sawRev: s } }) {
  if (!s) return null;
  if (s.stall > 0) return { icon: "chainsaw", label: "熄火", frac: 1 - s.stall / REV.stall, low: true };
  return s.heat > 0 || s.flash > 0 ? { icon: "chainsaw", label: "引擎", frac: s.heat, low: s.heat > 0.75, bright: s.on || s.flash > 0 } : null;
}
