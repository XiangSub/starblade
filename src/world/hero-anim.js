// 主角的动作与涂装。姿势全部连续计算，没有一格一格的帧：身体、手、脚、兵器各自往目标靠，换动作时不会跳。
// frame / frameCount 只给检查和诊断用，不决定画面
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

// 六把兵器各自的收刀角、挥砍幅度、冲刺姿态与重击加成
export const WEAPON_MOTION = Object.freeze({
  katana:   { idle: 0.42, swing: 1.55, heavy: 1.28, dash: -0.72, parry: 1.05, lunge: 0.08, trail: "#7ff2ff" },
  daggers:  { idle: 0.36, swing: 1.30, heavy: 1.18, dash: -0.55, parry: 1.25, lunge: 0.05, trail: "#c084fc" },
  scythe:   { idle: 0.52, swing: 1.75, heavy: 1.34, dash: -0.88, parry: 0.95, lunge: 0.06, trail: "#ff5a78" },
  lance:    { idle: 0.16, swing: 0.58, heavy: 1.22, dash: -0.32, parry: 0.82, lunge: 0.16, trail: "#ffd98a" },
  chakram:  { idle: 0.46, swing: 1.42, heavy: 1.24, dash: -0.62, parry: 1.16, lunge: 0.05, trail: "#7dffb4" },
  gauntlets:{ idle: 0.30, swing: 1.02, heavy: 1.42, dash: -0.48, parry: 0.90, lunge: 0.12, trail: "#ffa04a" },
  anchor:   { idle: 0.58, swing: 1.66, heavy: 1.46, dash: -0.80, parry: 0.88, lunge: 0.10, trail: "#7dd3fc" },
  bow:      { idle: 0.24, swing: 0.62, heavy: 1.08, dash: -0.36, parry: 0.78, lunge: 0.04, trail: "#a5f3fc" },
  hammer:   { idle: 0.62, swing: 1.82, heavy: 1.54, dash: -0.86, parry: 0.84, lunge: 0.11, trail: "#ff9f43" },
  chainsaw: { idle: 0.34, swing: 1.18, heavy: 1.38, dash: -0.60, parry: 0.92, lunge: 0.14, trail: "#ff5a48" },
});

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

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

// 八套涂装（含当前装备的涂装）映射到主角装甲/披风/亮边配色；装备外观（斗笠/披风/刀鞘/护手）优先覆盖对应部位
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
const SWING_TIME = 0.13, HEAVY_TIME = 0.22, DASH_TIME = 0.18, PARRY_TIME = 0.25, DOWN_TIME = 1.6, SWAP_TIME = 0.2;
const READY_TIME = 1.4; // 出手之后这么久才放松，把兵器扛回肩上
const STRIDE = 84; // 走这么远算一个左右脚的循环
const CHEST = [0, -11], GROUND = 24;

const ease = k => 1 - Math.pow(1 - k, 3);
const bell = k => Math.sin(clamp(k, 0, 1) * Math.PI);
const mix2 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
// 每帧往目标靠近一点；电脑快慢不影响速度
const follow = (now, goal, rate, dt) => now + (goal - now) * (1 - Math.exp(-rate * dt));

function stateFor(game, t) {
  let st = animStates.get(game);
  if (!st) { st = { weaponId: null, lastT: t, swapT: 0, ready: 0, phase: t * 14 / 8 * TAU, fresh: true }; animStates.set(game, st); }
  return st;
}

function currentAction(game, p, speed) {
  const down = game.world?.down || 0;
  if (down > 0) return ["down", clamp(1 - down / DOWN_TIME, 0, 1)];
  if (p.hitFlash > 0) return ["hurt", clamp(1 - p.hitFlash / 0.2, 0, 1)];
  if (p.parryActive > 0) return ["parry", clamp(1 - p.parryActive / PARRY_TIME, 0, 1)];
  if (p.dashTimer > 0) return ["dash", clamp(1 - p.dashTimer / DASH_TIME, 0, 1)];
  if (p.slashSwingTimer > 0) return ["slash", clamp(1 - p.slashSwingTimer / (p.slashSwingTimer > SWING_TIME || isLastHit(game, p) ? HEAVY_TIME : SWING_TIME), 0, 1)];
  return speed > 25 ? ["run", 0] : ["idle", 0];
}

const comboStage = (game, p) => { const n = game.weapon?.comboLen || 3; return clamp(((p.comboStep || 0) + n - 1) % n, 0, 3); };
const isLastHit = (game, p) => comboStage(game, p) === (game.weapon?.comboLen || 3) - 1;

// 出手时兵器该在什么角度、手该伸到哪。k 从 0 到 1
function strike(hold, k, aim, turn, heavy) {
  const swell = heavy ? 1.18 : 1, at = (angle, reach) => ({ angle, hand: [CHEST[0] + Math.cos(angle) * reach, CHEST[1] + Math.sin(angle) * reach * 0.86 + 3] });
  if (hold.move === "thrust") return { angle: aim, hand: at(aim, hold.reach - 9 + ease(k) * 17 * swell).hand };
  if (hold.move === "punch") return { angle: aim, hand: at(aim, hold.reach - 4 + bell(Math.min(1, k * 1.15 + 0.12)) * 9 * swell).hand };
  if (hold.move === "saw") return { angle: aim + Math.sin(k * 60) * 0.03, hand: at(aim, hold.reach + bell(k) * 7).hand };
  if (hold.move === "bow") return { angle: aim, hand: at(aim, hold.reach + 1).hand };
  const dir = hold.move === "smash" ? 1 : turn; // 抡砸永远从肩后往前砸，不分左右
  const wind = clamp(k / 0.16, 0, 1), sweep = ease(clamp((k - 0.1) / 0.9, 0, 1)), offset = dir * lerp(-hold.from, hold.to, sweep) * swell;
  const angle = aim + offset;
  return { ...at(angle, hold.reach + bell(sweep) * 5), angle, wind };
}

// 跑步：脚踩在地上往后走，抬起来往前送；倒着走时反过来
function runningFeet(phase, dir, amount, side) {
  const a = phase + (side > 0 ? 0 : Math.PI), lift = Math.max(0, -Math.sin(a) * dir);
  return { x: 1 + Math.cos(a) * 13 * amount, y: GROUND - lift * 9.5 * amount, turn: (lift * 0.5 - Math.max(0, Math.cos(a)) * 0.22) * dir * amount };
}

export function computeHeroAnim(game, p, t) {
  const st = stateFor(game, t), weaponId = game.weapon?.id || "katana", wm = WEAPON_MOTION[weaponId] || WEAPON_MOTION.katana, hold = HOLD[weaponId] || HOLD.katana;
  const dt = clamp(t - st.lastT, 0, 0.1), snap = st.fresh;
  st.lastT = t; st.fresh = false;
  if (st.weaponId !== weaponId) { if (st.weaponId) st.swapT = SWAP_TIME; st.weaponId = weaponId; }
  st.swapT = Math.max(0, st.swapT - dt);
  const swapT = st.swapT / SWAP_TIME, go = (key, goal, rate) => (st[key] = snap || st[key] === undefined ? goal : follow(st[key], goal, rate, dt));

  const speed = Math.hypot(p.vx || 0, p.vy || 0), [state, prog] = currentAction(game, p, speed), action = HERO_ACTION_BY_ID[state];
  const face = Math.cos(p.aimAngle || 0) < 0 ? -1 : 1, aim = Math.atan2(Math.sin(p.aimAngle || 0), Math.abs(Math.cos(p.aimAngle || 0)));
  const heavy = isLastHit(game, p), swingDir = -(p.bladeSide || 1) * face, moveDir = (p.vx || 0) * face < -12 ? -1 : 1;
  const fighting = ["slash", "parry", "hurt"].includes(state) || !game.world || (game.enemies || []).some(e => e.alert && e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 380);
  st.ready = fighting ? READY_TIME : Math.max(0, st.ready - dt);

  // 身体
  st.phase += speed * dt / STRIDE * TAU * moveDir;
  const run = go("run", state === "run" ? clamp(speed / 200, 0.45, 1) : 0, 14), breath = Math.sin(t * 2.3), stepBob = -Math.abs(Math.sin(st.phase)) * 2.4 * run;
  const turn = go("turn", face, 26), lunge = state === "slash" ? bell(prog) * (heavy ? 5 : 3) : 0;
  const leanGoal = state === "dash" ? (0.5 - prog * 0.2) * moveDir : state === "slash" ? (hold.move === "smash" ? lerp(-0.2, 0.3, ease(prog)) : 0.08 + bell(prog) * 0.12) * (heavy ? 1.3 : 1) : state === "parry" ? -0.1 : state === "hurt" ? -0.26 : 0.15 * run * moveDir;
  const lean = go("lean", leanGoal, state === "slash" ? 40 : 16), crouch = go("crouch", state === "slash" ? 2.6 : state === "dash" ? 4 : state === "parry" ? 2 : 0, 20);

  // 兵器：放松时照 rest 拿着，打架时跟着准星，出手时走招式，之后慢慢收回来
  const relaxed = go("relaxed", st.ready > 0 ? 0 : 1, 7), guardAngle = aim + hold.guard, guardHand = [CHEST[0] + Math.cos(guardAngle) * hold.reach, CHEST[1] + Math.sin(guardAngle) * hold.reach * 0.8 + 4];
  let goal = { angle: lerp(guardAngle, hold.rest + breath * 0.02, relaxed), hand: mix2(guardHand, hold.restHand, relaxed) }, rate = 13;
  if (state === "slash") { goal = strike(hold, prog, aim, swingDir, heavy); rate = goal.wind < 1 ? 60 : 130; }
  else if (state === "parry") { goal = { angle: -1.2 - bell(prog) * 0.25, hand: [15 + bell(prog) * 3, -9] }; rate = 45; }
  else if (state === "dash") { goal = { angle: (hold.off === "own" ? 2.7 : 2.5) + prog * 0.3, hand: [-6 + prog * 4, -1] }; rate = 34; }
  else if (state === "hurt") { goal = { angle: 1.1, hand: [10, 5] }; rate = 26; }
  if (run > 0.1 && state === "run") goal.hand = [goal.hand[0] + Math.cos(st.phase) * 1.6 * run, goal.hand[1] + stepBob * 0.4];
  if (hold.move === "bow" && p.bowState?.drawing) goal = { angle: aim, hand: strike(hold, 0, aim, 1, false).hand };
  const rig = {
    angle: go("angle", goal.angle, rate), hand: [go("handX", goal.hand[0], rate), go("handY", goal.hand[1], rate)], hold,
    draw: go("draw", p.bowState?.drawing ? clamp((p.bowState.drawTime || 0) / 0.5, 0.15, 1) : 0, p.bowState?.drawing ? 30 : 60),
    flip: go("flip", hold.move === "sweep" ? (state === "slash" ? swingDir : relaxed > 0.5 && hold.rest < 0 ? -1 : 1) : 1, state === "slash" ? 90 : 14), // 刃口朝着挥的方向；扛在肩上时刃朝后
    spin: (st.spin = (st.spin ?? 0.6) + dt * (state === "slash" ? 26 : 0)), punch: state === "slash" && comboStage(game, p) % 2 === 1, relaxed, run, phase: st.phase, moveDir,
    feet: [-1, 1].map(side => {
      const still = { x: side > 0 ? 10 : -9, y: GROUND, turn: 0 }, step = runningFeet(st.phase, moveDir, 1, side), k = run / (run + 0.12) * (run > 0.02 ? 1 : 0);
      const foot = { x: lerp(still.x, step.x, k), y: lerp(still.y, step.y, k), turn: step.turn * k };
      if (state === "dash") return { x: side > 0 ? lerp(-3, 11, prog) : lerp(-19, -11, prog), y: GROUND - (side > 0 ? bell(prog) * 5 : 1), turn: 0.5 - prog * 0.4 };
      return state === "slash" ? { ...foot, x: foot.x + side * (heavy ? 4 : 2.5) + lunge * 0.4 } : foot;
    }),
  };

  const frameCount = action.frames, frame = state === "slash" ? comboStage(game, p) * 4 + clamp(Math.floor(prog * 4), 0, 3) : state === "run" ? Math.floor(((st.phase / TAU % 1) + 1) % 1 * frameCount) : state === "idle" ? Math.floor(t * 8) % frameCount : clamp(Math.floor(prog * frameCount), 0, frameCount - 1);
  const fallen = state === "down" ? 1 - Math.exp(-prog * 5) : 0, shake = state === "hurt" ? (1 - prog) * 2.4 : 0;
  const pose = {
    state, frame, frameCount, prog, comboStage: state === "slash" ? comboStage(game, p) : 0,
    offsetX: Math.sin(t * 74) * shake + Math.cos(p.aimAngle || 0) * lunge, offsetY: Math.cos(t * 61) * shake * 0.4 + Math.sin(p.aimAngle || 0) * lunge * 0.7 + 7 * fallen,
    bobY: stepBob + crouch + breath * 0.7 * (1 - run), scale: (1 - 0.08 * fallen) * (1 + 0.03 * swapT), scaleX: go("stretch", state === "dash" ? 1.12 : 1, 24), turn: Math.abs(turn) < 0.18 ? 0.18 * face : turn, bodyRot: lean,
    sway: Math.sin(t * 2.1) * 2.4 + Math.sin(st.phase) * 1.6 * run, capeFlow: go("cape", state === "dash" ? 20 : state === "slash" ? 12 : state === "hurt" ? -4 : 10 * run + 1.5 + breath, 11) + Math.sin(t * 9) * 1.4 * run,
    stride: run * 10, weaponSwing: 0, weaponLift: swapT, weaponX: 0, weaponY: 0, weaponScale: 1 - swapT * 0.25,
    hatTilt: Math.sin(t * 1.6) * 0.03 - lean * 0.35 + Math.sin(st.phase * 2) * 0.02 * run, hatLift: breath * 0.3 * (1 - run), glow: Math.max(swapT, state === "parry" ? bell(prog) : state === "dash" ? 1 - prog * 0.4 : 0),
    alpha: 1 - 0.12 * fallen, downRot: 1.28 * fallen,
  };
  const pal = heroSkinPalette(game.world?.gear?.getEquipped?.() || null, game.__skinOverride || null);
  return { state, action, frame, frameCount, progress: prog, pose, pal, rig, aim, face, weaponId, weaponMotion: wm, swapT, speed };
}

export function resetHeroAnim(game) { if (game && typeof game === "object") animStates.delete(game); }
export { mixHex, rgbHex };
