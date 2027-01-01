// V0020 兵器道场：每把兵器一套五步连招教学，按提示打出才过关，分别记录最快用时。
import { WEAPONS } from "./weapons.js";
import { ownWeapons } from "./loadout-lock.js";
import { createEnemy } from "./enemies.js";
import { ANCHOR_ROUTES, ANCHOR_ROUTE_BY_ID, ANCHOR_ROUTE_STEPS, anchorRouteStore } from "./content/anchor-routes.js";
import { BOW_ROUTES, BOW_ROUTE_BY_ID, BOW_ROUTE_STEPS, bowRouteStore } from "./content/bow-routes.js";
import { HAMMER_ROUTES, HAMMER_ROUTE_BY_ID, HAMMER_ROUTE_STEPS, HAMMER_BASE_DOJO_STEPS, hammerRouteStore } from "./content/hammer-routes.js";
import { CHAINSAW_ROUTES, CHAINSAW_ROUTE_BY_ID, CHAINSAW_ROUTE_STEPS, CHAINSAW_BASE_DOJO_STEPS, chainsawRouteStore } from "./content/chainsaw-routes.js";

export const DOJO_SAVE_KEY = "starblade_weapon_dojo_v1";

export function formatDojoTime(ms) {
  if (ms == null || !Number.isFinite(Number(ms))) return "--.--";
  return (Math.max(0, Number(ms)) / 1000).toFixed(2) + " 秒";
}

export function recordDojoTime(data, weaponId, timeMs) {
  const next = data && typeof data === "object" ? data : {};
  next.bestMs ||= {};
  next.clears ||= {};
  const ms = Math.max(1, Math.round(Number(timeMs) || 1));
  const prev = Number.isFinite(next.bestMs[weaponId]) ? next.bestMs[weaponId] : null;
  const isNewRecord = prev == null || ms < prev;
  if (isNewRecord) next.bestMs[weaponId] = ms;
  next.clears[weaponId] = (next.clears[weaponId] || 0) + 1;
  next.updatedAt = Date.now();
  return { weaponId, timeMs: ms, bestMs: next.bestMs[weaponId], prevBestMs: prev, isNewRecord, clears: next.clears[weaponId] };
}

const clearTargets = c => { c.dojo._clearArena(); };
const comboSetup = (n, heavy = false) => c => {
  const p = c.player;
  c.dojo._clearArena();
  p.slashCd = 0; p.vx = 0; p.vy = 0;
  if (n === 0) { p.comboStep = 0; p.comboReset = 0; }
  else if (!heavy || c.state.isolated) { p.comboReset = Math.max(p.comboReset || 0, 0.68); }
  c.state.ok = false;
};
const comboEvent = (n, heavy = false) => (c, type, d) => {
  if (type !== "slash") return;
  if (d.weapon?.id !== c.dojo.weaponId || d.attack?.swapChain) return;
  if (d.attack.step !== n) return;
  if (!!d.attack.isHeavy !== heavy) return;
  c.state.ok = true;
};
const comboCheck = c => !!c.state.ok;
const comboStep = (n, title, hint, heavy = false, extraSetup = null) => ({
  id: `slash-${n}${heavy ? "h" : ""}`, title, hint,
  goal: c => `${c.dojo.weaponName} · 第 ${n + 1} 段${heavy ? "重击" : "轻击"}`,
  setup(c) { comboSetup(n, heavy)(c); extraSetup?.(c); },
  onEvent: comboEvent(n, heavy),
  check: comboCheck,
});

// 双铳、飞剑、链刃的一课：装满、摆一个木桩，等到 on 里哪件事发生就算过
const rangedStep = (id, title, hint, goal, on, dist = 100, anchor = true) => ({
  id, title, hint, goal: () => goal,
  setup(c) { const p = c.player; c.dojo._clearArena(); p.slashCd = 0; p.vx = p.vy = 0; p.guns = p.swordArray = p.whip = null; p.comboStep = 0; p.comboReset = 0; c.dojo._spawnTargets(1, { anchor, dist }); c.state.ok = false; },
  onEvent(c, type, d) { if (on[type]?.(d)) c.state.ok = true; },
  check: comboCheck,
});

const makeAim = (p, dist) => [p.x + Math.cos(p.aimAngle) * dist, p.y + Math.sin(p.aimAngle) * dist];

export const WEAPON_DOJO_STEPS = {
  katana: [
    comboStep(0, "轻斩 · 起手", "按鼠标左键，挥出星光太刀的第 1 段轻斩。"),
    comboStep(1, "轻斩 · 二连", "趁连段未断，再按左键挥出第 2 段轻斩。"),
    comboStep(2, "重斩 · 三段", "按左键打出第 3 段重斩，完成基础三连。", true),
    {
      id: "iai", title: "居合 · 拔刀斩",
      hint: "停手 0.6 秒，等角色进入「居合就绪」闪光架势，再按左键打出拔刀斩（范围更远、必定暴击）。",
      goal: () => "等待 0.6 秒居合就绪后拔刀",
      setup(c) {
        const p = c.player; c.dojo._clearArena();
        p.comboStep = 0; p.comboReset = 0; p.slashCd = 0; p.slashSwingTimer = 0; p.vx = p.vy = 0;
        p.iaijutsu ||= { idle: 0, ready: false, flashTimer: 0, lastDraw: null };
        p.iaijutsu.idle = 0; p.iaijutsu.ready = false; p.iaijutsu.flashTimer = 0;
        c.state.ok = false;
      },
      onEvent(c, type, d) {
        if (type === "slash" && d.weapon?.id === "katana" && !d.attack.swapChain && d.attack.rangeMult >= 1.15) c.state.ok = true;
      },
      check: c => !!c.state.ok || !!(c.player.iaijutsu?.lastDraw && c.player.iaijutsu.lastDraw > (c.state.baseDraw ?? -1)),
      setup2: null,
    },
    {
      id: "linger", title: "留刃 · 旋转剑气",
      hint: "本轮直接来到第 3 段：按住鼠标左键不放再按左键打出重斩，放出留刃旋斩（松手取消）。",
      goal: () => "按住左键打出第 3 段重斩",
      setup(c) {
        const p = c.player; c.dojo._clearArena();
        p.comboStep = 2; p.comboReset = 0.68; p.slashCd = 0; p.vx = p.vy = 0; p.lingerBlades = [];
        c.state.ok = false;
      },
      onEvent(c, type, d) {
        if (type === "slash" && d.weapon?.id === "katana" && !d.attack.swapChain && d.attack.isHeavy && d.player?.lingerBlades?.length > 0) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
  ],
  daggers: [
    comboStep(0, "影刃 · 一段", "按左键挥出双星影刃的第 1 段交叉斩。"),
    comboStep(1, "影刃 · 二连", "趁连段未断，再按左键打出第 2 段。"),
    comboStep(2, "影刃 · 三连", "接上第 3 段轻斩，双刃攻速很快。"),
    {
      id: "pin", title: "影钉 · 第 4 段投掷",
      hint: "按左键打出第 4 段重斩，向前方木桩掷出影钉并钉住它。",
      goal: () => "第 4 段重斩掷出影钉",
      setup(c) {
        const p = c.player; c.dojo._clearArena(); p.comboStep = 3; p.comboReset = 0.68; p.slashCd = 0; p.vx = p.vy = 0;
        p.shadowPin = { proj: null, pinned: null, timer: 0, lastWarp: null };
        c.dojo._spawnTargets(1, { anchor: true, dist: 64 });
        c.state.ok = false;
      },
      onEvent(c, type, d) {
        if (type === "slash" && d.weapon?.id === "daggers" && !d.attack.swapChain && d.attack.isHeavy && d.attack.step === 3) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    {
      id: "warp", title: "影步 · 瞬移背刺",
      hint: "木桩已被影钉钉住，锁定目标后按左键瞬移过去补刀（必暴击）。",
      goal: () => "对影钉目标按左键瞬移",
      setup(c) {
        const p = c.player; c.dojo._clearArena();
        p.slashCd = 0; p.comboReset = 0; p.comboStep = 0; p.vx = p.vy = 0;
        p.shadowPin ||= { proj: null, pinned: null, timer: 0, lastWarp: null };
        let t = c.dojo.targets.find(e => e.hp > 0);
        if (!t) { c.dojo._spawnTargets(1, { anchor: true, dist: 66 }); t = c.dojo.targets[0]; }
        t.hp = t.maxHp = 999999; t.knockImmune = true; t.stunTimer = 1.2; t.chillTimer = 2.0;
        p.shadowPin.proj = null; p.shadowPin.pinned = t; p.shadowPin.timer = 4.0;
        c.state.baseWarp = p.shadowPin.lastWarp;
        c.state.ok = false;
      },
      onEvent(c, type, d) {
        const pin = d.player?.shadowPin;
        if (type === "slash" && d.weapon?.id === "daggers" && pin?.lastWarp && pin.lastWarp !== c.state.baseWarp) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
  ],
  scythe: [
    comboStep(0, "重镰 · 横扫", "按左键挥出裂渊重镰的第 1 段宽幅横扫。"),
    comboStep(1, "重镰 · 二段", "趁连段未断，再按左键打出第 2 段横扫。"),
    comboStep(2, "重镰 · 旋风", "按左键打出第 3 段 360° 旋风重斩。", true),
    {
      id: "soul", title: "吸魂 · 旋风命中三敌",
      hint: "本轮直接来到第 3 段：按左键打出旋风重斩，同时命中面前 3 个木桩，触发吸魂扩刃。",
      goal: () => "旋风同时命中 3 个目标",
      setup(c) {
        const p = c.player; c.dojo._clearArena();
        p.comboStep = 2; p.comboReset = 0.68; p.slashCd = 0; p.vx = p.vy = 0;
        p.scytheSoul = { stacks: 0, timer: 0, whirlWindow: false, whirlCount: 0, upgradedThisSwing: false };
        c.dojo._spawnTargets(3, { anchor: true, dist: 62, spread: 0.42 });
        c.state.ok = false;
      },
      check: c => (c.player.scytheSoul?.stacks || 0) >= 1,
    },
    {
      id: "soul-boost", title: "扩刃 · 吸魂强化斩",
      hint: "趁吸魂未消退（8 秒），立刻再按左键挥出一刀，感受变大一圈的镰刃。",
      goal: () => "带着吸魂层数挥出一刀",
      setup(c) {
        const p = c.player; c.dojo._clearArena();
        p.comboStep = 0; p.comboReset = 0; p.slashCd = 0; p.vx = p.vy = 0;
        p.scytheSoul ||= { stacks: 1, timer: 8, whirlWindow: false, whirlCount: 0, upgradedThisSwing: false };
        if ((p.scytheSoul.stacks || 0) < 1) { p.scytheSoul.stacks = 1; }
        p.scytheSoul.timer = 8;
        c.state.ok = false;
      },
      onEvent(c, type, d) {
        if (type === "slash" && d.weapon?.id === "scythe" && !d.attack.swapChain && d.attack.rangeMult >= 1.05 && c.player.scytheSoul?.stacks > 0) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
  ],
  lance: [
    comboStep(0, "星矛 · 直刺", "按左键刺出磁轨星矛的第 1 段穿刺。"),
    comboStep(1, "星矛 · 二段", "趁连段未断，再按左键打出第 2 段直刺。"),
    comboStep(2, "星矛 · 重刺", "按左键打出第 3 段重刺，贯穿前方直线。", true),
    {
      id: "throw", title: "投掷 · 磁轨贯场",
      hint: "按 [T] 掷出贯穿全场的磁轨星矛（空手期间不能普通刺击）。",
      goal: () => "按 T 掷出星矛",
      setup(c) {
        const p = c.player; c.dojo._clearArena();
        p.slashCd = 0; p.vx = p.vy = 0;
        p.lanceThrow ||= { charge: 0, state: "held", x: 0, y: 0, vx: 0, vy: 0, angle: 0, stuckTimer: 0, hitSet: null, pierceHits: 0, kicksUsed: 0, pickedUp: false, autoReturned: false };
        Object.assign(p.lanceThrow, { charge: 0, state: "held", stuckTimer: 0, hitSet: null, pickedUp: false, autoReturned: false });
        c.state.ok = false;
      },
      check: c => c.player.lanceThrow?.state !== "held",
    },
    {
      id: "kick", title: "空手 · 星矛飞踢",
      hint: "星矛脱手期间按左键改用高速空手飞踢；若星矛已归手，先按 [T] 再掷出后左键踢击。",
      goal: () => "星矛脱手时按左键飞踢",
      setup(c) {
        const p = c.player; c.dojo._clearArena();
        const lt = p.lanceThrow ||= { charge: 0, state: "held", x: 0, y: 0, vx: 0, vy: 0, angle: 0, stuckTimer: 0, hitSet: null, pierceHits: 0, kicksUsed: 0, pickedUp: false, autoReturned: false };
        c.state.baseKicks = lt.kicksUsed || 0;
        p.slashCd = 0; p.vx = p.vy = 0;
        c.state.ok = false;
      },
      onEvent(c, type, d) {
        if (type !== "slash" || d.weapon?.id !== "lance" || d.attack.swapChain) return;
        if ((d.player?.lanceThrow?.kicksUsed || 0) > (c.state.baseKicks || 0)) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
  ],
  chakram: [
    comboStep(0, "相位刃 · 轻掷", "按左键掷出第 1 段穿透回旋刃。"),
    {
      id: "heavy", title: "相位刃 · 三环重掷",
      hint: "本轮直接来到第 3 段：按左键重掷，一次甩出 3 枚回旋刃。",
      goal: () => "第 3 段重掷出三环",
      setup(c) {
        const p = c.player; c.dojo._clearArena(); p.comboStep = 2; p.comboReset = 0.68; p.slashCd = 0; p.vx = p.vy = 0;
        c.state.ok = false;
      },
      onEvent(c, type, d) {
        if (type === "slash" && d.weapon?.id === "chakram" && !d.attack.swapChain && d.attack.isHeavy && d.attack.step === 2) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    {
      id: "graze", title: "擦弹 · 相位增环",
      hint: "贴近身边旋转的紫色弹幕，按空格冲刺擦过，触发子弹时间并多获得 1 枚同场光环。",
      goal: () => "冲刺擦弹 1 次",
      setup(c) {
        const p = c.player; c.dojo._clearArena();
        p.chakramMastery ||= { extraRings: 0, catchEmpowered: false, pendingBoost: false, caughtCount: 0, lastDamageMult: 1 };
        p.chakramMastery.extraRings = 0;
        p.dashes = p.maxDashes; p.slashCd = 0;
        c.state.ok = false; c.state.t = 0; c.state.grazed = false;
      },
      onEvent(c, type) { if (type === "dodge") c.state.grazed = true; },
      update(c, dt) {
        const p = c.player; c.state.t += dt;
        c.dojo._clearEnemyBullets();
        const a = c.state.t * 2.4;
        c.dojo._grazeBullet = { x: p.x + Math.cos(a) * 52, y: p.y + Math.sin(a) * 52, vx: 0, vy: 0, r: 10, dmg: 0, color: "#c084fc", friendly: false, gold: false, life: 999, angle: 0, dojoOrb: true };
        c.game.bullets.push(c.dojo._grazeBullet);
      },
      check: c => (c.player.chakramMastery?.extraRings || 0) >= 1 || !!c.state.grazed,
    },
    {
      id: "catch", title: "接环 · 增幅下一掷",
      hint: "站到金色回环的返回路线上，等它飞回身边时自动亲手接住，下一掷伤害 +40%。",
      goal: () => "亲手接住返回的回旋刃",
      setup(c) {
        const p = c.player; c.dojo._clearArena();
        p.chakramMastery ||= { extraRings: 0, catchEmpowered: false, pendingBoost: false, caughtCount: 0, lastDamageMult: 1 };
        c.state.baseCaught = p.chakramMastery.caughtCount || 0;
        c.state.ok = false; c.state.t = 0;
        c.dojo._spawnReturningChakram();
      },
      update(c, dt) {
        c.state.t += dt;
        const p = c.player, cm = p.chakramMastery;
        if (cm.catchEmpowered || (cm.caughtCount || 0) > c.state.baseCaught) { c.state.ok = true; return; }
        const ring = c.game.bullets.some(b => b.isChakram && b.friendly);
        if (!ring && c.state.t > 0.4) c.dojo._spawnReturningChakram();
      },
      check: c => !!c.state.ok || !!c.player.chakramMastery?.catchEmpowered || (c.player.chakramMastery?.caughtCount || 0) > c.state.baseCaught,
    },
    {
      id: "empowered", title: "增幅 · 强化回旋刃",
      hint: "接环增幅已生效（金色光环）：按左键掷出伤害 +40% 的强化回旋刃。",
      goal: () => "掷出接环增幅后的强化刃",
      setup(c) {
        const p = c.player; c.dojo._clearArena();
        p.slashCd = 0; p.comboStep = 0; p.comboReset = 0; p.vx = p.vy = 0;
        p.chakramMastery ||= { extraRings: 0, catchEmpowered: false, pendingBoost: false, caughtCount: 0, lastDamageMult: 1 };
        if (!p.chakramMastery.catchEmpowered) p.chakramMastery.catchEmpowered = true;
        c.state.ok = false;
      },
      onEvent(c, type, d) {
        if (type === "slash" && d.weapon?.id === "chakram" && !d.attack.swapChain && d.attack.damageMult >= 1.35) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
  ],
  anchor: [
    comboStep(0, "链锚 · 抡", "按左键抡出霜鲸锚第 1 段，短链横扫身前。"),
    comboStep(1, "链锚 · 甩", "趁连段未断再按左键甩出链条，第 2 段链更长、伤害更高。"),
    comboStep(2, "链锚 · 砸", "按左键打出第 3 段长链重砸，锚头砸地放出冰环。", true),
    {
      id: "stretch", title: "蓄链 · 放长链条",
      hint: "按住鼠标左键不放，链条会越放越长（链越长伤害越高），把链长拉伸到 1.4 以上。",
      goal: c => `链长 ${((c.player.anchorState?.stretch || 0) + 1).toFixed(2)} / 1.45`,
      setup(c) {
        const p = c.player; c.dojo._clearArena();
        p.comboStep = 0; p.comboReset = 0; p.slashCd = 0; p.vx = p.vy = 0;
        p.anchorState = { stretch: 0, holdTime: 0, chainLen: 1, maxChain: 1, step: 0, last: null, slams: 0 };
        c.state.ok = false;
      },
      check: c => (c.player.anchorState?.stretch || 0) >= 0.45,
    },
    {
      id: "long-slam", title: "长链 · 霜鲸重砸",
      hint: "链条已经放长：按左键打出长链「砸」，感受链长带来的伤害加成。",
      goal: () => "用链长≥1.8 的重砸命中",
      setup(c) {
        const p = c.player; c.dojo._clearArena();
        p.comboStep = 2; p.comboReset = 0.68; p.slashCd = 0; p.vx = p.vy = 0;
        p.anchorState ||= { stretch: 0, holdTime: 0, chainLen: 1, maxChain: 1, step: 0, last: null, slams: 0 };
        p.anchorState.stretch = 0.8; p.anchorState.chainLen = 1;
        c.dojo._spawnTargets(1, { anchor: true, dist: 120 });
        c.state.ok = false;
      },
      onEvent(c, type, d) {
        if (type === "slash" && d.weapon?.id === "anchor" && !d.attack.swapChain && d.attack.isHeavy && (d.attack.anchorChainLen || 0) >= 1.8) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
  ],
  gauntlets: [
    comboStep(0, "重拳 · 起手", "按左键轰出裂星重拳的第 1 段。"),
    comboStep(1, "重拳 · 二连", "趁连段未断，再按左键打出第 2 段重拳。"),
    comboStep(2, "重拳 · 火箭三段", "按左键打出第 3 段火箭重拳，冲击范围更大。", true),
    {
      id: "ki", title: "蓄劲 · 连续命中",
      hint: "对周围 3 个木桩连续命中，把拳劲攒到 5 格（命中越多攒得越快）。",
      goal: c => `拳劲 ${Math.min(10, c.player.gauntletFury?.ki || 0)} / 5`,
      setup(c) {
        const p = c.player; c.dojo._clearArena();
        p.comboStep = 0; p.comboReset = 0; p.slashCd = 0; p.vx = p.vy = 0;
        p.gauntletFury = { ki: 0, maxKi: 10, decayTimer: 5, waves: [], detonations: 0, inWaveDmg: false };
        c.dojo._spawnTargets(3, { anchor: true, dist: 60, spread: 0.4 });
        c.state.ok = false;
      },
      check: c => (c.player.gauntletFury?.ki || 0) >= 5 || (c.player.gauntletFury?.detonations || 0) > 0,
    },
    {
      id: "burst", title: "爆气 · 裂星冲击波",
      hint: "继续连续命中打满 10 格拳劲，再按右键放出裂星冲击波，把整排敌人推着走。",
      goal: c => `拳劲 ${Math.min(10, c.player.gauntletFury?.ki || 0)} / 10`,
      setup(c) {
        const p = c.player; c.dojo._clearArena(); p.slashCd = 0;
        p.gauntletFury ||= { ki: 0, maxKi: 10, decayTimer: 5, waves: [], detonations: 0, inWaveDmg: false };
        c.state.baseDet = p.gauntletFury.detonations || 0;
        if ((p.gauntletFury.ki || 0) === 0) p.gauntletFury.ki = 5;
        p.gauntletFury.decayTimer = 5;
        c.dojo._spawnTargets(3, { anchor: true, dist: 60, spread: 0.4 });
        c.state.ok = false;
      },
      check: c => (c.player.gauntletFury?.detonations || 0) > (c.state.baseDet || 0) || (c.player.gauntletFury?.waves?.length || 0) > 0,
    },
  ],
  bow: [
    {
      id: "draw-shot", title: "拉弓 · 松弦",
      hint: "按住鼠标左键拉弓蓄弦（不必拉满），松开左键射出一支冰弦箭。",
      goal: () => "松开左键射出冰弦箭",
      setup(c) {
        c.dojo._clearArena(); c.player.vx = c.player.vy = 0;
        c.player.bowState = { drawing: false, drawTime: 0, drawId: 0, shots: 0, perfectShots: 0, shotLog: [], drawLog: [], last: null, nextId: 1, lastSpawnX: 0, lastSpawnY: 0 };
        c.game.lastBowShot = null;
        c.state.ok = false;
      },
      onEvent(c, type, d) {
        if (type === "bow:shot" && d.weapon?.id === "bow") c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    {
      id: "full-draw", title: "满弦 · 箭更快",
      hint: "按住左键把弓弦拉满（至少 0.8 秒）再松手：弦越满，箭越快、伤害越高。",
      goal: () => "松手时蓄弦 ≥ 80%",
      setup(c) {
        c.dojo._clearArena(); c.player.vx = c.player.vy = 0;
        c.player.bowState = { drawing: false, drawTime: 0, drawId: 0, shots: 0, perfectShots: 0, shotLog: [], drawLog: [], last: null, nextId: 1, lastSpawnX: 0, lastSpawnY: 0 };
        c.game.lastBowShot = null;
        c.state.ok = false;
      },
      onEvent(c, type, d) {
        if (type === "bow:shot" && d.weapon?.id === "bow" && (d.shot?.ratio || 0) >= 0.8) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    {
      id: "perfect", title: "完美箭 · 伤害翻倍",
      hint: "在弓弦拉满的一瞬间松手（弦满后的 0.22 秒内）射出完美冰弦箭：伤害翻倍并穿透！",
      goal: () => "射出完美冰弦箭",
      setup(c) {
        c.dojo._clearArena(); c.player.vx = c.player.vy = 0;
        c.player.bowState = { drawing: false, drawTime: 0, drawId: 0, shots: 0, perfectShots: 0, shotLog: [], drawLog: [], last: null, nextId: 1, lastSpawnX: 0, lastSpawnY: 0 };
        c.game.lastBowShot = null;
        c.state.ok = false;
      },
      onEvent(c, type, d) {
        if (type === "bow:shot" && d.weapon?.id === "bow" && d.shot?.perfect) c.state.ok = true;
      },
      check: c => !!c.state.ok,
    },
    {
      id: "pierce-2", title: "完美穿透 · 一箭双雕",
      hint: "前方两个木桩排成一线：拉满瞬间松手射出完美箭，一箭穿透两个木桩。",
      goal: () => "完美箭命中 ≥2 个木桩",
      setup(c) {
        c.dojo._clearArena(); const p = c.player; p.vx = p.vy = 0;
        p.bowState = { drawing: false, drawTime: 0, drawId: 0, shots: 0, perfectShots: 0, shotLog: [], drawLog: [], last: null, nextId: 1, lastSpawnX: 0, lastSpawnY: 0 };
        c.game.lastBowShot = null;
        c.dojo._spawnTargets(2, { anchor: false });
        const a = p.aimAngle;
        c.dojo.targets[0].x = p.x + Math.cos(a) * 135; c.dojo.targets[0].y = p.y + Math.sin(a) * 135;
        c.dojo.targets[1].x = p.x + Math.cos(a) * 255; c.dojo.targets[1].y = p.y + Math.sin(a) * 255;
        c.dojo._targetAnchor = { anchor: false };
        c.state.ok = false;
      },
      check(c) {
        const sh = c.game.lastBowShot;
        return !!(sh?.perfect && sh.arrow?.hitSet && sh.arrow.hitSet.size >= 2);
      },
    },
    {
      id: "pierce-3", title: "完美连穿 · 三连冰箭",
      hint: "三个木桩排成一线：拉满瞬间松手射出完美箭，一次穿透全部 3 个木桩。",
      goal: () => "完美箭命中 ≥3 个木桩",
      setup(c) {
        c.dojo._clearArena(); const p = c.player; p.vx = p.vy = 0;
        p.bowState = { drawing: false, drawTime: 0, drawId: 0, shots: 0, perfectShots: 0, shotLog: [], drawLog: [], last: null, nextId: 1, lastSpawnX: 0, lastSpawnY: 0 };
        c.game.lastBowShot = null;
        c.dojo._spawnTargets(3, { anchor: false });
        const a = p.aimAngle;
        [110, 185, 260].forEach((dist, i) => { c.dojo.targets[i].x = p.x + Math.cos(a) * dist; c.dojo.targets[i].y = p.y + Math.sin(a) * dist; });
        c.dojo._targetAnchor = { anchor: false };
        c.state.ok = false;
      },
      check(c) {
        const sh = c.game.lastBowShot;
        return !!(sh?.perfect && sh.arrow?.hitSet && sh.arrow.hitSet.size >= 3);
      },
    },
  ],
  hammer: HAMMER_BASE_DOJO_STEPS,
  chainsaw: CHAINSAW_BASE_DOJO_STEPS,
  whipsword: [
    comboStep(0, "链刃 · 甩", "按鼠标左键，把链刃甩出去。"),
    rangedStep("tip", "链刃 · 用刀尖打", "站远一点再甩，让最末那一截打中木桩。贴得太近就没力。", "刀尖打中木桩", { "whip:tip": () => true }, 128),
    comboStep(3, "链刃 · 绕身一圈", "连甩四下，第四下绕着自己抽一整圈，它最重。", true),
    rangedStep("tie", "缠 · 捆住他", "对准远处的木桩按右键，甩链子缠住它。缠着的时候，怎么打都算刀尖。", "缠住木桩", { right: () => true }, 210),
    rangedStep("swing", "荡 · 切到背后", "缠住以后再按一次右键，拽着链子荡过去，从它身上切过，落在它背后。", "荡过去一次", { "whip:swing": () => true }, 210, false),
  ],
  flyswords: [
    rangedStep("cast", "飞剑 · 射一把", "对着木桩点一下左键，射出一把剑，它会插在木桩上。", "射中木桩", { hit: d => d.cause?.sword }),
    rangedStep("last", "飞剑 · 六把放完", "按住左键别松，把六把剑都射出去。最后一把最重。", "射出最后一把", { slash: d => d.attack.isHeavy }),
    rangedStep("recall", "收剑 · 再扫一遍", "先射出几把剑，再按右键收回来。剑飞回来的路上，碰到的人都再挨一下。", "用收回来的剑打中木桩", { hit: d => d.cause?.back }),
    rangedStep("pull", "合击 · 四把一起拔", "把四把以上的剑插在同一个木桩上，再按右键一起拔出来。", "四把剑从一个木桩身上过", { "swords:pull": () => true }),
    rangedStep("ring", "剑幕 · 绕身一圈", "靠近木桩按右键。没放出去的剑会绕着你扫一圈，把人推开；敌人正要出手时扫到，就是看破。", "绕身扫到木桩", { right: () => true }, 74),
  ],
  pistols: [
    rangedStep("tap", "双铳 · 点射", "对着木桩点一下左键，开一枪。点着打、按住打都行。", "开一枪", { slash: () => true }),
    rangedStep("empty", "双铳 · 打空弹匣", "按住左键别松，把六发打完。最后一发两枪齐放，最重。", "打出最后一发", { slash: d => d.attack.isHeavy }),
    rangedStep("blast", "轰退 · 贴脸一枪", "靠近木桩按右键，贴脸轰一枪，人会往后滑一步。敌人正要出手时轰，就是看破。", "轰到木桩", { right: () => true }, 80),
    rangedStep("reload", "换弹 · 掐准", "按右键轰一枪会开始换弹。看脚下的圈，走到金色那一段再按一次右键，立刻装好。", "掐准一次", { "gun:hot": () => true }, 80),
    rangedStep("mark", "标记 · 穿过去再打", "朝木桩冲刺穿过去，它头上会亮一颗星。再开枪打中它，星就炸了。", "打炸一颗星", { "gun:burst": () => true }, 120, false),
  ],
  bulwark: [
    comboStep(0, "巨盾 · 顶", "按鼠标左键，整个人顶着盾撞出去。"),
    comboStep(2, "巨盾 · 掀、砸", "趁连段未断，再连点两下：先从下往上掀到头顶，再砸到地上，砸最重。", true),
    {
      id: "plant", title: "顿盾 · 镇住他",
      hint: "靠近木桩按一下右键，把盾往地上一顿。敌人正要出手时顿下去，就是看破。",
      goal: () => "用顿盾碰到木桩",
      setup(c) { const p = c.player; c.dojo._clearArena(); p.slashCd = 0; p.vx = p.vy = 0; p.wall = null; c.dojo._spawnTargets(1, { anchor: true, dist: 78 }); c.state.ok = false; },
      onEvent(c, type) { if (type === "right") c.state.ok = true; },
      check: c => !!c.state.ok,
    },
    {
      id: "hold", title: "架盾 · 站得住",
      hint: "按住右键别松，把盾架在身前一秒。正面都挡得住，可是走得慢、转身也慢。",
      goal: c => `架盾 ${Math.min(1, c.player.guard?.up ? c.player.guard.held : 0).toFixed(1)} / 1 秒`,
      setup(c) { const p = c.player; c.dojo._clearArena(); p.slashCd = 0; p.vx = p.vy = 0; p.guard = null; c.dojo._spawnTargets(1, { anchor: true, dist: 100 }); },
      check: c => !!c.player.guard?.up && c.player.guard.held >= 1,
    },
    {
      id: "charge", title: "冲撞 · 顶着盾冲",
      hint: "按住右键架着盾别松，再点一下左键，顶着盾往前冲。要花三分之一的防御值。",
      goal: () => "架着盾冲撞一次",
      setup(c) { const p = c.player; c.dojo._clearArena(); p.slashCd = 0; p.vx = p.vy = 0; p.guard = null; p.wall = null; c.dojo._spawnTargets(1, { anchor: false, dist: 150 }); c.state.ok = false; },
      onEvent(c, type, d) { if (type === "slash" && d.attack.charge) c.state.ok = true; },
      check: c => !!c.state.ok,
    },
  ],
  swordshield: [
    comboStep(0, "剑盾 · 直刺", "按鼠标左键，从盾边上刺出第 1 剑。"),
    comboStep(1, "剑盾 · 再刺", "趁连段未断，再点一下左键，跟上第 2 剑。"),
    comboStep(2, "剑盾 · 盾拍", "再点一下，第 3 下用盾缘横拍，它最重。", true),
    {
      id: "bash", title: "盾击 · 撞上去",
      hint: "靠近木桩按一下右键，举盾往前一撞。敌人正要出手时撞上去，就是看破。",
      goal: () => "用盾击撞到木桩",
      setup(c) { const p = c.player; c.dojo._clearArena(); p.slashCd = 0; p.vx = p.vy = 0; p.bash = null; c.dojo._spawnTargets(1, { anchor: true, dist: 70 }); c.state.ok = false; },
      onEvent(c, type) { if (type === "right") c.state.ok = true; },
      check: c => !!c.state.ok,
    },
    {
      id: "stab", title: "举盾 · 盾后刺",
      hint: "按住右键举着盾别松，再点左键从盾后面刺。刺两下。",
      goal: c => `盾后刺 ${Math.min(2, c.state.stabs || 0)} / 2`,
      setup(c) { const p = c.player; c.dojo._clearArena(); p.slashCd = 0; p.vx = p.vy = 0; p.guard = null; c.dojo._spawnTargets(1, { anchor: true, dist: 76 }); c.state.stabs = 0; },
      onEvent(c, type, d) { if (type === "slash" && d.attack.guarded) c.state.stabs++; },
      check: c => c.state.stabs >= 2,
    },
  ],
  greatsword: [
    comboStep(0, "巨剑 · 横扫", "按鼠标左键，抡出断江巨剑的第 1 段横扫。点一下就松手。"),
    comboStep(1, "巨剑 · 反撩", "趁连段未断，再点一下左键反撩回来。"),
    comboStep(2, "巨剑 · 竖劈", "再点一下，打出第 3 段竖劈。它窄，但是最重。", true),
    {
      id: "heave", title: "蓄满 · 断江",
      hint: "按住左键不放：挥完一刀就开始蓄力。等剑光变白（三级）再松手，别拖太久，拖久了会散。",
      goal: c => `蓄力 ${c.player.heave?.level || 0} / 3`,
      setup(c) { const p = c.player; c.dojo._clearArena(); p.comboStep = 0; p.comboReset = 0; p.slashCd = 0; p.vx = p.vy = 0; p.heave = null; c.dojo._spawnTargets(1, { anchor: true, dist: 100 }); c.state.ok = false; },
      onEvent(c, type, d) { if (type === "slash" && d.weapon?.id === "greatsword" && d.attack.heave >= 3) c.state.ok = true; },
      check: c => !!c.state.ok,
    },
    {
      id: "ram", title: "肩撞 · 贴上去",
      hint: "对着木桩按右键，一肩撞过去。撞出去的一瞬挨打只算一半，蓄着的力也不会断。",
      goal: () => "用肩撞撞到木桩",
      setup(c) { const p = c.player; c.dojo._clearArena(); p.slashCd = 0; p.vx = p.vy = 0; p.heave = null; c.dojo._spawnTargets(1, { anchor: false, dist: 130 }); c.state.ok = false; },
      onEvent(c, type) { if (type === "right") c.state.ok = true; },
      check: c => !!c.state.ok,
    },
  ],
};

// 修正 katana 居合步骤：记录进入本步时的 lastDraw 基线（避免上一轮拔刀残留）
WEAPON_DOJO_STEPS.katana[3].setup = ((orig) => function (c) {
  orig(c);
  c.state.baseDraw = c.player.iaijutsu?.lastDraw ?? -1;
})(WEAPON_DOJO_STEPS.katana[3].setup);

export class WeaponDojo {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.completed = false;
    this.weaponId = "katana";
    this.weaponName = "星光太刀";
    this.stepIndex = 0;
    this.steps = [];
    this.elapsedMs = 0;
    this.stepState = {};
    this.targets = [];
    this.routeId = null;
    this._pendingRouteId = null;
    this.bowRouteId = null;
    this._pendingBowRouteId = null;
    this.hammerRouteId = null;
    this._pendingHammerRouteId = null;
    this.chainsawRouteId = null;
    this._pendingChainsawRouteId = null;
    this.data = this._load();
    this.lastResult = null;
    this._starting = false;
    this._originArmory = false;
    this.prevWeaponId = null;
    this.card = document.getElementById("weapon-dojo-card");
    this.overlay = document.getElementById("weapon-dojo-overlay");
    this.grid = document.getElementById("dojo-grid");
    this._bindUi();
    this._hookLoop();
    if (typeof window !== "undefined") window.__STARBLADE_DOJO__ = this;
  }
  _load() {
    try {
      const raw = localStorage.getItem(DOJO_SAVE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return { bestMs: { ...(parsed.bestMs || {}) }, clears: { ...(parsed.clears || {}) }, updatedAt: parsed.updatedAt || 0 };
    } catch { return { bestMs: {}, clears: {}, updatedAt: 0 }; }
  }
  _save() {
    try { localStorage.setItem(DOJO_SAVE_KEY, JSON.stringify(this.data)); } catch {}
  }
  getBest(weaponId) {
    const v = this.data.bestMs?.[weaponId];
    return Number.isFinite(v) ? v : null;
  }
  _bindUi() {
    document.getElementById("btn-weapon-dojo")?.addEventListener("click", () => {
      document.getElementById("armory-overlay")?.classList.add("hidden");
      this.openMenu(true);
    });
    const closeDojo = () => {
      this.closeMenu();
      if (!this._originArmory) return;
      document.getElementById("armory-overlay")?.classList.remove("hidden");
      document.getElementById("btn-weapon-dojo")?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", e => {
      if (e.code !== "Escape" || !this.overlay || this.overlay.classList.contains("hidden")) return;
      e.preventDefault(); e.stopImmediatePropagation(); // 只关道场这一层，底下的工坊、暂停都不跟着动
      if (!e.repeat) closeDojo();
    }, true);
    document.getElementById("dojo-close")?.addEventListener("click", closeDojo);
    document.getElementById("dojo-x")?.addEventListener("click", closeDojo);
    this.grid?.addEventListener("click", e => {
      const routeSel = e.target?.closest?.("[data-anchor-route-select]");
      if (routeSel) { anchorRouteStore.setActive(routeSel.dataset.anchorRouteSelect); this._renderOverlay(); return; }
      const routeBtn = e.target?.closest?.("[data-dojo-start-route]");
      if (routeBtn) { this.startAnchorRoute(routeBtn.dataset.dojoStartRoute); return; }
      const bowSel = e.target?.closest?.("[data-bow-route-select]");
      if (bowSel) { bowRouteStore.setActive(bowSel.dataset.bowRouteSelect); this._renderOverlay(); return; }
      const bowBtn = e.target?.closest?.("[data-dojo-start-bow-route]");
      if (bowBtn) { this.startBowRoute(bowBtn.dataset.dojoStartBowRoute); return; }
      const hammerSel = e.target?.closest?.("[data-hammer-route-select]");
      if (hammerSel) { hammerRouteStore.setActive(hammerSel.dataset.hammerRouteSelect); this._renderOverlay(); return; }
      const hammerBtn = e.target?.closest?.("[data-dojo-start-hammer-route]");
      if (hammerBtn) { this.startHammerRoute(hammerBtn.dataset.dojoStartHammerRoute); return; }
      const chainsawSel = e.target?.closest?.("[data-chainsaw-route-select]");
      if (chainsawSel) { chainsawRouteStore.setActive(chainsawSel.dataset.chainsawRouteSelect); this._renderOverlay(); return; }
      const chainsawBtn = e.target?.closest?.("[data-dojo-start-chainsaw-route]");
      if (chainsawBtn) { this.startChainsawRoute(chainsawBtn.dataset.dojoStartChainsawRoute); return; }
      const btn = e.target?.closest?.("[data-dojo-start]");
      if (btn) this.startWeapon(btn.dataset.dojoStart);
    });
  }
  openMenu(fromArmory = false) {
    this._originArmory = !!fromArmory;
    this._renderOverlay();
    this.overlay?.classList.remove("hidden");
  }
  closeMenu() { this.overlay?.classList.add("hidden"); }
  _renderOverlay() {
    if (!this.grid) return;
    const own = ownWeapons(this.game), cleared = own.filter(w => this.getBest(w.id) != null).length;
    const sum = document.getElementById("dojo-summary");
    if (sum) sum.textContent = `${cleared} / ${own.length} 已通关`;
    this.grid.innerHTML = own.map(w => {
      const best = this.getBest(w.id);
      const steps = WEAPON_DOJO_STEPS[w.id] || [];
      const routeHtml = w.id === "anchor" ? `<div class="dojo-routes">${ANCHOR_ROUTES.map(r => {
        const active = anchorRouteStore.getActiveId() === r.id;
        const rbest = anchorRouteStore.getBest(r.id);
        return `<div class="dojo-route-row" data-route-row="${r.id}" style="--rc:${r.color}">
          <div class="dojo-route-head"><span class="dojo-route-name">${r.name}</span><span class="dojo-route-tag">${r.tag}</span><span class="dojo-route-best ${rbest != null ? "" : "none"}" id="dojo-route-best-${r.id}">${rbest != null ? "最快 " + formatDojoTime(rbest) : "尚未通关"}</span></div>
          <div class="dojo-route-desc">${r.desc}</div>
          <div class="dojo-route-actions">
            <button type="button" class="dojo-route-select${active ? " active" : ""}" data-anchor-route-select="${r.id}">${active ? "当前路线" : "选用"}</button>
            <button type="button" class="dojo-route-train" data-dojo-start-route="${r.id}">五步教学</button>
          </div>
        </div>`;
      }).join("")}</div>` : "";
      const bowRouteHtml = w.id === "bow" ? `<div class="dojo-routes">${BOW_ROUTES.map(r => {
        const active = bowRouteStore.getActiveId() === r.id;
        const rbest = bowRouteStore.getBest(r.id);
        return `<div class="dojo-route-row" data-bow-route-row="${r.id}" style="--rc:${r.color}">
          <div class="dojo-route-head"><span class="dojo-route-name">${r.name}</span><span class="dojo-route-tag">${r.tag}</span><span class="dojo-route-best ${rbest != null ? "" : "none"}" id="dojo-bow-route-best-${r.id}">${rbest != null ? "最快 " + formatDojoTime(rbest) : "尚未通关"}</span></div>
          <div class="dojo-route-desc">${r.desc}</div>
          <div class="dojo-route-actions">
            <button type="button" class="dojo-route-select${active ? " active" : ""}" data-bow-route-select="${r.id}">${active ? "当前路线" : "选用"}</button>
            <button type="button" class="dojo-route-train" data-dojo-start-bow-route="${r.id}">五步教学</button>
          </div>
        </div>`;
      }).join("")}</div>` : "";
      const hammerRouteHtml = w.id === "hammer" ? `<div class="dojo-routes">${HAMMER_ROUTES.map(r => {
        const active = hammerRouteStore.getActiveId() === r.id;
        const rbest = hammerRouteStore.getBest(r.id);
        return `<div class="dojo-route-row" data-hammer-route-row="${r.id}" style="--rc:${r.color}">
          <div class="dojo-route-head"><span class="dojo-route-name">${r.name}</span><span class="dojo-route-tag">${r.tag}</span><span class="dojo-route-best ${rbest != null ? "" : "none"}" id="dojo-hammer-route-best-${r.id}">${rbest != null ? "最快 " + formatDojoTime(rbest) : "尚未通关"}</span></div>
          <div class="dojo-route-desc">${r.desc}</div>
          <div class="dojo-route-actions">
            <button type="button" class="dojo-route-select${active ? " active" : ""}" data-hammer-route-select="${r.id}">${active ? "当前路线" : "选用"}</button>
            <button type="button" class="dojo-route-train" data-dojo-start-hammer-route="${r.id}">五步教学</button>
          </div>
        </div>`;
      }).join("")}</div>` : "";
      const chainsawRouteHtml = w.id === "chainsaw" ? `<div class="dojo-routes">${CHAINSAW_ROUTES.map(r => {
        const active = chainsawRouteStore.getActiveId() === r.id;
        const rbest = chainsawRouteStore.getBest(r.id);
        return `<div class="dojo-route-row" data-chainsaw-route-row="${r.id}" style="--rc:${r.color}">
          <div class="dojo-route-head"><span class="dojo-route-name">${r.name}</span><span class="dojo-route-tag">${r.tag}</span><span class="dojo-route-best ${rbest != null ? "" : "none"}" id="dojo-chainsaw-route-best-${r.id}">${rbest != null ? "最快 " + formatDojoTime(rbest) : "尚未通关"}</span></div>
          <div class="dojo-route-desc">${r.desc}</div>
          <div class="dojo-route-actions">
            <button type="button" class="dojo-route-select${active ? " active" : ""}" data-chainsaw-route-select="${r.id}">${active ? "当前路线" : "选用"}</button>
            <button type="button" class="dojo-route-train" data-dojo-start-chainsaw-route="${r.id}">五步教学</button>
          </div>
        </div>`;
      }).join("")}</div>` : "";
      return `<article class="dojo-weapon-card" data-weapon="${w.id}" style="--wc:${w.color}">
        <div class="dojo-weapon-head"><span class="dojo-weapon-name">${w.name}</span><span class="dojo-weapon-tag">${w.tag || "五步连招"}</span></div>
        <ol class="dojo-steps">${steps.map(s => `<li>${s.title}</li>`).join("")}</ol>
        <div class="dojo-weapon-foot">
          <span class="dojo-best ${best != null ? "" : "none"}" id="dojo-best-${w.id}">${best != null ? "最快 " + formatDojoTime(best) : "尚未通关"}</span>
          <button type="button" class="dojo-start-btn" data-dojo-start="${w.id}">开始训练</button>
        </div>
        ${routeHtml}${bowRouteHtml}${hammerRouteHtml}${chainsawRouteHtml}
      </article>`;
    }).join("");
  }
  _hookLoop() {
    const g = this.game;
    if (g.__SBDOJO_HOOKED__ || !g.events?.on) return;
    g.__SBDOJO_HOOKED__ = true;
    g.events.on("step", ({ realDt }) => { if (this.active) this.update(realDt); });
    g.events.on("draw", ({ ctx, isBloom }) => { if (this.active && !isBloom && !this.completed) this.drawGuides(ctx); });
    g.events.on("start", () => { if (!this._starting && this.active) this.stop(false, false); });
    g.events.on("title", () => { if (this.active) this.stop(false, false); });
    for (const type of ["slash", "hit", "parry", "right", "whip:tip", "whip:swing", "swords:pull", "gun:hot", "gun:burst", "dodge", "swapchain", "bow:shot", "bow:perfect", "bow:embed", "bow:kick", "bow:trap", "bow:slide", "bow:slide_end", "bow:type", "bow:hook", "bow:return", "bow:counter", "bow:counter_volley", "hammer:slam", "hammer:forge", "hammer:anvilDrop", "hammer:anvilPickup", "hammer:anvilThrow", "hammer:grazeCounter", "hammer:grazeCounterImpact", "hammer:aftershock", "hammer:throw", "hammer:throw_catch", "hammer:enchant", "hammer:enchant_hit", "chainsaw:tick", "chainsaw:fuel_refill", "chainsaw:fuel_empty", "chainsaw:blunt", "chainsaw:wall_slide", "chainsaw:wall_spark_hit", "chainsaw:graze_throw", "chainsaw:graze_catch", "chainsaw:overload_start", "chainsaw:overload_burst", "chainsaw:dual_shear", "chainsaw:butcher_exec", "chainsaw:butcher_rush", "chainsaw:butcher_dash"]) {
      g.events.on(type, data => { if (this.active && !this.completed) this._onGameEvent(type, data); });
    }
  }
  startAnchorRoute(routeId) {
    if (!ANCHOR_ROUTE_BY_ID[routeId]) return false;
    anchorRouteStore.setActive(routeId);
    this._pendingRouteId = routeId;
    return this.startWeapon("anchor");
  }
  startBowRoute(routeId) {
    if (!BOW_ROUTE_BY_ID[routeId]) return false;
    bowRouteStore.setActive(routeId);
    this._pendingBowRouteId = routeId;
    return this.startWeapon("bow");
  }
  startHammerRoute(routeId) {
    if (!HAMMER_ROUTE_BY_ID[routeId]) return false;
    hammerRouteStore.setActive(routeId);
    this._pendingHammerRouteId = routeId;
    return this.startWeapon("hammer");
  }
  startChainsawRoute(routeId) {
    if (!CHAINSAW_ROUTE_BY_ID[routeId]) return false;
    chainsawRouteStore.setActive(routeId);
    this._pendingChainsawRouteId = routeId;
    return this.startWeapon("chainsaw");
  }
  startWeapon(id) {
    const w = WEAPONS.find(x => x.id === id);
    if (!w) return false;
    const g = this.game;
    if (!this.prevWeaponId) this.prevWeaponId = g.meta?.data?.selectedWeapon || g.weapon?.id || "katana";
    this.routeId = (id === "anchor" && this._pendingRouteId) ? this._pendingRouteId : null;
    this._pendingRouteId = null;
    this.bowRouteId = (id === "bow" && this._pendingBowRouteId) ? this._pendingBowRouteId : null;
    this._pendingBowRouteId = null;
    this.hammerRouteId = (id === "hammer" && this._pendingHammerRouteId) ? this._pendingHammerRouteId : null;
    this._pendingHammerRouteId = null;
    this.chainsawRouteId = (id === "chainsaw" && this._pendingChainsawRouteId) ? this._pendingChainsawRouteId : null;
    this._pendingChainsawRouteId = null;
    this.steps = this.routeId ? ANCHOR_ROUTE_STEPS[this.routeId] : this.bowRouteId ? BOW_ROUTE_STEPS[this.bowRouteId] : this.hammerRouteId ? HAMMER_ROUTE_STEPS[this.hammerRouteId] : this.chainsawRouteId ? CHAINSAW_ROUTE_STEPS[this.chainsawRouteId] : (WEAPON_DOJO_STEPS[id] || []);
    this._starting = true;
    try {
      window.__STARBLADE_TUTORIAL__?.stop?.(false);
      window.__STARBLADE_HORDE__?.stop?.(false);
      window.__STARBLADE_BOSSRUSH__?.abort?.();
    } catch {}
    this.weaponId = w.id; this.weaponName = w.name;
    this.overlay?.classList.add("hidden");
    document.getElementById("armory-overlay")?.classList.add("hidden");
    g.startRun(true);
    g.sandbox = true;
    g.selectWeapon(w.id);
    document.getElementById("sandbox-bar")?.classList.add("hidden");
    this.active = true; this.completed = false;
    this.elapsedMs = 0; this.stepIndex = 0; this.targets = []; this.lastResult = null;
    this._grazeBullet = null;
    const p = g.player;
    if (p) {
      p.hp = p.maxHp; p.invuln = 1e9; p.vx = p.vy = 0;
      p.x = g.arenaW * 0.42; p.y = g.arenaH * 0.52; p.aimAngle = 0;
    }
    this._starting = false;
    this._enterStep(0);
    this.card?.classList.remove("hidden");
    this.card?.classList.add("show");
  }
  restartAttempt() {
    if (!this.weaponId) return;
    if (this.routeId) { const r = this.routeId; this._pendingRouteId = r; this.startWeapon("anchor"); }
    else if (this.bowRouteId) { const r = this.bowRouteId; this._pendingBowRouteId = r; this.startWeapon("bow"); }
    else if (this.hammerRouteId) { const r = this.hammerRouteId; this._pendingHammerRouteId = r; this.startWeapon("hammer"); }
    else if (this.chainsawRouteId) { const r = this.chainsawRouteId; this._pendingChainsawRouteId = r; this.startWeapon("chainsaw"); }
    else this.startWeapon(this.weaponId);
  }
  stop(returnHome = true, restore = true) {
    const g = this.game;
    this.active = false; this.completed = false;
    this.card?.classList.remove("show");
    this.card?.classList.add("hidden");
    this.targets = []; this._grazeBullet = null;
    if (restore && this.prevWeaponId) {
      const prev = this.prevWeaponId; this.prevWeaponId = null;
      if (g.meta?.data?.selectedWeapon !== prev) { try { g.selectWeapon(prev); } catch {} }
    }
    if (returnHome) g.returnToTitle();
  }
  _makeCtx() {
    return { game: this.game, player: this.game.player, weapon: this.game.weapon, dojo: this, state: this.stepState, step: this.steps[this.stepIndex] };
  }
  _enterStep(idx) {
    const list = this.steps && this.steps.length ? this.steps : (this.routeId ? ANCHOR_ROUTE_STEPS[this.routeId] : this.bowRouteId ? BOW_ROUTE_STEPS[this.bowRouteId] : this.hammerRouteId ? HAMMER_ROUTE_STEPS[this.hammerRouteId] : this.chainsawRouteId ? CHAINSAW_ROUTE_STEPS[this.chainsawRouteId] : WEAPON_DOJO_STEPS[this.weaponId]) || [];
    this.steps = list;
    if (idx >= list.length) { this._finishAttempt(); return; }
    this.stepIndex = idx;
    this.stepState = {};
    this._makeCtx();
    const step = list[idx];
    try { step.setup?.(this._makeCtx()); } catch (e) { console.warn("dojo setup", e); }
    this._renderCard();
    this._syncCard();
    const g = this.game, p = g.player;
    if (p) { p.hp = p.maxHp; p.invuln = 1e9; }
    g.audio?.playUpgradePick?.();
    g.vfx?.addRing?.(p.x, p.y, 112, g.weapon?.color || "#38f2ff", 5, 0.3);
    g.vfx?.addText?.(p.x, p.y - 52, step.title, g.weapon?.color || "#38f2ff", 20, -40, 0.9);
  }
  _nextStep() {
    if (this.completed) return;
    const g = this.game;
    g.audio?.playPickup?.(true);
    g.vfx?.addRing?.(g.player.x, g.player.y, 96, "#1ed760", 5, 0.28);
    if (this.stepIndex + 1 >= this.steps.length) this._finishAttempt();
    else this._enterStep(this.stepIndex + 1);
  }
  _finishAttempt() {
    const g = this.game;
    this.completed = true;
    this.stepIndex = this.steps.length;
    this._clearArena();
    const ms = Math.max(1, Math.round(this.elapsedMs));
    let res;
    if (this.routeId) {
      res = anchorRouteStore.record(this.routeId, ms);
      this.lastResult = { ...res, weaponId: this.weaponId, weaponName: this.weaponName, routeId: this.routeId, routeName: ANCHOR_ROUTE_BY_ID[this.routeId]?.name || this.routeId, elapsedMs: ms };
    } else if (this.bowRouteId) {
      res = bowRouteStore.record(this.bowRouteId, ms);
      this.lastResult = { ...res, weaponId: this.weaponId, weaponName: this.weaponName, routeId: this.bowRouteId, routeName: BOW_ROUTE_BY_ID[this.bowRouteId]?.name || this.bowRouteId, elapsedMs: ms };
    } else if (this.hammerRouteId) {
      res = hammerRouteStore.record(this.hammerRouteId, ms);
      this.lastResult = { ...res, weaponId: this.weaponId, weaponName: this.weaponName, routeId: this.hammerRouteId, routeName: HAMMER_ROUTE_BY_ID[this.hammerRouteId]?.name || this.hammerRouteId, elapsedMs: ms };
    } else if (this.chainsawRouteId) {
      res = chainsawRouteStore.record(this.chainsawRouteId, ms);
      this.lastResult = { ...res, weaponId: this.weaponId, weaponName: this.weaponName, routeId: this.chainsawRouteId, routeName: CHAINSAW_ROUTE_BY_ID[this.chainsawRouteId]?.name || this.chainsawRouteId, elapsedMs: ms };
    } else {
      res = recordDojoTime(this.data, this.weaponId, ms);
      this.lastResult = { ...res, weaponId: this.weaponId, weaponName: this.weaponName, elapsedMs: ms };
      this._save();
    }
    this._renderOverlay();
    g.audio?.playSynergy?.();
    g.vfx?.addFlash?.("#1ed760", 0.32, 0.2);
    g.vfx?.addRing?.(g.player.x, g.player.y, 240, "#1ed760", 8, 0.5);
    this._renderResultCard();
  }
  _attemptBest() {
    if (this.routeId) return anchorRouteStore.getBest(this.routeId);
    if (this.bowRouteId) return bowRouteStore.getBest(this.bowRouteId);
    if (this.hammerRouteId) return hammerRouteStore.getBest(this.hammerRouteId);
    if (this.chainsawRouteId) return chainsawRouteStore.getBest(this.chainsawRouteId);
    return this.getBest(this.weaponId);
  }
  _attemptLabel() {
    if (this.routeId) return this.weaponName + " · " + (ANCHOR_ROUTE_BY_ID[this.routeId]?.name || this.routeId) + "路线";
    if (this.bowRouteId) return this.weaponName + " · " + (BOW_ROUTE_BY_ID[this.bowRouteId]?.name || this.bowRouteId) + "路线";
    if (this.hammerRouteId) return this.weaponName + " · " + (HAMMER_ROUTE_BY_ID[this.hammerRouteId]?.name || this.hammerRouteId) + "路线";
    if (this.chainsawRouteId) return this.weaponName + " · " + (CHAINSAW_ROUTE_BY_ID[this.chainsawRouteId]?.name || this.chainsawRouteId) + "路线";
    return this.weaponName;
  }
  _renderResultCard() {
    if (!this.card) return;
    const r = this.lastResult || {};
    const best = this._attemptBest();
    this.card.innerHTML = `
      <div class="dojo-card-top">
        <div class="dojo-card-title"><b>${this._attemptLabel()}</b> · 五步连招通关</div>
        <span class="dojo-goal">${r.isNewRecord ? "新纪录!" : "已完成"}</span>
      </div>
      <div class="dojo-result">本次用时 <b>${formatDojoTime(r.elapsedMs)}</b> · 最快记录 <b>${formatDojoTime(best)}</b> · 已通关 ${r.clears || 1} 次</div>
      <div class="dojo-card-foot">
        <div class="dojo-pips">${this.steps.map((_, i) => `<span class="dojo-pip done"></span>`).join("")}</div>
        <div class="dojo-meta"><span>${this.weaponName}</span></div>
        <div class="dojo-card-actions">
          <button type="button" class="dojo-btn" id="dojo-again">再练一次</button>
          <button type="button" class="dojo-btn" id="dojo-menu">换把兵器</button>
          <button type="button" class="dojo-btn primary" id="dojo-exit">返回标题</button>
        </div>
      </div>`;
    this.card.querySelector("#dojo-again")?.addEventListener("click", () => this.restartAttempt());
    this.card.querySelector("#dojo-menu")?.addEventListener("click", () => { this.stop(false, true); this.game.returnToTitle(); this.openMenu(false); });
    this.card.querySelector("#dojo-exit")?.addEventListener("click", () => this.stop(true, true));
  }
  _renderCard() {
    if (!this.card) return;
    const step = this.steps[this.stepIndex];
    if (!step) return;
    const col = this.game.weapon?.color || "#38f2ff";
    this.card.style.setProperty("--dcol", col);
    this.card.innerHTML = `
      <div class="dojo-card-top">
        <div class="dojo-card-title"><b>${this._attemptLabel()}</b> · 第 ${this.stepIndex + 1} / ${this.steps.length} 步 · ${step.title}</div>
        <span class="dojo-goal" id="dojo-goal">${step.goal ? step.goal(this._makeCtx()) : ""}</span>
      </div>
      <div class="dojo-hint">${step.hint || ""}</div>
      <div class="dojo-card-foot">
        <div class="dojo-pips">${this.steps.map((_, i) => `<span class="dojo-pip ${i < this.stepIndex ? "done" : i === this.stepIndex ? "cur" : ""}"></span>`).join("")}</div>
        <div class="dojo-meta"><span>用时 <b id="dojo-time">${formatDojoTime(this.elapsedMs)}</b></span><span>最快 ${formatDojoTime(this._attemptBest())}</span></div>
        <div class="dojo-card-actions">
          <button type="button" class="dojo-btn" id="dojo-restart">重新开始</button>
          <button type="button" class="dojo-btn" id="dojo-quit">退出道场</button>
        </div>
      </div>`;
    this.card.querySelector("#dojo-restart")?.addEventListener("click", () => this.restartAttempt());
    this.card.querySelector("#dojo-quit")?.addEventListener("click", () => this.stop(true, true));
  }
  _syncCard() {
    if (!this.card || this.completed) return;
    const step = this.steps[this.stepIndex];
    if (!step) return;
    const timeEl = this.card.querySelector("#dojo-time");
    if (timeEl) timeEl.textContent = formatDojoTime(this.elapsedMs);
    const goalEl = this.card.querySelector("#dojo-goal");
    if (goalEl && step.goal) goalEl.textContent = step.goal(this._makeCtx());
  }
  _onGameEvent(type, data) {
    if (!this.active || this.completed) return;
    const step = this.steps[this.stepIndex];
    if (!step) return;
    const ctx = this._makeCtx();
    if (step.onEvent) step.onEvent(ctx, type, data || {});
    if (this.stepIndex >= this.steps.length || this.completed) return;
    const cur = this.steps[this.stepIndex];
    if (cur === step && step.check && step.check(ctx)) this._nextStep();
  }
  update(dt) {
    if (!this.active || this.completed) return;
    const g = this.game;
    if (g.mode !== "playing") return;
    const d = Math.max(0, Math.min(0.25, Number(dt) || 0));
    this.elapsedMs += d * 1000;
    const p = g.player;
    if (p) { p.hp = p.maxHp; p.invuln = Math.max(p.invuln || 0, 1); }
    window.__STARBLADE_COMPANION__?.rest();
    const step = this.steps[this.stepIndex];
    if (!step) return;
    const ctx = this._makeCtx();
    if (step.update) step.update(ctx, d);
    this._maintainTargets();
    if (step.check && step.check(ctx)) { this._nextStep(); return; }
    this._syncCard();
  }
  _makeEnemy(type, x, y, scale = 1, opts = {}) {
    return createEnemy(type, x, y, scale, opts);
  }
  _clearArena() {
    const g = this.game;
    g.enemies = [];
    g.bullets = [];
    g.mines = [];
    g.hazards = [];
    this.targets = [];
    this._grazeBullet = null;
  }
  _clearEnemyBullets() {
    const g = this.game;
    g.bullets = g.bullets.filter(b => b.friendly);
  }
  _spawnTargets(count, { anchor = false, dist = 62, spread = 0.42, hp = 999999 } = {}) {
    const g = this.game, p = g.player, list = [];
    this.targets = list;
    for (let i = 0; i < count; i++) {
      const off = count === 1 ? 0 : (i - (count - 1) / 2) * spread;
      const a = p.aimAngle + off;
      const x = Math.max(60, Math.min(g.arenaW - 60, p.x + Math.cos(a) * dist));
      const y = Math.max(60, Math.min(g.arenaH - 60, p.y + Math.sin(a) * dist));
      const e = createEnemy("rusher", x, y, 1, {});
      e.hp = e.maxHp = hp; e.speed = 0; e.vx = e.vy = 0; e.state = "idle"; e.stateTimer = 999; e.knockImmune = true; e.tutTarget = true; e.dojoTarget = true;
      list.push(e); g.enemies.push(e);
      g.vfx?.addRing?.(x, y, 54, "#38f2ff", 4, 0.25);
    }
    this._targetAnchor = { anchor, dist, spread };
  }
  _maintainTargets() {
    const g = this.game, p = g.player;
    if (!this.targets.length) return;
    const step = this.steps[this.stepIndex];
    const cfg = this._targetAnchor || { anchor: true, dist: 62, spread: 0.42 };
    const alive = this.targets.filter(e => g.enemies.includes(e));
    this.targets = alive;
    alive.forEach((e, i) => {
      e.hp = e.maxHp = 999999; e.speed = 0; e.vx = e.vy = 0; e.state = e.acts || e.stunTimer > 0 ? e.state : "idle"; e.stateTimer = 999; e.knockImmune = true;
      if (cfg.anchor && p && step?.anchorTargets !== false) {
        const off = alive.length === 1 ? 0 : (i - (alive.length - 1) / 2) * (cfg.spread || 0.42);
        const a = p.aimAngle + off;
        e.x = Math.max(60, Math.min(g.arenaW - 60, p.x + Math.cos(a) * (cfg.dist || 62)));
        e.y = Math.max(60, Math.min(g.arenaH - 60, p.y + Math.sin(a) * (cfg.dist || 62)));
      }
    });
  }
  _spawnReturningChakram() {
    const g = this.game, p = g.player, a = p.aimAngle;
    g.bullets.push({
      x: p.x + Math.cos(a) * 118, y: p.y + Math.sin(a) * 118,
      vx: 0, vy: 0, r: 17, dmg: 10, color: "#1ed760", friendly: true, pierce: true, hitSet: new Set(),
      life: 4, angle: a + Math.PI, spin: 0, isChakram: true, outTimer: 0, returning: true, __masteryChecked: true,
    });
  }
  drawGuides(ctx) {
    const g = this.game, p = g.player;
    if (!p) return;
    ctx.save();
    // 训练靶高亮
    for (const e of this.targets || []) {
      if (!g.enemies.includes(e)) continue;
      const pulse = 1 + Math.sin(g.time * 6) * 0.08;
      ctx.strokeStyle = "rgba(56,242,255,0.55)"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(e.x, e.y, (e.r + 14) * pulse, 0, Math.PI * 2); ctx.stroke();
    }
    // 回旋刃训练环 / 擦弹弹幕提示
    if (this._grazeBullet) {
      ctx.strokeStyle = "rgba(192,132,252,0.45)"; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(p.x, p.y, 74, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.restore();
  }
}
