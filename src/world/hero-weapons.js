// 十把高精度手持兵器：与工坊大图（src/title-art.js drawRelic）共享同一套锻钢层次、切面高光与宝石徽记，
// 并定义各自的握柄原点、双手位姿、待机/奔跑拖刃/警戒/连段过渡参数。
// 注意：所有传给 ink() 的 SVG 路径均为静态字面量，动画位移一律走 canvas transform，避免 Path2D 缓存增长。
import { ink } from "../combat-art.js";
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

// 上下对称兵器头镜像辅助
const mirror = (g, draw) => { draw(); g.save(); g.scale(1, -1); draw(); g.restore(); };

// 静态路径：用于动画部件（反光星芒、流苏、链锯齿），保证 ink() 缓存恒定 O(1)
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

// 嵌在兵器上的多层菱形宝石徽记（通过 transform 缩放，零动态路径）
function crest(g, x, y, r, light) {
  g.save();
  g.translate(x, y);
  g.scale(r, r);
  ink(g, CREST_OUTER, GOLD, BLACK, 1.35 / r);
  ink(g, CREST_INNER, light, BLACK, 0.9 / r);
  ink(g, CREST_SPEC, WHITE);
  g.restore();
}

// grip：主手握在兵器轴上的位置；off：副手相对主手的沿轴偏移（数字）或模式（"own"/"string"/"top"/null）
// rest / restHand：站定待机位姿；runAngle / runHand / runSway：奔跑顺势拖刃/携行位姿与步频摆幅
// guard：战斗警戒相对准星偏角；reach：战斗持握离胸口距离；shoulderCarry：是否扛肩兵器（收拔走弧线提腕）
// move：sweep 横扫、smash 抡砸、thrust 直刺、punch 交替出拳、bow 拉弓、saw 链锯顶切；sheath：腰挂鞘型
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

export const WEAPON_ART = {
  // 1. 星光太刀：锦缠刀柄 + 流苏柄尾 + 镂金八角镡 + 金鎺 + 三层锻钢血槽弯刃 + 流光刃芒
  katana(g, t, light) {
    // 飘动柄尾流苏
    g.save();
    g.translate(-13.5, 0.5);
    g.rotate(Math.sin(t * 4.5) * 0.18);
    ink(g, TASSEL_TAIL, "#ff4268", BLACK, 1.1);
    g.restore();
    // 刀柄（柄头金帽 + 藏蓝缠绳 + 金色菱纹目贯）
    ink(g, "M-14.5 -2.6H-11.2V2.6H-14.5Z", GOLD, BLACK, 1.3);
    ink(g, "M-12 -2.2H5.2V2.2H-12Z", DEEP, BLACK, 1.8);
    ink(g, "M-11 -2L-8.8 2M-7.2 -2L-5 2M-3.4 -2L-1.2 2M0.4 -2L2.6 2", null, GOLD, 1.15);
    ink(g, "M-9.5 -0.5L-8.2 -1.2L-7 -0.5L-8.2 0.5ZM-1.8 -0.5L-0.5 -1.2L0.7 -0.5L-0.5 0.5Z", GOLD_HI);
    // 护手刀镡 + 高光切面
    ink(g, "M3.6 -6.8L6.8 -5.4L8 -2.2V3.2L6.6 5.8L3.6 6.8L2.5 3.2V-3.8Z", GOLD, BLACK, 1.45);
    ink(g, "M4.2 -5.8L6.4 -4.8L5.8 -0.5L3.8 -0.5Z", GOLD_HI);
    // 弯刃主体：暗钢刀背 -> 冷银刃脊 -> 等离子能量刃面 -> 冰白锋线 + 血槽
    ink(g, "M7.5 -2.6Q38 -1.2 71 -9.4L63.5 -2.2Q37 4.4 7.5 2.9Z", STEEL, BLACK, 1.85);
    ink(g, "M8.5 -2.1Q38 -1.2 71 -9.4L64.5 -5.4Q37 0.2 8.5 -0.2Z", RIM);
    ink(g, "M8.5 -0.1Q40 0.4 71 -9.4L63.5 -2.2Q37 4.2 8.5 2.7Z", light);
    ink(g, "M9.5 2.1Q38 3.2 63.5 -2.2L71 -9.4", null, ICE, 1.25);
    ink(g, "M15 -0.9Q36 -1.1 55 -5.4", null, WHITE, 0.85);
    // 金色刀鎺（吞口）
    ink(g, "M7.4 -2.7H12.8L11.4 2.8H7.4Z", GOLD, BLACK, 1.15);
    ink(g, "M8.2 -2H11.8L10.4 -0.4H8.2Z", GOLD_HI);
    // 沿刃滑行的星芒反光
    g.save();
    g.translate(42 + 16 * Math.sin(t * 2.2), -1.8 - 1.6 * Math.sin(t * 2.2));
    ink(g, GLINT_STAR, WHITE);
    g.restore();
  },

  // 2. 双星影刃：匹配 drawRelic 的双齿阶梯战术短刀（主手绯紫 / 副手冰青），带指环柄尾与镂金斜镡
  daggers(g, t, light, { hand = 0 } = {}) {
    const edgeCol = hand ? "#53f2ff" : "#c084fc";
    // 指环柄尾 + 暗纹短柄
    g.strokeStyle = BLACK; g.lineWidth = 3.2; g.beginPath(); g.arc(-11.4, 0, 2.7, 0, TAU); g.stroke();
    g.strokeStyle = GOLD; g.lineWidth = 1.4; g.beginPath(); g.arc(-11.4, 0, 2.7, 0, TAU); g.stroke();
    ink(g, "M-9 -2H4.2V2H-9Z", DEEP, BLACK, 1.65);
    ink(g, "M-7.4 -1.8L-5.6 1.8M-3.8 -1.8L-2 1.8M-0.2 -1.8L1.6 1.8", null, GOLD, 1.1);
    // 锐角金镡
    ink(g, "M2.4 -6.6L6.4 -4.6L5.4 0L6.4 4.6L2.4 6.6L3.6 0Z", GOLD, BLACK, 1.4);
    ink(g, "M3.2 -5.4L5.6 -4L4.8 -0.6L3.5 -1.4Z", GOLD_HI);
    // 阶梯背齿刃身（对应 drawRelic 的锯齿轮廓）
    ink(g, "M5.4 -2.8L19.5 -4.9L23.5 -3.1L34 -5.3L43.5 -1.2L26.5 3.9L11.5 4.3L5.4 2.8Z", STEEL, BLACK, 1.85);
    ink(g, "M7 -2.1L19 -4.1L22.6 -2.6L16.5 -1.1Z", RIM);
    ink(g, "M6.5 0.1L21 -2.1L26 -0.7L43.5 -1.2L26.5 3.4L11 3.7Z", edgeCol);
    ink(g, "M7.5 2.4L26 2.8L43.5 -1.2L26.8 3.8L11.2 4Z", ICE);
    ink(g, "M6.5 -2.6H11L10 2.6H6.5Z", GOLD, BLACK, 1);
    crest(g, 14.5, 0.2, 2.3, edgeCol);
  },

  // 3. 裂渊重镰：强化能量长柄 + 尾刺 + 双脊倒刺镰冠 + 三层猩红月牙刃 + 核心宝石
  scythe(g, t) {
    // 尾刺与长柄（带内部猩红充能槽与金色箍环）
    ink(g, "M-41.5 3.6L-34 1.2L-34 5.8Z", STEEL, BLACK, 1.5);
    ink(g, "M-34.5 1.8L48.5 -3.2L51.5 2.2L-34.5 5.4Z", NAVY, BLACK, 2.0);
    ink(g, "M-33.5 2.4L47.5 -2.5", null, RIM, 1.15);
    ink(g, "M-26 3.5L-8 2.4M10 1.2L35 -0.4", null, "#ff3865", 1.35);
    ink(g, "M-35 1.2H-31.5V6H-35ZM20.5 -1.2H24.2V3.8H20.5ZM31.5 -2H35.2V3.2H31.5Z", GOLD, BLACK, 1.15);
    // 镰刀主头：双脊背刺 + 深紫黑锻钢体 + 亮银背棱 + 双层猩红能量刃 + 冰粉外锋
    ink(g, "M33 -3.5L46.5 -6L52.5 -19.5L56.5 -9.5L61.5 -16.5L58.5 -2Q75 14 35.5 46Q52.5 22.5 46 8L34.5 4.2Z", "#391b3d", BLACK, 2.1);
    ink(g, "M52.5 -18.5L56.2 -9.5L55 -4.2L50.8 -2.2L53.8 -9.8Z", RIM);
    ink(g, "M45.5 1.8L54.5 -11.5L53 -2.2Q68.5 13 35.5 46Q53.5 22 49.5 12.5L56 14.5Z", "#c92956");
    ink(g, "M48 4.8Q64 16 35.5 46Q58.5 22 54.5 10.5L57.5 12.5Z", "#ff3865");
    ink(g, "M56.5 -2Q72 13 35.5 46", null, "#ffe6f3", 1.45);
    crest(g, 45.2, 0.2, 5.6, "#ff3865");
    // 刃尖细微星芒
    g.save();
    g.translate(54 + Math.sin(t * 3.1) * 3, 18 + Math.cos(t * 3.1) * 4);
    g.scale(0.65, 0.65);
    ink(g, GLINT_STAR, "#ffe6f3");
    g.restore();
  },

  // 4. 磁轨星矛：尾刺配重 + 三段电磁金环枪杆 + 双电容翼裂口磁轨矛头 + 立体棱面锋尖
  lance(g, t) {
    // 尾刺配重 + 主枪杆
    ink(g, "M-47 0L-39.5 -3.4V3.4Z", STEEL, BLACK, 1.5);
    ink(g, "M-40 -2.3H55V2.3H-40Z", NAVY, BLACK, 1.85);
    ink(g, "M-38.5 -1.4H52", null, RIM, 0.95);
    ink(g, "M-36 0H-16M-8 0H12M20 0H48", null, "#38bdf8", 1.35);
    // 电磁加速金环
    ink(g, "M-41 -3.4H-37V3.4H-41ZM-15 -3.1H-11.5V3.1H-15ZM13 -3.1H16.5V3.1H13ZM46.5 -4.4H52.5V4.4H46.5Z", GOLD, BLACK, 1.2);
    // 磁轨双翼矛头（匹配 drawRelic）
    ink(g, "M50 -5.2L63 -6.6L55.5 -15L79 -7.8L95 0L79 7.8L55.5 15L63 6.6L50 5.2Z", NAVY, BLACK, 1.9);
    mirror(g, () => {
      ink(g, "M56.8 -14L77.5 -7.8L67.5 -8L64.5 -5.8Z", RIM);
      ink(g, "M59.5 -11.5L68.5 -8.8L64 -8.2Z", "#38bdf8");
      ink(g, "M51.5 -5.6H56L58.5 -3.4H50.5Z", GOLD, BLACK, 0.95);
    });
    // 立体四棱能量矛尖：上半冰白、中层天蓝、下半暗钢
    ink(g, "M58.5 0L74 -6.4L95 0L74 6.4Z", "#38bdf8", BLACK, 1.3);
    ink(g, "M60 0L74.5 -5.2L95 0Z", WHITE);
    ink(g, "M74.5 1.1L90 0L75 4.4Z", STEEL);
    crest(g, 65.5, 0, 5.2, "#38bdf8");
    // 加速电弧星芒
    g.save();
    g.translate(78 + 8 * Math.sin(t * 5), 0);
    g.scale(0.65, 0.65);
    ink(g, GLINT_STAR, ICE);
    g.restore();
  },

  // 5. 相位回旋刃：内置掌心握杆与护指环（手真正握在柄上不穿模！）+ 四向月牙外刃高速自旋轮
  chakram(g, t, light, { spin = 0.6 } = {}) {
    // 固定在手心的内握横梁与金色护指桥（不随外轮旋转）
    ink(g, "M-2.2 -6.2H2.2L4.2 -3.8V3.8L2.2 6.2H-2.2L-3.2 3.2V-3.2Z", DEEP, BLACK, 1.5);
    ink(g, "M-1.2 -5.2H1.2V5.2H-1.2Z", GOLD);
    ink(g, "M2 -5.4L8 -2.8V2.8L2 5.4Z", NAVY, BLACK, 1.3);
    // 旋转刃轮（中心偏移 +12.5，与手心握柄无缝衔接）
    g.save();
    g.translate(12.5, 0);
    g.rotate(spin);
    for (const [color, width] of [[BLACK, 8.2], [STEEL, 5.0], [RIM, 2.2], ["#1ed760", 1.5]]) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.arc(0, 0, 14, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < 4; i++) {
      ink(g, "M-2.4 -11.8L6.2 -15.4L12.8 -13.8L18.6 -16L11.2 -18.4L3 -21.2L-7.6 -19.8L-14 -12Z", NAVY, BLACK, 1.75);
      ink(g, "M-13.2 -12.4L-7.4 -19.4L3 -20.5L15.8 -16.4L1 -17.5L-7.2 -15.4Z", "#1ed760");
      ink(g, "M-12.6 -13L-7.2 -19.4L3 -20.6", null, ICE, 1.15);
      crest(g, 0, -16, 2.6, "#1ed760");
      g.rotate(TAU / 4);
    }
    // 中心相位菱核
    ink(g, "M-4.6 0L0 -4.6L4.6 0L0 4.6Z", DEEP, BLACK, 1.4);
    ink(g, "M-2.2 0L0 -2.2L2.2 0L0 2.2Z", "#7dffb4");
    g.restore();
  },

  // 6. 裂星重拳：小臂液压护套 + 钨钢棱面装甲拳盾 + 四枚炽炎锻打指节冲锤 + 核心炉晶
  gauntlets(g, t) {
    // 小臂贴合装甲套筒与金环
    ink(g, "M-17.5 -5.8L-9.5 -7.6V7.6L-17.5 5.8Z", NAVY, BLACK, 1.8);
    ink(g, "M-16.5 -4.6L-10.5 -6V-1.8H-16.5Z", STEEL);
    ink(g, "M-16 -6.2H-13.2V6.2H-16Z", GOLD, BLACK, 1.1);
    // 喷射推进尾口火花槽
    ink(g, "M-14.2 -1.6H-10.4V1.6H-14.2Z", Math.sin(t * 14) > 0 ? "#ffd166" : "#ff6b35");
    // 重装拳盾主甲（匹配 drawRelic 立体切面）
    ink(g, "M-12.5 -8.8L-5 -8.2L-0.5 -12.5L9.4 -11.2L12.6 -7L11 8.8L3.8 11.2L-4.8 7.6L-12.8 6.8Z", STEEL, BLACK, 2.05);
    ink(g, "M-11.5 -7.8L-4.6 -7L0.2 -11.2L8 -10.2L4.2 -6.5L-2.8 -3.4L-9.8 -4.4Z", RIM);
    ink(g, "M-10.5 -3.6H0.4L3.2 1.5L-3.4 6L-10.4 5Z", NAVY, BLACK, 1.3);
    // 四枚炽炎重拳指节（使用静态路径 + translate，零 Path2D 泄漏）
    for (let i = 0; i < 4; i++) {
      g.save();
      g.translate(5.2, -7.8 + i * 5.0);
      ink(g, KNUCKLE_BASE, EMBER, BLACK, 1.3);
      ink(g, KNUCKLE_GLOW, "#fb923c");
      ink(g, KNUCKLE_STUD, GOLD_HI);
      g.restore();
    }
    crest(g, -4.4, 1.0, 4.6, "#fb923c");
  },

  // 7. 霜鲸锚：重钢锚环 + 实心立体锻链柄身 + 寒冰双鲸翼锚头 + 冰晶核心徽记
  anchor(g) {
    // 柄尾锚链环 + 粗锻钢杆
    g.strokeStyle = BLACK; g.lineWidth = 4.2; g.beginPath(); g.arc(-36, 0, 3.6, 0, TAU); g.stroke();
    g.strokeStyle = STEEL; g.lineWidth = 1.9; g.beginPath(); g.arc(-36, 0, 3.6, 0, TAU); g.stroke();
    ink(g, "M-33 -2.7H35V2.7H-33Z", NAVY, BLACK, 1.9);
    ink(g, "M-31.5 -1.6H12", null, RIM, 1.1);
    ink(g, "M-34.5 -4H-30.2V4H-34.5ZM-12 -3.5H-8.8V3.5H-12Z", GOLD, BLACK, 1.2);
    // 沿柄身实心立体锁链节（静态路径 + translate）
    for (let i = 0; i < 4; i++) {
      g.save();
      g.translate(-2 + i * 7.6, 0);
      ink(g, CHAIN_LINK, STEEL, BLACK, 1.45);
      ink(g, CHAIN_LINK_HI, RIM);
      g.restore();
    }
    // 霜鲸双翼锚头（匹配 drawRelic）
    mirror(g, () => {
      ink(g, "M26.5 0L37 -4.4L45.5 -13.6L37.5 -18L58 -20L56.5 -5.8L52 -9.6L46 -3.8L42.5 0Z", "#314d72", BLACK, 2.0);
      ink(g, "M30.5 0L46.5 -6.6L52.2 -12.4L56.5 -18.2L53.8 -8.8L51.8 -10.2L44 0Z", "#7dd3fc");
      ink(g, "M40 -17.2L58 -20L51.2 -15L45.8 -13.6Z", WHITE);
    });
    crest(g, 39.2, 0, 7.6, "#7dd3fc");
  },

  // 8. 冰弦弓：原点 (0,0) 正对弓把掌心！反曲复合寒晶弓臂向前延展、绝不穿入胸口或头部；动态激光弓弦与羽箭
  bow(g, t, light, { draw = 0 } = {}) {
    const nock = -10 - draw * 13.5;
    // 发光冰弦（满弦转淡金白）
    const stringCol = draw > 0.85 ? "#fff3b0" : ICE;
    g.strokeStyle = BLACK; g.lineWidth = 3.0;
    g.beginPath(); g.moveTo(-10.5, -28); g.lineTo(nock, 0); g.lineTo(-10.5, 28); g.stroke();
    g.strokeStyle = stringCol; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-10.5, -28); g.lineTo(nock, 0); g.lineTo(-10.5, 28); g.stroke();
    // 上下反曲寒晶弓臂（以 x=0 为握把，向前后舒展立体廓形，对应 drawRelic）
    mirror(g, () => {
      ink(g, "M-1.5 -1L-0.8 -6.2L-7.8 -16.8L-6.2 -19.5L-11.8 -30.5L-2.8 -22L-3.4 -25.4L3.4 -10.8L4.6 -2L3.5 -0.8Z", STEEL, BLACK, 1.85);
      ink(g, "M-7 -17L-5.6 -19.5L-10.8 -29.2L-2.4 -18L-3.2 -15.8L1.6 -6Z", "#7dd3fc");
      ink(g, "M0.2 -4.2L0.6 -7.2L-4.6 -17.2L-3 -16L3 -5.8L2.6 -2.4Z", WHITE);
      crest(g, -2.6, -15.5, 2.5, "#7dd3fc");
    });
    // 中央弓把 + 金箍 + 前置准星箭台
    ink(g, "M-2.2 -5.4H3.6V5.4H-2.2Z", NAVY, BLACK, 1.55);
    ink(g, "M-2.2 -5.4H3.6M-2.2 5.4H3.6", null, GOLD, 1.6);
    ink(g, "M3.4 -2.2L6.6 -1.2V1.2L3.4 2.2Z", GOLD, BLACK, 1.1);
    ink(g, "M5.2 -0.9H6.8V0.9H5.2Z", ICE);
    // 搭弦冰晶长矢（拉弓时显形并随弦拉满）
    if (draw > 0.04) {
      g.save();
      g.translate(nock + 2.5, 0);
      // 寒晶箭羽
      ink(g, "M-5 -0.8L-9 -4.4L-3 -3.2L0 -0.8ZM-5 0.8L-9 4.4L-3 3.2L0 0.8Z", "#7dd3fc", BLACK, 0.95);
      // 箭杆与破冰棱晶箭镞
      ink(g, "M-6 -1.4H30V1.4H-6Z", "#476a8c", BLACK, 1.5);
      ink(g, "M-4 -0.5H28", null, ICE, 0.75);
      ink(g, "M27 -5.8L41.5 0L27 5.8L30.2 0Z", draw > 0.85 ? "#fff3b0" : "#7dd3fc", BLACK, 1.65);
      ink(g, "M30 -2.8L40.5 0L30 2.8Z", WHITE);
      g.restore();
    }
  },

  // 9. 熔锻战锤：重锻箍金长柄 + 倒角重钢巨锤体 + 双面熔岩炉槽与热力裂纹 + 中央锻炉菱晶
  hammer(g, t) {
    // 柄尾重锚帽 + 锻钢厚柄 + 三道金箍
    ink(g, "M-41 0L-36.5 -4.2H-33V4.2H-36.5Z", GOLD, BLACK, 1.35);
    ink(g, "M-35 -2.9H34V2.9H-35Z", NAVY, BLACK, 2.0);
    ink(g, "M-33.5 -1.5H20", null, RIM, 1.15);
    ink(g, "M-16 -3.8H-12.5V3.8H-16ZM13 -4H16.8V4H13Z", GOLD, BLACK, 1.2);
    // 巨型熔锻锤头（居中 x=34，与 WeaponHeatTintEngine 完全对齐）
    g.save();
    g.translate(34, 0);
    ink(g, "M-12.5 -13.5H12.5L15 -7.5L11.5 0L15 7.5L12.5 13.5H-12.5L-15 7.5L-11.5 0L-15 -7.5Z", STEEL, BLACK, 2.15);
    ink(g, "M-11 -11.5H10.5L12.2 -7L9.5 0H-9.5L-12.2 -7Z", "#667899");
    mirror(g, () => {
      ink(g, "M-15.6 -13.2L-11.4 -19.2H12L16.2 -13.8L12.4 -9H-12.4Z", NAVY, BLACK, 1.95);
      ink(g, "M-13.8 -13.6L-10.6 -17.8H11.2L3.2 -15.6H-8.8L-11.4 -12Z", RIM);
      ink(g, "M-11 -12.6H8.4L11.4 -14.2L13.4 -13.2L10.4 -10.2H-9.8Z", "#ff6b35");
      ink(g, "M-8.5 -11.8H7.8", null, Math.sin(t * 7) > 0 ? "#fff2c2" : "#ffd166", 1.1);
      ink(g, "M-8.8 -7.4L-5.2 -3.4M8.8 -7.4L5.2 -3.4", null, BLACK, 2.3);
    });
    crest(g, 0, 0, 7.6, "#ff6b35");
    g.restore();
  },

  // 10. 咆哮链锯：尾环扳机架 + 顶部防滚提手 + 工业散热红壳 + 油窗 + 双轨导板 + 零泄漏静态路径循环锯齿
  chainsaw(g, t, light, { rev = 0 } = {}) {
    const speed = 7.5 + rev * 18;
    const phase = (t * speed) % 1;
    // 上下双排高速循环锋利锯齿（用 translate + 静态 SAW_TOOTH，零缓存增长）
    for (let i = 0; i < 7; i++) {
      const x = 11.5 + (((i / 7) + phase) % 1) * 30;
      g.save();
      g.translate(x, 0);
      mirror(g, () => ink(g, SAW_TOOTH, rev > 0.35 ? "#fff4bf" : GOLD, BLACK, 1.2));
      g.restore();
    }
    // 双轨重钢导板 + 中央灼热能量槽 + 链头齿盘
    ink(g, "M9 -6.8H42Q50.5 -6.4 50.5 0Q50.5 6.4 42 6.8H9Z", "#56657c", BLACK, 2.05);
    ink(g, "M11 -5.6H42Q47 -5.2 48.2 -2H11Z", RIM);
    ink(g, "M12.5 -3.6H42.5L46.4 0L42.5 3.6H12.5Z", BLACK);
    ink(g, "M14.5 -1.7H40.8L43.8 0L40.8 1.7H14.5Z", rev > 0.35 ? "#ffd166" : "#ff3b5c");
    if (rev > 0.25) ink(g, "M18 -0.6H40", null, WHITE, 0.9);
    // 后部扳机握框
    ink(g, "M-25 -5.4L-12 -7.4V-3.2L-20.5 -1.8V3.2L-12 4.6V8.4L-25 6.4Z", NAVY, BLACK, 1.85);
    ink(g, "M-23.5 -4.4L-14 -5.8V-4.4L-22 -3.2Z", STEEL);
    // 顶部副手防滚提手（副手精准抓握于此）
    ink(g, "M-9.5 -7.2V-14.2L8.5 -13.2V-7.2", null, BLACK, 5.2);
    ink(g, "M-9.5 -7.2V-14.2L8.5 -13.2V-7.2", null, STEEL, 2.6);
    ink(g, "M-8 -13.5L7 -12.6", null, RIM, 0.95);
    // 工业绯红引擎护罩 + 顶部高光 + 散热栅格 + 排气管 + 警戒金条
    ink(g, "M-15 -5.4L-6.2 -9.2H10.5L15.8 -3.4V4.4L10.5 8.8H-11.5L-15 5.4Z", "#bd382a", BLACK, 2.05);
    ink(g, "M-13 -4.8L-5.8 -7.8H9.8L12.6 -4.4H-4.5Z", "#e86c52");
    ink(g, "M-12 4.8L-10 7.6H9.8L13.5 4.2H-8Z", "#6b191b");
    ink(g, "M-9.5 5.4L-6 -3.2M-5.2 5.4L-1.7 -3.2M-0.9 5.4L2.6 -3.2", null, BLACK, 1.75);
    // 小型绿色油量视窗
    ink(g, "M-12.5 -2.2H-9.2V2.6H-12.5Z", DEEP, BLACK, 1.0);
    ink(g, "M-11.8 -1.2H-9.9V1.9H-11.8Z", "#4ade80");
    crest(g, 10, 0.4, 4.2, "#ff3b5c");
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
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, 14, 0, TAU);
    g.stroke();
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
