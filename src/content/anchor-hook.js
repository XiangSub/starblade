// 霜鲸锚的右键：抛锚牵引。钩住轻的敌人拽到面前，钩住重的或者墙柱就把自己拽过去；锚收回来才能再抛，抛得越远收得越慢。
// 钩住正在出手的敌人算看破，和弹反一样的回报；拽到面前以后，左键直接是「砸」。
// 渔网路线一次钩三个，摆荡路线钩柱子改成绕着柱子荡
import { ANCHOR_HEAD, drawChain } from "../world/anchor-art.js";
import { WEAPON_ART } from "../world/hero-weapons.js";
import { anchorRouteStore } from "./anchor-routes.js";
import { isOpen } from "./dagger-step.js";
import { glideTo } from "./glide.js";
import { isStriking, clearBullets, alongLine, rightSpeed, landed } from "./right-click.js";

export const THROW = Object.freeze({
  back: 0.4, far: 0.8, // 收锚要多久：贴脸 0.4 秒，抛到最远再加 0.8 秒
  pull: 0.18, gap: 28, stun: 0.45, invuln: 0.24,
  chain: 26, // 锚链多宽，碰到的子弹打掉
  follow: 0.9, // 拽过来以后这么久内，左键直接是第三下
});
const ICE = "#7dd3fc", WHITE = "#e0f2fe";
export const ANCHOR_HOOK_RANGE = 300; // 不抛出画面
const FULL_WAIT = 460; // 收锚要等多久按这么远算，和射程分开
export const ANCHOR_SWING_DURATION = 0.45;
export const ANCHOR_SWING_ARC = 1.9;
export const ANCHOR_NET_MAX_TARGETS = 3;
export const ANCHOR_NET_SPACING = 46;


export function getAnchorState(p) {
  if (!p.anchorState) p.anchorState = { stretch: 0, holdTime: 0, chainLen: 1, maxChain: 1, step: 0, last: null, slams: 0, hookCd: 0, hook: null, hookLast: null };
  const s = p.anchorState;
  if (s.hookCd == null) s.hookCd = 0;
  if (s.hook === undefined) s.hook = null;
  if (!Array.isArray(s.hookLog)) s.hookLog = [];
  if (s.plant === undefined) s.plant = null;
  if (s.plantCd == null) s.plantCd = 0;
  if (!Array.isArray(s.plantLog)) s.plantLog = [];
  if (s.rmbHold == null) s.rmbHold = 0;
  if (s.rmbHoldConsumed == null) s.rmbHoldConsumed = false;
  if (s.grazeChain === undefined) s.grazeChain = null;
  if (s.counterCd == null) s.counterCd = 0;
  if (!Array.isArray(s.counterLog)) s.counterLog = [];
  if (s.counterCount == null) s.counterCount = 0;
  if (s.swing === undefined) s.swing = null;
  if (!Array.isArray(s.swingLog)) s.swingLog = [];
  if (s.swingLast === undefined) s.swingLast = null;
  if (s.hookMax == null) s.hookMax = 0;
  return s;
}
function rayCircle(px, py, ux, uy, cx, cy, r) {
  const fx = px - cx, fy = py - cy, b = 2 * (fx * ux + fy * uy), c = fx * fx + fy * fy - r * r;
  const disc = b * b - 4 * c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc), t1 = (-b - sq) / 2, t2 = (-b + sq) / 2;
  return t1 > 20 ? t1 : t2 > 20 ? t2 : null;
}
// Check each line of the net independently: the first victim can be in
// front of cover while secondary targets are behind it.
export function visibleToHook(game, e, dx, dy, distance) {
  const p = game.player, world = game.world;
  const ux = dx / distance, uy = dy / distance;
  for (const pl of game.pillars || []) {
    const t = rayCircle(p.x, p.y, ux, uy, pl.x, pl.y, pl.r);
    if (t != null && t < distance - e.r) return false;
  }
  if (world) {
    for (let d = 8; d < distance - e.r; d += 8) {
      const x = p.x + ux * d, y = p.y + uy * d;
      if (world.solid?.(x, y) || closedGate(world, x, y, 1)) return false;
    }
  }
  return true;
}

function closedGate(world, x, y, r) {
  return world.map?.play?.isShortcutClosed?.(world, x, y, r) ||
    (world.map?.id === "city" && world.wallBreaker?.isWallClosed?.(world, x, y, r));
}

export function canSwingTo(game, x, y) {
  const { world, player: p, arenaW, arenaH } = game;
  const margin = Math.max(30, p.r);
  if (x < margin || y < margin || x > arenaW - margin || y > arenaH - margin) return false;
  if (world && (!world.map.walkable(x, y, p.r) || closedGate(world, x, y, p.r))) return false;
  return !game.pillars?.some(pl => Math.hypot(x - pl.x, y - pl.y) < pl.r + p.r - 1e-6);
}

export function findAnchorHookTarget(game, opts = {}) {
  const p = game.player;
  if (!p) return null;
  const aim = opts.aim ?? p.aimAngle ?? 0;
  const ux = Math.cos(aim), uy = Math.sin(aim);
  const range = opts.range ?? ANCHOR_HOOK_RANGE;
  let enemyHit = null;
  for (const e of game.enemies || []) {
    if (!e || e.hp <= 0) continue;
    const dx = e.x - p.x, dy = e.y - p.y, dist = Math.hypot(dx, dy);
    if (dist < 1 || dist > range + e.r) continue;
    const along = dx * ux + dy * uy;
    if (along < 0) continue;
    const perp = Math.abs(-dx * uy + dy * ux);
    if (perp > e.r + 36 || !visibleToHook(game, e, dx, dy, dist)) continue;
    if (!enemyHit || along < enemyHit.along) enemyHit = { type: "enemy", enemy: e, along, dist };
  }
  let pillarHit = null;
  for (const pl of game.pillars || []) {
    const t = rayCircle(p.x, p.y, ux, uy, pl.x, pl.y, pl.r);
    if (t != null && t <= range && (!pillarHit || t < pillarHit.dist)) {
      const stop = Math.max(20, t - p.r - 8);
      pillarHit = { type: "pillar", dist: t, x: pl.x, y: pl.y, r: pl.r, targetX: p.x + ux * stop, targetY: p.y + uy * stop };
    }
  }
  if (!pillarHit && game.world?.solid) {
    for (let d = 26; d <= range; d += 14) {
      const x = p.x + ux * d, y = p.y + uy * d;
      if (game.world.solid(x, y)) {
        const stop = Math.max(18, d - p.r - 10);
        pillarHit = { type: "pillar", dist: d, x, y, r: 18, targetX: p.x + ux * stop, targetY: p.y + uy * stop };
        break;
      }
    }
  }
  if (enemyHit && pillarHit) return enemyHit.along <= pillarHit.dist ? enemyHit : pillarHit;
  return enemyHit || pillarHit || null;
}

const clampTo = (game, x, y, margin) => (game.arenaW ? { x: Math.max(margin, Math.min(game.arenaW - margin, x)), y: Math.max(margin, Math.min(game.arenaH - margin, y)) } : { x, y });
const isHeavy = e => !!(e.isBoss || e.isLord || e.knockImmune || e.elite);

export function performAnchorHook(game, opts = {}) {
  const p = game?.player;
  if (!p || game.mode !== "playing") return { ok: false, reason: "not_playing" };
  const st = getAnchorState(p), fail = (reason, more) => keep(game, st, { ok: false, reason, time: game.time, ...more });
  if (st.plant) return fail("planted");
  if (st.swing) return fail("swinging");
  if (st.hookCd > 0) return fail("cooldown", { cd: +st.hookCd.toFixed(3) });
  const aim = opts.aim ?? p.aimAngle ?? 0, range = opts.range ?? ANCHOR_HOOK_RANGE, target = findAnchorHookTarget(game, opts);
  const away = target ? target.dist : range;
  st.hookCd = st.hookMax = (THROW.back + THROW.far * Math.min(1, away / FULL_WAIT)) / rightSpeed(p);
  const swept = clearBullets(game, alongLine(p, { x: p.x + Math.cos(aim) * away, y: p.y + Math.sin(aim) * away }, THROW.chain));
  if (!target) {
    if (swept.some(b => b.gold)) game.counterFoes([], "看破", swept);
    st.hook = { type: "miss", t: 0.3, max: 0.3, ends: [{ x: p.x + Math.cos(aim) * range, y: p.y + Math.sin(aim) * range }] };
    game.audio?.playDash?.(false);
    return fail("no_target");
  }
  const rec = { ok: true, type: target.type, route: anchorRouteStore.getActiveId(), time: game.time, fromX: p.x, fromY: p.y };
  if (target.type === "enemy") hookFoes(game, st, rec, rec.route === "net" ? netTargets(game, aim, range) : [target.enemy], aim, swept);
  else if (rec.route === "swing" && Math.hypot(p.x - target.x, p.y - target.y) > 24) startSwing(game, st, rec, target, opts);
  else pullToWall(game, st, rec, target);
  st.hookLog.push(rec); if (st.hookLog.length > 30) st.hookLog.shift();
  return keep(game, st, rec);
}

function keep(game, st, rec) { st.hookLast = game.lastAnchorHook = rec; return rec; }

// 渔网：准星方向上最近的三个
function netTargets(game, aim, range) {
  const p = game.player, ux = Math.cos(aim), uy = Math.sin(aim), found = [];
  for (const e of game.enemies) {
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy), along = dx * ux + dy * uy;
    if (e.hp <= 0 || d < 1 || d > range + e.r || along < 0 || Math.abs(-dx * uy + dy * ux) > e.r + 38 || !visibleToHook(game, e, dx, dy, d)) continue;
    found.push({ e, along });
  }
  return found.sort((a, b) => a.along - b.along).slice(0, ANCHOR_NET_MAX_TARGETS).map(o => o.e);
}

function hookFoes(game, st, rec, foes, aim, swept) {
  const p = game.player, net = rec.route === "net", ux = Math.cos(aim), uy = Math.sin(aim);
  const caught = foes.filter(isStriking);
  if (caught.length || swept.some(b => b.gold)) game.counterFoes(caught, "看破", swept);
  const light = foes.filter(e => !isHeavy(e)), victims = [];
  foes.forEach((e, i) => {
    const off = net ? (i - (foes.length - 1) / 2) * ANCHOR_NET_SPACING : 0, stop = e.r + p.r + (net ? 30 : THROW.gap) + Math.abs(off) * 0.15;
    const to = isHeavy(e) ? { x: e.x, y: e.y } : clampTo(game, p.x + ux * stop - uy * off, p.y + uy * stop + ux * off, 36);
    if (!isHeavy(e)) glideTo(e, to, THROW.pull);
    if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer || 0, net ? 0.5 : THROW.stun);
    if (net) e.chillTimer = Math.max(e.chillTimer || 0, 1.6);
    victims.push({ id: e.id, ...to });
    game.vfx?.addRing?.(e.x, e.y, e.r + 40, ICE, 5, 0.28);
    game.vfx?.spawnSparks?.(e.x, e.y, 12, "#bae6fd", aim, 0.9, 130, 320);
  });
  // 一个都拽不动，就把自己拽过去
  if (!light.length) pullToFoe(game, rec, foes[0]);
  Object.assign(rec, { targetId: foes[0].id, targetName: foes[0].type, toX: victims[0].x, toY: victims[0].y });
  if (net) Object.assign(rec, { hooked: foes.length, chilled: foes.length, victims, targetIds: foes.map(e => e.id) });
  st.hook = { type: net ? "net" : "enemy", t: 0.3, max: 0.3, ends: foes };
  p.comboStep = 2; p.comboReset = THROW.follow;
  landed(game, foes);
  game.audio?.playDash?.(true);
}

function pullToFoe(game, rec, e) {
  const p = game.player, dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1, go = d - (e.r + p.r + THROW.gap);
  const to = go > 0 && [1, 0.8, 0.6, 0.4].map(k => ({ x: p.x + dx / d * go * k, y: p.y + dy / d * go * k })).find(o => isOpen(game, o.x, o.y));
  if (!to) return;
  rec.selfPull = true;
  p.invuln = Math.max(p.invuln, THROW.invuln);
  glideTo(p, to, THROW.pull, "dash");
}

function pullToWall(game, st, rec, target) {
  const p = game.player, map = game.world?.map;
  const street = map && !map.walkable(target.targetX, target.targetY, 16) && map.street?.(target.targetX, target.targetY);
  const to = clampTo(game, street ? street[0] : target.targetX, street ? street[1] : target.targetY, 24);
  p.invuln = Math.max(p.invuln || 0, THROW.invuln);
  glideTo(p, to, THROW.pull, "dash");
  Object.assign(rec, { toX: to.x, toY: to.y, pillarX: target.x, pillarY: target.y });
  st.hook = { type: "pillar", t: 0.24, max: 0.24, ends: [{ x: target.x, y: target.y }] };
  game.vfx?.addRing?.(p.x, p.y, 64, ICE, 4, 0.22);
  game.vfx?.addRing?.(to.x, to.y, 84, WHITE, 5, 0.28);
  game.audio?.playDash?.(true);
}

// 摆荡路线：钩住柱子，绕着它荡一段弧线
function startSwing(game, st, rec, { x: cx, y: cy }, opts) {
  const p = game.player, radius = Math.hypot(p.x - cx, p.y - cy), startAngle = Math.atan2(p.y - cy, p.x - cx), delta = ANCHOR_SWING_ARC * (opts.swingDir ?? 1);
  st.swing = { t: 0, dur: ANCHOR_SWING_DURATION, cx, cy, radius, startAngle, delta, hitSet: new Set(), hits: 0, startX: p.x, startY: p.y, time: game.time, arcHitIds: [] };
  Object.assign(rec, { swing: true, cx, cy, radius: +radius.toFixed(1), startAngle: +startAngle.toFixed(3), delta });
  st.hook = null;
  game.vfx?.addBeam?.(p.x, p.y, cx, cy, ICE, 10, 0.25);
  game.vfx?.addRing?.(cx, cy, radius * 0.9, "#bae6fd", 5, 0.32);
  game.audio?.playDash?.(true);
}

// 锚链：深色底上一节一节的亮环，跟着被拽的人走
export function drawHook(ctx, p, hook, isBloom, time) {
  const k = Math.max(0, hook.t / hook.max);
  ctx.save();
  ctx.lineCap = "round"; ctx.globalAlpha *= 0.35 + k * 0.65;
  for (const end of hook.ends) {
    const out = hook.type === "miss" ? Math.sin(k * Math.PI) : 1, x = p.x + (end.x - p.x) * out, y = p.y + (end.y - p.y) * out;
    ctx.setLineDash([]);
    if (isBloom) { ctx.strokeStyle = "rgba(125,211,252,0.6)"; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(x, y); ctx.stroke(); continue; }
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(y - p.y, x - p.x)); drawChain(ctx, Math.max(8, Math.hypot(x - p.x, y - p.y) - ANCHOR_HEAD * 0.8 - 22)); ctx.restore();
    // 链头就是手里那只锚
    ctx.save(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.translate(x, y); ctx.rotate(Math.atan2(y - p.y, x - p.x)); ctx.scale(0.8, 0.8); ctx.translate(-ANCHOR_HEAD, 0);
    WEAPON_ART.anchor(ctx, time, ICE, { out: 1.01 });
    ctx.restore();
  }
  ctx.restore();
}
