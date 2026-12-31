// 悬星剑阵怎么画：没放出去的悬在背后，剑尖都指着准星；放出去的插在人身上、插在地上，或者正飞回来
import { ink } from "../combat-art.js";

const BLACK = "#050817", STEEL = "#52607e", RIM = "#a9c1d7", WHITE = "#f2feff", GOLD = "#ffcc75", STAR = "#9fb4ff", TAU = Math.PI * 2;

// 一把小剑，剑尖朝 +x，正中间在原点
export function drawSmallSword(g, light, dim = false) {
  ink(g, "M-20 -1.6H-9V1.6H-20Z", "#161d33", BLACK, 1.4);
  ink(g, "M-22.4 0L-20 -2.6L-17.8 0L-20 2.6Z", GOLD, BLACK, 1);
  ink(g, "M-8 -3L12 -3.6L23 0L12 3.6L-8 3Z", STEEL, BLACK, 1.7);
  ink(g, "M-7 -2.2L12 -2.8L20 -0.2H-7Z", RIM);
  ink(g, "M-6 -0.7H12L16 0L12 0.7H-6Z", dim ? "#59627c" : light);
  ink(g, "M-10 -6L-6 -4L-7 0L-6 4L-10 6L-9 0Z", GOLD, BLACK, 1.2);
  if (!dim) ink(g, "M-6 -2.7L12 -3.3L21.6 -0.2", null, WHITE, 0.8);
}

const mix = (a, b, k) => a + (b - a) * k;
// 画在身体后面，人物坐标系，朝右为正。n 还剩几把；relaxed 1 是没在打架，收成一把扇子贴着背
export function drawHovering(g, n, { aim, relaxed, t, light, spin }) {
  for (let i = 0; i < n; i++) {
    const k = n > 1 ? i / (n - 1) : 0.5, fan = mix(-2.95, -1.15, k), shut = mix(-2.7, -2.0, k), bob = Math.sin(t * 2.4 + i * 1.1) * 1.8;
    const a = mix(fan, shut, relaxed), r = mix(43, 20, relaxed) + bob;
    let x = -4 + Math.cos(a) * r, y = -14 + Math.sin(a) * r, turn = mix(aim, a, relaxed);
    if (spin > 0) { const b = (i / n) * TAU + (0.3 - spin) * 21, far = 62 * Math.sin(Math.min(1, spin / 0.3) * Math.PI) + 14; x = Math.cos(b) * far; y = 2 + Math.sin(b) * far * 0.7; turn = b + Math.PI / 2; }
    g.save(); g.translate(x, y); g.rotate(turn); g.scale(0.94, 0.94); drawSmallSword(g, light, relaxed > 0.8); g.restore();
  }
}

export function drawOutSwords(ctx, game, s, bloom) {
  for (const o of s.swords) {
    if (o.state === "ready") continue;
    const color = o.heavy ? GOLD : STAR, moving = o.state !== "stuck";
    ctx.save(); ctx.translate(o.x, o.y);
    if (moving) { // 飞着的拖一道光
      ctx.save(); ctx.rotate(o.angle); ctx.globalAlpha *= bloom ? 0.4 : 0.6; ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(10, -4); ctx.lineTo(-64, 0); ctx.lineTo(10, 4); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    if (!bloom) {
      const ground = o.state === "stuck" && !o.foe;
      if (ground) { ctx.save(); ctx.fillStyle = "#01041299"; ctx.beginPath(); ctx.ellipse(0, 13, 13, 4.4, 0, 0, TAU); ctx.fill(); ctx.restore(); }
      ctx.save();
      if (ground) { ctx.translate(0, -7); ctx.beginPath(); ctx.rect(-60, -60, 120, 78); ctx.clip(); } // 剑尖埋进地里
      ctx.rotate(ground ? Math.PI / 2 + Math.cos(o.angle) * -0.28 : o.angle);
      ctx.scale(1.16, 1.16); drawSmallSword(ctx, color); ctx.restore();
    }
    ctx.restore();
  }
}
