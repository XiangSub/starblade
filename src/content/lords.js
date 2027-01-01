import { random, fxRandom } from "../rng.js";
import { beginTechnique, advanceTechnique, endTechnique } from "./lord-techniques.js";
import { drawLordArt } from "./lord-art.js";
import { PART_MOVES, isAlone, lunge } from "./lord-parts.js";
import { crowdRoom } from "../world/boss-lair.js";
// 十六个首领。招式库共用，但每个首领的招式组合、节奏和外形都不同。
// 规则：血量过三分之二、三分之一时变阶段，招式更密；所有招都有预警；冲锋可以弹反，弹中即破防。
const TAU = Math.PI * 2;
const set = (e, state, time) => { e.state = state; e.stateTimer = time; };
const aimAt = (e, g) => Math.atan2(g.player.y - e.y, g.player.x - e.x);
const shots = (e, g, angles, speed, dmg, gold = -1) => { g.audio.playEnemyShoot(); angles.forEach((a, i) => g.spawnBullet(e.x, e.y, a, speed, dmg, i === gold ? "#f5c451" : e.color, i === gold ? 10 : 8, false, i === gold)); };

// 跳砸从起跳到落地的秒数。第一阶段慢一点，看到红圈再走也来得及，先学会躲；后面加快，得冲刺
const LEAP_FIRST = 0.92, LEAP = 0.72;
// name、tip 是冒险日志里写的招名和躲法，加新招时一起写。cast 是预警秒数。fire 在预警结束时触发，返回数字表示招式还要持续多久，期间每帧调用 run。
const MOVES = {
  ...PART_MOVES, // 部位被打坏以后换上来的
  charge: { name: "冲锋", tip: "金色虚线指着谁就冲谁。用右键打断，或者往旁边闪开", cast: 0.62, parry: true, track: true, fire: (e, g) => lunge(e, g, e.phase) },
  fan: { name: "扇面弹", tip: "一把弹朝你散开。往侧面绕，别直着往后退", cast: 0.5, fire(e, g) { const n = 5 + e.phase * 2, a = aimAt(e, g); shots(e, g, Array.from({ length: n }, (_, i) => a + (i / (n - 1) - 0.5) * 1.25), 380, 13, (n - 1) / 2); } },
  ring: { name: "环形弹", tip: "一圈弹往外扩，圈上有个缺口。从缺口里出去", cast: 0.55, fire(e, g) { const n = 16 + e.phase * 4, hole = Math.floor(random() * n), a = random() * TAU; shots(e, g, Array.from({ length: n }, (_, i) => i).filter(i => (i - hole + n) % n > 2).map(i => a + i / n * TAU), 300, 13, 3); } },
  spiral: { name: "旋转弹", tip: "弹转着圈往外喷。退远一点，从两股中间的空当走", cast: 0.4, fire(e) { e.tick = 0; e.spin = random() * TAU; return 1.9; }, run(e, dt, g) { e.tick -= dt; if (e.tick > 0) return; e.tick = 0.1; e.spin += 0.34; const n = 1 + e.phase; shots(e, g, Array.from({ length: n }, (_, i) => e.spin + i / n * TAU), 320, 12, random() < 0.16 ? 0 : -1); } },
  slam: { name: "跳砸", tip: "跳起来以后，你脚下会亮圈。落地前跑出圈，落地还会溅一圈弹", cast: 0.35, fire(e, g) { e.fromX = e.x; e.fromY = e.y; e.targetX = g.player.x; e.targetY = g.player.y; e.leap = e.phase === 1 ? LEAP_FIRST : LEAP; g.world?.strike(e.targetX, e.targetY, 175, e.leap, 22, e.color); return e.leap; }, run(e, dt, g) { const k = 1 - Math.max(0, e.stateTimer) / e.leap; e.x = e.fromX + (e.targetX - e.fromX) * k; e.y = e.fromY + (e.targetY - e.fromY) * k; e.lift = Math.sin(k * Math.PI); e.vx = e.vy = 0; if (e.stateTimer <= 0) { e.lift = 0; g.vfx.addShake(18); shots(e, g, Array.from({ length: 8 }, (_, i) => i / 8 * TAU), 290, 13, 0); } } },
  sweep: { name: "横扫光", tip: "一道光从一边扫到另一边。躲到墙后面，或者迎着光冲过去", cast: 0.75, fire(e, g) { const a = aimAt(e, g); e.beamFrom = a - 1.25 * e.side; e.beamTo = a + 1.25 * e.side; e.tick = 0; e.side *= -1; g.audio.playLaser(); return 1.55; }, run(e, dt, g) { const k = 1 - Math.max(0, e.stateTimer) / 1.55; e.beam = e.beamFrom + (e.beamTo - e.beamFrom) * k; e.tick -= dt; e.beamLength = g.world?.reach(e.x, e.y, e.beam, 900) ?? 900; if (e.tick <= 0) { e.tick = 0.05; g.checkLaserDamage(e.x, e.y, e.x + Math.cos(e.beam) * e.beamLength, e.y + Math.sin(e.beam) * e.beamLength, 20, 17); } if (e.stateTimer <= 0) e.beam = null; } },
  cross: { name: "十字光", tip: "光会打在地上先画出来的线上。站到两条线中间", cast: 0.9, lines: e => 2 + e.phase * 2, fire(e, g) { const n = 2 + e.phase * 2; for (let i = 0; i < n; i++) g.fireEnemyLaser(e.x, e.y, e.windupAngle + i / n * TAU, e.color, 22, 18); } },
  rain: { name: "落雨弹", tip: "圈一个接一个落在你身边。一直走，别停下", cast: 0.4, fire(e, g) { const n = 5 + e.phase * 3, p = g.player; for (let i = 0; i < n; i++) { const a = random() * TAU, d = i ? 60 + random() * 260 : 0; g.world?.strike(p.x + p.vx * 0.3 + Math.cos(a) * d, p.y + p.vy * 0.3 + Math.sin(a) * d, 80, 0.75 + i * 0.11, 15, e.color); } } },
  mines: { name: "地雷", tip: "身边铺一圈雷，过一会儿才炸。别贴着，退开等炸完", cast: 0.4, fire(e, g) { const n = 6 + e.phase * 2; for (let i = 0; i < n; i++) { const a = i / n * TAU, d = 150 + (i % 2) * 120; g.world?.strike(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 96, 1.5 + (i % 2) * 0.5, 17, e.color); } } },
  blink: { name: "闪到背后", tip: "人影一没就回头，会从你背后冲过来，照冲锋那样躲", cast: 0.5, fire(e, g) { const p = g.player, back = p.aimAngle + Math.PI; g.vfx.addRing(e.x, e.y, 90, e.color, 5, 0.3); e.x = p.x + Math.cos(back) * 150; e.y = p.y + Math.sin(back) * 150; g.vfx.addRing(e.x, e.y, 90, e.color, 5, 0.3); g.audio.playWarning(); e.move = "charge"; e.chain = 1; set(e, "windup", 0.42); e.windupAngle = aimAt(e, g); return -1; } },
  wall: { name: "弹墙", tip: "一堵弹墙推过来，中间有个缺口。横着走到缺口里", cast: 0.6, fire(e, g) { const a = aimAt(e, g), n = 15, side = a + Math.PI / 2; g.audio.playEnemyShoot(); for (let w = 0; w < Math.min(2, e.phase); w++) { const hole = 2 + Math.floor(random() * (n - 6)); for (let i = 0; i < n; i++) if (i < hole || i > hole + 3) { const o = (i - (n - 1) / 2) * 46; g.spawnBullet(e.x + Math.cos(side) * o - Math.cos(a) * w * 170, e.y + Math.sin(side) * o - Math.sin(a) * w * 170, a, 270, 14, i % 5 ? e.color : "#f5c451", 9, false, i % 5 === 0); } } } },
  pull: { name: "吸过去炸", tip: "把你往身边吸，然后炸开。一直往外跑，快炸时冲刺", cast: 0.5, fire(e, g) { g.world?.strike(e.x, e.y, 200, 1.25, 24, e.color); return 1.2; }, run(e, dt, g) { const p = g.player, a = aimAt(e, g) + Math.PI, d = Math.hypot(p.x - e.x, p.y - e.y); e.vx *= 0.8; e.vy *= 0.8; if (d < 620 && d > 40) { p.vx += Math.cos(a) * 2300 * dt; p.vy += Math.sin(a) * 2300 * dt; } if (fxRandom() < 0.4) g.vfx.spawnSparks(e.x - Math.cos(a) * 200, e.y - Math.sin(a) * 200, 2, e.color, a, 0.5, 200, 420); } },
  summon: { name: "叫帮手", tip: "会喊人来。先清掉帮手，再回头打首领", cast: 0.65, fire(e, g) { const n = Math.min(1 + e.phase, crowdRoom(g)); if (n > 0) g.world?.call(e, e.adds, n); } },
};

// 日志里怎么说这一招
export const describeMove = id => ({ name: MOVES[id].name, tip: MOVES[id].tip });

const lord = (id, name, title, color, accent, stats, look, adds, phases) => ({
  id, name, title, isLord: true, size: stats.r * 2.6, phases, look: { ...look, accent },
  create: ({ base, scale, spdMult }) => { const hp = Math.round(stats.hp * scale); return { ...base, r: stats.r, hp, maxHp: hp, speed: stats.speed * spdMult, color, score: 2600, shardDrop: 46, isBoss: true, isLord: true, knockImmune: true, phase: 1, staggerTimer: 0, turnIdx: 0, side: 1, adds, rest: stats.rest, reach: stats.reach || 240 }; },
  update, draw, telegraph,
});

function update(e, dt, g, { dist, toPlayer }) {
  if (e.staggerTimer > 0) { e.staggerTimer = Math.max(0, e.staggerTimer - dt); if (e.technique) endTechnique(e); e.beam = null; e.lift = 0; e.vx *= Math.exp(-8 * dt); e.vy *= Math.exp(-8 * dt); if (e.state !== "idle") set(e, "idle", 0.5); return; }
  const def = e.def ||= LORD_INDEX.get(e.type), phase = e.hp / e.maxHp <= 1 / 3 ? 3 : e.hp / e.maxHp <= 2 / 3 ? 2 : 1, pace = [1.12, 1.34, 1.56][e.phase - 1];
  if (phase > e.phase) { e.phase = phase; e.turnIdx = 0; e.techTurn = undefined; e.techDue = !e.techNamed; e.technique = null; e.beam = null; e.lift = 0; set(e, "idle", 1); g.audio.playBossRoar(); g.vfx.addShake(20); g.vfx.addFlash(e.color, 0.2, 0.16); g.vfx.addRing(e.x, e.y, 280, "#f5c451", 9, 0.55); g.vfx.addText(e.x, e.y - e.r - 34, phase === 3 ? "狂怒" : "变招", "#f5c451", 30, -34, 1.2); g.world?.mercy(e); if (!isAlone(e)) g.world?.call(e, e.adds, Math.min(phase, crowdRoom(g))); return; }
  if (advanceTechnique(e, g, dt)) return;
  e.stateTimer -= dt * (pace - 1);
  if (e.state === "idle") {
    const go = dist > e.reach + 50 ? 1 : dist < e.reach - 90 ? -0.7 : 0, a = toPlayer + (go ? 0 : Math.PI / 2 * e.side), s = e.speed * (go || 0.6); e.vx += (Math.cos(a) * s - e.vx) * Math.min(1, dt * 3.4); e.vy += (Math.sin(a) * s - e.vy) * Math.min(1, dt * 3.4); e.angle = toPlayer;
    if (e.stateTimer <= 0) {
      if (beginTechnique(e, g, e.turnIdx)) return;
      const list = def.phases[e.phase - 1];
      e.move = list[e.turnIdx++ % list.length]; e.chain = undefined; e.slump = false;
      const m = MOVES[e.move];
      e.windupAngle = toPlayer; e.castTime = m.cast;
      set(e, m.parry ? "windup" : "cast", m.cast);
      if (m.parry) g.audio.playWarning();
    }
    return;
  }
  const m = MOVES[e.move];
  if (e.state === "windup" || e.state === "cast") {
    e.vx *= Math.exp(-8 * dt); e.vy *= Math.exp(-8 * dt); if (m.track && e.stateTimer > 0.2) e.windupAngle = toPlayer; e.angle = e.windupAngle;
    if (e.stateTimer <= 0) { const more = m.fire(e, g); if (more === undefined) set(e, "idle", e.rest); else if (more > 0) set(e, "act", more); }
  } else if (e.state === "act") { m.run(e, dt, g); if (e.stateTimer <= 0) set(e, "idle", e.rest); }
  else if (e.state === "lunge") { if (fxRandom() < 0.7) g.vfx.spawnSparks(e.x, e.y, 2, e.color, e.windupAngle + Math.PI, 0.8, 120, 260); if (e.stateTimer <= 0) { if (e.chain > 0) { e.windupAngle = toPlayer; set(e, "windup", 0.46); } else { const down = m.land?.(e, g); set(e, down ? "act" : "idle", down || e.rest * 1.15); } } }
}

function draw(g, e, time, isBloom) {
  drawLordArt(g, e, time, isBloom, e.def ||= LORD_INDEX.get(e.type));
}

// 地面预警：冲锋画路线，激光画线，扫射画扇形
function telegraph(g, e) {
  if (e.beam !== null && e.beam !== undefined) { g.save(); g.lineCap = "round"; for (const [w, c, a] of [[34, e.color, 0.35], [18, e.color, 0.9], [7, "#ffffff", 1]]) { g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(e.x + Math.cos(e.beam) * e.beamLength, e.y + Math.sin(e.beam) * e.beamLength); g.stroke(); } g.restore(); }
  if (e.state !== "windup" && e.state !== "cast") return;
  const k = 1 - Math.max(0, e.stateTimer) / (e.castTime || 0.5), m = MOVES[e.move]; g.save(); g.strokeStyle = e.color; g.fillStyle = e.color; g.globalAlpha = 0.35 + k * 0.5; g.lineWidth = 3;
  const ray = (a, len) => { g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(e.x + Math.cos(a) * len, e.y + Math.sin(a) * len); g.stroke(); };
  if (m.parry) { g.strokeStyle = "#f5c451"; g.lineWidth = 5; g.setLineDash([16, 10]); ray(e.windupAngle, 420); }
  else if (m.lines) for (let i = 0, n = m.lines(e); i < n; i++) ray(e.windupAngle + i / n * TAU, 1200);
  else if (e.move === "sweep") { g.globalAlpha = 0.12 + k * 0.14; g.beginPath(); g.moveTo(e.x, e.y); g.arc(e.x, e.y, 620, e.windupAngle - 1.25, e.windupAngle + 1.25); g.fill(); }
  else { g.beginPath(); g.arc(e.x, e.y, e.r + 16 + (1 - k) * 46, 0, TAU); g.stroke(); }
  g.restore();
}

const L = (points, inner, ring, arms, spread, reach, hand, face, extra = {}) => ({ points, inner, ring, arms, spread, reach, hand, face, ...extra });
export const lords = [
  lord("lord_harbor", "雨夜刽子手", "雨港的钥匙在他刀下", "#35e6ff", "#ffffff", { r: 49, hp: 1700, speed: 190, rest: 1.1, reach: 170 }, L(5, 0.62, 3, 2, 1.5, 0.9, "blade", "slit"), "hound", [["charge", "fan", "charge"], ["blink", "fan", "slam", "charge"], ["blink", "charge", "ring", "blink", "slam"]]),
  lord("lord_market", "千面商人", "每一张脸都要收你的钱", "#ffb347", "#ff5fa2", { r: 51, hp: 1800, speed: 130, rest: 0.9, reach: 320 }, L(8, 0.88, 6, 4, 0.8, 0.7, "orb", "eyes", { turns: true }), "skater", [["fan", "mines", "summon"], ["blink", "fan", "mines", "ring"], ["wall", "blink", "mines", "spiral", "summon"]]),
  lord("lord_forge", "熔心监工", "锤声一停就轮到你", "#ff7a2e", "#ffe08a", { r: 61, hp: 1450, speed: 95, rest: 1.4, reach: 210 }, L(6, 0.92, 4, 2, 1.7, 0.8, "hammer", "core", { mid: "#5a3322" }), "bomber", [["slam", "ring", "slam"], ["slam", "rain", "charge", "slam"], ["slam", "slam", "rain", "sweep", "charge"]]),
  lord("lord_ice", "冻湖女王", "她只在你停下时才动", "#9be8ff", "#e8fbff", { r: 49, hp: 1650, speed: 150, rest: 0.8, reach: 380 }, L(6, 0.42, 6, 0, 0, 0, "orb", "eyes", { light: "#d8f4ff", mid: "#4a7894" }), "shellback", [["ring", "wall", "fan"], ["cross", "ring", "wall", "mines"], ["spiral", "wall", "cross", "ring", "rain"]]),
  lord("lord_metro", "末班车长", "没有票的人留在隧道里", "#5ef2c2", "#ffd166", { r: 56, hp: 2000, speed: 170, rest: 0.8, reach: 240 }, L(4, 0.98, 8, 2, 2.6, 0.5, "hammer", "slit"), "drone", [["charge", "wall", "fan"], ["charge", "sweep", "wall", "summon"], ["charge", "wall", "sweep", "charge", "rain"]]),
  lord("lord_wreck", "锈锚船长", "把你也拖进海底", "#7fd8ff", "#ffb347", { r: 61, hp: 1800, speed: 100, rest: 1, reach: 260 }, L(7, 0.8, 5, 1, 0, 1.3, "claw", "eyes", { mid: "#4a4a40" }), "shellback", [["pull", "fan", "slam"], ["pull", "ring", "charge", "pull"], ["pull", "slam", "cross", "pull", "fan"]]),
  lord("lord_garden", "百花司", "花开的时候别呼吸", "#c8f7a6", "#ff9ecb", { r: 51, hp: 1500, speed: 120, rest: 0.75, reach: 340 }, L(9, 0.55, 9, 0, 0, 0, "orb", "core", { turns: true, light: "#e8ffd8", mid: "#4f8a62" }), "prism", [["spiral", "summon", "ring"], ["spiral", "rain", "ring", "summon"], ["spiral", "wall", "spiral", "rain", "ring"]]),
  lord("lord_park", "提线小丑", "轮到你上台了", "#ff7ac0", "#ffe08a", { r: 49, hp: 2900, speed: 220, rest: 0.6, reach: 200 }, L(5, 0.7, 4, 4, 1.4, 1, "orb", "eyes", { turns: true }), "bomber", [["blink", "mines", "fan"], ["mines", "blink", "ring", "charge"], ["blink", "blink", "mines", "spiral", "charge"]]),
  lord("lord_temple", "山门剑圣", "三刀之内，见真章", "#9fe8b8", "#f5c451", { r: 41, hp: 1300, speed: 240, rest: 0.55, reach: 160 }, L(3, 0.5, 3, 1, 0, 1.2, "blade", "slit"), "duelist", [["charge", "charge", "blink"], ["blink", "charge", "fan", "charge"], ["blink", "charge", "ring", "blink", "cross", "charge"]]),
  lord("lord_prison", "独眼典狱长", "他的灯照到谁，谁就别想走", "#ff6a5a", "#fff2b0", { r: 63, hp: 2570, speed: 85, rest: 0.9, reach: 360 }, L(8, 0.94, 3, 3, 1.2, 0.6, "claw", "core"), "hound", [["sweep", "summon", "fan"], ["sweep", "cross", "charge", "summon"], ["sweep", "sweep", "cross", "ring", "charge"]]),
  lord("lord_clock", "停摆钟匠", "你的时间到了", "#ffd166", "#ff8a4a", { r: 56, hp: 2060, speed: 110, rest: 0.85, reach: 300 }, L(12, 0.84, 12, 2, 2.1, 1.1, "hammer", "core", { turns: true, mid: "#7a5c30" }), "coil", [["cross", "ring", "mines"], ["cross", "sweep", "ring", "slam"], ["cross", "spiral", "cross", "mines", "sweep"]]),
  lord("lord_mirror", "倒影自我", "它学过你的每一招", "#a9b8ff", "#ff9ae0", { r: 41, hp: 1890, speed: 260, rest: 0.6, reach: 190 }, L(4, 0.4, 4, 2, 1, 0.9, "blade", "slit", { light: "#cfd8ff", mid: "#33446a" }), "phantom", [["blink", "fan", "charge"], ["blink", "wall", "blink", "fan"], ["blink", "charge", "wall", "blink", "ring", "charge"]]),
  lord("lord_power", "雷塔之心", "整座塔都是它的神经", "#8ea2ff", "#f7f38a", { r: 59, hp: 1700, speed: 70, rest: 0.75, reach: 380 }, L(6, 0.6, 3, 0, 0, 0, "orb", "core", { turns: true, mid: "#3d3a78" }), "coil", [["rain", "cross", "ring"], ["rain", "sweep", "rain", "cross"], ["rain", "spiral", "cross", "rain", "wall"]]),
  lord("lord_beast", "背脊萨满", "巨兽听她的鼓", "#ffc98a", "#7fe0c8", { r: 54, hp: 1250, speed: 125, rest: 0.8, reach: 300 }, L(7, 0.66, 5, 2, 1.8, 0.8, "claw", "eyes", { mid: "#6a4a2a" }), "mortar", [["summon", "slam", "rain"], ["pull", "rain", "summon", "slam"], ["slam", "pull", "rain", "ring", "summon"]]),
  lord("lord_library", "禁书管理员", "请保持安静", "#ffcf8a", "#9ad0ff", { r: 51, hp: 2090, speed: 115, rest: 0.7, reach: 360 }, L(4, 0.86, 6, 6, 0.9, 0.7, "hammer", "slit", { turns: false, mid: "#6a4a32" }), "phantom", [["wall", "fan", "summon"], ["wall", "mines", "wall", "spiral"], ["wall", "cross", "wall", "blink", "spiral"]]),
  lord("lord_airship", "风暴提督", "这艘船沉之前，你先沉", "#dbe8ff", "#ff5a5a", { r: 61, hp: 2130, speed: 140, rest: 0.7, reach: 330 }, L(6, 0.76, 8, 3, 1.3, 0.8, "blade", "core", { mid: "#4f6078" }), "drone", [["rain", "fan", "charge"], ["wall", "rain", "sweep", "charge"], ["rain", "wall", "slam", "sweep", "spiral"]]),
];
const LORD_INDEX = new Map(lords.map(l => [l.id, l]));
