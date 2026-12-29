// V0278 淬火音效：炽钢淬油三段式电影声效——① 高压蒸汽嘶鸣（340ms）→ ② 真空冷缩骤停（115ms 静默张力）→ ③ 晶格爆裂回响（465ms）。
import { iconSvg } from "./icons.js";
import { soundRandom } from "./rng.js";

export const QUENCH_STAGE_NAMES = Object.freeze(["hiss", "stop", "burst"]);

export function buildQuenchStages({ intensity = 1, whiteHot = false } = {}) {
  const k = Math.max(0.5, Math.min(1.5, Number(intensity) || 1));
  const hot = !!whiteHot;
  const hissDur = +(0.34 * (hot ? 1.15 : 1.0)).toFixed(3);
  const stopDur = +(0.115 * (hot ? 1.1 : 1.0)).toFixed(3); // Crisp silent vacuum gap before the burst!
  const burstDur = +(0.465 * (hot ? 1.15 : 1.0)).toFixed(3);

  const hissStart = 0;
  const stopStart = hissDur;
  const burstStart = +(hissDur + stopDur).toFixed(3);
  const totalDur = +(burstStart + burstDur).toFixed(3);

  return {
    intensity: +k.toFixed(2),
    whiteHot: hot,
    totalDur,
    stages: [
      {
        id: "hiss",
        label: "嘶鸣",
        en: "STEAM HISS",
        startSec: hissStart,
        endSec: stopStart,
        durSec: hissDur,
        freqStartHz: hot ? 6200 : 5200,
        freqEndHz: 1850,
        gainPeak: +(0.26 * k).toFixed(3),
      },
      {
        id: "stop",
        label: "骤停",
        en: "VACUUM STOP",
        startSec: stopStart,
        endSec: burstStart,
        durSec: stopDur,
        silenceFloor: 0.0001,
        bgmDuckDb: -18,
      },
      {
        id: "burst",
        label: "爆裂",
        en: "TEMPER BURST",
        startSec: burstStart,
        endSec: totalDur,
        durSec: burstDur,
        subStartHz: hot ? 165 : 138,
        subEndHz: 34,
        ringHarmonics: hot ? [2093, 3136, 4698] : [1760, 2640, 3960],
        gainPeak: +(0.34 * k).toFixed(3),
      },
    ],
  };
}

export class QuenchSfxEngine {
  constructor(sound) {
    this.sound = sound;
    this.playCount = 0;
    this.stageTriggers = { hiss: 0, stop: 0, burst: 0 };
    this.nodesCreated = 0;
    this.lastPlan = null;
    this.log = [];
  }
  _ensureAudio() {
    const a = this.sound;
    if (!a) return null;
    try { a.unlock?.(); } catch {}
    return a?.ctx && a?.sfxGain ? a : null;
  }
  play({ intensity = 1, whiteHot = false, reason = "quench" } = {}) {
    const plan = buildQuenchStages({ intensity, whiteHot });
    this.playCount++;
    this.lastPlan = { ...plan, reason, at: this.sound?.ctx?.currentTime ?? 0 };
    this.log.push(this.lastPlan);
    if (this.log.length > 30) this.log.shift();

    const a = this._ensureAudio();
    if (!a || a.muted) {
      // Still record logical 3-stage plan trigger
      this.stageTriggers.hiss++;
      this.stageTriggers.stop++;
      this.stageTriggers.burst++;
      return this.lastPlan;
    }

    const ac = a.ctx;
    const out = a.sfxGain;
    const t0 = ac.currentTime + 0.005;
    const [sHiss, sStop, sBurst] = plan.stages;

    // ===== Stage 1: 嘶鸣 (Steam flash hiss sweeping down + sizzling crackle) =====
    {
      const len = Math.max(128, Math.floor(ac.sampleRate * sHiss.durSec));
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const p = i / len;
        // Sizzling modulation + sharp cutoff right at sStop.startSec!
        const sizzle = 0.72 + 0.28 * Math.sin(p * 85);
        ch[i] = (soundRandom() * 2 - 1) * sizzle;
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      const bp = ac.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(sHiss.freqStartHz, t0);
      bp.frequency.exponentialRampToValueAtTime(sHiss.freqEndHz, t0 + sHiss.durSec);
      bp.Q.value = 2.2;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(sHiss.gainPeak, t0 + 0.018);
      g.gain.setValueAtTime(sHiss.gainPeak * 0.9, t0 + sHiss.durSec - 0.012);
      // Instant choke into Stage 2 Vacuum Stop!
      g.gain.linearRampToValueAtTime(sStop.silenceFloor, t0 + sStop.startSec);
      src.connect(bp); bp.connect(g); g.connect(out);
      src.start(t0); src.stop(t0 + sStop.startSec + 0.005);
      this.nodesCreated++;
      this.stageTriggers.hiss++;
    }

    // ===== Stage 2: 骤停 (Dead vacuum silence gap + brief BGM micro-duck for dramatic punch!) =====
    {
      if (a.bgmGain && a.bgmGain.gain) {
        const curVol = Math.max(0.01, a.bgmGain.gain.value || 0.28);
        a.bgmGain.gain.setValueAtTime(curVol, t0 + sStop.startSec);
        a.bgmGain.gain.linearRampToValueAtTime(curVol * 0.14, t0 + sStop.startSec + 0.012);
        a.bgmGain.gain.setValueAtTime(curVol * 0.14, t0 + sStop.endSec - 0.01);
        a.bgmGain.gain.linearRampToValueAtTime(curVol, t0 + sBurst.startSec + 0.06);
      }
      this.stageTriggers.stop++;
    }

    // ===== Stage 3: 爆裂 (Sub-impact shockwave + steam blast + tempered crystal steel ring!) =====
    {
      const tb = t0 + sBurst.startSec;
      // 3a. Sub-bass fracture shockwave
      const sub = ac.createOscillator();
      const subG = ac.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(sBurst.subStartHz, tb);
      sub.frequency.exponentialRampToValueAtTime(sBurst.subEndHz, tb + 0.22);
      subG.gain.setValueAtTime(0.001, tb);
      subG.gain.linearRampToValueAtTime(sBurst.gainPeak, tb + 0.006);
      subG.gain.exponentialRampToValueAtTime(0.0008, tb + 0.28);
      sub.connect(subG); subG.connect(out);
      sub.start(tb); sub.stop(tb + 0.31);
      this.nodesCreated++;

      // 3b. Explosive steam crack noise
      const nDur = 0.22;
      const nLen = Math.max(128, Math.floor(ac.sampleRate * nDur));
      const nBuf = ac.createBuffer(1, nLen, ac.sampleRate);
      const nCh = nBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) nCh[i] = (soundRandom() * 2 - 1) * Math.pow(1 - i / nLen, 1.9);
      const nSrc = ac.createBufferSource();
      nSrc.buffer = nBuf;
      const hp = ac.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(1200, tb);
      const nG = ac.createGain();
      nG.gain.setValueAtTime(sBurst.gainPeak * 0.85, tb);
      nG.gain.exponentialRampToValueAtTime(0.0008, tb + nDur);
      nSrc.connect(hp); hp.connect(nG); nG.connect(out);
      nSrc.start(tb);
      this.nodesCreated++;

      // 3c. Tempered blade crystalline overtone shimmer
      for (let i = 0; i < sBurst.ringHarmonics.length; i++) {
        const hz = sBurst.ringHarmonics[i];
        const o = ac.createOscillator();
        const og = ac.createGain();
        o.type = i === 0 ? "triangle" : "sine";
        o.frequency.setValueAtTime(hz, tb);
        o.frequency.exponentialRampToValueAtTime(hz * 1.015, tb + sBurst.durSec);
        og.gain.setValueAtTime(0.001, tb);
        og.gain.linearRampToValueAtTime((i === 0 ? 0.14 : 0.08) * plan.intensity, tb + 0.008);
        og.gain.exponentialRampToValueAtTime(0.0006, tb + sBurst.durSec);
        o.connect(og); og.connect(out);
        o.start(tb); o.stop(tb + sBurst.durSec + 0.04);
        this.nodesCreated++;
      }
      this.stageTriggers.burst++;
    }

    return this.lastPlan;
  }
  getDiagnostics() {
    return {
      ctxState: this.sound?.ctx?.state || "none",
      playCount: this.playCount,
      stageTriggers: { ...this.stageTriggers },
      nodesCreated: this.nodesCreated,
      lastPlan: this.lastPlan,
    };
  }
}

const QS_CSS = `
.sbqs-panel{margin-top:10px;padding:10px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(22,20,30,.92),rgba(10,12,20,.96));border:1px solid rgba(56,242,255,.38);}
.sbqs-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
.sbqs-title{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:900;color:#e8f9ff;}
.sbqs-title .ic{width:15px;height:15px;color:#38f2ff;}
.sbqs-sub{font-size:10px;color:#9eb8d2;margin-top:2px;}
.sbqs-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;}
.sbqs-btn{padding:5px 10px;border-radius:8px;border:1px solid rgba(56,242,255,.45);background:rgba(56,242,255,.14);color:#e6fbff;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbqs-btn.hot{border-color:rgba(255,159,28,.55);background:rgba(255,159,28,.16);color:#fff2cc;}
.sbqs-bar{display:flex;gap:4px;margin-top:7px;}
.sbqs-seg{flex:1;padding:4px 7px;border-radius:6px;font:800 9.5px/1.3 ui-monospace,Menlo,monospace;text-align:center;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#cde4f8;}
.sbqs-meta{margin-top:6px;font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#a8c3dc;}
`;

export class QuenchSfxMode {
  constructor(game) {
    this.game = game;
    this.engine = new QuenchSfxEngine(game?.audio);
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_QUENCH_SFX__ = this;
  }
  _injectStyles() {
    if (document.getElementById("quench-sfx-style")) return;
    const st = document.createElement("style");
    st.id = "quench-sfx-style";
    st.textContent = QS_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("quench:trigger", ev => {
      const plan = this.engine.play({ intensity: ev?.intensity ?? 1, whiteHot: !!ev?.whiteHot, reason: ev?.reason || "event" });
      g.events.emit("quench:played", plan);
    });
    // Also trigger crisp quench burst when Warhammer shatters armor or completes a Forge Craft!
    g.events.on("hammer:slam", ev => {
      if (ev?.slam?.armorShattered) {
        const plan = this.engine.play({ intensity: 1.05, whiteHot: true, reason: "armor_shatter" });
        g.events.emit("quench:played", plan);
      }
    });
  }
  trigger({ intensity = 1, whiteHot = false, reason = "audition" } = {}) {
    const plan = this.engine.play({ intensity, whiteHot, reason });
    this.game?.events?.emit?.("quench:played", plan);
    return plan;
  }
  getDiagnostics() { return this.engine.getDiagnostics(); }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    const p = d.lastPlan || buildQuenchStages({ intensity: 1 });
    return `<section class="sbqs-panel" id="sbqs-panel">
      <div class="sbqs-head">
        <div>
          <div class="sbqs-title">${iconSvg("frost")}<span>V0278 淬火音效 · 嘶鸣 → 骤停 → 爆裂三段</span></div>
          <div class="sbqs-sub">锻造淬火与重锤破甲触发三段声效：高压蒸汽嘶鸣、真空静默断层与晶格脆裂爆音</div>
        </div>
        <div class="sbqs-row">
          <button type="button" class="sbqs-btn" id="sbqs-std">试听标准淬火</button>
          <button type="button" class="sbqs-btn hot" id="sbqs-hot">试听白热剧淬</button>
        </div>
      </div>
      <div class="sbqs-bar">
        <span class="sbqs-seg" style="border-color:rgba(56,242,255,.45)">① 嘶鸣 ${Math.round(p.stages[0].durSec * 1000)} 毫秒</span>
        <span class="sbqs-seg" style="border-color:rgba(148,163,184,.45)">② 骤停 ${Math.round(p.stages[1].durSec * 1000)} 毫秒（静默）</span>
        <span class="sbqs-seg" style="border-color:rgba(255,159,28,.55)">③ 爆裂 ${Math.round(p.stages[2].durSec * 1000)} 毫秒</span>
      </div>
      <div class="sbqs-meta">累计淬火 ${d.playCount} 次（嘶鸣 ${d.stageTriggers.hiss} / 骤停 ${d.stageTriggers.stop} / 爆裂 ${d.stageTriggers.burst}） · 合成节点 ${d.nodesCreated}</div>
    </section>`;
  }
  bindPanelEvents(host) {
    host?.querySelector("#sbqs-std")?.addEventListener("click", () => { this.trigger({ intensity: 1, whiteHot: false }); window.__STARBLADE_HUB__?.renderBody?.(); });
    host?.querySelector("#sbqs-hot")?.addEventListener("click", () => { this.trigger({ intensity: 1.2, whiteHot: true }); window.__STARBLADE_HUB__?.renderBody?.(); });
  }
}
