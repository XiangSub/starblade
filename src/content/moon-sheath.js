// 残月刀鞘：连招最后一刀砍过的地方留一道月牙，过一会在原地再砍一次。代价是收刀慢；一冲刺、一换兵器，那一刀就没了。
// 弓没有连招，踩准满弦补一支月光箭；链锯锯满一秒，松手时补。补的那刀带 phantom，不算末击，不会再引出下一刀
import { reachMult } from "./reach.js";
import { wears } from "./relics.js";

export const MOON = Object.freeze({
  wait: 0.4, cut: 0.4, // 过多久补、补几成
  slow: 1.3, // 代价：收刀要多久的倍数
  drag: 1.2, // 弓和链锯没有收刀，改成这么久之内拉弓、升温慢同样多
  saw: 1, // 链锯锯满多少秒才算
  arrow: 1500, arrowLife: 0.24,
  shake: 3,
  least: 104, // 末击会把人打退，补的那刀至少这么长，不然短兵器总是补空；月牙也画这么长
});
const LIGHT = "#cfdcff", WHITE = "#ffffff", ID = "relic_moon";
const WIDEST = 2.5; // 转一整圈的兵器，月牙也只画这么宽

const isLine = weapon => weapon.style === "lance";
export const dropMoon = game => { game.moon = { cut: null, dragUntil: -Infinity, sawn: 0 }; };
// 拉弓和链锯升温的快慢，平时是 1
export const moonDrag = game => (game.time < (game.moon?.dragUntil ?? -Infinity) ? 1 / MOON.slow : 1);

function hang(game, more) {
  const p = game.player;
  game.moon = { sawn: 0, dragUntil: game.time + MOON.drag, cut: { x: p.x, y: p.y, aim: p.aimAngle, from: game.time, weapon: game.weapon, map: game.world.map, ...more } };
}

export function hookMoon(game) {
  const { events } = game;
  dropMoon(game);
  for (const name of ["start", "title"]) events.on(name, () => dropMoon(game));
  events.on("slash", ({ player: p, weapon: w, attack, radius }) => {
    if (!attack.isHeavy || !wears(game, ID)) return;
    p.slashCd *= MOON.slow;
    if (attack.shot) { hang(game, { aim: attack.aim, radius: w.heavyRange, arrow: true, damage: w.heavyDmg * p.dmgMult * p.critMult }); return; } // 枪没有刀痕，补一发月光弹
    hang(game, { aim: attack.aim, radius: Math.max(MOON.least, radius), arc: w.heavyArc * (attack.arcMult || 1), damage: w.heavyDmg * p.dmgMult * p.critMult * attack.damageMult }); // 末击一定暴击，四成按暴击算
  });
  events.on("bow:perfect", ({ player: p, weapon: w, shot }) => {
    if (wears(game, ID)) hang(game, { aim: shot.arrow.angle, radius: w.heavyRange, arrow: true, damage: w.heavyDmg * p.dmgMult });
  });
  events.on("step", () => step(game));
  events.on("draw", ({ ctx, isBloom }) => { if (game.moon.cut) drawMoon(ctx, game, game.moon.cut, isBloom); });
}

function step(game) {
  const { player: p, weapon: w, moon } = game;
  if (!p || !wears(game, ID) || game.world.down > 0) { if (moon.cut) dropMoon(game); return; }
  if (p.chainsawSawing) game.moon = { ...moon, sawn: p.chainsawState?.grindTime ?? 0 };
  else if (moon.sawn >= MOON.saw && w.id === "chainsaw") hang(game, { radius: w.heavyRange * reachMult(p), arc: w.heavyArc, damage: w.heavyDmg * p.dmgMult * p.critMult });
  else if (moon.sawn) game.moon = { ...moon, sawn: 0 };
  const { cut } = game.moon;
  if (!cut) return;
  if (cut.weapon !== w || cut.map !== game.world.map) { dropMoon(game); return; }
  if (game.time - cut.from < MOON.wait) return;
  game.moon = { ...game.moon, cut: null };
  strike(game, cut);
}

function strike(game, { x, y, aim, radius, arc, weapon, arrow, damage }) {
  const dmg = Math.max(1, Math.round(damage * MOON.cut)), ux = Math.cos(aim), uy = Math.sin(aim), line = isLine(weapon);
  game.audio.playSlash(1, 0, weapon.style, { x: x + ux * 60, y: y + uy * 60 });
  if (arrow) {
    game.bullets.push({ x: x + ux * 24, y: y + uy * 24, vx: ux * MOON.arrow, vy: uy * MOON.arrow, r: 9, dmg, color: LIGHT, friendly: true, pierce: true, hitSet: new Set(), life: MOON.arrowLife, angle: aim, isWave: true, cause: { phantom: true, relic: true, angle: aim } });
    return;
  }
  if (line) game.vfx.addBeam(x + ux * 18, y + uy * 18, x + ux * radius, y + uy * radius, LIGHT, 20, 0.2);
  else game.vfx.addSlash({ x: x + ux * 14, y: y + uy * 14, angle: aim, arc, radius: Math.max(1, radius - 14), dir: -1, color: LIGHT, core: WHITE, width: 26, life: 0.22 });
  const foes = game.enemies.filter(e => e.hp > 0 && game._pointInAttack(e.x, e.y, e.r, x, y, aim, radius, arc, line));
  for (const e of foes) game.damageEnemy(e, dmg, false, 0, 0, false, false, { phantom: true, relic: true, angle: aim });
  if (foes.length) game.vfx.addShake(MOON.shake, ux, uy);
}

// 停在半空的月牙，越到时候越亮
function drawMoon(ctx, game, { x, y, aim, from, radius, arc, weapon, arrow }, isBloom) {
  const t = Math.min(1, (game.time - from) / MOON.wait), line = arrow || isLine(weapon);
  ctx.save();
  ctx.translate(x, y); ctx.rotate(aim);
  ctx.globalAlpha = (0.2 + 0.7 * t * t) * (isBloom ? 0.5 : 1);
  ctx.fillStyle = t > 0.85 ? WHITE : LIGHT;
  ctx.beginPath();
  if (line) {
    const end = Math.min(radius, 300);
    ctx.moveTo(26, 0); ctx.quadraticCurveTo(end * 0.5, -5 * t - 2, end, 0); ctx.quadraticCurveTo(end * 0.5, 5 * t + 2, 26, 0);
  } else {
    const half = Math.min(arc, WIDEST) / 2, r = radius * 0.86, tip = [Math.cos(half) * r, Math.sin(half) * r];
    ctx.arc(0, 0, r, -half, half);
    ctx.quadraticCurveTo(r * (1.62 - 0.12 * t), 0, tip[0], -tip[1]);
  }
  ctx.fill();
  ctx.restore();
}
