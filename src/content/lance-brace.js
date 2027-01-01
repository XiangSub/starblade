// 星矛的右键：架枪迎击。按住把枪端平，冲上来的敌人自己撞上枪尖；谁正好在枪尖前出手，就是看破。最多架三秒，收枪以后要两秒才能再架。
// 看破一次就收枪，接着的左键直接是最重的一刺。矛掷出去的时候，右键是叫它回来
import { hitGuard } from "../finisher.js";
import { reachMult } from "./reach.js";
import { pressing, freshCooldown, cooldownLeft, startCooldown, stepCooldown, cooldownStatus, isFacing, isPressed, isStriking, clearBullets, alongLine, landed } from "./right-click.js";

export const BRACE = Object.freeze({
  hold: 3, cooldown: 2,
  reach: 132, arc: 0.45, tip: 18, // 枪尖够到多远、多宽；碰到枪身的子弹挑掉
  damage: 44, push: 460, stun: 0.45, every: 0.6, rush: 40, // 撞上来的才算，站着不动的不会被戳
  walk: 0.45, follow: 0.9,
});
const BLUE = "#38bdf8", GOLD = "#f5c451";

const fresh = () => ({ ...freshCooldown(), up: false, t: 0, poked: new Map() });
const stateOf = p => (p.brace ||= fresh());

export function pressBrace(game, spear) {
  const p = game.player, s = stateOf(p), { wait, off, dummy } = pressing(game);
  if (wait) return false;
  if (off) return true;
  if (dummy) { thrust(game, dummy); game.world.lesson.countered(); return true; }
  if (spear.state !== "held") { recall(game, spear); return true; }
  if (s.up) return true;
  if (cooldownLeft(game, s) > 0) { game.audio.playParryWhiff(); return true; }
  Object.assign(s, { up: true, t: 0, poked: new Map() });
  game.vfx.addRing(p.x + Math.cos(p.aimAngle) * 70, p.y + Math.sin(p.aimAngle) * 70, 34, BLUE, 4, 0.2);
  game.audio.playGuardReady();
  meet(game, s); // 点一下也算架过，正好赶上出手就看破
  return true;
}

function recall(game, spear) {
  if (spear.state === "returning") return;
  spear.state = "returning"; spear.hitSet = new Set();
  game.audio.playDash(true);
}

export function updateBrace(game, dt) {
  const p = game.player, s = p.brace;
  if (!s) return;
  stepCooldown(game, s, dt);
  if (!s.up) return;
  s.t += dt;
  if (!isPressed(game) || s.t >= BRACE.hold || p.dashTimer > 0 || p.frozen || game.world?.down > 0) { lower(game, s); return; }
  p.slashCd = Math.max(p.slashCd, 0.1);
  meet(game, s);
}

export function stowBrace(game) { const s = game.player.brace; if (s?.up) lower(game, s); }

function lower(game, s) {
  s.up = false;
  startCooldown(game, s, BRACE.cooldown);
}

function meet(game, s) {
  const p = game.player, a = p.aimAngle, reach = BRACE.reach * reachMult(p), tip = { x: p.x + Math.cos(a) * reach, y: p.y + Math.sin(a) * reach };
  const swept = clearBullets(game, alongLine(p, tip, BRACE.tip));
  const foes = game.enemies.filter(e => e.hp > 0 && isFacing(p, e, reach, BRACE.arc)), caught = foes.filter(isStriking);
  if (caught.length || swept.some(b => b.gold)) {
    if (caught.length) thrust(game, caught[0]);
    game.counterFoes(caught, "看破", swept);
    lower(game, s);
    p.comboStep = 2; p.comboReset = BRACE.follow; p.slashCd = 0;
    landed(game, caught);
    return;
  }
  for (const e of foes) {
    const closing = (p.x - e.x) * e.vx + (p.y - e.y) * e.vy > BRACE.rush * Math.hypot(p.x - e.x, p.y - e.y);
    if (!closing || game.time - (s.poked.get(e) ?? -Infinity) < BRACE.every) continue;
    s.poked.set(e, game.time);
    if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, BRACE.stun);
    thrust(game, e);
    game.damageEnemy(e, Math.round(BRACE.damage * p.dmgMult), false, Math.cos(a) * BRACE.push, Math.sin(a) * BRACE.push, false, false, { slash: true, angle: a });
    hitGuard(game, e, "heavy");
    landed(game, [e]);
  }
}

function thrust(game, e) {
  const p = game.player, a = Math.atan2(e.y - p.y, e.x - p.x);
  game.vfx.addBeam(p.x + Math.cos(a) * 24, p.y + Math.sin(a) * 24, e.x, e.y, BLUE, 16, 0.14);
  game.vfx.spawnSparks(e.x, e.y, 14, GOLD, a, 0.8, 160, 420);
  game.vfx.addShake(5, Math.cos(a), Math.sin(a));
  game.audio.playWallSlam();
}

export function braceStatus(game) {
  const s = game.player.brace;
  if (!s) return null;
  return s.up ? { icon: "wave", label: "架枪", frac: 1 - s.t / BRACE.hold, low: s.t > BRACE.hold * 0.7 } : cooldownStatus(game, s, "wave", "架枪");
}
