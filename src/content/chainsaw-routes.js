// V0220 咆哮链锯精通：过载 / 双锯 / 屠夫三条路线，各改一种核心操作，各附五步教学与最快用时。
// 注意：禁止在此处 import ../enemies.js（避免与 registry.js 循环依赖），统一通过 c.dojo._makeEnemy 创建木桩。
export const CHAINSAW_ROUTE_SAVE_KEY = "starblade_chainsaw_routes_v1";

export const CHAINSAW_ROUTES = Object.freeze([
  {
    id: "overload",
    name: "过载",
    tag: "改『升温/燃油』",
    color: "#38f2ff",
    desc: "按 [T] 启动 5.5 秒等离子过载：升温上限由 2.8× 飙升至 4.2×，每 5 次命中引爆青金过载脉冲，代价是燃油消耗提高 65%。",
  },
  {
    id: "dual",
    name: "双锯",
    tag: "改『范围/移速』",
    color: "#ff9f1c",
    desc: "左右双持同步链锯：切割宽度扩大 85% 同时横切两侧目标，大幅减轻锯切减速；按 [T] 发动「十字剪斩」瞬间交叉暴击收割。",
  },
  {
    id: "butcher",
    name: "屠夫",
    tag: "改『处决/补油』",
    color: "#ff3b5c",
    desc: "链锯咬合直接处决 28% 血量以下非首领敌人，击杀补油翻倍（+52）并触发 2.6 秒嗜血狂奔；按 [T] 发动「血锯突进」直线处决。",
  },
]);

export const CHAINSAW_ROUTE_BY_ID = Object.freeze(Object.fromEntries(CHAINSAW_ROUTES.map(r => [r.id, r])));
export const DEFAULT_CHAINSAW_ROUTE = "overload";

function sanitize(raw) {
  const out = { activeRoute: DEFAULT_CHAINSAW_ROUTE, bestMs: {}, clears: {}, updatedAt: 0 };
  if (!raw || typeof raw !== "object") return out;
  if (CHAINSAW_ROUTE_BY_ID[raw.activeRoute]) out.activeRoute = raw.activeRoute;
  if (raw.bestMs && typeof raw.bestMs === "object") {
    for (const r of CHAINSAW_ROUTES) {
      const v = Number(raw.bestMs[r.id]);
      if (Number.isFinite(v) && v > 0) out.bestMs[r.id] = Math.round(v);
    }
  }
  if (raw.clears && typeof raw.clears === "object") {
    for (const r of CHAINSAW_ROUTES) {
      const v = Number(raw.clears[r.id]);
      if (Number.isFinite(v) && v > 0) out.clears[r.id] = Math.floor(v);
    }
  }
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}

export function recordChainsawRouteTime(data, routeId, timeMs) {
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

export class ChainsawRouteStore {
  constructor() {
    this.listeners = new Set();
    this.data = this._load();
    if (typeof window !== "undefined") window.__STARBLADE_CHAINSAW_ROUTES__ = this;
  }
  _load() {
    try { return sanitize(JSON.parse(localStorage.getItem(CHAINSAW_ROUTE_SAVE_KEY) || "null")); }
    catch { return sanitize(null); }
  }
  save() {
    try { localStorage.setItem(CHAINSAW_ROUTE_SAVE_KEY, JSON.stringify(this.data)); } catch {}
    for (const fn of this.listeners) fn(this.data);
  }
  getActiveId() { return this.data.activeRoute || DEFAULT_CHAINSAW_ROUTE; }
  getActive() { return CHAINSAW_ROUTE_BY_ID[this.getActiveId()] || CHAINSAW_ROUTE_BY_ID[DEFAULT_CHAINSAW_ROUTE]; }
  setActive(routeId) {
    if (!CHAINSAW_ROUTE_BY_ID[routeId] || this.data.activeRoute === routeId) return this.data.activeRoute;
    this.data.activeRoute = routeId;
    this.save();
    return routeId;
  }
  getBest(routeId) {
    const v = this.data.bestMs?.[routeId];
    return Number.isFinite(v) ? v : null;
  }
  record(routeId, timeMs) {
    if (!CHAINSAW_ROUTE_BY_ID[routeId]) return null;
    const res = recordChainsawRouteTime(this.data, routeId, timeMs);
    this.save();
    return res;
  }
}
export const chainsawRouteStore = new ChainsawRouteStore();

// ---------- 公共教学辅助 ----------
function resetHero(c, opts = {}) {
  const g = c.game, p = c.player;
  c.dojo._clearArena();
  c.dojo._targetAnchor = { anchor: false };
  p.x = opts.x ?? (g.arenaW * 0.42);
  p.y = opts.y ?? (g.arenaH * 0.52);
  p.vx = 0; p.vy = 0;
  p.aimAngle = opts.aim ?? 0;
  p.slashCd = 0;
  p.dashTimer = 0;
  p.dashes = p.maxDashes || 2;
  p.riposte = 0;
  p.chainsawSawing = false;
  p.chainsawBlunt = false;
  p.chainsawWallSlide = false;
  p.chainsawThrown = false;
  const st = p.chainsawState;
  if (st) {
    st.sawing = false;
    st.biting = false;
    st.wallSliding = false;
    st.boomerang = null;
    st.tickAcc = 0;
    st.grindTime = opts.grindTime ?? 0;
    st.heatMult = 1.0;
    st.fuel = opts.fuel ?? 100;
    st.outOfFuel = st.fuel <= 0;
    st.bluntCd = 0;
    if (st.mastery) {
      st.mastery.overloadTimer = 0;
      st.mastery.overloadTickHits = 0;
      st.mastery.dualShearCd = 0;
      st.mastery.butcherDashCd = 0;
      st.mastery.bloodrushTimer = 0;
    }
  }
  c.state.ok = false;
  c.state.count = 0;
}

function spawnDummy(c, dx, dy, opts = {}) {
  const g = c.game, p = c.player;
  const x = Math.max(60, Math.min((g.arenaW || 1440) - 60, p.x + dx));
  const y = Math.max(60, Math.min((g.arenaH || 860) - 60, p.y + dy));
  const e = c.dojo._makeEnemy(opts.type || "warden", x, y, opts.scale || 2, { elite: !!opts.elite });
  e.maxHp = opts.maxHp ?? opts.hp ?? 9999;
  e.hp = opts.hp ?? e.maxHp;
  e.speed = 0;
  e.vx = 0; e.vy = 0;
  e.state = "idle";
  e.stateTimer = 999;
  e.knockImmune = opts.knockImmune ?? true;
  e.dojoTarget = true;
  g.enemies.push(e);
  // Only tanky indestructible dummies go into dojo.targets (killable ones stay out so _maintainTargets doesn't heal them!)
  if (!opts.killable) c.dojo.targets.push(e);
  g.enemyGrid?.rebuild?.(g.enemies);
  return e;
}

// ---------- 基础五步教学（道场默认训练） ----------
export const CHAINSAW_BASE_DOJO_STEPS = [
  {
    id: "cs-base-saw",
    title: "连锯 · 按住持续切割",
    hint: "靠近木桩按住鼠标左键，连续切割命中 3 跳。",
    goal: c => `切割命中 ${Math.min(3, c.state.count || 0)} / 3`,
    setup(c) { resetHero(c); spawnDummy(c, 74, 0); },
    onEvent(c, type) { if (type === "chainsaw:tick") c.state.count = (c.state.count || 0) + 1; },
    check: c => (c.state.count || 0) >= 3,
  },
  {
    id: "cs-base-heat",
    title: "升温 · 贴身红热",
    hint: "持续按住左键紧贴切割，把链锯升温倍率拉到 1.5× 以上。",
    goal: c => `倍率 ${(c.player.chainsawState?.heatMult || 1).toFixed(2)} / 1.50×`,
    setup(c) { resetHero(c); spawnDummy(c, 74, 0); },
    check: c => (c.player.chainsawState?.heatMult || 1) >= 1.5,
  },
  {
    id: "cs-base-fuel",
    title: "燃油 · 击杀补油",
    hint: "当前油量仅 35%：按住左键锯倒前方脆皮目标，触发击杀补油！",
    goal: () => "击杀敌人触发链锯补油",
    setup(c) { resetHero(c, { fuel: 35 }); spawnDummy(c, 72, 0, { type: "rusher", hp: 36, maxHp: 60, killable: true }); },
    onEvent(c, type) { if (type === "chainsaw:fuel_refill") c.state.ok = true; },
    check: c => !!c.state.ok,
  },
  {
    id: "cs-base-wall",
    title: "锯墙 · 贴壁高速滑行",
    hint: "紧贴顶部墙面按住左键并按 [D] 沿墙高速滑行，喷射灼热火花！",
    goal: () => "触发锯墙滑行",
    setup(c) { resetHero(c, { x: 420, y: 42, aim: -0.45 }); spawnDummy(c, 160, 150, { type: "warden" }); },
    onEvent(c, type) { if (type === "chainsaw:wall_slide") c.state.ok = true; },
    check: c => !!c.state.ok,
  },
  {
    id: "cs-base-counter",
    title: "回旋 · 擦弹接锯满油",
    hint: "冲刺擦过敌弹后按左键掷出双环回旋链锯，接住瞬间加满 100% 燃油！",
    goal: () => "擦弹掷出链锯并接住满油",
    setup(c) {
      resetHero(c, { fuel: 20 });
      spawnDummy(c, 150, 0);
      c.game.spawnBullet(c.player.x + 36, c.player.y, Math.PI, 40, 10, "#ff3b6b", 8, false);
    },
    update(c) {
      const g = c.game, p = c.player;
      if (p.riposte <= 0 && !p.chainsawState?.boomerang && !g.bullets.some(b => !b.friendly)) {
        g.spawnBullet(p.x + 36, p.y, Math.PI, 40, 10, "#ff3b6b", 8, false);
      }
    },
    onEvent(c, type) { if (type === "chainsaw:graze_catch") c.state.ok = true; },
    check: c => !!c.state.ok,
  },
];

// ---------- 三条精通路线各五步教学（过载 / 双锯 / 屠夫） ----------
export const CHAINSAW_ROUTE_STEPS = Object.freeze({
  overload: [
    {
      id: "ov-1",
      title: "预热 · 持续咬合",
      hint: "靠近木桩按住左键，先打出 3 次连续切割建立咬合节奏。",
      goal: c => `切割命中 ${Math.min(3, c.state.count || 0)} / 3`,
      setup(c) { resetHero(c); spawnDummy(c, 74, 0); },
      onEvent(c, type) { if (type === "chainsaw:tick") c.state.count = (c.state.count || 0) + 1; },
      check: c => (c.state.count || 0) >= 3,
    },
    {
      id: "ov-2",
      title: "点火 · 等离子过载",
      hint: "按 [T] 键启动「过载」模式，锯齿转为青白等离子并解锁 4.2× 升温上限！",
      goal: () => "按 [T] 启动过载模式",
      setup(c) { resetHero(c); spawnDummy(c, 74, 0); },
      onEvent(c, type) { if (type === "chainsaw:overload_start") c.state.ok = true; },
      check: c => !!c.state.ok,
    },
    {
      id: "ov-3",
      title: "突破 · 3.0× 极热切割",
      hint: "按 [T] 开启过载并按住左键紧贴木桩，把升温倍率突破 3.0×！",
      goal: c => `过载倍率 ${(c.player.chainsawState?.heatMult || 1).toFixed(2)} / 3.00×`,
      setup(c) { resetHero(c, { grindTime: 1.5 }); spawnDummy(c, 74, 0); },
      check: c => !!(c.player.chainsawState?.mastery?.overloadTimer > 0 && (c.player.chainsawState?.heatMult || 1) >= 3.0),
    },
    {
      id: "ov-4",
      title: "震爆 · 过载脉冲波",
      hint: "在过载状态下持续切割木桩 5 跳，引爆青金过载脉冲震伤周围敌群！",
      goal: () => "触发过载脉冲震爆",
      setup(c) { resetHero(c); spawnDummy(c, 74, 0); spawnDummy(c, 128, 42); },
      onEvent(c, type) { if (type === "chainsaw:overload_burst") c.state.ok = true; },
      check: c => !!c.state.ok,
    },
    {
      id: "ov-5",
      title: "续航 · 擦弹回旋满油",
      hint: "过载耗油飞快！低油量下冲刺擦弹并左键掷出回旋链锯，接住瞬间补满 100% 燃油。",
      goal: () => "接住回旋链锯补满油",
      setup(c) {
        resetHero(c, { fuel: 22 });
        spawnDummy(c, 150, 0);
        c.game.spawnBullet(c.player.x + 36, c.player.y, Math.PI, 40, 10, "#ff3b6b", 8, false);
      },
      update(c) {
        const g = c.game, p = c.player;
        if (p.riposte <= 0 && !p.chainsawState?.boomerang && !g.bullets.some(b => !b.friendly)) {
          g.spawnBullet(p.x + 36, p.y, Math.PI, 40, 10, "#ff3b6b", 8, false);
        }
      },
      onEvent(c, type) { if (type === "chainsaw:graze_catch") c.state.ok = true; },
      check: c => !!c.state.ok,
    },
  ],

  dual: [
    {
      id: "du-1",
      title: "双刃 · 宽幅双切",
      hint: "左右双锯同时展开！站在两名木桩中间按住左键，单跳同时切中 2 名目标。",
      goal: () => "单跳同时命中 ≥2 名目标",
      setup(c) { resetHero(c); spawnDummy(c, 78, -50); spawnDummy(c, 78, 50); },
      onEvent(c, type, d) { if (type === "chainsaw:tick" && (d?.hits || 0) >= 2) c.state.ok = true; },
      check: c => !!c.state.ok,
    },
    {
      id: "du-2",
      title: "游走 · 疾行锯切",
      hint: "双锯路线大幅减轻锯切减速：按住左键同时按 [D] 高速横移切割！",
      goal: () => "锯切中移速达到 235+ px/s",
      setup(c) { resetHero(c); spawnDummy(c, 190, 0); },
      update(c) {
        const p = c.player;
        if (p.chainsawSawing && Math.hypot(p.vx, p.vy) >= 235) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    {
      id: "du-3",
      title: "剪斩 · 十字交叉暴击",
      hint: "按 [T] 键向内合拢双锯，发动高额暴击的「十字剪斩」击中前方目标！",
      goal: () => "按 [T] 发动十字剪斩命中",
      setup(c) { resetHero(c); spawnDummy(c, 92, -34); spawnDummy(c, 92, 34); },
      onEvent(c, type, d) { if (type === "chainsaw:dual_shear" && (d?.hits || 0) >= 1) c.state.ok = true; },
      check: c => !!c.state.ok,
    },
    {
      id: "du-4",
      title: "绕壁 · 双锯滑行",
      hint: "紧贴顶部墙面按住左键并按 [D]，高速锯墙滑行并向下方喷射火花！",
      goal: () => "触发锯墙滑行",
      setup(c) { resetHero(c, { x: 420, y: 42, aim: -0.45 }); spawnDummy(c, 160, 150); },
      onEvent(c, type) { if (type === "chainsaw:wall_slide") c.state.ok = true; },
      check: c => !!c.state.ok,
    },
    {
      id: "du-5",
      title: "连携 · 剪斩接回旋",
      hint: "先按 [T] 打出十字剪斩，再冲刺擦弹后左键掷出双环回旋锯！",
      goal: c => c.state.sheared ? "擦弹掷出回旋链锯" : "先按 [T] 打出十字剪斩",
      setup(c) {
        resetHero(c);
        c.state.sheared = false;
        spawnDummy(c, 96, 0);
        c.game.spawnBullet(c.player.x + 36, c.player.y, Math.PI, 40, 10, "#ff3b6b", 8, false);
      },
      update(c) {
        const g = c.game, p = c.player;
        if (c.state.sheared && p.riposte <= 0 && !p.chainsawState?.boomerang && !g.bullets.some(b => !b.friendly)) {
          g.spawnBullet(p.x + 36, p.y, Math.PI, 40, 10, "#ff3b6b", 8, false);
        }
      },
      onEvent(c, type) {
        if (type === "chainsaw:dual_shear") c.state.sheared = true;
        if (type === "chainsaw:graze_throw" && c.state.sheared) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
  ],

  butcher: [
    {
      id: "bu-1",
      title: "斩杀 · 屠夫斩决",
      hint: "按住左键锯咬半血目标，血量跌至 28% 以下时将直接触发「屠夫斩决」瞬杀！",
      goal: () => "触发 1 次屠夫斩决",
      setup(c) { resetHero(c); spawnDummy(c, 74, 0, { type: "warden", hp: 110, maxHp: 420, killable: true }); },
      onEvent(c, type) { if (type === "chainsaw:butcher_exec") c.state.ok = true; },
      check: c => !!c.state.ok,
    },
    {
      id: "bu-2",
      title: "补油 · 屠夫双倍续航",
      hint: "当前油量仅 25%：斩杀前方敌人，体验屠夫路线双倍补油（+52 燃油）！",
      goal: () => "触发双倍击杀补油（≥48）",
      setup(c) { resetHero(c, { fuel: 25 }); spawnDummy(c, 74, 0, { type: "rusher", hp: 40, maxHp: 200, killable: true }); },
      onEvent(c, type, d) { if (type === "chainsaw:fuel_refill" && (d?.gained || 0) >= 48) c.state.ok = true; },
      check: c => !!c.state.ok,
    },
    {
      id: "bu-3",
      title: "狂奔 · 嗜血加速",
      hint: "处决目标触发 2.6 秒「嗜血狂奔」，趁加速按 [D] 全速冲锋！",
      goal: c => c.state.rushed ? "嗜血狂奔中移动冲刺" : "击杀触发嗜血狂奔",
      setup(c) { resetHero(c); c.state.rushed = false; spawnDummy(c, 74, 0, { type: "rusher", hp: 40, maxHp: 200, killable: true }); },
      onEvent(c, type) { if (type === "chainsaw:butcher_rush") c.state.rushed = true; },
      update(c) {
        if (c.state.rushed && Math.hypot(c.player.vx, c.player.vy) >= 340) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    {
      id: "bu-4",
      title: "突进 · 血锯瞬杀",
      hint: "按 [T] 发动「血锯突进」直线贯穿前方残血敌人，直接处决收割！",
      goal: () => "按 [T] 血锯突进处决敌人",
      setup(c) { resetHero(c); c.state.dashed = false; spawnDummy(c, 130, 0, { type: "warden", hp: 115, maxHp: 420, killable: true }); },
      onEvent(c, type, d) {
        if (type === "chainsaw:butcher_dash") {
          c.state.dashed = true;
          if ((d?.execs || 0) >= 1) c.state.ok = true;
        }
        if (type === "chainsaw:butcher_exec" && c.state.dashed) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    {
      id: "bu-5",
      title: "收割 · 双连处决",
      hint: "连续处决前方 2 名残血敌人，把战场变成屠夫的无限燃油猎场！",
      goal: c => `连续斩决 ${Math.min(2, c.state.count || 0)} / 2`,
      setup(c) {
        resetHero(c);
        spawnDummy(c, 72, -26, { type: "warden", hp: 105, maxHp: 420, killable: true });
        spawnDummy(c, 92, 28, { type: "warden", hp: 105, maxHp: 420, killable: true });
      },
      onEvent(c, type) { if (type === "chainsaw:butcher_exec") c.state.count = (c.state.count || 0) + 1; },
      check: c => (c.state.count || 0) >= 2,
    },
  ],
});
