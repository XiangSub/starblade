// 十把兵器：长什么样、手握在哪、平时怎么拿、出手怎么动。画法的原点和朝右的方向就是兵器自己的轴
import { ink } from "../combat-art.js";
import { TAU } from "./art-style.js";

const BLACK = "#050817", ICE = "#dcf9ff", GOLD = "#ffcc75";

// grip：主手握在轴上的哪一点。off：另一只手离主手多远（负数是靠柄尾），null 表示另一只手空着，"own" 表示各拿一件
// rest：平时的角度和手的位置（0 朝前，负数朝上）。guard：打架时比准星低多少。reach：手离胸口多远
// move：sweep 横扫、smash 抡砸、thrust 直刺、punch 左右拳、bow 拉弓、saw 顶住。sheath：腰上挂什么
export const HOLD = Object.freeze({
  katana:    { grip: 0, off: -9, rest: 0.52, restHand: [13, 0], guard: 0.34, reach: 16, move: "sweep", from: 1.75, to: 1.25, sheath: "katana" },
  daggers:   { grip: -2, off: "own", rest: 0.72, restHand: [15, 2], guard: 0.3, reach: 17, move: "sweep", from: 1.35, to: 1.05, sheath: "twin" },
  scythe:    { grip: 2, off: -23, rest: -2.5, restHand: [12, 0], guard: 0.5, reach: 14, move: "sweep", from: 2.05, to: 1.35 },
  lance:     { grip: 2, off: -22, rest: -1.28, restHand: [15, -1], guard: 0.06, reach: 15, move: "thrust" },
  chakram:   { grip: 0, off: null, rest: 0.5, restHand: [14, 3], guard: 0.1, reach: 18, move: "sweep", from: 1.6, to: 0.9 },
  gauntlets: { grip: -4, off: "own", rest: 0.25, restHand: [14, 0], guard: 0, reach: 15, move: "punch" },
  anchor:    { grip: -6, off: -20, rest: -2.6, restHand: [11, 1], guard: 0.42, reach: 14, move: "smash", from: 2.5, to: 0.55 },
  bow:       { grip: 29, off: "string", rest: 0.95, restHand: [14, 3], guard: 0, reach: 21, move: "bow" },
  hammer:    { grip: -6, off: -22, rest: -2.62, restHand: [11, 1], guard: 0.4, reach: 14, move: "smash", from: 2.7, to: 0.6 },
  chainsaw:  { grip: -21, off: "top", rest: 0.3, restHand: [5, 4], guard: 0.05, reach: 9, move: "saw" },
});

export const WEAPON_ART = {
  katana(g, t, light) {
    // Forged spine, bevel, luminous cutting edge and a wandering specular reflection.
    ink(g, "M-13 -2H5V2H-13Z", "#242c44", BLACK, 1.8);
    ink(g, "M-12 -2L-10 2M-8 -2L-6 2M-4 -2L-2 2M0 -2L2 2", null, GOLD, 1.2);
    ink(g, "M4 -6L7 -4V5L4 6L3 3V-4Z", GOLD, BLACK, 1.4);
    ink(g, "M7 -2Q38 0 69 -8L62 -2Q36 4 7 2Z", "#456791", BLACK, 1.8);
    ink(g, "M7 0Q41 1 69 -8L62 -2Q36 4 7 2Z", light);
    ink(g, "M9 2Q38 3 62 -2L69 -8", null, ICE, 1.15);
    ink(g, "M7 -2H12L10 2H7Z", GOLD);
    g.save();
    g.translate(41 + 16 * Math.sin(t * 2), -1);
    ink(g, "M-5 0L-1 -1L1 -5V-1L6 -1L1 0L-1 4V0Z", ICE);
    g.restore();
  },
  daggers(g, t, light, { hand = 0 } = {}) {
    ink(g, "M-9 -1.6H4V1.8H-9Z", "#242c44", BLACK, 1.6);
    ink(g, "M-7 -1.6L-6 1.8M-3 -1.6L-2 1.8", null, GOLD, 1.1);
    ink(g, "M2 -6L6 -4V4L2 6L4 0Z", GOLD, BLACK, 1.4);
    ink(g, "M5 -3L30 -4L40 0L30 4L5 3Z", "#383765", BLACK, 1.8);
    ink(g, "M6 0L39 0L30 3.4L6 2.6Z", hand ? "#7ff2ff" : "#c084fc");
    ink(g, "M7 -2.2L30 -3.2L38 -0.4", null, ICE, 1.1);
  },
  scythe(g) {
    ink(g, "M-34 2L48 -3L51 2L-34 5Z", "#61769a", BLACK, 2);
    ink(g, "M-33 3L45 -2M22 -0.6V3.4M26 -0.8V3.2", null, ICE);
    ink(g, "M31 -4L47 -5L58 -17L57 -5Q73 11 36 44Q51 22 45 8L35 5Z", "#3d2342", BLACK, 2);
    ink(g, "M48 2L56 -11L53 -1Q68 14 36 44Q53 21 49 13L55 15Z", "#ff3865");
    ink(g, "M56 -3Q71 12 36 44Q65 11 56 -3Z", "#ffe1f1");
    ink(g, "M38 0L46 -6L52 0L46 6Z", GOLD, BLACK);
    ink(g, "M43 0L46 -3L49 0L46 3Z", "#8c1339");
  },
  lance(g) {
    ink(g, "M-40 -2H64V2H-40Z", "#516482", BLACK, 1.7);
    ink(g, "M-39 -1H58", null, ICE);
    ink(g, "M-31 -3V3M-27 -3V3M31 -3V3M35 -3V3", null, "#38f2ff", 2);
    ink(g, "M51 -6L63 -4L56 -12L94 0L56 12L63 4L51 6Z", "#5f4a41", BLACK, 1.7);
    ink(g, "M57 0L69 -5L94 0L69 5Z", GOLD);
    ink(g, "M61 0L69 -4L94 0Z", ICE);
    ink(g, "M58 -10L67 -6M58 10L67 6", null, GOLD, 1.5);
  },
  chakram(g, t, light, { spin = 0.6 } = {}) {
    g.save(); g.translate(15.5, 0); g.rotate(spin);
    g.strokeStyle = BLACK; g.lineWidth = 8.4; g.beginPath(); g.arc(0, 0, 15.5, 0, TAU); g.stroke();
    g.strokeStyle = "#1c4a46"; g.lineWidth = 5.4; g.beginPath(); g.arc(0, 0, 15.5, 0, TAU); g.stroke();
    g.strokeStyle = "#7dffb4"; g.lineWidth = 3.2; g.beginPath(); g.arc(0, 0, 15.5, 0, TAU); g.stroke();
    g.strokeStyle = ICE; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, 15.5, 0.2, 1.9); g.stroke();
    for (let i = 0; i < 4; i++) {
      g.save(); g.rotate(i * TAU / 4 + 0.4);
      ink(g, "M4 -1.6L16 -3.5L19 0L16 3.5L4 1.6Z", "#7dffb4", BLACK, 1.5);
      ink(g, "M14 -1.2L18 0L14 1.2Z", GOLD);
      g.restore();
    }
    ink(g, "M-5 0L0 -5L5 0L0 5Z", "#0d1b2a", BLACK, 1.6);
    ink(g, "M-2 0L0 -2L2 0L0 2Z", ICE);
    g.restore();
  },
  anchor(g, t) {
    // 霜鲸锚（统一平涂粗墨描边）：冰钢链柄 + 棱面寒鲸锚头
    g.save();
    ink(g, "M-32 3.6L34 -4V1L-32 7.4Z", "#384e6c", BLACK, 1.8);
    ink(g, "M-30 5.4L32 -2", null, "#7dd3fc", 1.3);
    for (let i = 0; i < 4; i++) {
      const x = -9 + i * 9, y = 2.4 - i * 1.2 + Math.sin(t * 4 + i) * 0.9;
      g.fillStyle = "#1e3a5f"; g.strokeStyle = BLACK; g.lineWidth = 1.8;
      g.beginPath(); g.ellipse(x, y, 4.4, 2.7, -0.1, 0, TAU); g.fill(); g.stroke();
      g.strokeStyle = ICE; g.lineWidth = 1.1; g.beginPath(); g.arc(x, y, 2.0, -2.5, -0.5); g.stroke();
    }
    g.translate(38, -3); g.rotate(0.16 + Math.sin(t * 2.4) * 0.03);
    ink(g, "M0 -17L7 -4L19 -9L13 6L0 18L-13 6L-19 -9L-7 -4Z", "#2b527a", BLACK, 2.0);
    ink(g, "M0 -15L6 -4L16 -7L11 5L0 15Z", "#7dd3fc");
    ink(g, "M0 -15L3 -5L0 14L-3 -5Z", ICE);
    ink(g, "M-4 0L0 -4L4 0L0 4Z", GOLD, BLACK, 1.3);
    g.restore();
  },
  bow(g, t, light, { draw = 0 } = {}) {
    // 冰弦弓（统一平涂粗墨描边）：折面寒晶弓臂 + 高亮激光弓弦与破冰长矢
    g.save();
    ink(g, "M22 -24L31 -14L33 0L31 14L22 24L17 21L26 11L27 0L26 -11L17 -21Z", "#2b557e", BLACK, 2.0);
    ink(g, "M23 -22L30 -13L31 0L30 13L23 22L27 11L28 0L27 -11Z", "#7dd3fc");
    const nock = 20 - draw * 24;
    g.strokeStyle = ICE; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(20, -22); g.lineTo(nock, 0); g.lineTo(20, 22); g.stroke();
    if (draw > 0.05) {
      g.save(); g.translate(nock + 3, 0);
      ink(g, "M-7 -1.5H31V1.5H-7Z", "#476a8c", BLACK, 1.6);
      ink(g, "M28 -6L42 0L28 6L31 0Z", "#7dd3fc", BLACK, 1.7);
      ink(g, "M31 -3L41 0L31 3Z", ICE);
      g.restore();
    }
    ink(g, "M18 -24L22 -20L18 -16L14 -20Z", GOLD, BLACK, 1.2);
    g.restore();
  },
  gauntlets(g, t) {
    // 熔拳（统一平涂粗墨描边）：重装机械拳甲 + 炽金指节能量槽
    ink(g, "M-9 -8L10 -9.5L15 -5.5V5.5L10 9.5L-9 8L-11 0Z", "#4d271c", BLACK, 2.0);
    ink(g, "M-7 -6.8L9 -8L13 -4.6V0H-8Z", "#b85c2e");
    ink(g, "M9 -7.6L14 -4.4V4.4L9 7.6Z", GOLD, BLACK, 1.4);
    ink(g, "M11 -4.8H13.4V4.8H11Z", ICE);
    for (let i = 0; i < 3; i++) {
      const px = -5 + i * 4.4;
      ink(g, `M${px} -2.2H${px + 2.6}V2.2H${px}Z`, Math.sin(t * 9 + i) > 0 ? "#ffd166" : "#ff6b35", BLACK, 1.0);
    }
  },
  hammer(g, t) {
    // 熔锻战锤（统一平涂粗墨描边）：黑钢长柄 + 炽金束环 + 多面熔岩重锤头
    g.save();
    ink(g, "M-36 -2.5H34V2.5H-36Z", "#384660", BLACK, 1.9);
    ink(g, "M-34 -1H32", null, "#94a3b8", 1.1);
    ink(g, "M-36 -3.5H-32V3.5H-36ZM-3 -3.5H1V3.5H-3ZM20 -3.5H24V3.5H20Z", GOLD, BLACK, 1.2);
    g.translate(34, 0);
    ink(g, "M-11 -17L9 -19L15 -11V11L9 19L-11 17L-14 9V-9Z", "#3b2726", BLACK, 2.2);
    ink(g, "M-10 -16L8 -18L13 -10V-4H-12Z", "#8a4b2d");
    ink(g, "M-8 -11H10V-6.5H-8ZM-8 6.5H10V11H-8Z", "#ff6b35", BLACK, 1.2);
    ink(g, "M-5 -9.5H7M-5 8.5H7", null, "#ffd166", 1.2);
    ink(g, "M-3 0L1 -5L6 0L1 5Z", Math.sin(t * 7.5) > 0 ? "#fff4c2" : GOLD, BLACK, 1.3);
    g.restore();
  },
  chainsaw(g, t) {
    // 咆哮链锯（统一平涂粗墨描边）：绯红重工机身 + 黄黑警戒条 + 高速循环锯齿导板
    g.save();
    ink(g, "M9 -6.5H42L47 0L42 6.5H9Z", "#334155", BLACK, 2.0);
    ink(g, "M11 -5H41L45 0H11Z", "#64748b");
    const phase = (t * 8) % 1;
    for (let i = 0; i < 6; i++) {
      const x = 12 + (((i / 6) + phase) % 1) * 28;
      ink(g, `M${x.toFixed(1)} -6.5L${(x + 2.8).toFixed(1)} -10.5L${(x + 5.2).toFixed(1)} -6.5Z`, "#fff4d6", BLACK, 1.2);
      ink(g, `M${x.toFixed(1)} 6.5L${(x + 2.8).toFixed(1)} 10.5L${(x + 5.2).toFixed(1)} 6.5Z`, "#fff4d6", BLACK, 1.2);
    }
    ink(g, "M14 -1.4H39V1.4H14Z", "#ff3b5c");
    ink(g, "M-24 -5L-12 -7V-3L-20 -1.6V3L-12 4.4V8L-24 6Z", "#1e293b", BLACK, 1.8);
    ink(g, "M-9 -7V-13.5L8 -12.5V-7", null, BLACK, 4.6);
    ink(g, "M-9 -7V-13.5L8 -12.5V-7", null, "#475569", 2.2);
    ink(g, "M-13 -8H11L14 -4V5L10 8H-13Z", "#9f1239", BLACK, 2.0);
    ink(g, "M-12 -7H10L13 -3.6V-1H-12Z", "#e11d48");
    ink(g, "M-7 -7L-3 7M1 -7L5 7", null, GOLD, 2);
    g.restore();
  },
};
