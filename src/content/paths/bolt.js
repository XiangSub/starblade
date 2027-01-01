// 雷霆：玩的是连线。末击打中的地方插一根雷桩，最多三根；右键打中人，雷从他身上连到每根桩，线上的敌人都挨一下；放大招时每根桩落一道雷。
// 桩插在人群两边，再把中间那个打中，一条线穿过去。墙挡得住雷。怎么插、留多久、什么时候引，见 magic.js
import { ink } from "../../combat-art.js";
import { random } from "../../rng.js";
import { addSpell, inRound, reachable, scorch, share, show, take } from "./magic.js";

export const BOLT = Object.freeze({
  wide: 24, times: 0.6, push: 40, stun: 0.5, // 线有多粗；一条线打几下普通左键；同一次引，一个人只挨一下
  radius: 80, strike: 1, // 大招落下来的那道雷：多大一圈、几下普通左键
});
const INK = "#050817", VOLT = "#ffe14d", PALE = "#fffbe0", IRON = "#4b5b78", IRON_HI = "#9fb4d6", DARK = "#151a2c";
const ARC = 0.24, FALL = 0.3, GROW = 0.12, FADE = 0.8, SEGMENT = 26, SKY = 330, TIP = 40, FLAT = 0.64;

// 一段折来折去的雷。两头钉死，中间乱跳
function jag(from, to, wild = 11) {
  const long = Math.hypot(to.x - from.x, to.y - from.y), n = Math.max(2, Math.round(long / SEGMENT)), side = Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2;
  return Array.from({ length: n + 1 }, (_, i) => { const k = i / n, off = i && i < n ? (random() - 0.5) * 2 * wild : 0; return [from.x + (to.x - from.x) * k + Math.cos(side) * off, from.y + (to.y - from.y) * k + Math.sin(side) * off]; });
}
const offLine = (e, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((e.x - a.x) * dx + (e.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(e.x - a.x - dx * k, e.y - a.y - dy * k); };

// 从打中的第一个人身上，连到每根看得见的桩
function right(game, s, foes) {
  const from = foes[0], { map } = game.world, rods = reachable(s, from).filter(o => map.sight(from.x, from.y, o.x, o.y));
  if (!rods.length) return null;
  const hits = game.enemies.filter(e => e.hp > 0 && rods.some(o => offLine(e, from, o) <= BOLT.wide + e.r));
  for (const rod of rods) take(s, rod.id);
  show(game, { life: ARC, ends: rods.map(({ x, y }) => ({ x, y })), lines: rods.map(o => [0, 1].map(() => jag({ x: from.x, y: from.y - 8 }, { x: o.x, y: o.y - TIP }))) });
  for (const e of hits) scorch(game, e, { ...BOLT, times: BOLT.times * share(rods), angle: Math.atan2(e.y - from.y, e.x - from.x) });
  game.audio.playLightning();
  game.vfx.addShake(4);
  return hits;
}

function fall(game, rod) {
  const hits = inRound(game, rod, BOLT.radius);
  show(game, { life: FALL, ends: [{ x: rod.x, y: rod.y }], strike: true, lines: [[0, 1].map(() => jag({ x: rod.x + (random() - 0.5) * 70, y: rod.y - SKY }, rod, 20))] });
  for (const e of hits) scorch(game, e, { ...BOLT, times: BOLT.strike * share([rod]), angle: Math.atan2(e.y - rod.y, e.x - rod.x) });
  game.audio.playLightning();
  game.vfx.addShake(5);
  return hits;
}

// ---------- 画面：细铁桩带黑边，雷是一道带黑边的折线，只亮一瞬，不发光 ----------
function drawRod(g, { x, y, born, left, lean, echo }, time) {
  const k = Math.min(1, (time - born) / GROW), sink = Math.max(0, 1 - left / FADE), buzz = Math.floor(time * 14 + lean) % 3;
  g.save(); g.translate(x, y); g.scale(...(echo ? [0.9, 0.9] : [1.25, 1.25]));
  g.fillStyle = DARK; g.beginPath(); g.ellipse(0, 4, 15, 6.5, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.rect(-30, -70, 60, 76); g.clip(); // 快没了的时候往地里沉
  g.translate(0, (1 - k) * -46 + sink * 44); g.rotate(Math.sin(lean) * 0.1);
  ink(g, "M-4 6L-3 -24L0 -37L3 -24L4 6Z", IRON, INK, 2.6); ink(g, "M-1.6 4L-1 -24L0 -33L0.6 4Z", IRON_HI);
  ink(g, "M-7 -22H7V-17H-7ZM-6 -12H6V-7H-6Z", VOLT, INK, 2);
  if (buzz) ink(g, buzz === 1 ? "M2 -36L9 -43L8 -37L15 -41" : "M-2 -36L-8 -44L-8 -37L-15 -39", null, PALE, 2);
  g.restore();
}

function trace(g, points) { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); }
function drawArc(g, { lines, ends, strike }, k) {
  const thin = 1 - k;
  g.save(); g.lineJoin = "miter"; g.lineCap = "round"; g.globalAlpha *= Math.min(1, thin * 2.2);
  for (const pair of lines) {
    const points = pair[k < 0.45 ? 0 : 1]; // 中途跳一下
    for (const [color, width] of [[INK, 11], [VOLT, 6.4], [PALE, 2.6]]) { trace(g, points); g.strokeStyle = color; g.lineWidth = width * (strike ? 1.5 : 1) * (0.35 + thin * 0.65); g.stroke(); }
  }
  for (const { x, y } of ends) { // 连到的地方迸几根短刺
    g.save(); g.translate(x, y - (strike ? 2 : TIP)); g.scale(1, strike ? FLAT : 1);
    for (let i = 0; i < 6; i++) { g.save(); g.rotate((i / 6) * Math.PI * 2 + 0.4); ink(g, `M${8 + k * 14} ${-3.4 * thin}L${(strike ? 46 : 24) + k * 10} 0L${8 + k * 14} ${3.4 * thin}Z`, VOLT, INK, 2); g.restore(); }
    g.restore();
  }
  g.restore();
}
// 落雷脚下的一圈焦痕
function drawBurn(g, { ends, strike }, k) {
  if (!strike) return;
  g.save(); g.globalAlpha *= 0.6 * (1 - k); g.fillStyle = DARK;
  for (const { x, y } of ends) { g.beginPath(); g.ellipse(x, y, BOLT.radius * 0.9, BOLT.radius * 0.9 * FLAT, 0, 0, Math.PI * 2); g.fill(); }
  g.restore();
}

addSpell({ id: "bolt", spark: VOLT, right, ult: fall, drawSeed: drawRod, under: drawBurn, over: drawArc });
