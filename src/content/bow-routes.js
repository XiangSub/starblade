// V0120 冰弦弓精通：狙击 / 游射 / 陷阱三条路线，各改一种操作，各附五步教学与最快用时。
export const BOW_ROUTE_SAVE_KEY = "starblade_bow_routes_v1";
export const DEFAULT_BOW_ROUTE = null; // 未选择精通路线时保持 V0116 基础手感

export const BOW_ROUTES = Object.freeze([
  {
    id: "sniper", name: "狙击", tag: "改『完美箭』", color: "#fff3b0",
    desc: "拉满瞬间松手的完美箭升级为狙击箭：伤害提升到满弦的 3 倍、箭速 +25%、射程更远，贯穿整条直线。",
  },
  {
    id: "skirmish", name: "游射", tag: "改『松手放箭』", color: "#7ff2ff",
    desc: "每次松手放箭都会自动向瞄准反方向后撤滑步 8.4 米（短暂无敌），并立刻刷新一次冲刺。",
  },
  {
    id: "trapper", name: "陷阱", tag: "改『插箭』", color: "#a5f3ff",
    desc: "插在敌人与墙上的箭会布防成冰霜陷阱：0.25 秒后敌人靠近 7.2 米自动引爆，炸出更大冰环并留下 1.5 秒冰霜领域持续伤害；右键踢击仍可提前引爆全部插箭并布阵。",
  },
]);
export const BOW_ROUTE_BY_ID = Object.freeze(Object.fromEntries(BOW_ROUTES.map(r => [r.id, r])));
export const BOW_ROUTE_IDS = Object.freeze(BOW_ROUTES.map(r => r.id));

function sanitize(raw) {
  const out = { activeRoute: null, bestMs: {}, clears: {}, updatedAt: 0 };
  if (!raw || typeof raw !== "object") return out;
  if (BOW_ROUTE_BY_ID[raw.activeRoute]) out.activeRoute = raw.activeRoute;
  if (raw.bestMs && typeof raw.bestMs === "object") {
    for (const r of BOW_ROUTES) {
      const v = Number(raw.bestMs[r.id]);
      if (Number.isFinite(v) && v > 0) out.bestMs[r.id] = Math.round(v);
    }
  }
  if (raw.clears && typeof raw.clears === "object") {
    for (const r of BOW_ROUTES) {
      const v = Number(raw.clears[r.id]);
      if (Number.isFinite(v) && v > 0) out.clears[r.id] = Math.floor(v);
    }
  }
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}

export function recordBowRouteTime(data, routeId, timeMs) {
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

export class BowRouteStore {
  constructor() {
    this.listeners = new Set();
    this.data = this._load();
    if (typeof window !== "undefined") window.__STARBLADE_BOW_ROUTES__ = this;
  }
  _load() {
    try { return sanitize(JSON.parse(localStorage.getItem(BOW_ROUTE_SAVE_KEY) || "null")); }
    catch { return sanitize(null); }
  }
  save() {
    try { localStorage.setItem(BOW_ROUTE_SAVE_KEY, JSON.stringify(this.data)); } catch {}
    for (const fn of this.listeners) fn(this.data);
  }
  getActiveId() { return BOW_ROUTE_BY_ID[this.data.activeRoute] ? this.data.activeRoute : null; }
  getActive() { return this.getActiveId() ? BOW_ROUTE_BY_ID[this.data.activeRoute] : null; }
  setActive(routeId) {
    if (routeId == null || routeId === "base" || routeId === "") {
      if (this.data.activeRoute !== null) { this.data.activeRoute = null; this.save(); }
      return null;
    }
    if (!BOW_ROUTE_BY_ID[routeId]) return this.getActiveId();
    if (this.data.activeRoute === routeId) return routeId;
    this.data.activeRoute = routeId;
    this.save();
    return routeId;
  }
  getBest(routeId) {
    const v = this.data.bestMs?.[routeId];
    return Number.isFinite(v) ? v : null;
  }
  record(routeId, timeMs) {
    if (!BOW_ROUTE_BY_ID[routeId]) return null;
    const res = recordBowRouteTime(this.data, routeId, timeMs);
    this.save();
    return res;
  }
}
export const bowRouteStore = new BowRouteStore();

// ---------- 三条路线各五步教学 ----------
const resetCtx = c => {
  const p = c.player;
  c.dojo._clearArena();
  p.vx = p.vy = 0; p.aimAngle = 0; p.bowState = null;
  p.comboStep = 0; p.comboReset = 0; p.slashCd = 0;
  c.game.lastBowShot = null; c.game.lastBowKick = null; c.game.lastBowTrap = null; c.game.lastBowSlide = null;
  c.state.ok = false;
};
const spawnLine = (c, positions) => {
  const p = c.player, a = p.aimAngle;
  c.dojo._spawnTargets(positions.length, { anchor: false });
  positions.forEach((d, i) => {
    c.dojo.targets[i].x = p.x + Math.cos(a) * d;
    c.dojo.targets[i].y = p.y + Math.sin(a) * d;
  });
  c.dojo._targetAnchor = { anchor: false };
};

const sniperSteps = [
  {
    id: "sniper-1", title: "狙击 · 拉弓松弦",
    hint: "按住左键拉弓后松手，先射出一支冰弦箭。",
    goal: () => "射出一支冰弦箭",
    setup: resetCtx,
    onEvent(c, type, d) { if (type === "bow:shot" && d.weapon?.id === "bow" && d.shot) c.state.ok = true; },
    check: c => !!c.state.ok,
  },
  {
    id: "sniper-2", title: "狙击 · 完美三倍",
    hint: "在弓弦拉满的一瞬间松手：狙击路线会把完美箭伤害从 2 倍提升到 3 倍。",
    goal: () => "完美狙击箭 3 倍伤害",
    setup: resetCtx,
    onEvent(c, type, d) {
      if (type === "bow:shot" && d.weapon?.id === "bow" && d.shot?.perfect && d.shot?.sniper && (d.shot.damageMult || 0) >= 3) c.state.ok = true;
    },
    check: c => !!c.state.ok,
  },
  {
    id: "sniper-3", title: "狙击 · 一箭双穿",
    hint: "前方两个木桩排成一线：拉满瞬间松手射出狙击箭，一箭贯穿两敌。",
    goal: () => "狙击箭命中 ≥2 个木桩",
    setup(c) { resetCtx(c); spawnLine(c, [135, 255]); },
    check(c) { const sh = c.game.lastBowShot; return !!(sh?.sniper && sh.arrow?.hitSet && sh.arrow.hitSet.size >= 2); },
  },
  {
    id: "sniper-4", title: "狙击 · 三连贯穿",
    hint: "三个木桩排成一线：一箭完美狙击箭穿过全部 3 个木桩。",
    goal: () => "狙击箭命中 ≥3 个木桩",
    setup(c) { resetCtx(c); spawnLine(c, [120, 235, 350]); },
    check(c) { const sh = c.game.lastBowShot; return !!(sh?.sniper && sh.arrow?.hitSet && sh.arrow.hitSet.size >= 3); },
  },
  {
    id: "sniper-5", title: "狙击 · 极速满弦",
    hint: "再射一箭完美狙击箭：狙击箭速度比普通完美箭再快 25%。",
    goal: () => "完美狙击箭速度 ≥1500",
    setup: resetCtx,
    onEvent(c, type, d) {
      if (type === "bow:shot" && d.weapon?.id === "bow" && d.shot?.perfect && d.shot?.sniper && (d.shot.speed || 0) >= 1500) c.state.ok = true;
    },
    check: c => !!c.state.ok,
  },
];

const skirmishSteps = [
  {
    id: "skirmish-1", title: "游射 · 松手滑步",
    hint: "拉弓松手：游射路线会在放箭瞬间自动向后滑步。",
    goal: () => "游射松手放箭",
    setup: resetCtx,
    onEvent(c, type, d) { if (type === "bow:shot" && d.weapon?.id === "bow" && d.shot?.route === "skirmish") c.state.ok = true; },
    check: c => !!c.state.ok,
  },
  {
    id: "skirmish-2", title: "游射 · 后撤位移",
    hint: "松手放箭后不要按方向键：角色会自动向瞄准反方向滑步约 8.4 米。",
    goal: () => "滑步结束后撤 5.5 米以上",
    setup(c) { resetCtx(c); c.state.startX = c.player.x; c.state.startY = c.player.y; },
    onEvent(c, type, d) { if (type === "bow:shot" && d.weapon?.id === "bow" && d.shot?.route === "skirmish") c.state.fired = true; },
    check(c) {
      const p = c.player;
      return !!(c.state.fired && !p.bowState?.slide && Math.hypot(p.x - c.state.startX, p.y - c.state.startY) >= 55);
    },
  },
  {
    id: "skirmish-3", title: "游射 · 刷新冲刺",
    hint: "本轮冲刺次数已清零：左键松手放箭，游射路线会立刻把冲刺次数补满。",
    goal: () => "放箭后冲刺次数回满",
    setup(c) { resetCtx(c); c.player.dashes = 0; },
    onEvent(c, type, d) {
      if (type === "bow:shot" && d.weapon?.id === "bow" && d.shot?.route === "skirmish" && c.player.maxDashes > 0 && c.player.dashes >= c.player.maxDashes) c.state.ok = true;
    },
    check: c => !!c.state.ok,
  },
  {
    id: "skirmish-4", title: "游射 · 滑步连射",
    hint: "滑步结束后再拉弓松手一次：连续两次游射都自动后撤，再接再厉。",
    goal: () => "连续完成 2 次游射滑步",
    setup: resetCtx,
    onEvent(c, type, d) {
      if (type !== "bow:shot" || d.weapon?.id !== "bow" || d.shot?.route !== "skirmish") return;
      c.state.fired = (c.state.fired || 0) + 1;
      const st = c.player.bowState;
      if (c.state.fired >= 2 && (st?.slides || 0) >= 2) c.state.ok = true;
    },
    check: c => !!(c.state.ok || ((c.state.fired || 0) >= 2 && (c.player.bowState?.slides || 0) >= 2)),
  },
  {
    id: "skirmish-5", title: "游射 · 完美游射",
    hint: "拉满瞬间再松手：完美游射箭照样伤害翻倍并穿透。",
    goal: () => "完美游射箭",
    setup: resetCtx,
    onEvent(c, type, d) {
      if (type === "bow:shot" && d.weapon?.id === "bow" && d.shot?.route === "skirmish" && d.shot?.perfect) c.state.ok = true;
    },
    check: c => !!c.state.ok,
  },
];

const trapperSteps = [
  {
    id: "trapper-1", title: "陷阱 · 插箭布防",
    hint: "左键拉弓松手射中前方木桩：陷阱路线会把插在敌人身上的箭布防成冰霜陷阱。",
    goal: () => "箭插在敌人身上化为陷阱",
    setup(c) { resetCtx(c); c.dojo._spawnTargets(1, { anchor: true, dist: 135, spread: 0 }); },
    check(c) { const st = c.player.bowState; return !!(st?.embedded?.length && st.embedded.some(e => e.trap)); },
  },
  {
    id: "trapper-2", title: "陷阱 · 靠近自爆",
    hint: "稍等片刻：陷阱布防 0.25 秒后，靠近的敌人会自动引爆它。",
    goal: () => "冰霜陷阱自动引爆",
    setup(c) { resetCtx(c); c.dojo._spawnTargets(1, { anchor: true, dist: 135, spread: 0 }); },
    onEvent(c, type, d) { if (type === "bow:trap" && d.trap?.trigger === "auto") c.state.ok = true; },
    check: c => !!c.state.ok,
  },
  {
    id: "trapper-3", title: "陷阱 · 冰霜领域",
    hint: "引爆后的冰霜陷阱会留下 1.5 秒冰霜领域，持续冻伤范围内的敌人。",
    goal: () => "生成冰霜领域并持续冻伤",
    setup(c) {
      resetCtx(c);
      c.dojo._spawnTargets(2, { anchor: true, dist: 135, spread: 0 });
      c.state.baseFields = 0;
    },
    check(c) {
      const st = c.player.bowState;
      return !!(st?.trapFields?.length >= 1 && (c.dojo.targets || []).some(e => (e.chillTimer || 0) > 0));
    },
  },
  {
    id: "trapper-4", title: "陷阱 · 踢爆成阵",
    hint: "箭刚插上还未自动引爆时（0.25 秒内）右键短按踢一脚：提前引爆插箭并同样留下冰霜领域。",
    goal: () => "右键踢爆生成冰霜领域",
    setup(c) { resetCtx(c); c.dojo._spawnTargets(1, { anchor: true, dist: 135, spread: 0 }); },
    onEvent(c, type, d) {
      if (type === "bow:kick" && d.kick?.ok && (d.kick.trapFields || 0) >= 1) c.state.ok = true;
    },
    check: c => !!(c.state.ok || (c.player.bowState?.trapFields?.length >= 1 && c.game.lastBowKick?.ok)),
  },
  {
    id: "trapper-5", title: "陷阱 · 一箭双雷",
    hint: "两个木桩排成一线：拉满瞬间松手射出穿透箭，在两只木桩上各种一枚陷阱并连环引爆。",
    goal: () => "一箭种下并引爆 2 枚陷阱",
    setup(c) { resetCtx(c); c.state.baseTraps = 0; c.state.baseLog = 0; spawnLine(c, [130, 250]); },
    check(c) {
      const st = c.player.bowState;
      return !!(st && (st.trapsTriggered || 0) >= 2 && (st.trapLog?.length || 0) >= 2);
    },
  },
];

export const BOW_ROUTE_STEPS = Object.freeze({
  sniper: sniperSteps,
  skirmish: skirmishSteps,
  trapper: trapperSteps,
});
