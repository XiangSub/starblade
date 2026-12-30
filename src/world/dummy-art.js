// 木人的画法：教学和雨港的练招木人共用。raise 是抬手的程度，ready 是拳头马上要到、该弹反的那一刻
import { ink } from "../combat-art.js";

const TAU = Math.PI * 2, INK = "#050817", CYAN = "#38f2ff", RED = "#ff4d5e", GOLD = "#ffd166";

export function drawDummy(g, { x, y, wobble = 0, arm: raise = 0, ready = false }, face) {
  const hit = wobble > 0.18;
  const light = hit || ready ? GOLD : raise > 0 ? RED : CYAN;
  const wood = hit ? "#ffebb8" : "#b37140", steel = "#3e4c64", rim = "#9daec6";
  const plate = (path, fill, width = 1.85) => ink(g, path, fill, INK, width);
  g.save(); g.translate(x, y + 26); g.lineJoin = "round"; g.lineCap = "round";
  // 铆接底座固定在地面。受击时只有轴上的木桩和拳套后仰。
  g.fillStyle = "#030813a8"; g.beginPath(); g.ellipse(0, 1, 26, 7, 0, 0, TAU); g.fill();
  plate("M-18 -4L-11 -9H11L18 -4V1L11 5H-11L-18 1Z", "#20273c");
  plate("M-18 -4L-11 -9H11L18 -4L10 0H-10Z", steel, 1.4);
  ink(g, "M-15 -4L-10 -7H-6L-11 -3ZM12 -5L15 -3L10 -1L7 -2Z", rim);
  g.scale(face, 1);
  g.rotate(-wobble);
  plate("M-5 -5L-6 -28H6L5 -5L1 -2Z", "#674437");
  ink(g, "M-3 -23H0V-5L-3 -6Z", "#d79751");
  plate("M-9 -7L-6 -12H6L9 -7V-3L-3 -2L-9 -4Z", steel, 1.5);
  ink(g, "M-5 -10L3 -10L4 -8L-6 -7Z", rim);
  // 双节木臂。预备时收肘，最后一拍沿着玩家方向出拳。
  const arm = (near, a, bend) => {
    g.save();
    g.translate(near ? 9 : -10, -42);
    g.rotate(a);
    plate("M-4 -4H10L14 0L10 4H-4Z", "#8b5737");
    ink(g, "M0 -3H9L8 -1H1Z", "#edb875");
    g.translate(11, 0);
    g.rotate(bend);
    plate("M-4 -3L0 -5L8 -4L11 0L7 4L0 5L-4 2Z", steel);
    ink(g, "M-1 -3L5 -3L3 -1H-2Z", rim);
    plate("M5 -6L13 -7L17 -3L16 4L12 7L5 5Z", near ? "#b33137" : "#772635");
    ink(g, "M6 -5L12 -6L15 -3L9 -2Z", "#ff9878");
    ink(g, "M6 2L11 4L15 1L15 4L12 6L6 5Z", "#561932");
    if (near) ink(g, "M12 -2L16 -3L15 2L13 2Z", light);
    g.restore();
  };
  arm(false, 2.22, -0.74);
  plate("M-10 -54L7 -55L15 -48L12 -22L5 -17L-8 -18L-14 -25L-16 -45Z", wood, 2.3);
  ink(g, "M-14 -46L-8 -50L-7 -25L-2 -19L-9 -21L-12 -26Z", "#704031");
  ink(g, "M1 -51L6 -52L10 -47L8 -27L5 -23Z", "#f0b369");
  ink(g, "M-5 -51L-4 -43M-6 -35L-4 -25M4 -32L3 -24M10 -44L8 -36", null, "#693931", 1.1);
  plate("M-15 -30L2 -27L13 -30L12 -24L3 -21L-14 -24Z", steel, 1.3);
  ink(g, "M-10 -28L1 -26L11 -28L8 -26L1 -24Z", rim);
  plate("M-15 -47L-6 -51L4 -48L13 -51L16 -45L5 -40L-13 -42Z", "#232e47");
  ink(g, "M-12 -46L-7 -49L3 -46L12 -49L10 -46L3 -44Z", rim);
  plate("M2 -46L12 -36L2 -26L-8 -36Z", INK);
  ink(g, "M2 -44L10 -36L2 -28L-6 -36ZM2 -41L-3 -36L2 -31L7 -36Z", light);
  ink(g, "M2 -39L5 -36L2 -33L-1 -36Z", "#fff5d8");
  plate("M-10 -68L-5 -72L7 -71L12 -66L10 -55L4 -50L-7 -53L-11 -59Z", wood, 2);
  ink(g, "M-9 -67L-4 -71H6L10 -67L4 -66Z", "#f5c78a");
  ink(g, "M-9 -65L-4 -64L-5 -54L-9 -59Z", "#6d402e");
  plate("M-9 -64L4 -62L12 -65L12 -58L4 -55L-8 -58Z", INK, 1.4);
  ink(g, "M-2 -61L4 -60L11 -63L9 -59L4 -57Z", light);
  ink(g, "M4 -60L10 -62L7 -60L4 -59Z", "#fffbe0");
  const punch = Math.max(0, (raise - 0.84) / 0.16);
  arm(true, (0.54 - raise * 1.75) * (1 - punch), (-0.95 + raise * 0.68) * (1 - punch));
  plate("M6 -47L12 -49L17 -45L16 -39L11 -36L5 -40Z", steel, 1.6);
  ink(g, "M7 -45L12 -47L15 -44L11 -45L7 -42Z", rim);
  g.restore();
}
