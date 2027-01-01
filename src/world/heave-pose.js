// 断江巨剑出手时人和剑的样子：横扫、反撩在这里，竖劈在 chop-pose.js，右键肩撞只管身子。
// 伤害在出手那一刻就算了，所以第一帧剑已经抡到人身上，顿帧停住的正是碰上的那一刻；抡过来的那段路用剑影和一道贴着剑的弧补上，顿帧一过剑接着走完
import { CHOP, chopGhosts, chopPose } from "./chop-pose.js";

const LENGTH = 94; // 手到剑尖，和 hero-weapons.js 里画的一样长
const FLAT = 0.75; // 俯视角：绕着人转的圈看起来是扁的
const LOW = 3, OVER = 60; // 剑尖离地这么近就算贴着地；这么高就算举起来了
const RATTLE = Object.freeze({ size: 0.04, speed: 62, fade: 15 }); // 剑尖磕在地上，剑身震几下

// 每一下走三站：从哪抡过来、碰上人那一刻在哪、停在哪。turn 绕着人转了多少（相对准星），high 剑尖离地多高，far 剑尖离脚下多远；hand 是手往上提多少
const spot = (turn, high, far, hand = 0) => Object.freeze({ turn, high, far, hand });
const PATH = Object.freeze({
  sweep: Object.freeze([spot(-2.5, 8, 96), spot(-0.12, 25, 108), spot(1.2, 0, 106)]),
  rise: Object.freeze([spot(1.35, 0, 104), spot(0.06, 27, 108), spot(-2, 112, 50, 13)]),
});
const WAIT = 0.12, TRAVEL = 0.58; // 顿帧过了才接着走，走到这一下的七成停住
const ECHO = Object.freeze([[0.3, 0.12, 0.05], [0.52, 0.2, 0.07], [0.7, 0.3, 0.09], [0.84, 0.42, 0.11], [0.94, 0.52, 0.13]]
  .map(([at, alpha, gone]) => Object.freeze({ at, alpha, gone })));
const ARC = Object.freeze({ come: 1.75, fade: 0.15, go: 1.15, wide: 0.36, steps: 12 }); // 抡过来的弧多长（弧度）、多久收掉；接着走时多长；靠剑的一头占剑身几成

export const RAM = Object.freeze({ lean: 0.62, crouch: 8.5, lunge: 7, rush: 3 }); // 肩撞：整个人压下去，剑被拽到身后（rush 是拽得比走路快多少倍）
const SHOULDERED = Object.freeze({ angle: -2.4, hand: Object.freeze([-7, -12]) }); // 蓄着力撞，剑还扛在肩上

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOut = k => 1 - (1 - k) ** 3;

// 现在这一下走到哪了。since 按真实时间走，顿帧里剑影也在收；back 是收招走了几成，没收招就是 0
export function heaveSwing(st, { isSlash, state, prog, t }) {
  if (!isSlash && (!(st.followT > 0) || ["charge", "brace", "leap"].includes(state))) return null;
  const kind = st.swingHeavy ? "chop" : st.swingStage === 1 ? "rise" : "sweep";
  const back = isSlash ? 0 : 1 - st.followT / st.followDur, gone = isSlash ? easeOut(clamp((prog - WAIT) / TRAVEL, 0, 1)) : 1;
  return { kind, since: t - st.swingAt, back, gone, rest: back * st.followDur, live: isSlash };
}

// 身子怎么动：往前跨多远、倾多少、蹲多低、脚分多开。横扫被剑带着再往前一点，反撩挺起来
export function heaveBody({ kind, back, gone }) {
  const stay = 1 - back;
  if (kind === "chop") return { lunge: CHOP.lunge * stay, lean: CHOP.lean * stay, crouch: CHOP.crouch * (1 - back * 0.6), stance: CHOP.stance };
  if (kind === "rise") return { lunge: lerp(10, 7, gone) * stay, lean: lerp(0.26, -0.16, gone) * stay, crouch: lerp(6, 0.5, gone), stance: 6 };
  return { lunge: lerp(9, 14, gone) * stay, lean: lerp(0.24, 0.32, gone) * stay, crouch: lerp(5, 7, gone) * (1 - back * 0.6), stance: 7.5 };
}

// 路上转到 turn 的那一点
function along(path, turn) {
  const [from, hit, end] = path, first = (turn - from.turn) / (hit.turn - from.turn) <= 1, [a, b] = first ? [from, hit] : [hit, end], k = clamp((turn - a.turn) / (b.turn - a.turn), 0, 1);
  return { turn, high: lerp(a.high, b.high, k), far: lerp(a.far, b.far, k), hand: lerp(a.hand, b.hand, k) };
}

// 身上的坐标和脚下的坐标互换：身子倾了 lean，上下挪了 bobY
const toFoot = ([x, y], { lean, bobY }) => [Math.cos(lean) * x - Math.sin(lean) * y, Math.sin(lean) * x + Math.cos(lean) * y + bobY - 5];
const toBody = ([x, y], { lean, bobY }) => { const v = y - bobY + 5; return [Math.cos(lean) * x + Math.sin(lean) * v, -Math.sin(lean) * x + Math.cos(lean) * v]; };

function blade(o, view) {
  const a = view.aim + o.turn, g = view.aim + o.turn * 0.62;
  const hand = [Math.cos(g) * (19 - o.hand * 0.9), -2 + Math.sin(g) * 11 - o.hand], grip = toFoot(hand, view);
  const tip = [Math.cos(a) * o.far, view.ground - o.high + Math.sin(a) * o.far * FLAT], dx = tip[0] - grip[0], dy = tip[1] - grip[1];
  return { hand, tip, angle: Math.atan2(dy, dx) - view.lean, stretch: clamp(Math.hypot(dx, dy) / LENGTH, 0.5, 1.08), behind: Math.sin(a) < -0.35 && o.high < OVER };
}

const turnNow = ({ kind, gone }) => lerp(PATH[kind][1].turn, PATH[kind][2].turn, gone);

// 剑现在怎么拿着。tip 是剑尖在脚下那块地上的位置，down 是剑尖贴着地
export function heavePose(swing, view) {
  if (swing.kind === "chop") return chopPose({ ...view, since: swing.since, back: swing.back });
  const o = along(PATH[swing.kind], turnNow(swing)), pose = blade(o, view), down = o.high < LOW;
  const rattle = down && !swing.live ? Math.sin(swing.rest * RATTLE.speed) * Math.exp(-swing.rest * RATTLE.fade) * RATTLE.size : 0;
  return { ...pose, angle: pose.angle - rattle, down };
}

// 抡过来的路上留的剑影。顿帧里慢慢收，剑一走就没了
export function heaveGhosts(swing, view) {
  if (!swing.live) return null;
  if (swing.kind === "chop") return chopGhosts({ aim: view.aim, lean: view.lean, since: swing.since });
  const path = PATH[swing.kind], [from, hit] = path;
  return ECHO.filter(o => swing.since < o.gone).map(({ at, alpha, gone }) => ({ ...blade(along(path, lerp(from.turn, hit.turn, at)), view), alpha: alpha * (1 - swing.since / gone) * (1 - swing.gone) }));
}

// 贴着剑走的一道弧：外边就是剑尖走过的路，靠剑的一头宽，往后收成尖。从来不超出剑尖，不是飞出去的剑气
export function heaveSwath(swing, view) {
  if (!swing.live || swing.kind === "chop") return null;
  const path = PATH[swing.kind], now = turnNow(swing), way = Math.sign(path[1].turn - path[0].turn);
  const long = Math.max(ARC.come * (1 - swing.since / ARC.fade), ARC.go * Math.sin(swing.gone * Math.PI)), tail = way * Math.max(way * path[0].turn, way * now - long);
  if (long < 0.12) return null;
  const rows = Array.from({ length: ARC.steps + 1 }, (_, i) => { const k = i / ARC.steps, { hand, tip } = blade(along(path, lerp(tail, now, k)), view), outer = toBody(tip, view), w = ARC.wide * k; return { outer, inner: [lerp(outer[0], hand[0], w), lerp(outer[1], hand[1], w)] }; });
  return { outer: rows.map(o => o.outer), inner: rows.map(o => o.inner) };
}

// 收完招剑倒在哪边（翻面以后的方向）：横扫完就躺在扫到的那边，竖劈完还在前面，反撩完从肩上落回背后。落到身子正后方会被整个挡住，所以总往背的那边斜
export function restAngle({ kind }, aim) {
  const a = aim + (kind === "sweep" ? PATH.sweep[2].turn : kind === "rise" ? -2.7 : 0);
  return kind === "rise" ? Math.atan2(Math.sin(a), -Math.abs(Math.cos(a))) : a;
}
// 扛在肩上撞：身子压下去了，剑还是原来那个方向
export const shouldered = lean => ({ angle: SHOULDERED.angle - lean, hand: [...SHOULDERED.hand] });
// 横扫停住时剑尖磕在地上哪一点（世界坐标）。face 是朝左还是朝右，aim 是翻面以后的方向
export const sweepSpot = (p, aim, face, scale, ground) => { const { turn, far } = PATH.sweep[2]; return { x: p.x + Math.cos(aim + turn) * far * scale * face, y: p.y + (Math.sin(aim + turn) * far * FLAT + ground) * scale }; };
