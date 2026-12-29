import { random } from "../rng.js";
import { FOE_ART } from "./foe-art.js";
import { drawDuelist, duelMoves, duelStrike, duelVanish } from "./duelists.js";
// 十种冒险模式的敌人。每种逼玩家用不同的办法应付，出手前都有明显的前摇。
const TAU = Math.PI * 2;
const go = (e, angle, speed, dt, grip = 6) => { e.vx += (Math.cos(angle) * speed - e.vx) * Math.min(1, dt * grip); e.vy += (Math.sin(angle) * speed - e.vy) * Math.min(1, dt * grip); };
const brake = (e, dt, k = 10) => { e.vx *= Math.exp(-k * dt); e.vy *= Math.exp(-k * dt); };
const set = (e, state, time) => { e.state = state; e.stateTimer = time; };
const windup = (e, time, angle) => { set(e, "windup", time); e.windupAngle = angle; };
const lunge = (e, speed, time) => { set(e, "lunge", time); e.vx = Math.cos(e.windupAngle) * speed; e.vy = Math.sin(e.windupAngle) * speed; };
const turn = (e, to, rate, dt) => { let d = to - e.angle; d = Math.atan2(Math.sin(d), Math.cos(d)); e.angle += Math.max(-rate * dt, Math.min(rate * dt, d)); };
const keep = (e, toPlayer, dist, want, dt, sway = 0.5) => { const m = dist < want - 60 ? -1 : dist > want + 60 ? 1 : 0; go(e, toPlayer + (m < 0 ? Math.PI : 0) + (m ? 0 : Math.PI / 2 * e.side), e.speed * (m ? 1 : sway), dt, 5); };
const facing = (e, g) => { let d = Math.atan2(g.player.y - e.y, g.player.x - e.x) - e.angle; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); };

const make = (id, size, stats, color) => ({ id, size, draw: FOE_ART[id], create: ({ base, scale, spdMult, opts }) => { const m = opts.mini ? 0.5 : 1, hp = Math.round(stats.hp * scale * m); return { ...base, r: Math.round(stats.r * (opts.mini ? 0.72 : 1)), hp, maxHp: hp, speed: stats.speed * spdMult, color, score: stats.score, shardDrop: stats.drop, side: random() < 0.5 ? -1 : 1, ...stats.extra }; } });

export const foes = [
  { ...make("skater", 80, { r: 17, hp: 62, speed: 300, score: 200, drop: 4 }, "#5ef2c2"), name: "滑板街头客",
    update(e, dt, g, { dist, toPlayer }) {
      if (e.state === "idle") { go(e, toPlayer + e.side * (dist > 260 ? 0.7 : 1.5), e.speed, dt, 5); e.angle = Math.atan2(e.vy, e.vx); if (e.stateTimer <= 0 && dist < 340) windup(e, 0.36, toPlayer); }
      else if (e.state === "windup") { brake(e, dt); e.angle = e.windupAngle; if (e.stateTimer <= 0) lunge(e, 780, 0.3); }
      else if (e.stateTimer <= 0) { set(e, "idle", 0.9); e.side *= -1; }
    },
  },

  { ...make("hound", 74, { r: 16, hp: 46, speed: 235, score: 170, drop: 3 }, "#ff5a48"), name: "裂齿犬",
    update(e, dt, g, { dist, toPlayer }) {
      if (e.state === "idle") { go(e, toPlayer + e.side * 0.35, e.speed, dt); turn(e, toPlayer, 9, dt); if (dist < 230 && e.stateTimer <= 0) { e.bites = 2; windup(e, 0.32, toPlayer); } }
      else if (e.state === "windup") { brake(e, dt); e.angle = e.windupAngle; if (e.stateTimer <= 0) lunge(e, 720, 0.2); }
      else if (e.stateTimer <= 0) { if (--e.bites > 0) windup(e, 0.24, toPlayer); else set(e, "idle", 1.1); }
    },
  },

  { ...make("drone", 70, { r: 16, hp: 52, speed: 150, score: 210, drop: 4 }, "#ffd166"), name: "检票无人机",
    update(e, dt, g, { dist, toPlayer }) {
      turn(e, toPlayer, 7, dt); if (e.state !== "burst") keep(e, toPlayer, dist, 320, dt, 0.9); else brake(e, dt, 5);
      if (e.state === "idle" && e.stateTimer <= 0 && dist < 620) windup(e, 0.45, toPlayer);
      else if (e.state === "windup" && e.stateTimer <= 0) { set(e, "burst", 0.45); e.shots = 0; }
      else if (e.state === "burst") { if (e.shots < 4 && e.stateTimer < 0.45 - e.shots * 0.12) { e.shots++; g.audio.playEnemyShoot(); g.spawnBullet(e.x, e.y, toPlayer + (e.shots - 2.5) * 0.06, 430, 11, "#ffd166", 7, false, e.shots === 4); } if (e.stateTimer <= 0) { set(e, "idle", 1.5); e.side *= -1; } }
    },
  },

  { ...make("mortar", 88, { r: 22, hp: 96, speed: 78, score: 260, drop: 5 }, "#ff8a4a"), name: "迫击炮手",
    update(e, dt, g, { dist, toPlayer }) {
      turn(e, toPlayer, 3, dt); if (e.state === "idle") { keep(e, toPlayer, dist, 460, dt, 0.4); if (e.stateTimer <= 0 && dist < 760) windup(e, 0.6, toPlayer); }
      else { brake(e, dt); if (e.stateTimer <= 0) { const p = g.player; g.audio.playEnemyShoot(); for (const [k, d] of [[0.55, 0.9], [0, 1.25]]) g.world?.strike(p.x + p.vx * k, p.y + p.vy * k, 92, d, 17, "#ff8a4a"); set(e, "idle", 2.1); } }
    },
  },

  { ...make("priest", 82, { r: 19, hp: 88, speed: 92, score: 300, drop: 6 }, "#9fe8b8"), name: "撞钟祭司",
    update(e, dt, g, { dist, toPlayer }) {
      turn(e, toPlayer, 4, dt); keep(e, toPlayer, dist, 420, dt, 0.5);
      if (e.state === "idle" && e.stateTimer <= 0) windup(e, 0.9, toPlayer);
      else if (e.state === "windup") { brake(e, dt); if (e.stateTimer <= 0) { g.vfx.addRing(e.x, e.y, 270, "#9fe8b8", 5, 0.5); for (const o of g.enemies) if (o !== e && !o.isBoss && Math.hypot(o.x - e.x, o.y - e.y) < 270) { const heal = Math.round(o.maxHp * 0.22); o.hp = Math.min(o.maxHp, o.hp + heal); o.stateTimer = Math.min(o.stateTimer, 0.2); g.vfx.addText(o.x, o.y - o.r - 10, `+${heal}`, "#9fe8b8", 15, -40, 0.6); } set(e, "idle", 3.4); } }
    },
  },

  { ...make("shellback", 96, { r: 25, hp: 130, speed: 105, score: 320, drop: 7, extra: { armor: true } }, "#7fd8ff"), name: "冰壳寄居蟹",
    update(e, dt, g, { dist, toPlayer }) {
      if (e.state === "idle") { turn(e, toPlayer, 2, dt); go(e, e.angle, e.speed, dt, 4); if (dist < 190 && e.stateTimer <= 0) windup(e, 0.55, e.angle); }
      else if (e.state === "windup") { brake(e, dt); if (e.stateTimer <= 0) lunge(e, 460, 0.34); }
      else if (e.stateTimer <= 0) set(e, "idle", 1.5);
    },
    // 正面硬壳：要绕后，或者趁它扑出来、被弹晕时打
    block: (e, g) => e.stunTimer <= 0 && e.state !== "lunge" && facing(e, g) < 1.0,
  },

  { ...make("phantom", 78, { r: 16, hp: 66, speed: 160, score: 280, drop: 5 }, "#a9b8ff"), name: "隐形者",
    update(e, dt, g, { dist, toPlayer }) {
      e.veil = e.state !== "idle" || dist < 150 || e.hitFlash > 0 ? Math.min(1, (e.veil ?? 0) + dt * 6) : Math.max(0.1, (e.veil ?? 1) - dt * 2);
      if (e.state === "idle") { go(e, toPlayer + Math.sin(g.time * 2 + e.side * 3) * 0.7, e.speed, dt); e.angle = toPlayer; if (dist < 210 && e.stateTimer <= 0) { windup(e, 0.45, toPlayer); g.audio.playWarning(); } }
      else if (e.state === "windup") { brake(e, dt); e.angle = e.windupAngle; if (e.stateTimer <= 0) lunge(e, 700, 0.3); }
      else if (e.stateTimer <= 0) set(e, "idle", 1.4);
    },
  },

  { ...make("prism", 80, { r: 19, hp: 74, speed: 96, score: 240, drop: 4 }, "#ff9ecb"), name: "万花筒",
    update(e, dt, g, { dist, toPlayer }) {
      e.angle += dt * 1.6; keep(e, toPlayer, dist, 280, dt, 0.7);
      if (e.state === "idle" && e.stateTimer <= 0 && dist < 560) windup(e, 0.5, toPlayer);
      else if (e.state === "windup") { brake(e, dt); if (e.stateTimer <= 0) { g.audio.playEnemyShoot(); const n = e.mini ? 3 : 6; for (let i = 0; i < n; i++) g.spawnBullet(e.x, e.y, toPlayer + i / n * TAU, 270, 10, i ? "#ff9ecb" : "#f5c451", 7.5, false, i === 0); set(e, "idle", 1.9); } }
    },
    // 打碎后裂成两个小的，最多裂一次
    death(e, g, create) { if (e.mini) return []; return [-1, 1].map(k => { const o = create("prism", e.x + k * 26, e.y, e.maxHp / 74, { mini: true }); o.vx = k * 240; o.stateTimer = 0.8; return o; }); },
  },

  { ...make("coil", 84, { r: 20, hp: 110, speed: 0, score: 260, drop: 5, extra: { knockImmune: true } }, "#8ea2ff"), name: "特斯拉电桩",
    update(e, dt, g, { dist, toPlayer }) {
      brake(e, dt); e.angle += dt;
      if (e.state === "idle" && e.stateTimer <= 0 && dist < 520) windup(e, 0.85, toPlayer);
      else if (e.state === "windup" && e.stateTimer <= 0) { g.audio.playLightning(); g.vfx.addRing(e.x, e.y, 165, "#8ea2ff", 7, 0.3); if (dist < 165 + g.player.r) { g.vfx.addBolt(e.x, e.y, g.player.x, g.player.y, "#cfd8ff", 4, 0.2); g.damagePlayer(16, e.x, e.y); } for (let i = 0; i < 4; i++) g.spawnBullet(e.x, e.y, toPlayer + i * TAU / 4, 300, 11, "#8ea2ff", 7); set(e, "idle", 1.9); }
    },
    ring: 165,
  },

  { ...make("duelist", 88, { r: 18, hp: 150, speed: 185, score: 420, drop: 9 }, "#f5c451"), name: "守门剑客",
    draw: (c, e, time, bloom) => drawDuelist(c, e, time, bloom, FOE_ART.duelist),
    update(e, dt, g, { dist, toPlayer }) {
      const m = duelMoves(e);
      if (e.state === "idle") {
        turn(e, toPlayer, 8, dt);
        if (dist > m.stand) go(e, toPlayer, e.speed, dt); else go(e, toPlayer + Math.PI / 2 * e.side, e.speed * 0.5, dt);
        if (dist < m.range && e.stateTimer <= 0) { e.cuts = m.cuts; duelVanish(e, g); windup(e, m.first, Math.atan2(g.player.y - e.y, g.player.x - e.x)); }
      } else if (e.state === "windup") { brake(e, dt); e.angle = e.windupAngle; if (e.stateTimer <= 0) duelStrike(e, g, lunge, (o, time) => set(o, "burst", time)); }
      else if (e.stateTimer <= 0) { if (--e.cuts > 0) windup(e, e.cuts === 1 ? m.last : m.gap, toPlayer); else { set(e, "idle", m.rest); e.side *= -1; } }
    },
    // 三刀打完的空当才砍得动，或者弹反它的刀
    block: (e, g) => e.stunTimer <= 0 && e.state === "idle" && e.stateTimer < 0.55 && facing(e, g) < 1.1,
  },
];
