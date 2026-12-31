// 游龙链刃的链子怎么动、怎么画。链子没有一节一节算物理：每一节都按「比前一节慢一点」去追手腕，甩出来就是一条鞭子，而且每次都一样
import { ink } from "../combat-art.js";

const BLACK = "#050817", STEEL = "#52607e", RIM = "#a9c1d7", WHITE = "#f2feff", GOLD = "#ffcc75";
const LINKS = 13, LAG = 0.34, STRETCH = 26; // 多少节；最末一节比手腕慢多少；两节之间横着最多拉开多少
const clamp = v => Math.max(0, Math.min(1, v)), ease = k => 1 - (1 - clamp(k)) ** 2, bell = k => Math.sin(clamp(k) * Math.PI);

// 甩出去的一下。swing：{ from 从哪个角度, sweep 扫多大, radius 多远, straight 直着抽 }，k 从 0 走到 1。返回一串点，头一个是手
export function lashPoints(hand, swing, k) {
  let last = null;
  return Array.from({ length: LINKS + 1 }, (_, i) => {
    const f = i / LINKS, late = clamp((k - f * LAG) / (1 - LAG)), out = Math.min(ease(k * 2.6), k > 0.72 ? 1 - ease((k - 0.72) / 0.28) * 0.75 : 1); // 先甩开，末了收回来
    let a = swing.straight ? swing.aim + Math.sin(f * 7 - k * 9) * 0.16 * (1 - k) * f : swing.from + swing.sweep * ease(late);
    if (last !== null && !swing.straight) { const most = STRETCH / (swing.radius * f * out + 1); a = last + Math.max(-most, Math.min(most, a - last)); } // 甩得再快，链子也不会散开
    last = a;
    return { x: hand.x + Math.cos(a) * swing.radius * f * out, y: hand.y + Math.sin(a) * swing.radius * f * out * 0.96 };
  });
}
// 缠着人的时候：中间垂一点，会抖
export function tiePoints(hand, to, time) {
  const d = Math.hypot(to.x - hand.x, to.y - hand.y) || 1, sag = Math.max(0, 26 - d * 0.05), nx = -(to.y - hand.y) / d, ny = (to.x - hand.x) / d;
  return Array.from({ length: LINKS + 1 }, (_, i) => { const f = i / LINKS, w = Math.sin(time * 13 + f * 9) * 3 * bell(f); return { x: hand.x + (to.x - hand.x) * f + nx * w, y: hand.y + (to.y - hand.y) * f + ny * w + bell(f) * sag }; });
}

// 一节一节的刀片，最后一节是龙首
export function drawChain(ctx, points, light, { bloom = false, head = true } = {}) {
  ctx.save();
  ctx.lineCap = ctx.lineJoin = "round";
  const line = (color, width) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); points.forEach((o, i) => (i ? ctx.lineTo(o.x, o.y) : ctx.moveTo(o.x, o.y))); ctx.stroke(); };
  if (bloom) { ctx.globalAlpha *= 0.5; line(light, 9); ctx.restore(); return; }
  line(BLACK, 5); line(GOLD, 2);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], turn = Math.atan2(b.y - a.y, b.x - a.x), long = Math.hypot(b.x - a.x, b.y - a.y);
    if (long < 2) continue;
    ctx.save(); ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2); ctx.rotate(turn);
    const k = Math.max(0.55, Math.min(1.25, long / 17));
    if (i === points.length - 1 && head) {
      ctx.translate(long * 0.3, 0); ctx.scale(1.15, 1.15);
      ink(ctx, "M-9 -4L2 -7.4L22 0L2 7.4L-9 4L-5 0Z", STEEL, BLACK, 2);
      ink(ctx, "M-6 -3L2 -5.6L18 -0.4L-3 -0.2Z", RIM);
      ink(ctx, "M-2 0L4 -2L14 0L4 2Z", light);
      ink(ctx, "M-9 -4L-14 -9L-4 -6.4ZM-9 4L-14 9L-4 6.4Z", GOLD, BLACK, 1.2);
    } else {
      ctx.scale(k, 1);
      ink(ctx, "M-7 -2.6L4 -4.8L9 0L4 4.8L-7 2.6L-4.4 0Z", STEEL, BLACK, 1.7);
      ink(ctx, "M-5.4 -1.9L3.6 -3.6L7 -0.2L-3 -0.2Z", i % 3 ? RIM : light);
    }
    ctx.restore();
  }
  ctx.restore();
}
// 缠在人身上的几圈
export function drawCoil(ctx, x, y, r, light, time) {
  ctx.save(); ctx.translate(x, y); ctx.lineCap = "round";
  for (const [i, dy] of [-0.45, 0.05, 0.5].entries()) {
    const wide = r * (1.12 - Math.abs(dy) * 0.3) + Math.sin(time * 9 + i) * 1.2;
    for (const [color, width] of [[BLACK, 7.4], [STEEL, 4.6], [i === 1 ? light : RIM, 1.6]]) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.ellipse(0, dy * r, wide, r * 0.3, -0.12, 0.15, Math.PI - 0.15); ctx.stroke(); }
  }
  ctx.restore();
}

// 手里：没甩的时候刀片叠起来，是一把一节一节的短剑
export function drawFolded(g, light, { stowed = false, out = false } = {}) {
  ink(g, "M-14 -2.2H4V2.2H-14Z", "#161d33", BLACK, 1.7);
  ink(g, "M-12 -2L-10 2M-8 -2L-6 2M-4 -2L-2 2", null, GOLD, 1.1);
  ink(g, "M-17.4 0L-14 -3.4L-11 0L-14 3.4Z", GOLD, BLACK, 1.2);
  ink(g, "M3 -7.6L8.4 -5L7 0L8.4 5L3 7.6L4.4 0Z", GOLD, BLACK, 1.5);
  if (out) return;
  for (let i = 0; i < 5; i++) {
    g.save(); g.translate(13 + i * 7.2, 0);
    ink(g, "M-5 -3.4L2.4 -5L6.4 0L2.4 5L-5 3.4L-2.6 0Z", STEEL, BLACK, 1.6);
    ink(g, "M-3.6 -2.5L2 -3.8L4.8 -0.2H-1.8Z", i % 2 && !stowed ? light : RIM);
    g.restore();
  }
  g.save(); g.translate(49, 0);
  ink(g, "M-4 -4L4 -6.6L20 0L4 6.6L-4 4L-1 0Z", STEEL, BLACK, 1.8);
  ink(g, "M-2 -2.8L4 -5L16 -0.3H0Z", RIM);
  ink(g, "M2 0L6 -1.6L13 0L6 1.6Z", stowed ? "#59627c" : light);
  if (!stowed) ink(g, "M-2.6 -3.6L4.2 -6L18.6 -0.4", null, WHITE, 0.8);
  g.restore();
}
