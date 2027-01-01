import { beginTechnique, advanceTechnique, endTechnique } from "./content/lord-techniques.js";
import { planBlink } from "./content/assassin.js";
import { prepareSpread, fireSpread } from "./content/spread.js";
import { updateShooter } from "./content/shooter.js";
import { random, fxRandom } from "./rng.js";
import { registry, unit } from "./registry.js";
// Starblade 2.0 Enemy Archetypes (8 enemies), Elite Affixes, 10-Stage Campaign,
// Tactical Arena Terrain (Pillars & Volatile Barrels), Stage 5 Twin Mid-Boss & Stage 10 Apex Boss.

export const STAGES = [
  {
    name: "霓虹裂隙",
    sub: "第 1 关",
    desc: "热身斩杀 · 砍爆发光油桶可触发连锁范围爆炸",
    layout: "open_barrels",
    waves: [
      [{ type: "rusher", n: 4 }, { type: "shooter", n: 2 }],
      [{ type: "rusher", n: 5 }, { type: "shooter", n: 3 }],
    ],
  },
  {
    name: "脉冲回廊",
    sub: "第 2 关",
    desc: "散射炮台登场 · 善用掩体柱挡弹或将怪撞柱粉碎",
    layout: "twin_pillars",
    waves: [
      [{ type: "rusher", n: 4 }, { type: "spread", n: 2 }, { type: "shooter", n: 2 }],
      [{ type: "rusher", n: 5 }, { type: "spread", n: 3 }, { type: "shooter", n: 2 }],
    ],
  },
  {
    name: "爆裂暗谷",
    sub: "第 3 关",
    desc: "自爆星雷蜂与幻影刺客潜入 · 把自爆蜂轰回敌群引爆！",
    layout: "furnace",
    waves: [
      [{ type: "bomber", n: 3 }, { type: "assassin", n: 2 }, { type: "rusher", n: 4 }],
      [{ type: "bomber", n: 4 }, { type: "assassin", n: 2 }, { type: "spread", n: 2 }],
    ],
  },
  {
    name: "轨道狙击阵",
    sub: "第 4 关",
    desc: "轨道狙击手锁定 · 躲在柱后，或用太刀把金红狙击弹劈回去反杀！",
    layout: "quad_cover",
    waves: [
      [{ type: "sniper", n: 2 }, { type: "warden", n: 1 }, { type: "rusher", n: 4 }],
      [{ type: "sniper", n: 3 }, { type: "warden", n: 1 }, { type: "assassin", n: 2 }, { type: "shooter", n: 2 }],
    ],
  },
  {
    name: "双影圣殿",
    sub: "第 5 关 · 中途首领",
    desc: "双子棱镜刺客 · 看破突袭或狙击破防；击杀一人后另一人将狂暴！",
    layout: "boss_pillars",
    boss: true,
    bossName: "双子棱镜刺客",
    waves: [[{ type: "twin_a", n: 1 }, { type: "twin_b", n: 1 }]],
  },
  {
    name: "蜂巢星港",
    sub: "第 6 关",
    desc: "蜂巢召唤体登场 · 优先斩杀紫色母体阻止源源不断的无人机！",
    layout: "twin_pillars",
    waves: [
      [{ type: "summoner", n: 1 }, { type: "rusher", n: 4 }, { type: "spread", n: 2 }, { type: "bomber", n: 2 }],
      [{ type: "summoner", n: 2 }, { type: "sniper", n: 2 }, { type: "assassin", n: 2 }, { type: "rusher", n: 3 }],
    ],
  },
  {
    name: "棱镜堡垒",
    sub: "第 7 关",
    desc: "重装防线与双狙压制 · 借助掩体逐个击破",
    layout: "quad_cover",
    waves: [
      [{ type: "warden", n: 2 }, { type: "sniper", n: 2 }, { type: "shooter", n: 3 }],
      [{ type: "warden", n: 2 }, { type: "assassin", n: 3 }, { type: "spread", n: 3 }],
    ],
  },
  {
    name: "熔炉核心",
    sub: "第 8 关",
    desc: "高压自爆潮 · 善用油桶与自爆蜂制造连锁大清屏！",
    layout: "furnace",
    waves: [
      [{ type: "bomber", n: 5 }, { type: "summoner", n: 1 }, { type: "warden", n: 1 }, { type: "rusher", n: 4 }],
      [{ type: "bomber", n: 5 }, { type: "summoner", n: 2 }, { type: "sniper", n: 2 }, { type: "assassin", n: 2 }],
    ],
  },
  {
    name: "终焉回廊",
    sub: "第 9 关",
    desc: "精英混编死斗 · 攒满星核，用 Q 大招迎战最终王座！",
    layout: "cross_arena",
    waves: [
      [{ type: "warden", n: 2 }, { type: "sniper", n: 2 }, { type: "summoner", n: 1 }, { type: "assassin", n: 3 }],
      [{ type: "warden", n: 2 }, { type: "sniper", n: 3 }, { type: "bomber", n: 4 }, { type: "spread", n: 3 }],
    ],
  },
  {
    name: "星渊王座",
    sub: "第 10 关 · 最终首领",
    desc: "星渊巨像 · 看破金色光球或红光冲锋打入 2.5× 破防易伤！",
    layout: "boss_pillars",
    boss: true,
    bossName: "星渊巨像",
    waves: [[{ type: "boss", n: 1 }]],
  },
];

export const ELITE_AFFIXES = registry.affixes.all;
const retroAffixes = ELITE_AFFIXES.filter(a => !a.icon);
const warmAffixes = ELITE_AFFIXES.filter(a => a.element !== "ice"); // 不冷的地方，精英不会带冰系词缀

export function createStageTerrain(layout, arenaW, arenaH) {
  const cx = arenaW * 0.5;
  const cy = arenaH * 0.5;
  const pillars = [];
  const barrels = [];

  const addPillar = (x, y, r = 34) => pillars.push({ x, y, r, hitFlash: 0 });
  const addBarrel = (x, y) => barrels.push({
    id: random().toString(36).slice(2),
    x, y, r: 19, hp: 20, maxHp: 20, hitFlash: 0,
  });

  registry.terrain.get(layout)?.build({ cx, cy, addPillar, addBarrel, pillars, barrels });
  return { pillars, barrels };
}

export function createEnemy(type, x, y, scale = 1, opts = {}) {
  const spdMult = opts.speedMult || 1;
  const base = {
    id: random().toString(36).slice(2),
    type, x, y,
    vx: 0, vy: 0,
    angle: 0,
    hitFlash: 0,
    chillTimer: 0,
    burnTimer: 0,
    stunTimer: 0,
    state: "idle",
    stateTimer: 0.4 + random() * 0.5,
    windupAngle: 0,
    targetX: x, targetY: y,
    knockImmune: false,
    score: 100,
    shardDrop: 2,
    isBoss: false,
    elite: false,
    affix: null,
    affixTimer: 2.6 + random() * 1.4,
    mini: !!opts.mini,
  };

  const definition = unit(type);
  if (!definition) throw new Error("Unregistered unit: " + type);
  const e = definition.create({ base, scale, spdMult, opts, type });

  // Apply Elite Affix if requested (non-boss, non-mini)
  if ((opts.elite || opts.affixId) && !e.isBoss && !e.mini) {
    const pool = opts.retroV1 ? retroAffixes : opts.warm ? warmAffixes : ELITE_AFFIXES;
    const affix = (opts.affixId && ELITE_AFFIXES.find(a => a.id === opts.affixId))
      || pool[Math.floor(random() * pool.length)];
    e.elite = true;
    e.affix = affix;
    if (affix.id === "ice_armor") e.armorHits = 3;
    e.hp = Math.round(e.hp * 1.75);
    e.maxHp = e.hp;
    e.r = Math.round(e.r * 1.14);
    e.score = Math.round(e.score * 2.5);
    e.shardDrop = Math.round(e.shardDrop * 3.2);
    if (affix.id === "frenzied") e.speed *= 1.32;
    if (affix.id === "zero_aura") e.affixTimer = 1.6;
    if (affix.id === "snowblind") e.affixTimer = 1.1;
  }

  return e;
}

export function spawnWaveEnemies(entries, arenaW, arenaH, player, scale = 1, opts = {}) {
  const list = [];
  const pillars = opts.pillars || [];
  const eliteChance = opts.eliteChance || 0;
  const speedMult = opts.speedMult || 1;
  let elitesSpawned = 0;

  for (const entry of entries) {
    for (let i = 0; i < entry.n; i++) {
      let x = arenaW * 0.5, y = arenaH * 0.30;
      if (entry.type === "twin_a") {
        x = arenaW * 0.33; y = arenaH * 0.30;
      } else if (entry.type === "twin_b") {
        x = arenaW * 0.67; y = arenaH * 0.30;
      } else if (entry.type === "carrier") {
        x = arenaW * 0.50; y = arenaH * 0.25;
      } else if (entry.type !== "boss") {
        for (let tries = 0; tries < 28; tries++) {
          const margin = 95;
          x = margin + random() * (arenaW - margin * 2);
          y = margin + random() * (arenaH - margin * 2);
          const farPlayer = Math.hypot(x - player.x, y - player.y) > 265;
          const clearPillar = pillars.every(pl => Math.hypot(x - pl.x, y - pl.y) > pl.r + 48);
          if (farPlayer && clearPillar) break;
        }
      }
      const makeElite = !entry.type.startsWith("twin") && entry.type !== "boss" && entry.type !== "carrier" && elitesSpawned < 2 && random() < eliteChance;
      if (makeElite) elitesSpawned++;
      list.push(createEnemy(entry.type, x, y, scale, { elite: makeElite, speedMult, retroV1: opts.retroV1 }));
    }
  }
  return list;
}

export function updateEnemyAI(e, dt, g) {
  // Taunt target override from Holo Decoy upgrade!
  let target = g.player;
  if (!e.isBoss && g.decoys && g.decoys.length > 0) {
    let bestD = 380;
    for (const dec of g.decoys) {
      const dd = Math.hypot(dec.x - e.x, dec.y - e.y);
      if (dd < bestD) { bestD = dd; target = dec; }
    }
  }

  const dx = target.x - e.x, dy = target.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const toPlayer = Math.atan2(dy, dx);
  const chillMult = e.freezeStage >= 3 ? 0 : e.freezeStage === 2 ? 0.28 : (e.chillTimer > 0 || e.freezeStage === 1) ? 0.56 : 1;
  const frenzyMult = (e.affix?.id === "frenzied" ? 1.28 : 1) * (e.led ? 1.18 : 1) * (e.revengeTime > 0 ? 1.35 : 1);

  if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
  if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - dt);
  if (e.frozen) {
    if (!e.bowlingActive) {
      e.vx *= Math.exp(-10 * dt);
      e.vy *= Math.exp(-10 * dt);
    }
    return;
  }
  if (e.burnTimer > 0) {
    e.burnTimer = Math.max(0, e.burnTimer - dt);
    if (fxRandom() < 0.25) g.vfx.spawnSparks(e.x, e.y, 1, "#f97316", -Math.PI * 0.5, 1.5, 30, 90);
  }

  // Voltaic Elite periodic electric shock ring
  if (e.elite && e.affix?.id === "voltaic" && e.stunTimer <= 0) {
    e.affixTimer -= dt;
    if (e.affixTimer <= 0) {
      e.affixTimer = 3.6;
      g.vfx.addRing(e.x, e.y, 130, "#38f2ff", 4, 0.35);
      g.audio.playLightning();
      if (Math.hypot(g.player.x - e.x, g.player.y - e.y) < 126) {
        g.damagePlayer(12, e.x, e.y);
      }
    }
  }

  if (e.stunTimer > 0) {
    e.stunTimer = Math.max(0, e.stunTimer - dt);
    e.vx *= Math.exp(-7 * dt);
    e.vy *= Math.exp(-7 * dt);
    return;
  }

  const update = unit(e.type)?.update;
  if (update) {
    e.stateTimer -= dt * chillMult * frenzyMult;
    update(e, dt, g, { dx, dy, dist, toPlayer, chillMult, frenzyMult });
    return;
  }
  if (e.isTwinBoss) {
    updateTwinBossAI(e, dt, g, dx, dy, dist, toPlayer);
    return;
  }
  if (e.isCarrier) {
    updateCarrierAI(e, dt, g, dx, dy, dist, toPlayer);
    return;
  }
  if (e.isBoss) {
    updateBossAI(e, dt, g, dx, dy, dist, toPlayer);
    return;
  }

  e.stateTimer -= dt * chillMult * frenzyMult;

  if (e.type === "bomber") {
    if (e.state === "idle") {
      e.angle = toPlayer;
      e.vx += (Math.cos(toPlayer) * e.speed * chillMult - e.vx) * Math.min(1, dt * 6.5);
      e.vy += (Math.sin(toPlayer) * e.speed * chillMult - e.vy) * Math.min(1, dt * 6.5);
      if (dist < 130) {
        e.state = "arming";
        e.stateTimer = 0.78;
        e.armTimer = 0.78;
      }
    } else if (e.state === "arming") {
      e.angle += dt * 10;
      e.vx *= Math.exp(-3.5 * dt);
      e.vy *= Math.exp(-3.5 * dt);
      if (e.stateTimer <= 0) {
        g.detonateBomber(e, false);
      }
    }
    return;
  }

  if (e.type === "shooter" && !g.retroV1) {
    updateShooter(e, dt, g, target, dist, toPlayer, chillMult);
    return;
  }
  if (e.type === "shooter" || e.type === "spread") {
    e.angle = toPlayer;
    const desired = e.type === "spread" ? 310 : 340;
    const moveDir = dist < desired - 60 ? -1 : dist > desired + 60 ? 1 : 0;
    const strafe = Math.sin(g.time * 1.4 + e.x * 0.01) * 0.55;
    const tvx = (Math.cos(toPlayer) * moveDir - Math.sin(toPlayer) * strafe) * e.speed * chillMult;
    const tvy = (Math.sin(toPlayer) * moveDir + Math.cos(toPlayer) * strafe) * e.speed * chillMult;
    e.vx += (tvx - e.vx) * Math.min(1, dt * 5);
    e.vy += (tvy - e.vy) * Math.min(1, dt * 5);

    if (e.state === "idle" && e.stateTimer <= 0) {
      e.state = "windup";
      e.stateTimer = e.type === "spread" ? 0.55 : 0.48;
      if (e.type === "spread") prepareSpread(e, g);
      e.windupAngle = toPlayer;
    } else if (e.state === "windup" && e.stateTimer <= 0) {
      e.state = "idle";
      e.stateTimer = e.type === "spread" ? 1.75 : 1.45;
      g.audio.playEnemyShoot();
      if (e.type === "shooter") {
        g.spawnBullet(e.x, e.y, toPlayer, 395, 13, "#ff9f1c", 7.5, false);
      } else {
        fireSpread(e, g, toPlayer);
      }
    }
    return;
  }

  if (e.type === "sniper") {
    e.angle = e.state === "snipe_aim" ? e.windupAngle : toPlayer;
    if (e.state === "idle") {
      const desired = 470;
      const moveDir = dist < desired - 70 ? -1 : dist > desired + 80 ? 1 : 0;
      const strafe = Math.cos(g.time * 1.1 + e.y * 0.01) * 0.6;
      e.vx += ((Math.cos(toPlayer) * moveDir - Math.sin(toPlayer) * strafe) * e.speed * chillMult - e.vx) * Math.min(1, dt * 4.5);
      e.vy += ((Math.sin(toPlayer) * moveDir + Math.cos(toPlayer) * strafe) * e.speed * chillMult - e.vy) * Math.min(1, dt * 4.5);
      if (e.stateTimer <= 0) {
        e.state = "snipe_aim";
        e.stateTimer = 1.05;
        e.windupAngle = toPlayer;
      }
    } else if (e.state === "snipe_aim") {
      e.vx *= Math.exp(-8 * dt);
      e.vy *= Math.exp(-8 * dt);
      if (e.stateTimer > 0.30) {
        let diff = toPlayer - e.windupAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        e.windupAngle += diff * Math.min(1, dt * 5.8);
      }
      if (e.stateTimer <= 0) {
        e.state = "idle";
        e.stateTimer = 2.05;
        g.audio.playLaser();
        // Fires ultra-fast high-value parryable rail slug!
        g.spawnBullet(e.x + Math.cos(e.windupAngle) * 20, e.y + Math.sin(e.windupAngle) * 20, e.windupAngle, 860, 18, "#f5c451", 9, false, true);
        g.vfx.spawnSparks(e.x, e.y, 10, "#38bdf8", e.windupAngle, 0.45, 160, 380);
      }
    }
    return;
  }

  if (e.type === "summoner") {
    e.angle = toPlayer;
    const desired = 380;
    const moveDir = dist < desired - 60 ? -1 : dist > desired + 60 ? 1 : 0;
    e.vx += (Math.cos(toPlayer) * moveDir * e.speed * chillMult - e.vx) * Math.min(1, dt * 3.5);
    e.vy += (Math.sin(toPlayer) * moveDir * e.speed * chillMult - e.vy) * Math.min(1, dt * 3.5);

    if (e.state === "idle" && e.stateTimer <= 0) {
      e.state = "summon_windup";
      e.stateTimer = 0.85;
    } else if (e.state === "summon_windup") {
      e.vx *= Math.exp(-8 * dt); e.vy *= Math.exp(-8 * dt);
      if (e.stateTimer <= 0) {
        e.state = "idle";
        e.stateTimer = 4.2;
        g.vfx.addRing(e.x, e.y, 120, "#a855f7", 5, 0.35);
        g.audio.playEnemyShoot();
        // Spawn up to 2 mini rushers if battlefield isn't saturated
        if (g.enemies.length < 15) {
          for (let k = -1; k <= 1; k += 2) {
            const sx = Math.max(70, Math.min(g.arenaW - 70, e.x + Math.cos(toPlayer + k * 0.9) * 54));
            const sy = Math.max(70, Math.min(g.arenaH - 70, e.y + Math.sin(toPlayer + k * 0.9) * 54));
            g.enemies.push(createEnemy("rusher", sx, sy, 0.85, { mini: true, speedMult: g.difficulty.speedMult }));
            g.vfx.addRing(sx, sy, 42, "#c084fc", 3, 0.25);
          }
        } else {
          // If capped, fire 4 violet orbs instead
          for (let k = 0; k < 4; k++) {
            g.spawnBullet(e.x, e.y, toPlayer + (k * Math.PI) / 2, 310, 13, "#c084fc", 7.5, false);
          }
        }
      }
    }
    return;
  }

  if (e.type === "assassin") {
    if (e.state === "idle") {
      e.angle = toPlayer;
      e.vx += (Math.cos(toPlayer) * e.speed * chillMult - e.vx) * Math.min(1, dt * 6);
      e.vy += (Math.sin(toPlayer) * e.speed * chillMult - e.vy) * Math.min(1, dt * 6);
      if (e.stateTimer <= 0) {
        planBlink(e, target, g);
        e.state = "telegraph";
        e.stateTimer = 0.58;
        e.vx *= 0.1; e.vy *= 0.1;
      }
    } else if (e.state === "telegraph") {
      e.vx *= Math.exp(-10 * dt);
      e.vy *= Math.exp(-10 * dt);
      if (e.stateTimer <= 0) {
        g.vfx.addRing(e.x, e.y, 44, "#c084fc", 3, 0.22);
        e.x = e.targetX;
        e.y = e.targetY;
        g.vfx.addRing(e.x, e.y, 58, "#c084fc", 4, 0.25);
        g.vfx.spawnSparks(e.x, e.y, 12, "#c084fc");
        e.windupAngle = Math.atan2(target.y - e.y, target.x - e.x);
        e.angle = e.windupAngle;
        e.state = "windup";
        e.stateTimer = 0.34;
      }
    } else if (e.state === "windup") {
      e.angle = e.windupAngle;
      if (e.stateTimer <= 0) {
        e.state = "lunge";
        e.stateTimer = 0.26;
        e.vx = Math.cos(e.windupAngle) * 690 * chillMult;
        e.vy = Math.sin(e.windupAngle) * 690 * chillMult;
        g.vfx.addSlash({ foe: true, x: e.x, y: e.y, angle: e.windupAngle, arc: 1.7, radius: 56, color: "#c084fc", core: "#ffffff", width: 18, life: 0.16 });
      }
    } else if (e.state === "lunge" && e.stateTimer <= 0) {
      e.state = "idle";
      e.stateTimer = 1.35;
    }
    return;
  }

  if (e.type === "warden") {
    e.angle = toPlayer;
    if (e.state === "idle") {
      e.vx += (Math.cos(toPlayer) * e.speed * chillMult - e.vx) * Math.min(1, dt * 4);
      e.vy += (Math.sin(toPlayer) * e.speed * chillMult - e.vy) * Math.min(1, dt * 4);
      if (e.stateTimer <= 0) {
        e.state = "aim";
        e.stateTimer = 0.9;
        e.windupAngle = toPlayer;
      }
    } else if (e.state === "aim") {
      e.vx *= Math.exp(-8 * dt);
      e.vy *= Math.exp(-8 * dt);
      if (e.stateTimer > 0.32) {
        let diff = toPlayer - e.windupAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        e.windupAngle += diff * Math.min(1, dt * 4.5);
      }
      e.angle = e.windupAngle;
      if (e.stateTimer <= 0) {
        e.state = "idle";
        e.stateTimer = 1.85;
        g.fireEnemyLaser(e.x, e.y, e.windupAngle, "#ff3b6b", 22, 18);
      }
    }
  }
}

function hasHeatBossMod(g, id) {
  return typeof window !== "undefined" && !!window.__STARBLADE_HEAT__?.isBossMoveActive?.(id);
}

// Stage 5 Mid-Boss: TWIN PHANTOMS (Blade Twin + Rail Twin)
function updateTwinBossAI(b, dt, g, dx, dy, dist, toPlayer) {
  // Check if sibling fell -> enter ENRAGED OVERDRIVE!
  if (!b.enraged) {
    const siblingAlive = g.enemies.some(o => o !== b && o.isTwinBoss && o.hp > 0);
    if (!siblingAlive) {
      b.enraged = true;
      b.phase = 2;
      b.hp = Math.min(b.maxHp, b.hp + Math.round(b.maxHp * 0.16));
      g.audio.playBossRoar();
      g.vfx.addRing(b.x, b.y, 240, "#f5c451", 8, 0.5);
      g.vfx.addFlash("#c084fc", 0.28, 0.18);
      g.vfx.addText(b.x, b.y - 54, "双影共鸣 · 狂暴形态!", "#f5c451", 24, -36, 1.3);
    }
  }

  if (b.staggerTimer > 0) {
    b.staggerTimer = Math.max(0, b.staggerTimer - dt);
    b.vx *= Math.exp(-8 * dt);
    b.vy *= Math.exp(-8 * dt);
    return;
  }

  const pace = b.enraged ? 1.34 : 1.0;
  b.stateTimer -= dt * pace;

  if (b.state === "idle") {
    b.angle = toPlayer;
    const prefDist = b.twinRole === "blade" ? 210 : 380;
    const moveDir = dist < prefDist - 55 ? -1 : dist > prefDist + 55 ? 1 : 0;
    const strafe = (b.twinRole === "blade" ? 1 : -1) * 0.8;
    b.vx += ((Math.cos(toPlayer) * moveDir - Math.sin(toPlayer) * strafe) * b.speed - b.vx) * Math.min(1, dt * 5);
    b.vy += ((Math.sin(toPlayer) * moveDir + Math.cos(toPlayer) * strafe) * b.speed - b.vy) * Math.min(1, dt * 5);

    if (b.stateTimer <= 0) {
      const patterns = b.twinRole === "blade"
        ? ["blinkSlash", "fanBurst", "charge"]
        : ["railSnipe", "fanBurst", "charge"];
      const next = patterns[b.patternIdx % patterns.length];
      b.patternIdx++;
      if (next === "blinkSlash") {
        const side = random() < 0.5 ? 1 : -1;
        b.targetX = Math.max(80, Math.min(g.arenaW - 80, g.player.x + Math.cos(toPlayer + side * 1.4) * 145));
        b.targetY = Math.max(80, Math.min(g.arenaH - 80, g.player.y + Math.sin(toPlayer + side * 1.4) * 145));
        b.state = "telegraph";
        b.stateTimer = 0.55;
      } else if (next === "fanBurst") {
        b.state = "fanWindup";
        b.stateTimer = 0.45;
        b.windupAngle = toPlayer;
      } else if (next === "railSnipe") {
        b.state = "snipe_aim";
        b.stateTimer = 0.92;
        b.windupAngle = toPlayer;
      } else {
        b.state = "chargeWindup";
        b.stateTimer = 0.58;
        b.windupAngle = toPlayer;
      }
    }
    return;
  }

  if (b.state === "telegraph") {
    b.vx *= Math.exp(-9 * dt); b.vy *= Math.exp(-9 * dt);
    if (b.stateTimer <= 0) {
      g.vfx.addRing(b.x, b.y, 58, b.color, 4, 0.25);
      b.x = b.targetX; b.y = b.targetY;
      g.vfx.addRing(b.x, b.y, 74, b.color, 5, 0.28);
      b.windupAngle = Math.atan2(g.player.y - b.y, g.player.x - b.x);
      b.angle = b.windupAngle;
      b.state = "chargeWindup";
      b.stateTimer = 0.36;
    }
    return;
  }

  if (b.state === "chargeWindup") {
    b.vx *= Math.exp(-10 * dt); b.vy *= Math.exp(-10 * dt);
    if (b.stateTimer > 0.18) b.windupAngle = toPlayer;
    b.angle = b.windupAngle;
    if (b.stateTimer <= 0) {
      b.state = "lunge";
      b.stateTimer = 0.34;
      b.vx = Math.cos(b.windupAngle) * 840;
      b.vy = Math.sin(b.windupAngle) * 840;
      g.audio.playDash(false);
      g.vfx.addSlash({ foe: true, x: b.x, y: b.y, angle: b.windupAngle, arc: 1.9, radius: 74, color: b.color, core: "#ffffff", width: 22, life: 0.2 });
    }
    return;
  }

  if (b.state === "lunge") {
    if (fxRandom() < 0.7) g.vfx.spawnSparks(b.x, b.y, 2, b.color, b.windupAngle + Math.PI, 0.8, 120, 260);
    if (b.stateTimer <= 0) {
      b.state = "idle";
      b.stateTimer = b.enraged ? 0.65 : 1.05;
    }
    return;
  }

  if (b.state === "fanWindup") {
    b.vx *= Math.exp(-8 * dt); b.vy *= Math.exp(-8 * dt);
    b.angle = toPlayer;
    if (b.stateTimer <= 0) {
      g.audio.playEnemyShoot();
      const spiralMod = hasHeatBossMod(g, "boss_spiral_vortex");
      const n = (b.enraged ? 7 : 5) + (spiralMod ? 2 : 0);
      for (let i = 0; i < n; i++) {
        const a = toPlayer + (i - (n - 1) / 2) * 0.16;
        const isGold = i === Math.floor(n / 2) || (spiralMod && (i === 0 || i === n - 1));
        g.spawnBullet(b.x, b.y, a, isGold ? 410 : 350, 14, isGold ? "#f5c451" : b.color, isGold ? 9.5 : 7.5, false, isGold);
      }
      if (spiralMod) b.__heatBossModsFired = (b.__heatBossModsFired || 0) + 1;
      b.state = "idle";
      b.stateTimer = b.enraged ? 0.8 : 1.25;
    }
    return;
  }

  if (b.state === "snipe_aim") {
    b.vx *= Math.exp(-8 * dt); b.vy *= Math.exp(-8 * dt);
    if (b.stateTimer > 0.24) {
      let diff = toPlayer - b.windupAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      b.windupAngle += diff * Math.min(1, dt * 6);
    }
    b.angle = b.windupAngle;
    if (b.stateTimer <= 0) {
      g.audio.playLaser();
      const spiralMod = hasHeatBossMod(g, "boss_spiral_vortex");
      const shots = (b.enraged ? 3 : 1) + (spiralMod ? 2 : 0);
      for (let k = 0; k < shots; k++) {
        const off = (k - (shots - 1) / 2) * 0.12;
        g.spawnBullet(b.x, b.y, b.windupAngle + off, 850, 18, "#f5c451", 9.5, false, true);
      }
      if (spiralMod) b.__heatBossModsFired = (b.__heatBossModsFired || 0) + 1;
      b.state = "idle";
      b.stateTimer = b.enraged ? 0.85 : 1.3;
    }
  }
}

function updateBossAI(b, dt, g, dx, dy, dist, toPlayer) {
  const hpFrac = b.hp / b.maxHp;
  const enrageShift = hasHeatBossMod(g, "boss_enrage_early") ? 0.10 : 0;
  const targetPhase = hpFrac <= 0.30 + enrageShift ? 3 : hpFrac <= 0.65 + enrageShift ? 2 : 1;
  if (targetPhase > b.phase) {
    b.phase = targetPhase;
    b.technique = null;
    b.state = "idle";
    b.stateTimer = 0.85;
    b.staggerTimer = 0;
    g.audio.playBossRoar();
    g.vfx.addRing(b.x, b.y, 260, "#f5c451", 9, 0.55);
    g.vfx.addRing(b.x, b.y, 180, "#ff3b6b", 6, 0.42);
    g.vfx.addShake(22);
    g.vfx.addFlash("#ff3b6b", 0.32, 0.22);
    g.vfx.addText(b.x, b.y - 72, b.phase === 2 ? "第二阶段 · 过载解放!" : "第三阶段 · 星渊狂暴!", "#f5c451", 26, -34, 1.3);
    g.vfx.spawnSparks(b.x, b.y, 38, "#f5c451", null, Math.PI * 2, 160, 520);
    g.enemies.push(createEnemy(b.phase === 2 ? "sniper" : "assassin", Math.max(90, b.x - 220), Math.max(90, b.y), 0.85));
    g.enemies.push(createEnemy(b.phase === 2 ? "bomber" : "assassin", Math.min(g.arenaW - 90, b.x + 220), Math.max(90, b.y), 0.85));
  }

  if (b.staggerTimer > 0) {
    if (b.technique) endTechnique(b);
    if (b.state === "technique") { b.state = "idle"; b.stateTimer = 0.5; }
    b.staggerTimer = Math.max(0, b.staggerTimer - dt);
    b.vx *= Math.exp(-8 * dt);
    b.vy *= Math.exp(-8 * dt);
    return;
  }

  if (advanceTechnique(b, g, dt)) return;
  const pace = b.phase === 3 ? 1.35 : b.phase === 2 ? 1.18 : 1.0;
  b.stateTimer -= dt * pace;
  b.angle += dt * (b.phase === 3 ? 2.4 : 1.2);

  if (b.state === "idle") {
    const tvx = Math.cos(toPlayer) * (dist > 260 ? b.speed : -40);
    const tvy = Math.sin(toPlayer) * (dist > 260 ? b.speed : -40);
    b.vx += (tvx - b.vx) * Math.min(1, dt * 3);
    b.vy += (tvy - b.vy) * Math.min(1, dt * 3);
    if (b.stateTimer <= 0) {
      if (g.world?.boss === b && beginTechnique(b, g, b.patternIdx)) return;
      const patterns = b.phase === 1
        ? ["radial", "charge", "slam"]
        : b.phase === 2
        ? ["charge", "laserCross", "radial", "slam"]
        : ["spiral", "charge", "laserCross", "slam"];
      const next = patterns[b.patternIdx % patterns.length];
      b.patternIdx++;
      b.state = next;
      if (next === "radial") { b.stateTimer = 0.5; }
      else if (next === "spiral") { b.stateTimer = 2.1; b.laserAngle = toPlayer; }
      else if (next === "charge") {
        b.chargeLeft = (b.phase >= 2 ? 2 : 1) + (hasHeatBossMod(g, "boss_triple_charge") ? 1 : 0);
        b.state = "chargeWindup";
        b.stateTimer = 0.65;
        b.windupAngle = toPlayer;
      } else if (next === "slam") {
        b.state = "slamWindup";
        b.stateTimer = 0.78;
        b.targetX = g.player.x;
        b.targetY = g.player.y;
      } else if (next === "laserCross") {
        b.state = "laserWindup";
        b.stateTimer = 0.85;
        b.laserAngle = toPlayer + 0.35;
      }
    }
    return;
  }

  if (b.state === "radial") {
    b.vx *= Math.exp(-6 * dt); b.vy *= Math.exp(-6 * dt);
    if (b.stateTimer <= 0) {
      g.audio.playEnemyShoot();
      const count = b.phase === 1 ? 12 : 16;
      for (let i = 0; i < count; i++) {
        const a = toPlayer + (i / count) * Math.PI * 2;
        const isGold = i % 4 === 0;
        g.spawnBullet(b.x, b.y, a, isGold ? 340 : 310, 15, isGold ? "#f5c451" : "#ff3b6b", isGold ? 10 : 8, false, isGold);
      }
      // V0263 Boss 变招 1 · 双环星爆：追加错相高速外圈反旋星环
      if (hasHeatBossMod(g, "boss_double_radial")) {
        const halfShift = Math.PI / count;
        for (let i = 0; i < count; i++) {
          const a = toPlayer + (i / count) * Math.PI * 2 + halfShift;
          const isGold = i % 3 === 0;
          g.spawnBullet(b.x, b.y, a, 430, 15, isGold ? "#ffd166" : "#f43f5e", isGold ? 9.5 : 8, false, isGold);
        }
        g.vfx.addRing(b.x, b.y, 185, "#ffd166", 6, 0.36);
        b.__heatBossModsFired = (b.__heatBossModsFired || 0) + 1;
      }
      g.vfx.addRing(b.x, b.y, 130, "#ff3b6b", 5, 0.3);
      b.state = "idle";
      b.stateTimer = 1.15;
    }
    return;
  }

  if (b.state === "spiral") {
    b.vx *= Math.exp(-6 * dt); b.vy *= Math.exp(-6 * dt);
    const prevTick = Math.floor((b.stateTimer + dt * pace) * 9);
    const currTick = Math.floor(b.stateTimer * 9);
    if (currTick !== prevTick) {
      b.laserAngle += 0.36;
      // V0263 Boss 变招 5 · 双影旋涡：3 臂螺旋扩为 5 臂漩涡
      const arms = hasHeatBossMod(g, "boss_spiral_vortex") ? 5 : 3;
      for (let arm = 0; arm < arms; arm++) {
        const a = b.laserAngle + (arm * Math.PI * 2) / arms;
        const isGold = arm === 0 && currTick % 3 === 0;
        g.spawnBullet(b.x, b.y, a, 330, 14, isGold ? "#f5c451" : "#c084fc", isGold ? 10 : 7.5, false, isGold);
      }
      if (arms === 5) b.__heatBossModsFired = (b.__heatBossModsFired || 0) + 1;
      g.audio.playEnemyShoot();
    }
    if (b.stateTimer <= 0) { b.state = "idle"; b.stateTimer = 0.95; }
    return;
  }

  if (b.state === "chargeWindup") {
    b.vx *= Math.exp(-10 * dt); b.vy *= Math.exp(-10 * dt);
    if (b.stateTimer > 0.25) b.windupAngle = toPlayer;
    if (b.stateTimer <= 0) {
      b.state = "lunge";
      b.stateTimer = 0.42;
      b.vx = Math.cos(b.windupAngle) * 780;
      b.vy = Math.sin(b.windupAngle) * 780;
      g.audio.playDash(false);
      g.vfx.addShake(8);
    }
    return;
  }

  if (b.state === "lunge") {
    if (fxRandom() < 0.7) g.vfx.spawnSparks(b.x, b.y, 2, "#ff3b6b", b.windupAngle + Math.PI, 0.8, 120, 260);
    // V0263 Boss 变招 2 · 三连狂冲：冲刺路径沿途布设裂渊星雷
    if (hasHeatBossMod(g, "boss_triple_charge") && Array.isArray(g.mines)) {
      b._chargeMineCd = (b._chargeMineCd || 0) - dt;
      if (b._chargeMineCd <= 0) {
        b._chargeMineCd = 0.14;
        g.mines.push({ x: b.x, y: b.y, r: 24, armTimer: 0.55, pulse: 0, life: 8, heatBossMine: true });
        b.__heatBossModsFired = (b.__heatBossModsFired || 0) + 1;
      }
    }
    if (b.stateTimer <= 0) {
      b.chargeLeft--;
      if (b.chargeLeft > 0) {
        b.state = "chargeWindup";
        b.stateTimer = 0.55;
        b.windupAngle = Math.atan2(g.player.y - b.y, g.player.x - b.x);
      } else {
        b.state = "idle";
        b.stateTimer = 1.05;
      }
    }
    return;
  }

  if (b.state === "slamWindup") {
    b.vx += ((b.targetX - b.x) * 2.2 - b.vx) * Math.min(1, dt * 4);
    b.vy += ((b.targetY - b.y) * 2.2 - b.vy) * Math.min(1, dt * 4);
    if (b.stateTimer <= 0) {
      const quakeMod = hasHeatBossMod(g, "boss_quake_slam");
      g.audio.playBossRoar();
      g.vfx.addRing(b.x, b.y, quakeMod ? 265 : 210, "#ff3b6b", 10, 0.44);
      g.vfx.addRing(b.x, b.y, quakeMod ? 195 : 150, "#f5c451", 6, 0.34);
      g.vfx.addShake(quakeMod ? 22 : 18);
      g.vfx.spawnSparks(b.x, b.y, quakeMod ? 40 : 28, "#f5c451", null, Math.PI * 2, 180, 520);
      if (Math.hypot(g.player.x - b.x, g.player.y - b.y) < (quakeMod ? 232 : 185)) {
        g.damagePlayer(20, b.x, b.y);
      }
      // V0263 Boss 变招 3 · 熔岩震地：砸击范围 +25%，散射升级 12 发旋转弹幕
      const ringN = quakeMod ? 12 : 8;
      for (let i = 0; i < ringN; i++) {
        const a = (i / ringN) * Math.PI * 2;
        g.spawnBullet(b.x, b.y, a, quakeMod ? 330 : 290, 14, i % 2 === 0 ? "#f5c451" : "#ff3b6b", 8.5, false, i % 2 === 0);
      }
      if (quakeMod) b.__heatBossModsFired = (b.__heatBossModsFired || 0) + 1;
      b.state = "idle";
      b.stateTimer = 1.1;
    }
    return;
  }

  if (b.state === "laserWindup") {
    b.vx *= Math.exp(-8 * dt); b.vy *= Math.exp(-8 * dt);
    if (b.stateTimer <= 0) {
      g.audio.playLaser();
      g.vfx.addShake(14);
      // V0263 Boss 变招 4 · 六芒射线：激光条数翻倍（4 束 / 三阶 6 束）并追加交错火矢
      const hexMod = hasHeatBossMod(g, "boss_hex_laser");
      const arms = hexMod ? (b.phase === 3 ? 6 : 4) : (b.phase === 3 ? 4 : 2);
      for (let k = 0; k < arms; k++) {
        const a = b.laserAngle + (k * Math.PI * 2) / arms;
        g.fireEnemyLaser(b.x, b.y, a, hexMod ? "#38bdf8" : "#ff3b6b", 26, 20);
        if (hexMod) {
          g.spawnBullet(b.x, b.y, a + Math.PI / arms, 420, 14, "#ffd166", 9, false, true);
        }
      }
      if (hexMod) b.__heatBossModsFired = (b.__heatBossModsFired || 0) + 1;
      b.state = "idle";
      b.stateTimer = 1.05;
    }
  }
}

// 3RD APEX BOSS: ORBITAL DREADNOUGHT CARRIER (4 distinct orbital/hangar patterns!)
function updateCarrierAI(b, dt, g, dx, dy, dist, toPlayer) {
  const hpFrac = b.hp / b.maxHp;
  const newPhase = hpFrac < 0.35 ? 3 : hpFrac < 0.68 ? 2 : 1;
  if (newPhase > b.phase) {
    b.phase = newPhase;
    g.audio.playBossRoar();
    g.vfx.addRing(b.x, b.y, 340, "#38f2ff", 10, 0.55);
    g.vfx.addFlash("#38f2ff", 0.36, 0.22);
    g.vfx.addShake(18);
    g.vfx.addText(b.x, b.y - 78, b.phase === 3 ? "第三阶段 · 歼星过载" : "第二阶段 · 轨道齐射", "#f5c451", 28, -50, 1.3);
    g.enemies.push(createEnemy("bomber", Math.max(90, b.x - 170), b.y + 40, 0.85, { mini: true }));
    g.enemies.push(createEnemy("bomber", Math.min(g.arenaW - 90, b.x + 170), b.y + 40, 0.85, { mini: true }));
  }

  // Always tick active orbital carpet-bomb target zones even if Carrier moves or staggers!
  if (b.bombTargets && b.bombTargets.length > 0) {
    for (let i = b.bombTargets.length - 1; i >= 0; i--) {
      const t = b.bombTargets[i];
      t.timer -= dt;
      if (t.timer <= 0) {
        b.bombTargets.splice(i, 1);
        g.audio.playLaser();
        g.vfx.addBeam(t.x, Math.max(10, t.y - 460), t.x, t.y, "#ff3b6b", 36, 0.28);
        g.vfx.addRing(t.x, t.y, t.r + 24, "#f5c451", 7, 0.36);
        g.vfx.addRing(t.x, t.y, t.r, "#ff3b6b", 5, 0.32);
        g.vfx.spawnSparks(t.x, t.y, 20, "#f5c451", null, Math.PI * 2, 120, 360);
        g.vfx.addShake(10);
        if (Math.hypot(g.player.x - t.x, g.player.y - t.y) < t.r) {
          g.damagePlayer(18, t.x, t.y);
        }
      }
    }
  }

  if (b.staggerTimer > 0) {
    b.staggerTimer = Math.max(0, b.staggerTimer - dt);
    b.vx *= Math.exp(-8 * dt);
    b.vy *= Math.exp(-8 * dt);
    return;
  }

  const pace = b.phase === 3 ? 1.32 : b.phase === 2 ? 1.15 : 1.0;
  b.stateTimer -= dt * pace;

  // Smooth dreadnought heading toward player
  let diff = toPlayer - b.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  b.angle += diff * Math.min(1, dt * 2.2);

  if (b.state === "idle") {
    // Orbit menacingly at medium-long range across upper/center deck
    const orbitX = g.arenaW * 0.5 + Math.cos(g.time * 0.55) * 340;
    const orbitY = g.arenaH * 0.34 + Math.sin(g.time * 0.8) * 140;
    b.vx += ((orbitX - b.x) * 1.15 - b.vx) * Math.min(1, dt * 2.8);
    b.vy += ((orbitY - b.y) * 1.15 - b.vy) * Math.min(1, dt * 2.8);

    if (b.stateTimer <= 0) {
      const patterns = ["carpetBomb", "goldVolley", "broadsideWindup", "droneSalvo"];
      const next = patterns[b.patternIdx % patterns.length];
      b.patternIdx++;
      b.state = next;
      if (next === "carpetBomb") b.stateTimer = 0.45;
      else if (next === "goldVolley") b.stateTimer = 0.52;
      else if (next === "broadsideWindup") {
        b.stateTimer = 0.88;
        b.laserAngle = toPlayer;
      } else if (next === "droneSalvo") b.stateTimer = 0.55;
    }
    return;
  }

  if (b.state === "carpetBomb") {
    b.vx *= Math.exp(-5 * dt); b.vy *= Math.exp(-5 * dt);
    if (b.stateTimer <= 0) {
      const count = b.phase === 3 ? 6 : b.phase === 2 ? 5 : 4;
      const p = g.player;
      for (let k = 0; k < count; k++) {
        const ang = (k / count) * Math.PI * 2 + g.time;
        const spread = k === 0 ? 0 : 120 + random() * 140;
        const tx = Math.max(90, Math.min(g.arenaW - 90, p.x + Math.cos(ang) * spread));
        const ty = Math.max(90, Math.min(g.arenaH - 90, p.y + Math.sin(ang) * spread));
        b.bombTargets.push({ x: tx, y: ty, r: 88, timer: 0.92 + k * 0.16, maxTimer: 0.92 + k * 0.16 });
      }
      g.audio.playBossRoar();
      g.vfx.addText(b.x, b.y - 68, "轨道轰炸锁定!", "#ff3b6b", 22, -40, 0.9);
      b.state = "idle";
      b.stateTimer = 1.45;
    }
    return;
  }

  if (b.state === "goldVolley") {
    b.vx *= Math.exp(-6 * dt); b.vy *= Math.exp(-6 * dt);
    if (b.stateTimer <= 0) {
      g.audio.playEnemyShoot();
      const count = b.phase === 3 ? 16 : 12;
      for (let i = 0; i < count; i++) {
        const a = toPlayer + (i / count) * Math.PI * 2;
        const isGold = i % 3 === 0;
        g.spawnBullet(b.x, b.y, a, isGold ? 360 : 300, 15, isGold ? "#f5c451" : "#38f2ff", isGold ? 10.5 : 8, false, isGold);
      }
      g.vfx.addRing(b.x, b.y, 145, "#f5c451", 5, 0.34);
      b.state = "idle";
      b.stateTimer = 1.1;
    }
    return;
  }

  if (b.state === "broadsideWindup") {
    b.vx *= Math.exp(-8 * dt); b.vy *= Math.exp(-8 * dt);
    if (b.stateTimer > 0.28) b.laserAngle = toPlayer;
    if (b.stateTimer <= 0) {
      g.audio.playLaser();
      g.vfx.addShake(15);
      const perp = b.laserAngle + Math.PI * 0.5;
      const ox = Math.cos(perp) * 44, oy = Math.sin(perp) * 44;
      g.fireEnemyLaser(b.x + ox, b.y + oy, b.laserAngle, "#38f2ff", 24, 18);
      g.fireEnemyLaser(b.x - ox, b.y - oy, b.laserAngle, "#38f2ff", 24, 18);
      if (b.phase >= 2) {
        g.fireEnemyLaser(b.x, b.y, b.laserAngle, "#f5c451", 18, 16);
      }
      b.state = "idle";
      b.stateTimer = 1.25;
    }
    return;
  }

  if (b.state === "droneSalvo") {
    b.vx *= Math.exp(-6 * dt); b.vy *= Math.exp(-6 * dt);
    if (b.stateTimer <= 0) {
      const activeSmall = g.enemies.filter(e => !e.isBoss).length;
      if (activeSmall < 10) {
        const n = b.phase === 3 ? 3 : 2;
        for (let k = 0; k < n; k++) {
          const side = k % 2 === 0 ? -1 : 1;
          const sx = Math.max(85, Math.min(g.arenaW - 85, b.x + side * (78 + k * 24)));
          const sy = Math.max(85, Math.min(g.arenaH - 85, b.y + 38));
          const kind = k === 0 ? "bomber" : "rusher";
          g.enemies.push(createEnemy(kind, sx, sy, 0.82, { mini: true }));
          g.vfx.addRing(sx, sy, 60, "#38f2ff", 4, 0.3);
        }
        g.audio.playDash(false);
        g.vfx.addText(b.x, b.y - 68, "机库蜂群弹射!", "#38f2ff", 20, -40, 0.85);
      }
      b.state = "idle";
      b.stateTimer = 1.2;
    }
  }
}
