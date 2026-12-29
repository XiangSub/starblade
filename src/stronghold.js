// V0162 据点建造：工坊、医疗舱、雷达站，各三级，消耗远征带回的建材，为远征提供永久加成。
import { iconSvg } from "./icons.js";
import { SURVIVORS, SURVIVOR_BY_ID, SURVIVOR_IDS, getSurvivorBonuses } from "./survivors.js";

export const STRONGHOLD_SAVE_KEY = "starblade_stronghold_v1";
export const STRONGHOLD_MAX_LEVEL = 3;

export const STRONGHOLD_BUILDINGS = Object.freeze([
  {
    id: "workshop", name: "工坊", icon: "heavy", color: "#f5c451", tag: "补给整备",
    desc: "把远征回收的零件改造成补给与营地装备。",
    levels: [
      { level: 1, cost: 12, name: "补给整备", desc: "远征初始补给 +1。", effect: { startSupplies: 1 } },
      { level: 2, cost: 28, name: "回收流水线", desc: "搜刮额外找到 +1 补给。", effect: { scavengeFind: 1 } },
      { level: 3, cost: 55, name: "轻装营地", desc: "休息消耗补给 -1（2→1）。", effect: { restCostReduction: 1 } },
    ],
  },
  {
    id: "medbay", name: "医疗舱", icon: "heart", color: "#7dffb4", tag: "状态恢复",
    desc: "处理冻伤与远征伤口，让远行者撑得更久。",
    levels: [
      { level: 1, cost: 12, name: "冻伤处理", desc: "远征状态上限与初始状态 +10（至 110）。", effect: { maxVigor: 10 } },
      { level: 2, cost: 28, name: "康复理疗", desc: "休息额外恢复 +6 状态。", effect: { restHeal: 6 } },
      { level: 3, cost: 55, name: "防寒护具", desc: "搜刮/赶路的状态损失 -2。", effect: { dangerReduction: 2 } },
    ],
  },
  {
    id: "radar", name: "雷达站", icon: "nova", color: "#7dd3fc", tag: "情报与战利品",
    desc: "扫描霜原路线与遗物信号，提高远征收益并保住退路。",
    levels: [
      { level: 1, cost: 12, name: "归航信标", desc: "远征成功归航奖励星尘 +25。", effect: { completionBonus: 25 } },
      { level: 2, cost: 28, name: "遗物扫描", desc: "每次搜刮额外获得 +4 星尘。", effect: { scavengeShard: 4 } },
      { level: 3, cost: 55, name: "应急回收", desc: "远征失败时带回 75% 星尘（原本 50%）。", effect: { defeatRetainBonus: 0.25 } },
    ],
  },
]);
export const STRONGHOLD_BUILDING_BY_ID = Object.freeze(Object.fromEntries(STRONGHOLD_BUILDINGS.map(b => [b.id, b])));
export const STRONGHOLD_BUILDING_IDS = Object.freeze(STRONGHOLD_BUILDINGS.map(b => b.id));

export function createStrongholdData(raw) {
  const out = {
    levels: { workshop: 0, medbay: 0, radar: 0 },
    materials: 0, totalUpgrades: 0, expeditions: 0,
    totalMaterialsEarned: 0, relics: {}, survivors: {}, lastReward: null, updatedAt: 0,
  };
  if (!raw || typeof raw !== "object") return out;
  for (const id of STRONGHOLD_BUILDING_IDS) {
    const lv = Math.floor(Number(raw.levels?.[id]) || 0);
    out.levels[id] = Math.max(0, Math.min(STRONGHOLD_MAX_LEVEL, lv));
  }
  for (const k of ["materials", "totalUpgrades", "expeditions", "totalMaterialsEarned"]) {
    const v = Math.floor(Number(raw[k]) || 0);
    if (v > 0) out[k] = v;
  }
  if (raw.relics && typeof raw.relics === "object") {
    for (const [id, n] of Object.entries(raw.relics)) {
      const v = Math.floor(Number(n) || 0);
      if (v > 0) out.relics[String(id)] = v;
    }
  }
  if (raw.survivors && typeof raw.survivors === "object") {
    for (const id of SURVIVOR_IDS) {
      if (raw.survivors[id]) out.survivors[id] = { rescuedAt: Number(raw.survivors[id].rescuedAt) || 0 };
    }
  }
  if (raw.lastReward && typeof raw.lastReward === "object") {
    out.lastReward = {
      materials: Math.max(0, Math.floor(Number(raw.lastReward.materials) || 0)),
      nodesCleared: Math.max(0, Math.floor(Number(raw.lastReward.nodesCleared) || 0)),
      victory: !!raw.lastReward.victory,
      shardTotal: Math.max(0, Math.floor(Number(raw.lastReward.shardTotal) || 0)),
    };
  }
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}

export function getStrongholdLevel(data, buildingId) {
  const lv = Math.floor(Number(data?.levels?.[buildingId]) || 0);
  return Math.max(0, Math.min(STRONGHOLD_MAX_LEVEL, lv));
}

export function getNextStrongholdUpgrade(data, buildingId) {
  const b = STRONGHOLD_BUILDING_BY_ID[buildingId];
  if (!b) return null;
  const lv = getStrongholdLevel(data, buildingId);
  if (lv >= STRONGHOLD_MAX_LEVEL) return null;
  return b.levels[lv];
}

export function canUpgradeStronghold(data, buildingId) {
  const b = STRONGHOLD_BUILDING_BY_ID[buildingId];
  if (!b) return { ok: false, reason: "invalid" };
  const lv = getStrongholdLevel(data, buildingId);
  if (lv >= STRONGHOLD_MAX_LEVEL) return { ok: false, reason: "max", level: lv };
  const next = b.levels[lv];
  const materials = Math.max(0, Math.floor(Number(data?.materials) || 0));
  if (materials < next.cost) return { ok: false, reason: "materials", cost: next.cost, have: materials, need: next.cost - materials };
  return { ok: true, cost: next.cost, level: lv + 1, effect: next.effect, name: next.name };
}

export function upgradeStronghold(data, buildingId) {
  const check = canUpgradeStronghold(data, buildingId);
  if (!check.ok) return check;
  data.levels[buildingId] = check.level;
  data.materials = Math.max(0, Math.floor(Number(data.materials) || 0) - check.cost);
  data.totalUpgrades = (Number(data.totalUpgrades) || 0) + 1;
  data.updatedAt = Date.now();
  return { ok: true, buildingId, level: check.level, cost: check.cost, name: check.name, effect: { ...check.effect }, materials: data.materials };
}

export function getStrongholdBonuses(levels = {}) {
  const out = {
    startSupplies: 0, scavengeFind: 0, restCostReduction: 0,
    maxVigor: 0, restHeal: 0, dangerReduction: 0,
    completionBonus: 0, scavengeShard: 0, defeatRetain: 0.5,
  };
  for (const b of STRONGHOLD_BUILDINGS) {
    const lv = Math.max(0, Math.min(STRONGHOLD_MAX_LEVEL, Math.floor(Number(levels?.[b.id]) || 0)));
    for (let i = 0; i < lv; i++) {
      const eff = b.levels[i]?.effect || {};
      for (const [k, v] of Object.entries(eff)) {
        if (k === "defeatRetainBonus") out.defeatRetain += v;
        else out[k] = (Number(out[k]) || 0) + (Number(v) || 0);
      }
    }
  }
  return out;
}

export function materialsForExpedition(result) {
  if (!result || typeof result !== "object") return 0;
  const nodes = Math.max(0, Math.floor(Number(result.nodesCleared) || 0));
  const relics = Math.max(0, Math.floor(Number(result.relics) || 0));
  return nodes + relics * 2 + (result.victory ? 15 : 0);
}

export class StrongholdStore {
  constructor() {
    this.listeners = new Set();
    this.data = this._load();
  }
  _load() {
    try { return createStrongholdData(JSON.parse(localStorage.getItem(STRONGHOLD_SAVE_KEY) || "null")); }
    catch { return createStrongholdData(null); }
  }
  save() {
    try { localStorage.setItem(STRONGHOLD_SAVE_KEY, JSON.stringify(this.data)); } catch {}
    for (const fn of this.listeners) fn(this.data);
  }
  getLevel(id) { return getStrongholdLevel(this.data, id); }
  getBonuses() { return getStrongholdBonuses(this.data.levels); }
  canUpgrade(id) { return canUpgradeStronghold(this.data, id); }
  upgrade(id) {
    const res = upgradeStronghold(this.data, id);
    if (res.ok) this.save();
    return res;
  }
  relicCount() {
    return Object.values(this.data.relics || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  }
  rescueSurvivor(id) {
    if (!SURVIVOR_BY_ID[id]) return { ok: false, reason: "invalid" };
    this.data.survivors ||= {};
    if (this.data.survivors[id]) return { ok: true, new: false, id, count: this.survivorCount() };
    this.data.survivors[id] = { rescuedAt: Date.now() };
    this.data.updatedAt = Date.now();
    this.save();
    return { ok: true, new: true, id, count: this.survivorCount() };
  }
  survivorCount() {
    return SURVIVOR_IDS.filter(id => !!this.data.survivors?.[id]).length;
  }
  getSurvivorIds() {
    return SURVIVOR_IDS.filter(id => !!this.data.survivors?.[id]);
  }
  getSurvivorBonuses() {
    return getSurvivorBonuses(this.getSurvivorIds());
  }
  addRelic(id) {
    const key = String(id || "unknown");
    this.data.relics ||= {};
    this.data.relics[key] = (Number(this.data.relics[key]) || 0) + 1;
    this.data.updatedAt = Date.now();
    this.save();
    return this.relicCount();
  }
  addMaterials(n) {
    const add = Math.max(0, Math.floor(Number(n) || 0));
    if (!add) return this.data.materials;
    this.data.materials = Math.max(0, Math.floor(Number(this.data.materials) || 0)) + add;
    this.data.totalMaterialsEarned = (Number(this.data.totalMaterialsEarned) || 0) + add;
    this.data.updatedAt = Date.now();
    this.save();
    return this.data.materials;
  }
  recordExpedition(result, opts = {}) {
    const base = materialsForExpedition(result);
    const mult = Number.isFinite(Number(opts.materialsMult)) ? Math.max(0.1, Number(opts.materialsMult)) : 1;
    const materials = Math.max(0, Math.floor(base * mult));
    this.data.expeditions = (Number(this.data.expeditions) || 0) + 1;
    this.data.materials = (Number(this.data.materials) || 0) + materials;
    this.data.totalMaterialsEarned = (Number(this.data.totalMaterialsEarned) || 0) + materials;
    this.data.lastReward = {
      materials, nodesCleared: result.nodesCleared || 0, victory: !!result.victory, shardTotal: result.shardTotal || 0,
    };
    this.data.updatedAt = Date.now();
    this.save();
    return { materials, ...this.data.lastReward };
  }
}
export const strongholdStore = new StrongholdStore();

const SH_CSS = `
#stronghold-overlay{position:fixed;inset:0;z-index:97;background:rgba(2,6,14,.84);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:14px;}
#stronghold-overlay.hidden{display:none!important;}
.sh-modal{width:min(1040px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:9px;padding:14px 17px;border-radius:18px;background:linear-gradient(160deg,rgba(9,17,32,.98),rgba(5,10,20,.98));border:1px solid rgba(245,196,81,.34);box-shadow:0 24px 90px rgba(0,0,0,.6),inset 0 0 0 1px rgba(255,255,255,.03);color:#e8f2ff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.sh-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.sh-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#f5c451;}
.sh-title{margin:2px 0 0;font-size:20px;font-weight:900;letter-spacing:.4px;}
.sh-head-right{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap;}
.sh-res{display:flex;align-items:center;gap:6px;padding:4px 9px;border-radius:4px;background:rgba(255,255,255,.035);border:0;border-left:2.5px solid rgba(245,196,81,.7);font-size:11px;color:#b9cbe4;}
.sh-res b{font:900 13.5px/1 ui-monospace,Menlo,monospace;color:#fff3c4;}
.sh-div{width:1px;height:20px;background:rgba(148,163,184,.24);margin:0 4px;}
.sh-x{width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#cfe3ff;font-size:18px;line-height:1;cursor:pointer;}
.sh-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;min-height:0;}
.sh-card{padding:11px 12px;border-radius:14px;background:rgba(8,16,30,.82);border:1px solid rgba(125,211,252,.18);display:flex;flex-direction:column;gap:6px;min-width:0;}
.sh-card-head{display:flex;align-items:center;gap:8px;}
.sh-ic{width:30px;height:30px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);color:var(--bc,#f5c451);}
.sh-ic .ic{width:19px;height:19px;}
.sh-name{font-size:15.5px;font-weight:900;line-height:1.15;}
.sh-tag{font-size:9.5px;font-weight:900;color:var(--bc,#f5c451);letter-spacing:.4px;}
.sh-lv{margin-left:auto;font:900 12px/1 ui-monospace,Menlo,monospace;color:#eaf6ff;}
.sh-desc{font-size:10.5px;line-height:1.45;color:#9db1cc;min-height:28px;}
.sh-pips{display:flex;gap:4px;}
.sh-pip{flex:1;height:6px;border-radius:999px;background:rgba(255,255,255,.1);}
.sh-pip.on{background:var(--bc,#f5c451);box-shadow:0 0 8px color-mix(in srgb,var(--bc,#f5c451) 55%,transparent);}
.sh-tiers{display:flex;flex-direction:column;gap:4px;flex:1;}
.sh-tier{padding:4px 7px;border-radius:8px;font-size:10px;line-height:1.4;color:#6f86a7;background:rgba(255,255,255,.025);border:1px solid transparent;}
.sh-tier.unlocked{color:#c7d9ef;border-color:rgba(125,211,252,.14);background:rgba(125,211,252,.05);}
.sh-tier.next{color:#f5d06a;border-color:rgba(245,208,106,.3);background:rgba(245,196,81,.06);}
.sh-tier b{color:#eaf6ff;}
.sh-tier.next b{color:#fff3c4;}
.sh-up-btn{margin-top:auto;padding:7px 9px;border-radius:9px;border:1px solid rgba(245,196,81,.42);background:linear-gradient(135deg,rgba(245,196,81,.22),rgba(125,211,252,.12));color:#fff3c4;font-size:11.5px;font-weight:900;cursor:pointer;}
.sh-up-btn:hover:not(:disabled){border-color:#f5d06a;background:rgba(245,196,81,.28);}
.sh-up-btn:disabled{opacity:.5;cursor:not-allowed;background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.14);color:#8aa0c0;}
.sh-summary{padding:8px 11px;border-radius:11px;background:rgba(6,12,24,.72);border:1px solid rgba(125,211,252,.14);font-size:10.8px;line-height:1.55;color:#a9bdd7;}
.sh-summary b{color:#f5d06a;}
.sh-summary .sh-none{color:#8aa0c0;}
.sh-survivors{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;}
.sh-surv{padding:5px 6px;border-radius:8px;border:1px dashed rgba(255,255,255,.14);background:rgba(255,255,255,.025);font-size:9.5px;line-height:1.35;color:#6f86a7;min-width:0;}
.sh-surv.rescued{border-style:solid;border-color:color-mix(in srgb,var(--sc,#7dd3fc) 45%,transparent);background:color-mix(in srgb,var(--sc,#7dd3fc) 8%,transparent);color:#dcecff;}
.sh-surv b{display:block;font-size:10.5px;color:#eaf6ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.sh-surv.rescued b{color:var(--sc,#7dd3fc);}
.sh-surv small{display:block;font-size:9px;color:#91a7c5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.sh-decor{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;}
.sh-decor-item{display:flex;align-items:center;gap:5px;padding:4px 7px;border-radius:8px;border:1px dashed rgba(255,255,255,.14);background:rgba(255,255,255,.02);font-size:9.5px;color:#6f86a7;min-width:0;}
.sh-decor-item.owned{border-style:solid;border-color:color-mix(in srgb,var(--dc,#7dd3fc) 46%,transparent);background:color-mix(in srgb,var(--dc,#7dd3fc) 8%,rgba(7,14,26,.8));color:#dfeaf8;box-shadow:inset 0 0 12px color-mix(in srgb,var(--dc,#7dd3fc) 9%,transparent);}
.sh-decor-item .ic{width:14px;height:14px;color:var(--dc,#7dd3fc);flex:0 0 14px;}
.sh-decor-item span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.sh-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.sh-foot small{font-size:10px;color:#7d93b2;margin-right:auto;}
.sh-btn{padding:7px 14px;border-radius:9px;border:1px solid rgba(125,211,252,.32);background:rgba(125,211,252,.12);color:#dff6ff;font-size:11.5px;font-weight:900;cursor:pointer;}
.sh-btn:hover{border-color:#7dd3fc;background:rgba(125,211,252,.2);}
@media (max-width:900px){.sh-cards{grid-template-columns:1fr;overflow:auto;}.sh-survivors{grid-template-columns:repeat(2,minmax(0,1fr));}}
`;

export class StrongholdMode {
  constructor(game) {
    this.game = game;
    this.store = strongholdStore;
    this.overlay = null;
    this._from = "title";
    this._lastReward = null;
    this._injectStyles();
    this._mountDom();
    this._bind();
    window.addEventListener("starblade:expedition-finish", e => {
      const result = e.detail?.result;
      if (!result) return;
      const mult = (1 + (this.store.getSurvivorBonuses().materialsBonus || 0)) * Math.max(1, Number(result.rewardMultiplier) || 1);
      this._lastReward = this.store.recordExpedition(result, { materialsMult: mult });
      if (this.isOpen()) this.render();
    });
    window.addEventListener("starblade:survivor-rescued", e => {
      const id = e.detail?.survivorId;
      if (!id) return;
      this._lastRescue = this.store.rescueSurvivor(id);
      if (this.isOpen()) this.render();
    });
    if (typeof window !== "undefined") window.__STARBLADE_STRONGHOLD__ = this;
  }
  _injectStyles() {
    if (document.getElementById("stronghold-style")) return;
    const st = document.createElement("style");
    st.id = "stronghold-style";
    st.textContent = SH_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (document.getElementById("stronghold-overlay")) { this.overlay = document.getElementById("stronghold-overlay"); return; }
    const el = document.createElement("div");
    el.id = "stronghold-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="sh-modal">
        <header class="sh-head">
          <div>
            <div class="sh-kicker">远征据点</div>
            <h2 class="sh-title">霜原据点建造</h2>
          </div>
          <div class="sh-head-right">
            <span class="sh-res">建材 <b id="sh-materials">0</b></span>
            <span class="sh-res" style="border-color:rgba(125,211,252,.3);background:rgba(125,211,252,.08);color:#cfeaff">远征 <b id="sh-expeditions">0</b> 次</span>
            <span class="sh-res" style="border-left-color:rgba(192,132,252,.7);background:rgba(192,132,252,.07);color:#e5d4ff">遗物 <b id="sh-relics">0</b></span>
            <span class="sh-div" aria-hidden="true"></span>
            <button id="sh-open-foundry" class="sh-btn" type="button" style="padding:6px 10px;border-color:rgba(255,159,67,.55);background:rgba(255,107,53,.18);color:#ffe4be">铸造工坊</button>
            <button id="sh-open-fishing" class="sh-btn" type="button" style="padding:6px 10px">冰湖垂钓</button>
            <button id="sh-close" class="sh-x" type="button" title="关闭据点">×</button>
          </div>
        </header>
        <div id="sh-cards" class="sh-cards"></div>
        <div id="sh-survivors" class="sh-survivors"></div>
        <div id="sh-decor" class="sh-decor"></div>
        <div id="sh-summary" class="sh-summary"></div>
        <div class="sh-foot">
          <small>建材来自远征结算：抵达节点数 + 遗物 ×2 + 归航额外 15；失败也会带回节点建材。</small>
          <button id="sh-open-ice-rewards" class="sh-btn" type="button" style="border-color:rgba(165,243,255,.45);color:#eafcff">冰海奖励</button>
          <button id="sh-open-companion-quests" class="sh-btn" type="button" style="border-color:rgba(56,242,255,.42)">伴侣机任务</button>
          <button id="sh-open-double" class="sh-btn" type="button" style="border-color:rgba(245,196,81,.45);color:#fff3c4">双倍挑战券</button>
          <button id="sh-open-crafting" class="sh-btn" type="button">材料制作</button>
          <button id="sh-open-showroom" class="sh-btn" type="button">陈列室</button>
          <button id="sh-close-btn" class="sh-btn" type="button">关闭据点</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _bind() {
    document.getElementById("btn-stronghold")?.addEventListener("click", () => this.open("armory"));
    this.overlay?.addEventListener("click", e => {
      const btn = e.target?.closest?.("[data-sh-upgrade]");
      if (btn && !btn.disabled) { this.upgrade(btn.dataset.shUpgrade); return; }
      if (e.target?.closest?.("#sh-open-foundry")) { window.__STARBLADE_FOUNDRY__?.open?.("stronghold"); return; }
      if (e.target?.closest?.("#sh-open-fishing")) { window.__STARBLADE_FISHING__?.open?.("stronghold"); return; }
      if (e.target?.closest?.("#sh-open-ice-rewards")) { window.__STARBLADE_ICE_REWARDS__?.open?.("stronghold"); return; }
      if (e.target?.closest?.("#sh-open-companion-quests")) { window.__STARBLADE_COMPANION_QUESTS__?.open?.("stronghold"); return; }
      if (e.target?.closest?.("#sh-open-double")) { window.__STARBLADE_DOUBLE_TICKET__?.open?.("stronghold"); return; }
      if (e.target?.closest?.("#sh-open-crafting")) { window.__STARBLADE_CRAFTING__?.open?.("stronghold"); return; }
      if (e.target?.closest?.("#sh-open-showroom")) { window.__STARBLADE_SHOWROOM__?.open?.("stronghold"); return; }
      if (e.target?.closest?.("#sh-close") || e.target?.closest?.("#sh-close-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
      else if (e.code === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }
  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open(from) {
    const expOpen = !document.getElementById("expedition-overlay")?.classList.contains("hidden");
    const armOpen = !document.getElementById("armory-overlay")?.classList.contains("hidden");
    this._from = from || (expOpen ? "expedition" : armOpen ? "armory" : "title");
    document.getElementById("title-overlay")?.classList.add("hidden");
    document.getElementById("armory-overlay")?.classList.add("hidden");
    document.getElementById("expedition-overlay")?.classList.add("hidden");
    this.overlay?.classList.remove("hidden");
    this.render();
    return this.store.data;
  }
  close() {
    this.overlay?.classList.add("hidden");
    if (this._from === "expedition") {
      const exp = document.getElementById("expedition-overlay");
      if (exp) exp.classList.remove("hidden");
    } else if (this._from === "armory") {
      document.getElementById("title-overlay")?.classList.remove("hidden");
      document.getElementById("armory-overlay")?.classList.remove("hidden");
    } else {
      document.getElementById("title-overlay")?.classList.remove("hidden");
    }
  }
  getSurvivorBonuses() { return this.store.getSurvivorBonuses(); }
  getFishingBonuses() { return { castsBonus: this.store.getSurvivorBonuses().fishingBait || 0 }; }
  getExpeditionBonuses() {
    const base = this.store.getBonuses();
    const sb = this.store.getSurvivorBonuses();
    return {
      ...base,
      startSupplies: base.startSupplies + (sb.startSupplies || 0),
      restHeal: base.restHeal + (sb.restHeal || 0),
      dangerReduction: base.dangerReduction + (sb.dangerReduction || 0),
      defeatRetain: base.defeatRetain + (sb.defeatRetainBonus || 0),
    };
  }
  materialsForResult(result) {
    const bonus = this.store.getSurvivorBonuses().materialsBonus || 0;
    const ticketMult = Math.max(1, Number(result?.rewardMultiplier) || 1);
    return Math.max(0, Math.floor(materialsForExpedition(result) * (1 + bonus) * ticketMult));
  }
  addMaterials(n) { const v = this.store.addMaterials(n); if (this.isOpen()) this.render(); return v; }
  upgrade(buildingId) {
    const res = this.store.upgrade(buildingId);
    if (res.ok) {
      this.game.audio?.playUpgradePick?.();
      try { window.dispatchEvent(new CustomEvent("starblade:stronghold-upgrade", { detail: { buildingId, level: res.level, levels: { ...this.store.data.levels } } })); } catch {}
    } else this.game.audio?.playWarning?.();
    this.render();
    return res;
  }
  _bonusSummary() {
    const b = this.getExpeditionBonuses();
    const parts = [];
    if (b.startSupplies) parts.push(`初始补给 +${b.startSupplies}`);
    if (b.scavengeFind) parts.push(`搜刮补给 +${b.scavengeFind}`);
    if (b.restCostReduction) parts.push(`休息消耗 -${b.restCostReduction}`);
    if (b.maxVigor) parts.push(`状态上限 +${b.maxVigor}`);
    if (b.restHeal) parts.push(`休息恢复 +${b.restHeal}`);
    if (b.dangerReduction) parts.push(`路段折损 -${b.dangerReduction}`);
    if (b.completionBonus) parts.push(`归航奖励 +${b.completionBonus}`);
    if (b.scavengeShard) parts.push(`搜刮星尘 +${b.scavengeShard}`);
    if (b.defeatRetain > 0.5) parts.push(`失败保留 ${Math.round(b.defeatRetain * 100)}%`);
    const sb = this.store.getSurvivorBonuses();
    if (sb.materialsBonus) parts.push(`建材收益 +${Math.round(sb.materialsBonus * 100)}%`);
    if (sb.fishingBait) parts.push(`垂钓鱼饵 +${sb.fishingBait}`);
    return parts;
  }
  render() {
    const $ = id => this.overlay.querySelector("#" + id);
    const data = this.store.data;
    $("sh-materials").textContent = String(data.materials);
    $("sh-expeditions").textContent = String(data.expeditions || 0);
    const relicEl = $("sh-relics"); if (relicEl) relicEl.textContent = String(this.store.relicCount());
    $("sh-cards").innerHTML = STRONGHOLD_BUILDINGS.map(b => {
      const lv = getStrongholdLevel(data, b.id);
      const can = canUpgradeStronghold(data, b.id);
      const btnText = can.ok ? `升级 · ${can.cost} 建材` : can.reason === "max" ? "已满级" : `建材不足 · 需 ${can.cost}`;
      const tiers = b.levels.map(t => {
        const unlocked = lv >= t.level;
        const next = !unlocked && lv + 1 === t.level;
        return `<div class="sh-tier ${unlocked ? "unlocked" : next ? "next" : ""}"><b>${t.level} 级 ${t.name}</b> · ${t.desc}${next ? `（需 ${t.cost} 建材）` : ""}</div>`;
      }).join("");
      const pips = [1, 2, 3].map(i => `<span class="sh-pip ${lv >= i ? "on" : ""}"></span>`).join("");
      return `<article class="sh-card" data-sh-building="${b.id}" style="--bc:${b.color}">
        <div class="sh-card-head">
          <span class="sh-ic">${iconSvg(b.icon)}</span>
          <div><div class="sh-name">${b.name}</div><div class="sh-tag">${b.tag}</div></div>
          <span class="sh-lv" id="sh-level-${b.id}">${lv} / ${STRONGHOLD_MAX_LEVEL} 级</span>
        </div>
        <div class="sh-desc">${b.desc}</div>
        <div class="sh-pips">${pips}</div>
        <div class="sh-tiers">${tiers}</div>
        <button type="button" class="sh-up-btn" data-sh-upgrade="${b.id}" ${can.ok ? "" : "disabled"}>${btnText}</button>
      </article>`;
    }).join("");
    const survivors = $("sh-survivors");
    if (survivors) {
      const count = this.store.survivorCount();
      survivors.innerHTML = `<div class="sh-surv" style="grid-column:1/-1;border-style:solid;border-color:rgba(125,211,252,.2);background:rgba(6,12,24,.6);color:#cfeaff;display:flex;align-items:center;justify-content:space-between;gap:8px"><span><b style="display:inline;color:#7dd3fc">据点幸存者 ${count} / ${SURVIVORS.length}</b> · 远征战场搜刮幸存者所在节点可救回据点</span><span style="color:#8aa0c0">每人带来一项永久功能</span></div>` +
        SURVIVORS.map(s => {
          const ok = !!data.survivors?.[s.id];
          return `<div class="sh-surv ${ok ? "rescued" : ""}" data-sh-survivor="${s.id}" style="--sc:${s.color}">` +
            (ok ? `<b>${s.name} · ${s.role}</b><small>${s.functionName}：${s.effectText}</small>` : `<b>空置</b><small>${s.role} · 尚未救出</small>`) + `</div>`;
        }).join("");
    }
    const decorEl = $("sh-decor");
    if (decorEl) {
      const decors = [
        { id: "decor_whale", name: "霜鲸骨架吊饰", icon: "wave", color: "#7dd3fc" },
        { id: "decor_aurora", name: "极光冰晶灯", icon: "nova", color: "#34d399" },
        { id: "decor_gear", name: "遗落齿轮挂钟", icon: "comet", color: "#c084fc" },
      ];
      const ownedDecor = window.__STARBLADE_CRAFTING__?.store?.data?.decor || {};
      decorEl.innerHTML = decors.map(dc => {
        const owned = !!ownedDecor[dc.id];
        return `<div class="sh-decor-item ${owned ? "owned" : ""}" data-sh-decor="${dc.id}" style="--dc:${dc.color}">${iconSvg(dc.icon)}<span>${owned ? dc.name : dc.name + " · 未摆放"}</span></div>`;
      }).join("");
    }
    const parts = this._bonusSummary();
    const reward = this._lastReward || (data.lastReward ? { materials: data.lastReward.materials, nodesCleared: data.lastReward.nodesCleared, victory: data.lastReward.victory } : null);
    const relicEntries = Object.entries(data.relics || {}).filter(([, n]) => n > 0).map(([id, n]) => `${id} ×${n}`);
    $("sh-summary").innerHTML = `<b>当前据点加成：</b>` +
      (parts.length ? parts.join(" · ") : `<span class="sh-none">尚未建造任何设施，完成远征带回建材后即可升级。</span>`) +
      (reward ? `<br><b>上次远征带回建材：</b>+${reward.materials}（${reward.victory ? "归航成功" : "中途折返"} · ${reward.nodesCleared} 节点）` : "") +
      (relicEntries.length ? `<br><b>冰湖遗物：</b>${relicEntries.join(" · ")}` : "");
  }
}
