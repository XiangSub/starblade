// V0165 陈列室：击败的 Boss 和完成的挑战变成实体展品，摆进攻克与荣耀展厅。
import { iconSvg } from "./icons.js";
import { registry } from "./registry.js";

export const SHOWROOM_SAVE_KEY = "starblade_showroom_v1";

export const BOSS_EXHIBITS = Object.freeze(registry.bosses.all.map(b => Object.freeze({
  id: b.id, name: b.name || b.id, title: b.title || b.tag || "", color: b.color || "#7dd3fc",
  icon: b.isLord || b.isBoss ? (b.id.includes("ice") || b.id.includes("mirror") ? "frost" : b.id.includes("clock") || b.id.includes("forge") ? "heavy" : b.id.includes("power") || b.id.includes("airship") ? "lightning" : "nova") : "heavy",
  kind: b.isLord ? "领主" : "首领",
})));
export const BOSS_EXHIBIT_BY_ID = Object.freeze(Object.fromEntries(BOSS_EXHIBITS.map(b => [b.id, b])));
export const BOSS_EXHIBIT_IDS = Object.freeze(BOSS_EXHIBITS.map(b => b.id));

export const SHOWROOM_CHALLENGES = Object.freeze([
  { id: "expedition_clear", name: "归航信标", icon: "comet", color: "#f5c451", desc: "完成一次二十节点远征并抵达归航信标" },
  { id: "stronghold_max", name: "满编据点", icon: "heavy", color: "#f5c451", desc: "工坊、医疗舱、雷达站全部升到 3 级" },
  { id: "fishing_relic", name: "冰湖遗物", icon: "frost", color: "#c084fc", desc: "在冰湖垂钓中钓起任意一件遗物" },
  { id: "fishing_bonk", name: "怪鱼克星", icon: "clash", color: "#ff5a78", desc: "在冰湖垂钓中敲晕一条怪鱼" },
  { id: "survivors_all", name: "一个都不能少", icon: "heart", color: "#7dffb4", desc: "把六名幸存者全部救回据点" },
  { id: "campaign_clear", name: "星渊破局", icon: "nova", color: "#7dd3fc", desc: "通关快速试炼第 10 关" },
]);
export const SHOWROOM_CHALLENGE_BY_ID = Object.freeze(Object.fromEntries(SHOWROOM_CHALLENGES.map(c => [c.id, c])));
export const SHOWROOM_CHALLENGE_IDS = Object.freeze(SHOWROOM_CHALLENGES.map(c => c.id));

export function createShowroomData(raw) {
  const out = { bosses: {}, challenges: {}, defeatedTotal: 0, challengesTotal: 0, updatedAt: 0 };
  if (!raw || typeof raw !== "object") return out;
  if (raw.bosses && typeof raw.bosses === "object") {
    for (const [id, v] of Object.entries(raw.bosses)) {
      if (!BOSS_EXHIBIT_BY_ID[id] || !v || typeof v !== "object") continue;
      const kills = Math.max(1, Math.floor(Number(v.kills) || 1));
      out.bosses[id] = {
        id, kills, firstAt: Number(v.firstAt) || 0, lastAt: Number(v.lastAt) || 0,
        color: String(v.color || BOSS_EXHIBIT_BY_ID[id].color),
      };
    }
  }
  if (raw.challenges && typeof raw.challenges === "object") {
    for (const [id, v] of Object.entries(raw.challenges)) {
      if (!SHOWROOM_CHALLENGE_BY_ID[id] || !v) continue;
      out.challenges[id] = {
        id, times: Math.max(1, Math.floor(Number(v.times) || 1)),
        firstAt: Number(v.firstAt) || 0, lastAt: Number(v.lastAt) || 0,
      };
    }
  }
  out.defeatedTotal = Object.values(out.bosses).reduce((a, b) => a + (Number(b.kills) || 0), 0);
  out.challengesTotal = Object.values(out.challenges).reduce((a, b) => a + (Number(b.times) || 0), 0);
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}

export function recordShowroomBoss(data, bossId, info = {}) {
  const next = data && typeof data === "object" ? data : {};
  next.bosses ||= {};
  next.challenges ||= {};
  const def = BOSS_EXHIBIT_BY_ID[bossId];
  if (!def) return { ok: false, reason: "unknown_boss" };
  const now = Number(info.time) || Date.now();
  const prev = next.bosses[bossId];
  const first = !prev;
  next.bosses[bossId] = {
    id: bossId,
    kills: (Number(prev?.kills) || 0) + 1,
    firstAt: prev?.firstAt || now,
    lastAt: now,
    color: String(info.color || def.color),
  };
  next.defeatedTotal = Object.values(next.bosses).reduce((a, b) => a + (Number(b.kills) || 0), 0);
  next.updatedAt = now;
  return { ok: true, id: bossId, newExhibit: first, kills: next.bosses[bossId].kills };
}

export function recordShowroomChallenge(data, challengeId, time = Date.now()) {
  const next = data && typeof data === "object" ? data : {};
  next.bosses ||= {};
  next.challenges ||= {};
  if (!SHOWROOM_CHALLENGE_BY_ID[challengeId]) return { ok: false, reason: "unknown_challenge" };
  const prev = next.challenges[challengeId];
  const first = !prev;
  next.challenges[challengeId] = {
    id: challengeId,
    times: (Number(prev?.times) || 0) + 1,
    firstAt: prev?.firstAt || time,
    lastAt: time,
  };
  next.challengesTotal = Object.values(next.challenges).reduce((a, b) => a + (Number(b.times) || 0), 0);
  next.updatedAt = time;
  return { ok: true, id: challengeId, newExhibit: first, times: next.challenges[challengeId].times };
}

export function showroomCounts(data) {
  return {
    bosses: Object.keys(data?.bosses || {}).length,
    bossesMax: BOSS_EXHIBITS.length,
    challenges: Object.keys(data?.challenges || {}).length,
    challengesMax: SHOWROOM_CHALLENGES.length,
    total: Object.keys(data?.bosses || {}).length + Object.keys(data?.challenges || {}).length,
  };
}

export class ShowroomStore {
  constructor() {
    this.listeners = new Set();
    this.data = this._load();
  }
  _load() {
    try { return createShowroomData(JSON.parse(localStorage.getItem(SHOWROOM_SAVE_KEY) || "null")); }
    catch { return createShowroomData(null); }
  }
  save() {
    try { localStorage.setItem(SHOWROOM_SAVE_KEY, JSON.stringify(this.data)); } catch {}
    for (const fn of this.listeners) fn(this.data);
  }
  recordBoss(bossId, time) { const res = recordShowroomBoss(this.data, bossId, { time }); if (res.ok) this.save(); return res; }
  recordChallenge(id, time) {
    if (this.data.challenges?.[id]) { // 已展示过也记录次数，但保持首次时间
      const res = recordShowroomChallenge(this.data, id, time); this.save(); return res;
    }
    const res = recordShowroomChallenge(this.data, id, time);
    if (res.ok) this.save();
    return res;
  }
  counts() { return showroomCounts(this.data); }
}
export const showroomStore = new ShowroomStore();

const SHOW_CSS = `
#showroom-overlay{position:fixed;inset:0;z-index:99;background:rgba(2,6,14,.86);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:14px;}
#showroom-overlay.hidden{display:none!important;}
.show-modal{width:min(1100px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:9px;padding:14px 17px;border-radius:18px;background:radial-gradient(circle at 50% 0%,rgba(42,32,12,.55),rgba(7,12,22,.98) 46%,rgba(4,8,16,.99));border:1px solid rgba(245,196,81,.4);box-shadow:0 24px 90px rgba(0,0,0,.65),inset 0 0 0 1px rgba(255,255,255,.03);color:#e8f2ff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.show-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.show-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#f5c451;}
.show-title{margin:2px 0 0;font-size:20px;font-weight:900;}
.show-head-right{display:flex;align-items:center;gap:7px;margin-left:auto;flex-wrap:wrap;}
.show-stat{display:flex;align-items:center;gap:5px;padding:6px 10px;border-radius:10px;background:rgba(245,196,81,.09);border:1px solid rgba(245,196,81,.26);font-size:10.5px;color:#ffe6a8;}
.show-stat b{font:900 14px/1 ui-monospace,Menlo,monospace;color:#fff3c4;}
.show-x{width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#cfe3ff;font-size:18px;line-height:1;cursor:pointer;}
.show-section-title{display:flex;align-items:center;justify-content:space-between;font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.2px;color:#d9b86a;margin-top:1px;}
.show-section-title small{font-weight:700;color:#7d93b2;letter-spacing:0;}
.show-boss-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;overflow-y:scroll;max-height:244px;padding:2px 8px 14px 2px;mask-image:linear-gradient(180deg,#000 0%,#000 88%,transparent 100%);}
.show-boss-grid::-webkit-scrollbar{width:7px;}
.show-boss-grid::-webkit-scrollbar-track{background:rgba(255,255,255,.07);border-radius:99px;}
.show-boss-grid::-webkit-scrollbar-thumb{background:rgba(245,196,81,.72);border-radius:99px;}
.show-pedestal{position:relative;padding:7px 6px 6px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:linear-gradient(180deg,rgba(12,20,35,.9),rgba(6,11,22,.94));min-width:0;min-height:70px;display:flex;flex-direction:column;align-items:center;gap:3px;text-align:center;overflow:hidden;}
.show-pedestal::after{content:"";position:absolute;left:14%;right:14%;bottom:5px;height:7px;border-radius:50%;background:radial-gradient(ellipse at center,rgba(125,211,252,.22),transparent 72%);pointer-events:none;}
.show-pedestal.owned{border-color:color-mix(in srgb,var(--bc,#f5c451) 55%,transparent);background:linear-gradient(180deg,color-mix(in srgb,var(--bc,#f5c451) 16%,rgba(8,14,24,.95)),rgba(5,9,18,.96));box-shadow:inset 0 0 22px color-mix(in srgb,var(--bc,#f5c451) 12%,transparent);}
.show-pedestal .show-figure{position:relative;width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;border:1px solid color-mix(in srgb,var(--bc,#f5c451) 50%,transparent);background:color-mix(in srgb,var(--bc,#f5c451) 14%,rgba(8,14,24,.9));color:var(--bc,#f5c451);z-index:1;}
.show-pedestal:not(.owned) .show-figure{border-style:dashed;border-color:rgba(148,163,184,.34);background:rgba(148,163,184,.08);color:#8aa2c2;}
.show-pedestal .show-figure .ic{width:20px;height:20px;}
.show-pedestal .show-figure::after{content:"";position:absolute;left:6px;right:6px;bottom:-6px;height:4px;border-radius:50%;background:var(--bc,#f5c451);opacity:.5;filter:blur(2px);}
.show-pedestal .show-name{font-size:10.5px;font-weight:900;line-height:1.2;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#dfeaf8;z-index:1;}
.show-pedestal:not(.owned) .show-name{color:#a8bdd8;}
.show-pedestal .show-sub{font-size:8.8px;line-height:1.2;color:#9bb2d0;z-index:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;}
.show-pedestal.owned .show-sub{color:color-mix(in srgb,var(--bc,#f5c451) 70%,#eaf6ff);}
.show-challenge-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;}
.show-challenge{position:relative;display:flex;gap:7px;align-items:flex-start;padding:8px 9px;border-radius:11px;border:1px dashed rgba(148,163,184,.28);background:rgba(11,19,34,.84);min-width:0;}
.show-challenge.done{border-style:solid;border-color:color-mix(in srgb,var(--cc,#f5c451) 55%,transparent);background:linear-gradient(135deg,color-mix(in srgb,var(--cc,#f5c451) 14%,rgba(8,14,24,.94)),rgba(5,9,18,.94));}
.show-challenge .show-cic{width:28px;height:28px;flex:0 0 28px;border-radius:8px;display:flex;align-items:center;justify-content:center;border:1px solid rgba(148,163,184,.3);color:#8aa2c2;background:rgba(148,163,184,.08);}
.show-challenge.done .show-cic{color:var(--cc,#f5c451);border-color:color-mix(in srgb,var(--cc,#f5c451) 50%,transparent);background:color-mix(in srgb,var(--cc,#f5c451) 14%,rgba(8,14,24,.9));}
.show-challenge .show-cic .ic{width:17px;height:17px;}
.show-cbody{display:flex;flex-direction:column;gap:2px;min-width:0;}
.show-cname{font-size:11.5px;font-weight:900;line-height:1.2;color:#b8cde6;display:flex;align-items:center;gap:5px;flex-wrap:wrap;}
.show-challenge.done .show-cname{color:#fff7dc;}
.show-ctag{font:900 8.5px/1 ui-monospace,Menlo,monospace;letter-spacing:.4px;padding:2px 5px;border-radius:999px;background:rgba(148,163,184,.14);color:#9bb2d0;}
.show-challenge.done .show-ctag{background:color-mix(in srgb,var(--cc,#f5c451) 18%,transparent);color:var(--cc,#f5c451);}
.show-cdesc{font-size:9.5px;line-height:1.38;color:#98afc9;}
.show-challenge.done .show-cdesc{color:#b9cbe4;}
.show-empty{padding:10px 12px;border-radius:11px;border:1px dashed rgba(245,196,81,.3);background:rgba(245,196,81,.05);font-size:11px;color:#d9c48f;text-align:center;}
.show-empty.hidden{display:none;}
.show-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:10px;color:#7d93b2;}
.show-foot small{margin-right:auto;}
.show-close-btn{padding:7px 13px;border-radius:9px;border:1px solid rgba(245,196,81,.38);background:rgba(245,196,81,.13);color:#fff3c4;font-size:11px;font-weight:900;cursor:pointer;}
@media (max-width:900px){.show-boss-grid{grid-template-columns:repeat(3,minmax(0,1fr));}.show-challenge-grid{grid-template-columns:1fr;}}
`;

export class ShowroomMode {
  constructor(game) {
    this.game = game;
    this.store = showroomStore;
    this.overlay = null;
    this._from = "stronghold";
    this._injectStyles();
    this._mountDom();
    this._bind();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_SHOWROOM__ = this;
  }
  _injectStyles() {
    if (document.getElementById("showroom-style")) return;
    const st = document.createElement("style");
    st.id = "showroom-style";
    st.textContent = SHOW_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (document.getElementById("showroom-overlay")) { this.overlay = document.getElementById("showroom-overlay"); return; }
    const el = document.createElement("div");
    el.id = "showroom-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="show-modal">
        <header class="show-head">
          <div>
            <div class="show-kicker">战利品陈列室</div>
            <h2 class="show-title">裂渊陈列室</h2>
          </div>
          <div class="show-head-right">
            <span class="show-stat">首领展品 <b id="show-boss-count">0 / 20</b></span>
            <span class="show-stat" style="border-color:rgba(125,211,252,.3);background:rgba(125,211,252,.08);color:#cfeaff">挑战展品 <b id="show-challenge-count" style="color:#dff6ff">0 / 6</b></span>
            <button id="show-close-x" class="show-x" type="button" title="返回据点">×</button>
          </div>
        </header>
        <div class="show-section-title"><span>首领展厅</span><small>击败首领会化作实体展品（可向下滚动查看全部 20 展位）</small></div>
        <div id="show-boss-grid" class="show-boss-grid"></div>
        <div class="show-section-title"><span>挑战荣誉墙</span><small>完成挑战后铸成荣誉展牌</small></div>
        <div id="show-challenge-grid" class="show-challenge-grid"></div>
        <div id="show-empty" class="show-empty">陈列室空空如也：击败首领或完成挑战，这里就会摆上实体展品。</div>
        <div class="show-foot">
          <small style="color:#9bb2d0">展品永久保存在据点陈列室 · [ESC] 返回据点</small>
          <button id="show-close-btn" class="show-close-btn" type="button">关闭陈列室</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      if (e.target?.closest?.("#show-close-x") || e.target?.closest?.("#show-close-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
      else if (e.code === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }
  _hookGame() {
    const g = this.game;
    if (g?.events && !g.__SB_SHOWROOM_HOOKED__) {
      g.__SB_SHOWROOM_HOOKED__ = true;
      g.events.on("kill", ({ enemy }) => {
        if (!enemy) return;
        if (!enemy.isBoss && !enemy.isLord && !BOSS_EXHIBIT_BY_ID[enemy.type]) return;
        const id = enemy.type && BOSS_EXHIBIT_BY_ID[enemy.type] ? enemy.type : (enemy.isLord || enemy.isBoss ? "boss" : null);
        if (id) this.recordBoss(id);
      });
      g.events.on("clear", ({ stage, endless } = {}) => {
        if (!endless && typeof stage === "number" && stage >= 9) this.recordChallenge("campaign_clear");
      });
    }
    window.addEventListener("starblade:expedition-finish", e => {
      if (e.detail?.result?.victory) this.recordChallenge("expedition_clear");
    });
    window.addEventListener("starblade:stronghold-upgrade", e => {
      const lv = e.detail?.levels || window.__STARBLADE_STRONGHOLD__?.store?.data?.levels;
      if (lv && lv.workshop >= 3 && lv.medbay >= 3 && lv.radar >= 3) this.recordChallenge("stronghold_max");
    });
    window.addEventListener("starblade:fishing-catch", e => {
      const kind = e.detail?.kind;
      if (kind === "relic") this.recordChallenge("fishing_relic");
      else if (kind === "monster_bonked") this.recordChallenge("fishing_bonk");
    });
    window.addEventListener("starblade:survivor-rescued", () => {
      const sh = window.__STARBLADE_STRONGHOLD__;
      if (sh?.store?.survivorCount?.() >= 6) this.recordChallenge("survivors_all");
    });
  }
  syncFromState() {
    const sh = window.__STARBLADE_STRONGHOLD__;
    if (sh?.store) {
      const lv = sh.store.data.levels || {};
      if (lv.workshop >= 3 && lv.medbay >= 3 && lv.radar >= 3) this.recordChallenge("stronghold_max");
      if (sh.store.survivorCount?.() >= 6) this.recordChallenge("survivors_all");
    }
  }
  recordBoss(id, time) {
    const res = this.store.recordBoss(id, time);
    if (res.ok) {
      if (res.newExhibit) this.game.audio?.playSynergy?.();
      if (this.isOpen()) this.render();
    }
    return res;
  }
  recordChallenge(id, time) {
    const res = this.store.recordChallenge(id, time);
    if (res.ok && res.newExhibit) {
      this.game.audio?.playSynergy?.();
      if (this.isOpen()) this.render();
    }
    return res;
  }
  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open(from) {
    const shOpen = !document.getElementById("stronghold-overlay")?.classList.contains("hidden");
    const armOpen = !document.getElementById("armory-overlay")?.classList.contains("hidden");
    this._from = from || (shOpen ? "stronghold" : armOpen ? "armory" : "title");
    document.getElementById("title-overlay")?.classList.add("hidden");
    document.getElementById("armory-overlay")?.classList.add("hidden");
    document.getElementById("expedition-overlay")?.classList.add("hidden");
    document.getElementById("stronghold-overlay")?.classList.add("hidden");
    document.getElementById("fishing-overlay")?.classList.add("hidden");
    this.overlay?.classList.remove("hidden");
    this.syncFromState();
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
    const counts = showroomCounts(d);
    $("show-boss-count").textContent = `${counts.bosses} / ${counts.bossesMax}`;
    $("show-challenge-count").textContent = `${counts.challenges} / ${counts.challengesMax}`;
    $("show-boss-grid").innerHTML = BOSS_EXHIBITS.map(b => {
      const owned = d.bosses?.[b.id];
      return `<div class="show-pedestal ${owned ? "owned" : ""}" data-show-boss="${b.id}" style="--bc:${b.color}" title="${b.name} · ${b.title || b.kind}">
        <span class="show-figure">${iconSvg(b.icon)}</span>
        <span class="show-name">${owned ? b.name : "？？？"}</span>
        <span class="show-sub">${owned ? `击败 ×${owned.kills}` : `${b.kind} · 未击败`}</span>
      </div>`;
    }).join("");
    $("show-challenge-grid").innerHTML = SHOWROOM_CHALLENGES.map(c => {
      const done = d.challenges?.[c.id];
      return `<div class="show-challenge ${done ? "done" : ""}" data-show-challenge="${c.id}" style="--cc:${c.color}">
        <span class="show-cic">${iconSvg(c.icon)}</span>
        <span class="show-cbody">
          <span class="show-cname">${c.name}<span class="show-ctag">${done ? `已完成 ×${done.times}` : "未完成"}</span></span>
          <span class="show-cdesc">${c.desc}</span>
        </span>
      </div>`;
    }).join("");
    $("show-empty").classList.toggle("hidden", counts.total > 0);
  }
}
