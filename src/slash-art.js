// 刀光：一整片月牙，外沿白热、往里变成兵器的颜色再淡掉。画面里最亮、最大的东西就是它
const BODY = 0.62;    // 月牙最厚处占半径多少，大约接到兵器的尖端
const SWEEP = 2.7;    // 刀头扫完整个弧要多快：寿命的 1/2.7
const HEAVY_WIDTH = 30;

const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
};

// 沿弧的厚度：尾巴尖、靠近刀头最厚、刀头又收尖
const thickness = u => Math.sin(Math.PI * u ** 1.35);

// 从 from 到 to 的一条月牙，外沿在 radius，往里最深 depth
function crescent(ctx, span, radius, depth, from = 0, to = 1) {
  const steps = Math.max(10, Math.ceil(span * (to - from) * 9));
  ctx.beginPath();
  ctx.arc(0, 0, radius, span * from, span * to);
  for (let i = steps - 1; i > 0; i--) {
    const u = i / steps, a = span * (from + u * (to - from)), r = Math.max(1, radius - depth * thickness(u));
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

const SPIN = { blades: 2, span: 2.15, depth: 0.62, edge: 0.13 };
// 留在原地打转的刀气：两片一样的月牙，画法和挥出去的刀光相同。画之前要先移到它的位置并转好角度
export function drawSpinBlade(ctx, radius, color, bloom) {
  const depth = radius * SPIN.depth;
  ctx.save();
  if (!bloom) ctx.globalCompositeOperation = "screen";
  const glow = ctx.createRadialGradient(0, 0, radius - depth, 0, 0, radius);
  glow.addColorStop(0, rgba(color, 0));
  glow.addColorStop(0.55, rgba(color, 0.5));
  glow.addColorStop(1, color);
  for (let i = 0; i < SPIN.blades; i++) {
    ctx.rotate(Math.PI * 2 / SPIN.blades);
    crescent(ctx, SPIN.span, radius, bloom ? depth * 0.5 : depth);
    ctx.globalAlpha = bloom ? 0.45 : 0.9;
    ctx.fillStyle = bloom ? color : glow;
    ctx.fill();
    if (bloom) continue;
    crescent(ctx, SPIN.span, radius + 1, depth * SPIN.edge * 1.6, 0.12, 1);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  }
  ctx.restore();
}

export function drawSlash(ctx, s, bloom, enhanced) {
  const age = 1 - s.life / s.maxLife;
  const head = Math.min(1, age * SWEEP), tail = Math.max(0, (age - 0.2) * 1.2);
  const span = (head - tail) * s.arc;
  if (span <= 0) return;
  const heavy = s.width >= HEAVY_WIDTH, fade = (1 - age) ** 0.8, R = s.radius;
  const depth = R * BODY * (heavy ? 1 : 0.86) * (1 - age * 0.45);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle + s.dir * s.arc * (tail - 0.5));
  ctx.scale(1, s.dir);
  const fill = (radius, thick, color, opacity, from, to) => {
    crescent(ctx, span, radius, thick, from, to);
    ctx.globalAlpha = fade * opacity;
    ctx.fillStyle = color;
    ctx.fill();
  };
  if (bloom) {
    fill(R + 2, depth * 0.5, s.color, 0.6);
    ctx.restore();
    return;
  }
  // 主层刀身用滤色保留兵器色相，火花和命中闪光叠在一起时不再整片加成白色。
  ctx.globalCompositeOperation = "screen";
  const glow = ctx.createRadialGradient(0, 0, Math.max(1, R - depth), 0, 0, R);
  glow.addColorStop(0, rgba(s.color, 0));
  glow.addColorStop(0.45, rgba(s.color, 0.5));
  glow.addColorStop(0.85, rgba(s.color, 0.95));
  glow.addColorStop(1, s.color); // 白的只留刃口那一条，不然怪被一片白盖住
  fill(R, depth, glow, 1);
  fill(R + 1, depth * 0.15, s.core, 1, 0.12, 1); // 白热的刃口
  // 刀身里顺着方向的几道亮纹，看得出往哪边扫
  fill(R - depth * 0.42, depth * 0.07, s.core, 0.75, 0.3, 0.95);
  if (enhanced) {
    fill(R - depth * 0.68, depth * 0.05, s.color, 0.9, 0.45, 0.97);
    fill(R - 1, heavy ? 4 : 2.5, s.color, 0.85, 0.35, 0.96);
  }
  // 顺着刀路甩出去的几片碎光
  const chips = heavy ? 6 : 3;
  for (let i = 0; i < chips; i++) {
    ctx.save();
    ctx.rotate(span * (0.45 + 0.5 * (i + 1) / chips));
    ctx.translate(R - 20 + age * (6 + i % 3 * 4), 0); // 贴着刃口里面甩，不往外飞：外沿就是打得到的地方
    ctx.rotate(-0.42);
    ctx.fillStyle = i % 2 ? s.color : s.core;
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.moveTo(0, -3); ctx.lineTo(2, 0); ctx.lineTo(0, 9 + i % 3 * 5); ctx.lineTo(-1.4, 1);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
