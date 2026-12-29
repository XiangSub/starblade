// Radial falloff is independent of the emitter's position and strength.
// Bound the texture count even when a custom weapon supplies arbitrary colors.
const pools = new Map();
const embers = new Map();
function bake(side, start, center, middle, halfway, edge) {
  const image = document.createElement("canvas");
  image.width = image.height = side;
  const c = image.getContext("2d"), h = side / 2;
  const grad = c.createRadialGradient(h, h, start, h, h, h);
  grad.addColorStop(0, center);
  grad.addColorStop(halfway, middle);
  grad.addColorStop(1, edge);
  c.fillStyle = grad;
  c.fillRect(0, 0, side, side);
  return image;
}

export function lightPool(rgb) {
  const key = rgb.join(",");
  if (!pools.has(key)) {
    if (pools.size >= 32) pools.delete(pools.keys().next().value);
    pools.set(key, bake(192, 2, `rgb(${key})`, `rgba(${key},0.48)`, 0.42, `rgba(${key},0)`));
  }
  return pools.get(key);
}

export function emberGlow(hot) {
  if (!embers.has(hot)) {
    embers.set(hot, bake(32, 1.6, hot ? "rgba(255,252,220,0.95)" : "rgba(255,140,42,0.9)",
      "rgba(255,90,28,0.55)", 0.5, "rgba(180,24,12,0)"));
  }
  return embers.get(hot);
}
