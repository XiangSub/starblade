import { updateRusherFormation } from "../rusher-formation.js";
export const rusher = {
  id: "rusher", name: "突击虫", size: 76,
  create({ base, scale, spdMult, opts, type }) {
    const m = opts.mini ? 0.55 : 1;
    return { ...base, r: Math.round(17 * (opts.mini ? 0.78 : 1)), hp: Math.round(54 * scale * m), maxHp: Math.round(54 * scale * m), speed: 158 * spdMult, color: "#ff3b6b", score: opts.mini ? 60 : 120, shardDrop: opts.mini ? 1 : 2 };
  },
  update(e, dt, g, { dist, toPlayer, chillMult }) {
    // V0031 三只以上组成楔形编队轮流突刺（同一时刻最多两只前摇）；少于三只走原单兵逻辑
    if (updateRusherFormation(e, dt, g, { dist, toPlayer, chillMult })) return;
    if (e.state === "idle") {
      e.angle = toPlayer;
      e.vx += (Math.cos(toPlayer) * e.speed * chillMult - e.vx) * Math.min(1, dt * 6);
      e.vy += (Math.sin(toPlayer) * e.speed * chillMult - e.vy) * Math.min(1, dt * 6);
      if (dist < 270 && e.stateTimer <= 0) {
        e.state = "windup";
        e.stateTimer = 0.44;
        e.windupAngle = toPlayer;
        e.vx *= 0.2; e.vy *= 0.2;
      }
    } else if (e.state === "windup") {
      e.vx *= Math.exp(-10 * dt);
      e.vy *= Math.exp(-10 * dt);
      e.angle = e.windupAngle;
      if (e.stateTimer <= 0) {
        e.state = "lunge";
        e.stateTimer = 0.34;
        e.vx = Math.cos(e.windupAngle) * 640 * chillMult;
        e.vy = Math.sin(e.windupAngle) * 640 * chillMult;
        g.vfx.spawnSparks(e.x, e.y, 10, "#ff3b6b", e.windupAngle + Math.PI, 0.9, 90, 220);
      }
    } else if (e.state === "lunge" && e.stateTimer <= 0) {
      e.state = "idle";
      e.stateTimer = 0.85;
    }
  },
};
