import { random } from "../rng.js";
import { drawShapeCue } from "../a11y-shapes.js";
import { drawPatrol } from "./patrol-art.js";

const REAL = "#ff526b", DECOY = "#bc8cff";
const TAU = 2 * Math.PI;

function landing(g, target, angle, r) {
  const x = target.x + Math.cos(angle) * 105, y = target.y + Math.sin(angle) * 105;
  if (x < 60 || x > g.arenaW - 60 || y < 60 || y > g.arenaH - 60) return null;
  if (g.world?.map?.walkable && !g.world.map.walkable(x, y, r)) return null;
  if (g.pillars?.some(p => Math.hypot(x - p.x, y - p.y) < p.r + r)) return null;
  return { x, y };
}

// Both marks lock at the start of the 580 ms warning. Only the real destination
// is ever read by collision, parry, aim assist or contact damage.
export function planBlink(e, target, g) {
  const behind = (target.aimAngle || 0) + Math.PI + (random() - 0.5) * 1.1;
  e.feintAt = null;
  if (g.retroV1) {
    e.targetX = Math.max(60, Math.min(g.arenaW - 60, target.x + Math.cos(behind) * 105));
    e.targetY = Math.max(60, Math.min(g.arenaH - 60, target.y + Math.sin(behind) * 105));
    return;
  }
  const trick = e.practiceFeint || random() < 0.2;
  let fallback;
  for (const offset of [0, 0.4, -0.4, 0.85, -0.85, 1.3, -1.3, Math.PI]) {
    const back = landing(g, target, behind + offset, e.r);
    if (!back) continue;
    fallback ??= back;
    if (!trick) break;
    const front = landing(g, target, behind + offset + Math.PI, e.r);
    if (front) {
      e.feintAt = back;
      fallback = front;
      break;
    }
  }
  e.targetX = fallback?.x ?? e.x;
  e.targetY = fallback?.y ?? e.y;
  if (e.feintAt) g.audio.playWarning({ x: e.targetX, y: e.targetY, source: "assassin" });
}

export function drawBlink(ctx, e, t) {
  const fake = e.feintAt;
  if (fake) {
    ctx.save();
    ctx.translate(fake.x, fake.y);
    if (e.state === "windup") {
      ctx.rotate(Math.atan2(e.y - fake.y, e.x - fake.x));
      ctx.globalAlpha *= Math.min(1, e.stateTimer / 0.34) * 0.68;
      drawPatrol(ctx, e, t, false, 76);
    } else {
      ctx.strokeStyle = DECOY; ctx.lineWidth = 2;
      ctx.setLineDash([5, 6]); ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(-12, -12); ctx.lineTo(12, 12);
      ctx.moveTo(-12, 12); ctx.lineTo(12, -12); ctx.stroke();
    }
    ctx.restore();
  }
  if (e.state !== "telegraph") return;
  ctx.save();
  ctx.translate(e.targetX, e.targetY);
  ctx.strokeStyle = REAL; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 0.6;
  ctx.beginPath(); ctx.arc(0, 0, 24 + 20 * e.stateTimer, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 1;
  drawShapeCue(ctx, 0, 0, 15, "danger", REAL, 1.8);
  ctx.restore();
}
