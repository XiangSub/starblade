// 游龙链刃：甩得远的一把，可是只有刀尖那一截最疼，贴身反而没力。
// 左键甩、反甩、往前抽、绕身一圈。右键先把人缠住：缠着的时候怎么打他都算刀尖；再按一次，拽着链子把自己荡过去，从他身上切到背后。
// 缠到正在出手的人算看破
import { hitGuard } from "../finisher.js";
import { drawChain, drawCoil, lashPoints, tiePoints } from "../world/whip-chain.js";
import { isOpen } from "./dagger-step.js";
import { glideTo } from "./glide.js";
import { reachMult } from "./reach.js";
import { alongLine, clearBullets, cooldownLeft, cooldownStatus, freshCooldown, inCircle, isStriking, landed, pressing, startCooldown, stepCooldown } from "./right-click.js";

const ID = "whipsword", LIME = "#c3ec4f", PALE = "#f6ffd2", GOLD = "#ffd166";

export const TIP = Object.freeze({ from: 0.8, near: 0.62, sharp: 1.6, weak: 0.55 }); // 离手多远（占整条的几成）才算刀尖、才算贴身；各乘多少
export const LASH = Object.freeze({ cooldown: 1.7, miss: 0.8, range: 240, wide: 24, damage: 26, time: 0.2, tie: 2.6, stun: 0.45, snap: 360 }); // snap：离得比这还远就绷断
export const SWING = Object.freeze({ time: 0.2, over: 48, damage: 52, wide: 30, invuln: 0.28 });

const SPAN = Object.freeze([136, 136, 168, 98]); // 甩、反甩、往前抽、绕身一圈各够多远：长的只有直着抽的那一下，绕身只护身边
const HEAD = 34; // 手往前伸的那一截加上龙首，链子要少画这么多，刀尖才正好落在打得到的地方

const perk = id => !!globalThis.window?.__STARBLADE_MASTERY__?.hasVariant(ID, id); // 熟练度词条
export const whipOf = p => (p.whip ||= { ...freshCooldown(), swing: null, lash: null, ties: [], at: -1, radius: 1, span: 1, ready: 0 });
const isTied = (s, e, now) => s.ties.some(o => o.e === e && o.until > now);
const handOf = p => ({ x: p.x + Math.cos(p.aimAngle) * 20, y: p.y - 6 + Math.sin(p.aimAngle) * 15 });

// ---------- 刀尖 ----------
// 这一下打在链子的哪一段。缠住的人怎么打都算刀尖
function zone(game, e) {
  const p = game.player, s = whipOf(p), far = Math.max(0, Math.hypot(e.x - p.x, e.y - p.y) - e.r * 0.4), near = SPAN[0] * TIP.near; // 贴身没力的那一段固定这么宽，链子收短了也不跟着变窄
  if (s.sure || isTied(s, e, game.time) || far >= Math.max(near, s.span * (TIP.from - (perk("wide_tip") ? 0.1 : 0)))) return "tip";
  return far < near ? "near" : "middle";
}

function hook(game) {
  if (game.__WHIP__ || !game.events?.on) return;
  game.__WHIP__ = true;
  game.events.on("before:hit", hit => {
    if (game.weapon?.id !== ID || !hit.cause?.slash || hit.cause.phantom) return;
    const s = whipOf(game.player), e = hit.enemy;
    if (s.at !== game.time) return;
    const where = zone(game, e);
    if (where === "near") hit.damage *= perk("iron_wrist") ? 0.8 : TIP.weak;
    if (isTied(s, e, game.time)) hit.damage *= game.player.moveMods?.whipTie || 1;
    if (where !== "tip") return;
    hit.damage *= TIP.sharp;
    game.vfx.spawnSparks(e.x, e.y, 5, PALE, hit.cause.angle, 0.8, 140, 380);
    s.tips.push(e);
  });
  game.events.on("draw", ({ ctx, isBloom }) => { if (game.mode === "playing" && game.weapon?.id === ID) draw(ctx, game, isBloom); });
}

function burst(game, x, y, radius, damage, color, skip = null) {
  game.vfx.addRing(x, y, radius, color, 5, 0.26);
  for (const e of game.enemies.slice()) if (e !== skip && e.hp > 0 && Math.hypot(e.x - x, e.y - y) <= radius + e.r) { const a = Math.atan2(e.y - y, e.x - x); game.damageEnemy(e, Math.round(damage * game.player.dmgMult), true, Math.cos(a) * 200, Math.sin(a) * 200); }
}

// ---------- 右键：缠、荡 ----------
function tie(game, s, e, aim, caught) {
  const p = game.player;
  s.ties.push({ e, until: game.time + LASH.tie + (p.moveMods?.whipHold || 0) });
  if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, LASH.stun);
  e.chillTimer = Math.max(e.chillTimer || 0, 0.8);
  if (!caught) { game.damageEnemy(e, Math.round(LASH.damage * p.dmgMult), false, Math.cos(aim) * -60, Math.sin(aim) * -60, false, false, { slash: true, phantom: true, angle: aim }); hitGuard(game, e, "light"); }
}

function lash(game, s) {
  const p = game.player, aim = p.aimAngle, range = LASH.range * reachMult(p), to = { x: p.x + Math.cos(aim) * range, y: p.y + Math.sin(aim) * range };
  const list = game.enemies.filter(e => e.hp > 0 && alongLine(p, to, LASH.wide + e.r)(e) && sees(game, e)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)), first = list[0];
  s.lash = { t: 0, aim, radius: Math.max(20, (first ? Math.hypot(first.x - p.x, first.y - p.y) : range) - HEAD) };
  game.audio.playWhip(true);
  startCooldown(game, s, (first ? LASH.cooldown : LASH.miss) * (perk("quick_lash") ? 0.75 : 1));
  if (!first) return;
  const more = perk("double_lash") ? game.enemies.filter(e => e.hp > 0 && e !== first && Math.hypot(e.x - first.x, e.y - first.y) < 150).slice(0, 1) : [], met = [first, ...more], caught = met.filter(isStriking);
  s.ties = [];
  for (const e of met) tie(game, s, e, aim, caught.includes(e));
  if (caught.length) game.counterFoes(caught, "看破 · 缠龙!!");
  landed(game, met);
  game.hitstop = Math.max(game.hitstop, 0.04);
}
// 中间隔着墙就缠不到
function sees(game, e) {
  const p = game.player, d = Math.hypot(e.x - p.x, e.y - p.y);
  for (let k = 16; k < d - e.r; k += 14) if (game.world?.solid?.(p.x + (e.x - p.x) * k / d, p.y + (e.y - p.y) * k / d)) return false;
  return true;
}

function swingTo(game, s, e) {
  const p = game.player, a = Math.atan2(e.y - p.y, e.x - p.x), from = { x: p.x, y: p.y }, far = e.r + SWING.over;
  const spot = [far, -far].map(k => ({ x: e.x + Math.cos(a) * k, y: e.y + Math.sin(a) * k })).find(o => isOpen(game, o.x, o.y)); // 背后站不下就停在面前
  s.ties = [];
  if (!spot) return false;
  p.invuln = Math.max(p.invuln, SWING.invuln);
  glideTo(p, spot, SWING.time, "dash");
  if (p.moveMods?.whipLeap) { burst(game, from.x, from.y, 90, p.moveMods.whipLeap, LIME); s.readyAt = game.time; }
  if (p.moveMods?.whipRoar) s.ready = game.time + 3;
  for (const o of game.enemies.slice()) if (o.hp > 0 && alongLine(from, spot, SWING.wide + o.r)(o)) { game.damageEnemy(o, Math.round(SWING.damage * p.dmgMult), true, Math.cos(a) * 120, Math.sin(a) * 120, false, false, { slash: true, phantom: true, angle: a }); hitGuard(game, o, "heavy"); }
  game.vfx.addBeam(from.x, from.y, spot.x, spot.y, LIME, 13, 0.2);
  game.audio.playDash(true);
  game.events.emit("whip:swing", { player: p, enemy: e });
  return true;
}

function pressLash(game) {
  const p = game.player, s = whipOf(p), { wait, off, dummy } = pressing(game);
  if (wait) return false;
  if (off) return true;
  if (dummy) { s.lash = { t: 0, aim: Math.atan2(dummy.y - p.y, dummy.x - p.x), radius: Math.hypot(dummy.x - p.x, dummy.y - p.y) }; game.audio.playWhip(true); game.world.lesson.countered(); return true; }
  const tied = s.ties.find(o => o.until > game.time && o.e.hp > 0);
  if (tied) { swingTo(game, s, tied.e); return true; }
  if (cooldownLeft(game, s) > 0) { game.audio.playParryWhiff(); return true; }
  lash(game, s);
  return true;
}

// ---------- 画 ----------
function draw(ctx, game, bloom) {
  const p = game.player, s = whipOf(p), hand = handOf(p);
  for (const { e, until } of s.ties) if (until > game.time && e.hp > 0) { drawChain(ctx, tiePoints(hand, e, game.time), LIME, { bloom, head: false }); if (!bloom) drawCoil(ctx, e.x, e.y, e.r + 4, LIME, game.time); }
  if (s.swing) drawChain(ctx, lashPoints(hand, s.swing, s.swing.t / s.swing.time), s.swing.heavy ? GOLD : LIME, { bloom });
  else if (s.lash && !s.ties.length) drawChain(ctx, lashPoints(hand, { ...s.lash, straight: true }, s.lash.t / LASH.time), LIME, { bloom });
}
export const isWhipOut = p => !!(p.whip && (p.whip.swing || p.whip.lash || p.whip.ties.length));

export const whipsword = {
  id: ID,
  name: "游龙链刃",
  en: "WYRM CHAINBLADE",
  icon: "whipsword",
  color: LIME,
  heavyColor: PALE,
  tag: "刀尖最重 · 缠住荡过去",
  desc: "甩、反甩、往前抽、绕身一圈，往前抽的那下够得最远。只有刀尖那一截最疼，贴身没力。右键把人缠住，缠着时怎么打都算刀尖；再按一次荡过去，从他身上切到背后。",
  comboLen: 4,
  baseDmg: 27,
  heavyDmg: 49,
  baseRange: SPAN[0],
  heavyRange: SPAN[3],
  rangeOf: step => SPAN[step],
  baseArc: 2.3,
  heavyArc: 6.2,
  cd: 0.235,
  heavyCd: 0.4,
  lunge: 60,
  heavyLunge: 0,
  knock: 170,
  heavyKnock: 420,
  speedMult: 1.0,
  style: ID,
  riposte: { name: "龙尾横扫", range: 1.1, color: PALE },
  rightClick: pressLash,
  rightName: "缠",
  onEquip: hook,
  onStow: ({ player: { whip: s } }) => { if (s) Object.assign(s, { swing: null, lash: null, ties: [] }); },

  update(game, dt) {
    hook(game);
    const p = game.player, s = whipOf(p);
    stepCooldown(game, s, dt);
    if (s.swing && (s.swing.t += dt) >= s.swing.time) s.swing = null;
    if (s.lash && (s.lash.t += dt) >= LASH.time) s.lash = null;
    if (s.ties.length) s.ties = s.ties.filter(o => o.until > game.time && o.e.hp > 0 && Math.hypot(o.e.x - p.x, o.e.y - p.y) < LASH.snap);
  },

  onSlash(game, attack) {
    const p = game.player, s = whipOf(p), { aim, isHeavy, step } = attack, straight = step === 2 && !isHeavy, dir = step % 2 ? -1 : 1;
    if (straight) attack.arcMult = 0.3;
    const roar = isHeavy && game.time < s.ready;
    if (roar) { attack.damageMult *= 1.5; s.ready = 0; }
    s.sure = roar || !!s.draw; s.draw = false; // 从头到尾都算刀尖
    s.at = game.time; s.tips = [];
    s.span = SPAN[step] * reachMult(p, attack.rangeMult); // 刀尖从哪算起，照原来的长度；招式加长的那截全算刀尖
    attack.rangeMult *= p.moveMods?.whipLong || 1;
    s.radius = SPAN[step] * reachMult(p, attack.rangeMult);
    s.lash = null;
    s.swing = { t: 0, time: isHeavy ? 0.4 : 0.26, aim, straight, heavy: isHeavy, radius: s.radius - HEAD, from: isHeavy ? aim - Math.PI * 0.6 * dir : aim - dir * 1.45, sweep: (isHeavy ? Math.PI * 2.1 : 2.9) * dir };
    game.audio.playWhip(isHeavy);
    if (isHeavy && perk("tail_guard")) clearBullets(game, inCircle(p.x, p.y, s.radius));
  },

  onAfterSlash(game, attack) {
    const p = game.player, s = whipOf(p), tips = s.tips || [];
    s.sure = false;
    if (tips.length) { game.events.emit("whip:tip", { player: p, foes: tips }); game.hitstop = Math.max(game.hitstop, 0.03); if (p.moveMods?.whipScale) for (const e of tips.slice(0, 3)) burst(game, e.x, e.y, 44, p.moveMods.whipScale, LIME); }
    if (attack.isHeavy && p.moveMods?.whipRing) burst(game, p.x, p.y, 120, p.moveMods.whipRing, PALE);
  },

  status(game) {
    const p = game.player, s = whipOf(p), tied = s.ties.find(o => o.until > game.time);
    if (tied) return { icon: ID, label: "缠住了 · 右键荡过去", frac: Math.min(1, (tied.until - game.time) / LASH.tie), bright: true };
    return cooldownStatus(game, s, ID, "缠");
  },
};
