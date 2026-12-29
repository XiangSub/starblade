// V0111 霜鲸锚基础：三段链锚「抡、甩、砸」，链条放得越长伤害越高；V0115 三条精通路线（重锤/渔网/摆荡）。
import { anchorRouteStore } from "./anchor-routes.js";
const TAU = Math.PI * 2;
const ANCHOR_STEPS = ["抡", "甩", "砸"];

export const ANCHOR_HOOK_RANGE = 460;
export const ANCHOR_HOOK_COOLDOWN = 0.8;
export const ANCHOR_PLANT_DURATION = 5.0;
export const ANCHOR_PLANT_HOLD = 0.45;
export const ANCHOR_PLANT_COOLDOWN = 1.2;
export const ANCHOR_ORBIT_RADIUS = 78;
export const ANCHOR_ORBIT_SPEED = 8.8;
export const ANCHOR_PLANT_RING_RADIUS = 156;
export const ANCHOR_PLANT_DAMAGE = 24;
export const ANCHOR_PLANT_TICK = 0.25;
export const ANCHOR_COUNTER_RADIUS = 185;
export const ANCHOR_COUNTER_DAMAGE = 36;
export const ANCHOR_COUNTER_BIND_DURATION = 2.2;
export const ANCHOR_COUNTER_COOLDOWN = 0.45;
export const ANCHOR_SWING_DURATION = 0.45;
export const ANCHOR_SWING_ARC = 1.9;
export const ANCHOR_SWING_HIT_RADIUS = 58;
export const ANCHOR_SWING_DAMAGE = 26;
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
function visibleToHook(game, e, dx, dy, distance) {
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

function canSwingTo(game, x, y) {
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
export function performAnchorHook(game, opts = {}) {
  ensureAnchorHooks(game);
  const p = game?.player;
  if (!p || game.mode !== "playing") return { ok: false, reason: "not_playing" };
  const st = getAnchorState(p);
  if (st.plant) {
    const rec = { ok: false, reason: "planted", time: game.time };
    st.hookLast = rec; game.lastAnchorHook = rec;
    return rec;
  }
  if (st.swing) {
    const rec = { ok: false, reason: "swinging", time: game.time };
    st.hookLast = rec; game.lastAnchorHook = rec;
    return rec;
  }
  if ((st.hookCd || 0) > 0) {
    const rec = { ok: false, reason: "cooldown", cd: +st.hookCd.toFixed(3), time: game.time };
    st.hookLast = rec; game.lastAnchorHook = rec;
    return rec;
  }
  const target = findAnchorHookTarget(game, opts);
  if (!target) {
    st.hookCd = 0.25;
    const rec = { ok: false, reason: "no_target", time: game.time };
    st.hookLast = rec; game.lastAnchorHook = rec;
    return rec;
  }
  const aim = opts.aim ?? p.aimAngle ?? 0;
  const ux = Math.cos(aim), uy = Math.sin(aim);
  const route = anchorRouteStore.getActiveId();
  const rec = { ok: true, type: target.type, route, time: game.time, fromX: p.x, fromY: p.y };
  if (target.type === "enemy" && route === "net") {
    // V0115 渔网路线：右键短按改为撒网，钩住扇形内最多 3 名敌人拉成一排并冰缓
    const victims = [];
    for (const e of game.enemies || []) {
      if (!e || e.hp <= 0) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
      if (d < 1 || d > (opts.range ?? ANCHOR_HOOK_RANGE) + e.r) continue;
      const along = dx * ux + dy * uy, perp = Math.abs(-dx * uy + dy * ux);
      if (along < 0 || perp > e.r + 38 || !visibleToHook(game, e, dx, dy, d)) continue;
      victims.push({ e, along, d });
    }
    victims.sort((a, b) => a.along - b.along);
    const picks = victims.slice(0, ANCHOR_NET_MAX_TARGETS);
    const px = -uy, py = ux;
    const links = [];
    const moved = [];
    for (let i = 0; i < picks.length; i++) {
      const e = picks[i].e;
      const baseStop = e.r + p.r + 30;
      const off = (i - (picks.length - 1) / 2) * ANCHOR_NET_SPACING;
      let tx = p.x + ux * (baseStop + Math.abs(off) * 0.15) + px * off;
      let ty = p.y + uy * (baseStop + Math.abs(off) * 0.15) + py * off;
      if (game.arenaW) { tx = Math.max(36, Math.min(game.arenaW - 36, tx)); ty = Math.max(36, Math.min(game.arenaH - 36, ty)); }
      if (e.isBoss || e.isLord || e.knockImmune) {
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1, pull = Math.min(Math.max(0, d - baseStop), 150);
        if (pull > 0) { e.x -= dx / d * pull; e.y -= dy / d * pull; }
      } else { e.x = tx; e.y = ty; }
      if (!e.knockImmune) { e.vx = 0; e.vy = 0; }
      e.stunTimer = Math.max(e.stunTimer || 0, 0.5);
      e.chillTimer = Math.max(e.chillTimer || 0, 1.6);
      moved.push({ id: e.id, x: e.x, y: e.y });
      links.push({ fromX: p.x, fromY: p.y, toX: e.x, toY: e.y });
      game.vfx?.addRing(e.x, e.y, e.r + 36, "#7dd3fc", 4, 0.26);
    }
    rec.hooked = picks.length; rec.chilled = picks.length; rec.victims = moved; rec.targetIds = picks.map(v => v.e.id);
    st.hook = { type: "net", t: 0.34, max: 0.34, links };
    game.audio?.playDash?.(true);
    game.vfx?.addText?.(p.x, p.y - 48, `霜网 · 一网 ${picks.length} 条!`, "#7dd3fc", 19, -40, 0.85);
  } else if (target.type === "enemy") {
    const e = target.enemy;
    const stop = e.r + p.r + 28;
    let tx = p.x + ux * stop, ty = p.y + uy * stop;
    if (game.arenaW) { tx = Math.max(36, Math.min(game.arenaW - 36, tx)); ty = Math.max(36, Math.min(game.arenaH - 36, ty)); }
    if (e.isBoss || e.isLord || e.knockImmune) {
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
      const pull = Math.min(d - stop, 170);
      if (pull > 0) { e.x -= dx / d * pull; e.y -= dy / d * pull; }
    } else { e.x = tx; e.y = ty; }
    if (!e.knockImmune) { e.vx = 0; e.vy = 0; }
    e.stunTimer = Math.max(e.stunTimer || 0, 0.45);
    rec.targetId = e.id; rec.toX = e.x; rec.toY = e.y; rec.targetName = e.type;
    st.hook = { type: "enemy", t: 0.26, max: 0.26, fromX: p.x, fromY: p.y, toX: e.x, toY: e.y, enemyId: e.id };
    game.vfx?.addRing(e.x, e.y, e.r + 42, "#7dd3fc", 5, 0.3);
    game.vfx?.spawnSparks?.(e.x, e.y, 12, "#bae6fd", aim, 0.9, 130, 320);
    game.vfx?.addText?.(e.x, e.y - e.r - 18, "钩住! 拉住面前", "#7dd3fc", 18, -40, 0.8);
    game.audio?.playDash?.(true);
  } else if (route === "swing") {
    // V0115 摆荡路线：钩柱改为绕柱弧线摆荡
    const cx = target.x, cy = target.y;
    const radius = Math.hypot(p.x - cx, p.y - cy);
    if (radius > 24) {
      const startAngle = Math.atan2(p.y - cy, p.x - cx);
      const delta = ANCHOR_SWING_ARC * (opts.swingDir ?? 1);
      st.swing = {
        t: 0, dur: ANCHOR_SWING_DURATION, cx, cy, radius, startAngle, delta,
        hitSet: new Set(), hits: 0, startX: p.x, startY: p.y, time: game.time, arcHitIds: [],
      };
      rec.swing = true; rec.cx = cx; rec.cy = cy; rec.radius = +radius.toFixed(1); rec.startAngle = +startAngle.toFixed(3); rec.delta = delta;
      st.hook = null;
      game.vfx?.addBeam?.(p.x, p.y, cx, cy, "#7dd3fc", 10, 0.25);
      game.vfx?.addRing?.(cx, cy, radius * 0.9, "#bae6fd", 5, 0.32);
      game.vfx?.addText?.(p.x, p.y - 46, "钩柱 · 摆荡!", "#7dd3fc", 19, -40, 0.85);
      game.audio?.playDash?.(true);
      st.hookCd = ANCHOR_HOOK_COOLDOWN;
      st.hookLast = rec; game.lastAnchorHook = rec;
      st.hookLog.push(rec); if (st.hookLog.length > 30) st.hookLog.shift();
      return rec;
    }
  } else {
    let tx = target.targetX, ty = target.targetY;
    if (game.world?.map) {
      const m = game.world.map;
      if (!m.walkable(tx, ty, 16)) {
        const s = m.street?.(tx, ty);
        if (s) { tx = s[0]; ty = s[1]; }
      }
    }
    if (game.arenaW) { tx = Math.max(24, Math.min(game.arenaW - 24, tx)); ty = Math.max(24, Math.min(game.arenaH - 24, ty)); }
    const ox = p.x, oy = p.y;
    p.x = tx; p.y = ty; p.vx = 0; p.vy = 0; p.safeX = tx; p.safeY = ty;
    p.invuln = Math.max(p.invuln || 0, 0.12);
    rec.toX = tx; rec.toY = ty; rec.pillarX = target.x; rec.pillarY = target.y;
    st.hook = { type: "pillar", t: 0.24, max: 0.24, fromX: ox, fromY: oy, toX: tx, toY: ty };
    game.vfx?.addBeam?.(ox, oy, target.x, target.y, "#7dd3fc", 10, 0.24);
    game.vfx?.addRing(ox, oy, 64, "#7dd3fc", 4, 0.22);
    game.vfx?.addRing(tx, ty, 84, "#e0f2fe", 5, 0.28);
    game.vfx?.addText?.(tx, ty - 48, "锚钩牵引!", "#7dd3fc", 18, -40, 0.8);
    game.audio?.playDash?.(true);
  }
  st.hookCd = ANCHOR_HOOK_COOLDOWN;
  st.hookLast = rec; game.lastAnchorHook = rec;
  st.hookLog.push(rec); if (st.hookLog.length > 30) st.hookLog.shift();
  return rec;
}

function ensureAnchorHooks(game) {
  if (game.__ANCHOR_HOOKS__ || !game.events?.on) return;
  game.__ANCHOR_HOOKS__ = true;
  game.events.on("start", ({ player }) => {
    if (player) player.anchorState = { stretch: 0, holdTime: 0, chainLen: 1, maxChain: 1, step: 0, last: null, slams: 0, hookCd: 0, hook: null, hookLog: [], plant: null, plantCd: 0, plantLog: [], rmbHold: 0, rmbHoldConsumed: false, grazeChain: null, counterCd: 0, counterLog: [], counterCount: 0, swing: null, swingLog: [], swingLast: null };
  });
  game.events.on("dodge", ({ player }) => {
    if (game.weapon?.id !== "anchor" || !player) return;
    performAnchorGrazeCounter(game, { fromDodge: true });
  });
  game.events.on("draw", ({ ctx, isBloom }) => {
    if (game.mode !== "playing" || game.weapon?.id !== "anchor") return;
    const p = game.player;
    if (!p) return;
    const st = getAnchorState(p);
    if (st.swing) {
      const sw = st.swing;
      ctx.save(); ctx.strokeStyle = isBloom ? "rgba(125,211,252,0.65)" : "#7dd3fc"; ctx.lineWidth = isBloom ? 6 : 2.6;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(sw.cx, sw.cy); ctx.stroke();
      ctx.strokeStyle = isBloom ? "rgba(186,230,253,0.45)" : "rgba(186,230,253,0.75)"; ctx.lineWidth = isBloom ? 5 : 2;
      ctx.setLineDash([10, 12]); ctx.beginPath(); ctx.arc(sw.cx, sw.cy, sw.radius, sw.startAngle, sw.startAngle + sw.delta * Math.min(1, sw.t / sw.dur), sw.delta < 0); ctx.stroke(); ctx.setLineDash([]);
      if (!isBloom) { ctx.strokeStyle = "rgba(224,242,254,0.65)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 34 + Math.sin(game.time * 22) * 3, 0, TAU); ctx.stroke(); }
      ctx.restore();
    }
    if (st.grazeChain) {
      const ch = st.grazeChain;
      const alive = ch.enemies.filter(e => e && e.hp > 0);
      if (alive.length) {
        ctx.save();
        ctx.strokeStyle = isBloom ? "rgba(125,211,252,0.65)" : "#7dd3fc";
        ctx.lineWidth = isBloom ? 6 : 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        for (const e of alive) ctx.lineTo(e.x, e.y);
        ctx.stroke();
        for (const e of alive) {
          ctx.strokeStyle = isBloom ? "rgba(224,242,254,0.55)" : "rgba(224,242,254,0.9)";
          ctx.lineWidth = isBloom ? 4 : 1.8;
          ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 12 + Math.sin(game.time * 8 + e.x) * 2, 0, TAU); ctx.stroke();
          if (!isBloom) {
            ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(game.time * 3 + e.x * 0.01);
            ctx.strokeStyle = "#bae6fd"; ctx.lineWidth = 2.2;
            for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.ellipse(0, 0, e.r + 9, e.r * 0.45, k * Math.PI / 2, 0, TAU); ctx.stroke(); }
            ctx.restore();
          }
        }
        ctx.restore();
      }
    }
    if (st.plant) {
      const pl = st.plant, R = pl.radius, rr = ANCHOR_PLANT_RING_RADIUS;
      ctx.save();
      // 冰环地面
      const q = ctx.createRadialGradient(pl.x, pl.y, 12, pl.x, pl.y, rr);
      q.addColorStop(0, "rgba(125,211,252,0.28)"); q.addColorStop(0.72, "rgba(56,189,248,0.14)"); q.addColorStop(1, "rgba(56,189,248,0)");
      ctx.fillStyle = q; ctx.beginPath(); ctx.arc(pl.x, pl.y, rr, 0, TAU); ctx.fill();
      ctx.strokeStyle = isBloom ? "rgba(125,211,252,0.6)" : "#bae6fd"; ctx.lineWidth = isBloom ? 7 : 3;
      ctx.beginPath(); ctx.arc(pl.x, pl.y, rr, 0, TAU); ctx.stroke();
      ctx.strokeStyle = isBloom ? "rgba(224,242,254,0.45)" : "rgba(224,242,254,0.75)"; ctx.lineWidth = isBloom ? 4 : 1.6;
      ctx.setLineDash([18, 30]); ctx.lineDashOffset = -pl.revs * 80;
      ctx.beginPath(); ctx.arc(pl.x, pl.y, rr * 0.78, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      // 冰环上的冰晶棱角
      if (!isBloom) {
        for (let i = 0; i < 10; i++) {
          const a = i / 10 * TAU + pl.angle * 0.35, d = rr * 0.93;
          ctx.save(); ctx.translate(pl.x + Math.cos(a) * d, pl.y + Math.sin(a) * d); ctx.rotate(a);
          ctx.fillStyle = "rgba(224,242,254,0.8)";
          ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(0, -5); ctx.lineTo(12, 0); ctx.lineTo(0, 5); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      }
      // 锚与旋转链
      ctx.strokeStyle = isBloom ? "rgba(125,211,252,0.6)" : "#7dd3fc"; ctx.lineWidth = isBloom ? 6 : 2.6;
      ctx.beginPath(); ctx.moveTo(pl.x, pl.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.save(); ctx.translate(pl.x, pl.y); ctx.rotate(pl.angle * 2.5);
      ctx.fillStyle = isBloom ? "#7dd3fc" : "#dbeafe"; ctx.strokeStyle = "#0b1322"; ctx.lineWidth = isBloom ? 4 : 2;
      ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(8, -4); ctx.lineTo(20, -9); ctx.lineTo(14, 7); ctx.lineTo(0, 17); ctx.lineTo(-14, 7); ctx.lineTo(-20, -9); ctx.lineTo(-8, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      if (!isBloom) {
        const left = Math.max(0, pl.t);
        ctx.fillStyle = "rgba(6,12,22,0.72)"; ctx.fillRect(pl.x - 44, pl.y - rr - 20, 88, 8);
        ctx.fillStyle = "#7dd3fc"; ctx.fillRect(pl.x - 44, pl.y - rr - 20, 88 * Math.min(1, left / pl.max), 8);
        ctx.font = "900 11px -apple-system, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#e0f2fe";
        ctx.fillText(`下锚 ${left.toFixed(1)} 秒`, pl.x, pl.y - rr - 8);
      }
      ctx.restore();
    }
    if (st.hook) {
      const hk = st.hook, k = Math.max(0, hk.t / hk.max);
      ctx.save();
      ctx.strokeStyle = isBloom ? "rgba(125,211,252,0.65)" : `rgba(125,211,252,${0.35 + k * 0.55})`;
      ctx.lineWidth = isBloom ? 7 : 3.4;
      if (hk.links?.length) {
        for (const l of hk.links) { ctx.beginPath(); ctx.moveTo(l.fromX, l.fromY); ctx.lineTo(l.toX, l.toY); ctx.stroke(); ctx.fillStyle = "#e0f2fe"; ctx.beginPath(); ctx.arc(l.toX, l.toY, 6 + k * 4, 0, TAU); ctx.fill(); }
      } else {
        ctx.beginPath(); ctx.moveTo(hk.fromX, hk.fromY); ctx.lineTo(hk.toX, hk.toY); ctx.stroke();
        ctx.fillStyle = "#e0f2fe";
        ctx.beginPath(); ctx.arc(hk.toX, hk.toY, 7 + k * 5, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    const a = p.aimAngle || 0;
    const reach = 52 + (st.chainLen || 1) * 22 + (st.stretch || 0) * 16;
    const hx = p.x + Math.cos(a) * reach, hy = p.y + Math.sin(a) * reach;
    ctx.save();
    // 链条
    ctx.lineCap = "round";
    ctx.strokeStyle = isBloom ? "rgba(125,211,252,0.5)" : "rgba(56,189,248,0.85)";
    ctx.lineWidth = isBloom ? 5 : 2.2;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(hx, hy); ctx.stroke();
    const links = Math.max(2, Math.floor(reach / 18));
    for (let i = 1; i < links; i++) {
      const lx = p.x + Math.cos(a) * (i * reach / links), ly = p.y + Math.sin(a) * (i * reach / links);
      ctx.strokeStyle = isBloom ? "rgba(224,242,254,0.45)" : "#c7ebff";
      ctx.lineWidth = isBloom ? 3 : 1.3;
      ctx.beginPath(); ctx.ellipse(lx, ly, 5.2, 3.1, a, 0, TAU); ctx.stroke();
    }
    // 锚头
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, -14); ctx.lineTo(6, -3); ctx.lineTo(16, -7); ctx.lineTo(11, 5); ctx.lineTo(0, 13); ctx.lineTo(-11, 5); ctx.lineTo(-16, -7); ctx.lineTo(-6, -3); ctx.closePath();
    ctx.fillStyle = isBloom ? "#7dd3fc" : "#dbeafe";
    ctx.fill();
    ctx.strokeStyle = isBloom ? "rgba(56,189,248,0.9)" : "#0b1322";
    ctx.lineWidth = isBloom ? 4 : 2;
    ctx.stroke();
    if (!isBloom) { ctx.fillStyle = "#38bdf8"; ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, TAU); ctx.fill(); ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(-1, -1, 1.3, 0, TAU); ctx.fill(); }
    ctx.restore();
    // 链长槽：3 段（抡/甩/砸）+ 蓄链拉伸
    if (!isBloom) {
      const mem = Math.min(2, (st.chainLen || 1) - 1 > 1.1 ? 2 : (st.chainLen || 1) - 1 > 0.55 ? 1 : 0);
      for (let i = 0; i < 3; i++) {
        const w = 14, x = p.x - 22 + i * (w + 3), y = p.y - p.r - 24;
        ctx.fillStyle = i <= mem ? (i === 2 ? "#f5c451" : "#7dd3fc") : "rgba(120,160,200,0.25)";
        ctx.fillRect(x, y, w, 4);
      }
    }
    ctx.restore();
  });
}

export function performAnchorGrazeCounter(game, opts = {}) {
  ensureAnchorHooks(game);
  const p = game?.player;
  if (!p || game.mode !== "playing") return { ok: false, reason: "not_playing" };
  if (game.weapon?.id !== "anchor" && !opts.force) return { ok: false, reason: "not_anchor" };
  const st = getAnchorState(p);
  if ((st.counterCd || 0) > 0) {
    const rec = { ok: false, reason: "cooldown", cd: +st.counterCd.toFixed(3), time: game.time };
    st.counterLast = rec; game.lastAnchorCounter = rec;
    return rec;
  }
  const radius = opts.radius ?? ANCHOR_COUNTER_RADIUS;
  const dmg = opts.damage ?? ANCHOR_COUNTER_DAMAGE;
  const aim = p.aimAngle || 0;
  const hits = [];
  for (const e of game.enemies || []) {
    if (!e || e.hp <= 0) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > radius + e.r) continue;
    hits.push(e);
  }
  // 按扫过的角度排成一串
  hits.sort((a, b) => {
    const aa = Math.atan2(a.y - p.y, a.x - p.x), ab = Math.atan2(b.y - p.y, b.x - p.x);
    return ((aa - aim + Math.PI * 2.5) % (Math.PI * 2)) - ((ab - aim + Math.PI * 2.5) % (Math.PI * 2));
  });
  const chainId = `anchor-chain-${(game.time * 1000 | 0)}-${st.counterCount}`;
  const chained = [];
  for (const e of hits) {
    e.chillTimer = Math.max(e.chillTimer || 0, 1.4);
    game.damageEnemy(e, dmg, false, Math.cos(aim) * 180, Math.sin(aim) * 180, false);
    if (e.hp > 0 && !e.isBoss && !e.isLord && !e.anchorChained) {
      e.anchorChained = true; e.anchorChainId = chainId; e.anchorChainTimer = ANCHOR_COUNTER_BIND_DURATION;
      chained.push(e);
    }
  }
  // 扫中即缠成一串；即使被这一击打死，也记录本次横扫命中数
  const count = hits.length;
  const chain = {
    id: chainId, timer: ANCHOR_COUNTER_BIND_DURATION, max: ANCHOR_COUNTER_BIND_DURATION,
    radius, damage: dmg, enemies: chained, hits: count, time: game.time, angle: aim, pulls: 0,
  };
  st.grazeChain = chain;
  st.counterCd = ANCHOR_COUNTER_COOLDOWN;
  st.counterCount++;
  const ids = hits.map(e => e.id);
  const rec = { ok: true, type: "graze_counter", count, chained: chained.length, radius, damage: dmg, chainId, ids, time: game.time };
  st.counterLast = rec; game.lastAnchorCounter = rec;
  st.counterLog.push(rec); if (st.counterLog.length > 20) st.counterLog.shift();
  // 360° 绷直链条横扫特效
  game.vfx?.addRing?.(p.x, p.y, radius, "#7dd3fc", 10, 0.4);
  game.vfx?.addRing?.(p.x, p.y, radius * 0.72, "#e0f2fe", 6, 0.3);
  game.vfx?.addRing?.(p.x, p.y, radius * 0.42, "#38bdf8", 4, 0.22);
  game.vfx?.addBeam?.(p.x + Math.cos(aim) * 20, p.y + Math.sin(aim) * 20, p.x + Math.cos(aim) * radius, p.y + Math.sin(aim) * radius, "#e0f2fe", 14, 0.26);
  game.vfx?.addShake?.(12, 0, 0.4);
  game.vfx?.spawnSparks?.(p.x, p.y, 22, "#bae6fd", null, Math.PI * 2, 160, 440);
  game.vfx?.addText?.(p.x, p.y - 54, count > 1 ? `霜鲸锚 · 绷链 ${count} 连缠!` : "霜鲸锚 · 绷链回旋!", "#7dd3fc", 21, -44, 0.95);
  game.audio?.playSynergy?.();
  game.audio?.playDash?.(true);
  return rec;
}

export function performAnchorPlant(game, opts = {}) {
  ensureAnchorHooks(game);
  const p = game?.player;
  if (!p || game.mode !== "playing") return { ok: false, reason: "not_playing" };
  const st = getAnchorState(p);
  if (st.plant) return { ok: false, reason: "planted" };
  if ((st.plantCd || 0) > 0) {
    const rec = { ok: false, reason: "cooldown", cd: +st.plantCd.toFixed(3), time: game.time };
    st.plantLast = rec; game.lastAnchorPlant = rec;
    return rec;
  }
  const R = ANCHOR_ORBIT_RADIUS;
  const maxX = game.world?.map?.W ?? game.arenaW ?? 1600;
  const maxY = game.world?.map?.H ?? game.arenaH ?? 900;
  const ax = Math.max(R + 20, Math.min(maxX - R - 20, p.x));
  const ay = Math.max(R + 20, Math.min(maxY - R - 20, p.y));
  const plant = {
    active: true, t: ANCHOR_PLANT_DURATION, max: ANCHOR_PLANT_DURATION,
    x: ax, y: ay, radius: R, angle: opts.angle ?? 0, tick: 0, ticks: 0, hits: 0, brokeBullets: 0,
    revs: 0, startedAt: game.time, lastRingAt: -1,
  };
  // 第一帧就把玩家带到旋转轨道上
  p.x = ax + Math.cos(plant.angle) * R; p.y = ay + Math.sin(plant.angle) * R;
  p.vx = 0; p.vy = 0; p.safeX = p.x; p.safeY = p.y;
  st.plant = plant;
  st.maxChain = Math.max(st.maxChain || 1, 1 + ANCHOR_ORBIT_SPEED * 0.16);
  const rec = { ok: true, type: "plant", x: ax, y: ay, radius: R, duration: ANCHOR_PLANT_DURATION, time: game.time };
  st.plantStart = rec; game.lastAnchorPlant = rec;
  game.vfx?.addRing?.(ax, ay, R * 1.5, "#7dd3fc", 9, 0.42);
  game.vfx?.addRing?.(ax, ay, R * 0.9, "#e0f2fe", 6, 0.3);
  game.vfx?.addShake?.(12, 0, 0.4);
  game.vfx?.spawnSparks?.(ax, ay, 24, "#bae6fd", null, Math.PI * 2, 120, 340);
  game.vfx?.addText?.(ax, ay - 54, "下锚 · 冰环回转!", "#7dd3fc", 22, -44, 1.0);
  game.audio?.playWeaponSFX?.("anchor", "wall", { x: ax, y: ay, weapon: game.weapon });
  game.audio?.playBossRoar?.();
  return rec;
}

function finishAnchorPlant(game, p, st, pl) {
  const summary = {
    ok: true, type: "plant", duration: +(ANCHOR_PLANT_DURATION).toFixed(2), actual: +(ANCHOR_PLANT_DURATION - Math.max(0, pl.t)).toFixed(2),
    time: game.time, x: pl.x, y: pl.y, hits: pl.hits, brokeBullets: pl.brokeBullets, ticks: pl.ticks,
    revolutions: +pl.revs.toFixed(2), fromDuration: pl.max,
  };
  st.plant = null;
  st.plantCd = ANCHOR_PLANT_COOLDOWN;
  st.plantLast = summary;
  if (!Array.isArray(st.plantLog)) st.plantLog = [];
  st.plantLog.push(summary); if (st.plantLog.length > 20) st.plantLog.shift();
  game.lastAnchorPlant = summary;
  game.vfx?.addRing?.(pl.x, pl.y, ANCHOR_PLANT_RING_RADIUS, "#e0f2fe", 6, 0.35);
  game.vfx?.addText?.(p.x, p.y - 48, "收锚!", "#e0f2fe", 18, -36, 0.72);
  game.audio?.playPickup?.(true);
  return summary;
}

export const anchor = {
  id: "anchor",
  name: "霜鲸锚",
  en: "FROSTWHALE ANCHOR",
  icon: "anchor",
  color: "#7dd3fc",
  heavyColor: "#e0f2fe",
  tag: "链锚三段 · 钩拽下锚",
  desc: "霜鲸骨链铸成的三段链锚：抡、甩、砸，链条放得越长伤害越高。右键短按钩柱/钩敌，长按下锚拖出五秒冰环，擦弹绷链横扫缠敌。精通三路线：重锤改「砸」、渔网改「钩拽」、摆荡改「钩柱」。",
  comboLen: 3,
  baseDmg: 30,
  heavyDmg: 68,
  baseRange: 124,
  heavyRange: 158,
  baseArc: 2.25,
  heavyArc: 1.55,
  cd: 0.28,
  heavyCd: 0.46,
  lunge: 165,
  heavyLunge: 235,
  knock: 390,
  heavyKnock: 660,
  critBonus: 0.05,
  speedMult: 0.93,
  armorBonus: 0.16,
  style: "anchor",

  onRightClick(game, opts = {}) {
    if (!opts.short) return null;
    return performAnchorHook(game, opts);
  },

  update(game, dt, realDt) {
    ensureAnchorHooks(game);
    const p = game.player;
    if (!p) return;
    const st = getAnchorState(p);
    if ((st.hookCd || 0) > 0) st.hookCd = Math.max(0, st.hookCd - dt);
    if ((st.plantCd || 0) > 0) st.plantCd = Math.max(0, st.plantCd - dt);
    if ((st.counterCd || 0) > 0) st.counterCd = Math.max(0, st.counterCd - dt);
    if (st.swing) {
      const sw = st.swing;
      sw.t += dt;
      const k = Math.min(1, sw.t / sw.dur);
      const angle = sw.startAngle + sw.delta * k;
      const nx = sw.cx + Math.cos(angle) * sw.radius, ny = sw.cy + Math.sin(angle) * sw.radius;
      // End on the last legal point. Skipping blocked frames would let
      // a later sample teleport the player to the far side of a wall.
      const blocked = !canSwingTo(game, nx, ny);
      if (!blocked) { p.x = nx; p.y = ny; p.safeX = nx; p.safeY = ny; }
      p.vx = 0; p.vy = 0; p.invuln = Math.max(p.invuln || 0, 0.25); p.anchorSwingActive = true;
      // damageEnemy can splice the live array (and spawn splitters).
      for (const e of game.enemies.slice()) {
        if (!e || e.hp <= 0 || sw.hitSet.has(e.id)) continue;
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
        if (d > ANCHOR_SWING_HIT_RADIUS + e.r || (d > e.r && !visibleToHook(game, e, dx, dy, d))) continue;
        sw.hitSet.add(e.id); sw.hits++;
        e.stunTimer = Math.max(e.stunTimer || 0, 0.5);
        e.chillTimer = Math.max(e.chillTimer || 0, 1.2);
        game.damageEnemy(e, ANCHOR_SWING_DAMAGE, false, Math.cos(angle) * 300, Math.sin(angle) * 300, false);
        game.vfx?.addRing?.(e.x, e.y, e.r + 40, "#bae6fd", 5, 0.28);
        sw.arcHitIds.push(e.id);
      }
      if (blocked || k >= 1) {
        const progress = blocked ? Math.max(0, sw.t - dt) / sw.dur : 1;
        const swept = sw.delta * progress;
        const summary = {
          blocked, ok: true, type: "swing", route: "swing", time: game.time, hits: sw.hits, arcHitIds: [...sw.arcHitIds],
          cx: sw.cx, cy: sw.cy, radius: +sw.radius.toFixed(2), delta: +swept.toFixed(3),
          startX: sw.startX, startY: sw.startY, endX: p.x, endY: p.y,
          displacement: +Math.hypot(p.x - sw.startX, p.y - sw.startY).toFixed(1),
          arcLength: +(Math.abs(swept) * sw.radius).toFixed(1), duration: Math.min(sw.t, sw.dur),
        };
        st.swing = null; p.anchorSwingActive = false;
        st.swingLast = summary; st.swingLog.push(summary); if (st.swingLog.length > 20) st.swingLog.shift();
        game.lastAnchorSwing = summary;
        game.vfx?.addRing?.(p.x, p.y, 108, "#7dd3fc", 6, 0.32);
        game.vfx?.addText?.(p.x, p.y - 46, blocked ? "摆荡受阻" : "摆荡落点!", "#bae6fd", 18, -38, 0.8);
        game.audio?.playDash?.(true);
      }
      return;
    }
    p.anchorSwingActive = false;
    if (st.grazeChain) {
      const ch = st.grazeChain;
      ch.timer -= dt;
      const alive = ch.enemies.filter(e => e && e.hp > 0 && game.enemies.includes(e));
      ch.enemies = alive;
      if (alive.length >= 2) {
        // 缠成一串：把相邻的敌人互相拉近，并持续冰缓
        for (let i = 0; i < alive.length - 1; i++) {
          const a = alive[i], b = alive[i + 1];
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
          const maxD = 78;
          if (d > maxD) {
            const pull = (d - maxD) * Math.min(1, dt * 4.5);
            const nx = dx / d, ny = dy / d;
            if (!a.knockImmune) { a.x += nx * pull; a.y += ny * pull; }
            if (!b.knockImmune) { b.x -= nx * pull; b.y -= ny * pull; }
            ch.pulls++;
          }
        }
      }
      for (const e of alive) { e.chillTimer = Math.max(e.chillTimer || 0, 0.18); e.anchorChainTimer = Math.max(0, ch.timer); }
      if (ch.timer <= 0) {
        for (const e of alive) { e.anchorChained = false; e.anchorChainId = null; e.anchorChainTimer = 0; }
        st.grazeChain = null;
      }
    }
    if (st.hook) { st.hook.t -= dt; if (st.hook.t <= 0) st.hook = null; }
    // 长按右键下锚（短按右键仍由 mouseup 触发钩拽）
    if (game.rmbDown && !st.plant) {
      st.rmbHold = (st.rmbHold || 0) + (realDt || dt);
      if (!st.rmbHoldConsumed && st.rmbHold >= ANCHOR_PLANT_HOLD && (st.plantCd || 0) <= 0) {
        st.rmbHoldConsumed = true;
        performAnchorPlant(game);
      }
    } else if (!game.rmbDown) {
      st.rmbHold = 0;
      st.rmbHoldConsumed = false;
    }
    // 五秒下锚：绕着锚高速回转，拖出冰环
    if (st.plant) {
      const pl = st.plant;
      pl.t -= dt;
      pl.angle += ANCHOR_ORBIT_SPEED * dt;
      pl.revs += ANCHOR_ORBIT_SPEED * dt / TAU;
      const R = pl.radius;
      const nx = pl.x + Math.cos(pl.angle) * R, ny = pl.y + Math.sin(pl.angle) * R;
      const m = game.world?.map;
      if (!m || m.walkable(nx, ny, p.r * 0.6)) {
        p.x = nx; p.y = ny; p.safeX = nx; p.safeY = ny;
      }
      p.vx = 0; p.vy = 0; p.invuln = Math.max(p.invuln || 0, 0.12);
      p.anchorPlantActive = true;
      // 冰环周期伤害、冰缓与清弹
      pl.tick -= dt;
      if (pl.tick <= 0) {
        pl.tick += ANCHOR_PLANT_TICK; if (pl.tick <= 0) pl.tick = ANCHOR_PLANT_TICK;
        pl.ticks++;
        const ringR = ANCHOR_PLANT_RING_RADIUS;
        game.vfx?.addRing?.(pl.x, pl.y, ringR, "#bae6fd", 4, 0.26);
        for (const e of game.enemies || []) {
          if (!e || e.hp <= 0) continue;
          const d = Math.hypot(e.x - pl.x, e.y - pl.y);
          if (d > ringR + e.r) continue;
          pl.hits++;
          e.chillTimer = Math.max(e.chillTimer || 0, 1.3);
          game.damageEnemy(e, ANCHOR_PLANT_DAMAGE, false, Math.cos(pl.angle) * 120, Math.sin(pl.angle) * 120, false);
        }
        const bullets = game.bullets;
        if (Array.isArray(bullets)) {
          for (let i = bullets.length - 1; i >= 0; i--) {
            const b = bullets[i];
            if (!b || b.friendly) continue;
            if (Math.hypot(b.x - pl.x, b.y - pl.y) <= ringR) {
              bullets.splice(i, 1); pl.brokeBullets++;
              game.vfx?.spawnSparks?.(b.x, b.y, 4, "#bae6fd");
            }
          }
        }
      }
      if (pl.t <= 0) {
        p.anchorPlantActive = false;
        finishAnchorPlant(game, p, st, pl);
      }
      return;
    }
    p.anchorPlantActive = false;
    if (game.mouseDown) {
      st.holdTime += dt;
      st.stretch = Math.min(0.9 + (p.moveMods?.chainExtra || 0), st.stretch + dt * 1.15 * (p.moveMods?.chainCharge || 1));
    } else {
      st.stretch = Math.max(0, st.stretch - dt * 1.9);
      st.holdTime = 0;
    }
  },

  onSlash(game, attack) {
    ensureAnchorHooks(game);
    const p = game.player, st = getAnchorState(p);
    const step = attack.step;
    const baseChain = 1 + step * 0.55;
    const chainLen = +((baseChain + st.stretch) * (p.moveMods?.chainLength || 1)).toFixed(3);
    const rangeMult = 1 + (chainLen - 1) * 0.42;
    const damageMult = 1 + (chainLen - 1) * 0.34;
    attack.anchorChainLen = chainLen;
    attack.anchorStep = step;
    attack.rangeMult *= rangeMult;
    attack.damageMult *= damageMult;
    st.chainLen = chainLen;
    st.step = step;
    st.maxChain = Math.max(st.maxChain || 1, chainLen);
    if (step === 2) st.slams = (st.slams || 0) + 1;
    const label = ANCHOR_STEPS[step] || "砸";
    const route = anchorRouteStore.getActiveId();
    let hammerStun = null;
    if (route === "hammer" && attack.isHeavy && step === 2) {
      // V0115 重锤路线：第 3 段「砸」改为 360° 回旋重锤，震晕一圈敌人
      attack.arcMult = TAU / (anchor.heavyArc || 1.55);
      attack.rangeMult *= 1.12;
      const reachNow = 158 * (p.rangeMult || 1) * attack.rangeMult;
      let stunned = 0;
      for (const e of game.enemies || []) {
        if (!e || e.hp <= 0) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) > reachNow + e.r) continue;
        const dur = 0.85 + Math.max(0, chainLen - 1) * 0.18;
        e.stunTimer = Math.max(e.stunTimer || 0, dur);
        stunned++;
      }
      hammerStun = stunned;
      game.lastAnchorRouteOp = { route: "hammer", op: "slam", arc: +TAU.toFixed(3), arcMult: +attack.arcMult.toFixed(3), stunned, range: Math.round(reachNow), chainLen, time: game.time };
    }
    st.last = { step, label, chainLen, stretch: +st.stretch.toFixed(3), rangeMult: +attack.rangeMult.toFixed(3), damageMult: +attack.damageMult.toFixed(3), time: game.time };
    game.lastAnchorAttack = { ...st.last, isHeavy: !!attack.isHeavy, route, hammerStunned: hammerStun };
    const aim = attack.aim;
    const reach = (attack.isHeavy ? 158 : 124) * (p.rangeMult || 1) * attack.rangeMult;
    const hx = p.x + Math.cos(aim) * reach * 0.86, hy = p.y + Math.sin(aim) * reach * 0.86;
    game.vfx?.addBeam?.(p.x, p.y, hx, hy, "#7dd3fc", attack.isHeavy ? 10 : 6, attack.isHeavy ? 0.24 : 0.17);
    if (step === 0) {
      // 抡：宽弧横扫
      game.vfx?.addSlash?.({ x: p.x + Math.cos(aim) * 18, y: p.y + Math.sin(aim) * 18, angle: aim, arc: 2.5, radius: reach * 0.82, dir: 1, color: "#7dd3fc", core: "#ffffff", width: 28, life: 0.2 });
      game.vfx?.addRing?.(hx, hy, 42, "#bae6fd", 3, 0.2);
    } else if (step === 1) {
      // 甩：链条拉长，锚头甩出更远
      game.vfx?.addSlash?.({ x: p.x + Math.cos(aim) * 20, y: p.y + Math.sin(aim) * 20, angle: aim, arc: 1.9, radius: reach * 0.94, dir: -1, color: "#38bdf8", core: "#ffffff", width: 26, life: 0.22 });
      game.vfx?.addRing?.(hx, hy, 58 + chainLen * 8, "#7dd3fc", 4, 0.24);
      game.vfx?.spawnSparks?.(hx, hy, 10, "#bae6fd", aim, 0.9, 130, 320);
    } else {
      // 砸：锚头重砸地面，冰环震波
      game.vfx?.addSlash?.({ x: p.x + Math.cos(aim) * 16, y: p.y + Math.sin(aim) * 16, angle: aim, arc: 1.35, radius: reach * 0.7, dir: 1, color: "#e0f2fe", core: "#ffffff", width: 36, life: 0.26 });
      game.vfx?.addRing?.(hx, hy, 96 + chainLen * 14, "#e0f2fe", 7, 0.36);
      game.vfx?.addRing?.(hx, hy, 58 + chainLen * 8, "#38bdf8", 4, 0.24);
      game.vfx?.spawnSparks?.(hx, hy, 18, "#e0f2fe", aim, 1.3, 160, 420);
      game.vfx?.addShake?.(10 + chainLen * 2.2, Math.cos(aim), Math.sin(aim));
      if (hammerStun != null) {
        game.vfx?.addRing?.(p.x, p.y, reach * 0.94, "#e0f2fe", 9, 0.38);
        game.vfx?.addRing?.(p.x, p.y, reach * 0.58, "#7dd3fc", 5, 0.26);
        game.vfx?.addText?.(p.x, p.y - 70, `重锤 · 震晕 ${hammerStun} 敌`, "#e0f2fe", 19, -42, 0.9);
      }
    }
    game.vfx?.addText?.(p.x, p.y - 50, `霜鲸锚 · ${label}（链长 ${chainLen.toFixed(2)}）`, step === 2 ? "#e0f2fe" : "#7dd3fc", 17, -40, 0.78);
  },
};
