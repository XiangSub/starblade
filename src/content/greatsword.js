// 断江巨剑：看准一下，用一刀换别人三刀。点按马上就挥（横扫、反撩、竖劈）；按住不放，挥完这一下就开始蓄力，松手竖劈。
// 蓄力分三级，越久越重、劈得越远；蓄过头，力气散了，掉回二级。
// 右键是肩撞：往前撞一步，挨的第一下减半，正蓄着的力不断；撞断正在出手的人算看破，蓄力直接升一级
import { hitGuard } from "../finisher.js";
import { isOpen } from "./dagger-step.js";
import { glideTo } from "./glide.js";
import { reachMult } from "./reach.js";
import { DragMarks } from "../world/drag-carry.js";
import { chopSpotOf, dragTipOf, sweepSpotOf } from "../world/hero-anim.js";
import { clash, kickUp, pushAir, splitGround } from "./blunt-hit.js";
import { alongLine, clearBullets, cooldownLeft, cooldownStatus, freshCooldown, inCircle, isFacing, isStriking, landed, pressing, startCooldown, stepCooldown } from "./right-click.js";

export const HEAVE = Object.freeze({
  levels: Object.freeze([ // damage 乘在末击上，range 乘在末击的距离上
    Object.freeze({ at: 0, damage: 1, range: 1 }),
    Object.freeze({ at: 0.35, damage: 1.4, range: 1.04 }),
    Object.freeze({ at: 0.85, damage: 2.35, range: 1.1 }),
    Object.freeze({ at: 1.45, damage: 3.55, range: 1.18 }),
  ]),
  over: 2.3, spill: 2, // 按过这么久力气就散了，只剩这一级
  crisp: 0.2, // 刚蓄满的这一小会儿松手，算掐准
  start: 0.07, // 上一下快收完时接着蓄，不让按住变成连挥
  slow: 0.5,
});
export const SHOULDER = Object.freeze({
  cooldown: 3, distance: 135, time: 0.2,
  brace: 0.4, soak: 0.5, // 撞出去这么久内，挨的第一下只算这么多
  reach: 46, damage: 26, push: 430, stun: 0.4, follow: 0.9,
});
const BURIED = 46; // 竖劈时剑尖这么长一截埋在沟里
const BITE = 0.075; // 横扫出手后这么久剑尖磕到地上
const FULL = HEAVE.levels.at(-1).at, TOP = HEAVE.levels.length - 1;
const BRASS = "#e2c275", PALE = "#fff1c9", HOT = "#ff8a3d";

const marks = new WeakMap(); // 每一局一份地上的划痕
const fresh = () => ({ ...freshCooldown(), charging: false, swung: false, t: 0, level: 0, heaving: 0, crisp: false, steady: 0, head: 0, ram: 0, brace: 0, hit: null, fed: false });
export const heaveState = p => (p.heave ||= fresh());
const perk = id => !!globalThis.window?.__STARBLADE_MASTERY__?.hasVariant("greatsword", id); // 熟练度词条
const QUICK = 0.22; // 「一息蓄势」：一级来得这么快

// ---------- 左键蓄力 ----------
const levelAt = t => (t >= HEAVE.over ? HEAVE.spill : Math.max(HEAVE.levels.findLastIndex(o => t >= o.at), perk("quick_heave") && t >= QUICK ? 1 : 0));

function chargeUp(game, s, dt) {
  const p = game.player;
  if (p.frozen || p.guard?.broken > 0 || game.world?.down > 0) { s.charging = false; return; }
  p.slashCd = Math.max(p.slashCd, 0.1);
  p.comboReset = Math.max(p.comboReset, 0.5);
  s.t += dt * (p.ult?.heaveSpeed || 1) * (p.moveMods?.heaveSpeed || 1);
  const level = levelAt(s.t);
  if (level > s.level) {
    const full = level === TOP;
    game.audio.playQuakeCharge(Math.min(2, level));
    game.vfx.addRing(p.x, p.y, 40 + level * 18, full ? PALE : BRASS, full ? 5 : 4, 0.24);
    game.vfx.spawnSparks(p.x, p.y - 28, 6 + level * 5, full ? PALE : BRASS);
  } else if (level < s.level) { // 蓄过头
    game.audio.playParryWhiff();
    game.vfx.spawnSparks(p.x, p.y - 28, 8, HOT);
  }
  s.level = level;
  if (!game.lmbDown) release(game, s);
}

function release(game, s) {
  const p = game.player, { level, t } = s;
  s.charging = false;
  p.slashCd = 0;
  if (level === 0) return; // 只多按了一小会儿，接着点就是下一刀
  s.crisp = level === TOP && t - FULL <= HEAVE.crisp;
  if (s.crisp) game.events.emit("precise", { player: p });
  p.comboStep = 2; p.comboReset = 1;
  s.heaving = level;
  game._trySlash();
  s.heaving = 0;
}

// ---------- 右键肩撞 ----------
function pressShoulder(game) {
  const p = game.player, s = heaveState(p), { wait, off, dummy } = pressing(game);
  if (wait) return false;
  if (off) return true;
  if (cooldownLeft(game, s) > 0 && !dummy) { game.audio.playParryWhiff(); return true; }
  const a = p.aimAngle, spot = [1, 0.75, 0.5, 0.25].map(k => ({ x: p.x + Math.cos(a) * SHOULDER.distance * k, y: p.y + Math.sin(a) * SHOULDER.distance * k })).find(o => isOpen(game, o.x, o.y));
  if (spot && !dummy) glideTo(p, spot, SHOULDER.time, "dash");
  Object.assign(s, { ram: SHOULDER.time + 0.05, brace: SHOULDER.brace, hit: new Set(), aim: a, fed: false });
  pushAir(game, a, 6, 1.1); // 拿肩膀撞：风只在身后，脚底下蹬起一团土
  kickUp(game, p.x - Math.cos(a) * 14, p.y + 24, 44);
  game.audio.playDash(false);
  game.audio.playWallSlam({ style: "greatsword", x: p.x, y: p.y });
  if (dummy) { game.world.lesson.countered(); return true; }
  startCooldown(game, s, SHOULDER.cooldown * (p.moveMods?.ramCool || 1));
  return true;
}

function ram(game, s, dt) {
  const p = game.player;
  s.ram -= dt;
  const swept = clearBullets(game, inCircle(p.x, p.y, SHOULDER.reach));
  const met = game.enemies.filter(e => e.hp > 0 && !s.hit.has(e) && Math.hypot(e.x - p.x, e.y - p.y) <= SHOULDER.reach + e.r), caught = met.filter(isStriking);
  for (const e of met) {
    s.hit.add(e);
    if (caught.includes(e)) continue;
    if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, SHOULDER.stun);
    game.damageEnemy(e, Math.round(SHOULDER.damage * p.dmgMult), false, Math.cos(s.aim) * SHOULDER.push, Math.sin(s.aim) * SHOULDER.push, false, false, { slash: true, angle: s.aim });
    hitGuard(game, e, "heavy");
  }
  if (caught.length || swept.some(b => b.gold)) {
    game.counterFoes(caught, "看破", swept);
    if (s.charging) s.t = Math.max(s.t, HEAVE.levels[Math.min(TOP, s.level + 1)].at); // 撞断了，力气跟着涨一级
    else { p.comboStep = 2; p.comboReset = SHOULDER.follow; p.slashCd = 0; } // 没在蓄力，左键直接接竖劈
    p.glide = null; s.ram = 0;
  }
  if (met.length) {
    p.energy = Math.min(100, p.energy + (s.fed ? 0 : p.moveMods?.ramEnergy || 0)); s.fed = true;
    clash(game, s.aim, met, true); landed(game, met); game.hitstop = Math.max(game.hitstop, 0.04);
  }
}

export const greatsword = {
  id: "greatsword",
  name: "断江巨剑",
  en: "RIVERCLEAVE GREATSWORD",
  icon: "greatsword",
  color: BRASS,
  heavyColor: PALE,
  tag: "三级蓄力 · 肩撞扛击",
  desc: "一刀换别人三刀。点按横扫、反撩、竖劈；按住不放，挥完就蓄力，三级，松手竖劈，蓄过头会散掉一级。右键肩撞往前一步，挨的第一下减半，蓄着的力不断，撞断出手还能再涨一级。",
  comboLen: 3,
  baseDmg: 58,
  heavyDmg: 92,
  baseRange: 128,
  heavyRange: 136,
  baseArc: 2.3,
  heavyArc: 0.92,
  cd: 0.36,
  heavyCd: 0.6,
  lunge: 150,
  heavyLunge: 190,
  knock: 360,
  heavyKnock: 620,
  speedMult: 0.96,
  armorBonus: 0.12,
  style: "greatsword",
  rightClick: pressShoulder,
  rightName: "肩撞",
  onStow: ({ player: { heave: s } }) => { if (s) Object.assign(s, { charging: false, swung: false, t: 0, level: 0, ram: 0, brace: 0 }); },
  moveMult: ({ player: { heave: s } }) => (s?.charging ? HEAVE.slow : 1),

  update(game, dt) {
    const p = game.player, s = heaveState(p);
    if (!marks.has(game) && game.events?.on) marks.set(game, new DragMarks(game, () => dragTipOf(game)));
    stepCooldown(game, s, dt);
    s.brace = Math.max(0, s.brace - dt);
    if (s.ram > 0) ram(game, s, dt);
    if (!game.lmbDown) s.swung = false;
    if (s.charging) chargeUp(game, s, dt);
    else if (game.lmbDown && s.swung && p.slashCd <= HEAVE.start && !(p.dashTimer > 0) && !p.frozen) {
      Object.assign(s, { charging: true, t: game.time < s.steady ? HEAVE.levels[2].at : s.head, level: 0, steady: 0, head: 0 }); // steady：招式「不动如山」
      p.slashCd = Math.max(p.slashCd, 0.1);
      game.buffers.slash = 0;
    }
  },

  onSlash(game, attack) {
    const p = game.player, s = heaveState(p);
    s.swung = !!game.lmbDown; // 这一下挥完还按着，就开始蓄
    if (!attack.isHeavy) return;
    const power = HEAVE.levels[s.heaving], { aim } = attack, far = greatsword.heavyRange * reachMult(p, attack.rangeMult * power.range);
    attack.heave = s.heaving; // 招式树看它
    attack.damageMult *= power.damage * (s.crisp && s.heaving && perk("crisp_edge") ? 1.2 : 1);
    attack.rangeMult *= power.range;
    if (!s.heaving) return;
    if (s.heaving >= 2 && perk("wave_breaker")) clearBullets(game, alongLine(p, { x: p.x + Math.cos(aim) * far, y: p.y + Math.sin(aim) * far }, 60));
    if (s.heaving === TOP && perk("river_split")) for (const e of game.enemies) if (e.hp > 0 && (e.isBoss || e.elite) && isFacing(p, e, far, 0.5)) hitGuard(game, e, "heavy");
    game.vfx.addShake(6 + s.heaving * 4, Math.cos(aim), Math.sin(aim));
    game.audio.playQuake(s.heaving - 1);
  },

  // 三下都是剑自己抡过去（heave-pose.js），没有飞出去的刀光。横扫完剑尖磕在地上；竖劈从剑尖往前裂开一道沟，裂到打得到的地方为止
  swing(game, { aim, radius, isHeavy, step }) {
    const p = game.player;
    if (!isHeavy) {
      if (step === 0) { const bite = sweepSpotOf(p); kickUp(game, bite.x, bite.y, 30, BITE); }
      return true;
    }
    const { heaving } = heaveState(p), spot = chopSpotOf(p, aim), from = { x: spot.x - Math.cos(aim) * BURIED, y: spot.y - Math.sin(aim) * BURIED };
    splitGround(game, from, aim, Math.max(BURIED * 2, radius - Math.hypot(from.x - p.x, from.y - p.y)), 12 + heaving * 3);
    kickUp(game, spot.x, spot.y, 34 + heaving * 7);
    game.vfx.spawnSparks(spot.x, spot.y, 4 + heaving * 3, heaving === TOP ? PALE : BRASS, aim, 1.4, 120, 340);
    game.vfx.addShake(5.5, Math.cos(aim), Math.sin(aim));
    return true;
  },

  // 肩撞那一下扛着，只扛一次
  onHurt(game, dmg) {
    const p = game.player, s = p.heave;
    if (!(s?.brace > 0)) return dmg;
    s.brace = 0;
    if (perk("iron_ram")) p.hp = Math.min(p.maxHp, p.hp + 8);
    game.vfx.addRing(p.x, p.y, 54, BRASS, 4, 0.22);
    game.audio.playGuardReady();
    return Math.max(1, Math.round(dmg * SHOULDER.soak));
  },

  status(game) {
    const s = game.player.heave;
    if (!s) return null;
    if (s.charging) return { icon: "greatsword", label: s.t >= HEAVE.over ? "蓄过头了" : `蓄力 ${s.level}`, frac: Math.min(1, s.t / FULL), bright: s.level === TOP, low: s.t > HEAVE.over };
    return cooldownStatus(game, s, "greatsword", "肩撞");
  },
};
