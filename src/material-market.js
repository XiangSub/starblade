// V0269 材料行情：每日确定性生成熔铸材料与冰海材料的当日价格行情（含暴涨热销与 7 日走势图），支持将多余材料按当日价格兑换星尘或据点建材！
import { iconSvg } from "./icons.js";
import { FORGE_MATERIALS, FOUNDRY_SAVE_KEY, foundryStore } from "./foundry.js";
import { CRAFTING_SAVE_KEY, ICE_MATERIALS, craftingStore } from "./crafting.js";
import { STRONGHOLD_SAVE_KEY, strongholdStore } from "./stronghold.js";
import { getDailyDateKey } from "./daily-weapon.js";

export const MARKET_SAVE_KEY = "starblade_material_market_v1";

const BASE_PRICES = Object.freeze({
  // 6 熔铸材料
  slag_iron: 8, cinder_coal: 9, quench_oil: 18, molten_core: 22, titan_rivet: 38, dragon_ember: 46,
  // 12 冰海材料
  frost_wood: 6, ice_salt: 6, snow_cotton: 7, cold_iron: 8, ice_gel: 8, wreck_nail: 7,
  whale_bone: 15, deep_scale: 16, aurora_sand: 18, relic_gear: 19, star_ore: 34, frozen_pearl: 36,
});

export const MARKET_CATALOG = Object.freeze([
  ...FORGE_MATERIALS.map(m => ({ ...m, source: "forge", sourceName: "熔铸材料", basePrice: BASE_PRICES[m.id] || 10 })),
  ...ICE_MATERIALS.map(m => ({ ...m, source: "ice", sourceName: "冰海材料", basePrice: BASE_PRICES[m.id] || 8 })),
]);
export const MARKET_ITEM_BY_ID = Object.freeze(Object.fromEntries(MARKET_CATALOG.map(m => [m.id, m])));

function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shiftDateKey(dateKey, deltaDays) {
  const [y, m, d] = String(dateKey).split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function rawMultForDateItem(dateKey, itemId, isHot, isDip) {
  const rng = mulberry32(hashStr(`STARBLADE_MKT_V1::${dateKey}::${itemId}`));
  const r = rng();
  if (isHot) return +(1.55 + r * 0.30).toFixed(2); // +55% .. +85%
  if (isDip) return +(0.65 + r * 0.14).toFixed(2); // -35% .. -21%
  return +(0.82 + r * 0.44).toFixed(2);            // -18% .. +26%
}

export function buildDailyMarket(dateKey = getDailyDateKey()) {
  const key = String(dateKey || getDailyDateKey()).slice(0, 10);
  const dayRng = mulberry32(hashStr(`STARBLADE_MKT_DAY_V1::${key}`));

  // Pick 1 hot Forge material + 1 hot Ice material (so both tabs always have a headline surge!)
  const forgeHot = FORGE_MATERIALS[Math.floor(dayRng() * FORGE_MATERIALS.length)].id;
  const iceHot = ICE_MATERIALS[Math.floor(dayRng() * ICE_MATERIALS.length)].id;
  const hotSet = new Set([forgeHot, iceHot]);

  const dipPool = MARKET_CATALOG.filter(m => !hotSet.has(m.id));
  const dip1 = dipPool[Math.floor(dayRng() * dipPool.length)].id;
  const dip2 = dipPool[(Math.floor(dayRng() * dipPool.length) + 3) % dipPool.length].id;
  const dipSet = new Set([dip1, dip2]);

  const quotes = {};
  const list = MARKET_CATALOG.map(item => {
    const isHot = hotSet.has(item.id);
    const isDip = !isHot && dipSet.has(item.id);
    const mult = rawMultForDateItem(key, item.id, isHot, isDip);
    const shardPrice = Math.max(3, Math.round(item.basePrice * mult));
    const buildPrice = Math.max(1, Math.round(shardPrice / 4));
    const deltaPct = Math.round((mult - 1) * 100);
    // 7-day deterministic sparkline ending in today's price
    const trend7d = [];
    for (let d = -6; d <= 0; d++) {
      const dk = shiftDateKey(key, d);
      const m = d === 0 ? mult : rawMultForDateItem(dk, item.id, false, false);
      trend7d.push(Math.max(3, Math.round(item.basePrice * m)));
    }
    const q = {
      id: item.id,
      name: item.name,
      rarity: item.rarity,
      color: item.color,
      icon: item.icon,
      source: item.source,
      sourceName: item.sourceName,
      basePrice: item.basePrice,
      mult,
      deltaPct,
      shardPrice,
      buildPrice,
      status: isHot ? "surge" : isDip ? "dip" : "normal",
      trend7d,
    };
    quotes[item.id] = q;
    return q;
  });

  return { dateKey: key, hotIds: [...hotSet], quotes, list };
}

export function sparklineSvg(points, color) {
  if (!Array.isArray(points) || points.length < 2) return "";
  const w = 78, h = 22, pad = 2;
  const min = Math.min(...points), max = Math.max(...points);
  const span = Math.max(1, max - min);
  const coords = points.map((v, i) => {
    const x = pad + (i / (points.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  const last = coords.split(" ").pop().split(",");
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="${coords}"/><circle cx="${last[0]}" cy="${last[1]}" r="2.4" fill="${color}"/></svg>`;
}

export class MaterialMarketStore {
  constructor() {
    this.data = this._load();
  }
  _load() {
    try {
      const p = JSON.parse(localStorage.getItem(MARKET_SAVE_KEY) || "null");
      return {
        totalSold: Math.max(0, Math.floor(Number(p?.totalSold) || 0)),
        totalShardsEarned: Math.max(0, Math.floor(Number(p?.totalShardsEarned) || 0)),
        totalBuildMatsEarned: Math.max(0, Math.floor(Number(p?.totalBuildMatsEarned) || 0)),
        recent: Array.isArray(p?.recent) ? p.recent.slice(0, 6) : [],
      };
    } catch { return { totalSold: 0, totalShardsEarned: 0, totalBuildMatsEarned: 0, recent: [] }; }
  }
  save() {
    try { localStorage.setItem(MARKET_SAVE_KEY, JSON.stringify(this.data)); } catch {}
  }
  recordTrade(entry) {
    this.data.totalSold += entry.qty;
    if (entry.currency === "shards") this.data.totalShardsEarned += entry.payout;
    else this.data.totalBuildMatsEarned += entry.payout;
    this.data.recent.unshift(entry);
    if (this.data.recent.length > 6) this.data.recent.length = 6;
    this.save();
  }
}
export const materialMarketStore = new MaterialMarketStore();

const MKT_CSS = `
#mkt-overlay{position:fixed;inset:0;z-index:103;background:rgba(4,6,14,.88);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:12px;}
#mkt-overlay.hidden{display:none!important;}
.mk-modal{width:min(1120px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:8px;padding:13px 16px;border-radius:18px;background:linear-gradient(160deg,rgba(14,18,28,.98),rgba(6,10,18,.98));border:1px solid rgba(255,209,102,.46);box-shadow:0 24px 90px rgba(0,0,0,.74);color:#eef4fc;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.mk-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.mk-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#ffd166;}
.mk-title{margin:2px 0 0;font-size:20px;font-weight:900;color:#fff7e6;}
.mk-head-right{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap;}
.mk-pill{display:flex;align-items:center;gap:5px;padding:5px 10px;border-radius:9px;background:rgba(255,209,102,.12);border:1px solid rgba(255,209,102,.36);font-size:11px;color:#ffeab8;}
.mk-pill b{font:900 14px/1 ui-monospace,Menlo,monospace;color:#fff8dc;}
.mk-x{width:30px;height:30px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#eef4fc;font-size:18px;line-height:1;cursor:pointer;}
.mk-ticker{display:flex;align-items:center;gap:10px;padding:6px 11px;border-radius:10px;background:rgba(255,90,54,.1);border:1px solid rgba(255,140,66,.35);font-size:11px;color:#ffe6c2;flex-wrap:wrap;}
.mk-tabs{display:flex;align-items:center;gap:7px;}
.mk-tab{padding:5px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#b8cae2;font-size:11px;font-weight:900;cursor:pointer;}
.mk-tab.active{border-color:#ffd166;background:rgba(255,209,102,.18);color:#fff8e0;}
.mk-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;overflow-y:auto;padding-right:6px;}
.mk-grid::-webkit-scrollbar{width:7px;}
.mk-grid::-webkit-scrollbar-track{background:rgba(255,255,255,.05);border-radius:99px;}
.mk-grid::-webkit-scrollbar-thumb{background:rgba(255,209,102,.52);border-radius:99px;}
.mk-grid.ice{grid-template-columns:repeat(4,minmax(0,1fr));}
.mk-card{padding:9px 10px;border-radius:11px;background:rgba(16,20,34,.88);border:1px solid rgba(255,255,255,.1);display:flex;flex-direction:column;gap:5px;}
.mk-card.surge{border-color:rgba(255,209,102,.62);background:rgba(255,140,66,.12);}
.mk-card.dip{border-color:rgba(148,163,184,.28);}
.mk-ctop{display:flex;align-items:center;gap:7px;}
.mk-ic{width:24px;height:24px;border-radius:7px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);color:var(--mc,#ffd166);flex:0 0 24px;}
.mk-ic .ic{width:14px;height:14px;}
.mk-name{font-size:12.5px;font-weight:900;color:#fff8ee;}
.mk-own{font-size:10px;color:#9eb2cc;}
.mk-delta{margin-left:auto;font:900 10.5px/1 ui-monospace,Menlo,monospace;padding:2px 6px;border-radius:999px;background:rgba(255,255,255,.07);color:#d7e3f4;}
.mk-delta.up{background:rgba(34,197,94,.2);color:#86efac;}
.mk-delta.surge{background:rgba(255,90,54,.26);color:#ffd166;}
.mk-delta.down{background:rgba(248,113,113,.18);color:#fca5a5;}
.mk-mid{display:flex;align-items:center;justify-content:space-between;gap:8px;}
.mk-price{font:900 13.5px/1.2 ui-monospace,Menlo,monospace;color:#ffd166;}
.mk-price small{display:block;font-size:9.5px;color:#9eb2cc;font-weight:700;}
.mk-acts{display:flex;gap:5px;margin-top:auto;}
.mk-sell{flex:1;padding:5px 6px;border-radius:7px;border:1px solid rgba(255,209,102,.42);background:rgba(255,209,102,.16);color:#fff6dc;font-size:10px;font-weight:900;cursor:pointer;white-space:nowrap;}
.mk-sell:hover:not(:disabled){border-color:#ffd166;background:rgba(255,209,102,.28);}
.mk-sell.build{border-color:rgba(56,189,248,.42);background:rgba(56,189,248,.14);color:#dcf5ff;}
.mk-sell:disabled{opacity:1;cursor:not-allowed;background:#172033;border-color:rgba(148,163,184,.28);color:#94a3b8;}
.mk-foot{display:flex;align-items:center;gap:10px;padding-top:2px;}
.mk-status{font-size:11px;color:#ffe6b5;margin-right:auto;}
.mk-btn{padding:6px 14px;border-radius:8px;border:1px solid rgba(255,209,102,.38);background:rgba(255,209,102,.12);color:#fff4dc;font-size:11px;font-weight:900;cursor:pointer;}
`;

export class MaterialMarketMode {
  constructor(game) {
    this.game = game;
    this.store = materialMarketStore;
    this.overlay = null;
    this._from = "foundry";
    this._tab = "forge"; // "forge" | "ice" | "surge"
    this._dateKey = null;
    this._lastMsg = "";
    this._injectStyles();
    this._mountDom();
    this._bind();
    if (typeof window !== "undefined") window.__STARBLADE_MAT_MARKET__ = this;
  }
  getMarket(dateKey) {
    return buildDailyMarket(dateKey || this._dateKey || getDailyDateKey());
  }
  getOwnedQty(matId) {
    const item = MARKET_ITEM_BY_ID[matId];
    if (!item) return 0;
    const bag = item.source === "forge" ? foundryStore.data.materials : craftingStore.data.materials;
    return Math.max(0, Math.floor(Number(bag?.[matId]) || 0));
  }
  sell(matId, qty = 1, currency = "shards", dateKey = null) {
    const item = MARKET_ITEM_BY_ID[matId];
    if (!item) return { ok: false, reason: "invalid" };
    const have = this.getOwnedQty(matId);
    const amount = qty === "all" ? have : Math.max(1, Math.floor(Number(qty) || 1));
    if (have <= 0 || have < amount) return { ok: false, reason: "insufficient", have, need: amount };

    const mkt = this.getMarket(dateKey);
    const q = mkt.quotes[matId];
    const unit = currency === "build" ? q.buildPrice : q.shardPrice;
    const payout = unit * amount;

    const forge = item.source === "forge", bag = forge ? foundryStore : craftingStore, rec = { dateKey: mkt.dateKey, matId, name: item.name, qty: amount, currency, unit, payout, at: Date.now() };
    const stores = [[bag, forge ? FOUNDRY_SAVE_KEY : CRAFTING_SAVE_KEY], [this.store, MARKET_SAVE_KEY], ...(currency === "build" ? [[strongholdStore, STRONGHOLD_SAVE_KEY]] : [])];
    const ok = this.game.meta.settleWith(stores, currency === "build" ? 0 : payout, () => { // 材料、星尘、建材要么都存进去，要么都不动
      bag.data.materials[matId] = have - amount;
      bag.save();
      if (currency === "build") strongholdStore.addMaterials(payout);
      this.store.recordTrade(rec);
    });
    this.game.ui?.syncMeta?.(this.game.meta);
    if (!ok) {
      this._lastMsg = "没有卖成：存档没有写进去，材料还在。浏览器可能没有空间了，先从工坊导出一份进度。";
      this.game.audio?.playWarning?.();
      if (this.isOpen()) this.render();
      return { ok: false, reason: "unsaved" };
    }
    this._lastMsg = `成交：按今日行情卖出「${item.name} ×${amount}」，兑换 ${payout} ${currency === "build" ? "据点建材" : "✦ 星尘"}！`;
    this.game.audio?.playPickup?.(true);
    try { window.dispatchEvent(new CustomEvent("starblade:market-trade", { detail: rec })); } catch {}
    if (this.isOpen()) this.render();
    return { ok: true, ...rec };
  }

  _injectStyles() {
    if (document.getElementById("mkt-style")) return;
    const st = document.createElement("style");
    st.id = "mkt-style";
    st.textContent = MKT_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (document.getElementById("mkt-overlay")) { this.overlay = document.getElementById("mkt-overlay"); return; }
    const el = document.createElement("div");
    el.id = "mkt-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="mk-modal">
        <header class="mk-head">
          <div>
            <div class="mk-kicker">每日材料行情交易所</div>
            <h2 class="mk-title">熔炉材料行情榜</h2>
          </div>
          <div class="mk-head-right">
            <span class="mk-pill">报价日 <b id="mk-date">----</b></span>
            <span class="mk-pill">星尘 <b id="mk-shards">0 ✦</b></span>
            <span class="mk-pill" style="border-color:rgba(56,189,248,.4);color:#d0f2ff">据点建材 <b id="mk-build">0</b></span>
            <button id="mk-close" class="mk-x" type="button" title="返回">×</button>
          </div>
        </header>
        <div id="mk-ticker" class="mk-ticker"></div>
        <div class="mk-tabs">
          <button type="button" class="mk-tab active" data-mk-tab="forge">熔铸材料 (6)</button>
          <button type="button" class="mk-tab" data-mk-tab="ice">冰海材料 (12)</button>
          <button type="button" class="mk-tab" data-mk-tab="surge">今日暴涨热销 (2)</button>
        </div>
        <div id="mk-grid" class="mk-grid"></div>
        <footer class="mk-foot">
          <span id="mk-status" class="mk-status">行情每日零点刷新；趁暴涨高价出清多余材料，换取星尘或据点建材！</span>
          <button id="mk-back-btn" class="mk-btn" type="button">返回铸造工坊</button>
        </footer>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      const tab = e.target?.closest?.("[data-mk-tab]");
      if (tab) { this._tab = tab.dataset.mkTab || "forge"; this.render(); return; }
      const sellBtn = e.target?.closest?.("[data-mk-sell]");
      if (sellBtn && !sellBtn.disabled) {
        this.sell(sellBtn.dataset.mkSell, sellBtn.dataset.mkQty || 1, sellBtn.dataset.mkCur || "shards");
        return;
      }
      if (e.target?.closest?.("#mk-close") || e.target?.closest?.("#mk-back-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
    }, true);
  }
  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open(from = "foundry", dateKey = null) {
    this._from = from;
    this._dateKey = dateKey || null;
    document.getElementById("foundry-overlay")?.classList.add("hidden");
    document.getElementById("stronghold-overlay")?.classList.add("hidden");
    document.getElementById("title-overlay")?.classList.add("hidden");
    this.overlay?.classList.remove("hidden");
    this.render();
    return this.getMarket();
  }
  close() {
    this.overlay?.classList.add("hidden");
    if (this._from === "foundry" && window.__STARBLADE_FOUNDRY__) window.__STARBLADE_FOUNDRY__.open();
    else document.getElementById("title-overlay")?.classList.remove("hidden");
  }
  render() {
    if (!this.overlay) return;
    const mkt = this.getMarket();
    const $ = id => this.overlay.querySelector("#" + id);
    $("mk-date").textContent = mkt.dateKey;
    $("mk-shards").textContent = `${this.game.meta?.data?.shards || 0} ✦`;
    $("mk-build").textContent = String(strongholdStore.data.materials || 0);

    const hots = mkt.hotIds.map(id => mkt.quotes[id]).filter(Boolean);
    $("mk-ticker").innerHTML = `<strong>今日暴涨热销：</strong>` + hots.map(h =>
      `<span style="color:#ffd166;font-weight:900">${h.name} ${h.shardPrice} ✦（+${h.deltaPct}%）</span>`
    ).join(" · ") + `<span style="margin-left:auto;color:#9eb2cc">累计兑换 ${this.store.data.totalSold} 件 · 获利 ${this.store.data.totalShardsEarned} ✦ / ${this.store.data.totalBuildMatsEarned} 建材</span>`;

    this.overlay.querySelectorAll("[data-mk-tab]").forEach(b => b.classList.toggle("active", b.dataset.mkTab === this._tab));
    const list = this._tab === "forge"
      ? mkt.list.filter(q => q.source === "forge")
      : this._tab === "ice"
      ? mkt.list.filter(q => q.source === "ice")
      : mkt.list.filter(q => q.status === "surge");

    const grid = $("mk-grid");
    grid.className = `mk-grid${this._tab === "ice" ? " ice" : ""}`;
    grid.innerHTML = list.map(q => {
      const own = this.getOwnedQty(q.id);
      const cls = q.status === "surge" ? " surge" : q.status === "dip" ? " dip" : "";
      const dCls = q.status === "surge" ? " surge" : q.deltaPct > 0 ? " up" : q.deltaPct < 0 ? " down" : "";
      const dTxt = q.status === "surge" ? `暴涨 +${q.deltaPct}%` : `${q.deltaPct >= 0 ? "+" : ""}${q.deltaPct}%`;
      const sparkCol = q.status === "surge" ? "#ffd166" : q.deltaPct >= 0 ? "#4ade80" : "#f87171";
      return `<article class="mk-card${cls}" data-mk-card="${q.id}" style="--mc:${q.color}">
        <div class="mk-ctop">
          <span class="mk-ic">${iconSvg(q.icon)}</span>
          <div>
            <div class="mk-name">${q.name}</div>
            <div class="mk-own">库存 ${own} 件 · ${q.rarity}</div>
          </div>
          <span class="mk-delta${dCls}">${dTxt}</span>
        </div>
        <div class="mk-mid">
          <div class="mk-price">${q.shardPrice} ✦<small>或 ${q.buildPrice} 建材 / 件</small></div>
          ${sparklineSvg(q.trend7d, sparkCol)}
        </div>
        <div class="mk-acts">
          <button type="button" class="mk-sell" data-mk-sell="${q.id}" data-mk-qty="1" data-mk-cur="shards" ${own >= 1 ? "" : "disabled"}>售 ×1</button>
          <button type="button" class="mk-sell" data-mk-sell="${q.id}" data-mk-qty="all" data-mk-cur="shards" ${own >= 1 ? "" : "disabled"}>全换星尘</button>
          <button type="button" class="mk-sell build" data-mk-sell="${q.id}" data-mk-qty="1" data-mk-cur="build" ${own >= 1 ? "" : "disabled"}>换建材</button>
        </div>
      </article>`;
    }).join("");

    $("mk-status").textContent = this._lastMsg || "行情每日零点自动更新；可将多余的熔铸材料或冰海材料兑换为星尘与据点建材。";
  }
}
