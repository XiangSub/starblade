export const STEP = 1 / 120;

// Only retain the last two simulation poses. Never blend across a teleport.
export class FixedStep {
  constructor() {
    this.poses = [];
    this.reset();
  }

  reset() {
    this.remainder = 0;
    this.ticks = 0;
    this.poses.length = 0;
  }

  remember(actor, index) {
    const pose = this.poses[index] ??= {};
    pose.actor = actor;
    pose.x = actor.x;
    pose.y = actor.y;
  }

  advance(game, elapsed) {
    if (game.mode !== "playing") return;
    // Catch up after a brief stall across frames, but never simulate a long suspension.
    this.remainder = Math.min(0.25, this.remainder + Math.max(0, elapsed));
    let budget = 6;
    while (this.remainder + 1e-10 >= STEP && game.mode === "playing" && budget > 0) {
      budget--;
      this.remainder = Math.max(0, this.remainder - STEP);
      this.ticks++;
      if (budget === 0 || this.remainder + 1e-10 < STEP) {
        this.cx = game.camX;
        this.cy = game.camY;
        let i = 0;
        this.remember(game.player, i++);
        for (const e of game.enemies) this.remember(e, i++);
        for (const b of game.bullets) this.remember(b, i++);
        this.poses.length = i;
      }
      game._stepPlaying(STEP);
    }
  }

  render(game) {
    if (!this.poses.length || game.mode !== "playing") return game._render();
    const weight = Math.max(0, 1 - this.remainder / STEP);
    const cx = game.camX, cy = game.camY, time = game.time;
    game.time -= STEP * weight; // 姿势、披风按画面这一刻算，高刷屏上才不会时动时停
    if (Math.hypot(cx - this.cx, cy - this.cy) < 64) {
      game.camX += (this.cx - cx) * weight;
      game.camY += (this.cy - cy) * weight;
    }
    for (const pose of this.poses) {
      const actor = pose.actor;
      pose.currentX = actor.x;
      pose.currentY = actor.y;
      const dx = pose.x - actor.x, dy = pose.y - actor.y;
      if (dx * dx + dy * dy < 64 * 64) {
        actor.x += dx * weight;
        actor.y += dy * weight;
      }
    }
    try {
      game._render();
    } finally {
      game.time = time;
      game.camX = cx;
      game.camY = cy;
      for (const pose of this.poses) {
        pose.actor.x = pose.currentX;
        pose.actor.y = pose.currentY;
      }
    }
  }
}
