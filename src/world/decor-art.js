// V0081 城外十二图路边装饰与地标重画：统一加细描边、亮边高光与程序化细节，按 2×size 局部坐标作画。
import { TAU, OUTLINE, hexRgba, glowOrb, strokeRim } from "./art-style.js";
import { glow, canvas } from "./city.js";

const grad = (g, x0, y0, x1, y1, a, b, c) => {
  const q = g.createLinearGradient(x0, y0, x1, y1);
  q.addColorStop(0, a); q.addColorStop(0.55, b); q.addColorStop(1, c || b);
  return q;
};

export const DECOR_ART = {
  tree(g, s, c, r) {
    // 月夜赛博植物树冠：深青黑曜三层重墨叶冠 + 霓虹荧光孢子花簇（彻底告别粉白卡通雏菊）
    const crown = (radius, bumps, dx, dy, fill, line) => {
      const turn = r() * TAU; g.beginPath();
      for (let i = 0; i < bumps; i++) { const a = turn + i / bumps * TAU, b = turn + (i + 1) / bumps * TAU, m = (a + b) / 2, out = radius * (1.18 + r() * 0.14); if (!i) g.moveTo(dx + Math.cos(a) * radius, dy + Math.sin(a) * radius); g.quadraticCurveTo(dx + Math.cos(m) * out * 1.1, dy + Math.sin(m) * out * 1.1, dx + Math.cos(b) * radius, dy + Math.sin(b) * radius); }
      g.closePath(); if (line) { g.lineJoin = "round"; g.lineWidth = line; g.strokeStyle = OUTLINE; g.stroke(); } g.fillStyle = fill; g.fill();
    };
    crown(s * 0.74, 11, 0, 0, "#0c2028", s * 0.11);
    crown(s * 0.58, 9, -s * 0.05, -s * 0.06, "#1a3c40", s * 0.04);
    crown(s * 0.36, 7, -s * 0.13, -s * 0.14, "#295c5a");
    crown(s * 0.17, 5, -s * 0.21, -s * 0.22, hexRgba(c[2], 0.52));
    // 叶脉微光丝与星光孢子点（贴合雨夜赛博漫画质感）
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + r() * 0.45, d = s * (0.28 + r() * 0.34), x = Math.cos(a) * d, y = Math.sin(a) * d, rad = s * (0.04 + r() * 0.025);
      const col = i % 3 === 0 ? c[3] : c[2];
      g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.42;
      g.drawImage(glow(col), x - rad * 4, y - rad * 4, rad * 8, rad * 8); g.restore();
      g.fillStyle = OUTLINE; g.beginPath(); g.arc(x, y, rad * 1.45, 0, TAU); g.fill();
      g.fillStyle = col; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
      g.fillStyle = "#ffffff"; g.beginPath(); g.arc(x - rad * 0.25, y - rad * 0.25, rad * 0.38, 0, TAU); g.fill();
    }
  },
  bamboo(g, s, c, r) {
    // 粗墨线月夜竹林：深青墨绿层叠竹冠 + 粗黑描边分节竹竿（彻底告别漂浮浅黄细枝）
    g.fillStyle = "rgba(0,0,0,0.42)"; g.beginPath(); g.ellipse(s * 0.06, s * 0.12, s * 0.58, s * 0.36, 0.3, 0, TAU); g.fill();
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * TAU + r() * 0.4, d = s * (0.2 + r() * 0.32), rx = s * (0.26 + r() * 0.12), ry = rx * 0.62;
      const cx = Math.cos(a) * d, cy = Math.sin(a) * d;
      g.save(); g.translate(cx, cy); g.rotate(a + 0.4);
      g.fillStyle = OUTLINE; g.beginPath(); g.ellipse(0, 0, rx + s * 0.06, ry + s * 0.06, 0, 0, TAU); g.fill();
      g.fillStyle = i % 2 ? "#15362d" : "#0e2621"; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill();
      g.fillStyle = "#265446"; g.beginPath(); g.ellipse(-rx * 0.16, -ry * 0.16, rx * 0.58, ry * 0.5, 0, 0, TAU); g.fill();
      g.restore();
    }
    for (let i = 0; i < 6; i++) {
      const bx = -s * 0.28 + r() * s * 0.56, by = s * 0.22 + r() * s * 0.22;
      const ang = -Math.PI * 0.5 + (r() - 0.5) * 0.72, len = s * (0.58 + r() * 0.34);
      const tx = bx + Math.cos(ang) * len, ty = by + Math.sin(ang) * len;
      g.strokeStyle = OUTLINE; g.lineWidth = s * 0.085; g.lineCap = "round"; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke();
      g.strokeStyle = i % 2 ? "#2e6b54" : "#1f4e3e"; g.lineWidth = s * 0.042; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke();
      g.strokeStyle = hexRgba(c[2], 0.55); g.lineWidth = s * 0.014; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke();
      g.strokeStyle = OUTLINE; g.lineWidth = s * 0.036;
      for (let k = 1; k <= 3; k++) { const u = k / 4, px = bx + (tx - bx) * u, py = by + (ty - by) * u; g.beginPath(); g.moveTo(px - s * 0.04, py); g.lineTo(px + s * 0.04, py); g.stroke(); }
      for (let k = 0; k < 3; k++) {
        const la = ang + (k - 1) * 0.42, L = s * (0.2 + r() * 0.1);
        g.save(); g.translate(tx + Math.cos(la) * L * 0.45, ty + Math.sin(la) * L * 0.45); g.rotate(la);
        g.fillStyle = OUTLINE; g.beginPath(); g.ellipse(0, 0, L * 0.58, s * 0.068, 0, 0, TAU); g.fill();
        g.fillStyle = k === 1 ? "#3a7d62" : "#225342"; g.beginPath(); g.ellipse(0, 0, L * 0.48, s * 0.04, 0, 0, TAU); g.fill();
        g.restore();
      }
    }
  },
  gear(g, s, c) {
    const n = 16;
    const path = (rad) => { g.beginPath(); for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * TAU, d = i % 4 < 2 ? s * rad : s * rad * 0.82; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); };
    g.save(); g.rotate(0.1);
    path(0.98); g.fillStyle = OUTLINE; g.fill();
    path(0.94); g.fillStyle = grad(g, -s, -s, s, s, c[2], c[1], c[0]); g.fill();
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.03; g.stroke();
    g.strokeStyle = hexRgba(c[2], 0.8); g.lineWidth = s * 0.018; g.beginPath(); g.arc(0, 0, s * 0.94, 0, TAU); g.stroke();
    g.globalCompositeOperation = "destination-out"; g.beginPath(); g.arc(0, 0, s * 0.52, 0, TAU); g.fill(); g.globalCompositeOperation = "source-over";
    g.fillStyle = "#08101c"; g.beginPath(); g.arc(0, 0, s * 0.55, 0, TAU); g.fill();
    g.strokeStyle = hexRgba(c[3], 0.75); g.lineWidth = s * 0.03; g.beginPath(); g.arc(0, 0, s * 0.53, 0, TAU); g.stroke();
    g.strokeStyle = c[1]; g.lineWidth = s * 0.08; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI + 0.4; g.beginPath(); g.moveTo(Math.cos(a) * s * 0.56, Math.sin(a) * s * 0.56); g.lineTo(-Math.cos(a) * s * 0.56, -Math.sin(a) * s * 0.56); g.stroke(); }
    g.strokeStyle = "rgba(255,255,255,0.36)"; g.lineWidth = s * 0.014; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI + 0.4; g.beginPath(); g.moveTo(Math.cos(a) * s * 0.1, Math.sin(a) * s * 0.1); g.lineTo(Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5); g.stroke(); }
    g.fillStyle = c[3]; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.02; g.beginPath(); g.arc(0, 0, s * 0.15, 0, TAU); g.fill(); g.stroke();
    g.restore();
  },
  mast(g, s, c) {
    // 沉船桅杆 + 破帆
    g.save(); g.rotate(-0.14 + Math.sin((c[0].length || 1) * 0) * 0);
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.13; g.lineCap = "round"; g.beginPath(); g.moveTo(0, -s * 0.9); g.lineTo(0, s * 0.86); g.stroke();
    g.strokeStyle = grad(g, 0, -s, 0, s, c[3], "#6a4a30", "#2a1a10"); g.lineWidth = s * 0.075; g.beginPath(); g.moveTo(0, -s * 0.9); g.lineTo(0, s * 0.86); g.stroke();
    g.beginPath(); g.moveTo(-s * 0.9, -s * 0.22); g.quadraticCurveTo(0, s * 0.58, s * 0.9, -s * 0.22); g.lineTo(s * 0.7, -s * 0.36); g.quadraticCurveTo(0, s * 0.18, -s * 0.7, -s * 0.36); g.closePath();
    g.fillStyle = grad(g, -s * 0.8, -s * 0.3, s * 0.8, s * 0.3, "#f6f2e6", "#b8b2a2", "#5a584e"); g.fill();
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.025; g.stroke();
    g.strokeStyle = "rgba(80,66,50,0.5)"; g.lineWidth = s * 0.02; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * s * 0.22, -s * 0.3); g.quadraticCurveTo(i * s * 0.26, 0, i * s * 0.22, s * 0.28); g.stroke(); }
    g.fillStyle = "#1a1410"; g.strokeStyle = hexRgba(c[2], 0.8); g.lineWidth = s * 0.025; g.beginPath(); g.arc(0, -s * 0.58, s * 0.16, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = c[3]; g.beginPath(); g.arc(0, -s * 0.58, s * 0.06, 0, TAU); g.fill();
    g.restore();
  },
  hull(g, s, c) {
    g.rotate(0.5);
    const p = () => { g.beginPath(); g.moveTo(-s * 0.95, 0); g.quadraticCurveTo(-s * 0.5, -s * 0.42, s * 0.1, -s * 0.36); g.lineTo(s * 0.24, -s * 0.1); g.lineTo(s * 0.04, s * 0.06); g.lineTo(s * 0.2, s * 0.34); g.quadraticCurveTo(-s * 0.5, s * 0.42, -s * 0.95, 0); g.closePath(); };
    p(); g.fillStyle = OUTLINE; g.fill();
    g.save(); g.scale(0.96, 0.92); p(); g.fillStyle = grad(g, -s, -s * 0.3, s * 0.2, s * 0.3, "#6a4e3e", "#33241e", "#140e0c"); g.fill(); g.strokeStyle = hexRgba(c[3], 0.75); g.lineWidth = s * 0.025; g.stroke(); g.restore();
    g.strokeStyle = "#7a6250"; g.lineWidth = s * 0.045; for (let i = 0; i < 7; i++) { const x = -s * 0.7 + i * s * 0.14; g.beginPath(); g.moveTo(x, -s * 0.28); g.quadraticCurveTo(x + s * 0.05, 0, x, s * 0.28); g.stroke(); }
    g.strokeStyle = "rgba(255,220,180,0.35)"; g.lineWidth = s * 0.015; for (let i = 0; i < 7; i++) { const x = -s * 0.68 + i * s * 0.14; g.beginPath(); g.moveTo(x, -s * 0.24); g.quadraticCurveTo(x + s * 0.04, -s * 0.1, x, 0); g.stroke(); }
    // 破洞与海草
    g.fillStyle = "#08121c"; g.beginPath(); g.ellipse(s * 0.16, s * 0.08, s * 0.16, s * 0.1, 0.3, 0, TAU); g.fill();
    g.strokeStyle = hexRgba(c[2], 0.8); g.lineWidth = s * 0.02; g.stroke();
    g.strokeStyle = "#4f8a6a"; g.lineWidth = s * 0.03; g.lineCap = "round"; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(-s * 0.9, k * s * 0.08); g.quadraticCurveTo(-s * 1.02, k * s * 0.2, -s * 0.94, k * s * 0.32); g.stroke(); }
  },
  coil(g, s, c) {
    // 粗墨线实体铁塔特斯拉线圈：深黑曜八角铁座 + 绝缘瓷环 + 高压电弧核心
    const oct = (rad) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + Math.PI / 8; i ? g.lineTo(Math.cos(a) * s * rad, Math.sin(a) * s * rad) : g.moveTo(Math.cos(a) * s * rad, Math.sin(a) * s * rad); } g.closePath(); };
    oct(0.92); g.fillStyle = OUTLINE; g.fill();
    oct(0.84); g.fillStyle = "#14182e"; g.fill();
    oct(0.68); g.fillStyle = "#22294a"; g.fill(); g.strokeStyle = OUTLINE; g.lineWidth = s * 0.04; g.stroke();
    for (let i = 3; i >= 1; i--) {
      const r = s * (0.2 + i * 0.16);
      g.strokeStyle = OUTLINE; g.lineWidth = s * 0.08; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
      g.strokeStyle = i % 2 ? "#4a5a96" : c[2]; g.lineWidth = s * 0.032; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
    }
    glowOrb(g, 0, 0, s * 0.36, c[3], 0.45);
    g.fillStyle = OUTLINE; g.beginPath(); g.arc(0, 0, s * 0.22, 0, TAU); g.fill();
    g.fillStyle = c[2]; g.beginPath(); g.arc(0, 0, s * 0.15, 0, TAU); g.fill();
    g.fillStyle = "#ffffff"; g.beginPath(); g.arc(-s * 0.04, -s * 0.04, s * 0.06, 0, TAU); g.fill();
    g.strokeStyle = hexRgba(c[3], 0.82); g.lineWidth = s * 0.026; g.lineJoin = "round";
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.35; g.beginPath(); g.moveTo(Math.cos(a) * s * 0.2, Math.sin(a) * s * 0.2); g.lineTo(Math.cos(a + 0.18) * s * 0.5, Math.sin(a + 0.18) * s * 0.5); g.lineTo(Math.cos(a - 0.1) * s * 0.8, Math.sin(a - 0.1) * s * 0.8); g.stroke(); }
  },
  tent(g, s, c) {
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? "#fff3e2" : c[2]; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, s * 0.92, i / 16 * TAU, (i + 1) / 16 * TAU); g.fill(); }
    const q = g.createRadialGradient(-s * 0.2, -s * 0.2, 0, 0, 0, s);
    q.addColorStop(0, "rgba(255,255,255,0.26)"); q.addColorStop(1, "rgba(0,0,0,0.6)");
    g.fillStyle = q; g.beginPath(); g.arc(0, 0, s * 0.92, 0, TAU); g.fill();
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.055; g.stroke();
    g.strokeStyle = hexRgba(c[3], 0.85); g.lineWidth = s * 0.025; g.stroke();
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.strokeStyle = "rgba(3,5,12,0.35)"; g.lineWidth = s * 0.014; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * s * 0.9, Math.sin(a) * s * 0.9); g.stroke(); }
    g.fillStyle = c[3]; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.02; g.beginPath(); g.arc(0, 0, s * 0.1, 0, TAU); g.fill(); g.stroke();
  },
  wheel(g, s, c) {
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.08; for (const k of [0.88, 0.78]) { g.beginPath(); g.arc(0, 0, s * k, 0, TAU); g.stroke(); }
    g.strokeStyle = c[3]; g.lineWidth = s * 0.03; for (const k of [0.88, 0.78]) { g.beginPath(); g.arc(0, 0, s * k, 0, TAU); g.stroke(); }
    g.lineWidth = s * 0.016; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.03; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * s * 0.86, Math.sin(a) * s * 0.86); g.stroke(); g.strokeStyle = "rgba(255,255,255,0.4)"; g.lineWidth = s * 0.012; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * s * 0.86, Math.sin(a) * s * 0.86); g.stroke(); g.fillStyle = i % 2 ? c[2] : c[3]; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.02; g.beginPath(); g.arc(Math.cos(a) * s * 0.88, Math.sin(a) * s * 0.88, s * 0.075, 0, TAU); g.fill(); g.stroke(); }
    g.fillStyle = c[2]; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.02; g.beginPath(); g.arc(0, 0, s * 0.13, 0, TAU); g.fill(); g.stroke();
  },
  bell(g, s, c) {
    // 粗墨线古铜巨钟：平涂赛璐珞暗铜色阶 + 粗墨环带 + 钟乳铆钉（告别塑料径向渐变）
    for (const [k, darkCol, midCol, hiCol] of [[0.92, "#1f1912", "#3a2e1c", "#59482c"], [0.74, "#2d2316", "#544225", "#7a6134"], [0.5, "#3d301c", "#6f5830", "#9c7c44"], [0.24, "#544224", "#987a42", "#d8ba74"]]) {
      g.fillStyle = OUTLINE; g.beginPath(); g.arc(0, 0, s * (k + 0.045), 0, TAU); g.fill();
      g.fillStyle = darkCol; g.beginPath(); g.arc(0, 0, s * k, 0, TAU); g.fill();
      g.fillStyle = midCol; g.beginPath(); g.arc(-s * 0.04, -s * 0.04, s * k * 0.86, 0, TAU); g.fill();
      g.fillStyle = hiCol; g.beginPath(); g.arc(-s * k * 0.22, -s * k * 0.22, s * k * 0.36, 0, TAU); g.fill();
    }
    g.fillStyle = OUTLINE;
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; g.beginPath(); g.arc(Math.cos(a) * s * 0.63, Math.sin(a) * s * 0.63, s * 0.048, 0, TAU); g.fill(); }
    g.fillStyle = "#c8a962";
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; g.beginPath(); g.arc(Math.cos(a) * s * 0.63 - s * 0.01, Math.sin(a) * s * 0.63 - s * 0.01, s * 0.025, 0, TAU); g.fill(); }
    glowOrb(g, 0, 0, s * 0.16, c[3], 0.35);
  },
  eye(g, s, c) {
    // 粗墨线装甲探照灯炮塔：八角暗钢炮壳 + 机械快门护板 + 深红警报透镜（告别扁平剪贴画靶心）
    const oct = (rad) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + Math.PI / 8; i ? g.lineTo(Math.cos(a) * s * rad, Math.sin(a) * s * rad) : g.moveTo(Math.cos(a) * s * rad, Math.sin(a) * s * rad); } g.closePath(); };
    oct(0.98); g.fillStyle = OUTLINE; g.fill();
    oct(0.88); g.fillStyle = "#181d2c"; g.fill();
    oct(0.76); g.fillStyle = "#2b3248"; g.fill(); g.strokeStyle = OUTLINE; g.lineWidth = s * 0.04; g.stroke();
    // 四向机械快门叶片与铆钉
    for (let i = 0; i < 4; i++) {
      g.save(); g.rotate(i * Math.PI / 2 + Math.PI / 4);
      g.fillStyle = OUTLINE; g.fillRect(-s * 0.16, -s * 0.86, s * 0.32, s * 0.24);
      g.fillStyle = "#3f4964"; g.fillRect(-s * 0.12, -s * 0.82, s * 0.24, s * 0.16);
      g.fillStyle = c[3]; g.beginPath(); g.arc(0, -s * 0.74, s * 0.032, 0, TAU); g.fill();
      g.restore();
    }
    g.fillStyle = OUTLINE; g.beginPath(); g.arc(0, 0, s * 0.56, 0, TAU); g.fill();
    g.fillStyle = "#11101a"; g.beginPath(); g.arc(0, 0, s * 0.48, 0, TAU); g.fill();
    glowOrb(g, 0, 0, s * 0.44, c[2], 0.5);
    g.fillStyle = c[2]; g.beginPath(); g.arc(0, 0, s * 0.34, 0, TAU); g.fill();
    g.fillStyle = "#ffccd5"; g.beginPath(); g.arc(-s * 0.07, -s * 0.07, s * 0.18, 0, TAU); g.fill();
    g.fillStyle = "#0b0914"; g.beginPath(); g.arc(0, 0, s * 0.14, 0, TAU); g.fill();
    g.fillStyle = "#ffffff"; g.beginPath(); g.arc(-s * 0.12, -s * 0.12, s * 0.055, 0, TAU); g.fill();
  },
  bone(g, s, c, r) {
    // 暗夜月光巨兽肋骨：深灰褐暗影骨体 + 粗墨轮廓（不抢主角风头）
    g.save(); const k = r() < 0.5 ? 1 : -1;
    g.strokeStyle = OUTLINE; g.lineCap = "round"; g.lineWidth = s * 0.24; g.beginPath(); g.moveTo(-s * 0.76, k * s * 0.36); g.quadraticCurveTo(0, -k * s * 0.54, s * 0.76, k * s * 0.28); g.stroke();
    g.strokeStyle = "#4d423a"; g.lineWidth = s * 0.14; g.beginPath(); g.moveTo(-s * 0.74, k * s * 0.35); g.quadraticCurveTo(0, -k * s * 0.52, s * 0.74, k * s * 0.27); g.stroke();
    g.strokeStyle = "#7a6858"; g.lineWidth = s * 0.05; g.beginPath(); g.moveTo(-s * 0.62, k * s * 0.28); g.quadraticCurveTo(-s * 0.05, -k * s * 0.46, s * 0.55, k * s * 0.18); g.stroke();
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.032; for (let i = -2; i <= 2; i++) { const x = i * s * 0.2; g.beginPath(); g.moveTo(x, -k * s * 0.12); g.lineTo(x + s * 0.05, k * s * 0.12); g.stroke(); }
    g.restore();
  },
  lantern(g, s, c) {
    glowOrb(g, 0, 0, s * 0.42, c[2], 0.48);
    g.fillStyle = OUTLINE; g.beginPath(); g.arc(0, 0, s * 0.4, 0, TAU); g.fill();
    g.fillStyle = c[2]; g.beginPath(); g.arc(0, 0, s * 0.31, 0, TAU); g.fill();
    g.fillStyle = c[3]; g.beginPath(); g.arc(-s * 0.04, -s * 0.04, s * 0.22, 0, TAU); g.fill();
    g.fillStyle = "#fff8dc"; g.beginPath(); g.arc(-s * 0.08, -s * 0.08, s * 0.1, 0, TAU); g.fill();
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.032; for (let i = 1; i < 3; i++) { g.beginPath(); g.ellipse(0, 0, s * 0.31 * i / 3, s * 0.31, 0, 0, TAU); g.stroke(); }
    g.fillStyle = OUTLINE; g.fillRect(-s * 0.13, -s * 0.48, s * 0.26, s * 0.12); g.fillRect(-s * 0.13, s * 0.36, s * 0.26, s * 0.12);
    g.fillStyle = "#c89d4c"; g.fillRect(-s * 0.09, -s * 0.44, s * 0.18, s * 0.06); g.fillRect(-s * 0.09, s * 0.39, s * 0.18, s * 0.06);
  },
  book(g, s, c, r) {
    // 暗夜精装禁书：深革暗红/藏青硬封 + 泛黄暗羊皮纸 + 粗墨扣带（告别刺眼大白书）
    g.fillStyle = OUTLINE; g.beginPath(); g.roundRect(-s * 0.86, -s * 0.62, s * 1.72, s * 1.24, s * 0.09); g.fill();
    g.fillStyle = ["#3a1e24", "#1d2a3d", "#33241c"][Math.floor(r() * 3)]; g.beginPath(); g.roundRect(-s * 0.78, -s * 0.54, s * 1.56, s * 1.08, s * 0.06); g.fill();
    g.strokeStyle = hexRgba(c[2], 0.5); g.lineWidth = s * 0.025; g.stroke();
    g.fillStyle = "#5c4d3e";
    g.beginPath(); g.moveTo(0, -s * 0.42); g.quadraticCurveTo(-s * 0.36, -s * 0.52, -s * 0.68, -s * 0.42); g.lineTo(-s * 0.68, s * 0.42); g.quadraticCurveTo(-s * 0.36, s * 0.34, 0, s * 0.42); g.quadraticCurveTo(s * 0.36, s * 0.34, s * 0.68, s * 0.42); g.lineTo(s * 0.68, -s * 0.42); g.quadraticCurveTo(s * 0.36, -s * 0.52, 0, -s * 0.42); g.fill();
    g.fillStyle = "#8a755e";
    g.beginPath(); g.moveTo(-s * 0.04, -s * 0.38); g.quadraticCurveTo(-s * 0.34, -s * 0.46, -s * 0.62, -s * 0.38); g.lineTo(-s * 0.62, s * 0.36); g.quadraticCurveTo(-s * 0.34, s * 0.3, -s * 0.04, s * 0.36); g.closePath(); g.fill();
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.032; g.beginPath(); g.moveTo(0, -s * 0.44); g.lineTo(0, s * 0.44); g.stroke();
    g.strokeStyle = "rgba(18,12,16,0.55)"; g.lineWidth = s * 0.024; for (let i = -2; i <= 2; i++) for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * s * 0.14, i * s * 0.13); g.lineTo(k * s * 0.54, i * s * 0.13); g.stroke(); }
    g.fillStyle = "#c93855"; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.02; g.beginPath(); g.moveTo(s * 0.3, -s * 0.5); g.lineTo(s * 0.42, -s * 0.5); g.lineTo(s * 0.42, -s * 0.12); g.lineTo(s * 0.36, -s * 0.2); g.lineTo(s * 0.3, -s * 0.12); g.closePath(); g.fill(); g.stroke();
  },
  scroll(g, s, c) {
    // 墨影回廊专属悬垂水墨卷轴：黑曜卷轴杆 + 暗黛宣纸 + 泼墨书法笔触
    g.fillStyle = OUTLINE; g.beginPath(); g.roundRect(-s * 0.48, -s * 0.84, s * 0.96, s * 1.68, s * 0.06); g.fill();
    g.fillStyle = "#2b283c"; g.fillRect(-s * 0.4, -s * 0.72, s * 0.8, s * 1.44);
    g.fillStyle = "#48425e"; g.fillRect(-s * 0.32, -s * 0.62, s * 0.64, s * 1.24);
    // 上下暗金滚轴
    for (const y of [-s * 0.76, s * 0.66]) {
      g.fillStyle = OUTLINE; g.beginPath(); g.roundRect(-s * 0.62, y - s * 0.04, s * 1.24, s * 0.18, s * 0.06); g.fill();
      g.fillStyle = "#6b5a42"; g.fillRect(-s * 0.54, y, s * 1.08, s * 0.1);
      g.fillStyle = c[3]; g.fillRect(-s * 0.58, y + s * 0.01, s * 0.1, s * 0.08); g.fillRect(s * 0.48, y + s * 0.01, s * 0.1, s * 0.08);
    }
    // 泼墨飞白笔迹 + 朱红印章
    g.strokeStyle = "#090814"; g.lineWidth = s * 0.085; g.lineCap = "round";
    g.beginPath(); g.moveTo(-s * 0.14, -s * 0.44); g.quadraticCurveTo(s * 0.16, -s * 0.24, -s * 0.08, 0); g.quadraticCurveTo(s * 0.18, s * 0.18, 0, s * 0.42); g.stroke();
    g.strokeStyle = hexRgba(c[2], 0.55); g.lineWidth = s * 0.024;
    g.beginPath(); g.moveTo(-s * 0.12, -s * 0.44); g.quadraticCurveTo(s * 0.14, -s * 0.24, -s * 0.06, 0); g.stroke();
    g.fillStyle = "#c93b56"; g.fillRect(s * 0.12, s * 0.34, s * 0.12, s * 0.12);
  },
  prop(g, s, c) {
    // 风暴飞艇暗钢涡轮螺旋桨：厚重铆接护圈 + 粗墨斜切暗铁桨叶
    g.fillStyle = OUTLINE; g.beginPath(); g.arc(0, 0, s * 0.94, 0, TAU); g.fill();
    g.fillStyle = "rgba(18,28,44,0.85)"; g.beginPath(); g.arc(0, 0, s * 0.84, 0, TAU); g.fill();
    g.strokeStyle = "#3c4e6b"; g.lineWidth = s * 0.05; g.beginPath(); g.arc(0, 0, s * 0.84, 0, TAU); g.stroke();
    for (let i = 0; i < 4; i++) {
      g.save(); g.rotate(i * TAU / 4 + 0.2);
      g.fillStyle = OUTLINE; g.beginPath(); g.moveTo(s * 0.1, -s * 0.06); g.lineTo(s * 0.82, -s * 0.22); g.lineTo(s * 0.88, s * 0.08); g.lineTo(s * 0.1, s * 0.1); g.closePath(); g.fill();
      g.fillStyle = "#32435c"; g.beginPath(); g.moveTo(s * 0.14, -s * 0.02); g.lineTo(s * 0.78, -s * 0.16); g.lineTo(s * 0.82, s * 0.04); g.lineTo(s * 0.14, s * 0.06); g.closePath(); g.fill();
      g.strokeStyle = hexRgba(c[2], 0.55); g.lineWidth = s * 0.02; g.beginPath(); g.moveTo(s * 0.18, -s * 0.03); g.lineTo(s * 0.76, -s * 0.14); g.stroke();
      g.restore();
    }
    g.fillStyle = OUTLINE; g.beginPath(); g.arc(0, 0, s * 0.22, 0, TAU); g.fill();
    g.fillStyle = "#4c5f7d"; g.beginPath(); g.arc(0, 0, s * 0.15, 0, TAU); g.fill();
    g.fillStyle = c[3]; g.beginPath(); g.arc(0, 0, s * 0.065, 0, TAU); g.fill();
  },
  balloon(g, s, c) {
    // 暗夜风暴铁甲飞艇囊：深铁蓝舰体 + 钢肋分段 + 警示尾翼（告别红白糖果玩具）
    g.save(); g.rotate(-0.22);
    const path = () => { g.beginPath(); g.ellipse(0, 0, s * 0.94, s * 0.4, 0, 0, TAU); };
    path(); g.fillStyle = OUTLINE; g.fill();
    g.save(); g.scale(0.94, 0.88); path(); g.fillStyle = "#182438"; g.fill(); g.restore();
    g.fillStyle = "#293b56"; g.beginPath(); g.ellipse(-s * 0.04, -s * 0.07, s * 0.82, s * 0.24, 0, 0, TAU); g.fill();
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.036;
    for (let i = -2; i <= 2; i++) { const x = i * s * 0.26; g.beginPath(); g.moveTo(x, -s * 0.34); g.quadraticCurveTo(x + s * 0.06, 0, x, s * 0.34); g.stroke(); }
    g.strokeStyle = hexRgba(c[2], 0.45); g.lineWidth = s * 0.025; g.beginPath(); g.moveTo(-s * 0.72, -s * 0.14); g.quadraticCurveTo(0, -s * 0.26, s * 0.72, -s * 0.14); g.stroke();
    g.strokeStyle = hexRgba(c[3], 0.75); g.lineWidth = s * 0.03; g.beginPath(); g.moveTo(-s * 0.84, 0); g.lineTo(s * 0.84, 0); g.stroke();
    g.restore();
  },
  carousel(g, s, c) {
    g.save(); g.globalAlpha = 0.3; g.globalCompositeOperation = "lighter"; g.drawImage(glow(c[2]), -s * 0.8, -s * 0.8, s * 1.6, s * 1.6); g.restore();
    g.fillStyle = "rgba(0,0,0,0.34)"; g.beginPath(); g.ellipse(s * 0.08, s * 0.16, s * 0.8, s * 0.34, 0, 0, TAU); g.fill();
    g.fillStyle = OUTLINE; g.beginPath(); g.ellipse(0, s * 0.12, s * 0.8, s * 0.32, 0, 0, TAU); g.fill();
    g.fillStyle = grad(g, 0, -s * 0.25, 0, s * 0.4, c[3], c[2], c[0]); g.beginPath(); g.ellipse(0, s * 0.1, s * 0.74, s * 0.27, 0, 0, TAU); g.fill();
    // 顶篷
    g.fillStyle = OUTLINE; g.beginPath(); g.moveTo(-s * 0.86, 0); g.quadraticCurveTo(0, -s * 0.92, s * 0.86, 0); g.closePath(); g.fill();
    const roof = grad(g, 0, -s * 0.8, 0, 0, c[3], c[2], c[1]);
    for (let i = 0; i < 6; i++) {
      const a0 = Math.PI + i * Math.PI / 6, a1 = a0 + Math.PI / 6;
      g.fillStyle = i % 2 ? roof : hexRgba(c[0], 0.92);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a0) * s * 0.78, Math.sin(a0) * s * 0.72); g.lineTo(Math.cos(a1) * s * 0.78, Math.sin(a1) * s * 0.72); g.closePath(); g.fill();
    }
    g.strokeStyle = hexRgba(c[3], 0.8); g.lineWidth = s * 0.026; g.beginPath(); g.moveTo(-s * 0.84, 0); g.quadraticCurveTo(0, -s * 0.88, s * 0.84, 0); g.stroke();
    // 立柱与木马
    g.strokeStyle = "#f5c451"; g.lineWidth = s * 0.035; for (const x of [-0.5, -0.16, 0.18, 0.52]) { g.beginPath(); g.moveTo(x * s, -s * 0.1); g.lineTo(x * s, s * 0.22); g.stroke(); }
    g.fillStyle = "#fff6da"; for (const [x, y] of [[-0.5, 0.12], [-0.16, 0.06], [0.18, 0.14], [0.52, 0.08]]) { g.beginPath(); g.ellipse(x * s, y * s, s * 0.12, s * 0.07, 0, 0, TAU); g.fill(); g.strokeStyle = hexRgba(c[2], 0.9); g.lineWidth = s * 0.02; g.stroke(); }
    // 旗串
    g.strokeStyle = hexRgba(c[3], 0.75); g.lineWidth = s * 0.018; g.beginPath(); g.moveTo(-s * 0.86, -s * 0.04); g.quadraticCurveTo(0, s * 0.4, s * 0.86, -s * 0.04); g.stroke();
    for (let i = 0; i < 7; i++) { const k = i / 6, x = (k * 2 - 1) * s * 0.8, y = (-0.04 + Math.sin(k * Math.PI) * 0.34) * s; g.fillStyle = i % 2 ? c[3] : c[2]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * 0.08, y + s * 0.03); g.lineTo(x, y + s * 0.12); g.closePath(); g.fill(); }
    g.fillStyle = c[3]; g.beginPath(); g.arc(0, -s * 0.54, s * 0.08, 0, TAU); g.fill();
  },
  mirror(g, s, c) {
    g.save(); g.globalAlpha = 0.34; g.globalCompositeOperation = "lighter"; g.drawImage(glow(c[2]), -s * 0.8, -s * 0.8, s * 1.6, s * 1.6); g.restore();
    g.fillStyle = OUTLINE; g.beginPath(); g.ellipse(0, s * 0.08, s * 0.86, s * 0.5, 0, 0, TAU); g.fill();
    const q = g.createLinearGradient(-s * 0.7, -s * 0.4, s * 0.7, s * 0.4); q.addColorStop(0, "#eaf4ff"); q.addColorStop(0.45, c[2]); q.addColorStop(1, "#1a2748");
    g.fillStyle = q; g.beginPath(); g.ellipse(0, s * 0.06, s * 0.8, s * 0.44, 0, 0, TAU); g.fill();
    g.strokeStyle = hexRgba(c[3], 0.8); g.lineWidth = s * 0.03; g.stroke();
    for (let i = 0; i < 4; i++) { g.strokeStyle = i % 2 ? hexRgba(c[3], 0.5) : "rgba(255,255,255,0.42)"; g.lineWidth = s * 0.024; g.beginPath(); g.ellipse(0, s * 0.06, s * (0.2 + i * 0.16), s * 0.44, 0, 0, TAU); g.stroke(); }
    g.strokeStyle = "rgba(255,255,255,0.6)"; g.lineWidth = s * 0.04; g.beginPath(); g.arc(0, s * 0.06, s * 0.66, -2.4, -1.4); g.stroke();
    // 框柱
    g.fillStyle = "#a9b8ff"; for (const k of [-1, 1]) { g.beginPath(); g.roundRect(k * s * 0.92 - s * 0.08, -s * 0.42, s * 0.16, s * 0.96, s * 0.06); g.fill(); g.strokeStyle = OUTLINE; g.lineWidth = s * 0.025; g.stroke(); }
  },
  rock(g, s, c, r) {
    // 实心重墨礁岩块：深色底影 → 中阶岩壁 → 左上高光棱面 + 裂纹（彻底修正此前外亮内暗的空心甜甜圈观感）
    const pts = Array.from({ length: 8 }, (_, i) => {
      const a = i / 8 * TAU + (r() - 0.5) * 0.22;
      const d = s * (0.64 + r() * 0.26);
      return [Math.cos(a) * d, Math.sin(a) * d];
    });
    const tracePts = (scale, ox, oy) => {
      g.beginPath();
      pts.forEach(([x, y], i) => i ? g.lineTo(x * scale + ox, y * scale + oy) : g.moveTo(x * scale + ox, y * scale + oy));
      g.closePath();
    };
    // 投影 + 粗黑外描边
    tracePts(1.06, s * 0.05, s * 0.07); g.fillStyle = "rgba(0,0,0,0.45)"; g.fill();
    tracePts(1.0, 0, 0); g.fillStyle = OUTLINE; g.fill();
    // 暗面岩体
    tracePts(0.92, 0, 0); g.fillStyle = "#162230"; g.fill();
    // 中阶岩面
    tracePts(0.74, -s * 0.05, -s * 0.06); g.fillStyle = "#2b4052"; g.fill();
    // 顶面高光棱面
    tracePts(0.46, -s * 0.12, -s * 0.13); g.fillStyle = "#48657a"; g.fill();
    // 岩体切线裂纹与微光水汽边
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.032;
    g.beginPath(); g.moveTo(-s * 0.32, -s * 0.06); g.lineTo(0, s * 0.08); g.lineTo(s * 0.3, -s * 0.14); g.moveTo(0, s * 0.08); g.lineTo(s * 0.12, s * 0.36); g.stroke();
    g.strokeStyle = hexRgba(c[2], 0.38); g.lineWidth = s * 0.02;
    tracePts(0.92, 0, 0); g.stroke();
  },
};

const t2 = (a, b) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ar = pa >> 16 & 255, ag = pa >> 8 & 255, ab = pa & 255, br = pb >> 16 & 255, bg = pb >> 8 & 255, bb = pb & 255;
  const c = v => Math.round(v).toString(16).padStart(2, "0");
  return "#" + c((ar + br) / 2) + c((ag + bg) / 2) + c((ab + bb) / 2);
};

// V0083：十二图深渊远景的附加层次（高架轨道、光束、云带、波纹、巨大齿轮影与霓虹点），平铺无缝
export function paintDeepDetail(g, kind, colors, r) {
  const c = colors;
  const wrap = (x, y, s, fn) => { for (const ox of [-900, 0, 900]) for (const oy of [-900, 0, 900]) if (x + ox > -s && x + ox < 900 + s && y + oy > -s && y + oy < 900 + s) fn(x + ox, y + oy); };
  g.save(); g.lineCap = "round";
  if (kind === "city") {
    // 高架轨道、远处探照灯与飞艇信号灯
    for (let k = 0; k < 3; k++) {
      const y = 140 + k * 270 + r() * 40;
      g.strokeStyle = k % 2 ? "rgba(127,233,255,0.26)" : "rgba(255,122,192,0.22)"; g.lineWidth = 3.4;
      g.beginPath(); g.moveTo(-20, y); g.quadraticCurveTo(450, y - 50 + r() * 30, 920, y + 10); g.stroke();
      g.strokeStyle = "rgba(255,255,255,0.28)"; g.lineWidth = 1.2;
      for (let d = 0; d < 900; d += 30) { g.beginPath(); g.moveTo(d, y - 2.4 - d * 0.01); g.lineTo(d + 12, y - 2.4 - d * 0.01); g.stroke(); }
    }
    for (let i = 0; i < 7; i++) {
      const x = r() * 900, y = r() * 900, h = 90 + r() * 180;
      wrap(x, y, h, (xx, yy) => {
        const q = g.createLinearGradient(xx, yy, xx, yy - h);
        q.addColorStop(0, hexRgba(c[2 + i % 2], 0.16)); q.addColorStop(1, hexRgba(c[2 + i % 2], 0));
        g.fillStyle = q; g.beginPath(); g.moveTo(xx - 7, yy); g.lineTo(xx + 7, yy); g.lineTo(xx + 24 + i * 4, yy - h); g.lineTo(xx - 24 - i * 4, yy - h); g.closePath(); g.fill();
        g.fillStyle = hexRgba(c[3], 0.6); g.beginPath(); g.arc(xx, yy - h, 3, 0, TAU); g.fill();
      });
    }
    for (let i = 0; i < 34; i++) { const x = r() * 900, y = r() * 900; wrap(x, y, 10, (xx, yy) => { g.fillStyle = i % 3 === 0 ? hexRgba(c[3], 0.8) : "rgba(220,245,255,0.55)"; g.beginPath(); g.arc(xx, yy, 1.2 + r() * 1.8, 0, TAU); g.fill(); }); }
  } else if (kind === "cloud") {
    // 云海层次：成片柔光云带 + 远处飞鸟/雨线
    for (let i = 0; i < 12; i++) {
      const x = r() * 900, y = r() * 900, w = 140 + r() * 220, h = 34 + r() * 54;
      wrap(x, y, w, (xx, yy) => { g.fillStyle = hexRgba(i % 3 ? "#ffffff" : c[3], 0.10 + r() * 0.08); g.beginPath(); g.ellipse(xx, yy, w, h, (r() - 0.5) * 0.3, 0, TAU); g.fill(); });
    }
    for (let i = 0; i < 5; i++) { const x0 = r() * 900, y0 = r() * 900; wrap(x0, y0, 180, (xx, yy) => { g.strokeStyle = hexRgba(c[3], 0.22); g.lineWidth = 1.8; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + 50, yy - 70); g.lineTo(xx + 36, yy - 30); g.lineTo(xx + 80, yy - 86); g.stroke(); }); }
  } else if (kind === "water") {
    for (let i = 0; i < 18; i++) {
      const x = r() * 900, y = r() * 900, w = 80 + r() * 160;
      wrap(x, y, w, (xx, yy) => { g.strokeStyle = hexRgba(c[2 + i % 2], 0.22); g.lineWidth = 2.4 + r() * 2; g.beginPath(); g.moveTo(xx - w / 2, yy); g.quadraticCurveTo(xx, yy - 12 - r() * 8, xx + w / 2, yy); g.stroke(); g.strokeStyle = "rgba(255,255,255,0.3)"; g.lineWidth = 1; g.beginPath(); g.moveTo(xx - w * 0.3, yy - 2); g.quadraticCurveTo(xx, yy - 8, xx + w * 0.25, yy - 2); g.stroke(); });
    }
    for (let i = 0; i < 9; i++) { const x = r() * 900, y = r() * 900; wrap(x, y, 80, (xx, yy) => { g.fillStyle = hexRgba(c[3], 0.35); g.beginPath(); g.ellipse(xx, yy, 46, 6, 0.2, 0, TAU); g.fill(); }); }
  } else if (kind === "forest") {
    for (let i = 0; i < 16; i++) { const x = r() * 900, y = r() * 900, s = 70 + r() * 100; wrap(x, y, s, (xx, yy) => { g.fillStyle = "rgba(8,34,26,0.5)"; g.beginPath(); g.arc(xx, yy, s, 0, TAU); g.fill(); g.strokeStyle = hexRgba(c[2], 0.25); g.lineWidth = 2; g.beginPath(); g.arc(xx, yy, s - 8, -2.4, -0.8); g.stroke(); }); }
    for (let i = 0; i < 40; i++) { const x = r() * 900, y = r() * 900; wrap(x, y, 10, (xx, yy) => { g.fillStyle = i % 2 ? hexRgba(c[3], 0.55) : "rgba(200,255,210,0.45)"; g.beginPath(); g.arc(xx, yy, 1.6 + r() * 2.2, 0, TAU); g.fill(); }); }
  } else if (kind === "dunes") {
    for (let i = 0; i < 20; i++) {
      const y = 40 + i * 44 + r() * 20;
      wrap(0, y, 900, (xx, yy) => { g.strokeStyle = i % 3 ? hexRgba(c[2], 0.22) : "rgba(255,235,200,0.24)"; g.lineWidth = 2 + (i % 3); g.beginPath(); for (let x = 0; x <= 900; x += 30) { const px = xx + x, v = yy + Math.sin(x * 0.018 + i) * 16 + Math.sin(x * 0.05 + i * 2) * 5; x ? g.lineTo(px, v) : g.moveTo(px, v); } g.stroke(); });
    }
  } else if (kind === "gears") {
    for (let i = 0; i < 6; i++) {
      const x = r() * 900, y = r() * 900, s = 130 + r() * 170;
      const px = Math.ceil(s * 2.2), [art, ag] = canvas(px, px);
      ag.translate(px / 2, px / 2); ag.scale(px / 2 / s, px / 2 / s); DECOR_ART.gear(ag, s, c, r);
      wrap(x, y, s, (xx, yy) => { g.globalAlpha = 0.24; g.drawImage(art, xx - s, yy - s, s * 2, s * 2); g.globalAlpha = 1; });
    }
    for (let i = 0; i < 24; i++) { const x = r() * 900, y = r() * 900; wrap(x, y, 10, (xx, yy) => { g.fillStyle = hexRgba(c[3], 0.5); g.fillRect(xx, yy, 2.4, 2.4); }); }
  }
  g.restore();
}
