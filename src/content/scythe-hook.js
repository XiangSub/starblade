// 重镰的右键：勾魂牵引。横着抡出去，把身前一大片人勾到面前，紧接着的左键直接是一整圈旋风。冷却五秒，每打倒一个人快一秒。
// 勾到正在出手的敌人算看破。首领和精英太沉勾不动，只挨这一下
import { ink } from "../combat-art.js";
import { hitGuard } from "../finisher.js";
import { visibleToHook } from "./anchor-hook.js";
import { isOpen } from "./dagger-step.js";
import { glideTo } from "./glide.js";
import { pressing, freshCooldown, cooldownLeft, startCooldown, stepCooldown, cooldownStatus, isFacing, isStriking, clearBullets, landed } from "./right-click.js";

export const HOOK = Object.freeze({
  cooldown: 5, kill: 1,
  reach: 210, arc: 0.8, sweep: 120, // 勾多远、多宽；这么近的子弹顺手扫掉
  damage: 30, stun: 0.5, pull: 0.2, gap: 26, fan: 0.5, // 勾过来在面前排成一排，隔开一点
  follow: 1,
});
const CRIMSON = "#ff3b6b", GOLD = "#f5c451", SHOW = 0.26;

const fresh = () => ({ ...freshCooldown(), souls: [], t: 0 });
const stateOf = p => (p.soulHook ||= fresh());

export function pressHook(game) {
  const p = game.player, s = stateOf(p), { wait, off, dummy } = pressing(game);
  if (wait) return false;
  if (off) return true;
  if (dummy) { swing(game, s, [dummy]); game.world.lesson.countered(); return true; }
  if (cooldownLeft(game, s) > 0) { game.audio.playParryWhiff(); return true; }
  startCooldown(game, s, HOOK.cooldown);
  const swept = clearBullets(game, b => isFacing(p, b, HOOK.sweep, HOOK.arc));
  const foes = game.enemies.filter(e => e.hp > 0 && isFacing(p, e, HOOK.reach, HOOK.arc) && visibleToHook(game, e, e.x - p.x, e.y - p.y, Math.hypot(e.x - p.x, e.y - p.y) || 1));
  const caught = foes.filter(isStriking);
  swing(game, s, foes);
  if (caught.length || swept.some(b => b.gold)) game.counterFoes(caught, "看破", swept);
  for (const e of foes) {
    if (caught.includes(e)) continue;
    game.damageEnemy(e, Math.round(HOOK.damage * p.dmgMult), false, 0, 0, false, false, { slash: true, angle: p.aimAngle });
    hitGuard(game, e, "heavy");
  }
  drag(game, foes.filter(e => e.hp > 0 && !e.isBoss && !e.elite && !e.knockImmune));
  if (foes.length) { p.comboStep = 2; p.comboReset = HOOK.follow; }
  landed(game, foes);
  return true;
}

// 按原来的左右顺序排在面前，不会叠成一团
function drag(game, light) {
  const p = game.player, side = e => { const d = Math.atan2(e.y - p.y, e.x - p.x) - p.aimAngle; return Math.atan2(Math.sin(d), Math.cos(d)); };
  light.sort((a, b) => side(a) - side(b)).forEach((e, i) => {
    const a = p.aimAngle + (i - (light.length - 1) / 2) * Math.min(HOOK.fan, 1.6 / light.length), far = e.r + p.r + HOOK.gap, to = { x: p.x + Math.cos(a) * far, y: p.y + Math.sin(a) * far };
    e.stunTimer = Math.max(e.stunTimer, HOOK.stun);
    if (Math.hypot(e.x - p.x, e.y - p.y) > far && isOpen(game, to.x, to.y)) glideTo(e, to, HOOK.pull);
  });
}

function swing(game, s, foes) {
  const p = game.player, a = p.aimAngle;
  s.souls = foes; s.t = SHOW;
  p.slashSwingTimer = 0.24; p.slashCd = Math.max(p.slashCd, 0.12);
  game.vfx.addSlash({ x: p.x, y: p.y, angle: a, arc: HOOK.arc * 2.1, radius: foes.length ? HOOK.reach * 0.62 : HOOK.reach * 0.75, dir: -1, color: CRIMSON, core: "#ffffff", width: 34, life: 0.24 });
  for (const e of foes) game.vfx.spawnSparks(e.x, e.y, 8, CRIMSON, a + Math.PI, 0.7, 120, 340);
  game.vfx.addShake(8, -Math.cos(a), -Math.sin(a));
  game.audio.playSlash(2, 0, "scythe", { x: p.x, y: p.y });
  if (foes.length) game.audio.playDash(true);
}

export function updateHook(game, dt) {
  const s = game.player.soulHook;
  if (!s) return;
  stepCooldown(game, s, dt);
  s.t = Math.max(0, s.t - dt);
}

export function rewardKill(game) {
  const s = game.player.soulHook;
  if (s && cooldownLeft(game, s) > 0) s.readyAt -= HOOK.kill;
}

// 从每个人身上抽出来的一缕魂，一头粗一头细，收到镰刀这边
export function drawSouls(ctx, p, bloom) {
  const s = p.soulHook;
  if (!s || s.t <= 0) return;
  const k = s.t / SHOW;
  ctx.save();
  ctx.globalAlpha *= k * (bloom ? 0.5 : 0.95);
  for (const e of s.souls) {
    const far = Math.hypot(e.x - p.x, e.y - p.y) || 1;
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(e.y - p.y, e.x - p.x)); ctx.scale(far / 100, 0.9);
    ink(ctx, "M14 0Q50 -20 100 -9Q88 0 100 9Q50 -6 14 0Z", CRIMSON);
    ink(ctx, "M26 -3Q55 -13 92 -5Q58 -7 26 -3Z", GOLD);
    ctx.restore();
  }
  ctx.restore();
}

export const hookStatus = game => (game.player.soulHook ? cooldownStatus(game, game.player.soulHook, "heavy", "勾魂") : null);
