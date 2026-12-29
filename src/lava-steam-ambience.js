// V0274 熔岩与蒸汽环境声：基于与熔岩沟槽/高压蒸汽口的实时距离与立体声方位，实现「近处黏稠咕嘟冒泡 + 远处深沉地心轰鸣 + 高压蒸汽嘶鸣」。
import { iconSvg } from "./icons.js";
import { LAVA } from "./world/city-data.js";
import { FORGE_VENTS } from "./world/city-mechanics.js";
import { soundRandom } from "./rng.js";

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// Exact point-to-rect distance + horizontal stereo pan [-1..1]
export function nearestLavaDist(px = 0, py = 0, rects = LAVA) {
  let bestD = Infinity;
  let bestDx = 0;
  for (const r of rects) {
    const [rx, ry, rw, rh] = r;
    const cx = clamp(px, rx, rx + rw);
    const cy = clamp(py, ry, ry + rh);
    const dx = cx - px;
    const dy = cy - py;
    const d = Math.hypot(dx, dy);
    if (d < bestD) { bestD = d; bestDx = dx; }
  }
  return {
    dist: Number.isFinite(bestD) ? +bestD.toFixed(1) : 9999,
    pan: +clamp(bestDx / 320, -0.85, 0.85).toFixed(3),
  };
}

export function nearestSteamDist(px = 0, py = 0, vents = FORGE_VENTS) {
  let bestD = Infinity;
  let bestDx = 0;
  for (const v of vents) {
    const dx = v.x - px;
    const dy = v.y - py;
    const d = Math.max(0, Math.hypot(dx, dy) - (v.r || 40));
    if (d < bestD) { bestD = d; bestDx = dx; }
  }
  return {
    dist: Number.isFinite(bestD) ? +bestD.toFixed(1) : 9999,
    pan: +clamp(bestDx / 320, -0.85, 0.85).toFixed(3),
  };
}

// Pure distance-driven spatial acoustic profile:
// - Near (0..220px): viscous bubbling pops dominate (bubbleGain high, high bubbleRateHz)
// - Far (260..950px): bubbling fades away while deep cavernous rumble dominates (rumbleGain > bubbleGain)
// - Steam vents: crisp pressurized hiss scaling with proximity & surge
export function lavaSteamProfile(lavaDist = 120, steamDist = 180, { steamSurge = 0.5 } = {}) {
  const ld = Math.max(0, Number(lavaDist) || 0);
  const sd = Math.max(0, Number(steamDist) || 0);
  const surge = clamp(Number(steamSurge) || 0, 0, 1);

  // Near-field lava bubbling: strong up close (<= 220px), rolls off completely by 340px
  const nearFactor = clamp(1 - ld / 340, 0, 1);
  const bubbleGain = +(Math.pow(nearFactor, 1.45)).toFixed(3);
  const bubbleRateHz = +(bubbleGain > 0.04 ? (1.2 + bubbleGain * 5.6) : 0).toFixed(2);
  const bubbleCenterHz = Math.round(130 + bubbleGain * 140);

  // Far-field volcanic roaring rumble: reaches peak richness in mid-far range (240..720px) and smoothly decays by 1250px
  const farEnv = clamp(1 - Math.max(0, ld - 220) / 1030, 0, 1);
  const rumbleGain = +(ld < 1250 ? (0.34 + 0.56 * farEnv) * clamp(1 - Math.max(0, ld - 980) / 270, 0, 1) : 0).toFixed(3);
  const rumbleCutoffHz = Math.round(88 + nearFactor * 110);

  // Steam vent hiss
  const steamProx = clamp(1 - sd / 460, 0, 1);
  const steamGain = +(Math.pow(steamProx, 1.3) * (0.35 + 0.65 * surge)).toFixed(3);
  const steamCutoffHz = Math.round(2100 + steamProx * 2600 + surge * 700);

  const zoneFeel = bubbleGain >= 0.45 ? "近处咕嘟" : rumbleGain >= 0.2 ? "远处轰鸣" : "静默区外";
  return {
    lavaDist: +ld.toFixed(1),
    steamDist: +sd.toFixed(1),
    zoneFeel,
    bubbleGain,
    bubbleRateHz,
    bubbleCenterHz,
    rumbleGain,
    rumbleCutoffHz,
    steamGain,
    steamCutoffHz,
  };
}

export class LavaSteamAmbienceEngine {
  constructor(sound) {
    this.sound = sound;
    this.running = false;
    this.profile = lavaSteamProfile(120, 180);
    this.pan = 0;
    this.nodes = null;
    this.nodesCreated = 0;
    this.bubbleCount = 0;
    this.timer = null;
    this._bubbleAcc = 0;
    this._lastTick = 0;
  }
  _ensureAudio() {
    const a = this.sound;
    if (!a) return null;
    try { a.unlock?.(); } catch {}
    return a?.ctx && a?.sfxGain ? a : null;
  }
  _makeNoiseBuffer(ac, seconds = 2.0, brown = false) {
    const len = Math.floor(ac.sampleRate * seconds);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = soundRandom() * 2 - 1;
      if (brown) {
        last = (last + 0.04 * w) / 1.04;
        ch[i] = clamp(last * 3.4, -1, 1);
      } else {
        ch[i] = w;
      }
    }
    return buf;
  }
  _buildGraph() {
    const a = this._ensureAudio();
    if (!a || this.nodes) return !!this.nodes;
    const ac = a.ctx;

    // 1. Deep volcanic roar / rumble bed (looping brown noise -> lowpass)
    const rumbleSrc = ac.createBufferSource();
    rumbleSrc.buffer = this._makeNoiseBuffer(ac, 2.5, true);
    rumbleSrc.loop = true;
    const rumbleLp = ac.createBiquadFilter();
    rumbleLp.type = "lowpass";
    rumbleLp.frequency.value = 120;
    rumbleLp.Q.value = 1.6;
    const rumbleGain = ac.createGain();
    rumbleGain.gain.value = 0.0001;
    rumbleSrc.connect(rumbleLp); rumbleLp.connect(rumbleGain); rumbleGain.connect(a.sfxGain);

    // 2. High-pressure steam hiss bed (looping white noise -> bandpass -> panner)
    const steamSrc = ac.createBufferSource();
    steamSrc.buffer = this._makeNoiseBuffer(ac, 2.0, false);
    steamSrc.loop = true;
    const steamBp = ac.createBiquadFilter();
    steamBp.type = "bandpass";
    steamBp.frequency.value = 3200;
    steamBp.Q.value = 1.8;
    const steamGain = ac.createGain();
    steamGain.gain.value = 0.0001;
    const panner = ac.createStereoPanner ? ac.createStereoPanner() : null;
    steamSrc.connect(steamBp); steamBp.connect(steamGain);
    if (panner) { steamGain.connect(panner); panner.connect(a.sfxGain); }
    else steamGain.connect(a.sfxGain);

    rumbleSrc.start();
    steamSrc.start();
    this.nodesCreated += 2;
    this.nodes = { rumbleSrc, rumbleLp, rumbleGain, steamSrc, steamBp, steamGain, panner };
    return true;
  }
  setDistances(lavaDist, steamDist, { pan = 0, steamSurge = 0.5 } = {}) {
    this.profile = lavaSteamProfile(lavaDist, steamDist, { steamSurge });
    this.pan = clamp(Number(pan) || 0, -0.85, 0.85);
    const a = this.sound;
    if (!this.running || !a?.ctx || a.muted) return this.profile;
    if (!this.nodes && !this._buildGraph()) return this.profile;
    const t = a.ctx.currentTime;
    const n = this.nodes;
    n.rumbleLp.frequency.setTargetAtTime(this.profile.rumbleCutoffHz, t, 0.08);
    n.rumbleGain.gain.setTargetAtTime(this.profile.rumbleGain * 0.22, t, 0.08);
    n.steamBp.frequency.setTargetAtTime(this.profile.steamCutoffHz, t, 0.06);
    n.steamGain.gain.setTargetAtTime(this.profile.steamGain * 0.12, t, 0.06);
    if (n.panner) n.panner.pan.setTargetAtTime(this.pan, t, 0.06);
    return this.profile;
  }
  _spawnBubblePop() {
    const a = this.sound;
    if (!this.running || !a?.ctx || a.ctx.state !== "running" || !a.sfxGain || a.muted) return;
    if (this.profile.bubbleGain <= 0.04) return;
    const ac = a.ctx;
    const t = ac.currentTime;
    const f0 = this.profile.bubbleCenterHz * (0.72 + soundRandom() * 0.58);
    const dur = 0.065 + soundRandom() * 0.065;

    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f0 * 2.35, t + dur);

    const g = ac.createGain();
    const amp = 0.14 * this.profile.bubbleGain * (0.6 + soundRandom() * 0.4);
    g.gain.setValueAtTime(0.0008, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0006, t + dur);

    const panner = ac.createStereoPanner ? ac.createStereoPanner() : null;
    osc.connect(g);
    if (panner) {
      panner.pan.setValueAtTime(clamp(this.pan + (soundRandom() - 0.5) * 0.35, -0.9, 0.9), t);
      g.connect(panner); panner.connect(a.sfxGain);
    } else g.connect(a.sfxGain);

    osc.start(t); osc.stop(t + dur + 0.02);
    this.nodesCreated++;
    this.bubbleCount++;
  }
  start(lavaDist = 80, steamDist = 140, opts = {}) {
    const a = this._ensureAudio();
    if (!a) return false;
    this.running = true;
    this._buildGraph();
    this.setDistances(lavaDist, steamDist, opts);
    this._lastTick = Date.now();
    if (!this.timer) {
      this.timer = setInterval(() => this._tick(), 60);
    }
    return true;
  }
  stop() {
    this.running = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    const a = this.sound;
    if (this.nodes && a?.ctx) {
      const t = a.ctx.currentTime;
      this.nodes.rumbleGain.gain.setTargetAtTime(0.0001, t, 0.05);
      this.nodes.steamGain.gain.setTargetAtTime(0.0001, t, 0.05);
    }
  }
  _tick() {
    if (!this.running) return;
    const a = this.sound;
    const now = Date.now();
    const dt = Math.min(0.25, Math.max(0.01, (now - this._lastTick) / 1000));
    this._lastTick = now;
    if (!a?.ctx || a.ctx.state !== "running" || a.muted) {
      this._bubbleAcc = 0;
      return;
    }
    if (this.profile.bubbleRateHz > 0) {
      this._bubbleAcc += dt * this.profile.bubbleRateHz;
      while (this._bubbleAcc >= 1) {
        this._bubbleAcc -= 1;
        this._spawnBubblePop();
      }
    }
  }
  getDiagnostics() {
    return {
      running: this.running,
      ctxState: this.sound?.ctx?.state || "none",
      profile: { ...this.profile },
      pan: this.pan,
      bubbleCount: this.bubbleCount,
      nodesCreated: this.nodesCreated,
    };
  }
}

const LS_CSS = `
.sbls-panel{margin-top:10px;padding:10px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(30,14,12,.9),rgba(10,12,18,.95));border:1px solid rgba(255,112,52,.38);}
.sbls-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
.sbls-title{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:900;color:#ffe6d2;}
.sbls-title .ic{width:15px;height:15px;color:#ff7034;}
.sbls-sub{font-size:10px;color:#c7a496;margin-top:2px;}
.sbls-row{display:flex;gap:7px;align-items:center;flex-wrap:wrap;}
.sbls-btn{padding:5px 10px;border-radius:8px;border:1px solid rgba(255,112,52,.45);background:rgba(255,112,52,.14);color:#ffe8dc;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbls-btn.on{border-color:#ffd166;background:rgba(255,112,52,.3);}
.sbls-meta{margin-top:7px;font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#dfb9a8;}
`;

export class LavaSteamAmbienceMode {
  constructor(game) {
    this.game = game;
    this.engine = new LavaSteamAmbienceEngine(game?.audio);
    this._previewMode = false;
    this._previewDist = 70;
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_LAVA_STEAM__ = this;
  }
  _injectStyles() {
    if (document.getElementById("lava-steam-style")) return;
    const st = document.createElement("style");
    st.id = "lava-steam-style";
    st.textContent = LS_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("step", () => {
      if (this._previewMode) return;
      const p = g.player;
      if (!p || g.mode !== "playing") {
        if (this.engine.running) this.engine.stop();
        return;
      }
      // Active in Forge City district OR Furnace Defense mode!
      const inCityForge = !!(g.world?.active && g.world.zoneOf?.(p.x, p.y)?.id === "forge");
      const fdef = window.__STARBLADE_FURNACE_DEFENSE__;
      const inFurnaceDefense = !!fdef?.active && !!fdef.state?.furnace;

      if (inCityForge) {
        const lava = nearestLavaDist(p.x, p.y);
        const steam = nearestSteamDist(p.x, p.y);
        const t = g.world?.map?.play?.t || 0;
        const surge = 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.4));
        if (!this.engine.running) this.engine.start(lava.dist, steam.dist, { pan: lava.pan, steamSurge: surge });
        else this.engine.setDistances(lava.dist, steam.dist, { pan: lava.pan, steamSurge: surge });
      } else if (inFurnaceDefense) {
        const fn = fdef.state.furnace;
        const d = Math.max(0, Math.hypot(p.x - fn.x, p.y - fn.y) - 64);
        const pan = clamp((fn.x - p.x) / 360, -0.8, 0.8);
        if (!this.engine.running) this.engine.start(d, d + 60, { pan, steamSurge: 0.65 });
        else this.engine.setDistances(d, d + 60, { pan, steamSurge: 0.65 });
      } else if (this.engine.running) {
        this.engine.stop();
      }
    });
    g.events.on("title", () => { this._previewMode = false; this.engine.stop(); });
    if (typeof window !== "undefined") {
      window.addEventListener("blur", () => { if (!this._previewMode && this.engine.running) this.engine.stop(); });
    }
  }
  togglePreview() {
    this._previewMode = !this._previewMode;
    if (this._previewMode) this.engine.start(this._previewDist, this._previewDist + 40, { steamSurge: 0.7 });
    else this.engine.stop();
    return this.getDiagnostics();
  }
  setPreviewDistance(dist) {
    this._previewDist = Math.max(0, Math.min(1000, Number(dist) || 0));
    this.engine.setDistances(this._previewDist, this._previewDist + 40, { steamSurge: 0.7 });
    return this.getDiagnostics();
  }
  getDiagnostics() { return this.engine.getDiagnostics(); }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    return `<section class="sbls-panel" id="sbls-panel">
      <div class="sbls-head">
        <div>
          <div class="sbls-title">${iconSvg("nova")}<span>V0274 熔岩与蒸汽环境声 · 近处咕嘟 × 远处轰鸣</span></div>
          <div class="sbls-sub">实时测算与熔岩槽/蒸汽口距离：近距（&lt;22 米）突出黏稠气泡咕嘟，远距过渡为深沉低频炉膛轰鸣</div>
        </div>
        <div class="sbls-row">
          <label style="font-size:10px;color:#ffd8c2">距离 ${Math.round(this._previewDist / 10)} 米 <input id="sbls-dist" type="range" min="10" max="900" value="${Math.round(this._previewDist)}" style="width:82px;vertical-align:middle"></label>
          <button type="button" class="sbls-btn${this._previewMode ? " on" : ""}" id="sbls-toggle">${this._previewMode ? "关闭环境声" : "试听环境声"}</button>
        </div>
      </div>
      <div class="sbls-meta">声场：${d.profile.zoneFeel} · 咕嘟层 ${Math.round(d.profile.bubbleGain * 100)}%（${d.profile.bubbleRateHz}/s） · 轰鸣层 ${Math.round(d.profile.rumbleGain * 100)}%（${d.profile.rumbleCutoffHz}Hz） · 蒸汽 ${Math.round(d.profile.steamGain * 100)}% · 气泡计数 ${d.bubbleCount}</div>
    </section>`;
  }
  bindPanelEvents(host) {
    host?.querySelector("#sbls-dist")?.addEventListener("input", e => {
      this.setPreviewDistance(Number(e.target.value));
      window.__STARBLADE_HUB__?.renderBody?.();
    });
    host?.querySelector("#sbls-toggle")?.addEventListener("click", () => {
      this.togglePreview();
      window.__STARBLADE_HUB__?.renderBody?.();
    });
  }
}
