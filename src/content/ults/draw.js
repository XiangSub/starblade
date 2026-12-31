// 大招的画面：瞄准线、地上的领域、飞着转的兵器、从天而降的东西，和放招那一瞬的角色特写
import { drawSmallSword } from "../../world/sword-array.js";
import { drawChain } from "../../world/whip-chain.js";
import { WEAPON_ART } from "../../world/hero-weapons.js";
import { dashSilhouette, drawRonin } from "../../world/ronin.js";
import { ink } from "../../combat-art.js";
import { SHOW, firstHint } from "./show.js";

const TAU = Math.PI * 2,
  INK = "#070914",
  FONT = '"PingFang SC","Microsoft YaHei",sans-serif';
const ease = k => 1 - (1 - Math.max(0, Math.min(1, k))) ** 3;

function art(ctx, id, x, y, angle, scale, time, color, shift = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.translate(shift, 0);
  WEAPON_ART[id](ctx, time, color, { spin: time * 14 });
  ctx.restore();
}
function ring(ctx, x, y, r, color, width, dash = null, offset = 0) {
  ctx.setLineDash(dash || []);
  ctx.lineDashOffset = offset;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
}

// 长按瞄准：线是一条窄带，地方是一个圈；蓄满那一下变金
export function drawAim(ctx, game, u) {
  const p = game.player,
    { hold } = u.def,
    k = Math.min(1, u.t / hold.time),
    gold = Math.abs(u.t - hold.time) <= 0.14,
    color = gold ? "#ffd166" : u.color;
  if (u.t < 0.12) return;
  ctx.save();
  if (hold.kind === "line") {
    const reach = hold.range * (0.45 + 0.55 * k);
    ctx.translate(p.x, p.y);
    ctx.rotate(u.aim);
    ctx.globalAlpha *= 0.2;
    ctx.fillStyle = color;
    ctx.fillRect(26, -30, reach, 60);
    ctx.globalAlpha /= 0.2;
    ctx.strokeStyle = color;
    ctx.lineWidth = gold ? 4 : 2.2;
    ctx.beginPath();
    ctx.moveTo(26, -30);
    ctx.lineTo(26 + reach, -30);
    ctx.lineTo(56 + reach, 0);
    ctx.lineTo(26 + reach, 30);
    ctx.lineTo(26, 30);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(26, -3, reach * k, 6);
  } else {
    const { x, y } = u.spot,
      r = hold.radius;
    ctx.globalAlpha *= 0.16;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha /= 0.16;
    ring(ctx, x, y, r, color, gold ? 4.5 : 2.4);
    ring(ctx, x, y, r * k, color, 2, [12, 9], -game.time * 40);
    ctx.setLineDash([8, 9]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  ctx.restore();
}

const GROUND = {
  whirl(ctx, u, f) {
    ring(ctx, f.x, f.y, f.radius, u.color, 3, [26, 16], -f.spin * 260);
  },
  eclipse(ctx, u, f, open) {
    const r = f.radius * open;
    ctx.globalAlpha *= 0.42;
    ctx.fillStyle = "#0b0620";
    ctx.beginPath();
    ctx.arc(f.x, f.y, r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha *= 1.15;
    ctx.fillStyle = u.color;
    ctx.beginPath();
    ctx.arc(f.x, f.y, r, 0.6, 0.6 + Math.PI * 1.45);
    ctx.arc(f.x + 7, f.y - 5, r * 0.97, 0.6 + Math.PI * 1.45, 0.6, true);
    ctx.fill();
    ring(ctx, f.x, f.y, r * 0.62, "#d8c4ff", 1.8, [6, 14], f.spin * 30);
  },
  blades(ctx, u, f) {
    ring(ctx, f.x, f.y, f.radius, u.color, 2.4, [10, 12], -f.spin * 120);
  },
  wheels(ctx, u, f, open) {
    const at = corners(f, open);
    ctx.globalAlpha *= 0.16;
    ctx.fillStyle = "#bae6fd";
    ctx.beginPath();
    at.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha /= 0.16;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = "#d8c4ff";
    ctx.lineWidth = 3.2 + Math.sin(f.spin * 12);
    ctx.stroke();
  },
  rain(ctx, u, f, open) {
    frost(ctx, f, open, 0.15);
    ring(ctx, f.x, f.y, f.radius * open, "#bae6fd", 3);
    ring(ctx, f.x, f.y, f.radius * 0.7 * open, "#7dd3fc", 1.8, [14, 12], f.spin * 24);
  },
  frost(ctx, u, f, open) {
    frost(ctx, f, open, 0.24 * Math.min(1, (f.life - f.t) * 2));
  },
  lava(ctx, u, f, open) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.4,
        r = f.radius * open * (0.75 + (i % 3) * 0.12),
        bend = i % 2 ? 0.2 : -0.2;
      for (const [color, width] of [
        [INK, 15],
        ["#ff5a24", 9],
        ["#ffd166", 3.4],
      ]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineJoin = "bevel";
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x + Math.cos(a + bend) * r * 0.5, f.y + Math.sin(a + bend) * r * 0.5);
        ctx.lineTo(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r);
        ctx.stroke();
      }
    }
  },
};
function frost(ctx, f, open, alpha) {
  const r = f.radius * open;
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = "#a5d8ff";
  ctx.beginPath();
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * TAU,
      d = r * (i % 2 ? 0.93 : 1);
    if (i) ctx.lineTo(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d);
    else ctx.moveTo(f.x + d, f.y);
  }
  ctx.fill();
  ctx.globalAlpha /= alpha || 1;
}
const corners = (f, open) =>
  [0, 1, 2].map(i => {
    const a = -Math.PI / 2 + (i * TAU) / 3 + f.spin * 0.25;
    return [f.x + Math.cos(a) * f.radius * open, f.y + Math.sin(a) * f.radius * open];
  });

const ABOVE = {
  whirl(ctx, u, f, time) {
    for (const side of [0, Math.PI]) {
      const a = f.spin * 13 + side;
      art(ctx, "scythe", f.x + Math.cos(a) * f.radius * 0.5, f.y + Math.sin(a) * f.radius * 0.5, a, 2.1, time, u.color);
      arc(ctx, f, a, f.radius * 0.92, u.color);
    }
  },
  blades(ctx, u, f, time) {
    for (let i = 0; i < f.count; i++) {
      const a = f.spin * (f.tight ? 11 : 5.2) + (i / f.count) * TAU,
        r = f.radius * (f.tight ? 0.55 : 0.86);
      art(ctx, "chakram", f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, a, 1.25, time, u.color);
      arc(ctx, f, a, r, u.color, 0.5);
    }
  },
  wheels(ctx, u, f, time, open) {
    for (const [x, y] of corners(f, open)) art(ctx, "chakram", x, y, time * 3, 1.9, time, u.color);
  },
  // 一堵盾墙：三面巨盾并排立着
  rampart(ctx, u, f, time, open) {
    const side = f.aim + Math.PI / 2;
    for (const i of [-1, 0, 1].sort((a, b) => Math.sin(side) * (a - b))) {
      const d = i * f.radius * 0.64;
      ctx.save();
      ctx.translate(f.x + Math.cos(side) * d, f.y + Math.sin(side) * d - 14);
      ctx.scale(1.25, 1.25 * open);
      ink(ctx, "M-32 -40L0 -52L32 -40L38 6L26 38L0 50L-26 38L-38 6Z", "#29324e", INK, 3.4);
      ink(ctx, "M-27 -35L0 -45L27 -35L32 5L21 33L0 43L-21 33L-32 5Z", "#52607e");
      ink(ctx, "M-30 10L-12 -16L-4 -6L10 -28L24 -4L31 8L21 33L0 43L-21 33Z", "#6d86dd");
      ink(ctx, "M10 -28L24 -4L14 -2L8 -12L2 -4L-1 -11ZM-12 -16L-4 -6L-10 0L-17 -8Z", "#f2feff");
      ink(ctx, "M-29 -24H29M-28 22H28", null, "#ffcc75", 3);
      ctx.restore();
    }
  },
  // 链刃化成一条龙，绕着人盘
  dragon(ctx, u, f, time, open) {
    const a = f.spin * 5.4, points = Array.from({ length: 19 }, (_, i) => { const b = a - i * 0.23, r = f.radius * open * (0.96 - i * 0.022 + Math.sin(time * 8 + i * 0.7) * 0.04); return { x: f.x + Math.cos(b) * r, y: f.y + Math.sin(b) * r * 0.84 }; }).reverse();
    drawChain(ctx, points, u.color);
  },
  // 六把剑插成一圈，剑和剑之间连着霜光
  lotus(ctx, u, f, time, open) {
    const at = i => [f.x + Math.cos((i / 6) * TAU + 0.4) * f.radius * open, f.y + Math.sin((i / 6) * TAU + 0.4) * f.radius * 0.82 * open];
    ctx.save(); ctx.strokeStyle = "#bae6fd"; ctx.lineWidth = 3; ctx.globalAlpha *= 0.5 + 0.2 * Math.sin(time * 6);
    ctx.beginPath(); for (let i = 0; i <= 6; i++) { const [x, y] = at(i); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke();
    ctx.beginPath(); for (let i = 0; i <= 6; i++) { const [x, y] = at(i * 2 % 6 + (i >= 3 ? 1 : 0)); if (i % 3) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); ctx.restore();
    for (let i = 0; i < 6; i++) { const [x, y] = at(i); ctx.save(); ctx.translate(x, y - 26); ctx.rotate(Math.PI / 2); ctx.scale(1.9, 1.9); drawSmallSword(ctx, "#bae6fd"); ctx.restore(); }
  },
  // 四把霜铳浮在身边，都朝外
  guns(ctx, u, f, time, open) {
    for (let i = 0; i < 4; i++) {
      const a = f.spin * 1.6 + (i / 4) * TAU, r = f.radius * open, side = Math.cos(a) < 0 ? -1 : 1;
      ctx.save();
      ctx.translate(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.8 - 12);
      ctx.scale(side * 1.15, 1.15);
      ctx.rotate(Math.asin(Math.sin(a)) * 0.6);
      ink(ctx, "M-6 2L6 2L3 17L-9 15Z", "#3f6f9c", INK, 2.2);
      ink(ctx, "M-12 -9H34L40 -5V2L32 5H8L4 8H-8L-13 1Z", "#8fc9ef", INK, 2.6);
      ink(ctx, "M-10 -7H33L38 -4H-9Z", "#f2feff");
      ink(ctx, "M10 -2H34V1H10Z", "#d8f3ff");
      ctx.restore();
    }
  },
  // 四面盾影绕着人转
  panes(ctx, u, f, time, open) {
    for (let i = 0; i < 4; i++) {
      const a = f.spin * 1.9 + (i / 4) * TAU, r = f.radius * 0.8 * open;
      ctx.save();
      ctx.translate(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.84);
      ctx.scale(0.55 + 0.45 * Math.abs(Math.sin(a)), 1);
      ctx.globalAlpha *= 0.86;
      ink(ctx, "M-24 -34L0 -43L24 -34L28 6L19 32L0 42L-19 32L-28 6Z", "#7fb6e8", INK, 3);
      ink(ctx, "M-19 -29L0 -36L19 -29L23 5L15 27L0 35L-15 27L-23 5Z", "#d4efff");
      ink(ctx, "M-21 9L-8 -11L-2 -3L8 -19L18 0L22 8L15 27L0 35L-15 27Z", "#a9d7f7");
      ctx.restore();
    }
  },
  // 三面冰镜立着绕圈
  mirrors(ctx, u, f, time, open) {
    for (let i = 0; i < 3; i++) {
      const a = f.spin * 2.6 + (i / 3) * TAU, r = f.radius * 0.82 * open;
      ctx.save();
      ctx.translate(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.86);
      ctx.scale(0.62 + 0.38 * Math.abs(Math.sin(a)), 1);
      ink(ctx, "M0 -40L17 -26L20 4L0 40L-20 4L-17 -26Z", "#6fb7e6", INK, 3);
      ink(ctx, "M0 -33L12 -22L14 3L0 31L-14 3L-12 -22Z", "#d8f3ff");
      ink(ctx, "M-9 -17L6 -28L-10 6Z", "#ffffff");
      ink(ctx, "M0 31L14 3L4 6Z", "#9bd4f5");
      ctx.restore();
    }
  },
  rain(ctx, u, f, time) {
    for (let i = 0; i < 16; i++) {
      // 位置用固定的散布，每支箭落地、再从上面来
      const k = (time * 2.6 + i * 0.137) % 1,
        a = i * 2.399,
        r = f.radius * Math.sqrt((i + 0.5) / 16) * 0.95,
        x = f.x + Math.cos(a) * r,
        y = f.y + Math.sin(a) * r,
        up = (1 - k) * 230;
      ctx.save();
      ctx.translate(x - up * 0.18, y - up);
      ctx.rotate(1.39);
      ctx.globalAlpha *= Math.min(1, k * 4);
      ink(ctx, "M-26 -1.6H14V-5L26 0L14 5V1.6H-26Z", "#dff4ff", INK, 1.6);
      ctx.restore();
    }
  },
};
function arc(ctx, f, a, r, color, span = 0.9) {
  ctx.save();
  ctx.globalAlpha *= 0.55;
  ctx.strokeStyle = color;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(f.x, f.y, r, a - span, a);
  ctx.stroke();
  ctx.restore();
}

export function drawField(ctx, game, u, f, ground) {
  const paint = (ground ? GROUND : ABOVE)[f.art];
  if (!paint) return;
  ctx.save();
  paint(ctx, u, f, ground ? ease(f.t * 4) : game.time, ease(f.t * 4));
  ctx.restore();
}

// 觉醒开着的时候，站着不动也看得出来：幻影一直站在身边；没有幻影的，身上冒火（剑鬼）或者绕着风（行者）
export function drawAura(ctx, game, u) {
  if (!u.def.time || u.ended || !(u.echo || u.boosts.length)) return;
  const p = game.player,
    t = game.time,
    low = u.left < 1.5 && Math.floor(t * 9) % 2 ? 0.35 : 1; // 快没了会闪
  ctx.save();
  ctx.translate(p.x, p.y);
  if (u.echo) {
    const sprite = dashSilhouette(game, u.color),
      n = u.echo.count;
    for (let i = 0; i < n; i++) {
      const side = n > 1 ? i / (n - 1) - 0.5 : 0.4,
        a = p.aimAngle + Math.PI + side * 3.6,
        d = 92 + Math.sin(t * 3 + i * 2) * 5; // 站在身后和两侧，彼此看得开
      ctx.globalAlpha = (0.34 + 0.1 * Math.sin(t * 5 + i)) * low;
      ctx.drawImage(sprite, Math.cos(a) * d - 192, Math.sin(a) * d * 0.7 - 192, 384, 384);
    }
  } else if (u.hero === "shura") {
    ctx.globalAlpha = 0.72 * low;
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 8.5,
        h = (34 + 20 * Math.sin(t * 10 + i * 1.9)) * (1 - Math.abs(i - 4) * 0.11),
        bend = Math.sin(t * 7 + i) * 6;
      ctx.save();
      ctx.translate(x, 26);
      ink(ctx, `M-9 2Q-8 ${-h * 0.55} ${bend} ${-h - 14}Q5 ${-h * 0.5} 9 2Z`, i % 2 ? "#ff3b6b" : "#c81e46", INK, 1.6);
      ink(ctx, `M-4 1Q-3 ${-h * 0.35} ${bend * 0.5} ${-h * 0.62}Q3 ${-h * 0.3} 4 1Z`, "#ffb36b");
      ctx.restore();
    }
  } else {
    ctx.globalAlpha = 0.8 * low;
    ctx.lineCap = "round";
    ctx.scale(1, 0.55);
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + (i * TAU) / 3,
        r = 40 + i * 7;
      ctx.strokeStyle = i === 1 ? "#ffffff" : u.color;
      ctx.lineWidth = 4 - i;
      ctx.beginPath();
      ctx.arc(0, 30, r, a, a + 1.5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// 从脚下冒出来的镰刃和冰刺
export function drawSprouts(ctx, game, u) {
  for (const s of u.sprouts) {
    const k = s.spike ? ease(s.t * 6) : Math.sin(Math.min(1, s.t / s.life) * Math.PI);
    ctx.save();
    ctx.translate(s.x, s.y + 12);
    ctx.scale(1, k);
    if (s.spike) {
      ink(ctx, "M-26 8L-15 -34L-6 -12L3 -62L13 -16L23 -38L30 8Z", "#7dd3fc", INK, 2.4);
      ink(ctx, "M-6 2L3 -58L6 2Z", "#e0f7ff");
    } else art(ctx, "scythe", 0, -8, -1.9, 1.5, game.time, u.color);
    ctx.restore();
  }
}

// 地上先有圈，天上的东西越来越近
export function drawFalls(ctx, game, u, ground) {
  for (const f of u.falls) {
    const k = 1 - f.t / f.total;
    ctx.save();
    if (ground && f.radius < 100) {
      // 一大片小的：只在快落下来的时候点一下，不然全是圈
      if (f.t < 0.5) {
        ctx.globalAlpha *= 0.75 * (1 - f.t / 0.5);
        ctx.translate(f.x, f.y);
        ctx.scale(1, 0.5);
        ring(ctx, 0, 0, f.radius * (0.4 + f.t), "#bae6fd", 3);
      }
    } else if (ground) {
      ctx.globalAlpha *= 0.12;
      ctx.fillStyle = u.color;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius * ease(k), 0, TAU);
      ctx.fill();
      ctx.globalAlpha /= 0.12;
      ring(ctx, f.x, f.y, f.radius, u.color, 2.6);
      ring(ctx, f.x, f.y, f.radius * ease(k), u.color, 1.6, [10, 10], game.time * 30);
    } else if (f.art && f.t < 0.3) {
      const up = (f.t / 0.3) * 420,
        big = f.art === "anchor";
      art(ctx, f.art, f.x, f.y - up, Math.PI / 2, big ? 4 : 1.7, game.time, "#dff4ff", big ? -46 : -44);
    }
    ctx.restore();
  }
}

// ---------- 放招那一瞬 ----------
// 全场压暗，只留主角；一条斜带扫过，里面是角色的眼神和招名
export function drawCutIn(ctx, w, h, game, applyCam) {
  const u = game.player.ult,
    k = Math.min(1, u.t / u.intro),
    inn = ease(u.t / SHOW.enter),
    out = Math.max(0, Math.min(1, 1 - (u.intro - u.t) / SHOW.leave));
  ctx.save();
  ctx.globalAlpha = (game.vfx.soft ? 0.45 : 0.68) * inn * (1 - out);
  ctx.fillStyle = "#04050d";
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  ctx.save();
  applyCam(ctx);
  drawRonin(ctx, game, false, false);
  ctx.restore();
  const tall = h * 0.27 * (1 - out),
    top = h * 0.63 + (h * 0.27 - tall) / 2,
    lean = h * 0.075,
    slide = (1 - inn) * w * 0.7;
  const band = (dx, grow) => {
    ctx.beginPath();
    ctx.moveTo(-20 + dx, top + lean - grow);
    ctx.lineTo(w + 20 + dx, top - lean - grow);
    ctx.lineTo(w + 20 + dx, top + tall - lean + grow);
    ctx.lineTo(-20 + dx, top + tall + lean + grow);
    ctx.closePath();
  };
  ctx.fillStyle = "#ffffff";
  band(-slide, 5);
  ctx.fill();
  ctx.fillStyle = u.color;
  band(slide, 2);
  ctx.fill();
  ctx.save();
  band(0, -2);
  ctx.clip();
  ctx.fillStyle = "#0b0f1e";
  ctx.fillRect(0, 0, w * inn, h);
  if (u.face?.complete && u.face.naturalWidth) {
    // 只取眼睛那一段，放得很大，右边斜着收掉
    const wide = w * 0.54,
      high = wide * 0.52,
      x = -w * 0.03 - slide * 0.4 + k * 26,
      right = x + wide - w * 0.035,
      y0 = top - lean,
      y1 = top + tall + lean;
    const edge = shift => {
      ctx.beginPath();
      ctx.moveTo(-20, y0);
      ctx.lineTo(right + shift + w * 0.03, y0);
      ctx.lineTo(right + shift - w * 0.03, y1);
      ctx.lineTo(-20, y1);
      ctx.closePath();
    };
    ctx.fillStyle = "#ffffff";
    edge(w * 0.012);
    ctx.fill();
    ctx.fillStyle = u.color;
    edge(w * 0.009);
    ctx.fill();
    edge(0);
    ctx.clip();
    ctx.drawImage(u.face, 30, 46, 440, 229, x, top + tall / 2 - high * 0.52, wide, high);
  }
  ctx.restore();
  if (tall > 4) {
    ctx.save();
    ctx.translate(w * 0.955 + slide * 0.5 - k * 18, top + tall * 0.56);
    ctx.transform(1, -0.09, -0.16, 1, 0, 0);
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.strokeStyle = INK;
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${Math.round(h * 0.125)}px ${FONT}`;
    ctx.lineWidth = h * 0.018;
    ctx.strokeText(u.def.name, 0, 0);
    ctx.fillText(u.def.name, 0, 0);
    ctx.font = `800 ${Math.round(h * 0.03)}px ${FONT}`;
    ctx.fillStyle = u.color;
    ctx.lineWidth = h * 0.008;
    const line = u.first ? `${game.weapon.name} · ${firstHint(u.def)}` : u.half ? `${game.weapon.name} · 一半威力` : game.weapon.name;
    ctx.strokeText(line, 0, -h * 0.088);
    ctx.fillText(line, 0, -h * 0.088);
    ctx.restore();
  }
  ctx.restore();
}
