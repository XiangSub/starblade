// V0218 咆哮链锯锯墙滑行：贴墙或贴柱切割时沿墙高速滑行，喷射高温灼热火花伤人。
import { random, fxRandom } from "../rng.js";
import { dashSilhouette } from "../world/ronin.js";

export const CHAINSAW_WALL_CONFIG = Object.freeze({
  arenaEdgeMargin: 30,
  bodyDetectPad: 32,
  bladeDetectPad: 58,
  pillarBodyPad: 30,
  pillarBladePad: 54,
  worldProbeDist: 38,
  slideSpeed: 620,
  wallHugPull: 54,
  slideFuelDrainPerSec: 10,
  slideHeatGainPerSec: 0.45,
  slideHeatMaxGrind: 1.8,
  sparkInterval: 0.065,
  sparksPerBurst: 2,
  sparkDmg: 18,
  sparkRadius: 9,
  sparkSpeedMin: 310,
  sparkSpeedMax: 510,
  sparkLifeMin: 0.46,
  sparkLifeMax: 0.66,
  ghostInterval: 0.075,
});

export function ensureWallSlideState(st) {
  if (!st) return st;
  if (st.wallSliding === undefined) {
    st.wallSliding = false;
    st.wallSlideType = null;
    st.wallNormalX = 0;
    st.wallNormalY = 0;
    st.wallTangentX = 0;
    st.wallTangentY = 0;
    st.wallContactX = 0;
    st.wallContactY = 0;
    st.wallSlideDir = 1;
    st.wallSlideTime = 0;
    st.wallSlideCount = 0;
    st.wallSlidePeakSpeed = 0;
    st.wallSparkAcc = 0;
    st.wallGhostAcc = 0;
    st.wallToastCd = 0;
    st.wallSparks = [];
    st.wallTrails = [];
    st.wallSparksSpawned = 0;
    st.wallSparkHits = 0;
    st.wallSparkDmgTotal = 0;
  }
  return st;
}

export function detectWallContact(game, p, bladeLen) {
  const r = p.r || 15;
  const aim = p.aimAngle || 0;
  const ax = Math.cos(aim), ay = Math.sin(aim);
  const tipReach = Math.min(bladeLen * 0.78, 86);
  const tipX = p.x + ax * tipReach;
  const tipY = p.y + ay * tipReach;
  const margin = CHAINSAW_WALL_CONFIG.arenaEdgeMargin;
  const bodyPad = CHAINSAW_WALL_CONFIG.bodyDetectPad;
  const bladePad = CHAINSAW_WALL_CONFIG.bladeDetectPad;

  // 1. Cyber Pillars (highest spatial specificity inside arena)
  let bestPillar = null;
  let bestPillarGap = Infinity;
  for (const pl of (game.pillars || [])) {
    const dx = p.x - pl.x, dy = p.y - pl.y;
    const d = Math.hypot(dx, dy) || 1;
    const gap = d - (pl.r + r);
    const tipDist = Math.hypot(tipX - pl.x, tipY - pl.y) - pl.r;
    const aimingIn = (ax * (-dx / d) + ay * (-dy / d)) > 0.22;
    const closeEnough = gap <= CHAINSAW_WALL_CONFIG.pillarBodyPad
      || (gap <= CHAINSAW_WALL_CONFIG.pillarBladePad && (tipDist <= 14 || aimingIn));
    if (closeEnough && gap < bestPillarGap) {
      bestPillarGap = gap;
      const nx = dx / d, ny = dy / d;
      bestPillar = {
        type: "pillar",
        nx,
        ny,
        cx: pl.x + nx * pl.r,
        cy: pl.y + ny * pl.r,
        pillar: pl,
      };
    }
  }
  if (bestPillar) return bestPillar;

  // 2. City / World solid walls (when exploring Abyss City)
  if (game.world?.solid) {
    const probe = r + 20;
    const dirs = [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [0.707, 0.707], [-0.707, 0.707], [0.707, -0.707], [-0.707, -0.707],
    ];
    let sx = 0, sy = 0, count = 0;
    for (let i = 0; i < dirs.length; i++) {
      const [dx, dy] = dirs[i];
      if (game.world.solid(p.x + dx * probe, p.y + dy * probe)) {
        sx += dx;
        sy += dy;
        count++;
      }
    }
    if (count > 0) {
      const len = Math.hypot(sx, sy) || 1;
      const nx = -sx / len, ny = -sy / len;
      return {
        type: "world",
        nx,
        ny,
        cx: p.x - nx * (r + 10),
        cy: p.y - ny * (r + 10),
      };
    }
    if (game.world.solid(tipX, tipY)) {
      return {
        type: "world",
        nx: -ax,
        ny: -ay,
        cx: p.x + ax * (r + 16),
        cy: p.y + ay * (r + 16),
      };
    }
  }

  // 3. Arena boundary walls (top / bottom / left / right)
  const W = game.arenaW || 1680;
  const H = game.arenaH || 960;
  const edges = [
    { type: "wall-top", dist: p.y - margin, tipHit: tipY <= margin + 6, nx: 0, ny: 1, cx: p.x, cy: margin - 8 },
    { type: "wall-bottom", dist: (H - margin) - p.y, tipHit: tipY >= H - margin - 6, nx: 0, ny: -1, cx: p.x, cy: H - margin + 8 },
    { type: "wall-left", dist: p.x - margin, tipHit: tipX <= margin + 6, nx: 1, ny: 0, cx: margin - 8, cy: p.y },
    { type: "wall-right", dist: (W - margin) - p.x, tipHit: tipX >= W - margin - 6, nx: -1, ny: 0, cx: W - margin + 8, cy: p.y },
  ];

  let bestEdge = null;
  let bestDist = Infinity;
  for (const e of edges) {
    const valid = e.dist <= bodyPad || (e.dist <= bladePad && e.tipHit);
    if (valid && e.dist < bestDist) {
      bestDist = e.dist;
      bestEdge = e;
    }
  }
  if (bestEdge) {
    return {
      type: bestEdge.type,
      nx: bestEdge.nx,
      ny: bestEdge.ny,
      cx: bestEdge.cx,
      cy: bestEdge.cy,
    };
  }
  return null;
}

function chooseWallTangent(game, p, st, nx, ny) {
  const t1x = -ny, t1y = nx; // CCW tangent
  const ix = (game.keys?.has("KeyD") || game.keys?.has("ArrowRight") ? 1 : 0)
    - (game.keys?.has("KeyA") || game.keys?.has("ArrowLeft") ? 1 : 0);
  const iy = (game.keys?.has("KeyS") || game.keys?.has("ArrowDown") ? 1 : 0)
    - (game.keys?.has("KeyW") || game.keys?.has("ArrowUp") ? 1 : 0);
  const ilen = Math.hypot(ix, iy);
  if (ilen > 0.01) {
    const dotIn = (ix / ilen) * t1x + (iy / ilen) * t1y;
    if (Math.abs(dotIn) > 0.15) {
      st.wallSlideDir = dotIn >= 0 ? 1 : -1;
      return { tx: t1x * st.wallSlideDir, ty: t1y * st.wallSlideDir, ix: ix / ilen, iy: iy / ilen, hasInput: true };
    }
  }
  const aim = p.aimAngle || 0;
  const dotAim = Math.cos(aim) * t1x + Math.sin(aim) * t1y;
  if (Math.abs(dotAim) > 0.15) {
    st.wallSlideDir = dotAim >= 0 ? 1 : -1;
  }
  return {
    tx: t1x * st.wallSlideDir,
    ty: t1y * st.wallSlideDir,
    ix: ilen > 0.01 ? ix / ilen : 0,
    iy: ilen > 0.01 ? iy / ilen : 0,
    hasInput: ilen > 0.01,
  };
}

function spawnWallSparkBurst(game, p, st, contact) {
  const { nx, ny, cx, cy } = contact;
  const tx = st.wallTangentX, ty = st.wallTangentY;
  const baseAngle = Math.atan2(ny * 0.86 - ty * 0.34, nx * 0.86 - tx * 0.34);
  const count = CHAINSAW_WALL_CONFIG.sparksPerBurst;
  const dmg = Math.max(8, Math.round(
    CHAINSAW_WALL_CONFIG.sparkDmg * (p.dmgMult || 1) * (1 + Math.max(0, (st.heatMult || 1) - 1) * 0.4)
  ));
  const isHot = (st.heatMult || 1) >= 1.4;

  for (let i = 0; i < count; i++) {
    const fanOffset = count === 1 ? 0 : (i / (count - 1) - 0.5) * 0.62;
    const jitter = (random() - 0.5) * 0.28;
    const ang = baseAngle + fanOffset + jitter;
    const spd = CHAINSAW_WALL_CONFIG.sparkSpeedMin + random() * (CHAINSAW_WALL_CONFIG.sparkSpeedMax - CHAINSAW_WALL_CONFIG.sparkSpeedMin);
    const maxLife = CHAINSAW_WALL_CONFIG.sparkLifeMin + random() * (CHAINSAW_WALL_CONFIG.sparkLifeMax - CHAINSAW_WALL_CONFIG.sparkLifeMin);
    st.wallSparks.push({
      x: cx + nx * 6,
      y: cy + ny * 6,
      prevX: cx + nx * 6,
      prevY: cy + ny * 6,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      r: CHAINSAW_WALL_CONFIG.sparkRadius,
      dmg,
      isHot,
      life: maxLife,
      maxLife,
      hitIds: new Set(),
    });
    st.wallSparksSpawned++;
  }
  // Cosmetic intense shower fanning backward from contact point
  game.vfx?.spawnSparks?.(cx + nx * 4, cy + ny * 4, 5, isHot ? "#ffd166" : "#ff8c24", baseAngle, 0.95, 190, 440);
}

export function stepWallSlideProjectiles(game, p, st, dt) {
  ensureWallSlideState(st);
  if (st.wallToastCd > 0) st.wallToastCd = Math.max(0, st.wallToastCd - dt);

  // Decay wall scorch trails
  for (let i = st.wallTrails.length - 1; i >= 0; i--) {
    const tr = st.wallTrails[i];
    tr.life -= dt;
    if (tr.life <= 0) st.wallTrails.splice(i, 1);
  }

  // Advance & resolve damaging wall sparks!
  const W = game.arenaW || 1680;
  const H = game.arenaH || 960;
  for (let i = st.wallSparks.length - 1; i >= 0; i--) {
    const sp = st.wallSparks[i];
    sp.prevX = sp.x;
    sp.prevY = sp.y;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vx *= Math.pow(0.84, dt * 6);
    sp.vy *= Math.pow(0.84, dt * 6);
    sp.life -= dt;

    let dead = sp.life <= 0 || sp.x < 12 || sp.x > W - 12 || sp.y < 12 || sp.y > H - 12;
    if (!dead && game.world?.solid?.(sp.x, sp.y)) dead = true;

    // Detonate barrels along the spark path
    if (!dead && game.barrels?.length) {
      for (const br of game.barrels.slice().reverse()) {
        if (!br || br.hp <= 0) continue;
        if (Math.hypot(br.x - sp.x, br.y - sp.y) <= (br.r || 18) + sp.r) {
          game.hitBarrel(br, sp.dmg);
          dead = true;
          break;
        }
      }
    }

    // Hit enemies with sizzling molten wall sparks!
    if (!dead) {
      const cands = game.enemyGrid
        ? game.enemyGrid.queryRadius(sp.x, sp.y, sp.r + 30, [])
        : (game.enemies || []);
      for (const e of cands) {
        if (!e || e.hp <= 0 || sp.hitIds.has(e)) continue;
        if (Math.hypot(e.x - sp.x, e.y - sp.y) <= (e.r || 18) + sp.r + 4) {
          sp.hitIds.add(e);
          const ang = Math.atan2(sp.vy, sp.vx);
          game.damageEnemy(e, sp.dmg, sp.isHot, Math.cos(ang) * 115, Math.sin(ang) * 115, false, false, {
            chainsawWallSpark: true,
            angle: ang,
          });
          st.wallSparkHits++;
          st.wallSparkDmgTotal += sp.dmg;
          game.vfx?.spawnSparks?.(e.x, e.y, 6, "#ffd166", ang + Math.PI, 1.1, 120, 290);
          game.events?.emit?.("chainsaw:wall_spark_hit", { player: p, enemy: e, damage: sp.dmg, totalHits: st.wallSparkHits });
          dead = true;
          break;
        }
      }
    }

    if (dead) st.wallSparks.splice(i, 1);
  }
}

export function updateChainsawWallSlide(game, p, st, dt, bladeLen) {
  ensureWallSlideState(st);

  if (!st.sawing || st.outOfFuel || st.fuel <= 0 || p.dashTimer > 0) {
    st.wallSliding = false;
    st.wallSlideType = null;
    p.chainsawWallSlide = false;
    return false;
  }

  const contact = detectWallContact(game, p, bladeLen);
  if (!contact) {
    st.wallSliding = false;
    st.wallSlideType = null;
    p.chainsawWallSlide = false;
    return false;
  }

  const wasSliding = st.wallSliding;
  const { tx, ty, ix, iy, hasInput } = chooseWallTangent(game, p, st, contact.nx, contact.ny);

  st.wallSliding = true;
  st.wallSlideType = contact.type;
  st.wallNormalX = contact.nx;
  st.wallNormalY = contact.ny;
  st.wallTangentX = tx;
  st.wallTangentY = ty;
  st.wallContactX = contact.cx;
  st.wallContactY = contact.cy;
  st.wallSlideTime += dt;
  p.chainsawWallSlide = true;

  if (!wasSliding) {
    st.wallSlideCount++;
    st.wallSparkAcc = 0;
    if (st.wallToastCd <= 0) {
      st.wallToastCd = 1.1;
      game.vfx?.addText?.(p.x, p.y - 54, "锯墙滑行!!", "#ffd166", 19, -46, 0.78);
      game.vfx?.addRing?.(contact.cx, contact.cy, 58, "#ff9f1c", 4, 0.22);
      game.audio?.playSlash?.(1, game.combo || 0, "chainsaw", { x: contact.cx, y: contact.cy });
    }
    game.events?.emit?.("chainsaw:wall_slide", { player: p, type: contact.type, contactX: contact.cx, contactY: contact.cy });
    // Instant opening spark shower so even short grinds immediately spray hot sparks!
    spawnWallSparkBurst(game, p, st, contact);
  }

  // Build mild friction heat while wall-grinding (up to 1.8s grind)
  if (st.grindTime < CHAINSAW_WALL_CONFIG.slideHeatMaxGrind) {
    st.grindTime = Math.min(CHAINSAW_WALL_CONFIG.slideHeatMaxGrind, st.grindTime + dt * CHAINSAW_WALL_CONFIG.slideHeatGainPerSec);
  }

  // Exact velocity pre-compensation so after _updatePlayer's dt*16 lerp, hero rockets along wall tangent at slideSpeed!
  const slideSpeed = CHAINSAW_WALL_CONFIG.slideSpeed * (p.speedMult || 1);
  const hug = contact.type === "pillar" ? CHAINSAW_WALL_CONFIG.wallHugPull * 1.45 : CHAINSAW_WALL_CONFIG.wallHugPull;
  const svx = tx * slideSpeed - contact.nx * hug;
  const svy = ty * slideSpeed - contact.ny * hug;

  const maxWalkSpd = 340 * (p.speedMult || 1) * (p.slashSwingTimer > 0 ? 0.72 : 1);
  const tvx = hasInput ? ix * maxWalkSpd : 0;
  const tvy = hasInput ? iy * maxWalkSpd : 0;
  const a = Math.min(1, dt * 16);
  const denom = Math.max(0.12, 1 - a);
  p.vx = (svx - a * tvx) / denom;
  p.vy = (svy - a * tvy) / denom;
  if (slideSpeed > st.wallSlidePeakSpeed) st.wallSlidePeakSpeed = +slideSpeed.toFixed(1);

  // Record molten wall grind rail trail
  st.wallTrails.push({
    x: contact.cx,
    y: contact.cy,
    nx: contact.nx,
    ny: contact.ny,
    life: 0.45,
    maxLife: 0.45,
  });
  if (st.wallTrails.length > 42) st.wallTrails.shift();

  // High-speed motion afterimage ghosts
  st.wallGhostAcc += dt;
  if (st.wallGhostAcc >= CHAINSAW_WALL_CONFIG.ghostInterval) {
    st.wallGhostAcc = 0;
    const gCol = "#ff9f1c";
    if (game.retroV1) game.vfx?.addGhost?.(p.x, p.y, p.aimAngle, gCol);
    else game.vfx?.addGhost?.(p.x, p.y, 0, gCol, 0.24, dashSilhouette(game, gCol), 384);
  }

  // Continuous sizzling molten sparks spraying outward to damage nearby enemies!
  st.wallSparkAcc += dt;
  while (st.wallSparkAcc >= CHAINSAW_WALL_CONFIG.sparkInterval) {
    st.wallSparkAcc -= CHAINSAW_WALL_CONFIG.sparkInterval;
    spawnWallSparkBurst(game, p, st, contact);
    if (fxRandom() < 0.4) {
      game.vfx?.addShake?.(1.8, contact.nx, contact.ny);
    }
  }

  return true;
}

export function drawWallSlideEffects(ctx, isBloom, st) {
  if (!ctx || !st) return;
  ensureWallSlideState(st);

  // 1. Searing molten grind streak along the wall surface
  if (st.wallTrails.length >= 2) {
    ctx.save();
    ctx.lineCap = "round";
    for (let i = 1; i < st.wallTrails.length; i++) {
      const a = st.wallTrails[i - 1];
      const b = st.wallTrails[i];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 90) continue;
      const frac = Math.max(0, b.life / b.maxLife);
      ctx.strokeStyle = isBloom ? "#ff6b35" : "#ffd166";
      ctx.globalAlpha = (isBloom ? 0.65 : 0.9) * frac;
      ctx.lineWidth = (isBloom ? 12 : 4.5) * frac;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Active blazing wall-grind contact flare
  if (st.wallSliding) {
    const cx = st.wallContactX, cy = st.wallContactY;
    const nx = st.wallNormalX, ny = st.wallNormalY;
    const tx = st.wallTangentX, ty = st.wallTangentY;
    ctx.save();
    ctx.translate(cx, cy);

    const r = isBloom ? 38 : 22;
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
    grad.addColorStop(0, "rgba(255, 252, 224, 0.95)");
    grad.addColorStop(0.45, "rgba(255, 179, 56, 0.72)");
    grad.addColorStop(1, "rgba(255, 72, 32, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Directional rooster-tail spark cone flaring off the wall
    const coneAng = Math.atan2(ny * 0.78 - ty * 0.45, nx * 0.78 - tx * 0.45);
    ctx.rotate(coneAng);
    ctx.strokeStyle = isBloom ? "#ff8c24" : "#fff7d6";
    ctx.globalAlpha = isBloom ? 0.72 : 0.92;
    ctx.lineWidth = isBloom ? 4.5 : 2.2;
    for (let k = -2; k <= 2; k++) {
      const a = k * 0.24;
      const len = (isBloom ? 44 : 34) - Math.abs(k) * 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Flying incandescent damaging wall spark bolts
  for (let i = 0; i < st.wallSparks.length; i++) {
    const sp = st.wallSparks[i];
    const frac = Math.max(0, sp.life / sp.maxLife);
    const spd = Math.hypot(sp.vx, sp.vy) || 1;
    const ux = sp.vx / spd, uy = sp.vy / spd;
    const tailLen = 20 + frac * 14;

    ctx.save();
    ctx.lineCap = "round";
    // Outer ember halo
    ctx.strokeStyle = sp.isHot ? "#ff9f1c" : "#ff5a36";
    ctx.globalAlpha = (isBloom ? 0.85 : 0.88) * frac;
    ctx.lineWidth = isBloom ? 9 : 4.5;
    ctx.beginPath();
    ctx.moveTo(sp.x - ux * tailLen, sp.y - uy * tailLen);
    ctx.lineTo(sp.x, sp.y);
    ctx.stroke();

    // White-hot diamond spark core
    if (!isBloom) {
      ctx.strokeStyle = "#fff9db";
      ctx.globalAlpha = Math.min(1, frac * 1.25);
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(sp.x - ux * (tailLen * 0.55), sp.y - uy * (tailLen * 0.55));
      ctx.lineTo(sp.x, sp.y);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
