// V0078 兵器音色与定位：六把兵器 × 挥空/命中/破甲/撞墙 四类音色，按左右与距离做声像和衰减；屏幕外危险可听出方向。
export const SFX_CATEGORIES = Object.freeze(["miss", "hit", "armorBreak", "wall"]);
export const WEAPON_STYLES = Object.freeze(["arc", "twin", "scythe", "lance", "chakram", "gauntlets", "anchor", "bow", "greatsword", "swordshield", "bulwark", "pistols", "flyswords", "whipsword"]);
export const WEAPON_STYLE_NAMES = Object.freeze({ arc: "太刀", twin: "双刃", scythe: "镰刀", lance: "长枪", chakram: "飞轮", gauntlets: "重拳", anchor: "霜鲸锚", bow: "冰弦弓", greatsword: "巨剑", swordshield: "剑盾", bulwark: "巨盾", pistols: "双枪", flyswords: "飞剑", whipsword: "链刃" });

// 每把兵器 4 类音色，参数两两不同（振荡器/滑音/噪声/包络/低频冲击）
export const WEAPON_SFX = Object.freeze({
  arc: {
    name: "太刀",
    miss:     { wave: "triangle", f0: 520, f1: 1760, dur: 0.13, noise: 0.42, bp: 2800, q: 2.6, sub: 0, vol: 0.42 },
    hit:      { wave: "square",   f0: 210, f1: 78,   dur: 0.11, noise: 0.36, bp: 1500, q: 1.4, sub: 120, vol: 0.62 },
    armorBreak: { wave: "sawtooth", f0: 980, f1: 240, dur: 0.22, noise: 0.55, bp: 3600, q: 3.8, sub: 160, vol: 0.72 },
    wall:     { wave: "sine",     f0: 150, f1: 42,   dur: 0.18, noise: 0.62, bp: 420, q: 1.1, sub: 140, vol: 0.68 },
  },
  twin: {
    name: "双刃",
    miss:     { wave: "sawtooth", f0: 760, f1: 2320, dur: 0.075, noise: 0.36, bp: 4200, q: 4.2, sub: 0, vol: 0.34 },
    hit:      { wave: "triangle", f0: 320, f1: 140,  dur: 0.075, noise: 0.30, bp: 2400, q: 2.2, sub: 150, vol: 0.52 },
    armorBreak: { wave: "square", f0: 1280, f1: 360, dur: 0.16, noise: 0.48, bp: 4800, q: 4.6, sub: 190, vol: 0.66 },
    wall:     { wave: "triangle", f0: 190, f1: 62,   dur: 0.13, noise: 0.52, bp: 620, q: 1.6, sub: 170, vol: 0.58 },
  },
  scythe: {
    name: "镰刀",
    miss:     { wave: "sine",     f0: 230, f1: 900,  dur: 0.19, noise: 0.52, bp: 1500, q: 2.0, sub: 90, vol: 0.46 },
    hit:      { wave: "sawtooth", f0: 150, f1: 52,   dur: 0.15, noise: 0.40, bp: 980, q: 1.3, sub: 100, vol: 0.68 },
    armorBreak: { wave: "sawtooth", f0: 720, f1: 160, dur: 0.28, noise: 0.64, bp: 2600, q: 3.4, sub: 130, vol: 0.78 },
    wall:     { wave: "sine",     f0: 112, f1: 34,   dur: 0.21, noise: 0.55, bp: 300, q: 1.0, sub: 105, vol: 0.72 },
  },
  lance: {
    name: "长枪",
    miss:     { wave: "square",   f0: 640, f1: 1960, dur: 0.12, noise: 0.46, bp: 3400, q: 3.0, sub: 0, vol: 0.40 },
    hit:      { wave: "triangle", f0: 260, f1: 96,   dur: 0.12, noise: 0.34, bp: 1900, q: 2.0, sub: 130, vol: 0.60 },
    armorBreak: { wave: "square", f0: 1480, f1: 420, dur: 0.20, noise: 0.58, bp: 4200, q: 4.0, sub: 200, vol: 0.74 },
    wall:     { wave: "square",   f0: 168, f1: 48,   dur: 0.16, noise: 0.60, bp: 520, q: 1.2, sub: 150, vol: 0.66 },
  },
  chakram: {
    name: "飞轮",
    miss:     { wave: "triangle", f0: 880, f1: 2640, dur: 0.11, noise: 0.30, bp: 5200, q: 5.0, sub: 0, vol: 0.36 },
    hit:      { wave: "sine",     f0: 380, f1: 170,  dur: 0.10, noise: 0.28, bp: 2900, q: 3.2, sub: 140, vol: 0.52 },
    armorBreak: { wave: "triangle", f0: 1640, f1: 520, dur: 0.18, noise: 0.46, bp: 5600, q: 5.2, sub: 175, vol: 0.62 },
    wall:     { wave: "triangle", f0: 240, f1: 74,   dur: 0.15, noise: 0.50, bp: 860, q: 2.4, sub: 165, vol: 0.56 },
  },
  gauntlets: {
    name: "重拳",
    miss:     { wave: "sine",     f0: 160, f1: 380,  dur: 0.10, noise: 0.48, bp: 760, q: 1.2, sub: 70, vol: 0.38 },
    hit:      { wave: "square",   f0: 120, f1: 44,   dur: 0.16, noise: 0.52, bp: 720, q: 1.1, sub: 80, vol: 0.76 },
    armorBreak: { wave: "square", f0: 480, f1: 110,  dur: 0.26, noise: 0.72, bp: 2100, q: 2.6, sub: 95, vol: 0.82 },
    wall:     { wave: "sine",     f0: 92,  f1: 28,   dur: 0.24, noise: 0.68, bp: 240, q: 0.9, sub: 72, vol: 0.78 },
  },
  whipsword: {
    name: "链刃",
    miss:     { wave: "sawtooth", f0: 260, f1: 1320, dur: 0.17, noise: 0.72, bp: 3000, q: 1.6, sub: 0,   vol: 0.34 },
    hit:      { wave: "square",   f0: 760, f1: 190,  dur: 0.1,  noise: 0.62, bp: 2700, q: 1.9, sub: 54,  vol: 0.54 },
    armorBreak: { wave: "sawtooth", f0: 1160, f1: 180, dur: 0.26, noise: 0.72, bp: 2600, q: 2.2, sub: 70, vol: 0.7 },
    wall:     { wave: "square",   f0: 410, f1: 150,  dur: 0.15, noise: 0.68, bp: 1900, q: 1.8, sub: 50,  vol: 0.58 },
  },
  flyswords: {
    name: "飞剑",
    miss:     { wave: "triangle", f0: 820, f1: 1760, dur: 0.14, noise: 0.40, bp: 4200, q: 2.6, sub: 0,   vol: 0.38 },
    hit:      { wave: "triangle", f0: 980, f1: 420,  dur: 0.13, noise: 0.36, bp: 3600, q: 2.8, sub: 46,  vol: 0.5 },
    armorBreak: { wave: "sawtooth", f0: 1360, f1: 330, dur: 0.24, noise: 0.54, bp: 4000, q: 3.0, sub: 66, vol: 0.66 },
    wall:     { wave: "triangle", f0: 620, f1: 240,  dur: 0.16, noise: 0.48, bp: 2400, q: 2.4, sub: 44,  vol: 0.56 },
  },
  pistols: {
    name: "双枪",
    miss:     { wave: "square",   f0: 470, f1: 96,   dur: 0.08, noise: 0.90, bp: 2300, q: 0.9, sub: 96,  vol: 0.46 }, // 开一枪
    hit:      { wave: "square",   f0: 640, f1: 210,  dur: 0.07, noise: 0.52, bp: 3100, q: 1.6, sub: 40,  vol: 0.44 },
    armorBreak: { wave: "sawtooth", f0: 1080, f1: 240, dur: 0.2, noise: 0.66, bp: 3300, q: 2.4, sub: 72, vol: 0.68 },
    wall:     { wave: "square",   f0: 360, f1: 120,  dur: 0.12, noise: 0.64, bp: 1500, q: 1.6, sub: 58,  vol: 0.6 },
  },
  bulwark: {
    name: "巨盾",
    miss:     { wave: "triangle", f0: 110, f1: 260,  dur: 0.24, noise: 0.70, bp: 520,  q: 1.2, sub: 58,  vol: 0.48 },
    hit:      { wave: "square",   f0: 96,  f1: 34,   dur: 0.22, noise: 0.46, bp: 760,  q: 1.6, sub: 92,  vol: 0.78 },
    armorBreak: { wave: "square", f0: 420, f1: 70,   dur: 0.36, noise: 0.60, bp: 1400, q: 2.0, sub: 110, vol: 0.84 },
    wall:     { wave: "triangle", f0: 88,  f1: 28,   dur: 0.28, noise: 0.68, bp: 260,  q: 1.1, sub: 96,  vol: 0.80 },
  },
  swordshield: {
    name: "剑盾",
    miss:     { wave: "triangle", f0: 560, f1: 1080, dur: 0.12, noise: 0.44, bp: 2600, q: 2.0, sub: 0,   vol: 0.42 },
    hit:      { wave: "square",   f0: 320, f1: 112,  dur: 0.12, noise: 0.42, bp: 2100, q: 1.8, sub: 62,  vol: 0.62 },
    armorBreak: { wave: "sawtooth", f0: 920, f1: 210, dur: 0.24, noise: 0.62, bp: 2900, q: 2.6, sub: 78, vol: 0.74 },
    wall:     { wave: "square",   f0: 230, f1: 74,   dur: 0.17, noise: 0.52, bp: 880,  q: 2.2, sub: 70,  vol: 0.66 },
  },
  greatsword: {
    name: "巨剑",
    miss:     { wave: "sawtooth", f0: 140, f1: 540,  dur: 0.22, noise: 0.64, bp: 940,  q: 1.6, sub: 64,  vol: 0.48 },
    hit:      { wave: "square",   f0: 132, f1: 40,   dur: 0.19, noise: 0.50, bp: 1120, q: 1.2, sub: 84,  vol: 0.74 },
    armorBreak: { wave: "sawtooth", f0: 560, f1: 96, dur: 0.32, noise: 0.68, bp: 1900, q: 2.4, sub: 104, vol: 0.82 },
    wall:     { wave: "triangle", f0: 108, f1: 32,   dur: 0.22, noise: 0.64, bp: 340,  q: 1.0, sub: 88,  vol: 0.74 },
  },
  anchor: {
    name: "霜鲸锚",
    miss:     { wave: "triangle", f0: 175, f1: 620,  dur: 0.19, noise: 0.60, bp: 1180, q: 1.5, sub: 76,  vol: 0.44 },
    hit:      { wave: "sawtooth", f0: 138, f1: 46,   dur: 0.17, noise: 0.46, bp: 860,  q: 1.2, sub: 88,  vol: 0.72 },
    armorBreak: { wave: "square", f0: 620, f1: 130,  dur: 0.30, noise: 0.70, bp: 2300, q: 2.8, sub: 118, vol: 0.80 },
    wall:     { wave: "sine",     f0: 102, f1: 30,   dur: 0.23, noise: 0.66, bp: 280,  q: 0.9, sub: 92,  vol: 0.74 },
  },
  bow: {
    name: "冰弦弓",
    miss:     { wave: "triangle", f0: 520, f1: 1380, dur: 0.14, noise: 0.22, bp: 2100, q: 1.9, sub: 110, vol: 0.36 },
    hit:      { wave: "sine",     f0: 920, f1: 240,  dur: 0.15, noise: 0.35, bp: 2600, q: 2.2, sub: 120, vol: 0.68 },
    armorBreak: { wave: "sawtooth", f0: 1420, f1: 320, dur: 0.24, noise: 0.50, bp: 3200, q: 3.1, sub: 140, vol: 0.76 },
    wall:     { wave: "triangle", f0: 210, f1: 60,   dur: 0.20, noise: 0.58, bp: 520,  q: 1.0, sub: 64,  vol: 0.70 },
  },
});

export function getWeaponPreset(style = "arc", category = "miss") {
  const w = WEAPON_SFX[style] || WEAPON_SFX.arc;
  return w[category] || w.miss;
}
export function weaponSfxKey(style, category) { return `${style}:${category}`; }

export function spatialParams(opts = {}) {
  const viewW = opts.viewW || 1280, viewH = opts.viewH || 720;
  const scale = opts.scale ?? 1;
  const px = opts.px ?? 0, py = opts.py ?? 0;
  const camX = opts.camX ?? px, camY = opts.camY ?? py;
  const x = opts.x ?? px, y = opts.y ?? py;
  const screenDx = (x - camX) * scale, screenDy = (y - camY) * scale;
  const pan = Math.max(-1, Math.min(1, screenDx / Math.max(1, viewW * 0.5)));
  const dist = Math.hypot(x - px, y - py);
  const offscreen = Math.abs(screenDx) > viewW * 0.5 + 12 || Math.abs(screenDy) > viewH * 0.5 + 12;
  const distGain = 1 / (1 + dist / 900);
  const gain = Math.max(0.16, Math.min(1, (0.3 + 0.7 * distGain) * (opts.boost || 1)));
  const side = pan < -0.12 ? "left" : pan > 0.12 ? "right" : "center";
  const dirX = dist > 1 ? (x - px) / dist : 0, dirY = dist > 1 ? (y - py) / dist : 0;
  return { pan: +pan.toFixed(4), gain: +gain.toFixed(4), dist: +dist.toFixed(2), offscreen, side, dirX: +dirX.toFixed(3), dirY: +dirY.toFixed(3), screenDx: +screenDx.toFixed(1), screenDy: +screenDy.toFixed(1) };
}
