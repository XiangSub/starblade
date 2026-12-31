// 主角的关节和四肢：提供解析 IK（solveArm）与逐段绘制（drawArm/drawFist/drawLeg），
// 确保武器握柄与拳头永远锁死在手臂实际够得到的腕关节上，绝不脱手悬空。
import { ink } from "../combat-art.js";
import { mixHex } from "./hero-anim.js";

const BLACK = "#050817";

export const UPPER_ARM = 12.2;
export const FOREARM = 12.2;
const THIGH = 13;
const SHIN = 13.5;

// 二段解析 IK：够不到时自动收紧到极限臂长，永不拉伸或断节
export function solveJoint(sx, sy, tx, ty, upper, lower, bend) {
  const dx = tx - sx, dy = ty - sy, reach = Math.max(0.001, Math.hypot(dx, dy)), most = upper + lower - 0.2;
  const d = Math.min(most, Math.max(Math.abs(upper - lower) + 0.2, reach));
  const ux = dx / reach, uy = dy / reach;
  const along = (upper * upper - lower * lower + d * d) / (2 * d);
  const side = Math.sqrt(Math.max(0, upper * upper - along * along)) * bend;
  return {
    joint: [sx + ux * along - uy * side, sy + uy * along + ux * side],
    end: [sx + ux * d, sy + uy * d],
    clamped: reach > most,
  };
}

export function solveArm(shoulder, hand, bend = 1) {
  return solveJoint(shoulder[0], shoulder[1], hand[0], hand[1], UPPER_ARM, FOREARM, bend);
}

// 一节肢体：粗细渐变胶囊 + 粗黑描边 + 亮金属边线
export function segment(g, [ax, ay], [bx, by], wide, narrow, fill, shine = null) {
  const len = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / len, ny = (bx - ax) / len;
  g.beginPath();
  g.arc(ax, ay, wide, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
  g.arc(bx, by, narrow, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
  g.closePath();
  g.fillStyle = fill; g.strokeStyle = BLACK; g.lineWidth = 3.2;
  g.stroke(); g.fill();
  if (!shine) return;
  g.strokeStyle = shine; g.lineWidth = 1.1; g.lineCap = "round";
  g.beginPath();
  g.moveTo(ax - nx * wide * 0.45, ay - ny * wide * 0.45);
  g.lineTo(bx - nx * narrow * 0.45, by - ny * narrow * 0.45);
  g.stroke();
}

// 可传入预先算好的 ik 结果（供 ronin.js 同步锁死武器和手腕）
export function drawArm(g, shoulder, hand, pal, bend, shade = false, preSolved = null) {
  const { joint, end } = preSolved || solveArm(shoulder, hand, bend);
  segment(g, shoulder, joint, 3.7, 2.9, shade ? pal.armor.dark : pal.armor.mid);
  segment(g, joint, end, 3.1, 2.5, mixHex(pal.bracer.color, "#0b1226", shade ? 0.62 : 0.46), shade ? null : pal.bracer.color);
  const cx = joint[0] + (end[0] - joint[0]) * 0.44, cy = joint[1] + (end[1] - joint[1]) * 0.44;
  g.save();
  g.translate(cx, cy);
  g.rotate(Math.atan2(end[1] - joint[1], end[0] - joint[0]));
  ink(g, "M-1 -2.7V2.7M2.4 -2.5V2.5", null, pal.bracer.trim, 1.3);
  g.restore();
  return end;
}

export function drawFist(g, [x, y], angle) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  ink(g, "M-3.6 -3.4L2.6 -4L4.2 -1.4L3.6 3.4L-3 3.8Z", "#475b76", BLACK, 1.5);
  ink(g, "M-3 -2.8L2.2 -3.3L3 -1.6L-2.6 -1Z", "#dcf9ff");
  g.restore();
}

export function drawLeg(g, hip, foot, light, shade, boot = null) { // boot：换了靴子的颜色
  const { joint, end } = solveJoint(hip[0], hip[1], foot.x, foot.y - 3, THIGH, SHIN, -1);
  segment(g, hip, joint, 5.6, 4.3, shade ? "#0b1326" : "#141f3a");
  segment(g, joint, end, 4.2, 3, shade ? "#2c374e" : "#43506b", shade ? null : "#8193ac");
  g.save();
  g.translate(end[0], end[1]);
  g.rotate(foot.turn || 0);
  if (boot) ink(g, "M-5 -5.4H3.4L5 -2.6L11 1L10.6 5.4H-5.6Z", boot, BLACK, 1.8);
  else ink(g, "M-4 -3H3L10 1.4L9.4 4H-4.4Z", shade ? "#0b1326" : "#141f3a", BLACK, 1.8);
  ink(g, boot ? "M-3.4 3.4H8.6" : "M-2 2.6H8", null, boot ? "#ffb347" : light, boot ? 1.8 : 1.2);
  g.restore();
}
