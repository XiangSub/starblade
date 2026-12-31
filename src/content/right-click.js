// 各把兵器的右键都要用到的几件小事
import { hitGuard } from "../finisher.js";

export const isPressed = game => game.rmbDown || game.keys.has("KeyE");
export const isStriking = e => e.state === "windup" || e.state === "lunge" || e.state === "arming";

export const inCircle = (x, y, radius) => b => Math.hypot(b.x - x, b.y - y) <= radius;
// 离这条线段不到 wide 那么远
export const alongLine = (from, to, wide) => b => {
  const dx = to.x - from.x, dy = to.y - from.y, k = Math.max(0, Math.min(1, ((b.x - from.x) * dx + (b.y - from.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(b.x - from.x - dx * k, b.y - from.y - dy * k) <= wide;
};

// 把碰到的敌弹打掉，返回打掉了哪些。金色的重弹也打得掉，算看破
export function clearBullets(game, touches) {
  const cleared = [];
  if (!game.bullets?.length) return cleared;
  for (let i = game.bullets.length - 1; i >= 0; i--) {
    const b = game.bullets[i];
    if (b.friendly || !touches(b)) continue;
    game.vfx.spawnSparks(b.x, b.y, 6, "#ffd166");
    cleared.push({ x: b.x, y: b.y, gold: !!b.gold, color: b.color });
    game._removeBullet(i);
  }
  return cleared;
}

// 现在能不能出招。wait：先留着这次按键；off：教学里别的步骤，按了没用；dummy：正对着练习木人
export function pressing(game) {
  const p = game.player, lesson = game.world?.lesson, dummy = lesson?.punchingDummy || null;
  return { wait: !!(p.frozen || p.dashTimer > 0 || p.glide || p.guard?.broken > 0), off: !!(lesson?.active && !dummy), dummy };
}

// 「弹反窗口」类的加成：太刀是窗口变宽，别的兵器是右键恢复变快。0.25 秒是原来的窗口
export const rightSpeed = p => p.parryWindowMult + p.parryWindowBonus / 0.25;

// 右键打中了人就报一声，三个角色各自接招（src/game/spirit.js）
export function landed(game, foes) { if (foes.length) game.events?.emit("right", { foes }); }

// 冷却按游戏时间记，换了兵器也照样走
export const freshCooldown = () => ({ readyAt: -Infinity, total: 1, told: true, flash: 0 });
export const cooldownLeft = (game, s) => Math.max(0, s.readyAt - game.time);
export function startCooldown(game, s, seconds) {
  const total = seconds / rightSpeed(game.player);
  Object.assign(s, { readyAt: game.time + total, total, told: false });
}
export function stepCooldown(game, s, dt) {
  s.flash = Math.max(0, s.flash - dt);
  if (!s.told && cooldownLeft(game, s) <= 0) { s.told = true; s.flash = 0.35; game.audio.playGuardReady(); }
}
export function cooldownStatus(game, s, icon, label) {
  const left = cooldownLeft(game, s);
  return left > 0 || s.flash > 0 ? { icon, label, frac: 1 - left / s.total, bright: s.flash > 0 } : null;
}

// o 在不在 p 身前这片扇形里。贴在身上的不看方向
export function isFacing(p, o, reach, arc) {
  const dx = o.x - p.x, dy = o.y - p.y, away = Math.hypot(dx, dy) - o.r, off = Math.atan2(dy, dx) - p.aimAngle;
  return away <= reach && (away < 24 || Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= arc);
}

// 身前一片：正在出手的敌人和金色重弹算看破，其余的震开
export function strikeFront(game, { reach, arc, damage, push, stun }) {
  const p = game.player, aim = p.aimAngle;
  const swept = clearBullets(game, inCircle(p.x + Math.cos(aim) * reach * 0.48, p.y + Math.sin(aim) * reach * 0.48, reach));
  const reached = game.enemies.filter(e => e.hp > 0 && isFacing(p, e, reach, arc)), caught = reached.filter(isStriking);
  for (const e of reached) {
    if (caught.includes(e)) continue;
    const a = Math.atan2(e.y - p.y, e.x - p.x);
    if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, stun);
    game.damageEnemy(e, Math.round(damage * p.dmgMult), false, Math.cos(a) * push, Math.sin(a) * push);
    hitGuard(game, e, "heavy");
  }
  if (caught.length || swept.some(b => b.gold)) game.counterFoes(caught, "看破", swept);
  landed(game, reached);
}
