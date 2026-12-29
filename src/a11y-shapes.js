// V0087 色弱形状编码：危险 = 三角 + 感叹号；可弹反 = 菱形 + 内环；友方 = 方形 + 十字。
// 所有标记在颜色之外再给形状，色弱玩家也能分清敌我、弹幕与落点。
export function drawShapeCue(ctx, x, y, r, kind, color = "#ffffff", lineWidth = 2) {
  const c = ctx;
  c.save();
  c.translate(x, y);
  c.lineJoin = "round";
  c.lineCap = "round";
  c.lineWidth = lineWidth;
  c.strokeStyle = color;
  c.fillStyle = "rgba(4,7,14,0.55)";
  if (kind === "parry") {
    // 可弹反：菱形 + 内环点
    c.beginPath();
    c.moveTo(0, -r); c.lineTo(r, 0); c.lineTo(0, r); c.lineTo(-r, 0); c.closePath();
    c.fill(); c.stroke();
    c.beginPath(); c.arc(0, 0, r * 0.42, 0, Math.PI * 2); c.stroke();
    c.fillStyle = color; c.beginPath(); c.arc(0, 0, r * 0.16, 0, Math.PI * 2); c.fill();
  } else if (kind === "ally") {
    // 友方：方形 + 十字
    c.beginPath();
    c.rect(-r * 0.82, -r * 0.82, r * 1.64, r * 1.64);
    c.fill(); c.stroke();
    c.beginPath();
    c.moveTo(-r * 0.42, 0); c.lineTo(r * 0.42, 0);
    c.moveTo(0, -r * 0.42); c.lineTo(0, r * 0.42);
    c.stroke();
  } else {
    // 危险：三角 + 感叹号
    c.beginPath();
    c.moveTo(0, -r); c.lineTo(r * 0.94, r * 0.78); c.lineTo(-r * 0.94, r * 0.78); c.closePath();
    c.fill(); c.stroke();
    c.beginPath();
    c.moveTo(0, -r * 0.38); c.lineTo(0, r * 0.22);
    c.moveTo(0, r * 0.5); c.lineTo(0, r * 0.56);
    c.stroke();
  }
  c.restore();
}

export function drawEnemyMarker(ctx, x, y, r, kind, color = "#ff5a78") {
  drawShapeCue(ctx, x, y, r, kind, color, 1.8);
}
