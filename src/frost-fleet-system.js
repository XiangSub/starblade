// V0121–V0130 霜械舰队战场实体与协作管理器：管理冰棱水母垂落冰棱 -> 落地生成可砍碎冰棱路障（挡人挡弹、可挥刀击碎爆霜片）及后续舰队单位交互。
import { fxRandom } from "./rng.js";
import { createEnemy } from "./enemies.js";

export const ICICLE_FALL_SEC = 0.36;
export const ICICLE_BARRICADE_RADIUS = 24;
export const ICICLE_BARRICADE_HP = 45;
export const ICICLE_BARRICADE_LIFE = 15.0;
export const ICICLE_BARRICADE_MAX = 12;
export const RHINO_ICE_TRACK_RADIUS = 30;
export const RHINO_ICE_TRACK_LIFE = 9.0;
export const RHINO_ICE_TRACK_MAX = 56;
export const RHINO_FLIP_DURATION = 2.0;
export const RHINO_BELLY_DMG_MULT = 2.0;
export const CRYO_TANK_BLAST_RADIUS = 235;
export const CRYO_BACK_ANGLE_MIN = 1.32; // 绕到冷凝喷射兵侧后方 (~75° 以上) 即命中背后储罐！
export const SNIPER_BULLET_SPEED = 740;
export const SNIPER_BULLET_DAMAGE = 18;
export const HERMIT_FRONT_BLOCK_ARC = 1.15; // 正面约 132° 冰壳完全免疫！
export const CRYO_POD_THAW_SEC = 6.0;
export const CRYO_POD_GAS_RADIUS = 138;
export const CRYO_POD_GAS_LIFE = 4.8;
export const CRYO_POD_GAS_COLD_DPS = 32;

// 严格几何镜面反射求解：给定射手 S、目标 T 与镜面 m，反射 T 得镜像点 T'，求线段 S->T' 与镜面交点 B，确保入射角 === 反射角！
export function solveMirrorBankShot(sx, sy, tx, ty, m) {
  if (!m) return null;
  const sSide = (sx - m.x) * m.nx + (sy - m.y) * m.ny;
  const tSide = (tx - m.x) * m.nx + (ty - m.y) * m.ny;
  if (Math.abs(sSide) < 18 || Math.abs(tSide) < 18) return null;
  if (sSide * tSide <= 0) return null;
  const rtx = tx - 2 * tSide * m.nx;
  const rty = ty - 2 * tSide * m.ny;
  const dx = rtx - sx, dy = rty - sy;
  const denom = dx * m.nx + dy * m.ny;
  if (Math.abs(denom) < 1e-5) return null;
  const u = ((m.x - sx) * m.nx + (m.y - sy) * m.ny) / denom;
  if (u <= 0.04 || u >= 0.96) return null;
  const bx = sx + dx * u, by = sy + dy * u;
  const along = (bx - m.x) * m.tx + (by - m.y) * m.ty;
  if (Math.abs(along) > (m.halfLen || 74) - 4) return null;
  const inAngle = Math.atan2(by - sy, bx - sx);
  const outAngle = Math.atan2(ty - by, tx - bx);
  // 排除近 0° 或近 180°（背身直弹穿过自己身体）的退化直线，确保每次都是清晰鲜明的折线反弹！
  const bendCos = Math.cos(inAngle) * Math.cos(outAngle) + Math.sin(inAngle) * Math.sin(outAngle);
  if (Math.abs(bendCos) > 0.90) return null;
  const totalDist = Math.hypot(bx - sx, by - sy) + Math.hypot(tx - bx, ty - by);
  if (totalDist > 980) return null;
  return {
    sx, sy, bx, by, tx, ty,
    inAngle, outAngle, totalDist,
    endX: bx + Math.cos(outAngle) * (Math.hypot(tx - bx, ty - by) + 120),
    endY: by + Math.sin(outAngle) * (Math.hypot(tx - bx, ty - by) + 120),
    mirror: m,
    locked: false,
  };
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function createIcicleBarricade(x, y, opts = {}) {
  const r = opts.r || ICICLE_BARRICADE_RADIUS;
  const hp = opts.hp || ICICLE_BARRICADE_HP;
  const spikes = [
    { ox: -9, oy: 4, h: 30, w: 9, lean: -0.14 },
    { ox: 1,  oy: -2, h: 42, w: 12, lean: 0.04 },
    { ox: 10, oy: 5, h: 27, w: 8.5, lean: 0.16 },
  ];
  return {
    id: opts.id || `icebar_${Math.round(x)}_${Math.round(y)}_${Math.floor(fxRandom() * 9999)}`,
    x, y, r,
    hp, maxHp: hp,
    life: opts.life || ICICLE_BARRICADE_LIFE,
    maxLife: opts.life || ICICLE_BARRICADE_LIFE,
    hitFlash: 0,
    ownerId: opts.ownerId ?? null,
    spikes,
  };
}

export function resolveCircleBarricadePush(entity, bar) {
  if (!entity || !bar || bar.hp <= 0) return false;
  const dx = entity.x - bar.x, dy = entity.y - bar.y;
  const dist = Math.hypot(dx, dy) || 0.001;
  const minD = (entity.r || 15) + bar.r;
  if (dist >= minD) return false;
  const nx = dx / dist, ny = dy / dist;
  entity.x = bar.x + nx * minD;
  entity.y = bar.y + ny * minD;
  return true;
}

const CRYO_POD_BASE_HP = 96;
const POD_BAR = 56; // 冬眠舱头顶倒计时条的宽度
const CLOUD_HINT_MARGIN = 120;

// 城里的地图有楼和深渊：算出来的位置站不住，就换成最近的街面。竞技场没有这个问题
export function groundSpot(game, x, y) {
  const map = game?.world?.map;
  if (!map || map.walkable(x, y, 22)) return { x, y };
  const [sx, sy] = map.street(x, y);
  return { x: sx, y: sy };
}

export class FrostFleetSystem {
  constructor(game) {
    this.game = game;
    this.fallingIcicles = [];
    this.barricades = [];
    this.iceTracks = [];
    this.sniperMirrors = [];
    this.droppedShells = [];
    this.wraithMists = [];
    this.cryoGasClouds = [];
    this.shards = [];
    this.stats = { dropped: 0, barricadesSpawned: 0, barricadesShattered: 0, bulletsBlocked: 0, iceTracksCreated: 0, rhinosFlipped: 0, bellyHits: 0, cryoTankBooms: 0, alliesFrozenByTank: 0, sniperShots: 0, sniperBounces: 0, anglerAmbushes: 0, anglerSpotted: 0, hermitBlocks: 0, hermitShellsKnocked: 0, hermitShellsStolen: 0, wraithSwarms: 0, wraithReveals: 0, podsThawed: 0, podsShatteredEarly: 0, podReinforcementsSpawned: 0, cryoGasLeaks: 0 };
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_FROST_FLEET__ = this;
  }

  _reset() {
    this.fallingIcicles.length = 0;
    this.barricades.length = 0;
    this.iceTracks.length = 0;
    this.sniperMirrors.length = 0;
    this.droppedShells.length = 0;
    this.wraithMists.length = 0;
    this.cryoGasClouds.length = 0;
    this.shards.length = 0;
  }

  // V0128 投放冬眠舱（可指定解冻倒计时与舱内援军编组）
  spawnCryoPod(x, y, opts = {}) {
    const g = this.game;
    if (!g) return null;
    const px = clamp(Number(x) || 0, 56, (g.arenaW || 1600) - 56);
    const py = clamp(Number(y) || 0, 56, (g.arenaH || 900) - 56);
    const pod = createEnemy("cryo_pod", px, py, opts.stageScale || 1);
    const dur = Math.max(0.5, Number(opts.thawDuration) || CRYO_POD_THAW_SEC);
    pod.thawDuration = dur;
    pod.thawTimer = opts.thawTimer != null ? Number(opts.thawTimer) : dur;
    if (Array.isArray(opts.spawnTypes) && opts.spawnTypes.length) {
      pod.spawnTypes = opts.spawnTypes.slice();
    }
    pod.alert = true;
    g.enemies.push(pod);
    g.vfx?.addRing?.(px, py, 72, "#38f2ff", 4, 0.30);
    return pod;
  }

  // 冬眠舱倒计时归零：破门解冻，直接放出整波霜械援军！
  thawCryoPod(pod) {
    const g = this.game;
    if (!g || !pod || pod.thawedOut) return [];
    pod.thawedOut = true;
    pod.hp = 0;
    const idx = g.enemies.indexOf(pod);
    if (idx >= 0) g.enemies.splice(idx, 1);

    const types = Array.isArray(pod.spawnTypes) && pod.spawnTypes.length
      ? pod.spawnTypes : ["cryo_sprayer", "frost_hermit"];
    const spawned = [];
    const n = types.length;
    for (let i = 0; i < n; i++) {
      const ang = (i / Math.max(1, n)) * Math.PI * 2 + 0.4;
      const spot = groundSpot(g, clamp(pod.x + Math.cos(ang) * 34, 48, (g.arenaW || 1600) - 48), clamp(pod.y + Math.sin(ang) * 34, 48, (g.arenaH || 900) - 48));
      const unit = createEnemy(types[i], spot.x, spot.y, pod.maxHp / CRYO_POD_BASE_HP); // 舱有多结实，放出来的就有多结实
      unit.alert = true;
      unit.vx = Math.cos(ang) * 140;
      unit.vy = Math.sin(ang) * 140;
      g.enemies.push(unit);
      spawned.push(unit);
    }

    this.stats.podsThawed++;
    this.stats.podReinforcementsSpawned += spawned.length;
    g.audio?.playShieldBreak?.();
    g.vfx?.addShake?.(9);
    g.vfx?.addRing?.(pod.x, pod.y, 118, "#ffd166", 5.5, 0.36);
    g.vfx?.spawnSparks?.(pod.x, pod.y, 20, "#bae6fd", null, Math.PI * 2, 110, 290);
    g.vfx?.addText?.(pod.x, pod.y - 48, `冬眠舱解冻 · 放出 ${spawned.length} 名援军!`, "#ffd166", 18, -46, 0.95);
    g.events?.emit?.("frost:pod_thawed", { pod, spawned });
    return spawned;
  }

  // 提前砍碎冬眠舱：零援军出场，但液氮泄漏形成 4.8s 持续降体温的寒霜冻气云！
  leakCryoPodGas(x, y, pod = null) {
    const g = this.game;
    const cloud = {
      x, y,
      r: CRYO_POD_GAS_RADIUS,
      life: CRYO_POD_GAS_LIFE,
      maxLife: CRYO_POD_GAS_LIFE,
      phase: fxRandom() * Math.PI * 2,
    };
    this.cryoGasClouds.push(cloud);
    if (this.cryoGasClouds.length > 8) this.cryoGasClouds.shift();

    this.stats.podsShatteredEarly++;
    this.stats.cryoGasLeaks++;

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + (fxRandom() - 0.5) * 0.35;
      const spd = 150 + fxRandom() * 200;
      this.shards.push({
        x, y: y - 8,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        rot: a, vrot: (fxRandom() - 0.5) * 14,
        size: 7 + fxRandom() * 5, life: 0.48, maxLife: 0.48,
      });
    }

    g?.audio?.playBarrelBoom?.();
    g?.vfx?.addShake?.(10);
    g?.vfx?.addRing?.(x, y, CRYO_POD_GAS_RADIUS, "#38f2ff", 6, 0.38);
    g?.vfx?.addText?.(x, y - 54, "提前碎舱 · 少打一波! (冻气泄漏)", "#38f2ff", 18, -46, 1.0);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("starblade:ice-shatter", { detail: { source: "cryo_pod_shatter", x, y } }));
    }
    g?.events?.emit?.("frost:pod_shattered_early", { pod, cloud, x, y });
    return cloud;
  }

  // 成群召唤雪暴幽灵群（5 只错峰显形，在雪雾里掠过形成压迫感但单只一刀秒！）
  spawnWraithSwarm(cx, cy, count = 5, createEnemyFn = null) {
    const g = this.game;
    if (!g) return [];
    const list = [];
    const n = Math.max(3, Math.min(8, Number(count) || 5));
    const spawnFn = createEnemyFn;
    if (typeof spawnFn !== "function") return [];
    this.stats.wraithSwarms++;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const dist = 120 + (i % 2) * 44;
      const wx = clamp(cx + Math.cos(a) * dist, 50, (g.arenaW || 1600) - 50);
      const wy = clamp(cy + Math.sin(a) * dist, 50, (g.arenaH || 900) - 50);
      const w = spawnFn("snow_wraith", wx, wy, 1);
      w.alert = true;
      w.side = i % 2 === 0 ? 1 : -1;
      w.stateTimer = 0.25 + i * 0.28; // 错峰逐只显形出手！
      w.veil = 0.14;
      w.materialized = false;
      g.enemies.push(w);
      list.push(w);
    }
    return list;
  }

  isHermitFrontBlocked(e, attackerX, attackerY) {
    if (!e || e.type !== "frost_hermit" || !e.hasShell) return false;
    if ((e.stunTimer || 0) > 0) return false;
    const toAttacker = Math.atan2(attackerY - e.y, attackerX - e.x);
    let diff = toAttacker - (e.angle || 0);
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff) <= HERMIT_FRONT_BLOCK_ARC;
  }

  knockOffHermitShell(e, awayAngle = 0, reason = "parry") {
    if (!e || e.type !== "frost_hermit" || !e.hasShell) return false;
    const g = this.game;
    e.hasShell = false;
    e.armor = false;
    e.shellHp = 0;
    e.stunTimer = Math.max(e.stunTimer || 0, reason === "parry" ? 1.35 : 0.75);
    e.state = "steal_shell";
    this.stats.hermitShellsKnocked++;

    // 被打飞的冰壳在地上翻滚滑出一段距离
    const flyAng = awayAngle + (fxRandom() - 0.5) * 0.45;
    this.droppedShells.push({
      x: e.x + Math.cos(flyAng) * 18,
      y: e.y + Math.sin(flyAng) * 18,
      vx: Math.cos(flyAng) * 320,
      vy: Math.sin(flyAng) * 320,
      r: 18, rot: 0, vrot: 10,
      life: 16.0, maxLife: 16.0,
      isDroppedShell: true,
    });
    if (this.droppedShells.length > 8) this.droppedShells.shift();

    g?.audio?.playShieldBreak?.();
    g?.vfx?.addShake?.(10);
    g?.vfx?.addRing?.(e.x, e.y, 104, "#ffd166", 6, 0.30);
    g?.vfx?.spawnSparks?.(e.x, e.y, 18, "#bae6fd", flyAng, 1.2, 120, 320);
    const txt = reason === "parry" ? "弹反掀翻 · 冰壳击飞!" : "绕后破壳 · 冰壳飞脱!";
    g?.vfx?.addText?.(e.x, e.y - 46, txt, "#ffd166", 19, -48, 0.90);
    g?.events?.emit?.("frost:hermit_shell_lost", { enemy: e, reason });
    return true;
  }

  findShellDonor(crab) {
    const g = this.game;
    if (!crab || !g) return null;
    // 优先抢附近其他带壳/有护甲/结冰壳的敌方同伴的壳！
    let bestAlly = null, bestAllyD = 520;
    for (const o of g.enemies || []) {
      if (!o || o === crab || o.hp <= 0 || o.isBoss) continue;
      const stealable = (o.type === "frost_hermit" && o.hasShell)
        || (o.type === "shellback" && !o.shellStolen)
        || (o.type === "wreck_hermit" && !o.shellStolen)
        || (o.armor && !o.shellStolen)
        || (o.freezeStage === 2);
      if (!stealable) continue;
      const d = Math.hypot(o.x - crab.x, o.y - crab.y);
      if (d < bestAllyD) { bestAllyD = d; bestAlly = o; }
    }
    if (bestAlly) return bestAlly;

    // 实在没有同伴可抢时，捡回掉在地上的冰壳
    let bestDrop = null, bestDropD = 420;
    for (const sh of this.droppedShells) {
      const d = Math.hypot(sh.x - crab.x, sh.y - crab.y);
      if (d < bestDropD) { bestDropD = d; bestDrop = sh; }
    }
    return bestDrop;
  }

  completeShellSteal(crab, donor) {
    if (!crab || !donor || crab.hasShell) return false;
    const g = this.game;
    crab.hasShell = true;
    crab.armor = true;
    crab.shellHp = crab.shellMaxHp || 44;
    crab.state = "idle";
    crab.stateTimer = 0.7;
    this.stats.hermitShellsStolen++;

    if (donor.isDroppedShell) {
      const idx = this.droppedShells.indexOf(donor);
      if (idx >= 0) this.droppedShells.splice(idx, 1);
      g?.vfx?.addText?.(crab.x, crab.y - 42, "捡回冰壳!", "#7fd8ff", 16, -42, 0.75);
    } else {
      // 真抢走同伴身上的壳/护甲！被抢的同伴失壳眩晕！
      donor.hasShell = false;
      donor.armor = false;
      donor.shellStolen = true;
      donor.stunTimer = Math.max(donor.stunTimer || 0, 0.9);
      g?.vfx?.addRing?.(donor.x, donor.y, 78, "#ffd166", 4, 0.25);
      g?.vfx?.addText?.(donor.x, donor.y - 44, "壳被抢走了!", "#ff7a59", 16, -40, 0.85);
      g?.vfx?.addText?.(crab.x, crab.y - 48, "抢走别人的冰壳!!", "#7fd8ff", 18, -48, 0.90);
    }
    g?.audio?.playPickup?.(true);
    g?.vfx?.addRing?.(crab.x, crab.y, 82, "#7fd8ff", 5, 0.28);
    g?.events?.emit?.("frost:hermit_steal_shell", { crab, donor, stoleFromEnemy: !donor.isDroppedShell });
    return true;
  }

  planSniperBankShot(sniper, target, prevPlan = null) {
    if (!sniper || !target) return null;
    const im = typeof window !== "undefined" ? window.__STARBLADE_ICE_MIRROR__ : null;
    const candidates = [
      ...(im?.getActiveMirrors?.({ includeIceWalls: true }) || []),
      ...this.sniperMirrors,
    ];
    let best = null;
    for (const m of candidates) {
      const sol = solveMirrorBankShot(sniper.x, sniper.y, target.x, target.y, m);
      if (sol && (!best || sol.totalDist < best.totalDist)) best = sol;
    }
    if (best) return best;

    if (prevPlan?.mirror?.isSniperMirror && prevPlan.mirror.life > 0.2) {
      const reused = solveMirrorBankShot(sniper.x, sniper.y, target.x, target.y, prevPlan.mirror);
      if (reused) return reused;
    }
    const midX = (sniper.x + target.x) * 0.5;
    const midY = (sniper.y + target.y) * 0.5;
    const lineAng = Math.atan2(target.y - sniper.y, target.x - sniper.x);
    const side = sniper.side || 1;
    const perpAng = lineAng + Math.PI * 0.5 * side;
    const mx = clamp(midX + Math.cos(perpAng) * 118, 60, (this.game?.arenaW || 1600) - 60);
    const my = clamp(midY + Math.sin(perpAng) * 118, 60, (this.game?.arenaH || 900) - 60);
    const nx = -Math.cos(perpAng), ny = -Math.sin(perpAng);
    const mir = {
      id: `sniper_mir_${sniper.id || 0}_${Math.floor(fxRandom() * 9999)}`,
      x: mx, y: my, nx, ny, tx: -ny, ty: nx,
      halfLen: 62, thickness: 12,
      life: 2.3, maxLife: 2.3, isSniperMirror: true,
    };
    this.sniperMirrors.push(mir);
    if (this.sniperMirrors.length > 6) this.sniperMirrors.shift();
    return solveMirrorBankShot(sniper.x, sniper.y, target.x, target.y, mir);
  }

  triggerAnglerAmbush(e, toPlayer = 0, spotted = false) {
    if (!e || !e.disguised) return false;
    const g = this.game;
    e.disguised = false;
    e.angle = toPlayer;
    e.windupAngle = toPlayer;
    if (spotted) {
      e.stunTimer = Math.max(e.stunTimer || 0, 0.85);
      e.state = "idle";
      e.stateTimer = 0.85;
      this.stats.anglerSpotted++;
      g?.audio?.playParry?.();
      g?.vfx?.addRing?.(e.x, e.y, 92, "#ffd166", 5, 0.28);
      g?.vfx?.addText?.(e.x, e.y - 42, "看穿影子 · 先手破隐!", "#ffd166", 18, -46, 0.85);
    } else {
      e.state = "windup";
      e.stateTimer = 0.26;
      this.stats.anglerAmbushes++;
      g?.audio?.playBossRoar?.();
      g?.vfx?.addShake?.(7);
      g?.vfx?.addRing?.(e.x, e.y, 108, "#38f2ff", 6, 0.30);
      g?.vfx?.spawnSparks?.(e.x, e.y, 16, "#ffd166", toPlayer, 1.3, 100, 280);
      g?.vfx?.addText?.(e.x, e.y - 44, "诱灯鱼张口伏击!", "#ff4d6d", 19, -48, 0.85);
    }
    g?.events?.emit?.("frost:angler_ambush", { enemy: e, spotted });
    return true;
  }

  fireSniperBankShot(sniper, plan) {
    const g = this.game;
    if (!g || !sniper) return null;
    const p = g.player;
    const activePlan = plan || this.planSniperBankShot(sniper, p);
    const fireAng = activePlan ? activePlan.inAngle : Math.atan2((p?.y || 0) - sniper.y, (p?.x || 0) - sniper.x);
    g.audio?.playEnemyShoot?.();
    g.spawnBullet?.(
      sniper.x + Math.cos(fireAng) * 24,
      sniper.y + Math.sin(fireAng) * 24,
      fireAng,
      SNIPER_BULLET_SPEED,
      SNIPER_BULLET_DAMAGE,
      "#38f2ff",
      8,
      false,
      true,
    );
    const b = g.bullets?.[g.bullets.length - 1];
    if (b && activePlan) {
      b.isFrostSniperShot = true;
      b.sniperBounce = {
        bx: activePlan.bx, by: activePlan.by,
        outAngle: activePlan.outAngle,
        bounced: false,
      };
      b._mirrorCd = 0.25;
    }
    this.stats.sniperShots++;
    g.vfx?.spawnSparks?.(sniper.x + Math.cos(fireAng) * 24, sniper.y + Math.sin(fireAng) * 24, 10, "#e0f7ff", fireAng, 0.5, 120, 260);
    g.events?.emit?.("frost:sniper_fire", { sniper, plan: activePlan, bullet: b });
    return b;
  }

  addIceTrack(x, y, angle = 0, ownerId = null) {
    const seg = {
      x, y, angle, ownerId,
      r: RHINO_ICE_TRACK_RADIUS,
      life: RHINO_ICE_TRACK_LIFE,
      maxLife: RHINO_ICE_TRACK_LIFE,
    };
    this.iceTracks.push(seg);
    if (this.iceTracks.length > RHINO_ICE_TRACK_MAX) this.iceTracks.shift();
    this.stats.iceTracksCreated++;
    return seg;
  }

  flipRhino(e, chargeAngle = 0) {
    if (!e || e.hp <= 0) return false;
    const g = this.game;
    e.state = "flipped";
    e.stateTimer = RHINO_FLIP_DURATION;
    e.flippedTimer = RHINO_FLIP_DURATION;
    e.stunTimer = Math.max(e.stunTimer || 0, RHINO_FLIP_DURATION);
    e.bellyExposed = true;
    e.vx = -Math.cos(chargeAngle) * 180;
    e.vy = -Math.sin(chargeAngle) * 180;
    this.stats.rhinosFlipped++;

    g?.audio?.playWallSlam?.({ style: "hammer", x: e.x, y: e.y });
    g?.vfx?.addShake?.(13, Math.cos(chargeAngle), Math.sin(chargeAngle));
    g?.vfx?.addRing?.(e.x, e.y, 115, "#ffd166", 6, 0.32);
    g?.vfx?.spawnSparks?.(e.x, e.y, 20, "#bae6fd", chargeAngle + Math.PI, 1.4, 120, 340);
    g?.vfx?.addText?.(e.x, e.y - (e.r || 25) - 44, "撞墙翻倒 2.0 秒 · 腹部破绽!", "#ffd166", 19, -46, 0.92);
    g?.events?.emit?.("frost:rhino_flipped", { enemy: e, duration: RHINO_FLIP_DURATION });
    return true;
  }

  isPointOnIceTrack(x, y) {
    for (const seg of this.iceTracks) {
      if (Math.hypot(x - seg.x, y - seg.y) <= seg.r) return true;
    }
    return false;
  }

  isBackHitOnSprayer(e, attackerX, attackerY) {
    if (!e || e.type !== "cryo_sprayer" || e.tankExploded) return false;
    const toAttacker = Math.atan2(attackerY - e.y, attackerX - e.x);
    let diff = toAttacker - (e.angle || 0);
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff) >= CRYO_BACK_ANGLE_MIN;
  }

  detonateCryoTank(e) {
    if (!e || e.tankExploded) return { ok: false, frozenAllies: 0 };
    const g = this.game;
    e.tankExploded = true;
    e.tankHp = 0;
    if (e.state === "spray" || e.state === "windup") {
      e.state = "idle";
      e.stateTimer = 1.4;
    }
    this.stats.cryoTankBooms++;

    const ex = e.x, ey = e.y;
    // 1. 储罐剧烈爆裂重创喷射兵自身
    if (e.hp > 0) {
      const selfDmg = Math.round((e.maxHp || 110) * 0.55);
      e.hp = Math.max(0, e.hp - selfDmg);
      e.stunTimer = Math.max(e.stunTimer || 0, 1.2);
      if (e.hp <= 0) g?._killEnemy?.(e, false, { cryoTank: true });
    }

    // 2. 极寒液氮冲击波瞬间全冻周围 235px 内所有敌方同伴！
    let frozenAllies = 0;
    for (const other of (g?.enemies || []).slice()) {
      if (!other || other === e || other.hp <= 0) continue;
      if (Math.hypot(other.x - ex, other.y - ey) <= CRYO_TANK_BLAST_RADIUS + (other.r || 16)) {
        frozenAllies++;
        this.stats.alliesFrozenByTank++;
        window.__STARBLADE_FREEZE__?.applyFrost?.(other, 110);
        window.__STARBLADE_ELEMENTS__?.apply?.(other, "ice", 6, { source: "cryo_tank", skipFreezeBridge: true });
        other.hp = Math.max(1, other.hp - 28);
      }
    }

    g?.audio?.playBarrelBoom?.();
    g?.hitstop && (g.hitstop = Math.max(g.hitstop, 0.062));
    g?.vfx?.addShake?.(13);
    g?.vfx?.addRing?.(ex, ey, CRYO_TANK_BLAST_RADIUS, "#38f2ff", 7, 0.36);
    g?.vfx?.addRing?.(ex, ey, CRYO_TANK_BLAST_RADIUS * 0.52, "#e0f7ff", 4.5, 0.24);
    g?.vfx?.spawnSparks?.(ex, ey, 28, "#bae6fd", null, Math.PI * 2, 140, 400);
    const msg = frozenAllies > 0 ? `液氮储罐爆裂 · 冰封 ${frozenAllies} 名同伴!` : "液氮储罐爆裂!";
    g?.vfx?.addText?.(ex, ey - (e.r || 20) - 54, msg, "#38f2ff", 20, -52, 0.95);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("starblade:ice-shatter", { detail: { source: "cryo_tank_boom", x: ex, y: ey, frozenAllies } }));
    }
    g?.events?.emit?.("frost:cryo_tank_boom", { sprayer: e, frozenAllies, x: ex, y: ey });
    return { ok: true, frozenAllies };
  }

  dropIcicle(x, y, owner = null) {
    const g = this.game;
    const tx = clamp(Number(x) || 0, 46, (g?.arenaW || 1600) - 46);
    const ty = clamp(Number(y) || 0, 46, (g?.arenaH || 900) - 46);
    const item = {
      x: tx, y: ty,
      z: 56, startZ: 56,
      t: 0, dur: ICICLE_FALL_SEC,
      ownerId: owner?.id ?? null,
    };
    this.fallingIcicles.push(item);
    this.stats.dropped++;
    g?.audio?.playEnemyShoot?.();
    g?.vfx?.addRing?.(tx, ty, 38, "#7dd3fc", 2.5, 0.34);
    g?.events?.emit?.("frost:icicle_drop", { x: tx, y: ty, owner });
    return item;
  }

  spawnBarricade(x, y, opts = {}) {
    const g = this.game;
    const bar = createIcicleBarricade(x, y, opts);
    this.barricades.push(bar);
    if (this.barricades.length > ICICLE_BARRICADE_MAX) this.barricades.shift();
    this.stats.barricadesSpawned++;
    g?.audio?.playWallSlam?.({ x, y });
    g?.vfx?.addRing?.(x, y, 56, "#bae6fd", 4, 0.24);
    g?.vfx?.spawnSparks?.(x, y, 10, "#e0f7ff", -Math.PI * 0.5, 1.8, 70, 210);
    g?.events?.emit?.("frost:barricade_spawn", { barricade: bar });
    return bar;
  }

  damageBarricade(bar, dmg, fromPlayer = true) {
    if (!bar || bar.hp <= 0) return { destroyed: false };
    const g = this.game;
    bar.hp -= Math.max(1, Math.round(dmg));
    bar.hitFlash = 0.14;
    g?.vfx?.spawnSparks?.(bar.x, bar.y, 7, "#bae6fd", null, Math.PI * 2, 70, 210);

    if (bar.hp <= 0) {
      const idx = this.barricades.indexOf(bar);
      if (idx >= 0) this.barricades.splice(idx, 1);
      this.stats.barricadesShattered++;

      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + (fxRandom() - 0.5) * 0.4;
        const spd = 160 + fxRandom() * 210;
        this.shards.push({
          x: bar.x, y: bar.y - 6,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
          rot: a, vrot: (fxRandom() - 0.5) * 14,
          size: 6 + fxRandom() * 5, life: 0.42 + fxRandom() * 0.15, maxLife: 0.57,
        });
      }

      if (fromPlayer && g?.player) {
        g.player.energy = Math.min(100, (g.player.energy || 0) + 6);
        window.__STARBLADE_BODY_TEMP__?.state && (window.__STARBLADE_BODY_TEMP__.state.temp = Math.min(100, window.__STARBLADE_BODY_TEMP__.state.temp + 6));
      }
      // 砍碎冰棱路障爆出冰片顺带溅射周围敌人并叠霜！
      for (const e of (g?.enemies || []).slice().reverse()) {
        if (!e || e.hp <= 0) continue;
        if (Math.hypot(e.x - bar.x, e.y - bar.y) <= 98 + (e.r || 16)) {
          const a = Math.atan2(e.y - bar.y, e.x - bar.x);
          g.damageEnemy?.(e, 36, false, Math.cos(a) * 210, Math.sin(a) * 210, false, false, { iceBarricadeShard: true });
          if (e.hp > 0) window.__STARBLADE_FREEZE__?.applyFrost?.(e, 26);
        }
      }

      g?.audio?.playShieldBreak?.();
      g?.hitstop && (g.hitstop = Math.max(g.hitstop, 0.025));
      g?.vfx?.addRing?.(bar.x, bar.y, 92, "#38f2ff", 5, 0.26);
      g?.vfx?.addText?.(bar.x, bar.y - 36, "冰障粉碎!", "#7dd3fc", 16, -42, 0.65);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("starblade:ice-shatter", { detail: { source: "icicle_barricade", x: bar.x, y: bar.y } }));
      }
      g?.events?.emit?.("frost:barricade_shattered", { x: bar.x, y: bar.y, fromPlayer });
      return { destroyed: true };
    }
    g?.audio?.playHit?.(false, 1, { x: bar.x, y: bar.y });
    return { destroyed: false };
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("start", () => this._reset());
    g.events.on("title", () => this._reset());

    // 破冰犀兽翻倒露出腹部时承受严格 2.0x 破绽重伤！
    g.events.on("before:hit", ev => {
      if (!ev?.enemy || typeof ev.damage !== "number") return;
      if (ev.enemy.bellyExposed) {
        ev.damage = Math.round(ev.damage * RHINO_BELLY_DMG_MULT);
        this.stats.bellyHits++;
      }
      // 识破诱灯鱼影子破绽先手抢攻：破隐暴击增伤 +50%！
      if (ev.enemy.type === "frost_angler" && ev.enemy.disguised) {
        ev.damage = Math.round(ev.damage * 1.5);
      }
      // 冰壳寄居蟹正面冰盾完全免疫（必须弹反掀翻或绕后！）
      if (ev.enemy.type === "frost_hermit" && ev.enemy.hasShell && g.player) {
        if (this.isHermitFrontBlocked(ev.enemy, g.player.x, g.player.y)) {
          ev.damage = 0;
          this.stats.hermitBlocks++;
          g.audio?.playPickup?.(false);
          g.vfx?.spawnSparks?.(ev.enemy.x + Math.cos(ev.enemy.angle) * 20, ev.enemy.y + Math.sin(ev.enemy.angle) * 20, 10, "#e0f7ff", ev.enemy.angle, 1.0, 120, 260);
          if (!((ev.enemy._blockTxtAt || 0) > (g.time || 0))) {
            ev.enemy._blockTxtAt = (g.time || 0) + 0.38;
            g.vfx?.addText?.(ev.enemy.x, ev.enemy.y - 44, "正面免疫 · 弹反或绕后!", "#bae6fd", 16, -38, 0.72);
          }
        } else {
          // 绕后或掀翻后打中背部/裸躯 -> 绕后破壳增伤 +35%
          ev.damage = Math.round(ev.damage * 1.35);
        }
      }
    });

    // 弹反冰壳寄居蟹 -> 瞬间掀翻并打飞它的冰壳！
    g.events.on("parry", ({ enemies = [] } = {}) => {
      const p = g.player;
      for (const e of enemies || []) {
        if (e && e.type === "frost_hermit" && e.hasShell) {
          const away = p ? Math.atan2(e.y - p.y, e.x - p.x) : 0;
          this.knockOffHermitShell(e, away, "parry");
        }
      }
    });

    g.events.on("frost:wraith_reveal", () => { this.stats.wraithReveals++; });

    // V0128 提前砍碎冬眠舱 -> 阻止援军出舱，但当场泄漏寒霜冻气云！
    g.events.on("kill", ({ enemy: e } = {}) => {
      if (e && e.type === "cryo_pod" && !e.thawedOut) {
        this.leakCryoPodGas(e.x, e.y, e);
      }
    });

    // 玩家提前识破伪装砍中潜伏中的诱灯鱼 -> 立即破隐并短暂眩晕；绕后命中寄居蟹累积打飞冰壳！
    g.events.on("hit", ev => {
      const e = ev?.enemy;
      const p = g.player;
      if (e && e.type === "frost_angler" && e.disguised && p) {
        this.triggerAnglerAmbush(e, Math.atan2(p.y - e.y, p.x - e.x), true);
      }
      if (e && e.type === "frost_hermit" && e.hasShell && ev.damage > 0 && p) {
        e.shellHp = Math.max(0, (e.shellHp ?? 44) - ev.damage);
        if (e.shellHp <= 0) {
          this.knockOffHermitShell(e, Math.atan2(e.y - p.y, e.x - p.x), "flank");
        }
      }
    });

    // 攻击命中冷凝喷射兵背后储罐 -> 损耗储罐耐久，归零瞬间引爆冰封周围同伴！
    g.events.on("hit", ev => {
      const e = ev?.enemy;
      const p = g.player;
      if (!e || e.type !== "cryo_sprayer" || e.tankExploded || !p) return;
      if (ev?.cause?.cryoTank) return;
      const fromBack = this.isBackHitOnSprayer(e, p.x, p.y);
      if (fromBack) {
        e.tankHp = Math.max(0, (e.tankHp ?? 46) - Math.max(12, ev.damage || 20));
        g.vfx?.spawnSparks?.(e.x - Math.cos(e.angle) * 16, e.y - Math.sin(e.angle) * 16, 10, "#38f2ff", e.angle + Math.PI, 1.1, 90, 240);
        if (e.tankHp <= 0) {
          this.detonateCryoTank(e);
        } else {
          g.vfx?.addText?.(e.x, e.y - 38, "击中背后储罐!", "#ffd166", 14, -36, 0.55);
        }
      }
    });

    // 玩家挥刀砍中冰棱路障 -> 直接砍碎开路！
    g.events.on("slash", ({ player: p, attack, radius }) => {
      if (!p || !this.barricades.length) return;
      const aim = attack?.aim ?? p.aimAngle ?? 0;
      const reach = (radius || 110) + 18;
      const dmg = (attack?.isHeavy ? 52 : 28) * (p.dmgMult || 1);
      for (const bar of this.barricades.slice().reverse()) {
        const d = Math.hypot(bar.x - p.x, bar.y - p.y);
        if (d > reach + bar.r) continue;
        const toBar = Math.atan2(bar.y - p.y, bar.x - p.x);
        let diff = toBar - aim;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) <= 1.25 || d <= bar.r + 32) {
          this.damageBarricade(bar, dmg, true);
        }
      }
    });

    g.events.on("step", ({ dt = 1 / 60 } = {}) => {
      if (g.mode !== "playing") return;
      const p = g.player;

      // 1. 推进垂落中的冰棱 -> 落地变成实体可砍碎路障
      for (let i = this.fallingIcicles.length - 1; i >= 0; i--) {
        const ic = this.fallingIcicles[i];
        ic.t = Math.min(1, ic.t + dt / ic.dur);
        ic.z = ic.startZ * (1 - ic.t * ic.t);
        if (ic.t >= 1) {
          this.fallingIcicles.splice(i, 1);
          // 砸落瞬间如果正好落在玩家脚下，给一次冻气与轻微坠冰伤
          if (p && Math.hypot(p.x - ic.x, p.y - ic.y) <= ICICLE_BARRICADE_RADIUS + (p.r || 15)) {
            g.damagePlayer?.(12, ic.x, ic.y);
            g.events.emit("player:frost_hit", { amount: 18, reason: "icicle_drop" });
          }
          this.spawnBarricade(ic.x, ic.y, { ownerId: ic.ownerId });
        }
      }

      // 1b. 破冰犀兽冰道衰减 + 玩家踩到冰道即刻进入 V0102 冰面滑行惯性与 V0101 寒区 + 精确推进 2.0s 翻倒计时！
      for (let i = this.iceTracks.length - 1; i >= 0; i--) {
        this.iceTracks[i].life -= dt;
        if (this.iceTracks[i].life <= 0) this.iceTracks.splice(i, 1);
      }
      if (p && this.iceTracks.length && this.isPointOnIceTrack(p.x, p.y)) {
        p.onIceSheet = true;
      }
      for (const e of g.enemies || []) {
        if (!e || e.hp <= 0 || !(e.flippedTimer > 0)) continue;
        e.flippedTimer = Math.max(0, e.flippedTimer - dt);
        e.bellyExposed = e.flippedTimer > 0;
        if (e.flippedTimer <= 0) {
          e.bellyExposed = false;
          if (e.state === "flipped") { e.state = "idle"; e.stateTimer = 0.85; }
        }
      }

      // 1c. 霜镜狙击手浮空折射镜衰减 + 狙击冰弹精准在冰墙/冰镜折点反弹转向射向主角！
      for (let i = this.sniperMirrors.length - 1; i >= 0; i--) {
        this.sniperMirrors[i].life -= dt;
        if (this.sniperMirrors[i].life <= 0) this.sniperMirrors.splice(i, 1);
      }
      for (const b of g.bullets || []) {
        if (!b || !b.isFrostSniperShot || !b.sniperBounce || b.sniperBounce.bounced) continue;
        const sb = b.sniperBounce;
        if (Math.hypot(b.x - sb.bx, b.y - sb.by) <= 22) {
          sb.bounced = true;
          const spd = Math.hypot(b.vx || 0, b.vy || 0) || SNIPER_BULLET_SPEED;
          b.x = sb.bx + Math.cos(sb.outAngle) * 10;
          b.y = sb.by + Math.sin(sb.outAngle) * 10;
          b.vx = Math.cos(sb.outAngle) * spd;
          b.vy = Math.sin(sb.outAngle) * spd;
          b.angle = sb.outAngle;
          b._mirrorCd = 0.08;
          this.stats.sniperBounces++;
          g.audio?.playPickup?.(true);
          g.vfx?.addRing?.(sb.bx, sb.by, 44, "#ffd166", 3.5, 0.24);
          g.vfx?.spawnSparks?.(sb.bx, sb.by, 14, "#e0f7ff", sb.outAngle, 0.65, 140, 320);
          g.events?.emit?.("frost:sniper_bounce", { bullet: b, x: sb.bx, y: sb.by, outAngle: sb.outAngle });
        }
      }

      // 1d. 被打飞的寄居蟹冰壳物理翻滚减速
      for (let i = this.droppedShells.length - 1; i >= 0; i--) {
        const sh = this.droppedShells[i];
        sh.x = clamp(sh.x + sh.vx * dt, 40, (g.arenaW || 1600) - 40);
        sh.y = clamp(sh.y + sh.vy * dt, 40, (g.arenaH || 900) - 40);
        sh.vx *= Math.exp(-5.2 * dt);
        sh.vy *= Math.exp(-5.2 * dt);
        sh.rot += sh.vrot * dt;
        sh.vrot *= Math.exp(-5.0 * dt);
        sh.life -= dt;
        if (sh.life <= 0) this.droppedShells.splice(i, 1);
      }

      // 1e. 雪暴幽灵雪雾尾迹生成与衰减（隐身掠过时留丝滑雪雾流线，出手显形时计次）
      for (const e of g.enemies || []) {
        if (!e || e.hp <= 0 || e.type !== "snow_wraith") continue;
        if (fxRandom() < (e.materialized ? 0.55 : 0.34)) {
          this.wraithMists.push({
            x: e.x + (fxRandom() - 0.5) * 14,
            y: e.y + (fxRandom() - 0.5) * 12,
            vx: -(e.vx || 0) * 0.12,
            vy: -(e.vy || 0) * 0.12 - 12,
            r: e.materialized ? 14 : 18 + fxRandom() * 8,
            life: 0.52, maxLife: 0.52,
          });
          if (this.wraithMists.length > 64) this.wraithMists.shift();
        }
      }
      for (let i = this.wraithMists.length - 1; i >= 0; i--) {
        const m = this.wraithMists[i];
        m.x += m.vx * dt; m.y += m.vy * dt;
        m.life -= dt;
        if (m.life <= 0) this.wraithMists.splice(i, 1);
      }

      // 1f. V0128 冬眠舱冻气泄漏云：站在云内持续快速降低玩家体温，同时轻度冻结进入其中的敌人！
      for (let i = this.cryoGasClouds.length - 1; i >= 0; i--) {
        const c = this.cryoGasClouds[i];
        c.life -= dt;
        if (c.life <= 0) {
          this.cryoGasClouds.splice(i, 1);
          continue;
        }
        if (p && Math.hypot(p.x - c.x, p.y - c.y) <= c.r + (p.r || 15)) {
          g.events.emit("player:frost_hit", { amount: CRYO_POD_GAS_COLD_DPS * dt, reason: "cryo_pod_gas" });
        }
        for (const e of g.enemies || []) {
          if (!e || e.hp <= 0 || e.type === "cryo_pod") continue;
          if (Math.hypot(e.x - c.x, e.y - c.y) <= c.r + (e.r || 16)) {
            window.__STARBLADE_FREEZE__?.applyFrost?.(e, 18 * dt);
          }
        }
      }

      // 2. 路障实体阻挡主角、陆行敌人与子弹，并衰减寿命
      for (let i = this.barricades.length - 1; i >= 0; i--) {
        const bar = this.barricades[i];
        bar.life -= dt;
        if (bar.hitFlash > 0) bar.hitFlash = Math.max(0, bar.hitFlash - dt);
        if (bar.life <= 0) {
          this.barricades.splice(i, 1);
          continue;
        }
        // 阻挡玩家走位（腾空下劈/跳板飞跃时不挡）
        if (p && !(p.plungeZ > 12) && !g.world?.hop) {
          resolveCircleBarricadePush(p, bar);
        }
        // 阻挡非漂浮陆行敌人
        for (const e of g.enemies || []) {
          if (!e || e.hp <= 0 || e.floating || e.isBoss) continue;
          resolveCircleBarricadePush(e, bar);
        }
      }

      // 子弹撞到冰棱路障：阻挡并损耗路障耐久
      if (this.barricades.length && Array.isArray(g.bullets)) {
        for (let bi = g.bullets.length - 1; bi >= 0; bi--) {
          const b = g.bullets[bi];
          if (!b) continue;
          for (const bar of this.barricades) {
            if (Math.hypot(b.x - bar.x, b.y - bar.y) <= bar.r + (b.r || 6)) {
              this.stats.bulletsBlocked++;
              if (b.friendly) this.damageBarricade(bar, Math.max(15, b.dmg || 20), true);
              else {
                bar.hitFlash = 0.1;
                g.vfx?.spawnSparks?.(b.x, b.y, 5, "#bae6fd");
              }
              if (!b.pierce) g._removeBullet?.(bi);
              break;
            }
          }
        }
      }

      for (let i = this.shards.length - 1; i >= 0; i--) {
        const s = this.shards[i];
        s.x += s.vx * dt; s.y += s.vy * dt;
        s.vx *= Math.exp(-3.4 * dt); s.vy *= Math.exp(-3.4 * dt);
        s.rot += s.vrot * dt;
        s.life -= dt;
        if (s.life <= 0) this.shards.splice(i, 1);
      }
    });

    g.events.on("draw:ground", ({ ctx }) => {
      if (!ctx || g.mode !== "playing") return;
      this._drawIceTracksAndTelegraphs(ctx);
    });

    g.events.on("draw", ({ ctx, isBloom }) => {
      if (isBloom || !ctx || g.mode !== "playing") return;
      this._drawBarricadesAndIcicles(ctx);
    });

    g.events.on("draw:overlay", ({ ctx }) => {
      if (!ctx || g.mode !== "playing") return;
      this._offerWeakSpots(ctx);
    });
  }

  _drawIceTracksAndTelegraphs(ctx) {
    // 1. 破冰犀兽留下的连续冰道（地面层，带深蓝冰缘与亮白双轨滑光）
    // 0. 诱灯鱼伪装态的「不对劲的巨鱼阴影」（地面层唯一破绽：星尘虽小，地上却伏着带利齿与摆尾的深海怪鱼黑影！）
    const nowT = Number(this.game?.time) || 0;
    for (const e of this.game?.enemies || []) {
      if (!e || e.hp <= 0 || e.type !== "frost_angler" || !e.disguised) continue;
      const wag = Math.sin(nowT * 3.8 + e.x * 0.03) * 4.5;
      ctx.save();
      ctx.translate(e.x - 4, e.y + 12);
      // 怪异而偏大的深海巨口鱼影（与普通星尘圆点光晕截然不同！）
      ctx.fillStyle = "rgba(4, 10, 24, 0.72)";
      ctx.strokeStyle = "rgba(56, 242, 255, 0.26)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(22, -7);
      ctx.lineTo(14, -2);
      ctx.lineTo(22, 2);
      ctx.lineTo(14, 6);
      ctx.lineTo(21, 10);
      ctx.quadraticCurveTo(2, 18, -18, 8);
      ctx.lineTo(-34, 15 + wag);
      ctx.lineTo(-27, 2 + wag * 0.5);
      ctx.lineTo(-35, -11 + wag);
      ctx.lineTo(-17, -6);
      ctx.quadraticCurveTo(0, -17, 22, -7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 影子里隐约透出的一丝幽青锯齿颌光纹
      ctx.strokeStyle = "rgba(125, 211, 252, 0.34)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(12, -5); ctx.lineTo(18, -2); ctx.lineTo(12, 1); ctx.lineTo(18, 5); ctx.lineTo(12, 8);
      ctx.stroke();
      ctx.restore();
    }

    // 0b. 雪暴幽灵群掠过的柔冷雪雾丝带（地面层，不遮挡角色线条）
    if (this.wraithMists.length) {
      ctx.save();
      for (const m of this.wraithMists) {
        const a = clamp(m.life / m.maxLife, 0, 1) * 0.28;
        ctx.fillStyle = `rgba(186, 236, 255, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(m.x, m.y, m.r * 1.45, m.r * 0.62, -0.18, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 0c. V0128 提前碎舱泄漏的低温冻气云（半透明冷雾漩涡 + 虚线寒圈，绝不糊白角色！）
    if (this.cryoGasClouds.length) {
      ctx.save();
      for (const c of this.cryoGasClouds) {
        const fade = clamp(c.life / Math.min(1.0, c.maxLife), 0, 1);
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.globalAlpha = fade;
        const grad = ctx.createRadialGradient(0, 0, 14, 0, 0, c.r);
        grad.addColorStop(0, "rgba(56, 242, 255, 0.30)");
        grad.addColorStop(0.58, "rgba(14, 165, 233, 0.16)");
        grad.addColorStop(1, "rgba(8, 47, 73, 0.02)");
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(0, 0, c.r, 0, Math.PI * 2); ctx.fill();

        // 外缘深墨+亮青虚线警示圈
        ctx.strokeStyle = "rgba(8, 47, 73, 0.72)";
        ctx.lineWidth = 4.2;
        ctx.setLineDash([12, 8]);
        ctx.beginPath(); ctx.arc(0, 0, c.r - 2, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "#38f2ff";
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.arc(0, 0, c.r - 2, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);

        // 三段缓慢旋绕的低温冻气流线
        ctx.strokeStyle = "rgba(224, 248, 255, 0.62)";
        ctx.lineWidth = 2.0;
        for (let k = 0; k < 3; k++) {
          const rot = nowT * 1.4 + c.phase + k * (Math.PI * 2 / 3);
          ctx.beginPath();
          ctx.arc(0, 0, c.r * (0.36 + k * 0.20), rot, rot + 1.15);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    if (this.iceTracks.length) {
      ctx.save();
      for (const seg of this.iceTracks) {
        const a = clamp(seg.life / Math.min(2.0, seg.maxLife), 0, 1);
        ctx.save();
        ctx.translate(seg.x, seg.y);
        ctx.rotate(seg.angle);
        ctx.globalAlpha = a * 0.85;
        ctx.fillStyle = "rgba(56, 189, 248, 0.34)";
        ctx.strokeStyle = "rgba(8, 47, 73, 0.72)";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-22, -seg.r * 0.78, 44, seg.r * 1.56, 10);
        ctx.fill();
        ctx.stroke();
        // 冰面中央高光折纹
        ctx.strokeStyle = "rgba(224, 248, 255, 0.75)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-14, -seg.r * 0.36); ctx.lineTo(14, -seg.r * 0.36);
        ctx.moveTo(-12, seg.r * 0.36); ctx.lineTo(12, seg.r * 0.36);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 2. 破冰犀兽蓄力冲撞直线预警跑道
    for (const e of this.game?.enemies || []) {
      if (!e || e.hp <= 0 || (e.type !== "frost_rhino" && e.type !== "ice_rhino") || e.state !== "windup") continue;
      const ang = e.windupAngle ?? e.angle;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(ang);
      ctx.fillStyle = "rgba(56, 242, 255, 0.14)";
      ctx.strokeStyle = "rgba(255, 209, 102, 0.85)";
      ctx.lineWidth = 2.2;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.roundRect(14, -22, 270, 44, 8);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3. 冷凝喷射兵扇形冻气锥（清晰的霜蓝透明喷雾扇面 + 动态冷气丝带，绝不糊白！）
    const t = Number(this.game?.time) || 0;
    for (const e of this.game?.enemies || []) {
      if (!e || e.hp <= 0 || e.type !== "cryo_sprayer") continue;
      if (e.state !== "spray" && e.state !== "windup") continue;
      const ang = e.angle || 0;
      const range = e.sprayRange || 245;
      const half = e.sprayHalfArc || 0.48;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(ang);
      if (e.state === "windup") {
        ctx.strokeStyle = "rgba(125, 211, 252, 0.72)";
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.arc(0, 0, range, -half, half);
        ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        const grad = ctx.createRadialGradient(18, 0, 8, 18, 0, range);
        grad.addColorStop(0, "rgba(224, 248, 255, 0.52)");
        grad.addColorStop(0.55, "rgba(56, 189, 248, 0.28)");
        grad.addColorStop(1, "rgba(14, 116, 144, 0.04)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.arc(0, 0, range, -half, half);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(125, 211, 252, 0.65)";
        ctx.lineWidth = 2;
        ctx.stroke();

        // 流动冻气波纹与冰晶颗粒线
        ctx.strokeStyle = "rgba(224, 248, 255, 0.62)";
        ctx.lineWidth = 1.6;
        for (let k = 0; k < 4; k++) {
          const frac = ((t * 2.2 + k * 0.25) % 1);
          const rr = 28 + frac * (range - 34);
          ctx.globalAlpha = (1 - frac) * 0.75;
          ctx.beginPath();
          ctx.arc(0, 0, rr, -half * 0.85, half * 0.85);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 4. 霜镜狙击手浮空冰镜棱片 + 整条两段折线预警线（清晰画出 射手 -> 冰墙折射点 -> 玩家折线！）
    for (const m of this.sniperMirrors) {
      const a = clamp(m.life / Math.min(0.6, m.maxLife), 0, 1);
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(Math.atan2(m.ty, m.tx));
      ctx.globalAlpha = a;
      ctx.fillStyle = "rgba(186, 236, 255, 0.62)";
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.roundRect(-m.halfLen, -6, m.halfLen * 2, 12, 4); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-m.halfLen + 10, 0); ctx.lineTo(m.halfLen - 10, 0); ctx.stroke();
      ctx.restore();
    }

    for (const e of this.game?.enemies || []) {
      if (!e || e.hp <= 0 || e.type !== "frost_sniper" || e.state !== "snipe_aim" || !e.snipePlan) continue;
      const pl = e.snipePlan;
      const locked = !!pl.locked;
      const blink = locked ? (0.65 + 0.35 * Math.sin(t * 36)) : 0.78;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.globalAlpha = blink;

      ctx.strokeStyle = "rgba(8, 12, 24, 0.72)";
      ctx.lineWidth = locked ? 6.0 : 4.5;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(pl.bx, pl.by);
      ctx.lineTo(pl.endX, pl.endY);
      ctx.stroke();

      ctx.strokeStyle = locked ? "#ffd166" : "#38f2ff";
      ctx.lineWidth = locked ? 2.8 : 2.2;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(pl.bx, pl.by);
      ctx.stroke();

      ctx.strokeStyle = locked ? "#ff3b5c" : "#ff6b8b";
      ctx.lineWidth = locked ? 3.2 : 2.4;
      ctx.setLineDash(locked ? [] : [12, 6]);
      ctx.beginPath();
      ctx.moveTo(pl.bx, pl.by);
      ctx.lineTo(pl.endX, pl.endY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = locked ? "#ffd166" : "#e0f7ff";
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 2.2;
      const ds = locked ? 9 : 7;
      ctx.beginPath();
      ctx.moveTo(pl.bx, pl.by - ds); ctx.lineTo(pl.bx + ds, pl.by);
      ctx.lineTo(pl.bx, pl.by + ds); ctx.lineTo(pl.bx - ds, pl.by);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  _offerWeakSpots(ctx) {
    const board = this.game?.prompts;
    if (!board) return;
    for (const e of this.game?.enemies || []) {
      if (!e || e.hp <= 0 || !e.bellyExposed) continue;
      const r = e.r || 25;
      const ratio = clamp((e.flippedTimer || 0) / RHINO_FLIP_DURATION, 0, 1);
      board.offer({ kind: "weak", text: `腹部破绽 ${(e.flippedTimer || 0).toFixed(1)} 秒 · 伤×2`, key: `belly${e.id}`, x: e.x, y: e.y - r - 34, color: "#ffd166", ratio });
    }

    // 背后未爆液氮储罐弱点小标（当玩家绕到喷射兵后半区 260px 内时亮起提示！）
    const p = this.game?.player;
    for (const e of this.game?.enemies || []) {
      if (!e || e.hp <= 0 || e.type !== "cryo_sprayer" || e.tankExploded || !p) continue;
      if (Math.hypot(p.x - e.x, p.y - e.y) > 260) continue;
      const ratio = clamp((e.tankHp ?? 46) / (e.tankMaxHp || 46), 0, 1);
      board.offer({ kind: "weak", text: "背后储罐 · 打爆冰封", key: `tank${e.id}`, x: e.x - Math.cos(e.angle || 0) * 20, y: e.y - Math.sin(e.angle || 0) * 20 - 28, color: "#bae6fd", ratio });
    }

    // 无壳寄居蟹惊慌抢壳状态标（清晰传达“壳被打飞后去抢别人的壳”！）
    for (const e of this.game?.enemies || []) {
      if (!e || e.hp <= 0 || e.type !== "frost_hermit" || e.hasShell) continue;
      board.offer({ kind: "weak", text: "无壳 · 抢壳中!", key: `shell${e.id}`, x: e.x, y: e.y - (e.r || 24) - 34, color: "#ffd1b3" });
    }

    // V0128 冬眠舱解冻倒计时铭牌与进度条（清晰提示提前砍碎可阻断出兵！）
    for (const e of this.game?.enemies || []) {
      if (!e || e.hp <= 0 || e.type !== "cryo_pod" || e.thawedOut) continue;
      const dur = e.thawDuration || CRYO_POD_THAW_SEC;
      const rem = clamp(e.thawTimer ?? dur, 0, dur);
      const ratio = clamp(rem / dur, 0, 1);
      const urgent = rem <= 2.0;
      const top = e.y - (e.r || 26) - 24, color = urgent ? "#ffd166" : "#bae6fd";
      board.offer({ kind: "weak", text: `冬眠舱 解冻 ${rem.toFixed(1)} 秒 · 砍碎截停`, key: `pod${e.id}`, x: e.x, y: top - 18, color });
      // 每个舱自己的倒计时条一直在，字只给最近的那个
      ctx.save();
      ctx.fillStyle = "#070e20ef";
      ctx.fillRect(e.x - POD_BAR / 2 - 2, top - 2, POD_BAR + 4, 7);
      ctx.fillStyle = urgent ? "#ff4d6d" : "#38f2ff";
      ctx.fillRect(e.x - POD_BAR / 2, top, POD_BAR * ratio, 3);
      ctx.restore();
    }

    // 冻气泄漏云浮标提示
    for (const c of this.cryoGasClouds) {
      if (!p || Math.hypot(p.x - c.x, p.y - c.y) > c.r + CLOUD_HINT_MARGIN) continue;
      board.offer({ kind: "weak", text: `冻气泄漏 ${c.life.toFixed(1)} 秒 · 体温急降`, key: "cryo-gas", x: c.x, y: c.y - c.r * 0.72, color: "#bae6fd" });
    }
  }

  _drawBarricadesAndIcicles(ctx) {
    // 1. 落地成型的三簇晶体冰棱路障（深蓝漫改粗描边 + 冰蓝折面高光 + 破损裂纹）
    for (const bar of this.barricades) {
      const hpRatio = clamp(bar.hp / bar.maxHp, 0, 1);
      ctx.save();
      ctx.translate(bar.x, bar.y);

      // 地面底座暗冰影圈（明确标示不可通行的碰撞半径）
      ctx.fillStyle = "rgba(4, 18, 34, 0.52)";
      ctx.strokeStyle = "rgba(125, 211, 252, 0.55)";
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(0, 6, bar.r, bar.r * 0.62, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      for (const sp of bar.spikes) {
        ctx.save();
        ctx.translate(sp.ox, sp.oy);
        ctx.rotate(sp.lean);
        ctx.beginPath();
        ctx.moveTo(-sp.w, 4);
        ctx.lineTo(-sp.w * 0.65, -sp.h * 0.62);
        ctx.lineTo(0, -sp.h);
        ctx.lineTo(sp.w * 0.72, -sp.h * 0.54);
        ctx.lineTo(sp.w, 4);
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, -sp.h, 0, 6);
        grad.addColorStop(0, bar.hitFlash > 0 ? "#ffffff" : "#e0f7ff");
        grad.addColorStop(0.5, "#38bdf8");
        grad.addColorStop(1, "#0c4a6e");
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = "#082f49";
        ctx.lineWidth = 3.2;
        ctx.stroke();

        // 左侧锋利折面反光条
        ctx.fillStyle = "rgba(255, 255, 255, 0.58)";
        ctx.beginPath();
        ctx.moveTo(-sp.w * 0.55, 1);
        ctx.lineTo(-sp.w * 0.45, -sp.h * 0.58);
        ctx.lineTo(0, -sp.h + 2);
        ctx.lineTo(-1, 1);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 受损时显示裂痕与迷你血条
      if (hpRatio < 0.99) {
        ctx.fillStyle = "rgba(6, 16, 28, 0.85)";
        ctx.fillRect(-18, 16, 36, 4.5);
        ctx.fillStyle = "#38f2ff";
        ctx.fillRect(-17, 17, 34 * hpRatio, 2.5);
      }
      ctx.restore();
    }

    // 2. 正在下坠的冰棱尖刺 + 地面落点预警圈
    for (const ic of this.fallingIcicles) {
      ctx.save();
      ctx.translate(ic.x, ic.y);
      const warnR = ICICLE_BARRICADE_RADIUS * (0.55 + ic.t * 0.55);
      ctx.strokeStyle = "#38f2ff";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.ellipse(0, 4, warnR, warnR * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);

      ctx.translate(0, -ic.z);
      ctx.beginPath();
      ctx.moveTo(0, 12); ctx.lineTo(7, -14); ctx.lineTo(0, -24); ctx.lineTo(-7, -14);
      ctx.closePath();
      ctx.fillStyle = "#bae6fd";
      ctx.fill();
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    // 3b. 被打飞滚落在地上的寄居蟹冰壳
    for (const sh of this.droppedShells) {
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.beginPath();
      ctx.moveTo(-16, 4); ctx.lineTo(-11, -12); ctx.lineTo(4, -14); ctx.lineTo(15, -4); ctx.lineTo(12, 10); ctx.lineTo(-6, 12);
      ctx.closePath();
      ctx.fillStyle = "rgba(125, 211, 252, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 3.0;
      ctx.stroke();
      ctx.strokeStyle = "#e0f7ff";
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(8, -4); ctx.moveTo(-6, 4); ctx.lineTo(7, 2); ctx.stroke();
      ctx.restore();
    }

    // 3. 砍碎冰障飞散冰片
    for (const s of this.shards) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.globalAlpha = clamp(s.life / s.maxLife, 0, 1);
      ctx.beginPath();
      ctx.moveTo(s.size * 1.3, 0); ctx.lineTo(-s.size * 0.5, -s.size * 0.55);
      ctx.lineTo(-s.size * 0.85, 0); ctx.lineTo(-s.size * 0.5, s.size * 0.55);
      ctx.closePath();
      ctx.fillStyle = "#bae6fd";
      ctx.fill();
      ctx.strokeStyle = "#082f49";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }
  }

  getDiagnostics() {
    return {
      fallingIcicles: this.fallingIcicles.length,
      barricadeCount: this.barricades.length,
      iceTrackCount: this.iceTracks.length,
      cryoGasCount: this.cryoGasClouds.length,
      stats: { ...this.stats },
    };
  }
}
