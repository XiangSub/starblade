// 平滑地挪一段路：弓的后跳、被锚拽过去、小怪被拽过来。位置只按时间算，路上的推力和速度都不影响
const TELEPORTED = 90; // 一帧里被别的东西挪了这么远（过门、复活），这一段就作废

export function glideTo(who, to, time, kind = "") {
  who.glide = { from: { x: who.x, y: who.y }, to, at: { x: who.x, y: who.y }, time, t: time, kind };
  who.vx = who.vy = 0;
}

// 还在挪就返回 true
export function stepGlide(who, dt) {
  const s = who.glide;
  if (Math.hypot(who.x - s.at.x, who.y - s.at.y) > TELEPORTED) { who.glide = null; return false; }
  s.t = Math.max(0, s.t - dt);
  const k = 1 - (s.t / s.time) ** 2; // 出去快，落地慢
  who.x = s.at.x = s.from.x + (s.to.x - s.from.x) * k;
  who.y = s.at.y = s.from.y + (s.to.y - s.from.y) * k;
  who.vx = who.vy = 0;
  if (s.t <= 0) who.glide = null;
  return s.t > 0;
}

// 玩家和敌人每一帧一起走。中途冲刺就跟着冲刺走
export function stepGlides(game, dt) {
  const p = game.player;
  for (const e of game.enemies) if (e.glide) stepGlide(e, dt);
  if (!p.glide) return;
  if (p.dashTimer > 0 || p.frozen || p.bowState?.slide || p.anchorState?.plant || game.world?.down > 0) { p.glide = null; return; }
  const moving = stepGlide(p, dt);
  p.safeX = p.x; p.safeY = p.y;
  if (!moving) for (let i = 0; i < 5; i++) game.vfx?.spawnDust?.(p.x, p.y + 10);
}
