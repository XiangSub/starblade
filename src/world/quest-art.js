// 街头事件和支线里要捡、要砍、要守的东西。和跳台、存档台同一套画法：粗墨线、斜俯视看得到正面和顶面、暗钢底加一点主色。
// 原点在脚下，单位和主角一样（主角高 72）。不动的部分只画一次存起来，灯、电火花、旗子每帧画。
import { ink } from "../combat-art.js";
import { stamp } from "./landmark-art.js";
import { ART_FONT } from "./art-style.js";
import { HIDING_ALPHA } from "./city.js";

const BLACK = "#060b19", SHELL = "#1b273b", STEEL = "#33455f", EDGE = "#7189a8", PALE = "#dfeaf7", ALARM = "#ff4d5a", MINT = "#4ad9aa";
const TAU = Math.PI * 2;

export const shadow = (c, y, r) => { c.fillStyle = "rgba(3,6,18,0.58)"; c.beginPath(); c.ellipse(0, y, r, r * 0.3, 0, 0, TAU); c.fill(); };
export const base = c => { ink(c, "M-22 3L-14 -5H14L22 3V9L14 17H-14L-22 9Z", SHELL, BLACK, 2.6); ink(c, "M-20 3L-13 -4H13L20 3L13 9H-13Z", STEEL); };
const light = (g, x, y, r, color, on) => { ink(g, `M${x - r} ${y}L${x} ${y - r}L${x + r} ${y}L${x} ${y + r}Z`, on ? color : SHELL, BLACK, 1.8); };

// 每样东西：占多大、往上抬多少、怎么画不动的部分、每帧再画什么
const PROPS = {
  cargo: { size: [70, 66], rise: 12, paint(c, color) {
    shadow(c, 26, 30);
    ink(c, "M-24 2H24V26H-24Z", "#4a3527", BLACK, 2.8);
    ink(c, "M-24 2L-17 -13H17L24 2Z", "#6d4f37", BLACK, 2.8);
    ink(c, "M-24 10H24M-24 18H24", null, "#33241b", 1.6);
    ink(c, "M-7 2H7V26H-7Z", color, BLACK, 1.8); ink(c, "M-5 -13H5L7 2H-7Z", color, BLACK, 1.8);
    ink(c, "M-5 -13H5L6 -5H-6Z", "#fff3cf");
    ink(c, "M-24 2H-17V9H-24ZM24 2H17V9H24ZM-24 26H-17V19H-24ZM24 26H17V19H24Z", EDGE, BLACK, 1.4);
    ink(c, "M0 9L2 13L6 14L2 16L0 20L-2 16L-6 14L-2 13Z", BLACK);
  } },
  parcel: { size: [92, 84], rise: 20, paint(c, color) {
    shadow(c, 32, 30);
    ink(c, "M-38 -8Q-34 -36 0 -38Q34 -36 38 -8Q28 -15 19 -8Q10 -15 0 -8Q-10 -15 -19 -8Q-28 -15 -38 -8Z", PALE, BLACK, 2.6);
    ink(c, "M-19 -8Q-14 -30 0 -38Q14 -30 19 -8Q10 -15 0 -8Q-10 -15 -19 -8Z", color, BLACK, 1.8);
    ink(c, "M-34 -9L-12 12M34 -9L12 12M0 -8V10", null, BLACK, 1.8);
    ink(c, "M-18 14H18V34H-18Z", STEEL, BLACK, 2.8); ink(c, "M-18 14L-13 4H13L18 14Z", "#4b607f", BLACK, 2.6);
    ink(c, "M-4 14H4V34H-4ZM-18 21H18V26H-18Z", color, BLACK, 1.3);
  } },
  blackbox: { size: [66, 58], rise: 10, paint(c) {
    shadow(c, 21, 28);
    ink(c, "M-24 2H18V20H-24Z", "#b4531f", BLACK, 2.8); ink(c, "M-24 2L-18 -9H14L18 2Z", "#e07a35", BLACK, 2.6);
    ink(c, "M-20 20L-10 2H-4L-14 20ZM-6 20L4 2H10L0 20Z", PALE);
    ink(c, "M18 0L25 3V17L18 20Z", "#7c3716", BLACK, 2.2);
    ink(c, "M-12 -9V-22", null, BLACK, 5); ink(c, "M-12 -9V-22", null, EDGE, 2.2);
  }, live(g, t, color) { light(g, -12, -34, 4.5, ALARM, Math.sin(t * 7) > -0.2); } },
  blueprint: { size: [72, 54], rise: 6, paint(c) {
    shadow(c, 16, 30);
    ink(c, "M-24 14L-14 -14H28L18 14Z", "#1f5b98", BLACK, 2.8);
    ink(c, "M-15 9L-8 -9H20L13 9Z", null, "#8fc7f2", 1.4);
    ink(c, "M-6 4L-3 -4H3L6 -1L4 4ZM9 5L13 -5M-12 0H-7M7 0H17", null, PALE, 1.5);
    ink(c, "M-31 13Q-34 8 -29 4L-18 -17Q-14 -19 -12 -15L-23 13Q-26 18 -31 13Z", "#e8eef6", BLACK, 2.2);
    ink(c, "M19 14Q17 18 13 15L25 -15Q29 -19 32 -14Z", "#c4d0e0", BLACK, 2.2);
  } },
  cell: { size: [54, 74], rise: 22, paint(c, color) {
    shadow(c, 32, 20);
    ink(c, "M-13 -16H13V26Q0 34 -13 26Z", SHELL, BLACK, 2.8);
    ink(c, "M-7 -9H7V20H-7Z", color, BLACK, 1.8); ink(c, "M-4 -6H-1V17H-4Z", "#ffffff");
    ink(c, "M-16 -20H16V-10H-16ZM-16 18H16V27Q0 34 -16 27Z", STEEL, BLACK, 2.4);
    ink(c, "M-16 -20L-10 -27H10L16 -20Z", EDGE, BLACK, 2.2);
    ink(c, "M-7 -27V-33H7V-27", null, BLACK, 4.6); ink(c, "M-7 -27V-33H7V-27", null, EDGE, 2);
  }, live(g, t, color) { g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.16 + Math.sin(t * 5) * 0.07; g.fillStyle = color; g.beginPath(); g.ellipse(0, -18, 20, 24, 0, 0, TAU); g.fill(); } },
  serum: { size: [56, 76], rise: 22, paint(c, color) {
    shadow(c, 32, 21); ink(c, "M-18 20H18V31H-18Z", SHELL, BLACK, 2.6); ink(c, "M-18 20L-13 13H13L18 20Z", STEEL, BLACK, 2.2);
    ink(c, "M-10 -14H10V13Q0 21 -10 13Z", "#e9f2fb", BLACK, 2.8); ink(c, "M-10 -3Q0 2 10 -3V13Q0 21 -10 13Z", color, BLACK, 1.6); ink(c, "M-6 -10H-3V11H-6Z", "#ffffff");
    ink(c, "M-7 -22H7V-14H-7Z", EDGE, BLACK, 2.2); ink(c, "M-11 -28H11V-22H-11Z", color, BLACK, 2.2);
  }, live(g, t) { for (const [i, x] of [[0, -4], [1, 4], [2, 0]]) { const k = (t * 0.7 + i / 3) % 1; g.globalAlpha = 1 - k; ink(g, `M${x - 1.6} ${-12 - k * 14}h3.2v3.2h-3.2Z`, "#ffffff"); } } },
  medkit: { size: [72, 62], rise: 12, paint(c, color) {
    shadow(c, 24, 29); ink(c, "M-24 -2H24V24H-24Z", "#e8eef6", BLACK, 2.8); ink(c, "M-24 -2L-18 -14H18L24 -2Z", "#ffffff", BLACK, 2.6); ink(c, "M-24 17H24V24H-24Z", "#b9c6d6");
    ink(c, "M-9 -14V-22H9V-14", null, BLACK, 6); ink(c, "M-9 -14V-22H9V-14", null, EDGE, 2.6);
    ink(c, "M-4 1H4V7H10V15H4V21H-4V15H-10V7H-4Z", color, BLACK, 2.2); ink(c, "M-24 -2H-17V6H-24ZM24 -2H17V6H24Z", color, BLACK, 1.6);
  } },
  bomb: { size: [70, 72], rise: 18, paint(c, color) {
    c.save(); c.translate(0, 18); shadow(c, 11, 25); base(c); c.restore();
    ink(c, "M-18 -6A18 18 0 1 1 18 -6A18 18 0 1 1 -18 -6Z", SHELL, BLACK, 2.8); ink(c, "M-13 -14Q-8 -21 2 -20", null, EDGE, 2.8);
    ink(c, "M-18 -10H18V-2H-18Z", color, BLACK, 2); ink(c, "M2 -18L-8 -4H-1L-3 7L8 -8H1Z", "#fff4c0", BLACK, 1.8);
  }, live(g, t, color) { const k = t * 1.1 % 1; g.globalAlpha = (1 - k) * 0.7; g.strokeStyle = color; g.lineWidth = 2.4; g.beginPath(); g.ellipse(0, -24, 20 + k * 16, 20 + k * 16, 0, 0, TAU); g.stroke(); } },
  breaker: { size: [64, 86], rise: 28, paint(c, color) {
    shadow(c, 38, 26);
    ink(c, "M-21 -24H21V36H-21Z", STEEL, BLACK, 2.8); ink(c, "M-21 -24L-15 -34H15L21 -24Z", EDGE, BLACK, 2.4);
    ink(c, "M-15 -17H15V29H-15Z", BLACK, SHELL, 1.6);
    ink(c, "M-10 -17V-2Q-10 6 -3 8T4 20V29M6 -17V-6Q6 2 0 6T-8 18V29", null, "#c8462f", 2.4); ink(c, "M1 -17V2Q1 9 7 13V29", null, "#3a92b8", 2.2);
    ink(c, "M-31 -20L-21 -24V36L-31 30Z", "#24344b", BLACK, 2.4);
    ink(c, "M-26 -10L-23 -6L-26 2Z", color);
  }, live(g, t, color) {
    const k = Math.floor(t * 14); g.lineJoin = "round";
    for (let i = 0; i < 2; i++) { const s = (k * 7 + i * 5) % 11 - 5, x = i ? 9 : -7; ink(g, `M${x} ${-34 + s}L${x + 6} ${-26 + s}L${x - 1} ${-24 + s}L${x + 7} ${-13 + s}`, null, "#8df7ff", 2.2); }
  } },
  jammer: { size: [76, 108], rise: 40, paint(c, color) {
    c.save(); c.translate(0, 32); shadow(c, 11, 28); base(c); c.restore();
    ink(c, "M-7 32L-3 -32H3L7 32Z", STEEL, BLACK, 2.6); ink(c, "M0 30L0 -32H3L7 32Z", SHELL);
    for (const [y, w] of [[-26, 13], [-12, 19], [3, 25]]) { ink(c, `M${-w} ${y}H${w}`, null, BLACK, 7.5); ink(c, `M${-w} ${y}H${w}`, null, EDGE, 3.2); ink(c, `M${-w - 3} ${y - 6}H${-w + 3}V${y + 6}H${-w - 3}ZM${w - 3} ${y - 6}H${w + 3}V${y + 6}H${w - 3}Z`, color, BLACK, 1.8); }
  }, live(g, t, color) {
    light(g, 0, -80, 7, ALARM, Math.sin(t * 6) > -0.35);
    const k = t * 0.9 % 1; g.globalAlpha = (1 - k) * 0.65; g.strokeStyle = color; g.lineWidth = 2.4;
    for (const side of [0, Math.PI]) { g.beginPath(); g.arc(0, -80, 14 + k * 20, side - 0.6, side + 0.6); g.stroke(); }
  } },
  turret: { size: [84, 80], rise: 22, paint(c, color) {
    c.save(); c.translate(0, 16); shadow(c, 11, 28); base(c); c.restore();
    ink(c, "M-8 18L-5 -4H5L8 18Z", STEEL, BLACK, 2.6);
    ink(c, "M-20 -14L-11 -26H10L20 -14V-4L11 6H-12L-20 -4Z", SHELL, BLACK, 2.8); ink(c, "M-18 -14L-10 -24H9L17 -15L8 -10H-9Z", STEEL);
    ink(c, "M16 -14H36V-3H16Z", STEEL, BLACK, 2.6); ink(c, "M34 -16H39V-1H34Z", EDGE, BLACK, 2);
    ink(c, "M-1 -11L6 -3L-1 5L-8 -3Z", color, BLACK, 1.8);
  }, live(g, t) { const on = Math.sin(t * 5) > 0; if (on) { g.globalAlpha = 0.5; ink(g, "M39 -30H64", null, ALARM, 1.8); } light(g, -13, -46, 4, ALARM, on); } },
  billboard: { size: [84, 104], rise: 40, paint(c) {
    shadow(c, 42, 32);
    ink(c, "M-20 12L-24 42H-17L-13 12ZM20 12L24 42H17L13 12Z", STEEL, BLACK, 2.4);
    ink(c, "M-34 -36H34V14H-34Z", SHELL, BLACK, 3); ink(c, "M-34 -36L-29 -44H29L34 -36Z", EDGE, BLACK, 2.4);
    ink(c, "M-29 -31H29V9H-29Z", "#0a1020");
  }, live(g, t, color) {
    const k = Math.floor(t * 9);
    for (let i = 0; i < 4; i++) { const w = 16 + (k * (i + 3) * 7) % 36, x = -26 + (k * (i + 1) * 5) % 14; ink(g, `M${x} ${-66 + i * 9}H${Math.min(27, x + w)}V${-61 + i * 9}H${x}Z`, i % 2 ? ALARM : color); }
    ink(g, "M-9 -41L0 -57L9 -41Z", BLACK, "#ffe1a0", 2); ink(g, "M0 -52V-46M0 -44V-43.4", null, "#ffe1a0", 2.4);
  } },
  mine: { size: [62, 48], rise: 4, paint(c, color) {
    shadow(c, 9, 24);
    ink(c, "M-21 0L-13 -8H13L21 0V6L13 14H-13L-21 6Z", SHELL, BLACK, 2.8); ink(c, "M-19 0L-12 -7H12L19 0L12 7H-12Z", STEEL);
    ink(c, "M-20 -9L-14 -3M20 -9L14 -3M-24 9L-17 5M24 9L17 5", null, BLACK, 5.4); ink(c, "M-20 -9L-14 -3M20 -9L14 -3M-24 9L-17 5M24 9L17 5", null, EDGE, 2.4);
    ink(c, "M-11 1Q-11 -11 0 -12Q11 -11 11 1Q0 7 -11 1Z", color, BLACK, 2.4); ink(c, "M-7 -3Q-6 -9 0 -9.5", null, "#fff3cf", 1.8);
  }, live(g, t) { light(g, 0, -11, 4.6, ALARM, t * 2.4 % 1 < 0.45); } },
  beacon: { size: [66, 92], rise: 32, paint(c, color) {
    c.save(); c.translate(0, 26); shadow(c, 11, 28); base(c); ink(c, "M-13 12H13L9 15H-9Z", color); c.restore();
    ink(c, "M-9 26L-6 -8H6L9 26Z", STEEL, BLACK, 2.6); ink(c, "M1 25V-8H6L9 26Z", SHELL);
    ink(c, "M-14 -8L-9 -15H9L14 -8V-3L9 1H-9L-14 -3Z", SHELL, BLACK, 2.4);
  }, live(g, t, color) {
    const y = -62 + Math.sin(t * 2.6) * 2.5;
    ink(g, `M0 ${y - 15}L9 ${y}L0 ${y + 13}L-9 ${y}Z`, color, BLACK, 2.6); ink(g, `M0 ${y - 11}L0 ${y + 9}L-6 ${y}Z`, "#ffffff");
  } },
  valve: { size: [72, 84], rise: 22, paint(c, color, { on }) {
    c.save(); c.translate(0, 20); shadow(c, 9, 27); ink(c, "M-24 1H24V11H-24Z", SHELL, BLACK, 2.6); ink(c, "M-24 1L-19 -6H19L24 1Z", STEEL, BLACK, 2.2); c.restore();
    ink(c, "M-9 20V-18H9V20Z", STEEL, BLACK, 2.8); ink(c, "M3 20V-18H9V20Z", SHELL);
    ink(c, "M-14 -8H14V12H-14Z", on ? color : "#0a1020", BLACK, 2.4); ink(c, "M-14 -8H14V12H-14Z", null, color, 1.4);
    ink(c, "M0 -18V-28", null, BLACK, 8); ink(c, "M0 -18V-28", null, EDGE, 3.6);
    c.save(); c.translate(0, -28); c.scale(1, 0.5); if (on) c.rotate(Math.PI / 4);
    for (const [w, col] of [[11, BLACK], [5.6, color]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(0, 0, 21, 0, TAU); c.moveTo(-21, 0); c.lineTo(21, 0); c.moveTo(0, -21); c.lineTo(0, 21); c.stroke(); }
    c.restore();
  }, live(g, t, color, { on, label }) {
    if (!label) return;
    g.font = `900 15px ${ART_FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = on ? BLACK : color; g.fillText(label, 0, -19.5);
  } },
  starTile: { size: [88, 56], rise: 0, paint(c, color, { on }) {
    ink(c, "M-38 0L-26 -17H26L38 0V5L26 22H-26L-38 5Z", SHELL, BLACK, 2.8); ink(c, "M-36 0L-25 -15H25L36 0L25 16H-25Z", STEEL);
    ink(c, "M-30 0L-21 -12H21L30 0L21 12H-21Z", on ? "#123a34" : BLACK, on ? MINT : color, 2);
    ink(c, "M0 -10L5 -2.4L19 0L5 2.4L0 10L-5 2.4L-19 0L-5 -2.4Z", on ? MINT : color); ink(c, "M0 -5L2 0L0 5L-2 0Z", "#ffffff");
  } },
  outpost: { size: [100, 104], rise: 34, paint(c) {
    shadow(c, 38, 40);
    ink(c, "M20 34V-44", null, BLACK, 7); ink(c, "M20 34V-44", null, EDGE, 3);
    ink(c, "M-34 22L-28 38M34 22L28 38M-10 22L-4 38M10 22L4 38", null, BLACK, 7); ink(c, "M-34 22L-28 38M34 22L28 38M-10 22L-4 38M10 22L4 38", null, STEEL, 3.4);
    ink(c, "M-42 6H42V23H-42Z", "#e3b04b", BLACK, 2.8); ink(c, "M-42 6L-37 -1H37L42 6Z", "#f7d489", BLACK, 2.2);
    ink(c, "M-36 23L-24 6H-14L-26 23ZM-12 23L0 6H10L-2 23ZM12 23L24 6H34L22 23Z", BLACK);
  }, live(g, t) {
    const a = Math.sin(t * 3) * 3, b = Math.sin(t * 3 + 1.2) * 3;
    ink(g, `M20 -77Q6 ${-80 + a} -14 ${-74 + b}L-8 ${-64 + b}L-16 ${-54 + b}Q4 ${-58 + a} 20 -54Z`, "#b3243a", BLACK, 2.6); ink(g, `M8 -70L3 -63H9L4 -57`, null, PALE, 2.4);
  } },
};

export const QUEST_PROPS = Object.keys(PROPS);
// 名牌要放在它头顶多高
export const questRise = kind => PROPS[kind].rise + PROPS[kind].size[1] / 2 + 12;

// 地上一圈细椭圆，说明这样东西能用。done 的不画
export function questRing(g, x, y, r, color, t) {
  g.save(); g.globalAlpha = 0.55 + Math.sin(t * 4) * 0.2; g.strokeStyle = color; g.lineWidth = 2;
  g.beginPath(); g.ellipse(x, y + 6, r, r * 0.4, 0, 0, TAU); g.stroke(); g.restore();
}

// spec 是 { size, rise, paint, live }，原点在脚下
export function drawProp(g, id, spec, x, y, t, color, { on = false, label = "" } = {}) {
  const [w, h] = spec.size;
  g.save(); g.translate(x, y); g.save(); g.translate(0, -spec.rise);
  stamp(g, `quest/${id}/${color}/${on}`, w, h, c => spec.paint(c, color, { on }));
  g.restore();
  if (spec.live) { g.save(); spec.live(g, t, color, { on, label }); g.restore(); }
  g.restore();
}

export const drawQuestProp = (g, kind, x, y, t, color, state) => drawProp(g, kind, PROPS[kind], x, y, t, color, state);

// 一批东西按前后分两次画：主角北边的先画，南边的后画、挡住主角时变淡
export function drawQuestProps(g, game, items, inFront) {
  const p = game.player, view = game.world.view, t = game.time;
  for (const o of items) {
    if (o.y > p.y !== inFront || !view.sees(o.x, o.y, 120)) continue;
    g.save();
    if (inFront && Math.abs(o.x - p.x) < 52 && o.y - p.y < 112) g.globalAlpha *= HIDING_ALPHA;
    if (o.ring) questRing(g, o.x, o.y, o.ring, o.color, t);
    drawQuestProp(g, o.kind, o.x, o.y, t, o.color, o);
    g.restore();
  }
}
