// V0173 鲸歌：霜鲸靠近时的低频吟唱，能听出方向，也是出招预告。
// 低频鲸歌（<180Hz）通过立体声声像定位方向，距离衰减/低通随靠近变化；蓄力时发出急促三连吟唱作为出招预告。
import { iconSvg } from "./icons.js";

export const WHALE_SONG_MAX_RANGE = 760;
export const WHALE_TELEGRAPH_LEAD = 1.35;

export const WHALE_SONG = Object.freeze({
  name: "霜鲸鲸歌", en: "FROST WHALE SONG",
  baseHz: 58, minHz: 38, maxHz: 170,
  approachNotes: Object.freeze([
    { freq: 86, to: 72, delay: 0.0, dur: 0.95, vel: 0.85 },
    { freq: 70, to: 56, delay: 1.02, dur: 1.15, vel: 0.72 },
    { freq: 58, to: 42, delay: 2.28, dur: 1.55, vel: 0.56 },
  ]),
  telegraphNotes: Object.freeze([
    { freq: 52, to: 64, delay: 0.0, dur: 0.3, vel: 0.72 },
    { freq: 58, to: 76, delay: 0.44, dur: 0.28, vel: 0.84 },
    { freq: 66, to: 96, delay: 0.84, dur: 0.34, vel: 0.98 },
  ]),
});
export const WHALE_APPROACH_SONG = WHALE_SONG.approachNotes;
export const WHALE_TELEGRAPH_SONG = WHALE_SONG.telegraphNotes;

export function computeWhaleAudioSpace({ whaleX = 0, whaleY = 0, listenerX = 0, listenerY = 0, maxRange = WHALE_SONG_MAX_RANGE } = {}) {
  const dx = Number(whaleX) - Number(listenerX);
  const dy = Number(whaleY) - Number(listenerY);
  const dist = Math.hypot(dx, dy);
  const range = Math.max(80, Number(maxRange) || WHALE_SONG_MAX_RANGE);
  const rawNorm = dist / range;
  const distanceNorm = Math.max(0, Math.min(1, rawNorm)); // 0 贴脸 → 1 最大距离
  const pan = Math.max(-1, Math.min(1, dx / Math.max(120, range * 0.62)));
  const gain = Math.max(0.12, Math.min(1, 1 - distanceNorm * 0.78));
  const cutoff = Math.max(260, Math.min(1500, 1400 - distanceNorm * 980));
  const direction = whaleDirectionOf(pan);
  return {
    dx: +dx.toFixed(2), dy: +dy.toFixed(2), dist: +dist.toFixed(2),
    distanceNorm: +distanceNorm.toFixed(3), pan: +pan.toFixed(3),
    gain: +gain.toFixed(3), cutoff: Math.round(cutoff),
    direction, side: direction === "左" ? "left" : direction === "右" ? "right" : "center",
    audible: rawNorm <= 1.02,
  };
}
export function whaleDirectionOf(pan) {
  const p = Number(pan) || 0;
  if (p < -0.18) return "左";
  if (p > 0.18) return "右";
  return "正前方";
}
export function buildWhaleCall(kind = "approach", spaceInput = {}, opts = {}) {
  const space = spaceInput && Number.isFinite(Number(spaceInput.pan)) ? spaceInput : computeWhaleAudioSpace(spaceInput);
  const urgencyBase = Math.max(0, Math.min(1, Number(opts.urgency) || 0));
  if (kind === "telegraph") {
    const urgency = Math.max(0.65, urgencyBase);
    const notes = WHALE_SONG.telegraphNotes.map((n, i) => ({
      freq: Math.round(n.freq * (1 + urgency * 0.04 * i)),
      to: Math.round(n.to * (1 + urgency * 0.05 * i)),
      delay: +n.delay.toFixed(2), dur: +n.dur.toFixed(2),
      vel: Math.min(1, +(n.vel * (0.75 + space.gain * 0.25) * (0.85 + urgency * 0.15)).toFixed(3)),
    }));
    return {
      kind: "telegraph", warning: true, leadTime: WHALE_TELEGRAPH_LEAD,
      pan: space.pan, gain: space.gain, cutoff: space.cutoff, direction: space.direction, side: space.side,
      distanceNorm: space.distanceNorm ?? 0, urgency: +urgency.toFixed(2), notes,
      noteCount: notes.length, totalDur: +(WHALE_TELEGRAPH_LEAD + 0.05).toFixed(2),
      attackAt: +(WHALE_TELEGRAPH_LEAD).toFixed(2),
      text: `出招预告：霜鲸在${space.direction}蓄力，约 ${WHALE_TELEGRAPH_LEAD.toFixed(1)} 秒后出招！`,
    };
  }
  const notes = WHALE_SONG.approachNotes.map(n => ({
    freq: n.freq, to: n.to, delay: +n.delay.toFixed(2), dur: +n.dur.toFixed(2),
    vel: +(n.vel * (0.7 + space.gain * 0.3)).toFixed(3),
  }));
  return {
    kind: "approach", warning: false, leadTime: 0,
    pan: space.pan, gain: space.gain, cutoff: space.cutoff, direction: space.direction, side: space.side,
    distanceNorm: space.distanceNorm ?? 0, urgency: +urgencyBase.toFixed(2), notes,
    noteCount: notes.length, totalDur: +(notes.at(-1).delay + notes.at(-1).dur).toFixed(2),
    text: `霜鲸在${space.direction}靠近 · 低频吟唱（距离 ${Math.round((space.distanceNorm ?? 0) * 100)}%）`,
  };
}
export function whaleCallFreqRange(call) {
  let min = Infinity, max = -Infinity;
  for (const n of call?.notes || []) { min = Math.min(min, n.freq, n.to); max = Math.max(max, n.freq, n.to); }
  return { min: Number.isFinite(min) ? min : 0, max: Number.isFinite(max) ? max : 0 };
}

export class WhaleSongEngine {
  constructor(sound) {
    this.sound = sound;
    this.callLog = [];
    this.synthLog = [];
    this.nextId = 1;
    this.pannerCount = 0;
    this.oscCount = 0;
  }
  _ensureAudio() {
    const a = this.sound;
    if (!a) return null;
    try { a.unlock?.(); } catch {}
    return a.ctx && a.sfxGain ? a : null;
  }
  play(call, extra = {}) {
    const a = this._ensureAudio();
    if (!a || !a.ctx) return null;
    if (this.callLog.length > 80) this.callLog.shift();
    const entry = {
      id: this.nextId++, kind: call.kind, warning: !!call.warning, leadTime: call.leadTime || 0,
      pan: call.pan, gain: call.gain, cutoff: call.cutoff, direction: call.direction, side: call.side,
      distanceNorm: call.distanceNorm, urgency: call.urgency, noteCount: call.noteCount,
      text: call.text, at: a.ctx.currentTime, source: extra.source || "api",
    };
    if (a.muted) { entry.muted = true; this.callLog.push(entry); return entry; }
    this._scheduleCall(a, call, a.ctx.currentTime + 0.03);
    this.callLog.push(entry);
    if (typeof window !== "undefined") {
      try { window.dispatchEvent(new CustomEvent("starblade:whale-call", { detail: { ...entry } })); } catch {}
      if (call.warning) { try { window.dispatchEvent(new CustomEvent("starblade:whale-telegraph", { detail: { ...entry } })); } catch {} }
    }
    return entry;
  }
  _scheduleCall(a, call, t0) {
    const ac = a.ctx;
    const bus = ac.createGain();
    bus.gain.value = 1;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(call.cutoff || 900, t0);
    lp.Q.value = 0.7;
    const panner = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (panner) { panner.pan.setValueAtTime(call.pan || 0, t0); this.pannerCount++; }
    const dry = ac.createGain(); dry.gain.value = 0.62;
    const wet = ac.createGain(); wet.gain.value = 0.4;
    if (panner) { lp.connect(panner); panner.connect(bus); } else lp.connect(bus);
    bus.connect(dry); dry.connect(a.sfxGain);
    if (a.reverbSend) { bus.connect(wet); wet.connect(a.reverbSend); }
    const notes = call.notes || [];
    for (const n of notes) {
      const t = t0 + n.delay;
      const osc = ac.createOscillator(); osc.type = "sine";
      const oscH = ac.createOscillator(); oscH.type = "triangle";
      osc.frequency.setValueAtTime(n.freq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, n.to), t + n.dur);
      oscH.frequency.setValueAtTime(n.freq * 2.01, t);
      oscH.frequency.exponentialRampToValueAtTime(Math.max(30, n.to * 2.01), t + n.dur);
      const g = ac.createGain();
      const peak = Math.max(0.01, 0.36 * (call.gain ?? 0.6) * (n.vel ?? 0.7));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + (call.warning ? 0.035 : 0.22));
      g.gain.setValueAtTime(peak * 0.82, t + Math.max(0.05, n.dur * 0.62));
      g.gain.exponentialRampToValueAtTime(0.0005, t + n.dur + 0.34);
      const hg = ac.createGain(); hg.gain.value = 0.17;
      osc.connect(g); oscH.connect(hg); hg.connect(g);
      g.connect(lp);
      osc.start(t); oscH.start(t);
      osc.stop(t + n.dur + 0.42); oscH.stop(t + n.dur + 0.42);
      this.oscCount += 2;
      this.synthLog.push({ kind: call.kind, t, freq: n.freq, to: n.to, dur: n.dur, vel: n.vel, pan: call.pan, warning: !!call.warning });
    }
    if (this.synthLog.length > 160) this.synthLog.splice(0, this.synthLog.length - 160);
  }
  getDiagnostics() {
    const calls = { approach: 0, telegraph: 0 };
    for (const c of this.callLog) calls[c.kind] = (calls[c.kind] || 0) + 1;
    return {
      calls, totalCalls: this.callLog.length, pannerCount: this.pannerCount, oscCount: this.oscCount,
      synthEvents: this.synthLog.length, lastCall: this.callLog.at(-1) || null,
      lastSynth: this.synthLog.slice(-4).map(e => ({ ...e })),
      range: WHALE_SONG_MAX_RANGE, telegraphLead: WHALE_TELEGRAPH_LEAD,
    };
  }
}

// 视觉预警横幅（出招预告）
const WHALE_CSS = `
#whale-telegraph-banner{position:fixed;left:50%;top:84px;transform:translateX(-50%) translateY(-12px);z-index:65;pointer-events:none;display:none;align-items:center;gap:10px;padding:10px 18px;border-radius:14px;background:linear-gradient(120deg,rgba(8,34,58,.94),rgba(29,16,52,.94));border:1px solid rgba(125,211,252,.65);box-shadow:0 0 28px rgba(56,242,255,.26),0 12px 34px rgba(0,0,0,.5);color:#eafcff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;animation:whaleBannerIn .18s ease-out;}
#whale-telegraph-banner.show{display:flex;}
#whale-telegraph-banner .wt-arrow{font:900 22px/1 ui-monospace,Menlo,monospace;color:#a5f3ff;text-shadow:0 0 12px rgba(56,242,255,.7);}
#whale-telegraph-banner .wt-body{display:flex;flex-direction:column;gap:2px;}
#whale-telegraph-banner b{font-size:13.5px;font-weight:900;letter-spacing:.4px;color:#fff;}
#whale-telegraph-banner small{font-size:10px;color:#9ed6f7;font-weight:700;}
#whale-telegraph-banner .wt-pulse{width:8px;height:8px;border-radius:50%;background:#7dd3fc;box-shadow:0 0 12px #7dd3fc;animation:whalePulse .38s ease-in-out infinite alternate;}
@keyframes whaleBannerIn{from{opacity:0;transform:translateX(-50%) translateY(-16px) scale(.96);}to{opacity:1;transform:translateX(-50%) translateY(0) scale(1);}}
@keyframes whalePulse{from{opacity:.35;transform:scale(.7);}to{opacity:1;transform:scale(1.25);}}
.sbwh-panel{margin-top:12px;padding:11px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(7,22,42,.86),rgba(10,12,24,.92));border:1px solid rgba(125,211,252,.28);}
.sbwh-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;}
.sbwh-title{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:900;color:#a5f3ff;}
.sbwh-title .ic{width:16px;height:16px;}
.sbwh-sub{font-size:10px;color:#8aa0c0;}
.sbwh-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.sbwh-btn{padding:6px 11px;border-radius:9px;border:1px solid rgba(125,211,252,.34);background:rgba(125,211,252,.1);color:#dff6ff;font-size:10.5px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbwh-btn:hover{border-color:#7dd3fc;background:rgba(125,211,252,.2);}
.sbwh-btn.on{border-color:#a5f3ff;background:rgba(125,211,252,.24);box-shadow:0 0 12px rgba(56,242,255,.25);}
.sbwh-btn.warn{border-color:rgba(255,120,150,.6);background:rgba(255,90,120,.15);color:#ffd3da;}
.sbwh-btn.warn:hover{border-color:#ff9fb0;background:rgba(255,90,120,.24);}
.sbwh-btn.ghost{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.16);color:#b9cbe4;}
.sbwh-dir{margin-left:6px;font-size:10px;color:#8aa0c0;}
.sbwh-dir b{color:#ffe6a8;}
.sbwh-stage{margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(4,12,24,.78);border:1px solid rgba(125,211,252,.16);display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.sbwh-indicator{position:relative;flex:1;min-width:180px;height:16px;border-radius:999px;background:linear-gradient(90deg,rgba(125,211,252,.1),rgba(255,255,255,.04) 50%,rgba(125,211,252,.1));overflow:hidden;}
.sbwh-indicator .sbwh-center{position:absolute;left:50%;top:0;bottom:0;width:1px;background:rgba(255,255,255,.2);}
.sbwh-indicator .sbwh-dot{position:absolute;top:50%;left:50%;width:16px;height:12px;margin:-6px 0 0 -8px;border-radius:50% 50% 45% 45%;background:#7dd3fc;box-shadow:0 0 12px rgba(125,211,252,.8);transition:left .18s ease,background .18s ease;}
.sbwh-indicator.warn .sbwh-dot{background:#ff8fa8;box-shadow:0 0 16px rgba(255,90,120,.9);}
.sbwh-status{font-size:10.5px;line-height:1.45;color:#cfe3ff;flex:1;min-width:200px;}
.sbwh-status b{color:#fff3c4;}
.sbwh-status.warn b{color:#ffd3da;}
`;

export class WhaleSongMode {
  constructor(game) {
    this.game = game;
    this.engine = new WhaleSongEngine(game?.audio);
    this.activeDir = 0; // -1 左 / 0 中 / 1 右
    this.lastCall = null;
    this.lastSpace = null;
    this.trackedWhale = null;
    this._lastApproachAt = 0;
    this._lastTelegraphKey = "";
    this._bannerTimer = null;
    this._simTimers = [];
    this._injectStyles();
    this._mountBanner();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_WHALE_SONG__ = this;
  }
  _injectStyles() {
    if (document.getElementById("whale-song-style")) return;
    const st = document.createElement("style");
    st.id = "whale-song-style";
    st.textContent = WHALE_CSS;
    document.head.appendChild(st);
  }
  _mountBanner() {
    if (document.getElementById("whale-telegraph-banner")) return;
    const el = document.createElement("div");
    el.id = "whale-telegraph-banner";
    el.innerHTML = `<span class="wt-arrow" id="whale-banner-arrow">←</span><span class="wt-body"><b id="whale-banner-title">出招预告：霜鲸在左侧蓄力！</b><small id="whale-banner-sub">低频鲸歌转向 · 即将出招</small></span><span class="wt-pulse"></span>`;
    document.body.appendChild(el);
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("wave", ({ enemies } = {}) => {
      const whale = (enemies || g.enemies || []).find(e => e && (e.isWhale || e.whale || e.type === "frost_whale" || e.type === "whale"));
      if (whale) this.trackWhale(whale);
    });
    g.events.on("step", ({ realDt } = {}) => {
      if (this.trackedWhale && this.trackedWhale.hp > 0 && g.player) this.updateWhale(this.trackedWhale, g.player, realDt || 0.016);
    });
  }
  _dirPan(dir) { return Math.max(-1, Math.min(1, Number(dir) || 0)); }
  _spaceForDir(dir, distance = 0.34) {
    const pan = this._dirPan(dir);
    const whaleX = pan * WHALE_SONG_MAX_RANGE * 0.62;
    const whaleY = distance * WHALE_SONG_MAX_RANGE;
    return computeWhaleAudioSpace({ whaleX, whaleY, listenerX: 0, listenerY: 0 });
  }
  callApproach(dir = this.activeDir, space = null, opts = {}) {
    const sp = space || (opts.space || this._spaceForDir(dir));
    const call = buildWhaleCall("approach", sp, opts);
    const entry = this.engine.play(call, { source: opts.source || "ui" });
    this.lastCall = entry; this.lastSpace = sp;
    this.activeDir = sp.side === "left" ? -1 : sp.side === "right" ? 1 : 0;
    this._updatePanelStatus();
    return { call, entry, space: sp };
  }
  callTelegraph(dir = this.activeDir, space = null, opts = {}) {
    const sp = space || (opts.space || this._spaceForDir(dir));
    const call = buildWhaleCall("telegraph", sp, opts);
    const entry = this.engine.play(call, { source: opts.source || "ui" });
    this.lastCall = entry; this.lastSpace = sp;
    this.activeDir = sp.side === "left" ? -1 : sp.side === "right" ? 1 : 0;
    this._showTelegraphBanner(call, opts.source === "game");
    this._updatePanelStatus();
    return { call, entry, space: sp };
  }
  _showTelegraphBanner(call, fromGame = false) {
    const el = document.getElementById("whale-telegraph-banner");
    if (!el) return;
    const arrow = call.side === "left" ? "←" : call.side === "right" ? "→" : "⟂";
    const dirText = call.side === "left" ? "左侧" : call.side === "right" ? "右侧" : "正前方";
    document.getElementById("whale-banner-arrow").textContent = arrow;
    document.getElementById("whale-banner-title").textContent = `出招预告：霜鲸在${dirText}蓄力！`;
    document.getElementById("whale-banner-sub").textContent = `低频鲸歌${dirText}定位 · 约 ${call.leadTime.toFixed(1)} 秒后出招${fromGame ? " · 注意闪避" : " · 试听"}`;
    el.classList.add("show");
    if (this._bannerTimer) clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => el.classList.remove("show"), Math.round(call.leadTime * 1000 + 250));
  }
  updateWhale(whale, listener = this.game?.player, dt = 0.016) {
    if (!whale || !listener) return null;
    const space = computeWhaleAudioSpace({ whaleX: whale.x, whaleY: whale.y, listenerX: listener.x, listenerY: listener.y });
    this.lastSpace = space;
    const now = performance.now();
    const telegraphing = !!(whale.telegraphing || whale.windup > 0 || whale.state === "windup" || whale.state === "attack" || whale.charging);
    if (telegraphing) {
      const key = `${Math.round(space.pan * 10)}:${Math.round(space.dist / 80)}`;
      if (this._lastTelegraphKey !== key) {
        this._lastTelegraphKey = key;
        const res = this.callTelegraph(space.pan, space, { urgency: 0.9, source: "game" });
        return res;
      }
      return null;
    }
    if (!telegraphing) this._lastTelegraphKey = "";
    if (space.audible && now - this._lastApproachAt > 1500 && space.distanceNorm <= 0.98) {
      this._lastApproachAt = now;
      return this.callApproach(space.pan, space, { source: "game" });
    }
    this._updatePanelStatus();
    return null;
  }
  trackWhale(whale) {
    this.trackedWhale = whale || null;
    if (whale) {
      const space = computeWhaleAudioSpace({ whaleX: whale.x, whaleY: whale.y, listenerX: this.game?.player?.x ?? 0, listenerY: this.game?.player?.y ?? 0 });
      this.lastSpace = space;
    }
    this._updatePanelStatus();
  }
  simulateSequence() {
    for (const id of this._simTimers) clearTimeout(id);
    this._simTimers = [];
    this.activeDir = -1;
    const far = this._spaceForDir(-1, 0.78);
    this.callApproach(-1, far, { source: "simulate" });
    this._updatePanelControls();
    this._simTimers.push(setTimeout(() => {
      const near = computeWhaleAudioSpace({ whaleX: -160, whaleY: 220, listenerX: 0, listenerY: 0 });
      this.callApproach(-1, near, { source: "simulate" });
      this._updatePanelControls();
    }, 760));
    this._simTimers.push(setTimeout(() => {
      const nearWarn = computeWhaleAudioSpace({ whaleX: -110, whaleY: 150, listenerX: 0, listenerY: 0 });
      this.callTelegraph(-1, nearWarn, { urgency: 0.95, source: "simulate" });
      this._updatePanelControls();
    }, 1680));
  }
  _updatePanelControls() {
    const panel = document.getElementById("sbx-whale-panel");
    if (!panel) return;
    panel.querySelectorAll("[data-whale-dir]").forEach(b => b.classList.toggle("on", Number(b.dataset.whaleDir) === this.activeDir));
  }
  _updatePanelStatus() {
    const panel = document.getElementById("sbx-whale-panel");
    if (!panel) return;
    const status = panel.querySelector("#whale-song-status");
    const dot = panel.querySelector(".sbwh-dot");
    const indicator = panel.querySelector(".sbwh-indicator");
    const sp = this.lastSpace || this._spaceForDir(this.activeDir);
    const pan = clampPan(sp.pan);
    if (dot) dot.style.left = `${50 + pan * 44}%`;
    if (indicator) indicator.classList.toggle("warn", !!this.lastCall?.warning);
    if (status) {
      if (this.lastCall) {
        const dirWord = this.lastCall.side === "left" ? "左侧" : this.lastCall.side === "right" ? "右侧" : "正前方";
        status.classList.toggle("warn", !!this.lastCall.warning);
        status.innerHTML = this.lastCall.warning
          ? `<b>出招预告：</b>霜鲸在${dirWord}蓄力（声像 ${this.lastCall.pan.toFixed(2)} · ${Math.round(this.lastCall.distanceNorm * 100)}% 距离）· 约 ${this.lastCall.leadTime.toFixed(1)} 秒后出招！`
          : `<b>靠近吟唱：</b>霜鲸在${dirWord}（声像 ${this.lastCall.pan.toFixed(2)} · ${Math.round(this.lastCall.distanceNorm * 100)}% 距离）· 低频 ${WHALE_SONG.minHz}-${WHALE_SONG.maxHz}Hz · 距离越近越清晰。`;
      } else {
        status.classList.remove("warn");
        status.innerHTML = `霜鲸尚未靠近：选择方向后试听<b>靠近吟唱</b>或<b>出招预告</b>，声像与低频会随方向/距离变化。`;
      }
    }
    panel.querySelectorAll("[data-whale-dir]").forEach(b => b.classList.toggle("on", Number(b.dataset.whaleDir) === this.activeDir));
  }
  renderPanelHtml() {
    return `<div class="sbwh-panel" id="sbx-whale-panel">
      <div class="sbwh-head">
        <div class="sbwh-title">${iconSvg("wave")}<span>霜鲸鲸歌 · 方向与出招预告</span></div>
        <div class="sbwh-sub">低频吟唱（${WHALE_SONG.minHz}-${WHALE_SONG.maxHz}Hz）立体声定位 · 蓄力三连音预告出招</div>
      </div>
      <div class="sbwh-row">
        <span class="sbwh-sub">霜鲸方向</span>
        <button type="button" class="sbwh-btn ${this.activeDir === -1 ? "on" : ""}" data-whale-dir="-1">← 左侧</button>
        <button type="button" class="sbwh-btn ${this.activeDir === 0 ? "on" : ""}" data-whale-dir="0">↑ 正前方</button>
        <button type="button" class="sbwh-btn ${this.activeDir === 1 ? "on" : ""}" data-whale-dir="1">右侧 →</button>
        <span class="sbwh-dir">声像 <b data-whale-pan>${this.lastCall ? this.lastCall.pan.toFixed(2) : "0.00"}</b></span>
        <span style="flex:1"></span>
        <button type="button" class="sbwh-btn" data-whale-call="approach">靠近吟唱</button>
        <button type="button" class="sbwh-btn warn" data-whale-call="telegraph">出招预告</button>
        <button type="button" class="sbwh-btn ghost" data-whale-simulate>模拟靠近→出招</button>
      </div>
      <div class="sbwh-stage">
        <div class="sbwh-indicator"><span class="sbwh-center"></span><span class="sbwh-dot"></span></div>
        <div class="sbwh-status" id="whale-song-status">霜鲸尚未靠近：选择方向后试听<b>靠近吟唱</b>或<b>出招预告</b>，声像与低频会随方向/距离变化。</div>
      </div>
    </div>`;
  }
  bindPanelEvents(host) {
    if (!host) return;
    host.querySelectorAll("[data-whale-dir]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.activeDir = Number(btn.dataset.whaleDir) || 0;
        this.lastSpace = this._spaceForDir(this.activeDir);
        this._updatePanelControls();
        const panEl = host.querySelector("[data-whale-pan]");
        if (panEl) panEl.textContent = this.lastSpace.pan.toFixed(2);
      });
    });
    host.querySelectorAll("[data-whale-call]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (btn.dataset.whaleCall === "telegraph") this.callTelegraph(this.activeDir, null, { urgency: 0.9 });
        else this.callApproach(this.activeDir);
        this._refreshPanelHost(host);
      });
    });
    host.querySelector("[data-whale-simulate]")?.addEventListener("click", () => {
      this.simulateSequence();
      this._refreshPanelHost(host);
    });
    this._updatePanelStatus();
  }
  _refreshPanelHost(host) {
    const old = host.querySelector("#sbx-whale-panel");
    if (!old) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = this.renderPanelHtml();
    old.replaceWith(wrap.firstElementChild);
    const panel = host.querySelector("#sbx-whale-panel");
    this.bindPanelEvents({ querySelectorAll: s => panel.querySelectorAll(s), querySelector: s => panel.querySelector(s) });
    const panEl = panel.querySelector("[data-whale-pan]");
    if (panEl) panEl.textContent = (this.lastCall?.pan ?? this.lastSpace?.pan ?? 0).toFixed(2);
  }
  rerenderPanel() {
    const host = document.querySelector(".sbx-overlay:not(.sbx-hidden) #sbx-body") || document.getElementById("sbx-body");
    if (!host || !host.querySelector("#sbx-whale-panel")) return;
    this._refreshPanelHost(host);
  }
  getDiagnostics() {
    return { ...this.engine.getDiagnostics(), activeDir: this.activeDir, lastSpace: this.lastSpace ? { ...this.lastSpace } : null, trackedWhale: !!this.trackedWhale };
  }
}
function clampPan(p) { return Math.max(-1, Math.min(1, Number(p) || 0)); }
