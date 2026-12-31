// V0116 冰弦弓基础；V0117 插箭踢爆；V0118 四箭种；V0119 擦弹六矢；V0120 狙击/游射/陷阱三路线。
import { hitGuard } from "../finisher.js";
import { drawFootRing } from "../foot-ring.js";
import { bowRouteStore } from "./bow-routes.js";
import { heatedColor } from "../weapon-heat-tint.js";
import { pressLeap, updateLeap, rewardPrecision, drawSpeed, spendDraw, leapStatus } from "./bow-leap.js";
import { moonDrag } from "./moon-sheath.js";
const TAU = Math.PI * 2;

export const BOW_DRAW_TIME = 0.8;
export const BOW_PERFECT_WINDOW = 0.22;
export const BOW_MIN_DAMAGE_MULT = 0.45;
export const BOW_PERFECT_DAMAGE_MULT = 2;
export const BOW_MIN_SPEED = 520;
export const BOW_MAX_SPEED = 1080;
export const BOW_PERFECT_SPEED_MULT = 1.12;
export const BOW_BASE_DAMAGE = 100; // 46 时打首领要一分半到四分钟，太刀的好几倍；量法见 docs/PACING.md
export const BOW_MAX_DRAW_HOLD = 3.0;
export const BOW_SHOT_LIFE = 1.6;
export const BOW_PERFECT_SHOT_LIFE = 1.9;
export const BOW_KICK_DAMAGE = 36;
export const BOW_KICK_EXPLODE_RADIUS = 110;
export const BOW_KICK_WALL_RADIUS = 128;
export const BOW_KICK_COOLDOWN = 0.6;
export const BOW_MAX_EMBEDDED = 30;

export const BOW_ARROW_TYPES = Object.freeze(["ice", "scatter", "hook", "return"]);
export const BOW_ARROW_TYPE_NAMES = Object.freeze({ ice: "冰箭", scatter: "散箭", hook: "钩箭", return: "回箭" });
export const BOW_ARROW_TYPE_COLORS = Object.freeze({ ice: "#7dd3fc", scatter: "#e0f2fe", hook: "#f5c451", return: "#c084fc" });
export const BOW_SCATTER_DAMAGE_MULT = 0.5;
export const BOW_SCATTER_COUNT = 5;
export const BOW_SCATTER_PERFECT_COUNT = 7;
export const BOW_SCATTER_SPREAD = 0.34;
export const BOW_SCATTER_PERFECT_SPREAD = 0.42;
export const BOW_SCATTER_SPEED_MULT = 0.88;
export const BOW_HOOK_DAMAGE_MULT = 0.8;
export const BOW_HOOK_SPEED_MULT = 0.95;
export const BOW_RETURN_DAMAGE_MULT = 0.85;
export const BOW_RETURN_SPEED_MULT = 0.95;
export const BOW_RETURN_OUT_TIME = 0.42;
export const BOW_RETURN_CATCH_RADIUS = 36;
export const BOW_COUNTER_ARROWS = 6;
export const BOW_COUNTER_DAMAGE = 38;
export const BOW_COUNTER_INTERVAL = 0.05;
export const BOW_COUNTER_SLOWMO = 1.35;
export const BOW_COUNTER_COOLDOWN = 0.85;
export const BOW_COUNTER_SPEED = 1250;
export const BOW_SNIPER_PERFECT_DAMAGE_MULT = 1.5;
export const BOW_SNIPER_SPEED_MULT = 1.25;
export const BOW_SNIPER_LIFE_MULT = 1.4;
export const BOW_SKIRMISH_SLIDE_DIST = 84;
export const BOW_SKIRMISH_SLIDE_TIME = 0.16;
export const BOW_SKIRMISH_INVULN = 0.2;
export const BOW_TRAP_ARM_TIME = 0.25;
export const BOW_TRAP_TRIGGER_RADIUS = 72;
export const BOW_TRAP_RADIUS = 116;
export const BOW_TRAP_WALL_RADIUS = 134;
export const BOW_TRAP_FIELD_DURATION = 1.5;
export const BOW_TRAP_TICK_INTERVAL = 0.4;
export const BOW_TRAP_TICK_DAMAGE = 14;

export function evaluateBowDraw(drawTime, opts = {}) {
  const t = Math.max(0, Number(drawTime) || 0);
  const ratio = Math.min(1, t / BOW_DRAW_TIME);
  const inWindow = t >= BOW_DRAW_TIME && t <= BOW_DRAW_TIME + BOW_PERFECT_WINDOW + (opts.extraWindow || 0);
  const perfect = opts.forcePerfect === true ? true : opts.forcePerfect === false ? false : inWindow;
  const chargeMult = BOW_MIN_DAMAGE_MULT + (1 - BOW_MIN_DAMAGE_MULT) * ratio;
  const damageMult = perfect ? chargeMult * BOW_PERFECT_DAMAGE_MULT : chargeMult;
  let speed = BOW_MIN_SPEED + (BOW_MAX_SPEED - BOW_MIN_SPEED) * ratio;
  if (perfect) speed *= BOW_PERFECT_SPEED_MULT;
  return {
    drawTime: +t.toFixed(3), ratio: +ratio.toFixed(4), perfect,
    chargeMult: +chargeMult.toFixed(4), damageMult: +damageMult.toFixed(4),
    speed: Math.round(speed), pierce: perfect,
  };
}

export function getBowState(p) {
  if (!p.bowState) p.bowState = {
    drawing: false, drawTime: 0, drawId: 0, shots: 0, perfectShots: 0,
    shotLog: [], drawLog: [], last: null, nextId: 1, lastSpawnX: 0, lastSpawnY: 0,
    embedded: [], embedLog: [], embeds: 0, nextEmbedId: 1, kickCd: 0, kicks: 0, kickLog: [], kickLast: null,
    arrowType: "ice", typeSwitches: 0, typeLog: [], hookPulls: 0, hookLog: [], returnCatches: 0, returnLog: [],
    counterCd: 0, counterVolley: null, counterLog: [], counterVolleysLog: [], counterVolleys: 0, counterShots: 0, counterHits: 0,
    counterLast: null, counterLastVolley: null, nextCounterId: 1,
    slide: null, slides: 0, slideLog: [], lastSlide: null,
    trapFields: [], trapLog: [], trapsTriggered: 0, nextTrapId: 1, routeOps: [],
  };
  const s = p.bowState;
  if (s.drawTime == null) s.drawTime = 0;
  if (s.drawId == null) s.drawId = 0;
  if (s.shots == null) s.shots = 0;
  if (s.perfectShots == null) s.perfectShots = 0;
  if (!Array.isArray(s.shotLog)) s.shotLog = [];
  if (!Array.isArray(s.drawLog)) s.drawLog = [];
  if (s.last === undefined) s.last = null;
  if (s.nextId == null) s.nextId = 1;
  if (!Array.isArray(s.embedded)) s.embedded = [];
  if (!Array.isArray(s.embedLog)) s.embedLog = [];
  if (s.embeds == null) s.embeds = 0;
  if (s.nextEmbedId == null) s.nextEmbedId = 1;
  if (s.kickCd == null) s.kickCd = 0;
  if (s.kicks == null) s.kicks = 0;
  if (!Array.isArray(s.kickLog)) s.kickLog = [];
  if (s.kickLast === undefined) s.kickLast = null;
  if (!BOW_ARROW_TYPES.includes(s.arrowType)) s.arrowType = "ice";
  if (s.typeSwitches == null) s.typeSwitches = 0;
  if (!Array.isArray(s.typeLog)) s.typeLog = [];
  if (s.hookPulls == null) s.hookPulls = 0;
  if (!Array.isArray(s.hookLog)) s.hookLog = [];
  if (s.returnCatches == null) s.returnCatches = 0;
  if (!Array.isArray(s.returnLog)) s.returnLog = [];
  if (s.counterCd == null) s.counterCd = 0;
  if (s.counterVolley === undefined) s.counterVolley = null;
  if (!Array.isArray(s.counterLog)) s.counterLog = [];
  if (!Array.isArray(s.counterVolleysLog)) s.counterVolleysLog = [];
  if (s.counterVolleys == null) s.counterVolleys = 0;
  if (s.counterShots == null) s.counterShots = 0;
  if (s.counterHits == null) s.counterHits = 0;
  if (s.counterLast === undefined) s.counterLast = null;
  if (s.counterLastVolley === undefined) s.counterLastVolley = null;
  if (s.nextCounterId == null) s.nextCounterId = 1;
  if (s.pendingSlowMo == null) s.pendingSlowMo = 0;
  if (s.slide === undefined) s.slide = null;
  if (s.slides == null) s.slides = 0;
  if (!Array.isArray(s.slideLog)) s.slideLog = [];
  if (s.lastSlide === undefined) s.lastSlide = null;
  if (!Array.isArray(s.trapFields)) s.trapFields = [];
  if (!Array.isArray(s.trapLog)) s.trapLog = [];
  if (s.trapsTriggered == null) s.trapsTriggered = 0;
  if (s.nextTrapId == null) s.nextTrapId = 1;
  if (!Array.isArray(s.routeOps)) s.routeOps = [];
  return s;
}

export function ensureBowHooks(game) {
  if (!game || game.__bowHooks) return;
  game.__bowHooks = true;
  game.events?.on?.("start", ({ player } = {}) => {
    const p = player || game.player;
    if (p) p.bowState = { drawing: false, drawTime: 0, drawId: 0, shots: 0, perfectShots: 0, shotLog: [], drawLog: [], last: null, nextId: 1, lastSpawnX: 0, lastSpawnY: 0, embedded: [], embedLog: [], embeds: 0, nextEmbedId: 1, kickCd: 0, kicks: 0, kickLog: [], kickLast: null, arrowType: "ice", typeSwitches: 0, typeLog: [], hookPulls: 0, hookLog: [], returnCatches: 0, returnLog: [], counterCd: 0, counterVolley: null, counterLog: [], counterVolleysLog: [], counterVolleys: 0, counterShots: 0, counterHits: 0, counterLast: null, counterLastVolley: null, nextCounterId: 1, slide: null, slides: 0, slideLog: [], lastSlide: null, trapFields: [], trapLog: [], trapsTriggered: 0, nextTrapId: 1, routeOps: [] };
  });
  game.events?.on?.("draw", ({ ctx, isBloom }) => drawBow(game, ctx, isBloom));
  game.events?.on?.("draw:ground", ({ ctx }) => {
    const p = game.player, st = p?.bowState;
    if (game.mode !== "playing" || game.weapon?.id !== "bow" || !st?.drawing) return;
    const { ratio, perfect } = evaluateBowDraw(st.drawTime, { extraWindow: p.moveMods?.bowWindow });
    drawFootRing(ctx, game, { frac: ratio, color: perfect ? "#fff3b0" : heatedColor(BOW_ARROW_TYPE_COLORS[st.arrowType] || "#7dd3fc", game.vfx.heat), width: perfect ? 4 : 2.6, always: true });
  });
  game.events?.on?.("dodge", ({ player }) => {
    if (!player || game.weapon?.id !== "bow") return;
    performBowGrazeCounter(game, { fromDodge: true });
  });
}

function drawBow(game, ctx, isBloom) {
  const p = game.player;
  if (!p || game.weapon?.id !== "bow") return;
  const st = getBowState(p);
  if (st.trapFields?.length) {
    ctx.save();
    for (const f of st.trapFields) {
      const k = Math.max(0, Math.min(1, f.t / (f.dur || BOW_TRAP_FIELD_DURATION)));
      const grad = ctx.createRadialGradient ? ctx.createRadialGradient(f.x, f.y, 8, f.x, f.y, f.radius) : null;
      if (grad) {
        grad.addColorStop(0, `rgba(165,243,255,${0.22 * k + 0.06})`);
        grad.addColorStop(0.72, `rgba(125,211,252,${0.13 * k + 0.03})`);
        grad.addColorStop(1, "rgba(125,211,252,0)");
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.radius, 0, TAU); ctx.fill();
      }
      ctx.strokeStyle = isBloom ? "rgba(125,211,252,0.55)" : `rgba(165,243,255,${0.35 + 0.5 * k})`;
      ctx.lineWidth = isBloom ? 6 : 2.6;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.radius, 0, TAU); ctx.stroke();
      ctx.strokeStyle = isBloom ? "rgba(224,242,254,0.45)" : "rgba(224,242,254,0.72)";
      ctx.lineWidth = isBloom ? 3 : 1.4;
      ctx.setLineDash([10, 12]); ctx.lineDashOffset = -(game.time || 0) * 26;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.radius * 0.68, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      if (!isBloom) {
        for (let j = 0; j < 6; j++) {
          const a = j / 6 * TAU + (game.time || 0) * 0.4;
          ctx.beginPath();
          ctx.moveTo(f.x + Math.cos(a) * 14, f.y + Math.sin(a) * 14);
          ctx.lineTo(f.x + Math.cos(a) * 34, f.y + Math.sin(a) * 34);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
  drawEmbeddedArrows(game, ctx, isBloom, p, st);
  if (!st.drawing) return;
  const ev = evaluateBowDraw(st.drawTime, { extraWindow: p.moveMods?.bowWindow });
  const aim = p.aimAngle || 0;
  const ux = Math.cos(aim), uy = Math.sin(aim);
  const px = -uy, py = ux;
  const arrowType = st.arrowType || "ice";
  const typeCol = heatedColor(BOW_ARROW_TYPE_COLORS[arrowType] || "#7dd3fc", game.vfx.heat);
  const col = ev.perfect ? "#fff3b0" : typeCol;
  const reach = 150 + ev.ratio * 390;
  ctx.save();
  // 预瞄冰弦轨迹
  ctx.strokeStyle = isBloom ? "rgba(125,211,252,0.55)" : ev.perfect ? "rgba(255,243,176,0.9)" : typeCol;
  ctx.lineWidth = isBloom ? 5 : 2;
  ctx.setLineDash(ev.perfect ? [16, 6] : [10, 10]);
  ctx.beginPath(); ctx.moveTo(p.x + ux * 25, p.y + uy * 25); ctx.lineTo(p.x + ux * reach, p.y + uy * reach); ctx.stroke();
  ctx.setLineDash([]);
  // 箭头标记
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(p.x + ux * (reach + 16), p.y + uy * (reach + 16));
  ctx.lineTo(p.x + ux * reach + px * 8, p.y + uy * reach + py * 8);
  ctx.lineTo(p.x + ux * reach - px * 8, p.y + uy * reach - py * 8);
  ctx.closePath(); ctx.fill();
  // 拉了多满看脚下的圈：合上、变成金色就是完美箭
  ctx.restore();
}

function drawEmbeddedArrows(game, ctx, isBloom, p, st) {
  if (!st.embedded?.length) return;
  ctx.save();
  ctx.lineCap = "round";
  for (const emb of st.embedded) {
    const x = emb.x, y = emb.y, a = emb.angle || 0;
    const ux = Math.cos(a), uy = Math.sin(a);
    const tx = x - ux * 24, ty = y - uy * 24;
    const col = emb.perfect ? "#fff3b0" : "#bae6fd";
    const pulse = 0.65 + Math.sin((game.time || 0) * 7 + emb.id) * 0.25;
    ctx.strokeStyle = isBloom ? "rgba(125,211,252,0.55)" : "rgba(6,12,22,0.8)";
    ctx.lineWidth = isBloom ? 6 : 4.4;
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = isBloom ? 3 : 2;
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
    // 箭羽
    ctx.strokeStyle = isBloom ? "rgba(125,211,252,0.6)" : col; ctx.lineWidth = isBloom ? 2.4 : 1.5;
    const px = -uy, py = ux;
    ctx.beginPath();
    ctx.moveTo(tx, ty); ctx.lineTo(tx + ux * 6 + px * 5, ty + uy * 6 + py * 5);
    ctx.moveTo(tx, ty); ctx.lineTo(tx + ux * 6 - px * 5, ty + uy * 6 - py * 5);
    ctx.stroke();
    // 箭尖冰晶与待爆光点
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(x + ux * 4, y + uy * 4); ctx.lineTo(x + px * 4, y + py * 4); ctx.lineTo(x - ux * 3, y - uy * 3); ctx.lineTo(x - px * 4, y - py * 4); ctx.closePath(); ctx.fill();
    if (!isBloom) {
      ctx.strokeStyle = `rgba(255,243,176,${0.35 + pulse * 0.4})`; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x, y, 8 + pulse * 3, 0, TAU); ctx.stroke();
    }
  }
  ctx.restore();
}

function updateEmbedded(game, st) {
  for (const emb of st.embedded) {
    if (emb.type === "enemy") {
      if (emb.enemy && (!game.enemies.includes(emb.enemy) || emb.enemy.hp <= 0)) emb.enemy = null;
      if (!emb.enemy && emb.enemyId != null) {
        const e = (game.enemies || []).find(en => en.id === emb.enemyId && en.hp > 0);
        if (e) emb.enemy = e;
      }
      if (emb.enemy) { emb.x = emb.enemy.x; emb.y = emb.enemy.y; }
    }
  }
}

// 箭也削韧性：平常算轻击，踩准满弦和擦弹反击算重击。一次放出去的几支箭扎中同一个人只算一次
function shakeGuard(game, arrow, enemy) {
  const shaken = arrow.shaken ||= new Set();
  if (shaken.has(enemy.id)) return;
  shaken.add(enemy.id);
  hitGuard(game, enemy, arrow.bowPerfect ? "heavy" : "light");
}

export function bowOnArrowHit(game, arrow, enemy) {
  const p = game?.player;
  if (!p || !enemy) return null;
  shakeGuard(game, arrow, enemy);
  const arrowType = arrow.bowType || "ice";
  if (arrowType === "counter") {
    arrow.bowHits = (arrow.bowHits || 0) + 1;
    const st = getBowState(p);
    st.counterHits++;
    if (st.counterVolley && arrow.bowVolleyId === st.counterVolley.id) st.counterVolley.hits++;
    return null;
  }
  if (arrowType === "return") {
    arrow.bowHits = (arrow.bowHits || 0) + 1;
    return null;
  }
  const st = getBowState(p);
  rewardPrecision(game, arrow);
  if (arrowType === "ice") {
    enemy.chillTimer = Math.max(enemy.chillTimer || 0, arrow.bowPerfect ? 2.2 : 1.6);
  }
  const trapper = bowRouteStore.getActiveId() === "trapper";
  const rec = {
    id: st.nextEmbedId++, type: "enemy", enemyId: enemy.id, enemy, bowType: arrowType,
    x: enemy.x, y: enemy.y, angle: arrow.angle ?? Math.atan2(arrow.vy || 0, arrow.vx || 1),
    damage: arrow.dmg, perfect: !!arrow.bowPerfect, createdAt: game.time,
    radius: trapper ? BOW_TRAP_RADIUS : BOW_KICK_EXPLODE_RADIUS,
    trap: trapper, armed: false, armTimer: trapper ? BOW_TRAP_ARM_TIME : 0,
    autoRadius: BOW_TRAP_TRIGGER_RADIUS, fieldDuration: BOW_TRAP_FIELD_DURATION, tickDamage: BOW_TRAP_TICK_DAMAGE,
  };
  st.embedded.push(rec);
  if (st.embedded.length > BOW_MAX_EMBEDDED) st.embedded.shift();
  st.embeds++;
  const info = { id: rec.id, type: rec.type, x: rec.x, y: rec.y, angle: rec.angle, enemyId: rec.enemyId, perfect: rec.perfect, damage: rec.damage, bowType: arrowType, trap: !!rec.trap };
  st.embedLog.push(info); if (st.embedLog.length > 40) st.embedLog.shift();
  game.vfx?.addRing?.(enemy.x, enemy.y, rec.perfect ? 40 : 28, rec.perfect ? "#fff3b0" : "#bae6fd", 3, 0.18);
  game.vfx?.spawnSparks?.(enemy.x, enemy.y, 4, "#bae6fd");
  if (arrowType === "hook" && enemy.hp > 0) pullHookedEnemy(game, p, enemy, arrow);
  game.events?.emit?.("bow:embed", { player: p, weapon: bow, embedded: info });
  return info;
}

function pullHookedEnemy(game, p, enemy, arrow) {
  const st = getBowState(p);
  const fromX = enemy.x, fromY = enemy.y;
  const dx = enemy.x - p.x, dy = enemy.y - p.y, dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist, uy = dy / dist;
  let pulled = 0;
  if (enemy.isBoss || enemy.isLord || enemy.knockImmune) {
    pulled = Math.max(0, Math.min(dist - (enemy.r + p.r + 32), 170));
    enemy.x -= ux * pulled; enemy.y -= uy * pulled;
  } else {
    let tx = p.x + ux * (enemy.r + p.r + 36), ty = p.y + uy * (enemy.r + p.r + 36);
    const maxX = game.world?.map?.W ?? game.arenaW ?? 1600;
    const maxY = game.world?.map?.H ?? game.arenaH ?? 900;
    tx = Math.max(36, Math.min(maxX - 36, tx)); ty = Math.max(36, Math.min(maxY - 36, ty));
    pulled = Math.hypot(tx - enemy.x, ty - enemy.y);
    enemy.x = tx; enemy.y = ty; enemy.vx = 0; enemy.vy = 0;
  }
  enemy.stunTimer = Math.max(enemy.stunTimer || 0, 0.45);
  enemy.chillTimer = Math.max(enemy.chillTimer || 0, 1.4);
  const rec = {
    ok: true, type: "bow_hook", targetType: "enemy", kind: "pull_enemy", time: game.time,
    enemyId: enemy.id, fromX: +fromX.toFixed(1), fromY: +fromY.toFixed(1), toX: +enemy.x.toFixed(1), toY: +enemy.y.toFixed(1),
    pulled: Math.round(pulled), distance: Math.round(Math.hypot(enemy.x - p.x, enemy.y - p.y)),
  };
  st.hookPulls++; st.hookLog.push(rec); if (st.hookLog.length > 20) st.hookLog.shift();
  game.lastBowHook = rec;
  game.vfx?.addBeam?.(p.x, p.y, enemy.x, enemy.y, "#f5c451", 7, 0.22);
  game.vfx?.addRing?.(enemy.x, enemy.y, enemy.r + 40, "#f5c451", 5, 0.26);
  game.vfx?.addText?.(enemy.x, enemy.y - enemy.r - 18, "钩箭 · 拖拽!", "#f5c451", 18, -38, 0.78);
  game.audio?.playDash?.(true);
  game.events?.emit?.("bow:hook", { player: p, weapon: bow, hook: rec });
  return rec;
}

function pullHookedPlayer(game, p, arrow, x, y) {
  const st = getBowState(p);
  const a = arrow.angle ?? Math.atan2(arrow.vy || 0, arrow.vx || 1);
  const ux = Math.cos(a), uy = Math.sin(a);
  const fromX = p.x, fromY = p.y;
  let tx = p.x, ty = p.y, ok = false;
  for (let back = 18; back <= 96; back += 12) {
    let cx = x - ux * back, cy = y - uy * back;
    const maxX = game.world?.map?.W ?? game.arenaW ?? 1600;
    const maxY = game.world?.map?.H ?? game.arenaH ?? 900;
    cx = Math.max(24, Math.min(maxX - 24, cx)); cy = Math.max(24, Math.min(maxY - 24, cy));
    if (game.world?.solid?.(cx, cy)) continue;
    if (game.world?.map && !game.world.map.walkable?.(cx, cy, 12)) continue;
    if ((game.pillars || []).some(pl => Math.hypot(cx - pl.x, cy - pl.y) < pl.r + p.r + 4)) continue;
    tx = cx; ty = cy; ok = true; break;
  }
  if (ok) {
    p.x = tx; p.y = ty; p.vx = 0; p.vy = 0; p.safeX = tx; p.safeY = ty;
    p.invuln = Math.max(p.invuln || 0, 0.12);
  }
  const rec = {
    ok: true, type: "bow_hook", targetType: "wall", kind: "pull_player", time: game.time,
    fromX: +fromX.toFixed(1), fromY: +fromY.toFixed(1), toX: +p.x.toFixed(1), toY: +p.y.toFixed(1),
    wallPull: ok, moved: Math.round(Math.hypot(p.x - fromX, p.y - fromY)),
  };
  st.hookPulls++; st.hookLog.push(rec); if (st.hookLog.length > 20) st.hookLog.shift();
  game.lastBowHook = rec;
  game.vfx?.addBeam?.(fromX, fromY, x, y, "#f5c451", 8, 0.22);
  game.vfx?.addRing?.(fromX, fromY, 62, "#f5c451", 4, 0.22);
  if (ok) game.vfx?.addRing?.(p.x, p.y, 84, "#fff3b0", 5, 0.28);
  game.vfx?.addText?.(p.x, p.y - 48, ok ? "钩箭 · 锚墙牵引!" : "钩箭 · 落点受阻", "#f5c451", 18, -38, 0.78);
  game.audio?.playDash?.(true);
  game.events?.emit?.("bow:hook", { player: p, weapon: bow, hook: rec });
  return rec;
}

export function bowOnArrowWall(game, arrow, x, y) {
  const p = game?.player;
  if (!p) return null;
  const arrowType = arrow.bowType || "ice";
  if (arrowType === "return" || arrowType === "counter") return null;
  const st = getBowState(p);
  const trapper = bowRouteStore.getActiveId() === "trapper";
  const rec = {
    id: st.nextEmbedId++, type: "wall", bowType: arrowType, x: +x.toFixed(1), y: +y.toFixed(1),
    angle: arrow.angle ?? Math.atan2(arrow.vy || 0, arrow.vx || 1),
    damage: arrow.dmg, perfect: !!arrow.bowPerfect, createdAt: game.time,
    radius: trapper ? BOW_TRAP_WALL_RADIUS : BOW_KICK_WALL_RADIUS,
    trap: trapper, armed: false, armTimer: trapper ? BOW_TRAP_ARM_TIME : 0,
    autoRadius: BOW_TRAP_TRIGGER_RADIUS, fieldDuration: BOW_TRAP_FIELD_DURATION, tickDamage: BOW_TRAP_TICK_DAMAGE,
  };
  st.embedded.push(rec);
  if (st.embedded.length > BOW_MAX_EMBEDDED) st.embedded.shift();
  st.embeds++;
  const info = { id: rec.id, type: rec.type, x: rec.x, y: rec.y, angle: rec.angle, perfect: rec.perfect, damage: rec.damage, bowType: arrowType, trap: !!rec.trap };
  st.embedLog.push(info); if (st.embedLog.length > 40) st.embedLog.shift();
  game.vfx?.addRing?.(x, y, rec.perfect ? 38 : 24, rec.perfect ? "#fff3b0" : "#bae6fd", 3, 0.18);
  game.vfx?.spawnSparks?.(x, y, 5, "#bae6fd");
  game.audio?.playWeaponSFX?.("bow", "wall", { x, y, weapon: bow });
  if (arrowType === "hook") pullHookedPlayer(game, p, arrow, x, y);
  game.events?.emit?.("bow:embed", { player: p, weapon: bow, embedded: info });
  return info;
}

function noteRouteOp(st, game, rec) {
  st.routeOps.push(rec); if (st.routeOps.length > 30) st.routeOps.shift();
  game.lastBowRouteOp = rec;
  return rec;
}

function startSkirmishSlide(game, p, st, aim) {
  const dist = BOW_SKIRMISH_SLIDE_DIST, dur = BOW_SKIRMISH_SLIDE_TIME;
  const ux = Math.cos(aim), uy = Math.sin(aim);
  const slide = {
    t: 0, dur, vx: -ux * (dist / dur), vy: -uy * (dist / dur),
    startX: p.x, startY: p.y, angle: aim + Math.PI, distance: 0,
  };
  st.slide = slide;
  st.slides++;
  if (p.maxDashes != null) p.dashes = p.maxDashes;
  p.invuln = Math.max(p.invuln || 0, BOW_SKIRMISH_INVULN);
  game.vfx?.addRing?.(p.x, p.y, 58, "#7ff2ff", 4, 0.2);
  game.vfx?.addText?.(p.x, p.y - 44, "游射 · 后撤滑步!", "#7ff2ff", 16, -34, 0.65);
  game.events?.emit?.("bow:slide", { player: p, weapon: bow, slide: { ...slide, aim, distance: 0 } });
  return slide;
}

function addTrapField(game, p, st, emb, trigger = "auto") {
  const radius = emb.radius || (emb.type === "wall" ? BOW_TRAP_WALL_RADIUS : BOW_TRAP_RADIUS);
  const dur = emb.fieldDuration ?? BOW_TRAP_FIELD_DURATION;
  const field = {
    id: st.nextTrapId++, x: emb.x, y: emb.y, radius, t: dur, dur,
    tick: 0, tickInterval: BOW_TRAP_TICK_INTERVAL,
    tickDamage: Math.max(1, Math.round(BOW_TRAP_TICK_DAMAGE * (p.dmgMult || 1))),
    ticks: 0, hits: 0, trigger, sourceId: emb.id ?? null, arrowType: emb.bowType || "ice", createdAt: game.time,
  };
  st.trapFields.push(field);
  if (st.trapFields.length > 24) st.trapFields.shift();
  return field;
}

function detonateTrap(game, p, st, emb, trigger = "auto") {
  const rad = emb.radius || (emb.type === "wall" ? BOW_TRAP_WALL_RADIUS : BOW_TRAP_RADIUS);
  const dmg = Math.max(1, Math.round(BOW_KICK_DAMAGE * (p.dmgMult || 1)));
  const cx = emb.x, cy = emb.y;
  const hitSet = new Set();
  for (const e of game.enemies || []) {
    if (!e || e.hp <= 0 || hitSet.has(e.id)) continue;
    if (Math.hypot(e.x - cx, e.y - cy) > rad + e.r) continue;
    hitSet.add(e.id);
    e.chillTimer = Math.max(e.chillTimer || 0, 1.6);
    const a = Math.atan2(e.y - cy, e.x - cx);
    game.damageEnemy(e, dmg, false, Math.cos(a) * 240, Math.sin(a) * 240, false);
  }
  let broke = 0;
  for (let i = (game.bullets?.length || 0) - 1; i >= 0; i--) {
    const b = game.bullets[i];
    if (!b || b.friendly) continue;
    if (Math.hypot(b.x - cx, b.y - cy) <= rad) { game.bullets.splice(i, 1); broke++; }
  }
  const field = addTrapField(game, p, st, { ...emb, radius: rad }, trigger);
  const rec = {
    ok: true, type: "bow_trap", trigger, time: game.time, x: +cx.toFixed(1), y: +cy.toFixed(1),
    radius: rad, damage: dmg, hits: hitSet.size, brokeBullets: broke,
    fieldId: field.id, fieldRadius: field.radius, fieldDuration: field.dur,
    arrowType: emb.bowType || "ice", perfect: !!emb.perfect,
  };
  st.trapsTriggered++;
  st.trapLog.push(rec); if (st.trapLog.length > 30) st.trapLog.shift();
  game.lastBowTrap = rec;
  noteRouteOp(st, game, { route: "trapper", op: "trap_detonate", time: game.time, trigger, x: +cx.toFixed(1), y: +cy.toFixed(1), hits: hitSet.size, damage: dmg, fieldId: field.id });
  const col = trigger === "auto" ? "#a5f3ff" : "#f5d06a";
  game.vfx?.addRing?.(cx, cy, rad, "#a5f3ff", 7, 0.36);
  game.vfx?.addRing?.(cx, cy, rad * 0.58, "#e0f2fe", 4, 0.24);
  game.vfx?.spawnSparks?.(cx, cy, 12, "#bae6fd");
  game.vfx?.addText?.(cx, cy - 42, `冰霜陷阱 · ${trigger === "auto" ? "自动引爆" : "踢爆"}!`, col, 17, -36, 0.8);
  game.audio?.playWeaponSFX?.("bow", "armorBreak", { x: cx, y: cy, weapon: bow });
  game.events?.emit?.("bow:trap", { player: p, weapon: bow, trap: rec, field });
  return rec;
}

export function performBowKick(game, opts = {}) {
  ensureBowHooks(game);
  const p = game?.player;
  if (!p || game.mode !== "playing") return { ok: false, reason: "not_playing" };
  const st = getBowState(p);
  if ((st.kickCd || 0) > 0) {
    const rec = { ok: false, reason: "cooldown", cd: +st.kickCd.toFixed(3), time: game.time };
    st.kickLast = rec; game.lastBowKick = rec;
    return rec;
  }
  updateEmbedded(game, st);
  const aim = opts.aim ?? p.aimAngle ?? 0;
  const dmg = Math.max(1, Math.round(BOW_KICK_DAMAGE * (p.dmgMult || 1)));
  const route = bowRouteStore.getActiveId();
  const arrows = st.embedded.map(emb => ({ id: emb.id, type: emb.type, x: emb.x, y: emb.y, angle: emb.angle, perfect: emb.perfect, enemyId: emb.enemyId, trap: !!emb.trap }));
  const explosions = [];
  let hitCount = 0, brokeBullets = 0, trapFields = 0;
  for (const emb of st.embedded) {
    const rad = route === "trapper"
      ? (emb.type === "wall" ? BOW_TRAP_WALL_RADIUS : BOW_TRAP_RADIUS)
      : (emb.type === "wall" ? BOW_KICK_WALL_RADIUS : BOW_KICK_EXPLODE_RADIUS);
    const cx = emb.x, cy = emb.y;
    const hitSet = new Set();
    for (const e of game.enemies || []) {
      if (!e || e.hp <= 0 || hitSet.has(e.id)) continue;
      if (Math.hypot(e.x - cx, e.y - cy) > rad + e.r) continue;
      hitSet.add(e.id); hitCount++;
      e.chillTimer = Math.max(e.chillTimer || 0, 1.25);
      const a = Math.atan2(e.y - cy, e.x - cx);
      game.damageEnemy(e, dmg, false, Math.cos(a) * 260, Math.sin(a) * 260, false);
    }
    for (let i = (game.bullets?.length || 0) - 1; i >= 0; i--) {
      const b = game.bullets[i];
      if (!b || b.friendly) continue;
      if (Math.hypot(b.x - cx, b.y - cy) <= rad) {
        game.vfx?.spawnSparks?.(b.x, b.y, 4, "#fff3b0");
        game.bullets.splice(i, 1); brokeBullets++;
      }
    }
    explosions.push({ id: emb.id, type: emb.type, x: +cx.toFixed(1), y: +cy.toFixed(1), radius: rad, damage: dmg, hits: hitSet.size });
    const col = emb.perfect ? "#fff3b0" : "#7dd3fc";
    game.vfx?.addRing?.(cx, cy, rad, col, 8, 0.38);
    game.vfx?.addRing?.(cx, cy, rad * 0.58, "#e0f2fe", 5, 0.26);
    game.vfx?.spawnSparks?.(cx, cy, 16, col);
    game.vfx?.addBeam?.(p.x, p.y, cx, cy, col, 6, 0.18);
    game.audio?.playWeaponSFX?.("bow", "armorBreak", { x: cx, y: cy, weapon: bow });
    if (route === "trapper") { addTrapField(game, p, st, { ...emb, radius: rad }, "kick"); trapFields++; }
  }
  const n = st.embedded.length;
  st.embedded = [];
  st.kickCd = BOW_KICK_COOLDOWN;
  st.kicks++;
  const rec = {
    ok: true, type: "bow_kick", time: game.time, detonated: n, arrows: n,
    hits: hitCount, brokeBullets, damage: dmg,
    radius: route === "trapper" ? BOW_TRAP_RADIUS : BOW_KICK_EXPLODE_RADIUS,
    wallRadius: route === "trapper" ? BOW_TRAP_WALL_RADIUS : BOW_KICK_WALL_RADIUS,
    explosions, embeddedArrows: arrows, aim: +aim.toFixed(3), route: route || "base", trapFields,
  };
  if (route === "trapper") noteRouteOp(st, game, { route: "trapper", op: "kick_trap", time: game.time, detonated: n, trapFields });
  st.kickLast = rec; game.lastBowKick = rec;
  st.kickLog.push(rec); if (st.kickLog.length > 20) st.kickLog.shift();
  game.vfx?.addSlash?.({ x: p.x, y: p.y, angle: aim, arc: 1.8, radius: 74, dir: 1, color: "#bae6fd", width: 22, life: 0.18 });
  game.vfx?.addRing?.(p.x, p.y, 70, "#e0f2fe", 4, 0.22);
  game.vfx?.addText?.(p.x, p.y - 48, n > 0 ? `踢爆 ${n} 支插箭!` : "空踢", "#fff3b0", 19, -42, 0.85);
  game.vfx?.addShake?.(n > 0 ? 12 : 5, Math.cos(aim), Math.sin(aim));
  game.audio?.playSlash(2, 0, "bow", { x: p.x + Math.cos(aim) * 30, y: p.y + Math.sin(aim) * 30 });
  p.vx = (p.vx || 0) + Math.cos(aim) * 150;
  p.vy = (p.vy || 0) + Math.sin(aim) * 150;
  game.events?.emit?.("bow:kick", { player: p, weapon: bow, kick: rec });
  return rec;
}

function spawnCounterArrow(game, p, st, volley, index) {
  let target = null;
  const tid = volley.targets[index];
  if (tid != null) target = (game.enemies || []).find(e => e.id === tid && e.hp > 0) || null;
  if (!target) {
    // 目标已倒/无目标时：改锁最近的活敌；仍没有则沿瞄准方向射出
    let best = null, bd = Infinity;
    for (const e of game.enemies || []) {
      if (!e || e.hp <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bd) { bd = d; best = e; }
    }
    target = best;
  }
  const angle = target ? Math.atan2(target.y - p.y, target.x - p.x) : (p.aimAngle || 0) + (index - 2.5) * 0.12;
  const speed = BOW_COUNTER_SPEED;
  const damage = Math.max(1, Math.round(BOW_COUNTER_DAMAGE * (p.dmgMult || 1)));
  const bullet = {
    x: p.x + Math.cos(angle) * 22, y: p.y + Math.sin(angle) * 22,
    vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    r: 7, dmg: damage, color: "#bae6fd", friendly: true, pierce: false, hitSet: new Set(),
    life: 2.2, angle, spin: 0, isBowArrow: true, bowType: "counter", bowCounter: true,
    bowPerfect: true, bowTargetId: target ? target.id : null, bowVolleyId: volley.id, shaken: volley.shaken ||= new Set(), bowIndex: index,
    bowHits: 0,
  };
  game.bullets.push(bullet);
  volley.arrows.push(bullet);
  st.counterShots++;
  game.vfx?.addRing?.(bullet.x, bullet.y, 28, "#bae6fd", 3, 0.16);
  game.events?.emit?.("bow:counter_arrow", { player: p, weapon: bow, arrow: bullet, targetId: bullet.bowTargetId, index, volleyId: volley.id });
  return bullet;
}

export function performBowGrazeCounter(game, opts = {}) {
  ensureBowHooks(game);
  const p = game?.player;
  if (!p || game.mode !== "playing") return { ok: false, reason: "not_playing" };
  if (game.weapon?.id !== "bow" && !opts.force) return { ok: false, reason: "not_bow" };
  const st = getBowState(p);
  if ((st.counterCd || 0) > 0) {
    const rec = { ok: false, reason: "cooldown", cd: +st.counterCd.toFixed(3), time: game.time };
    st.counterLast = rec; game.lastBowCounter = rec;
    return rec;
  }
  const enemies = (game.enemies || []).filter(e => e && e.hp > 0)
    .map(e => ({ e, d: Math.hypot(e.x - p.x, e.y - p.y) }))
    .sort((a, b) => a.d - b.d).map(x => x.e);
  const pool = enemies.slice(0, BOW_COUNTER_ARROWS);
  const targets = [];
  for (let i = 0; i < BOW_COUNTER_ARROWS; i++) targets.push(pool.length ? pool[i % pool.length] : null);
  const uniqueTargets = new Set(targets.filter(Boolean).map(e => e.id)).size;
  const volley = {
    id: st.nextCounterId++, remaining: BOW_COUNTER_ARROWS, total: BOW_COUNTER_ARROWS,
    fired: 0, timer: 0, interval: BOW_COUNTER_INTERVAL,
    targets: targets.map(e => e ? e.id : null), targetObjs: targets,
    startedAt: game.time, hits: 0, damage: Math.max(1, Math.round(BOW_COUNTER_DAMAGE * (p.dmgMult || 1))),
    uniqueTargets, arrows: [], angle: p.aimAngle || 0,
    slowMo: Math.max(game.slowMoTimer || 0, BOW_COUNTER_SLOWMO + (p.mods?.chrono || 0) * 0.3),
  };
  // 时间慢半拍：延长完美擦弹的子弹时间
  game.slowMoTimer = volley.slowMo;
  st.pendingSlowMo = Math.max(st.pendingSlowMo || 0, volley.slowMo);
  game.audio?.setSlowMo?.(true);
  st.counterVolley = volley;
  st.counterCd = BOW_COUNTER_COOLDOWN;
  st.counterVolleys++;
  // 立刻射出第 1 支，其余 5 支按 interval 连射
  spawnCounterArrow(game, p, st, volley, 0);
  volley.fired = 1; volley.remaining--;
  volley.timer = volley.interval;
  const rec = {
    ok: true, type: "bow_graze_counter", time: game.time, volleyId: volley.id,
    arrows: BOW_COUNTER_ARROWS, fired: volley.fired, targets: volley.targets.slice(),
    uniqueTargets, slowMo: +game.slowMoTimer.toFixed(3), damage: volley.damage,
  };
  st.counterLast = rec; game.lastBowCounter = rec;
  st.counterLog.push(rec); if (st.counterLog.length > 20) st.counterLog.shift();
  const cx = p.x, cy = p.y;
  game.vfx?.addFlash?.("#bae6fd", 0.24, 0.16);
  game.vfx?.addRing?.(cx, cy, 178, "#bae6fd", 8, 0.42);
  game.vfx?.addRing?.(cx, cy, 116, "#c084fc", 5, 0.34);
  game.vfx?.spawnSparks?.(cx, cy, 22, "#bae6fd", null, Math.PI * 2, 180, 460);
  game.vfx?.addText?.(cx, cy - 54, "冰弦擦弹 · 六矢分射!", "#bae6fd", 21, -44, 0.95);
  game.vfx?.addShake?.(9, Math.cos(p.aimAngle || 0), Math.sin(p.aimAngle || 0));
  game.audio?.playSynergy?.();
  game.audio?.playDash?.(true);
  game.events?.emit?.("bow:counter", { player: p, weapon: bow, counter: rec, volley });
  return rec;
}

export function startBowDraw(game) {
  ensureBowHooks(game);
  const p = game?.player;
  if (!p || game.mode !== "playing" || game.weapon?.id !== "bow") return null;
  window.__STARBLADE_SHEATHE__?.onPrimaryHoldStart?.("bow");
  const st = getBowState(p);
  if (st.drawing) return st;
  st.drawing = true;
  st.drawTime = 0;
  st.drawId++;
  st.drawLog.push({ id: st.drawId, time: game.time });
  if (st.drawLog.length > 30) st.drawLog.shift();
  return st;
}

export function cycleBowArrowType(game, dir = 1) {
  const p = game?.player;
  if (!p) return null;
  const st = getBowState(p);
  const idx = BOW_ARROW_TYPES.indexOf(st.arrowType || "ice");
  const next = BOW_ARROW_TYPES[(idx + dir + BOW_ARROW_TYPES.length) % BOW_ARROW_TYPES.length];
  st.arrowType = next;
  st.typeSwitches++;
  const rec = { type: next, name: BOW_ARROW_TYPE_NAMES[next], time: game.time, index: st.typeSwitches };
  st.typeLog.push(rec); if (st.typeLog.length > 30) st.typeLog.shift();
  game.lastBowType = { type: next, name: rec.name, time: game.time, color: BOW_ARROW_TYPE_COLORS[next] };
  const col = BOW_ARROW_TYPE_COLORS[next] || "#7dd3fc";
  game.vfx?.addText?.(p.x, p.y - 48, `箭种 · ${rec.name}`, col, 18, -38, 0.8);
  game.vfx?.addRing?.(p.x, p.y, 42, col, 3, 0.2);
  game.audio?.playPickup?.(true);
  game.events?.emit?.("bow:type", { player: p, weapon: bow, type: next, name: rec.name, time: game.time });
  return next;
}

export function fireBowShot(game, opts = {}) {
  ensureBowHooks(game);
  const p = game?.player;
  if (!p || game.mode !== "playing") return null;
  const st = getBowState(p);
  if (!st.drawing && !opts.force) return null;
  const drawTime = Math.max(0, opts.drawTime != null ? Number(opts.drawTime) : st.drawTime);
  const mods = p.moveMods || {}; // 招式树：拉弓更快、箭更快、完美窗口更长
  const ev = evaluateBowDraw(drawTime, { forcePerfect: opts.forcePerfect, extraWindow: mods.bowWindow });
  const aim = opts.aim ?? p.aimAngle ?? 0;
  const ux = Math.cos(aim), uy = Math.sin(aim);
  const dmgMult = p.dmgMult || 1;
  const arrowType = BOW_ARROW_TYPES.includes(opts.arrowType) ? opts.arrowType : (st.arrowType || "ice");
  const route = bowRouteStore.getActiveId();
  const sniper = route === "sniper" && ev.perfect;
  const routeDamageMult = sniper ? BOW_SNIPER_PERFECT_DAMAGE_MULT : 1;
  const routeSpeedMult = (sniper ? BOW_SNIPER_SPEED_MULT : 1) * (mods.bowSpeed || 1);
  const routeLifeMult = sniper ? BOW_SNIPER_LIFE_MULT : 1;
  const firstBow = !!p.sheathe?.bowFirstDraw;
  if (firstBow) p.sheathe.bowFirstDraw = false;
  const bowDmgBonus = firstBow ? 1.3 : 1;
  const bowForcePierce = firstBow;
  const effectiveDamageMult = +(ev.damageMult * routeDamageMult * bowDmgBonus).toFixed(4);
  const typeCol = heatedColor(BOW_ARROW_TYPE_COLORS[arrowType] || "#7dd3fc", game.vfx.heat);
  const spawnDist = 24;
  const makeArrow = ({ angle, speed, damage, pierce, radius, extra = {} }) => ({
    x: p.x + Math.cos(angle) * spawnDist, y: p.y + Math.sin(angle) * spawnDist,
    vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    r: radius, dmg: damage, color: ev.perfect ? "#fff3b0" : typeCol,
    friendly: true, pierce, hitSet: new Set(),
    life: (ev.perfect ? BOW_PERFECT_SHOT_LIFE : BOW_SHOT_LIFE) * routeLifeMult,
    angle, spin: 0, isBowArrow: true, bowType: arrowType, sniper,
    bowPerfect: ev.perfect, bowDrawTime: drawTime, bowRatio: ev.ratio, bowDamageMult: effectiveDamageMult,
    ...extra,
  });
  let arrows, info;
  if (arrowType === "scatter") {
    const count = ev.perfect ? BOW_SCATTER_PERFECT_COUNT : BOW_SCATTER_COUNT;
    const spread = ev.perfect ? BOW_SCATTER_PERFECT_SPREAD : BOW_SCATTER_SPREAD;
    const speed = Math.round(ev.speed * BOW_SCATTER_SPEED_MULT * routeSpeedMult);
    const perDamage = Math.max(1, Math.round(BOW_BASE_DAMAGE * dmgMult * ev.damageMult * routeDamageMult * bowDmgBonus * BOW_SCATTER_DAMAGE_MULT));
    arrows = [];
    for (let i = 0; i < count; i++) {
      const t = count <= 1 ? 0 : (i / (count - 1) - 0.5) * 2;
      const angle = aim + t * spread;
      arrows.push(makeArrow({ angle, speed, damage: perDamage, pierce: ev.perfect || bowForcePierce, radius: ev.perfect ? 7 : 5, extra: { scatterIndex: i, scatterCount: count, iceChill: 1.2 } }));
    }
    const center = arrows[Math.floor(count / 2)];
    info = {
      ok: true, type: "bow_shot", arrowType, arrowTypeName: BOW_ARROW_TYPE_NAMES[arrowType], time: game.time,
      drawTime: +drawTime.toFixed(3), ratio: ev.ratio, perfect: ev.perfect, pierce: ev.pierce,
      speed, damage: perDamage, damageMult: effectiveDamageMult, baseDamage: BOW_BASE_DAMAGE,
      angle: +aim.toFixed(4), hits: 0, arrow: center, arrows, shards: arrows, count, spread: +spread.toFixed(3),
      x: center.x, y: center.y, vx: center.vx, vy: center.vy, route: route || "base", sniper, skirmish: route === "skirmish", trapper: route === "trapper",
    };
  } else if (arrowType === "hook") {
    const speed = Math.round(ev.speed * BOW_HOOK_SPEED_MULT * routeSpeedMult);
    const damage = Math.max(1, Math.round(BOW_BASE_DAMAGE * dmgMult * ev.damageMult * routeDamageMult * bowDmgBonus * BOW_HOOK_DAMAGE_MULT));
    const arrow = makeArrow({ angle: aim, speed, damage, pierce: ev.perfect || bowForcePierce, radius: ev.perfect ? 8 : 6, extra: { hookPull: true } });
    arrows = [arrow];
    info = {
      ok: true, type: "bow_shot", arrowType, arrowTypeName: BOW_ARROW_TYPE_NAMES[arrowType], time: game.time,
      drawTime: +drawTime.toFixed(3), ratio: ev.ratio, perfect: ev.perfect, pierce: ev.pierce,
      speed, damage, damageMult: effectiveDamageMult, baseDamage: BOW_BASE_DAMAGE,
      angle: +aim.toFixed(4), hits: 0, arrow, arrows, x: arrow.x, y: arrow.y, vx: arrow.vx, vy: arrow.vy, route: route || "base", sniper, skirmish: route === "skirmish", trapper: route === "trapper",
    };
  } else if (arrowType === "return") {
    const speed = Math.round(ev.speed * BOW_RETURN_SPEED_MULT * routeSpeedMult);
    const damage = Math.max(1, Math.round(BOW_BASE_DAMAGE * dmgMult * ev.damageMult * routeDamageMult * bowDmgBonus * BOW_RETURN_DAMAGE_MULT));
    const arrow = makeArrow({
      angle: aim, speed, damage, pierce: true, radius: ev.perfect ? 8 : 6,
      extra: { bowReturning: false, bowOutTimer: 0, bowOutMax: BOW_RETURN_OUT_TIME, bowSpeed: speed, bowHits: 0, life: 2.4 * routeLifeMult },
    });
    arrows = [arrow];
    info = {
      ok: true, type: "bow_shot", arrowType, arrowTypeName: BOW_ARROW_TYPE_NAMES[arrowType], time: game.time,
      drawTime: +drawTime.toFixed(3), ratio: ev.ratio, perfect: ev.perfect, pierce: true,
      speed, damage, damageMult: effectiveDamageMult, baseDamage: BOW_BASE_DAMAGE,
      angle: +aim.toFixed(4), hits: 0, arrow, arrows, returning: false, x: arrow.x, y: arrow.y, vx: arrow.vx, vy: arrow.vy, route: route || "base", sniper, skirmish: route === "skirmish", trapper: route === "trapper",
    };
  } else {
    const speed = Math.round(ev.speed * routeSpeedMult);
    const damage = Math.max(1, Math.round(BOW_BASE_DAMAGE * dmgMult * ev.damageMult * routeDamageMult * bowDmgBonus));
    const arrow = makeArrow({ angle: aim, speed, damage, pierce: ev.perfect || bowForcePierce, radius: ev.perfect ? 9 : 6, extra: { iceChill: (ev.perfect || bowForcePierce) ? 2.2 : 1.6 } });
    arrows = [arrow];
    info = {
      ok: true, type: "bow_shot", arrowType: "ice", arrowTypeName: BOW_ARROW_TYPE_NAMES.ice, time: game.time,
      drawTime: +drawTime.toFixed(3), ratio: ev.ratio, perfect: ev.perfect, pierce: ev.pierce,
      speed, damage, damageMult: effectiveDamageMult, baseDamage: BOW_BASE_DAMAGE,
      angle: +aim.toFixed(4), hits: 0, arrow, arrows, x: arrow.x, y: arrow.y, vx: arrow.vx, vy: arrow.vy, route: route || "base", sniper, skirmish: route === "skirmish", trapper: route === "trapper",
    };
  }
  for (const a of arrows) game.bullets.push(a);
  spendDraw(p);
  const primary = info.arrow;
  st.drawing = false;
  st.drawTime = 0;
  st.shots++;
  if (ev.perfect) st.perfectShots++;
  const idx = st.nextId++;
  info.id = idx; info.arrowAttackId = idx;
  const shaken = new Set(); // 这一次放出去的箭共用，散箭一起扎中、回箭来回两下都只算一次
  for (const a of arrows) Object.assign(a, { bowAttackId: idx, shaken });
  st.last = info;
  st.lastSpawnX = primary.x; st.lastSpawnY = primary.y;
  game.lastBowShot = info;
  st.shotLog.push(info);
  if (st.shotLog.length > 30) st.shotLog.shift();
  for (const a of arrows) a.bowRoute = route || "base";
  if (sniper) {
    info.sniper = true;
    noteRouteOp(st, game, { route: "sniper", op: "sniper_shot", time: game.time, arrowType, perfect: true, damage: info.damage, damageMult: info.damageMult, speed: info.speed });
    game.vfx?.addBeam?.(primary.x, primary.y, primary.x + ux * 460, primary.y + uy * 460, "#fff3b0", 16, 0.26);
    game.vfx?.addText?.(p.x, p.y - 74, "狙击箭 · 三倍贯穿!", "#fff3b0", 20, -42, 0.9);
  }
  if (route === "skirmish") {
    info.skirmish = true; info.skirmishSlide = true; info.slideDistance = BOW_SKIRMISH_SLIDE_DIST;
    startSkirmishSlide(game, p, st, aim);
    noteRouteOp(st, game, { route: "skirmish", op: "fire_slide", time: game.time, aim, distance: BOW_SKIRMISH_SLIDE_DIST, refreshedDashes: p.dashes === p.maxDashes, arrowType, perfect: ev.perfect });
  }
  if (route === "trapper") {
    info.trapper = true;
  }
  const col = ev.perfect ? "#fff3b0" : typeCol;
  game.vfx?.addRing?.(primary.x, primary.y, ev.perfect ? 58 : 36, col, ev.perfect ? 6 : 3, 0.22);
  if (ev.perfect) {
    game.vfx?.addBeam?.(primary.x, primary.y, primary.x + ux * 90, primary.y + uy * 90, "#fff3b0", 12, 0.18);
    game.vfx?.addText?.(p.x, p.y - 52, `完美${info.arrowTypeName} · 双倍${arrowType === "scatter" ? "散射" : "穿透"}!`, "#fff3b0", 19, -42, 0.85);
    game.vfx?.addShake?.(7, ux, uy);
    game.audio?.playSynergy?.();
  }
  game.events?.emit?.("bow:shot", { player: p, weapon: bow, shot: info });
  if (ev.perfect) game.events?.emit?.("bow:perfect", { player: p, weapon: bow, shot: info });
  game.audio?.playSlash(ev.perfect ? 2 : ev.ratio >= 1 ? 1 : 0, 0, "bow", { x: primary.x, y: primary.y });
  return info;
}

export const bow = {
  id: "bow",
  name: "冰弦弓",
  en: "FROSTSTRING BOW",
  icon: "bow",
  color: "#7dd3fc",
  heavyColor: "#fff3b0",
  tag: "拉弓蓄弦 · 插箭踢爆",
  desc: "左键拉弓松手射箭，弦越满越快；拉满瞬间为完美箭，伤害翻倍并穿透。按 [T] 轮换冰/散/钩/回箭种；右键往身前蹬一脚、往后跳开，插着的箭跟着爆，接着的一箭拉得特别快；擦弹慢半拍连射六矢。精通三路线：狙击完美箭、游射后撤滑步、陷阱自动引爆冰霜领域。",
  comboLen: 2,
  baseDmg: BOW_BASE_DAMAGE,
  heavyDmg: BOW_BASE_DAMAGE * 2,
  baseRange: 520,
  heavyRange: 680,
  baseArc: 0.3,
  heavyArc: 0.3,
  cd: 0.34,
  heavyCd: 0.34,
  lunge: 0,
  heavyLunge: 0,
  knock: 140,
  heavyKnock: 260,
  critBonus: 0.08,
  speedMult: 0.96,
  armorBonus: 0.05,
  style: "bow",
  chargePrimary: true,

  onPrimaryDown(game) {
    return startBowDraw(game);
  },
  onPrimaryUp(game) {
    return fireBowShot(game);
  },
  onPrimaryCancel(game) {
    ensureBowHooks(game);
    const p = game?.player;
    if (!p) return;
    const st = getBowState(p);
    st.drawing = false; st.drawTime = 0;
  },
  rightClick(game) {
    const st = getBowState(game.player);
    return pressLeap(game, () => st.embedded.length > 0 && performBowKick(game).ok);
  },
  rightName: "后撤",
  onStow(game) { this.onPrimaryCancel(game); },
  swapStrike: game => fireBowShot(game, { force: true, drawTime: 0.5, forcePerfect: false }), // 换到弓：抬手就是一箭，不挥刀
  status: leapStatus,
  onTKey(game) {
    return cycleBowArrowType(game, 1);
  },

  update(game, dt) {
    ensureBowHooks(game);
    const p = game.player;
    if (!p) return;
    const st = getBowState(p);
    updateLeap(game, dt);
    if ((st.kickCd || 0) > 0) st.kickCd = Math.max(0, st.kickCd - dt);
    if ((st.counterCd || 0) > 0) st.counterCd = Math.max(0, st.counterCd - dt);
    if ((st.pendingSlowMo || 0) > 0) {
      game.slowMoTimer = Math.max(game.slowMoTimer || 0, st.pendingSlowMo);
      st.pendingSlowMo = 0;
    }
    // 游射：后撤滑步
    if (st.slide) {
      const s = st.slide;
      const stepT = Math.min(Math.max(0, dt), Math.max(0, s.dur - s.t));
      if (stepT > 0) {
        let nx = p.x + s.vx * stepT, ny = p.y + s.vy * stepT;
        const maxX = game.world?.map?.W ?? game.arenaW ?? 1600;
        const maxY = game.world?.map?.H ?? game.arenaH ?? 900;
        nx = Math.max(24, Math.min(maxX - 24, nx)); ny = Math.max(24, Math.min(maxY - 24, ny));
        let ok = true;
        if (game.world?.solid?.(nx, ny)) ok = false;
        if (game.world?.map && !game.world.map.walkable?.(nx, ny, p.r * 0.5)) ok = false;
        if ((game.pillars || []).some(pl => Math.hypot(nx - pl.x, ny - pl.y) < pl.r + p.r + 2)) ok = false;
        if (ok) { s.distance += Math.hypot(nx - p.x, ny - p.y); p.x = nx; p.y = ny; p.safeX = nx; p.safeY = ny; }
        s.t += stepT;
      }
      p.vx = 0; p.vy = 0;
      p.invuln = Math.max(p.invuln || 0, 0.12);
      if (s.t >= s.dur - 1e-6) {
        const summary = {
          ok: true, type: "bow_slide", time: game.time, distance: +s.distance.toFixed(1),
          fromX: +s.startX.toFixed(1), fromY: +s.startY.toFixed(1), toX: +p.x.toFixed(1), toY: +p.y.toFixed(1),
          dur: s.dur, angle: s.angle,
        };
        st.lastSlide = summary; st.slideLog.push(summary); if (st.slideLog.length > 20) st.slideLog.shift();
        st.slide = null;
        game.lastBowSlide = summary;
        game.events?.emit?.("bow:slide_end", { player: p, weapon: bow, slide: summary });
      }
    }
    if (st.counterVolley) {
      const v = st.counterVolley;
      v.timer -= Math.max(0, dt);
      while (v.remaining > 0 && v.timer <= 0) {
        spawnCounterArrow(game, p, st, v, v.fired);
        v.fired++; v.remaining--;
        v.timer += v.interval;
        if (v.remaining <= 0) v.lastFireAt = game.time;
      }
      if (v.lastFireAt == null && v.remaining <= 0) v.lastFireAt = game.time;
      const settled = v.remaining <= 0 && (
        v.hits >= v.total || v.arrows.every(a => !game.bullets.includes(a)) ||
        (v.lastFireAt != null && game.time - v.lastFireAt >= 0.9)
      );
      if (settled) {
        const summary = {
          ok: true, type: "bow_counter_volley", volleyId: v.id, time: game.time,
          arrows: v.total, fired: v.fired, hits: v.hits, targets: v.targets.slice(),
          uniqueTargets: v.uniqueTargets, startedAt: v.startedAt, duration: +(game.time - v.startedAt).toFixed(3),
          slowMo: +v.slowMo.toFixed(3), damage: v.damage,
        };
        st.counterLastVolley = summary; game.lastBowCounterVolley = summary;
        st.counterVolleysLog.push(summary); if (st.counterVolleysLog.length > 20) st.counterVolleysLog.shift();
        st.counterVolley = null;
        game.events?.emit?.("bow:counter_volley", { player: p, weapon: bow, volley: summary });
      }
    }
    updateEmbedded(game, st);
    // 陷阱路线：插箭布防 0.25s 后，敌人进入 72px 触发范围自动引爆
    if (st.embedded?.length) {
      for (let i = st.embedded.length - 1; i >= 0; i--) {
        const emb = st.embedded[i];
        if (!emb.trap) continue;
        if (!emb.armed) {
          emb.armTimer = (emb.armTimer ?? BOW_TRAP_ARM_TIME) - Math.max(0, dt);
          if (emb.armTimer > 0) continue;
          emb.armed = true;
        }
        let triggered = false;
        for (const e of game.enemies || []) {
          if (!e || e.hp <= 0) continue;
          if (Math.hypot(e.x - emb.x, e.y - emb.y) <= (emb.autoRadius || BOW_TRAP_TRIGGER_RADIUS) + e.r) { triggered = true; break; }
        }
        if (triggered) { st.embedded.splice(i, 1); detonateTrap(game, p, st, emb, "auto"); }
      }
    }
    // 陷阱路线：冰霜领域持续伤害
    if (st.trapFields?.length) {
      for (let i = st.trapFields.length - 1; i >= 0; i--) {
        const f = st.trapFields[i];
        f.t -= Math.max(0, dt);
        f.tick -= Math.max(0, dt);
        if (f.tick <= 0) {
          f.tick += f.tickInterval;
          const hitSet = new Set();
          let hits = 0;
          for (const e of game.enemies || []) {
            if (!e || e.hp <= 0 || hitSet.has(e.id)) continue;
            if (Math.hypot(e.x - f.x, e.y - f.y) > f.radius + e.r) continue;
            hitSet.add(e.id); hits++;
            e.chillTimer = Math.max(e.chillTimer || 0, 0.6);
            game.damageEnemy(e, f.tickDamage, false, 0, 0, false);
          }
          f.ticks++; f.hits += hits;
          game.vfx?.addRing?.(f.x, f.y, f.radius, "#a5f3ff", 3, 0.24);
          game.vfx?.spawnSparks?.(f.x, f.y, 6, "#bae6fd");
        }
        if (f.t <= 0) {
          st.trapFields.splice(i, 1);
          game.events?.emit?.("bow:trap_field_end", { player: p, weapon: bow, field: { ...f } });
        }
      }
    }
    // 追踪上一箭（散箭统计全部箭矢）的穿透命中数并补命中反馈
    if (st.last?.arrows?.length || st.last?.arrow) {
      const list = st.last.arrows || [st.last.arrow];
      let n = 0;
      for (const a of list) n += a?.hitSet?.size || 0;
      n += st.last.arrowType === "return" ? 0 : 0;
      const curLast = st.last.arrowType === "return" ? (list[0]?.bowHits || 0) : n;
      if (curLast > (st.last.hits || 0)) {
        st.last.hits = curLast;
        let hx = list[0]?.x ?? p.x, hy = list[0]?.y ?? p.y;
        let hitId = null;
        for (const a of list) { if (a?.hitSet?.size) { const ids = [...a.hitSet]; hitId = ids[ids.length - 1]; hx = a.x; hy = a.y; break; } }
        const e = hitId != null ? (game.enemies || []).find(en => en.id === hitId) : null;
        if (e) { hx = e.x; hy = e.y; }
        const col = st.last.arrowType === "ice" ? "#bae6fd" : (BOW_ARROW_TYPE_COLORS[st.last.arrowType] || "#bae6fd");
        game.vfx?.addRing?.(hx, hy, st.last.perfect ? 54 : 34, st.last.perfect ? "#fff3b0" : col, 4, 0.2);
        game.vfx?.spawnSparks?.(hx, hy, 8, st.last.perfect ? "#fff3b0" : "#bae6fd");
        game.audio?.playWeaponSFX?.("bow", "hit", { x: hx, y: hy, weapon: bow });
        st.last.lastHitX = hx; st.last.lastHitY = hy;
      }
    }
    // 回箭：飞出后折返追回玩家，命中归巢后清理
    if (Array.isArray(game.bullets)) {
      for (let i = game.bullets.length - 1; i >= 0; i--) {
        const b = game.bullets[i];
        if (b && b.isBowArrow && b.bowType === "counter") {
          let t = b.bowTargetId != null ? (game.enemies || []).find(e => e.id === b.bowTargetId && e.hp > 0) : null;
          if (!t) {
            let best = null, bd = Infinity;
            for (const e of game.enemies || []) { if (!e || e.hp <= 0) continue; const d = Math.hypot(e.x - b.x, e.y - b.y); if (d < bd) { bd = d; best = e; } }
            t = best;
          }
          if (t) {
            const desired = Math.atan2(t.y - b.y, t.x - b.x);
            let cur = Math.atan2(b.vy, b.vx), diff = desired - cur;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const next = cur + diff * Math.min(1, Math.abs(dt) * 13);
            const spd = Math.hypot(b.vx, b.vy) || BOW_COUNTER_SPEED;
            b.vx = Math.cos(next) * spd; b.vy = Math.sin(next) * spd; b.angle = next;
          }
          continue;
        }
        if (!b || !b.isBowArrow || b.bowType !== "return") continue;
        b.bowOutTimer = (b.bowOutTimer || 0) + Math.max(0, dt);
        if (!b.bowReturning && b.bowOutTimer >= (b.bowOutMax || BOW_RETURN_OUT_TIME)) {
          b.bowReturning = true;
          b.hitSet?.clear();
          game.vfx?.addRing?.(b.x, b.y, 46, "#c084fc", 4, 0.2);
        }
        if (b.bowReturning) {
          if (st.last?.arrow === b) st.last.returning = true;
          const dx = p.x - b.x, dy = p.y - b.y, dist = Math.hypot(dx, dy) || 1;
          if (dist <= BOW_RETURN_CATCH_RADIUS) {
            game.bullets.splice(i, 1);
            const rec = {
              ok: true, type: "bow_return", time: game.time, caught: true, arrowAttackId: b.bowAttackId ?? null,
              hits: b.bowHits || 0, x: +b.x.toFixed(1), y: +b.y.toFixed(1), distance: +dist.toFixed(1),
            };
            st.returnCatches++;
            st.returnLog.push(rec); if (st.returnLog.length > 20) st.returnLog.shift();
            game.lastBowReturn = rec;
            game.vfx?.addRing?.(p.x, p.y, 54, "#c084fc", 4, 0.22);
            game.vfx?.addText?.(p.x, p.y - 44, "回箭 · 归巢!", "#c084fc", 16, -34, 0.65);
            game.audio?.playPickup?.(true);
            st.kickCd = Math.max(0, (st.kickCd || 0) - 0.2);
            game.events?.emit?.("bow:return", { player: p, weapon: bow, returned: rec });
            continue;
          }
          const spd = Math.max(560, b.bowSpeed || Math.hypot(b.vx, b.vy) || 600);
          const steer = Math.min(1, Math.max(0, dt) * 10);
          b.vx += (dx / dist * spd - b.vx) * steer;
          b.vy += (dy / dist * spd - b.vy) * steer;
          if (dist < 110) { b.vx = dx / dist * spd; b.vy = dy / dist * spd; }
          b.angle = Math.atan2(b.vy, b.vx);
        }
      }
    }
    if (game.mode !== "playing") { st.drawing = false; st.drawTime = 0; return; }
    if (!st.drawing) return;
    if (game.lmbDown) {
      const before = st.drawTime, guard = p.moveMods?.bowGuard || 0;
      const firstDrawSpd = p.sheathe?.bowFirstDraw ? 2.0 : 1.0;
      // 攻速与初拔迅矢只让拉弓变快，拉满后的完美窗口照常走，不会跟着缩短
      st.drawTime = before < BOW_DRAW_TIME
        ? Math.min(BOW_DRAW_TIME, before + Math.max(0, dt) * (p.moveMods?.bowDraw || 1) * (globalThis.window?.__STARBLADE_MASTERY__?.hasVariant("bow", "frost_nock") ? 1.14 : 1) * p.atkSpeedMult * Math.max(firstDrawSpd, drawSpeed(p)) * moonDrag(game))
        : Math.min(BOW_MAX_DRAW_HOLD, before + Math.max(0, dt));
      if (guard && before < BOW_DRAW_TIME && st.drawTime >= BOW_DRAW_TIME) p.invuln = Math.max(p.invuln || 0, guard); // 蓄满那一刻短暂无敌
    } else {
      // 鼠标松开事件丢失时兜底发射（保持当前蓄力）
      fireBowShot(game);
    }
  },
};
