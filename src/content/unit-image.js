// Freeze a combat pose for the archive or a cut. Never call createEnemy here:
// viewing the archive must not advance the combat RNG.
import { unit } from "../registry.js";
import { drawPatrol, isPatrol } from "./patrol-art.js";

export function renderUnitImage(enemy, time, extent, size = 192) {
  const def = unit(enemy.type);
  if (!def?.draw && !isPatrol(enemy.type)) return null;
  const e = { angle: 0, x: 0, y: 0, phase: 1, state: "idle", ...enemy, hitFlash: 0 };
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  c.translate(size / 2, size / 2);
  c.scale(size / extent, size / extent);
  c.rotate(e.angle);
  if (def.draw) def.draw(c, e, time, false);
  else drawPatrol(c, e, time, false, def.size * (e.mini ? 0.72 : e.elite ? 1.15 : 1));
  return canvas;
}
