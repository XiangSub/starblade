// V0215 熔锻战锤精通：地震 / 投锤 / 附魔三条路线，各改一种核心操作，各附五步教学与最快用时。
export const HAMMER_ROUTE_SAVE_KEY = "starblade_hammer_routes_v1";

export const HAMMER_ROUTES = Object.freeze([
  {
    id: "quake",
    name: "地震",
    tag: "改『冲击波』",
    color: "#ff6b35",
    desc: "重砸与巨匠落锤额外引爆三段级联余震波，沿砸击方向连续裂地推进，冲击波范围扩大 30% 并持续震晕敌群。",
  },
  {
    id: "throw",
    name: "投锤",
    tag: "改『[T]/右键』",
    color: "#ffd166",
    desc: "空手按 [T] 或短右键掷出回旋熔锻战锤，穿透敌阵在顶点爆开熔岩环后折返接锤，接锤瞬间刷新挥锤冷却。",
  },
  {
    id: "enchant",
    name: "附魔",
    tag: "改『锻打碎甲』",
    color: "#38f2ff",
    desc: "按 [T] 切换并激发「炎狱 / 霜铁 / 雷锻」三种熔炉符文，或触发精准锻打自动附魔 6.5 秒，每次重砸附加对应元素爆裂效果。",
  },
]);

export const HAMMER_ROUTE_BY_ID = Object.freeze(Object.fromEntries(HAMMER_ROUTES.map(r => [r.id, r])));
export const DEFAULT_HAMMER_ROUTE = "quake";

export const HAMMER_RUNES = Object.freeze([
  { id: "fire",  name: "炎狱", color: "#ff5a36", accent: "#ffd166", desc: "点燃敌人并触发熔岩二次爆裂" },
  { id: "frost", name: "霜铁", color: "#38bdf8", accent: "#e0f2fe", desc: "冻结减速并绽放寒霜冲击环" },
  { id: "bolt",  name: "雷锻", color: "#38f2ff", accent: "#fff8dc", desc: "砸击瞬间向邻近敌人释放连锁电弧" },
]);

function sanitize(raw) {
  const out = { activeRoute: DEFAULT_HAMMER_ROUTE, bestMs: {}, clears: {}, updatedAt: 0 };
  if (!raw || typeof raw !== "object") return out;
  if (HAMMER_ROUTE_BY_ID[raw.activeRoute]) out.activeRoute = raw.activeRoute;
  if (raw.bestMs && typeof raw.bestMs === "object") {
    for (const r of HAMMER_ROUTES) {
      const v = Number(raw.bestMs[r.id]);
      if (Number.isFinite(v) && v > 0) out.bestMs[r.id] = Math.round(v);
    }
  }
  if (raw.clears && typeof raw.clears === "object") {
    for (const r of HAMMER_ROUTES) {
      const v = Number(raw.clears[r.id]);
      if (Number.isFinite(v) && v > 0) out.clears[r.id] = Math.floor(v);
    }
  }
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}

export function recordHammerRouteTime(data, routeId, timeMs) {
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

export class HammerRouteStore {
  constructor() {
    this.listeners = new Set();
    this.data = this._load();
    if (typeof window !== "undefined") window.__STARBLADE_HAMMER_ROUTES__ = this;
  }
  _load() {
    try { return sanitize(JSON.parse(localStorage.getItem(HAMMER_ROUTE_SAVE_KEY) || "null")); }
    catch { return sanitize(null); }
  }
  save() {
    try { localStorage.setItem(HAMMER_ROUTE_SAVE_KEY, JSON.stringify(this.data)); } catch {}
    for (const fn of this.listeners) fn(this.data);
  }
  getActiveId() { return this.data.activeRoute || DEFAULT_HAMMER_ROUTE; }
  getActive() { return HAMMER_ROUTE_BY_ID[this.getActiveId()] || HAMMER_ROUTE_BY_ID[DEFAULT_HAMMER_ROUTE]; }
  setActive(routeId) {
    if (!HAMMER_ROUTE_BY_ID[routeId] || this.data.activeRoute === routeId) return this.data.activeRoute;
    this.data.activeRoute = routeId;
    this.save();
    return routeId;
  }
  getBest(routeId) {
    const v = this.data.bestMs?.[routeId];
    return Number.isFinite(v) ? v : null;
  }
  record(routeId, timeMs) {
    if (!HAMMER_ROUTE_BY_ID[routeId]) return null;
    const res = recordHammerRouteTime(this.data, routeId, timeMs);
    this.save();
    return res;
  }
}
export const hammerRouteStore = new HammerRouteStore();

// ---------- 公共教学辅助 ----------
function resetHero(c) {
  const g = c.game, p = c.player;
  c.dojo._clearArena();
  c.dojo._targetAnchor = { anchor: false };
  p.x = g.arenaW * 0.42;
  p.y = g.arenaH * 0.52;
  p.vx = 0; p.vy = 0;
  p.aimAngle = 0;
  p.slashCd = 0;
  p.slashSwingTimer = 0;
  p.dashTimer = 0;
  p.dashes = p.maxDashes || 2;
  p.parryCd = 0;
  p.comboStep = 0;
  p.comboReset = 0;
  if (p.hammerState) {
    p.hammerState.whiffTimer = 0;
    p.hammerState.forgeStacks = 0;
    p.hammerState.forgeTargetId = null;
    p.hammerState.forgeTarget = null;
    p.hammerState.droppedWeapons.length = 0;
    p.hammerState.thrownWeapons.length = 0;
    p.hammerState.heldWeapon = null;
    p.hammerState.thrownHammer = null;
    p.hammerState.aftershocks.length = 0;
  }
  p.hammerWhiffActive = false;
  c.state.ok = false;
}

function spawnDummy(c, dx, dy, opts = {}) {
  const g = c.game, p = c.player;
  const x = Math.max(60, Math.min((g.arenaW || 1440) - 60, p.x + dx));
  const y = Math.max(60, Math.min((g.arenaH || 860) - 60, p.y + dy));
  const e = c.dojo._makeEnemy(opts.type || "warden", x, y, 2, { elite: !!opts.elite });
  e.hp = e.maxHp = opts.hp || 9999;
  e.speed = opts.frozen === false ? e.speed : 0;
  e.vx = 0; e.vy = 0;
  e.state = opts.state || "idle";
  e.stateTimer = opts.stateTimer ?? 999;
  if (opts.armor != null) e.armor = opts.armor;
  e.knockImmune = opts.knockImmune ?? true;
  e.dojoTarget = true;
  g.enemies.push(e);
  c.dojo.targets.push(e);
  g.enemyGrid?.rebuild?.(g.enemies);
  return e;
}

const makeSlamStep = (step, heavy, title, hint, dist = 84) => ({
  id: `hammer-slam-${step}`,
  title,
  hint,
  goal: () => `熔锻战锤 · 第 ${step + 1} 段${heavy ? "重砸" : "砸击"}命中`,
  setup(c) {
    resetHero(c);
    if (step === 1) { c.player.comboStep = 1; c.player.comboReset = 0.68; }
    spawnDummy(c, dist, 0, { type: "warden", armor: true });
  },
  onEvent(c, type, d) {
    if (type === "hammer:slam" && d?.slam && d.slam.step === step && !!d.slam.isHeavy === heavy && d.slam.totalHits > 0) {
      c.state.ok = true;
    }
  },
  check: c => !!c.state.ok,
});

const makeForgeShatterStep = (id, title, hint) => ({
  id,
  title,
  hint,
  goal: () => "按节拍连砸同一目标 3 下碎甲",
  setup(c) {
    resetHero(c);
    spawnDummy(c, 80, 0, { type: "warden", armor: true, elite: true });
  },
  onEvent(c, type, d) {
    if (type === "hammer:forge" && d?.forge?.armorShattered) c.state.ok = true;
  },
  check: c => !!c.state.ok,
});

const STRIKE = { every: 2.4, show: 1 }; // 陪练的刺客隔这么久出一次手，红线亮这么久

const makeAnvilThrowStep = (id, title, hint) => ({
  id,
  title,
  hint,
  goal: () => "看破震落敌械，拾取后按 [T] 投掷",
  setup(c) {
    resetHero(c);
    spawnDummy(c, 92, 0, { type: "assassin" }).acts = true; // 会出手，道场别把他按回站着不动
    spawnDummy(c, 260, 0, { type: "warden", armor: true });
    c.state.dropped = false; c.state.clock = 0;
  },
  update(c, dt) {
    const p = c.player, e = c.dojo.targets.find(o => o.acts);
    if (p.quake) p.quake.readyAt = -Infinity; // 练的时候震地不用等
    if (!p.hammerState?.droppedWeapons.length && !p.hammerState?.heldWeapon) c.state.dropped = false; // 掉了没捡、时间到消失了，他再出手一次
    if (!e || e.stunTimer > 0) return;
    c.state.clock = (c.state.clock + dt) % STRIKE.every;
    e.state = !c.state.dropped && c.state.clock > STRIKE.every - STRIKE.show ? "windup" : "idle";
    e.windupAngle = e.angle = Math.atan2(p.y - e.y, p.x - e.x);
  },
  onEvent(c, type) {
    if (type === "hammer:anvilDrop") c.state.dropped = true;
    if (type === "hammer:anvilThrow" && c.state.dropped) c.state.ok = true;
  },
  check: c => !!c.state.ok,
});

const makePhantomCounterStep = (id, title, hint) => ({
  id,
  title,
  hint,
  anchorTargets: false,
  goal: () => "擦弹后左键唤出巨匠虚影隔空落锤",
  setup(c) {
    resetHero(c);
    spawnDummy(c, 310, 0, { type: "warden", armor: true, elite: true });
    c.game.spawnBullet(c.player.x + 38, c.player.y, Math.PI, 42, 10, "#ff3b6b", 8, false);
  },
  update(c) {
    const g = c.game, p = c.player;
    if (p.riposte <= 0 && !g.bullets.some(b => !b.friendly)) {
      g.spawnBullet(p.x + 42, p.y, Math.PI, 42, 10, "#ff3b6b", 8, false);
    }
  },
  onEvent(c, type) {
    if (type === "hammer:grazeCounter") c.state.ok = true;
  },
  check: c => !!c.state.ok,
});

// ---------- 基础五步教学（道场默认训练） ----------
export const HAMMER_BASE_DOJO_STEPS = [
  makeSlamStep(0, false, "铁砧砸 · 一段", "靠近木桩按鼠标左键，打出熔锻战锤第 1 段重砸与落地冲击波。"),
  makeSlamStep(1, true, "熔核裂地 · 二段", "连段第 2 下按左键重砸，释放大范围 18 米熔岩冲击波。"),
  makeForgeShatterStep("hammer-forge", "三拍锻打 · 碎甲", "跟随目标身上的金白节拍环连砸 3 下，直接震碎重甲！"),
  makeAnvilThrowStep("hammer-anvil", "铁砧看破 · 拾械投掷", "按住右键震地，震断敌人出手就能震落他的兵器，走近或按 [T] 拾取后再按 [T] 投掷！"),
  makePhantomCounterStep("hammer-counter", "巨匠虚影 · 隔空落锤", "冲刺擦过弹幕后按左键，在身后唤出巨匠虚影隔空重砸远处目标！"),
];

// ---------- 三条精通路线各五步教学（地震 / 投锤 / 附魔） ----------
export const HAMMER_ROUTE_STEPS = Object.freeze({
  quake: [
    makeSlamStep(0, false, "起势 · 铁砧震地", "按左键打出第 1 段砸击，铺开震地起手。"),
    {
      id: "quake-cascade",
      title: "裂地 · 级联余震",
      hint: "打出第 2 段重砸，触发「地震」路线三段级联余震波覆盖前方纵深！",
      goal: () => "地震路线触发级联余震",
      setup(c) {
        resetHero(c);
        c.player.comboStep = 1; c.player.comboReset = 0.68;
        spawnDummy(c, 92, 0);
        spawnDummy(c, 220, 0);
        spawnDummy(c, 330, 0);
      },
      onEvent(c, type, d) {
        if (type === "hammer:aftershock" && (d?.waveIndex ?? 0) >= 1) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    {
      id: "quake-multi",
      title: "余震 · 穿阵连震",
      hint: "让级联余震命中多名纵列敌人，感受 30% 扩圈与连续眩晕！",
      goal: () => "级联余震命中 >= 2 名敌人",
      setup(c) {
        resetHero(c);
        c.player.comboStep = 1; c.player.comboReset = 0.68;
        spawnDummy(c, 150, -30);
        spawnDummy(c, 240, 30);
        spawnDummy(c, 310, 0);
        c.state.hits = 0;
      },
      onEvent(c, type, d) {
        if (type === "hammer:aftershock") c.state.hits += Number(d?.hits || 0);
        if (c.state.hits >= 2) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    makeForgeShatterStep("quake-forge", "震拍 · 三砸碎甲", "配合重砸节拍连敲同一目标 3 下，直接震碎护甲。"),
    makePhantomCounterStep("quake-phantom", "巨匠 · 震渊落锤", "擦弹后左键唤出巨匠虚影隔空落锤，并引爆地震级联余震！"),
  ],

  throw: [
    makeSlamStep(0, false, "近战 · 重锤起手", "先用左键打出 1 次近战砸击熟悉节奏。"),
    {
      id: "throw-launch",
      title: "飞锤 · 破阵投掷",
      hint: "在「投锤」路线下按 [T] 键或短右键，掷出穿透回旋的熔锻战锤！",
      goal: () => "掷出回旋熔锻战锤",
      setup(c) {
        resetHero(c);
        spawnDummy(c, 220, 0);
        spawnDummy(c, 330, 0);
      },
      onEvent(c, type) {
        if (type === "hammer:throw") c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    {
      id: "throw-pierce",
      title: "回旋 · 双程贯杀",
      hint: "调整角度按 [T] 掷出战锤穿透敌人，让回旋飞锤在去程与返程连续命中！",
      goal: () => "飞锤累计命中 >= 2 次",
      setup(c) {
        resetHero(c);
        spawnDummy(c, 190, 0);
        spawnDummy(c, 290, 0);
        c.state.hits = 0;
      },
      onEvent(c, type, d) {
        if (type === "hammer:throw_catch" && Number(d?.totalHits || 0) >= 2) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    {
      id: "throw-catch",
      title: "接锤 · 瞬刷冷却",
      hint: "掷出飞锤并稳稳接住返程战锤，接锤瞬间将立刻刷新挥锤冷却！",
      goal: () => "接住回旋战锤刷新冷却",
      setup(c) {
        resetHero(c);
        spawnDummy(c, 220, 0);
      },
      onEvent(c, type) {
        if (type === "hammer:throw_catch") c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    makePhantomCounterStep("throw-phantom", "巨匠 · 隔空终结", "擦弹后按左键唤出巨匠虚影，从空中落下熔金巨锤收尾！"),
  ],

  enchant: [
    {
      id: "enchant-ignite",
      title: "符文 · 熔炉附魔",
      hint: "在「附魔」路线下按 [T] 激发并切换「炎狱 / 霜铁 / 雷锻」附魔！",
      goal: () => "激活熔炉符文附魔",
      setup(c) {
        resetHero(c);
        spawnDummy(c, 110, 0);
      },
      onEvent(c, type) {
        if (type === "hammer:enchant") c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    {
      id: "enchant-proc",
      title: "附魔 · 元素重砸",
      hint: "在附魔持续期间挥锤砸中敌人，触发当前符文的元素爆裂特效！",
      goal: () => "附魔状态下重砸触发元素爆裂",
      setup(c) {
        resetHero(c);
        spawnDummy(c, 84, 0);
        spawnDummy(c, 150, 36);
      },
      onEvent(c, type) {
        if (type === "hammer:enchant_hit") c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    {
      id: "enchant-switch",
      title: "轮转 · 切换三符文",
      hint: "再按 [T] 切换到另一种熔炉符文（炎狱 -> 霜铁 -> 雷锻）并砸击触发！",
      goal: () => "切换新符文并触发一次元素命中",
      setup(c) {
        resetHero(c);
        spawnDummy(c, 84, 0);
        spawnDummy(c, 160, 0);
        c.state.switched = false;
      },
      onEvent(c, type) {
        if (type === "hammer:enchant") c.state.switched = true;
        if (type === "hammer:enchant_hit" && c.state.switched) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    makeForgeShatterStep("enchant-forge", "锻打 · 三拍附魔碎甲", "按节拍连砸同一目标 3 下，自动续满附魔并直接碎甲！"),
    makePhantomCounterStep("enchant-phantom", "巨匠 · 符文落锤", "擦弹后按左键唤出巨匠虚影，携熔炉之力隔空重砸目标！"),
  ],
});
