// V0111 霜鲸锚基础：三段链锚「抡、甩、砸」，链条放得越长伤害越高；V0115 三条精通路线（重锤/渔网/摆荡）。
import { anchorRouteStore } from "./anchor-routes.js";
import { getAnchorState, findAnchorHookTarget, performAnchorHook, canSwingTo, visibleToHook, drawHook } from "./anchor-hook.js";
import { isPressed } from "./right-click.js";
import { WEAPON_ART } from "../world/hero-weapons.js";
import { METER, slantBar } from "../weapon-heat-tint.js";
const TAU = Math.PI * 2;
const ANCHOR_STEPS = ["抡", "甩", "砸"];
const TAP = 0.32; // 按得比这短算抛锚，再长就是要下锚
export * from "./anchor-hook.js";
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
export const ANCHOR_SWING_HIT_RADIUS = 58;
export const ANCHOR_SWING_DAMAGE = 26;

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
      // 下锚旋转实体（直接复用高精锻造霜鲸锚）
      ctx.strokeStyle = isBloom ? "rgba(125,211,252,0.6)" : "#7dd3fc"; ctx.lineWidth = isBloom ? 6 : 2.6;
      ctx.beginPath(); ctx.moveTo(pl.x, pl.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.save(); ctx.translate(pl.x, pl.y); ctx.rotate(pl.angle * 2.5); ctx.scale(0.88, 0.88); ctx.translate(-22, 0);
      if (isBloom) ctx.globalAlpha *= 0.55;
      WEAPON_ART.anchor(ctx, game.time || 0, "#7dd3fc");
      ctx.restore();
      if (!isBloom) {
        // 还剩多久收锚：和脚下的热度条同一套斜角细条
        const x = pl.x - METER.w / 2, y = pl.y - rr - 18;
        slantBar(ctx, x, y, 0, METER.w, 1.6, "rgba(5,8,18,0.82)");
        slantBar(ctx, x, y, 0, METER.w * Math.max(0, Math.min(1, pl.t / pl.max)), 0, "#7dd3fc");
      }
      ctx.restore();
    }
    if (st.hook) drawHook(ctx, p, st.hook, isBloom, game.time);
    // 仅在蓄链拉伸出招时补一道冰晶延伸链光（日常持握由主角手部高精霜鲸锚唯一绘制，彻底消除重复简陋叠层）
    const stretch = st.stretch || 0;
    if (stretch > 0.15 && !st.plant) {
      const a = p.aimAngle || 0;
      const reach = 56 + (st.chainLen || 1) * 20 + stretch * 18;
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = isBloom ? "rgba(125,211,252,0.5)" : "rgba(125,211,252,0.55)";
      ctx.lineWidth = isBloom ? 5 : 2.2;
      ctx.setLineDash([7, 7]);
      ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * 32, p.y + Math.sin(a) * 32); ctx.lineTo(p.x + Math.cos(a) * reach, p.y + Math.sin(a) * reach); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    // 链长槽：3 段（抡/甩/砸）
    if (!isBloom) {
      const mem = Math.min(2, (st.chainLen || 1) - 1 > 1.1 ? 2 : (st.chainLen || 1) - 1 > 0.55 ? 1 : 0);
      for (let i = 0; i < 3; i++) {
        const w = 14, x = p.x - 22 + i * (w + 3), y = p.y - p.r - 24;
        ctx.fillStyle = i <= mem ? (i === 2 ? "#f5c451" : "#7dd3fc") : "rgba(120,160,200,0.25)";
        ctx.fillRect(x, y, w, 4);
      }
    }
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
  desc: "霜鲸骨链铸成的三段链锚：抡、甩、砸，链条放得越长伤害越高。右键抛锚：轻的敌人拽到面前，重的和墙柱就把自己拽过去，抛得越远收得越慢；按住不放是下锚，拖出五秒冰环。擦弹绷链横扫缠敌。精通三路线：重锤改「砸」、渔网改「钩拽」、摆荡改「钩柱」。",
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

  // 准星上有人就马上抛；只有墙柱或者什么都没有，等松手才抛，按住是下锚，免得想下锚时被拽到墙边
  rightClick(game) {
    ensureAnchorHooks(game);
    const p = game.player, st = getAnchorState(p), lesson = game.world?.lesson, dummy = lesson?.punchingDummy;
    if (p.frozen || p.guard?.broken > 0 || p.dashTimer > 0 || p.glide || st.swing) return false;
    if (lesson?.active && !dummy) return true;
    if (dummy) { st.hook = { type: "enemy", t: 0.3, max: 0.3, ends: [dummy] }; game.audio.playDash(true); lesson.countered(); return true; }
    if (st.hookCd > 0 || st.plant) { game.audio.playParryWhiff(); performAnchorHook(game); return true; }
    if (findAnchorHookTarget(game)?.type === "enemy") performAnchorHook(game);
    else st.tap = true;
    return true;
  },
  rightName: "抛锚",
  onStow: ({ player: { anchorState: s } }) => { if (s) Object.assign(s, { tap: false, rmbHold: 0, rmbHoldConsumed: false }); },
  onReturn({ player: { anchorState: s } }, seconds) { if (s) { s.hookCd = Math.max(0, s.hookCd - seconds); s.plantCd = Math.max(0, s.plantCd - seconds); s.hook = null; } },
  status({ player: p }) {
    const st = p.anchorState;
    if (st?.plant) return { icon: "anchor", label: "下锚", frac: st.plant.t / st.plant.max, bright: true };
    return st?.hookCd > 0 || st?.readyFlash > 0 ? { icon: "anchor", label: "收锚", frac: 1 - st.hookCd / (st.hookMax || st.hookCd || 1), bright: st.readyFlash > 0 } : null;
  },

  update(game, dt, realDt) {
    ensureAnchorHooks(game);
    const p = game.player;
    if (!p) return;
    const st = getAnchorState(p);
    st.readyFlash = Math.max(0, (st.readyFlash || 0) - dt);
    if ((st.hookCd || 0) > 0 && (st.hookCd = Math.max(0, st.hookCd - dt)) <= 0) { st.readyFlash = 0.35; game.audio?.playGuardReady?.(); } // 锚收回来了：和别的兵器一样，闪一下、响一声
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
    // 按住右键：锚一收回来就下锚
    if (isPressed(game) && !st.plant) {
      st.rmbHold = (st.rmbHold || 0) + (realDt || dt);
      if (!st.rmbHoldConsumed && st.rmbHold >= ANCHOR_PLANT_HOLD && (st.plantCd || 0) <= 0 && st.hookCd <= 0 && !p.glide && !game.world?.lesson?.active) {
        st.rmbHoldConsumed = true;
        performAnchorPlant(game);
      }
    } else if (!isPressed(game)) {
      if (st.tap && st.rmbHold < TAP && !st.plant) performAnchorHook(game);
      st.tap = false;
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
