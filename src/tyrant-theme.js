// V0276 暴君主题：熔炉暴君三阶段动态配乐（Phase 1: 116 BPM / Phase 2: 136 BPM / Phase 3: 158 BPM），切换兵器实时无缝切换主奏乐器音色！
import { iconSvg } from "./icons.js";

export const TYRANT_PHASES = Object.freeze([
  Object.freeze({ phase: 1, bpm: 116, hpMin: 0.66, name: "阶段一 · 铁砧威压", en: "PHASE I · IRON DOMINION", color: "#ff9f1c", stepDensity: 1 }),
  Object.freeze({ phase: 2, bpm: 136, hpMin: 0.33, name: "阶段二 · 炉心焚怒", en: "PHASE II · MOLTEN WRATH", color: "#ff5a36", stepDensity: 2 }),
  Object.freeze({ phase: 3, bpm: 158, hpMin: 0.0,  name: "阶段三 · 暴君终焉", en: "PHASE III · TYRANT APOCALYPSE", color: "#f43f5e", stepDensity: 3 }),
]);

export const TYRANT_WEAPON_LEADS = Object.freeze({
  katana:     Object.freeze({ id: "koto",       weapon: "katana",     name: "寒刃古筝",   en: "SHAKUHACHI & KOTO",  wave: "triangle", filter: "bandpass", filterHz: 1850, octaveShift: 12, decay: 0.22, color: "#38f2ff" }),
  hammer:     Object.freeze({ id: "war_horn",   weapon: "hammer",     name: "熔炉战号",   en: "LOW WAR BRASS",      wave: "sawtooth", filter: "lowpass",  filterHz: 680,  octaveShift: -12, decay: 0.42, color: "#ffd166" }),
  chainsaw:   Object.freeze({ id: "dist_gtr",   weapon: "chainsaw",   name: "失真电吉他", en: "OVERDRIVE GUITAR",   wave: "sawtooth", filter: "bandpass", filterHz: 1150, octaveShift: 0,  decay: 0.26, color: "#ff5a36" }),
  blade:      Object.freeze({ id: "synth_lead", weapon: "blade",      name: "霓虹主音",   en: "NEON SUPERSAW",      wave: "sawtooth", filter: "lowpass",  filterHz: 2400, octaveShift: 12, decay: 0.24, color: "#c084fc" }),
  twin:       Object.freeze({ id: "synth_lead", weapon: "twin",       name: "双刃脉冲",   en: "TWIN PULSE LEAD",    wave: "square",   filter: "lowpass",  filterHz: 2200, octaveShift: 12, decay: 0.18, color: "#60a5fa" }),
  spear:      Object.freeze({ id: "strings",    weapon: "spear",      name: "冰钢拉弦",   en: "STEEL STRINGS",      wave: "sawtooth", filter: "bandpass", filterHz: 1620, octaveShift: 12, decay: 0.34, color: "#7dd3fc" }),
  greatsword: Object.freeze({ id: "pipe_organ", weapon: "greatsword", name: "裂渊管风琴", en: "CATHEDRAL ORGAN",    wave: "square",   filter: "lowpass",  filterHz: 1480, octaveShift: 0,  decay: 0.44, color: "#f43f5e" }),
});

export function phaseForBossHp(hpRatio = 1) {
  const r = Math.max(0, Math.min(1, Number.isFinite(Number(hpRatio)) ? Number(hpRatio) : 1));
  if (r <= 0.33) return TYRANT_PHASES[2];
  if (r <= 0.66) return TYRANT_PHASES[1];
  return TYRANT_PHASES[0];
}

export function leadForWeapon(weaponId = "katana") {
  const key = String(weaponId || "katana").toLowerCase();
  return TYRANT_WEAPON_LEADS[key] || TYRANT_WEAPON_LEADS.blade;
}

function midiToHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

// 16-step D-harmonic-minor boss theme motif
const LEAD_MOTIFS = {
  1: [62, 0, 65, 0, 69, 0, 67, 65, 64, 0, 62, 0, 61, 0, 62, 0],
  2: [62, 65, 69, 0, 70, 69, 65, 64, 62, 0, 69, 70, 73, 0, 74, 0],
  3: [74, 73, 74, 69, 70, 69, 65, 69, 74, 77, 76, 74, 73, 69, 70, 73],
};

export class TyrantThemeEngine {
  constructor(sound) {
    this.sound = sound;
    this.running = false;
    this.phaseSpec = TYRANT_PHASES[0];
    this.leadSpec = TYRANT_WEAPON_LEADS.katana;
    this.step = 0;
    this.nextStepTime = 0;
    this.timer = null;
    this.nodesCreated = 0;
    this.phaseChanges = 0;
    this.leadChanges = 0;
    this.leadNotesByInstrument = {};
    this.history = [];
  }
  _ensureAudio() {
    const a = this.sound;
    if (!a) return null;
    try { a.unlock?.(); } catch {}
    return a?.ctx && a?.bgmGain ? a : null;
  }
  setPhase(phaseNumOrHp, { isHpRatio = false } = {}) {
    const next = isHpRatio
      ? phaseForBossHp(phaseNumOrHp)
      : (TYRANT_PHASES[Math.max(0, Math.min(2, (Number(phaseNumOrHp) || 1) - 1))] || TYRANT_PHASES[0]);
    const changed = next.phase !== this.phaseSpec.phase;
    if (changed) {
      this.phaseSpec = next;
      this.phaseChanges++;
      this.history.push({ kind: "phase", phase: next.phase, bpm: next.bpm, at: this.sound?.ctx?.currentTime ?? 0 });
      if (this.history.length > 50) this.history.shift();
    }
    return { changed, phaseSpec: this.phaseSpec };
  }
  setWeapon(weaponId) {
    const next = leadForWeapon(weaponId);
    const changed = next.id !== this.leadSpec.id || next.weapon !== this.leadSpec.weapon;
    if (changed) {
      this.leadSpec = next;
      this.leadChanges++;
      this.history.push({ kind: "lead", weapon: weaponId, leadId: next.id, name: next.name, at: this.sound?.ctx?.currentTime ?? 0 });
      if (this.history.length > 50) this.history.shift();
    }
    return { changed, leadSpec: this.leadSpec };
  }
  start({ phase = 1, weapon = "katana" } = {}) {
    const a = this._ensureAudio();
    if (!a) return false;
    this.setPhase(phase);
    this.setWeapon(weapon);
    if (this.running) return true;
    this.running = true;
    this.step = 0;
    this.nextStepTime = a.ctx.currentTime + 0.03;
    this._schedule();
    this.timer = setInterval(() => this._schedule(), 25);
    return true;
  }
  stop() {
    this.running = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }
  _schedule() {
    const a = this.sound;
    if (!this.running || !a?.ctx || a.ctx.state !== "running") return;
    const now = a.ctx.currentTime;
    if (a.muted) {
      if (this.nextStepTime < now) this.nextStepTime = now + 0.05;
      return;
    }
    if (this.nextStepTime < now - 0.18) this.nextStepTime = now + 0.02;
    const stepSec = 60 / this.phaseSpec.bpm / 4; // 16th-note adapts live with phase BPM!
    const look = now + 0.14;
    let guard = 0;
    while (this.nextStepTime <= look && guard++ < 8) {
      this._triggerStep(this.step, this.nextStepTime, stepSec);
      this.nextStepTime += stepSec;
      this.step = (this.step + 1) % 16;
    }
  }
  _triggerStep(step, t, stepSec) {
    const phase = this.phaseSpec.phase;
    // Driving kick + bass foundation escalating across phases 1 -> 2 -> 3
    if (step % 4 === 0 || (phase >= 2 && step % 4 === 2) || (phase === 3 && step % 2 === 1)) {
      this._playKick(t, step % 4 === 0 ? 0.95 : 0.62);
    }
    if (step === 0 || step === 8 || (phase >= 2 && (step === 4 || step === 12))) {
      this._playBass(t, step < 8 ? 38 : 34, stepSec * 3.4);
    }
    const motif = LEAD_MOTIFS[phase] || LEAD_MOTIFS[1];
    const midi = motif[step];
    if (midi) {
      this._playLeadNote(t, midi, stepSec * (phase === 3 ? 1.15 : 1.7));
    }
  }
  _playKick(t, vel = 0.85) {
    const ac = this.sound?.ctx, out = this.sound?.bgmGain;
    if (!ac || !out) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(128, t);
    o.frequency.exponentialRampToValueAtTime(36, t + 0.12);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.36 * vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.18);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + 0.2);
    this.nodesCreated++;
  }
  _playBass(t, midi, dur) {
    const ac = this.sound?.ctx, out = this.sound?.bgmGain;
    if (!ac || !out) return;
    const o = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(midiToHz(midi), t);
    lp.type = "lowpass"; lp.frequency.value = 320;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(lp); lp.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.03);
    this.nodesCreated++;
  }
  _playLeadNote(t, midi, dur) {
    const ac = this.sound?.ctx, out = this.sound?.bgmGain;
    if (!ac || !out) return;
    const L = this.leadSpec;
    const noteHz = midiToHz(midi + L.octaveShift);
    const actualDur = Math.max(0.09, Math.min(dur, L.decay));

    const filter = ac.createBiquadFilter();
    filter.type = L.filter;
    filter.frequency.setValueAtTime(L.filterHz, t);
    if (L.id === "war_horn") {
      filter.frequency.linearRampToValueAtTime(L.filterHz * 1.65, t + 0.05);
      filter.frequency.exponentialRampToValueAtTime(L.filterHz * 0.65, t + actualDur);
    }
    filter.Q.value = L.id === "koto" ? 3.2 : L.id === "dist_gtr" ? 2.6 : 1.5;

    const env = ac.createGain();
    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(0.18, t + (L.id === "strings" ? 0.045 : 0.007));
    env.gain.exponentialRampToValueAtTime(0.0008, t + actualDur);
    filter.connect(env); env.connect(out);

    // Instrument-specific multi-harmonic voice stacking
    const partials = L.id === "pipe_organ" ? [1, 2, 4]
      : L.id === "dist_gtr" ? [0.5, 1, 1.5]
      : L.id === "koto" ? [1, 2.01]
      : [1, 1.004];

    for (const mult of partials) {
      const o = ac.createOscillator();
      o.type = L.wave;
      o.frequency.setValueAtTime(noteHz * mult, t);
      o.connect(filter);
      o.start(t); o.stop(t + actualDur + 0.03);
      this.nodesCreated++;
    }
    this.leadNotesByInstrument[L.id] = (this.leadNotesByInstrument[L.id] || 0) + 1;
  }
  getDiagnostics() {
    return {
      running: this.running,
      ctxState: this.sound?.ctx?.state || "none",
      phase: this.phaseSpec.phase,
      phaseName: this.phaseSpec.name,
      bpm: this.phaseSpec.bpm,
      leadId: this.leadSpec.id,
      leadName: this.leadSpec.name,
      weapon: this.leadSpec.weapon,
      phaseChanges: this.phaseChanges,
      leadChanges: this.leadChanges,
      leadNotesByInstrument: { ...this.leadNotesByInstrument },
      nodesCreated: this.nodesCreated,
      historyLen: this.history.length,
    };
  }
}

const TT_CSS = `
.sbtt-panel{margin-top:10px;padding:10px 13px;border-radius:14px;background:linear-gradient(155deg,rgba(34,12,18,.92),rgba(12,10,18,.96));border:1px solid rgba(244,63,94,.42);}
.sbtt-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
.sbtt-title{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:900;color:#ffe2e9;}
.sbtt-title .ic{width:15px;height:15px;color:#f43f5e;}
.sbtt-sub{font-size:10px;color:#cfa4b0;margin-top:2px;}
.sbtt-row{display:flex;gap:5px;align-items:center;flex-wrap:wrap;margin-top:7px;}
.sbtt-btn{padding:4px 9px;border-radius:7px;border:1px solid rgba(244,63,94,.42);background:rgba(244,63,94,.12);color:#ffe4ec;font-size:10px;font-weight:900;cursor:pointer;font-family:inherit;}
.sbtt-btn.on{border-color:#ffd166;background:rgba(244,63,94,.3);color:#fff8dc;}
.sbtt-meta{margin-top:7px;font:800 9.5px/1.5 ui-monospace,Menlo,monospace;color:#dfb2be;}
`;

export class TyrantThemeMode {
  constructor(game) {
    this.game = game;
    this.engine = new TyrantThemeEngine(game?.audio);
    this._previewMode = false;
    this._autoActive = false;
    this._injectStyles();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_TYRANT_THEME__ = this;
  }
  _injectStyles() {
    if (document.getElementById("tyrant-theme-style")) return;
    const st = document.createElement("style");
    st.id = "tyrant-theme-style";
    st.textContent = TT_CSS;
    document.head.appendChild(st);
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("step", () => {
      if (this._previewMode) return;
      if (g.mode !== "playing") {
        if (this._autoActive) { this._autoActive = false; this.engine.stop(); }
        return;
      }
      const boss = (g.enemies || []).find(e => e && e.hp > 0 && (e.isBoss || e.isLord));
      if (!boss) {
        if (this._autoActive) { this._autoActive = false; this.engine.stop(); }
        return;
      }
      const hpRatio = boss.hp / Math.max(1, boss.maxHp || boss.hp);
      const weaponId = g.weapon?.id || "katana";
      const pRes = this.engine.setPhase(hpRatio, { isHpRatio: true });
      const wRes = this.engine.setWeapon(weaponId);
      if (!this._autoActive) {
        this._autoActive = true;
        this.engine.start({ phase: pRes.phaseSpec.phase, weapon: weaponId });
      }
      if (pRes.changed) g.events.emit("tyrant_theme:phase_change", pRes.phaseSpec);
      if (wRes.changed) g.events.emit("tyrant_theme:lead_change", wRes.leadSpec);
    });
    g.events.on("title", () => { this._previewMode = false; this._autoActive = false; this.engine.stop(); });
  }
  togglePreview() {
    this._previewMode = !this._previewMode;
    if (this._previewMode) this.engine.start({ phase: this.engine.phaseSpec.phase, weapon: this.engine.leadSpec.weapon });
    else this.engine.stop();
    return this.getDiagnostics();
  }
  setPreviewPhase(phaseNum) {
    const r = this.engine.setPhase(phaseNum);
    return { ...r, diag: this.getDiagnostics() };
  }
  setPreviewWeapon(weaponId) {
    const r = this.engine.setWeapon(weaponId);
    return { ...r, diag: this.getDiagnostics() };
  }
  getDiagnostics() { return this.engine.getDiagnostics(); }
  renderPanelHtml() {
    const d = this.engine.getDiagnostics();
    const weapons = ["katana", "hammer", "chainsaw", "greatsword", "blade", "spear"];
    return `<section class="sbtt-panel" id="sbtt-panel">
      <div class="sbtt-head">
        <div>
          <div class="sbtt-title">${iconSvg("heavy")}<span>V0276 暴君主题 · 三阶段三速（116/136/158 拍/分）× 换兵器换主奏</span></div>
          <div class="sbtt-sub">首领血量推进自动提速，随时切换兵器无缝切换主奏乐器（古筝 / 战号 / 失真电吉他 / 管风琴 / 电音 / 拉弦）</div>
        </div>
        <button type="button" class="sbtt-btn${this._previewMode ? " on" : ""}" id="sbtt-toggle">${this._previewMode ? "停止试听" : "试听暴君主题"}</button>
      </div>
      <div class="sbtt-row">
        ${TYRANT_PHASES.map(p => `<button type="button" class="sbtt-btn${d.phase === p.phase ? " on" : ""}" data-sbtt-phase="${p.phase}">第 ${p.phase} 阶段 · ${p.bpm} 拍/分</button>`).join("")}
        ${weapons.map(w => {
          const L = TYRANT_WEAPON_LEADS[w];
          return `<button type="button" class="sbtt-btn${d.weapon === w ? " on" : ""}" data-sbtt-weapon="${w}">${L.name}</button>`;
        }).join("")}
      </div>
      <div class="sbtt-meta">当前：${d.phaseName}（${d.bpm} 拍/分） · 主奏：${d.leadName}（${d.leadId}） · 阶段切换 ${d.phaseChanges} 次 · 乐器切换 ${d.leadChanges} 次 · 节点 ${d.nodesCreated}</div>
    </section>`;
  }
  bindPanelEvents(host) {
    host?.querySelector("#sbtt-toggle")?.addEventListener("click", () => { this.togglePreview(); window.__STARBLADE_HUB__?.renderBody?.(); });
    host?.querySelectorAll("[data-sbtt-phase]").forEach(b => b.addEventListener("click", () => { this.setPreviewPhase(Number(b.dataset.sbttPhase)); window.__STARBLADE_HUB__?.renderBody?.(); }));
    host?.querySelectorAll("[data-sbtt-weapon]").forEach(b => b.addEventListener("click", () => { this.setPreviewWeapon(b.dataset.sbttWeapon); window.__STARBLADE_HUB__?.renderBody?.(); }));
  }
}
