// V0213 熔锻战锤铁砧弹反：弹反成功后将敌人的武器震落在地，玩家可走近或按 [T] 拾取，并按 [T]/短右键奋力投掷砸伤敌群。
import { hitGuard } from "../finisher.js";

export const ANVIL_PARRY_CONFIG = Object.freeze({
  dropLifeSec: 14.0,
  dropPopSec: 0.22,
  maxDrops: 6,
  autoPickupRadius: 48,
  keyPickupRadius: 132,
  disarmSec: 2.8,
  defaultThrowSpeed: 980,
});

export const ENEMY_DROP_WEAPONS = Object.freeze({
  rusher:   { kind: "blade",  name: "锯齿冲刃",   color: "#ff5a78", accent: "#ffd166", dmg: 108, speed: 1020, r: 22, pierce: true,  blastRadius: 0 },
  assassin: { kind: "scythe", name: "暗影双镰",   color: "#c084fc", accent: "#f5d0fe", dmg: 126, speed: 1060, r: 24, pierce: true,  blastRadius: 0 },
  twin_a:   { kind: "scythe", name: "棱镜影刃",   color: "#c084fc", accent: "#ffd166", dmg: 134, speed: 1120, r: 24, pierce: true,  blastRadius: 0 },
  twin_b:   { kind: "rail",   name: "棱镜狙枪",   color: "#38bdf8", accent: "#ffd166", dmg: 142, speed: 1260, r: 22, pierce: true,  blastRadius: 0 },
  sniper:   { kind: "rail",   name: "轨道狙击枪", color: "#38bdf8", accent: "#e0f2fe", dmg: 145, speed: 1280, r: 21, pierce: true,  blastRadius: 0 },
  warden:   { kind: "cannon", name: "重装光束炮", color: "#ff6b35", accent: "#ffd166", dmg: 138, speed: 940,  r: 25, pierce: false, blastRadius: 124 },
  boss:     { kind: "cannon", name: "星渊巨炮",   color: "#f5c451", accent: "#ff6b35", dmg: 160, speed: 980,  r: 26, pierce: false, blastRadius: 140 },
  carrier:  { kind: "cannon", name: "舰载主炮",   color: "#38f2ff", accent: "#ffd166", dmg: 155, speed: 980,  r: 26, pierce: false, blastRadius: 138 },
  shooter:  { kind: "rifle",  name: "脉冲步枪",   color: "#ff9f1c", accent: "#fff1c2", dmg: 112, speed: 1040, r: 21, pierce: false, blastRadius: 92 },
  spread:   { kind: "rifle",  name: "散射炮管",   color: "#ff7a45", accent: "#ffd166", dmg: 118, speed: 980,  r: 22, pierce: false, blastRadius: 105 },
  summoner: { kind: "core",   name: "蜂巢权杖",   color: "#a855f7", accent: "#ffd166", dmg: 122, speed: 960,  r: 22, pierce: false, blastRadius: 116 },
  bomber:   { kind: "core",   name: "震爆星雷核", color: "#f5c451", accent: "#ff3b6b", dmg: 132, speed: 940,  r: 22, pierce: false, blastRadius: 136 },
});

export function ensureAnvilState(st) {
  if (!st.droppedWeapons) st.droppedWeapons = [];
  if (!st.thrownWeapons) st.thrownWeapons = [];
  if (st.heldWeapon === undefined) st.heldWeapon = null;
  if (!st.anvilStats) {
    st.anvilStats = {
      drops: 0,
      pickups: 0,
      throws: 0,
      throwHits: 0,
      lastDrop: null,
      lastPickup: null,
      lastThrow: null,
      seq: 0,
    };
  }
  return st;
}

export function resolveEnemyWeaponSpec(enemyType = "rusher") {
  return ENEMY_DROP_WEAPONS[enemyType] || ENEMY_DROP_WEAPONS.rusher;
}

export function onAnvilParry(game, st, payload = {}) {
  ensureAnvilState(st);
  const p = game.player;
  if (!p) return null;

  // Prefer enemy directly parried in melee; otherwise find nearest living enemy (e.g. shooter/sniper whose bullet was parried!)
  let source = Array.isArray(payload.enemies) && payload.enemies.length > 0 ? payload.enemies[0] : null;
  if (!source && game.enemies?.length) {
    let bestD = 520;
    for (const e of game.enemies) {
      if (!e || e.hp <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bestD) { bestD = d; source = e; }
    }
  }
  const sourceType = source?.type || (payload.bullets?.[0]?.gold ? "sniper" : "shooter");
  const spec = resolveEnemyWeaponSpec(sourceType);

  const sx = source ? source.x : (payload.bullets?.[0]?.x ?? p.x + Math.cos(p.aimAngle) * 76);
  const sy = source ? source.y : (payload.bullets?.[0]?.y ?? p.y + Math.sin(p.aimAngle) * 76);
  const ang = Math.atan2(sy - p.y, sx - p.x);
  const dropDist = source ? Math.max(54, Math.min(118, Math.hypot(sx - p.x, sy - p.y) * 0.62)) : 74;
  const aw = game.arenaW || 1440, ah = game.arenaH || 860;
  const x = Math.max(44, Math.min(aw - 44, p.x + Math.cos(ang) * dropDist));
  const y = Math.max(44, Math.min(ah - 44, p.y + Math.sin(ang) * dropDist));

  if (source && source.hp > 0) {
    source.disarmedTimer = Math.max(source.disarmedTimer || 0, ANVIL_PARRY_CONFIG.disarmSec);
  }

  st.anvilStats.seq++;
  const drop = {
    id: `aw_${st.anvilStats.seq}`,
    sourceType,
    sourceId: source?.id ?? null,
    ...spec,
    x, y,
    startX: sx, startY: sy,
    angle: ang + 0.45,
    life: ANVIL_PARRY_CONFIG.dropLifeSec,
    maxLife: ANVIL_PARRY_CONFIG.dropLifeSec,
    popTimer: ANVIL_PARRY_CONFIG.dropPopSec,
    droppedAt: +(game.time || 0).toFixed(3),
  };

  st.droppedWeapons.push(drop);
  while (st.droppedWeapons.length > ANVIL_PARRY_CONFIG.maxDrops) st.droppedWeapons.shift();

  st.anvilStats.drops++;
  st.anvilStats.lastDrop = { id: drop.id, name: drop.name, kind: drop.kind, sourceType, x: +x.toFixed(1), y: +y.toFixed(1), time: drop.droppedAt };
  game.lastAnvilDrop = st.anvilStats.lastDrop;

  game.vfx?.addRing?.(x, y, 66, "#ffd166", 5, 0.34);
  game.vfx?.spawnSparks?.(x, y, 16, "#ffd166", ang, 1.8, 90, 260);
  // Stagger cleanly above PARRY callout (p.y - 44) and away from bottom pickup pill
  game.vfx?.addText?.(x, y - 82, `铁砧震落 · ${drop.name}!`, "#ffd166", 17, -42, 0.88);
  game.events?.emit?.("hammer:anvilDrop", { player: p, drop, source });
  return drop;
}

export function tryPickupDroppedWeapon(game, st, maxDist = ANVIL_PARRY_CONFIG.keyPickupRadius) {
  ensureAnvilState(st);
  const p = game.player;
  if (!p || st.heldWeapon || !st.droppedWeapons.length) return null;

  let bestIdx = -1;
  let bestD = maxDist;
  for (let i = 0; i < st.droppedWeapons.length; i++) {
    const d = st.droppedWeapons[i];
    if (d.popTimer > 0 && maxDist <= ANVIL_PARRY_CONFIG.autoPickupRadius) continue;
    const dist = Math.hypot(d.x - p.x, d.y - p.y);
    if (dist <= bestD) { bestD = dist; bestIdx = i; }
  }
  if (bestIdx < 0) return null;

  const picked = st.droppedWeapons.splice(bestIdx, 1)[0];
  st.heldWeapon = { ...picked, pickedAt: +(game.time || 0).toFixed(3) };
  st.anvilStats.pickups++;
  st.anvilStats.lastPickup = { id: picked.id, name: picked.name, kind: picked.kind, time: st.heldWeapon.pickedAt };
  game.audio?.playPickup?.(true);
  game.vfx?.addRing?.(p.x, p.y, 58, picked.color, 4, 0.24);
  game.vfx?.addText?.(p.x, p.y - 46, `拾取 ${picked.name} · [T]/右键投掷`, "#ffd166", 16, -40, 0.85);
  game.events?.emit?.("hammer:anvilPickup", { player: p, weapon: st.heldWeapon });
  return st.heldWeapon;
}

export function throwHeldEnemyWeapon(game, st, opts = {}) {
  ensureAnvilState(st);
  const p = game.player;
  if (!p || !st.heldWeapon) return null;

  const held = st.heldWeapon;
  st.heldWeapon = null;
  const aim = opts.aim ?? p.aimAngle ?? 0;
  const speed = held.speed || ANVIL_PARRY_CONFIG.defaultThrowSpeed;
  const dmg = Math.round(held.dmg * (p.dmgMult || 1));
  const proj = {
    id: held.id,
    name: held.name,
    kind: held.kind,
    color: held.color,
    accent: held.accent,
    x: p.x + Math.cos(aim) * 26,
    y: p.y + Math.sin(aim) * 26,
    vx: Math.cos(aim) * speed,
    vy: Math.sin(aim) * speed,
    r: held.r || 22,
    dmg,
    pierce: !!held.pierce,
    blastRadius: held.blastRadius || 0,
    angle: aim,
    spin: aim,
    life: 1.45,
    hitSet: new Set(),
    hits: 0,
  };
  st.thrownWeapons.push(proj);

  st.anvilStats.throws++;
  st.anvilStats.lastThrow = { id: proj.id, name: proj.name, kind: proj.kind, dmg, angle: +aim.toFixed(3), time: +(game.time || 0).toFixed(3) };
  game.lastAnvilThrow = st.anvilStats.lastThrow;
  game.audio?.playSlash?.(2, game.combo || 0, "hammer", { x: p.x, y: p.y });
  game.vfx?.addRing?.(p.x, p.y, 74, proj.color, 5, 0.22);
  game.vfx?.spawnSparks?.(proj.x, proj.y, 14, proj.accent, aim, 0.9, 160, 420);
  // Clear lingering pickup toast above hero so "投掷" never overlaps "拾取"
  if (game.vfx?.texts?.length) {
    for (let ti = game.vfx.texts.length - 1; ti >= 0; ti--) {
      const tx = game.vfx.texts[ti];
      if (tx && typeof tx.text === "string" && tx.text.startsWith("拾取 ")) {
        game.vfx.texts.splice(ti, 1);
        game.vfx.textPool?.release?.(tx);
      }
    }
  }
  game.vfx?.addText?.(p.x, p.y - 54, `投掷 · ${proj.name}!`, proj.accent, 18, -46, 0.72);
  game.events?.emit?.("hammer:anvilThrow", { player: p, projectile: proj });
  return proj;
}

function detonateThrownBlast(game, st, proj, hitEnemy = null) {
  const rad = proj.blastRadius || 105;
  game.audio?.playWallSlam?.({ style: "hammer", x: proj.x, y: proj.y });
  game.vfx?.addRing?.(proj.x, proj.y, rad, proj.color, 7, 0.34);
  game.vfx?.addRing?.(proj.x, proj.y, rad * 0.56, "#ffd166", 4, 0.24);
  game.vfx?.spawnSparks?.(proj.x, proj.y, 24, proj.accent, null, Math.PI * 2, 130, 420);
  game.vfx?.addShake?.(11);

  for (const br of (game.barrels || []).slice().reverse()) {
    if (!br || br.hp <= 0) continue;
    if (Math.hypot(br.x - proj.x, br.y - proj.y) <= rad + br.r) game.hitBarrel(br, 24);
  }
  const cands = game.enemyGrid
    ? game.enemyGrid.queryRadius(proj.x, proj.y, rad + 8, []).slice().reverse()
    : (game.enemies || []).slice().reverse();
  for (const e of cands) {
    if (!e || e.hp <= 0 || e === hitEnemy) continue;
    const dx = e.x - proj.x, dy = e.y - proj.y;
    if (Math.hypot(dx, dy) > rad + (e.r || 18)) continue;
    const a = Math.atan2(dy, dx);
    game.damageEnemy(e, Math.round(proj.dmg * 0.7), false, Math.cos(a) * 420, Math.sin(a) * 420, false, false, { anvilThrow: true });
    hitGuard(game, e, "heavy");
    st.anvilStats.throwHits++;
  }
}

export function updateAnvilWeapons(game, st, dt) {
  ensureAnvilState(st);
  const p = game.player;
  if (!p) return;

  // Tick disarmed status on enemies
  for (let i = 0; i < (game.enemies?.length || 0); i++) {
    const e = game.enemies[i];
    if (e && e.disarmedTimer > 0) e.disarmedTimer = Math.max(0, e.disarmedTimer - dt);
  }

  // Tick ground drops + auto-pickup when walking over them
  for (let i = st.droppedWeapons.length - 1; i >= 0; i--) {
    const d = st.droppedWeapons[i];
    d.life -= dt;
    if (d.popTimer > 0) d.popTimer = Math.max(0, d.popTimer - dt);
    if (d.life <= 0) { st.droppedWeapons.splice(i, 1); continue; }
  }
  if (!st.heldWeapon && st.droppedWeapons.length > 0) {
    tryPickupDroppedWeapon(game, st, ANVIL_PARRY_CONFIG.autoPickupRadius);
  }

  // Advance thrown enemy weapons
  const aw = game.arenaW || 1440, ah = game.arenaH || 860;
  for (let i = st.thrownWeapons.length - 1; i >= 0; i--) {
    const pr = st.thrownWeapons[i];
    pr.life -= dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.spin += dt * 18;

    const hitWall = pr.x < 18 || pr.x > aw - 18 || pr.y < 18 || pr.y > ah - 18 || !!game.world?.solid?.(pr.x, pr.y);
    let hitPillar = false;
    for (const pl of game.pillars || []) {
      if (Math.hypot(pr.x - pl.x, pr.y - pl.y) <= pl.r + pr.r * 0.65) {
        pl.hitFlash = 0.16;
        hitPillar = true;
        break;
      }
    }
    if (pr.life <= 0 || hitWall || hitPillar) {
      if (pr.blastRadius > 0) detonateThrownBlast(game, st, pr, null);
      else game.vfx?.spawnSparks?.(pr.x, pr.y, 12, pr.accent);
      st.thrownWeapons.splice(i, 1);
      continue;
    }

    // Check Volatile Barrels
    let consumed = false;
    for (const br of (game.barrels || []).slice().reverse()) {
      if (!br || br.hp <= 0) continue;
      if (Math.hypot(pr.x - br.x, pr.y - br.y) <= pr.r + br.r) {
        game.hitBarrel(br, 24);
        if (!pr.pierce) {
          if (pr.blastRadius > 0) detonateThrownBlast(game, st, pr, null);
          consumed = true;
          break;
        }
      }
    }
    if (consumed) { st.thrownWeapons.splice(i, 1); continue; }

    // Check Enemies via SpatialGrid
    const targets = game.enemyGrid
      ? game.enemyGrid.queryRadius(pr.x, pr.y, pr.r + 8, []).slice().reverse()
      : (game.enemies || []).slice().reverse();
    for (const e of targets) {
      if (!e || e.hp <= 0 || pr.hitSet.has(e.id)) continue;
      const dx = e.x - pr.x, dy = e.y - pr.y, rad = pr.r + (e.r || 18);
      if (dx * dx + dy * dy > rad * rad) continue;
      pr.hitSet.add(e.id);
      pr.hits++;
      st.anvilStats.throwHits++;
      const a = Math.atan2(pr.vy, pr.vx);
      game.damageEnemy(e, pr.dmg, true, Math.cos(a) * 520, Math.sin(a) * 520, true, false, { anvilThrow: true, angle: a });
      hitGuard(game, e, "heavy");
      if (e.hp > 0 && !e.knockImmune) e.stunTimer = Math.max(e.stunTimer || 0, 0.78);
      game.vfx?.impact?.(e.x, e.y, a, pr.accent, true);
      if (pr.blastRadius > 0) detonateThrownBlast(game, st, pr, e);
      if (!pr.pierce) { consumed = true; break; }
    }
    if (consumed) st.thrownWeapons.splice(i, 1);
  }
}

function drawEnemyWeaponShape(ctx, kind, color, accent, isBloom, scale = 1) {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (kind === "rail" || kind === "rifle") {
    ctx.fillStyle = isBloom ? color : "#1e293b";
    ctx.strokeStyle = color;
    ctx.lineWidth = isBloom ? 4.5 : 2.2;
    ctx.beginPath();
    ctx.roundRect(-18, -5, 36, 10, 3);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = isBloom ? 3 : 1.8;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(18, 0);
    ctx.stroke();
  } else if (kind === "cannon") {
    ctx.fillStyle = isBloom ? color : "#2b1d1a";
    ctx.strokeStyle = color;
    ctx.lineWidth = isBloom ? 5 : 2.4;
    ctx.beginPath();
    ctx.roundRect(-17, -9, 34, 18, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(10, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "scythe") {
    ctx.strokeStyle = isBloom ? color : "#334155";
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(-16, 8); ctx.lineTo(14, -10); ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = isBloom ? 6 : 3.4;
    ctx.beginPath(); ctx.arc(10, -2, 15, -Math.PI * 0.7, Math.PI * 0.45); ctx.stroke();
    if (!isBloom) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(10, -2, 15, -Math.PI * 0.7, Math.PI * 0.45); ctx.stroke();
    }
  } else if (kind === "core") {
    ctx.fillStyle = isBloom ? color : "#1f172a";
    ctx.strokeStyle = color;
    ctx.lineWidth = isBloom ? 5 : 2.5;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const px = Math.cos(a) * 13, py = Math.sin(a) * 13;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
  } else {
    // Jagged blade
    ctx.fillStyle = isBloom ? color : "#334155";
    ctx.strokeStyle = color;
    ctx.lineWidth = isBloom ? 4.5 : 2.2;
    ctx.beginPath();
    ctx.moveTo(-16, 4); ctx.lineTo(18, -2); ctx.lineTo(12, 6); ctx.lineTo(-14, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-12, 2); ctx.lineTo(16, -2); ctx.stroke();
  }
  ctx.restore();
}

export function drawAnvilWeapons(game, st, ctx, isBloom) {
  ensureAnvilState(st);
  const p = game.player;
  const now = game.time || 0;

  // 1. Ground dropped enemy weapons with pulsing golden anvil beacon ring
  for (let i = 0; i < st.droppedWeapons.length; i++) {
    const d = st.droppedWeapons[i];
    const popK = d.popTimer > 0 ? d.popTimer / ANVIL_PARRY_CONFIG.dropPopSec : 0;
    const drawX = d.x + (d.startX - d.x) * popK;
    const drawY = d.y + (d.startY - d.y) * popK - Math.sin(popK * Math.PI) * 28;
    const pulse = 0.65 + Math.sin(now * 6 + i) * 0.28;

    ctx.save();
    ctx.translate(drawX, drawY);
    // Golden anvil drop beacon ring
    ctx.strokeStyle = "#ffd166";
    ctx.globalAlpha = (isBloom ? 0.6 : 0.85) * pulse;
    ctx.lineWidth = isBloom ? 6 : 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 24 + Math.sin(now * 5 + i) * 3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.rotate(d.angle + Math.sin(now * 2.5 + i) * 0.08);
    drawEnemyWeaponShape(ctx, d.kind, d.color, d.accent, isBloom, 1.15);

    if (!isBloom) {
      ctx.rotate(-(d.angle + Math.sin(now * 2.5 + i) * 0.08));
      // Render pickup badge cleanly BELOW the golden beacon ring so overhead combat callouts never collide!
      const label = `[T] 拾取 · ${d.name}`;
      ctx.font = "bold 11px system-ui";
      ctx.textAlign = "center";
      const tw = ctx.measureText(label).width + 14;
      ctx.fillStyle = "rgba(8, 12, 24, 0.88)";
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-tw * 0.5, 29, tw, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffd166";
      ctx.fillText(label, 0, 41.5);
    }
    ctx.restore();
  }

  // 2. Held stolen enemy weapon floating ready beside the player
  if (st.heldWeapon && p) {
    const h = st.heldWeapon;
    const aim = p.aimAngle || 0;
    const ox = p.x + Math.cos(aim - 1.1) * 32;
    const oy = p.y + Math.sin(aim - 1.1) * 32 + Math.sin(now * 7) * 3;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(aim);
    drawEnemyWeaponShape(ctx, h.kind, h.color, h.accent, isBloom, 1.05);
    ctx.restore();

    if (!isBloom) {
      ctx.save();
      ctx.translate(p.x, p.y + (p.r || 16) + 30);
      const txt = `已拾 ${h.name} · [T]/右键扔出`;
      ctx.font = "bold 11px system-ui";
      ctx.textAlign = "center";
      const tw = ctx.measureText(txt).width + 14;
      ctx.fillStyle = "rgba(8, 12, 24, 0.88)";
      ctx.strokeStyle = h.color;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(-tw * 0.5, -10, tw, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffd166";
      ctx.fillText(txt, 0, 2.5);
      ctx.restore();
    }
  }

  // 3. Thrown enemy weapon projectiles spinning through the air!
  for (let i = 0; i < st.thrownWeapons.length; i++) {
    const pr = st.thrownWeapons[i];
    ctx.save();
    ctx.translate(pr.x, pr.y);
    // Molten flight smear behind spinning weapon
    const ang = Math.atan2(pr.vy, pr.vx);
    ctx.save();
    ctx.rotate(ang);
    ctx.strokeStyle = pr.color;
    ctx.globalAlpha = isBloom ? 0.55 : 0.65;
    ctx.lineWidth = isBloom ? 14 : 7;
    ctx.beginPath();
    ctx.moveTo(-48, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();
    ctx.restore();

    ctx.rotate(pr.spin);
    drawEnemyWeaponShape(ctx, pr.kind, pr.color, pr.accent, isBloom, 1.35);
    ctx.restore();
  }
}
