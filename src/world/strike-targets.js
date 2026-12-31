// 机关没有敌人的血量和碰撞体。记录本步实际接触的机关，不伪造挥刀或击杀事件。
const TARGET_RADIUS = 25; // 目标自己写了 r 就用自己的
const sizeOf = target => target.r ?? TARGET_RADIUS;

// 快箭在两个物理步之间可能穿过目标，用整段轨迹测距。
export function arrowTouches(arrow, prev, target, radius) {
  const dx = arrow.x - prev.x, dy = arrow.y - prev.y;
  const t = Math.max(0, Math.min(1, ((target.x - prev.x) * dx + (target.y - prev.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(target.x - prev.x - dx * t, target.y - prev.y - dy * t) <= radius + arrow.r;
}

export class StrikeTargets {
  constructor(map) {
    this.map = map;
    this.arrows = new WeakMap();
    this.hits = new Set();
    this.power = 0; // 这一步打中的箭里拉得最满、最重的那支，0 到 1
    this.inkAttack = false;
    this.nextInk = 0;
  }

  trackShot(shot, player) {
    for (const arrow of shot.arrows) {
      this.arrows.set(arrow, { x: player.x, y: player.y, touched: new Set(), power: shot.ratio || 0 });
    }
    this.inkAttack = true;
  }

  // 链锯沿用锯齿胶囊或耗尽燃料后的钝击范围。
  saw(test, time) {
    if (time >= this.nextInk) {
      this.inkAttack = true;
      this.nextInk = time + 0.25;
    }
    for (const target of this.map.task.at) if (test(target, sizeOf(target))) this.hits.add(target);
    for (const balloon of this.map.play?.state?.balloons || []) if (test(balloon, 17)) this.hits.add(balloon);
  }

  update(game, done) {
    for (let i = game.bullets.length - 1; i >= 0; i--) {
      const arrow = game.bullets[i], prev = this.arrows.get(arrow);
      if (!prev) continue;
      const touch = (target, radius) => {
        if (prev.touched.has(target) || !arrowTouches(arrow, prev, target, radius)) return false;
        prev.touched.add(target);
        this.hits.add(target);
        this.power = Math.max(this.power, prev.power);
        return true;
      };
      // 纸灯会熄灭，任务完成后仍能重新点亮；其余已完成机关不再挡箭。
      const hit = this.map.task.at.some((o, j) =>
        (this.map.id === "lantern" || !done?.includes(j)) && touch(o, sizeOf(o)))
        || this.map.play?.state?.balloons?.some(o => touch(o, 17));
      prev.x = arrow.x;
      prev.y = arrow.y;
      if (hit && !arrow.pierce && arrow.bowType !== "return") game._removeBullet(i);
    }
  }

  endStep() {
    this.hits.clear();
    this.power = 0;
    this.inkAttack = false;
  }
}
