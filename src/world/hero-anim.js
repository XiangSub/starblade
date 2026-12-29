// 主角的连续动作与过渡状态机：
// 1) 最短弧角度插值 + 速度惯性滞后：待机 ↔ 奔跑拖刃 ↔ 战斗警戒之间顺滑流转，扛肩兵器走提腕弧线，不从头颈穿插；
// 2) 攻击三段连续曲线：起手蓄力从上一帧真实握姿出发（零单帧 90° 跳变）→ 高速挥斩（记录角速度供刀身残影）→ 收招缓冲停顿；
// 3) 连段衔接与攻后回移动：连招窗口内保留收招势，下一刀直接从上一刀末端顺势反挥；跑开时平滑回滑到奔跑携行姿势；
// 4) 弓拉弦/松弦后坐力、链锯持续顶切震动、重拳左右交替扭身均有独立连续驱动。
import { skinStore, getSkin } from "../skins.js";
import { HOLD } from "./hero-weapons.js";

export const HERO_ACTION_DEFS = Object.freeze([
  { id: "idle", label: "待机", frames: 6, fps: 8 },
  { id: "run", label: "跑", frames: 8, fps: 14 },
  { id: "slash", label: "连斩", frames: 16, fps: 24 },
  { id: "dash", label: "冲刺", frames: 4, fps: 22 },
  { id: "parry", label: "弹反", frames: 4, fps: 16 },
  { id: "hurt", label: "受伤", frames: 3, fps: 15 },
  { id: "down", label: "倒地", frames: 4, fps: 6 },
]);
export const HERO_TOTAL_FRAMES = HERO_ACTION_DEFS.reduce((n, a) => n + a.frames, 0);
export const HERO_ACTION_BY_ID = Object.freeze(Object.fromEntries(HERO_ACTION_DEFS.map(a => [a.id, a])));

// 十把兵器各自的收刀角、挥砍幅度、冲刺姿态与重击加成（保持每把三元组唯一）
export const WEAPON_MOTION = Object.freeze({
  katana:    { idle: 0.42, swing: 1.55, heavy: 1.28, dash: -0.72, parry: 1.05, lunge: 0.08, trail: "#7ff2ff" },
  daggers:   { idle: 0.36, swing: 1.30, heavy: 1.18, dash: -0.55, parry: 1.25, lunge: 0.05, trail: "#c084fc" },
  scythe:    { idle: 0.52, swing: 1.75, heavy: 1.34, dash: -0.88, parry: 0.95, lunge: 0.06, trail: "#ff5a78" },
  lance:     { idle: 0.16, swing: 0.58, heavy: 1.22, dash: -0.32, parry: 0.82, lunge: 0.16, trail: "#ffd98a" },
  chakram:   { idle: 0.46, swing: 1.42, heavy: 1.24, dash: -0.62, parry: 1.16, lunge: 0.05, trail: "#7dffb4" },
  gauntlets: { idle: 0.30, swing: 1.02, heavy: 1.42, dash: -0.48, parry: 0.90, lunge: 0.12, trail: "#ffa04a" },
  anchor:    { idle: 0.58, swing: 1.66, heavy: 1.46, dash: -0.80, parry: 0.88, lunge: 0.10, trail: "#7dd3fc" },
  bow:       { idle: 0.24, swing: 0.62, heavy: 1.08, dash: -0.36, parry: 0.78, lunge: 0.04, trail: "#a5f3fc" },
  hammer:    { idle: 0.62, swing: 1.82, heavy: 1.54, dash: -0.86, parry: 0.84, lunge: 0.11, trail: "#ff9f43" },
  chainsaw:  { idle: 0.34, swing: 1.18, heavy: 1.38, dash: -0.60, parry: 0.92, lunge: 0.14, trail: "#ff5a48" },
});

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = k => { const u = clamp(k, 0, 1); return u * u * (3 - 2 * u); };
const easeOutQuart = k => 1 - Math.pow(1 - clamp(k, 0, 1), 4);
const easeOutCubic = k => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
const bell = k => Math.sin(clamp(k, 0, 1) * Math.PI);
const mix2 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
const wrapAngle = a => {
  let d = (a + Math.PI) % TAU;
  if (d < 0) d += TAU;
  return d - Math.PI;
};
const lerpAngle = (a, b, k) => a + wrapAngle(b - a) * k;
const follow = (now, goal, rate, dt) => now + (goal - now) * (1 - Math.exp(-rate * dt));
const followAngle = (now, goal, rate, dt) => now + wrapAngle(goal - now) * (1 - Math.exp(-rate * dt));

function rgbHex(rgb) {
  const c = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0");
  return "#" + c(rgb[0]) + c(rgb[1]) + c(rgb[2]);
}
function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const c = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0");
  const ch = sh => lerp(pa >> sh & 255, pb >> sh & 255, t);
  return "#" + c(ch(16)) + c(ch(8)) + c(ch(0));
}

// 八套涂装（含当前装备涂装）映射到主角装甲/披风/亮边配色
export function heroSkinPalette(eq, skinId) {
  let skin;
  if (skinId && !skinStore?.data?.active) skin = getSkin(skinId);
  else {
    const active = skinId || skinStore?.data?.active;
    skin = active && active !== skinStore?.data?.active ? getSkin(active) : (skinStore?.getActive?.() || getSkin("kage_cyan"));
  }
  const tint = skin.armorTint || [32, 48, 74];
  const lift = skin.armorLift || 1;
  const tintHex = rgbHex(tint);
  const accent = eq?.hat?.accent || skin.accentHex || "#8df3ff";
  const armor = {
    light: mixHex(tintHex, "#ffffff", lift > 1.2 ? 0.68 : 0.36),
    mid: mixHex(tintHex, "#2c3754", 0.34),
    dark: mixHex(tintHex, "#04070f", 0.7),
  };
  const cloak = {
    color: eq?.cloak?.color || mixHex(tintHex, accent, 0.24),
    mid: eq?.cloak?.mid || mixHex(tintHex, "#0b1424", 0.36),
    edge: eq?.cloak?.edge || mixHex(tintHex, "#03060e", 0.72),
    ribbon: eq?.cloak?.ribbon || skin.accentHex || "#ff4d6a",
  };
  const bracer = eq?.bracer || { color: mixHex(tintHex, "#b6cbe4", 0.42), trim: skin.accentHex || "#38f2ff" };
  const scabbard = eq?.scabbard || { color: mixHex(tintHex, "#0b1220", 0.65), stripe: skin.accentHex || "#8df3ff", tassel: skin.accentHex || "#ff4d6a" };
  return { skin, accent, armor, cloak, bracer, scabbard, skinId: skin.id };
}

const animStates = new WeakMap();
const SWING_TIME = 0.13, HEAVY_TIME = 0.22, DASH_TIME = 0.18, PARRY_TIME = 0.25, DOWN_TIME = 1.6, SWAP_TIME = 0.22;
const READY_TIME = 1.45; // 出手后保持戒备的时间，之后自然过渡回肩扛/垂刃
const STRIDE = 84;
const CHEST = [0, -10], GROUND = 24;

function stateFor(game, t) {
  let st = animStates.get(game);
  if (!st) {
    st = {
      weaponId: null, lastT: t, swapT: 0, ready: 0, phase: t * 14 / 8 * TAU, fresh: true,
      prevSwingTimer: 0, prevComboStep: -1, swingDur: SWING_TIME,
      swingFromAngle: 0.4, swingFromHand: [12, 2], swingDir: 1, swingHeavy: false, swingStage: 0,
      lastSlashEndAngle: 0.4, lastSlashEndHand: [12, 2], lastSlashHeavy: false,
      followT: 0, followDur: 0.24,
      prevBowShots: 0, bowRecoil: 0, sawBlend: 0,
      angVel: 0, flipSign: 1,
    };
    animStates.set(game, st);
  }
  return st;
}

const comboStage = (game, p) => {
  const n = game.weapon?.comboLen || 3;
  return clamp(((p.comboStep || 0) + n - 1) % n, 0, 3);
};
const isLastHit = (game, p) => comboStage(game, p) === (game.weapon?.comboLen || 3) - 1;

function currentAction(game, p, speed) {
  const down = game.world?.down || 0;
  if (down > 0) return ["down", clamp(1 - down / DOWN_TIME, 0, 1)];
  if (p.hitFlash > 0) return ["hurt", clamp(1 - p.hitFlash / 0.2, 0, 1)];
  if (p.parryActive > 0) return ["parry", clamp(1 - p.parryActive / PARRY_TIME, 0, 1)];
  if (p.dashTimer > 0) return ["dash", clamp(1 - p.dashTimer / DASH_TIME, 0, 1)];
  if (p.slashSwingTimer > 0) {
    const dur = p.slashSwingTimer > SWING_TIME || isLastHit(game, p) ? HEAVY_TIME : SWING_TIME;
    return ["slash", clamp(1 - p.slashSwingTimer / dur, 0, 1)];
  }
  return speed > 25 ? ["run", 0] : ["idle", 0];
}

// 胸口半径坐标转手部目标点
function handAt(angle, reach, yLift = 2.5) {
  return [CHEST[0] + Math.cos(angle) * reach, CHEST[1] + Math.sin(angle) * reach * 0.84 + yLift];
}

// 三段连续攻击轨迹：起手平滑蓄力（从上一帧真实位置出发，零瞬移）→ 高速鞭甩挥斩 → 惯性收招缓冲
function strikeContinuous(hold, k, aim, dir, heavy, fromAngle, fromHand, stage, outOfFuel) {
  const move = hold.move === "saw" && outOfFuel ? "smash" : hold.move;
  const swell = heavy ? 1.14 : 1.0;

  if (move === "thrust") {
    // 磁轨星矛：蓄力收枪 -> 爆发贯刺 -> 停顿回撤
    const chamberHand = handAt(aim, hold.reach - 8.5, 2.5);
    const peakHand = handAt(aim, hold.reach + 11.5 * swell, 1.5);
    const settleHand = handAt(aim, hold.reach + 6.5 * swell, 2.0);
    if (k < 0.22) {
      const u = smoothstep(k / 0.22);
      return { angle: lerpAngle(fromAngle, aim - 0.06, u), hand: mix2(fromHand, chamberHand, u), peak: 0 };
    }
    if (k < 0.68) {
      const u = easeOutQuart((k - 0.22) / 0.46);
      return { angle: lerpAngle(aim - 0.06, aim, u), hand: mix2(chamberHand, peakHand, u), peak: Math.sin(u * Math.PI) };
    }
    const u = smoothstep((k - 0.68) / 0.32);
    return { angle: aim, hand: mix2(peakHand, settleHand, u), peak: 0 };
  }

  if (move === "punch") {
    // 裂星重拳：蓄力扭肩 -> 直拳/勾拳爆发伸展 -> 收拳护颚
    const tilt = heavy ? -0.22 : (stage % 2 === 1 ? -0.1 : 0.08);
    const chamberHand = handAt(aim, hold.reach - 7.5, 2.5);
    const peakHand = handAt(aim + tilt, hold.reach + 9.5 * swell, 1.0);
    const settleHand = handAt(aim + tilt * 0.35, hold.reach + 2.5, 2.0);
    if (k < 0.18) {
      const u = smoothstep(k / 0.18);
      return { angle: lerpAngle(fromAngle, aim - tilt * 0.5, u), hand: mix2(fromHand, chamberHand, u), peak: 0 };
    }
    if (k < 0.64) {
      const u = easeOutQuart((k - 0.18) / 0.46);
      return { angle: lerpAngle(aim - tilt * 0.5, aim + tilt, u), hand: mix2(chamberHand, peakHand, u), peak: Math.sin(u * Math.PI) };
    }
    const u = smoothstep((k - 0.64) / 0.36);
    return { angle: lerpAngle(aim + tilt, aim, u), hand: mix2(peakHand, settleHand, u), peak: 0 };
  }

  if (move === "bow") {
    return { angle: aim, hand: handAt(aim, hold.reach + 1, 1.5), peak: 0 };
  }

  if (move === "saw") {
    const u = smoothstep(k / 0.24);
    const sawHand = handAt(aim, hold.reach + 4.5 + bell(k) * 4, 2);
    return { angle: lerpAngle(fromAngle, aim + Math.sin(k * 56) * 0.03, u), hand: mix2(fromHand, sawHand, u), peak: 0.4 };
  }

  // sweep / smash：统一三段流畅曲线（蓄力回拉 -> 鞭甩切割 -> 惯性余势）
  const d = move === "smash" ? 1 : dir;
  const backSpan = (hold.from || 1.5) * (heavy ? 1.12 : 0.96);
  const fwdSpan = (hold.to || 1.1) * swell;
  const windAngle = aim - d * backSpan;
  const endAngle = aim + d * fwdSpan;
  const windHand = handAt(windAngle, Math.max(9.5, hold.reach - 2.5), 1.5);
  const endHand = handAt(endAngle, hold.reach + 1.5, 3.0);

  if (k < 0.28) {
    // 起手蓄力阶段（前 28%）：用二次缓入从上一帧真实角度平滑蓄势，确保单帧角变柔和丝滑
    const raw = k / 0.28;
    const u = raw * raw * (2 - raw);
    return { angle: lerpAngle(fromAngle, windAngle, u), hand: mix2(fromHand, windHand, u), peak: 0 };
  }
  if (k < 0.78) {
    // 挥斩爆发阶段：显式沿挥刀方向扫过整段弧度，绝不反向抄近路
    const raw = (k - 0.28) / 0.50;
    const s = 1 - Math.pow(1 - raw, 3.1);
    const angle = windAngle + d * (backSpan + fwdSpan) * s;
    const reach = hold.reach + Math.sin(raw * Math.PI) * (heavy ? 5.2 : 3.6);
    return { angle, hand: handAt(angle, reach, 2.2), peak: Math.sin(raw * Math.PI) };
  }
  // 收招惯性余势阶段：轻幅过冲后稳住，为下一段连击或回跑铺垫
  const u = (k - 0.78) / 0.22;
  const over = Math.sin(u * Math.PI * 0.5) * (heavy ? 0.13 : 0.08) * d * (1 - u * 0.35);
  const angle = endAngle + over;
  return { angle, hand: mix2(endHand, handAt(angle, hold.reach - 0.5, 3.0), u), peak: 0 };
}

// 跑步步态：落地后蹬，抬腿前摆；倒退步态反演
function runningFeet(phase, dir, amount, side) {
  const a = phase + (side > 0 ? 0 : Math.PI), lift = Math.max(0, -Math.sin(a) * dir);
  return {
    x: 1 + Math.cos(a) * 13 * amount,
    y: GROUND - lift * 9.5 * amount,
    turn: (lift * 0.5 - Math.max(0, Math.cos(a)) * 0.22) * dir * amount,
  };
}

export function computeHeroAnim(game, p, t) {
  const st = stateFor(game, t);
  const weaponId = game.weapon?.id || "katana";
  const wm = WEAPON_MOTION[weaponId] || WEAPON_MOTION.katana;
  const hold = HOLD[weaponId] || HOLD.katana;
  const dt = clamp(t - st.lastT, 0, 0.1);
  const snap = st.fresh;
  st.lastT = t;
  st.fresh = false;

  // 切换兵器：清掉上一把残余的收招停顿，并启动平滑拔刃过渡
  if (st.weaponId !== weaponId) {
    if (st.weaponId) {
      st.swapT = SWAP_TIME;
      st.followT = 0;
      st.sawBlend = 0;
      st.bowRecoil = 0;
    }
    st.weaponId = weaponId;
  }
  st.swapT = Math.max(0, st.swapT - dt);
  const swapT = st.swapT / SWAP_TIME;

  const go = (key, goal, rate) => (st[key] = snap || st[key] === undefined ? goal : follow(st[key], goal, rate, dt));
  const goAng = (key, goal, rate) => (st[key] = snap || st[key] === undefined ? goal : followAngle(st[key], goal, rate, dt));

  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  const [state, rawProg] = currentAction(game, p, speed);
  const action = HERO_ACTION_BY_ID[state];
  const face = Math.cos(p.aimAngle || 0) < 0 ? -1 : 1;
  const aim = Math.atan2(Math.sin(p.aimAngle || 0), Math.abs(Math.cos(p.aimAngle || 0)));
  const heavy = isLastHit(game, p);
  const liveSwingDir = -(p.bladeSide || 1) * face;
  const moveDir = (p.vx || 0) * face < -12 ? -1 : 1;

  // 链锯持续顶切 / 冰弦弓拉弦与射出后坐力监测
  const sawing = weaponId === "chainsaw" && !!(p.chainsawState?.sawing && !p.chainsawState?.outOfFuel);
  const biting = sawing && !!p.chainsawState?.biting;
  const drawingBow = weaponId === "bow" && !!p.bowState?.drawing;
  const bowShots = p.bowState?.shots || 0;
  if (!snap && weaponId === "bow" && bowShots > st.prevBowShots) st.bowRecoil = 0.24;
  st.prevBowShots = bowShots;
  st.bowRecoil = Math.max(0, st.bowRecoil - dt);
  const sawBlend = go("sawBlend", sawing ? 1 : 0, sawing ? 16 : 9);

  const fighting = ["slash", "parry", "hurt"].includes(state)
    || sawing || drawingBow || st.bowRecoil > 0
    || !game.world
    || (game.enemies || []).some(e => e.alert && e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 380);
  st.ready = fighting ? READY_TIME : Math.max(0, st.ready - dt);

  // 身体步态与速度惯性
  st.phase += speed * dt / STRIDE * TAU * moveDir;
  const run = go("run", state === "run" ? clamp(speed / 200, 0.45, 1) : 0, 14);
  const runCarry = go("runCarry", state === "run" ? clamp(speed / 210, 0, 1) : 0, 10);
  const fwdSpd = clamp(((p.vx || 0) * face) / 340, -1.2, 1.2);
  const vertSpd = clamp((p.vy || 0) / 340, -1.2, 1.2);
  const velLagX = go("velLagX", fwdSpd, 9);
  const velLagY = go("velLagY", vertSpd, 9);

  const breath = Math.sin(t * 2.3);
  const stepBob = -Math.abs(Math.sin(st.phase)) * 2.4 * run;
  const turn = go("turn", face, 24);

  // 侦测新一次出手（上升沿或连段切步）：锁住这一刀的起点与方向，杜绝半途反转与单帧跳变
  const isSlash = state === "slash";
  const newSwing = isSlash && (snap || st.prevSwingTimer <= 0 || p.slashSwingTimer > st.prevSwingTimer + 0.012 || p.comboStep !== st.prevComboStep);
  if (newSwing) {
    st.swingDur = p.slashSwingTimer > SWING_TIME || heavy ? HEAVY_TIME : SWING_TIME;
    const defaultEntry = wrapAngle(aim - liveSwingDir * (hold.from || 1.3) * 0.45);
    st.swingFromAngle = snap ? defaultEntry : (st.angle ?? defaultEntry);
    st.swingFromHand = snap ? handAt(aim + hold.guard, hold.reach) : [st.handX ?? 12, st.handY ?? 2];
    st.swingDir = liveSwingDir;
    st.swingHeavy = heavy;
    st.swingStage = comboStage(game, p);
    st.followT = 0;
  }
  // 挥斩刚刚结束 -> 启动流畅收招缓冲，把末端握姿平滑交接回移动或下一段连击
  if (!snap && st.prevSwingTimer > 0 && p.slashSwingTimer <= 0 && !["dash", "parry", "hurt", "down"].includes(state)) {
    st.followDur = st.swingHeavy ? 0.34 : 0.22;
    st.followT = st.followDur;
  }
  if (["dash", "parry", "hurt", "down"].includes(state)) st.followT = 0;
  st.prevSwingTimer = p.slashSwingTimer || 0;
  st.prevComboStep = p.comboStep ?? 0;

  const prog = isSlash ? clamp(1 - p.slashSwingTimer / Math.max(0.05, st.swingDur || SWING_TIME), 0, 1) : rawProg;

  // 身体前倾、压低与弓/锯动作联动
  const lunge = isSlash ? bell(prog) * (st.swingHeavy ? 5.2 : 3.2) : sawBlend * 2.4;
  let leanGoal = 0.14 * run * moveDir;
  if (state === "dash") leanGoal = (0.48 - prog * 0.18) * moveDir;
  else if (isSlash) {
    leanGoal = hold.move === "smash"
      ? lerp(-0.22, 0.30, easeOutCubic(prog))
      : hold.move === "thrust"
        ? lerp(-0.12, 0.24, easeOutCubic(prog))
        : (0.06 + bell(prog) * 0.13) * (st.swingHeavy ? 1.25 : 1);
  } else if (sawBlend > 0.05) leanGoal = lerp(leanGoal, 0.20, sawBlend);
  else if (drawingBow) leanGoal = -0.10;
  else if (state === "parry") leanGoal = -0.12;
  else if (state === "hurt") leanGoal = -0.26;
  const lean = go("lean", leanGoal, isSlash ? 30 : 14);
  const crouch = go("crouch", isSlash ? 2.6 : state === "dash" ? 4.0 : state === "parry" ? 2.2 : sawBlend * 2.2, 18);

  // 1) 基础非攻击握姿：待机 ↔ 奔跑顺势拖刃 ↔ 战斗警戒（全走最短弧 + 扛肩提腕弧线）
  const relaxed = go("relaxed", st.ready > 0 ? 0 : 1, st.ready > 0 ? 11 : 4.2);
  const strideSway = Math.sin(st.phase) * (hold.runSway || 0.08) * runCarry;
  const inertiaTilt = (-velLagX * 0.10 + velLagY * 0.07) * (0.35 + 0.65 * runCarry);
  const carryAngle = lerpAngle(
    hold.rest + breath * 0.026,
    (hold.runAngle ?? hold.rest) + strideSway + (moveDir < 0 ? -0.16 : 0),
    runCarry
  ) + inertiaTilt;
  const carryBaseHand = mix2(hold.restHand, hold.runHand || hold.restHand, runCarry);
  const carryHand = [
    carryBaseHand[0] + Math.cos(st.phase) * 2.3 * runCarry - velLagX * 1.4,
    carryBaseHand[1] + stepBob * 0.65 + breath * 0.5 * (1 - runCarry),
  ];

  const guardAngle = aim + hold.guard + strideSway * 0.42 + breath * 0.018 * (1 - runCarry) - velLagX * 0.05;
  const guardHand = hold.shoulderCarry
    ? [10 + Math.cos(guardAngle) * 3.5 - velLagX * 1.1, -6 + Math.sin(guardAngle) * 3.0 + stepBob * 0.4]
    : [
        CHEST[0] + Math.cos(guardAngle) * hold.reach - velLagX * 1.3,
        CHEST[1] + Math.sin(guardAngle) * hold.reach * 0.8 + 3.2 + stepBob * 0.45,
      ];

  // 扛肩重兵器（镰/锚/锤）在待机扛肩 ↔ 高位战斗警戒之间仅约 35° 平缓提腕，顺滑无折返
  const shoulderArc = hold.shoulderCarry ? Math.sin(relaxed * Math.PI) : 0;
  let baseAngle = lerpAngle(guardAngle, carryAngle, relaxed);
  let baseHand = mix2(guardHand, carryHand, relaxed);
  if (shoulderArc > 0.01) {
    baseHand = [baseHand[0] + 2.2 * shoulderArc, baseHand[1] - 2.6 * shoulderArc];
  }

  let targetAngle = baseAngle;
  let targetHand = baseHand;
  let followRate = 13;
  let directDrive = false;
  let swingPeak = 0;

  // 2) 各战斗态平滑接管
  if (isSlash) {
    const s = strikeContinuous(
      hold, prog, aim, st.swingDir, st.swingHeavy,
      st.swingFromAngle, st.swingFromHand, st.swingStage, !!p.chainsawState?.outOfFuel
    );
    targetAngle = s.angle;
    targetHand = s.hand;
    swingPeak = s.peak || 0;
    directDrive = true; // 曲线自身已连续衔接起点，直接精准跟随避免相位滞后
    st.lastSlashEndAngle = targetAngle;
    st.lastSlashEndHand = targetHand;
  } else if (state === "parry") {
    targetAngle = -1.15 - bell(prog) * 0.25;
    targetHand = [14 + bell(prog) * 3, -8];
    followRate = 32;
  } else if (state === "dash") {
    targetAngle = (hold.off === "own" ? 2.55 : hold.shoulderCarry ? -2.28 : 2.35) + prog * 0.24;
    targetHand = hold.shoulderCarry ? [4, -4] : [-5 + prog * 4, 1];
    followRate = 24;
  } else if (state === "hurt") {
    targetAngle = 1.05;
    targetHand = [9, 5];
    followRate = 22;
  } else if (sawBlend > 0.02) {
    // 咆哮链锯：按住顶切平滑前顶 + 高频引擎震颤，松手平滑落回携行位
    const vibA = Math.sin(t * 74) * (biting ? 0.036 : 0.014) * sawBlend;
    const vibX = Math.sin(t * 92) * (biting ? 1.6 : 0.7) * sawBlend;
    const sawGoalHand = handAt(aim, hold.reach + 6.5 - (biting ? 1.5 : 0) + vibX, 2.0);
    targetAngle = lerpAngle(baseAngle, aim + vibA, sawBlend);
    targetHand = mix2(baseHand, sawGoalHand, sawBlend);
    followRate = 22;
  } else if (drawingBow || st.bowRecoil > 0) {
    // 冰弦弓：拉弦平稳抬弓对准准星；放箭后轻微上扬后坐力再柔和落回移动位
    const rec = st.bowRecoil > 0 ? Math.sin((st.bowRecoil / 0.24) * Math.PI) : 0;
    targetAngle = aim - rec * 0.16;
    targetHand = handAt(targetAngle, hold.reach + 1.5 - rec * 2.5, 1.5 - rec * 1.8);
    followRate = drawingBow ? 20 : 14;
  } else if (st.followT > 0) {
    // 攻击收尾缓冲：站定连段窗口内保势待发；开始奔跑则平滑加快滑回拖刃位
    const comboWaiting = (p.comboReset || 0) > 0.10 && speed < 140;
    const speedFactor = speed > 180 ? 1.55 : comboWaiting ? 0.72 : 1.0;
    st.followT = Math.max(0, st.followT - dt * speedFactor);
    const u = smoothstep(1 - st.followT / Math.max(0.05, st.followDur));
    // 连段等待期间前 35% 稳住收刀末势，后 65% 平滑流回警戒/奔跑位
    const blendBack = comboWaiting ? smoothstep(Math.max(0, (u - 0.35) / 0.65)) : u;
    targetAngle = lerpAngle(st.lastSlashEndAngle, baseAngle, blendBack);
    targetHand = mix2(st.lastSlashEndHand, baseHand, blendBack);
    followRate = 16;
  }

  // 3) 写入平滑角度与手位，并计算瞬时角速度（驱动高速挥刃动态残影）
  const prevRenderedAngle = st.angle ?? targetAngle;
  let angle, handX, handY;
  if (snap || directDrive) {
    angle = targetAngle;
    handX = targetHand[0];
    handY = targetHand[1];
    st.angle = angle;
    st.handX = handX;
    st.handY = handY;
  } else {
    angle = goAng("angle", targetAngle, followRate);
    handX = go("handX", targetHand[0], followRate);
    handY = go("handY", targetHand[1], followRate);
  }
  const rawVel = dt > 0.001 ? clamp(wrapAngle(angle - prevRenderedAngle) / dt, -36, 36) : 0;
  const angVel = snap ? 0 : go("angVel", rawVel, 22);

  // 4) 刃面朝向：严禁经 0 线性插值把 2D 兵器压成纸片！仅在明确翻腕节点切换 ±1
  let flipSign = 1;
  if (hold.move === "sweep") {
    if (isSlash) {
      flipSign = st.swingDir >= 0 ? 1 : -1;
    } else if (hold.shoulderCarry) {
      // 重镰扛肩过顶（角度越过垂直线 -π/2）自然翻腕，保持镰刃外扩不贴脸
      flipSign = Math.cos(angle) < -0.05 ? -1 : 1;
    } else if (st.followT > 0) {
      flipSign = st.swingDir >= 0 ? 1 : -1;
    } else {
      flipSign = 1;
    }
  }
  st.flipSign = flipSign;

  const rig = {
    angle,
    hand: [handX, handY],
    hold,
    draw: go("draw", drawingBow ? clamp((p.bowState.drawTime || 0) / 0.55, 0.14, 1) : 0, drawingBow ? 28 : 48),
    rev: sawBlend,
    flip: flipSign,
    angVel: isSlash ? angVel : 0,
    swingPeak,
    spin: (st.spin = (st.spin ?? 0.6) + dt * (isSlash ? 28 : 1.8 + runCarry * 3.5)),
    punch: isSlash && st.swingStage % 2 === 1,
    punchActive: isSlash && hold.move === "punch",
    punchProg: isSlash && hold.move === "punch" ? prog : 0,
    relaxed,
    run,
    runCarry,
    phase: st.phase,
    moveDir,
    feet: [-1, 1].map(side => {
      const still = { x: side > 0 ? 10 : -9, y: GROUND, turn: 0 };
      const step = runningFeet(st.phase, moveDir, 1, side);
      const k = run / (run + 0.12) * (run > 0.02 ? 1 : 0);
      const foot = { x: lerp(still.x, step.x, k), y: lerp(still.y, step.y, k), turn: step.turn * k };
      if (state === "dash") {
        return { x: side > 0 ? lerp(-3, 11, prog) : lerp(-19, -11, prog), y: GROUND - (side > 0 ? bell(prog) * 5 : 1), turn: 0.5 - prog * 0.4 };
      }
      return isSlash ? { ...foot, x: foot.x + side * (st.swingHeavy ? 4.2 : 2.6) + lunge * 0.4 } : foot;
    }),
  };

  const frameCount = action.frames;
  const frame = isSlash
    ? comboStage(game, p) * 4 + clamp(Math.floor(prog * 4), 0, 3)
    : state === "run"
      ? Math.floor(((st.phase / TAU % 1) + 1) % 1 * frameCount)
      : state === "idle"
        ? Math.floor(t * 8) % frameCount
        : clamp(Math.floor(prog * frameCount), 0, frameCount - 1);

  const fallen = state === "down" ? 1 - Math.exp(-prog * 5) : 0;
  const shake = state === "hurt" ? (1 - prog) * 2.4 : 0;
  const pose = {
    state, frame, frameCount, prog, comboStage: isSlash ? comboStage(game, p) : 0,
    offsetX: Math.sin(t * 74) * shake + Math.cos(p.aimAngle || 0) * lunge,
    offsetY: Math.cos(t * 61) * shake * 0.4 + Math.sin(p.aimAngle || 0) * lunge * 0.7 + 7 * fallen,
    bobY: stepBob + crouch + breath * 0.7 * (1 - run),
    scale: (1 - 0.08 * fallen) * (1 + 0.03 * swapT),
    scaleX: go("stretch", state === "dash" ? 1.12 : 1, 22),
    turn: Math.abs(turn) < 0.18 ? 0.18 * face : turn,
    bodyRot: lean,
    sway: Math.sin(t * 2.1) * 2.4 + Math.sin(st.phase) * 1.6 * run,
    capeFlow: go("cape", state === "dash" ? 20 : isSlash ? 13 : state === "hurt" ? -4 : 10 * run + 1.5 + breath, 11) + Math.sin(t * 9) * 1.4 * run,
    stride: run * 10,
    weaponSwing: swingPeak,
    weaponLift: swapT,
    weaponX: 0,
    weaponY: 0,
    weaponScale: 1 - swapT * 0.22,
    hatTilt: Math.sin(t * 1.6) * 0.03 - lean * 0.35 + Math.sin(st.phase * 2) * 0.02 * run,
    hatLift: breath * 0.3 * (1 - run),
    glow: Math.max(swapT, sawBlend * 0.6, state === "parry" ? bell(prog) : state === "dash" ? 1 - prog * 0.4 : 0),
    alpha: 1 - 0.12 * fallen,
    downRot: 1.28 * fallen,
  };
  const pal = heroSkinPalette(game.world?.gear?.getEquipped?.() || null, game.__skinOverride || null);
  return { state, action, frame, frameCount, progress: prog, pose, pal, rig, aim, face, weaponId, weaponMotion: wm, swapT, speed };
}

export function resetHeroAnim(game) { if (game && typeof game === "object") animStates.delete(game); }
export { mixHex, rgbHex };
