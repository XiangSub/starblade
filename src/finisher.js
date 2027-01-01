// Only direct weapon hits, counters and slams affect guard. Secondary damage
// (e.g. lightning or a finisher itself) must not recursively open windows.
import { isOpen } from "./content/dagger-step.js";
import { glideTo } from "./content/glide.js";
import { wearing } from "./content/uniques.js";
import { actionLabel } from "./settings.js";

const GOLD = "#ffcf68", INK = "#070b19";
const guardLimit = e => e.isTwinBoss ? 12 : e.isBoss ? 20 : 4;
const timeLeft = e => e.isBoss ? e.staggerTimer : e.stunTimer;
const broken = e => e.breakDuration > 0 && timeLeft(e) > 0;

export function hitGuard(game, e, kind) {
  if ((!e.elite && !e.isBoss) || e.hp <= 0 || broken(e) || game.finale?.active) return;
  const parried = kind === "parry";
  const loss = parried ? guardLimit(e) : kind === "light" ? 1 : 3;
  e.guard = (e.guard ?? guardLimit(e)) - loss;
  if (e.guard > 0) return;

  e.guard = guardLimit(e);
  e.finisherUsed = false;
  e.state = "idle";
  e.stateTimer = 0.45;
  if (e.isBoss) {
    // Preserve the longer 2.5x vulnerability earned by a successful parry.
    e.staggerTimer = Math.max(e.staggerTimer, 1.2);
  } else {
    e.stunTimer = Math.max(e.stunTimer, 1.35);
  }
  if (wearing(game, "relic_ink")) {
    if (e.isBoss) e.staggerTimer *= 0.7;
    else e.stunTimer *= 0.7;
  }
  e.breakDuration = timeLeft(e);
  if (!parried) {
    game.audio.playShieldBreak();
    game.vfx.addRing(e.x, e.y, e.r + 42, GOLD, 4, 0.22);
    game.vfx.addText(e.x, e.y - e.r - 30, "破防", GOLD, 19, -56, 0.55);
  }
}

const NEAR = 128, FAR = 256;
// 跟双刀影步共用整段路径检查，包括没打开的铁门、墙缝和断桥。
function landing(p, e) {
  const d = Math.hypot(e.x - p.x, e.y - p.y) || 1, k = 1 - (e.r + 38) / d;
  return { x: p.x + (e.x - p.x) * k, y: p.y + (e.y - p.y) * k };
}
function clearWay(game, e) {
  const p = game.player;
  return game.world.map.sight(p.x, p.y, e.x, e.y) && isOpen(game, e.x, e.y);
}
function target(game) {
  const p = game.player, ink = wearing(game, "relic_ink");
  let nearest = null, distance = ink ? FAR : NEAR;
  for (const e of game.enemies) {
    if (!broken(e) || e.finisherUsed || e.hp <= 0) continue;
    const dx = e.x - p.x, dy = e.y - p.y;
    const gap = Math.hypot(dx, dy) - e.r;
    if (gap > distance || (ink && !clearWay(game, e))) continue;
    // Never cut through cover.
    const len2 = dx * dx + dy * dy || 1;
    if (game.pillars.some(c => {
      const t = Math.max(0, Math.min(1, ((c.x - p.x) * dx + (c.y - p.y) * dy) / len2));
      return Math.hypot(p.x + dx * t - c.x, p.y + dy * t - c.y) < c.r;
    })) continue;
    distance = gap;
    nearest = e;
  }
  return nearest;
}

export function tryFinisher(game) {
  const p = game.player;
  if (p.glide?.kind === "ink") return false;
  const e = target(game);
  if (!e) return false;
  if (Math.hypot(e.x - p.x, e.y - p.y) - e.r > NEAR) {
    if (p.glide || p.frozen || p.dashTimer > 0 || p.anchorState?.plant || p.bowState?.slide) return false;
    glideTo(p, landing(p, e), 0.14, "ink");
    p.glide.foe = e;
    game.buffers.finisher = 0;
    game.vfx.addBeam(p.x, p.y, p.glide.to.x, p.glide.to.y, "#91bfea", 4, 0.15);
    return false; // 到达时才计次数、给无敌帧和结算
  }
  return execute(game, e);
}

export function inkTargetValid(game, e) {
  return e.hp > 0 && !e.finisherUsed && broken(e) && game.enemies.includes(e) &&
    wearing(game, "relic_ink") && clearWay(game, e);
}

export function landFinisher(game, e) {
  const p = game.player;
  if (!inkTargetValid(game, e) || Math.hypot(e.x - p.x, e.y - p.y) - e.r > NEAR) return false;
  return execute(game, e);
}

function execute(game, e) {
  e.finisherUsed = true;
  const { player: p, vfx } = game;
  const angle = Math.atan2(e.y - p.y, e.x - p.x);
  const dx = Math.cos(angle), dy = Math.sin(angle);
  p.invuln = Math.max(p.invuln, 0.24);
  game.hitstop = Math.max(game.hitstop, 0.094);
  game.audio.playExecute();
  vfx.addShake(13, dx, dy);
  vfx.addFlash(GOLD, 0.19, 0.14);
  vfx.addBeam(p.x, p.y, e.x + dx * (e.r + 58), e.y + dy * (e.r + 58), GOLD, 12, 0.17);
  vfx.addSlash({ x: e.x, y: e.y, angle, arc: 3.5, radius: e.r + 40,
    dir: -1, color: GOLD, width: 22, life: 0.21 });
  vfx.spawnSparks(e.x, e.y, 26, GOLD, angle, 1.2, 240, 620);
  vfx.addText(e.x, e.y - e.r - 35, "终结斩", GOLD, 23, -58, 0.72);
  game.events?.emit?.("finisher:execute", { player: p, enemy: e, weapon: game.weapon, angle });
  // The normal damage pipeline applies stagger's multiplier and awards kills.
  game.damageEnemy(e, e.isBoss ? e.maxHp * 0.024 : e.hp, false, 0, 0);
  return true;
}

// 破防以后脚下的牌子：够得着就亮金，写着按哪个键；够不着是暗的，叫人靠近
const SIGN = { half: 11, pad: 10, cap: 16, slant: -0.14, font: '800 14px "PingFang SC","Microsoft YaHei",sans-serif' };
function drawSign(ctx, x, y, inReach) {
  const key = inReach ? actionLabel("finisher") : "", text = inReach ? "终结" : "靠近终结";
  ctx.save();
  ctx.translate(x, y);
  ctx.font = SIGN.font; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const cap = key ? Math.max(SIGN.cap + 4, ctx.measureText(key).width + 10) : 0, width = cap + ctx.measureText(text).width + SIGN.pad * 2;
  ctx.save();
  ctx.transform(1, 0, SIGN.slant, 1, 0, 0);
  ctx.fillStyle = inReach ? GOLD : INK; ctx.fillRect(-width / 2, -SIGN.half, width, SIGN.half * 2);
  ctx.fillStyle = inReach ? INK : GOLD; ctx.fillRect(-width / 2 + (cap ? 3 : 0), -(cap ? SIGN.cap / 2 : SIGN.half), cap || 3, cap ? SIGN.cap : SIGN.half * 2);
  ctx.restore();
  if (cap) { ctx.fillStyle = GOLD; ctx.fillText(key, (cap - width) / 2 + 3, 1); }
  ctx.fillStyle = inReach ? INK : GOLD; ctx.fillText(text, cap / 2, 1);
  ctx.restore();
}

export function drawGuard(game, ctx) {
  const focus = target(game);
  for (const e of game.enemies) {
    if (!e.elite && !e.isBoss) continue;
    const open = broken(e);
    const width = e.isBoss ? 80 : 48;
    const x = e.x - width / 2, y = e.y + e.r + 15;
    const fraction = open ? Math.min(1, timeLeft(e) / e.breakDuration)
      : (e.guard ?? guardLimit(e)) / guardLimit(e);
    ctx.fillStyle = INK;
    ctx.fillRect(x - 2, y - 2, width + 4, 8);
    ctx.fillStyle = open ? GOLD : "#9beaff";
    ctx.fillRect(x, y, width * fraction, 4);
    if (open && !e.finisherUsed) drawSign(ctx, e.x, y + 20, e === focus);
  }
}
