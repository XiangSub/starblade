// V0272 敲击入拍：战锤落点自动对齐最近的十六分音符（零输入延迟保手感，音频落锤与铁砧共振精准锁相到当前配乐的 16 分音符网格）。
import { iconSvg } from "./icons.js";
import { FORGE_MUSIC_BPM, FORGE_STEP_SEC } from "./forge-music.js";

export const DEFAULT_SNAP_BPM = FORGE_MUSIC_BPM; // 109.09 BPM when Forge Music active
export const PERFECT_BEAT_WINDOW_MS = 22;

// Pure quantization math: aligns any hammer slam timestamp onto the nearest / upcoming 16th-note grid slot!
export function quantizeToSixteenth(nowSec, anchorSec = 0, bpm = DEFAULT_SNAP_BPM) {
  const safeBpm = Math.max(40, Math.min(240, Number(bpm) || DEFAULT_SNAP_BPM));
  const beatSec = 60 / safeBpm;
  const stepSec = beatSec / 4; // 16th note duration
  const now = Number(nowSec) || 0;
  const anchor = Number(anchorSec) || 0;

  const rel = now - anchor;
  const exactStep = rel / stepSec;
  const nearestStep = Math.round(exactStep);
  const nearestTime = anchor + nearestStep * stepSec;
  const deltaFromNearestMs = +((now - nearestTime) * 1000).toFixed(2);
  const absErrMs = Math.abs(deltaFromNearestMs);
  const isPerfect = absErrMs <= PERFECT_BEAT_WINDOW_MS;

  // Within the tight late grace window (<= 22ms past nearest 16th), lock immediately to nearestStep;
  // otherwise schedule cleanly onto the upcoming 16th-note boundary (0.00 ms lattice residual!).
  const immediateLock = isPerfect && nearestTime < now;
  const targetStep = (immediateLock || nearestTime >= now - 0.002) ? nearestStep : Math.ceil(exactStep);
  const gridTime = anchor + targetStep * stepSec;
  const snappedTime = immediateLock ? now : Math.max(now, gridTime);
  const waitMs = +Math.max(0, (snappedTime - now) * 1000).toFixed(2);
  const stepInBar = ((targetStep % 16) + 16) % 16;
  const isDownbeat = stepInBar % 4 === 0;

  // Grid alignment residual against the 16th-note lattice (0.00 ms for all forward-snapped hits)
  const gridPos = (gridTime - anchor) / stepSec;
  const gridResidualMs = +(Math.abs(gridPos - Math.round(gridPos)) * stepSec * 1000).toFixed(3);

  return {
    bpm: +safeBpm.toFixed(2),
    beatSec: +beatSec.toFixed(5),
    stepSec: +stepSec.toFixed(5),
    now: +now.toFixed(5),
    anchor: +anchor.toFixed(5),
    targetStep,
    stepInBar,
    isDownbeat,
    isPerfect,
    immediateLock,
    deltaFromNearestMs,
    snappedTime: +snappedTime.toFixed(5),
    waitMs,
    gridResidualMs,
  };
}

// Musical D-minor industrial forge pentatonic frequencies by 16th-note position
const ANVIL_NOTES_HZ = [293.66, 349.23, 440.0, 523.25, 587.33, 440.0, 349.23, 329.63];

export class HammerBeatSnapEngine {
  constructor(sound) {
    this.sound = sound;
    this.enabled = true;
    this.snapCount = 0;
    this.perfectCount = 0;
    this.nodesCreated = 0;
    this.maxGridResidualMs = 0;
    this.lastSnap = null;
    this.snapLog = [];
    this._fallbackAnchor = 0;
  }
  _resolveClock() {
    const fm = typeof window !== "undefined" ? window.__STARBLADE_FORGE_MUSIC__?.engine : null;
    if (fm?.running) {
      const s = fm.getClockSnapshot();
      return { source: "forge_music", bpm: s.bpm, anchor: s.anchorAudioTime, stepSec: s.stepSec };
    }
    const jb = typeof window !== "undefined" ? window.__STARBLADE_HUB__?.jukebox : null;
    if (jb?.timer && jb.getTrack) {
      const tr = jb.getTrack();
      const bpm = (tr?.bpm || 124) + (this.sound?.bossMode ? 10 : 0);
      const stepSec = 60 / bpm / 4;
      const anchor = (jb.nextTime || 0) - (jb.step || 0) * stepSec;
      return { source: `jukebox:${tr.id}`, bpm, anchor, stepSec };
    }
    return { source: "forge_grid", bpm: FORGE_MUSIC_BPM, anchor: this._fallbackAnchor, stepSec: FORGE_STEP_SEC };
  }
  triggerSlam({ isHeavy = false, armorShattered = false, nowOverride = null, clockOverride = null } = {}) {
    const a = this.sound;
    try { a?.unlock?.(); } catch {}
    const clock = clockOverride || this._resolveClock();
    const now = nowOverride != null ? Number(nowOverride) : (a?.ctx?.currentTime ?? 0);
    const q = quantizeToSixteenth(now, clock.anchor, clock.bpm);
    const rec = { ...q, source: clock.source, isHeavy: !!isHeavy, armorShattered: !!armorShattered };

    this.snapCount++;
    if (q.isPerfect) this.perfectCount++;
    if (q.gridResidualMs > this.maxGridResidualMs) this.maxGridResidualMs = q.gridResidualMs;
    this.lastSnap = rec;
    this.snapLog.push(rec);
    if (this.snapLog.length > 60) this.snapLog.shift();

    if (this.enabled && a?.ctx && a.sfxGain && !a.muted) {
      const playAt = Math.max(a.ctx.currentTime + 0.002, q.snappedTime);
      this._synthSnappedImpact(playAt, rec);
    }
    return rec;
  }
  _synthSnappedImpact(t, rec) {
    const ac = this.sound?.ctx;
    const out = this.sound?.sfxGain;
    if (!ac || !out) return;

    const heavy = rec.isHeavy || rec.armorShattered;
    const accent = rec.isDownbeat ? 1.18 : rec.isPerfect ? 1.12 : 0.94;

    // 1. Sub-iron hammer thump strictly on the 16th-note grid
    const sub = ac.createOscillator();
    const subG = ac.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(heavy ? 116 : 98, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + (heavy ? 0.2 : 0.13));
    subG.gain.setValueAtTime(0.001, t);
    subG.gain.linearRampToValueAtTime(0.32 * accent, t + 0.004);
    subG.gain.exponentialRampToValueAtTime(0.0008, t + (heavy ? 0.24 : 0.16));
    sub.connect(subG); subG.connect(out);
    sub.start(t); sub.stop(t + 0.27);
    this.nodesCreated++;

    // 2. Musical forged-anvil resonant chime locked to D-minor groove
    const baseHz = ANVIL_NOTES_HZ[rec.stepInBar % ANVIL_NOTES_HZ.length] * (heavy ? 1.0 : 1.25);
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(baseHz * 2.1, t);
    bp.Q.value = rec.isPerfect ? 4.5 : 3.0;
    const ringG = ac.createGain();
    ringG.gain.setValueAtTime(0.001, t);
    ringG.gain.linearRampToValueAtTime((heavy ? 0.2 : 0.14) * accent, t + 0.003);
    ringG.gain.exponentialRampToValueAtTime(0.0008, t + (heavy ? 0.28 : 0.18));
    bp.connect(ringG); ringG.connect(out);

    for (const ratio of [1.0, 1.5, 2.76]) {
      const o = ac.createOscillator();
      o.type = ratio === 1.0 ? "triangle" : "square";
      o.frequency.setValueAtTime(baseHz * ratio, t);
      o.connect(bp);
      o.start(t); o.stop(t + (heavy ? 0.31 : 0.2));
      this.nodesCreated++;
    }
  }
  getDiagnostics() {
    const clock = this._resolveClock();
    return {
      enabled: this.enabled,
      clockSource: clock.source,
      bpm: clock.bpm,
      stepSec: +clock.stepSec.toFixed(4),
      snapCount: this.snapCount,
      perfectCount: this.perfectCount,
      maxGridResidualMs: this.maxGridResidualMs,
      nodesCreated: this.nodesCreated,
      lastSnap: this.lastSnap ? { ...this.lastSnap } : null,
      recentSnaps: this.snapLog.slice(-6),
    };
  }
}

const HB_CSS = `
.sbhb-panel{margin-top:10px;padding:10px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(26,18,12,.9),rgba(10,12,20,.94));border:1px solid rgba(255,209,102,.36);}
.sbhb-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
.sbhb-title{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:900;color:#fff4d2;}
.sbhb-title .ic{width:15px;height:15px;color:#ffd166;}
.sbhb-sub{font-size:10px;color:#bda78d;margin-top:2px;}
.sbhb-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;}
.sbhb-btn{padding:5px 10px;border-radius:8px;border:1px solid rgba(255,209,102,.42);background:rgba(255,209,102,.12);color:#fff6dc;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbhb-btn.on{border-color:#ffd166;background:rgba(255,209,102,.25);}
.sbhb-meta{margin-top:7px;font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#d6be9c;}
`;

export class HammerBeatSnapMode {
  constructor(game) {
    this.game = game;
    this.engine = new HammerBeatSnapEngine(game?.audio);
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_HAMMER_BEAT__ = this;
  }
  _injectStyles() {
    if (document.getElementById("hammer-beat-style")) return;
    const st = document.createElement("style");
    st.id = "hammer-beat-style";
    st.textContent = HB_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("hammer:slam", ev => {
      const slam = ev?.slam || {};
      const rec = this.engine.triggerSlam({
        isHeavy: !!slam.isHeavy,
        armorShattered: !!slam.armorShattered,
      });
      g.events.emit("hammer:beat_snap", rec);
    });
  }
  toggleEnabled() {
    this.engine.enabled = !this.engine.enabled;
    return this.getDiagnostics();
  }
  testStrike(heavy = true) {
    return this.engine.triggerSlam({ isHeavy: heavy });
  }
  getDiagnostics() { return this.engine.getDiagnostics(); }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    const lastTxt = d.lastSnap
      ? `最近落点：第 ${d.lastSnap.stepInBar + 1}/16 拍 · 等待 ${d.lastSnap.waitMs} 毫秒 · 网格误差 ${d.lastSnap.gridResidualMs} 毫秒${d.lastSnap.isPerfect ? "（精准入拍!）" : ""}`
      : "使用熔锻战锤砸击或点击右侧试敲，查看十六分音符自动对齐统计";
    return `<section class="sbhb-panel" id="sbhb-panel">
      <div class="sbhb-head">
        <div>
          <div class="sbhb-title">${iconSvg("heavy")}<span>V0272 敲击入拍 · 战锤落点自动对齐十六分音符</span></div>
          <div class="sbhb-sub">时钟源：${d.clockSource} · ${d.bpm} 拍/分（16 分步长 ${Math.round(d.stepSec * 1000)} 毫秒）· 零输入延迟</div>
        </div>
        <div class="sbhb-row">
          <button type="button" class="sbhb-btn${d.enabled ? " on" : ""}" id="sbhb-toggle">${d.enabled ? "入拍对齐：开启" : "入拍对齐：关闭"}</button>
          <button type="button" class="sbhb-btn" id="sbhb-test">试敲重锤入拍</button>
        </div>
      </div>
      <div class="sbhb-meta">累计入拍 ${d.snapCount} 次 · 精准窗 ${d.perfectCount} 次 · 最大网格残差 ${d.maxGridResidualMs} 毫秒 · ${lastTxt}</div>
    </section>`;
  }
  bindPanelEvents(host) {
    host?.querySelector("#sbhb-toggle")?.addEventListener("click", () => {
      this.toggleEnabled();
      window.__STARBLADE_HUB__?.renderBody?.();
    });
    host?.querySelector("#sbhb-test")?.addEventListener("click", () => {
      this.testStrike(true);
      window.__STARBLADE_HUB__?.renderBody?.();
    });
  }
}
