// 连星双铳：贴着打的连发。按住左键左右手轮流开火，六发一匣，最后一发两枪齐放、能打穿。离得越远越不疼。
// 右键是贴脸轰一枪：把面前的人崩开，自己往后滑一步，剩下的子弹退掉，马上换弹；轰断正在出手的人算看破。
// 换弹时脚下的圈走到金色那一段，再按一次右键就是掐准：立刻装好，这一匣更疼。冲刺穿过人会留下标记，再打中就炸
import { hitGuard } from "../finisher.js";
import { drawFootRing } from "../foot-ring.js";
import { random } from "../rng.js";
import { isPrimed } from "./paths/prime.js";
import { reachMult, sightReach } from "./reach.js";
import { pressing, strikeFront } from "./right-click.js";

const ID = "pistols", STAR = "#ff8fb0", PALE = "#ffe9f0", GOLD = "#ffd166", TAU = Math.PI * 2;

export const MAG = Object.freeze({
  size: 6, reload: 0.9, sweet: Object.freeze([0.5, 0.7]), // 换弹走到这一段再按，算掐准
  hot: 1.2, // 掐准的那一匣多疼
  top: 1.6, // 这么久没开枪，自己悄悄补满
});
export const SHOT = Object.freeze({ speed: 1250, reach: 340, near: 180, fade: 400, least: 0.45 }); // near 以内最疼，再远慢慢掉，最少剩这么多
export const BLAST = Object.freeze({ reach: 96, arc: 0.95, damage: 46, push: 640, stun: 0.5, back: 640 });
export const MARK = Object.freeze({ last: 5, reach: 24, damage: 58, radius: 78 });

const perk = id => !!globalThis.window?.__STARBLADE_MASTERY__?.hasVariant(ID, id); // 熟练度词条
const sizeOf = p => MAG.size + (p.moveMods?.gunMag || 0);
export const gunsOf = p => (p.guns ||= { ammo: sizeOf(p), hot: false, reload: 0, total: MAG.reload, tried: false, idle: 0, side: 0, kick: [0, 0], met: null, flash: 0, light: 0 });
const progress = s => 1 - s.reload / s.total;
const sweetOf = p => [MAG.sweet[0] - (p.moveMods?.gunSweet || 0) / 2, MAG.sweet[1] + (p.moveMods?.gunSweet || 0) / 2];
const inSweet = (p, s) => { const k = progress(s), [from, to] = sweetOf(p); return s.reload > 0 && k >= from && k <= to; };

// ---------- 弹匣 ----------
function load(game, s, hot) {
  const p = game.player;
  Object.assign(s, { ammo: sizeOf(p), hot, reload: 0, tried: false, flash: 0.35, idle: 0 });
  if (!hot) { game.audio.playGunLoad(false); return; }
  game.audio.playGunLoad(true);
  game.vfx.addRing(p.x, p.y, 64, GOLD, 5, 0.26);
  game.vfx.addText(p.x, p.y - 62, "满匣!", GOLD, 18, -40, 0.6);
  if (perk("hot_hands")) p.energy = Math.min(100, p.energy + 4);
  game.events.emit("gun:hot", { player: p });
}

function startReload(game, s) {
  const time = MAG.reload * (perk("fast_hands") ? 0.8 : 1) * (game.player.moveMods?.gunMag ? 0.9 : 1);
  if (game.player.ult?.endless) { load(game, s, s.hot); return; }
  Object.assign(s, { ammo: 0, hot: false, reload: time, total: time, tried: false });
  game.audio.playGunEmpty();
}

// ---------- 右键 ----------
function pressBlast(game) {
  const p = game.player, s = gunsOf(p), { wait, off, dummy } = pressing(game);
  if (wait) return false;
  if (off) return true;
  if (s.reload > 0 && !dummy) { // 正在换弹：掐点，只能试一次
    if (s.tried) return true;
    s.tried = true;
    if (inSweet(p, s)) load(game, s, true);
    else game.audio.playParryWhiff();
    return true;
  }
  const a = p.aimAngle, x = p.x + Math.cos(a) * 34, y = p.y + Math.sin(a) * 34, wide = p.moveMods?.gunBlast || 1;
  s.kick = [1, 1];
  game.vfx.addSlash({ x, y, angle: a, arc: 1.9, radius: BLAST.reach * wide - 34, dir: 1, color: STAR, core: "#ffffff", width: 40, life: 0.16 });
  game.vfx.spawnSparks(x, y, 18, GOLD, a, 0.9, 200, 560);
  game.vfx.addShake(8, -Math.cos(a), -Math.sin(a));
  game.audio.playGun(true);
  if (dummy) { game.world.lesson.countered(); return true; }
  const seen = game.stats.parries;
  strikeFront(game, { ...BLAST, reach: BLAST.reach * wide, damage: BLAST.damage * (p.moveMods?.gunHurt || 1) });
  p.vx -= Math.cos(a) * BLAST.back; p.vy -= Math.sin(a) * BLAST.back;
  p.slashCd = Math.max(p.slashCd, 0.12);
  if (game.stats.parries > seen) load(game, s, true); // 看破了，枪里直接是热的
  else startReload(game, s);
  return true;
}

// ---------- 开火 ----------
function fire(game, s, attack, power) {
  const p = game.player, { aim, isHeavy } = attack, side = [Math.cos(aim + Math.PI / 2), Math.sin(aim + Math.PI / 2)];
  const both = isHeavy || (s.hot && p.moveMods?.gunTwin), hands = both ? [0, 1] : [s.side], share = both && !isHeavy ? p.moveMods.gunTwin : 1;
  const crit = isHeavy || game.rollCrit(), base = (isHeavy ? pistols.heavyDmg / 2 : pistols.baseDmg * share) * p.dmgMult * power * (s.hot ? MAG.hot : 1) * (crit ? p.critMult : 1);
  const shot = { arrows: [], ratio: isHeavy ? 1 : 0 };
  for (const hand of hands) {
    const a = aim + (isHeavy ? 0 : (random() - 0.5) * 0.05), off = hand ? -9 : 9, speed = SHOT.speed * (isHeavy ? 1.12 : 1);
    const b = {
      x: p.x + Math.cos(aim) * 36 + side[0] * off, y: p.y + Math.sin(aim) * 36 + side[1] * off - 4, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, angle: a,
      r: isHeavy ? 10 : 7, dmg: Math.max(1, Math.round(base)), color: s.hot ? GOLD : hand ? "#8fdcff" : STAR, friendly: true, life: sightReach(game, p.x, p.y, a, SHOT.reach * reachMult(p)) / speed - 36 / speed, cause: { ranged: true, gun: true, heavy: isHeavy, crit, angle: a, from: { x: p.x, y: p.y } },
      ...((isHeavy || p.moveMods?.gunPierce) && { pierce: true, hitSet: new Set() }),
    };
    game.bullets.push(b);
    shot.arrows.push(b);
    s.kick[hand] = 1;
    game.vfx.spawnSparks(b.x, b.y, 2, GOLD, a, 0.5, 120, 300);
  }
  s.side = 1 - s.side;
  game.vfx.addShake(isHeavy ? 6 : 1.4, -Math.cos(aim), -Math.sin(aim));
  game.events.emit("ranged:shot", { player: p, weapon: pistols, shot });
}

// ---------- 打中 ----------
function hook(game) {
  if (game.__GUNS__ || !game.events?.on) return;
  game.__GUNS__ = true;
  const { events } = game;
  events.on("before:hit", hit => { // 越远越不疼
    const { cause, enemy: e } = hit;
    if (!cause?.gun || !cause.from) return;
    const p = game.player, near = (SHOT.near + (perk("long_barrel") ? 60 : 0)) * reachMult(p), away = Math.hypot(e.x - cause.from.x, e.y - cause.from.y) - e.r;
    if (away > near) hit.damage *= Math.max(SHOT.least, 1 - (away - near) / SHOT.fade);
  });
  events.on("hit", ({ enemy: e, cause }) => {
    if (!cause?.gun) return;
    const p = game.player, s = gunsOf(p);
    if (cause.heavy) { hitGuard(game, e, "heavy"); if (p.moveMods?.gunBurst) burst(game, e.x, e.y, 90, p.moveMods.gunBurst, STAR); }
    else if (++s.light % 2 === 0) hitGuard(game, e, "light"); // 射得快，两发才算一下
    if (cause.heavy && e.hp <= 0 && perk("last_word") && s.reload > 0) load(game, s, true);
    if (!(e.gunMark > game.time)) return;
    e.gunMark = 0;
    const more = perk("big_mark") ? 1.5 : 1;
    burst(game, e.x, e.y, MARK.radius * more, MARK.damage * more, GOLD);
    events.emit("gun:burst", { player: p, enemy: e });
  });
  events.on("draw", ({ ctx, isBloom }) => { if (!isBloom) drawMarks(ctx, game); });
  events.on("draw:ground", ({ ctx }) => { if (game.weapon?.id === ID && game.mode === "playing") drawMag(ctx, game); });
}

function burst(game, x, y, radius, damage, color) {
  game.vfx.addRing(x, y, radius, color, 6, 0.26);
  game.vfx.spawnSparks(x, y, 10, color, null, TAU, 120, 380);
  for (const e of game.enemies.slice()) if (e.hp > 0 && Math.hypot(e.x - x, e.y - y) <= radius + e.r) { const a = Math.atan2(e.y - y, e.x - x); game.damageEnemy(e, Math.round(damage * game.player.dmgMult), true, Math.cos(a) * 180, Math.sin(a) * 180); }
}

function drawMarks(ctx, game) {
  for (const e of game.enemies) {
    if (!(e.gunMark > game.time) || e.hp <= 0) continue;
    const k = Math.min(1, e.gunMark - game.time), beat = 1 + 0.12 * Math.sin(game.time * 9);
    ctx.save(); ctx.translate(e.x, e.y - e.r - 26); ctx.scale(beat, beat); ctx.globalAlpha *= k;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(2.6, -2.6); ctx.lineTo(9, 0); ctx.lineTo(2.6, 2.6); ctx.lineTo(0, 9); ctx.lineTo(-2.6, 2.6); ctx.lineTo(-9, 0); ctx.lineTo(-2.6, -2.6); ctx.closePath();
    ctx.fillStyle = GOLD; ctx.strokeStyle = "#070916"; ctx.lineWidth = 2.4; ctx.stroke(); ctx.fill(); ctx.restore();
  }
}

// 平时脚下的圈是还剩几发；换弹时是一圈表盘，金色那段就是该按的时候
function drawMag(ctx, game) {
  const p = game.player, s = gunsOf(p);
  if (s.reload <= 0) { drawFootRing(ctx, game, { frac: s.ammo / sizeOf(p), color: s.hot ? GOLD : STAR, width: s.hot ? 3.4 : 2.4 }); return; }
  const r = game.world ? 41 : 30, flat = 0.38, k = progress(s), [from, to] = sweetOf(p), at = v => (v - (from + to) / 2) * TAU, /* 金色那段正好在右手边，不被脚下的格子挡住 */ ready = inSweet(p, s) && !s.tried;
  const arc = (a, b, color, width) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.ellipse(0, 0, r, r * flat, 0, at(a), at(b)); ctx.stroke(); };
  ctx.save(); ctx.translate(p.x, p.y + (game.world ? 31 : 22)); ctx.lineCap = "butt";
  arc(0, 1, "#0a1024", 8); arc(0, 1, "#46526f", 3);
  if (!s.tried) arc(from, to, ready ? "#ffffff" : GOLD, ready ? 9 : 6);
  arc(0, k, STAR, 3);
  ctx.beginPath(); ctx.ellipse(Math.cos(at(k)) * r, Math.sin(at(k)) * r * flat, 6, 4.6, 0, 0, TAU); ctx.fillStyle = ready ? "#ffffff" : PALE; ctx.strokeStyle = "#070916"; ctx.lineWidth = 2; ctx.fill(); ctx.stroke();
  ctx.restore();
}

export const pistols = {
  id: ID,
  name: "连星双铳",
  en: "BINARY PISTOLS",
  icon: "pistols",
  color: STAR,
  heavyColor: GOLD,
  tag: "贴身连射 · 掐点换弹",
  desc: "按住左键左右开火，六发一匣，最后一发两枪齐放。离得越近越疼。右键贴脸轰开人，顺势后滑换弹；脚下的圈走到金色再按右键，立刻装好，下一匣更疼。冲刺穿过人会留下标记，再打中就炸。",
  comboLen: 6,
  baseDmg: 33,
  heavyDmg: 92,
  baseRange: 180,
  heavyRange: 220,
  baseArc: 0.5,
  heavyArc: 0.6,
  cd: 0.135,
  heavyCd: 0.2,
  lunge: 0,
  heavyLunge: -90,
  knock: 120,
  heavyKnock: 320,
  speedMult: 1.03,
  style: ID,
  ranged: true,
  riposte: { name: "回手一枪", range: 1, color: GOLD },
  rightClick: pressBlast,
  rightName: "轰退",
  onEquip: hook,
  swapFlies: true, // 换到双铳：子弹飞到了才算换刃的那一下
  onStow: ({ player: { guns: s } }) => { if (s) s.kick = [0, 0]; },
  onReturn: ({ player: p }, seconds) => { const s = gunsOf(p); if (s.reload > 0 && (s.reload -= seconds) <= 0) Object.assign(s, { reload: 0, ammo: sizeOf(p), tried: false }); }, // 收着的时候也在换弹

  update(game, dt) {
    hook(game);
    const p = game.player, s = gunsOf(p);
    s.kick = s.kick.map(k => Math.max(0, k - dt / 0.13));
    s.flash = Math.max(0, s.flash - dt);
    if (s.reload > 0) {
      s.reload = Math.max(0, s.reload - dt * p.atkSpeedMult);
      if (s.reload <= 0) load(game, s, false);
      else { p.slashCd = Math.max(p.slashCd, 0.05); game.buffers.slash = 0; }
    } else if (s.ammo < sizeOf(p) && (s.idle += dt) > MAG.top) load(game, s, s.hot);
    // 第几发就是连招的第几下，最后一发才是末击
    p.comboStep = s.ammo <= 1 || isPrimed(game) ? pistols.comboLen - 1 : Math.min(pistols.comboLen - 2, sizeOf(p) - s.ammo);
    p.comboReset = 0.5;
    if (!(p.dashTimer > 0)) { s.met = null; return; }
    s.met ||= new Set();
    for (const e of game.enemies) if (e.hp > 0 && !s.met.has(e) && Math.hypot(e.x - p.x, e.y - p.y) <= p.r + e.r + MARK.reach) { s.met.add(e); e.gunMark = game.time + MARK.last; game.vfx.addRing(e.x, e.y, e.r + 22, GOLD, 3, 0.2); }
  },

  onSlash(game, attack) {
    const p = game.player, s = gunsOf(p);
    s.idle = 0;
    fire(game, s, attack, attack.damageMult);
    Object.assign(attack, { shot: true, damageMult: 0, rangeMult: 0.01 }); // 不挥刀，伤害都在子弹上
    s.ammo = Math.max(0, s.ammo - 1);
    if (s.ammo <= 0) startReload(game, s);
  },

  status(game) {
    const p = game.player, s = gunsOf(p), size = sizeOf(p);
    if (s.reload > 0) return { icon: ID, label: s.tried ? "换弹" : "换弹 · 掐准按右键", frac: progress(s), bright: inSweet(p, s) && !s.tried, low: s.tried };
    if (s.ammo >= size && !s.hot && s.flash <= 0) return null;
    return { icon: ID, label: `${s.hot ? "热弹" : "弹匣"} ${s.ammo} / ${size}`, frac: s.ammo / size, bright: s.hot, low: s.ammo <= 1 };
  },
};
