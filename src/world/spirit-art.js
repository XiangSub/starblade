// 角色被动画在身上：行者攒几层剑意，背后就浮几道剑光；剑鬼的战意是肩上的火，越高越旺。
// 画在人物这一层，不是泛光层：泛光在人物底下，会被身子盖住，等于没画。霜月影的霜印在敌人身上，不在这里
import { ink } from "../combat-art.js";
import { SPIRIT } from "../game/spirit.js";

const CYAN = "#38f2ff", RED = "#ff3b6b", EMBER = "#ffb347", WHITE = "#ffffff", BLACK = "#050817";
const BLADE = "M0 -11L2.6 -1L0 9L-2.6 -1Z", CORE = "M0 -7L1 -1L0 5L-1 -1Z";
const FAN = { x: -7, y: -15, radius: 25, from: -2.75, step: 0.42 }; // 在背后张开的扇形，一格一道
const FLAMES = [[-22, -10, 0.85], [-13, -20, 1.15], [-3, -30, 1.35], [8, -28, 1.05], [16, -18, 0.7]]; // 从背后烧到头顶的几处火：x、y、大小

function blades(g, n, t) {
  const full = n >= SPIRIT.kage.max;
  for (let i = 0; i < n; i++) {
    const a = FAN.from + i * FAN.step, sway = Math.sin(t * 3 + i * 1.3) * 1.4;
    g.save();
    g.translate(FAN.x + Math.cos(a) * (FAN.radius + sway), FAN.y + Math.sin(a) * (FAN.radius + sway));
    g.rotate(a + Math.PI / 2);
    if (full) g.scale(1.25, 1.25 + 0.12 * Math.sin(t * 12));
    ink(g, BLADE, full ? WHITE : CYAN, full ? CYAN : BLACK, full ? 2 : 1.4);
    if (!full) ink(g, CORE, WHITE);
    g.restore();
  }
}

// 一条火舌。形状每帧都在变，直接画，不能走 ink()：ink 会把每个新形状永远记住
function tongue(g, x, y, wide, tall, lean, k, fill, stroke) {
  g.beginPath();
  g.moveTo(x - wide * k, y);
  g.quadraticCurveTo(x - wide * k * 0.6 + lean * 0.4, y - tall * k * 0.55, x + lean * k, y - tall * k);
  g.quadraticCurveTo(x + wide * k * 0.9 + lean * 0.3, y - tall * k * 0.45, x + wide * k, y);
  g.closePath();
  g.fillStyle = fill; g.fill();
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.4; g.stroke(); }
}

function fire(g, fury, t) {
  for (const [i, [x, y, size]] of FLAMES.entries()) {
    const lick = 0.8 + 0.2 * Math.sin(t * 13 + i * 2.1), tall = 34 * size * fury * lick, wide = 8.5 * size * (0.4 + 0.6 * fury), lean = -5 * fury - 2 * Math.sin(t * 9 + i);
    if (tall < 2) continue;
    tongue(g, x, y, wide, tall, lean, 1, RED, BLACK);
    tongue(g, x, y, wide, tall, lean, 0.55, fury > 0.75 ? "#fff2c2" : EMBER);
  }
}

// 在披风后面画，人物坐标系，朝右为正
export function drawSpirit(g, p, heroId, t) {
  const s = p.spirit;
  if (!s) return;
  if (heroId === "kage" && s.n > 0) blades(g, s.n, t);
  else if (heroId === "shura" && s.fury > 0.08) fire(g, s.fury, t);
}
