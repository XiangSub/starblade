// 炎狱：玩的是位置。末击打中的地方留一枚火种，最多三枚；右键打中人，离他最近的那枚炸开，震开旁边的小怪；放大招时一起炸。
// 先想好火种放哪，再把人打过去。代价是身板脆，挨打更疼。怎么留、留多久、什么时候引，见 magic.js
import { ink } from "../../combat-art.js";
import { random } from "../../rng.js";
import { addSpell, inRound, reachable, scorch, share, show, take } from "./magic.js";

export const FIRE = Object.freeze({ radius: 90, times: 1, push: 360, stun: 0.35 }); // 炸多大一圈；伤害是几下普通左键
const INK = "#050817", FLAME = "#ff7a2e", CORE = "#ffd166", HEART = "#fff6d8", CHAR = "#151a2c";
const BOOM = 0.42, GROW = 0.14, FADE = 1;
const OUTER = "M0 -31C6 -22 14 -16 13 -4C12 6 6 9 0 9C-6 9 -12 5 -13 -5C-13 -12 -7 -15 -6 -22C-3 -20 -1 -25 0 -31Z", INNER = "M1 -17C5 -11 7.5 -7 6.5 -1C5.6 4.6 3 6 0 6C-4 6 -6.6 3.6 -6.4 -2C-6.4 -7 -1 -10 1 -17Z";
const FLAT = 0.64, TONGUES = 15, LICKS = 5;

// 右键打中的每个人，各点着离他最近的那枚
function right(game, s, foes) {
  const lit = [...new Set(foes.map(e => reachable(s, e)[0]?.id).filter(Boolean))];
  return lit.length ? lit.flatMap(id => burst(game, take(s, id))) : null;
}

function burst(game, seed) {
  const hits = inRound(game, seed, FIRE.radius);
  show(game, { x: seed.x, y: seed.y, life: BOOM, turn: random() * 0.6 });
  for (const e of hits) scorch(game, e, { ...FIRE, times: FIRE.times * share([seed]), angle: Math.atan2(e.y - seed.y, e.x - seed.x) });
  game.audio.playBarrelBoom();
  game.vfx.addShake(5);
  return hits;
}

// ---------- 画面：带黑边的平涂火苗，不发光。脚下一块焦痕，快灭时缩下去 ----------
function drawSeed(g, { x, y, born, left, lean, echo }, time) {
  const k = Math.min(1, (time - born) / GROW, left / FADE) * (echo ? 0.7 : 1), sway = Math.sin(time * 9 + lean) * 0.12, tall = 1 + Math.sin(time * 13 + lean) * 0.07;
  g.save(); g.translate(x, y);
  g.fillStyle = CHAR; g.beginPath(); g.ellipse(0, 5, 21, 9.5, 0, 0, Math.PI * 2); g.fill();
  g.scale(Math.max(0.05, k), Math.max(0.05, k * tall)); g.transform(1, 0, sway, 1, 0, 0);
  ink(g, OUTER, FLAME, INK, 2.8); ink(g, INNER, CORE);
  g.fillStyle = HEART; g.beginPath(); g.ellipse(0.4, 1.4, 2.8, 3.6, 0, 0, Math.PI * 2); g.fill();
  g.restore();
}

// 一圈火舌的外缘：尖的、往一边卷，俯视角下是扁的
function crown(g, far, deep, turn) {
  for (let i = 0; i <= TONGUES; i++) {
    const a = turn + (i / TONGUES) * Math.PI * 2, tip = far * (i % 2 ? 1 : 0.84), mid = a + Math.PI / TONGUES * 0.15;
    if (!i) { g.moveTo(Math.cos(a) * tip, Math.sin(a) * tip * FLAT); continue; }
    const back = a - Math.PI / TONGUES * 0.9;
    g.quadraticCurveTo(Math.cos(back) * far * deep, Math.sin(back) * far * deep * FLAT, Math.cos(mid) * tip, Math.sin(mid) * tip * FLAT);
  }
  g.closePath();
}

// 贴着地面滚出去的一圈火浪，中间烧空；画在人的脚下，不挡人
function drawWave(g, { x, y, turn }, k) {
  const far = (0.36 + 0.68 * (1 - (1 - k) ** 2.4)) * FIRE.radius, hole = Math.max(0, k * 1.35 - 0.2);
  g.save(); g.translate(x, y); g.lineJoin = "round";
  g.globalAlpha *= 0.6 * (1 - k); g.fillStyle = CHAR; g.beginPath(); g.ellipse(0, 0, FIRE.radius * 0.95, FIRE.radius * 0.95 * FLAT, 0, 0, Math.PI * 2); g.fill();
  g.globalAlpha = Math.min(1, (1 - k) * 3);
  for (const [size, color, line] of [[1, FLAME, 4], [0.8, CORE, 0], [0.55, HEART, 0]]) {
    const inner = far * Math.min(size * 0.96, hole);
    if (inner >= far * size * 0.94) continue;
    g.beginPath(); crown(g, far * size, 0.72, turn + size);
    if (inner > 2) { g.moveTo(inner, 0); g.ellipse(0, 0, inner, inner * FLAT, 0, 0, Math.PI * 2, true); }
    if (line) { g.strokeStyle = INK; g.lineWidth = line; g.stroke(); }
    g.fillStyle = color; g.fill("evenodd");
  }
  g.restore();
}

// 火浪边上蹿起来的几朵小火苗，一边往上飘一边缩
function drawLicks(g, { x, y, turn }, k) {
  for (let i = 0; i < LICKS; i++) {
    const a = turn + (i / LICKS) * Math.PI * 2, far = FIRE.radius * (0.42 + 0.5 * k), size = (i % 2 ? 0.62 : 0.85) * Math.sin(Math.min(1, k * 1.6 + 0.25) * Math.PI);
    if (size < 0.08) continue;
    g.save(); g.translate(x + Math.cos(a) * far, y + Math.sin(a) * far * FLAT - k * 26); g.scale(size, size * 1.15);
    ink(g, OUTER, FLAME, INK, 3); ink(g, INNER, CORE);
    g.restore();
  }
}

addSpell({ id: "fire", spark: CORE, right, ult: burst, drawSeed, under: drawWave, over: drawLicks });
