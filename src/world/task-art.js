// 任务物件的坐标原点就是判定中心。相邻的普通气球没有顶冠和星徽。
import { ink } from "../combat-art.js";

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
