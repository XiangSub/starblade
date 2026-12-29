import { fieldModel } from "./foe-art.js";
// V0258 图纸四十种地图专属敌人：每张图两种，只在该图出现；各自有独立名字、数值、AI 与矢量外观。
import { random } from "../rng.js";

const TAU = Math.PI * 2;
const go = (e, angle, speed, dt, grip = 6) => { e.vx += (Math.cos(angle) * speed - e.vx) * Math.min(1, dt * grip); e.vy += (Math.sin(angle) * speed - e.vy) * Math.min(1, dt * grip); };
const brake = (e, dt, k = 10) => { e.vx *= Math.exp(-k * dt); e.vy *= Math.exp(-k * dt); };
const set = (e, state, time) => { e.state = state; e.stateTimer = time; };
const windup = (e, time, angle) => { set(e, "windup", time); e.windupAngle = angle; };
const lunge = (e, speed, time) => { set(e, "lunge", time); e.vx = Math.cos(e.windupAngle) * speed; e.vy = Math.sin(e.windupAngle) * speed; };
const turn = (e, to, rate, dt) => { let d = to - e.angle; d = Math.atan2(Math.sin(d), Math.cos(d)); e.angle += Math.max(-rate * dt, Math.min(rate * dt, d)); };
const keep = (e, toPlayer, dist, want, dt, sway = 0.5) => { const m = dist < want - 60 ? -1 : dist > want + 60 ? 1 : 0; go(e, toPlayer + (m < 0 ? Math.PI : 0) + (m ? 0 : Math.PI / 2 * e.side), e.speed * (m ? 1 : sway), dt, 5); };
const facing = (e, g) => { let d = Math.atan2(g.player.y - e.y, g.player.x - e.x) - e.angle; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); };

// ---------- AI 行为工厂：11 类原型 × 40 套参数 ----------
const AI = {
  lunge(P) {
    return (e, dt, g, { dist, toPlayer }) => {
      turn(e, toPlayer, 6, dt);
      if (e.state === "idle") { go(e, toPlayer + e.side * (dist > 260 ? P.sway ?? 0.4 : 1.1), e.speed, dt); e.angle = Math.atan2(e.vy, e.vx); if (e.stateTimer <= 0 && dist < (P.range || 280)) { e.comboLeft = P.combo || 0; windup(e, P.windu || 0.36, toPlayer); } }
      else if (e.state === "windup") { brake(e, dt); e.angle = e.windupAngle; if (e.stateTimer <= 0) lunge(e, P.lungeSpeed || 680, P.lungeDur || 0.28); }
      else if (e.stateTimer <= 0) { if (e.comboLeft > 0) { e.comboLeft--; windup(e, (P.windu || 0.36) * 0.72, toPlayer); } else { set(e, "idle", P.rest || 0.9); if (P.flip) e.side *= -1; } }
    };
  },
  charger(P) {
    return (e, dt, g, { dist, toPlayer }) => {
      if (P.spin) { e.angle += dt * 1.3; } else turn(e, toPlayer, 4, dt);
      if (e.state === "idle") { keep(e, toPlayer, dist, P.want || 300, dt, 0.55); e.angle = toPlayer; if (e.stateTimer <= 0 && dist < (P.range || 520)) windup(e, P.windu || 0.68, toPlayer); }
      else if (e.state === "windup") { brake(e, dt); e.angle = e.windupAngle; if (e.stateTimer <= 0) lunge(e, P.lungeSpeed || 820, P.lungeDur || 0.5); }
      else if (e.stateTimer <= 0) set(e, "idle", P.rest || 1.1);
    };
  },
  shooter(P) {
    return (e, dt, g, { dist, toPlayer }) => {
      turn(e, toPlayer, 5, dt);
      if (e.state === "idle") { keep(e, toPlayer, dist, P.want || 320, dt, P.sway ?? 0.6); e.angle = toPlayer; if (e.stateTimer <= 0 && dist < (P.range || 560)) windup(e, P.windu || 0.5, toPlayer); }
      else if (e.state === "windup") { brake(e, dt); e.angle = e.windupAngle; if (e.stateTimer <= 0) { g.audio.playEnemyShoot?.(); const n = P.shots || 1, spread = P.spread || 0.22; for (let i = 0; i < n; i++) { const a = e.windupAngle + (i - (n - 1) / 2) * spread; g.spawnBullet(e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r, a, P.bulletSpeed || 300, P.bulletDmg || 10, P.bulletColor || e.color, P.br || 7.5, false, !!(P.gold && i === 0)); } set(e, "idle", P.rest || 1.5); } }
    };
  },
  sniper(P) {
    return (e, dt, g, { dist, toPlayer }) => {
      turn(e, toPlayer, 5, dt);
      if (e.state === "idle") { keep(e, toPlayer, dist, P.want || 400, dt, 0.45); e.angle = toPlayer; if (e.stateTimer <= 0 && dist < (P.range || 680)) { windup(e, P.windu || 0.85, toPlayer); g.audio.playWarning?.(); } }
      else if (e.state === "windup") { brake(e, dt); e.angle = e.windupAngle; if (e.stateTimer <= 0) { g.audio.playEnemyShoot?.(); const a = e.windupAngle; g.spawnBullet(e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r, a, P.bulletSpeed || 520, P.bulletDmg || 13, P.bulletColor || e.color, P.br || 8, false, !!P.gold); g.vfx.addRing(e.x, e.y, 40, e.color, 3, 0.2); set(e, "idle", P.rest || 1.8); } }
    };
  },
  orbit(P) {
    return (e, dt, g, { dist, toPlayer }) => {
      e.angle += dt * (P.orbitSpin || 1.1);
      if (e.state === "idle") { keep(e, toPlayer, dist, P.want || 300, dt, 0.8); if (e.stateTimer <= 0 && dist < (P.range || 560)) windup(e, P.windu || 0.48, toPlayer); }
      else if (e.state === "windup") { brake(e, dt); if (e.stateTimer <= 0) { g.audio.playEnemyShoot?.(); const n = P.shots || 5, off = P.offset || 0; for (let i = 0; i < n; i++) { const a = off + i / n * TAU + e.angle * 0.3; g.spawnBullet(e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r, a, P.bulletSpeed || 260, P.bulletDmg || 9, P.bulletColor || e.color, P.br || 7, false, !!(P.gold && i === 0)); } set(e, "idle", P.rest || 1.6); } }
    };
  },
  nova(P) {
    return (e, dt, g, { dist, toPlayer }) => {
      turn(e, toPlayer, 3, dt);
      if (e.state === "idle") { if (P.speed && P.speed > 0) keep(e, toPlayer, dist, P.want || 180, dt, 0.3); else brake(e, dt); if (e.stateTimer <= 0 && dist < (P.range || 520)) { windup(e, P.windu || 0.75, toPlayer); g.audio.playWarning?.(); } }
      else if (e.state === "windup") { brake(e, dt, 14); if (e.stateTimer <= 0) { const R = P.radius || 150; g.vfx.addRing(e.x, e.y, R, e.color, 5, 0.4); if (P.sparks) g.vfx.spawnSparks(e.x, e.y, 14, e.color); if (dist < R) g.damagePlayer(P.dmg || 13, e.x, e.y); if (P.shots) { for (let i = 0; i < P.shots; i++) { const a = i / P.shots * TAU + e.angle; g.spawnBullet(e.x, e.y, a, P.bulletSpeed || 250, P.bulletDmg || 9, P.bulletColor || e.color, P.br || 7, false, !!(P.gold && i === 0)); } g.audio.playEnemyShoot?.(); } set(e, "idle", P.rest || 1.6); } }
    };
  },
  mine(P) {
    return (e, dt, g, { dist, toPlayer }) => {
      turn(e, toPlayer, 6, dt);
      if (e.state === "idle") { go(e, toPlayer, e.speed, dt, 5); if (e.stateTimer <= 0 && dist < (P.range || 150)) { windup(e, P.windu || 0.62, toPlayer); g.audio.playWarning?.(); } }
      else if (e.state === "windup") { brake(e, dt, 8); if (e.stateTimer <= 0) { const R = P.radius || 140; g.vfx.addRing(e.x, e.y, R, e.color, 6, 0.45); g.vfx.spawnSparks(e.x, e.y, 18, e.color); if (dist < R) g.damagePlayer(P.dmg || 15, e.x, e.y); set(e, "idle", P.rest || 1.5); } }
    };
  },
  healer(P) {
    return (e, dt, g, { dist, toPlayer }) => {
      turn(e, toPlayer, 4, dt); keep(e, toPlayer, dist, P.want || 380, dt, 0.5);
      if (e.state === "idle" && e.stateTimer <= 0) windup(e, P.windu || 0.8, toPlayer);
      else if (e.state === "windup") { brake(e, dt); if (e.stateTimer <= 0) { const R = P.radius || 280; g.vfx.addRing(e.x, e.y, R, e.color, 5, 0.5); for (const o of g.enemies) if (o !== e && !o.isBoss && Math.hypot(o.x - e.x, o.y - e.y) < R) { const heal = Math.round(o.maxHp * (P.heal || 0.18)); o.hp = Math.min(o.maxHp, o.hp + heal); g.vfx.addText(o.x, o.y - o.r - 10, `+${heal}`, e.color, 14, -36, 0.55); } if (P.shots) { g.audio.playEnemyShoot?.(); for (let i = 0; i < P.shots; i++) { const a = toPlayer + (i - (P.shots - 1) / 2) * 0.28; g.spawnBullet(e.x, e.y, a, 280, P.bulletDmg || 9, e.color, 7.5, false, false); } } set(e, "idle", P.rest || 3.1); } }
    };
  },
  stealth(P) {
    return (e, dt, g, { dist, toPlayer }) => {
      e.veil = e.state !== "idle" || dist < 150 || e.hitFlash > 0 ? Math.min(1, (e.veil ?? 0) + dt * 6) : Math.max(0.14, (e.veil ?? 1) - dt * 2);
      if (e.state === "idle") { go(e, toPlayer + Math.sin(g.time * 2 + e.side * 3) * 0.7, e.speed, dt); e.angle = toPlayer; if (dist < (P.range || 230) && e.stateTimer <= 0) windup(e, P.windu || 0.42, toPlayer); }
      else if (e.state === "windup") { brake(e, dt); e.angle = e.windupAngle; if (e.stateTimer <= 0) lunge(e, P.lungeSpeed || 760, P.lungeDur || 0.28); }
      else if (e.stateTimer <= 0) set(e, "idle", P.rest || 1.3);
    };
  },
  turret(P) {
    return (e, dt, g, { dist, toPlayer }) => {
      brake(e, dt, 20); e.angle += dt * (P.turnRate || 0.8);
      if (e.state === "idle" && e.stateTimer <= 0 && dist < (P.range || 600)) { windup(e, P.windu || 0.8, toPlayer); if (P.ringWarn) g.audio.playWarning?.(); }
      else if (e.state === "windup") { if (e.stateTimer <= 0) { g.audio.playEnemyShoot?.(); const n = P.shots || 1; for (let i = 0; i < n; i++) { const a = n === 1 ? e.windupAngle : i / n * TAU + e.windupAngle; g.spawnBullet(e.x, e.y, a, P.bulletSpeed || 280, P.bulletDmg || 10, P.bulletColor || e.color, P.br || 7.5, false, !!(P.gold && i === 0)); } g.vfx.addRing(e.x, e.y, 46, e.color, 3, 0.24); set(e, "idle", P.rest || 1.5); } }
    };
  },
};

// ---------- 40 种图纸专属敌人 ----------
const SPECS = [
  // metro
  { map: "metro", id: "metro_skater", name: "滑板街头客", shape: "humanoid", ai: "lunge", body: "#1b3b36", trim: "#5ef2c2", glow: "#a8ffec", r: 17, hp: 62, speed: 300, score: 200, drop: 4, size: 80, aiP: { range: 320, windu: 0.34, lungeSpeed: 780, lungeDur: 0.3, rest: 0.8, flip: true } },
  { map: "metro", id: "metro_ticket", name: "检票无人机", shape: "construct", ai: "shooter", body: "#1d2232", trim: "#ffd166", glow: "#fff2b8", r: 16, hp: 54, speed: 154, score: 220, drop: 4, size: 72, aiP: { want: 300, range: 560, windu: 0.46, shots: 2, spread: 0.2, bulletSpeed: 310, bulletDmg: 9, rest: 1.45 } },
  // wreck
  { map: "wreck", id: "wreck_angler", name: "诱灯鱼", shape: "beast", ai: "lunge", body: "#122638", trim: "#4dd8ff", glow: "#c8f6ff", r: 17, hp: 58, speed: 205, score: 230, drop: 4, size: 82, aiP: { range: 300, windu: 0.44, lungeSpeed: 620, lungeDur: 0.34, rest: 1.0, sway: 0.8 } },
  { map: "wreck", id: "wreck_hermit", name: "寄居蟹", shape: "crab", ai: "lunge", body: "#1a2c3e", trim: "#4dd8ff", glow: "#bff3ff", r: 24, hp: 128, speed: 108, score: 320, drop: 7, size: 94, armor: true, block: true, aiP: { range: 190, windu: 0.56, lungeSpeed: 450, lungeDur: 0.34, rest: 1.35 } },
  // garden
  { map: "garden", id: "garden_vine", name: "捕人藤", shape: "plant", ai: "nova", body: "#142c24", trim: "#4ee89a", glow: "#c4ffe0", r: 20, hp: 92, speed: 72, score: 280, drop: 6, size: 88, ringWarn: true, aiP: { windu: 0.8, radius: 170, dmg: 12, rest: 1.8, range: 480, want: 170 } },
  { map: "garden", id: "garden_bellbird", name: "风铃鸟", shape: "bird", ai: "orbit", body: "#1b2832", trim: "#f4629a", glow: "#ffd1e4", r: 16, hp: 58, speed: 178, score: 250, drop: 4, size: 76, aiP: { want: 320, range: 560, windu: 0.44, shots: 5, bulletSpeed: 260, bulletDmg: 9, rest: 1.6, orbitSpin: 1.4 } },
  // park
  { map: "park", id: "park_clown", name: "炸弹小丑", shape: "humanoid", ai: "mine", body: "#261430", trim: "#f44786", glow: "#ffe08a", r: 18, hp: 62, speed: 190, score: 290, drop: 5, size: 80, ringWarn: true, aiP: { range: 155, windu: 0.66, radius: 140, dmg: 15, rest: 1.5 } },
  { map: "park", id: "park_doll", name: "发条玩偶", shape: "construct", ai: "lunge", body: "#241836", trim: "#f5c451", glow: "#ffe4b5", r: 18, hp: 76, speed: 164, score: 260, drop: 5, size: 82, aiP: { range: 260, windu: 0.4, lungeSpeed: 640, lungeDur: 0.3, rest: 1.2, combo: 1 } },
  // temple
  { map: "temple", id: "temple_swordsman", name: "守门剑客", shape: "humanoid", ai: "lunge", body: "#233d31", trim: "#9fe8b8", glow: "#e0ffe9", r: 18, hp: 150, speed: 185, score: 420, drop: 9, size: 88, aiP: { range: 230, windu: 0.4, lungeSpeed: 760, lungeDur: 0.3, rest: 1.02, flip: true } },
  { map: "temple", id: "temple_shadow", name: "影武者", shape: "wraith", ai: "stealth", body: "#131b2c", trim: "#8fd8c8", glow: "#d8fff4", r: 17, hp: 92, speed: 190, score: 380, drop: 8, size: 82, aiP: { range: 250, windu: 0.36, lungeSpeed: 830, lungeDur: 0.28, rest: 1.05 } },
  // prison
  { map: "prison", id: "prison_shield", name: "防暴盾警", shape: "humanoid", ai: "lunge", body: "#2b2634", trim: "#ff6a5a", glow: "#ffd8d0", r: 22, hp: 150, speed: 112, score: 390, drop: 8, size: 96, armor: true, block: true, aiP: { range: 220, windu: 0.55, lungeSpeed: 500, lungeDur: 0.34, rest: 1.4 } },
  { map: "prison", id: "prison_flailer", name: "链枷刑徒", shape: "humanoid", ai: "lunge", body: "#22212e", trim: "#f5c451", glow: "#fff0b8", r: 20, hp: 118, speed: 152, score: 360, drop: 7, size: 90, aiP: { range: 260, windu: 0.46, lungeSpeed: 600, lungeDur: 0.3, rest: 1.15, combo: 1 } },
  // clock
  { map: "clock", id: "clock_guard", name: "发条卫士", shape: "construct", ai: "lunge", body: "#241d28", trim: "#f5be4f", glow: "#fff3c4", r: 21, hp: 138, speed: 122, score: 370, drop: 8, size: 94, armor: true, block: true, aiP: { range: 230, windu: 0.52, lungeSpeed: 520, lungeDur: 0.32, rest: 1.3 } },
  { map: "clock", id: "clock_gearworm", name: "齿轮虫", shape: "bug", ai: "lunge", body: "#261b22", trim: "#ff8a4a", glow: "#ffe0a0", r: 17, hp: 74, speed: 212, score: 290, drop: 5, size: 80, aiP: { range: 250, windu: 0.36, lungeSpeed: 720, lungeDur: 0.28, rest: 0.95, combo: 1 } },
  // mirror
  { map: "mirror", id: "mirror_soldier", name: "镜像兵", shape: "humanoid", ai: "shooter", body: "#1d2948", trim: "#a9b8ff", glow: "#ffd6fa", r: 19, hp: 104, speed: 132, score: 320, drop: 6, size: 88, aiP: { want: 280, range: 540, windu: 0.48, shots: 3, spread: 0.24, bulletSpeed: 300, bulletDmg: 10, rest: 1.45, gold: true } },
  { map: "mirror", id: "mirror_invisible", name: "隐形者", shape: "wraith", ai: "stealth", body: "#2a3260", trim: "#a9b8ff", glow: "#e8ecff", r: 16, hp: 68, speed: 166, score: 300, drop: 5, size: 78, aiP: { range: 220, windu: 0.42, lungeSpeed: 740, lungeDur: 0.28, rest: 1.25 } },
  // power
  { map: "power", id: "power_pylon", name: "特斯拉电桩", shape: "construct", ai: "turret", body: "#25205a", trim: "#8ea2ff", glow: "#f7f38a", r: 20, hp: 112, speed: 0, score: 290, drop: 5, size: 86, extra: { knockImmune: true }, ringWarn: true, aiP: { range: 590, windu: 0.82, shots: 6, bulletSpeed: 270, bulletDmg: 10, rest: 1.65, turnRate: 1.1 } },
  { map: "power", id: "power_lighter", name: "食光者", shape: "wraith", ai: "orbit", body: "#241e48", trim: "#f7f38a", glow: "#fff8b0", r: 18, hp: 88, speed: 152, score: 330, drop: 6, size: 84, aiP: { want: 280, range: 540, windu: 0.46, shots: 4, bulletSpeed: 250, bulletDmg: 9, rest: 1.55, orbitSpin: 1.7, gold: true } },
  // beast
  { map: "beast", id: "beast_parasite", name: "寄生虫", shape: "bug", ai: "lunge", body: "#1d2228", trim: "#5eead4", glow: "#d6fff4", r: 15, hp: 52, speed: 240, score: 230, drop: 4, size: 72, aiP: { range: 230, windu: 0.3, lungeSpeed: 760, lungeDur: 0.24, rest: 0.85, combo: 1 } },
  { map: "beast", id: "beast_raider", name: "沙海盗", shape: "humanoid", ai: "charger", body: "#261d24", trim: "#f59e42", glow: "#ffe8c4", r: 20, hp: 112, speed: 152, score: 350, drop: 7, size: 90, aiP: { want: 300, range: 480, windu: 0.62, lungeSpeed: 820, lungeDur: 0.42, rest: 1.25 } },
  // library
  { map: "library", id: "library_bat", name: "书页蝠群", shape: "bird", ai: "orbit", body: "#221a28", trim: "#f0b45a", glow: "#fff0cf", r: 16, hp: 58, speed: 218, score: 280, drop: 5, size: 78, aiP: { want: 260, range: 500, windu: 0.36, shots: 5, bulletSpeed: 290, bulletDmg: 8, rest: 1.25, orbitSpin: 2.2 } },
  { map: "library", id: "library_scribe", name: "抄写员", shape: "humanoid", ai: "healer", body: "#211d30", trim: "#6ec6ff", glow: "#e0f2ff", r: 18, hp: 110, speed: 98, score: 360, drop: 7, size: 86, aiP: { want: 360, windu: 0.78, radius: 270, heal: 0.18, rest: 3.0, shots: 2, bulletDmg: 9 } },
  // airship
  { map: "airship", id: "airship_heli", name: "武装直升机", shape: "construct", ai: "turret", body: "#1d283d", trim: "#7dd3fc", glow: "#ff5a6e", r: 23, hp: 150, speed: 0, score: 420, drop: 9, size: 98, extra: { knockImmune: true }, aiP: { range: 620, windu: 0.78, shots: 2, bulletSpeed: 420, bulletDmg: 12, rest: 1.35, turnRate: 0.7 } },
  { map: "airship", id: "airship_gunner", name: "风帆枪手", shape: "humanoid", ai: "shooter", body: "#3a3448", trim: "#ff5a5a", glow: "#ffd4d4", r: 18, hp: 88, speed: 142, score: 330, drop: 6, size: 86, aiP: { want: 320, range: 590, windu: 0.54, shots: 3, spread: 0.3, bulletSpeed: 330, bulletDmg: 11, rest: 1.5 } },
  // harbor
  { map: "harbor", id: "harbor_sentinel", name: "巡逻哨兵", shape: "humanoid", ai: "sniper", body: "#1d3348", trim: "#35e6ff", glow: "#c4f8ff", r: 18, hp: 92, speed: 136, score: 330, drop: 6, size: 86, aiP: { want: 360, range: 610, windu: 0.72, bulletSpeed: 460, bulletDmg: 12, rest: 1.6 } },
  { map: "harbor", id: "harbor_bug", name: "突击虫", shape: "bug", ai: "lunge", body: "#16323a", trim: "#ff3d9a", glow: "#ffb8de", r: 16, hp: 64, speed: 228, score: 280, drop: 5, size: 78, aiP: { range: 240, windu: 0.34, lungeSpeed: 760, lungeDur: 0.26, rest: 0.95, combo: 1 } },
  // market
  { map: "market", id: "market_illusion", name: "霓虹幻术师", shape: "humanoid", ai: "shooter", body: "#261630", trim: "#f45295", glow: "#ffd6ee", r: 19, hp: 104, speed: 118, score: 360, drop: 7, size: 88, aiP: { want: 310, range: 580, windu: 0.52, shots: 5, spread: 0.34, bulletSpeed: 290, bulletDmg: 10, rest: 1.6, gold: true } },
  { map: "market", id: "market_thief", name: "飞毛腿小偷", shape: "humanoid", ai: "lunge", body: "#201a28", trim: "#f5a53b", glow: "#fff0c0", r: 16, hp: 66, speed: 320, score: 290, drop: 5, size: 78, aiP: { range: 280, windu: 0.26, lungeSpeed: 860, lungeDur: 0.26, rest: 0.7, flip: true } },
  // forge
  { map: "forge", id: "forge_golem", name: "矿渣傀儡", shape: "tank", ai: "lunge", body: "#1d1824", trim: "#ff7426", glow: "#ffd166", r: 26, hp: 192, speed: 94, score: 430, drop: 9, size: 104, armor: true, extra: { knockImmune: true }, aiP: { range: 200, windu: 0.68, lungeSpeed: 490, lungeDur: 0.36, rest: 1.5 } },
  { map: "forge", id: "forge_priest", name: "鼓风祭司", shape: "humanoid", ai: "healer", body: "#211824", trim: "#ff7426", glow: "#ffe2a8", r: 19, hp: 98, speed: 92, score: 340, drop: 6, size: 86, aiP: { want: 380, windu: 0.86, radius: 300, heal: 0.22, rest: 3.2, shots: 3, bulletDmg: 10 } },
  // ice
  { map: "ice", id: "ice_jelly", name: "冰棱水母", shape: "jelly", ai: "orbit", body: "#152b42", trim: "#52c8ff", glow: "#d4f6ff", r: 18, hp: 80, speed: 114, score: 310, drop: 6, size: 84, aiP: { want: 300, range: 520, windu: 0.5, shots: 6, bulletSpeed: 240, bulletDmg: 9, rest: 1.5, orbitSpin: 0.9, gold: true } },
  { map: "ice", id: "ice_rhino", name: "破冰犀兽", shape: "beast", ai: "charger", body: "#172d46", trim: "#52c8ff", glow: "#d8f8ff", r: 25, hp: 170, speed: 118, score: 420, drop: 9, size: 102, armor: true, aiP: { want: 310, range: 520, windu: 0.7, lungeSpeed: 840, lungeDur: 0.48, rest: 1.35 } },
  // core
  { map: "core", id: "core_colossus", name: "星渊巨像", shape: "tank", ai: "lunge", body: "#2c1a44", trim: "#f5c451", glow: "#ffe6a8", r: 30, hp: 238, speed: 104, score: 520, drop: 11, size: 114, armor: true, extra: { knockImmune: true }, aiP: { range: 240, windu: 0.72, lungeSpeed: 560, lungeDur: 0.36, rest: 1.5 } },
  { map: "core", id: "core_timecop", name: "时间警察", shape: "humanoid", ai: "sniper", body: "#2a2040", trim: "#b58cff", glow: "#fff0c0", r: 20, hp: 132, speed: 146, score: 450, drop: 9, size: 90, aiP: { want: 400, range: 680, windu: 0.9, bulletSpeed: 540, bulletDmg: 14, rest: 1.8, gold: true } },
  // bellwell
  { map: "bellwell", id: "bellwell_bat", name: "听钟蝙蝠", shape: "bird", ai: "orbit", body: "#2a3048", trim: "#c8d8ff", glow: "#f0f4ff", r: 16, hp: 74, speed: 224, score: 330, drop: 6, size: 80, aiP: { want: 260, range: 520, windu: 0.4, shots: 5, bulletSpeed: 280, bulletDmg: 9, rest: 1.35, orbitSpin: 2.0 } },
  { map: "bellwell", id: "bellwell_monk", name: "回音僧", shape: "humanoid", ai: "nova", body: "#2c354e", trim: "#c8d8ff", glow: "#fff0b8", r: 21, hp: 138, speed: 86, score: 380, drop: 8, size: 92, ringWarn: true, aiP: { want: 190, range: 500, windu: 0.86, radius: 190, dmg: 14, rest: 1.9, shots: 5, bulletSpeed: 240, bulletDmg: 9, gold: true } },
  // inkhall
  { map: "inkhall", id: "inkhall_bug", name: "墨渍虫", shape: "bug", ai: "lunge", body: "#261a38", trim: "#9ad0ff", glow: "#cfe4ff", r: 16, hp: 68, speed: 214, score: 320, drop: 6, size: 78, aiP: { range: 240, windu: 0.34, lungeSpeed: 720, lungeDur: 0.26, rest: 0.95, combo: 1 } },
  { map: "inkhall", id: "inkhall_guard", name: "拓印守卫", shape: "tank", ai: "lunge", body: "#33263e", trim: "#9ad0ff", glow: "#ffcf8a", r: 25, hp: 172, speed: 102, score: 410, drop: 9, size: 102, armor: true, block: true, aiP: { range: 210, windu: 0.62, lungeSpeed: 520, lungeDur: 0.34, rest: 1.45 } },
  // lantern
  { map: "lantern", id: "lantern_ghost", name: "提灯水鬼", shape: "wraith", ai: "orbit", body: "#1b3842", trim: "#ffd166", glow: "#fff0b0", r: 18, hp: 86, speed: 152, score: 350, drop: 7, size: 86, aiP: { want: 290, range: 540, windu: 0.5, shots: 5, bulletSpeed: 250, bulletDmg: 10, rest: 1.5, orbitSpin: 1.3, gold: true } },
  { map: "lantern", id: "lantern_ferryman", name: "撑筏客", shape: "humanoid", ai: "charger", body: "#243c40", trim: "#ffd166", glow: "#ffefb0", r: 21, hp: 132, speed: 138, score: 380, drop: 8, size: 92, aiP: { want: 280, range: 500, windu: 0.66, lungeSpeed: 760, lungeDur: 0.4, rest: 1.3 } },
];

export const MAP_FOES = SPECS.map(spec => {
  const def = {
    id: spec.id, name: spec.name, size: spec.size, map: spec.map, foeOf: spec.map, color: spec.glow,
    create({ base, scale, spdMult, opts }) {
      const m = opts.mini ? 0.5 : 1;
      const hp = Math.round(spec.hp * scale * m);
      return { ...base, r: Math.round(spec.r * (opts.mini ? 0.72 : 1)), hp, maxHp: hp, speed: spec.speed * spdMult, color: spec.glow, score: spec.score, shardDrop: spec.drop, side: random() < 0.5 ? -1 : 1, foeMap: spec.map, foeShape: spec.shape, ...(spec.extra || {}) };
    },
    update: AI[spec.ai](spec.aiP),
    draw: fieldModel(spec),
  };
  if (spec.block) def.block = (e, g) => e.stunTimer <= 0 && e.state !== "lunge" && facing(e, g) < 1.05;
  if (spec.ringWarn || spec.ai === "nova" || spec.ai === "mine") def.ring = (spec.aiP && spec.aiP.radius) || 150;
  return def;
});

export const MAP_FOE_BY_MAP = Object.freeze(Object.fromEntries(
  [...new Set(SPECS.map(s => s.map))].map(map => [map, SPECS.filter(s => s.map === map).map(s => s.id)])
));
export const MAP_FOE_IDS = Object.freeze(Object.fromEntries(SPECS.map(s => [s.id, s.map])));
