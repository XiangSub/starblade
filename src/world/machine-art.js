// Industrial variants of the street furniture. All sizes are in world units.
import { ink } from "../combat-art.js";
import { stamp } from "./landmark-art.js";

const TAU = Math.PI * 2;
const DARK = "#070b16", NAVY = "#182436", STEEL = "#34465c", GLINT = "#7da2c2";
const FORGE_DARK = "#1a1315", FORGE_MID = "#2d2020", FORGE_TRIM = "#52372c";
const FIRE = "#c85e2a", WARN = "#f2ba52", COLD = "#4ba8cc", READY = "#4ad9aa";

function mirrors(g, paint) {
  g.save(); paint(); g.scale(-1, 1); paint(); g.restore();
}

function hub(c, color, lit) {
  ink(c, "M-16 -7L-7 -16H7L16 -7V7L7 16H-7L-16 7Z", FORGE_MID, DARK, 1.6);
  ink(c, "M-12 -5L-5 -12H5L12 -5V5L5 12H-5L-12 5Z", DARK);
  ink(c, "M-8 -3L-3 -8H3L8 -3V3L3 8H-3L-8 3Z", color);
  ink(c, "M-4 0L0 -4L4 0L0 4Z", lit ? WARN : FORGE_DARK);
}

export function ramCap(g, x, y, width, height, st) {
  const hot = st.mode === "slam" || st.mode === "down";
  const lit = hot || st.warn > 0;
  const signal = lit ? WARN : "#7c3d22";
  g.save();
  g.translate(x + width / 2, y + height / 2);
  g.scale(width / 100, height / 82);
  stamp(g, "ram2/" + signal + hot, 106, 88, c => {
    // 暗暖铸铁冲压顶盖（去除冷钢蓝与白色中心、细化描边至建筑级 1.6px）
    ink(c, "M-49 -31L-39 -40H39L49 -31V31L39 40H-39L-49 31Z", hot ? "#45211c" : FORGE_DARK, DARK, 1.8);
    ink(c, "M-47 -29L-37 -38H37L42 -33H-33L-47 -19Z", FORGE_TRIM);
    ink(c, "M-32 -33H32L21 -23H-21ZM-30 33H30L20 24H-20Z", "#0d090b");
    mirrors(c, () => {
      ink(c, "M40 -31L47 -23V23L40 31L30 20V-20Z", FORGE_MID, DARK, 1.4);
      ink(c, "M35 -20L40 -29L45 -22L40 -24L40 10L35 15Z", FORGE_TRIM);
      ink(c, "M19 -20L29 -25V26L19 20Z", "#130e10", DARK, 1.2);
      ink(c, "M21 -14L27 -17V-11L21 -8ZM21 -3L27 -6V0L21 3ZM21 8L27 5V11L21 14Z", signal);
      ink(c, "M34 -14H44M34 15H44", null, DARK, 2.0);
    });
    hub(c, signal, lit);
    ink(c, "M-26 36H26M-10 -29H10", null, signal, 1.8);
  });
  if (st.warn > 0) {
    g.fillStyle = WARN;
    g.fillRect(-22, 29, 44 * Math.min(1, st.warn), 2.5);
  }
  g.restore();
}

export function grate(g, x, y, hot) {
  g.save(); g.translate(x, y); g.scale(1, 0.68);
  stamp(g, hot ? "vent2/hot" : "vent2", 64, 64, c => {
    const rim = hot ? FIRE : "#4a3832";
    ink(c, "M-25 -11L-11 -25H11L25 -11V11L11 25H-11L-25 11Z", FORGE_MID, DARK, 1.8);
    ink(c, "M-20 -8L-8 -20H8L20 -8V8L8 20H-8L-20 8Z", "#0c090b", rim, 1.2);
    ink(c, "M-9 -12H9M-16 -4H16M-16 4H16M-9 12H9", null, hot ? "#8f3414" : "#1c1517", 4.2);
    ink(c, "M-13 -15H10M-17 -7H17M-17 1H17M-13 9H13", null, rim, 1.3);
  });
  g.restore();
}

export function breaker(g, x, y, pulled) {
  g.save(); g.translate(x, y);
  stamp(g, pulled ? "switch2/on" : "switch2/off", 68, 70, c => {
    const light = pulled ? READY : FIRE;
    ink(c, "M-26 -13L-19 -22H19L26 -13V16L19 23H-19L-26 16Z", FORGE_MID, DARK, 2.0);
    ink(c, "M-25 -12L-19 -20H16L11 -15H-15L-24 -4Z", FORGE_TRIM);
    ink(c, "M-18 -8L18 -8L13 12H-13Z", "#0d090b", FORGE_TRIM, 1.2);
    ink(c, "M-18 16H18L14 19H-14Z", light);
    if (!pulled) c.scale(-1, 1);
    ink(c, "M-5 5L10 -18L16 -15L4 9Z", "#6c5a52", DARK, 1.8);
    ink(c, "M6 -21L10 -27L22 -19L18 -13Z", light, DARK, 1.6);
    ink(c, "M-5 4L0 -1L5 4V9L0 12L-5 9Z", FORGE_TRIM, DARK, 1.6);
  });
  g.restore();
}

export function coolant(g, x, y, r) {
  // 斜俯视 3D 低温液氮罐（与水厂 3D 圆柱冷库罐同视角同色系：暗钢圆柱立面 + 铆箍 + 椭圆拱顶 + 克制冷青液位条）
  g.save(); g.translate(x, y - 8); g.scale(r / 22, r / 22);
  stamp(g, "coolant2", 56, 68, c => {
    const rx = 20, ry = 10, yBot = 14, yTop = -16;
    const cyl = c.createLinearGradient(-rx, 0, rx, 0);
    cyl.addColorStop(0, "#0e1a28"); cyl.addColorStop(0.35, "#1f344a"); cyl.addColorStop(0.75, "#132234"); cyl.addColorStop(1, "#0a121e");
    c.fillStyle = cyl; c.strokeStyle = DARK; c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(-rx, yTop); c.lineTo(-rx, yBot);
    c.ellipse(0, yBot, rx, ry, 0, Math.PI, 0, true);
    c.lineTo(rx, yTop); c.closePath(); c.fill(); c.stroke();
    // 钢箍与竖向低温液位窗（绝不用刺眼白星徽）
    for (const by of [-6, 6]) {
      c.strokeStyle = DARK; c.lineWidth = 2.6;
      c.beginPath(); c.ellipse(0, by, rx + 0.5, ry * 0.85, 0, 0.12, Math.PI - 0.12); c.stroke();
      c.strokeStyle = "#2d4864"; c.lineWidth = 1.2;
      c.beginPath(); c.ellipse(0, by - 1, rx, ry * 0.85, 0, 0.18, Math.PI - 0.18); c.stroke();
    }
    c.fillStyle = "#08131f"; c.fillRect(-3.5, yTop + 10, 7, 17);
    c.fillStyle = "#3a92b8"; c.fillRect(-2, yTop + 13, 4, 12);
    // 椭圆拱顶与阀门帽
    c.fillStyle = "#22374f"; c.strokeStyle = DARK; c.lineWidth = 1.5;
    c.beginPath(); c.ellipse(0, yTop, rx, ry, 0, 0, TAU); c.fill(); c.stroke();
    c.strokeStyle = "rgba(116,178,214,0.28)"; c.lineWidth = 1.0;
    c.beginPath(); c.ellipse(0, yTop, rx - 3, ry - 2, 0, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    c.fillStyle = "#132030"; c.strokeStyle = DARK; c.lineWidth = 1.3;
    c.beginPath(); c.ellipse(0, yTop - 3, 7.5, 4.2, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = COLD; c.beginPath(); c.ellipse(0, yTop - 3, 3.2, 1.8, 0, 0, TAU); c.fill();
  });
  g.restore();
}

export function pylon(g, x, y, color) {
  // 斜俯视 3D 黑曜石阶梯钥匙方尖碑（约 76 单位高，配平主角身高 H=72，彻底告别扁平 2D 菱形片）
  const key = color ? "pylon2/" + color : "pylon2/off";
  g.save(); g.translate(x, y - 28);
  stamp(g, key, 64, 96, c => {
    const lit = !!color;
    // 1) 阶梯石基座（两层斜俯视暗钢八角台，基座落于 y=+28）
    ink(c, "M-23 30L-15 22H15L23 30L15 38H-15Z", "#161426", DARK, 1.6);
    ink(c, "M-17 25L-11 19H11L17 25L11 31H-11Z", "#221d38", DARK, 1.5);
    // 2) 斜切棱面方尖碑身（左暗面 + 右中阶面 + 顶斜尖，顶尖落于 y=-40）
    ink(c, "M-12 24L-9 -26L0 -40L0 27Z", "#141124", DARK, 1.6);
    ink(c, "M0 27L0 -40L9 -26L12 24Z", "#231e3a", DARK, 1.6);
    // 碑身水平刻线与暗紫微边
    c.strokeStyle = lit ? color : "#454c68";
    c.globalAlpha = lit ? 0.65 : 0.35;
    c.lineWidth = 1.3;
    c.beginPath(); c.moveTo(-10, 10); c.lineTo(0, 13); c.lineTo(10, 10); c.moveTo(-8, -10); c.lineTo(0, -7); c.lineTo(8, -10); c.stroke();
    c.globalAlpha = 1;
    // 3) 嵌入式钥匙晶槽（未点亮呈暗金属凹槽，点亮时专注发对应钥匙主色光）
    ink(c, "M0 -28L6 -14L0 0L-6 -14Z", DARK, lit ? color : "#3a425c", 1.3);
    ink(c, "M0 -24L3.8 -14L0 -4L-3.8 -14Z", lit ? color : "#272c42");
    if (lit) ink(c, "M0 -20L1.6 -14L0 -8L-1.6 -14Z", "#f2f8ff");
  });
  g.restore();
}
