// 各把兵器的右键都要用到的几件小事
export const isPressed = game => game.rmbDown || game.keys.has("KeyE");
export const isStriking = e => e.state === "windup" || e.state === "lunge" || e.state === "arming";

export const inCircle = (x, y, radius) => b => Math.hypot(b.x - x, b.y - y) <= radius;
// 离这条线段不到 wide 那么远
export const alongLine = (from, to, wide) => b => {
  const dx = to.x - from.x, dy = to.y - from.y, k = Math.max(0, Math.min(1, ((b.x - from.x) * dx + (b.y - from.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(b.x - from.x - dx * k, b.y - from.y - dy * k) <= wide;
};

// 把碰到的敌弹打掉，返回打掉了哪些。金色的重弹也打得掉，算看破
export function clearBullets(game, touches) {
  const cleared = [];
  for (let i = game.bullets.length - 1; i >= 0; i--) {
    const b = game.bullets[i];
    if (b.friendly || !touches(b)) continue;
    game.vfx.spawnSparks(b.x, b.y, 6, "#ffd166");
    cleared.push({ x: b.x, y: b.y, gold: !!b.gold, color: b.color });
    game._removeBullet(i);
  }
  return cleared;
}
