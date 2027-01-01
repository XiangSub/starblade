// 「定军」立起来的盾墙：就是手里那面镇岳巨盾，五面并排插进地里，只露出上面一大半，比主角还矮一点。
// 谁站在墙前面，那一面就画在他身后；谁在墙后面被挡到，那一面就变淡。首领抬手、主角在哪，随时看得见
import { ink } from "../../combat-art.js";
import { WEAPON_ART } from "../../world/hero-weapons.js";

const INK = "#070914", EARTH = "#4a5570", EARTH_HI = "#77839f";
export const RAMPART_ART = Object.freeze({
  slots: Object.freeze([-2, -1, 0, 1, 2]), step: 0.4, // 五面盾隔多远：墙半宽的几成
  scale: 0.92, foot: 24, sunk: 12, tall: 60, // 盾多大；脚下那块地在哪；埋进去多深；露出来多高
  thin: 1.6, wide: 2.05, // 侧着看多窄，正着看多宽（横向放大几倍）
  drop: 90, // 从多高砸下来
  faded: 0.36, soft: 26, // 挡到人时淡到多少；压进来多少才淡到底
  bossTall: 130, tallBy: 2.6, // 首领、别的敌人从中心往上大约多高
});
const HALF = 16, CENTER = 13; // 盾在自己那张画里半宽多少、中线在哪

const clamp01 = v => Math.max(0, Math.min(1, v));
const widthOf = f => RAMPART_ART.thin + (RAMPART_ART.wide - RAMPART_ART.thin) * Math.abs(Math.sin(f.aim));

// 五面盾各站在哪，从远到近排好
export const rampartSlots = f => RAMPART_ART.slots.map(i => ({ x: f.x - Math.sin(f.aim) * i * f.radius * RAMPART_ART.step, y: f.y + Math.cos(f.aim) * i * f.radius * RAMPART_ART.step })).sort((a, b) => a.y - b.y);

const bodies = game => [
  { x: game.player.x, y: game.player.y, r: 24, tall: 48 },
  ...game.enemies.filter(e => e.hp > 0).map(e => ({ x: e.x, y: e.y, r: e.r * 1.2, tall: e.isBoss ? RAMPART_ART.bossTall : e.r * RAMPART_ART.tallBy })),
];

// 这面盾和人叠了多少。front：人站在盾前面（更靠下）
export function rampartCover(game, f, slot) {
  const half = HALF * widthOf(f) * RAMPART_ART.scale, top = slot.y + RAMPART_ART.foot - RAMPART_ART.tall;
  let front = false, hidden = 0;
  for (const o of bodies(game)) {
    const side = half + o.r - Math.abs(o.x - slot.x);
    if (side <= 0) continue;
    if (o.y > slot.y) front ||= o.y - o.tall < slot.y + RAMPART_ART.foot;
    else hidden = Math.max(hidden, Math.min(side, o.y + RAMPART_ART.foot - top));
  }
  return { front, alpha: 1 - (1 - RAMPART_ART.faded) * clamp01(hidden / RAMPART_ART.soft) };
}

function drawShield(ctx, game, u, f, slot, open) {
  const back = Math.sin(f.aim) < -0.5, side = Math.cos(f.aim) < 0 ? -1 : 1, size = RAMPART_ART.scale, wide = widthOf(f);
  ctx.save();
  ctx.translate(slot.x, slot.y + RAMPART_ART.foot);
  ctx.save();
  ctx.beginPath(); ctx.rect(-90, -260, 180, 262); ctx.clip(); // 地面以下的看不见
  ctx.translate(0, RAMPART_ART.sunk - 38 * size - (1 - open) * RAMPART_ART.drop);
  ctx.scale(size * wide * side, size);
  ctx.translate(-CENTER, 0);
  WEAPON_ART.bulwark(ctx, game.time, u.color, { back });
  ctx.restore();
  if (open > 0.9) { // 插进去的地方，地砖翘起来几块
    const w = HALF * wide * size;
    ctx.scale(w / 20, 1);
    ink(ctx, "M-25 1L-17 -8L-9 -3L-11 5L-20 7Z", EARTH, INK, 2); ink(ctx, "M-22 0L-17 -6L-11 -2.4Z", EARTH_HI);
    ink(ctx, "M9 -2L16 -7L25 0L19 7L10 5Z", EARTH, INK, 2); ink(ctx, "M11 -2L16 -5.4L21 -1Z", EARTH_HI);
    ink(ctx, "M-9 1L-1 -4L8 0L6 6L-6 6Z", EARTH, INK, 2);
  }
  ctx.restore();
}

/** ground：画在人后面的那一层。每面盾只在一层里画一次 */
export function drawRampart(ctx, game, u, f, ground, open) {
  for (const slot of rampartSlots(f)) {
    if (ground) { ctx.save(); ctx.globalAlpha *= 0.5 * open; ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(slot.x, slot.y + RAMPART_ART.foot + 2, HALF * widthOf(f) * 1.25, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    const { front, alpha } = rampartCover(game, f, slot);
    if (front !== ground) continue;
    ctx.save(); ctx.globalAlpha *= alpha;
    drawShield(ctx, game, u, f, slot, open);
    ctx.restore();
  }
}
