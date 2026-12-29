// 裂渊试炼场地板缓存：与裂渊城统一雨夜霓虹天台/悬空作战甲板画风（深蓝湿润混凝土分块 + 霓虹反光水洼 + 粗墨警示边栏 + 细雨氛围）
const decks = [
  ["裂隙天台", "#38f2ff", "#101b32", 8],
  ["脉冲桥面", "#62a9ff", "#111c36", 4],
  ["断层平台", "#ff9f43", "#221622", 3],
  ["轨道停机坪", "#5ef2c2", "#0d222a", 8],
  ["双影回廊", "#c084fc", "#1c1334", 6],
  ["蜂巢中庭", "#f5c451", "#1e1a1a", 6],
  ["棱镜广场", "#7dd3fc", "#101c34", 4],
  ["熔炉高台", "#ff7a3d", "#28151c", 6],
  ["蚀影天台", "#b58cff", "#191230", 3],
  ["王座试炼坛", "#ff4d7a", "#261224", 10],
  ["雷暴演武场", "#7dd3fc", "#141a38", 5],
];

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

export function createDeck(width, height, index) {
  const [label, accent, tint, sides] = decks[index] || decks[0];
  const rgb = hexRgb(accent);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d");
  const cx = width / 2, cy = height / 2;

  // 1. 深蓝雨夜湿润混凝土天台底板（告别冷清黑绿 CAD 网格）
  const base = c.createRadialGradient(cx, cy, 40, cx, cy, width * 0.62);
  base.addColorStop(0, tint);
  base.addColorStop(0.72, "#0c1326");
  base.addColorStop(1, "#070b17");
  c.fillStyle = base;
  c.fillRect(0, 0, width, height);

  // 2. 工业湿润混凝土微噪点、钢板大砖接缝、铆钉与风化细裂纹
  let seed = 1337 + index * 97;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 650; i++) {
    c.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${(0.015 + rnd() * 0.03).toFixed(3)})` : `rgba(2,4,10,${(0.08 + rnd() * 0.14).toFixed(3)})`;
    const sz = 1.5 + rnd() * 3.5;
    c.fillRect(20 + rnd() * (width - 40), 20 + rnd() * (height - 40), sz, sz);
  }
  const tile = 96;
  c.strokeStyle = "rgba(4,7,16,0.62)";
  c.lineWidth = 2;
  c.beginPath();
  for (let x = tile; x < width; x += tile) { c.moveTo(x, 20); c.lineTo(x, height - 20); }
  for (let y = tile; y < height; y += tile) { c.moveTo(20, y); c.lineTo(width - 20, y); }
  c.stroke();
  c.strokeStyle = "rgba(255,255,255,0.045)";
  c.lineWidth = 1;
  c.beginPath();
  for (let x = tile + 2; x < width; x += tile) { c.moveTo(x, 20); c.lineTo(x, height - 20); }
  for (let y = tile + 2; y < height; y += tile) { c.moveTo(20, y); c.lineTo(width - 20, y); }
  c.stroke();
  // 天台铆钉与排水检修格栅（呼应裂渊城雨港工业质感）
  for (const [gx, gy, gw, gh] of [[cx - 430, cy - 230, 64, 34], [cx + 366, cy - 230, 64, 34], [cx - 430, cy + 196, 64, 34], [cx + 366, cy + 196, 64, 34]]) {
    c.fillStyle = "#080e1c"; c.strokeStyle = "#040712"; c.lineWidth = 3;
    c.fillRect(gx, gy, gw, gh); c.strokeRect(gx, gy, gw, gh);
    c.strokeStyle = "rgba(140,185,235,0.22)"; c.lineWidth = 1.6;
    for (let sx = gx + 8; sx < gx + gw - 4; sx += 9) { c.beginPath(); c.moveTo(sx, gy + 4); c.lineTo(sx, gy + gh - 4); c.stroke(); }
  }
  // 混凝土风化裂缝
  c.strokeStyle = "rgba(3,6,14,0.65)"; c.lineWidth = 1.8;
  for (const [kx, ky, dx1, dy1, dx2, dy2] of [
    [cx - 190, cy - 110, 26, 14, 52, 6], [cx + 210, cy + 95, -24, 18, -46, 30],
    [cx - 140, cy + 165, 30, -12, 62, -4], [cx + 155, cy - 180, -28, -10, -56, 8],
  ]) {
    c.beginPath(); c.moveTo(kx, ky); c.lineTo(kx + dx1, ky + dy1); c.lineTo(kx + dx2, ky + dy2); c.stroke();
  }

  // 3. 湿润雨夜不规则漫改反光水洼（多瓣有机轮廓 + 重墨湿边 + 霓虹灯带倒影）
  const puddles = [
    [cx - 320, cy - 165, 92, 32, accent],
    [cx + 310, cy - 145, 86, 28, "#ff5a78"],
    [cx - 275, cy + 185, 98, 30, "#f5c451"],
    [cx + 325, cy + 170, 88, 30, accent],
    [cx + 12,  cy - 255, 72, 22, "#b58cff"],
  ];
  for (const [px, py, rx, ry, col] of puddles) {
    c.save();
    c.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const wobble = 0.84 + 0.16 * Math.sin(a * 3 + px * 0.03) + 0.09 * Math.cos(a * 5 + py * 0.02);
      const vx = px + Math.cos(a) * rx * wobble, vy = py + Math.sin(a) * ry * wobble;
      if (i === 0) c.moveTo(vx, vy); else c.lineTo(vx, vy);
    }
    c.closePath();
    c.fillStyle = "rgba(4,8,20,0.56)"; c.fill();
    c.strokeStyle = "rgba(2,5,12,0.72)"; c.lineWidth = 2.2; c.stroke();
    c.clip();
    const pg = c.createRadialGradient(px - rx * 0.18, py, 4, px, py, rx * 1.05);
    pg.addColorStop(0, `rgba(${hexRgb(col)},0.26)`);
    pg.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = pg; c.fillRect(px - rx * 1.2, py - ry * 1.2, rx * 2.4, ry * 2.4);
    // 霓虹倒影横纹高光
    c.fillStyle = `rgba(${hexRgb(col)},0.22)`;
    c.fillRect(px - rx * 0.45, py - 4, rx * 0.85, 3);
    c.fillStyle = "rgba(255,255,255,0.16)";
    c.fillRect(px - rx * 0.25, py + 4, rx * 0.48, 2);
    c.restore();
  }

  // 4. 场心漫改建筑铭牌与多边装甲演武台边界
  c.save();
  c.translate(cx, cy);
  c.fillStyle = "rgba(7,12,24,0.42)";
  c.strokeStyle = "#050817";
  c.lineWidth = 5;
  c.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = i * 2 * Math.PI / sides;
    c.lineTo(Math.sin(a) * 218, -Math.cos(a) * 218);
  }
  c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = `rgba(${rgb},0.34)`;
  c.lineWidth = 2; c.stroke();

  c.strokeStyle = `rgba(${rgb},0.18)`;
  c.lineWidth = 1.5;
  c.beginPath(); c.arc(0, 0, 152, 0, Math.PI * 2); c.stroke();

  c.fillStyle = `rgba(${rgb},0.16)`;
  c.textAlign = "center";
  c.font = '900 76px "PingFang SC",system-ui,sans-serif';
  c.fillText(index === 10 ? "90" : String(index + 1).padStart(2, "0"), 0, 20);
  c.font = '800 13px "PingFang SC",ui-monospace,monospace';
  c.fillText(label, 0, 48);

  // 5. 四角高台灯光导轨与天台女儿墙斜纹警示带
  for (const side of [-1, 1]) {
    c.save(); c.scale(side, 1);
    for (const sign of [-1, 1]) {
      c.save(); c.scale(1, sign);
      // 角落霓虹泛光投射
      const cg = c.createRadialGradient(cx - 24, cy - 24, 6, cx - 24, cy - 24, 240);
      cg.addColorStop(0, `rgba(${rgb},0.22)`);
      cg.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = cg; c.fillRect(cx - 260, cy - 260, 260, 260);
      // 粗墨装甲护角
      c.strokeStyle = "#050817"; c.lineWidth = 7;
      c.beginPath(); c.moveTo(cx - 136, cy - 18); c.lineTo(cx - 52, cy - 18); c.lineTo(cx - 18, cy - 52); c.lineTo(cx - 18, cy - 136); c.stroke();
      c.strokeStyle = `rgba(${rgb},0.72)`; c.lineWidth = 2.6; c.stroke();
      // 边缘警示斜纹灯格
      c.fillStyle = "rgba(245,196,81,0.34)";
      for (let i = 0; i < 8; i++) c.fillRect(cx - 230 + i * 11, cy - 24, 6, 9);
      c.restore();
    }
    c.restore();
  }
  c.restore();

  // 6. 天台外沿重墨护栏 + 霓虹亮边（零空黑边缘割裂）
  c.strokeStyle = "#050817";
  c.lineWidth = 14;
  c.strokeRect(7, 7, width - 14, height - 14);
  c.strokeStyle = `rgba(${rgb},0.68)`;
  c.lineWidth = 3;
  c.strokeRect(12, 12, width - 24, height - 24);
  c.strokeStyle = "rgba(255,255,255,0.16)";
  c.lineWidth = 1;
  c.strokeRect(16, 16, width - 32, height - 32);

  return { canvas, index, accent, sides };
}

export function drawDeck(ctx, deck, time) {
  const { canvas, sides, accent } = deck;
  ctx.drawImage(canvas, 0, 0);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(time * 0.085);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.6;
  ctx.globalAlpha = 0.24;
  for (let i = 0; i < sides; i++) {
    ctx.rotate(2 * Math.PI / sides);
    ctx.beginPath();
    ctx.arc(0, 0, 224, 0, 3.6 / sides);
    ctx.stroke();
  }
  ctx.restore();

  // 轻柔斜雨丝（与裂渊城雨夜一脉相承，极低透明度绝不遮挡弹幕）
  ctx.save();
  ctx.strokeStyle = "rgba(186,230,253,0.14)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  const W = canvas.width, H = canvas.height;
  for (let i = 0; i < 36; i++) {
    const rx = ((i * 197 + time * 140) % W);
    const ry = ((i * 131 + time * 640) % H);
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 7, ry + 22);
  }
  ctx.stroke();
  ctx.restore();
}
