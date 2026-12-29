// V0179 据点音乐：建造得越完整，乐器越多。
// 建造度 = 三设施 9 级 + 六名幸存者 + 三件据点装饰；随建造度提升依次加入竖琴、长笛、弦乐、冰晶钟琴、低音提琴、合唱。
import { iconSvg } from "./icons.js";

export const STRONGHOLD_MUSIC_BPM = 96;
export const STRONGHOLD_MUSIC_LAYERS = Object.freeze([
  { id: "harp", name: "竖琴拨弦", en: "HARP", icon: "wave", threshold: 0, color: "#7dd3fc", desc: "据点篝火旁的基础拨弦，空据点也会轻轻响起。" },
  { id: "flute", name: "霜原长笛", en: "FROST FLUTE", icon: "sprint", threshold: 0.15, color: "#a5f3ff", desc: "建造度达到 15% 后加入的悠扬长笛。" },
  { id: "strings", name: "暖炉弦乐", en: "HEARTH STRINGS", icon: "rapid", threshold: 0.32, color: "#f5c451", desc: "建造度达到 32% 后加入的中提琴/弦乐铺底。" },
  { id: "chimes", name: "冰晶钟琴", en: "ICE CHIMES", icon: "frost", threshold: 0.5, color: "#c084fc", desc: "建造度达到 50% 后加入的冰晶钟琴点缀。" },
  { id: "bass", name: "低音提琴", en: "DOUBLE BASS", icon: "combo", threshold: 0.68, color: "#7dffb4", desc: "建造度达到 68% 后加入的低音提琴根音。" },
  { id: "choir", name: "据点合唱", en: "STRONGHOLD CHOIR", icon: "heart", threshold: 0.86, color: "#ffe6a8", desc: "建造度达到 86% 后加入的温暖合唱，据点接近完整。" },
]);
export const STRONGHOLD_MUSIC_LAYER_IDS = Object.freeze(STRONGHOLD_MUSIC_LAYERS.map(l => l.id));
export const STRONGHOLD_MUSIC_MAX_POINTS = 99; // 9 building levels ×8 + 6 survivors ×3 + 3 decor ×3

export function strongholdCompleteness(state = {}) {
  const levels = state?.levels && typeof state.levels === "object" ? state.levels : {};
  const bLevels = ["workshop", "medbay", "radar"].reduce((a, id) => a + Math.max(0, Math.min(3, Math.floor(Number(levels[id]) || 0))), 0);
  const survivorsRaw = state?.survivors;
  let survivorCount = 0;
  if (Array.isArray(survivorsRaw)) survivorCount = survivorsRaw.length;
  else if (survivorsRaw && typeof survivorsRaw === "object") survivorCount = Object.values(survivorsRaw).filter(Boolean).length;
  else if (Number.isFinite(Number(survivorsRaw))) survivorCount = Number(survivorsRaw);
  survivorCount = Math.max(0, Math.min(6, Math.floor(survivorCount)));
  const decorRaw = state?.decor;
  let decorCount = 0;
  if (Array.isArray(decorRaw)) decorCount = decorRaw.length;
  else if (decorRaw && typeof decorRaw === "object") decorCount = Object.values(decorRaw).filter(Boolean).length;
  else if (Number.isFinite(Number(decorRaw))) decorCount = Number(decorRaw);
  decorCount = Math.max(0, Math.min(3, Math.floor(decorCount)));
  const buildingPoints = bLevels * 8;
  const survivorPoints = survivorCount * 3;
  const decorPoints = decorCount * 3;
  const points = buildingPoints + survivorPoints + decorPoints;
  const ratio = Math.max(0, Math.min(1, points / STRONGHOLD_MUSIC_MAX_POINTS));
  return {
    points, maxPoints: STRONGHOLD_MUSIC_MAX_POINTS,
    buildingLevels: bLevels, buildingPoints, survivorCount, survivorPoints, decorCount, decorPoints,
    ratio: +ratio.toFixed(4), percent: Math.round(ratio * 100),
    detail: `设施 ${bLevels}/9 级 · 幸存者 ${survivorCount}/6 · 装饰 ${decorCount}/3`,
  };
}
export function unlockedStrongholdInstruments(ratio = 0) {
  const r = Math.max(0, Math.min(1, Number.isFinite(Number(ratio)) ? Number(ratio) : 0));
  return STRONGHOLD_MUSIC_LAYERS.filter(l => r >= l.threshold - 1e-9);
}
export function strongholdMusicProfile(stateOrRatio = 0) {
  const ratio = typeof stateOrRatio === "number"
    ? Math.max(0, Math.min(1, stateOrRatio))
    : strongholdCompleteness(stateOrRatio).ratio;
  const layers = unlockedStrongholdInstruments(ratio);
  const next = STRONGHOLD_MUSIC_LAYERS.find(l => !layers.some(u => u.id === l.id)) || null;
  const currentMax = layers.at(-1)?.threshold ?? 0;
  const nextAt = next ? next.threshold : 1;
  const progressToNext = next ? +Math.max(0, Math.min(1, (ratio - currentMax) / Math.max(0.0001, nextAt - currentMax))).toFixed(3) : 1;
  return {
    ratio: +ratio.toFixed(4), percent: Math.round(ratio * 100),
    layers: layers.map(l => l.id), layerNames: layers.map(l => l.name), count: layers.length,
    totalLayers: STRONGHOLD_MUSIC_LAYERS.length,
    nextLayer: next ? { id: next.id, name: next.name, threshold: next.threshold } : null,
    progressToNext, complete: layers.length === STRONGHOLD_MUSIC_LAYERS.length,
    label: next ? `已解锁 ${layers.length}/${STRONGHOLD_MUSIC_LAYERS.length} 种乐器 · 下一件：${next.name}（${Math.round(next.threshold * 100)}%）` : `全部 ${STRONGHOLD_MUSIC_LAYERS.length} 种乐器已加入！`,
  };
}
export function buildStrongholdMusicPattern(ratio = 0, { bars = 1 } = {}) {
  const profile = strongholdMusicProfile(ratio);
  const unlocked = new Set(profile.layers);
  const events = [];
  const chords = [[50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [43, 50, 55, 58, 62], [45, 52, 57, 60, 64]]; // Dm Bb Gm Am
  const nb = Math.max(1, Math.floor(Number(bars) || 1));
  for (let bar = 0; bar < nb; bar++) {
    const chord = chords[bar % chords.length];
    for (let step = 0; step < 8; step++) {
      const beat = bar * 4 + step * 0.5;
      if (unlocked.has("harp") && step % 2 === 0) events.push({ layer: "harp", step, beat, midi: chord[(step / 2) % chord.length] + 12, vel: 0.42 });
      if (unlocked.has("flute") && step % 2 === 1) events.push({ layer: "flute", step, beat, midi: chord[(step + 1) % chord.length] + 24, vel: 0.3 });
      if (unlocked.has("strings") && (step === 0 || step === 4)) events.push({ layer: "strings", step, beat, midi: chord[0] + 12, chord: [...chord], vel: 0.22 });
      if (unlocked.has("chimes") && (step === 2 || step === 6)) events.push({ layer: "chimes", step, beat, midi: chord[chord.length - 1] + 24, vel: 0.26 });
      if (unlocked.has("bass") && (step === 0 || step === 4)) events.push({ layer: "bass", step, beat, midi: chord[0] - 12, vel: 0.36 });
      if (unlocked.has("choir") && (step === 0 || step === 5)) events.push({ layer: "choir", step, beat, midi: chord[2] + 12, chord: [...chord], vel: 0.2 });
    }
  }
  return { profile, unlocked: [...unlocked], notes: events, noteCount: events.length, layers: profile.layers };
}

export class StrongholdMusicEngine {
  constructor(sound) {
    this.sound = sound;
    this.bpm = STRONGHOLD_MUSIC_BPM;
    this.beatDur = 60 / this.bpm;
    this.stepDur = this.beatDur / 2; // 8th note
    this.ratio = 0;
    this.profile = strongholdMusicProfile(0);
    this.running = false;
    this.timer = null;
    this.step = 0;
    this.nextStepTime = 0;
    this.eventLog = [];
    this.layerLog = [];
    this.layerNoteCounts = {};
    this.nodesCreated = 0;
    this.pannerCount = 0;
    this._listenerCount = 0;
  }
  _ensureAudio() {
    const a = this.sound;
    if (!a) return null;
    try { a.unlock?.(); } catch {}
    return a?.ctx && a?.sfxGain ? a : null;
  }
  setRatio(ratio, { source = "api" } = {}) {
    const r = Math.max(0, Math.min(1, Number.isFinite(Number(ratio)) ? Number(ratio) : 0));
    const prevLayers = this.profile.layers.join(",");
    this.ratio = r;
    this.profile = strongholdMusicProfile(r);
    if (this.profile.layers.join(",") !== prevLayers) {
      this.layerLog.push({ at: this.sound?.ctx?.currentTime ?? 0, source, layers: [...this.profile.layers], count: this.profile.count, percent: this.profile.percent });
      if (this.layerLog.length > 40) this.layerLog.shift();
    }
    return this.getDiagnostics();
  }
  setState(state, { source = "api" } = {}) {
    const comp = strongholdCompleteness(state);
    this.completeness = comp;
    return this.setRatio(comp.ratio, { source });
  }
  start() {
    const a = this._ensureAudio();
    if (!a) return false;
    if (this.running) return true;
    this.running = true;
    this.step = 0;
    this.nextStepTime = a.ctx.currentTime + 0.05;
    this.layerNoteCounts = {};
    this.eventLog.length = 0;
    this.layerLog.push({ at: a.ctx.currentTime, source: "start", layers: [...this.profile.layers], count: this.profile.count, percent: this.profile.percent });
    this._schedule();
    this.timer = setInterval(() => this._schedule(), 30);
    return true;
  }
  stop() {
    this.running = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }
  _schedule() {
    const a = this.sound;
    if (!this.running || !a?.ctx || a.ctx.state !== "running") return;
    const ac = a.ctx;
    const look = ac.currentTime + 0.16;
    let guard = 0;
    while (this.nextStepTime <= look && guard++ < 16) {
      this._triggerStep(this.step, this.nextStepTime);
      this.nextStepTime += this.stepDur;
      this.step = (this.step + 1) % 32; // 4 bars of 8 eighth-notes
    }
  }
  _note(layer, midi, t, dur, vel, voice = "sine", pan = 0) {
    const a = this.sound, ac = a?.ctx, out = a?.sfxGain;
    if (!ac || !out) return;
    const hz = 440 * 2 ** ((midi - 69) / 12);
    const osc = ac.createOscillator(); osc.type = voice;
    osc.frequency.setValueAtTime(hz, t);
    const g = ac.createGain();
    const peak = Math.max(0.004, 0.11 * (vel || 0.3));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.min(0.08, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0004, t + Math.max(0.08, dur));
    const panner = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (panner) { panner.pan.setValueAtTime(pan, t); this.pannerCount++; }
    osc.connect(g);
    if (panner) { g.connect(panner); panner.connect(out); } else g.connect(out);
    osc.start(t); osc.stop(t + dur + 0.08);
    this.nodesCreated++;
    this.layerNoteCounts[layer] = (this.layerNoteCounts[layer] || 0) + 1;
    return osc;
  }
  _triggerStep(step, t) {
    const a = this.sound;
    if (!a?.ctx) return;
    const unlocked = new Set(this.profile.layers);
    const chords = [[50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [43, 50, 55, 58, 62], [45, 52, 57, 60, 64]];
    const bar = Math.floor(step / 8) % 4;
    const s = step % 8;
    const chord = chords[bar];
    const stepDur = this.stepDur;
    if (unlocked.has("harp") && s % 2 === 0) {
      const midi = chord[(s / 2) % chord.length] + 12;
      this._note("harp", midi, t, stepDur * 1.4, 0.42, "triangle", -0.25);
      this._log("harp", s, bar, midi);
    }
    if (unlocked.has("flute") && s % 2 === 1) {
      const midi = chord[(s + 1) % chord.length] + 24;
      this._note("flute", midi, t, stepDur * 2.2, 0.28, "sine", 0.28);
      this._log("flute", s, bar, midi);
    }
    if (unlocked.has("strings") && (s === 0 || s === 4)) {
      for (const m of chord) this._note("strings", m + 12, t, stepDur * 4.2, 0.2, "sawtooth", 0);
      this._log("strings", s, bar, chord[0] + 12);
    }
    if (unlocked.has("chimes") && (s === 2 || s === 6)) {
      const midi = chord[chord.length - 1] + 24;
      this._note("chimes", midi, t, stepDur * 2.4, 0.26, "triangle", 0.35);
      this._log("chimes", s, bar, midi);
    }
    if (unlocked.has("bass") && (s === 0 || s === 4)) {
      const midi = chord[0] - 12;
      this._note("bass", midi, t, stepDur * 3.4, 0.4, "sine", 0);
      this._log("bass", s, bar, midi);
    }
    if (unlocked.has("choir") && (s === 0 || s === 5)) {
      for (const m of chord.slice(1, 4)) this._note("choir", m + 12, t, stepDur * 4.4, 0.18, "sawtooth", 0.1);
      this._log("choir", s, bar, chord[2] + 12);
    }
  }
  _log(layer, step, bar, midi) {
    this.eventLog.push({ at: this.sound?.ctx?.currentTime ?? 0, layer, step, bar, midi });
    if (this.eventLog.length > 160) this.eventLog.shift();
  }
  getDiagnostics() {
    const a = this.sound;
    return {
      running: this.running, ctxState: a?.ctx?.state || "none", bpm: this.bpm,
      ratio: this.profile.ratio, percent: this.profile.percent,
      unlocked: [...this.profile.layers], count: this.profile.count, totalLayers: this.profile.totalLayers,
      nextLayer: this.profile.nextLayer, complete: this.profile.complete,
      layerNoteCounts: { ...this.layerNoteCounts }, totalNotes: Object.values(this.layerNoteCounts).reduce((x, y) => x + y, 0),
      nodesCreated: this.nodesCreated, pannerCount: this.pannerCount,
      layerLog: this.layerLog.map(e => ({ ...e, layers: [...e.layers] })),
      eventLogSize: this.eventLog.length, lastEvents: this.eventLog.slice(-6).map(e => ({ ...e })),
      completeness: this.completeness ? { ...this.completeness } : null,
      step: this.step,
    };
  }
}

const SHM_CSS = `
.sbsm-panel{margin-top:12px;padding:11px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(24,18,10,.86),rgba(10,12,22,.92));border:1px solid rgba(245,196,81,.3);}
.sbsm-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;}
.sbsm-title{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:900;color:#fff3c4;}
.sbsm-title .ic{width:16px;height:16px;}
.sbsm-sub{font-size:10px;color:#a99c85;}
.sbsm-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.sbsm-btn{padding:5px 10px;border-radius:8px;border:1px solid rgba(245,196,81,.38);background:rgba(245,196,81,.09);color:#fff3c4;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbsm-btn:hover{border-color:#f5c451;background:rgba(245,196,81,.18);}
.sbsm-btn.on{border-color:#ffe08a;background:rgba(245,196,81,.25);box-shadow:0 0 12px rgba(245,196,81,.25);}
.sbsm-btn.ghost{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.15);color:#c9bfae;}
.sbsm-layers{display:flex;gap:5px;flex-wrap:wrap;margin-top:8px;}
.sbsm-layer{display:flex;align-items:center;gap:4px;padding:4px 7px;border-radius:7px;border:1px dashed rgba(255,255,255,.14);background:rgba(255,255,255,.025);font-size:9.5px;font-weight:800;color:#6f8098;}
.sbsm-layer.on{border-style:solid;border-color:color-mix(in srgb,var(--lc,#f5c451) 55%,transparent);background:color-mix(in srgb,var(--lc,#f5c451) 11%,rgba(8,14,24,.85));color:#f4ecd8;}
.sbsm-layer .ic{width:13px;height:13px;color:var(--lc,#f5c451);}
.sbsm-layer small{font:800 8px/1 ui-monospace,Menlo,monospace;color:#8a7d68;}
.sbsm-layer.on small{color:var(--lc,#f5c451);}
.sbsm-stage{margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(6,8,16,.78);border:1px solid rgba(245,196,81,.16);display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.sbsm-bar{flex:1;min-width:150px;height:11px;border-radius:999px;background:rgba(255,255,255,.06);overflow:hidden;border:1px solid rgba(245,196,81,.18);}
.sbsm-bar i{display:block;height:100%;width:0%;background:linear-gradient(90deg,#7dd3fc,#f5c451,#ffe6a8);box-shadow:0 0 12px rgba(245,196,81,.35);transition:width .2s ease;}
.sbsm-status{font-size:10.5px;line-height:1.45;color:#e8dcc2;flex:1;min-width:220px;}
.sbsm-status b{color:#fff3c4;}
.sbsm-meta{font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#b8a98c;}
`;

export class StrongholdMusicMode {
  constructor(game) {
    this.game = game;
    this.engine = new StrongholdMusicEngine(game?.audio);
    this._lastStatus = "";
    this._injectStyles();
    this._hookEvents();
    this.refreshFromStores({ source: "boot" });
    if (typeof window !== "undefined") window.__STARBLADE_STRONGHOLD_MUSIC__ = this;
  }
  _injectStyles() {
    if (document.getElementById("stronghold-music-style")) return;
    const st = document.createElement("style");
    st.id = "stronghold-music-style";
    st.textContent = SHM_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    const refresh = e => this.refreshFromStores({ source: e?.type || "event" });
    window.addEventListener("starblade:stronghold-upgrade", refresh);
    window.addEventListener("starblade:survivor-rescued", refresh);
    window.addEventListener("starblade:crafting-updated", refresh);
  }
  _readState() {
    const shStore = window.__STARBLADE_STRONGHOLD__?.store?.data;
    const crStore = window.__STARBLADE_CRAFTING__?.store?.data;
    return {
      levels: shStore?.levels || {},
      survivors: shStore?.survivors || {},
      decor: crStore?.decor || {},
    };
  }
  refreshFromStores({ source = "ui" } = {}) {
    const state = this._readState();
    const prevLayers = this.engine.profile.layers.join(",");
    const comp = strongholdCompleteness(state);
    this.engine.setState(state, { source });
    const d = this.engine.getDiagnostics();
    const changedPercent = this._lastPercent !== d.percent;
    this._lastPercent = d.percent;
    if (d.unlocked.join(",") !== prevLayers) {
      const added = d.unlocked.filter(id => !prevLayers.split(",").includes(id));
      this._lastStatus = added.length
        ? `据点建造度 ${d.percent}%：新乐器加入 ${added.map(id => STRONGHOLD_MUSIC_LAYERS.find(l => l.id === id)?.name).join("、")}！当前 ${d.count}/${d.totalLayers} 种乐器。`
        : `据点建造度 ${d.percent}%：当前 ${d.count}/${d.totalLayers} 种乐器。`;
    } else if (changedPercent || !this._lastStatus) {
      this._lastStatus = `据点建造度 ${d.percent}%（${comp.points}/${comp.maxPoints}）：已解锁 ${d.count}/${d.totalLayers} 种乐器${d.nextLayer ? `，下一件：${d.nextLayer.name}（${Math.round(d.nextLayer.threshold * 100)}%）` : " · 全部乐器已加入！"}。`;
    }
    this.rerenderPanel();
    return d;
  }
  togglePlay() {
    if (this.engine.running) this.engine.stop();
    else {
      this.refreshFromStores({ source: "start" });
      const ok = this.engine.start();
      this._lastStatus = ok ? `据点音乐播放中：建造度 ${this.engine.profile.percent}% · ${this.engine.profile.count}/${this.engine.profile.totalLayers} 种乐器同奏。` : "音频尚未解锁，无法启动据点音乐。";
    }
    this.rerenderPanel();
    return this.engine.running;
  }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    const st = this._readState();
    const comp = strongholdCompleteness(st);
    return `<div class="sbsm-panel" id="sbx-stronghold-music-panel" data-shm-ratio="${comp.ratio}" data-shm-percent="${comp.percent}" data-shm-layers="${d.count}" data-shm-running="${d.running ? "1" : "0"}" data-shm-points="${comp.points}">
      <div class="sbsm-head">
        <div class="sbsm-title">${iconSvg("heavy")}<span>据点音乐 · 建造得越完整，乐器越多</span></div>
        <div class="sbsm-sub">设施 9 级 + 幸存者 6 人 + 据点装饰 3 件 = 99 建造点 · 依次解锁 6 种乐器</div>
      </div>
      <div class="sbsm-row">
        <button type="button" class="sbsm-btn ${d.running ? "on" : ""}" data-shm-toggle>${d.running ? "■ 停止据点音乐" : "播放据点音乐"}</button>
        <button type="button" class="sbsm-btn ghost" data-shm-refresh>刷新建造度</button>
        <span class="sbsm-sub">建造度 <b style="color:#fff3c4">${comp.percent}%</b>（${comp.points}/${comp.maxPoints}）· ${comp.detail}</span>
      </div>
      <div class="sbsm-layers">
        ${STRONGHOLD_MUSIC_LAYERS.map(l => {
          const on = d.unlocked.includes(l.id);
          const notes = d.layerNoteCounts[l.id] || 0;
          return `<span class="sbsm-layer ${on ? "on" : ""}" data-shm-layer="${l.id}" style="--lc:${l.color}">${iconSvg(l.icon)}${l.name}<small>${Math.round(l.threshold * 100)}%${on ? ` · ${notes}音` : ""}</small></span>`;
        }).join("")}
      </div>
      <div class="sbsm-stage">
        <div class="sbsm-bar"><i style="width:${comp.percent}%"></i></div>
        <div class="sbsm-status" id="shm-status">${this._lastStatus || `据点建造度 ${comp.percent}%：已解锁 ${d.count}/${d.totalLayers} 种乐器${d.nextLayer ? `，下一件：${d.nextLayer.name}（${Math.round(d.nextLayer.threshold * 100)}%）` : " · 全部乐器已加入！"}。`}</div>
        <div class="sbsm-meta">${d.count}/${d.totalLayers} 乐器 · ${comp.buildingLevels}/9 级 · ${comp.survivorCount}/6 人 · ${comp.decorCount}/3 饰</div>
      </div>
    </div>`;
  }
  bindPanelEvents(host) {
    if (!host) return;
    host.querySelector("[data-shm-toggle]")?.addEventListener("click", () => { this.togglePlay(); this._refreshHost(host); });
    host.querySelector("[data-shm-refresh]")?.addEventListener("click", () => {
      this.refreshFromStores({ source: "panel" });
      this._refreshHost(host);
    });
  }
  _refreshHost(host) {
    const old = host?.id === "sbx-stronghold-music-panel" ? host : (host?.querySelector?.("#sbx-stronghold-music-panel") || document.getElementById("sbx-stronghold-music-panel"));
    if (!old) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = this.renderPanelHtml();
    const panel = wrap.firstElementChild;
    old.replaceWith(panel);
    this.bindPanelEvents(panel);
  }
  rerenderPanel() {
    const host = document.querySelector(".sbx-overlay:not(.sbx-hidden) #sbx-body") || document.getElementById("sbx-body");
    if (!host || !host.querySelector("#sbx-stronghold-music-panel")) return;
    this._refreshHost(host);
  }
  getDiagnostics() {
    const d = this.engine.getDiagnostics();
    const state = this._readState();
    const comp = strongholdCompleteness(state);
    return { ...d, completeness: comp, status: this._lastStatus };
  }
}
