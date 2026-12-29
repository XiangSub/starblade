// V0031 突击虫编队：三只以上排成楔形轮流突刺，同一时刻最多两只进入前摇。
// 纯几何/排队函数 + 每局 WeakMap 状态；由 content/rusher.js 在 updateEnemyAI 中调用，
// 少于三只时走原单兵逻辑；三只及以上时按楔形槽位站位并轮转排队突刺。

export const RUSHER_FORMATION_CONFIG = Object.freeze({
  minCount: 3,
  maxWindups: 2,
  leadDistance: 215,
  rowDepth: 58,
  spread: 68,
  windupSec: 0.44,
  lungeSec: 0.34,
  recoverSec: 0.85,
  lungeSpeed: 640,
  attackRange: 520,
  maxSlotOffset: 95,
  settleRadius: 16,
  steerGain: 7,
  roles: Object.freeze({ apex: "楔尖", wing: "侧翼" }),
  labels: Object.freeze({ title: "突击虫编队", wedge: "楔形", rotate: "轮流突刺", windupCap: "同时前摇最多两只" }),
});

export function getRusherGroup(game) {
  const list = game?.enemies;
  if (!Array.isArray(list)) return [];
  return list.filter(e => e && e.hp > 0 && e.type === "rusher");
}
export function countRusherWindups(group) {
  let n = 0;
  for (const e of group || []) if (e && e.hp > 0 && e.state === "windup") n++;
  return n;
}
export function computeRusherFormationSlots({ playerX = 0, playerY = 0, group = [], aimAngle = 0, axisX = null, axisY = null, config = RUSHER_FORMATION_CONFIG } = {}) {
  const list = Array.isArray(group) ? group.filter(e => e && e.hp > 0) : [];
  if (!list.length) return [];
  const px = Number(playerX) || 0, py = Number(playerY) || 0;
  let ux, uy;
  const ax = Number(axisX), ay = Number(axisY);
  if (axisX != null && axisY != null && Number.isFinite(ax) && Number.isFinite(ay) && Math.hypot(ax, ay) > 1e-6) {
    // 显式楔形朝向（编队锁定轴，防止突刺穿身后槽位乱转）；u 为队形中心指向玩家方向
    const al = Math.hypot(ax, ay); ux = ax / al; uy = ay / al;
  } else {
    let cx = 0, cy = 0;
    for (const e of list) { cx += Number(e.x) || 0; cy += Number(e.y) || 0; }
    cx /= list.length; cy /= list.length;
    const dx = px - cx, dy = py - cy;
    const len = Math.hypot(dx, dy);
    if (len > 1e-6) { ux = dx / len; uy = dy / len; }
    else {
      const a = Number.isFinite(Number(aimAngle)) ? Number(aimAngle) : 0;
      ux = Math.cos(a); uy = Math.sin(a);
      if (Math.hypot(ux, uy) < 1e-6) { ux = 1; uy = 0; }
    }
  }
  const rightX = -uy, rightY = ux;
  const slots = [];
  for (let i = 0; i < list.length; i++) {
    const row = i === 0 ? 0 : Math.ceil(i / 2);
    const side = i === 0 ? 0 : (i % 2 === 1 ? 1 : -1);
    const depth = config.leadDistance + row * config.rowDepth;
    const lateral = side * row * config.spread;
    const x = px - ux * depth + rightX * lateral;
    const y = py - uy * depth + rightY * lateral;
    slots.push({
      slot: i, row, side, lateral, role: i === 0 ? "apex" : (side > 0 ? "right-wing" : "left-wing"),
      x: +x.toFixed(3), y: +y.toFixed(3),
      distanceFromPlayer: +Math.hypot(x - px, y - py).toFixed(2),
      towardPlayerX: +ux.toFixed(5), towardPlayerY: +uy.toFixed(5),
    });
  }
  return slots;
}
export function planFormationAttacks({
  group = [], slots = [], turnIndex = 0, playerX = 0, playerY = 0,
  maxWindups = RUSHER_FORMATION_CONFIG.maxWindups,
  attackRange = RUSHER_FORMATION_CONFIG.attackRange,
  maxSlotOffset = RUSHER_FORMATION_CONFIG.maxSlotOffset,
  lastAttacker = null,
} = {}) {
  const list = Array.isArray(group) ? group : [];
  const n = list.length;
  const currentWindups = countRusherWindups(list);
  const available = Math.max(0, maxWindups - currentWindups);
  const chosenIndices = [];
  const chosen = [];
  let ti = n > 0 ? ((Number(turnIndex) || 0) % n + n) % n : 0;
  if (n > 0 && available > 0) {
    const tried = new Set();
    while (chosen.length < available && tried.size < n) {
      const idx = ti;
      ti = (ti + 1) % n;
      if (tried.has(idx)) break;
      tried.add(idx);
      const e = list[idx];
      if (!e || e.hp <= 0 || e.state !== "idle" || (Number(e.stateTimer) || 0) > 0) continue;
      // 轮流突刺：避免同一只连续两次出手（除非队里只剩它一只）
      if (lastAttacker && n > 1 && (e === lastAttacker || (lastAttacker.id != null && e.id === lastAttacker.id))) continue;
      const slot = slots[idx];
      const px = Number(playerX) || 0, py = Number(playerY) || 0;
      const playerDist = Math.hypot((Number(e.x) || 0) - px, (Number(e.y) || 0) - py);
      const slotDist = slot ? Math.hypot((Number(e.x) || 0) - slot.x, (Number(e.y) || 0) - slot.y) : Infinity;
      if (playerDist > attackRange || slotDist > maxSlotOffset) continue;
      chosenIndices.push(idx);
      chosen.push(e);
    }
  }
  return {
    chosenIndices, chosen, currentWindups, available,
    nextTurnIndex: n > 0 ? ti : 0, maxWindups,
    active: n >= RUSHER_FORMATION_CONFIG.minCount,
  };
}
export function isWedgeLayout(slots = []) {
  if (!Array.isArray(slots) || slots.length < 3) return false;
  const apex = slots[0];
  const wings = slots.slice(1, 3);
  if (!apex || wings.length < 2) return false;
  const apexCloser = wings.every(w => apex.distanceFromPlayer < w.distanceFromPlayer - 1);
  const opposite = wings[0].side === -wings[1].side && wings[0].side !== 0;
  const symmetric = Math.abs(Math.abs(wings[0].lateral) - Math.abs(wings[1].lateral)) < 0.01;
  const rowEqual = wings[0].row === wings[1].row && wings[0].row === 1;
  return apexCloser && opposite && symmetric && rowEqual;
}

const formationStates = new WeakMap();
function createState() {
  return {
    members: [], slotsW: new WeakMap(), turnIndex: 0, selected: new Set(), planKey: "", axis: null, lastAttacker: null,
    stats: {
      attackStarts: 0, maxSimultaneousWindups: 0, wedgeTicks: 0,
      attackLog: [], windupLog: [],
    },
  };
}
export function getFormationState(game) {
  let st = formationStates.get(game);
  if (!st) { st = createState(); formationStates.set(game, st); }
  return st;
}
export function resetFormationState(game) {
  formationStates.set(game, createState());
}
function syncGroup(st, group) {
  const same = st.members.length === group.length && st.members.every((m, i) => m === group[i] && m.hp > 0);
  if (same) return false;
  st.members = group.slice();
  st.slotsW = new WeakMap();
  group.forEach((e, i) => st.slotsW.set(e, i));
  st.turnIndex = group.length ? ((st.turnIndex || 0) % group.length) : 0;
  st.selected = new Set();
  st.planKey = "";
  st.axis = null;
  st.lastAttacker = null;
  return true;
}
function ensureAxis(st, group, p) {
  if (st.axis) return st.axis;
  let cx = 0, cy = 0;
  for (const e of group) { cx += Number(e.x) || 0; cy += Number(e.y) || 0; }
  cx /= Math.max(1, group.length); cy /= Math.max(1, group.length);
  let dx = (Number(p?.x) || 0) - cx, dy = (Number(p?.y) || 0) - cy;
  const len = Math.hypot(dx, dy);
  if (len > 1e-6) st.axis = { x: dx / len, y: dy / len };
  else {
    const a = Number.isFinite(Number(p?.aimAngle)) ? Number(p.aimAngle) : 0;
    st.axis = { x: Math.cos(a), y: Math.sin(a) };
  }
  return st.axis;
}
function slotsForState(game, st, group, p, config = RUSHER_FORMATION_CONFIG) {
  const axis = ensureAxis(st, group, p);
  return computeRusherFormationSlots({
    playerX: p?.x ?? 0, playerY: p?.y ?? 0, group, aimAngle: p?.aimAngle ?? 0,
    axisX: axis?.x, axisY: axis?.y, config,
  });
}
function ensurePlan(game, group, st, slots, p) {
  const t = Number(game?.time) || 0;
  const ticks = Number(game?.clock?.ticks) || 0;
  const key = `${t.toFixed(6)}|${ticks}|${group.length}`;
  if (st.planKey === key) return;
  st.planKey = key;
  const plan = planFormationAttacks({
    group, slots, turnIndex: st.turnIndex, playerX: p?.x ?? 0, playerY: p?.y ?? 0,
    maxWindups: RUSHER_FORMATION_CONFIG.maxWindups,
    attackRange: RUSHER_FORMATION_CONFIG.attackRange,
    maxSlotOffset: RUSHER_FORMATION_CONFIG.maxSlotOffset,
    lastAttacker: st.lastAttacker,
  });
  st.turnIndex = plan.nextTurnIndex;
  st.selected = new Set(plan.chosen);
  if (plan.currentWindups > st.stats.maxSimultaneousWindups) st.stats.maxSimultaneousWindups = plan.currentWindups;
}
export function updateRusherFormation(e, dt, g, ctx = {}) {
  if (!e || e.type !== "rusher" || !g || !g.player) return false;
  const cfg = RUSHER_FORMATION_CONFIG;
  const p = g.player;
  const st = getFormationState(g);
  const tick = Number(g?.clock?.ticks) || 0;
  const frameKey = `${Number(g.time) || 0}|${tick}|${g.enemies?.length || 0}|${Math.round(p.x)}|${Math.round(p.y)}`;
  let group, slots;
  if (st._frameKey === frameKey && st._cachedGroup && st._cachedSlots) {
    group = st._cachedGroup;
    slots = st._cachedSlots;
  } else {
    group = getRusherGroup(g);
    st._frameKey = frameKey;
    st._cachedGroup = group;
    if (group.length >= cfg.minCount) {
      syncGroup(st, group);
      slots = slotsForState(g, st, group, p, cfg);
      st._cachedSlots = slots;
      ensurePlan(g, group, st, slots, p);
    } else {
      st._cachedSlots = null;
      return false;
    }
  }
  if (group.length < cfg.minCount) return false;
  const slotIndex = st.slotsW.get(e);
  if (slotIndex === undefined) return false;
  const slot = slots[slotIndex] || slots[0];
  const step = Math.max(0, Number(dt) || 0);
  const chill = Number(ctx?.chillMult) || 1;
  const toPlayer = Number.isFinite(Number(ctx?.toPlayer)) ? Number(ctx.toPlayer) : Math.atan2(p.y - e.y, p.x - e.x);

  if (e.state === "idle") {
    e.angle = toPlayer;
    // 向自己的楔形槽位靠拢（抵达后减速站位，保持楔形）
    const dx = slot.x - e.x, dy = slot.y - e.y;
    const d = Math.hypot(dx, dy) || 0;
    const rawSpeed = Number(e.speed);
    const spd = (Number.isFinite(rawSpeed) ? rawSpeed : 158) * chill;
    let tvx = 0, tvy = 0;
    if (d > cfg.settleRadius) {
      const arrive = Math.min(1, (d - cfg.settleRadius) / 46 + 0.25);
      tvx = (dx / d) * spd * Math.max(0.35, arrive);
      tvy = (dy / d) * spd * Math.max(0.35, arrive);
    }
    const k = Math.min(1, step * cfg.steerGain);
    e.vx += (tvx - e.vx) * k;
    e.vy += (tvy - e.vy) * k;
    // 轮转排队：只有被计划选中的突击虫才进入前摇，且全局同时前摇不超过两只
    const canStart = st.selected.has(e) && (Number(e.stateTimer) || 0) <= 0 &&
      countRusherWindups(group) < cfg.maxWindups &&
      Math.hypot(p.x - e.x, p.y - e.y) <= cfg.attackRange + 24 &&
      d <= cfg.maxSlotOffset + 18;
    if (canStart) {
      st.selected.delete(e);
      st.lastAttacker = e;
      e.state = "windup";
      e.stateTimer = cfg.windupSec;
      e.windupAngle = toPlayer;
      e.angle = toPlayer;
      e.vx *= 0.2; e.vy *= 0.2;
      const wCount = countRusherWindups(group);
      st.stats.attackStarts++;
      if (wCount > st.stats.maxSimultaneousWindups) st.stats.maxSimultaneousWindups = wCount;
      const entry = {
        enemyId: e.id ?? null, slot: slotIndex, tick, time: +(Number(g.time) || 0).toFixed(4),
        simultaneousWindups: wCount, slotX: slot.x, slotY: slot.y, role: slot.role,
      };
      st.stats.attackLog.push(entry);
      if (st.stats.attackLog.length > 60) st.stats.attackLog.shift();
      try { g.events?.emit?.("rusherFormationAttack", entry); } catch {}
    }
  } else if (e.state === "windup") {
    e.vx *= Math.exp(-10 * step);
    e.vy *= Math.exp(-10 * step);
    e.angle = e.windupAngle;
    if ((Number(e.stateTimer) || 0) <= 0) {
      e.state = "lunge";
      e.stateTimer = cfg.lungeSec;
      e.vx = Math.cos(e.windupAngle) * cfg.lungeSpeed * chill;
      e.vy = Math.sin(e.windupAngle) * cfg.lungeSpeed * chill;
      try { g.vfx?.spawnSparks?.(e.x, e.y, 10, "#ff3b6b", e.windupAngle + Math.PI, 0.9, 90, 220); } catch {}
    }
  } else if (e.state === "lunge") {
    e.angle = e.windupAngle;
    if ((Number(e.stateTimer) || 0) <= 0) {
      e.state = "idle";
      e.stateTimer = cfg.recoverSec;
    }
  } else {
    return false;
  }
  const nowWindups = countRusherWindups(group);
  if (nowWindups > st.stats.maxSimultaneousWindups) st.stats.maxSimultaneousWindups = nowWindups;
  if (e.state === "idle") st.stats.wedgeTicks++;
  return true;
}

export class RusherFormationSystem {
  constructor(game, hub = null) {
    this.game = game;
    this.hub = hub || (typeof window !== "undefined" ? window.__STARBLADE_HUB__ : null);
    this.config = RUSHER_FORMATION_CONFIG;
    this._off = [];
    if (game?.events?.on) {
      this._off.push(game.events.on("start", () => resetFormationState(this.game)));
      this._off.push(game.events.on("title", () => resetFormationState(this.game)));
    }
    if (typeof window !== "undefined") window.__STARBLADE_RUSHER_FORMATION__ = this;
  }
  computeSlots(group = null, game = this.game) {
    const g = game;
    const p = g?.player;
    const grp = group || getRusherGroup(g);
    const st = getFormationState(g);
    if (!group && st.axis && st.members.length === grp.length && st.members.every((m, i) => m === grp[i])) return slotsForState(g, st, grp, p);
    return computeRusherFormationSlots({ playerX: p?.x ?? 0, playerY: p?.y ?? 0, group: grp, aimAngle: p?.aimAngle ?? 0 });
  }
  plan(group = null, game = this.game) {
    const g = game, p = g?.player, grp = group || getRusherGroup(g);
    const st = getFormationState(g);
    const slots = slotsForState(g, st, grp, p);
    return planFormationAttacks({ group: grp, slots, turnIndex: st.turnIndex, playerX: p?.x ?? 0, playerY: p?.y ?? 0 });
  }
  reset() { resetFormationState(this.game); return this.getDiagnostics(); }
  resetLog() {
    const g = this.game; const st = getFormationState(g);
    st.stats = { attackStarts: 0, maxSimultaneousWindups: 0, wedgeTicks: 0, attackLog: [], windupLog: [] };
    st.turnIndex = 0; st.selected = new Set(); st.planKey = ""; st.lastAttacker = null;
    return this.getDiagnostics();
  }
  getDiagnostics() {
    const g = this.game, p = g?.player;
    const group = getRusherGroup(g);
    const st = getFormationState(g);
    const slots = slotsForState(g, st, group, p);
    const currentWindups = countRusherWindups(group);
    const attacks = st.stats.attackLog.map(a => ({ ...a }));
    const uniqueAttackers = new Set(attacks.map(a => a.enemyId)).size;
    const active = group.length >= this.config.minCount;
    const assignments = group.map((e, i) => ({
      enemyId: e.id ?? null, slot: st.slotsW?.get(e) ?? i, role: slots[i]?.role || null,
      state: e.state, stateTimer: +(Number(e.stateTimer) || 0).toFixed(3),
      x: +(Number(e.x) || 0).toFixed(1), y: +(Number(e.y) || 0).toFixed(1),
      slotX: slots[i]?.x ?? null, slotY: slots[i]?.y ?? null,
      slotDistance: slots[i] ? +Math.hypot((Number(e.x) || 0) - slots[i].x, (Number(e.y) || 0) - slots[i].y).toFixed(1) : null,
    }));
    return {
      config: { ...this.config, roles: { ...this.config.roles }, labels: { ...this.config.labels } },
      active, groupSize: group.length, maxWindups: this.config.maxWindups,
      currentWindups, maxSimultaneousWindups: st.stats.maxSimultaneousWindups,
      attackStarts: st.stats.attackStarts, uniqueAttackers,
      rotation: attacks.slice(-12), attackLog: attacks,
      wedgeTicks: st.stats.wedgeTicks,
      wedgeValid: isWedgeLayout(slots),
      turnIndex: st.turnIndex, slots, assignments,
      selectedIds: [...st.selected].map(e => e?.id ?? null),
      note: "三只以上突击虫组成楔形编队：楔尖离玩家最近、两翼后撤对称展开；按回合轮流进入前摇突刺，同一时刻最多两只处于前摇。",
    };
  }
  destroy() {
    for (const off of this._off) { try { off?.(); } catch {} }
    this._off.length = 0;
  }
}
