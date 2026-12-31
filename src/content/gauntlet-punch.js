// 重拳的右键：蓄力重拳。左键打中人攒拳劲，右键一口气打出去：三格击退、六格碎甲、十格轰飞一整排。攒满了不会自己放，什么时候打由玩家定。
// 打在正在出手的敌人身上算看破
import { hitGuard } from "../finisher.js";
import { pressing, isFacing, strikeFront, rightSpeed } from "./right-click.js";

export const PUNCH = Object.freeze({
  gap: 0.35, step: 260,
  tiers: Object.freeze([
    Object.freeze({ ki: 3, name: "击退", reach: 104, arc: 0.95, damage: 58, push: 980, stun: 0.5 }),
    Object.freeze({ ki: 6, name: "碎甲", reach: 122, arc: 1.05, damage: 112, push: 760, stun: 0.95, shatter: true }),
    Object.freeze({ ki: 10, name: "轰飞", reach: 122, arc: 1.05, damage: 60, push: 900, stun: 0.6, wave: true }),
  ]),
});
const ORANGE = "#fb923c", GOLD = "#f5c451";
export const tierOf = ki => PUNCH.tiers.findLast(o => ki >= o.ki) || null;

// blast：满十格时放出去的冲击波，会把拳劲清零
export function pressPunch(game, fury, blast) {
  const p = game.player, { wait, off, dummy } = pressing(game), tier = tierOf(fury.ki);
  if (wait || p.slashSwingTimer > 0.1) return false;
  if (off) return true;
  if (dummy) { swing(game, PUNCH.tiers[0]); game.world.lesson.countered(); return true; }
  if (!tier) {
    game.audio.playParryWhiff();
    game.vfx.addText(p.x, p.y - 46, `拳劲 ${fury.ki}/${PUNCH.tiers[0].ki}`, ORANGE, 16, -34, 0.6);
    return true;
  }
  swing(game, tier);
  if (tier.wave) blast(); else fury.ki -= tier.ki;
  fury.inWaveDmg = true; // 重拳自己打中的不算攒劲
  try {
    if (tier.shatter) for (const e of game.enemies.filter(e => e.hp > 0 && isFacing(p, e, tier.reach, tier.arc))) hitGuard(game, e, "heavy");
    strikeFront(game, { ...tier, damage: tier.damage * rightSpeed(p) }); // 没有冷却可以缩短，就让它更疼
  } finally { fury.inWaveDmg = false; }
  return true;
}

function swing(game, tier) {
  const p = game.player, a = p.aimAngle, x = p.x + Math.cos(a) * 40, y = p.y + Math.sin(a) * 40, big = tier.ki >= 6;
  p.slashSwingTimer = 0.26; p.slashCd = Math.max(p.slashCd, PUNCH.gap);
  p.vx += Math.cos(a) * PUNCH.step; p.vy += Math.sin(a) * PUNCH.step;
  game.vfx.addSlash({ x, y, angle: a, arc: big ? 2.1 : 1.5, radius: tier.reach * 0.86, dir: 1, color: big ? GOLD : ORANGE, core: "#ffffff", width: big ? 40 : 30, life: 0.2 });
  game.vfx.addRing(x, y, tier.reach * 0.7, big ? GOLD : ORANGE, big ? 8 : 5, 0.24);
  game.vfx.spawnSparks(x, y, big ? 26 : 14, GOLD, a, 0.9, 180, 520);
  game.vfx.addShake(big ? 13 : 8, Math.cos(a), Math.sin(a));
  game.hitstop = Math.max(game.hitstop, big ? 0.06 : 0.035);
  if (big) game.audio.playQuake(1); else game.audio.playWallSlam();
}

export function punchStatus({ player: { gauntletFury: s } }) {
  if (!s || s.ki < 1) return null;
  const tier = tierOf(s.ki);
  return { icon: "clash", label: tier ? tier.name : "拳劲", frac: s.ki / s.maxKi, bright: s.ki >= s.maxKi };
}
