// V0030 手感实验台：训练场（试刀靶场）里实时拖动顿帧、震屏、击退、吸附等参数，一键导出成配置 JSON。
// 参数实时生效：顿帧/震屏由 HitFeedbackSystem 读取缩放；震屏额外作用于其余 vfx.addShake；
// 击退由运行时包装 damageEnemy 缩放冲量；吸附强度覆盖 AimAssistSystem；导出生成可复制/本地保存的 JSON 配置。
import { LABS_OPEN } from "./labs.js";

export const FEEL_LAB_PARAMS = Object.freeze({
  hitstopScale: Object.freeze({ key: "hitstopScale", label: "顿帧", en: "HITSTOP", min: 0, max: 2, step: 0.05, default: 1, unit: "x", percent: true, desc: "命中顿帧倍率（1.00 = 当前手感）" }),
  shakeScale: Object.freeze({ key: "shakeScale", label: "震屏", en: "SHAKE", min: 0, max: 2, step: 0.05, default: 1, unit: "x", percent: true, desc: "命中与镜头震屏倍率" }),
  knockbackScale: Object.freeze({ key: "knockbackScale", label: "击退", en: "KNOCKBACK", min: 0, max: 2, step: 0.05, default: 1, unit: "x", percent: true, desc: "命中击退冲量倍率" }),
  aimAssistStrength: Object.freeze({ key: "aimAssistStrength", label: "吸附", en: "AIM ASSIST", min: 0, max: 1, step: 0.05, default: 0.75, unit: "%", percent: false, desc: "15° 内出刀吸附修正强度" }),
});
export const FEEL_LAB_DEFAULTS = Object.freeze({
  hitstopScale: 1, shakeScale: 1, knockbackScale: 1, aimAssistStrength: 0.75,
});
export const FEEL_LAB_EXPORT_KEY = "starblade_feel_lab_export_v1";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nowMs = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());

export function clampFeelParam(key, value) {
  const def = FEEL_LAB_PARAMS[key];
  if (!def) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return def.default;
  return +clamp(n, def.min, def.max).toFixed(3);
}
export function feelPercent(key, value) {
  const def = FEEL_LAB_PARAMS[key];
  if (!def) return 0;
  const v = clampFeelParam(key, value);
  return Math.round((def.percent ? v * 100 : v * 100));
}
export function feelParamLabel(key, value) {
  const def = FEEL_LAB_PARAMS[key];
  if (!def) return "";
  const pct = Math.round(clampFeelParam(key, value) * 100);
  return def.percent ? `${pct}%` : `${pct}%`;
}
export function buildFeelLabConfig(params = {}, { exportedAt = new Date().toISOString(), gameVersion = null } = {}) {
  const clean = {};
  for (const key of Object.keys(FEEL_LAB_PARAMS)) clean[key] = clampFeelParam(key, params[key] ?? FEEL_LAB_DEFAULTS[key]);
  return {
    format: "starblade-feel-lab-config",
    version: 1,
    stage: "V0030",
    exportedAt,
    gameVersion,
    params: { ...clean },
    scales: { hitstopScale: clean.hitstopScale, shakeScale: clean.shakeScale, knockbackScale: clean.knockbackScale, aimAssistStrength: clean.aimAssistStrength },
    percents: {
      hitstop: Math.round(clean.hitstopScale * 100), shake: Math.round(clean.shakeScale * 100),
      knockback: Math.round(clean.knockbackScale * 100), aimAssist: Math.round(clean.aimAssistStrength * 100),
    },
    notes: [
      "星刃裂渊 手感实验台导出配置：hitstopScale 顿帧倍率、shakeScale 震屏倍率、knockbackScale 击退倍率、aimAssistStrength 出刀吸附强度。",
      "1.00 为默认手感；吸附 0.75 为默认强度，0 关闭吸附。",
    ],
  };
}

const FEEL_CSS = `
#sbx-feel-lab{position:fixed;left:16px;bottom:18px;z-index:18;display:none;width:236px;max-height:calc(100vh - 140px);overflow:hidden;padding:8px 11px;border-radius:12px;background:rgba(8,14,28,.92);border:1px solid rgba(56,242,255,.32);backdrop-filter:blur(10px);box-shadow:0 12px 28px rgba(0,0,0,.55);font:700 11px/1.38 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;color:#dbeafe;pointer-events:auto;box-sizing:border-box;}
#sbx-feel-lab.on{display:block;}
#sbx-feel-lab.collapsed{width:auto;padding:7px 11px;}
#sbx-feel-lab.collapsed .sfl-body{display:none;}
#sbx-feel-lab .sfl-head{display:flex;align-items:center;justify-content:space-between;gap:8px;color:#8df7ff;font-weight:900;font-size:11px;}
#sbx-feel-lab:not(.collapsed) .sfl-head{margin-bottom:7px;}
#sbx-feel-lab .sfl-head-btns{display:flex;align-items:center;gap:5px;}
#sbx-feel-lab .sfl-reset,#sbx-feel-lab .sfl-toggle{padding:2px 7px;border-radius:7px;border:1px solid rgba(56,242,255,.35);background:rgba(56,242,255,.1);color:#cfefff;font:800 10px/1.2 inherit;cursor:pointer;}
#sbx-feel-lab .sfl-reset{border-color:rgba(245,196,81,.4);background:rgba(245,196,81,.1);color:#ffe6a8;}
#sbx-feel-lab .sfl-row{display:flex;flex-direction:column;gap:3px;margin-bottom:6px;}
#sbx-feel-lab .sfl-row-head{display:flex;align-items:center;justify-content:space-between;gap:8px;color:#d7e8fa;}
#sbx-feel-lab .sfl-row-head b{color:#a5f3ff;font-weight:900;}
#sbx-feel-lab .sfl-row-head output{color:#ffe6a8;font-weight:900;min-width:38px;text-align:right;font-family:ui-monospace,Menlo,monospace;}
#sbx-feel-lab input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:6px;border-radius:99px;background:#16233d;border:1px solid rgba(120,180,255,.26);outline:none;cursor:pointer;margin:2px 0;}
#sbx-feel-lab input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:13px;height:13px;border-radius:50%;background:#38f2ff;border:2px solid #050817;box-shadow:0 0 8px rgba(56,242,255,.55);cursor:pointer;}
#sbx-feel-lab .sfl-desc{font-size:9.5px;color:#8298b5;line-height:1.3;}
#sbx-feel-lab .sfl-actions{display:flex;gap:6px;margin-top:4px;}
#sbx-feel-lab .sfl-export{flex:1;padding:6px 8px;border-radius:8px;border:1px solid rgba(56,242,255,.48);background:rgba(56,242,255,.14);color:#dffbff;font:800 11px inherit;cursor:pointer;}
#sbx-feel-lab .sfl-export:hover{background:rgba(56,242,255,.24);color:#fff;}
#sbx-feel-lab textarea{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;resize:none;border:0;padding:0;margin:0;overflow:hidden;}
#sbx-feel-lab .sfl-status{margin-top:5px;font-size:10px;color:#9fb2cc;min-height:13px;}
#sbx-feel-lab .sfl-status.ok{color:#7dffb4;}
`;

export class FeelLabSystem {
  constructor(game, hub = null) {
    this.game = game;
    this.hub = hub || (typeof window !== "undefined" ? window.__STARBLADE_HUB__ : null);
    this.params = {};
    this.overridden = {};
    this.defaults = { ...FEEL_LAB_DEFAULTS };
    this.counts = { changes: 0, exports: 0, resets: 0 };
    this.lastExport = null;
    this.lastApply = null;
    this.lastError = null;
    this.forcePanel = false;
    this._orig = {};
    this._off = [];
    this.el = null;
    this.inputs = {};
    this.outputs = {};
    this._initParams();
    this._mountDom();
    this._hookEvents();
    this._patchDamageEnemy();
    this._patchShake();
    this.updatePanel(true);
    if (typeof window !== "undefined") window.__STARBLADE_FEEL_LAB__ = this;
  }
  _initParams() {
    const aim = (typeof window !== "undefined" ? window.__STARBLADE_AIM_ASSIST__?.getConfig?.() : null);
    const aimDefault = Number.isFinite(Number(aim?.strength)) ? clamp(Number(aim.strength), 0, 1) : FEEL_LAB_DEFAULTS.aimAssistStrength;
    this.defaults = { ...FEEL_LAB_DEFAULTS, aimAssistStrength: +aimDefault.toFixed(3) };
    for (const key of Object.keys(FEEL_LAB_PARAMS)) this.params[key] = +this.defaults[key].toFixed(3);
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    this._off.push(g.events.on("start", () => this.updatePanel(true)));
    this._off.push(g.events.on("title", () => this.updatePanel(true)));
  }
  _mountDom() {
    if (typeof document === "undefined") return;
    if (!document.getElementById("sbx-feel-lab-style")) {
      const st = document.createElement("style");
      st.id = "sbx-feel-lab-style";
      st.textContent = FEEL_CSS;
      document.head.appendChild(st);
    }
    let el = document.getElementById("sbx-feel-lab");
    if (!el) {
      el = document.createElement("div");
      el.id = "sbx-feel-lab";
      el.className = "collapsed";
      el.setAttribute("aria-label", "手感实验台");
      el.innerHTML = `
        <div class="sfl-head">
          <span>手感实验台 · 训练场</span>
          <div class="sfl-head-btns">
            <button type="button" class="sfl-toggle" id="feel-lab-toggle">展开</button>
            <button type="button" class="sfl-reset" id="feel-lab-reset">重置</button>
          </div>
        </div>
        <div class="sfl-body">
          ${Object.values(FEEL_LAB_PARAMS).map(p => `
            <div class="sfl-row" data-feel-row="${p.key}">
              <div class="sfl-row-head"><span><b>${p.label}</b> <span>${p.en}</span></span><output id="feel-${p.key}-val"></output></div>
              <input type="range" id="feel-${p.key}" data-feel-param="${p.key}" min="${Math.round(p.min * 100)}" max="${Math.round(p.max * 100)}" step="${Math.round(p.step * 100)}" value="${Math.round(p.default * 100)}" aria-label="${p.label}">
              <div class="sfl-desc">${p.desc}</div>
            </div>`).join("")}
          <div class="sfl-actions"><button type="button" class="sfl-export" id="feel-lab-export">一键导出配置 JSON</button></div>
          <textarea id="feel-lab-output" readonly aria-label="导出配置输出"></textarea>
          <div class="sfl-status" id="feel-lab-status">拖动滑杆实时作用于训练场。</div>
        </div>`;
      document.body.appendChild(el);
    }
    this.el = el;
    this.outputEl = el.querySelector("#feel-lab-output");
    this.statusEl = el.querySelector("#feel-lab-status");
    const toggleBtn = el.querySelector("#feel-lab-toggle");
    toggleBtn?.addEventListener("click", () => {
      const col = el.classList.toggle("collapsed");
      toggleBtn.textContent = col ? "展开" : "收起";
    });
    for (const key of Object.keys(FEEL_LAB_PARAMS)) {
      this.inputs[key] = el.querySelector(`#feel-${key}`);
      this.outputs[key] = el.querySelector(`#feel-${key}-val`);
      this.inputs[key]?.addEventListener("input", ev => {
        const raw = Number(ev.target.value);
        const def = FEEL_LAB_PARAMS[key];
        const value = (raw / 100);
        this.setParam(key, value);
      });
      this.inputs[key]?.addEventListener("change", ev => {
        const raw = Number(ev.target.value);
        this.setParam(key, raw / 100);
      });
    }
    el.querySelector("#feel-lab-reset")?.addEventListener("click", () => this.resetParams());
    el.querySelector("#feel-lab-export")?.addEventListener("click", () => this.exportConfig());
    this._syncSliders();
  }
  _syncSliders() {
    if (!this.el) return;
    for (const key of Object.keys(FEEL_LAB_PARAMS)) {
      const v = this.params[key];
      if (this.inputs[key]) this.inputs[key].value = String(Math.round(v * 100));
      if (this.outputs[key]) this.outputs[key].textContent = feelParamLabel(key, v);
      this.el.dataset[`feel${key[0].toUpperCase()}${key.slice(1)}`] = String(v);
    }
    this.el.dataset.feelControls = String(Object.keys(FEEL_LAB_PARAMS).length);
  }
  _patchDamageEnemy() {
    const g = this.game;
    if (!g || typeof g.damageEnemy !== "function" || g.__feelLabDamageHooked) return;
    g.__feelLabDamageHooked = true;
    const orig = g.damageEnemy;
    this._orig.damageEnemy = orig.bind(g);
    const self = this;
    g.damageEnemy = function (e, dmg, isCrit, kbX, kbY, ...rest) {
      const sc = self.params.knockbackScale;
      const rx = Number(kbX) || 0, ry = Number(kbY) || 0;
      const sx = rx * sc, sy = ry * sc;
      if (rx || ry) self.lastApply = { kind: "knockback", enemyId: e?.id ?? null, scale: sc, rawX: rx, rawY: ry, appliedX: +sx.toFixed(4), appliedY: +sy.toFixed(4), tick: Number(this.clock?.ticks) || 0 };
      return orig.call(this, e, dmg, isCrit, sx, sy, ...rest);
    };
  }
  _patchShake() {
    const v = this.game?.vfx;
    if (!v || typeof v.addShake !== "function" || v.__feelLabShakeHooked) return;
    v.__feelLabShakeHooked = true;
    const orig = v.addShake.bind(v);
    this._orig.addShake = orig;
    const self = this;
    v.addShake = function (mag, dx = 0, dy = 0, ...rest) {
      const sc = self.params.shakeScale;
      const base = Number(mag) || 0;
      const scaled = base * sc;
      self.lastApply = { kind: "shake", scale: sc, baseMag: base, appliedMag: +scaled.toFixed(4) };
      return orig(scaled, dx, dy, ...rest);
    };
  }
  getScales() {
    return {
      hitstopScale: this.params.hitstopScale,
      shakeScale: this.params.shakeScale,
      knockbackScale: this.params.knockbackScale,
      aimAssistStrength: this.params.aimAssistStrength,
    };
  }
  isOverrideActive(key = null) {
    if (key) return !!this.overridden[key];
    return Object.values(this.overridden).some(Boolean);
  }
  setParam(key, value, { silent = false } = {}) {
    if (!FEEL_LAB_PARAMS[key]) return null;
    const next = clampFeelParam(key, value);
    if (next == null) return null;
    this.params[key] = next;
    this.overridden[key] = true;
    this.counts.changes++;
    if (key === "aimAssistStrength") {
      try { window.__STARBLADE_AIM_ASSIST__?.syncFromSettings?.(); } catch {}
    }
    this._syncSliders();
    if (!silent && this.statusEl) {
      this.statusEl.textContent = `${FEEL_LAB_PARAMS[key].label} → ${feelParamLabel(key, next)}（实时生效）`;
      this.statusEl.classList.remove("ok");
    }
    if (!silent) { try { this.game?.events?.emit?.("feelLabChange", { key, value: next, params: this.getScales() }); } catch {} }
    this._refreshDataset();
    return next;
  }
  setParams(patch = {}, opts) {
    for (const key of Object.keys(FEEL_LAB_PARAMS)) {
      if (key in patch) this.setParam(key, patch[key], { ...opts, silent: true });
    }
    if (!opts?.silent && this.statusEl) { this.statusEl.textContent = "参数已批量更新（实时生效）"; this.statusEl.classList.remove("ok"); }
    return this.getParams();
  }
  getParams() {
    return {
      hitstopScale: this.params.hitstopScale, shakeScale: this.params.shakeScale,
      knockbackScale: this.params.knockbackScale, aimAssistStrength: this.params.aimAssistStrength,
    };
  }
  resetParams() {
    for (const key of Object.keys(FEEL_LAB_PARAMS)) {
      this.params[key] = +this.defaults[key].toFixed(3);
      this.overridden[key] = false;
    }
    this.counts.resets++;
    try { window.__STARBLADE_AIM_ASSIST__?.syncFromSettings?.(); } catch {}
    this._syncSliders();
    if (this.statusEl) { this.statusEl.textContent = `已重置为默认：顿帧/震屏/击退 100%，吸附 ${Math.round(this.params.aimAssistStrength * 100)}%`; this.statusEl.classList.remove("ok"); }
    this._refreshDataset();
    return this.getParams();
  }
  exportConfig() {
    const config = buildFeelLabConfig(this.params, { exportedAt: new Date().toISOString(), gameVersion: this._version || null });
    const json = JSON.stringify(config, null, 2);
    this.lastExport = { config, json, at: nowMs(), tick: Number(this.game?.clock?.ticks) || 0 };
    this.counts.exports++;
    try { localStorage.setItem(FEEL_LAB_EXPORT_KEY, json); } catch {}
    if (this.outputEl) this.outputEl.value = json;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) navigator.clipboard.writeText(json).catch(() => {});
    } catch {}
    if (this.statusEl) { this.statusEl.textContent = `已导出配置 JSON（#${this.counts.exports} · 已写入本地 starblade_feel_lab_export_v1）`; this.statusEl.classList.add("ok"); }
    if (this.el) { this.el.dataset.feelExportCount = String(this.counts.exports); this.el.dataset.feelLastExport = config.exportedAt; }
    try { this.game?.events?.emit?.("feelLabExport", { config, json }); } catch {}
    return config;
  }
  _refreshDataset() {
    if (!this.el) return;
    const p = this.params;
    this.el.dataset.feelHitstop = String(p.hitstopScale);
    this.el.dataset.feelShake = String(p.shakeScale);
    this.el.dataset.feelKnockback = String(p.knockbackScale);
    this.el.dataset.feelAim = String(p.aimAssistStrength);
    this.el.dataset.feelAimOverride = this.overridden.aimAssistStrength ? "1" : "0";
    this.el.dataset.feelExportCount = String(this.counts.exports);
  }
  isTrainingActive(game = this.game) {
    if (this.forcePanel) return true;
    if (!game || !LABS_OPEN) return false;
    return !!(game.mode === "playing" && game.sandbox);
  }
  updatePanel(force = false) {
    if (!this.el) return;
    const show = this.isTrainingActive();
    this.el.classList.toggle("on", show);
    this.el.style.display = show ? "block" : "none";
    this.el.dataset.feelVisible = show ? "1" : "0";
    this.el.dataset.feelSandbox = this.game?.sandbox ? "1" : "0";
    if (show && force) this._syncSliders();
    this._refreshDataset();
  }
  setForcePanel(on) { this.forcePanel = !!on; this.updatePanel(true); return this.forcePanel; }
  refresh() { this.updatePanel(true); return this.getDiagnostics(); }
  resetLog() {
    this.counts = { changes: 0, exports: 0, resets: 0 };
    this.lastExport = null; this.lastApply = null;
    return this.getDiagnostics();
  }
  getDiagnostics() {
    const visible = !!(this.el && this.el.classList.contains("on"));
    return {
      params: this.getParams(), defaults: { ...this.defaults }, overridden: { ...this.overridden },
      scales: this.getScales(), counts: { ...this.counts },
      lastExport: this.lastExport ? { config: this.lastExport.config, json: this.lastExport.json, at: this.lastExport.at } : null,
      lastApply: this.lastApply ? { ...this.lastApply } : null,
      panel: this.el ? {
        exists: true, visible, display: this.el.style.display, dataset: { ...this.el.dataset },
        sliders: Object.fromEntries(Object.keys(FEEL_LAB_PARAMS).map(k => [k, this.inputs[k]?.value ?? null])),
        outputs: Object.fromEntries(Object.keys(FEEL_LAB_PARAMS).map(k => [k, this.outputs[k]?.textContent ?? null])),
        outputValue: this.outputEl?.value || "", status: this.statusEl?.textContent || "",
        controls: this.el.querySelectorAll('input[type="range"]').length,
      } : null,
      hooked: { damageEnemy: !!this._orig.damageEnemy, addShake: !!this._orig.addShake, hitFeedbackScale: true, aimAssistOverride: true },
      lastError: this.lastError || null,
      note: "训练场实时拖动：顿帧/震屏倍率、击退倍率、出刀吸附强度；参数即时作用于命中反馈/伤害击退/吸附，并可一键导出 starblade-feel-lab-config JSON（写入本地并复制到剪贴板）。",
    };
  }
  destroy() {
    for (const off of this._off) { try { off?.(); } catch {} }
    this._off.length = 0;
    this.el?.remove();
  }
}
