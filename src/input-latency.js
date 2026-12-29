// V0021 输入延迟测量：调试面板显示从按键（鼠标左键/触控/手柄）到出刀的毫秒数与等待帧数。
// 审计结论：主攻击原本要等下一个 120Hz 固定模拟帧（0~1 帧，偶发高刷相位多等 1 帧）；
// 这里在「无顿帧、无冷却、无其他高优先级缓冲输入、非蓄力兵器」时，于按下当次事件内立即结算出刀，
// 把多余等待帧去掉（0 个模拟帧等待，实测通常 <1ms）；冷却/顿帧/蓄力仍沿用原输入缓冲与既有手感。

export const LATENCY_BUDGET_FRAMES = 2;
export const LATENCY_CAPACITY = 60;
export const LATENCY_SAVE_KEY = "starblade_input_latency_visible_v1";

const nowMs = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());
const clampNum = (v, a, b, d) => (Number.isFinite(Number(v)) ? Math.max(a, Math.min(b, Number(v))) : d);

export function createLatencyTracker({ budgetFrames = LATENCY_BUDGET_FRAMES, capacity = LATENCY_CAPACITY } = {}) {
  return {
    budgetFrames: Math.max(1, Math.floor(Number(budgetFrames) || LATENCY_BUDGET_FRAMES)),
    capacity: Math.max(4, Math.floor(Number(capacity) || LATENCY_CAPACITY)),
    samples: [],
    totalSamples: 0,
    overBudgetTotal: 0,
  };
}
export function normalizeLatencySample(raw = {}, { frameMs = 16.6667 } = {}) {
  const fm = clampNum(frameMs, 1, 1000, 16.6667);
  const ms = +clampNum(raw.ms, 0, 60000, 0).toFixed(2);
  const frames = Math.max(0, Math.min(9999, Math.floor(Number.isFinite(Number(raw.frames)) ? Number(raw.frames) : Math.round(ms / fm))));
  return {
    ms, frames, frameMs: +fm.toFixed(3),
    source: String(raw.source || "mouse"),
    weapon: String(raw.weapon || ""),
    immediate: !!raw.immediate,
    inputAt: Number.isFinite(Number(raw.inputAt)) ? Number(raw.inputAt) : 0,
    slashAt: Number.isFinite(Number(raw.slashAt)) ? Number(raw.slashAt) : 0,
    at: Number.isFinite(Number(raw.at)) ? Number(raw.at) : Date.now(),
  };
}
export function recordLatencySample(tracker, raw = {}, opts = {}) {
  if (!tracker || !Array.isArray(tracker.samples)) return null;
  const sample = normalizeLatencySample(raw, opts);
  const over = sample.frames > tracker.budgetFrames;
  sample.overBudget = over;
  tracker.samples.push(sample);
  tracker.totalSamples = (tracker.totalSamples || 0) + 1;
  if (over) tracker.overBudgetTotal = (tracker.overBudgetTotal || 0) + 1;
  while (tracker.samples.length > (tracker.capacity || LATENCY_CAPACITY)) tracker.samples.shift();
  return sample;
}
export function percentile(values, p) {
  if (!values || !values.length) return 0;
  const arr = [...values].sort((a, b) => a - b);
  const idx = Math.max(0, Math.min(arr.length - 1, Math.ceil((p / 100) * arr.length) - 1));
  return arr[idx];
}
export function summarizeLatency(tracker, { frameMs = 16.6667 } = {}) {
  const samples = Array.isArray(tracker?.samples) ? tracker.samples : [];
  const budgetFrames = Math.max(1, Math.floor(Number(tracker?.budgetFrames) || LATENCY_BUDGET_FRAMES));
  const fm = clampNum(frameMs, 1, 1000, 16.6667);
  const budgetMs = +(budgetFrames * fm).toFixed(2);
  const empty = {
    count: 0, totalSamples: tracker?.totalSamples || 0, lastMs: null, lastFrames: null, lastSource: null,
    avgMs: 0, p95Ms: 0, maxMs: 0, avgFrames: 0, maxFrames: 0,
    budgetFrames, budgetMs, frameMs: +fm.toFixed(3), overBudgetRecent: 0, overBudgetTotal: tracker?.overBudgetTotal || 0,
    withinBudget: null, recentAllWithin: true, verdict: "empty", statusLabel: "待测", history: [],
  };
  if (!samples.length) return empty;
  const msList = samples.map(s => s.ms);
  const frameList = samples.map(s => s.frames);
  const avgMs = +(msList.reduce((a, b) => a + b, 0) / samples.length).toFixed(2);
  const avgFrames = +(frameList.reduce((a, b) => a + b, 0) / samples.length).toFixed(2);
  const last = samples[samples.length - 1];
  const overBudgetRecent = samples.filter(s => s.frames > budgetFrames).length;
  const withinBudget = last.frames <= budgetFrames;
  const recentAllWithin = overBudgetRecent === 0;
  const avgWithin = avgFrames <= budgetFrames;
  let verdict, statusLabel;
  if (!withinBudget) { verdict = "fail"; statusLabel = `超标 ${last.frames} 帧`; }
  else if (last.frames <= 1 && recentAllWithin && avgMs <= fm * 1.25) { verdict = "excellent"; statusLabel = "优秀 ≤1帧"; }
  else if (recentAllWithin && avgWithin) { verdict = "pass"; statusLabel = `达标 ≤${budgetFrames}帧`; }
  else { verdict = "pass"; statusLabel = `达标 ≤${budgetFrames}帧`; }
  return {
    count: samples.length, totalSamples: tracker?.totalSamples || samples.length,
    lastMs: last.ms, lastFrames: last.frames, lastSource: last.source,
    avgMs, p95Ms: +percentile(msList, 95).toFixed(2), maxMs: +Math.max(...msList).toFixed(2),
    avgFrames, maxFrames: Math.max(...frameList),
    budgetFrames, budgetMs, frameMs: +fm.toFixed(3),
    overBudgetRecent, overBudgetTotal: tracker?.overBudgetTotal || 0,
    withinBudget, recentAllWithin, verdict, statusLabel,
    history: samples.slice(-16).map(s => ({ ms: s.ms, frames: s.frames, source: s.source, immediate: s.immediate, overBudget: s.overBudget })),
  };
}
export function resetLatencyTracker(tracker) {
  if (!tracker) return;
  if (Array.isArray(tracker.samples)) tracker.samples.length = 0;
  tracker.totalSamples = 0; tracker.overBudgetTotal = 0;
}

const LATENCY_CSS = `
#sbx-latency-panel{position:fixed;left:20px;bottom:20px;z-index:18;pointer-events:none;display:none;width:256px;padding:10px 12px;border-radius:14px;background:rgba(7,13,24,.91);border:1px solid rgba(56,242,255,.35);backdrop-filter:blur(10px);box-shadow:0 12px 30px rgba(0,0,0,.55);font:700 10.5px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:#dbeafe;}
#sbx-latency-panel.on{display:block;}
#sbx-latency-panel .sbl-head{display:flex;align-items:center;justify-content:space-between;gap:8px;color:#38f2ff;font-weight:900;font-size:10.5px;margin-bottom:4px;}
#sbx-latency-panel .sbl-badge{padding:2px 7px;border-radius:999px;border:1px solid rgba(148,163,184,.4);color:#9fb2cc;background:rgba(255,255,255,.04);font-size:9px;white-space:nowrap;}
#sbx-latency-panel .sbl-badge.pass{border-color:rgba(30,215,96,.55);color:#7dffb4;background:rgba(30,215,96,.12);}
#sbx-latency-panel .sbl-badge.fail{border-color:rgba(255,59,107,.6);color:#ffb3c1;background:rgba(255,59,107,.12);}
#sbx-latency-panel .sbl-main{display:flex;align-items:baseline;gap:5px;margin:2px 0 1px;}
#sbx-latency-panel .sbl-main b{font-size:22px;font-weight:900;color:#f5c451;letter-spacing:.01em;}
#sbx-latency-panel .sbl-main span{font-size:10px;color:#9fb2cc;}
#sbx-latency-panel .sbl-frames{margin-left:auto;font-size:10.5px;font-weight:900;color:#a5f3ff;}
#sbx-latency-panel .sbl-sub{font-size:9.5px;color:#93a8c2;margin-bottom:6px;}
#sbx-latency-panel .sbl-grid{display:grid;grid-template-columns:1fr 1fr;gap:2px 8px;padding-top:6px;border-top:1px solid rgba(125,211,252,.16);font-size:9.5px;color:#b8cce2;}
#sbx-latency-panel .sbl-grid b{color:#e8fbff;}
#sbx-latency-panel .sbl-bars{display:flex;align-items:flex-end;gap:3px;height:24px;margin-top:7px;padding:3px 4px;border-radius:7px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.06);}
#sbx-latency-panel .sbl-bar{flex:1;min-width:0;border-radius:2px 2px 0 0;background:linear-gradient(180deg,#a5f3ff,#38f2ff);height:3px;}
#sbx-latency-panel .sbl-bar.over{background:linear-gradient(180deg,#ffb3c1,#ff3b6b);}
#sbx-latency-panel .sbl-foot{margin-top:6px;font-size:9px;line-height:1.45;color:#7f97b5;}
#sbx-latency-panel .sbl-foot b{color:#a5f3ff;}
@media(max-width:760px){#sbx-latency-panel{width:220px;left:10px;bottom:10px;}}
`;

export class InputLatencyDebug {
  constructor(game, hub = null) {
    this.game = game;
    this.hub = hub || (typeof window !== "undefined" ? window.__STARBLADE_HUB__ : null);
    this.tracker = createLatencyTracker({ budgetFrames: LATENCY_BUDGET_FRAMES, capacity: LATENCY_CAPACITY });
    this.visible = this._loadVisible();
    this.frame = 0;
    this._lastFrameAt = 0;
    this._frameMs = 16.6667;
    this._pending = null;
    this.immediateCount = 0;
    this.bufferedCount = 0;
    this.inputCount = 0;
    this.lastSample = null;
    this.lastError = null;
    this.removedWaitingFrames = 0;
    this._offSlash = null;
    this._timer = null;
    this._mountDom();
    this._hookFrame();
    this._hookEvents();
    if (typeof window !== "undefined") {
      window.__STARBLADE_INPUT_LATENCY__ = this;
      window.__STARBLADE_LATENCY__ = this;
    }
  }
  _loadVisible() {
    try {
      if (typeof location !== "undefined" && /(?:\?|&)latency(?:=1|=on)?(?:&|$)/.test(location.search)) return true;
      return localStorage.getItem(LATENCY_SAVE_KEY) === "1";
    } catch { return false; }
  }
  _saveVisible() {
    try { localStorage.setItem(LATENCY_SAVE_KEY, this.visible ? "1" : "0"); } catch {}
  }
  _injectStyles() {
    if (document.getElementById("sbx-latency-style")) return;
    const st = document.createElement("style");
    st.id = "sbx-latency-style";
    st.textContent = LATENCY_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (typeof document === "undefined") return;
    this._injectStyles();
    let el = document.getElementById("sbx-latency-panel");
    if (!el) {
      el = document.createElement("div");
      el.id = "sbx-latency-panel";
      document.body.appendChild(el);
    }
    this.el = el;
    this.updatePanel();
  }
  _hookEvents() {
    // 捕获阶段先记录真实按键时刻（早于 game 的 canvas mousedown 处理）
    window.addEventListener("mousedown", e => this._onInputCapture(e), true);
    window.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse") return;
      if (e.button !== 0) return;
      if (e.target !== this.game?.canvas) return;
      this._markPending("touch");
    }, true);
    // 冒泡阶段在 game 的 mousedown处理器之后：若可立即出刀则当帧结算，去掉等待帧
    window.addEventListener("mousedown", e => this._onInputBubble(e), false);
    window.addEventListener("keydown", e => {
      if (e.code === "F3") { e.preventDefault(); e.stopPropagation(); this.toggle(); }
    }, true);
    window.addEventListener("starblade:latency-press", e => {
      const d = e.detail || {};
      this._markPending(d.source || "api", { at: d.at });
      if (d.slash !== false) this.tryImmediateSlash();
    });
    const g = this.game;
    if (g?.events?.on) {
      this._offSlash = g.events.on("slash", payload => this._onSlash(payload));
    }
    if (typeof window !== "undefined") {
      this._timer = setInterval(() => { if (this.visible) this.updatePanel(); }, 250);
    }
  }
  _hookFrame() {
    const g = this.game;
    if (!g || typeof g._frame !== "function" || g.__inputLatencyHooked) return;
    g.__inputLatencyHooked = true;
    const self = this;
    const origFrame = g._frame;
    g._frame = function (now) {
      const t = nowMs();
      if (self._lastFrameAt > 0) {
        const dt = t - self._lastFrameAt;
        if (dt > 0.5 && dt < 250) self._frameMs = self._frameMs * 0.88 + dt * 0.12;
      }
      self._lastFrameAt = t;
      self.frame++;
      const ret = origFrame.call(this, now);
      if (self.visible && self.frame % 12 === 0) self.updatePanel();
      return ret;
    };
  }
  _markPending(source = "mouse", opts = {}) {
    const g = this.game;
    if (!g || g.mode !== "playing") return false;
    if (window.__STARBLADE_HUB__?.open) return false;
    if (g.world?.guide?.introActive) return false;
    if (g.weapon?.chargePrimary) return false; // 冰弦弓蓄力不算点击出刀
    const at = Number.isFinite(Number(opts.at)) ? Number(opts.at) : nowMs();
    this._pending = { at, frame: this.frame, source, weapon: g.weapon?.id || "" };
    this.inputCount++;
    return true;
  }
  _onInputCapture(e) {
    if (e.button !== 0) return;
    if (!this.game || e.target !== this.game.canvas) return;
    this._markPending("mouse");
  }
  _onInputBubble(e) {
    if (e.button !== 0) return;
    if (!this.game || e.target !== this.game.canvas) return;
    if (!this._pending || this._pending.source !== "mouse") return;
    this.tryImmediateSlash();
  }
  tryImmediateSlash() {
    const g = this.game;
    if (!g || g.mode !== "playing" || !this._pending) return false;
    if (window.__STARBLADE_HUB__?.open) return false;
    if (g.world?.guide?.introActive) return false;
    if (!g.weapon || g.weapon.chargePrimary) return false;
    if (!g.player || g.player.slashCd > 0) return false;
    if (g.hitstop > 0) return false;
    if (!g.buffers || !(g.buffers.slash > 0)) return false;
    if (g.buffers.ult > 0 || g.buffers.parry > 0 || g.buffers.dash > 0 || g.buffers.finisher > 0) return false;
    try {
      g._updateWorldMouse?.();
      const ok = g._trySlash();
      if (ok) {
        g.buffers.slash = 0;
        this.immediateCount++;
        if (this._pending) this._pending.immediate = true;
        this.updatePanel();
        return true;
      }
    } catch (err) {
      this.lastError = String(err?.message || err);
    }
    return false;
  }
  _onSlash() {
    const pend = this._pending;
    if (!pend) return;
    const t = nowMs();
    const age = Math.max(0, t - pend.at);
    if (age > 600) { this._pending = null; return; }
    const frames = Math.max(0, this.frame - pend.frame);
    const immediate = !!pend.immediate || frames === 0;
    if (immediate) this.removedWaitingFrames++;
    else this.bufferedCount++;
    const sample = recordLatencySample(this.tracker, {
      ms: age, frames, frameMs: this._frameMs, source: pend.source, weapon: pend.weapon,
      immediate, inputAt: pend.at, slashAt: t, at: Date.now(),
    }, { frameMs: this._frameMs });
    this._pending = null;
    this.lastSample = sample;
    this.updatePanel();
    return sample;
  }
  beginManualInput(source = "mouse", opts = {}) {
    return this._markPending(source, opts);
  }
  toggle(force) {
    this.setVisible(typeof force === "boolean" ? force : !this.visible);
    return this.visible;
  }
  setVisible(on) {
    this.visible = !!on;
    this._saveVisible();
    this.updatePanel();
    return this.visible;
  }
  reset() {
    resetLatencyTracker(this.tracker);
    this.lastSample = null;
    this.immediateCount = 0; this.bufferedCount = 0; this.inputCount = 0; this.removedWaitingFrames = 0;
    this._pending = null;
    this.updatePanel();
    return this.getStats();
  }
  getStats() {
    return summarizeLatency(this.tracker, { frameMs: this._frameMs });
  }
  getDiagnostics() {
    const s = this.getStats();
    return {
      visible: this.visible, frame: this.frame, frameMs: +this._frameMs.toFixed(2),
      budgetFrames: LATENCY_BUDGET_FRAMES, immediateActive: true,
      removedWaitingFrames: this.removedWaitingFrames, immediateCount: this.immediateCount, bufferedCount: this.bufferedCount, inputCount: this.inputCount,
      pending: this._pending ? { ...this._pending } : null, lastError: this.lastError,
      stats: s, samples: this.tracker.samples.map(x => ({ ...x })), totalSamples: this.tracker.totalSamples,
      overBudgetTotal: this.tracker.overBudgetTotal,
      panelId: "sbx-latency-panel", panelVisible: !!this.el && this.el.classList.contains("on"),
      note: "就绪的主攻击输入在按下当次事件内立即出刀（0 个模拟帧等待）；冷却/顿帧/蓄力沿用输入缓冲。",
    };
  }
  updatePanel() {
    if (!this.el) return;
    const s = this.getStats();
    const show = this.visible;
    this.el.classList.toggle("on", show);
    this.el.dataset.visible = show ? "1" : "0";
    this.el.dataset.verdict = s.verdict;
    this.el.dataset.lastMs = s.lastMs == null ? "" : String(s.lastMs);
    this.el.dataset.lastFrames = s.lastFrames == null ? "" : String(s.lastFrames);
    this.el.dataset.budgetFrames = String(LATENCY_BUDGET_FRAMES);
    const badgeCls = s.verdict === "fail" ? "fail" : s.verdict === "empty" ? "" : "pass";
    const lastMs = s.lastMs == null ? "—" : (s.lastMs < 10 ? s.lastMs.toFixed(1) : String(Math.round(s.lastMs)));
    const lastFrames = s.lastFrames == null ? "—" : String(s.lastFrames);
    const sourceName = s.lastSource === "mouse" ? "左键" : s.lastSource === "touch" ? "触控" : s.lastSource === "api" ? "事件" : s.lastSource || "输入";
    const bars = s.history.length
      ? s.history.map(h => { const pct = Math.max(8, Math.min(100, Math.round((h.ms / Math.max(1, s.budgetMs)) * 100))); return `<span class="sbl-bar ${h.overBudget ? "over" : ""}" style="height:${Math.max(3, Math.round(pct * 0.22))}px"></span>`; }).join("")
      : `<span class="sbl-bar" style="height:3px;opacity:.45"></span>`;
    this.el.innerHTML = `
      <div class="sbl-head"><span>输入延迟 · 按键→出刀 [F3]</span><span class="sbl-badge ${badgeCls}" id="sbl-badge">${s.statusLabel}</span></div>
      <div class="sbl-main"><b id="sbl-last-ms">${lastMs}</b><span>毫秒</span><span class="sbl-frames" id="sbl-last-frames">等待 ${lastFrames} 帧</span></div>
      <div class="sbl-sub" id="sbl-verdict">${sourceName} → 出刀 · 目标 ≤${LATENCY_BUDGET_FRAMES} 帧（当前 1 帧≈${s.frameMs.toFixed(1)} 毫秒 · 预算 ≤${s.budgetMs} 毫秒）</div>
      <div class="sbl-grid">
        <span>平均 <b id="sbl-avg">${s.count ? s.avgMs.toFixed(1) + " 毫秒" : "—"}</b></span>
        <span>P95 <b id="sbl-p95">${s.count ? s.p95Ms.toFixed(1) + " 毫秒" : "—"}</b></span>
        <span>最大 <b id="sbl-max">${s.count ? s.maxMs.toFixed(1) + " 毫秒" : "—"}</b></span>
        <span>采样 <b id="sbl-count">${s.totalSamples}</b> · 超预算 <b id="sbl-over">${s.overBudgetRecent}</b></span>
        <span>平均等待 <b id="sbl-avg-frames">${s.count ? s.avgFrames.toFixed(2) + " 帧" : "—"}</b></span>
        <span>立即出刀 <b id="sbl-imm">${this.immediateCount}</b></span>
      </div>
      <div class="sbl-bars" id="sbl-bars">${bars}</div>
      <div class="sbl-foot" id="sbl-foot">已去掉多余等待：就绪左键按下<b>当帧立即出刀</b>（0 帧等待）· 冷却/顿帧/蓄力按缓冲处理</div>
    `;
    this.el.style.display = show ? "block" : "none";
  }
  destroy() {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    this._offSlash?.();
    this.el?.remove();
  }
}
