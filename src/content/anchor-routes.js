// V0115 霜鲸锚精通：重锤 / 渔网 / 摆荡三条路线，各改一种操作，各附五步教学与最快用时。
export const ANCHOR_ROUTE_SAVE_KEY = "starblade_anchor_routes_v1";

export const ANCHOR_ROUTES = Object.freeze([
  {
    id: "hammer", name: "重锤", tag: "改『砸』", color: "#e0f2fe",
    desc: "第 3 段「砸」改为 360° 回旋重锤：砸地震晕一圈敌人，链条越长震晕越久，身后敌人也躲不开。",
  },
  {
    id: "net", name: "渔网", tag: "改『钩拽』", color: "#7dd3fc",
    desc: "右键短按从单钩改为撒霜网：同时钩住扇形内最多 3 名敌人，拉成一排并附加冰缓。",
  },
  {
    id: "swing", name: "摆荡", tag: "改『钩柱』", color: "#bae6fd",
    desc: "钩住柱子不再直线拉近，而是以柱子为圆心摆荡弧线越过障碍；摆荡期间无敌并撞伤沿途敌人。",
  },
]);
export const ANCHOR_ROUTE_BY_ID = Object.freeze(Object.fromEntries(ANCHOR_ROUTES.map(r => [r.id, r])));
export const DEFAULT_ANCHOR_ROUTE = "hammer";

function sanitize(raw) {
  const out = { activeRoute: DEFAULT_ANCHOR_ROUTE, bestMs: {}, clears: {}, updatedAt: 0 };
  if (!raw || typeof raw !== "object") return out;
  if (ANCHOR_ROUTE_BY_ID[raw.activeRoute]) out.activeRoute = raw.activeRoute;
  if (raw.bestMs && typeof raw.bestMs === "object") {
    for (const r of ANCHOR_ROUTES) {
      const v = Number(raw.bestMs[r.id]);
      if (Number.isFinite(v) && v > 0) out.bestMs[r.id] = Math.round(v);
    }
  }
  if (raw.clears && typeof raw.clears === "object") {
    for (const r of ANCHOR_ROUTES) {
      const v = Number(raw.clears[r.id]);
      if (Number.isFinite(v) && v > 0) out.clears[r.id] = Math.floor(v);
    }
  }
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}

export function recordAnchorRouteTime(data, routeId, timeMs) {
  const next = data && typeof data === "object" ? data : {};
  next.bestMs ||= {};
  next.clears ||= {};
  const ms = Math.max(1, Math.round(Number(timeMs) || 1));
  const prev = Number.isFinite(next.bestMs[routeId]) ? next.bestMs[routeId] : null;
  const isNewRecord = prev == null || ms < prev;
  if (isNewRecord) next.bestMs[routeId] = ms;
  next.clears[routeId] = (next.clears[routeId] || 0) + 1;
  next.updatedAt = Date.now();
  return { routeId, timeMs: ms, bestMs: next.bestMs[routeId], prevBestMs: prev, isNewRecord, clears: next.clears[routeId] };
}

export class AnchorRouteStore {
  constructor() {
    this.listeners = new Set();
    this.data = this._load();
    if (typeof window !== "undefined") window.__STARBLADE_ANCHOR_ROUTES__ = this;
  }
  _load() {
    try { return sanitize(JSON.parse(localStorage.getItem(ANCHOR_ROUTE_SAVE_KEY) || "null")); }
    catch { return sanitize(null); }
  }
  save() {
    try { localStorage.setItem(ANCHOR_ROUTE_SAVE_KEY, JSON.stringify(this.data)); } catch {}
    for (const fn of this.listeners) fn(this.data);
  }
  getActiveId() { return this.data.activeRoute || DEFAULT_ANCHOR_ROUTE; }
  getActive() { return ANCHOR_ROUTE_BY_ID[this.getActiveId()] || ANCHOR_ROUTE_BY_ID[DEFAULT_ANCHOR_ROUTE]; }
  setActive(routeId) {
    if (!ANCHOR_ROUTE_BY_ID[routeId] || this.data.activeRoute === routeId) return this.data.activeRoute;
    this.data.activeRoute = routeId;
    this.save();
    return routeId;
  }
  getBest(routeId) {
    const v = this.data.bestMs?.[routeId];
    return Number.isFinite(v) ? v : null;
  }
  record(routeId, timeMs) {
    if (!ANCHOR_ROUTE_BY_ID[routeId]) return null;
    const res = recordAnchorRouteTime(this.data, routeId, timeMs);
    this.save();
    return res;
  }
}
export const anchorRouteStore = new AnchorRouteStore();

// ---------- 三条路线各五步教学 ----------
const okSlash = (step, heavy = false) => (c, type, d) => {
  if (type !== "slash" || d.weapon?.id !== "anchor" || d.attack?.swapChain) return;
  if (d.attack.step !== step || !!d.attack.isHeavy !== heavy) return;
  c.state.ok = true;
};
const setupSlash = (step, heavy = false) => c => {
  const p = c.player;
  c.dojo._clearArena();
  p.slashCd = 0; p.vx = p.vy = 0;
  if (step === 0) { p.comboStep = 0; p.comboReset = 0; }
  else { p.comboStep = step; p.comboReset = 0.68; }
  c.state.ok = false;
};
const slashCheck = c => !!c.state.ok;

// 连续绕柱会把下一根柱子推到场外。每道练习都从同一块空地开始。
function prepareSwingExercise({ game: g, player: p, dojo }) {
  dojo._clearArena();
  if (p.anchorState) p.anchorState.swing = null;
  p.anchorSwingActive = false;
  p.dashTimer = 0;
  p.vx = p.vy = 0;
  p.x = p.safeX = g.camX = g.arenaW * 0.42;
  p.y = p.safeY = g.camY = g.arenaH * 0.52;
  g.pillars = [];
}

const hammerSteps = [
  {
    id: "hammer-1", title: "重锤 · 抡", hint: "按左键抡出霜鲸锚第 1 段，起手连段。", goal: () => "第 1 段「抡」",
    setup: setupSlash(0, false), onEvent: okSlash(0, false), check: slashCheck,
  },
  {
    id: "hammer-2", title: "重锤 · 甩", hint: "趁连段未断再按左键甩出第 2 段，把链条放长。", goal: () => "第 2 段「甩」",
    setup: setupSlash(1, false), onEvent: okSlash(1, false), check: slashCheck,
  },
  {
    id: "hammer-3", title: "重锤 · 回旋砸", hint: "按左键打出第 3 段「砸」：重锤路线会把砸击扩成 360° 回旋震地。", goal: () => "回旋重锤 360°",
    setup: setupSlash(2, true),
    onEvent(c, type, d) {
      if (type === "slash" && d.weapon?.id === "anchor" && d.attack?.isHeavy && (d.attack.arcMult || 1) >= 3) c.state.ok = true;
    },
    check: slashCheck,
  },
  {
    id: "hammer-4", title: "重锤 · 震晕身后敌", hint: "本轮直接来到第 3 段：按左键重锤砸地，把身后 3 个木桩一起震晕。", goal: () => "重锤震晕 ≥1 个敌人",
    setup(c) {
      setupSlash(2, true)(c);
      c.dojo._spawnTargets(3, { anchor: true, dist: -112, spread: 0.55 });
    },
    onEvent(c, type, d) {
      if (type === "slash" && d.weapon?.id === "anchor" && d.attack?.isHeavy && (c.game.lastAnchorRouteOp?.stunned || 0) >= 1) c.state.ok = true;
    },
    check: slashCheck,
  },
  {
    id: "hammer-5", title: "重锤 · 长链震地", hint: "链条已放到 2.8 长：按左键打出长链回旋重锤，震晕身后敌人。", goal: () => "链长≥2.4 的回旋重锤",
    setup(c) {
      setupSlash(2, true)(c);
      const st = c.player.anchorState || (c.player.anchorState = { hookCd: 0, counterCd: 0, hookLog: [], counterLog: [], plantLog: [], plantCd: 0, rmbHold: 0, rmbHoldConsumed: false });
      st.stretch = 0.8; st.chainLen = 1;
      c.dojo._spawnTargets(2, { anchor: true, dist: -112, spread: 0.5 });
    },
    onEvent(c, type, d) {
      if (type === "slash" && d.weapon?.id === "anchor" && d.attack?.isHeavy && (d.attack.anchorChainLen || 0) >= 2.4 && (c.game.lastAnchorRouteOp?.stunned || 0) >= 1) c.state.ok = true;
    },
    check: slashCheck,
  },
];

const netSteps = [
  {
    id: "net-1", title: "渔网 · 抡", hint: "按左键抡出第 1 段，先熟悉锚链起手。", goal: () => "第 1 段「抡」",
    setup: setupSlash(0, false), onEvent: okSlash(0, false), check: slashCheck,
  },
  {
    id: "net-2", title: "渔网 · 撒网", hint: "右键短按撒出霜网，把前方 2 个木桩一起钩住。", goal: () => "霜网钩住敌人",
    setup(c) {
      c.dojo._clearArena(); c.player.vx = c.player.vy = 0;
      c.player.anchorState ||= {};
      c.player.anchorState.hookCd = 0; c.player.anchorState.plantCd = 0;
      c.dojo._spawnTargets(2, { anchor: true, dist: 140, spread: 0.34 });
      c.state.baseHook = c.game.lastAnchorHook; c.state.ok = false;
    },
    check(c) {
      const last = c.game.lastAnchorHook;
      return !!(last !== c.state.baseHook && last?.ok && last.type === "enemy" && last.route === "net" && (last.hooked || 0) >= 2);
    },
  },
  {
    id: "net-3", title: "渔网 · 一网三条", hint: "前方 3 个木桩：右键短按撒网一次钩住全部 3 条。", goal: () => "一网钩住 3 个敌人",
    setup(c) {
      c.dojo._clearArena(); c.player.vx = c.player.vy = 0;
      c.player.anchorState ||= {};
      c.player.anchorState.hookCd = 0; c.player.anchorState.plantCd = 0;
      c.dojo._spawnTargets(3, { anchor: true, dist: 150, spread: 0.24 });
      c.state.baseHook = c.game.lastAnchorHook;
      c.state.ok = false;
    },
    check(c) {
      const last = c.game.lastAnchorHook;
      return !!(last !== c.state.baseHook && last?.ok && last.type === "enemy" && last.route === "net" && (last.hooked || 0) >= 3);
    },
  },
  {
    id: "net-4", title: "渔网 · 霜网冰缓", hint: "右键短按撒网；渔网拉回的敌人会同时被霜网冰缓。", goal: () => "被网住的敌人全部冰缓",
    setup(c) {
      c.dojo._clearArena(); c.player.vx = c.player.vy = 0;
      c.player.anchorState ||= {};
      c.player.anchorState.hookCd = 0; c.player.anchorState.plantCd = 0;
      c.dojo._spawnTargets(2, { anchor: true, dist: 145, spread: 0.32 });
      c.state.baseHook = c.game.lastAnchorHook;
      c.state.ok = false;
    },
    check(c) {
      const last = c.game.lastAnchorHook;
      const targets = c.dojo.targets || [];
      return !!(last !== c.state.baseHook && last?.ok && last.route === "net" && (last.hooked || 0) >= 2 && targets.length && targets.every(e => (e.chillTimer || 0) > 0));
    },
  },
  {
    id: "net-5", title: "渔网 · 收网重砸", hint: "右键短按撒网把木桩拉到面前，再按左键打出第 3 段重砸。", goal: () => "撒网后接重锤「砸」",
    setup(c) {
      c.dojo._clearArena(); c.player.vx = c.player.vy = 0;
      c.player.anchorState ||= {};
      c.player.anchorState.hookCd = 0; c.player.anchorState.plantCd = 0;
      c.player.comboStep = 2; c.player.comboReset = 0.68; c.player.slashCd = 0;
      c.dojo._spawnTargets(2, { anchor: true, dist: 150, spread: 0.34 });
      c.state.baseHook = c.game.lastAnchorHook;
      c.state.hooked = false; c.state.ok = false;
    },
    update(c) {
      const last = c.game.lastAnchorHook;
      if (last !== c.state.baseHook && last?.ok && last.route === "net" && (last.hooked || 0) >= 2) {
        c.state.hooked = true;
        c.player.comboStep = 2; c.player.comboReset = 0.68; c.player.slashCd = 0;
      }
    },
    onEvent(c, type, d) {
      if (type !== "slash" || d.weapon?.id !== "anchor" || !d.attack?.isHeavy) return;
      if (c.state.hooked) c.state.ok = true;
    },
    check: slashCheck,
  },
];

const swingSteps = [
  {
    id: "swing-1", title: "摆荡 · 短钩敌人", hint: "先右键短按钩住前方木桩，温习钩拽。", goal: () => "钩住 1 个敌人",
    setup(c) {
      prepareSwingExercise(c);
      c.player.anchorState ||= {};
      c.player.anchorState.hookCd = 0; c.player.anchorState.plantCd = 0;
      c.dojo._spawnTargets(1, { anchor: true, dist: 150, spread: 0 });
      c.state.baseHook = c.game.lastAnchorHook;
      c.state.ok = false;
    },
    check(c) {
      const last = c.game.lastAnchorHook;
      return !!(last !== c.state.baseHook && last?.ok && last.type === "enemy");
    },
  },
  {
    id: "swing-2", title: "摆荡 · 钩柱起摆", hint: "右键短按钩住前方柱子：摆荡路线会绕柱甩出一条弧线。", goal: () => "钩柱触发摆荡",
    setup(c) {
      prepareSwingExercise(c);
      const p = c.player;
      p.anchorState ||= {};
      p.anchorState.hookCd = 0; p.anchorState.plantCd = 0;
      c.game.pillars = [{ x: p.x + 230, y: p.y, r: 30, hitFlash: 0 }];
      c.state.baseHook = c.game.lastAnchorHook;
      c.state.ok = false;
    },
    check(c) {
      const last = c.game.lastAnchorHook;
      return !!(last !== c.state.baseHook && last?.ok && last.type === "pillar" && last.route === "swing" && last.swing);
    },
  },
  {
    id: "swing-3", title: "摆荡 · 荡过敌群", hint: "柱子旁站着一个木桩：钩住柱子绕弧摆荡，撞飞弧线上的敌人。", goal: () => "摆荡撞到敌人",
    setup(c) {
      prepareSwingExercise(c);
      const p = c.player; p.anchorState ||= {};
      p.anchorState.hookCd = 0; p.anchorState.plantCd = 0;
      const px = p.x + 230, py = p.y, r = 30, orbitR = 200;
      c.game.pillars = [{ x: px, y: py, r, hitFlash: 0 }];
      c.dojo._spawnTargets(1, { anchor: false });
      const e = c.dojo.targets[0];
      const a = Math.PI + 0.95;
      e.x = px + Math.cos(a) * orbitR; e.y = py + Math.sin(a) * orbitR;
      c.dojo._targetAnchor = { anchor: false };
      c.state.baseSwing = c.game.lastAnchorSwing;
      c.state.ok = false;
    },
    check(c) {
      const sw = c.game.lastAnchorSwing;
      return !!(sw !== c.state.baseSwing && sw && !sw.blocked && sw.route === "swing" && sw.hits >= 1);
    },
  },
  {
    id: "swing-4", title: "摆荡 · 弧线落点", hint: "再钩一次柱子：松开后角色应沿弧线落到柱子另一侧，而不是直线贴柱。", goal: () => "完成弧线摆荡落点",
    setup(c) {
      prepareSwingExercise(c);
      const p = c.player; p.anchorState ||= {};
      p.anchorState.hookCd = 0; p.anchorState.plantCd = 0;
      c.game.pillars = [{ x: p.x + 230, y: p.y, r: 30, hitFlash: 0 }];
      c.state.startX = p.x; c.state.startY = p.y;
      c.state.baseSwing = c.game.lastAnchorSwing;
      c.state.ok = false;
    },
    check(c) {
      const sw = c.game.lastAnchorSwing;
      return !!(sw !== c.state.baseSwing && sw && !sw.blocked && sw.route === "swing" && (sw.displacement || 0) > 120);
    },
  },
  {
    id: "swing-5", title: "摆荡 · 落地重砸", hint: "先钩柱摆荡，落地后按左键打出第 3 段重砸收尾。", goal: () => "摆荡落地后接重砸",
    setup(c) {
      prepareSwingExercise(c);
      const p = c.player; p.anchorState ||= {};
      p.anchorState.hookCd = 0; p.anchorState.plantCd = 0;
      c.game.pillars = [{ x: p.x + 230, y: p.y, r: 30, hitFlash: 0 }];
      c.state.baseSwing = c.game.lastAnchorSwing;
      c.state.swung = false; c.state.ok = false;
    },
    update(c) {
      const sw = c.game.lastAnchorSwing;
      if (sw !== c.state.baseSwing && sw && !sw.blocked && sw.route === "swing") {
        c.state.swung = true;
      }
      if (c.state.swung) {
        c.player.comboStep = 2; c.player.comboReset = Math.max(c.player.comboReset || 0, 0.68); c.player.slashCd = 0;
      }
    },
    onEvent(c, type, d) {
      if (type === "slash" && d.weapon?.id === "anchor" && d.attack?.isHeavy && c.state.swung) c.state.ok = true;
    },
    check: slashCheck,
  },
];

export const ANCHOR_ROUTE_STEPS = Object.freeze({
  hammer: hammerSteps,
  net: netSteps,
  swing: swingSteps,
});
