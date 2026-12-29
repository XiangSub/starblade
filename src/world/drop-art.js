// 掉在地上的东西：四把钥匙、城外的封印、回血。粗墨线、平涂、两层明暗，和主角、首领同一套画法。
// 尺寸按主角 72 来：钥匙和封印高约 34，回血约 20。
import { ink } from "../combat-art.js";
import { KEYS } from "./city-data.js";
import { mixHex } from "./hero-anim.js";

const TAU = Math.PI * 2, INK = "#050817", GOLD = "#ffd166", STEEL = "#e4ecff";
const REST_Y = 25; // 影子和光圈落在地面上，东西浮在它上面

// 钥匙头上的图案，一眼认得出是哪一把：雨滴、灯笼、火苗、冰晶
const EMBLEMS = {
  harbor: "M0 -15.4L3.7 -9.6L2.2 -6.2H-2.2L-3.7 -9.6Z",
  market: "M-1.4 -15.4H1.4V-14H3.2L4.3 -10.4L3.2 -6.8H-3.2L-4.3 -10.4L-3.2 -14H-1.4Z",
  forge: "M0.4 -15.8L2.2 -11.8L3.9 -12.8L3.4 -7.6L0 -5.6L-3.4 -7.6L-3.8 -11.4L-1.7 -10.8Z",
  ice: "M0 -16L1.5 -12.1L4.6 -13.1L2.6 -10.4L4.6 -7.7L1.5 -8.7L0 -4.8L-1.5 -8.7L-4.6 -7.7L-2.6 -10.4L-4.6 -13.1L-1.5 -12.1Z",
};

const shades = new Map();
function tones(color) {
  if (!shades.has(color)) shades.set(color, { base: color, dark: mixHex(color, "#0a0f2c", 0.5), light: mixHex(color, "#ffffff", 0.62) });
  return shades.get(color);
}

const glows = new Map();
function glowOf(color) {
  if (glows.has(color)) return glows.get(color);
  const canvas = Object.assign(document.createElement("canvas"), { width: 128, height: 128 }), g = canvas.getContext("2d"), halo = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  halo.addColorStop(0, color); halo.addColorStop(0.4, `${color}55`); halo.addColorStop(1, `${color}00`);
  g.fillStyle = halo; g.fillRect(0, 0, 128, 128);
  glows.set(color, canvas);
  return canvas;
}

function drawKey(g, id, { base, dark, light }) {
  // 匙身和齿
  ink(g, "M2 7.4H9.6V11.2H6.6V13.4H9.6V17H2Z", STEEL, INK, 2);
  ink(g, "M-2.9 1V15.4L0 18.6L2.9 15.4V1Z", STEEL, INK, 2.2);
  ink(g, "M0.5 2V17.4L2 15V2Z", "#93a3cc");
  // 匙头：一块切角的宝石，图案嵌在中间
  ink(g, "M0 -20.5L11 -12.6L8.4 -1.6H-8.4L-11 -12.6Z", base, INK, 2.6);
  ink(g, "M0 -18.6L9.2 -12L7 -3.4H0Z", dark);
  ink(g, "M-0.8 -18L-8.7 -12.2L-7.6 -7.8Z", light);
  ink(g, "M-6 -2.6H6V2H-6Z", GOLD, INK, 2);
  ink(g, EMBLEMS[id] || EMBLEMS.ice, "#ffffff", INK, 1.5);
}

function drawSeal(g, { base, dark, light }) {
  // 系绳、金边石牌，中间一枚星刃纹
  ink(g, "M-3 -21H3L4.4 -15H-4.4Z", GOLD, INK, 2);
  ink(g, "M-8.6 -17H8.6L14 -11.4V11.4L8.6 17H-8.6L-14 11.4V-11.4Z", GOLD, INK, 2.6);
  ink(g, "M-7 -13.4H7L10.6 -9.8V9.8L7 13.4H-7L-10.6 9.8V-9.8Z", dark, INK, 1.8);
  ink(g, "M-6.4 -12H6L-9.2 8.6V-9.2Z", base);
  ink(g, "M-5.8 -11H-0.6L-8.2 1.6V-8.6Z", light);
  ink(g, "M0 -10.6L2.7 -2.7L10 0L2.7 2.7L0 10.6L-2.7 2.7L-10 0L-2.7 -2.7Z", "#ffffff", INK, 1.6);
}

function drawHeal(g, { base, dark, light }) {
  ink(g, "M-3.9 -10H3.9V-3.9H10V3.9H3.9V10H-3.9V3.9H-10V-3.9H-3.9Z", base, INK, 2.4);
  ink(g, "M1.2 -8.6H2.6V-2.6H8.6V2.6H2.6V8.6H1.2Z", dark);
  ink(g, "M-2.6 -8.6H-0.4V-2.6H-8.6V-0.6H-2.6Z", light);
}

/**
 * 画一件掉在地上的东西，连同地面的光圈、光柱和上下浮动。
 * @param {CanvasRenderingContext2D} ctx 已经在世界坐标里
 * @param {{ x: number, y: number, color: string, id?: string, lord?: string, heal?: number }} drop
 * @param {number} t 秒
 */
export function drawDrop(ctx, drop, t) {
  const prize = !drop.heal, tone = tones(drop.color), pulse = Math.sin(t * 3) * 0.5 + 0.5, reach = prize ? 74 : 38;
  ctx.save();
  ctx.translate(drop.x, drop.y);
  ctx.lineJoin = "round";
  ctx.fillStyle = "rgba(1,4,18,0.55)";
  ctx.beginPath(); ctx.ellipse(0, REST_Y, prize ? 17 : 10, prize ? 5.5 : 3.4, 0, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.42 + pulse * 0.2;
  ctx.drawImage(glowOf(drop.color), -reach, -reach, reach * 2, reach * 2);
  if (prize) {
    // 一道细光柱和一圈圈荡开的光，离得远也看得见掉在哪
    const beam = ctx.createLinearGradient(0, -150, 0, REST_Y);
    beam.addColorStop(0, `${drop.color}00`); beam.addColorStop(1, `${drop.color}88`);
    ctx.globalAlpha = 0.55 + pulse * 0.25; ctx.fillStyle = beam;
    ctx.beginPath(); ctx.moveTo(-3, -150); ctx.lineTo(3, -150); ctx.lineTo(11, REST_Y); ctx.lineTo(-11, REST_Y); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = drop.color; ctx.lineWidth = 2;
    for (const offset of [0, 0.5]) { const k = (t * 0.6 + offset) % 1; ctx.globalAlpha = (1 - k) * 0.7; ctx.beginPath(); ctx.ellipse(0, REST_Y, 14 + k * 32, 5 + k * 11, 0, 0, TAU); ctx.stroke(); }
  }
  ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  ctx.translate(0, Math.sin(t * 2.6) * 3.5 - 2);
  ctx.rotate(Math.sin(t * 1.7) * 0.1);
  if (!prize) drawHeal(ctx, tone);
  else if (KEYS.some(key => key.id === drop.id)) drawKey(ctx, drop.id, tone);
  else drawSeal(ctx, tone);
  ctx.restore();
}
