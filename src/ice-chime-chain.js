// V0178 碎冰连音：连续碎冰沿音阶上行，连到八次奏出一个完整乐句。
// D 小调八音上行（D4 E4 F4 G4 A4 Bb4 C5 D5）；1.6 秒内连续触发逐级上行，第 8 次奏出完整乐句与终止和弦。
import { iconSvg } from "./icons.js";

export const ICE_CHIME_WINDOW = 1.6;
export const ICE_CHIME_SCALE = Object.freeze([62, 64, 65, 67, 69, 70, 72, 74]); // D4 E4 F4 G4 A4 Bb4 C5 D5
export const ICE_CHIME_NOTE_NAMES = Object.freeze(["D4", "E4", "F4", "G4", "A4", "Bb4", "C5", "D5"]);
export const ICE_CHIME_PHRASE_LENGTH = 8;
export const ICE_CHIME_PHRASE_NAME = "冰海碎冰乐句 · D 小调八音上行";
export const ICE_CHIME_CADENCE = Object.freeze([50, 57, 62, 65, 69]); // D3 A3 D4 F4 A4 → Dm 终止和弦
const midiToHz = m => 440 * (2 ** ((m - 69) / 12));

export function iceChimeFreq(midi) { return +midiToHz(midi).toFixed(2); }
export function iceChimeStepInfo(stepIndex) {
  const i = Math.max(0, Math.min(ICE_CHIME_SCALE.length - 1, Math.floor(Number(stepIndex) || 0)));
  const midi = ICE_CHIME_SCALE[i];
  return {
    step: i, degree: i + 1, midi, freq: iceChimeFreq(midi), name: ICE_CHIME_NOTE_NAMES[i],
    ascending: true, intervalSemitones: i === 0 ? 0 : midi - ICE_CHIME_SCALE[i - 1],
  };
}
export function buildIceChimePhrase(phraseNumber = 1, { scale = ICE_CHIME_SCALE } = {}) {
  const notes = scale.map((midi, i) => ({
    index: i, degree: i + 1, midi, freq: iceChimeFreq(midi), name: ICE_CHIME_NOTE_NAMES[i] || `#${i + 1}`,
    at: +(i * 0.16).toFixed(2), dur: i === scale.length - 1 ? 0.62 : 0.22,
    interval: i === 0 ? 0 : midi - scale[i - 1],
  }));
  const cadence = ICE_CHIME_CADENCE.map((midi, i) => ({ index: i, midi, freq: iceChimeFreq(midi), at: +((scale.length - 1) * 0.16 + 0.04 + i * 0.03).toFixed(2), dur: 0.9 }));
  return {
    id: `ice-chime-phrase-${phraseNumber}`, phraseNumber, name: ICE_CHIME_PHRASE_NAME,
    label: ICE_CHIME_PHRASE_NAME, phraseNumberLabel: `第 ${phraseNumber} 句`,
    notes, cadence, cadenceName: "Dm 终止和弦",
    noteCount: notes.length, ascending: notes.every((n, i) => i === 0 || n.midi > notes[i - 1].midi),
    totalBeats: 8, duration: 0.16 * 7 + 0.62,
  };
}
export function createIceChimeChainState(windowSec = ICE_CHIME_WINDOW) {
  return { count: 0, lastTime: null, windowSec, phrasesCompleted: 0, totalHits: 0, lastPhrase: null, history: [] };
}
export function expireIceChimeChain(state, time) {
  if (!state || state.count <= 0) return { expired: false };
  if (state.lastTime == null) return { expired: false };
  if (Number(time) - state.lastTime > state.windowSec) {
    const dropped = state.count;
    state.count = 0; state.lastTime = null;
    state.history.push({ kind: "timeout", dropped, at: Number(time) || 0 });
    if (state.history.length > 60) state.history.shift();
    return { expired: true, dropped };
  }
  return { expired: false };
}
export function triggerIceChime(state, { time = 0, source = "manual" } = {}) {
  if (!state || typeof state !== "object") return { ok: false, reason: "no_state" };
  const t = Number.isFinite(Number(time)) ? Number(time) : 0;
  const expired = expireIceChimeChain(state, t);
  const step = state.count; // 0..7
  const info = iceChimeStepInfo(step);
  state.count = step + 1;
  state.lastTime = t;
  state.totalHits = (state.totalHits || 0) + 1;
  const phraseComplete = state.count >= ICE_CHIME_PHRASE_LENGTH;
  const result = {
    ok: true, step: info.step, degree: info.degree, midi: info.midi, freq: info.freq, name: info.name,
    count: state.count, phraseComplete, cadence: phraseComplete ? [...ICE_CHIME_CADENCE].map(iceChimeFreq) : [],
    brokePrevious: !!expired.expired, dropped: expired.dropped || 0, source, time: t,
    text: phraseComplete ? `碎冰连音 ${state.count}/8 · 完整乐句完成：${ICE_CHIME_PHRASE_NAME}！` : `碎冰连音 ${state.count}/8 · ${info.name} 沿音阶上行`,
  };
  if (phraseComplete) {
    state.phrasesCompleted = (state.phrasesCompleted || 0) + 1;
    result.phrase = buildIceChimePhrase(state.phrasesCompleted);
    state.lastPhrase = result.phrase;
    state.count = 0; state.lastTime = null;
    state.history.push({ kind: "phrase", phraseNumber: state.phrasesCompleted, step: 7, midi: info.midi, at: t, source });
  } else {
    state.history.push({ kind: "note", count: state.count, step: info.step, midi: info.midi, at: t, source });
  }
  if (state.history.length > 60) state.history.shift();
  return result;
}
export function resetIceChimeChain(state) {
  if (!state) return;
  state.count = 0; state.lastTime = null; state.lastPhrase = null;
}

export class IceChimeEngine {
  constructor(sound) {
    this.sound = sound;
    this.chain = createIceChimeChainState(ICE_CHIME_WINDOW);
    this.eventLog = [];
    this.phraseLog = [];
    this.nodesCreated = 0;
    this.pannerCount = 0;
    this.nextId = 1;
    this._noise = null;
  }
  _ensureAudio() {
    const a = this.sound;
    if (!a) return null;
    try { a.unlock?.(); } catch {}
    return a?.ctx && a.sfxGain ? a : null;
  }
  triggerAt(time, opts = {}) {
    const res = triggerIceChime(this.chain, { time, source: opts.source || "manual" });
    if (res.ok) this._scheduleResult(res, opts);
    return res;
  }
  trigger(opts = {}) {
    const a = this._ensureAudio();
    const t = opts.time != null ? Number(opts.time) : (a?.ctx?.currentTime ?? (performance.now() / 1000));
    return this.triggerAt(t, opts);
  }
  reset() { resetIceChimeChain(this.chain); }
  _noiseBuf(ac) {
    if (this._noise && this._noise.sampleRate === ac.sampleRate) return this._noise;
    const sr = ac.sampleRate || 44100, len = Math.round(sr * 0.3);
    const b = ac.createBuffer(1, len, sr); const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.6);
    this._noise = b; return b;
  }
  _log(entry) {
    this.eventLog.push({ id: this.nextId++, at: this.sound?.ctx?.currentTime ?? 0, ...entry });
    if (this.eventLog.length > 120) this.eventLog.shift();
  }
  _playBell(ac, out, freq, t, gain = 0.2, dur = 0.38, pan = 0) {
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), o3 = ac.createOscillator();
    o1.type = "sine"; o1.frequency.setValueAtTime(freq, t);
    o2.type = "triangle"; o2.frequency.setValueAtTime(freq * 2.01, t);
    o3.type = "sine"; o3.frequency.setValueAtTime(freq * 3.03, t);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    const g2 = ac.createGain(); g2.gain.value = 0.26;
    const g3 = ac.createGain(); g3.gain.value = 0.12;
    const panner = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (panner) { panner.pan.setValueAtTime(pan, t); this.pannerCount++; }
    o1.connect(g); o2.connect(g2); g2.connect(g); o3.connect(g3); g3.connect(g);
    if (panner) { g.connect(panner); panner.connect(out); } else g.connect(out);
    o1.start(t); o2.start(t); o3.start(t);
    const stop = t + dur + 0.05;
    o1.stop(stop); o2.stop(stop); o3.stop(stop);
    this.nodesCreated += 3;
    return { o1, o2, o3 };
  }
  _playIceCrack(ac, out, t, gain = 0.16, pan = 0) {
    const src = ac.createBufferSource(); src.buffer = this._noiseBuf(ac);
    const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2800;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0004, t + 0.12);
    const panner = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (panner) { panner.pan.setValueAtTime(pan, t); this.pannerCount++; }
    src.connect(hp); hp.connect(g);
    if (panner) { g.connect(panner); panner.connect(out); } else g.connect(out);
    src.start(t, 0, 0.16);
    this.nodesCreated += 1;
  }
  _scheduleResult(res, opts = {}) {
    const a = this._ensureAudio();
    if (!a) { this._log({ kind: res.phraseComplete ? "phrase" : "note", step: res.step, degree: res.degree, midi: res.midi, freq: res.freq, count: res.count, phraseComplete: res.phraseComplete, source: res.source, scheduled: false }); return; }
    const ac = a.ctx, out = a.sfxGain;
    const t0 = ac.currentTime + 0.02;
    const pan = -0.32 + res.step * 0.09;
    if (!res.phraseComplete) {
      this._playBell(ac, out, res.freq, t0, 0.16, 0.32, pan);
      this._playIceCrack(ac, out, t0, 0.12, pan);
      const entry = { kind: "note", step: res.step, degree: res.degree, midi: res.midi, freq: res.freq, name: res.name, count: res.count, phraseComplete: false, broken: res.brokePrevious, source: res.source, pan: +pan.toFixed(2) };
      this._log(entry);
      return;
    }
    // 第八次：奏出完整八音乐句（快速重奏上行 + 高音终止 + Dm 和弦）
    const phrase = res.phrase;
    for (let i = 0; i < phrase.notes.length; i++) {
      const n = phrase.notes[i];
      const at = t0 + i * 0.16;
      this._playBell(ac, out, n.freq, at, i === 7 ? 0.22 : 0.12, i === 7 ? 0.72 : 0.22, -0.32 + i * 0.09);
      if (i === 0 || i === 4 || i === 7) this._playIceCrack(ac, out, at, 0.14, -0.32 + i * 0.09);
    }
    for (const c of phrase.cadence) {
      this._playBell(ac, out, c.freq, t0 + c.at, 0.1, c.dur, 0);
    }
    const entry = { kind: "phrase", step: 7, degree: 8, midi: res.midi, freq: res.freq, name: res.name, count: 8, phraseComplete: true, phraseNumber: phrase.phraseNumber, phraseName: phrase.name, phraseNotes: phrase.notes.map(n => ({ midi: n.midi, freq: n.freq, degree: n.degree })), cadence: phrase.cadence.map(c => ({ midi: c.midi, freq: c.freq })), cadenceName: phrase.cadenceName, source: res.source, totalNodesScheduled: phrase.notes.length + phrase.cadence.length };
    this._log(entry);
    this.phraseLog.push(entry);
    if (this.phraseLog.length > 20) this.phraseLog.shift();
  }
  getDiagnostics() {
    const d = this.chain;
    const noteEvents = this.eventLog.filter(e => e.kind === "note");
    const phraseEvents = this.eventLog.filter(e => e.kind === "phrase");
    return {
      count: d.count, windowSec: d.windowSec, phrasesCompleted: d.phrasesCompleted, totalHits: d.totalHits,
      lastPhrase: d.lastPhrase ? { id: d.lastPhrase.id, name: d.lastPhrase.name, notes: d.lastPhrase.notes.length, cadenceName: d.lastPhrase.cadenceName, ascending: d.lastPhrase.ascending } : null,
      noteEvents: noteEvents.length, phraseEvents: phraseEvents.length, nodesCreated: this.nodesCreated, pannerCount: this.pannerCount,
      lastEvent: this.eventLog.at(-1) || null,
      recent: this.eventLog.slice(-4).map(e => ({ kind: e.kind, count: e.count, step: e.step, midi: e.midi, freq: e.freq, name: e.name, phraseComplete: e.phraseComplete, source: e.source, scheduled: e.scheduled })),
      scale: [...ICE_CHIME_SCALE], names: [...ICE_CHIME_NOTE_NAMES],
    };
  }
}

const CHIME_CSS = `
.sbch-panel{margin-top:12px;padding:11px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(8,26,42,.88),rgba(11,12,24,.93));border:1px solid rgba(165,243,255,.32);}
.sbch-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;}
.sbch-title{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:900;color:#eafcff;}
.sbch-title .ic{width:16px;height:16px;}
.sbch-sub{font-size:10px;color:#8aa0c0;}
.sbch-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.sbch-btn{padding:5px 10px;border-radius:8px;border:1px solid rgba(165,243,255,.36);background:rgba(125,211,252,.09);color:#e3f9ff;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbch-btn:hover{border-color:#a5f3ff;background:rgba(125,211,252,.2);}
.sbch-btn.gold{border-color:rgba(245,196,81,.5);background:rgba(245,196,81,.13);color:#fff3c4;}
.sbch-btn.ghost{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.15);color:#b9cbe4;}
.sbch-stage{margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(4,10,20,.78);border:1px solid rgba(165,243,255,.16);display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.sbch-scale{display:flex;gap:4px;align-items:flex-end;}
.sbch-step{width:25px;display:flex;flex-direction:column;align-items:center;gap:2px;font:800 8px/1 ui-monospace,Menlo,monospace;color:#7f9ab5;transition:color .12s ease;}
.sbch-step i{display:block;width:100%;height:8px;border-radius:4px;background:rgba(255,255,255,.09);transition:height .12s ease,background .12s ease,box-shadow .12s ease;}
.sbch-step.done{color:#bff4ff;}
.sbch-step.done i{background:linear-gradient(180deg,#e8fbff,#5ac8ff);box-shadow:0 0 8px rgba(125,211,252,.5);}
.sbch-step.now{color:#fff3c4;}
.sbch-step.now i{background:#f5c451;box-shadow:0 0 10px rgba(245,196,81,.65);}
.sbch-step.phrase{color:#fff;font-weight:900;}
.sbch-step.phrase i{background:linear-gradient(180deg,#fff,#f5c451);box-shadow:0 0 12px rgba(245,196,81,.8);}
.sbch-status{font-size:10.5px;line-height:1.45;color:#d3eaf8;flex:1;min-width:220px;}
.sbch-status b{color:#fff3c4;}
.sbch-status.done b{color:#fff;}
.sbch-meta{font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#8fb4d0;}
`;

export class IceChimeMode {
  constructor(game) {
    this.game = game;
    this.engine = new IceChimeEngine(game?.audio);
    this._lastResult = null;
    this._lastStatus = "";
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_ICE_CHIME__ = this;
  }
  _injectStyles() {
    if (document.getElementById("ice-chime-style")) return;
    const st = document.createElement("style");
    st.id = "ice-chime-style";
    st.textContent = CHIME_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    const g = this.game;
    g?.events?.on?.("kill", ({ enemy } = {}) => {
      if (!enemy) return;
      if ((Number(enemy.chillTimer) > 0 || enemy.frozen || enemy.chilled) && !enemy.isBoss) this.triggerChime({ source: "game_frozen_kill" });
      else if (enemy.isBoss && (Number(enemy.chillTimer) > 0 || enemy.frozen)) this.triggerChime({ source: "game_frozen_boss" });
    });
    window.addEventListener("starblade:ice-shatter", e => {
      const src = e.detail?.source || "ice_shatter_event";
      this.triggerChime({ source: src });
    });
  }
  triggerChime({ time = null, source = "ui" } = {}) {
    const res = time == null ? this.engine.trigger({ source }) : this.engine.triggerAt(time, { source });
    this._lastResult = res;
    if (res.ok) {
      if (time == null) {
        this._lastStatus = res.phraseComplete
          ? `完整乐句完成！${res.phrase.name} · 第 ${res.phrase.phraseNumber} 句 · 终止和弦 ${res.phrase.cadenceName} · 八音 D4→E4→F4→G4→A4→Bb4→C5→D5。`
          : `碎冰连音 ${res.count}/8 · 第 ${res.degree} 音 ${res.name}（${res.freq}Hz）沿音阶上行${res.brokePrevious ? " · 超时重新起音" : ""}。`;
      } else if (res.brokePrevious) {
        this._lastStatus = `超过 ${this.engine.chain.windowSec} 秒未续接：连音中断并从 ${res.name} 重新起音。`;
      } else {
        this._lastStatus = res.phraseComplete ? `完整乐句完成！第 ${res.phrase.phraseNumber} 句 ${res.phrase.name}。` : `碎冰连音 ${res.count}/8 · ${res.name}。`;
      }
      this.game.audio?.playPickup?.(res.phraseComplete);
      this.rerenderPanel();
    }
    return res;
  }
  autoChain() {
    this.engine.reset();
    let last = null;
    const a = this.game?.audio?.ctx;
    const t0 = a?.currentTime ?? 0;
    for (let i = 0; i < ICE_CHIME_PHRASE_LENGTH; i++) {
      last = this.engine.triggerAt(t0 + i * 0.05, { source: "auto" });
    }
    this._lastResult = last;
    this._lastStatus = last?.phraseComplete
      ? `完整乐句完成！${last.phrase.name} · 八音上行 + ${last.phrase.cadenceName}（第 ${last.phrase.phraseNumber} 句）。`
      : "自动连击未完成。";
    this.game.audio?.playSynergy?.();
    this.rerenderPanel();
    return last;
  }
  resetChain() {
    this.engine.reset();
    this._lastResult = null;
    this._lastStatus = "连音已重置：从第 1 音 D4 重新起步。";
    this.rerenderPanel();
  }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    const cur = d.count;
    const phraseJustDone = !!this._lastResult?.phraseComplete;
    const steps = ICE_CHIME_SCALE.map((midi, i) => {
      let cls = "";
      if (phraseJustDone) cls = "done phrase";
      else if (i < cur) cls = "done";
      else if (i === cur) cls = "now";
      const h = 8 + i * 2 + (cls.includes("now") || cls.includes("phrase") ? 6 : 0);
      return `<span class="sbch-step ${cls}" data-chime-step="${i}" title="${ICE_CHIME_NOTE_NAMES[i]} · ${iceChimeFreq(midi)}Hz"><i style="height:${h}px"></i>${ICE_CHIME_NOTE_NAMES[i]}</span>`;
    }).join("");
    return `<div class="sbch-panel" id="sbx-chime-panel" data-chime-count="${d.count}" data-chime-window="${d.windowSec}" data-chime-phrases="${d.phrasesCompleted}" data-chime-lastmidi="${this._lastResult?.midi ?? ""}">
      <div class="sbch-head">
        <div class="sbch-title">${iconSvg("rapid")}<span>碎冰连音 · 八音上行乐句</span></div>
        <div class="sbch-sub">连续碎冰沿 D 小调音阶上行 · ${d.windowSec} 秒内连到 8 次奏出完整乐句与终止和弦</div>
      </div>
      <div class="sbch-row">
        <button type="button" class="sbch-btn" data-chime-hit>碎冰一击 +1</button>
        <button type="button" class="sbch-btn gold" data-chime-auto>连击 8 次成句</button>
        <button type="button" class="sbch-btn ghost" data-chime-reset>重置音阶</button>
        <span class="sbch-sub">状态：<b data-chime-count-label style="color:#eafcff">${d.count}/8</b> · 已奏乐句 <b style="color:#fff3c4">${d.phrasesCompleted}</b></span>
      </div>
      <div class="sbch-stage">
        <div class="sbch-scale" title="D 小调上行音阶">${steps}</div>
        <div class="sbch-status ${phraseJustDone ? "done" : ""}" id="chime-status">${this._lastStatus || "尚未碎冰：连续 8 次碎冰将沿 D4→D5 音阶上行并奏出完整乐句。"}</div>
        <div class="sbch-meta">窗口 ${d.windowSec} 秒 · 音阶 D 小调 8 音 · 终止和弦 ${ICE_CHIME_CADENCE.length} 音 Dm</div>
      </div>
    </div>`;
  }
  bindPanelEvents(host) {
    if (!host) return;
    host.querySelector("[data-chime-hit]")?.addEventListener("click", () => {
      this.triggerChime({ source: "panel" });
      this._refreshHost(host);
    });
    host.querySelector("[data-chime-auto]")?.addEventListener("click", () => {
      this.autoChain();
      this._refreshHost(host);
    });
    host.querySelector("[data-chime-reset]")?.addEventListener("click", () => {
      this.resetChain();
      this._refreshHost(host);
    });
  }
  _refreshHost(host) {
    const old = host?.id === "sbx-chime-panel" ? host : (host?.querySelector?.("#sbx-chime-panel") || document.getElementById("sbx-chime-panel"));
    if (!old) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = this.renderPanelHtml();
    const panel = wrap.firstElementChild;
    old.replaceWith(panel);
    this.bindPanelEvents(panel);
  }
  rerenderPanel() {
    const host = document.querySelector(".sbx-overlay:not(.sbx-hidden) #sbx-body") || document.getElementById("sbx-body");
    if (!host || !host.querySelector("#sbx-chime-panel")) return;
    this._refreshHost(host);
  }
  getDiagnostics() { return { ...this.engine.getDiagnostics(), lastResult: this._lastResult ? { step: this._lastResult.step, degree: this._lastResult.degree, midi: this._lastResult.midi, name: this._lastResult.name, count: this._lastResult.count, phraseComplete: this._lastResult.phraseComplete, brokePrevious: this._lastResult.brokePrevious } : null, status: this._lastStatus }; }
}
