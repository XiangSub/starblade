// V0025 取消窗口：挥刀后段可以用冲刺取消，前摇不行；训练场（试刀靶场 / 兵器道场）用颜色标出每一刀的窗口。
// 每次挥刀按武器后摇时长生成「前摇（红·不可取消）→ 后段（绿·冲刺可取消）」窗口；前摇内冲刺被拒绝并清缓冲，
// 后段冲刺成功则取消剩余收招/刀冷却并进入冲刺；不修改 game.js，运行时包装 _trySlash/_tryDash/_updatePlayer。

import { iconSvg } from "./icons.js";
import { LABS_OPEN } from "./labs.js";

export const CANCEL_WINDOW_WINDUP_RATIO = 0.4;
export const CANCEL_WINDOW_MIN_DURATION = 0.12;
export const CANCEL_WINDOW_COLORS = Object.freeze({
  windup: "#ff5b6e",
  recovery: "#1ed760",
  canceled: "#f5c451",
  recovered: "#38f2ff",
  replaced: "#9fb2cc",
  idle: "#94a3b8",
});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nowMs = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());

export function computeSlashWindow(duration, { windupRatio = CANCEL_WINDOW_WINDUP_RATIO, minDuration = CANCEL_WINDOW_MIN_DURATION } = {}) {
  const ratio = clamp(Number.isFinite(Number(windupRatio)) ? Number(windupRatio) : CANCEL_WINDOW_WINDUP_RATIO, 0.05, 0.95);
  const dur = Math.max(Number(minDuration) || CANCEL_WINDOW_MIN_DURATION, Number(duration) || CANCEL_WINDOW_MIN_DURATION);
  const windupEnd = +(dur * ratio).toFixed(4);
  const recoveryStart = windupEnd;
  const windupMs = Math.round(windupEnd * 1000);
  const recoveryMs = Math.round((dur - windupEnd) * 1000);
  const segments = [
    { phase: "windup", label: "前摇 · 不可取消", start: 0, end: windupEnd, startPct: 0, endPct: +(ratio * 100).toFixed(2), color: CANCEL_WINDOW_COLORS.windup, cancelable: false },
    { phase: "recovery", label: "后段 · 冲刺可取消", start: windupEnd, end: dur, startPct: +(ratio * 100).toFixed(2), endPct: 100, color: CANCEL_WINDOW_COLORS.recovery, cancelable: true },
  ];
  return {
    duration: +dur.toFixed(4), windupRatio: ratio,
    windupEnd, recoveryStart, cancelWindowStart: windupEnd, cancelWindowEnd: +dur.toFixed(4),
    durationMs: Math.round(dur * 1000), windupMs, recoveryMs,
    segments, windupColor: CANCEL_WINDOW_COLORS.windup, recoveryColor: CANCEL_WINDOW_COLORS.recovery,
  };
}
export function phaseAt(elapsed, duration, windupRatio = CANCEL_WINDOW_WINDUP_RATIO) {
  const dur = Math.max(0.001, Number(duration) || CANCEL_WINDOW_MIN_DURATION);
  const ratio = clamp(Number.isFinite(Number(windupRatio)) ? Number(windupRatio) : CANCEL_WINDOW_WINDUP_RATIO, 0.05, 0.95);
  const windupEnd = dur * ratio;
  const t = clamp(Number(elapsed) || 0, 0, dur);
  const progress = clamp(t / dur, 0, 1);
  const remaining = Math.max(0, dur - t);
  if ((Number(elapsed) || 0) >= dur - 1e-9) {
    return { phase: "recovered", cancelable: false, label: "已收招", short: "收招", color: CANCEL_WINDOW_COLORS.recovered, progress: 1, elapsed: dur, remaining: 0, windupEnd, cancelableFrom: windupEnd, cancelableTo: dur };
  }
  if (t < windupEnd - 1e-9) {
    return { phase: "windup", cancelable: false, label: "前摇 · 不可取消", short: "前摇", color: CANCEL_WINDOW_COLORS.windup, progress, elapsed: t, remaining, windupEnd, windupRemaining: Math.max(0, windupEnd - t), cancelableFrom: windupEnd, cancelableTo: dur };
  }
  return { phase: "recovery", cancelable: true, label: "后段 · 冲刺可取消", short: "后段", color: CANCEL_WINDOW_COLORS.recovery, progress, elapsed: t, remaining, windupEnd, cancelableFrom: windupEnd, cancelableTo: dur };
}
export function classifyCancelAttempt({ elapsed = 0, duration = CANCEL_WINDOW_MIN_DURATION, windupRatio = CANCEL_WINDOW_WINDUP_RATIO, dashes = 1, dashTimer = 0 } = {}) {
  const info = phaseAt(elapsed, duration, windupRatio);
  const base = { ...info, allowed: false, outcome: "normal", reason: info.phase, savedRecoveryMs: 0, dashes: Math.max(0, Number(dashes) || 0), dashTimer: Number(dashTimer) || 0 };
  if (info.phase === "windup") return { ...base, allowed: false, outcome: "blocked_windup", reason: "windup", label: "前摇 · 不可取消", windupRemainingMs: Math.round((info.windupRemaining || 0) * 1000) };
  if (info.phase === "recovery") {
    if ((Number(dashes) || 0) <= 0) return { ...base, allowed: false, outcome: "no_charge", reason: "no_charge", label: "后段 · 无冲刺次数" };
    if ((Number(dashTimer) || 0) > 0) return { ...base, allowed: false, outcome: "dashing", reason: "dashing", label: "冲刺中" };
    return { ...base, allowed: true, outcome: "cancel_recovery", reason: "cancel_recovery", label: "后段 · 冲刺取消", savedRecoveryMs: Math.max(0, Math.round(info.remaining * 1000)) };
  }
  return { ...base, allowed: false, outcome: "recovered", reason: "recovered", label: "已收招 · 冲刺不占取消" };
}

const CW_CSS = `
#sbx-cancel-panel{position:fixed;right:16px;bottom:18px;z-index:17;display:none;width:224px;padding:7px 10px;border-radius:12px;background:rgba(8,14,28,.9);border:1px solid rgba(56,242,255,.32);backdrop-filter:blur(10px);box-shadow:0 12px 28px rgba(0,0,0,.55);font:700 10px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;color:#dbeafe;pointer-events:none;}
#sbx-cancel-panel.on{display:block;}
#sbx-cancel-panel .cwp-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;color:#a5f3ff;font-weight:900;font-size:10.5px;}
#sbx-cancel-panel .cwp-head .ic{width:14px;height:14px;vertical-align:-2px;margin-right:4px;}
#sbx-cancel-panel .cwp-title{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;color:#e8f3ff;}
#sbx-cancel-panel .cwp-phase{font-weight:900;padding:1px 7px;border-radius:999px;border:1px solid currentColor;font-size:9.5px;white-space:nowrap;}
#sbx-cancel-panel .cwp-bar{position:relative;display:flex;height:11px;border-radius:999px;overflow:hidden;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1);}
#sbx-cancel-panel .cwp-seg{height:100%;}
#sbx-cancel-panel .cwp-seg.windup{background:#ff5b6e;}
#sbx-cancel-panel .cwp-seg.recovery{background:#1ed760;}
#sbx-cancel-panel .cwp-seg.canceled{background:#f5c451;}
#sbx-cancel-panel .cwp-seg.recovered{background:#38f2ff;}
#sbx-cancel-panel .cwp-playhead{position:absolute;top:-3px;bottom:-3px;width:2px;background:#ffffff;box-shadow:0 0 8px #fff;transform:translateX(-1px);}
#sbx-cancel-panel .cwp-times{display:flex;justify-content:space-between;gap:6px;margin-top:4px;font-size:9px;color:#9fb2cc;}
#sbx-cancel-panel .cwp-times b.red{color:#ffb3c1;}
#sbx-cancel-panel .cwp-times b.green{color:#7dffb4;}
#sbx-cancel-panel .cwp-status{margin-top:5px;font-size:10px;color:#d7e8fa;min-height:14px;}
#sbx-cancel-panel .cwp-status b{color:#fff3c4;}
#sbx-cancel-panel .cwp-list{display:flex;flex-wrap:wrap;gap:4px;margin-top:7px;padding-top:6px;border-top:1px solid rgba(125,211,252,.16);}
#sbx-cancel-panel .cwp-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 5px;border-radius:6px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.04);font-size:8.5px;color:#b8cce2;}
#sbx-cancel-panel .cwp-chip em{font-style:normal;font-weight:900;}
#sbx-cancel-panel .cwp-mini{display:inline-flex;width:30px;height:6px;border-radius:999px;overflow:hidden;background:rgba(255,255,255,.1);}
#sbx-cancel-panel .cwp-mini i{display:block;height:100%;}
#sbx-cancel-panel .cwp-mini i.windup{background:#ff5b6e;}
#sbx-cancel-panel .cwp-mini i.recovery{background:#1ed760;}
#sbx-cancel-panel .cwp-mini i.canceled{background:#f5c451;}
#sbx-cancel-panel .cwp-mini i.recovered{background:#38f2ff;}
#sbx-cancel-panel .cwp-chip[data-cwp-state="canceled"]{border-color:rgba(245,196,81,.7);color:#fff3c4;}
#sbx-cancel-panel .cwp-chip[data-cwp-state="recovered"]{border-color:rgba(56,242,255,.55);color:#bff4ff;}
#sbx-cancel-panel .cwp-chip[data-cwp-state="recovery"]{border-color:rgba(30,215,96,.65);color:#c8ffdc;}
#sbx-cancel-panel .cwp-chip[data-cwp-state="windup"]{border-color:rgba(255,91,110,.65);color:#ffd3da;}
#sbx-cancel-panel .cwp-legend{display:flex;align-items:center;gap:4px;font-size:8.5px;color:#9fb2cc;}
#sbx-cancel-panel .cwp-legend i{width:9px;height:6px;border-radius:2px;display:inline-block;}
#sbx-cancel-panel .cwp-legend i.w{background:#ff5b6e;}
#sbx-cancel-panel .cwp-legend i.r{background:#1ed760;margin-left:4px;}
#sbx-cancel-panel .cwp-hint{font-size:9px;color:#839ab6;margin-top:5px;}
`;

export class CancelWindowSystem {
  constructor(game, hub = null) {
    this.game = game;
    this.hub = hub || (typeof window !== "undefined" ? window.__STARBLADE_HUB__ : null);
    this.windupRatio = CANCEL_WINDOW_WINDUP_RATIO;
    this.colors = CANCEL_WINDOW_COLORS;
    this.activeSlash = null;
    this.lastSlash = null;
    this.slashes = [];
    this.maxSlashes = 24;
    this.lastCancel = null;
    this.lastBlocked = null;
    this.history = [];
    this.maxHistory = 60;
    this.counts = { started: 0, canceled: 0, blocked: 0, recovered: 0, replaced: 0 };
    this._seq = 0;
    this._pendingSlashMeta = null;
    this._lastSlashEventMeta = null;
    this.forcePanel = false;
    this.lastDraw = null;
    this.drawCount = 0;
    this._uiSig = "";
    this._orig = {};
    this._off = [];
    this._hookEvents();
    this._patchSlash();
    this._patchDash();
    this._patchUpdatePlayer();
    this._mountDom();
    if (typeof window !== "undefined") window.__STARBLADE_CANCEL_WINDOW__ = this;
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    this._off.push(g.events.on("slash", ({ attack, weapon } = {}) => {
      this._lastSlashEventMeta = {
        step: attack?.step ?? 0, isHeavy: !!attack?.isHeavy, swapChain: !!attack?.swapChain,
        weaponId: weapon?.id || null,
      };
    }));
    this._off.push(g.events.on("start", () => this._onRunStart()));
    this._off.push(g.events.on("draw", ({ ctx, isBloom } = {}) => this._onDraw(ctx, isBloom)));
  }
  _mountDom() {
    if (typeof document === "undefined") return;
    if (!document.getElementById("sbx-cancel-style")) {
      const st = document.createElement("style");
      st.id = "sbx-cancel-style";
      st.textContent = CW_CSS;
      document.head.appendChild(st);
    }
    let el = document.getElementById("sbx-cancel-panel");
    if (!el) {
      el = document.createElement("div");
      el.id = "sbx-cancel-panel";
      document.body.appendChild(el);
    }
    this.el = el;
    this.updatePanel(true);
  }
  _patchSlash() {
    const g = this.game;
    if (!g || typeof g._trySlash !== "function" || g.__cancelWindowSlashHooked) return;
    g.__cancelWindowSlashHooked = true;
    const orig = g._trySlash;
    this._orig.trySlash = orig.bind(g);
    const self = this;
    g._trySlash = function (...args) {
      self._pendingSlashMeta = null;
      self._lastSlashEventMeta = null;
      const ret = orig.apply(this, args);
      if (ret) {
        const meta = self._lastSlashEventMeta || self._pendingSlashMeta || {};
        self._startSlash(this, meta);
      }
      return ret;
    };
  }
  _patchDash() {
    const g = this.game;
    if (!g || typeof g._tryDash !== "function" || g.__cancelWindowDashHooked) return;
    g.__cancelWindowDashHooked = true;
    const orig = g._tryDash;
    this._orig.tryDash = orig.bind(g);
    const self = this;
    g._tryDash = function (...args) {
      if (this.mode !== "playing") return orig.apply(this, args);
      const p = this.player;
      const s = self.activeSlash;
      if (s && !s.canceled && !s.finished) {
        const info = phaseAt(s.elapsed, s.duration, self.windupRatio);
        if (info.phase === "windup") {
          if (p && p.dashes > 0 && !(p.dashTimer > 0)) {
            const res = self._recordBlocked(this, s, info);
            // 前摇内的冲刺输入不保留，避免窗口开启后意外自动取消
            if (this.buffers) this.buffers.dash = 0;
            self._trainingBlockedFeedback(this, s, res);
            return false;
          }
        } else if (info.phase === "recovery") {
          const ok = orig.apply(this, args);
          if (ok) self._cancelWithDash(this, s, info);
          return ok;
        } else if (info.phase === "recovered") {
          self._finishNatural(s);
        }
      }
      return orig.apply(this, args);
    };
  }
  _patchUpdatePlayer() {
    const g = this.game;
    if (!g || typeof g._updatePlayer !== "function" || g.__cancelWindowUpdateHooked) return;
    g.__cancelWindowUpdateHooked = true;
    const orig = g._updatePlayer;
    this._orig.updatePlayer = orig.bind(g);
    const self = this;
    g._updatePlayer = function (dt, realDt) {
      self._advance(this, dt, realDt);
      return orig.call(this, dt, realDt);
    };
  }
  _onRunStart() {
    this.activeSlash = null;
    this.slashes.length = 0;
    this.lastSlash = null;
    this.lastCancel = null;
    this.lastBlocked = null;
    this.history.length = 0;
    this.counts = { started: 0, canceled: 0, blocked: 0, recovered: 0, replaced: 0 };
    this._uiSig = "";
    this.updatePanel(true);
  }
  _startSlash(game, meta = {}) {
    const p = game?.player;
    if (!p) return null;
    if (this.activeSlash && !this.activeSlash.finished && !this.activeSlash.canceled) {
      this.activeSlash.finished = true;
      this.activeSlash.phase = "replaced";
      this.activeSlash.replaced = true;
      this.counts.replaced++;
    }
    const rawDuration = Math.max(Number(p.slashCd) || 0, Number(p.slashSwingTimer) || 0, CANCEL_WINDOW_MIN_DURATION);
    const win = computeSlashWindow(rawDuration, { windupRatio: this.windupRatio, minDuration: CANCEL_WINDOW_MIN_DURATION });
    const id = ++this._seq;
    const state = {
      id, startedAt: +(Number(game.time) || 0).toFixed(4), createdAtWall: nowMs(),
      elapsed: 0, ...win,
      step: meta.step ?? 0, isHeavy: !!meta.isHeavy, swapChain: !!meta.swapChain,
      weaponId: meta.weaponId || game.weapon?.id || null,
      phase: "windup", cancelable: false, progress: 0, remaining: win.duration,
      canceled: false, finished: false, replaced: false, canceledBy: null, canceledAt: null, savedRecoveryMs: 0,
      recovered: false, blockedCount: 0,
    };
    this.activeSlash = state;
    this.lastSlash = state;
    this.slashes.push(state);
    if (this.slashes.length > this.maxSlashes) this.slashes.shift();
    this.counts.started++;
    this._uiSig = "";
    this.updatePanel(true);
    return state;
  }
  _advance(game, dt) {
    const s = this.activeSlash;
    if (!s || s.finished || s.canceled) return;
    const p = game?.player;
    if (!p) { this.activeSlash = null; return; }
    const step = Math.max(0, Number(dt) || 0);
    // 游戏已清空刀冷却（如道场换步/换刃等外部重置）时收招立即结束，不阻塞后续操作
    if (s.elapsed > 0 && (Number(p.slashCd) || 0) <= 0) {
      this._finishNatural(s);
      return;
    }
    s.elapsed = Math.min(s.duration, +(s.elapsed + step).toFixed(6));
    const info = phaseAt(s.elapsed, s.duration, this.windupRatio);
    const prevPhase = s.phase;
    s.phase = info.phase; s.cancelable = info.cancelable; s.progress = info.progress; s.remaining = info.remaining;
    if (info.phase === "recovered" || s.elapsed >= s.duration - 1e-9) {
      this._finishNatural(s);
      return;
    }
    if (prevPhase !== s.phase) {
      this._uiSig = "";
      this.updatePanel(true);
    } else if (this.isTrainingActive(game)) {
      this._paintProgress();
    }
  }
  _finishNatural(s) {
    if (!s || s.finished) return;
    s.finished = true;
    s.recovered = true;
    s.phase = "recovered";
    s.elapsed = s.duration;
    s.progress = 1; s.remaining = 0; s.cancelable = false;
    if (this.activeSlash === s) this.activeSlash = null;
    this.counts.recovered++;
    this._uiSig = "";
    this.updatePanel(true);
  }
  _cancelWithDash(game, s, info) {
    if (!s || s.finished) return null;
    const p = game?.player;
    const savedRecoveryMs = Math.max(0, Math.round(info.remaining * 1000));
    s.canceled = true;
    s.finished = true;
    s.canceledBy = "dash";
    s.canceledAt = +s.elapsed.toFixed(4);
    s.phase = "canceled";
    s.cancelable = false;
    s.savedRecoveryMs = savedRecoveryMs;
    s.remaining = 0;
    if (p) {
      p.slashCd = 0;
      p.slashSwingTimer = 0;
    }
    if (this.activeSlash === s) this.activeSlash = null;
    this.counts.canceled++;
    const rec = {
      at: nowMs(), tick: Number(game?.clock?.ticks) || 0, slashId: s.id, step: s.step, isHeavy: s.isHeavy,
      weaponId: s.weaponId, canceledAt: s.canceledAt, duration: s.duration,
      canceledAtMs: Math.round(s.canceledAt * 1000), savedRecoveryMs, windupEndMs: s.windupMs,
      phaseAtCancel: "recovery", outcome: "cancel_recovery",
    };
    this.lastCancel = rec;
    this.history.push({ kind: "cancel", ...rec });
    if (this.history.length > this.maxHistory) this.history.shift();
    if (this.isTrainingActive(game) && p && game.vfx) {
      game.vfx.addRing?.(p.x, p.y, 64, CANCEL_WINDOW_COLORS.recovery, 3, 0.22);
      game.vfx.addText?.(p.x, p.y - 48, "冲刺取消后段!", CANCEL_WINDOW_COLORS.recovery, 14, -42, 0.55);
    }
    this._uiSig = "";
    this.updatePanel(true);
    return rec;
  }
  _recordBlocked(game, s, info) {
    s.blockedCount = (s.blockedCount || 0) + 1;
    this.counts.blocked++;
    const rec = {
      at: nowMs(), tick: Number(game?.clock?.ticks) || 0, slashId: s.id, step: s.step, isHeavy: s.isHeavy,
      weaponId: s.weaponId, elapsed: +s.elapsed.toFixed(4), elapsedMs: Math.round(s.elapsed * 1000),
      phase: "windup", outcome: "blocked_windup", label: "前摇 · 不可取消",
      windupRemainingMs: Math.max(0, Math.round(((info.windupRemaining) || 0) * 1000)),
      blockedCountInSlash: s.blockedCount,
    };
    this.lastBlocked = rec;
    this.history.push({ kind: "blocked", ...rec });
    if (this.history.length > this.maxHistory) this.history.shift();
    this._uiSig = "";
    this.updatePanel(true);
    return rec;
  }
  _trainingBlockedFeedback(game, s, rec) {
    if (!this.isTrainingActive(game)) return;
    if ((s._lastBlockTextAt || -10) > 0 && (Number(game.time) || 0) - (s._lastBlockTextAt || -10) < 0.18) return;
    s._lastBlockTextAt = Number(game.time) || 0;
    const p = game.player;
    if (p && game.vfx) {
      game.vfx.addText?.(p.x, p.y - 48, "前摇中 · 不可取消", CANCEL_WINDOW_COLORS.windup, 13, -40, 0.45);
    }
  }
  isTrainingActive(game = this.game) {
    if (this.forcePanel) return true;
    if (!game || !LABS_OPEN) return false;
    if (game.mode !== "playing") return false;
    if (game.sandbox) return true;
    if (typeof window !== "undefined" && window.__STARBLADE_DOJO__?.active) return true;
    return false;
  }
  _slashStateName(s) {
    if (!s) return "none";
    if (s.canceled) return "canceled";
    if (s.recovered) return "recovered";
    return s.phase;
  }
  _panelHtml() {
    const g = this.game;
    const active = this.activeSlash;
    const info = active ? phaseAt(active.elapsed, active.duration, this.windupRatio) : null;
    const headState = active ? this._slashStateName(active) : (this.lastSlash ? this._slashStateName(this.lastSlash) : "idle");
    const phaseLabel = active ? info.label : "等待出刀";
    const phaseColor = active ? info.color : CANCEL_WINDOW_COLORS.idle;
    const stepLabel = active ? `第 ${(active.step ?? 0) + 1} 段 · ${active.isHeavy ? "重击" : "轻击"}` : "尚未出刀";
    const bar = active
      ? `<div class="cwp-bar" data-cwp-bar>
          <div class="cwp-seg windup" style="width:${active.segments[0].endPct}%"></div>
          <div class="cwp-seg recovery" style="width:${(100 - active.segments[0].endPct).toFixed(2)}%"></div>
          <div class="cwp-playhead" style="left:${(clamp(info.progress, 0, 1) * 100).toFixed(2)}%"></div>
        </div>
        <div class="cwp-times"><span>前摇 <b class="red">${active.windupMs} 毫秒不可取消</b></span><span>后段 <b class="green">${active.recoveryMs} 毫秒冲刺可取消</b></span></div>
        <div class="cwp-status">当前：<b>${phaseLabel}</b> · 已挥 ${Math.round(active.elapsed * 1000)} / ${active.durationMs} 毫秒${active.canceled ? " · 后段已取消" : ""}</div>`
      : this.lastSlash && (this.lastSlash.canceled || this.lastSlash.recovered)
        ? `<div class="cwp-bar"><div class="cwp-seg ${this.lastSlash.canceled ? "canceled" : "recovered"}" style="width:100%"></div></div>
           <div class="cwp-times"><span>前摇 <b class="red">${this.lastSlash.windupMs} 毫秒不可取消</b></span><span>后段 <b class="green">${this.lastSlash.recoveryMs} 毫秒冲刺可取消</b></span></div>
           <div class="cwp-status">上一刀：<b>${this.lastSlash.canceled ? `后段于 ${Math.round((this.lastSlash.canceledAt || 0) * 1000)} 毫秒冲刺取消（省 ${this.lastSlash.savedRecoveryMs} 毫秒）` : "自然收招完成"}</b></div>`
        : `<div class="cwp-bar"><div class="cwp-seg windup" style="width:${(this.windupRatio * 100).toFixed(0)}%"></div><div class="cwp-seg recovery" style="width:${((1 - this.windupRatio) * 100).toFixed(0)}%"></div></div>
           <div class="cwp-status">红段锁定 · 绿段冲刺取消并刷新刀冷却</div>`;
    const chips = this.slashes.slice(-6).map(s => {
      const st = this._slashStateName(s);
      const mini = s.canceled
        ? `<span class="cwp-mini"><i class="windup" style="width:${s.segments[0].endPct}%"></i><i class="canceled" style="width:${(100 - s.segments[0].endPct).toFixed(2)}%"></i></span>`
        : s.recovered
          ? `<span class="cwp-mini"><i class="windup" style="width:${s.segments[0].endPct}%"></i><i class="recovered" style="width:${(100 - s.segments[0].endPct).toFixed(2)}%"></i></span>`
          : `<span class="cwp-mini"><i class="windup" style="width:${s.segments[0].endPct}%"></i><i class="recovery" style="width:${(100 - s.segments[0].endPct).toFixed(2)}%"></i></span>`;
      const stateText = s.canceled ? "已取消" : s.recovered ? "已收招" : st === "recovery" ? "可取消" : "前摇";
      return `<span class="cwp-chip" data-cwp-slash="${s.id}" data-cwp-step="${s.step + 1}" data-cwp-heavy="${s.isHeavy ? "1" : "0"}" data-cwp-state="${st}" title="第 ${s.step + 1} 段 ${s.isHeavy ? "重击" : "轻击"} · 前摇${s.windupMs} 毫秒 / 后段${s.recoveryMs} 毫秒"><em>${s.step + 1}${s.isHeavy ? "重" : "轻"}</em>${mini}<span>${stateText}</span></span>`;
    }).join("");
    const activeMeta = active ? {
      phase: info.phase, color: info.color, elapsedMs: Math.round(active.elapsed * 1000),
      progress: +clamp(info.progress, 0, 1).toFixed(3),
    } : { phase: this.lastSlash ? this._slashStateName(this.lastSlash) : "idle", color: this.lastSlash ? (this.lastSlash.canceled ? CANCEL_WINDOW_COLORS.canceled : this.lastSlash.recovered ? CANCEL_WINDOW_COLORS.recovered : CANCEL_WINDOW_COLORS.idle) : CANCEL_WINDOW_COLORS.idle, elapsedMs: 0, progress: this.lastSlash ? 1 : 0 };
    return {
      headState, html: `<div class="cwp-head"><span>${iconSvg("sprint")}取消窗口 · 训练场</span><span class="cwp-legend"><i class="w"></i>前摇<i class="r"></i>可取消</span></div>
        <div class="cwp-title"><span id="cwp-step-label">${stepLabel}</span><span class="cwp-phase" id="cwp-phase" style="color:${phaseColor}">${phaseLabel}</span></div>
        ${bar}
        <div class="cwp-list" id="cwp-list"${chips ? "" : ' style="display:none"'}>${chips}</div>`,
      meta: activeMeta,
    };
  }
  _paintProgress() {
    if (!this.el || !this.isTrainingActive()) return;
    const s = this.activeSlash;
    if (!s) return;
    const info = phaseAt(s.elapsed, s.duration, this.windupRatio);
    const ph = this.el.querySelector(".cwp-playhead");
    if (ph) ph.style.left = `${(clamp(info.progress, 0, 1) * 100).toFixed(2)}%`;
    const phaseEl = this.el.querySelector("#cwp-phase");
    if (phaseEl && phaseEl.textContent !== info.label) { phaseEl.textContent = info.label; phaseEl.style.color = info.color; }
    const status = this.el.querySelector(".cwp-status");
    if (status) status.innerHTML = `当前：<b>${info.label}</b> · 已挥 ${Math.round(s.elapsed * 1000)} / ${s.durationMs} 毫秒`;
    this.el.dataset.cwpPhase = info.phase;
    this.el.dataset.cwpColor = info.color;
    this.el.dataset.cwpElapsedMs = String(Math.round(s.elapsed * 1000));
    this.el.dataset.cwpProgress = String(+clamp(info.progress, 0, 1).toFixed(3));
  }
  updatePanel(force = false) {
    if (!this.el) return;
    const training = this.isTrainingActive();
    this.el.classList.toggle("on", training);
    this.el.style.display = training ? "block" : "none";
    this.el.dataset.cwpVisible = training ? "1" : "0";
    if (!training) return;
    const active = this.activeSlash;
    const last = this.lastSlash;
    const sig = `${active ? `${active.id}:${active.phase}:${active.canceled ? 1 : 0}:${Math.round(active.elapsed * 1000)}` : "noactive"}|${last ? `${last.id}:${this._slashStateName(last)}` : "nolast"}|${this.slashes.length}|${this.counts.canceled}:${this.counts.blocked}:${this.counts.recovered}`;
    if (!force && sig === this._uiSig) { this._paintProgress(); return; }
    this._uiSig = sig;
    const { html, meta, headState } = this._panelHtml();
    this.el.innerHTML = html;
    this.el.dataset.cwpPhase = meta.phase;
    this.el.dataset.cwpColor = meta.color;
    this.el.dataset.cwpElapsedMs = String(meta.elapsedMs);
    this.el.dataset.cwpProgress = String(meta.progress);
    this.el.dataset.cwpState = headState;
    if (active) {
      this.el.dataset.cwpSlash = String(active.id);
      this.el.dataset.cwpStep = String(active.step + 1);
      this.el.dataset.cwpHeavy = active.isHeavy ? "1" : "0";
      this.el.dataset.cwpDurationMs = String(active.durationMs);
      this.el.dataset.cwpWindupMs = String(active.windupMs);
      this.el.dataset.cwpRecoveryMs = String(active.recoveryMs);
      this.el.dataset.cwpWindupEnd = String(active.windupEnd);
    } else if (last) {
      this.el.dataset.cwpSlash = String(last.id);
      this.el.dataset.cwpStep = String(last.step + 1);
      this.el.dataset.cwpHeavy = last.isHeavy ? "1" : "0";
      this.el.dataset.cwpDurationMs = String(last.durationMs);
      this.el.dataset.cwpWindupMs = String(last.windupMs);
      this.el.dataset.cwpRecoveryMs = String(last.recoveryMs);
      this.el.dataset.cwpWindupEnd = String(last.windupEnd);
    }
  }
  _onDraw(ctx, isBloom) {
    if (isBloom || !ctx) return;
    if (!this.isTrainingActive()) return;
    const s = this.activeSlash;
    const p = this.game?.player;
    if (!s || !p) return;
    const info = phaseAt(s.elapsed, s.duration, this.windupRatio);
    this.drawCount++;
    this.lastDraw = { phase: info.phase, color: info.color, progress: +info.progress.toFixed(3), slashId: s.id };
    ctx.save();
    ctx.translate(p.x, p.y);
    const r = 44;
    const radius = Number(p.r) || 16;
    const ringR = Math.max(42, radius + 24);
    // 底环：红=前摇段，绿=后段可取消
    const start = -Math.PI / 2;
    const windupArc = Math.PI * 2 * this.windupRatio;
    ctx.lineCap = "round";
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.32;
    ctx.strokeStyle = CANCEL_WINDOW_COLORS.windup;
    ctx.beginPath(); ctx.arc(0, 0, ringR, start, start + windupArc); ctx.stroke();
    ctx.strokeStyle = CANCEL_WINDOW_COLORS.recovery;
    ctx.beginPath(); ctx.arc(0, 0, ringR, start + windupArc, start + Math.PI * 2); ctx.stroke();
    // 当前进度亮弧
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = 4;
    ctx.strokeStyle = info.color;
    ctx.shadowColor = info.color; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(0, 0, ringR - 5, start, start + Math.PI * 2 * clamp(info.progress, 0, 1)); ctx.stroke();
    // 阶段节点
    ctx.shadowBlur = 0;
    ctx.fillStyle = CANCEL_WINDOW_COLORS.recovery;
    ctx.beginPath(); ctx.arc(Math.cos(start + windupArc) * ringR, Math.sin(start + windupArc) * ringR, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  getCurrentSlash() {
    const s = this.activeSlash;
    if (!s) return null;
    const info = phaseAt(s.elapsed, s.duration, this.windupRatio);
    return {
      id: s.id, step: s.step, isHeavy: s.isHeavy, weaponId: s.weaponId, elapsed: +s.elapsed.toFixed(4), duration: s.duration,
      windupEnd: s.windupEnd, windupMs: s.windupMs, recoveryMs: s.recoveryMs, durationMs: s.durationMs,
      phase: info.phase, cancelable: info.cancelable, label: info.label, color: info.color,
      progress: +info.progress.toFixed(4), remainingMs: Math.round(info.remaining * 1000),
      canceled: s.canceled, finished: s.finished, segments: s.segments.map(x => ({ ...x })),
    };
  }
  setForcePanel(on) { this.forcePanel = !!on; this.updatePanel(true); return this.forcePanel; }
  evaluateAttempt(elapsed, duration, opts = {}) {
    const g = this.game, p = g?.player;
    return classifyCancelAttempt({ elapsed, duration, windupRatio: this.windupRatio, dashes: opts.dashes ?? (p?.dashes ?? 1), dashTimer: opts.dashTimer ?? (p?.dashTimer ?? 0) });
  }
  resetLog() {
    this.slashes.length = 0; this.history.length = 0; this.activeSlash = null; this.lastSlash = null;
    this.lastCancel = null; this.lastBlocked = null; this.lastDraw = null; this.drawCount = 0;
    this.counts = { started: 0, canceled: 0, blocked: 0, recovered: 0, replaced: 0 };
    this._uiSig = "";
    this.updatePanel(true);
    return this.getDiagnostics();
  }
  getDiagnostics() {
    return {
      windupRatio: this.windupRatio, colors: { ...CANCEL_WINDOW_COLORS },
      trainingActive: this.isTrainingActive(), panelVisible: !!this.el && this.el.classList.contains("on"),
      sandbox: !!this.game?.sandbox, dojoActive: !!window.__STARBLADE_DOJO__?.active,
      activeSlash: this.getCurrentSlash(), lastSlash: this.lastSlash ? {
        id: this.lastSlash.id, step: this.lastSlash.step, isHeavy: this.lastSlash.isHeavy, elapsed: +this.lastSlash.elapsed.toFixed(4),
        duration: this.lastSlash.duration, windupMs: this.lastSlash.windupMs, recoveryMs: this.lastSlash.recoveryMs,
        phase: this._slashStateName(this.lastSlash), canceled: this.lastSlash.canceled, recovered: this.lastSlash.recovered,
        canceledAt: this.lastSlash.canceledAt, savedRecoveryMs: this.lastSlash.savedRecoveryMs,
      } : null,
      counts: { ...this.counts }, lastCancel: this.lastCancel ? { ...this.lastCancel } : null,
      lastBlocked: this.lastBlocked ? { ...this.lastBlocked } : null,
      slashes: this.slashes.slice(-8).map(s => ({ id: s.id, step: s.step, isHeavy: s.isHeavy, weaponId: s.weaponId, phase: this._slashStateName(s), duration: s.duration, windupMs: s.windupMs, recoveryMs: s.recoveryMs, elapsed: +s.elapsed.toFixed(4), canceled: s.canceled, recovered: s.recovered, savedRecoveryMs: s.savedRecoveryMs })),
      history: this.history.slice(-10).map(h => ({ ...h })),
      lastDraw: this.lastDraw ? { ...this.lastDraw } : null, drawCount: this.drawCount,
      hooked: { trySlash: !!this._orig.trySlash, tryDash: !!this._orig.tryDash, updatePlayer: !!this._orig.updatePlayer },
      note: "前摇（红）内冲刺被拒绝并清输入缓冲；后段（绿）冲刺取消剩余收招并把刀冷却清零；训练场界面、进度环/每刀色块标出窗口。",
    };
  }
  destroy() {
    for (const off of this._off) { try { off?.(); } catch {} }
    this._off.length = 0;
    this.el?.remove();
  }
}
