// V0275 护甲材质声：三层护甲独立频段与共振合成——外甲沉闷(220Hz 低通厚钢)、内甲清脆(1420Hz 中高频脆裂)、核心锐尖(3680Hz 晶体高频尖鸣)，闭眼也能分辨击中层级。
import { iconSvg } from "./icons.js";
import { soundRandom } from "./rng.js";

export const ARMOR_LAYERS = Object.freeze({
  outer: Object.freeze({
    id: "outer",
    name: "外甲 · 沉闷",
    en: "OUTER PLATE · DULL THUD",
    color: "#94a3b8",
    centroidHz: 220,
    filterType: "lowpass",
    filterHz: 340,
    filterQ: 1.1,
    harmonics: Object.freeze([112, 196, 286]),
    decaySec: 0.13,
    desc: "厚重锻钢外壳：低通闷响与短促金属阻尼，能量集中在 110~340Hz。",
  }),
  inner: Object.freeze({
    id: "inner",
    name: "内甲 · 清脆",
    en: "INNER CHASSIS · CRISP CRACK",
    color: "#ff9f1c",
    centroidHz: 1420,
    filterType: "bandpass",
    filterHz: 1420,
    filterQ: 3.6,
    harmonics: Object.freeze([980, 1480, 2140]),
    decaySec: 0.16,
    desc: "陶瓷复合内衬：中高频脆响与清晰折断瞬态，能量集中在 980~2140Hz。",
  }),
  core: Object.freeze({
    id: "core",
    name: "核心 · 锐尖",
    en: "EXPOSED CORE · SHARP CRYSTAL",
    color: "#38f2ff",
    centroidHz: 3680,
    filterType: "highpass",
    filterHz: 2600,
    filterQ: 5.8,
    harmonics: Object.freeze([2960, 4440, 5920]),
    decaySec: 0.24,
    desc: "暴露能量核心：高 Q 值晶体谐振尖鸣与明亮余韵，能量集中在 2960~5920Hz。",
  }),
});

export function classifyArmorLayer(enemy, { isCrit = false, overrideLayer = null } = {}) {
  if (overrideLayer && ARMOR_LAYERS[overrideLayer]) return ARMOR_LAYERS[overrideLayer];
  if (!enemy) return ARMOR_LAYERS.inner;

  const hp = Math.max(0, Number(enemy.hp) || 0);
  const maxHp = Math.max(1, Number(enemy.maxHp) || hp || 1);
  const ratio = hp / maxHp;
  const hasGuard = (Number(enemy.guard) || 0) > 0 || (Number(enemy.shield) || 0) > 0;
  const staggered = !!enemy.staggered || !!enemy.broken || !!enemy.finisherReady;
  const shattered = (Number(enemy.armorShatterTimer) || 0) > 0;

  // Exposed energy core: low HP <= 33%, staggered/broken, or crit on already armor-shattered target <= 50%
  if (staggered || ratio <= 0.33 || (shattered && isCrit && ratio <= 0.5)) {
    return ARMOR_LAYERS.core;
  }
  // Outer heavy plate: active guard/shield, OR intact upper hull (> 66% HP and not shattered)
  if ((hasGuard || ratio > 0.66) && !shattered) {
    return ARMOR_LAYERS.outer;
  }
  // Inner crisp chassis: middle layer (33%..66% HP or outer armor shattered)
  return ARMOR_LAYERS.inner;
}

export class ArmorMaterialAudioEngine {
  constructor(sound) {
    this.sound = sound;
    this.counts = { outer: 0, inner: 0, core: 0 };
    this.nodesCreated = 0;
    this.lastHit = null;
    this.log = [];
  }
  _ensureAudio() {
    const a = this.sound;
    if (!a) return null;
    try { a.unlock?.(); } catch {}
    return a?.ctx && a?.sfxGain ? a : null;
  }
  playLayer(layerIdOrEnemy, { isCrit = false, pan = 0 } = {}) {
    const spec = typeof layerIdOrEnemy === "string"
      ? (ARMOR_LAYERS[layerIdOrEnemy] || ARMOR_LAYERS.inner)
      : classifyArmorLayer(layerIdOrEnemy, { isCrit });
    this.counts[spec.id]++;
    const rec = {
      layer: spec.id,
      name: spec.name,
      centroidHz: spec.centroidHz,
      filterType: spec.filterType,
      filterHz: spec.filterHz,
      isCrit: !!isCrit,
      pan: +Math.max(-0.85, Math.min(0.85, Number(pan) || 0)).toFixed(3),
      at: this.sound?.ctx?.currentTime ?? 0,
    };
    this.lastHit = rec;
    this.log.push(rec);
    if (this.log.length > 60) this.log.shift();

    const a = this._ensureAudio();
    if (!a || a.muted) return rec;
    this._synthLayer(a, spec, rec.pan, isCrit);
    return rec;
  }
  _synthLayer(a, spec, pan, isCrit) {
    const ac = a.ctx;
    const t = ac.currentTime;
    const dur = spec.decaySec * (isCrit ? 1.15 : 1.0);
    const boost = isCrit ? 1.18 : 1.0;

    const filter = ac.createBiquadFilter();
    filter.type = spec.filterType;
    filter.frequency.setValueAtTime(spec.filterHz, t);
    filter.Q.value = spec.filterQ;

    const env = ac.createGain();
    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(0.22 * boost, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    const panner = ac.createStereoPanner ? ac.createStereoPanner() : null;
    filter.connect(env);
    if (panner) {
      panner.pan.setValueAtTime(pan, t);
      env.connect(panner);
      panner.connect(a.sfxGain);
    } else {
      env.connect(a.sfxGain);
    }

    // Layer-specific harmonic body
    spec.harmonics.forEach((hz, idx) => {
      const o = ac.createOscillator();
      o.type = spec.id === "outer" ? (idx === 0 ? "sine" : "triangle")
        : spec.id === "inner" ? (idx === 0 ? "triangle" : "square")
        : "sine";
      o.frequency.setValueAtTime(hz, t);
      if (spec.id === "outer") o.frequency.exponentialRampToValueAtTime(hz * 0.62, t + dur);
      else if (spec.id === "inner") o.frequency.exponentialRampToValueAtTime(hz * 0.88, t + dur * 0.85);
      else o.frequency.exponentialRampToValueAtTime(hz * 1.06, t + dur); // Core rises slightly for piercing sheen!
      const og = ac.createGain();
      og.gain.value = idx === 0 ? 0.65 : idx === 1 ? 0.35 : 0.22;
      o.connect(og); og.connect(filter);
      o.start(t); o.stop(t + dur + 0.03);
      this.nodesCreated++;
    });

    // Transient impact noise burst shaped by layer filter
    const nDur = spec.id === "outer" ? 0.045 : spec.id === "inner" ? 0.065 : 0.09;
    const len = Math.max(64, Math.floor(ac.sampleRate * nDur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (soundRandom() * 2 - 1) * Math.pow(1 - i / len, spec.id === "outer" ? 2.4 : 1.5);
    const nSrc = ac.createBufferSource();
    nSrc.buffer = buf;
    const nG = ac.createGain();
    nG.gain.value = spec.id === "inner" ? 0.42 : 0.26;
    nSrc.connect(nG); nG.connect(filter);
    nSrc.start(t);
    this.nodesCreated++;
  }
  getDiagnostics() {
    return {
      ctxState: this.sound?.ctx?.state || "none",
      counts: { ...this.counts },
      totalHits: this.counts.outer + this.counts.inner + this.counts.core,
      nodesCreated: this.nodesCreated,
      lastHit: this.lastHit ? { ...this.lastHit } : null,
      layers: {
        outer: ARMOR_LAYERS.outer.centroidHz,
        inner: ARMOR_LAYERS.inner.centroidHz,
        core: ARMOR_LAYERS.core.centroidHz,
      },
    };
  }
}

const AM_CSS = `
.sbam-panel{margin-top:10px;padding:10px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(18,22,34,.92),rgba(10,12,20,.96));border:1px solid rgba(56,242,255,.34);}
.sbam-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
.sbam-title{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:900;color:#e6f6ff;}
.sbam-title .ic{width:15px;height:15px;color:#38f2ff;}
.sbam-sub{font-size:10px;color:#9eb5cf;margin-top:2px;}
.sbam-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;}
.sbam-btn{padding:5px 10px;border-radius:8px;border:1px solid color-mix(in srgb,var(--lc,#38f2ff) 52%,transparent);background:color-mix(in srgb,var(--lc,#38f2ff) 14%,rgba(12,16,28,.9));color:#f2f8ff;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbam-btn:hover{border-color:var(--lc,#38f2ff);background:color-mix(in srgb,var(--lc,#38f2ff) 26%,rgba(12,16,28,.9));}
.sbam-meta{margin-top:7px;font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#b2c7de;}
`;

export class ArmorMaterialAudioMode {
  constructor(game) {
    this.game = game;
    this.engine = new ArmorMaterialAudioEngine(game?.audio);
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_ARMOR_AUDIO__ = this;
  }
  _injectStyles() {
    if (document.getElementById("armor-audio-style")) return;
    const st = document.createElement("style");
    st.id = "armor-audio-style";
    st.textContent = AM_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("hit", ev => {
      const e = ev?.enemy;
      if (!e) return;
      const p = g.player;
      const pan = p ? ((e.x - p.x) / 360) : 0;
      const rec = this.engine.playLayer(e, { isCrit: !!ev?.isCrit, pan });
      g.events.emit("audio:armor_layer_hit", { ...rec, enemyType: e.type || "unknown" });
    });
  }
  audition(layerId) {
    return this.engine.playLayer(layerId, { isCrit: layerId === "core", pan: 0 });
  }
  getDiagnostics() { return this.engine.getDiagnostics(); }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    return `<section class="sbam-panel" id="sbam-panel">
      <div class="sbam-head">
        <div>
          <div class="sbam-title">${iconSvg("parry")}<span>V0275 护甲材质声 · 外甲闷 / 内甲脆 / 核心尖</span></div>
          <div class="sbam-sub">三层频谱跨度超 4 个八度（220Hz / 1420Hz / 3680Hz），闭眼即可听辨当前击穿深度</div>
        </div>
        <div class="sbam-row">
          <button type="button" class="sbam-btn" style="--lc:#94a3b8" data-sbam="outer">试听外甲·闷 (${d.counts.outer})</button>
          <button type="button" class="sbam-btn" style="--lc:#ff9f1c" data-sbam="inner">试听内甲·脆 (${d.counts.inner})</button>
          <button type="button" class="sbam-btn" style="--lc:#38f2ff" data-sbam="core">试听核心·尖 (${d.counts.core})</button>
        </div>
      </div>
      <div class="sbam-meta">累计材质反馈 ${d.totalHits} 次 · 最近：${d.lastHit ? `${d.lastHit.name}（中心 ${d.lastHit.centroidHz}Hz · ${d.lastHit.filterType}）` : "尚未命中"} · 合成节点 ${d.nodesCreated}</div>
    </section>`;
  }
  bindPanelEvents(host) {
    host?.querySelectorAll("[data-sbam]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.audition(btn.dataset.sbam);
        window.__STARBLADE_HUB__?.renderBody?.();
      });
    });
  }
}
