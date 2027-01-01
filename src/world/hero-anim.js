// 主角的连续动作与收拔刃过渡状态机：
// 1) 收械/拔刃/持械全周期连续驱动：收械行走双臂自然摆动、太刀真入鞘/拔刀出鞘、背挂武器过肩摘挂与磁轨折叠、拳套胸前对撞点火、链锯拉绳启动；
// 2) 最短弧角度插值 + 速度惯性滞后：待机、奔跑拖刃、战斗警戒之间顺滑流转；
// 3) 攻击三段连续曲线：起手从上一帧真实握姿平滑蓄势（零单帧跳变）→ 高速挥斩（记录角速度驱动刀身拖影）→ 收招缓冲停顿衔接连段或回跑。
import { raised, wearsShield } from "../content/off-shield.js";
import { ANCHOR_HEAD } from "./anchor-art.js";
import { chopSpot } from "./chop-pose.js";
import { DRAG, dragPose, stepTrail } from "./drag-carry.js";
import { RAM, heaveBody, heaveGhosts, heavePose, heaveSwath, heaveSwing, restAngle, shouldered, sweepSpot } from "./heave-pose.js";
import { growOf } from "../content/reach.js";
import { skinStore, getSkin } from "../skins.js";
import { HOLD, STOW_SOCKET } from "./hero-weapons.js";
import { spiritGlow } from "../game/spirit.js";
import { weariness } from "../low-health.js";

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

// 每把兵器各自的收刀角、挥砍幅度、冲刺姿态与重击加成（保持每把三元组唯一）
export const WEAPON_MOTION = Object.freeze({
  katana:    { idle: 0.42, swing: 1.55, heavy: 1.28, dash: -0.72, parry: 1.05, lunge: 0.08, trail: "#7ff2ff" },
  daggers:   { idle: 0.36, swing: 1.30, heavy: 1.18, dash: -0.55, parry: 1.25, lunge: 0.05, trail: "#c084fc" },
  scythe:    { idle: 0.52, swing: 1.75, heavy: 1.34, dash: -0.88, parry: 0.95, lunge: 0.06, trail: "#ff5a78" },
  lance:     { idle: 0.16, swing: 0.58, heavy: 1.22, dash: -0.32, parry: 0.82, lunge: 0.16, trail: "#ffd98a" },
  chakram:   { idle: 0.46, swing: 1.42, heavy: 1.24, dash: -0.62, parry: 1.16, lunge: 0.05, trail: "#7dffb4" },
  gauntlets: { idle: 0.30, swing: 1.02, heavy: 1.42, dash: -0.48, parry: 0.90, lunge: 0.12, trail: "#ffa04a" },
  anchor:    { idle: 0.58, swing: 1.66, heavy: 1.46, dash: -0.80, parry: 0.88, lunge: 0.10, trail: "#7dd3fc" },
  bow:       { idle: 0.24, swing: 0.62, heavy: 1.08, dash: -0.36, parry: 0.78, lunge: 0.04, trail: "#a5f3fc" },
  greatsword: { idle: 0.56, swing: 1.70, heavy: 1.60, dash: -0.84, parry: 0.80, lunge: 0.09, trail: "#f3dc9c" },
  whipsword: { idle: 0.32, swing: 1.24, heavy: 1.30, dash: -0.66, parry: 1.02, lunge: 0.05, trail: "#e6f7a8" },
  flyswords: { idle: 0.20, swing: 0.66, heavy: 1.18, dash: -0.58, parry: 0.98, lunge: 0.03, trail: "#c3d0ff" },
  pistols:   { idle: 0.28, swing: 0.44, heavy: 1.10, dash: -0.46, parry: 0.86, lunge: 0.02, trail: "#ffc2d4" },
  bulwark:   { idle: 0.10, swing: 0.72, heavy: 1.50, dash: -0.40, parry: 0.70, lunge: 0.13, trail: "#b9c7ff" },
  swordshield: { idle: 0.40, swing: 0.96, heavy: 1.36, dash: -0.52, parry: 1.10, lunge: 0.12, trail: "#9df5d6" },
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

// 八套涂装映射到主角装甲/披风/亮边配色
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
  const scabbard = eq?.relic?.sheath || eq?.scabbard || { color: mixHex(tintHex, "#0b1220", 0.65), stripe: skin.accentHex || "#8df3ff", tassel: skin.accentHex || "#ff4d6a" };
  return { skin, accent, armor, cloak, bracer, scabbard, skinId: skin.id };
}

const animStates = new WeakMap();
const PUNCH_LUNGE = 18; // 出拳时整个人跟着往前送
const REACH_STEP = 56; // 范围加成叠上去以后，出手时多跨多远（加满四分之一是 14）
const SWING_TIME = 0.13, HEAVY_TIME = 0.22, DASH_TIME = 0.18, PARRY_TIME = 0.25, DOWN_TIME = 1.6, SWAP_TIME = 0.22;
const READY_TIME = 1.45;
export const FIGURE_SCALE = 1.08; // 城里和试炼场一样大：连帽子约 72 个世界单位（docs/ART_DIRECTION.md）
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
  if ((raised(p) || p.guard?.bash > 0) && wearsShield(game)) return ["parry", 0.5];
  if (game.weapon?.isGuarding?.(game) && !(p.slashSwingTimer > 0)) return ["parry", 0.5]; // 架着刀不动；举着盾能刺
  if (p.bash?.t > 0 || p.wall?.t > 0 || p.wall?.run > 0) return ["parry", 0.5]; // 盾击、顿盾、冲撞
  if (p.ult?.stance) return game.weapon?.isGuarding ? ["parry", 0.5] : ["charge", 0.7]; // 大招：架着等人来
  if (p.quake?.charging && p.dashTimer <= 0) return ["charge", p.quake.t];
  if (p.heave?.ram > 0) return ["dash", p.glide ? clamp(1 - p.glide.t / p.glide.time, 0, 1) : 1]; // 肩撞
  if (p.heave?.charging && !p.glide && p.dashTimer <= 0) return ["charge", Math.min(1, p.heave.t / 1.45)];
  if (p.brace?.up && p.dashTimer <= 0) return ["brace", 0.5];
  if (p.glide) return [p.glide.kind, clamp(1 - p.glide.t / p.glide.time, 0, 1)]; // 后跳或者被锚拽过去
  if (p.dashTimer > 0) return ["dash", clamp(1 - p.dashTimer / (p.dashTotal || DASH_TIME), 0, 1)];
  if (p.slashSwingTimer > 0) {
    const dur = p.slashSwingTimer > SWING_TIME || isLastHit(game, p) ? HEAVY_TIME : SWING_TIME;
    return ["slash", clamp(1 - p.slashSwingTimer / dur, 0, 1)];
  }
  return speed > 25 ? ["run", 0] : ["idle", 0];
}

function handAt(angle, reach, yLift = 2.5) {
  return [CHEST[0] + Math.cos(angle) * reach, CHEST[1] + Math.sin(angle) * reach * 0.84 + yLift];
}

// 拿整面盾打人，三下各走各的路：顶出去、从下往上掀到头顶、从头顶砸到地上。掀完停在头顶，正好是下一下砸的起手。
// 每一行是 [走到几成, 盾面相对准星转了多少, 往前送多远, 上下挪多少]。第一帧就已经贴上人，顿帧停住的正是撞上的那一刻
const SHIELD_PATH = [
  [[0, 0.02, 25, 3], [0.34, 0, 31, 2], [1, 0.02, 20, 3]],
  [[0, 0.5, 21, 9], [0.36, -0.42, 27, -8], [1, -1.42, 8, -21]],
  [[0, -0.5, 22, -10], [0.2, 0.16, 26, 9], [0.7, 0.14, 26, 10], [1, 0.1, 23, 9]],
];
const SHIELD_LUNGE = [15, 8, 11], SHIELD_LEAN = [0.36, -0.1, 0.4], SHIELD_HOLD = [0.2, 0.46, 0.36]; // 身子跟出去多远、怎么倾、打完停多久
const SMEAR = 0.5; // 盾扫过去的残影留到这一下走了多少
// 锚的链子放多长、矛杆伸出多长，尖端才正好落在打得到的地方
const LANCE_TIP = 124; // 不伸长时矛尖离主角多远
function chainReach(game, p, heavy) {
  const far = (p.slashReach || (heavy ? game.weapon.heavyRange : game.weapon.baseRange)) / FIGURE_SCALE;
  return Math.max(0, game.weapon.id === "lance" ? far - LANCE_TIP : far * 0.84 - ANCHOR_HEAD - 12);
}
function shieldPose(stage, k, aim) {
  const path = SHIELD_PATH[stage] || SHIELD_PATH[0], next = Math.max(1, path.findIndex(o => o[0] >= k)), [a, b] = [path[next - 1], path[next]];
  const u = easeOutCubic((k - a[0]) / Math.max(0.001, b[0] - a[0])), [turn, far, lift] = [1, 2, 3].map(i => lerp(a[i], b[i], u));
  return { angle: aim * 0.7 + turn, hand: [CHEST[0] + Math.cos(aim) * far, CHEST[1] + Math.sin(aim) * far * 0.8 + 2 + lift], peak: 0 };
}

// 三段连续攻击轨迹：起手平滑蓄力 → 爆发鞭甩 → 收招缓冲
function strikeContinuous(hold, k, aim, dir, heavy, fromAngle, fromHand, stage, outOfFuel) {
  const move = hold.move === "saw" && outOfFuel ? "smash" : (heavy && hold.heavyMove) || hold.move;
  if (move === "shield") return shieldPose(stage, k, aim);
  if (hold.early) k = hold.early + k * (1 - hold.early);
  const swell = heavy ? 1.14 : 1.0;

  if (move === "thrust") {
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

  const d = move === "smash" ? 1 : dir;
  const backSpan = (hold.from || 1.5) * (heavy ? 1.12 : 0.96);
  const fwdSpan = (hold.to || 1.1) * swell;
  const windAngle = aim - d * backSpan;
  const endAngle = aim + d * fwdSpan;
  const windHand = handAt(windAngle, Math.max(9.5, hold.reach - 2.5), 1.5);
  const endHand = handAt(endAngle, hold.reach + 1.5, 3.0);

  if (k < 0.28) {
    const raw = k / 0.28;
    const u = raw * raw * (2 - raw);
    return { angle: lerpAngle(fromAngle, windAngle, u), hand: mix2(fromHand, windHand, u), peak: 0 };
  }
  if (k < 0.78) {
    const raw = (k - 0.28) / 0.50;
    const s = 1 - Math.pow(1 - raw, 3.1);
    const angle = windAngle + d * (backSpan + fwdSpan) * s;
    const reach = hold.reach + Math.sin(raw * Math.PI) * (heavy ? 5.2 : 3.6);
    return { angle, hand: handAt(angle, reach, 2.2), peak: Math.sin(raw * Math.PI) };
  }
  const u = (k - 0.78) / 0.22;
  const over = Math.sin(u * Math.PI * 0.5) * (heavy ? 0.13 : 0.08) * d * (1 - u * 0.35);
  const angle = endAngle + over;
  return { angle, hand: mix2(endHand, handAt(angle, hold.reach - 0.5, 3.0), u), peak: 0 };
}

function runningFeet(phase, dir, amount, side) {
  const a = phase + (side > 0 ? 0 : Math.PI), lift = Math.max(0, -Math.sin(a) * dir);
  return {
    x: 1 + Math.cos(a) * 13 * amount,
    y: GROUND - lift * 9.5 * amount,
    turn: (lift * 0.5 - Math.max(0, Math.cos(a)) * 0.22) * dir * amount,
  };
}

// 计算收械/拔刃/归鞘时的精细手位、挂点归属（inSocket）、出鞘进度（extract）与折叠比例（collapse）
function computeSheathePose(weaponId, sh, socket, runCarry, phase, breath, stepBob, activeHand, activeAngle, isSlash, p) {
  const stow = sh ? clamp(sh.stow, 0, 1) : 0;
  const sPhase = sh ? sh.phase : "drawn";
  const firstDrawReady = !!(sh?.firstDrawReady || (weaponId === "katana" && p.iaijutsu?.ready));

  // 默认：已完全拔出在手
  if (!sh || (sPhase === "drawn" && stow <= 0.001)) {
    return {
      stow: 0, phase: "drawn", inSocket: false, stowedLook: false,
      extract: 1, collapse: 1, blend: 0,
      handOverride: null, offOverride: null, angleOverride: null,
      socketBlendPos: null, socketBlendAngle: null, socketScale: 1,
      firstDrawReady: false, clashSpark: 0,
    };
  }

  // 收械时的自然空手摆臂位姿（待机垂手放松 / 奔跑反相摆臂；太刀居合蓄势时扶鞘按柄！）
  const swing = Math.cos(phase) * 9.5 * runCarry;
  const swingLift = Math.abs(Math.sin(phase)) * 2.2 * runCarry;
  let freeMain = [
    lerp(8.0, 5.5 + swing, runCarry),
    lerp(5.0 + breath * 0.6, 3.2 - swingLift + stepBob * 0.4, runCarry),
  ];
  let freeOff = [
    lerp(-7.5, -6.0 - swing, runCarry),
    lerp(5.8 + breath * 0.5, 3.8 - swingLift + stepBob * 0.4, runCarry),
  ];
  if (weaponId === "katana" && firstDrawReady) {
    // 居合就绪：左手轻扶鞘口、右手按在刀柄上，奔跑时半按柄随时拔刀
    const holdAmt = lerp(0.95, 0.55, runCarry);
    freeMain = mix2(freeMain, [socket.gripPos[0] + 0.5, socket.gripPos[1] + breath * 0.3], holdAmt);
    freeOff = mix2(freeOff, [socket.offPos[0], socket.offPos[1] + breath * 0.25], holdAmt);
  }

  const drawK = 1 - stow; // 0 = 完全收械，1 = 完全拔出

  // A. 太刀腰鞘（真·入鞘与滑出出鞘！）
  if (socket.kind === "scabbard") {
    if (sPhase === "stowed") {
      return {
        stow: 1, phase: "stowed", inSocket: true, stowedLook: true,
        extract: 0, collapse: 1, blend: 1,
        handOverride: freeMain, offOverride: freeOff, angleOverride: socket.inAngle,
        socketBlendPos: socket.gripPos, socketBlendAngle: socket.inAngle, socketScale: 1,
        firstDrawReady, clashSpark: 0,
      };
    }
    if (sPhase === "drawing") {
      if (drawK < 0.28) {
        // 阶段 1：右手迅速摸向刀柄、左手稳住鞘口
        const u = smoothstep(drawK / 0.28);
        return {
          stow, phase: "drawing", inSocket: true, stowedLook: true,
          extract: 0, collapse: 1, blend: 1,
          handOverride: mix2(freeMain, socket.gripPos, u),
          offOverride: mix2(freeOff, socket.offPos, u),
          angleOverride: socket.inAngle,
          socketBlendPos: socket.gripPos, socketBlendAngle: socket.inAngle, socketScale: 1,
          firstDrawReady, clashSpark: u > 0.7 ? (u - 0.7) / 0.3 : 0,
        };
      }
      if (drawK < 0.72) {
        // 阶段 2：沿鞘轴线向前上方抽出寒光刀刃（slide 同步传给裁剪窗口，保证刀刃只在鞘口前方显露）
        const u = easeOutCubic((drawK - 0.28) / 0.44);
        const slide = u * 22;
        const gx = socket.gripPos[0] + Math.cos(socket.outAngle) * slide;
        const gy = socket.gripPos[1] + Math.sin(socket.outAngle) * slide;
        return {
          stow, phase: "drawing", inSocket: true, stowedLook: false,
          extract: u, clipLen: slide, collapse: 1, blend: 1,
          handOverride: [gx, gy], offOverride: socket.offPos,
          angleOverride: socket.inAngle,
          socketBlendPos: [gx, gy], socketBlendAngle: socket.inAngle, socketScale: 1,
          firstDrawReady, clashSpark: Math.sin(u * Math.PI),
        };
      }
      // 阶段 3：出鞘完毕，顺势甩入战斗架势或直接衔接拔刀斩
      const u = smoothstep((drawK - 0.72) / 0.28);
      const outStart = [socket.gripPos[0] + Math.cos(socket.outAngle) * 20, socket.gripPos[1] + Math.sin(socket.outAngle) * 20];
      return {
        stow, phase: "drawing", inSocket: false, stowedLook: false,
        extract: 1, collapse: 1, blend: 1 - u,
        handOverride: isSlash ? null : mix2(outStart, activeHand, u),
        offOverride: isSlash ? null : mix2(socket.offPos, activeHand, u * 0.5),
        angleOverride: isSlash ? null : lerpAngle(-0.95, activeAngle, u),
        socketBlendPos: null, socketBlendAngle: null, socketScale: 1,
        firstDrawReady, clashSpark: 0,
      };
    }
    // sheathing：振血微甩 -> 刀尖对准鞘口 -> 刀刃滑入腰鞘 -> 咔嗒锁扣松手
    const sk = stow;
    if (sk < 0.26) {
      const u = smoothstep(sk / 0.26);
      const flickHand = [14, -2.5];
      return {
        stow, phase: "sheathing", inSocket: false, stowedLook: false,
        extract: 1, collapse: 1, blend: u,
        handOverride: mix2(activeHand, flickHand, u),
        offOverride: mix2(freeOff, socket.offPos, u * 0.6),
        angleOverride: lerpAngle(activeAngle, -0.18 + Math.sin(u * Math.PI) * 0.16, u),
        socketBlendPos: null, socketBlendAngle: null, socketScale: 1,
        firstDrawReady: false, clashSpark: 0,
      };
    }
    if (sk < 0.46) {
      const u = smoothstep((sk - 0.26) / 0.20);
      const alignPos = [socket.gripPos[0] + Math.cos(socket.outAngle) * 20, socket.gripPos[1] + Math.sin(socket.outAngle) * 20];
      return {
        stow, phase: "sheathing", inSocket: false, stowedLook: false,
        extract: 1, collapse: 1, blend: 1,
        handOverride: mix2([14, -2.5], alignPos, u),
        offOverride: socket.offPos,
        angleOverride: lerpAngle(-0.18, socket.inAngle, u),
        socketBlendPos: null, socketBlendAngle: null, socketScale: 1,
        firstDrawReady: false, clashSpark: 0,
      };
    }
    if (sk < 0.88) {
      const u = smoothstep((sk - 0.46) / 0.42);
      const ext = 1 - u;
      const slide = ext * 22;
      const gx = socket.gripPos[0] + Math.cos(socket.outAngle) * slide;
      const gy = socket.gripPos[1] + Math.sin(socket.outAngle) * slide;
      return {
        stow, phase: "sheathing", inSocket: true, stowedLook: ext < 0.2,
        extract: ext, clipLen: slide, collapse: 1, blend: 1,
        handOverride: [gx, gy], offOverride: socket.offPos,
        angleOverride: socket.inAngle,
        socketBlendPos: [gx, gy], socketBlendAngle: socket.inAngle, socketScale: 1,
        firstDrawReady: false, clashSpark: u > 0.85 ? (u - 0.85) / 0.15 : 0,
      };
    }
    const u = smoothstep((sk - 0.88) / 0.12);
    return {
      stow, phase: "sheathing", inSocket: true, stowedLook: true,
      extract: 0, collapse: 1, blend: 1,
      handOverride: mix2(socket.gripPos, freeMain, u),
      offOverride: mix2(socket.offPos, freeOff, u),
      angleOverride: socket.inAngle,
      socketBlendPos: socket.gripPos, socketBlendAngle: socket.inAngle, socketScale: 1,
      firstDrawReady: false, clashSpark: 1 - u,
    };
  }

  // B. 双星影刃：腰侧双短鞘交叉拔刃/归鞘
  if (socket.kind === "twin_scabbard") {
    if (sPhase === "stowed") {
      return {
        stow: 1, phase: "stowed", inSocket: true, stowedLook: true,
        extract: 0, collapse: 1, blend: 1,
        handOverride: freeMain, offOverride: freeOff, angleOverride: socket.inAngle,
        socketBlendPos: socket.gripPos, socketBlendAngle: socket.inAngle, socketScale: 1,
        firstDrawReady, clashSpark: 0,
      };
    }
    if (sPhase === "drawing") {
      if (drawK < 0.30) {
        const u = smoothstep(drawK / 0.30);
        return {
          stow, phase: "drawing", inSocket: true, stowedLook: true,
          extract: 0, collapse: 1, blend: 1,
          handOverride: mix2(freeMain, socket.gripPos, u),
          offOverride: mix2(freeOff, socket.offPos, u),
          angleOverride: socket.inAngle,
          socketBlendPos: socket.gripPos, socketBlendAngle: socket.inAngle, socketScale: 1,
          firstDrawReady, clashSpark: 0,
        };
      }
      if (drawK < 0.72) {
        const u = easeOutCubic((drawK - 0.30) / 0.42);
        const slide = u * 16;
        const mPos = [socket.gripPos[0] + Math.cos(socket.outAngle) * slide, socket.gripPos[1] + Math.sin(socket.outAngle) * slide];
        const oPos = [socket.offPos[0] + Math.cos(socket.outAngle) * slide, socket.offPos[1] + Math.sin(socket.outAngle) * slide];
        return {
          stow, phase: "drawing", inSocket: true, stowedLook: false,
          extract: u, clipLen: slide, collapse: 1, blend: 1,
          handOverride: mPos, offOverride: oPos, angleOverride: socket.inAngle,
          socketBlendPos: mPos, socketBlendAngle: socket.inAngle, socketScale: 1,
          firstDrawReady, clashSpark: Math.sin(u * Math.PI),
        };
      }
      const u = smoothstep((drawK - 0.72) / 0.28);
      return {
        stow, phase: "drawing", inSocket: false, stowedLook: false,
        extract: 1, collapse: 1, blend: 1 - u,
        handOverride: isSlash ? null : mix2([15, -4], activeHand, u),
        offOverride: isSlash ? null : mix2([8, 2], freeOff, u * 0.3),
        angleOverride: isSlash ? null : lerpAngle(-0.6, activeAngle, u),
        socketBlendPos: null, socketBlendAngle: null, socketScale: 1,
        firstDrawReady, clashSpark: 0,
      };
    }
    const sk = stow;
    if (sk < 0.42) {
      const u = smoothstep(sk / 0.42);
      return {
        stow, phase: "sheathing", inSocket: false, stowedLook: false,
        extract: 1, collapse: 1, blend: 1,
        handOverride: mix2(activeHand, [14, -3], u),
        offOverride: mix2(freeOff, [10, 2], u),
        angleOverride: lerpAngle(activeAngle, socket.inAngle, u),
        socketBlendPos: null, socketBlendAngle: null, socketScale: 1,
        firstDrawReady: false, clashSpark: 0,
      };
    }
    if (sk < 0.85) {
      const u = smoothstep((sk - 0.42) / 0.43);
      const ext = 1 - u, slide = ext * 16;
      const mPos = [socket.gripPos[0] + Math.cos(socket.outAngle) * slide, socket.gripPos[1] + Math.sin(socket.outAngle) * slide];
      const oPos = [socket.offPos[0] + Math.cos(socket.outAngle) * slide, socket.offPos[1] + Math.sin(socket.outAngle) * slide];
      return {
        stow, phase: "sheathing", inSocket: true, stowedLook: ext < 0.2,
        extract: ext, clipLen: slide, collapse: 1, blend: 1,
        handOverride: mPos, offOverride: oPos, angleOverride: socket.inAngle,
        socketBlendPos: mPos, socketBlendAngle: socket.inAngle, socketScale: 1,
        firstDrawReady: false, clashSpark: u > 0.82 ? 1 : 0,
      };
    }
    const u = smoothstep((sk - 0.85) / 0.15);
    return {
      stow, phase: "sheathing", inSocket: true, stowedLook: true,
      extract: 0, collapse: 1, blend: 1,
      handOverride: mix2(socket.gripPos, freeMain, u),
      offOverride: mix2(socket.offPos, freeOff, u),
      angleOverride: socket.inAngle,
      socketBlendPos: socket.gripPos, socketBlendAngle: socket.inAngle, socketScale: 1,
      firstDrawReady: false, clashSpark: 1 - u,
    };
  }

  // 断江巨剑：没有地方挂，收了劲就换成单手拖着，另一只手空出来摆
  if (socket.kind === "drag") {
    return {
      stow, phase: sPhase, inSocket: false, stowedLook: stow > 0.5,
      extract: 1, collapse: 1, blend: stow,
      handOverride: null, offOverride: stow > 0.5 ? freeOff : null, angleOverride: null,
      socketBlendPos: null, socketBlendAngle: null, socketScale: 1,
      firstDrawReady, clashSpark: sPhase === "drawing" ? Math.sin(drawK * Math.PI) : 0,
    };
  }

  // C. 裂星重拳：一直戴在双臂，收甲时自然垂摆卸压熄火；启拳时双拳胸前对撞迸出烈焰点火！
  if (socket.kind === "sleeve") {
    const hangAngle = lerp(1.18, 0.95 - Math.cos(phase) * 0.45, runCarry);
    if (sPhase === "stowed") {
      return {
        stow: 1, phase: "stowed", inSocket: false, stowedLook: true,
        extract: 1, collapse: 1, blend: 1,
        handOverride: freeMain, offOverride: freeOff, angleOverride: hangAngle,
        socketBlendPos: null, socketBlendAngle: null, socketScale: 1,
        firstDrawReady, clashSpark: 0,
      };
    }
    if (sPhase === "drawing") {
      if (drawK < 0.48) {
        const u = smoothstep(drawK / 0.48);
        return {
          stow, phase: "drawing", inSocket: false, stowedLook: u < 0.65,
          extract: 1, collapse: 1, blend: 1,
          handOverride: mix2(freeMain, socket.clashMain, u),
          offOverride: mix2(freeOff, socket.clashOff, u),
          angleOverride: lerpAngle(hangAngle, -0.15, u),
          socketBlendPos: null, socketBlendAngle: null, socketScale: 1,
          firstDrawReady, clashSpark: u > 0.72 ? (u - 0.72) / 0.28 : 0,
        };
      }
      const u = smoothstep((drawK - 0.48) / 0.52);
      return {
        stow, phase: "drawing", inSocket: false, stowedLook: false,
        extract: 1, collapse: 1, blend: 1 - u,
        handOverride: isSlash ? null : mix2(socket.clashMain, activeHand, u),
        offOverride: isSlash ? null : mix2(socket.clashOff, [4, -4], u),
        angleOverride: isSlash ? null : lerpAngle(-0.15, activeAngle, u),
        socketBlendPos: null, socketBlendAngle: null, socketScale: 1,
        firstDrawReady, clashSpark: Math.max(0, 1 - u * 2.2),
      };
    }
    const sk = stow;
    if (sk < 0.42) {
      const u = smoothstep(sk / 0.42);
      return {
        stow, phase: "sheathing", inSocket: false, stowedLook: u > 0.55,
        extract: 1, collapse: 1, blend: 1,
        handOverride: mix2(activeHand, [10, 6], u),
        offOverride: mix2([4, -3], [-4, 7], u),
        angleOverride: lerpAngle(activeAngle, 1.05, u),
        socketBlendPos: null, socketBlendAngle: null, socketScale: 1,
        firstDrawReady: false, clashSpark: 0,
      };
    }
    const u = smoothstep((sk - 0.42) / 0.58);
    return {
      stow, phase: "sheathing", inSocket: false, stowedLook: true,
      extract: 1, collapse: 1, blend: 1,
      handOverride: mix2([10, 6], freeMain, u),
      offOverride: mix2([-4, 7], freeOff, u),
      angleOverride: lerpAngle(1.05, hangAngle, u),
      socketBlendPos: null, socketBlendAngle: null, socketScale: 1,
      firstDrawReady: false, clashSpark: 0,
    };
  }

  // D. 背挂/腰挂兵器（重镰、磁轨星矛、霜鲸锚、熔锻战锤、冰弦弓、相位回旋刃、咆哮链锯）
  const baseCollapse = socket.collapse || 1;
  const curCollapse = lerp(baseCollapse, 1, smoothstep((drawK - 0.28) / 0.54));

  if (sPhase === "stowed") {
    return {
      stow: 1, phase: "stowed", inSocket: true, stowedLook: true,
      extract: 1, collapse: baseCollapse, blend: 1,
      handOverride: freeMain, offOverride: freeOff, angleOverride: socket.angle,
      socketBlendPos: socket.pos, socketBlendAngle: socket.angle, socketScale: socket.scale,
      firstDrawReady, clashSpark: 0,
    };
  }
  if (sPhase === "drawing") {
    if (drawK < 0.34) {
      // 阶段 1：主手伸向肩背/腰扣挂点抓握兵器柄
      const u = smoothstep(drawK / 0.34);
      return {
        stow, phase: "drawing", inSocket: true, stowedLook: true,
        extract: 1, collapse: baseCollapse, blend: 1,
        handOverride: mix2(freeMain, socket.reachHand, u),
        offOverride: freeOff,
        angleOverride: socket.angle,
        socketBlendPos: socket.pos, socketBlendAngle: socket.angle, socketScale: socket.scale,
        firstDrawReady, clashSpark: 0,
      };
    }
    // 阶段 2：挂点转手！兵器沿外扩弧线甩出展开（星矛伸展、链锯左手拉绳点火、弓点亮冰弦）
    const u = easeOutCubic((drawK - 0.34) / 0.66);
    const arcLift = Math.sin(u * Math.PI);
    const handNow = isSlash
      ? activeHand
      : [lerp(socket.reachHand[0], activeHand[0], u) + 3.5 * arcLift, lerp(socket.reachHand[1], activeHand[1], u) - 4.5 * arcLift];
    const angNow = isSlash ? activeAngle : lerpAngle(socket.angle, activeAngle, u);
    let offNow = null;
    if (socket.pullCord && u < 0.72) {
      // 链锯专属：副手向后猛拉启动拉绳！
      const tug = Math.sin((u / 0.72) * Math.PI);
      offNow = [lerp(freeOff[0], -14, tug), lerp(freeOff[1], -3, tug)];
    }
    return {
      stow, phase: "drawing", inSocket: false, stowedLook: u < 0.25,
      extract: 1, collapse: curCollapse, blend: 1 - u,
      handOverride: handNow, offOverride: offNow, angleOverride: angNow,
      socketBlendPos: null, socketBlendAngle: null, socketScale: lerp(socket.scale, 1, u),
      firstDrawReady, clashSpark: socket.pullCord || socket.collapse ? arcLift : 0,
    };
  }
  // sheathing：先将兵器沿弧线优雅甩回背挂/腰扣 -> 挂扣锁合闪光 -> 双手自然垂回摆臂
  const sk = stow;
  if (sk < 0.66) {
    const u = smoothstep(sk / 0.66);
    const arcLift = Math.sin(u * Math.PI);
    const handNow = [lerp(activeHand[0], socket.reachHand[0], u) + 3 * arcLift, lerp(activeHand[1], socket.reachHand[1], u) - 4 * arcLift];
    return {
      stow, phase: "sheathing", inSocket: false, stowedLook: u > 0.75,
      extract: 1, collapse: lerp(1, baseCollapse, u), blend: u,
      handOverride: handNow, offOverride: mix2(freeOff, freeOff, u),
      angleOverride: lerpAngle(activeAngle, socket.angle, u),
      socketBlendPos: null, socketBlendAngle: null, socketScale: lerp(1, socket.scale, u),
      firstDrawReady: false, clashSpark: u > 0.85 ? (u - 0.85) / 0.15 : 0,
    };
  }
  const u = smoothstep((sk - 0.66) / 0.34);
  return {
    stow, phase: "sheathing", inSocket: true, stowedLook: true,
    extract: 1, collapse: baseCollapse, blend: 1,
    handOverride: mix2(socket.reachHand, freeMain, u),
    offOverride: freeOff,
    angleOverride: socket.angle,
    socketBlendPos: socket.pos, socketBlendAngle: socket.angle, socketScale: socket.scale,
    firstDrawReady: false, clashSpark: Math.max(0, 1 - u * 2.5),
  };
}

export function computeHeroAnim(game, p, t) {
  const st = stateFor(game, t);
  const weaponId = game.weapon?.id || "katana";
  const wm = WEAPON_MOTION[weaponId] || WEAPON_MOTION.katana;
  const baseHold = HOLD[weaponId] || HOLD.katana;
  const hold = wearsShield(game) ? { ...baseHold, shield: true, wrist: true } : baseHold;
  const socket = STOW_SOCKET[weaponId] || STOW_SOCKET.katana;
  const dt = clamp(t - st.lastT, 0, 0.1);
  const snap = st.fresh;
  st.lastT = t;
  st.fresh = false;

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
  const action = HERO_ACTION_BY_ID[state] || HERO_ACTION_BY_ID.parry; // 蓄力没有自己的帧数，和格挡一样数
  const face = Math.cos(p.aimAngle || 0) < 0 ? -1 : 1;
  const aim = Math.atan2(Math.sin(p.aimAngle || 0), Math.abs(Math.cos(p.aimAngle || 0)));
  const heavy = isLastHit(game, p);
  const liveSwingDir = -(p.bladeSide || 1) * face;
  const moveDir = (p.vx || 0) * face < -12 ? -1 : 1;

  const sawing = weaponId === "chainsaw" && !!((p.chainsawState?.sawing && !p.chainsawBlunt) || p.sawRev?.on || p.sawRev?.gap > 0.12);
  const biting = sawing && !!p.chainsawState?.biting;
  const drawingBow = weaponId === "bow" && !!p.bowState?.drawing;
  const bowShots = p.bowState?.shots || 0;
  if (!snap && weaponId === "bow" && bowShots > st.prevBowShots) st.bowRecoil = 0.24;
  st.prevBowShots = bowShots;
  st.bowRecoil = Math.max(0, st.bowRecoil - dt);
  const sawBlend = go("sawBlend", sawing ? 1 : 0, sawing ? 16 : 9);

  const fighting = ["slash", "parry", "charge", "brace", "leap", "hurt"].includes(state)
    || sawing || drawingBow || st.bowRecoil > 0
    || !game.world
    || (game.enemies || []).some(e => e.alert && e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 380);
  st.ready = fighting ? READY_TIME : Math.max(0, st.ready - dt);

  st.phase += speed * dt / STRIDE * TAU * moveDir;
  const run = go("run", state === "run" ? clamp(speed / 200, 0.45, 1) : 0, 14);
  const runCarry = go("runCarry", state === "run" ? clamp(speed / 210, 0, 1) : 0, 10);
  const fwdSpd = clamp(((p.vx || 0) * face) / 340, -1.2, 1.2);
  const vertSpd = clamp((p.vy || 0) / 340, -1.2, 1.2);
  const velLagX = go("velLagX", fwdSpd, 9);
  const velLagY = go("velLagY", vertSpd, 9);

  const tired = weariness(p), breath = Math.sin(t * 2.3) * (1 + tired * 1.8); // 残血时喘得重，肩膀起伏大；只是样子，不影响走路和出手
  const stepBob = -Math.abs(Math.sin(st.phase)) * 2.4 * run;
  // 影步穿身要立刻回头。沿用走路时的翻面插值会让命中顿帧停在侧身最薄的一瞬。
  if (weaponId === "daggers" && p.shadowStep?.trail) st.turn = face;
  const turn = go("turn", face, 24);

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
    st.swingAt = t;
    st.followT = 0;
  }
  if (!snap && st.prevSwingTimer > 0 && p.slashSwingTimer <= 0 && !["dash", "parry", "hurt", "down"].includes(state)) {
    st.followDur = hold.tower ? SHIELD_HOLD[st.swingStage] ?? 0.3 : st.swingHeavy ? 0.34 : 0.22;
    st.followT = st.followDur;
  }
  if (["dash", "parry", "hurt", "down"].includes(state)) st.followT = 0;
  st.prevSwingTimer = p.slashSwingTimer || 0;
  st.prevComboStep = p.comboStep ?? 0;

  const prog = isSlash ? clamp(1 - p.slashSwingTimer / Math.max(0.05, st.swingDur || SWING_TIME), 0, 1) : rawProg;

  // 巨剑出手、剑还没收回来的这段时间，和右键肩撞（heave-pose.js）
  const heave = hold.heave ? heaveSwing(st, { isSlash, state, prog, t }) : null, ramming = p.heave?.ram > 0;
  const body = heave ? heaveBody(heave) : ramming ? RAM : null;
  const heaveLunge = hold.heave ? go("heaveLunge", body?.lunge || 0, isSlash || ramming ? 45 : 10) : 0;
  const stretched = isSlash && !hold.heave && !["lance", "anchor", "whipsword"].includes(weaponId) ? growOf(p) : 1; // 这几把自己会伸长，巨剑看地沟
  const lunge = go("reachStep", (stretched - 1) * REACH_STEP, isSlash ? 45 : 10) + (heaveLunge > 0.1 ? heaveLunge : hold.guns ? 0 : hold.tower ? go("shieldLunge", isSlash ? SHIELD_LUNGE[st.swingStage] ?? 8 : p.wall?.run > 0 ? 10 : 0, isSlash ? 60 : 12) : isSlash ? bell(prog) * (hold.move === "punch" ? PUNCH_LUNGE : st.swingHeavy ? 5.2 : 3.2) : sawBlend * 2.4);
  let leanGoal = (p.sprinting ? 0.3 : 0.14) * run * moveDir; // 加速跑时身子压低往前倾
  if (hold.drag) leanGoal += DRAG.lean * run * moveDir;
  if (body) leanGoal = body.lean;
  else if (state === "dash") leanGoal = (0.48 - prog * 0.18) * moveDir;
  else if (isSlash) {
    leanGoal = hold.guns ? 0.04 : hold.tower ? SHIELD_LEAN[st.swingStage] ?? 0.2 : hold.move === "smash"
      ? lerp(-0.22, 0.30, easeOutCubic(prog))
      : hold.move === "thrust"
        ? lerp(-0.12, 0.24, easeOutCubic(prog))
        : (0.06 + bell(prog) * 0.13) * (st.swingHeavy ? 1.25 : 1);
  } else if (sawBlend > 0.05) leanGoal = lerp(leanGoal, 0.20, sawBlend);
  else if (drawingBow) leanGoal = -0.10;
  else if (p.wall?.run > 0) leanGoal = 0.46; // 顶着盾冲，整个人压在盾上
  else if (state === "parry") leanGoal = -0.12;
  else if (state === "charge") leanGoal = -0.16 - rawProg * 0.1;
  else if (state === "brace") leanGoal = 0.2;
  else if (state === "leap") leanGoal = -0.5 + prog * 0.35; // 蹬出去身子往后仰
  else if (state === "hurt") leanGoal = -0.26;
  const lean = go("lean", leanGoal, isSlash || ramming || state === "leap" ? 30 : 14);
  const crouch = go("crouch", body ? body.crouch : isSlash ? 2.6 : state === "dash" ? 4.0 : state === "parry" ? 2.2 : state === "charge" ? 2.5 + rawProg * 2 : state === "brace" ? 4.2 : sawBlend * 2.2, 18);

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

  const shoulderArc = hold.shoulderCarry ? Math.sin(relaxed * Math.PI) : 0;
  let baseAngle = lerpAngle(guardAngle, carryAngle, relaxed);
  let baseHand = mix2(guardHand, carryHand, relaxed);
  if (shoulderArc > 0.01) {
    baseHand = [baseHand[0] + 2.2 * shoulderArc, baseHand[1] - 2.6 * shoulderArc];
  }

  const bobY = stepBob + crouch + tired * 1.6 * (1 - run) - (state === "leap" ? bell(prog) * 15 : 0) + breath * 0.7 * (1 - run);
  const view = { aim, lean, bobY, ground: GROUND }, stuck = heave && heavePose(heave, view);
  let targetAngle = baseAngle;
  let targetHand = baseHand;
  let followRate = 13;
  let directDrive = false;
  let swingPeak = 0;

  if (isSlash && hold.guns) { // 开枪：手一直端着，只往后顶一下
    const kick = p.guns?.kick[0] || 0;
    targetAngle = aim - kick * 0.42;
    targetHand = handAt(aim, hold.reach + 4 - kick * 7, 0.5 - kick * 2);
    directDrive = true;
  } else if (heave) {
    if (!isSlash) st.followT = Math.max(0, st.followT - dt * (speed > 180 ? 1.55 : 1));
    targetAngle = stuck.angle;
    targetHand = stuck.hand;
    directDrive = true;
  } else if (isSlash) {
    const s = strikeContinuous(
      hold, prog, aim, st.swingDir, st.swingHeavy,
      st.swingFromAngle, st.swingFromHand, st.swingStage, !!p.chainsawBlunt
    );
    targetAngle = s.angle;
    targetHand = s.hand;
    if (weaponId === "anchor" && st.swingHeavy && game.lastAnchorAttack?.hammerStunned != null) { // 重锤路线的第三下：连锚带链抡满一整圈
      targetAngle = aim - TAU * (1 - easeOutCubic(prog)) * 0.94;
      targetHand = handAt(targetAngle, hold.reach + 3, 2);
    }
    swingPeak = s.peak || 0;
    directDrive = true;
    st.lastSlashEndAngle = targetAngle;
    st.lastSlashEndHand = targetHand;
  } else if (state === "parry" && hold.tower) { // 双手把盾顶在身前；顿盾那一下往下压
    const down = p.wall?.t > 0 ? 5 : 0;
    targetAngle = aim * 0.6;
    const far = p.wall?.run > 0 ? 23 : 13;
    targetHand = [CHEST[0] + Math.cos(aim) * far, CHEST[1] + Math.sin(aim) * far * 0.7 + 6 + down];
    followRate = 30;
  } else if (state === "parry" && hold.shield) { // 盾在前面，剑收在身侧，剑尖朝前
    targetAngle = aim - 0.12;
    targetHand = [-5, -3];
    followRate = 30;
  } else if (state === "parry") {
    targetAngle = -1.15 - bell(prog) * 0.25;
    targetHand = [14 + bell(prog) * 3, -8];
    followRate = 32;
  } else if (state === "charge") { // 锤子举过肩往后压，蓄得越满抖得越厉害
    targetAngle = -2.1 - rawProg * 0.32 + Math.sin(t * 46) * 0.02 * (1 + rawProg * 2);
    targetHand = [4 - rawProg * 3, -13 - rawProg * 3];
    followRate = 16;
  } else if (state === "brace") { // 枪端平，顶在身前不动
    targetAngle = aim;
    targetHand = handAt(aim, hold.reach + 5, 3.5);
    followRate = 26;
  } else if (state === "dash" && p.heave?.charging) { // 蓄着力撞过去、闪过去，剑还扛在肩上
    ({ angle: targetAngle, hand: targetHand } = shouldered(lean));
    followRate = 24;
  } else if (state === "dash") {
    targetAngle = (hold.off === "own" ? 2.55 : hold.shoulderCarry ? -2.28 : 2.35) + prog * 0.24;
    targetHand = hold.shoulderCarry ? [4, -4] : [-5 + prog * 4, 1];
    followRate = 24;
  } else if (state === "hurt") {
    targetAngle = 1.05;
    targetHand = [9, 5];
    followRate = 22;
  } else if (sawBlend > 0.02) {
    const vibA = Math.sin(t * 74) * (biting ? 0.036 : 0.014) * sawBlend;
    const vibX = Math.sin(t * 92) * (biting ? 1.6 : 0.7) * sawBlend;
    const sawGoalHand = handAt(aim, hold.reach + 6.5 - (biting ? 1.5 : 0) + vibX, 2.0);
    targetAngle = lerpAngle(baseAngle, aim + vibA, sawBlend);
    targetHand = mix2(baseHand, sawGoalHand, sawBlend);
    followRate = 22;
  } else if (drawingBow || st.bowRecoil > 0) {
    const rec = st.bowRecoil > 0 ? Math.sin((st.bowRecoil / 0.24) * Math.PI) : 0;
    targetAngle = aim - rec * 0.16;
    targetHand = handAt(targetAngle, hold.reach + 1.5 - rec * 2.5, 1.5 - rec * 1.8);
    followRate = drawingBow ? 20 : 14;
  } else if (st.followT > 0) {
    const comboWaiting = (p.comboReset || 0) > 0.10 && speed < 140;
    const speedFactor = speed > 180 ? 1.55 : comboWaiting ? 0.72 : 1.0;
    st.followT = Math.max(0, st.followT - dt * speedFactor);
    const u = smoothstep(1 - st.followT / Math.max(0.05, st.followDur));
    const blendBack = comboWaiting ? smoothstep(Math.max(0, (u - 0.35) / 0.65)) : u;
    targetAngle = lerpAngle(st.lastSlashEndAngle, baseAngle, blendBack);
    targetHand = mix2(st.lastSlashEndHand, baseHand, blendBack);
    followRate = 16;
  }

  // 收械/拔刃/归鞘过渡层：接管自由摆臂与挂点摸柄交接（不拦截冲刺/受击/倒地）
  const allowSheathe = !["dash", "hurt", "down"].includes(state);
  const sheathePose = computeSheathePose(
    weaponId, allowSheathe ? p.sheathe : null, socket,
    runCarry, st.phase, breath, stepBob, targetHand, targetAngle, isSlash, p
  );
  if (sheathePose.handOverride) {
    targetHand = sheathePose.handOverride;
    followRate = Math.max(followRate, 26);
  }
  if (sheathePose.angleOverride != null) {
    targetAngle = sheathePose.angleOverride;
    followRate = Math.max(followRate, 26);
  }

  const prevRenderedAngle = st.angle ?? targetAngle;
  let angle, handX, handY;
  if (snap || directDrive || sheathePose.phase === "drawing" || sheathePose.phase === "sheathing") {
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
  // 拖在地上的剑：人走到哪，剑尖按地面上的方向跟过来
  const poseTurn = Math.abs(turn) < 0.18 ? 0.18 * face : turn;
  let drag = null, dragK = 0;
  if (hold.drag) {
    st.trail = snap || st.trail === undefined ? (face > 0 ? Math.PI : 0) : ramming ? stepTrail(st.trail, { vx: Math.cos(p.aimAngle) * DRAG.fullSpeed, vy: Math.sin(p.aimAngle) * DRAG.fullSpeed }, dt * RAM.rush) : stepTrail(st.trail, p, dt);
    if (isSlash) { const a = restAngle(heave, aim); st.trail = Math.atan2(Math.sin(a), Math.cos(a) * face); } // 剑停在哪边，就落在哪边
    const loose = !["slash", "charge", "hurt", "down"].includes(state) && st.followT <= 0 && !p.heave?.charging;
    if (!loose) st.drop = 0;
    else if (!st.drop) st.dropFrom = { angle, hand: [handX, handY], stretch: st.reach || 1 };
    if (loose) st.drop = snap ? 1 : Math.min(1, (st.drop || 1e-4) + dt / DRAG.drop); // 同一帧画两遍（身体、泛光）不能差一点点
    if (loose) {
      drag = dragPose({ trail: st.trail, turn: poseTurn, lean, bobY, ground: GROUND });
      dragK = st.drop * st.drop; // 越落越快
      angle = st.angle = lerpAngle(st.dropFrom.angle, drag.angle, dragK);
      [handX, handY] = mix2(st.dropFrom.hand, drag.hand, dragK);
      Object.assign(st, { handX, handY });
    }
    st.reach = stuck?.stretch ?? (drag ? lerp(st.dropFrom.stretch, drag.stretch, dragK) : 1);
    const end = drag ? drag.tip : stuck?.down ? [stuck.tip[0] * poseTurn + Math.cos(p.aimAngle) * lunge, stuck.tip[1] + Math.sin(p.aimAngle) * lunge * 0.7] : [0, 0];
    st.tip = { down: dragK >= 1 || !!stuck?.down, x: p.x + end[0] * FIGURE_SCALE, y: p.y + end[1] * FIGURE_SCALE };
  }
  const rawVel = dt > 0.001 ? clamp(wrapAngle(angle - prevRenderedAngle) / dt, -36, 36) : 0;
  const angVel = snap ? 0 : go("angVel", rawVel, 22);

  let flipSign = 1;
  if (hold.move === "sweep" && !sheathePose.inSocket) {
    if (isSlash) {
      flipSign = st.swingDir >= 0 ? 1 : -1;
    } else if (hold.shoulderCarry) {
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
    socket,
    sheathe: sheathePose,
    draw: go("draw", drawingBow ? clamp((p.bowState.drawTime || 0) / 0.55, 0.14, 1) : 0, drawingBow ? 28 : 48),
    rev: sawBlend,
    flip: flipSign,
    aim,
    smear: hold.tower && isSlash && prog < SMEAR ? { hand: st.swingFromHand, angle: st.swingFromAngle, power: 1 - prog / SMEAR } : null,
    chainOut: weaponId === "anchor" || weaponId === "lance" ? go("chainOut", isSlash && prog < 0.8 ? chainReach(game, p, st.swingHeavy) : 0, isSlash ? (weaponId === "lance" ? 200 : 46) : 15) /* 矛一出手就到头，顿帧停住的正是刺中的那一刻 */ : 0,
    grow: go("grow", stretched, isSlash ? 200 : 9),
    ghosts: heave && heaveGhosts(heave, view), swath: heave && heaveSwath(heave, view),
    stretch: hold.drag ? st.reach : 1,
    shouldered: state === "dash" && !!p.heave?.charging,
    underBody: stuck ? stuck.behind : !!drag?.behind && dragK > 0.6,
    angVel: isSlash ? angVel : 0,
    swingPeak,
    spin: (st.spin = (st.spin ?? 0.6) + dt * (isSlash ? 28 : sheathePose.stowedLook ? 0 : 1.8 + runCarry * 3.5)),
    guns: hold.guns ? p.guns?.kick || [0, 0] : null,
    punch: isSlash && !hold.guns && (hold.slam ? st.swingStage === hold.slam : st.swingStage % 2 === 1),
    shieldOut: go("shieldOut", hold.wrist ? (p.guard?.bash > 0 ? 1.7 : raised(p) ? 1 : 0) : hold.shield ? (p.bash?.t > 0 ? 1.7 : p.ult?.stance || game.weapon?.isGuarding?.(game) ? 1 : 0) : 0, 26),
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
      if (state === "leap") { // 前脚蹬出去再收回来，后脚拖在下面
        return side > 0 ? { x: lerp(27, 10, prog), y: GROUND - lerp(17, 0, prog), turn: -0.9 * (1 - prog) } : { x: lerp(-4, -9, prog), y: GROUND - bell(prog) * 4, turn: 0.35 * bell(prog) };
      }
      return isSlash ? { ...foot, x: foot.x + side * (heave ? body.stance : st.swingHeavy ? 4.2 : 2.6) + lunge * 0.4 } : foot;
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
    bobY,
    scale: (1 - 0.08 * fallen) * (1 + 0.03 * swapT),
    scaleX: go("stretch", state === "dash" ? 1.12 : 1, 22),
    turn: poseTurn,
    bodyRot: lean,
    sway: Math.sin(t * 2.1) * 2.4 + Math.sin(st.phase) * 1.6 * run,
    capeFlow: go("cape", state === "dash" ? 20 : isSlash ? 13 : state === "hurt" ? -4 : 10 * run + 1.5 + breath, 11) + Math.sin(t * 9) * 1.4 * run,
    stride: run * 10,
    weaponSwing: swingPeak,
    weaponLift: swapT,
    weaponX: 0,
    weaponY: 0,
    weaponScale: (1 - swapT * 0.22) * (sheathePose.socketScale || 1),
    hatTilt: Math.sin(t * 1.6) * 0.03 - lean * 0.35 + Math.sin(st.phase * 2) * 0.02 * run,
    hatLift: breath * 0.3 * (1 - run),
    glow: Math.max(swapT, spiritGlow(p) * 1.6, sawBlend * 0.6, sheathePose.clashSpark * 0.7, state === "parry" ? bell(prog) : state === "dash" ? 1 - prog * 0.4 : 0),
    alpha: 1 - 0.12 * fallen,
    downRot: 1.28 * fallen,
  };
  const pal = heroSkinPalette(game.world?.gear?.getEquipped?.() || null, game.__skinOverride || null);
  return { state, action, frame, frameCount, progress: prog, pose, pal, rig, aim, face, weaponId, weaponMotion: wm, swapT, speed };
}

// 剑尖拖在地上的位置（世界坐标），没拖着就是 null
export const dragTipOf = game => animStates.get(game)?.tip || null;
// 竖劈砸在地上哪一点（世界坐标）
export const chopSpotOf = (p, aim) => chopSpot(p, aim, FIGURE_SCALE, GROUND);
// 横扫停住时剑尖磕在地上哪一点（世界坐标）
export const sweepSpotOf = p => { const face = Math.cos(p.aimAngle || 0) < 0 ? -1 : 1; return sweepSpot(p, Math.atan2(Math.sin(p.aimAngle || 0), Math.abs(Math.cos(p.aimAngle || 0))), face, FIGURE_SCALE, GROUND); };
export function resetHeroAnim(game) { if (game && typeof game === "object") animStates.delete(game); }
export { mixHex, rgbHex };
