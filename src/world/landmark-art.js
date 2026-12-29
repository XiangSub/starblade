import { drawShapeCue } from "../a11y-shapes.js";
// Shared ink, raised edges and signal colors for the city and outlying districts.
// Only static geometry is baked. Interaction markers and moving parts stay live.
import { ink } from "../combat-art.js";

const BLACK = "#060b19", SHELL = "#23324c", STEEL = "#506688", EDGE = "#a4bad5";
const WHITE = "#efffff", MINT = "#59f5c1", GOLD = "#ffd271", ICE = "#7beaff";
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
  stamp(g, "shrine", 84, 68, c => {
    plinth(c, MINT);
    pair(c, () => {
      ink(c, "M13 8L17 -12L26 -21L24 2L18 12Z", SHELL, BLACK, 2);
      ink(c, "M16 7L18 -11L25 -19L20 -5Z", EDGE);
      ink(c, "M19 6L23 -8L22 2Z", MINT);
    });
  });
  g.save();
  g.translate(0, -9 + Math.sin(t * 3.2) * 2);
  stamp(g, on ? "bound" : "unbound", 38, 38, c => {
    // Square core echoes the green save-point symbol on the map.
    ink(c, "M-14 -11L-10 -15H10L14 -11V11L10 15H-10L-14 11Z", "#11373b", BLACK, 2.3);
    ink(c, "M-13 -10L-9 -14H10L13 -10L8 -6H-7L-10 9L-13 11Z", MINT);
    ink(c, "M-11 12L-7 7H7L12 1V10L9 13Z", "#36ab96");
    ink(c, "M-10 -12H4L-12 -1Z", WHITE);
    ink(c, "M-8 -7H8V8H-8Z", on ? MINT : BLACK, MINT, 1.4);
    if (on) ink(c, "M-5 0L-1 4L6 -4", null, BLACK, 2.7);
    else ink(c, "M-4 -4H4V4H-4Z", MINT);
  });
  if (on) star(g, 11, -12, 4 + Math.sin(5 * t) * 2, WHITE);
  g.restore();
  g.save();
  g.strokeStyle = MINT; g.lineWidth = 1.6;
  const f = t * 0.7 % 1;
  g.globalAlpha *= (1 - f) * 0.72;
  g.beginPath(); g.ellipse(0, 15, 29 + f * 25, 10 + f * 10, 0, 0, Math.PI * 2); g.stroke();
  g.restore();
}

export function gate(g, open, color, t, trial = false) {
  const rim = open ? color : "#8999b8";
  stamp(g, "gate/" + rim + "/" + open + "/" + trial, 122, 122, c => {
    shadow(c, 24, 51);
    // Recessed portal with converging tracks. The centre stays dark behind the hero.
    ink(c, "M-32 22V-26L-20 -39H20L32 -26V22Z", "#0b1229", BLACK, 3);
    ink(c, "M-26 15V-25L-16 -34H17L26 -25V15L12 3H-12Z", "#182544");
    ink(c, "M-16 -34L-27 -22V4L-16 -8ZM18 -33L26 -25V5L18 -6Z", "#344560");
    ink(c, "M-27 21L-12 3H12L28 21Z", STEEL);
    ink(c, "M-14 22L-7 4H7L14 22Z", BLACK);
    ink(c, "M-27 18H27L39 32H-39Z", SHELL, BLACK, 2.4);
    ink(c, "M-27 26H27M-29 29H29", null, STEEL, 1.4);
    pair(c, () => {
      ink(c, "M23 20V-29L36 -33L43 -20V10L49 17V25L30 28Z", SHELL, BLACK, 2.8);
      ink(c, "M24 -25L33 -31L38 -24L33 -19V4L24 14Z", STEEL);
      ink(c, "M25 -26L34 -30L26 -19ZM29 13L40 8L45 15L36 13Z", EDGE);
      ink(c, "M23 -22H27V3L23 10ZM36 -18H39V-5H36Z", rim);
      ink(c, "M33 18L46 17L46 21L33 23Z", BLACK);
      ink(c, "M35 20L39 19M41 19L44 19", null, rim, 1.5);
    });
    // Split eaves and a keystone, borrowing the angle of the hero's kasa.
    ink(c, "M-49 -42L-19 -39L0 -49L19 -39L49 -42L38 -29L9 -27L0 -21L-9 -27L-38 -29Z", SHELL, BLACK, 3);
    ink(c, "M-46 -40L-18 -37L0 -47L18 -37L45 -40L30 -35L0 -40L-29 -34Z", EDGE);
    ink(c, "M-40 -33H-9L-13 -30H-35ZM40 -33H9L13 -30H35Z", rim);
    ink(c, "M-8 -36L0 -44L8 -36L0 -27Z", rim, BLACK, 2);
    ink(c, "M-5 -36L0 -41V-31Z", WHITE);
    if (!open) {
      ink(c, "M-23 -24L23 13M-23 13L23 -24", null, BLACK, 8);
      ink(c, "M-23 -24L23 13M-23 13L23 -24", null, STEEL, 3);
      ink(c, "M-7 -9V-14Q0 -24 7 -14V-9", null, EDGE, 3);
      ink(c, "M-11 -10H11V4L8 7H-8L-11 4Z", "#f18f68", BLACK, 2.2);
      ink(c, "M-3 -4L0 -7L3 -4L1 -2V3H-1V-2Z", BLACK);
    } else if (trial) {
      pair(c, () => {
        ink(c, "M-12 6L-7 -2L11 -20L15 -21L13 -15L-8 7Z", WHITE, BLACK, 1.5);
        ink(c, "M-14 -3L-4 6", null, GOLD, 3);
      });
    } else {
      ink(c, "M-17 -15L-3 -6L-17 3L-11 -6ZM17 -15L3 -6L17 3L11 -6Z", rim);
      ink(c, "M0 -23L3 -9L0 1L-3 -9Z", WHITE);
    }
  });
  if (!open) return;
  g.save();
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.8 + i / 3) % 1;
    g.globalAlpha = Math.sin(k * Math.PI);
    ink(g, "M-8 0L0 -3L8 0", null, i === 1 ? WHITE : rim, 2);
    g.translate(0, 6);
  }
  g.restore();
  star(g, -3, -38, 3.6 + Math.sin(t * 3) * 2, WHITE);
}

export function arcade(g, t) {
  stamp(g, "arcade", 72, 100, c => {
    shadow(c, 25, 31);
    ink(c, "M-18 27L-20 4L-16 -4L-23 -31L-17 -39H17L23 -31L16 -4L20 5L18 27Z", SHELL, BLACK, 2.6);
    ink(c, "M-22 -31L-17 -38H17L22 -31L18 -26H-18Z", GOLD, BLACK, 2);
    ink(c, "M-15 -35H-4L-7 -31H-18ZM6 -35H16L13 -31H3Z", WHITE);
    ink(c, "M-17 -25H17L14 -5H-14Z", "#09202f", BLACK, 2.2);
    ink(c, "M-15 -24H4L-12 -10Z", "#174864");
    ink(c, "M-4 -22L8 -15L-4 -9Z", ICE);
    ink(c, "M-16 -4H16L22 5H-22Z", STEEL, BLACK, 2);
    ink(c, "M-20 6H20L15 11H-15Z", ICE);
    ink(c, "M-10 2V-5", null, BLACK, 2.4);
    ink(c, "M-13 -4V-8H-7V-4Z", "#ff546e", BLACK);
    ink(c, "M4 1H7M11 1H14", null, GOLD, 3);
    ink(c, "M-9 14H9V24H-9Z", BLACK);
    ink(c, "M-5 17H5", null, GOLD, 2);
  });
  g.fillStyle = "#92edff75"; g.fillRect(-13, -24 + t * 14 % 18, 26, 1);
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
  ctx.fillStyle = "#070e20ef"; ctx.strokeStyle = BLACK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-w, -10); ctx.lineTo(w, -10); ctx.lineTo(w, 4);
  ctx.lineTo(w - 6, 10); ctx.lineTo(-w, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = color; ctx.fillRect(-w, -10, 3, 20);
  if (ratio !== undefined) ctx.fillRect(-w + 3, 8, (w * 2 - 9) * Math.max(0, Math.min(1, ratio)), 2);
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
      if (sx - margin < 388 && sy < 304) return false; // top-left HUD & mission card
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
