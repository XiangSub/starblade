// 霜鲸锚：一眼看得出是船锚。铁环、横杆、粗锚柄，两条弯臂从锚冠往回扬，臂尖是两片带倒钩的锚爪。
// 手握在横杆后面（x 约 -14），锚头在 +x 那头；路径都是静态的，动画走 canvas transform
import { ink as paint } from "../combat-art.js";

const BLACK = "#050817", WHITE = "#f2feff", GOLD = "#ffcc75", GOLD_HI = "#fff4bf", NAVY = "#29324e", IRON = "#3b4b6b", STEEL = "#6f83a3", RIM = "#b9cede", DULL = "#4987ad";
let weight = 1; // 描边粗细。工坊大图放大好几倍，描边要按比例收细
const ink = (g, d, fill, stroke, width = 1) => paint(g, d, fill, stroke, width * weight);
const LINK = 9.4; // 一节链环占多长
export const ANCHOR_HEAD = 44; // 锚头中心离握把原点多远：抛出去、插在地上时拿它对准落点

const both = (g, draw) => { draw(); g.save(); g.scale(1, -1); draw(); g.restore(); };

function ring(g, x, r, wide) {
  g.beginPath(); g.arc(x, 0, r, 0, Math.PI * 2);
  g.strokeStyle = BLACK; g.lineWidth = wide + 3.2 * weight; g.stroke();
  g.strokeStyle = STEEL; g.lineWidth = wide; g.stroke();
  g.beginPath(); g.arc(x, 0, r, -2.6, -1.1); g.strokeStyle = RIM; g.lineWidth = wide * 0.45; g.stroke();
}

// 一节平放、一节侧立，交替着才像铁链，不像虚线
export function drawChain(g, length, { sag = 0, phase = 0 } = {}) {
  const count = Math.max(1, Math.round(length / LINK)), step = length / count;
  for (let i = 0; i < count; i++) {
    const k = (i + 0.5) / count;
    g.save();
    g.translate(k * length, Math.sin(k * Math.PI) * sag);
    g.rotate(Math.cos(k * Math.PI) * sag * Math.PI / Math.max(1, length));
    g.scale(step / LINK, 1);
    if ((i + phase) % 2) ink(g, "M-6 -1.7H6V1.7H-6Z", STEEL, BLACK, 1.7);
    else { ink(g, "M-3 -4.4H3L6.4 -1.8V1.8L3 4.4H-3L-6.4 1.8V-1.8ZM-2 -1.4V1.4H2V-1.4Z", IRON, BLACK, 1.7); ink(g, "M-3 -3.5H2.8L4.8 -1.9", null, RIM, 1.2); }
    g.restore();
  }
}

// 锚的本体，原点在铁环
function body(g, light, stowed) {
  const ice = stowed ? DULL : light;
  ink(g, "M4 -3.7L70 -5.2V5.2L4 3.7Z", NAVY, BLACK, 2.2);                 // 锚柄
  ink(g, "M6 -2.7L70 -4.1V-1L6 -0.9Z", STEEL); ink(g, "M6 -2.4L68 -3.7", null, RIM, 1);
  both(g, () => {
    ink(g, "M78 0L77 -11L70 -22L58 -31L44 -35L40 -27L51 -23L60 -15L65 -6L65 0Z", IRON, BLACK, 2.3); // 弯臂
    ink(g, "M76 0L75 -10.4L68.4 -20.6L57.2 -29L45 -32.6L44 -30.6L55 -26.8L65 -18.4L70 -8L70.4 0Z", STEEL);
    ink(g, "M74.8 -8L73.6 -11.6L67.4 -20.4L56.6 -28.4L46 -31.6", null, RIM, 1.5);
    ink(g, "M54 -22.4L62.4 -14.4L66.4 -5L64.6 -2", null, ice, 1.7);
    ink(g, "M23 -31L40 -50L53 -42L54 -29L46 -18L38 -25Z", IRON, BLACK, 2.3);                   // 锚爪：尖头朝回指，内外都有倒钩
    ink(g, "M26 -31.2L40.6 -47L50.6 -40.8L45 -33.4Z", stowed ? "#9dbfd2" : WHITE);
    ink(g, "M26 -31L45 -33.4L50.6 -40.8L51.8 -30L46 -21.4L38.6 -27.6Z", ice);
    ink(g, "M45 -33.4L46 -21.4L38.6 -27.6L30 -30.6Z", stowed ? "#38708f" : "#3f9fd0");
  });
  ink(g, "M10 -18L18 -17V17L10 18Z", IRON, BLACK, 2.2);                    // 横杆
  ink(g, "M11.4 -16.4L14 -16V16L11.4 16.4Z", RIM);
  both(g, () => { ink(g, "M9 -17L14 -23.6L19 -17L14 -13.4Z", GOLD, BLACK, 1.7); ink(g, "M10.8 -17L14 -21.4L14.4 -15.4Z", GOLD_HI); });
  ink(g, "M7.6 -5.6H20.4V5.6H7.6Z", GOLD, BLACK, 1.6); ink(g, "M8.8 -4.4H19.2V-2.2H8.8Z", GOLD_HI);
  ink(g, "M60 0L70 -9.6L84 0L70 9.6Z", GOLD, BLACK, 2); ink(g, "M63.6 0L70 -6.2L79 0L70 6.2Z", ice, BLACK, 1.1); ink(g, "M65 -0.4L70 -5L70.6 0Z", WHITE); // 锚冠
  ring(g, -3, 6.2, 3);
}

// out：甩出去的那一段链子有多长（手里抓着链头，锚飞在前面）
export function drawAnchor(g, light, { stowed = false, out = 0, line = 1 } = {}) {
  weight = line;
  g.save();
  if (out > 1) { g.save(); g.translate(-14, 0); drawChain(g, out + 6); g.restore(); g.translate(out, 0); }
  g.translate(-26, 0);
  body(g, light, stowed);
  if (!(out > 1)) for (const x of [27, 38, 49]) { // 平时链子绕在锚柄上
    ink(g, x === 27 ? "M24 -6.8L30.6 -7.4L36 6.8L29.4 7.4Z" : x === 38 ? "M35 -7L41.6 -7.6L47 7L40.4 7.6Z" : "M46 -7.2L52.6 -7.8L58 7.2L51.4 7.8Z", IRON, BLACK, 1.6);
    ink(g, x === 27 ? "M26 -5.8L29.8 -6.1L33.8 4.6" : x === 38 ? "M37 -6L40.8 -6.3L44.8 4.8" : "M48 -6.2L51.8 -6.5L55.8 5", null, RIM, 1.3);
  }
  g.restore();
  weight = 1;
}
