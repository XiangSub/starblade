import { drawShapeCue } from "../a11y-shapes.js";
// Shared ink, raised edges and signal colors for the city and outlying districts.
// Only static geometry is baked. Interaction markers and moving parts stay live.
import { ink } from "../combat-art.js";

const BLACK = "#060b19", SHELL = "#182438", STEEL = "#2c3d57", EDGE = "#627a99";
const WHITE = "#e4f7ff", MINT = "#4ad9aa", GOLD = "#d9a24c", ICE = "#38d9f5";
const atlas = new Map();

export function stamp(g, id, width, height, paint) {
  let image = atlas.get(id);
  if (!image) {
    image = document.createElement("canvas");
    image.width = width * 3;
    image.height = height * 3;
    const c = image.getContext("2d");
    c.scale(3, 3);
    c.translate(width / 2, height / 2);
    c.lineJoin = "round";
    c.lineCap = "round";
    paint(c);
    atlas.set(id, image);
  }
  g.drawImage(image, -width / 2, -height / 2, width, height);
}

function pair(c, draw) {
  c.save(); draw(); c.scale(-1, 1); draw(); c.restore();
}

function shadow(c, y, r) {
  c.fillStyle = "#03061895";
  c.beginPath(); c.ellipse(0, y, r, r * 0.29, 0, 0, 2 * Math.PI); c.fill();
}

function plinth(c, color) {
  shadow(c, 17, 33);
  ink(c, "M-29 10L-19 2H19L29 10V18L19 24H-19L-29 18Z", SHELL, BLACK, 2.4);
  ink(c, "M-29 10L-19 2H19L29 10L18 16H-18Z", STEEL);
  ink(c, "M-23 10L-14 5H14L23 10L14 13H-14Z", BLACK);
  ink(c, "M-18 16H18M-26 9L-18 3H-10", null, EDGE);
  ink(c, "M-13 18H13L9 21H-9Z", color);
  pair(c, () => ink(c, "M19 17L26 13V16L19 20Z", BLACK));
}

function star(c, x, y, size, color) {
  c.save(); c.translate(x, y); c.scale(size, size);
  ink(c, "M0 -1L0.16 -0.16L1 0L0.16 0.16L0 1L-0.16 0.16L-1 0L-0.16 -0.16Z", color);
  c.restore();
}

export function checkpoint(g, on, t) {
  // 斜俯视赛博存档信标（高约 66 世界单位，符合 ART_DIRECTION.md 60–72）：顶面+正面立柱，弱化地面光圈
  g.save();
  g.scale(1.18, 1.18);
  stamp(g, "shrine2", 84, 72, c => {
    plinth(c, on ? MINT : "#48617d");
    pair(c, () => {
      ink(c, "M13 8L17 -14L24 -22L23 2L18 12Z", SHELL, BLACK, 1.8);
      ink(c, "M16 7L18 -12L23 -19L19 -5Z", STEEL);
      ink(c, "M19 6L22 -8L21 2Z", on ? MINT : EDGE);
    });
  });
  g.save();
  g.translate(0, -11 + Math.sin(t * 2.8) * 1.6);
  stamp(g, on ? "bound2" : "unbound2", 38, 38, c => {
    ink(c, "M-13 -10L-9 -14H9L13 -10V10L9 14H-9L-13 10Z", "#0f2a30", BLACK, 2.0);
    ink(c, "M-12 -9L-8 -13H9L12 -9L7 -5H-7L-9 8L-12 10Z", on ? MINT : "#447082");
    ink(c, "M-10 11L-6 6H6L11 1V9L8 12Z", "#267d70");
    ink(c, "M-7 -6H7V7H-7Z", on ? MINT : BLACK, on ? MINT : EDGE, 1.3);
    if (on) ink(c, "M-4 0L-1 3.5L5 -3.5", null, BLACK, 2.4);
    else ink(c, "M-3.5 -3.5H3.5V3.5H-3.5Z", ICE);
  });
  if (on) star(g, 10, -11, 3 + Math.sin(4 * t) * 1.2, WHITE);
  g.restore();
  g.save();
  g.strokeStyle = MINT; g.lineWidth = 1.2;
  const f = t * 0.55 % 1;
  g.globalAlpha *= (1 - f) * 0.28;
  g.beginPath(); g.ellipse(0, 15, 24 + f * 16, 8 + f * 6, 0, 0, Math.PI * 2); g.stroke();
  g.restore();
  g.restore();
}

export function gate(g, open, color, t, trial = false) {
  // 斜俯视区域入口城门（高约 115 世界单位，门洞高 74，符合 ART_DIRECTION.md 110–125；微下移基点避免门檐切进北侧楼体）
  const rim = open ? color : "#586882";
  g.save();
  g.translate(0, 14);
  g.scale(1.24, 1.26);
  stamp(g, "gate2/" + rim + "/" + open + "/" + trial, 126, 126, c => {
    shadow(c, 25, 53);
    // 门洞深处暗影与斜俯视地面阶梯
    ink(c, "M-33 22V-27L-21 -39H21L33 -27V22Z", "#070c18", BLACK, 2.4);
    ink(c, "M-27 16V-25L-16 -34H16L27 -25V16L13 4H-13Z", "#111b2e");
    ink(c, "M-16 -34L-27 -22V5L-16 -7ZM16 -34L27 -22V5L16 -7Z", "#1f2d45");
    ink(c, "M-27 21L-13 4H13L27 21Z", "#1b273c");
    ink(c, "M-14 22L-7 5H7L14 22Z", "#090f1d");
    ink(c, "M-29 19H29L40 31H-40Z", SHELL, BLACK, 1.8);
    ink(c, "M-26 25H26M-30 28H30", null, STEEL, 1.1);
    pair(c, () => {
      // 门柱正面 + 斜俯视侧面体块（细暗建筑线，不抢人物）
      ink(c, "M23 20V-29L36 -33L43 -20V11L49 17V25L30 28Z", SHELL, BLACK, 2.2);
      ink(c, "M24 -25L33 -31L38 -24L33 -19V4L24 14Z", STEEL);
      ink(c, "M25 -26L34 -30L26 -19ZM29 13L39 9L44 15L35 13Z", EDGE);
      ink(c, "M24 -21H27V2L24 8Z", open ? rim : "#394860");
      ink(c, "M33 18L45 17L45 21L33 23Z", BLACK);
    });
    // 斜俯视重檐顶面（看得见屋檐顶面和正面檐口，与楼房统一视角）
    ink(c, "M-48 -44L-18 -49H18L48 -44L49 -38L19 -35L0 -41L-19 -35L-49 -38Z", "#141e30", BLACK, 2.2);
    ink(c, "M-49 -38L-19 -35L0 -41L19 -35L49 -38L39 -27L9 -26L0 -21L-9 -26L-39 -27Z", SHELL, BLACK, 2.2);
    ink(c, "M-44 -42L-17 -46H17L44 -42", null, EDGE, 1.1);
    ink(c, "M-38 -31H-10L-13 -29H-34ZM38 -31H10L13 -29H34Z", open ? rim : "#3c4b66");
    ink(c, "M-7 -35L0 -42L7 -35L0 -27Z", open ? rim : STEEL, BLACK, 1.6);
    if (open) ink(c, "M-4 -35L0 -39V-31Z", WHITE);
    if (!open) {
      ink(c, "M-23 -23L23 13M-23 13L23 -23", null, BLACK, 6.5);
      ink(c, "M-23 -23L23 13M-23 13L23 -23", null, "#3a4963", 2.4);
      ink(c, "M-6 -9V-13Q0 -21 6 -13V-9", null, EDGE, 2.4);
      ink(c, "M-10 -9H10V3L7 6H-7L-10 3Z", "#8f5442", BLACK, 1.8);
      ink(c, "M-2.5 -4L0 -6.5L2.5 -4L1 -2V2.5H-1V-2Z", BLACK);
    } else if (trial) {
      pair(c, () => {
        ink(c, "M-11 6L-6 -2L10 -19L14 -20L12 -14L-7 7Z", WHITE, BLACK, 1.3);
        ink(c, "M-13 -3L-4 5", null, GOLD, 2.4);
      });
    } else {
      ink(c, "M-16 -14L-3 -6L-16 2L-10 -6ZM16 -14L3 -6L16 2L10 -6Z", rim);
      ink(c, "M0 -21L2.5 -9L0 0L-2.5 -9Z", WHITE);
    }
  });
  if (!open) { g.restore(); return; }
  g.save();
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.75 + i / 3) % 1;
    g.globalAlpha = Math.sin(k * Math.PI) * 0.75;
    ink(g, "M-7 0L0 -2.6L7 0", null, i === 1 ? WHITE : rim, 1.6);
    g.translate(0, 5.5);
  }
  g.restore();
  star(g, -2, -36, 2.8 + Math.sin(t * 3) * 1.2, WHITE);
  g.restore();
}

export function arcade(g, t) {
  // 斜俯视 1.0 怀旧终端（高约 68 世界单位，符合 ART_DIRECTION.md 60–72）
  g.save();
  g.scale(0.94, 0.94);
  stamp(g, "arcade2", 72, 100, c => {
    shadow(c, 25, 30);
    ink(c, "M-18 27L-20 4L-16 -4L-22 -30L-16 -38H16L22 -30L16 -4L20 5L18 27Z", SHELL, BLACK, 2.2);
    // 斜俯视机箱顶盖
    ink(c, "M-16 -38H16L20 -32H-20Z", "#26364f", BLACK, 1.4);
    ink(c, "M-20 -31H20L17 -26H-17Z", "#314c69", BLACK, 1.6);
    ink(c, "M-13 -29H13", null, ICE, 1.8);
    ink(c, "M-16 -24H16L14 -5H-14Z", "#081724", BLACK, 1.8);
    ink(c, "M-14 -23H3L-11 -10Z", "#12344d");
    ink(c, "M-4 -20L7 -14L-4 -9Z", ICE);
    ink(c, "M-16 -4H16L21 5H-21Z", STEEL, BLACK, 1.6);
    ink(c, "M-19 6H19L15 10H-15Z", "#283a54");
    ink(c, "M-10 2V-4", null, BLACK, 2.0);
    ink(c, "M-12.5 -4V-7.5H-7.5V-4Z", "#c4455e", BLACK);
    ink(c, "M4 1H7M11 1H14", null, GOLD, 2.4);
    ink(c, "M-8 14H8V23H-8Z", BLACK);
    ink(c, "M-4 17H4", null, EDGE, 1.5);
  });
  g.fillStyle = "#7beaff55"; g.fillRect(-13, -23 + t * 12 % 17, 26, 1);
  g.restore();
}

export function launchPad(g, t) {
  stamp(g, "pad", 76, 58, c => {
    ink(c, "M-32 -14L-24 -21H20L33 0L20 21H-24L-32 14Z", SHELL, BLACK, 3);
    ink(c, "M-28 -13L-22 -18H18L28 0L18 18H-22L-28 13Z", BLACK);
    pair(c, () => ink(c, "M1 -19H18M1 19H18", null, ICE, 2.3));
    ink(c, "M-29 -10V10", null, STEEL, 2);
  });
  g.save();
  for (let i = 0; i < 3; i++) {
    g.globalAlpha *= 0.38 + 0.62 * (1 + Math.cos(t * 8 - i * 1.9)) / 2;
    ink(g, "M-18 -11L-8 0L-18 11H-11L-1 0L-11 -11Z", i === 2 ? WHITE : ICE);
    g.globalAlpha = 1; g.translate(12, 0);
  }
  g.restore();
}

// 应急捷径：地上一个检修口，框和跳台、机关同一套暗钢，口里亮两道往下的箭头
export function shortcutHatch(g, t, color) {
  stamp(g, "hatch" + color, 84, 62, c => {
    shadow(c, 14, 36);
    ink(c, "M-35 -5L-25 -18H25L35 -5V7L25 20H-25L-35 7Z", SHELL, BLACK, 2.7);
    ink(c, "M-32 -6L-24 -16H24L32 -6L25 -9H-25Z", STEEL);
    ink(c, "M-26 -4L-19 -11H19L26 -4V5L19 13H-19L-26 5Z", BLACK, color, 1.7);
    pair(c, () => ink(c, "M29 -3H32V6H29Z", color));
  });
  g.save();
  for (let i = 0; i < 2; i++) {
    g.globalAlpha = 0.35 + 0.6 * (1 + Math.cos(t * 5 - i * 1.6)) / 2;
    ink(g, "M-9 -9L0 -3L9 -9V-5L0 1L-9 -5Z", color);
    g.translate(0, 9);
  }
  g.restore();
}

export function taskPlate(g, done) {
  stamp(g, done ? "complete" : "task", 70, 66, c => {
    const color = done ? MINT : GOLD;
    shadow(c, 13, 32);
    ink(c, "M-26 -9L-12 -23H12L26 -9V12L13 24H-13L-26 12Z", SHELL, BLACK, 2.7);
    ink(c, "M-23 -8L-11 -21H10L20 -12L4 -15L-18 -3Z", STEEL);
    ink(c, "M-18 -6L-7 -15H8L18 -5V8L7 17H-8L-18 8Z", BLACK, color, 1.6);
    pair(c, () => ink(c, "M21 -6H25V6H21Z", color));
    if (done) ink(c, "M-9 0L-2 7L10 -7", null, MINT, 3.6);
    else ink(c, "M0 -11L9 0L0 11L-9 0ZM0 -5L-4 0L0 5L4 0Z", color);
  });
}

// World labels share a compact backing and a clipped corner with the HUD.
const PLATE_FONT = '800 12px "PingFang SC","Microsoft YaHei",sans-serif';
const CUE_ROOM = 9, PLATE_PAD = 9;

// locate(halfWidth) returns where the plate goes, or null to leave it out this frame.
export function plate(ctx, game, { text, color, cue, ratio }, locate) {
  ctx.save();
  ctx.font = PLATE_FONT;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const w = Math.ceil(ctx.measureText(text).width / 2) + PLATE_PAD + (cue ? CUE_ROOM : 0);
  const at = locate(w);
  if (!at) { ctx.restore(); return; }
  ctx.translate(at.x, at.y);
  ctx.fillStyle = "rgba(6,10,20,0.88)"; ctx.strokeStyle = "rgba(56,217,245,0.22)"; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(-w, -9); ctx.lineTo(w, -9); ctx.lineTo(w, 4);
  ctx.lineTo(w - 5, 9); ctx.lineTo(-w, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = color; ctx.fillRect(-w, -9, 2.5, 18);
  if (ratio !== undefined) ctx.fillRect(-w + 2.5, 7.5, (w * 2 - 8) * Math.max(0, Math.min(1, ratio)), 1.5);
  ctx.strokeStyle = "#070e20"; ctx.lineWidth = 1;
  if (cue) drawShapeCue(ctx, -w + 12, 0, 6, cue, cue === "ally" ? MINT : color, 1.5);
  game.vfx.drawName(ctx, text, cue ? 8 : 0, 0, color);
  ctx.restore();
}

// Move labels clear of the player's head and HUD / minimap / dialogue bands.
export function nameplate(ctx, game, text, x, y, color, alternateY, ally = false) {
  const p = game.player, wObj = game.world;
  const talking = !!(wObj && (wObj.talkAt >= 0 || wObj.ambientFolk || wObj.dialogue?.open));
  plate(ctx, game, { text, color, cue: ally ? "ally" : null }, w => {
    const sx = game.viewW / 2 + (x - game.camX) * game.camScale;
    const margin = (w + 2) * game.camScale;
    const safe = at => {
      const sy = game.viewH / 2 + (at - game.camY) * game.camScale;
      if (sy < 16 || sy > game.viewH - 18 || sx < margin || sx > game.viewW - margin) return false;
      if (sx - margin < Math.max(388, game.world?.guide?.card?.right || 0) && sy < 304) return false; // top-left HUD & mission card
      if (sx - margin < 224 && sy > game.viewH - 132) return false; // bottom-left [C] stealth card
      if (sx + margin > game.viewW - 266 && sy > game.viewH - 214) return false; // bottom-right minimap
      if (sx + margin > game.viewW * 0.5 - 365 && sx - margin < game.viewW * 0.5 + 365 && sy > game.viewH - (talking ? 216 : 138)) return false; // bottom dialogue/control/prompt band
      if (Math.abs(x - p.x) < w + 34 && at > p.y - 70 && at < p.y + 62) return false;
      return true;
    };
    const free = [y, alternateY].find(safe);
    if (free === undefined) return null;
    game.prompts?.reserve(x, free, w);
    return { x, y: free };
  });
}
