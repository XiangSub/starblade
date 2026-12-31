// 高精度手持兵器：与工坊大图（src/title-art.js drawRelic）共享同一套锻钢层次、切面高光与宝石徽记，
// 并定义各自的握柄原点、收械身体挂点（腰鞘/背挂/折叠/腰扣/卸压拳套）、出鞘裁剪与展开状态。
// 注意：所有传给 ink() 的 SVG 路径均为静态字面量，动画位移一律走 canvas transform，避免 Path2D 缓存增长。
import { ink } from "../combat-art.js";
import { drawFolded } from "./whip-chain.js";
import { TAU } from "./art-style.js";

const BLACK = "#050817";
const ICE = "#dcf9ff";
const WHITE = "#f2feff";
const GOLD = "#ffcc75";
const GOLD_HI = "#fff4bf";
const STEEL = "#52607e";
const NAVY = "#29324e";
const DEEP = "#161d33";
const RIM = "#a9c1d7";
const EMBER = "#cf6033";

const mirror = (g, draw) => { draw(); g.save(); g.scale(1, -1); draw(); g.restore(); };

// 静态路径：供动画部件复用，保证 ink() Path2D 缓存恒定 O(1)
const GLINT_STAR = "M-5.5 0L-1.1 -1.1L0.8 -5.5L1.2 -1.1L6 -0.8L1.2 0.9L-0.8 4.8L-1.1 0.9Z";
const TASSEL_TAIL = "M0 0Q-4 2.5 -8.5 1.2L-6.2 3.8Q-2.5 3.6 0 1.4Z";
const SAW_TOOTH = "M0 -6.4L2.3 -10.8L5.4 -9.5L4.8 -6.4Z";
const CHAIN_LINK = "M-3.4 -2.8H3.4L5.2 0L3.4 2.8H-3.4L-5.2 0Z";
const CHAIN_LINK_HI = "M-2.6 -2.2H2.8L3.8 -0.8H-2.2Z";
const KNUCKLE_BASE = "M0 -2.6L8.2 -2.2L9.6 1.1L1.2 2.6L-1.8 0.7Z";
const KNUCKLE_GLOW = "M5.8 -1.8L8.2 -1.6L9.1 0.9L5.4 1.6Z";
const KNUCKLE_STUD = "M7.4 -1.1L8.8 -0.9L9.1 0.4L7.2 0.7Z";
const CREST_OUTER = "M-1 0L0 -0.8L1 0L0 0.8Z";
const CREST_INNER = "M-0.58 0L0 -0.46L0.58 0L0 0.46Z";
const CREST_SPEC = "M-0.5 0L0 -0.42V0Z";

function crest(g, x, y, r, light) {
  g.save();
  g.translate(x, y);
  g.scale(r, r);
  ink(g, CREST_OUTER, GOLD, BLACK, 1.35 / r);
  ink(g, CREST_INNER, light, BLACK, 0.9 / r);
  ink(g, CREST_SPEC, WHITE);
  g.restore();
}

// 每把兵器的手持/挥砍参数
export const HOLD = Object.freeze({
  katana: {
    grip: 0, off: -9,
    rest: 0.42, restHand: [12, 2],
    runAngle: 0.72, runHand: [8, 5], runSway: 0.09,
    guard: -0.44, reach: 15, move: "sweep", from: 1.25, to: 1.18, sheath: "katana",
  },
  daggers: {
    grip: -2, off: "own",
    rest: 0.56, restHand: [14, 3],
    runAngle: 0.88, runHand: [10, 5], runSway: 0.12,
    guard: -0.36, reach: 16, move: "sweep", from: 1.12, to: 1.02, sheath: "twin",
  },
  scythe: {
    grip: 2, off: -21, shoulderCarry: true,
    rest: -2.12, restHand: [9, -4],
    runAngle: -1.96, runHand: [8, -2], runSway: 0.07,
    guard: -1.48, reach: 13, move: "sweep", from: 1.72, to: 1.24,
  },
  lance: {
    grip: 2, off: -20,
    rest: -0.58, restHand: [13, 0],
    runAngle: -0.22, runHand: [11, 2], runSway: 0.06,
    guard: 0.04, reach: 14, move: "thrust", from: 0.35, to: 0.2,
  },
  chakram: {
    grip: 0, off: null,
    rest: 0.34, restHand: [13, 3],
    runAngle: 0.64, runHand: [10, 5], runSway: 0.12,
    guard: -0.38, reach: 16, move: "sweep", from: 1.22, to: 0.94,
  },
  gauntlets: {
    grip: -3, off: "own",
    rest: 0.14, restHand: [13, -1],
    runAngle: 0.28, runHand: [11, 1], runSway: 0.14,
    guard: 0.0, reach: 14, move: "punch",
  },
  anchor: {
    grip: -6, off: -18, shoulderCarry: true,
    rest: -2.16, restHand: [8, -4],
    runAngle: -2.00, runHand: [7, -2], runSway: 0.06,
    guard: -1.52, reach: 13, move: "smash", from: 2.08, to: 0.62,
  },
  bow: {
    grip: 0, off: "string",
    rest: 0.34, restHand: [15, 3],
    runAngle: 0.48, runHand: [14, 4], runSway: 0.07,
    guard: 0.04, reach: 18, move: "bow",
  },
  greatsword: {
    grip: -4, off: -17, drag: true, // 提不起来，不出手时剑尖拖在地上（drag-carry.js）
    rest: 2.9, restHand: [-7, 7],
    runAngle: 2.9, runHand: [-7, 7], runSway: 0,
    guard: 2.6, reach: 14, move: "smash", from: 2.12, to: 0.72,
  },
  whipsword: {
    grip: 0, off: null,
    rest: 0.7, restHand: [12, 4],
    runAngle: 0.94, runHand: [9, 6], runSway: 0.12,
    guard: -0.3, reach: 16, move: "sweep", from: 1.1, to: 0.9,
  },
  flyswords: {
    grip: 0, off: null, // 剑都悬在背后（sword-array.js），手里只有一枚剑令
    rest: 0.3, restHand: [13, 3],
    runAngle: 0.6, runHand: [10, 5], runSway: 0.12,
    guard: -0.2, reach: 17, move: "thrust", from: 0.5, to: 0.2,
  },
  pistols: {
    grip: 0, off: "own", guns: true, // 两只手各端一把，都指着准星
    rest: 1.02, restHand: [11, 6],
    runAngle: 1.12, runHand: [9, 6], runSway: 0.1,
    guard: 0, reach: 14, move: "thrust", from: 0.5, to: 0.2,
  },
  bulwark: {
    grip: 0, off: -7, tower: true, // 双手顶着，盾面一直朝前，不跟着上下乱转
    rest: 0.06, restHand: [10, 3],
    runAngle: 0.16, runHand: [8, 2], runSway: 0.03,
    guard: 0, reach: 11, move: "thrust", heavyMove: "smash", from: 1.3, to: 0.3,
  },
  swordshield: {
    grip: -2, off: "own", shield: true, slam: 2, // 左手的盾一直朝着前面；第三下是盾拍出去
    rest: 0.5, restHand: [11, 4],
    runAngle: 0.82, runHand: [8, 6], runSway: 0.1,
    guard: -0.5, reach: 13, move: "thrust", from: 0.9, to: 0.3,
  },
  hammer: {
    grip: -6, off: -20, shoulderCarry: true,
    rest: -2.18, restHand: [8, -4],
    runAngle: -2.02, runHand: [7, -2], runSway: 0.06,
    guard: -1.56, reach: 13, move: "smash", from: 2.18, to: 0.64,
  },
  chainsaw: {
    grip: -20, off: "top",
    rest: 0.32, restHand: [7, 4],
    runAngle: 0.44, runHand: [6, 5], runSway: 0.05,
    guard: 0.05, reach: 9, move: "saw", from: 1.95, to: 0.65,
  },
});

// 各把兵器收械时的真实身体挂点（供 hero-anim.js 伸手摸柄与 ronin.js 渲染共用，坐标完全一致）
export const STOW_SOCKET = Object.freeze({
  katana:    { kind: "scabbard", mouth: [0, 1], inAngle: 2.823, outAngle: -0.318, gripPos: [5.4, -0.7], offPos: [-3.5, 2.2], scale: 1.0 },
  daggers:   { kind: "twin_scabbard", mouth0: [-2, 1.5], mouth1: [-5, 6.2], inAngle: 2.823, outAngle: -0.318, gripPos: [3.2, 0], offPos: [-0.5, 4.8], scale: 1.0 },
  scythe:    { kind: "back", pos: [-4, -4], angle: -2.26, reachHand: [1, -12], scale: 0.96 },
  lance:     { kind: "back", pos: [-3, -5], angle: -2.20, reachHand: [1, -13], scale: 0.96, collapse: 0.66 },
  chakram:   { kind: "back", pos: [-9, 4], angle: 0.42, reachHand: [-6, 4], scale: 0.84 },
  gauntlets: { kind: "sleeve", clashMain: [8, -5], clashOff: [3, -5] },
  anchor:    { kind: "back", pos: [-4, -4], angle: -2.30, reachHand: [0, -12], scale: 0.96 },
  bow:       { kind: "back", pos: [-6, -7], angle: -0.68, reachHand: [-2, -12], scale: 0.95 },
  greatsword: { kind: "drag" }, // 不背着，收了劲也还是拖着走
  whipsword: { kind: "back", pos: [-8, 3], angle: 2.5, reachHand: [-5, 4], scale: 0.9 }, // 斜插在后腰
  flyswords: { kind: "back", pos: [-6, 4], angle: 0.4, reachHand: [-4, 4], scale: 0.9 },
  pistols:   { kind: "twin_scabbard", mouth0: [2, 4], mouth1: [-8, 6], inAngle: 1.86, outAngle: -1.3, gripPos: [2, 2], offPos: [-10, 3], scale: 0.94 }, // 插在两边腰上
  bulwark:   { kind: "back", pos: [-13, 0], angle: 3.02, reachHand: [-1, -10], scale: 0.92 },
  swordshield: { kind: "back", pos: [-9, -3], angle: -2.5, reachHand: [-1, -11], scale: 0.94 },
  hammer:    { kind: "back", pos: [-4, -4], angle: -2.34, reachHand: [0, -12], scale: 0.96 },
  chainsaw:  { kind: "back", pos: [-6, 2], angle: 2.38, reachHand: [-4, 4], scale: 0.92, pullCord: true },
});

export const WEAPON_ART = {
  // 1. 星光太刀：支持 extract ∈ [0,1] 与 clipLen（严格按实际抽出距离裁剪，绝不从鞘尾穿出！）
  katana(g, t, light, { stowed = false, extract = 1, clipLen = null } = {}) {
    // 飘动柄尾流苏
    g.save();
    g.translate(-13.5, 0.5);
    g.rotate(Math.sin(t * 4.5) * (stowed ? 0.08 : 0.18));
    ink(g, TASSEL_TAIL, "#ff4268", BLACK, 1.1);
    g.restore();
    // 刀柄 + 刀镡（始终露出鞘外）
    ink(g, "M-14.5 -2.6H-11.2V2.6H-14.5Z", GOLD, BLACK, 1.3);
    ink(g, "M-12 -2.2H5.2V2.2H-12Z", DEEP, BLACK, 1.8);
    ink(g, "M-11 -2L-8.8 2M-7.2 -2L-5 2M-3.4 -2L-1.2 2M0.4 -2L2.6 2", null, GOLD, 1.15);
    ink(g, "M-9.5 -0.5L-8.2 -1.2L-7 -0.5L-8.2 0.5ZM-1.8 -0.5L-0.5 -1.2L0.7 -0.5L-0.5 0.5Z", GOLD_HI);
    ink(g, "M3.6 -6.8L6.8 -5.4L8 -2.2V3.2L6.6 5.8L3.6 6.8L2.5 3.2V-3.8Z", GOLD, BLACK, 1.45);
    ink(g, "M4.2 -5.8L6.4 -4.8L5.8 -0.5L3.8 -0.5Z", GOLD_HI);
    // 刃身：完全入鞘时隐藏；出鞘/入鞘过渡按鞘口坐标精确裁剪（只露出鞘口与刀镡之间已抽出的刃段）
    if (extract <= 0.02) return;
    g.save();
    if (clipLen != null) {
      g.beginPath();
      g.rect(5.5, -16, Math.max(0, clipLen), 28);
      g.clip();
    } else if (extract < 0.99) {
      g.beginPath();
      g.rect(5.5, -16, extract * 68, 28);
      g.clip();
    }
    ink(g, "M7.5 -2.6Q38 -1.2 71 -9.4L63.5 -2.2Q37 4.4 7.5 2.9Z", STEEL, BLACK, 1.85);
    ink(g, "M8.5 -2.1Q38 -1.2 71 -9.4L64.5 -5.4Q37 0.2 8.5 -0.2Z", RIM);
    ink(g, "M8.5 -0.1Q40 0.4 71 -9.4L63.5 -2.2Q37 4.2 8.5 2.7Z", light);
    ink(g, "M9.5 2.1Q38 3.2 63.5 -2.2L71 -9.4", null, ICE, 1.25);
    ink(g, "M15 -0.9Q36 -1.1 55 -5.4", null, WHITE, 0.85);
    ink(g, "M7.4 -2.7H12.8L11.4 2.8H7.4Z", GOLD, BLACK, 1.15);
    ink(g, "M8.2 -2H11.8L10.4 -0.4H8.2Z", GOLD_HI);
    if (!stowed && extract > 0.6) {
      g.save();
      g.translate(42 + 16 * Math.sin(t * 2.2), -1.8 - 1.6 * Math.sin(t * 2.2));
      ink(g, GLINT_STAR, WHITE);
      g.restore();
    }
    g.restore();
  },

  // 2. 双星影刃：支持双短鞘入鞘/出鞘精确裁剪（绝不从鞘尾穿出）
  daggers(g, t, light, { hand = 0, extract = 1, clipLen = null } = {}) {
    const edgeCol = hand ? "#53f2ff" : "#c084fc";
    g.strokeStyle = BLACK; g.lineWidth = 3.2; g.beginPath(); g.arc(-11.4, 0, 2.7, 0, TAU); g.stroke();
    g.strokeStyle = GOLD; g.lineWidth = 1.4; g.beginPath(); g.arc(-11.4, 0, 2.7, 0, TAU); g.stroke();
    ink(g, "M-9 -2H4.2V2H-9Z", DEEP, BLACK, 1.65);
    ink(g, "M-7.4 -1.8L-5.6 1.8M-3.8 -1.8L-2 1.8M-0.2 -1.8L1.6 1.8", null, GOLD, 1.1);
    ink(g, "M2.4 -6.6L6.4 -4.6L5.4 0L6.4 4.6L2.4 6.6L3.6 0Z", GOLD, BLACK, 1.4);
    ink(g, "M3.2 -5.4L5.6 -4L4.8 -0.6L3.5 -1.4Z", GOLD_HI);
    if (extract <= 0.02) return;
    g.save();
    if (clipLen != null) {
      g.beginPath();
      g.rect(5.2, -10, Math.max(0, clipLen), 20);
      g.clip();
    } else if (extract < 0.99) {
      g.beginPath();
      g.rect(5.2, -10, extract * 40, 20);
      g.clip();
    }
    ink(g, "M5.4 -2.8L19.5 -4.9L23.5 -3.1L34 -5.3L43.5 -1.2L26.5 3.9L11.5 4.3L5.4 2.8Z", STEEL, BLACK, 1.85);
    ink(g, "M7 -2.1L19 -4.1L22.6 -2.6L16.5 -1.1Z", RIM);
    ink(g, "M6.5 0.1L21 -2.1L26 -0.7L43.5 -1.2L26.5 3.4L11 3.7Z", edgeCol);
    ink(g, "M7.5 2.4L26 2.8L43.5 -1.2L26.8 3.8L11.2 4Z", ICE);
    ink(g, "M6.5 -2.6H11L10 2.6H6.5Z", GOLD, BLACK, 1);
    crest(g, 14.5, 0.2, 2.3, edgeCol);
    g.restore();
  },

  // 3. 裂渊重镰：背挂时能量槽转暗静默，拔出后猩红刃辉全亮
  scythe(g, t, light, { stowed = false } = {}) {
    ink(g, "M-41.5 3.6L-34 1.2L-34 5.8Z", STEEL, BLACK, 1.5);
    ink(g, "M-34.5 1.8L48.5 -3.2L51.5 2.2L-34.5 5.4Z", NAVY, BLACK, 2.0);
    ink(g, "M-33.5 2.4L47.5 -2.5", null, RIM, 1.15);
    ink(g, "M-26 3.5L-8 2.4M10 1.2L35 -0.4", null, stowed ? "#8c2344" : "#ff3865", 1.35);
    ink(g, "M-35 1.2H-31.5V6H-35ZM20.5 -1.2H24.2V3.8H20.5ZM31.5 -2H35.2V3.2H31.5Z", GOLD, BLACK, 1.15);
    ink(g, "M33 -3.5L46.5 -6L52.5 -19.5L56.5 -9.5L61.5 -16.5L58.5 -2Q75 14 35.5 46Q52.5 22.5 46 8L34.5 4.2Z", "#391b3d", BLACK, 2.1);
    ink(g, "M52.5 -18.5L56.2 -9.5L55 -4.2L50.8 -2.2L53.8 -9.8Z", RIM);
    ink(g, "M45.5 1.8L54.5 -11.5L53 -2.2Q68.5 13 35.5 46Q53.5 22 49.5 12.5L56 14.5Z", stowed ? "#802040" : "#c92956");
    ink(g, "M48 4.8Q64 16 35.5 46Q58.5 22 54.5 10.5L57.5 12.5Z", stowed ? "#a82d52" : "#ff3865");
    ink(g, "M56.5 -2Q72 13 35.5 46", null, stowed ? "#d8a8be" : "#ffe6f3", 1.45);
    crest(g, 45.2, 0.2, 5.6, stowed ? "#a82d52" : "#ff3865");
    if (!stowed) {
      g.save();
      g.translate(54 + Math.sin(t * 3.1) * 3, 18 + Math.cos(t * 3.1) * 4);
      g.scale(0.65, 0.65);
      ink(g, GLINT_STAR, "#ffe6f3");
      g.restore();
    }
  },

  // 4. 磁轨星矛：背挂时支持 collapse 伸缩折叠，拔出时磁轨瞬间伸展充能
  lance(g, t, light, { stowed = false, collapse = 1 } = {}) {
    g.save();
    if (collapse < 0.99) g.scale(collapse, 1);
    ink(g, "M-47 0L-39.5 -3.4V3.4Z", STEEL, BLACK, 1.5);
    ink(g, "M-40 -2.3H55V2.3H-40Z", NAVY, BLACK, 1.85);
    ink(g, "M-38.5 -1.4H52", null, RIM, 0.95);
    ink(g, "M-36 0H-16M-8 0H12M20 0H48", null, stowed ? "#2b6c94" : "#38bdf8", 1.35);
    ink(g, "M-41 -3.4H-37V3.4H-41ZM-15 -3.1H-11.5V3.1H-15ZM13 -3.1H16.5V3.1H13ZM46.5 -4.4H52.5V4.4H46.5Z", GOLD, BLACK, 1.2);
    ink(g, "M50 -5.2L63 -6.6L55.5 -15L79 -7.8L95 0L79 7.8L55.5 15L63 6.6L50 5.2Z", NAVY, BLACK, 1.9);
    mirror(g, () => {
      ink(g, "M56.8 -14L77.5 -7.8L67.5 -8L64.5 -5.8Z", RIM);
      ink(g, "M59.5 -11.5L68.5 -8.8L64 -8.2Z", stowed ? "#2b6c94" : "#38bdf8");
      ink(g, "M51.5 -5.6H56L58.5 -3.4H50.5Z", GOLD, BLACK, 0.95);
    });
    ink(g, "M58.5 0L74 -6.4L95 0L74 6.4Z", stowed ? "#3b7fa8" : "#38bdf8", BLACK, 1.3);
    ink(g, "M60 0L74.5 -5.2L95 0Z", stowed ? "#b6d8eb" : WHITE);
    ink(g, "M74.5 1.1L90 0L75 4.4Z", STEEL);
    crest(g, 65.5, 0, 5.2, stowed ? "#3b7fa8" : "#38bdf8");
    if (!stowed) {
      g.save();
      g.translate(78 + 8 * Math.sin(t * 5), 0);
      g.scale(0.65, 0.65);
      ink(g, GLINT_STAR, ICE);
      g.restore();
    }
    g.restore();
  },

  // 5. 相位回旋刃：收扣腰后时熄火停转、只留沉稳金属轮；摘轮后翡翠相位瞬间点亮高速旋转
  chakram(g, t, light, { spin = 0.6, stowed = false } = {}) {
    const ringCol = stowed ? "#197a48" : "#1ed760";
    if (!stowed) {
      ink(g, "M-2.2 -6.2H2.2L4.2 -3.8V3.8L2.2 6.2H-2.2L-3.2 3.2V-3.2Z", DEEP, BLACK, 1.5);
      ink(g, "M-1.2 -5.2H1.2V5.2H-1.2Z", GOLD);
      ink(g, "M2 -5.4L8 -2.8V2.8L2 5.4Z", NAVY, BLACK, 1.3);
    }
    g.save();
    g.translate(stowed ? 0 : 12.5, 0);
    g.rotate(stowed ? 0.35 : spin);
    for (const [color, width] of [[BLACK, 8.2], [STEEL, 5.0], [RIM, 2.2], [ringCol, 1.5]]) {
      g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.stroke();
    }
    for (let i = 0; i < 4; i++) {
      ink(g, "M-2.4 -11.8L6.2 -15.4L12.8 -13.8L18.6 -16L11.2 -18.4L3 -21.2L-7.6 -19.8L-14 -12Z", NAVY, BLACK, 1.75);
      ink(g, "M-13.2 -12.4L-7.4 -19.4L3 -20.5L15.8 -16.4L1 -17.5L-7.2 -15.4Z", ringCol);
      ink(g, "M-12.6 -13L-7.2 -19.4L3 -20.6", null, stowed ? RIM : ICE, 1.15);
      crest(g, 0, -16, 2.6, ringCol);
      g.rotate(TAU / 4);
    }
    ink(g, "M-4.6 0L0 -4.6L4.6 0L0 4.6Z", DEEP, BLACK, 1.4);
    ink(g, "M-2.2 0L0 -2.2L2.2 0L0 2.2Z", stowed ? "#2b8a5a" : "#7dffb4");
    g.restore();
  },

  // 6. 裂星重拳：收甲卸压时熄火冷铁（stowed），启拳对撞后四指冲锤与炉芯燃起炽金烈焰
  gauntlets(g, t, light, { stowed = false } = {}) {
    const hot = !stowed;
    ink(g, "M-17.5 -5.8L-9.5 -7.6V7.6L-17.5 5.8Z", NAVY, BLACK, 1.8);
    ink(g, "M-16.5 -4.6L-10.5 -6V-1.8H-16.5Z", STEEL);
    ink(g, "M-16 -6.2H-13.2V6.2H-16Z", GOLD, BLACK, 1.1);
    ink(g, "M-14.2 -1.6H-10.4V1.6H-14.2Z", hot ? (Math.sin(t * 14) > 0 ? "#ffd166" : "#ff6b35") : "#3b2c2a");
    ink(g, "M-12.5 -8.8L-5 -8.2L-0.5 -12.5L9.4 -11.2L12.6 -7L11 8.8L3.8 11.2L-4.8 7.6L-12.8 6.8Z", STEEL, BLACK, 2.05);
    ink(g, "M-11.5 -7.8L-4.6 -7L0.2 -11.2L8 -10.2L4.2 -6.5L-2.8 -3.4L-9.8 -4.4Z", RIM);
    ink(g, "M-10.5 -3.6H0.4L3.2 1.5L-3.4 6L-10.4 5Z", NAVY, BLACK, 1.3);
    for (let i = 0; i < 4; i++) {
      g.save();
      g.translate(5.2, -7.8 + i * 5.0);
      ink(g, KNUCKLE_BASE, hot ? EMBER : "#484e5e", BLACK, 1.3);
      ink(g, KNUCKLE_GLOW, hot ? "#fb923c" : "#6c768a");
      if (hot) ink(g, KNUCKLE_STUD, GOLD_HI);
      g.restore();
    }
    crest(g, -4.4, 1.0, 4.6, hot ? "#fb923c" : "#6b473a");
  },

  // 7. 霜鲸锚
  anchor(g, t, light, { stowed = false } = {}) {
    g.strokeStyle = BLACK; g.lineWidth = 4.2; g.beginPath(); g.arc(-36, 0, 3.6, 0, TAU); g.stroke();
    g.strokeStyle = STEEL; g.lineWidth = 1.9; g.beginPath(); g.arc(-36, 0, 3.6, 0, TAU); g.stroke();
    ink(g, "M-33 -2.7H35V2.7H-33Z", NAVY, BLACK, 1.9);
    ink(g, "M-31.5 -1.6H12", null, RIM, 1.1);
    ink(g, "M-34.5 -4H-30.2V4H-34.5ZM-12 -3.5H-8.8V3.5H-12Z", GOLD, BLACK, 1.2);
    for (let i = 0; i < 4; i++) {
      g.save();
      g.translate(-2 + i * 7.6, 0);
      ink(g, CHAIN_LINK, STEEL, BLACK, 1.45);
      ink(g, CHAIN_LINK_HI, RIM);
      g.restore();
    }
    mirror(g, () => {
      ink(g, "M26.5 0L37 -4.4L45.5 -13.6L37.5 -18L58 -20L56.5 -5.8L52 -9.6L46 -3.8L42.5 0Z", "#314d72", BLACK, 2.0);
      ink(g, "M30.5 0L46.5 -6.6L52.2 -12.4L56.5 -18.2L53.8 -8.8L51.8 -10.2L44 0Z", stowed ? "#4987ad" : "#7dd3fc");
      ink(g, "M40 -17.2L58 -20L51.2 -15L45.8 -13.6Z", stowed ? "#b8dcef" : WHITE);
    });
    crest(g, 39.2, 0, 7.6, stowed ? "#4987ad" : "#7dd3fc");
  },

  // 8. 冰弦弓：斜背在背后时弦熄无箭，摘弓前伸后激光冰弦点亮
  bow(g, t, light, { draw = 0, stowed = false } = {}) {
    if (!stowed) {
      const nock = -10 - draw * 13.5;
      const stringCol = draw > 0.85 ? "#fff3b0" : ICE;
      g.strokeStyle = BLACK; g.lineWidth = 3.0;
      g.beginPath(); g.moveTo(-10.5, -28); g.lineTo(nock, 0); g.lineTo(-10.5, 28); g.stroke();
      g.strokeStyle = stringCol; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(-10.5, -28); g.lineTo(nock, 0); g.lineTo(-10.5, 28); g.stroke();
    }
    mirror(g, () => {
      ink(g, "M-1.5 -1L-0.8 -6.2L-7.8 -16.8L-6.2 -19.5L-11.8 -30.5L-2.8 -22L-3.4 -25.4L3.4 -10.8L4.6 -2L3.5 -0.8Z", STEEL, BLACK, 1.85);
      ink(g, "M-7 -17L-5.6 -19.5L-10.8 -29.2L-2.4 -18L-3.2 -15.8L1.6 -6Z", stowed ? "#4987ad" : "#7dd3fc");
      ink(g, "M0.2 -4.2L0.6 -7.2L-4.6 -17.2L-3 -16L3 -5.8L2.6 -2.4Z", stowed ? "#b8dcef" : WHITE);
      crest(g, -2.6, -15.5, 2.5, stowed ? "#4987ad" : "#7dd3fc");
    });
    ink(g, "M-2.2 -5.4H3.6V5.4H-2.2Z", NAVY, BLACK, 1.55);
    ink(g, "M-2.2 -5.4H3.6M-2.2 5.4H3.6", null, GOLD, 1.6);
    ink(g, "M3.4 -2.2L6.6 -1.2V1.2L3.4 2.2Z", GOLD, BLACK, 1.1);
    ink(g, "M5.2 -0.9H6.8V0.9H5.2Z", stowed ? "#5d99ba" : ICE);
    if (!stowed && draw > 0.04) {
      const nock = -10 - draw * 13.5;
      g.save();
      g.translate(nock + 2.5, 0);
      ink(g, "M-5 -0.8L-9 -4.4L-3 -3.2L0 -0.8ZM-5 0.8L-9 4.4L-3 3.2L0 0.8Z", "#7dd3fc", BLACK, 0.95);
      ink(g, "M-6 -1.4H30V1.4H-6Z", "#476a8c", BLACK, 1.5);
      ink(g, "M-4 -0.5H28", null, ICE, 0.75);
      ink(g, "M27 -5.8L41.5 0L27 5.8L30.2 0Z", draw > 0.85 ? "#fff3b0" : "#7dd3fc", BLACK, 1.65);
      ink(g, "M30 -2.8L40.5 0L30 2.8Z", WHITE);
      g.restore();
    }
  },

  // 9. 熔锻战锤：背挂时炉槽暗红余烬，摘锤后烈焰燃亮
  // 游龙链刃：没甩的时候是一把一节一节的短剑；甩出去以后手里只剩柄（out），链子画在 whip-chain.js
  whipsword(g, t, light, { stowed = false, out = false } = {}) { drawFolded(g, light, { stowed, out: out && !stowed }); },

  // 悬星剑阵：手里的剑令，剑往哪飞由它指。收起来就不画，背上只剩六把剑
  flyswords(g, t, light, { stowed = false } = {}) {
    if (stowed) return;
    ink(g, "M-3 -4.6L10 -6L16 0L10 6L-3 4.6L-6 0Z", NAVY, BLACK, 1.8);
    ink(g, "M-1.4 -3L9.2 -4.1L13.2 0L9.2 4.1L-1.4 3L-3.4 0Z", GOLD);
    ink(g, "M1.6 -1.6H8.6L10.6 0L8.6 1.6H1.6Z", light, BLACK, 0.9);
    ink(g, "M-6 0L-11 2.4L-9.4 5.6L-12.4 8.4", null, "#ff3656", 1.6);
  },

  // 连星双铳：两把一样的短铳，右手（hand 0）亮主角的光，左手亮红光
  pistols(g, t, light, { hand = 0, stowed = false } = {}) {
    const glow = stowed ? "#59627c" : hand ? "#ff8fb0" : light;
    g.translate(1, -4.5); // 手握在枪把上，不是握着枪管
    if (stowed) g.scale(0.72, 0.72); // 插在腰上的只露半截
    ink(g, "M-4.6 1.4L4.4 1.4L2.8 12.6L-6.6 11.4Z", DEEP, BLACK, 1.7);
    ink(g, "M-3 3.6L2.8 3.8M-3.5 6.4L2.2 6.7M-4 9.2L1.6 9.5", null, GOLD, 1);
    ink(g, "M-8.6 -7.4L25 -8.2L30.6 -5.8V0.4L24.6 2.2H7.4L4.6 4.8H-5.4L-9.6 0Z", STEEL, BLACK, 1.9);
    ink(g, "M-7.4 -6.2L25 -7L29 -5L24 -4.2H-6.6Z", RIM);
    ink(g, "M9 -3.4H27.6V-0.6H9Z", stowed ? NAVY : glow, BLACK, 1);
    ink(g, "M28.4 -6.4L33 -5.4V0.2L28.4 1.2Z", GOLD, BLACK, 1.3);
    ink(g, "M-11 -8.2L-6.6 -10.6L-4 -7.6L-8 -4.4Z", GOLD, BLACK, 1.1);
    crest(g, 1.4, -2.2, 3.4, glow);
    if (!stowed) ink(g, "M10.6 -2.6H26", null, WHITE, 0.8);
  },

  // 镇岳巨盾：半人多高的铁盾，盾面刻着山
  bulwark(g, t, light, { stowed = false } = {}) {
    ink(g, "M-5 -8H4V-3H-5ZM-5 4H4V9H-5Z", DEEP, BLACK, 1.6);
    ink(g, "M3 -35L11 -41L23 -36L29 -14L30 6L25 25L15 38L5 33L0 14L-1 -14Z", NAVY, BLACK, 2.5);
    ink(g, "M5 -32L11.6 -37L21 -33L26.4 -13L27.4 5.6L22.8 23L14.6 33.6L7 29.6L2.8 13L1.8 -13Z", STEEL);
    ink(g, "M5 -32L11.6 -37L13 -36.4L9 -30L5.2 -12L6 12L9.6 30.8L7 29.6L2.8 13L1.8 -13Z", RIM);
    ink(g, "M9.6 -28.6L19 -29.4L23.4 -12L24 5L20 20L13.8 29L9 14L8 -11Z", stowed ? "#2b3556" : "#3f4f80", BLACK, 1.3);
    ink(g, "M9 13L13.6 -4L16 1L18.6 -8L23.6 7L20 20L13.8 29Z", stowed ? "#4b5a86" : "#8ea6ff"); // 山
    ink(g, "M13.6 -4L16 1L14.6 3.4L12.4 0.6ZM18.6 -8L20.8 -1.4L18.4 -0.4L17 -3Z", WHITE);
    ink(g, "M3.4 -21L25 -23.4M4.6 22.4L23.4 21.4", null, GOLD, 2.2);
    ink(g, "M3.4 -21.8L25 -24.2", null, GOLD_HI, 0.8);
    for (const y of [-30, -17, 16.4, 27]) ink(g, y < 0 ? (y < -20 ? "M8 -32.4l2.4 -1.4l1.4 2.2l-2.4 1.4Z" : "M4.4 -17.6l2.6 -0.6l0.6 2.6l-2.6 0.6Z") : (y > 20 ? "M8.6 26l2.6 -0.4l0.6 2.4l-2.4 0.8Z" : "M4.8 15.6l2.6 -0.2l0.4 2.6l-2.6 0.4Z"), GOLD, BLACK, 0.8);
    crest(g, 16.4, -17.4, 4.2, stowed ? "#4b5a86" : light);
    if (!stowed) ink(g, "M4.6 -32.4L11.4 -37.6L21.2 -33.4", null, WHITE, 1.1);
  },

  // 玉阙剑盾：右手直身短剑（hand 0），左手鸢形盾（hand 1）；背着的时候剑插在盾后面
  swordshield(g, t, light, { hand = 0, stowed = false } = {}) {
    if (!hand || stowed) {
      ink(g, "M-13.5 0L-11 -3.2L-8 -2.2V2.2L-11 3.2Z", GOLD, BLACK, 1.2);
      ink(g, "M-9 -1.9H4V1.9H-9Z", DEEP, BLACK, 1.6);
      ink(g, "M-7 -1.7L-5.4 1.7M-3.6 -1.7L-2 1.7M-0.2 -1.7L1.4 1.7", null, GOLD, 1);
      ink(g, "M7 -4.2L38 -4.4L49.5 0L38 4.4L7 4.2Z", STEEL, BLACK, 1.8);
      ink(g, "M8 -3.2L37.4 -3.4L46.5 0H8Z", RIM);
      ink(g, "M10 -0.8H37L41 0L37 0.9H10Z", stowed ? "#2c6b58" : light);
      ink(g, "M3 -8.4L8.4 -6L7.2 0L8.4 6L3 8.4L4.2 0Z", GOLD, BLACK, 1.4);
      ink(g, "M4 -6.8L7 -5.2L6 -0.8L4.8 -1.6Z", GOLD_HI);
      if (!stowed) ink(g, "M9 -3.9L38 -4L48.4 -0.3", null, WHITE, 0.9);
      if (!stowed) return;
      g.translate(17, 0); g.rotate(0.12);
    }
    ink(g, "M-4 -18.5L5 -21L12.5 -15.5L15 -3L12.5 11L4 23L-5 16.5L-8.5 2L-7.5 -10Z", NAVY, BLACK, 2.2);
    ink(g, "M-3 -16L4.6 -18.2L10.4 -13.6L12.6 -3L10.4 9.6L4 19L-3 13.8L-6 2L-5.2 -9Z", GOLD);
    ink(g, "M-1.8 -13.4L4.4 -15.2L8.6 -11.6L10.4 -2.6L8.6 8.4L3.8 15.4L-1.6 11.4L-3.8 1.8L-3.2 -7.8Z", stowed ? "#23564a" : "#2f8f77", BLACK, 1.2);
    ink(g, "M-1.8 -13.4L4.4 -15.2L4 0L-3.8 1.8L-3.2 -7.8Z", stowed ? "#2f6d5e" : "#63d9b4");
    ink(g, "M4.4 -15.2L8.6 -11.6L10.4 -2.6L4 0Z", stowed ? "#28604f" : "#46b797");
    ink(g, "M4 -14V13.6M-3 0.8L10 -1.8", null, GOLD_HI, 1.3);
    crest(g, 4, 0, 4.8, stowed ? "#23564a" : light);
    if (!stowed) ink(g, "M-3.4 -15.6L4.6 -17.8L10 -13.6", null, WHITE, 1);
  },

  // 断江巨剑：比人还高的宽刃，剑身中间一道血槽，剑脊根部嵌菱形徽记
  greatsword(g, t, light, { stowed = false } = {}) {
    ink(g, "M-25 0L-21.5 -4.4L-18 -3.4V3.4L-21.5 4.4Z", GOLD, BLACK, 1.35);
    ink(g, "M-19 -2.8H5V2.8H-19Z", DEEP, BLACK, 1.9);
    ink(g, "M-17 -2.6L-14.4 2.6M-12.4 -2.6L-9.8 2.6M-7.8 -2.6L-5.2 2.6M-3.2 -2.6L-0.6 2.6", null, GOLD, 1.15);
    ink(g, "M8 -8.6L58 -10.4L76 -7.6L90 0.6L74 6.4L60 8.4L8 8.2L12 0Z", STEEL, BLACK, 2.1);
    ink(g, "M9.6 -7L58 -8.8L75 -6.4L87 0L58 -3.4L12.4 -2.4Z", RIM);
    ink(g, "M9.6 6.6L59 6.9L73 5L87 0.8L60 3.2L12.6 3Z", "#7d8cab");
    ink(g, "M20 -2.1L60 -2.5L69 0L60 2.2L20 2.1L16.6 0Z", NAVY, BLACK, 1.2);
    ink(g, "M22 -1L59 -1.3L65.4 0L59 1L22 1L20 0Z", stowed ? "#6b5a33" : light);
    if (!stowed) ink(g, "M10 -7.6L58 -9.4L76 -6.7L89 0.4", null, WHITE, 1.1);
    ink(g, "M3.4 -13.4L9.8 -11L12.4 -4.6L10.8 0L12.4 4.6L9.8 11L3.4 13.4L1.8 6L4 0L1.8 -6Z", GOLD, BLACK, 1.6);
    ink(g, "M4.4 -11.4L8.8 -9.6L10.4 -5L6 -1.4L4 -5.8Z", GOLD_HI);
    crest(g, 7, 0, 5, stowed ? "#6b5a33" : light);
    if (!stowed) {
      g.save();
      g.translate(50 + 24 * Math.sin(t * 1.7), -5.4);
      ink(g, GLINT_STAR, WHITE);
      g.restore();
    }
  },

  hammer(g, t, light, { stowed = false } = {}) {
    ink(g, "M-41 0L-36.5 -4.2H-33V4.2H-36.5Z", GOLD, BLACK, 1.35);
    ink(g, "M-35 -2.9H34V2.9H-35Z", NAVY, BLACK, 2.0);
    ink(g, "M-33.5 -1.5H20", null, RIM, 1.15);
    ink(g, "M-16 -3.8H-12.5V3.8H-16ZM13 -4H16.8V4H13Z", GOLD, BLACK, 1.2);
    g.save();
    g.translate(34, 0);
    ink(g, "M-12.5 -13.5H12.5L15 -7.5L11.5 0L15 7.5L12.5 13.5H-12.5L-15 7.5L-11.5 0L-15 -7.5Z", STEEL, BLACK, 2.15);
    ink(g, "M-11 -11.5H10.5L12.2 -7L9.5 0H-9.5L-12.2 -7Z", "#667899");
    mirror(g, () => {
      ink(g, "M-15.6 -13.2L-11.4 -19.2H12L16.2 -13.8L12.4 -9H-12.4Z", NAVY, BLACK, 1.95);
      ink(g, "M-13.8 -13.6L-10.6 -17.8H11.2L3.2 -15.6H-8.8L-11.4 -12Z", RIM);
      ink(g, "M-11 -12.6H8.4L11.4 -14.2L13.4 -13.2L10.4 -10.2H-9.8Z", stowed ? "#8c371d" : "#ff6b35");
      if (!stowed) ink(g, "M-8.5 -11.8H7.8", null, Math.sin(t * 7) > 0 ? "#fff2c2" : "#ffd166", 1.1);
      ink(g, "M-8.8 -7.4L-5.2 -3.4M8.8 -7.4L5.2 -3.4", null, BLACK, 2.3);
    });
    crest(g, 0, 0, 7.6, stowed ? "#9c3e20" : "#ff6b35");
    g.restore();
  },

  // 10. 咆哮链锯：腰挂熄火时锯齿静止、导板能量熄灭；拉绳点火后高速狂转
  chainsaw(g, t, light, { rev = 0, stowed = false } = {}) {
    const phase = stowed ? 0.15 : (t * (7.5 + rev * 18)) % 1;
    for (let i = 0; i < 7; i++) {
      const x = 11.5 + (((i / 7) + phase) % 1) * 30;
      g.save();
      g.translate(x, 0);
      mirror(g, () => ink(g, SAW_TOOTH, stowed ? "#9ca8bd" : (rev > 0.35 ? "#fff4bf" : GOLD), BLACK, 1.2));
      g.restore();
    }
    ink(g, "M9 -6.8H42Q50.5 -6.4 50.5 0Q50.5 6.4 42 6.8H9Z", "#56657c", BLACK, 2.05);
    ink(g, "M11 -5.6H42Q47 -5.2 48.2 -2H11Z", RIM);
    ink(g, "M12.5 -3.6H42.5L46.4 0L42.5 3.6H12.5Z", BLACK);
    ink(g, "M14.5 -1.7H40.8L43.8 0L40.8 1.7H14.5Z", stowed ? "#59222d" : (rev > 0.35 ? "#ffd166" : "#ff3b5c"));
    if (!stowed && rev > 0.25) ink(g, "M18 -0.6H40", null, WHITE, 0.9);
    ink(g, "M-25 -5.4L-12 -7.4V-3.2L-20.5 -1.8V3.2L-12 4.6V8.4L-25 6.4Z", NAVY, BLACK, 1.85);
    ink(g, "M-23.5 -4.4L-14 -5.8V-4.4L-22 -3.2Z", STEEL);
    ink(g, "M-9.5 -7.2V-14.2L8.5 -13.2V-7.2", null, BLACK, 5.2);
    ink(g, "M-9.5 -7.2V-14.2L8.5 -13.2V-7.2", null, STEEL, 2.6);
    ink(g, "M-8 -13.5L7 -12.6", null, RIM, 0.95);
    ink(g, "M-15 -5.4L-6.2 -9.2H10.5L15.8 -3.4V4.4L10.5 8.8H-11.5L-15 5.4Z", "#bd382a", BLACK, 2.05);
    ink(g, "M-13 -4.8L-5.8 -7.8H9.8L12.6 -4.4H-4.5Z", "#e86c52");
    ink(g, "M-12 4.8L-10 7.6H9.8L13.5 4.2H-8Z", "#6b191b");
    ink(g, "M-9.5 5.4L-6 -3.2M-5.2 5.4L-1.7 -3.2M-0.9 5.4L2.6 -3.2", null, BLACK, 1.75);
    ink(g, "M-12.5 -2.2H-9.2V2.6H-12.5Z", DEEP, BLACK, 1.0);
    ink(g, "M-11.8 -1.2H-9.9V1.9H-11.8Z", "#4ade80");
    crest(g, 10, 0.4, 4.2, stowed ? "#782834" : "#ff3b5c");
  },
};

// 供投掷出的相位回旋刃复用，保证飞在空中的光轮与手持锻造轮完全同一套工艺
export function drawChakramWheel(g, radius, color = "#1ed760", isBloom = false) {
  const s = radius / 14;
  g.save();
  g.scale(s, s);
  if (isBloom) {
    g.strokeStyle = color;
    g.lineWidth = 6.5;
    g.beginPath();
    g.arc(0, 0, 14, 0, TAU);
    g.stroke();
    g.restore();
    return;
  }
  for (const [c, w] of [[BLACK, 7.6], [STEEL, 4.6], [RIM, 2.0], [color, 1.5]]) {
    g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.stroke();
  }
  for (let i = 0; i < 4; i++) {
    ink(g, "M-2.4 -11.8L6.2 -15.4L12.8 -13.8L18.6 -16L11.2 -18.4L3 -21.2L-7.6 -19.8L-14 -12Z", NAVY, BLACK, 1.7);
    ink(g, "M-13.2 -12.4L-7.4 -19.4L3 -20.5L15.8 -16.4L1 -17.5L-7.2 -15.4Z", color);
    ink(g, "M-12.6 -13L-7.2 -19.4L3 -20.6", null, ICE, 1.15);
    crest(g, 0, -16, 2.4, color);
    g.rotate(TAU / 4);
  }
  ink(g, "M-4.6 0L0 -4.6L4.6 0L0 4.6Z", DEEP, BLACK, 1.4);
  ink(g, "M-2.2 0L0 -2.2L2.2 0L0 2.2Z", ICE);
  g.restore();
}
