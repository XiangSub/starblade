// 装填期间绕柱背身，装填结束后侧移到真实弹道露出。移动仍交给游戏的逐步碰撞。
const RELOAD = 1.45, AIM = 0.48, JUMP = 0.36;
function enter(e, state, time) {
  e.state = state;
  e.stateTimer = time;
}

function blocked(e, target, pillars) {
  const dx = target.x - e.x, dy = target.y - e.y;
  return pillars.find(p => {
    const t = Math.max(0, Math.min(1, ((p.x - e.x) * dx + (p.y - e.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(e.x + t * dx - p.x, e.y + t * dy - p.y) < p.r + 9;
  });
}

function clear(g, e, x, y) {
  const pad = e.r + 15;
  return x >= pad && y >= pad && x <= g.arenaW - pad && y <= g.arenaH - pad &&
    !g.world?.solid(x, y) && !g.pillars.some(p => Math.hypot(p.x - x, p.y - y) < p.r + e.r + 3);
}

function cover(e, target, g) {
  let best = null, nearest = 235;
  for (const p of g.pillars) {
    const a = Math.atan2(p.y - target.y, p.x - target.x);
    const r = p.r + e.r + 14;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (d >= nearest || Math.hypot(p.x - target.x, p.y - target.y) < 110) continue;
    if (clear(g, e, p.x + r * Math.cos(a), p.y + r * Math.sin(a))) {
      nearest = d;
      best = p;
    }
  }
  return best;
}

function around(e, p, target, peek, slow) {
  const a = Math.atan2(p.y - target.y, p.x - target.x);
  const here = Math.atan2(e.y - p.y, e.x - p.x);
  const delta = a + (peek ? 1.42 * e.flank : 0) - here;
  const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
  // Short chords stay outside the expanded pillar even when starting on its near side.
  const next = here + Math.max(-0.48, Math.min(0.48, turn));
  const r = p.r + e.r + 14;
  const dx = p.x + r * Math.cos(next) - e.x, dy = p.y + r * Math.sin(next) - e.y;
  const k = Math.min(11, Math.min(254, e.speed * 2.35) / (Math.hypot(dx, dy) || 1)) * slow;
  e.vx = dx * k; e.vy = dy * k;
}

function jump(e, g, a) {
  // Prefer a straight backstep, then diagonal and lateral escapes near a wall.
  let best = 0, angle = a;
  for (const offset of [0, 0.65, -0.65, 1.34, -1.34]) {
    const dir = a + Math.PI + offset;
    for (let d = 10; d <= 100; d += 10) {
      if (!clear(g, e, e.x + Math.cos(dir) * d, e.y + Math.sin(dir) * d)) break;
      if (d > best) { best = d; angle = dir; }
    }
    if (best === 100) break;
  }
  e.jumpAngle = angle;
  e.jumpSpeed = Math.min(265, best / JUMP);
  e.jumped = true;
  enter(e, "backstep", JUMP);
  g.audio.playWarning();
  g.vfx.spawnSparks(e.x, e.y, 7, e.color, angle + Math.PI, 0.8, 66, 155);
}

export function updateShooter(e, dt, g, target, dist, aim, slow) {
  e.angle = aim;
  e.flank ??= 1;
  if (!e.jumped && dist < 115 && (e.state === "windup" || ((e.state === "idle" || e.state === "reload") && e.stateTimer <= 0))) {
    jump(e, g, aim);
  }
  if (e.state === "backstep") {
    e.vx = Math.cos(e.jumpAngle) * e.jumpSpeed * slow;
    e.vy = Math.sin(e.jumpAngle) * e.jumpSpeed * slow;
    if (e.stateTimer > 0) return;
    enter(e, "idle", 0);
  }
  if (e.state === "windup") {
    e.vx *= Math.exp(-12 * dt); e.vy *= Math.exp(-12 * dt);
    if (e.stateTimer > 0) return;
    if (!blocked(e, target, g.pillars)) {
      g.audio.playEnemyShoot();
      g.spawnBullet(e.x, e.y, aim, 395, 13, "#ff9f1c", 7.5, false);
      e.jumped = false;
      e.flank *= -1;
      e.cover = cover(e, target, g);
      enter(e, "reload", RELOAD);
      return;
    }
    enter(e, "idle", 0);
  }
  if (e.state === "reload") {
    if (e.stateTimer <= 0) {
      e.cover = null;
      enter(e, "idle", 0);
    } else if (e.cover && g.pillars.includes(e.cover)) {
      around(e, e.cover, target, false, slow);
      return;
    }
  }
  if (e.state === "idle" && e.stateTimer <= 0 && dist < 750) {
    const obstacle = blocked(e, target, g.pillars);
    if (obstacle) {
      e.peekTime = (e.peekTime || 0) + dt;
      if (e.peekTime > 1.6) { e.flank *= -1; e.peekTime = 0; }
      around(e, obstacle, target, true, slow);
      return;
    }
    e.peekTime = 0;
    enter(e, "windup", AIM);
    e.windupAngle = aim;
    g.audio.playWarning();
    return;
  }
  const move = dist < 280 ? -1 : dist > 400 ? 1 : 0;
  const strafe = Math.sin(g.time * 1.4 + e.x * 0.01) * 0.55;
  const speed = e.speed * slow, k = Math.min(1, 6 * dt);
  e.vx += ((Math.cos(aim) * move - Math.sin(aim) * strafe) * speed - e.vx) * k;
  e.vy += ((Math.sin(aim) * move + Math.cos(aim) * strafe) * speed - e.vy) * k;
}
