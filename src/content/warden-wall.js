// A pair keeps its link until cut or separated. Hysteresis avoids flicker at the boundary.
const JOIN = 320, RELEASE = 380, ARM = 0.55, RECOVER = 4;
const COLOR = "#ff9a46", CORE = "#fff2c1";
const active = e => e.type === "warden" && e.hp > 0 && (!e.post || e.alert);

function nearest(a, b, p) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return { x: a.x + t * dx, y: a.y + t * dy };
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function clear(g, a, b) {
  return !g.pillars.some(p => dist(nearest(a, b, p), p) < p.r + 2) &&
    (g.world?.map?.sight?.(a.x, a.y, b.x, b.y) ?? true);
}

export function updateWalls(g, dt) {
  if (g.retroV1 || !g.enemies.some(active)) {
    g.wardenWalls = null;
    return;
  }
  const walls = g.wardenWalls ??= [];
  const free = new Set();
  for (const e of g.enemies) {
    if (!active(e)) continue;
    if (e.wallCooldown > 0) e.wallCooldown = Math.max(0, e.wallCooldown - dt);
    if (!e.wallCooldown) free.add(e);
  }
  for (let i = walls.length - 1; i >= 0; i--) {
    const w = walls[i], { a, b } = w;
    if (!free.has(a) || !free.has(b) || dist(a, b) > RELEASE || !clear(g, a, b)) {
      walls.splice(i, 1);
      continue;
    }
    free.delete(a); free.delete(b);
    w.arm = Math.max(0, w.arm - dt);
    w.flash = Math.max(0, w.flash - dt);
  }
  for (const a of free) {
    free.delete(a);
    let mate, best = JOIN;
    for (const b of free) {
      const d = dist(a, b);
      if (d <= best && clear(g, a, b)) { best = d; mate = b; }
    }
    if (!mate) continue;
    free.delete(mate);
    walls.push({ a, b: mate, arm: ARM, flash: 0 });
    g.audio.playWarning({ x: (a.x + mate.x) / 2, y: (a.y + mate.y) / 2, source: "wardenWall" });
  }
}

// Intersect two finite segments. Wave radius is also tested against the nearest point.
function crossing(a, b, x, y, dx, dy) {
  const u = b.x - a.x, v = b.y - a.y;
  const det = dx * v - dy * u;
  if (Math.abs(det) < 1e-8) return null;
  const t = ((a.x - x) * v - (a.y - y) * u) / det;
  const s = ((a.x - x) * dy - (a.y - y) * dx) / det;
  return t >= 0 && t <= 1 && s >= 0 && s <= 1 ? { x: x + dx * t, y: y + dy * t } : null;
}

export function blocksWave(g, wave, fromX, fromY) {
  if (!wave.friendly || !wave.isWave || g.retroV1 || !g.wardenWalls) return false;
  for (const wall of g.wardenWalls) {
    const { a, b } = wall;
    if (wall.arm > 0 || !active(a) || !active(b)) continue;
    let hit = crossing(a, b, fromX, fromY, wave.x - fromX, wave.y - fromY);
    if (!hit) {
      hit = nearest(a, b, wave);
      if (dist(hit, wave) > wave.r + 3) continue;
    }
    wall.flash = 0.14;
    g.vfx.spawnSparks(hit.x, hit.y, 9, CORE);
    g.vfx.addRing(hit.x, hit.y, 25, COLOR, 2, 0.15);
    return true;
  }
  return false;
}

export function cutWalls(g, aim, radius, arc, lance) {
  const walls = g.wardenWalls, p = g.player;
  if (!walls?.length || g.retroV1) return;
  for (let i = walls.length - 1; i >= 0; i--) {
    const { a, b } = walls[i];
    if (!active(a) || !active(b) || !g.enemies.includes(a) || !g.enemies.includes(b)) continue;
    const candidates = [nearest(a, b, p), a, b];
    for (const angle of [aim, aim - arc / 2, aim + arc / 2]) {
      const hit = crossing(a, b, p.x, p.y, Math.cos(angle) * radius, Math.sin(angle) * radius);
      if (hit) candidates.push(hit);
    }
    const hit = candidates.find(q => g._pointInAttack(q.x, q.y, 3, p.x, p.y, aim, radius, arc, lance) && clear(g, p, q));
    if (!hit) continue;
    walls.splice(i, 1);
    a.wallCooldown = b.wallCooldown = RECOVER;
    g.vfx.addBolt(a.x, a.y, hit.x, hit.y, CORE, 3, 0.14);
    g.vfx.addBolt(b.x, b.y, hit.x, hit.y, CORE, 3, 0.14);
    g.vfx.spawnSparks(hit.x, hit.y, 14, COLOR);
    g.audio.playLightning();
  }
}

export function drawWalls(ctx, g, bloom) {
  if (!g.wardenWalls?.length || g.retroV1) return;
  for (const { a, b, arm, flash } of g.wardenWalls) {
    if (!active(a) || !active(b) || !g.enemies.includes(a) || !g.enemies.includes(b)) continue;
    const length = dist(a, b);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    ctx.globalAlpha = arm > 0 ? 0.65 : 1;
    if (arm > 0) ctx.setLineDash([7, 8]);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(length, 0);
    if (!bloom) { ctx.strokeStyle = "#261226"; ctx.lineWidth = arm > 0 ? 5 : 11; ctx.stroke(); }
    ctx.strokeStyle = flash > 0 ? "#ffffff" : COLOR;
    ctx.lineWidth = bloom ? 10 : arm > 0 ? 2 : 6;
    ctx.stroke();
    if (arm <= 0 && !bloom) {
      ctx.strokeStyle = CORE; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.setLineDash([3, 13]); ctx.lineDashOffset = -g.time * 48;
      ctx.lineWidth = 6; ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.translate(length / 2, 0);
    ctx.fillStyle = "#2e1026"; ctx.strokeStyle = CORE; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(10, 0); ctx.lineTo(0, 11);
    ctx.lineTo(-10, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-5, 7); ctx.lineTo(5, -7); ctx.stroke();
    ctx.restore();
  }
}
