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
    // 暗青月夜赛博植物树冠：细腻叠层剪影 + 极细叶缘微光（彻底消除卡通史莱姆/黑框大白点鬼脸感）
    const crown = (radius, bumps, dx, dy, fill, line) => {
      const turn = r() * TAU; g.beginPath();
      for (let i = 0; i < bumps; i++) { const a = turn + i / bumps * TAU, b = turn + (i + 1) / bumps * TAU, m = (a + b) / 2, out = radius * (1.14 + r() * 0.12); if (!i) g.moveTo(dx + Math.cos(a) * radius, dy + Math.sin(a) * radius); g.quadraticCurveTo(dx + Math.cos(m) * out * 1.06, dy + Math.sin(m) * out * 1.06, dx + Math.cos(b) * radius, dy + Math.sin(b) * radius); }
      g.closePath(); if (line) { g.lineJoin = "round"; g.lineWidth = line; g.strokeStyle = OUTLINE; g.stroke(); } g.fillStyle = fill; g.fill();
    };
    crown(s * 0.78, 13, 0, 0, "#091820", s * 0.042);
    crown(s * 0.62, 11, -s * 0.05, -s * 0.06, "#122a32", s * 0.02);
    crown(s * 0.44, 9, -s * 0.10, -s * 0.11, "#1b3d42");
    crown(s * 0.25, 7, -s * 0.16, -s * 0.16, "#255254");
    // 柔和弯曲叶簇弧纹 + 极克制微弱荧光叶尖点（无伞骨放射直线、无黑圈大白球）
    g.strokeStyle = "rgba(4,12,18,0.36)"; g.lineWidth = s * 0.016;
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; g.beginPath(); g.arc(Math.cos(a) * s * 0.24, Math.sin(a) * s * 0.24, s * 0.28, a - 0.7, a + 0.7); g.stroke(); }
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU + r() * 0.4, d = s * (0.26 + r() * 0.42), x = Math.cos(a) * d, y = Math.sin(a) * d;
      g.fillStyle = hexRgba(c[2], 0.28 + r() * 0.16);
      g.beginPath(); g.ellipse(x, y, s * 0.032, s * 0.018, a, 0, TAU); g.fill();
    }
  },
  bamboo(g, s, c, r) {
    // 细墨线月夜直立竹丛：深青墨绿叶簇 + 自然向上竹竿（去粗黑字符级描边与漂浮棒棒糖杆）
    const inkPine = "rgba(5,14,12,0.72)";
    g.fillStyle = "rgba(0,0,0,0.34)"; g.beginPath(); g.ellipse(s * 0.04, s * 0.24, s * 0.50, s * 0.24, 0, 0, TAU); g.fill();
    for (let i = 0; i < 6; i++) {
      const bx = -s * 0.26 + r() * s * 0.52, by = s * 0.24 + r() * s * 0.14;
      const ang = -Math.PI * 0.5 + (r() - 0.5) * 0.44, len = s * (0.52 + r() * 0.30);
      const tx = bx + Math.cos(ang) * len, ty = by + Math.sin(ang) * len;
      g.strokeStyle = inkPine; g.lineWidth = s * 0.056; g.lineCap = "round"; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke();
      g.strokeStyle = i % 2 ? "#245443" : "#193e32"; g.lineWidth = s * 0.032; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke();
      g.strokeStyle = hexRgba(c[2], 0.20); g.lineWidth = s * 0.011; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke();
      g.strokeStyle = inkPine; g.lineWidth = s * 0.024;
      for (let k = 1; k <= 3; k++) { const u = k / 4, px = bx + (tx - bx) * u, py = by + (ty - by) * u; g.beginPath(); g.moveTo(px - s * 0.032, py); g.lineTo(px + s * 0.032, py); g.stroke(); }
      for (let k = 0; k < 3; k++) {
        const la = ang + (k - 1) * 0.45, L = s * (0.19 + r() * 0.09);
        g.save(); g.translate(tx + Math.cos(la) * L * 0.42, ty + Math.sin(la) * L * 0.42); g.rotate(la);
        g.fillStyle = inkPine; g.beginPath(); g.ellipse(0, 0, L * 0.54, s * 0.052, 0, 0, TAU); g.fill();
        g.fillStyle = k === 1 ? "#2b624d" : "#1b4437"; g.beginPath(); g.ellipse(0, 0, L * 0.46, s * 0.036, 0, 0, TAU); g.fill();
        g.restore();
      }
    }
  },
  gear(g, s, c) {
    // 暗旧青铜机械巨轮（低饱和、柔和细描边，绝不抢可走平台亮度）
    const n = 16;
    const path = (rad) => { g.beginPath(); for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * TAU, d = i % 4 < 2 ? s * rad : s * rad * 0.82; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); };
    g.save(); g.rotate(0.1);
    path(0.96); g.fillStyle = "rgba(10,7,5,0.72)"; g.fill();
    path(0.93); g.fillStyle = grad(g, -s, -s, s, s, "#4d3924", "#2c1f16", "#150f0c"); g.fill();
    g.strokeStyle = "rgba(10,7,5,0.72)"; g.lineWidth = s * 0.022; g.stroke();
    g.strokeStyle = hexRgba(c[2], 0.22); g.lineWidth = s * 0.014; g.beginPath(); g.arc(0, 0, s * 0.93, 0, TAU); g.stroke();
    g.globalCompositeOperation = "destination-out"; g.beginPath(); g.arc(0, 0, s * 0.52, 0, TAU); g.fill(); g.globalCompositeOperation = "source-over";
    g.fillStyle = "#0b090c"; g.beginPath(); g.arc(0, 0, s * 0.55, 0, TAU); g.fill();
    g.strokeStyle = hexRgba(c[3], 0.20); g.lineWidth = s * 0.02; g.beginPath(); g.arc(0, 0, s * 0.53, 0, TAU); g.stroke();
    g.strokeStyle = "#2d2016"; g.lineWidth = s * 0.075; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI + 0.4; g.beginPath(); g.moveTo(Math.cos(a) * s * 0.56, Math.sin(a) * s * 0.56); g.lineTo(-Math.cos(a) * s * 0.56, -Math.sin(a) * s * 0.56); g.stroke(); }
    g.strokeStyle = "rgba(195,165,115,0.16)"; g.lineWidth = s * 0.012; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI + 0.4; g.beginPath(); g.moveTo(Math.cos(a) * s * 0.1, Math.sin(a) * s * 0.1); g.lineTo(Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5); g.stroke(); }
    g.fillStyle = "#4d3822"; g.strokeStyle = "rgba(10,7,5,0.75)"; g.lineWidth = s * 0.018; g.beginPath(); g.arc(0, 0, s * 0.14, 0, TAU); g.fill(); g.stroke();
    g.restore();
  },
  mast(g, s, c) {
    // 暴风湿透暗钢蓝沉船破桅（V <= 28%，去除刺眼奶油白帆与橙色靶心环）
    g.save();
    g.strokeStyle = "rgba(6,10,16,0.82)"; g.lineWidth = s * 0.10; g.lineCap = "round"; g.beginPath(); g.moveTo(0, -s * 0.86); g.lineTo(0, s * 0.82); g.stroke();
    g.strokeStyle = grad(g, 0, -s, 0, s, "#3b2c22", "#241914", "#120d0b"); g.lineWidth = s * 0.062; g.beginPath(); g.moveTo(0, -s * 0.86); g.lineTo(0, s * 0.82); g.stroke();
    // 横桁与湿透破帆布（暗海青灰，不抢前景人物）
    g.strokeStyle = "#2b2019"; g.lineWidth = s * 0.044; g.beginPath(); g.moveTo(-s * 0.84, -s * 0.28); g.lineTo(s * 0.84, -s * 0.28); g.stroke();
    g.beginPath(); g.moveTo(-s * 0.80, -s * 0.24); g.quadraticCurveTo(0, s * 0.44, s * 0.78, -s * 0.22); g.lineTo(s * 0.62, -s * 0.32); g.quadraticCurveTo(0, s * 0.08, -s * 0.64, -s * 0.32); g.closePath();
    g.fillStyle = grad(g, -s * 0.7, -s * 0.3, s * 0.7, s * 0.3, "#34434c", "#1e2a33", "#101820"); g.fill();
    g.strokeStyle = "rgba(6,10,16,0.78)"; g.lineWidth = s * 0.022; g.stroke();
    g.strokeStyle = "rgba(110,152,175,0.20)"; g.lineWidth = s * 0.015; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * s * 0.20, -s * 0.26); g.quadraticCurveTo(i * s * 0.23, 0, i * s * 0.20, s * 0.16); g.stroke(); }
    // 暗木瞭望斗（替换橙色靶心圈）
    g.fillStyle = "#1a1412"; g.strokeStyle = "rgba(6,10,16,0.85)"; g.lineWidth = s * 0.02; g.fillRect(-s * 0.15, -s * 0.62, s * 0.30, s * 0.13); g.strokeRect(-s * 0.15, -s * 0.62, s * 0.30, s * 0.13);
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
    // 斜俯视 3/4 暗钢高压特斯拉铁塔（底座 + 锥形桁架塔身 + 3 层斜椭圆陶瓷绝缘环 + 顶球电弧，彻底告别 90° 正俯视靶心圆盘）
    g.fillStyle = "rgba(3,5,14,0.52)"; g.beginPath(); g.ellipse(0, s * 0.64, s * 0.56, s * 0.22, 0, 0, TAU); g.fill();
    // 1) 八角/梯形暗铁基座
    g.fillStyle = "#14182a"; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.032;
    g.beginPath();
    g.moveTo(-s * 0.46, s * 0.42); g.lineTo(-s * 0.54, s * 0.62);
    g.ellipse(0, s * 0.62, s * 0.54, s * 0.20, 0, Math.PI, 0, true);
    g.lineTo(s * 0.46, s * 0.42); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#202744"; g.beginPath(); g.ellipse(0, s * 0.42, s * 0.46, s * 0.17, 0, 0, TAU); g.fill(); g.stroke();
    // 2) 锥形斜俯视钢桁架塔身
    g.fillStyle = "#171d34"; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.03;
    g.beginPath(); g.moveTo(-s * 0.30, s * 0.42); g.lineTo(-s * 0.12, -s * 0.44); g.lineTo(s * 0.12, -s * 0.44); g.lineTo(s * 0.30, s * 0.42); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = "#2e3962"; g.lineWidth = s * 0.022;
    g.beginPath(); g.moveTo(-s * 0.24, s * 0.34); g.lineTo(s * 0.18, s * 0.06); g.moveTo(s * 0.24, s * 0.34); g.lineTo(-s * 0.18, s * 0.06); g.moveTo(-s * 0.18, s * 0.06); g.lineTo(s * 0.14, -s * 0.22); g.moveTo(s * 0.18, s * 0.06); g.lineTo(-s * 0.14, -s * 0.22); g.stroke();
    // 3) 三层斜椭圆陶瓷绝缘环
    for (const [ry, rx] of [[s * 0.08, s * 0.36], [-s * 0.12, s * 0.31], [-s * 0.32, s * 0.26]]) {
      g.strokeStyle = OUTLINE; g.lineWidth = s * 0.072; g.beginPath(); g.ellipse(0, ry, rx, rx * 0.34, 0, 0, TAU); g.stroke();
      g.strokeStyle = "#3a4a7e"; g.lineWidth = s * 0.032; g.beginPath(); g.ellipse(0, ry, rx, rx * 0.34, 0, 0, TAU); g.stroke();
      g.strokeStyle = hexRgba(c[2], 0.56); g.lineWidth = s * 0.015; g.beginPath(); g.ellipse(0, ry, rx, rx * 0.34, 0, 0.15, Math.PI - 0.15); g.stroke();
    }
    // 4) 顶部蓄电球核与克制高压电弧
    glowOrb(g, 0, -s * 0.54, s * 0.30, c[2], 0.20);
    g.fillStyle = OUTLINE; g.beginPath(); g.arc(0, -s * 0.54, s * 0.20, 0, TAU); g.fill();
    g.fillStyle = "#2b3864"; g.beginPath(); g.arc(0, -s * 0.54, s * 0.15, 0, TAU); g.fill();
    g.fillStyle = hexRgba(c[2], 0.84); g.beginPath(); g.arc(-s * 0.03, -s * 0.56, s * 0.085, 0, TAU); g.fill();
    g.strokeStyle = hexRgba(c[2], 0.48); g.lineWidth = s * 0.018; g.lineJoin = "round";
    for (const dir of [-1, 1]) { g.beginPath(); g.moveTo(dir * s * 0.18, -s * 0.54); g.lineTo(dir * s * 0.36, -s * 0.46); g.lineTo(dir * s * 0.30, -s * 0.30); g.stroke(); }
  },
  tent(g, s, c) {
    // 斜俯视 3/4 暮夜游乐园马戏大篷（暗丝绒围壁 + 斜锥条纹顶篷 + 扇贝前檐，彻底告别纯 90° 顶视圆形大伞）
    const rx = s * 0.82, ry = s * 0.30, yWall = s * 0.42, yEave = s * 0.02, yApex = -s * 0.54;
    // 1) 落地椭圆投影
    g.fillStyle = "rgba(3,5,12,0.48)"; g.beginPath(); g.ellipse(0, yWall + s * 0.04, rx * 1.05, ry * 1.05, 0, 0, TAU); g.fill();
    // 2) 暗紫布幔侧壁立面
    g.fillStyle = "#191022"; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.026;
    g.beginPath();
    g.moveTo(-rx * 0.92, yEave); g.lineTo(-rx * 0.92, yWall);
    g.ellipse(0, yWall, rx * 0.92, ry * 0.92, 0, Math.PI, 0, true);
    g.lineTo(rx * 0.92, yEave); g.closePath(); g.fill(); g.stroke();
    // 暗帷幕门帘
    g.fillStyle = "#0e0815"; g.beginPath(); g.moveTo(-s * 0.18, yWall + ry * 0.72); g.lineTo(0, yEave + s * 0.08); g.lineTo(s * 0.18, yWall + ry * 0.72); g.closePath(); g.fill();
    // 3) 斜锥形暗梅红/酒紫条纹篷顶（8 片斜切面板）
    for (let i = 0; i < 8; i++) {
      const a0 = Math.PI + (i / 8) * Math.PI, a1 = Math.PI + ((i + 1) / 8) * Math.PI;
      const a2 = (i / 8) * Math.PI, a3 = ((i + 1) / 8) * Math.PI;
      g.fillStyle = i % 2 ? "#2b1730" : "#502140";
      g.beginPath();
      g.moveTo(0, yApex);
      g.lineTo(Math.cos(a2) * rx, yEave + Math.sin(a2) * ry);
      g.lineTo(Math.cos(a3) * rx, yEave + Math.sin(a3) * ry);
      g.closePath(); g.fill();
      g.strokeStyle = "rgba(6,4,12,0.55)"; g.lineWidth = s * 0.015; g.stroke();
    }
    // 篷顶外轮廓与暗金顶球
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.028;
    g.beginPath(); g.moveTo(-rx, yEave); g.lineTo(0, yApex); g.lineTo(rx, yEave); g.ellipse(0, yEave, rx, ry, 0, 0, Math.PI); g.stroke();
    g.strokeStyle = hexRgba(c[2], 0.34); g.lineWidth = s * 0.016;
    g.beginPath(); g.ellipse(0, yEave, rx, ry, 0, 0.06, Math.PI - 0.06); g.stroke();
    g.fillStyle = "#8c6440"; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.018;
    g.beginPath(); g.arc(0, yApex - s * 0.04, s * 0.07, 0, TAU); g.fill(); g.stroke();
  },
  wheel(g, s, c) {
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.08; for (const k of [0.88, 0.78]) { g.beginPath(); g.arc(0, 0, s * k, 0, TAU); g.stroke(); }
    g.strokeStyle = c[3]; g.lineWidth = s * 0.03; for (const k of [0.88, 0.78]) { g.beginPath(); g.arc(0, 0, s * k, 0, TAU); g.stroke(); }
    g.lineWidth = s * 0.016; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.03; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * s * 0.86, Math.sin(a) * s * 0.86); g.stroke(); g.strokeStyle = "rgba(255,255,255,0.4)"; g.lineWidth = s * 0.012; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * s * 0.86, Math.sin(a) * s * 0.86); g.stroke(); g.fillStyle = i % 2 ? c[2] : c[3]; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.02; g.beginPath(); g.arc(Math.cos(a) * s * 0.88, Math.sin(a) * s * 0.88, s * 0.075, 0, TAU); g.fill(); g.stroke(); }
    g.fillStyle = c[2]; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.02; g.beginPath(); g.arc(0, 0, s * 0.13, 0, TAU); g.fill(); g.stroke();
  },
  bell(g, s, c) {
    // 斜俯视 3/4 倒悬古铜大钟（铁梁挂环 + 穹顶钟肩 + 扩张钟裙 + 暗钟口与钟舌，彻底告别 90° 同心靶心圆盘）
    // 顶部暗铁悬梁与蒲牢钟纽
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.09; g.lineCap = "round";
    g.beginPath(); g.moveTo(-s * 0.46, -s * 0.68); g.lineTo(s * 0.46, -s * 0.68); g.stroke();
    g.strokeStyle = "#2b221a"; g.lineWidth = s * 0.045;
    g.beginPath(); g.moveTo(-s * 0.44, -s * 0.68); g.lineTo(s * 0.44, -s * 0.68); g.stroke();
    g.fillStyle = "#3a2d1b"; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.032;
    g.beginPath(); g.arc(0, -s * 0.54, s * 0.13, 0, TAU); g.fill(); g.stroke();
    // 钟口暗底与铁钟舌
    g.fillStyle = "#0a0808"; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.032;
    g.beginPath(); g.ellipse(0, s * 0.46, s * 0.60, s * 0.20, 0, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = "#594426"; g.beginPath(); g.arc(0, s * 0.54, s * 0.10, 0, TAU); g.fill(); g.stroke();
    // 斜俯视古铜钟身轮廓
    const body = () => {
      g.beginPath();
      g.moveTo(-s * 0.36, -s * 0.36);
      g.quadraticCurveTo(0, -s * 0.56, s * 0.36, -s * 0.36);
      g.bezierCurveTo(s * 0.44, -s * 0.06, s * 0.52, s * 0.24, s * 0.62, s * 0.44);
      g.ellipse(0, s * 0.44, s * 0.62, s * 0.20, 0, 0, Math.PI);
      g.bezierCurveTo(-s * 0.52, s * 0.24, -s * 0.44, -s * 0.06, -s * 0.36, -s * 0.36);
      g.closePath();
    };
    body();
    g.fillStyle = grad(g, -s * 0.55, -s * 0.2, s * 0.55, s * 0.3, "#6b5430", "#3e2f1a", "#1a130c");
    g.fill(); g.strokeStyle = OUTLINE; g.lineWidth = s * 0.036; g.stroke();
    // 左侧旧铜受光棱面 + 环绕弧形铭文带与钟乳钉
    g.fillStyle = "rgba(182,148,88,0.22)";
    g.beginPath(); g.moveTo(-s * 0.28, -s * 0.32); g.quadraticCurveTo(-s * 0.36, s * 0.08, -s * 0.44, s * 0.44); g.lineTo(-s * 0.18, s * 0.54); g.quadraticCurveTo(-s * 0.12, s * 0.08, -s * 0.08, -s * 0.38); g.closePath(); g.fill();
    for (const [ry, rx] of [[-s * 0.14, s * 0.41], [s * 0.16, s * 0.51], [s * 0.38, s * 0.59]]) {
      g.strokeStyle = OUTLINE; g.lineWidth = s * 0.032; g.beginPath(); g.ellipse(0, ry, rx, rx * 0.26, 0, 0.14, Math.PI - 0.14); g.stroke();
      g.strokeStyle = "#8a6d3a"; g.lineWidth = s * 0.014; g.beginPath(); g.ellipse(0, ry - s * 0.01, rx * 0.96, rx * 0.25, 0, 0.18, Math.PI - 0.18); g.stroke();
    }
    g.fillStyle = "#a68548";
    for (let i = -2; i <= 2; i++) {
      g.beginPath(); g.arc(i * s * 0.15, s * 0.02 + Math.abs(i) * s * 0.015, s * 0.028, 0, TAU); g.fill();
    }
  },
  eye(g, s, c) {
    // 斜俯视装甲探照灯炮塔：厚重圆柱炮座立面 + 八角暗钢炮顶 + 克制深红镜头
    g.fillStyle = "#141824"; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.036;
    g.beginPath(); g.moveTo(-s * 0.72, 0); g.lineTo(-s * 0.72, s * 0.44); g.ellipse(0, s * 0.44, s * 0.72, s * 0.28, 0, Math.PI, 0, true); g.lineTo(s * 0.72, 0); g.closePath(); g.fill(); g.stroke();
    const oct = (rad) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + Math.PI / 8; i ? g.lineTo(Math.cos(a) * s * rad, Math.sin(a) * s * rad * 0.72 - s * 0.14) : g.moveTo(Math.cos(a) * s * rad, Math.sin(a) * s * rad * 0.72 - s * 0.14); } g.closePath(); };
    oct(0.88); g.fillStyle = OUTLINE; g.fill();
    oct(0.80); g.fillStyle = "#1e2334"; g.fill();
    oct(0.66); g.fillStyle = "#2b3248"; g.fill(); g.strokeStyle = OUTLINE; g.lineWidth = s * 0.028; g.stroke();
    g.fillStyle = OUTLINE; g.beginPath(); g.ellipse(0, -s * 0.14, s * 0.44, s * 0.32, 0, 0, TAU); g.fill();
    g.fillStyle = "#11101a"; g.beginPath(); g.ellipse(0, -s * 0.14, s * 0.38, s * 0.27, 0, 0, TAU); g.fill();
    glowOrb(g, 0, -s * 0.14, s * 0.34, c[2], 0.18);
    g.fillStyle = hexRgba(c[2], 0.76); g.beginPath(); g.ellipse(0, -s * 0.14, s * 0.26, s * 0.18, 0, 0, TAU); g.fill();
    g.fillStyle = "#0b0914"; g.beginPath(); g.ellipse(0, -s * 0.14, s * 0.12, s * 0.09, 0, 0, TAU); g.fill();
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
    // 斜俯视 3/4 纸灯笼：上下暗木灯帽 + 椭长竹骨灯身 + 底穗
    glowOrb(g, 0, 0, s * 0.44, c[2], 0.16);
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.045;
    g.beginPath(); g.moveTo(0, s * 0.46); g.lineTo(0, s * 0.72); g.stroke();
    g.strokeStyle = hexRgba(c[3], 0.68); g.lineWidth = s * 0.024;
    g.beginPath(); g.moveTo(0, s * 0.46); g.lineTo(0, s * 0.70); g.stroke();
    g.fillStyle = OUTLINE; g.beginPath(); g.ellipse(0, 0, s * 0.34, s * 0.42, 0, 0, TAU); g.fill();
    g.fillStyle = hexRgba(c[2], 0.76); g.beginPath(); g.ellipse(0, 0, s * 0.27, s * 0.35, 0, 0, TAU); g.fill();
    g.fillStyle = hexRgba(c[3], 0.56); g.beginPath(); g.ellipse(-s * 0.04, -s * 0.04, s * 0.14, s * 0.22, 0, 0, TAU); g.fill();
    g.strokeStyle = OUTLINE; g.lineWidth = s * 0.026;
    for (let i = 1; i < 3; i++) { g.beginPath(); g.ellipse(0, 0, s * 0.27 * i / 3, s * 0.35, 0, 0, TAU); g.stroke(); }
    g.fillStyle = OUTLINE; g.fillRect(-s * 0.16, -s * 0.48, s * 0.32, s * 0.12); g.fillRect(-s * 0.14, s * 0.36, s * 0.28, s * 0.11);
    g.fillStyle = "#5c462e"; g.fillRect(-s * 0.12, -s * 0.45, s * 0.24, s * 0.06); g.fillRect(-s * 0.10, s * 0.39, s * 0.20, s * 0.05);
  },
  book(g, s, c, r) {
    // 斜俯视 3/4 精装典籍（可见暗革封面 + 立体书脊 + 泛黄羊皮书页厚度 + 垂坠红书签，彻底告别 90° 平摊大白书）
    const cover = ["#422028", "#203048", "#3b291e"][Math.floor(r() * 3)];
    const spine = ["#281218", "#131e30", "#241812"][Math.floor(r() * 3)];
    // 1) 底部厚度书页块
    g.fillStyle = "#7a6852"; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.036;
    g.beginPath();
    g.moveTo(-s * 0.46, s * 0.36); g.lineTo(s * 0.46, s * 0.24);
    g.lineTo(s * 0.46, s * 0.44); g.lineTo(-s * 0.46, s * 0.56);
    g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = "rgba(24,16,12,0.45)"; g.lineWidth = s * 0.018;
    g.beginPath(); g.moveTo(-s * 0.40, s * 0.43); g.lineTo(s * 0.40, s * 0.32); g.moveTo(-s * 0.40, s * 0.49); g.lineTo(s * 0.40, s * 0.38); g.stroke();
    // 2) 左侧立体圆弧书脊
    g.fillStyle = spine; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.038;
    g.beginPath();
    g.moveTo(-s * 0.58, -s * 0.42); g.lineTo(-s * 0.44, -s * 0.52);
    g.lineTo(-s * 0.44, s * 0.54); g.lineTo(-s * 0.58, s * 0.44);
    g.closePath(); g.fill(); g.stroke();
    // 3) 斜俯视硬革封面（顶面/正面）
    g.fillStyle = cover; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.04;
    g.beginPath();
    g.moveTo(-s * 0.44, -s * 0.52); g.lineTo(s * 0.48, -s * 0.62);
    g.lineTo(s * 0.48, s * 0.26); g.lineTo(-s * 0.44, s * 0.38);
    g.closePath(); g.fill(); g.stroke();
    // 烫金框线、四角铜扣与垂坠书签
    g.strokeStyle = hexRgba(c[2], 0.52); g.lineWidth = s * 0.022;
    g.beginPath();
    g.moveTo(-s * 0.34, -s * 0.41); g.lineTo(s * 0.38, -s * 0.49);
    g.lineTo(s * 0.38, s * 0.16); g.lineTo(-s * 0.34, s * 0.26);
    g.closePath(); g.stroke();
    g.fillStyle = "#b0324c"; g.strokeStyle = OUTLINE; g.lineWidth = s * 0.022;
    g.beginPath(); g.moveTo(s * 0.10, s * 0.34); g.lineTo(s * 0.22, s * 0.32); g.lineTo(s * 0.22, s * 0.68); g.lineTo(s * 0.16, s * 0.60); g.lineTo(s * 0.10, s * 0.70); g.closePath(); g.fill(); g.stroke();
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
    g.strokeStyle = hexRgba(c[2], 0.36); g.lineWidth = s * 0.022; g.beginPath(); g.moveTo(-s * 0.72, -s * 0.14); g.quadraticCurveTo(0, -s * 0.26, s * 0.72, -s * 0.14); g.stroke();
    g.strokeStyle = hexRgba(c[3], 0.28); g.lineWidth = s * 0.026; g.beginPath(); g.moveTo(-s * 0.84, 0); g.lineTo(s * 0.84, 0); g.stroke();
    g.restore();
  },
  carousel(g, s, c) {
    g.fillStyle = "rgba(0,0,0,0.38)"; g.beginPath(); g.ellipse(s * 0.08, s * 0.16, s * 0.8, s * 0.34, 0, 0, TAU); g.fill();
    g.fillStyle = OUTLINE; g.beginPath(); g.ellipse(0, s * 0.12, s * 0.8, s * 0.32, 0, 0, TAU); g.fill();
    g.fillStyle = grad(g, 0, -s * 0.25, 0, s * 0.4, "#542a46", "#30192c", "#140b18"); g.beginPath(); g.ellipse(0, s * 0.1, s * 0.74, s * 0.27, 0, 0, TAU); g.fill();
    g.fillStyle = OUTLINE; g.beginPath(); g.moveTo(-s * 0.86, 0); g.quadraticCurveTo(0, -s * 0.92, s * 0.86, 0); g.closePath(); g.fill();
    const roof = grad(g, 0, -s * 0.8, 0, 0, "#763458", "#481f38", "#221020");
    for (let i = 0; i < 6; i++) {
      const a0 = Math.PI + i * Math.PI / 6, a1 = a0 + Math.PI / 6;
      g.fillStyle = i % 2 ? roof : "#1e1226";
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a0) * s * 0.78, Math.sin(a0) * s * 0.72); g.lineTo(Math.cos(a1) * s * 0.78, Math.sin(a1) * s * 0.72); g.closePath(); g.fill();
    }
    g.strokeStyle = hexRgba(c[3], 0.45); g.lineWidth = s * 0.020; g.beginPath(); g.moveTo(-s * 0.84, 0); g.quadraticCurveTo(0, -s * 0.88, s * 0.84, 0); g.stroke();
    g.strokeStyle = "#8c6d3e"; g.lineWidth = s * 0.028; for (const x of [-0.5, -0.16, 0.18, 0.52]) { g.beginPath(); g.moveTo(x * s, -s * 0.1); g.lineTo(x * s, s * 0.22); g.stroke(); }
    g.fillStyle = "#5c4a58"; for (const [x, y] of [[-0.5, 0.12], [-0.16, 0.06], [0.18, 0.14], [0.52, 0.08]]) { g.beginPath(); g.ellipse(x * s, y * s, s * 0.12, s * 0.07, 0, 0, TAU); g.fill(); g.strokeStyle = OUTLINE; g.lineWidth = s * 0.018; g.stroke(); }
    g.fillStyle = "#9c7244"; g.beginPath(); g.arc(0, -s * 0.54, s * 0.07, 0, TAU); g.fill();
  },
  mirror(g, s, c) {
    g.fillStyle = OUTLINE; g.beginPath(); g.ellipse(0, s * 0.08, s * 0.86, s * 0.5, 0, 0, TAU); g.fill();
    const q = g.createLinearGradient(-s * 0.7, -s * 0.4, s * 0.7, s * 0.4); q.addColorStop(0, "#3a4d74"); q.addColorStop(0.5, "#1f2d4f"); q.addColorStop(1, "#0e1528");
    g.fillStyle = q; g.beginPath(); g.ellipse(0, s * 0.06, s * 0.8, s * 0.44, 0, 0, TAU); g.fill();
    g.strokeStyle = hexRgba(c[2], 0.42); g.lineWidth = s * 0.024; g.stroke();
    for (let i = 0; i < 3; i++) { g.strokeStyle = "rgba(155,180,235,0.18)"; g.lineWidth = s * 0.018; g.beginPath(); g.ellipse(0, s * 0.06, s * (0.24 + i * 0.18), s * 0.42, 0, 0, TAU); g.stroke(); }
    g.strokeStyle = "rgba(190,215,255,0.28)"; g.lineWidth = s * 0.028; g.beginPath(); g.arc(0, s * 0.06, s * 0.66, -2.4, -1.4); g.stroke();
    g.fillStyle = "#364568"; for (const k of [-1, 1]) { g.beginPath(); g.roundRect(k * s * 0.92 - s * 0.08, -s * 0.42, s * 0.16, s * 0.96, s * 0.06); g.fill(); g.strokeStyle = OUTLINE; g.lineWidth = s * 0.024; g.stroke(); }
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
    tracePts(0.74, -s * 0.05, -s * 0.06); g.fillStyle = "#20303e"; g.fill();
    // 顶面暗棱面（压低对比，不抢水面与甲板）
    tracePts(0.46, -s * 0.10, -s * 0.11); g.fillStyle = "#2b3e4c"; g.fill();
    // 随机自然裂纹与低调水汽边（告别每块一模一样的 Y 形裂纹）
    g.strokeStyle = "rgba(6,10,16,0.68)"; g.lineWidth = s * 0.024;
    const ca = r() * TAU, c1 = ca + 1.8 + r() * 0.8, c2 = ca - 1.6 - r() * 0.8;
    g.beginPath(); g.moveTo(Math.cos(ca) * s * 0.34, Math.sin(ca) * s * 0.34); g.lineTo((r() - 0.5) * s * 0.1, (r() - 0.5) * s * 0.1); g.lineTo(Math.cos(c1) * s * 0.30, Math.sin(c1) * s * 0.30); g.moveTo(0, 0); g.lineTo(Math.cos(c2) * s * 0.24, Math.sin(c2) * s * 0.24); g.stroke();
    g.strokeStyle = hexRgba(c[2], 0.18); g.lineWidth = s * 0.016;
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
    for (let k = 0; k < 2; k++) {
      const y = 210 + k * 340 + r() * 40;
      g.strokeStyle = hexRgba(c[2], 0.12); g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(-20, y); g.quadraticCurveTo(450, y - 40 + r() * 24, 920, y + 10); g.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const x = r() * 900, y = r() * 900, h = 90 + r() * 140;
      wrap(x, y, h, (xx, yy) => {
        const q = g.createLinearGradient(xx, yy, xx, yy - h);
        q.addColorStop(0, hexRgba(c[2], 0.08)); q.addColorStop(1, hexRgba(c[2], 0));
        g.fillStyle = q; g.beginPath(); g.moveTo(xx - 6, yy); g.lineTo(xx + 6, yy); g.lineTo(xx + 20 + i * 3, yy - h); g.lineTo(xx - 20 - i * 3, yy - h); g.closePath(); g.fill();
      });
    }
  } else if (kind === "cloud") {
    for (let i = 0; i < 10; i++) {
      const x = r() * 900, y = r() * 900, w = 140 + r() * 200, h = 34 + r() * 50;
      wrap(x, y, w, (xx, yy) => { g.fillStyle = hexRgba(i % 3 ? "#2b3e5e" : c[2], 0.08 + r() * 0.05); g.beginPath(); g.ellipse(xx, yy, w, h, (r() - 0.5) * 0.3, 0, TAU); g.fill(); });
    }
  } else if (kind === "water") {
    for (let i = 0; i < 14; i++) {
      const x = r() * 900, y = r() * 900, w = 80 + r() * 140;
      wrap(x, y, w, (xx, yy) => { g.strokeStyle = hexRgba(c[2], 0.12); g.lineWidth = 1.8; g.beginPath(); g.moveTo(xx - w / 2, yy); g.quadraticCurveTo(xx, yy - 10 - r() * 6, xx + w / 2, yy); g.stroke(); });
    }
  } else if (kind === "forest") {
    for (let i = 0; i < 14; i++) { const x = r() * 900, y = r() * 900, s = 70 + r() * 90; wrap(x, y, s, (xx, yy) => { g.fillStyle = "rgba(6,24,20,0.45)"; g.beginPath(); g.arc(xx, yy, s, 0, TAU); g.fill(); g.strokeStyle = hexRgba(c[2], 0.12); g.lineWidth = 1.4; g.beginPath(); g.arc(xx, yy, s - 8, -2.4, -0.8); g.stroke(); }); }
    for (let i = 0; i < 18; i++) { const x = r() * 900, y = r() * 900; wrap(x, y, 10, (xx, yy) => { g.fillStyle = hexRgba(c[2], 0.22); g.beginPath(); g.arc(xx, yy, 1.4 + r() * 1.6, 0, TAU); g.fill(); }); }
  } else if (kind === "dunes") {
    for (let i = 0; i < 16; i++) {
      const y = 40 + i * 54 + r() * 20;
      wrap(0, y, 900, (xx, yy) => { g.strokeStyle = hexRgba(c[2], 0.10); g.lineWidth = 1.8; g.beginPath(); for (let x = 0; x <= 900; x += 30) { const px = xx + x, v = yy + Math.sin(x * 0.018 + i) * 14 + Math.sin(x * 0.05 + i * 2) * 4; x ? g.lineTo(px, v) : g.moveTo(px, v); } g.stroke(); });
    }
  } else if (kind === "gears") {
    for (let i = 0; i < 5; i++) {
      const x = r() * 900, y = r() * 900, s = 120 + r() * 150;
      const px = Math.ceil(s * 2.2), [art, ag] = canvas(px, px);
      ag.translate(px / 2, px / 2); ag.scale(px / 2 / s, px / 2 / s); DECOR_ART.gear(ag, s, c, r);
      wrap(x, y, s, (xx, yy) => { g.globalAlpha = 0.18; g.drawImage(art, xx - s, yy - s, s * 2, s * 2); g.globalAlpha = 1; });
    }
  }
  g.restore();
}
