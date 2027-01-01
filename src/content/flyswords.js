// 悬星剑阵：六把小剑悬在背后，人站在这边，剑在那边打。
// 左键一把一把射出去，插在人身上或者地上，最后一把最重；放完了再按左键，剑自己飞回来。
// 右键收剑：外面的剑照直飞回来，路上的人再挨一遍，插在人身上的拔出来也算；手边没放出去的绕身扫一圈。扫到正在出手的人算看破
import { hitGuard } from "../finisher.js";
import { random } from "../rng.js";
import { drawOutSwords } from "../world/sword-array.js";
import { isPrimed } from "./paths/prime.js";
import { reachMult, sightReach } from "./reach.js";
import { alongLine, clearBullets, cooldownLeft, freshCooldown, inCircle, isStriking, landed, pressing, startCooldown, stepCooldown } from "./right-click.js";

const ID = "flyswords", STAR = "#9fb4ff", PALE = "#eef2ff", GOLD = "#ffd166";

export const ARRAY = Object.freeze({
  count: 6, speed: 1350, range: 330, // 射多快、多远
  back: 1500, wide: 20, damage: 22, // 收回来多快、扫多宽、每把多疼
  settle: 0.22, // 最后一把射出去这么久以后，再按左键才自己收，看得见它插上去
  gone: 1300, // 离人这么远（过门、复活），直接回到背后
});
export const SWEEP = Object.freeze({ cooldown: 0.8, reach: 92, damage: 24, push: 420, stun: 0.4 });

const perk = id => !!globalThis.window?.__STARBLADE_MASTERY__?.hasVariant(ID, id); // 熟练度词条
const owners = new WeakMap(); // 哪一发是哪把剑
const countOf = p => ARRAY.count + (p.moveMods?.swordMore || 0);
const freshSword = () => ({ state: "ready", x: 0, y: 0, angle: 0, foe: null, dx: 0, dy: 0, shot: null, hit: null });
export function arrayOf(p) {
  const s = (p.swordArray ||= { ...freshCooldown(), swords: [], spin: 0, call: null, cast: 0, since: 0 }), n = countOf(p);
  while (s.swords.length < n) s.swords.push(freshSword());
  if (s.swords.length > n) s.swords.length = n;
  return s;
}
const ready = s => s.swords.filter(o => o.state === "ready"), out = s => s.swords.filter(o => o.state === "stuck" || o.state === "flying");
export const readyCount = p => ready(arrayOf(p)).length;
const toHand = o => Object.assign(o, freshSword());

// ---------- 射出去 ----------
function launch(game, s, attack, power) {
  const p = game.player, o = ready(s)[0], { aim, isHeavy } = attack;
  if (!o) return;
  const a = aim + (isHeavy ? 0 : (random() - 0.5) * 0.03), crit = isHeavy || game.rollCrit(), range = sightReach(game, p.x, p.y, a, ARRAY.range * reachMult(p, perk("long_reach") ? 1.2 : 1));
  const base = (isHeavy ? flyswords.heavyDmg : flyswords.baseDmg) * p.dmgMult * power * (crit ? p.critMult : 1);
  const b = { x: p.x + Math.cos(a) * 30, y: p.y + Math.sin(a) * 30 - 6, vx: Math.cos(a) * ARRAY.speed, vy: Math.sin(a) * ARRAY.speed, angle: a, r: isHeavy ? 13 : 10, dmg: Math.max(1, Math.round(base)), color: isHeavy ? GOLD : STAR, friendly: true, hidden: true, life: (range - 30) / ARRAY.speed, cause: { ranged: true, sword: true, heavy: isHeavy, crit, angle: a } };
  owners.set(b.cause, o);
  game.bullets.push(b);
  Object.assign(o, { state: "flying", shot: b, x: b.x, y: b.y, angle: a, heavy: isHeavy });
  s.cast = 1; s.since = 0;
  game.vfx.spawnSparks(b.x, b.y, 3, STAR, a, 0.6, 90, 240);
  game.events.emit("ranged:shot", { player: p, weapon: flyswords, shot: { arrows: [b], ratio: isHeavy ? 1 : 0 } });
}

function stick(game, o, foe) {
  if (foe) { const a = o.angle; Object.assign(o, { state: "stuck", foe, dx: -Math.cos(a) * foe.r * 0.5 + (random() - 0.5) * foe.r * 0.7, dy: -Math.sin(a) * foe.r * 0.5 + (random() - 0.5) * foe.r * 0.7, shot: null }); return; }
  Object.assign(o, { state: "stuck", foe: null, shot: null, pulse: 0.5 });
  game.vfx.spawnSparks(o.x, o.y, 5, PALE, null, Math.PI * 2, 60, 180);
}

// ---------- 收回来 ----------
function recall(game, s) {
  const list = out(s);
  if (!list.length) return false;
  for (const o of list) {
    if (o.shot) { const i = game.bullets.indexOf(o.shot); if (i >= 0) game._removeBullet(i); }
    Object.assign(o, { state: "returning", hit: new Set(), shot: null, foe: null });
  }
  s.call = { hits: new Map(), right: new Set(), total: list.length };
  game.audio.playSwordCall(list.length);
  return true;
}

function flyBack(game, s, o, dt) {
  const p = game.player, dx = p.x - o.x, dy = p.y - 10 - o.y, d = Math.hypot(dx, dy) || 1, go = ARRAY.back * (perk("quick_call") ? 1.25 : 1) * dt, from = { x: o.x, y: o.y };
  if (d <= Math.max(26, go)) { sweepPath(game, s, o, from, { x: p.x, y: p.y }); toHand(o); return; }
  o.angle = Math.atan2(dy, dx); o.x += (dx / d) * go; o.y += (dy / d) * go;
  sweepPath(game, s, o, from, o);
}

function sweepPath(game, s, o, from, to) {
  const p = game.player, wide = ARRAY.wide, call = s.call;
  if (p.moveMods?.swordClear) clearBullets(game, alongLine(from, to, 30));
  for (const e of game.enemies.slice()) {
    if (e.hp <= 0 || o.hit.has(e) || !alongLine(from, to, wide + e.r)(e)) continue;
    o.hit.add(e);
    if (isStriking(e) && !call?.right.has(e)) { call?.right.add(e); game.counterFoes([e], "看破 · 收剑!!"); if (perk("calm_edge")) { s.readyAt = game.time; p.energy = Math.min(100, p.energy + 6); } }
    else if (call && !call.right.has(e)) { call.right.add(e); landed(game, [e]); } // 一次收剑，每个人只算一次「右键打中」
    const crit = game.rollCrit(), dmg = ARRAY.damage * p.dmgMult * (p.moveMods?.swordBack || 1) * (crit ? p.critMult : 1);
    game.damageEnemy(e, Math.max(1, Math.round(dmg)), crit, Math.cos(o.angle) * 90, Math.sin(o.angle) * 90, false, false, { ranged: true, sword: true, back: true, angle: o.angle });
    game.vfx.impact(e.x, e.y, o.angle, STAR, false);
    if (!call) continue;
    const n = (call.hits.get(e) || 0) + 1;
    call.hits.set(e, n);
    if (n % 2 === 0) hitGuard(game, e, "light");
    if (n === 4) game.events.emit("swords:pull", { player: p, enemy: e }); // 四把一起从一个人身上过
    if (n === 4 && p.moveMods?.swordJoin) burst(game, e.x, e.y, 90, p.moveMods.swordJoin, GOLD);
  }
}

function burst(game, x, y, radius, damage, color, more = {}) {
  game.vfx.addRing(x, y, radius, color, 6, 0.28);
  for (const e of game.enemies.slice()) if (e.hp > 0 && Math.hypot(e.x - x, e.y - y) <= radius + e.r) { const a = Math.atan2(e.y - y, e.x - x); game.damageEnemy(e, Math.round(damage * game.player.dmgMult), !more.soft, Math.cos(a) * 160, Math.sin(a) * 160); }
}

// 手边的剑绕身一圈：近处的人推开，正在出手的打断
function sweepAround(game, s) {
  const p = game.player, reach = SWEEP.reach * (p.moveMods?.swordWide || 1);
  s.spin = 0.3;
  const swept = clearBullets(game, inCircle(p.x, p.y, reach * 0.8)), met = game.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= reach + e.r), caught = met.filter(isStriking);
  for (const e of met) {
    if (caught.includes(e)) continue;
    const a = Math.atan2(e.y - p.y, e.x - p.x);
    if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, SWEEP.stun);
    game.damageEnemy(e, Math.round(SWEEP.damage * (p.moveMods?.swordRing || 1) * p.dmgMult), false, Math.cos(a) * SWEEP.push, Math.sin(a) * SWEEP.push, false, false, { slash: true, angle: a });
    hitGuard(game, e, "light");
  }
  if (caught.length || swept.some(b => b.gold)) { game.counterFoes(caught, "看破 · 剑幕!!", swept); if (perk("calm_edge")) { s.readyAt = game.time; p.energy = Math.min(100, p.energy + 6); } }
  landed(game, met);
  game.vfx.addRing(p.x, p.y, reach, STAR, 5, 0.26);
}

function pressRecall(game) {
  const p = game.player, s = arrayOf(p), { wait, off, dummy } = pressing(game);
  if (wait) return false;
  if (off) return true;
  if (dummy) { s.spin = 0.3; game.audio.playSwordCall(3); game.vfx.addRing(p.x, p.y, SWEEP.reach, STAR, 5, 0.26); game.world.lesson.countered(); return true; }
  const called = recall(game, s);
  if (cooldownLeft(game, s) > 0) { if (!called) game.audio.playParryWhiff(); return true; }
  if (!called) game.audio.playSwordCall(1);
  startCooldown(game, s, SWEEP.cooldown);
  sweepAround(game, s);
  return true;
}

function hook(game) {
  if (game.__SWORDS__ || !game.events?.on) return;
  game.__SWORDS__ = true;
  game.events.on("hit", ({ enemy: e, cause }) => {
    if (!cause?.sword || cause.back) return;
    const o = owners.get(cause), p = game.player;
    if (o?.state === "flying") { Object.assign(o, { x: o.shot.x, y: o.shot.y }); stick(game, o, e.hp > 0 ? e : null); }
    hitGuard(game, e, cause.heavy ? "heavy" : "light");
    if (cause.heavy && p.moveMods?.swordLast) burst(game, e.x, e.y, 90, p.moveMods.swordLast, GOLD);
    if (perk("nail_down")) e.chillTimer = Math.max(e.chillTimer || 0, 1.2);
  });
  game.events.on("draw", ({ ctx, isBloom }) => { if (game.mode === "playing" && game.weapon?.id === ID) drawOutSwords(ctx, game, arrayOf(game.player), isBloom); });
}

export const flyswords = {
  id: ID,
  name: "悬星剑阵",
  en: "HANGING STAR ARRAY",
  icon: "flyswords",
  color: STAR,
  heavyColor: GOLD,
  tag: "六剑离手 · 一令归还",
  desc: "六把小剑悬在背后。左键一把把射出去，插在人身上或地上，最后一把最重。右键收剑：外面的剑照直飞回来，路上的人再挨一遍，手边的剑绕身护你一圈。剑插得越散，收回来扫到的人越多。",
  comboLen: 6,
  baseDmg: 19,
  heavyDmg: 52,
  baseRange: 190,
  heavyRange: 230,
  baseArc: 0.5,
  heavyArc: 0.6,
  cd: 0.15,
  heavyCd: 0.22,
  lunge: 0,
  heavyLunge: 0,
  knock: 120,
  heavyKnock: 300,
  speedMult: 1.02,
  style: ID,
  ranged: true,
  riposte: { name: "一念剑至", range: 1, color: PALE },
  rightClick: pressRecall,
  rightName: "收剑",
  onEquip: hook,
  swapFlies: true,
  onStow: ({ player: { swordArray: s } }) => { if (s) { for (const o of s.swords) toHand(o); s.call = null; } }, // 换兵器，剑自己回到背后

  update(game, dt) {
    hook(game);
    const p = game.player, s = arrayOf(p);
    stepCooldown(game, s, dt);
    s.spin = Math.max(0, s.spin - dt);
    s.cast = Math.max(0, s.cast - dt / 0.2);
    s.since += dt;
    for (const o of s.swords) {
      if (o.state === "ready") continue;
      if (Math.hypot(o.x - p.x, o.y - p.y) > ARRAY.gone) { toHand(o); continue; }
      if (o.state === "flying") {
        Object.assign(o, { x: o.shot.x, y: o.shot.y });
        if (!game.bullets.includes(o.shot)) stick(game, o, null); // 飞到头、撞墙、打中机关，就地插下
      } else if (o.state === "stuck" && o.foe) {
        if (o.foe.hp <= 0) stick(game, o, null); // 人倒了，剑落在地上
        else Object.assign(o, { x: o.foe.x + o.dx, y: o.foe.y + o.dy });
      } else if (o.state === "stuck") {
        if (p.moveMods?.swordRoot && (o.pulse -= dt) <= 0) { o.pulse = 0.8; if (game.enemies.some(e => e.hp > 0 && Math.hypot(e.x - o.x, e.y - o.y) <= 70 + e.r)) burst(game, o.x, o.y, 70, p.moveMods.swordRoot, STAR, { soft: true }); }
      } else flyBack(game, s, o, dt);
    }
    if (s.call && !s.swords.some(o => o.state === "returning")) {
      if (s.call.total >= countOf(p) && perk("second_wind")) p.speedBoostTimer = Math.max(p.speedBoostTimer || 0, 1.6);
      s.call = null;
    }
    // 剩几把就是连招的第几下，最后一把才是末击；放完了再按左键就收回来
    const left = ready(s).length;
    if (left > 0) p.comboStep = left === 1 || isPrimed(game) ? flyswords.comboLen - 1 : Math.min(flyswords.comboLen - 2, countOf(p) - left);
    else {
      if ((game.lmbDown || game.buffers.slash > 0) && !s.call && s.since > ARRAY.settle) recall(game, s);
      p.slashCd = Math.max(p.slashCd, 0.06); game.buffers.slash = 0;
    }
    p.comboReset = 0.5;
  },

  onSlash(game, attack) {
    launch(game, arrayOf(game.player), attack, attack.damageMult);
    Object.assign(attack, { shot: true, damageMult: 0, rangeMult: 0.01 }); // 不挥刀，伤害都在飞出去的剑上
  },

  status(game) {
    const p = game.player, s = arrayOf(p), n = ready(s).length, all = countOf(p);
    if (n >= all && cooldownLeft(game, s) <= 0 && s.flash <= 0) return null;
    return { icon: ID, label: n ? `悬剑 ${n} / ${all}` : "右键收剑", frac: n / all, bright: s.flash > 0, low: n === 0 };
  },
};
