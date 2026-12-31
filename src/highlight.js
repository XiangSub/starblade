// V0077 十五秒高光：漂亮一段自动触发 15 秒截取、斩击闪点对齐鼓点、竖屏 9:16 合成，一键保存 webm。
export const HIGHLIGHT_DURATION = 15;
export const VERTICAL_W = 540;
export const VERTICAL_H = 960;

export const HIGHLIGHT_WEIGHTS = Object.freeze({
  parry: 34,
  finisher: 60,
  boss_phase: 55,
  boss: 46,
  elite: 20,
  graze: 18,
  kill: 12,
  barrel: 8,
  hurt: -26,
});

// 滚动窗口内的“漂亮一段”评分器：只有在短时间打出弹反/终结/首领阶段/连杀等组合才触发高光
export class HighlightScorer {
  constructor({ threshold = 100, windowSec = 8, cooldownSec = 30 } = {}) {
    this.threshold = threshold;
    this.windowSec = windowSec;
    this.cooldownSec = cooldownSec;
    this.events = [];
    this.heat = 0;
    this.cooldownUntil = 0;
    this.triggerCount = 0;
  }
  add(kind, now) {
    const w = HIGHLIGHT_WEIGHTS[kind];
    if (!w) return this.heat;
    this.events.push({ kind, at: now, w });
    if (this.events.length > 60) this.events.shift();
    this._prune(now);
    return this.heat;
  }
  _prune(now) {
    while (this.events.length && now - this.events[0].at > this.windowSec) this.events.shift();
    this.heat = Math.max(0, this.events.reduce((s, e) => s + e.w, 0));
  }
  shouldTrigger(now) {
    this._prune(now);
    if (now < this.cooldownUntil) return false;
    if (this.heat >= this.threshold) {
      this.cooldownUntil = now + this.cooldownSec;
      this.triggerCount++;
      this.events.length = 0;
      this.heat = 0;
      return true;
    }
    return false;
  }
  reset() { this.events.length = 0; this.heat = 0; }
}

// 把斩击闪点吸附到最近的鼓点（拍点）上；返回对齐后的时间与误差
export function snapToBeat(time, bpm = 132, anchor = 0) {
  const beat = 60 / Math.max(30, Number(bpm) || 132);
  const k = Math.round((time - anchor) / beat);
  const aligned = anchor + k * beat;
  return { aligned, errorMs: Math.abs(time - aligned) * 1000, beat, beatIndex: k };
}
export function alignSlashesToBeats(times = [], bpm = 132, anchor = 0) {
  const beat = 60 / Math.max(30, Number(bpm) || 132);
  let maxErrorMs = 0;
  const aligned = times.map(t => {
    const r = snapToBeat(t, bpm, anchor);
    maxErrorMs = Math.max(maxErrorMs, r.errorMs);
    return { raw: t, aligned: r.aligned, errorMs: r.errorMs, beatIndex: r.beatIndex, onBeat: Math.abs((r.aligned - anchor) / beat - Math.round((r.aligned - anchor) / beat)) < 1e-6 };
  });
  return { bpm, anchor, beat, aligned, maxErrorMs };
}

// 拍点脉冲：0..1，鼓点瞬间为 1，随后衰减
export function beatPulse(time, anchor = 0, bpm = 132) {
  const beat = 60 / Math.max(30, Number(bpm) || 132);
  const phase = (((time - anchor) % beat) + beat) % beat;
  return Math.exp(-phase * 7.5);
}

// 竖屏 9:16 合成：中间裁切游戏画面铺满，暗角/标题/高光数据，斩击与拍点对齐闪光
export function composeVerticalFrame(ctx, srcCanvas, state = {}) {
  const W = state.width || VERTICAL_W, H = state.height || VERTICAL_H;
  const t = state.time || 0, bpm = state.bpm || 132, anchor = state.anchor || 0;
  const pulse = beatPulse(t, anchor, bpm);
  ctx.save();
  ctx.fillStyle = "#04060e"; ctx.fillRect(0, 0, W, H);
  if (srcCanvas && srcCanvas.width && srcCanvas.height) {
    // 背景：铺满裁切的游戏画面（比主画面更宽以适配竖屏）
    const sw = srcCanvas.width, sh = srcCanvas.height;
    const cover = Math.max(W / sw, H / sh);
    ctx.globalAlpha = 0.58;
    ctx.drawImage(srcCanvas, (sw - W / cover) / 2, (sh - H / cover) / 2, W / cover, H / cover, 0, 0, W, H);
    ctx.globalAlpha = 1;
    // 主画幅：16:9 游戏画面等比放在竖屏中部，方便看清战斗
    const gw = W, gh = Math.round(W * 9 / 16), gx = 0, gy = Math.round(H * 0.26);
    ctx.fillStyle = "rgba(3,6,14,0.72)"; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(srcCanvas, 0, 0, sw, sh, gx, gy, gw, gh);
    ctx.strokeStyle = "rgba(56,242,255,0.75)"; ctx.lineWidth = 3; ctx.strokeRect(gx + 1.5, gy + 1.5, gw - 3, gh - 3);
  }
  // 顶栏与底栏
  const top = ctx.createLinearGradient(0, 0, 0, H * 0.24);
  top.addColorStop(0, "rgba(3,6,14,0.95)"); top.addColorStop(1, "rgba(3,6,14,0)");
  ctx.fillStyle = top; ctx.fillRect(0, 0, W, H * 0.24);
  const bot = ctx.createLinearGradient(0, H * 0.7, 0, H);
  bot.addColorStop(0, "rgba(3,6,14,0)"); bot.addColorStop(0.35, "rgba(3,6,14,0.85)"); bot.addColorStop(1, "rgba(3,6,14,0.98)");
  ctx.fillStyle = bot; ctx.fillRect(0, H * 0.7, W, H * 0.3);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#f5c451"; ctx.font = "900 15px -apple-system,'PingFang SC',sans-serif";
  ctx.fillText("十五秒片段", W / 2, H * 0.055);
  ctx.fillStyle = "#ffffff"; ctx.font = "900 44px -apple-system,'PingFang SC',sans-serif";
  ctx.fillText("星刃裂渊 · 十五秒高光", W / 2, H * 0.115);
  ctx.fillStyle = "#8df7ff"; ctx.font = "800 16px -apple-system,'PingFang SC',sans-serif";
  ctx.fillText(`${state.character || "星刃行者"} · ${state.weapon || "太刀"} · ${state.skin || "苍穹零式"}`, W / 2, H * 0.165);
  // 拍点节拍条
  const barW = W * 0.72, bx = (W - barW) / 2, by = H * 0.855;
  ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(bx, by, barW, 6);
  ctx.fillStyle = "#38f2ff"; ctx.fillRect(bx, by, barW * Math.min(1, ((t % (60 / bpm)) / (60 / bpm))), 6);
  for (let i = 0; i <= 4; i++) { ctx.fillStyle = i === 0 ? "#f5c451" : "rgba(180,220,255,0.6)"; ctx.fillRect(bx + barW * i / 4 - 1, by - 6, 2, 18); }
  ctx.fillStyle = "rgba(214,232,250,0.92)"; ctx.font = "800 15px -apple-system,'PingFang SC',sans-serif";
  ctx.fillText(`连杀 ${state.streak || 0} · 看破 ${state.parries || 0} · 终结 ${state.finishers || 0} · 拍速 ${Math.round(bpm)}`, W / 2, H * 0.895);
  // 斩击闪点：按照对齐后的拍点时间绘制亮斜线与冲击光
  const slashes = state.alignedSlashes || [];
  for (const s of slashes) {
    const dt = t - s.aligned;
    if (dt < -0.02 || dt > 0.26) continue;
    const a = Math.max(0, 1 - dt / 0.26);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 7; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(W * 0.08, H * 0.64); ctx.lineTo(W * 0.92, H * 0.28); ctx.stroke();
    ctx.strokeStyle = "#38f2ff"; ctx.lineWidth = 16;
    ctx.beginPath(); ctx.moveTo(W * 0.08, H * 0.64); ctx.lineTo(W * 0.92, H * 0.28); ctx.stroke();
    ctx.restore();
  }
  // 鼓点脉冲
  if (pulse > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(56,242,255,${(0.07 + pulse * 0.16).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = `rgba(245,196,81,${(0.25 + pulse * 0.6).toFixed(3)})`;
    ctx.lineWidth = 4 + pulse * 10;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.restore();
  }
  // 底部品牌条
  ctx.fillStyle = "rgba(4,7,16,0.86)"; ctx.fillRect(0, H * 0.94, W, H * 0.06);
  ctx.fillStyle = "#f5c451"; ctx.font = "900 13px -apple-system,'PingFang SC',sans-serif";
  ctx.fillText("星刃裂渊", W / 2, H * 0.97);
  ctx.restore();
  return { width: W, height: H, pulse };
}
