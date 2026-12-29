// Industrial variants of the street furniture. All sizes are in world units.
import { ink } from "../combat-art.js";
import { stamp } from "./landmark-art.js";

const DARK = "#080d1d", NAVY = "#20324b", STEEL = "#4e657e", GLINT = "#c1daf0";
const FIRE = "#ff783a", WARN = "#ffcd62", COLD = "#72edff", READY = "#59f5c1";

function mirrors(g, paint) {
  g.save(); paint(); g.scale(-1, 1); paint(); g.restore();
}

function hub(c, color) {
  ink(c, "M-17 -8L-8 -17H8L17 -8V8L8 17H-8L-17 8Z", STEEL, DARK, 2.4);
  ink(c, "M-16 -7L-7 -16H7L14 -9L6 -12H-5L-14 -4Z", GLINT);
  ink(c, "M-13 -5L-5 -13H5L13 -5V5L5 13H-5L-13 5Z", DARK);
  ink(c, "M-10 -4L-4 -10H4L10 -4V4L4 10H-4L-10 4Z", color);
  ink(c, "M-6 0L0 -6L6 0L0 6Z", DARK);
  ink(c, "M-3 0L0 -3L3 0L0 3Z", "#fffae3");
}

export function ramCap(g, x, y, width, height, st) {
  const hot = st.mode === "slam" || st.mode === "down";
  const signal = hot || st.warn > 0 ? WARN : FIRE;
  g.save();
  g.translate(x + width / 2, y + height / 2);
  g.scale(width / 100, height / 82);
  stamp(g, "ram/" + signal + hot, 106, 88, c => {
    ink(c, "M-49 -31L-39 -40H39L49 -31V31L39 40H-39L-49 31Z", hot ? "#632e2b" : "#382a37", DARK, 3);
    ink(c, "M-48 -29L-37 -39H37L42 -34H-33L-48 -19Z", "#ac7963");
    ink(c, "M-32 -33H32L21 -23H-21ZM-30 33H30L20 24H-20Z", DARK);
    mirrors(c, () => {
      ink(c, "M40 -32L48 -24V24L40 32L30 21V-21Z", STEEL, DARK, 2);
      ink(c, "M35 -21L40 -30L46 -23L41 -25L41 11L35 16Z", GLINT);
      ink(c, "M19 -20L29 -26V27L19 20Z", "#251723", DARK, 1.6);
      ink(c, "M21 -15L27 -18V-11L21 -8ZM21 -4L27 -7V0L21 3ZM21 7L27 4V11L21 14Z", signal);
      ink(c, "M34 -15H44M34 16H44M33 21H39", null, DARK, 3);
      ink(c, "M9 -24L16 -29L20 -29L13 -24ZM8 24L17 30H11L4 24Z", signal);
      ink(c, "M33 -35L36 -38L39 -35L36 -32ZM33 35L36 32L39 35L36 38Z", GLINT);
    });
    hub(c, signal);
    ink(c, "M-28 37H28M-11 -30H11", null, signal, 2.3);
  });
  if (st.warn > 0) {
    g.fillStyle = WARN;
    g.fillRect(-22, 29, 44 * Math.min(1, st.warn), 3);
  }
  g.restore();
}

export function grate(g, x, y, hot) {
  g.save(); g.translate(x, y);
  stamp(g, hot ? "vent/hot" : "vent", 64, 64, c => {
    const rim = hot ? WARN : "#7b8fa9";
    ink(c, "M-25 -11L-11 -25H11L25 -11V11L11 25H-11L-25 11Z", STEEL, DARK, 2.8);
    ink(c, "M-20 -8L-8 -20H8L20 -8V8L8 20H-8L-20 8Z", DARK, rim, 1.4);
    ink(c, "M-9 -12H9M-16 -4H16M-16 4H16M-9 12H9", null, hot ? FIRE : NAVY, 4.5);
    ink(c, "M-13 -15H10M-17 -7H17M-17 1H17M-13 9H13", null, rim, 1.6);
    mirrors(c, () => ink(c, "M14 -19L22 -11M14 19L22 11", null, rim, 2.8));
  });
  g.restore();
}

export function breaker(g, x, y, pulled) {
  g.save(); g.translate(x, y);
  stamp(g, pulled ? "switch/on" : "switch/off", 68, 70, c => {
    const light = pulled ? READY : FIRE;
    ink(c, "M-27 -14L-20 -23H20L27 -14V17L20 24H-20L-27 17Z", NAVY, DARK, 3);
    ink(c, "M-26 -13L-20 -21H17L12 -16H-15L-25 -4Z", STEEL);
    ink(c, "M-19 -9L19 -9L14 13H-14Z", DARK, GLINT, 1.4);
    ink(c, "M-19 17H19L15 20H-15Z", light);
    mirrors(c, () => ink(c, "M19 3L24 -2V7L19 12Z", light));
    if (!pulled) c.scale(-1, 1);
    ink(c, "M-5 5L11 -20L18 -17L4 10Z", GLINT, DARK, 2.4);
    ink(c, "M6 -23L11 -29L24 -20L19 -14Z", light, DARK, 2);
    ink(c, "M10 -24L18 -19", null, "#fffcf0", 1.6);
    ink(c, "M-6 4L0 -1L6 4V10L0 13L-6 10Z", STEEL, DARK, 2);
    ink(c, "M-3 6H3", null, light, 2);
  });
  g.restore();
}

export function coolant(g, x, y, r) {
  g.save(); g.translate(x, y); g.scale(r / 20, r / 20);
  stamp(g, "coolant", 50, 50, c => {
    ink(c, "M-20 -7L-9 -20H9L20 -7V7L9 20H-9L-20 7Z", NAVY, DARK, 2.6);
    ink(c, "M-16 -6L-7 -16H7L16 -6V6L7 16H-7L-16 6Z", "#176999", COLD, 1.5);
    ink(c, "M-15 -5L-7 -15H6L-13 7ZM0 15L14 1L14 6L6 15Z", "#46c8e8");
    ink(c, "M0 -10V10M-9 -5L9 5M-9 5L9 -5", null, "#f5ffff", 2.5);
    mirrors(c, () => {
      ink(c, "M16 -8H21V8H16Z", STEEL, DARK, 1.4);
      ink(c, "M18 -5V-1M18 2V4", null, GLINT, 1.8);
    });
  });
  g.restore();
}

export function pylon(g, x, y, color) {
  g.save(); g.translate(x, y);
  stamp(g, "pylon/" + color, 54, 54, c => {
    ink(c, "M-21 2L-13 -16H13L21 2L13 19H-13Z", STEEL, DARK, 2.6);
    ink(c, "M-15 3L0 -22L15 3L0 20Z", DARK, color, 2);
    ink(c, "M-9 2L0 -14L9 2L0 13Z", color);
    ink(c, "M-9 2L0 -14V-2Z", GLINT);
    ink(c, "M-4 2L0 -4L4 2L0 7Z", DARK);
    mirrors(c, () => ink(c, "M12 12L18 3", null, color, 2));
  });
  g.restore();
}
