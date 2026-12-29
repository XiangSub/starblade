// 支线和街头事件里遇到的人、猫和机器。身体部件和八位住民共用（folk.js），画风才不会又分成两套。
import { ink } from "../combat-art.js";
import { TAU } from "./art-style.js";
import { BLACK, WHITE, GOLD, STEEL, STEEL_LIGHT, SCALE, SKIN, circle, at, legs, jacket, robe, restingArm, raisedArm, face, paint } from "./folk.js";

const PEOPLE = {
  // 迷路的小孩：暗金雨衣，提着小灯笼
  child: {
    size: 0.74,
    body(g) {
      legs(g, "#2b3450", "#c9384e", "#e89aaa");
      ink(g, "M-12 -14L-3 -17H7L13 -12L16 13L-16 14Z", "#ddb038", BLACK, 2.2); ink(g, "M-12 -14L-3 -17L-7 0L-6 14H-16Z", "#9e6f18"); ink(g, "M2 -16L4 13", null, BLACK, 1.4); circle(g, 6, -6, 1.6, "#e8edf5", 1); circle(g, 6.6, 3, 1.6, "#e8edf5", 1);
      restingArm(g, "#ddb038", SKIN.light[0]);
    },
    head(g) {
      ink(g, "M-15 10L-17 -5L-10 -16L0 -20L11 -16L15 -6L12 8L6 13L-9 13Z", "#9e6f18", BLACK, 2);
      face(g, SKIN.light, "#4a2c1a", "open", ""); ink(g, "M-8 -6L-2 -9L4 -8L10 -9L8 -5L2 -5L-4 -4Z", "#4a2c1a"); ink(g, "M2 8.6Q5 6.4 8 8.2", null, "#5a241c", 1.5); ink(g, "M3 2L4.6 5.4L2 5.6Z", "#7ee6ff");
      ink(g, "M-15 10L-17 -5L-10 -16L0 -20L11 -16L15 -6L10 -8L1 -12L-6 -9L-10 0L-9 12Z", "#ddb038", BLACK, 2); ink(g, "M-10 -16L0 -20L11 -16L14 -9L1 -15Z", "#f2dc8a");
    },
    front(g, f, t) { raisedArm(g, "#ddb038", SKIN.light[0]); at(g, 25, 2, Math.sin(t * 2.4) * 0.16, () => { ink(g, "M0 0V5", null, BLACK, 1.8); ink(g, "M-6 5H6L8 11L6 18H-6L-8 11Z", "#d9623b", BLACK, 1.8); ink(g, "M-3 5.6L-4 17.4M3 5.6L4 17.4", null, "#f2c86e", 1.4); }); },
  },

  // 夜班医生：雨夜旧白大褂、红十字、急救箱
  medic: {
    body(g) {
      legs(g, "#34435d", "#1d2233", "#7ecce8"); jacket(g, "#cfdbe8", "#8fa4b9", "#e6eef8");
      ink(g, "M-15 -2L-14 14L-3 16L0 -8L4 15L15 13L13 -4Z", "#cfdbe8", BLACK, 2); ink(g, "M-15 -2L-14 14L-6 15.4L-6 -2Z", "#8fa4b9"); ink(g, "M-5 -17L1 -8L8 -17", null, "#2c8c9e", 3); ink(g, "M6 -7H9V-10H12V-7H15V-4H12V-1H9V-4H6Z", "#d4364a");
      restingArm(g, "#cfdbe8", SKIN.tan[0]);
    },
    head(g) { ink(g, "M-13 9L-14 -6L-8 -16L4 -18L12 -12L12 -4L-6 -4L-8 9Z", "#23304a", BLACK, 1.9); face(g, SKIN.tan, "#23304a", "open"); ink(g, "M-10 0L-9 -10L2 -13L11 -9L12 -5L4 -8L-4 -6L-7 3Z", "#23304a"); ink(g, "M-4 -14L6 -14", null, "#5f7ba6", 1.6); },
    front(g) { raisedArm(g, "#cfdbe8", SKIN.tan[0]); ink(g, "M19 3V-1H29V3", null, BLACK, 2.2); ink(g, "M14 3H35V18H14Z", "#c93246", BLACK, 2); ink(g, "M14 3H18V18H14Z", "#8a1b2e"); ink(g, "M23 6H26V9H29V12H26V15H23V12H20V9H23Z", WHITE); },
  },

  // 信使：帽子、斜挎包、手臂缠着绷带，举着一封信
  courier: {
    body(g) {
      legs(g, "#2b3450", "#5a3a24", "#5ef2c2"); jacket(g, "#2f7d8c", "#17454f", "#5fb4c2"); ink(g, "M-11 -16L-7 -17L13 6L11 9Z", "#7a4a2a", BLACK, 1.3); ink(g, "M-20 2H-4V15H-20Z", "#a86c3e", BLACK, 1.9); ink(g, "M-20 2H-4L-12 9Z", "#7a4a2a", BLACK, 1.3); circle(g, -12, 8.6, 1.7, GOLD, 1);
      restingArm(g, "#2f7d8c", SKIN.light[0]); ink(g, "M-22 -4L-11 -7L-11 0L-21 3Z", WHITE, BLACK, 1.4); ink(g, "M-20 0L-12 -5", null, "#e9384f", 1.6);
    },
    head(g) { ink(g, "M-12 7L-13 -6L10 -8L-6 -2Z", "#8a4a24", BLACK, 1.7); face(g, SKIN.light, "#8a4a24"); ink(g, "M-12 -6L-10 -15L-2 -19L8 -17L12 -9L12 -6Z", "#2f7d8c", BLACK, 2); ink(g, "M-12 -6L-10 -15L-2 -19L-5 -6Z", "#17454f"); ink(g, "M1 -7L20 -8L21 -4.6L4 -4Z", "#17454f", BLACK, 1.7); ink(g, "M3 -14L6 -11L3 -8L0 -11Z", GOLD, BLACK, 0.9); },
    front(g, f, t) { raisedArm(g, "#2f7d8c", SKIN.light[0]); at(g, 27, -7 + Math.sin(t * 3), 0.14, () => { ink(g, "M-9 -7H9V6H-9Z", WHITE, BLACK, 1.8); ink(g, "M-9 -7L0 1L9 -7", null, BLACK, 1.4); circle(g, 0, 1, 2.6, "#e9384f", 1); }); },
  },

  // 拾伞老人：灰发、手杖，收低暗靛旧雨伞（总高与主角齐平 ~72，不再顶出亮青发光伞）
  elder: {
    body(g) { robe(g, "#564c66", "#30283d", "#7d7290", "#b8a37c"); restingArm(g, "#564c66", SKIN.pale[0]); ink(g, "M-21 8L-24 25", null, BLACK, 4.6); ink(g, "M-21 8L-24 24", null, "#9a6338", 2.2); },
    head(g) { ink(g, "M-13 6L-14 -8L-7 -16L4 -17L12 -10L12 -4L-6 -4L-8 7Z", "#ced2de", BLACK, 1.9); face(g, SKIN.pale, "#ced2de", "smile"); ink(g, "M-10 -2L-9 -10L1 -13L10 -10L11 -6L3 -9L-4 -6L-7 2Z", "#ced2de"); ink(g, "M-1 3L3 4M8 3L10 2.6", null, "#a9805f", 1.1); circle(g, -10, -14, 4.6, "#ced2de", 1.8); },
    front(g, f, t) {
      ink(g, "M23 3L25 -29", null, BLACK, 4.2); ink(g, "M23 3L25 -28", null, "#b8a37c", 2); raisedArm(g, "#564c66", SKIN.pale[0]);
      at(g, 25, -27, Math.sin(t * 1.3) * 0.03, () => { ink(g, "M-21 3Q-16 -12 0 -13Q16 -12 21 3Q15 -1 10 3Q5 -1 0 3Q-5 -1 -10 3Q-15 -1 -21 3Z", "#263b54", BLACK, 2.2); ink(g, "M-21 3Q-16 -12 0 -13Q-9 -8 -10 3Q-15 -1 -21 3Z", "#162438"); ink(g, "M0 -13Q-6 -7 0 3M0 -13Q9 -8 10 3", null, BLACK, 1.3); ink(g, "M2 -10Q10 -8 14 -3", null, "#6cb0ce", 1.5); });
    },
  },

  // 林伯的检修学徒：蓝工装、白安全帽、短辫，提着工具箱
  apprentice: {
    size: 0.92,
    behind(g, f, t) { at(g, -8, -28, Math.sin(t * 1.9) * 0.08, () => ink(g, "M2 -2L-9 1L-14 9L-9 15L-4 7Z", "#3a2430", BLACK, 1.8)); },
    body(g) {
      legs(g, "#2c5f8a", "#5a3a24", "#9be8ff"); jacket(g, "#e8eef6", "#a9b7c8", "#ffffff");
      ink(g, "M-10 -4L-7 -16L-3 -16.6L-1 -6L6 -6L8 -17L11 -15L12 -4L14 10L-13 11Z", "#2c5f8a", BLACK, 1.9); ink(g, "M-10 -4L-7 -16L-4 -16.4L-6 10.6L-13 11Z", "#173753"); ink(g, "M-2 -2H7V5H-2Z", "#5b93c2", BLACK, 1.2); circle(g, -1, -7, 1.6, GOLD, 1); circle(g, 7, -7.4, 1.6, GOLD, 1);
      restingArm(g, "#e8eef6", SKIN.light[0]);
    },
    head(g) {
      ink(g, "M-12 7L-13 -5L10 -8L-6 -2Z", "#3a2430", BLACK, 1.7); face(g, SKIN.light, "#3a2430"); ink(g, "M-10 2L-10 -7L-2 -9L-6 -2L-7 5Z", "#3a2430");
      ink(g, "M-13 -7L-11 -16L-3 -20L7 -19L13 -12L13 -8Z", WHITE, BLACK, 2.1); ink(g, "M-13 -7L-11 -16L-3 -20L-1 -19.8L-6 -8Z", "#b9c4d4"); ink(g, "M-15 -8.4L16 -10L17.6 -6.6L-14 -5Z", WHITE, BLACK, 1.8); ink(g, "M3 -17L6 -14L3 -11L0 -14Z", "#38d8f0", BLACK, 1);
    },
    front(g) { raisedArm(g, "#e8eef6", SKIN.light[0]); ink(g, "M20 4V0H30V4", null, BLACK, 2.2); ink(g, "M14 4H36V17H14Z", "#e9583f", BLACK, 2); ink(g, "M14 4H36V8H14Z", "#ff8a6a"); ink(g, "M22 7H28V11H22Z", GOLD, BLACK, 1.1); },
  },
};

const THING_SCALE = { cat: 0.62, cart: 1, drone: 0.92 };
const THINGS = {
  // 霓虹瞳黑猫：贴近真实街猫比例（高约 28u，不再像犬类），蹲坐摆尾
  cat(g, t) {
    at(g, -9, 18, Math.sin(t * 1.9) * 0.2, () => { ink(g, "M2 2Q-14 2 -13 -12", null, BLACK, 7.5); ink(g, "M2 2Q-14 2 -13 -12", null, "#2a2344", 4); });
    ink(g, "M-10 22L-9 6L-3 -3H7L12 8L13 22Z", "#1d1836", BLACK, 2.2); ink(g, "M7 -3L12 8L13 22H8L6 6Z", "#3a3160"); ink(g, "M3 22V14M8 22V15", null, BLACK, 1.5);
    ink(g, "M-7 -6L-7 -20L-1 -14H7L13 -20L13 -5L8 1H-2Z", "#1d1836", BLACK, 2.2); ink(g, "M-5 -16L-5 -11L-2 -13ZM11 -16L11 -11L8 -13Z", "#e56a9c");
    ink(g, "M-3 -8L2 -9L1 -5L-2 -5ZM6 -9L11 -8L10 -5L7 -5Z", "#5ef2c2"); ink(g, "M-0.4 -8.4V-5.2M8.4 -8.4V-5.2", null, BLACK, 1.3); ink(g, "M3 -3H6L4.5 -1.4Z", "#e56a9c"); ink(g, "M-6 1L10 0V3L-5 4.6Z", "#e9384f", BLACK, 1.2); circle(g, 3, 4.6, 2, GOLD, 1);
  },
  // 落地斜俯视轮式冷链手推货车（去掉悬浮光晕，与全城写实工业载具统一）
  cart(g, t) {
    const jolt = Math.sin(t * 4.2) * 0.4;
    ink(g, "M-33 21L-24 17H26L35 21L26 25H-24Z", "rgba(3,5,14,0.62)");
    at(g, 0, jolt, 0, () => {
      // 双落地实心轮与挡泥弧
      for (const wx of [-21, 18]) { circle(g, wx, 17, 6.2, "#141b28", 2.1); circle(g, wx, 17, 2.4, "#586d8a", 1.1); }
      // 斜俯视暗钢底盘（顶面 + 南侧立面）
      ink(g, "M-34 3H30L35 9L30 15H-30L-35 9Z", "#223046", BLACK, 2.2);
      ink(g, "M-33 3H29L32 7H-34Z", "#394c69");
      ink(g, "M-24 11H12", null, "#38c4e8", 1.8);
      // 左侧低温保温箱（斜顶+暗立面+冷标）
      ink(g, "M-28 -18H-4V4H-28Z", "#36526b", BLACK, 2.1);
      ink(g, "M-28 -18H-4L-6 -12H-26Z", "#7ecce8", BLACK, 1.2);
      ink(g, "M-28 -12H-21V4H-28Z", "#23374c");
      ink(g, "M-16 -9V-3M-19 -6H-13", null, "#c8e6f5", 1.5);
      // 右侧旧化工业红铁箱
      ink(g, "M-2 -11H22V4H-2Z", "#8f3b30", BLACK, 2.1);
      ink(g, "M-2 -11H22L20 -6H0Z", "#b85546", BLACK, 1.1);
      ink(g, "M-2 -6H4V4H-2Z", "#5c241d");
      ink(g, "M6 -3H16", null, "#e8c488", 1.6);
      // 推车扶手
      ink(g, "M30 4V-13L36 -15", null, BLACK, 4.4);
      ink(g, "M30 4V-13L36 -15", null, STEEL, 2);
    });
  },
  // 卡在路边的快递机（旧化工业赭黄涂装）
  drone(g, t) {
    ink(g, "M-18 23L-12 20H14L20 23L14 26H-12Z", "rgba(3,5,16,0.55)");
    at(g, 0, Math.sin(t * 9) * 0.8, Math.sin(t * 1.4) * 0.07 + 0.1, () => {
      ink(g, "M-22 -12H22", null, BLACK, 5); ink(g, "M-22 -12H22", null, STEEL, 2.4);
      for (const x of [-24, 24]) { const wide = 13 * Math.abs(Math.cos(t * 5 + x)) + 2; g.beginPath(); g.ellipse(x, -17, wide, 2.6, 0, 0, TAU); g.fillStyle = STEEL_LIGHT; g.fill(); g.lineWidth = 1.5; g.strokeStyle = BLACK; g.stroke(); circle(g, x, -12, 3.4, "#3a4866", 1.6); }
      ink(g, "M-13 -18L-8 -23H8L13 -18V-6L8 -2H-8L-13 -6Z", "#c98632", BLACK, 2.2); ink(g, "M-13 -18L-8 -23H-4L-6 -2H-8L-13 -6Z", "#87521c"); circle(g, 4, -12.6, 4.4, "#101a32", 1.6); circle(g, 4, -12.6, 2, Math.sin(t * 7) > 0 ? "#ff5a6a" : "#5a2030");
      ink(g, "M-10 0H12V16H-10Z", "#8f5c36", BLACK, 2); ink(g, "M-10 0H-5V16H-10Z", "#633c22"); ink(g, "M-1 0H4V16H-1Z", "#dcc69c"); ink(g, "M-10 0L-6 -3M12 0L8 -3", null, BLACK, 1.8);
    });
  },
};

/**
 * 画一位路人、动物或机器，和住民同一比例，站在 (x, y)。
 * @param {CanvasRenderingContext2D} g
 * @param {string} kind child | medic | courier | elder | apprentice | cat | cart | drone
 * @param {number} facing 1 面朝右，-1 面朝左
 */
export function drawPasserby(g, kind, x, y, t = 0, facing = 1) {
  const person = PEOPLE[kind], thing = THINGS[kind];
  if (!person && !thing) throw new Error(`没有这个路人：${kind}`);
  const size = SCALE * (person ? (person.size || 1) : (THING_SCALE[kind] || 1));
  g.save(); g.translate(x, y + (SCALE - size) * 24); g.scale(size * facing, size); g.lineJoin = "round"; g.lineCap = "round";
  if (person) paint(g, person, { x, y }, t); else thing(g, t);
  g.restore();
}
export const PASSERBY_KINDS = Object.freeze([...Object.keys(PEOPLE), ...Object.keys(THINGS)]);
