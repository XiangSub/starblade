// Coordinates are in model space. Static paths go through the shared Path2D cache.
import { drawHit, ink } from "../combat-art.js";
import { mixHex } from "../world/art-style.js";

export const dark = "#060819", pearl = "#f2fbff", gold = "#ffcc73";
const tau = Math.PI * 2;
// All combat colors are drawn from the fixed unit/phase palettes.
const palettes = new Map();
function metal(body, accent) {
  const key = body + accent;
  if (!palettes.has(key)) {
    palettes.set(key, {
      mid: mixHex(body, accent, 0.22), edge: mixHex(accent, pearl, 0.26),
      shadow: mixHex(body, dark, 0.62), rim: mixHex(body, accent, 0.36),
    });
  }
  return palettes.get(key);
}

const charging = new Set(["windup", "cast", "chargeWindup", "laserWindup", "slamWindup", "fanWindup", "snipe_aim", "telegraph", "carpetBomb", "broadsideWindup", "technique"]);
export function paintUnit(g, e, time, bloom, model, colors, boss = false) {
  if (!bloom && e.hitFlash > 0) {
    return drawHit(g, e, c => paintUnit(c, { ...e, hitFlash: 0 }, time, false, model, colors, boss));
  }
  const r = boss ? 36 : 18;
  // 按 docs/ART_DIRECTION.md §1 仅放大绘制比例，不改碰撞半径 e.r：
  // 普通怪高 50–75、精英 85–95、首领 130–170（基准主角连帽 72）。
  const raw = e.r / r;
  let scale;
  if (boss) {
    scale = raw <= 1.40 ? Math.max(1.58, raw * 1.24) : 1.40 * 1.24 + (raw - 1.40) * 0.25;
    if (e.type === "boss" || e.type === "carrier") scale = Math.min(scale, 1.44);
    else if (e.type === "lord_market" || e.type === "lord_garden") scale = Math.min(scale, 1.56);
  } else if (e.elite) {
    scale = 1.74 - Math.min(0.14, Math.max(0, (raw - 1.05) * 0.14));
  } else {
    scale = 1.16 + Math.min(0.18, Math.max(0, (raw - 0.85) * 0.24));
  }
  const wind = charging.has(e.state), dash = e.state === "lunge";
  const phase = e.enraged ? 3 : e.phase || 1;
  const pulse = Math.sin(time * (wind ? 24 : 4.5) + e.x * 0.025);
  const accent = e.staggerTimer > 0 ? gold : e.chillTimer > 0 ? "#46c4f0" : colors.trim;
  const light = wind ? pearl : colors.glow;
  const face = Math.cos(e.angle) < 0 ? -1 : 1;
  g.save();
  g.lineJoin = "round";
  g.lineCap = "round";
  g.globalAlpha *= e.veil ?? 1;
  g.scale(scale, scale);
  // Keep the warning and the thrust aligned with the simulation even when the face is upright.
  if (wind) {
    g.save();
    const reach = r * (boss ? 1.47 : 1.56);
    g.strokeStyle = e.state === "windup" && boss ? gold : accent;
    g.lineWidth = bloom ? 4 : 1.6;
    g.globalAlpha *= 0.76 + pulse * 0.22;
    for (let i = 0; i < 4; i++) {
      const a = time * 2.3 + i * tau / 4;
      g.beginPath(); g.arc(0, 0, reach, a, a + 1.04); g.stroke();
    }
    g.translate(reach + pulse * 2, 0);
    ink(g, "M-3 -6L6 0L-3 6L0 0Z", light, accent);
    g.restore();
  }
  if (dash) {
    g.save();
    g.scale(r / 18, r / 18);
    g.globalAlpha *= 0.65;
    ink(g, "M-14 -7L-52 -10L-9 -12ZM-12 7L-41 11L-7 13ZM-7 -2L-61 0L-9 3Z", accent);
    g.restore();
  }
  const lift = 1 + (e.lift || 0) * 0.32;
  g.translate(dash ? 3 : wind ? -2 : 0, 0);
  g.scale(lift * (dash ? 1.1 : wind ? 0.95 : 1), lift * (dash ? 0.92 : wind ? 1.04 : 1));
  g.rotate(-e.angle);
  g.scale(face, 1);
  g.translate(0, pulse * (boss ? 1.7 : 0.95));
  g.rotate(Math.sin(e.angle) * 0.13 + (wind ? -0.09 : dash ? 0.23 : 0));
  // The glow map is heavily blurred. For small units, reuse one luminous mask
  // per color/state and keep facing, lunge, lift and the warning arc fully live.
  if (bloom && !boss) {
    const key = e.type + "/" + accent + "/" + light;
    let mask = lightMasks.get(key);
    if (!mask) {
      mask = document.createElement("canvas");
      mask.width = mask.height = 80;
      const pen = mask.getContext("2d");
      pen.translate(40, 40);
      pen.lineJoin = pen.lineCap = "round";
      paintModel(pen, model, colors.body, accent, light, r, boss, true, 0, wind, false, 0, phase);
      lightMasks.set(key, mask);
    }
    g.drawImage(mask, -40, -40);
  } else {
    paintModel(g, model, colors.body, accent, light, r, boss, bloom, time, wind, dash, pulse, phase);
  }
  g.restore();
}

const lightMasks = new Map();
const enamelCache = new WeakMap();
function getEnamel(g, body, accent, r, { mid, shadow, rim }) {
  let map = enamelCache.get(g);
  if (!map) { map = new Map(); enamelCache.set(g, map); }
  const key = body + "|" + accent + "|" + r;
  let grad = map.get(key);
  if (!grad) {
    grad = g.createLinearGradient(-r, -r * 1.1, r * 0.7, r);
    grad.addColorStop(0, rim);
    grad.addColorStop(0.32, body);
    grad.addColorStop(0.54, shadow);
    grad.addColorStop(0.56, body);
    grad.addColorStop(1, mid);
    map.set(key, grad);
  }
  return grad;
}
function paintModel(g, model, body, accent, light, r, boss, bloom, time, wind, dash, pulse, phase) {
  const pal = metal(body, accent);
  const { mid, edge } = pal;
  const enamel = bloom ? body : getEnamel(g, body, accent, r, pal);
  // Each model uses the same paths and hierarchy for lit material in both passes.
  // Bosses use bold dark-ink comic outlines matching drawRonin instead of thin neon wireframes.
  const plate = (d, fill = enamel, w = 2.35) => {
    if (bloom) return;
    ink(g, d, fill, dark, boss ? Math.max(w, 2.65) : Math.max(w, 2.35));
  };
  const facet = (d, fill = mid) => { if (!bloom) ink(g, d, fill); };
  const neon = (d, fill = accent) => ink(g, d, fill, bloom ? fill : null, 1.8);
  const line = (d, stroke = edge, w = 1.55) => { if (!bloom) ink(g, d, null, stroke, w); };
  const at = (x, y, a, fn) => { g.save(); g.translate(x, y); g.rotate(a); fn(); g.restore(); };
  const pair = fn => {
    for (const sign of [-1, 1]) { g.save(); g.scale(sign, 1); fn(sign); g.restore(); }
  };
  const wheel = (n, a, fn) => {
    g.save(); g.rotate(a);
    for (let i = 0; i < n; i++) { fn(i); g.rotate(tau / n); }
    g.restore();
  };
  const jewel = (x, y, size, color = light) => {
    g.save(); g.translate(x, y); g.scale(size, size);
    neon("M-1 0L0 -1.35L1 0L0 1.35Z", color);
    facet("M-0.6 0L0 -1L0.35 0L0 0.6Z", pearl);
    g.restore();
  };
  if (bloom) g.globalAlpha *= wind ? 0.82 : boss ? 0.59 : 0.48;
  model({ g, plate, facet, line, neon, jewel, pair, at, wheel, body, mid, edge, accent, light,
    t: time, wind, dash, pulse, phase, attack: dash ? 1 : wind ? -1 : Math.sin(time * 3) * 0.09 });
}
