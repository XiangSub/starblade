// 会爆炸的油桶：立在地上的斜俯视画法，和街上的箱子、车同一个视角。红桶、黄黑警戒条，一看就知道砍了会炸
import { ink } from "../combat-art.js";

const INK = "#050817", BODY = "M-14 -21V9A14 6.4 0 0 0 14 9V-21Z";

// 原点是桶脚的中心；pulse 0 到 1，桶盖上的灯一明一暗
export function drawBarrel(ctx, { hitFlash }, pulse, isBloom) {
  if (isBloom) {
    ctx.globalAlpha = 0.34 * pulse;
    ink(ctx, "M-6 -22A6 2.8 0 1 0 6 -22A6 2.8 0 1 0 -6 -22Z", "#ff7a3c");
    return;
  }
  ink(ctx, "M-19 12A19 7 0 1 0 19 12A19 7 0 1 0 -19 12Z", "rgba(4,7,16,0.5)");
  if (hitFlash > 0) {
    ink(ctx, BODY, "#ffffff", INK, 3);
    ink(ctx, "M-14 -21A14 6.4 0 1 0 14 -21A14 6.4 0 1 0 -14 -21Z", "#ffffff", INK, 2.4);
    return;
  }
  ink(ctx, BODY, "#b3322c", INK, 3);
  ink(ctx, "M-12.6 -18V9.6A14 6.4 0 0 0 -6 13.6V-15.4A14 6.4 0 0 1 -12.6 -18Z", "#e2583f"); // 左边受光
  ink(ctx, "M7 -15.8V13.4A14 6.4 0 0 0 12.6 9.6V-18A14 6.4 0 0 1 7 -15.8Z", "#6f1c27"); // 右边背光
  // 中间一圈黄黑警戒条
  ink(ctx, "M-14 -7A14 6.4 0 0 0 14 -7V2A14 6.4 0 0 1 -14 2Z", "#f5c451", INK, 1.8);
  ink(ctx, "M-9.6 -3.4L-5.4 -1.6L-9 6.4L-12.4 4.8ZM-1.6 -0.8H3L0 8.2H-4.4ZM7 -1.8L11 -3.8L8.6 5.4L4.6 7Z", INK);
  // 桶盖
  ink(ctx, "M-14 -21A14 6.4 0 1 0 14 -21A14 6.4 0 1 0 -14 -21Z", "#d9503c", INK, 2.6);
  ink(ctx, "M-10.4 -21.4A10.4 4.4 0 1 0 10.4 -21.4A10.4 4.4 0 1 0 -10.4 -21.4Z", "#7d2229");
  ink(ctx, "M-5 -21.8A5 2.4 0 1 0 5 -21.8A5 2.4 0 1 0 -5 -21.8Z", pulse > 0.78 ? "#ffe9b0" : "#ffb347", INK, 1.6);
}
