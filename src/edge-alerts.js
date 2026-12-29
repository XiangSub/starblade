// V0079 关键预警屏幕边缘提示：屏幕外的敌人前摇、首领冲锋/激光与危险弹幕在屏幕边缘用形状+颜色提示方向。
import { drawShapeCue } from "./a11y-shapes.js";

const DANGER_STATES = new Set(["windup", "cast", "chargeWindup", "slamWindup", "snipe_aim", "aim", "summon_windup", "telegraph", "arming"]);
export const EDGE_EDGES = Object.freeze(["left", "right", "top", "bottom"]);

export function collectEdgeAlerts(game, opts = {}) {
  if (!game || game.mode === "title") return [];
  const w = opts.w || game.viewW || 1280, h = opts.h || game.viewH || 720;
  if (game.world && (game.world.mapOpen || game.world.isModalOpen?.() || game.world.down > 0)) return [];
  const cx = opts.camX ?? game.camX ?? 0, cy = opts.camY ?? game.camY ?? 0, sc = opts.scale ?? game.camScale ?? 1;
  const halfW = w / 2, halfH = h / 2, insetX = Math.min(46, w * 0.07), insetY = Math.min(46, h * 0.08);
  const alerts = [];
  const add = (src, kind, shape, color, extra = {}) => {
    const sx = (src.x - cx) * sc, sy = (src.y - cy) * sc;
    const onX = Math.abs(sx) <= halfW - 8, onY = Math.abs(sy) <= halfH - 8;
    if (onX && onY) return; // 屏幕内不画边缘提示
    const len = Math.hypot(sx, sy) || 1, ux = sx / len, uy = sy / len;
    const tx = Math.abs(ux) > 1e-6 ? (halfW - insetX) / Math.abs(ux) : Infinity;
    const ty = Math.abs(uy) > 1e-6 ? (halfH - insetY) / Math.abs(uy) : Infinity;
    const t = Math.min(tx, ty);
    let x = halfW + ux * t, y = halfH + uy * t;
    // 避开右下角小地图区域（防止红色距离三角盖到小地图边框上）
    if (game.world?.active && x > w - 275 && y > h - 320 && y < h - 105) {
      y = Math.max(insetY + 24, h - 332);
    }
    const edge = Math.abs(ux) * halfW >= Math.abs(uy) * halfH ? (ux < 0 ? "left" : "right") : (uy < 0 ? "top" : "bottom");
    const px = game.player?.x ?? cx, py = game.player?.y ?? cy;
    alerts.push({
      kind, shape, color, x: +x.toFixed(1), y: +y.toFixed(1), edge, ux: +ux.toFixed(3), uy: +uy.toFixed(3),
      srcX: src.x, srcY: src.y, distance: Math.hypot(src.x - px, src.y - py), ...extra,
    });
  };
  for (const e of game.enemies || []) {
    if (!e || e.hp <= 0 || !DANGER_STATES.has(e.state)) continue;
    const parry = e.state === "chargeWindup" || (e.type === "duelist" && e.state === "windup");
    add(e, e.isBoss ? "boss" : "danger", parry ? "parry" : "danger", parry ? "#f5c451" : (e.isBoss ? "#ff5a78" : "#ff5b6e"), { source: e.type });
  }
  let bullets = 0;
  for (const b of game.bullets || []) {
    if (b.friendly || bullets >= 4) continue;
    const before = alerts.length;
    add(b, "bullet", "danger", "#ff6a5a");
    if (alerts.length > before) bullets++;
  }
  for (const s of game.world?.strikes || []) {
    if (!s || (s.left ?? 1) > 1.1) continue;
    add({ x: s.x, y: s.y }, "strike", "danger", "#ff466b");
  }
  // 同一方向同类型只留最近一个，总共最多 6 个，避免边缘堆叠
  alerts.sort((a, b) => a.distance - b.distance);
  const seen = new Set(), out = [];
  for (const a of alerts) {
    const k = `${a.edge}:${a.shape}:${a.kind}`;
    if (seen.has(k)) continue;
    seen.add(k); out.push(a);
    if (out.length >= 6) break;
  }
  return out;
}

export function drawEdgeAlerts(ctx, w, h, game, time = 0) {
  const alerts = collectEdgeAlerts(game, { w, h });
  if (!alerts.length) return alerts;
  ctx.save();
  for (let i = 0; i < alerts.length; i++) {
    const a = alerts[i];
    const pulse = 0.62 + 0.38 * Math.sin(time * 8.5 + i * 1.9);
    const col = a.color || "#ff5b6e";
    ctx.save();
    // 屏幕边缘警示条
    const barW = 5 + pulse * 4;
    ctx.globalAlpha = 0.35 + pulse * 0.4;
    ctx.fillStyle = col;
    if (a.edge === "left") ctx.fillRect(0, a.y - 46, barW, 92);
    else if (a.edge === "right") ctx.fillRect(w - barW, a.y - 46, barW, 92);
    else if (a.edge === "top") ctx.fillRect(a.x - 46, 0, 92, barW);
    else ctx.fillRect(a.x - 46, h - barW, 92, barW);
    // 方向箭头（指向危险方向）
    ctx.globalAlpha = 0.55 + pulse * 0.4;
    ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.lineCap = "round";
    const x = Math.max(18, Math.min(w - 18, a.x)), y = Math.max(18, Math.min(h - 18, a.y));
    const ang = Math.atan2(a.uy, a.ux);
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(ang) * 16, y - Math.sin(ang) * 16);
    ctx.lineTo(x + Math.cos(ang) * 8, y + Math.sin(ang) * 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * 14, y + Math.sin(ang) * 14);
    ctx.lineTo(x + Math.cos(ang + 2.45) * 15, y + Math.sin(ang + 2.45) * 15);
    ctx.moveTo(x + Math.cos(ang) * 14, y + Math.sin(ang) * 14);
    ctx.lineTo(x + Math.cos(ang - 2.45) * 15, y + Math.sin(ang - 2.45) * 15);
    ctx.stroke();
    // 形状编码：危险三角 / 可弹反菱形
    ctx.globalAlpha = 0.9;
    drawShapeCue(ctx, x, y, 14, a.shape === "parry" ? "parry" : "danger", col, 2.2);
    // 距离文字
    ctx.font = '800 11px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(4,7,14,0.82)";
    const label = `${Math.max(1, Math.round(a.distance / 10))} 米`;
    const ly = a.edge === "top" ? y + 28 : y - 28;
    ctx.fillRect(x - 21, ly - 8, 42, 16);
    ctx.fillStyle = "#fff"; ctx.fillText(label, x, ly);
    ctx.restore();
  }
  ctx.restore();
  return alerts;
}
