// Only pass static path literals. Animation uses the canvas transform, never new cache keys.
const paths = new Map();
export function ink(ctx, d, fill, stroke, width = 1) {
  let path = paths.get(d);
  if (!path) {
    path = new Path2D(d);
    paths.set(d, path);
  }
  if (fill) { ctx.fillStyle = fill; ctx.fill(path); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(path); }
}

// Tint the painted silhouette, including moving claws, without whitening the floor.
// A scratch surface per size class is reused across all hits in the frame.
const buffers = new Map();
// 首领一直在挨打，闪得太白就看不出是谁，所以只罩一层淡的
const FLASH = { foe: { peak: 0.78, fade: 6.6 }, boss: { peak: 0.44, fade: 4 } };
export function drawHit(g, enemy, paint) {
  const size = enemy.isBoss ? 768 : 320;
  let ctx = buffers.get(size);
  if (!ctx) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    ctx = canvas.getContext("2d");
    buffers.set(size, ctx);
  }
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(2, 2);
  paint(ctx);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  const { peak, fade } = enemy.isBoss ? FLASH.boss : FLASH.foe;
  ctx.globalAlpha = Math.min(peak, enemy.hitFlash * fade);
  ctx.fillStyle = "#fff7eb";
  ctx.fillRect(0, 0, size, size);
  ctx.restore();
  g.drawImage(ctx.canvas, -size / 4, -size / 4, size / 2, size / 2);
}
