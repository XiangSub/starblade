import { random } from "../rng.js";
import { ink } from "../combat-art.js";

// The fast inner fan leads. The slow layer fills the four gaps, including the flanks.
// Commit the volley on windup so crossing half health cannot change a visible warning.
const offsets = [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36];
export function prepareSpread(e, g) {
  e.goldSlot = null;
  if (g.retroV1 || e.hp > e.maxHp * 0.5) return;
  e.goldSlot = Math.floor(random() * offsets.length);
  g.audio.playWarning();
}

export function fireSpread(e, g, aim) {
  if (e.goldSlot == null) {
    for (let k = -1; k <= 1; k++) {
      g.spawnBullet(e.x, e.y, aim + k * 0.24, 345, 13, k === 0 ? "#f5c451" : "#ff3b6b", 7.5, false, k === 0);
    }
    return;
  }
  for (let i = 0; i < offsets.length; i++) {
    const fast = i % 2 === 1, gold = i === e.goldSlot;
    const color = gold ? "#f5c451" : fast ? "#ff3b6b" : "#ed719c";
    g.spawnBullet(e.x, e.y, aim + offsets[i], fast ? 345 : 255, 13, color, 7.5, false, gold);
  }
  g.vfx.spawnSparks(e.x, e.y, 7, "#ffa1c3", aim, 0.72, 90, 175);
  e.goldSlot = null;
}

export function drawSpreadWarning(ctx, e) {
  if (e.goldSlot == null || e.state !== "windup") return;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.angle);
  const progress = Math.max(0, Math.min(1, 1 - e.stateTimer / 0.55));
  for (let i = 0; i < offsets.length; i++) {
    const fast = i % 2 === 1, gold = i === e.goldSlot;
    ctx.save();
    ctx.rotate(offsets[i]);
    ctx.translate((fast ? 84 : 55) + progress * 18, 0);
    if (gold) ink(ctx, "M-9 0L0 -6L9 0L0 6Z", "#fff5bf", "#f5b034", 2);
    else ink(ctx, "M-11 -3L3 0L-11 3L-6 0Z", fast ? "#ff4162" : "#ff9ad1", "#310c23", 1);
    ctx.restore();
  }
  ctx.restore();
}
