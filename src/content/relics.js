// 遗物：同时只戴一件，每件只改一个按键，好处和代价一起来。东西写在 src/world/gear.js 的装备表里，这里是它们做的事。
// 不改主角的属性，用到的时候才看现在戴着哪件，所以脱下马上就没了，也不会叠两遍。只在冒险里有用
import { hitGuard } from "../finisher.js";

export const GRAVITY = Object.freeze({
  radius: 95, push: 520, stun: 0.3, // 冲刺落地震多大一圈、推多远、晕多久
  run: 1.6, // 代价：打架时跑步耗体力的倍数。另一个代价是落地就站住，不再顺势滑一段
  shake: 5,
});
export const CORE = Object.freeze({ need: 50, power: 0.5 }); // 逆流星核：攒到多少就能放 Q，没攒满时只有几成
const DUST = "#8ea6c4";

export const wears = ({ world }, id) => !!world?.active && world.gear?.getEquipped().relic.id === id;
// 要攒到多少才放得出 Q
export const ultNeed = game => (wears(game, "relic_star") ? CORE.need : 100);
export const runCost = game => (wears(game, "relic_gravity") ? GRAVITY.run : 1);

// 冲刺刚停下。返回 true 表示站住了，不滑
export function landDash(game) {
  const p = game.player, w = game.world;
  if (!wears(game, "relic_gravity") || w.hop || w.abyssFall?.playerFall) return false;
  for (const e of game.enemies) {
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (e.hp <= 0 || d > GRAVITY.radius + e.r || (e.post && !e.alert) || !w.map.sight(p.x, p.y, e.x, e.y)) continue; // 没发现你的守卫不会被震醒，墙后面的震不到
    hitGuard(game, e, "light");
    if (e.isBoss || e.elite || e.knockImmune) continue;
    e.vx += (dx / d) * GRAVITY.push;
    e.vy += (dy / d) * GRAVITY.push;
    e.stunTimer = Math.max(e.stunTimer || 0, GRAVITY.stun);
  }
  game.marks.ripple(p.x, p.y + 12, GRAVITY.radius);
  game.vfx.spawnSparks(p.x, p.y + 14, 10, DUST, null, Math.PI * 2, 120, 300);
  game.vfx.addShake(GRAVITY.shake);
  game.audio.playQuake(0);
  return true;
}
