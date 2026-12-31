// 脚下的圈：居合就绪、接刃增幅、拳劲、吸魂、蓄力、拉弓，都是同一种画法。
// 画在地面层，压在人物下面，不套在身上挡住脸和兵器。从身后往两边合拢，走满就合上，身前留个口给冲刺格和热度条
const SIZE = Object.freeze({ world: { r: 39, drop: 31 }, arena: { r: 28, drop: 22 } }), FLAT = 0.35;
const BACK = -1.5, SWEEP = 2.38, TAU = Math.PI * 2;
const NEAR = 640, FADE = 0.3; // 敌人离这么近才算在打架；多少秒亮起来、淡下去

const isFighting = ({ world, enemies, player: p }) => !world || enemies.some(e => e.alert && e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < NEAR);

// 没在打架就慢慢淡掉，平时走路脚下干干净净。竞技场和道场里一直亮着
const shown = new WeakMap();
function fightAlpha(game) {
  const last = shown.get(game) || { alpha: 0, at: game.time }, step = Math.max(0, Math.min(0.1, game.time - last.at)) / FADE;
  const alpha = Math.max(0, Math.min(1, last.alpha + (isFighting(game) ? step : -step)));
  shown.set(game, { alpha, at: game.time });
  return alpha;
}

// frac：走了多少，0 到 1。dots：绕着圈转的小点有几个。always：正在蓄力这类，不打架也要看得见
export function drawFootRing(ctx, game, { frac = 1, color, width = 2.4, dots = 0, always = false }) {
  const alpha = fightAlpha(game), { r, drop } = game.world ? SIZE.world : SIZE.arena, { x, y } = game.player;
  if ((!always && alpha <= 0) || (frac <= 0 && !dots)) return;
  ctx.save();
  ctx.translate(x, y + drop);
  ctx.globalAlpha *= always ? 1 : alpha;
  ctx.strokeStyle = ctx.fillStyle = color;
  for (const [thick, strength] of [[width * 3.4, 0.22], [width, 1]]) { // 底下一层宽的淡光，上面一条实线
    ctx.save(); ctx.lineWidth = thick; ctx.globalAlpha *= strength;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(0, 0, r, r * FLAT, 0, side < 0 ? Math.PI - BACK - SWEEP * frac : BACK, side < 0 ? Math.PI - BACK : BACK + SWEEP * frac); ctx.stroke();
    }
    ctx.restore();
  }
  for (let i = 0; i < dots; i++) {
    const a = game.time * 3.8 + i * TAU / dots;
    ctx.beginPath(); ctx.ellipse(Math.cos(a) * r, Math.sin(a) * r * FLAT, 5, 3.4, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
