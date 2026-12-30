// 任务物件的坐标原点就是判定中心。相邻的普通气球没有顶冠和星徽。
import { ink } from "../combat-art.js";
import { drawProp, shadow, base } from "./quest-art.js";
import { ART_FONT } from "./art-style.js";

const DARK = "#080b1b", GOLD = "#ffd36d", PEARL = "#fff9da";
const star = "M0 -12L3 -4L12 -3L5 2L7 11L0 6L-7 11L-5 2L-12 -3L-3 -4Z";

function pedestal(g) {
  g.fillStyle = "#06091bb3";
  g.beginPath(); g.ellipse(0, 26, 29, 9, 0, 0, Math.PI * 2); g.fill();
  ink(g, "M-22 21L-12 15H12L22 21V26L11 31H-11L-22 26Z", "#29304b", DARK, 2);
  ink(g, "M-22 21L-12 15H12L22 21L11 26H-11Z", "#575774", DARK, 1.6);
  ink(g, "M-15 20L-10 17L2 17L-5 20ZM-6 27H6V29H-6Z", GOLD);
}

export function drawPrizeBalloon(g, t) {
  pedestal(g);
  ink(g, "M0 23Q-4 18 0 10", null, GOLD, 2);
  g.translate(0, -4 + 2.5 * Math.sin(t * 3.3));
  g.rotate(0.065 * Math.sin(t * 2));
  ink(g, "M0 13L-5 24L0 22L5 24Z", "#ff4263", DARK, 2);
  ink(g, "M0 18C-8 18 -22 5 -22 -7C-22 -19 -13 -27 0 -27C13 -27 22 -19 22 -7C22 5 8 18 0 18Z", "#a11140", DARK, 2.8);
  ink(g, "M-17 1Q-25 -18 -5 -24Q11 -26 16 -14Q17 3 2 12Q-7 13 -17 1Z", "#ff3458");
  ink(g, "M-16 -2Q-22 -16 -6 -21L1 -19Q-10 -16 -16 -2Z", "#ff96a2");
  ink(g, "M-16 -10Q-13 -18 -8 -17L-13 -9Z", PEARL);
  g.save(); g.translate(0, -4); ink(g, star, GOLD, DARK, 1.7);
  ink(g, "M0 -9L0 1L-8 -2L-2 -3Z", PEARL); g.restore();
  ink(g, "M-12 -32L-5 -28L0 -36L6 -28L12 -32L9 -21H-9Z", GOLD, DARK, 2);
  ink(g, "M-7 -25H7V-23H-7Z", "#b3622d");
}

export function drawStarFlower(g, t) {
  pedestal(g);
  ink(g, "M-2 22Q-4 16 -18 14L-25 6Q-6 5 0 18Q6 6 25 6L19 15L4 22Z", "#248c88", DARK, 2);
  ink(g, "M-20 9L-8 12L-3 18ZM20 9L8 13L4 18Z", "#81efc8");
  g.translate(0, -5 + 2 * Math.sin(2.6 * t));
  g.scale(1, 0.88);
  for (let i = 0; i < 8; i++) {
    g.rotate(Math.PI / 4);
    ink(g, "M0 0L-8 -13L0 -30L8 -13Z", i % 2 ? "#c84684" : "#ed7099", DARK, 2);
    ink(g, "M-6 -13L0 -26L0 -7Z", "#ffc4cb");
  }
  ink(g, "M-13 0L-8 -11H8L13 0L8 11H-8Z", "#752657", DARK, 2);
  ink(g, star, GOLD, DARK, 1.3);
  ink(g, "M0 -8L2 -1L7 0L1 2L0 7L-2 1L-6 0L-1 -2Z", PEARL);
}

// 其余十一张图的任务物件：名字说的是什么，地上就是什么。画法和 quest-art.js 一样，原点在脚下
const INK = "#060b19", SHELL = "#1b273b", STEEL = "#33455f", EDGE = "#7189a8", BRASS = "#c9963f", BRASS_LIT = "#f3cf7a", RED = "#d8384c", PALE = "#e8eef6";
const TAU = Math.PI * 2;
const gear = (r, teeth) => Array.from({ length: teeth * 4 }, (_, i) => { const a = (i - 0.5) * TAU / (teeth * 4), k = i % 4 < 2 ? r : r - 6; return `${i ? "L" : "M"}${(Math.cos(a) * k).toFixed(1)} ${(Math.sin(a) * k).toFixed(1)}`; }).join("") + "Z";
const GEAR = gear(27, 9);
const at = (g, x, y, turn, draw) => { g.save(); g.translate(x, y); g.rotate(turn); draw(); g.restore(); };
const word = (g, text, size, color, x, y) => { g.font = `900 ${size}px ${ART_FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = color; g.fillText(text, x, y); };

// top 是最高处离脚多远，没写就按图章大小算
const DEVICES = {
  // 道岔扳手：扳杆和红白圆牌
  metro: { size: [84, 100], rise: 32, paint(c) {
    c.save(); c.translate(0, 26); shadow(c, 11, 30); base(c); c.restore();
    ink(c, "M-16 28V-22", null, INK, 7); ink(c, "M-16 28V-22", null, EDGE, 3);
    ink(c, "M-30 -26A14 14 0 1 1 -2 -26A14 14 0 1 1 -30 -26Z", RED, INK, 2.8); ink(c, "M-28 -30H-4V-22H-28Z", PALE, INK, 1.4);
    ink(c, "M2 30L20 -22", null, INK, 9.5); ink(c, "M2 30L20 -22", null, "#c7d3e4", 4.4);
    ink(c, "M15 -28A7 7 0 1 1 29 -28A7 7 0 1 1 15 -28Z", RED, INK, 2.6); ink(c, "M18 -31L22 -33L24 -29Z", "#ffc2c6");
  } },
  // 沉箱：长了藤壶、缠着铁链的圆盖箱
  wreck: { size: [84, 76], rise: 14, paint(c) {
    shadow(c, 26, 34);
    ink(c, "M-29 -4H29V26H-29Z", "#27484b", INK, 3); ink(c, "M-29 -4Q-30 -26 0 -27Q30 -26 29 -4Z", "#3c6d6c", INK, 3);
    ink(c, "M-26 6H26M-26 16H26M-20 -14Q0 -22 20 -14", null, "#183235", 1.8);
    ink(c, "M-21 -4H-13V26H-21ZM13 -4H21V26H13Z", BRASS, INK, 1.8); ink(c, "M-21 -4Q-21 -20 -14 -24L-8 -25Q-13 -18 -13 -4ZM21 -4Q21 -20 14 -24L8 -25Q13 -18 13 -4Z", BRASS_LIT, INK, 1.8);
    ink(c, "M-7 -7H7V9L0 14L-7 9Z", BRASS_LIT, INK, 2.2); ink(c, "M0 -2L2.5 1L1 6H-1L-2.5 1Z", INK);
    ink(c, "M-30 20L-24 9L-17 20ZM19 25L24 16L31 25Z", "#b9c9bd", INK, 1.8); ink(c, "M-24 13V18M25 19V23", null, INK, 1.4);
    ink(c, "M29 0Q38 8 33 18T38 30", null, INK, 6.4); ink(c, "M29 0Q38 8 33 18T38 30", null, EDGE, 2.8);
  } },
  // 决斗旗：插在石头里的剑，旁边一面旗
  temple: { size: [92, 118], rise: 40, paint(c) {
    shadow(c, 40, 34);
    ink(c, "M24 38V-52", null, INK, 7.5); ink(c, "M24 38V-52", null, "#7a5a3a", 3.6); ink(c, "M-2 -48H30", null, INK, 6.5); ink(c, "M-2 -48H30", null, "#7a5a3a", 3);
    ink(c, "M-28 32L-20 16L-4 10L14 16L22 32L12 42H-18Z", "#3b4a46", INK, 2.8); ink(c, "M-24 30L-18 18L-4 13L8 18L-2 26Z", "#5b6e67");
    ink(c, "M-11 16L-9 -20H-3L-1 16Z", "#cfdcea", INK, 2.4); ink(c, "M-8 14L-7 -18H-6V14Z", "#ffffff");
    ink(c, "M-17 -26H5V-20H-17Z", BRASS_LIT, INK, 2.2); ink(c, "M-9 -44H-3V-26H-9Z", RED, INK, 2.2); ink(c, "M-10 -49H-2V-44H-10Z", BRASS, INK, 1.8);
  }, live(g, t) { const k = Math.sin(t * 2.2) * 2; ink(g, `M0 -86H26V${-44 + k}L13 ${-36 + k}L0 ${-44 + k}Z`, "#a5213a", INK, 2.6); word(g, "决", 17, "#fff0d6", 13, -65 + k * 0.4); } },
  // 走歪的大齿轮：一颤一颤，等人把它砍正
  clock: { size: [80, 40], rise: 2, top: 70, paint(c) {
    shadow(c, 8, 32); ink(c, "M-30 -2L-22 -10H22L30 -2V6L22 14H-22L-30 6Z", "#3a2a22", INK, 2.8); ink(c, "M-28 -2L-21 -9H21L28 -2L21 5H-21Z", "#5b4433"); ink(c, "M-7 -10V-2M7 -10V-2", null, INK, 2);
  }, live(g, t) {
    ink(g, "M0 -6V-32", null, INK, 9); ink(g, "M0 -6V-32", null, "#6d5340", 4.6);
    at(g, 0, -38, 0.18 + Math.sin(t * 9) * 0.05, () => {
      ink(g, GEAR, BRASS, INK, 2.8); ink(g, "M-15 0A15 15 0 1 1 15 0A15 15 0 1 1 -15 0Z", "#8d6427", INK, 2.2);
      ink(g, "M-15 0H15M0 -15V15", null, INK, 6); ink(g, "M-15 0H15M0 -15V15", null, BRASS_LIT, 3); ink(g, "M-5.5 0A5.5 5.5 0 1 1 5.5 0A5.5 5.5 0 1 1 -5.5 0Z", RED, INK, 2);
    });
    if (Math.sin(t * 9) > 0.4) ink(g, "M31 -58L40 -64M33 -48L44 -48M-31 -58L-40 -64", null, BRASS_LIT, 2.4);
  } },
  // 镜框里照出来的真名牌
  mirror: { size: [80, 104], rise: 36, paint(c) {
    shadow(c, 38, 28); ink(c, "M-20 34L-26 42H-16L-12 34ZM20 34L26 42H16L12 34Z", STEEL, INK, 2.2);
    ink(c, "M-25 36V-22Q-25 -48 0 -48Q25 -48 25 -22V36Z", "#5f76a5", INK, 3); ink(c, "M-18 30V-20Q-18 -41 0 -41Q18 -41 18 -20V30Z", "#131d3d", INK, 2);
    ink(c, "M-14 6L10 -34L16 -28L-14 22Z", "#2c3f74"); ink(c, "M-6 -49L0 -56L6 -49L0 -43Z", "#98b0ff", INK, 2);
  }, live(g, t) { at(g, 0, -34 + Math.sin(t * 2) * 2, Math.sin(t * 1.3) * 0.05, () => { ink(g, "M-10 -17H10V13L0 19L-10 13Z", "#f2d592", INK, 2.6); ink(g, "M-6 -21A6 6 0 0 1 6 -21", null, INK, 4.6); ink(g, "M-6 -21A6 6 0 0 1 6 -21", null, BRASS, 2); word(g, "名", 14, "#4b2a12", 0, -1); }); } },
  // 高塔：没电时线圈是暗的，偶尔冒一下火花；点亮后留在原地亮着
  power: { size: [76, 116], rise: 42, stays: true, paint(c, _, { on }) {
    c.save(); c.translate(0, 36); shadow(c, 11, 30); base(c); c.restore();
    ink(c, "M-9 36L-5 -34H5L9 36Z", SHELL, INK, 2.8);
    for (const [y, w] of [[18, 21], [2, 17], [-14, 13]]) { ink(c, `M${-w} ${y}Q0 ${y + 11} ${w} ${y}`, null, INK, 8.5); ink(c, `M${-w} ${y}Q0 ${y + 11} ${w} ${y}`, null, on ? "#f7f38a" : "#6a6f9c", 4.2); }
    ink(c, "M-13 -40A13 13 0 1 1 13 -40A13 13 0 1 1 -13 -40Z", on ? "#fff3a0" : "#454b70", INK, 2.8); ink(c, "M-8 -44Q-5 -51 2 -50", null, on ? "#ffffff" : "#8b92c4", 2.4);
  }, live(g, t, _, { on }) { if (t * 0.8 % 1 < (on ? 0.6 : 0.16)) { const s = Math.sin(t * 40) * 4; ink(g, `M8 -92L${18 + s} -84L14 -78L${24 + s} -68M-8 -92L${-17 - s} -86L-13 -80`, null, "#f7f38a", 2.6); } } },
  // 安抚巨兽的大鼓
  beast: { size: [88, 78], rise: 18, paint(c) {
    shadow(c, 30, 34); ink(c, "M-30 28L-24 8M30 28L24 8", null, INK, 9); ink(c, "M-30 28L-24 8M30 28L24 8", null, "#7a5a3a", 4.4);
    ink(c, "M-27 -14Q-33 8 -23 24Q0 34 23 24Q33 8 27 -14Z", "#a33a2c", INK, 3); ink(c, "M14 27Q28 18 27 -10L20 -8Q20 14 8 29Z", "#74251e");
    ink(c, "M-27 -8L-14 22L0 -4L14 22L27 -8", null, INK, 4.6); ink(c, "M-27 -8L-14 22L0 -4L14 22L27 -8", null, "#f0d6a4", 2);
    ink(c, "M-28 -14A28 12 0 1 1 28 -14A28 12 0 1 1 -28 -14Z", "#f3e3bf", INK, 3); ink(c, "M-11 -14A11 4.6 0 1 1 11 -14A11 4.6 0 1 1 -11 -14Z", null, "#c98d4a", 2);
  }, live(g) { ink(g, "M-24 -52L6 -34M24 -54L-4 -33", null, INK, 7); ink(g, "M-24 -52L6 -34M24 -54L-4 -33", null, "#d9b27a", 3.4); } },
  // 从书架上飞出来的书页
  library: { size: [72, 52], rise: 4, top: 82, paint(c) {
    shadow(c, 14, 28); ink(c, "M-26 6L-20 -6H20L26 6V13H-26Z", "#4d3125", INK, 2.8); ink(c, "M-24 5Q-12 -5 0 3Q12 -5 24 5L20 -8Q10 -15 0 -8Q-10 -15 -20 -8Z", "#f4ead2", INK, 2.4); ink(c, "M0 -8V3M-15 -7L-5 -5M5 -5L15 -7M-17 -2L-5 0M5 0L17 -2", null, "#8a6f52", 1.5);
  }, live(g, t) { for (const [i, x] of [[0, -16], [1, 15], [2, 0]]) at(g, x, -34 - i * 13 + Math.sin(t * 2 + i * 2) * 4, Math.sin(t * 1.4 + i * 1.7) * 0.28, () => { ink(g, "M-9 -12H6L10 -7V12H-9Z", "#fbf4e2", INK, 2.4); ink(g, "M-5 -5H4M-5 0H6M-5 5H3", null, i === 1 ? "#4d8fd0" : "#b08a63", 1.7); }); } },
  // 架子上的回声钟
  bellwell: { size: [92, 108], rise: 36, paint(c) {
    shadow(c, 38, 36); ink(c, "M-32 38L-28 -38M32 38L28 -38", null, INK, 10); ink(c, "M-32 38L-28 -38M32 38L28 -38", null, "#5a4631", 5);
    ink(c, "M-36 -40H36", null, INK, 11); ink(c, "M-36 -40H36", null, "#7a5f42", 5.4); ink(c, "M-38 40H-24M24 40H38", null, INK, 6);
  }, live(g, t) { at(g, 0, -74, Math.sin(t * 1.8) * 0.09, () => { ink(g, "M0 -2V8", null, INK, 6); ink(g, "M0 42V52", null, INK, 7); ink(g, "M-5 52A5 5 0 1 1 5 52A5 5 0 1 1 -5 52Z", BRASS_LIT, INK, 2); ink(g, "M-14 16Q-14 6 0 6Q14 6 14 16L21 42H-21Z", BRASS, INK, 3); ink(g, "M-9 16Q-8 10 -2 10L-5 40H-15Z", BRASS_LIT); ink(g, "M-24 42H24V48H-24Z", "#8d6427", INK, 2.4); }); } },
  // 待拓的石碑，纸揭开一角
  inkhall: { size: [76, 104], rise: 36, paint(c) {
    shadow(c, 38, 30); ink(c, "M-28 28H28V40H-28Z", "#2a2e42", INK, 2.8); ink(c, "M-28 28L-23 21H23L28 28Z", "#474d6b", INK, 2.2);
    ink(c, "M-20 26V-34Q-20 -48 0 -48Q20 -48 20 -34V26Z", "#1d2133", INK, 3); ink(c, "M-16 24V-33Q-16 -44 0 -44Q8 -44 12 -40L-10 24Z", "#2f354f");
    ink(c, "M-9 -32H-3V-24H-9ZM2 -32H9M2 -28H8M-9 -18H-2M-9 -13H-4M3 -20V-12M8 -20V-12M-9 -5H8M-9 1H4", null, "#aeb8dc", 1.9);
  }, live(g, t) { const k = Math.sin(t * 2.4) * 2.5; ink(g, `M-13 -34H14L${19 + k} ${-26 + k}L14 -10H-13Z`, "#f1ead9", INK, 2.4); ink(g, "M-8 -29H4V-24H-8ZM-8 -20H8M-8 -15H4", null, "#2b2f45", 2); } },
  // 三盏引魂灯：点亮后留在原地亮着
  lantern: { size: [92, 108], rise: 38, stays: true, paint(c) {
    shadow(c, 40, 26); ink(c, "M0 40V-46", null, INK, 8); ink(c, "M0 40V-46", null, "#5b4632", 4); ink(c, "M-30 -36Q0 -54 30 -36", null, INK, 7.5); ink(c, "M-30 -36Q0 -54 30 -36", null, "#7a5f42", 3.6);
    ink(c, "M-14 40L-8 32H8L14 40Z", "#3a2f28", INK, 2.4);
  }, live(g, t, _, { on }) { for (const [i, x, y] of [[0, -28, -70], [1, 28, -70], [2, 0, -58]]) at(g, x, y, Math.sin(t * 1.7 + i * 2) * 0.1, () => { ink(g, "M0 -6V2", null, INK, 3); ink(g, "M-9 5Q-14 16 -8 27H8Q14 16 9 5Z", on ? "#ffb84a" : "#8f8b80", INK, 2.6); ink(g, "M-7 7Q-11 16 -6 25H-1V7Z", on ? "#fff0c0" : "#b9b4a4"); ink(g, "M-8 2H8V6H-8ZM-7 26H7V30H-7Z", "#4b3a2c", INK, 1.8); ink(g, "M0 30V38", null, RED, 2.6); }); } },
};

const FEET = 24; // 物件的脚在判定中心下面这么多，身子正好落在中心上
const TALL = 63; // 气球和星花的高度

// 金色菱形要放在它头顶多高
export const taskRise = mapId => { const d = DEVICES[mapId]; return d ? (d.top ?? d.rise + d.size[1] / 2) - FEET + 20 : mapId === "park" || mapId === "garden" ? TALL : 44; };

// 做完以后还留在原地的，不换成打勾的铁板
export const taskStays = mapId => !!DEVICES[mapId]?.stays;

export function drawTaskDevice(g, mapId, t, on = false) {
  if (mapId === "park") drawPrizeBalloon(g, t);
  else if (mapId === "garden") drawStarFlower(g, t);
  else drawProp(g, `task-${mapId}`, DEVICES[mapId], 0, FEET, t, "task", { on });
}

export const TASK_MAPS = ["park", "garden", ...Object.keys(DEVICES)];
