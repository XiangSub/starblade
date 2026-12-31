// 裂渊城的八位住民。和主角同一套骨架、同一支笔：站着，粗黑线，平涂色块，一道受光面。
// 坐标和 ronin.js 一致：肩在 -15，腰在 3，脚底在 25，头的中心在 (3, -23)。改主角比例时两边要一起改。
import { ink } from "../combat-art.js";
import { TAU } from "./art-style.js";

export const BLACK = "#050817", WHITE = "#f7f3e8", GOLD = "#ffcc75", STEEL = "#8ea2bf", STEEL_LIGHT = "#dce8f7";
export const SCALE = 1.02; // 与主角（H=72，scale=1.08）保持一致（高 68–72），略收敛不抢主角焦点
export const SKIN = { light: ["#f3cda6", "#c98f66"], tan: ["#dba274", "#a4683f"], pale: ["#f0d9c0", "#bf9a7c"] };

export const circle = (g, x, y, r, fill, line = 0, stroke = BLACK) => {
  g.beginPath(); g.arc(x, y, r, 0, TAU);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (line) { g.lineWidth = line; g.strokeStyle = stroke; g.stroke(); }
};
export const at = (g, x, y, turn, draw) => { g.save(); g.translate(x, y); g.rotate(turn); draw(); g.restore(); };

// ---------- 共用的身体 ----------
export function legs(g, pants, boots, light) {
  for (const side of [-1, 1]) {
    g.save(); g.scale(side, 1);
    ink(g, "M-2 3L8 2L12 12L11 18L17 22V25H4L3 17L-2 10Z", pants, BLACK, 2);
    ink(g, "M3 16L11 15L12 19L17 22V25H4Z", boots, BLACK, 1.4);
    ink(g, "M5 18H11M7 23H16", null, light, 1.2);
    g.restore();
  }
}

// 短外套：工匠和摊主
export function jacket(g, coat, dark, light) {
  ink(g, "M-15 -13L-4 -17H8L15 -11L13 2L14 10L-13 11L-14 0Z", coat, BLACK, 2.2);
  ink(g, "M-15 -13L-4 -17L-8 -4L-6 11L-13 11L-14 0Z", dark);
  ink(g, "M8 -17L15 -11L13 0L9 -6Z", light);
}

// 长袍：下摆盖到脚面
export function robe(g, coat, dark, light, trim) {
  ink(g, "M-13 -14L-3 -18H8L14 -12L13 2L20 23L-19 24L-13 3Z", coat, BLACK, 2.2);
  ink(g, "M-13 -14L-3 -18L-8 0L-6 24H-19L-13 3Z", dark);
  ink(g, "M8 -18L14 -12L13 2L16 11L10 -2Z", light);
  ink(g, "M18.4 18L20 23L-19 24L-17.4 18.6Z", trim, BLACK, 1.3);
  ink(g, "M2 -17L6 -3L3 18", null, BLACK, 1.5);
  ink(g, "M-13 0L13 -1L13.4 4L-13.2 5Z", trim, BLACK, 1.3);
}

// 靠画面左边的手垂在身侧，右边的手抬起来拿东西
export function restingArm(g, sleeve, hand) {
  ink(g, "M-12 -14L-20 -7L-22 3L-17 7L-12 2L-9 -8Z", sleeve, BLACK, 2);
  ink(g, "M-21 3L-16 6L-17 11L-22 10L-24 6Z", hand, BLACK, 1.5);
}
export function raisedArm(g, sleeve, hand) {
  ink(g, "M9 -10L16 -7L24 -4L21 4L13 3L7 -1Z", sleeve, BLACK, 2);
  circle(g, 24, 0, 4.1, hand, 1.6);
}

// 脸朝右前方。look 决定眼睛：看着你、笑眯眯、或者不画（戴眼镜、蒙眼布的人）
export function face(g, [skin, shade], brow, look = "open", mouth = "smile") {
  ink(g, "M-9 -9L6 -10L11 -4L10.6 3L7.4 8.6L2.4 13L-5 9.4L-10 2Z", skin, BLACK, 2);
  ink(g, "M-9 -9L-3.4 -9.4L-4.6 0L-1.4 7L2.4 13L-5 9.4L-10 2Z", shade);
  ink(g, "M-10 -2L-14 -4L-14 3L-10 5Z", shade, BLACK, 1.4);
  if (look === "open") { // 上眼皮一道硬边，眼珠贴着它，和大立绘一样
    ink(g, "M-0.8 -2.6L5 -3L4.4 0.2L0.4 0.6ZM7 -3L11 -3.2L10.4 0L7.4 0.2Z", WHITE);
    ink(g, "M1.8 -2.8L4.6 -3L4.2 0.2L2.2 0.4ZM8.6 -3.2L10.8 -3.2L10.3 0L8.8 0.1Z", BLACK);
    ink(g, "M-2.6 -2.4L0 -4.6L5 -4.3L5.8 -2.6L1.6 -3.1ZM6.4 -2.9L8.2 -4.6L11.2 -4.4L11.2 -2.8L8.6 -3.3Z", BLACK);
  }
  if (look === "smile") ink(g, "M-1.6 -0.4L1.6 -2.8L4.8 -0.6M7 -0.6L8.9 -2.8L10.8 -0.8", null, BLACK, 1.6);
  if (look !== "none") ink(g, "M-2.8 -6L1 -7.8L5.6 -6.7L5.2 -5.6L1 -6.3ZM7 -6.6L10.4 -7.6L11.4 -6.4L7.4 -5.5Z", brow);
  ink(g, "M7 -1L8.8 4L6.2 4.9", null, shade, 1.3);
  if (mouth === "smile") ink(g, "M1.4 8L4.6 9L8 6.8", null, "#5a241c", 1.5);
  if (mouth === "grin") ink(g, "M0.6 6.8L8.8 6L7 9.8L3.4 10.4Z", WHITE, BLACK, 1.2);
}

// ---------- 八个人 ----------
const PEOPLE = {
  // 阿洛：护目镜推在额头上，背着大扳手，手里转着一枚齿轮
  luo: {
    behind(g) {
      at(g, -13, -4, -2.15, () => {
        ink(g, "M-14 -2.6H22V2.6H-14Z", STEEL, BLACK, 2); ink(g, "M-13 -1.4H22", null, STEEL_LIGHT, 1.2);
        ink(g, "M20 -5L25 -9L34 -8L29 -3V3L34 8L25 9L20 5Z", STEEL, BLACK, 2); ink(g, "M25 -9L34 -8L29 -3L25 -5Z", STEEL_LIGHT);
      });
    },
    body(g, f) {
      legs(g, "#2b3450", "#5a3a24", f.hat);
      jacket(g, f.coat, "#8a4a1c", "#f0a052");
      ink(g, "M-13 5L13 4L13.6 9L-13 10Z", "#3a2718", BLACK, 1.4); ink(g, "M-8 6L-3 6V13L-8 13ZM5 5.4L10 5.2V12L5 12Z", "#6b4427", BLACK, 1.3); ink(g, "M0 5.4H3.4V9.2H0Z", GOLD);
      ink(g, "M-11 -17L8 -18L12 -13L2 -9L-9 -12Z", f.hat, BLACK, 1.6);
      restingArm(g, f.coat, "#4a5470");
    },
    head(g) {
      ink(g, "M-12 6L-16 -5L-13 -14L-15 -19L-7 -17L-3 -22L2 -18L9 -21L9 -16L15 -13L11 -8L-8 -6Z", "#4a2c1a", BLACK, 2);
      face(g, SKIN.light, "#3a2114");
      ink(g, "M-12 -8L-4 -13L0 -9L4 -13L7 -9L12 -11L12 -15L0 -18L-12 -14Z", "#4a2c1a");
      ink(g, "M-13 -13L12 -15L12.4 -11.4L-12.6 -9.4Z", "#1d2740", BLACK, 1.2);
      ink(g, "M-2 -17L5 -17.6L6 -10.6L-1 -10ZM7.4 -17.6L13 -17.4L12.6 -11L8 -10.8Z", "#38d8f0", BLACK, 1.7); ink(g, "M-1 -16L3 -16.4L0 -12ZM8.6 -16.4L11 -16.4L9 -13Z", "#dcfbff");
    },
    front(g, f, t) {
      raisedArm(g, f.coat, "#4a5470");
      at(g, 26, -9, t * 1.2, () => { g.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 4 < 2 ? 7.4 : 5.4, a = i / 16 * TAU; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = GOLD; g.fill(); g.lineWidth = 1.8; g.strokeStyle = BLACK; g.stroke(); circle(g, 0, 0, 2.4, "#6b4427", 1.3); });
    },
  },

  // 老陈：圆墨镜、八字胡、宽檐帽，背着一整包货，拨着算盘
  shopkeeper: {
    wide: 1.07,
    behind(g) {
      ink(g, "M-12 -22L-30 -18L-33 9L-14 15Z", "#7a4a2a", BLACK, 2.2); ink(g, "M-12 -22L-30 -18L-31 -9L-12 -12Z", "#a86c3e"); ink(g, "M-22 -20L-24 12", null, BLACK, 1.5);
      ink(g, "M-31 -19L-26 -29L-15 -30L-12 -22Z", "#35a7b8", BLACK, 1.8); ink(g, "M-27 -27L-16 -28", null, "#c8fbff", 1.4); ink(g, "M-13 -23L-10 -33L-5 -32L-7 -21Z", "#e9583f", BLACK, 1.6);
    },
    body(g, f) {
      robe(g, f.coat, "#561c38", "#cf5a86", f.hat);
      ink(g, "M-3 -18L2 -10L8 -18", null, f.hat, 2.4); circle(g, 1, 9, 3.4, GOLD, 1.4); ink(g, "M-0.4 7.6H2.4V10.4H-0.4Z", "#8a5a1c");
      restingArm(g, f.coat, SKIN.light[0]);
    },
    head(g, f) {
      face(g, SKIN.light, "#3a2a2a", "none", "");
      circle(g, 1.4, -1.6, 4.3, "#1a1230", 1.8, GOLD); circle(g, 9.4, -1.8, 3.8, "#1a1230", 1.8, GOLD); ink(g, "M-0.6 -3.4L1.6 -4M7.8 -3.4L9.4 -4", null, WHITE, 1.3); ink(g, "M-3 -2L-11 -3", null, GOLD, 1.3);
      ink(g, "M5 5L-3 6L-6 10L2 9L6 7L10 9L14 8L11 5Z", "#2d1f20", BLACK, 1.1);
      ink(g, "M-10 -9L-7 -20L7 -21L11 -10Z", f.hat, BLACK, 2); ink(g, "M-10 -9L-7 -20L-3 -20.4L-5 -9Z", "#c47a24"); ink(g, "M-10 -11.4L11 -12.4L11 -9L-10 -8Z", f.coat);
      ink(g, "M-21 -7L-9 -10.6L11 -11.6L21 -8.6L11 -6L-9 -5Z", f.hat, BLACK, 2); ink(g, "M-20 -7.4L-9 -10L11 -11L20 -8.8", null, "#ffe9b4", 1.3);
    },
    front(g, f, t) {
      raisedArm(g, f.coat, SKIN.light[0]);
      ink(g, "M17 -9H37V6H17Z", "#4a2a18", BLACK, 2); ink(g, "M19.4 -6.8H34.6V3.8H19.4Z", "#1d1220");
      for (let row = 0; row < 3; row++) { const y = -4.6 + row * 3.2, slide = Math.sin(t * 2.4 + row * 2) > 0 ? 4 : 0; ink(g, "M19.4 0H34.6", null); g.fillStyle = "#c9a26a"; g.fillRect(19.6, y - 0.3, 15, 0.7); for (let i = 0; i < 3; i++) circle(g, 21.6 + i * 2.7 + slide, y, 1.35, GOLD); }
    },
  },

  // 阿岚：双髻、金簪、长裙，端着冒热气的茶盘
  teahouse: {
    wide: 0.92,
    body(g, f) {
      robe(g, f.coat, "#174540", "#4ea093", f.hat);
      ink(g, "M6 6L9.4 18.2H13.8Z", "#e8fff6"); ink(g, "M-8 -17L2 -9L9 -18", null, f.hat, 2.2); ink(g, "M-13 0L13 -1L13.4 4L-13.2 5Z", "#e56a86", BLACK, 1.3); ink(g, "M-4 5L-8 15L-4 14L-2 5Z", "#e56a86", BLACK, 1.2);
      restingArm(g, f.coat, SKIN.pale[0]);
    },
    head(g, f) {
      circle(g, -11, -14, 6, "#221a2c", 2); circle(g, 9, -16, 5.4, "#221a2c", 2); ink(g, "M-14 -16Q-11 -19 -8 -17M6 -18Q9 -21 12 -18", null, "#5c4a78", 1.5);
      ink(g, "M-13 9L-14 -4L-9 -13L2 -16L11 -11L13 -2L10 8L8 -2L-8 -2L-9 10Z", "#221a2c", BLACK, 1.8);
      face(g, SKIN.pale, "#2a1d2c", "smile");
      ink(g, "M-11 1L-10 -9L-1 -12L9 -11L12 -5L6 -8L1 -4L-1 -8L-6 -3L-8 4Z", "#221a2c"); ink(g, "M-7 -9L1 -11L8 -9.6", null, "#5c4a78", 1.5);
      ink(g, "M-19 -17L-6 -11", null, GOLD, 2); circle(g, -19.4, -17.4, 2.3, f.hat, 1.2); ink(g, "M-18 -15L-19 -9", null, f.hat, 1.4); circle(g, 1.4, 4.6, 1.5, "#ef9a94"); circle(g, 9.6, 4.2, 1.2, "#ef9a94");
    },
    front(g, f, t) {
      raisedArm(g, f.coat, SKIN.pale[0]);
      ink(g, "M13 -4L39 -5L36 0L16 1Z", "#7a4a2a", BLACK, 1.8); ink(g, "M14 -3.4L38 -4.4", null, "#c98a54", 1.2);
      ink(g, "M20 -5L19 -12L23 -16H30L33 -12L32 -5Z", "#f2fff9", BLACK, 1.8); ink(g, "M20 -5L19 -12L23 -16L24 -5Z", "#a8dccb"); ink(g, "M32 -9L38 -14L36 -7L32 -6Z", "#f2fff9", BLACK, 1.5); circle(g, 26.4, -17.4, 1.9, GOLD, 1.2); ink(g, "M20 -10H32", null, f.hat, 1.5);
      for (let i = 0; i < 2; i++) { const k = (t * 0.55 + i / 2) % 1; g.globalAlpha = Math.sin(k * Math.PI) * 0.8; at(g, 24 + i * 5, -20 - k * 12, 0, () => ink(g, "M0 0Q-4 -4 0 -7T0 -13", null, WHITE, 1.8)); }
      g.globalAlpha = 1;
    },
  },

  // 大虎：头巾、围裙、粗胳膊，举着一根比脸还大的烤串
  skewer: {
    wide: 1.08,
    body(g, f) {
      legs(g, "#33262c", "#2a1a16", f.hat);
      jacket(g, f.coat, "#4a1812", "#b84e36");
      ink(g, "M-9 -15L-5 -16L-3 -9L7 -9L8 -17L11 -15L11 13L-8 14Z", WHITE, BLACK, 1.8); ink(g, "M-9 -15L-5 -16L-3 -9L-4 14L-8 14Z", "#c9bfae");
      ink(g, "M2 8Q-3 4 1 -1Q1 2 3 2Q3 -3 6 -5Q5 -1 8 2Q9 6 5 8Z", f.hat, BLACK, 1.2); ink(g, "M3.4 7Q1.6 5 3.6 2.6Q6 5 4.8 7Z", "#ffe08a");
      restingArm(g, SKIN.tan[0], SKIN.tan[0]); ink(g, "M-23 1L-13 -1L-12.6 3.4L-22 5.6Z", f.hat, BLACK, 1.4);
    },
    head(g, f) {
      ink(g, "M-13 0L-15 -10L-9 -17L-6 -21L-1 -18L4 -22L7 -17L13 -15L12 -8L-9 -5Z", "#1f1416", BLACK, 2);
      face(g, SKIN.tan, "#1f1416", "open", "grin");
      ink(g, "M-10 5L-6 6L0 12L6 10.6L10 4L11 5L7 11L0 13.4L-7 9.6Z", "#5a3222");
      ink(g, "M-13 -12L12 -14L12.4 -8L-13 -6Z", f.hat, BLACK, 1.8); ink(g, "M-12 -11L12 -13", null, "#ffd59a", 1.4); ink(g, "M-13 -10L-24 -14L-20 -8L-25 -3L-13 -6Z", f.hat, BLACK, 1.7);
      ink(g, "M2 -13L0 -9L4 -8L8 -9L7 -13.4L5 -11Z", "#ffe08a");
    },
    front(g, f, t) {
      ink(g, "M9 -10L17 -8L25 -4L21 4L13 4L7 -1Z", SKIN.tan[0], BLACK, 2); ink(g, "M11 -8L17 -6L22 -3.4", null, "#f0c196", 1.5);
      at(g, 25, -4, 0.12, () => {
        ink(g, "M-1.2 -27L0 -31L1.2 -27V13H-1.2Z", "#e8d2a4", BLACK, 1.5);
        [["#c2572c", -24], ["#ffb347", -16.4], ["#a8431f", -8.8]].forEach(([color, y]) => at(g, 0, y, 0, () => { ink(g, "M-6 -3L-4 -5H4L6 -3V3L4 5H-4L-6 3Z", color, BLACK, 1.8); ink(g, "M-4 -2.6H3", null, "#ffe3b0", 1.4); }));
      });
      circle(g, 25, 0, 4.3, SKIN.tan[0], 1.6);
      for (let i = 0; i < 3; i++) { const k = (t * 0.9 + i / 3) % 1; g.globalAlpha = 1 - k; at(g, 24 + Math.sin(i * 4 + t) * 7, -30 - k * 16, 0, () => ink(g, "M0 -2L1.6 0L0 2L-1.6 0Z", "#ffb347")); }
      g.globalAlpha = 1;
    },
  },

  // 盲眼周：高冠、蒙眼布、长白须，掌上浮着星盘
  fortune: {
    behind(g) { ink(g, "M-9 -27L-25 -20L-20 -18L-27 -11L-10 -22Z", "#5a3f96", BLACK, 1.8); },
    body(g, f) {
      robe(g, f.coat, "#1d1442", "#6a52a6", f.hat);
      ink(g, "M-9 9L-7 12L-9 15L-11 12ZM10 11L12 14L10 17L8 14ZM3 -3", GOLD); ink(g, "M-6 -17L2 -8L9 -17", null, GOLD, 1.8);
      ink(g, "M-12 -14L-22 -6L-27 11L-15 9L-9 -7Z", f.coat, BLACK, 2); ink(g, "M-27 11L-15 9L-15.6 5.4L-25.8 7.2Z", f.hat, BLACK, 1.2);
    },
    head(g, f) {
      ink(g, "M-13 7L-14 -5L-10 -11L10 -12L12 -4L8 -7L-8 -5L-10 8Z", "#dfe5f2", BLACK, 1.8);
      face(g, SKIN.pale, "#dfe5f2", "none", "");
      ink(g, "M-12 -5L11 -6.4L11.4 1L-11.6 2.4Z", "#5a3f96", BLACK, 1.7); ink(g, "M-11 -4L11 -5.4", null, "#a58be0", 1.3); ink(g, "M3 -4.6L5 -2.4L3 0L1 -2.4Z", GOLD);
      ink(g, "M-5 6L2 5L10 5L10 11L6 20L4 30L0 21L-4 14Z", "#eef1f8", BLACK, 1.8); ink(g, "M-5 6L0 7L-1 18L-4 14Z", "#a9b3c9"); ink(g, "M4 9L4 24M7 9L6 17", null, "#a9b3c9", 1.1);
      ink(g, "M-9 -10L-7 -20L7 -21L10 -11Z", f.coat, BLACK, 2); ink(g, "M-9 -10L-7 -20L-3 -20.4L-4 -10Z", "#1d1442"); ink(g, "M-10 -13L10 -14L10.4 -10L-10 -9Z", f.hat, BLACK, 1.4); ink(g, "M2 -19.6L4 -17L2 -14.4L0 -17Z", GOLD, BLACK, 0.9);
    },
    front(g, f, t) {
      ink(g, "M9 -9L17 -8L29 3L17 9L9 0Z", f.coat, BLACK, 2); ink(g, "M29 3L17 9L15.6 5.6L26.6 0Z", f.hat, BLACK, 1.2); circle(g, 26, -1.4, 3.6, SKIN.pale[0], 1.5);
      const y = -16 + Math.sin(t * 2) * 1.6;
      circle(g, 28, y, 9.4, "rgba(29,20,66,0.85)", 2.2); circle(g, 28, y, 7.6, null, 1.5, f.hat);
      at(g, 28, y, t * 0.7, () => { ink(g, "M0 -6L1.6 -1.6L6 0L1.6 1.6L0 6L-1.6 1.6L-6 0L-1.6 -1.6Z", GOLD, BLACK, 0.9); for (let i = 0; i < 4; i++) circle(g, Math.cos(i * TAU / 4 + 0.78) * 7.6, Math.sin(i * TAU / 4 + 0.78) * 7.6, 1.5, WHITE); });
    },
  },

  // 老铁：赛博雨夜修刀师——深灰防雨重装风衣、阻燃感应围裙、琥珀焊光目镜、机械义臂与高频热刃太刀
  bladesmith: {
    wide: 1.06,
    behind(g) {
      // 背负工业脉冲电弧锻锤（取代中世纪木柄战锤）
      at(g, -11, -5, -2.25, () => {
        ink(g, "M-15 -2.2H22V2.2H-15Z", "#384660", BLACK, 2); ink(g, "M-12 -1H21", null, "#8ea8cc", 1.1);
        ink(g, "M16 -9H31L34 -5V5L31 9H16Z", "#1e273a", BLACK, 2.1); ink(g, "M17 -8H30L32 -5H17Z", "#526584");
        ink(g, "M20 -4H29V-1.5H20ZM20 1.5H29V4H20Z", "#ff8a3d");
        ink(g, "M22 -2.8H27", null, "#ffe6a8", 1.2);
      });
    },
    body(g, f) {
      legs(g, "#1d2436", "#141a29", "#ff9a3c");
      jacket(g, "#2a334a", "#171d2e", "#526588");
      // 深炭阻燃感应围裙 + 琥珀高频导热条
      ink(g, "M-10 -14L-5 -16L-2 -8L7 -8L9 -16L12 -13L12 15L4 18L-8 15Z", "#1f2536", BLACK, 1.9);
      ink(g, "M-10 -14L-5 -16L-2 -8L-4 16L-8 15Z", "#111622");
      ink(g, "M-7 -4H9M-6 2H9", null, "#ff8a3d", 1.5);
      ink(g, "M-1 6H8V12H-1Z", "#2f3c56", BLACK, 1.3);
      ink(g, "M1 8.5H6", null, "#38f2ff", 1.4);
      // 机械左肩装甲与防烫护臂
      restingArm(g, "#2a334a", "#526588");
      ink(g, "M-20 -8L-16 -17L-6 -18L-4 -11L-10 -6Z", "#3a4966", BLACK, 2);
      ink(g, "M-17 -14L-8 -16", null, "#ffb347", 1.5);
    },
    head(g, f) {
      // 利落银灰短发 + 赛博防雨立领 + 琥珀光焊接护目镜（告别中世纪矮人金箍大胡子！）
      ink(g, "M-12 2L-14 -7L-10 -16L-1 -19L8 -16L12 -9L11 -3L-9 -4Z", "#707e96", BLACK, 1.9);
      face(g, SKIN.tan, "#b8c4d8", "none", "");
      ink(g, "M-11 -9L-8 -16L1 -18L9 -14L11 -8L3 -11L-5 -10Z", "#94a3b8");
      // 下颌利落络腮胡茬（硬朗老练工匠气质）
      ink(g, "M-7 5L-1 11L7 10L11 4L10 8L6 13L-2 13L-8 8Z", "#475569", BLACK, 1.2);
      // 发光琥珀赛博焊接目镜与侧耳通讯器
      ink(g, "M-12 -6L12 -7L12 -1L-12 0Z", "#141a2b", BLACK, 1.6);
      ink(g, "M-3 -5L11 -6L10 -2L-2 -1.5Z", "#ff9f43", BLACK, 1.3);
      ink(g, "M0 -4L9 -4.8", null, "#fff2cc", 1.3);
      circle(g, -9, -3, 2.3, "#38f2ff", 1.2);
    },
    front(g, f, t) {
      // 重装机械义臂托举高频等离子淬火太刀
      ink(g, "M10 -9L18 -8L25 -3L21 5L13 4L8 0Z", "#3b4a68", BLACK, 2);
      ink(g, "M14 -6L22 -3", null, "#ff9f43", 1.5);
      at(g, 26, -1, -1.18 + Math.sin(t * 1.6) * 0.04, () => {
        ink(g, "M-7 -2H4V2H-7Z", "#1e273a", BLACK, 1.5);
        ink(g, "M4 -4.5L6.8 -4.5V4.5H4Z", GOLD, BLACK, 1.2);
        ink(g, "M6.8 -2.2L29 -3.2L34 0L28 2.4L6.8 2Z", "#38506e", BLACK, 1.8);
        ink(g, "M7 0.4L29 0.8L34 0", null, "#38f2ff", 1.6);
        ink(g, "M10 -0.6L26 -1.2", null, "#dcf9ff", 1.1);
      });
      circle(g, 25, 0, 4.1, "#526588", 1.6);
    },
  },

  // 苏禾：安全帽带头灯、马尾、反光条，拿着记录板盯着压力表
  engineer: {
    wide: 0.98,
    behind(g, f, t) { at(g, -8, -26, Math.sin(t * 1.7) * 0.07, () => ink(g, "M2 -3L-11 2L-17 14L-12 23L-10 13L-3 6Z", "#5a2c1c", BLACK, 1.9)); },
    body(g, f) {
      legs(g, "#2b3450", "#1d2233", "#d8ff5c");
      jacket(g, f.coat, "#66200f", "#e06a44");
      ink(g, "M-14 -3L13 -4L13 1L-14 2Z", "#d8ff5c", BLACK, 1.3); ink(g, "M-9 -15.4L-5 -16.6L-4 -3.4L-8 -3.2ZM8 -17L11.4 -14.6L11 -4L7.4 -3.9Z", "#d8ff5c", BLACK, 1.1);
      ink(g, "M-13 6L14 5L14 10L-13 11Z", "#2b3450", BLACK, 1.3); circle(g, 0, 8, 2, f.hat);
      restingArm(g, f.coat, "#2b3450");
    },
    head(g, f) {
      ink(g, "M-13 6L-13 -6L-8 -10L10 -10L11 -3L-7 -2L-9 7Z", "#5a2c1c", BLACK, 1.7);
      face(g, SKIN.light, "#4a2216");
      ink(g, "M-10 2L-10 -8L-1 -10L-6 -2L-7 5Z", "#5a2c1c");
      ink(g, "M-13 -7L-11 -16L-3 -21L7 -20L13 -12L13 -8Z", f.hat, BLACK, 2.1); ink(g, "M-13 -7L-11 -16L-3 -21L-1 -20.8L-6 -8Z", "#c0621c"); ink(g, "M-2 -20.8L4 -20.4L6 -8.6H1Z", "#ffd59a"); ink(g, "M-15 -8.4L17 -10L18.6 -6.6L-14 -5Z", f.hat, BLACK, 1.8);
      circle(g, 9, -13.4, 4, "#fff8dc", 1.9); circle(g, 8.2, -14.2, 1.5, "#ffffff");
    },
    front(g, f, t) {
      raisedArm(g, f.coat, "#2b3450");
      at(g, 27, -9, 0.16, () => {
        ink(g, "M-8 -12H8V11H-8Z", "#3a4866", BLACK, 2); ink(g, "M-6 -8.6H6V9H-6Z", "#e9f6ff"); ink(g, "M-3 -14H3V-10H-3Z", GOLD, BLACK, 1.2);
        circle(g, 0, -3, 4, "#ffffff", 1.3); at(g, 0, -3, -0.6 + Math.sin(t * 3) * 0.5, () => ink(g, "M0 0L0 -3.4", null, "#e9384f", 1.5)); ink(g, "M-4 3.4H4M-4 6H2", null, "#7a8cab", 1.3);
      });
    },
  },

  // 林伯：冰封水厂守闸老巡官——深蓝防寒风帽雨衣、高反光寒青镶边、冷峻目镜与钢制液氮警示提灯
  watcher: {
    behind(g, f) { ink(g, "M-12 -18L-20 -4L-24 22L-12 19Z", "#11253a", BLACK, 2); ink(g, "M-19 -2L-22 18", null, "#38f2ff", 1.3); },
    body(g, f) {
      robe(g, "#1a3552", "#0f2238", "#3d6e99", "#38f2ff");
      ink(g, "M-13 0L13 -1L13.4 4L-13.2 5Z", "#1f2b3d", BLACK, 1.4); ink(g, "M-3 -0.6H3V4.8H-3Z", "#38f2ff", BLACK, 1.1);
      ink(g, "M-10 8L-8 17M10 8L13 17", null, "#7dd3fc", 1.3);
      restingArm(g, "#1a3552", "#4a617a");
    },
    head(g, f) {
      ink(g, "M-16 9L-18 -7L-11 -18L0 -22L11 -17L15 -7L12 6L7 12L-9 12Z", "#0f2238", BLACK, 2);
      face(g, SKIN.pale, "#cbd5e1", "open", "");
      // 干练花白短须 + 单目战术防雾镜片（告别童话老巫师闭眼笑！）
      ink(g, "M-8 5L-2 7L5 6L10 4L10 10L5 14L-1 14L-7 10Z", "#cbd5e1", BLACK, 1.5);
      ink(g, "M5 -5L11.5 -5.4L11.2 0.8L5.2 0.8Z", "#38f2ff", BLACK, 1.4);
      ink(g, "M6.5 -3.6L9.8 -3.8", null, "#e0f7ff", 1.1);
      ink(g, "M-16 9L-18 -7L-11 -18L0 -22L11 -17L15 -7L10 -9L2 -13L-6 -10L-10 0L-9 11Z", "#1a3552", BLACK, 2);
      ink(g, "M-11 -18L0 -22L11 -17L15 -7L9 -12L0 -16Z", "#3d6e99");
      ink(g, "M-9 9L-10 0L-6 -10L2 -13L10 -9", null, "#7dd3fc", 1.5);
    },
    front(g, f, t) {
      // 合金液压测位杆 + 工业防爆低温警示提灯
      ink(g, "M24 -31L27 -31L25.6 25H22.6Z", "#334155", BLACK, 1.7); ink(g, "M25 -29Q33 -35 36 -26", null, BLACK, 3.6); ink(g, "M25 -29Q33 -35 36 -26", null, STEEL, 1.6);
      at(g, 36, -26, Math.sin(t * 1.8) * 0.1, () => {
        g.save(); g.globalCompositeOperation = "screen"; const halo = g.createRadialGradient(0, 10, 2, 0, 10, 17); halo.addColorStop(0, "rgba(56,242,255,0.52)"); halo.addColorStop(1, "rgba(56,242,255,0)"); g.fillStyle = halo; g.fillRect(-17, -7, 34, 34); g.restore();
        ink(g, "M-5 3L0 0L5 3Z", "#1e293b", BLACK, 1.5); ink(g, "M-6 3H6L5 16H-5Z", "#7dd3fc", BLACK, 1.9); ink(g, "M-2 5H2V14H-2Z", "#e0f7ff"); ink(g, "M-6.4 16H6.4L4 19H-4Z", "#1e293b", BLACK, 1.5);
      });
      raisedArm(g, "#1a3552", "#4a617a");
    },
  },
};

const NAMES = { 阿洛: "luo", 老陈: "shopkeeper", 阿岚: "teahouse", 大虎: "skewer", 盲眼周: "fortune", 老铁: "bladesmith", 苏禾: "engineer", 林伯: "watcher" };
const lookOf = (id, name) => PEOPLE[id] || PEOPLE[NAMES[name]] || PEOPLE.luo;

export function paint(g, person, f, t) {
  const phase = (f.x || 0) * 0.013 + (f.y || 0) * 0.007, breath = Math.sin(t * 2.1 + phase);
  g.save(); g.lineJoin = "round"; g.lineCap = "round";
  g.fillStyle = "rgba(3,5,16,0.55)"; g.beginPath(); g.ellipse(0, 24, 25 * (person.wide || 1), 6.5, 0, 0, TAU); g.fill();
  g.save(); g.scale(person.wide || 1, 1);
  g.translate(0, breath * 0.5); person.behind?.(g, f, t);
  g.translate(0, -breath * 0.5); person.body(g, f, t);
  g.restore();
  g.save(); g.translate(3, -22 + breath * 0.9); g.scale(0.90, 0.90); g.rotate(Math.sin(t * 1.1 + phase) * 0.03); person.head(g, f, t); g.restore();
  g.translate(((person.wide || 1) - 1) * 14, breath * 0.7); person.front(g, f, t);
  g.restore();
}

/**
 * 在街上画一位住民。
 * @param {CanvasRenderingContext2D} g
 * @param {{x:number,y:number,name?:string,coat?:string,hat?:string,id?:string}} f
 * @param {number} t 秒
 * @param {string} id
 * @param {number} facing 1 面朝右，-1 面朝左
 */
export function drawFolk(g, f, t = 0, id = f.id || "", facing = 1) {
  g.save();
  g.translate(f.x, f.y);
  g.scale(SCALE * facing, SCALE);
  paint(g, lookOf(id, f.name), f, t);
  g.restore();
}

// 对话框头像：就是街上那个人的上半身，与英雄/首领立绘统一斜条+网点漫改海报底纹
const PORTRAIT = 256, portraits = new Map();
export function folkPortrait(id, f) {
  if (!portraits.has(id)) {
    const canvas = Object.assign(document.createElement("canvas"), { width: PORTRAIT, height: PORTRAIT }), g = canvas.getContext("2d"), unit = PORTRAIT / 62;
    g.fillStyle = "#121831"; g.fillRect(0, 0, PORTRAIT, PORTRAIT);
    at(g, PORTRAIT / 2, PORTRAIT / 2, -0.5, () => { g.fillStyle = f.hat || GOLD; g.globalAlpha = 0.85; g.fillRect(-PORTRAIT, -PORTRAIT * 0.17, PORTRAIT * 2, PORTRAIT * 0.4); g.globalAlpha = 0.35; g.fillRect(-PORTRAIT, PORTRAIT * 0.28, PORTRAIT * 2, PORTRAIT * 0.05); });
    g.fillStyle = "rgba(6,9,20,0.38)";
    for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) { g.beginPath(); g.arc((x + (y % 2) * 0.5) * PORTRAIT / 13, y * PORTRAIT / 13, PORTRAIT * 0.013 * (y / 13), 0, TAU); g.fill(); }
    g.setTransform(unit, 0, 0, unit, PORTRAIT * 0.44, PORTRAIT * 0.82);
    paint(g, lookOf(id, f.name), { ...f, x: 0, y: 0 }, 0.5);
    portraits.set(id, canvas.toDataURL("image/png"));
  }
  return portraits.get(id);
}
