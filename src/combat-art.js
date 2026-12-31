// Prefer static path literals and animate with the canvas transform. Shapes that do change every
// frame still work: the cache keeps two generations and forgets whatever has not been drawn lately.
const GENERATION = 3000;
let recent = new Map(), older = new Map();
export const cachedPaths = () => recent.size + older.size;
function pathOf(d) {
  let path = recent.get(d);
  if (path) return path;
  path = older.get(d) || new Path2D(d);
  if (recent.size >= GENERATION) { older = recent; recent = new Map(); }
  recent.set(d, path);
  return path;
}
export function ink(ctx, d, fill, stroke, width = 1) {
  const path = pathOf(d);
  if (fill) { ctx.fillStyle = fill; ctx.fill(path); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(path); }
}

// Tint the painted silhouette, including moving claws, without whitening the floor.
// A scratch surface per size class is reused across all hits in the frame.
const buffers = new Map();
const FLASH_TIME = 0.11; // 打中时 hitFlash 从这个数往下走
// 首领一直在挨打：一下一闪，闪完立刻回到本来的颜色。慢慢退的话，砍得快时整个身体一直是白的
const FLASH = { foe: { peak: 0.73, curve: 1 }, boss: { peak: 0.5, curve: 3 } };
export const flashAlpha = enemy => {
  const { peak, curve } = enemy.isBoss ? FLASH.boss : FLASH.foe;
  return peak * Math.min(1, Math.max(0, enemy.hitFlash) / FLASH_TIME) ** curve;
};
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
  ctx.globalAlpha = flashAlpha(enemy);
  ctx.fillStyle = "#fff7eb";
  ctx.fillRect(0, 0, size, size);
  ctx.restore();
  g.drawImage(ctx.canvas, -size / 4, -size / 4, size / 2, size / 2);
}
