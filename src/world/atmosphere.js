// V0086 天气与时间：雨、雪、飘灰、雾四种天气 × 白天、黄昏、夜晚三种光线按地图配置组合。
// 覆盖裂渊城五城区与城外十二图；天气粒子由 CityView 绘制，光线由 drawTimeOfDay 以缓存叠层绘制。
export const WEATHERS = Object.freeze({
  rain: { id: "rain", label: "雨", color: "#9bd8ff" },
  snow: { id: "snow", label: "雪", color: "#e8fbff" },
  ash:  { id: "ash",  label: "飘灰", color: "#ffd3a8" },
  fog:  { id: "fog",  label: "雾", color: "#b8c8e0" },
});

export const TIMES = Object.freeze({
  day:   { id: "day",   label: "白天", color: "#cfe8ff" },
  dusk:  { id: "dusk",  label: "黄昏", color: "#ffb06e" },
  night: { id: "night", label: "夜晚", color: "#8ea2ff" },
});

export const ATMOSPHERE = Object.freeze({
  // 裂渊城五城区
  harbor:  { weather: "rain", time: "night" },
  market:  { weather: "rain", time: "dusk" },
  forge:   { weather: "ash",  time: "dusk" },
  ice:     { weather: "snow", time: "day" },
  core:    { weather: "fog",  time: "night" },
  // 城外十二图
  metro:   { weather: "fog",  time: "night" },
  wreck:   { weather: "rain", time: "dusk" },
  garden:  { weather: "ash",  time: "day" },
  park:    { weather: "ash",  time: "dusk" },
  temple:  { weather: "fog",  time: "day" },
  prison:  { weather: "rain", time: "night" },
  clock:   { weather: "ash",  time: "dusk" },
  mirror:  { weather: "rain", time: "night" },
  power:   { weather: "rain", time: "night" },
  beast:   { weather: "ash",  time: "day" },
  library: { weather: "fog",  time: "dusk" },
  airship: { weather: "rain", time: "day" },
});

export const ALL_AREA_IDS = Object.freeze(["harbor", "market", "forge", "ice", "core", "metro", "wreck", "garden", "park", "temple", "prison", "clock", "mirror", "power", "beast", "library", "airship"]);

export function getAtmosphere(mapId, zone) {
  if (mapId === "city") return ATMOSPHERE[zone] || ATMOSPHERE.harbor;
  return ATMOSPHERE[mapId] || { weather: "rain", time: "night" };
}

export function atmosphereLabel(entry) {
  const w = WEATHERS[entry.weather] || WEATHERS.rain, t = TIMES[entry.time] || TIMES.night;
  return `天气：${w.label} · 光线：${t.label}`;
}

const overlayCache = new Map();
function buildOverlay(w, h, timeId) {
  const cv = document.createElement("canvas");
  cv.width = Math.max(2, Math.round(w)); cv.height = Math.max(2, Math.round(h));
  const c = cv.getContext("2d");
  if (timeId === "day") {
    // 白天：清透冷白提亮 + 斜向柔和天光
    const q = c.createLinearGradient(0, 0, w, h);
    q.addColorStop(0, "rgba(205,235,255,0.13)");
    q.addColorStop(0.5, "rgba(255,246,224,0.045)");
    q.addColorStop(1, "rgba(120,170,230,0.06)");
    c.fillStyle = q; c.fillRect(0, 0, w, h);
    c.save(); c.globalCompositeOperation = "lighter";
    const beam = c.createLinearGradient(w * 0.1, 0, w * 0.52, h);
    beam.addColorStop(0, "rgba(220,245,255,0.13)"); beam.addColorStop(1, "rgba(220,245,255,0)");
    c.fillStyle = beam; c.beginPath(); c.moveTo(w * 0.04, 0); c.lineTo(w * 0.38, 0); c.lineTo(w * 0.78, h); c.lineTo(w * 0.34, h); c.closePath(); c.fill();
    c.restore();
  } else if (timeId === "dusk") {
    // 黄昏：暖橙粉斜阳 + 紫色暮霭
    const q = c.createLinearGradient(0, 0, w * 0.9, h);
    q.addColorStop(0, "rgba(255,150,80,0.36)");
    q.addColorStop(0.45, "rgba(255,108,112,0.14)");
    q.addColorStop(1, "rgba(84,46,104,0.04)");
    c.fillStyle = q; c.fillRect(0, 0, w, h);
    c.save(); c.globalCompositeOperation = "screen";
    const sun = c.createRadialGradient(w * 0.16, h * 0.12, 10, w * 0.16, h * 0.12, w * 0.44);
    sun.addColorStop(0, "rgba(255,196,120,0.42)"); sun.addColorStop(0.5, "rgba(255,124,96,0.14)"); sun.addColorStop(1, "rgba(255,120,180,0)");
    c.fillStyle = sun; c.fillRect(0, 0, w, h);
    c.restore();
    const v = c.createLinearGradient(0, h * 0.72, 0, h);
    v.addColorStop(0, "rgba(60,30,90,0)"); v.addColorStop(1, "rgba(40,20,70,0.22)");
    c.fillStyle = v; c.fillRect(0, h * 0.72, w, h * 0.28);
  } else {
    // 夜晚：靛蓝暗角 + 月光冷雾，中心保持可视
    const r = c.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.26, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
    r.addColorStop(0, "rgba(10,14,44,0.02)");
    r.addColorStop(0.55, "rgba(10,14,44,0.16)");
    r.addColorStop(1, "rgba(5,8,28,0.42)");
    c.fillStyle = r; c.fillRect(0, 0, w, h);
    c.save(); c.globalCompositeOperation = "lighter";
    const moon = c.createRadialGradient(w * 0.84, h * 0.12, 4, w * 0.84, h * 0.12, w * 0.28);
    moon.addColorStop(0, "rgba(170,205,255,0.16)"); moon.addColorStop(0.5, "rgba(110,150,255,0.06)"); moon.addColorStop(1, "rgba(80,110,255,0)");
    c.fillStyle = moon; c.fillRect(0, 0, w, h);
    // 固定星点，避免闪烁干扰操作
    for (let i = 0; i < 34; i++) {
      const x = ((i * 0.6180339 + 0.13) % 1) * w, y = ((i * 0.381966 + 0.07) % 1) * h * 0.5;
      c.fillStyle = i % 3 ? "rgba(215,235,255,0.35)" : "rgba(255,236,190,0.4)";
      c.fillRect(x, y, 1.6, 1.6);
    }
    c.restore();
  }
  return cv;
}

export function drawTimeOfDay(ctx, w, h, timeId = "night") {
  const W = Math.round(w), H = Math.round(h), key = `${W}x${H}:${timeId}`;
  let cv = overlayCache.get(key);
  if (!cv) { cv = buildOverlay(W, H, timeId); overlayCache.set(key, cv); }
  ctx.save();
  // 白天和黄昏用叠加混合：颜色变暖变亮，但黑色线条还是黑的，不会像蒙了一层雾
  if (timeId !== "night") ctx.globalCompositeOperation = "overlay";
  ctx.drawImage(cv, 0, 0, w, h);
  ctx.restore();
}
