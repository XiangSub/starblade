// Only direct weapon hits, counters and slams affect guard. Secondary damage
// (e.g. lightning or a finisher itself) must not recursively open windows.
const GOLD = "#ffcf68";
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
  e.breakDuration = timeLeft(e);
  if (!parried) {
    game.audio.playShieldBreak();
    game.vfx.addRing(e.x, e.y, e.r + 42, GOLD, 4, 0.22);
    game.vfx.addText(e.x, e.y - e.r - 30, "破防", GOLD, 19, -56, 0.55);
  }
}

function target(game) {
  const p = game.player;
  let nearest = null, distance = 128;
  for (const e of game.enemies) {
    if (!broken(e) || e.finisherUsed || e.hp <= 0) continue;
    const dx = e.x - p.x, dy = e.y - p.y;
    const gap = Math.hypot(dx, dy) - e.r;
    if (gap > distance) continue;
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
  const e = target(game);
  if (!e) return false;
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

export function drawGuard(game, ctx) {
  const focus = target(game);
  ctx.save();
  ctx.font = "bold 14px system-ui";
  ctx.textAlign = "center";
  for (const e of game.enemies) {
    if (!e.elite && !e.isBoss) continue;
    const open = broken(e);
    const width = e.isBoss ? 80 : 48;
    const x = e.x - width / 2, y = e.y + e.r + 15;
    const fraction = open ? Math.min(1, timeLeft(e) / e.breakDuration)
      : (e.guard ?? guardLimit(e)) / guardLimit(e);
    ctx.fillStyle = "#070b19";
    ctx.fillRect(x - 2, y - 2, width + 4, 8);
    ctx.fillStyle = open ? GOLD : "#9beaff";
    ctx.fillRect(x, y, width * fraction, 4);
    if (!open || e.finisherUsed) continue;
    const active = e === focus;
    ctx.fillStyle = active ? GOLD : "#09101f";
    ctx.fillRect(e.x - 36, y + 7, 72, 22);
    ctx.fillStyle = active ? "#09101f" : GOLD;
    ctx.fillText(active ? "X  终结" : "靠近终结", e.x, y + 23);
  }
  ctx.restore();
}
