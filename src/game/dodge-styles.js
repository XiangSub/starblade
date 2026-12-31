// 三个角色各自的闪避。都按空格、都用一段体力；差别在距离、判定，和闪的时候顺带做的事
import { characterStore } from "../characters.js";
import { hitGuard } from "../finisher.js";
import { dropMoon } from "../content/moon-sheath.js";
import { dashSilhouette } from "../world/ronin.js";

// time 冲多久，invuln 无敌多久，slide 冲完的滑行留几成，graze 擦身判定放宽多少
const PLAIN = Object.freeze({ time: 0.18, invuln: 0.24, slide: 1, graze: 0, color: "#38f2ff" });
const STYLES = Object.freeze({
  // 星刃行者：短促侧滑。收得快，擦身判定更宽，闪完马上能出刀
  kage: Object.freeze({ ...PLAIN, time: 0.155, slide: 0.6, graze: 22, quick: true }),
  // 绯红剑鬼：往前猛踏一步。撞开小怪、削首领架势，无敌短一点
  shura: Object.freeze({ ...PLAIN, invuln: 0.16, slide: 0.5, color: "#ff3b6b", shove: Object.freeze({ reach: 30, push: 640, stun: 0.4, damage: 8 }) }),
  // 霜月影：原地留一个分身，小怪先去打分身
  yuki: Object.freeze({ ...PLAIN, color: "#c084fc", decoy: 1.1 }),
});

// 每日试炼用标准属性，怀旧终端保持 1.0 的手感，都不分角色
export const dodgeStyle = game => (game.trial || game.retroV1 ? PLAIN : STYLES[characterStore.getActive().id] || PLAIN);

export function startDodge(game, style) {
  const p = game.player;
  p.shoved = new Set();
  dropMoon(game);
  if (style.quick) p.slashCd = 0;
  if (style.shove) {
    game.vfx.addRing(p.x, p.y, 64, style.color, 5, 0.2);
    game.vfx.addShake(5, p.dashDirX, p.dashDirY);
  }
  if (style.decoy) {
    game.decoys = [
      ...game.decoys.filter(d => !d.quiet), // 同时只留一个
      { quiet: true, color: style.color, silhouette: dashSilhouette(game, style.color), x: p.x, y: p.y, angle: p.aimAngle, timer: style.decoy, maxTimer: style.decoy, dmg: 0, r: 0 },
    ];
  }
}

// 冲的路上撞到谁，每次冲刺每个敌人只算一下
export function stepDodge(game, style) {
  if (!style.shove) return;
  const p = game.player, { reach, push, stun, damage } = style.shove;
  for (const e of game.enemies.slice()) {
    if (e.hp <= 0 || p.shoved.has(e) || Math.hypot(e.x - p.x, e.y - p.y) > reach + e.r) continue;
    p.shoved.add(e);
    // 往前带着往两边撞开，不会一直顶在身前
    const side = Math.sign(p.dashDirX * (e.y - p.y) - p.dashDirY * (e.x - p.x)) || 1;
    const x = p.dashDirX - p.dashDirY * side * 0.8, y = p.dashDirY + p.dashDirX * side * 0.8, tough = e.isBoss || e.elite;
    if (!tough) e.stunTimer = Math.max(e.stunTimer, stun);
    game.vfx.spawnSparks(e.x, e.y, 14, style.color, Math.atan2(y, x), 0.9, 160, 420);
    game.audio.playWallSlam();
    game.damageEnemy(e, Math.round(damage * p.dmgMult), false, tough ? 0 : x * push, tough ? 0 : y * push);
    hitGuard(game, e, "heavy");
  }
}

// 不会爆炸的分身，时间到了只是散掉
export function fadeDecoy(game, d) {
  game.vfx.addRing(d.x, d.y, 46, d.color, 3, 0.24);
  game.vfx.spawnSparks(d.x, d.y, 10, d.color);
}
