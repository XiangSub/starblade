// V0079 关键预警屏幕边缘提示：屏幕外的敌人前摇、首领冲锋/激光与危险弹幕在屏幕边缘用形状+颜色提示方向。
import { drawShapeCue } from "./a11y-shapes.js";

const DANGER_STATES = new Set(["windup", "cast", "chargeWindup", "slamWindup", "laserWindup", "fanWindup", "broadsideWindup", "carpetBomb", "snipe_aim", "aim", "summon_windup", "telegraph", "arming"]);
export const EDGE_EDGES = Object.freeze(["left", "right", "top", "bottom"]);

export function collectEdgeAlerts(game, opts = {}) {
  if (!game || game.mode === "title") return [];
  const w = opts.w || game.viewW || 1280, h = opts.h || game.viewH || 720;
  if (game.world && (game.world.mapOpen || game.world.isModalOpen?.() || game.world.down > 0)) return [];
  const cx = opts.camX ?? game.camX ?? 0, cy = opts.camY ?? game.camY ?? 0, sc = opts.scale ?? game.camScale ?? 1;
  const halfW = w / 2, halfH = h / 2, insetX = Math.min(46, w * 0.07), insetY = Math.min(46, h * 0.08);
  const alerts = [];
  const world = game.world;
  const compact = game.settings?.data?.minimalHud !== false;
  const mapWidth = Math.min(230, w * 0.18);
  const mapHeight = world?.map?.W ? mapWidth * world.map.H / world.map.W : 0;
  const mapTop = h - mapHeight - (compact ? 28 : 132);
  const bossBar = game.enemies?.some(e => e?.isBoss && e.hp > 0 && e.alert !== false);
  const add = (src, kind, shape, color, extra = {}) => {
    const sx = (src.x - cx) * sc, sy = (src.y - cy) * sc;
    const onX = Math.abs(sx) <= halfW - 8, onY = Math.abs(sy) <= halfH - 8;
    if (onX && onY) return; // 屏幕内不画边缘提示
    // Use the first edge hit by the ray. Comparing its components with
    // width/height separately misclassifies diagonal shots on widescreen.
    const tx = sx ? (halfW - insetX) / Math.abs(sx) : Infinity;
    const ty = sy ? (halfH - insetY) / Math.abs(sy) : Infinity;
    const t = Math.min(tx, ty);
    const edge = tx <= ty ? (sx < 0 ? "left" : "right") : (sy < 0 ? "top" : "bottom");
    const len = Math.hypot(sx, sy), ux = sx / len, uy = sy / len;
    let x = halfW + sx * t, y = halfH + sy * t;
    // Move the marker along its own edge to clear the minimap and health.
    // A top warning stays under the objective or boss bar, never over text.
    if (world?.active && mapHeight && x > w - mapWidth - 62 && y > mapTop - 36) {
      if (edge === "right") y = Math.max(insetY, mapTop - 36);
      if (edge === "bottom") x = w - mapWidth - 62;
    }
    if (compact && x < 110 + Math.min(380, w * 0.3) && y > h - 110) {
      if (edge === "left") y = h - 110;
      if (edge === "bottom") x = Math.min(w - insetX, 110 + Math.min(380, w * 0.3));
    }
    if ((world?.active && x < 415) || (bossBar && Math.abs(x - halfW) < Math.min(280, w * 0.21) + 40)) {
      y = Math.max(y, compact ? 100 : 154);
    }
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
  for (const b of game.bullets || []) {
    if (b.friendly) continue;
    // Once a shot is leaving the viewport it no longer threatens the player.
    const dx = (b.x - cx) * sc, dy = (b.y - cy) * sc;
    if ((Math.abs(dx) > halfW && dx * b.vx > 0) || (Math.abs(dy) > halfH && dy * b.vy > 0)) continue;
    add(b, "bullet", "danger", "#ff6a5a");
  }
  for (const s of game.world?.strikes || []) {
    if (!s || (s.left ?? 1) > 1.1) continue;
    add({ x: s.x, y: s.y }, "strike", "danger", "#ff466b");
  }
  // 同一方向同类型只留最近一个，总共最多 6 个，避免边缘堆叠
  if (alerts.length < 2) return alerts;
  // Give parry timing priority over a generic projectile on the same line.
  alerts.sort((a, b) => (b.shape === "parry") - (a.shape === "parry") || a.distance - b.distance);
  const seen = new Set(), out = [];
  for (const a of alerts) {
    const k = `${a.edge}:${a.shape}:${a.kind}`;
    if (seen.has(k) || out.some(o => Math.abs(o.x - a.x) < 58 && Math.abs(o.y - a.y) < 66)) continue;
    seen.add(k); out.push(a);
    if (out.length >= 6) break;
  }
  return out;
}

export function drawEdgeAlerts(ctx, w, h, game, time = 0) {
  // Read once on the game canvas. Offscreen previews have their own viewport.
  const live = game?.ctx === ctx && game.viewW === w && game.viewH === h;
  const alerts = live && game._edgeAlerts || collectEdgeAlerts(game, { w, h });
  if (live) game._edgeAlerts = null;
  if (!alerts.length) return alerts;
  ctx.save();
  for (let i = 0; i < alerts.length; i++) {
    const a = alerts[i];
    const pulse = 0.62 + 0.38 * Math.sin(time * 8.5 + i * 1.9);
    const col = a.color || "#ff5b6e";
    ctx.save();
    // A slim rail and a detached chevron leave the shape readable at 720p.
    const { x, y, ux, uy } = a;
    const thickness = 2 + pulse * 2;
    ctx.globalAlpha = 0.5 + pulse * 0.4;
    ctx.fillStyle = col;
    if (a.edge === "left" || a.edge === "right") {
      ctx.fillRect(a.edge === "left" ? 0 : w - thickness, y - 26, thickness, 52);
    } else {
      ctx.fillRect(x - 26, a.edge === "top" ? 0 : h - thickness, 52, thickness);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    const tipX = x + ux * 26, tipY = y + uy * 26;
    ctx.beginPath();
    ctx.moveTo(tipX - ux * 6 - uy * 7, tipY - uy * 6 + ux * 7);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(tipX - ux * 6 + uy * 7, tipY - uy * 6 - ux * 7);
    ctx.stroke();
    drawShapeCue(ctx, x, y, 13, a.shape, col, 2.2);
    if (a.kind !== "bullet") {
      ctx.font = '700 12px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = `${Math.max(1, Math.round(a.distance / 10))} 米`;
      const ly = a.edge === "top" ? y + 26 : y - 26;
      ctx.strokeStyle = "#070916";
      ctx.lineWidth = 3;
      ctx.strokeText(label, x, ly);
      ctx.fillStyle = "#fff";
      ctx.fillText(label, x, ly);
    }
    ctx.restore();
  }
  ctx.restore();
  return alerts;
}
