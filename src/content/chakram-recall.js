// 回旋刃的右键：强制召回。飞在外面的刃立刻掉头，比平时快、比平时疼，路上再切一遍；切到正在出手的敌人算看破。
// 只叫得回还在飞的刃；叫回来以后，要接住了才能再掷
import { pressing, isStriking, clearBullets, inCircle, rightSpeed, alongLine, landed } from "./right-click.js";

export const RECALL = Object.freeze({ speed: 1500, power: 1.25, touch: 14 });
const GREEN = "#1ed760", GOLD = "#f5c451";

const flying = game => game.bullets.filter(b => b.isChakram && b.friendly);
export const isRecalling = game => game.bullets.some(b => b.recalled);

export function pressRecall(game) {
  const { wait, off, dummy } = pressing(game);
  if (wait) return false;
  if (off) return true;
  if (dummy) { fromBehind(game, dummy); game.world.lesson.countered(); return true; }
  const rings = flying(game).filter(b => !b.recalled);
  if (!rings.length) { game.audio.playParryWhiff(); return true; }
  const onPath = game.enemies.filter(e => e.hp > 0 && rings.some(b => alongLine(b, game.player, b.r + e.r)(e))); // 回来的路上会切到谁
  for (const b of rings) {
    b.dmg = Math.round(b.dmg * RECALL.power * rightSpeed(game.player)); // 没有冷却可以缩短，就让它更疼
    turnBack(game, b);
  }
  sweep(game, 1 / 60); // 叫回来的那一下就挨着的，当场算
  game.audio.playDash(true);
  landed(game, onPath);
  return true;
}

function turnBack(game, b) {
  const p = game.player, a = Math.atan2(p.y - b.y, p.x - b.x);
  Object.assign(b, { returning: true, recalled: true, vx: Math.cos(a) * RECALL.speed, vy: Math.sin(a) * RECALL.speed, life: Math.max(b.life, 1.4) });
  b.hitSet?.clear();
  game.vfx.addRing(b.x, b.y, 40, GOLD, 4, 0.18);
  game.vfx.addBeam(b.x, b.y, p.x, p.y, GREEN, 5, 0.12);
}

// 练习的时候，刃从木人背后飞回来
function fromBehind(game, dummy) {
  const p = game.player, a = Math.atan2(dummy.y - p.y, dummy.x - p.x), b = game.bulletPool.acquire();
  Object.assign(b, { x: dummy.x + Math.cos(a) * 60, y: dummy.y + Math.sin(a) * 60, r: 17, dmg: 0, color: GREEN, friendly: true, gold: false, pierce: true, life: 1.4, angle: a, spin: 0, isChakram: true, outTimer: 0 });
  b._hitSet.clear(); b.hitSet = b._hitSet;
  game.bullets.push(b);
  turnBack(game, b);
  game.audio.playDash(true);
}

export function updateRecall(game, dt) {
  if (!isRecalling(game)) return;
  game.player.slashCd = Math.max(game.player.slashCd, 0.04); // 没接住之前掷不出下一枚
  sweep(game, dt);
}

// 切到正在出手的敌人和金弹算看破。把这一帧要飞的路也算上，不然会先按普通命中结算掉
function sweep(game, dt) {
  const touch = RECALL.touch + RECALL.speed * dt;
  for (const b of game.bullets.filter(o => o.recalled)) {
    const swept = clearBullets(game, inCircle(b.x, b.y, b.r + touch));
    const caught = game.enemies.filter(e => e.hp > 0 && isStriking(e) && !b.hitSet.has(e.id) && Math.hypot(e.x - b.x, e.y - b.y) <= b.r + e.r + touch);
    for (const e of caught) b.hitSet.add(e.id);
    if (caught.length || swept.some(o => o.gold)) game.counterFoes(caught, "看破", swept);
  }
}

export const recallStatus = game => (isRecalling(game) ? { icon: "comet", label: "接刃", frac: 1, bright: true } : null);
