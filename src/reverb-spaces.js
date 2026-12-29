// V0172 程序混响：自己生成空间脉冲，冰洞、甲板、旷野三种空间感。
// 纯函数按空间参数生成确定性立体声卷积脉冲，不依赖任何外部音频素材。
import { iconSvg } from "./icons.js";

export const REVERB_SPACE_SAVE_KEY = "starblade_reverb_space_v1";

export const REVERB_SPACES = Object.freeze([
  {
    id: "ice_cave", name: "冰洞", en: "ICE CAVERN", icon: "frost", color: "#7dd3fc",
    desc: "长尾明亮冰面反射：4.4 秒衰减、清晰冰晶泛音与宽阔立体声，适合冰海与霜寂星海场景。",
    rt60: 4.4, preDelay: 0.045, brightness: 7200, hiCut: 9000, diffusion: 0.72, width: 0.94,
    sendGain: 0.24, tailGain: 0.5, seed: 0x1ceca7e, shimmer: 0.0008,
    early: [
      { t: 0.014, g: 0.44, pan: -0.75 },
      { t: 0.027, g: 0.36, pan: 0.72 },
      { t: 0.049, g: 0.28, pan: -0.34 },
      { t: 0.083, g: 0.22, pan: 0.48 },
    ],
  },
  {
    id: "deck", name: "甲板", en: "TIMBER DECK", icon: "wave", color: "#f5c451",
    desc: "短促温暖木板/铁甲反射：1.5 秒衰减、强早期反射与柔和高频滚降，适合近身刀战与甲板场景。",
    rt60: 1.5, preDelay: 0.016, brightness: 3000, hiCut: 3800, diffusion: 0.88, width: 0.52,
    sendGain: 0.16, tailGain: 0.4, seed: 0xdec4b01, shimmer: 0.00025,
    early: [
      { t: 0.009, g: 0.52, pan: -0.55 },
      { t: 0.017, g: 0.46, pan: 0.58 },
      { t: 0.026, g: 0.4, pan: -0.16 },
      { t: 0.038, g: 0.34, pan: 0.36 },
      { t: 0.052, g: 0.26, pan: -0.42 },
      { t: 0.068, g: 0.2, pan: 0.18 },
    ],
  },
  {
    id: "open_field", name: "旷野", en: "OPEN FIELD", icon: "sprint", color: "#7dffb4",
    desc: "开阔扩散薄雾感：3.1 秒稀疏长尾、极少早期反射与空气感高频衰减，适合霜原赶路与野外场景。",
    rt60: 3.1, preDelay: 0.062, brightness: 4600, hiCut: 6000, diffusion: 0.34, width: 0.88,
    sendGain: 0.11, tailGain: 0.34, seed: 0x0fe1d1e, shimmer: 0.0004,
    early: [
      { t: 0.021, g: 0.24, pan: -0.82 },
      { t: 0.047, g: 0.18, pan: 0.78 },
    ],
  },
]);
export const REVERB_SPACE_BY_ID = Object.freeze(Object.fromEntries(REVERB_SPACES.map(s => [s.id, s])));
export const REVERB_SPACE_IDS = Object.freeze(REVERB_SPACES.map(s => s.id));
export function getReverbSpace(id) { return REVERB_SPACE_BY_ID[id] || REVERB_SPACES[0]; }

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateImpulseResponse(spaceId, sampleRate = 44100) {
  const p = getReverbSpace(spaceId);
  const sr = Math.max(8000, Math.floor(Number(sampleRate) || 44100));
  const pre = Math.round(p.preDelay * sr);
  const tailSec = p.rt60 * 1.08;
  const total = pre + Math.round(tailSec * sr);
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  const rngL = mulberry32((p.seed ^ 0x9e3779b9) >>> 0);
  const rngR = mulberry32((p.seed ^ 0x85ebca6b) >>> 0);
  const rngM = mulberry32((p.seed ^ 0xc2b2ae35) >>> 0);
  // 早期反射：双耳按声像分配
  for (const e of p.early) {
    const idx = pre + Math.round(e.t * sr);
    if (idx >= total) continue;
    const pan = Math.max(-1, Math.min(1, e.pan));
    const gl = e.g * Math.sqrt(0.5 * (1 - pan * 0.85));
    const gr = e.g * Math.sqrt(0.5 * (1 + pan * 0.85));
    left[idx] += gl; right[idx] += gr;
  }
  // 扩散尾音：按 RT60 指数衰减 + 单极低通阻尼 + 立体声宽度混合
  const decay = Math.log(1000) / p.rt60; // -60dB at rt60
  const alpha = Math.exp(-2 * Math.PI * p.brightness / sr);
  let lpL = 0, lpR = 0;
  const fadeStart = Math.floor(total * 0.88);
  const fadeLen = Math.max(1, total - fadeStart);
  const attack = Math.max(1, Math.round(0.006 * sr));
  for (let i = pre; i < total; i++) {
    const t = (i - pre) / sr;
    const env = Math.min(1, (i - pre) / attack) * Math.exp(-decay * t);
    const common = (rngM() * 2 - 1) * (1 - p.width);
    const nL = (rngL() * 2 - 1) * p.width + common;
    const nR = (rngR() * 2 - 1) * p.width + common;
    lpL = lpL * alpha + nL * (1 - alpha);
    lpR = lpR * alpha + nR * (1 - alpha);
    const grain = p.diffusion * (0.55 + 0.45 * Math.abs(Math.sin(t * 37.1 + p.seed * 0.0001)));
    let vL = lpL * env * grain * p.tailGain;
    let vR = lpR * env * grain * p.tailGain;
    if (p.shimmer > 0) {
      const sh = Math.sin(t * 2 * Math.PI * 3100) * Math.exp(-t * 1.7) * p.shimmer;
      if ((i & 127) === 0) { vL += sh; vR -= sh * 0.7; }
    }
    if (i >= fadeStart) {
      const k = 1 - (i - fadeStart) / fadeLen;
      vL *= k; vR *= k;
    }
    left[i] += vL; right[i] += vR;
  }
  // 峰值归一化，保留早期/尾部相对比例
  let peak = 0;
  for (let i = 0; i < total; i++) { const a = Math.abs(left[i]); if (a > peak) peak = a; const b = Math.abs(right[i]); if (b > peak) peak = b; }
  const norm = peak > 0 ? 0.86 / peak : 1;
  let rmsAcc = 0;
  for (let i = 0; i < total; i++) { left[i] *= norm; right[i] *= norm; rmsAcc += left[i] * left[i] + right[i] * right[i]; }
  const rms = Math.sqrt(rmsAcc / Math.max(1, total * 2));
  return {
    spaceId: p.id, spaceName: p.name, sampleRate: sr, length: total,
    duration: total / sr, preDelay: p.preDelay, rt60: p.rt60,
    earlyReflectionCount: p.early.length, earlyReflections: p.early.map(e => ({ ...e })),
    left, right, peak: 0.86, rms,
  };
}

export function analyzeImpulseResponse(impulse) {
  if (!impulse?.left || !impulse?.right) return null;
  const { left: L, right: R, sampleRate: sr, preDelay } = impulse;
  const n = Math.min(L.length, R.length);
  let peak = 0, sumSq = 0, diffSum = 0, sumAbs = 0, earlyEnergy = 0, tailEnergy = 0, highEnergy = 0, totalEnergy = 0;
  const earlyEnd = Math.round((preDelay + 0.09) * sr);
  let prevL = 0;
  for (let i = 0; i < n; i++) {
    const l = L[i], r = R[i];
    const a = Math.abs(l), b = Math.abs(r);
    if (a > peak) peak = a; if (b > peak) peak = b;
    const e = l * l + r * r;
    sumSq += e; totalEnergy += e;
    if (i < earlyEnd) earlyEnergy += e; else tailEnergy += e;
    diffSum += Math.abs(l - r); sumAbs += Math.abs(l) + Math.abs(r);
    const d = l - prevL; highEnergy += d * d; prevL = l;
  }
  const rmsAt = (sec) => {
    const start = Math.round(sec * sr);
    const len = Math.max(1, Math.round(0.05 * sr));
    if (start >= n) return 0;
    let s = 0;
    for (let i = start; i < Math.min(n, start + len); i++) s += L[i] * L[i] + R[i] * R[i];
    return Math.sqrt(s / (Math.min(n, start + len) - start));
  };
  const firstSecond = Math.round(1.0 * sr);
  let earlySq = 0;
  for (let i = 0; i < Math.min(n, firstSecond); i++) earlySq += L[i] * L[i] + R[i] * R[i];
  return {
    duration: n / sr, peak, rms: Math.sqrt(sumSq / Math.max(1, n * 2)),
    preDelay, earlyEnergyRatio: totalEnergy > 0 ? earlyEnergy / totalEnergy : 0,
    tailEnergyRatio: totalEnergy > 0 ? tailEnergy / totalEnergy : 0,
    earlyReflectionCount: impulse.earlyReflectionCount,
    stereoWidth: sumAbs > 0 ? diffSum / sumAbs : 0,
    highFreqRatio: sumSq > 0 ? highEnergy / (sumSq * 2) : 0,
    rmsAt100ms: rmsAt(0.1), rmsAt600ms: rmsAt(0.6), rmsAt1200ms: rmsAt(1.2), rmsAt2200ms: rmsAt(2.2),
    lateToEarly: firstSecond > 0 ? rmsAt(0.8) / Math.max(1e-6, rmsAt(0.08)) : 0,
    rt60: impulse.rt60,
  };
}

export function impulseToAudioBuffer(ac, impulse) {
  if (!ac || !impulse) return null;
  const buf = ac.createBuffer(2, impulse.length, impulse.sampleRate);
  buf.getChannelData(0).set(impulse.left);
  buf.getChannelData(1).set(impulse.right);
  return buf;
}

export class ReverbSpaceStore {
  constructor() {
    this.data = { space: "ice_cave" };
    try {
      const raw = JSON.parse(localStorage.getItem(REVERB_SPACE_SAVE_KEY) || "null");
      if (raw?.space && REVERB_SPACE_BY_ID[raw.space]) this.data.space = raw.space;
    } catch {}
  }
  save() { try { localStorage.setItem(REVERB_SPACE_SAVE_KEY, JSON.stringify(this.data)); } catch {} }
  set(spaceId) {
    if (!REVERB_SPACE_BY_ID[spaceId]) return false;
    this.data.space = spaceId; this.save(); return true;
  }
}
export const reverbSpaceStore = new ReverbSpaceStore();

const REVERB_CSS = `
.sbrv-panel{margin-top:12px;padding:11px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(8,24,40,.85),rgba(8,12,22,.92));border:1px solid rgba(125,211,252,.28);}
.sbrv-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;}
.sbrv-title{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:900;color:#a5f3ff;}
.sbrv-title .ic{width:16px;height:16px;}
.sbrv-sub{font-size:10px;color:#8aa0c0;}
.sbrv-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;}
.sbrv-card{padding:8px 9px;border-radius:11px;border:1px solid rgba(255,255,255,.11);background:rgba(7,14,26,.78);display:flex;flex-direction:column;gap:4px;cursor:pointer;text-align:left;font-family:inherit;color:#cfe3ff;}
.sbrv-card:hover{border-color:rgba(125,211,252,.45);}
.sbrv-card.active{border-color:color-mix(in srgb,var(--vc,#7dd3fc) 65%,transparent);background:linear-gradient(150deg,color-mix(in srgb,var(--vc,#7dd3fc) 14%,rgba(7,14,26,.9)),rgba(5,10,20,.92));box-shadow:inset 0 0 18px color-mix(in srgb,var(--vc,#7dd3fc) 10%,transparent);}
.sbrv-card-top{display:flex;align-items:center;gap:6px;font-weight:900;font-size:11.5px;color:#eef7ff;}
.sbrv-card-top .ic{width:15px;height:15px;color:var(--vc,#7dd3fc);}
.sbrv-card small{font-size:9px;line-height:1.45;color:#8aa0c0;font-weight:600;}
.sbrv-card.active small{color:#c8e8ff;}
.sbrv-stats{margin-top:7px;font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#8fb4d8;display:flex;gap:10px;flex-wrap:wrap;align-items:center;}
.sbrv-stats b{color:#eaf6ff;}
.sbrv-preview{margin-left:auto;padding:4px 9px;border-radius:7px;border:1px solid rgba(125,211,252,.36);background:rgba(125,211,252,.11);color:#dff6ff;font-size:10px;font-weight:900;cursor:pointer;}
`;

export class ReverbSpaceMode {
  constructor(game) {
    this.game = game;
    this.store = reverbSpaceStore;
    this.currentSpace = this.store.data.space;
    this.info = null;
    this.previewLog = [];
    this._injectStyles();
    this.applySpace(this.currentSpace);
    if (typeof window !== "undefined") window.__STARBLADE_REVERB__ = this;
  }
  _injectStyles() {
    if (document.getElementById("reverb-style")) return;
    const st = document.createElement("style");
    st.id = "reverb-style";
    st.textContent = REVERB_CSS;
    document.head.appendChild(st);
  }
  applySpace(id) {
    const p = getReverbSpace(id);
    this.currentSpace = p.id;
    this.info = this.game.audio?.setReverbSpace?.(p.id) || { space: p.id, name: p.name };
    return this.info;
  }
  setSpace(id) {
    const p = getReverbSpace(id);
    if (!REVERB_SPACE_BY_ID[id]) return { ok: false };
    this.store.set(id);
    const info = this.applySpace(id);
    this.game.audio?.playUpgradePick?.();
    this.game.ui?.showToast?.(`空间混响：${p.name}`, `${p.en} · ${p.rt60} 秒衰减 · 发送 ${Math.round(p.sendGain * 100)}%`, p.color);
    this.rerenderPanel();
    return { ok: true, info };
  }
  preview(spaceId = this.currentSpace) {
    const a = this.game.audio;
    if (!a?.ctx || !a.sfxGain) return { ok: false, reason: "no_audio" };
    if (spaceId !== this.currentSpace) this.setSpace(spaceId);
    const p = getReverbSpace(this.currentSpace);
    const t0 = a.ctx.currentTime + 0.02;
    for (let i = 0; i < 3; i++) {
      const o = a.ctx.createOscillator(), g = a.ctx.createGain();
      o.type = i === 0 ? "triangle" : "sine";
      o.frequency.setValueAtTime(i === 0 ? 520 : i === 1 ? 760 : 1040, t0 + i * 0.11);
      g.gain.setValueAtTime(0.0001, t0 + i * 0.11);
      g.gain.linearRampToValueAtTime(0.16, t0 + i * 0.11 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0004, t0 + i * 0.11 + 0.5);
      o.connect(g); g.connect(a.sfxGain);
      o.start(t0 + i * 0.11); o.stop(t0 + i * 0.11 + 0.55);
    }
    const entry = { space: this.currentSpace, name: p.name, at: a.ctx.currentTime };
    this.previewLog.push(entry);
    if (this.previewLog.length > 20) this.previewLog.shift();
    return { ok: true, space: this.currentSpace, name: p.name };
  }
  renderPanelHtml() {
    const active = getReverbSpace(this.currentSpace);
    const info = this.game.audio?.getReverbSpaceInfo?.() || this.info || {};
    return `<div class="sbrv-panel" id="sbx-reverb-panel">
      <div class="sbrv-head">
        <div class="sbrv-title">${iconSvg("wave")}<span>程序混响 · 空间脉冲</span></div>
        <div class="sbrv-sub">自生成立体声卷积脉冲：冰洞 / 甲板 / 旷野</div>
      </div>
      <div class="sbrv-grid">
        ${REVERB_SPACES.map(p => `<button type="button" class="sbrv-card ${p.id === active.id ? "active" : ""}" data-reverb-space="${p.id}" style="--vc:${p.color}">
          <span class="sbrv-card-top">${iconSvg(p.icon)}${p.name}<span style="margin-left:auto;font:800 8.5px/1 ui-monospace,Menlo,monospace;color:${p.color}">${p.en}</span></span>
          <small>${p.desc}</small>
          <small style="color:${p.color}">RT60 ${p.rt60} 秒 · 预延迟 ${Math.round(p.preDelay * 1000)} 毫秒 · 立体声宽 ${Math.round(p.width * 100)}% · 早期反射 ×${p.early.length}</small>
        </button>`).join("")}
      </div>
      <div class="sbrv-stats">
        <span>当前：<b data-reverb-active-name>${active.name}</b></span>
        <span>脉冲时长 <b data-reverb-duration>${info.duration ? info.duration.toFixed(2) + " 秒" : p_dur(active)}</b></span>
        <span>发送 <b>${Math.round(active.sendGain * 100)}%</b></span>
        <span>脉冲来源：<b>程序生成</b></span>
        <button type="button" class="sbrv-preview" id="sbx-reverb-preview" data-reverb-preview>试听空间混响</button>
      </div>
    </div>`;
  }
  bindPanelEvents(host) {
    if (!host) return;
    host.querySelectorAll("[data-reverb-space]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.setSpace(btn.dataset.reverbSpace);
      });
    });
    host.querySelector("[data-reverb-preview]")?.addEventListener("click", () => {
      this.preview();
    });
  }
  rerenderPanel() {
    const host = document.querySelector(".sbx-overlay:not(.sbx-hidden) #sbx-body") || document.getElementById("sbx-body");
    if (!host || !host.querySelector("#sbx-reverb-panel")) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = this.renderPanelHtml();
    host.querySelector("#sbx-reverb-panel").replaceWith(wrap.firstElementChild);
    this.bindPanelEvents(host);
  }
}
function p_dur(p) { return (p.preDelay + p.rt60 * 1.08).toFixed(2) + " 秒"; }
