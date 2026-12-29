// V0167 双倍挑战券：每天三张，指定一局奖励翻倍，同时热度加三。
import { iconSvg } from "./icons.js";

export const DOUBLE_TICKET_SAVE_KEY = "starblade_double_tickets_v1";
export const DAILY_TICKETS = 3;
export const TICKET_REWARD_MULT = 2;
export const TICKET_HEAT_BONUS = 3;

export function localDayKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
export function createTicketData(raw, todayKey = localDayKey()) {
  const out = {
    date: todayKey, remaining: DAILY_TICKETS, usedToday: 0, totalUsed: 0,
    armed: false, lastResult: null, updatedAt: 0,
  };
  if (!raw || typeof raw !== "object") return out;
  if (typeof raw.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)) out.date = raw.date;
  const rem = Number(raw.remaining);
  out.remaining = Number.isFinite(rem) ? Math.max(0, Math.min(DAILY_TICKETS, Math.floor(rem))) : DAILY_TICKETS;
  out.usedToday = Math.max(0, Math.min(DAILY_TICKETS, Math.floor(Number(raw.usedToday) || 0)));
  out.totalUsed = Math.max(0, Math.floor(Number(raw.totalUsed) || 0));
  out.armed = !!raw.armed;
  if (raw.lastResult && typeof raw.lastResult === "object") {
    const k = String(raw.lastResult.kind || "");
    out.lastResult = {
      kind: k === "expedition" ? "expedition" : "run",
      victory: !!raw.lastResult.victory,
      outcome: String(raw.lastResult.outcome || (raw.lastResult.victory ? "victory" : "defeat")),
      shardsBase: Math.max(0, Math.floor(Number(raw.lastResult.shardsBase) || 0)),
      shardsBonus: Math.max(0, Math.floor(Number(raw.lastResult.shardsBonus) || 0)),
      shardTotal: Math.max(0, Math.floor(Number(raw.lastResult.shardTotal) || 0)),
      rewardMultiplier: TICKET_REWARD_MULT,
      heatBonus: TICKET_HEAT_BONUS,
      score: Math.max(0, Math.floor(Number(raw.lastResult.score) || 0)),
      nodesCleared: Math.max(0, Math.floor(Number(raw.lastResult.nodesCleared) || 0)),
      stage: String(raw.lastResult.stage || ""),
      time: Number(raw.lastResult.time) || 0,
    };
  }
  out.updatedAt = Number(raw.updatedAt) || 0;
  if (out.date !== todayKey) {
    out.date = todayKey;
    out.remaining = DAILY_TICKETS;
    out.usedToday = 0;
    out.armed = false;
  }
  return out;
}
export function refreshTicketDay(data, todayKey = localDayKey()) {
  if (!data || typeof data !== "object") return false;
  if (data.date === todayKey) return false;
  data.date = todayKey;
  data.remaining = DAILY_TICKETS;
  data.usedToday = 0;
  data.armed = false;
  data.updatedAt = Date.now();
  return true;
}
export function canArmTicket(data, todayKey = localDayKey()) {
  refreshTicketDay(data, todayKey);
  if (data.armed) return { ok: false, reason: "armed", label: "已指定下一局" };
  if ((Number(data.remaining) || 0) <= 0) return { ok: false, reason: "empty", label: "今日挑战券已用完" };
  return { ok: true, remaining: data.remaining, label: "指定下一局" };
}
export function armTicket(data, todayKey = localDayKey()) {
  const check = canArmTicket(data, todayKey);
  if (!check.ok) return check;
  data.armed = true;
  data.updatedAt = Date.now();
  return { ok: true, armed: true, remaining: data.remaining, rewardMultiplier: TICKET_REWARD_MULT, heatBonus: TICKET_HEAT_BONUS };
}
export function cancelArmTicket(data) {
  if (!data?.armed) return { ok: false, reason: "not_armed" };
  data.armed = false;
  data.updatedAt = Date.now();
  return { ok: true, armed: false, remaining: data.remaining };
}
export function consumeTicketForRun(data, todayKey = localDayKey(), kind = "run") {
  refreshTicketDay(data, todayKey);
  if (!data.armed) return { ok: false, reason: "not_armed" };
  if ((Number(data.remaining) || 0) <= 0) {
    data.armed = false;
    return { ok: false, reason: "empty" };
  }
  data.remaining = Math.max(0, (Number(data.remaining) || 0) - 1);
  data.usedToday = (Number(data.usedToday) || 0) + 1;
  data.totalUsed = (Number(data.totalUsed) || 0) + 1;
  data.armed = false;
  data.updatedAt = Date.now();
  return {
    ok: true, kind, ticketNo: data.usedToday, remaining: data.remaining,
    rewardMultiplier: TICKET_REWARD_MULT, heatBonus: TICKET_HEAT_BONUS,
  };
}
export function finishTicketRun(data, summary) {
  if (!data || typeof data !== "object" || !summary) return { ok: false };
  data.lastResult = {
    kind: summary.kind === "expedition" ? "expedition" : "run",
    victory: !!summary.victory,
    outcome: String(summary.outcome || (summary.victory ? "victory" : "defeat")),
    shardsBase: Math.max(0, Math.floor(Number(summary.shardsBase) || 0)),
    shardsBonus: Math.max(0, Math.floor(Number(summary.shardsBonus) || 0)),
    shardTotal: Math.max(0, Math.floor(Number(summary.shardTotal) || 0)),
    rewardMultiplier: TICKET_REWARD_MULT,
    heatBonus: TICKET_HEAT_BONUS,
    score: Math.max(0, Math.floor(Number(summary.score) || 0)),
    nodesCleared: Math.max(0, Math.floor(Number(summary.nodesCleared) || 0)),
    stage: String(summary.stage || ""),
    time: Date.now(),
  };
  data.updatedAt = Date.now();
  return { ok: true, lastResult: { ...data.lastResult } };
}

export class DoubleTicketStore {
  constructor() {
    this.data = this._load();
  }
  _load() {
    try { return createTicketData(JSON.parse(localStorage.getItem(DOUBLE_TICKET_SAVE_KEY) || "null")); }
    catch { return createTicketData(null); }
  }
  save() {
    try { localStorage.setItem(DOUBLE_TICKET_SAVE_KEY, JSON.stringify(this.data)); } catch {}
  }
  syncDaily(todayKey) {
    const changed = refreshTicketDay(this.data, todayKey);
    if (changed) this.save();
    return changed;
  }
  arm(todayKey) { const r = armTicket(this.data, todayKey); if (r.ok) this.save(); return r; }
  cancel() { const r = cancelArmTicket(this.data); if (r.ok) this.save(); return r; }
  consume(kind = "run", todayKey) { const r = consumeTicketForRun(this.data, todayKey, kind); if (r.ok || r.reason === "empty") this.save(); return r; }
  finish(summary) { const r = finishTicketRun(this.data, summary); if (r.ok) this.save(); return r; }
}
export const doubleTicketStore = new DoubleTicketStore();

const DOUBLE_CSS = `
#double-overlay{position:fixed;inset:0;z-index:101;background:rgba(2,6,14,.86);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:14px;}
#double-overlay.hidden{display:none!important;}
.dt-modal{width:min(900px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:9px;padding:14px 17px;border-radius:18px;background:radial-gradient(circle at 50% 0%,rgba(70,34,8,.5),rgba(8,13,24,.98) 48%,rgba(4,8,16,.99));border:1px solid rgba(245,196,81,.45);box-shadow:0 24px 90px rgba(0,0,0,.65),inset 0 0 0 1px rgba(255,255,255,.03);color:#e8f2ff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.dt-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.dt-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#f5c451;}
.dt-title{margin:2px 0 0;font-size:20px;font-weight:900;}
.dt-head-right{display:flex;align-items:center;gap:7px;margin-left:auto;flex-wrap:wrap;}
.dt-stat{display:flex;align-items:center;gap:5px;padding:6px 10px;border-radius:10px;background:rgba(245,196,81,.1);border:1px solid rgba(245,196,81,.3);font-size:10.5px;color:#ffe6a8;}
.dt-stat b{font:900 14px/1 ui-monospace,Menlo,monospace;color:#fff3c4;}
.dt-x{width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#cfe3ff;font-size:18px;line-height:1;cursor:pointer;}
.dt-tickets{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;}
.dt-ticket{position:relative;display:flex;align-items:center;gap:8px;padding:9px 10px;border-radius:11px;border:1px dashed rgba(255,255,255,.16);background:rgba(7,13,24,.78);min-width:0;opacity:.55;}
.dt-ticket.remaining{border-style:solid;border-color:rgba(245,196,81,.52);background:linear-gradient(135deg,rgba(245,196,81,.16),rgba(125,211,252,.07));opacity:1;}
.dt-ticket.reserved{border-color:#f5c451;box-shadow:0 0 0 1px rgba(245,196,81,.25),inset 0 0 18px rgba(245,196,81,.12);}
.dt-ticket-ic{width:28px;height:28px;flex:0 0 28px;border-radius:8px;display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,255,255,.15);color:#6f86a7;}
.dt-ticket.remaining .dt-ticket-ic{border-color:rgba(245,196,81,.5);color:#f5c451;background:rgba(245,196,81,.12);}
.dt-ticket-ic .ic{width:17px;height:17px;}
.dt-ticket-meta{display:flex;flex-direction:column;gap:1px;min-width:0;}
.dt-ticket-meta b{font-size:11.5px;line-height:1.2;color:#dfeaf8;}
.dt-ticket-meta small{font-size:9px;line-height:1.2;color:#8aa0c0;}
.dt-ticket.remaining .dt-ticket-meta small{color:#f5d06a;}
.dt-state-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 13px;border-radius:11px;border:1px solid rgba(125,211,252,.24);background:rgba(6,12,24,.8);}
.dt-state{flex:1;min-width:0;font-size:11.5px;line-height:1.5;color:#cfe3ff;}
.dt-state.armed{color:#fff3c4;}
.dt-state.active{color:#b8ffd4;}
.dt-state b{color:#fff3c4;}
.dt-actions{display:flex;gap:7px;flex:none;align-items:center;}
.dt-arm{padding:9px 16px;border-radius:10px;border:1px solid rgba(255,209,102,.72);background:linear-gradient(135deg,#f5c451,#ff9f1c);color:#140e04;font-size:12px;font-weight:900;cursor:pointer;white-space:nowrap;}
.dt-arm:hover:not(:disabled){filter:brightness(1.08);}
.dt-arm:disabled{opacity:1;cursor:not-allowed;background:#172033;border-color:rgba(148,163,184,.28);color:#94a3b8;}
.dt-cancel{padding:9px 13px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.04);color:#b9cbe4;font-size:11.5px;font-weight:900;cursor:pointer;}
.dt-rules{padding:9px 11px;border-radius:11px;background:rgba(7,13,24,.7);border:1px solid rgba(255,255,255,.09);font-size:10.5px;line-height:1.6;color:#a9bdd7;}
.dt-rules b{color:#f5d06a;}
.dt-last{padding:8px 11px;border-radius:10px;background:rgba(6,12,24,.7);border:1px dashed rgba(125,211,252,.2);font-size:10.5px;line-height:1.5;color:#9db1cc;}
.dt-last b{color:#eaf6ff;}
.dt-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:10px;color:#7d93b2;}
.dt-foot small{margin-right:auto;}
.dt-close-btn{padding:7px 13px;border-radius:9px;border:1px solid rgba(245,196,81,.36);background:rgba(245,196,81,.12);color:#fff3c4;font-size:11px;font-weight:900;cursor:pointer;}
.dt-hud{position:fixed;top:16px;right:20px;z-index:60;display:none;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:rgba(30,18,4,.92);border:1px solid rgba(245,196,81,.65);color:#ffe6a8;font:900 11px/1.1 ui-monospace,Menlo,monospace;box-shadow:0 6px 20px rgba(0,0,0,.45);pointer-events:none;}
.dt-hud.show{display:flex;}
.dt-hud .ic{width:13px;height:13px;}
`;

export class DoubleTicketMode {
  constructor(game) {
    this.game = game;
    this.store = doubleTicketStore;
    this.overlay = null;
    this.hudEl = null;
    this._from = "stronghold";
    this._lastMessage = "";
    this.activeRun = null;
    this._injectStyles();
    this._mountDom();
    this._bind();
    this._installHooks();
    this.store.syncDaily();
    this._refreshHud();
    if (typeof window !== "undefined") window.__STARBLADE_DOUBLE_TICKET__ = this;
  }
  _injectStyles() {
    if (document.getElementById("double-style")) return;
    const st = document.createElement("style");
    st.id = "double-style";
    st.textContent = DOUBLE_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (!document.getElementById("double-hud")) {
      const hud = document.createElement("div");
      hud.id = "double-hud";
      hud.className = "dt-hud";
      document.body.appendChild(hud);
    }
    this.hudEl = document.getElementById("double-hud");
    if (document.getElementById("double-overlay")) { this.overlay = document.getElementById("double-overlay"); return; }
    const el = document.createElement("div");
    el.id = "double-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="dt-modal">
        <header class="dt-head">
          <div>
            <div class="dt-kicker">每日双倍挑战</div>
            <h2 class="dt-title">双倍挑战券</h2>
          </div>
          <div class="dt-head-right">
            <span class="dt-stat">今日剩余 <b id="double-remaining">3 / 3</b></span>
            <span class="dt-stat" style="border-color:rgba(125,211,252,.3);background:rgba(125,211,252,.08);color:#cfeaff">今日已用 <b id="double-used-today" style="color:#dff6ff">0</b></span>
            <button id="double-close-x" class="dt-x" type="button" title="返回据点">×</button>
          </div>
        </header>
        <div id="double-tickets" class="dt-tickets"></div>
        <div class="dt-state-bar">
          <div id="double-state" class="dt-state"></div>
          <div class="dt-actions">
            <button id="double-arm" class="dt-arm" type="button">指定下一局 · 消耗 1 张</button>
            <button id="double-cancel" class="dt-cancel" type="button" style="display:none">取消指定</button>
          </div>
        </div>
        <div class="dt-rules">
          <b>双倍挑战券规则：</b>每天零点刷新 <b>3 张</b>。指定后，下一局（战役 / 试炼或远征）生效：<b>星尘奖励 ×2</b>（远征建材同样 ×2），同时该局<b>热度 +3</b>（计入深渊热度与加成），并在结算后记录于下方；未开局前可随时取消指定。
        </div>
        <div id="double-last" class="dt-last"></div>
        <div class="dt-foot">
          <small>每日 3 张不累积 · 指定一局后自动消耗 · Esc 返回据点</small>
          <button id="double-close-btn" class="dt-close-btn" type="button">关闭双倍挑战券</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      if (e.target?.closest?.("#double-arm")) { this.arm(); return; }
      if (e.target?.closest?.("#double-cancel")) { this.cancel(); return; }
      if (e.target?.closest?.("#double-close-x") || e.target?.closest?.("#double-close-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
      else if (e.code === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }
  _installHooks() {
    const g = this.game;
    const meta = g?.meta;
    if (meta && !meta.__sbDoubleShardsWrapped) {
      meta.__sbDoubleShardsWrapped = true;
      const origAdd = meta.addShards.bind(meta);
      meta.addShards = (n) => {
        const num = Number(n) || 0;
        if (this.activeRun?.kind === "run" && num > 0) {
          this.activeRun.shardsBase += num;
          this.activeRun.shardsBonus += num;
          g.runShards = (Number(g.runShards) || 0) + num;
          origAdd(num * TICKET_REWARD_MULT);
          this._refreshHud();
          if (this.isOpen()) this.render();
          return;
        }
        return origAdd(n);
      };
    }
    if (g?.ui && !g.ui.__sbDoubleShowEndWrapped) {
      g.ui.__sbDoubleShowEndWrapped = true;
      const origShowEnd = g.ui.showEnd.bind(g.ui);
      g.ui.showEnd = (win, sum) => {
        const out = origShowEnd(win, sum);
        if (this.activeRun?.kind === "run") {
          this._finishRun({ victory: !!win, score: Number(sum?.score) || 0, stage: String(sum?.stage || ""), runKind: this.activeRun.runKind });
        }
        return out;
      };
    }
    g?.events?.on?.("start", info => this._onGameStart(info));
    g?.events?.on?.("title", () => {
      this.store.syncDaily();
      if (this.activeRun) this._finalizeActiveRun({ outcome: "aborted" });
      this._refreshHud();
      if (this.isOpen()) this.render();
    });
    window.addEventListener("starblade:expedition-start", e => this._onExpeditionStart(e.detail?.seed));
    window.addEventListener("starblade:expedition-finish", e => this._onExpeditionFinish(e.detail?.result));
  }
  _setHeatBonus(n) {
    const heat = window.__STARBLADE_HEAT__;
    if (!heat) return;
    if (n > 0) heat.setTemporaryHeat?.(n);
    else heat.clearTemporaryHeat?.();
  }
  _onGameStart(info) {
    this.store.syncDaily();
    if (this.activeRun) return;
    if (info?.kind === "sandbox" || this.game?.sandbox) return;
    if (!this.store.data.armed) return;
    const c = this.store.consume("run");
    if (!c.ok) { this._refreshHud(); if (this.isOpen()) this.render(); return; }
    this.activeRun = { kind: "run", runKind: info?.kind || "campaign", startedAt: Date.now(), shardsBase: 0, shardsBonus: 0, seed: null };
    this._setHeatBonus(TICKET_HEAT_BONUS);
    this._refreshHud();
    this.game?.ui?.syncMeta?.(this.game.meta);
    this.game?.ui?.showToast?.("双倍挑战券生效", `本局星尘奖励 ×2 · 热度 +${TICKET_HEAT_BONUS} · 今日剩余 ${c.remaining} 张`, "#f5c451");
    if (this.isOpen()) this.render();
  }
  _onExpeditionStart(seed) {
    this.store.syncDaily();
    if (this.activeRun?.kind === "expedition") this._finalizeActiveRun({ outcome: "aborted" });
    if (this.activeRun) return;
    if (!this.store.data.armed) return;
    const c = this.store.consume("expedition");
    if (!c.ok) { this._refreshHud(); if (this.isOpen()) this.render(); return; }
    this.activeRun = { kind: "expedition", startedAt: Date.now(), shardsBase: 0, shardsBonus: 0, seed };
    this._setHeatBonus(TICKET_HEAT_BONUS);
    this._refreshHud();
    this.game?.ui?.showToast?.("双倍挑战券生效", `本次远征星尘与建材 ×2 · 热度 +${TICKET_HEAT_BONUS} · 今日剩余 ${c.remaining} 张`, "#f5c451");
    if (this.isOpen()) this.render();
  }
  applyExpeditionBonus(result) {
    if (!result || this.activeRun?.kind !== "expedition") return null;
    const base = Math.max(0, Math.floor(Number(result.shardTotal) || 0));
    result.doubleTicket = true;
    result.baseShardTotal = base;
    result.shardTotal = base * TICKET_REWARD_MULT;
    result.heatBonus = TICKET_HEAT_BONUS;
    result.rewardMultiplier = TICKET_REWARD_MULT;
    this.activeRun.shardsBase = base;
    this.activeRun.shardsBonus = base;
    return { baseShardTotal: base, bonusShards: base, heatBonus: TICKET_HEAT_BONUS, rewardMultiplier: TICKET_REWARD_MULT };
  }
  _onExpeditionFinish(result) {
    if (!result || this.activeRun?.kind !== "expedition") return;
    const base = Number.isFinite(Number(result.baseShardTotal)) ? Number(result.baseShardTotal) : (Number(result.shardTotal) || 0);
    const total = Number(result.shardTotal) || 0;
    this._finalizeActiveRun({
      kind: "expedition", outcome: result.victory ? "victory" : "defeat", victory: !!result.victory,
      nodesCleared: result.nodesCleared || 0, shardsBase: base, shardsBonus: Math.max(0, total - base), shardTotal: total,
      rewardMultiplier: TICKET_REWARD_MULT, heatBonus: TICKET_HEAT_BONUS,
    });
  }
  _finishRun({ victory, score, stage, runKind }) {
    if (!this.activeRun || this.activeRun.kind !== "run") return;
    const base = this.activeRun.shardsBase || 0;
    const bonus = this.activeRun.shardsBonus || 0;
    this._finalizeActiveRun({
      kind: "run", outcome: victory ? "victory" : "defeat", victory: !!victory,
      score, stage, runKind, shardsBase: base, shardsBonus: bonus, shardTotal: base + bonus,
      rewardMultiplier: TICKET_REWARD_MULT, heatBonus: TICKET_HEAT_BONUS,
    });
  }
  _finalizeActiveRun(summary) {
    const active = this.activeRun;
    this.activeRun = null;
    const data = summary?.kind ? summary : { kind: active?.kind || "run", ...(summary || {}) };
    const base = Math.max(0, Math.floor(Number(data.shardsBase) || 0));
    const bonus = Math.max(0, Math.floor(Number(data.shardsBonus) || 0));
    if (!data.shardTotal && base + bonus > 0) data.shardTotal = base + bonus;
    if (!data.outcome) data.outcome = data.victory ? "victory" : "aborted";
    const res = this.store.finish(data);
    this._setHeatBonus(0);
    this._refreshHud();
    this.game?.ui?.syncMeta?.(this.game.meta);
    if (data.outcome !== "aborted") {
      const kindName = data.kind === "expedition" ? "远征" : "挑战";
      this.game?.ui?.showToast?.(
        "双倍挑战券结算",
        `${kindName}奖励 ×${TICKET_REWARD_MULT}${bonus ? `（额外 +${bonus} ✦）` : ""} · 热度 +${TICKET_HEAT_BONUS}`,
        "#f5c451",
      );
    }
    if (this.isOpen()) this.render();
    return res;
  }
  _refreshHud() {
    if (!this.hudEl) return;
    const active = this.activeRun;
    if (active) {
      const label = active.kind === "expedition"
        ? `双倍挑战券 · 远征奖励 ×${TICKET_REWARD_MULT} · 热度 +${TICKET_HEAT_BONUS}`
        : `双倍挑战券 · 星尘 ×${TICKET_REWARD_MULT} · 热度 +${TICKET_HEAT_BONUS}`;
      this.hudEl.innerHTML = `${iconSvg("comet")}<span>${label}</span>`;
      this.hudEl.classList.add("show");
    } else if (this.store.data.armed) {
      this.hudEl.innerHTML = `${iconSvg("comet")}<span>双倍挑战券已指定下一局 · 奖励 ×${TICKET_REWARD_MULT} · 热度 +${TICKET_HEAT_BONUS}</span>`;
      this.hudEl.classList.add("show");
    } else {
      this.hudEl.classList.remove("show");
      this.hudEl.innerHTML = "";
    }
  }
  syncDaily(dayKey) {
    const changed = this.store.syncDaily(dayKey);
    this._refreshHud();
    if (this.isOpen()) this.render();
    return changed;
  }
  arm() {
    this.store.syncDaily();
    const res = this.store.arm();
    if (res.ok) {
      this._lastMessage = "已指定下一局：奖励 ×2 · 热度 +3，开局时自动消耗 1 张。";
      this.game?.audio?.playPickup?.(true);
    } else {
      this._lastMessage = res.label || res.reason;
      this.game?.audio?.playWarning?.();
    }
    this._refreshHud();
    this.render();
    return res;
  }
  cancel() {
    const res = this.store.cancel();
    if (res.ok) {
      this._lastMessage = "已取消指定，挑战券退回今日剩余。";
      this.game?.audio?.playPickup?.(false);
    }
    this._refreshHud();
    this.render();
    return res;
  }
  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open(from) {
    const shOpen = !document.getElementById("stronghold-overlay")?.classList.contains("hidden");
    const armOpen = !document.getElementById("armory-overlay")?.classList.contains("hidden");
    this._from = from || (shOpen ? "stronghold" : armOpen ? "armory" : "title");
    this.store.syncDaily();
    document.getElementById("title-overlay")?.classList.add("hidden");
    document.getElementById("armory-overlay")?.classList.add("hidden");
    document.getElementById("expedition-overlay")?.classList.add("hidden");
    document.getElementById("stronghold-overlay")?.classList.add("hidden");
    document.getElementById("fishing-overlay")?.classList.add("hidden");
    document.getElementById("showroom-overlay")?.classList.add("hidden");
    document.getElementById("crafting-overlay")?.classList.add("hidden");
    this.overlay?.classList.remove("hidden");
    this.render();
    return this.store.data;
  }
  close() {
    this.overlay?.classList.add("hidden");
    if (this._from === "stronghold") {
      document.getElementById("stronghold-overlay")?.classList.remove("hidden");
      window.__STARBLADE_STRONGHOLD__?.render?.();
    } else if (this._from === "armory") {
      document.getElementById("title-overlay")?.classList.remove("hidden");
      document.getElementById("armory-overlay")?.classList.remove("hidden");
    } else {
      document.getElementById("title-overlay")?.classList.remove("hidden");
    }
  }
  render() {
    if (!this.overlay) return;
    const $ = id => this.overlay.querySelector("#" + id);
    const d = this.store.data;
    this.store.syncDaily();
    $("double-remaining").textContent = `${d.remaining} / ${DAILY_TICKETS}`;
    $("double-used-today").textContent = String(d.usedToday || 0);
    const active = this.activeRun;
    const reserved = !!d.armed && !active;
    $("double-tickets").innerHTML = [1, 2, 3].map(i => {
      const remaining = i <= d.remaining;
      const isReserved = reserved && i === d.remaining;
      return `<div class="dt-ticket ${remaining ? "remaining" : ""} ${isReserved ? "reserved" : ""}" data-double-ticket="${i}">
        <span class="dt-ticket-ic">${iconSvg("comet")}</span>
        <span class="dt-ticket-meta"><b>第 ${i} 张挑战券</b><small>${remaining ? (isReserved ? "已指定下一局" : "可用 · 奖励 ×2 热度 +3") : "今日已使用"}</small></span>
      </div>`;
    }).join("");
    const stateEl = $("double-state");
    stateEl.className = `dt-state ${active ? "active" : reserved ? "armed" : ""}`;
    if (active) {
      stateEl.innerHTML = `<b>本局已生效：</b>${active.kind === "expedition" ? "本次远征星尘与建材奖励 ×2" : "本局星尘奖励 ×2"} · <b>热度 +${TICKET_HEAT_BONUS}</b>（结算后写入记录）`;
    } else if (reserved) {
      stateEl.innerHTML = `<b>已指定下一局：</b>奖励 ×2 · 热度 +${TICKET_HEAT_BONUS}。开局时自动消耗 1 张挑战券；未开局前可取消。`;
    } else if (d.remaining > 0) {
      stateEl.innerHTML = `<b>尚未指定：</b>点击右侧按钮指定下一局战役 / 试炼或远征，让奖励翻倍并获得热度 +${TICKET_HEAT_BONUS}。`;
    } else {
      stateEl.innerHTML = `<b>今日三张挑战券已用完：</b>明日零点自动刷新。`;
    }
    const armBtn = $("double-arm"), cancelBtn = $("double-cancel");
    if (active) {
      armBtn.disabled = true; armBtn.textContent = "本局双倍奖励生效中";
      cancelBtn.style.display = "none";
    } else if (reserved) {
      armBtn.disabled = true; armBtn.textContent = "已指定 · 等待开局";
      cancelBtn.style.display = "";
    } else if (d.remaining <= 0) {
      armBtn.disabled = true; armBtn.textContent = "今日挑战券已用完";
      cancelBtn.style.display = "none";
    } else {
      armBtn.disabled = false; armBtn.textContent = "指定下一局 · 消耗 1 张";
      cancelBtn.style.display = "none";
    }
    const last = d.lastResult;
    $("double-last").innerHTML = last
      ? `<b>上次指定：</b>${last.kind === "expedition" ? `远征 ${last.nodesCleared} 节点` : `战役 / 试炼${last.stage ? " · " + last.stage : ""}`} · ${last.outcome === "aborted" ? "未结算中止" : last.victory ? "胜利" : "结束"} · 星尘 +<b>${last.shardTotal}</b>（翻倍额外 +${last.shardsBonus}）· 热度 +${last.heatBonus}${last.kind === "expedition" ? " · 建材 ×2" : ""}`
      : `<b>上次指定：</b>尚无记录：指定一局并完成结算后，这里会记下双倍奖励与热度 +3。`;
    if (this._lastMessage) $("double-last").innerHTML += `<br><span style="color:#f5d06a">${this._lastMessage}</span>`;
  }
}
