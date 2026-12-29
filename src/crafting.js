// V0166 材料与制作：十二种冰海材料，用来制作涂装、道具和据点装饰。
import { iconSvg } from "./icons.js";
import { skinStore } from "./skins.js";

export const CRAFTING_SAVE_KEY = "starblade_crafting_v1";
export const ADVENTURE_SAVE_KEY = "starblade_adventure_v1";

export const ICE_MATERIALS = Object.freeze([
  { id: "frost_wood", name: "霜纹木", rarity: "普通", color: "#9be8ff", icon: "heavy", desc: "冻原上带着霜纹的硬木，轻便又耐寒。" },
  { id: "ice_salt", name: "冰海盐", rarity: "普通", color: "#e0f2fe", icon: "frost", desc: "冰海潮线结晶出的蓝白盐粒，可做涂层与药剂。" },
  { id: "whale_bone", name: "鲸骨片", rarity: "稀有", color: "#cbd5e1", icon: "wave", desc: "霜鲸脱落的骨片，坚韧而透亮。" },
  { id: "deep_scale", name: "深蓝鳞", rarity: "稀有", color: "#3b82f6", icon: "parry", desc: "冰湖深水怪鱼身上的深蓝硬鳞。" },
  { id: "aurora_sand", name: "极光砂", rarity: "稀有", color: "#34d399", icon: "nova", desc: "在极光下闪光的细砂，是涂装与灯具的贵重颜料。" },
  { id: "snow_cotton", name: "雪绒", rarity: "普通", color: "#f1f5f9", icon: "dodge", desc: "雪原静区采集的柔软绒絮，可做药材与垫衬。" },
  { id: "star_ore", name: "星辉矿", rarity: "史诗", color: "#f5c451", icon: "lightning", desc: "陨星碎块里提炼的辉光矿石，能量反应稳定。" },
  { id: "cold_iron", name: "寒铁锭", rarity: "普通", color: "#94a3b8", icon: "heavy", desc: "冰海沉船与霜械残骸回炉铸成的寒铁。" },
  { id: "ice_gel", name: "冰晶胶", rarity: "普通", color: "#7dd3fc", icon: "bomb", desc: "冰晶鱼骨熬出的透明胶质，粘合与导热俱佳。" },
  { id: "wreck_nail", name: "沉船钉", rarity: "普通", color: "#a16207", icon: "clash", desc: "从冰湖沉船拆下的铆钉，带着旧时代的锈色。" },
  { id: "relic_gear", name: "遗落齿轮", rarity: "稀有", color: "#c084fc", icon: "comet", desc: "旧时代机械上拆下的精密齿轮，仍能灵活转动。" },
  { id: "frozen_pearl", name: "冻湖珍珠", rarity: "史诗", color: "#f0abfc", icon: "heart", desc: "冰湖深处才有的冻珠，握在手里会透出微光。" },
]);
export const ICE_MATERIAL_BY_ID = Object.freeze(Object.fromEntries(ICE_MATERIALS.map(m => [m.id, m])));
export const ICE_MATERIAL_IDS = Object.freeze(ICE_MATERIALS.map(m => m.id));

export const CRAFT_RECIPES = Object.freeze([
  {
    id: "skin_arctic", name: "极地霜刃涂装", category: "skin", categoryName: "涂装", icon: "frost", color: "#7dd3fc",
    desc: "解锁「极地霜刃」：冰川银白合金配冰蓝流光。",
    cost: { ice_salt: 3, whale_bone: 2, aurora_sand: 1 },
    output: { skinId: "arctic_zero", name: "极地霜刃" },
  },
  {
    id: "skin_abyss", name: "深渊熔核涂装", category: "skin", categoryName: "涂装", icon: "comet", color: "#fb923c",
    desc: "解锁「深渊熔核」：黑曜熔岩配烈日橙金。",
    cost: { cold_iron: 3, star_ore: 2, deep_scale: 2, frozen_pearl: 1 },
    output: { skinId: "abyssal_ember", name: "深渊熔核" },
  },
  {
    id: "item_cryo", name: "液氮霜冻雷", category: "item", categoryName: "道具", icon: "frost", color: "#9be8ff",
    desc: "放入冒险道具袋（上限 5），战中按 C 键投掷。",
    cost: { ice_gel: 2, cold_iron: 2, deep_scale: 1 },
    output: { itemId: "cryo_mine", name: "液氮霜冻雷", max: 5 },
  },
  {
    id: "item_med", name: "纳米医疗针", category: "item", categoryName: "道具", icon: "heart", color: "#5ef2c2",
    desc: "放入冒险道具袋（上限 5），战中按 C 键回血。",
    cost: { frost_wood: 1, ice_salt: 2, ice_gel: 1, snow_cotton: 2 },
    output: { itemId: "med_stim", name: "纳米医疗针", max: 5 },
  },
  {
    id: "item_emp", name: "超频电磁雷", category: "item", categoryName: "道具", icon: "lightning", color: "#f5c451",
    desc: "放入冒险道具袋（上限 5），战中按 C 键破盾。",
    cost: { star_ore: 1, relic_gear: 2, cold_iron: 1 },
    output: { itemId: "emp_grenade", name: "超频电磁雷", max: 5 },
  },
  {
    id: "decor_whale", name: "霜鲸骨架吊饰", category: "decor", categoryName: "据点装饰", icon: "wave", color: "#7dd3fc",
    desc: "据点大厅吊起完整霜鲸骨架，铭记冰海远航。",
    cost: { whale_bone: 3, wreck_nail: 2, frost_wood: 2 },
    output: { decorId: "decor_whale", name: "霜鲸骨架吊饰" },
  },
  {
    id: "decor_aurora", name: "极光冰晶灯", category: "decor", categoryName: "据点装饰", icon: "nova", color: "#34d399",
    desc: "极光砂与冰晶胶铸成据点吊灯，夜色流转。",
    cost: { aurora_sand: 2, ice_gel: 3, frozen_pearl: 1, snow_cotton: 1 },
    output: { decorId: "decor_aurora", name: "极光冰晶灯" },
  },
  {
    id: "decor_gear", name: "遗落齿轮挂钟", category: "decor", categoryName: "据点装饰", icon: "comet", color: "#c084fc",
    desc: "旧时代齿轮拼成据点挂钟，在墙上持续转动。",
    cost: { relic_gear: 3, cold_iron: 2, wreck_nail: 2 },
    output: { decorId: "decor_gear", name: "遗落齿轮挂钟" },
  },
]);
export const CRAFT_RECIPE_BY_ID = Object.freeze(Object.fromEntries(CRAFT_RECIPES.map(r => [r.id, r])));
export const CRAFT_RECIPE_IDS = Object.freeze(CRAFT_RECIPES.map(r => r.id));
export const DECOR_RECIPES = Object.freeze(CRAFT_RECIPES.filter(r => r.category === "decor"));

export function createCraftingData(raw) {
  const out = { materials: {}, crafted: {}, decor: {}, craftedTotal: 0, materialsGained: 0, updatedAt: 0 };
  if (!raw || typeof raw !== "object") return out;
  if (raw.materials && typeof raw.materials === "object") {
    for (const id of ICE_MATERIAL_IDS) {
      const v = Math.floor(Number(raw.materials[id]) || 0);
      if (v > 0) out.materials[id] = v;
    }
  }
  if (raw.crafted && typeof raw.crafted === "object") {
    for (const id of CRAFT_RECIPE_IDS) {
      const v = Math.floor(Number(raw.crafted[id]) || 0);
      if (v > 0) out.crafted[id] = v;
    }
  }
  if (raw.decor && typeof raw.decor === "object") {
    for (const r of DECOR_RECIPES) {
      if (raw.decor[r.id] || raw.decor[r.output.decorId]) out.decor[r.id] = true;
    }
  }
  out.craftedTotal = Math.max(0, Math.floor(Number(raw.craftedTotal) || 0));
  out.materialsGained = Math.max(0, Math.floor(Number(raw.materialsGained) || 0));
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}
export function materialTotal(data) {
  return ICE_MATERIAL_IDS.reduce((a, id) => a + Math.max(0, Number(data?.materials?.[id]) || 0), 0);
}
export function addCraftingMaterials(data, grants) {
  const next = data && typeof data === "object" ? data : {};
  next.materials ||= {};
  const added = {};
  if (grants && typeof grants === "object") {
    for (const [id, n] of Object.entries(grants)) {
      if (!ICE_MATERIAL_BY_ID[id]) continue;
      const add = Math.max(0, Math.floor(Number(n) || 0));
      if (!add) continue;
      next.materials[id] = (Number(next.materials[id]) || 0) + add;
      added[id] = add;
    }
  }
  const sum = Object.values(added).reduce((a, b) => a + b, 0);
  next.materialsGained = (Number(next.materialsGained) || 0) + sum;
  next.updatedAt = Date.now();
  return added;
}
export function canCraftRecipe(data, recipeId, opts = {}) {
  const r = CRAFT_RECIPE_BY_ID[recipeId];
  if (!r) return { ok: false, reason: "invalid_recipe" };
  const mats = data?.materials || {};
  const missing = {};
  let enough = true;
  for (const [mid, need] of Object.entries(r.cost)) {
    const have = Number(mats[mid]) || 0;
    if (have < need) { missing[mid] = need - have; enough = false; }
  }
  if (r.category === "skin" && opts.skinUnlocked) return { ok: false, reason: "owned", label: "已解锁" };
  if (r.category === "decor" && (data?.decor?.[r.id] || opts.decorOwned)) return { ok: false, reason: "owned", label: "已拥有" };
  if (r.category === "item" && Number(opts.itemCount) >= (r.output.max || 5)) return { ok: false, reason: "max", label: "已达上限", max: r.output.max || 5 };
  if (!enough) return { ok: false, reason: "materials", missing, label: "材料不足" };
  return { ok: true, cost: { ...r.cost }, recipe: r };
}
export function craftRecipe(data, recipeId, opts = {}) {
  const check = canCraftRecipe(data, recipeId, opts);
  if (!check.ok) return check;
  const r = check.recipe;
  data.materials ||= {};
  data.crafted ||= {};
  data.decor ||= {};
  for (const [mid, need] of Object.entries(r.cost)) data.materials[mid] = (Number(data.materials[mid]) || 0) - need;
  data.crafted[r.id] = (Number(data.crafted[r.id]) || 0) + 1;
  data.craftedTotal = (Number(data.craftedTotal) || 0) + 1;
  if (r.category === "decor") data.decor[r.id] = true;
  data.updatedAt = Date.now();
  return { ok: true, recipeId: r.id, category: r.category, output: { ...r.output }, cost: { ...r.cost }, crafted: data.crafted[r.id] };
}
export function materialsFromFishing(result) {
  const kind = result?.kind || "";
  if (kind === "material") return { ice_salt: 1, frost_wood: 1, snow_cotton: 1 };
  if (kind === "relic") return { frozen_pearl: 1, aurora_sand: 1, star_ore: 1 };
  if (kind === "monster_bonked") return { whale_bone: 1, deep_scale: 1, ice_gel: 1 };
  return {};
}
export function materialsFromExpedition(result) {
  if (!result || typeof result !== "object") return {};
  const n = Math.max(0, Math.floor(Number(result.nodesCleared) || 0));
  const rel = Math.max(0, Math.floor(Number(result.relics) || 0));
  const win = !!result.victory;
  const grants = {
    frost_wood: Math.floor(n / 4),
    ice_salt: Math.floor(n / 5),
    whale_bone: rel,
    deep_scale: Math.floor(n / 12),
    aurora_sand: win ? 2 : 0,
    snow_cotton: Math.floor(n / 6),
    star_ore: win ? 2 : (n >= 10 ? 1 : 0),
    cold_iron: Math.floor(n / 10) + (win ? 1 : 0),
    ice_gel: Math.floor(n / 7),
    wreck_nail: Math.floor(n / 8),
    relic_gear: rel + (win ? 1 : 0),
    frozen_pearl: win ? 1 : 0,
  };
  const out = {};
  for (const [id, v] of Object.entries(grants)) if (v > 0) out[id] = v;
  return out;
}

export class CraftingStore {
  constructor() {
    this.listeners = new Set();
    this.data = this._load();
  }
  _load() {
    try { return createCraftingData(JSON.parse(localStorage.getItem(CRAFTING_SAVE_KEY) || "null")); }
    catch { return createCraftingData(null); }
  }
  save() {
    try { localStorage.setItem(CRAFTING_SAVE_KEY, JSON.stringify(this.data)); } catch {}
    for (const fn of this.listeners) fn(this.data);
  }
  addMaterials(grants) {
    const added = addCraftingMaterials(this.data, grants);
    if (Object.keys(added).length) this.save();
    return added;
  }
  grantFromFishing(result) {
    const grants = materialsFromFishing(result);
    if (!Object.keys(grants).length) return {};
    return this.addMaterials(grants);
  }
  grantFromExpedition(result) {
    const grants = materialsFromExpedition(result);
    if (!Object.keys(grants).length) return {};
    return this.addMaterials(grants);
  }
  craft(recipeId, opts = {}) {
    const res = craftRecipe(this.data, recipeId, opts);
    if (res.ok) this.save();
    return res;
  }
  materialCount(id) { return Number(this.data.materials?.[id]) || 0; }
  total() { return materialTotal(this.data); }
}
export const craftingStore = new CraftingStore();

// ---------- 冒险道具袋辅助 ----------
function _readAdvSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(ADVENTURE_SAVE_KEY) || "null");
    if (raw && typeof raw === "object") return raw;
  } catch {}
  return null;
}
export function adventureItemCount(id) {
  const save = _readAdvSave();
  if (save?.items && Number.isFinite(Number(save.items[id]))) return Number(save.items[id]);
  return id === "smoke" || id === "med_stim" ? 1 : 0;
}
export function addAdventureItem(id, max = 5) {
  let save = _readAdvSave();
  if (!save) save = { items: { smoke: 1, med_stim: 1 }, equippedItem: id };
  if (!save.items || typeof save.items !== "object") save.items = { smoke: 1, med_stim: 1 };
  const cur = Number(save.items[id]) || 0;
  if (cur >= max) return { ok: false, reason: "max", count: cur, max };
  save.items[id] = cur + 1;
  if (!save.equippedItem) save.equippedItem = id;
  try { localStorage.setItem(ADVENTURE_SAVE_KEY, JSON.stringify(save)); } catch {}
  const ai = window.__STARBLADE_ITEMS__;
  if (ai?.adv?.save) {
    ai.adv.save.items ||= save.items;
    ai.adv.save.items[id] = save.items[id];
    ai.adv._persist?.();
    ai._syncHud?.();
  }
  return { ok: true, count: save.items[id], max };
}

const CRAFT_CSS = `
#crafting-overlay{position:fixed;inset:0;z-index:100;background:rgba(2,6,14,.86);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:14px;}
#crafting-overlay.hidden{display:none!important;}
.craft-modal{width:min(1080px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:8px;padding:14px 17px;border-radius:18px;background:linear-gradient(160deg,rgba(9,19,34,.98),rgba(4,10,20,.99));border:1px solid rgba(125,211,252,.36);box-shadow:0 24px 90px rgba(0,0,0,.65),inset 0 0 0 1px rgba(255,255,255,.03);color:#e8f2ff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.craft-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.craft-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#7dd3fc;}
.craft-title{margin:2px 0 0;font-size:20px;font-weight:900;}
.craft-head-right{display:flex;align-items:center;gap:7px;margin-left:auto;flex-wrap:wrap;}
.craft-stat{display:flex;align-items:center;gap:5px;padding:6px 10px;border-radius:10px;background:rgba(125,211,252,.09);border:1px solid rgba(125,211,252,.28);font-size:10.5px;color:#cfeaff;}
.craft-stat b{font:900 14px/1 ui-monospace,Menlo,monospace;color:#fff;}
.craft-x{width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#cfe3ff;font-size:18px;line-height:1;cursor:pointer;}
.craft-section-title{display:flex;align-items:center;justify-content:space-between;font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.2px;color:#9dc7ee;}
.craft-section-title small{font-weight:700;color:#7d93b2;letter-spacing:0;}
.craft-materials{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;}
.craft-mat{display:flex;align-items:center;gap:5px;padding:5px 6px;border-radius:9px;border:1px solid rgba(255,255,255,.1);background:rgba(7,14,26,.8);min-width:0;}
.craft-mat.has{border-color:color-mix(in srgb,var(--mc,#7dd3fc) 42%,transparent);background:color-mix(in srgb,var(--mc,#7dd3fc) 7%,rgba(7,14,26,.9));}
.craft-mat-ic{width:24px;height:24px;flex:0 0 24px;border-radius:7px;display:flex;align-items:center;justify-content:center;border:1px solid color-mix(in srgb,var(--mc,#7dd3fc) 38%,transparent);color:var(--mc,#7dd3fc);background:color-mix(in srgb,var(--mc,#7dd3fc) 10%,rgba(7,14,26,.9));}
.craft-mat-ic .ic{width:15px;height:15px;}
.craft-mat-meta{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1;}
.craft-mat-meta b{font-size:10px;line-height:1.15;color:#dfeaf8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.craft-mat-meta small{font-size:8.5px;line-height:1.15;color:#7d93b2;}
.craft-mat-count{font:900 12px/1 ui-monospace,Menlo,monospace;color:#fff3c4;min-width:16px;text-align:right;}
.craft-mat:not(.has) .craft-mat-count{color:#5f748f;}
.craft-recipes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;overflow:auto;max-height:300px;padding:1px 4px 3px 1px;}
.craft-recipe{padding:8px 9px;border-radius:11px;border:1px solid rgba(255,255,255,.11);background:rgba(7,14,26,.82);display:flex;flex-direction:column;gap:5px;min-width:0;}
.craft-recipe.owned{border-color:rgba(125,211,252,.34);background:rgba(125,211,252,.05);}
.craft-recipe.ready{border-color:color-mix(in srgb,var(--rc,#7dd3fc) 42%,transparent);background:linear-gradient(160deg,color-mix(in srgb,var(--rc,#7dd3fc) 9%,rgba(7,14,26,.9)),rgba(6,11,22,.9));}
.craft-rhead{display:flex;gap:6px;align-items:flex-start;}
.craft-ric{width:26px;height:26px;flex:0 0 26px;border-radius:8px;display:flex;align-items:center;justify-content:center;border:1px solid color-mix(in srgb,var(--rc,#7dd3fc) 42%,transparent);color:var(--rc,#7dd3fc);background:color-mix(in srgb,var(--rc,#7dd3fc) 11%,rgba(7,14,26,.9));}
.craft-ric .ic{width:16px;height:16px;}
.craft-rname{font-size:11px;font-weight:900;line-height:1.2;color:#eef7ff;display:flex;align-items:center;gap:4px;flex-wrap:wrap;}
.craft-rtag{font:900 8px/1 ui-monospace,Menlo,monospace;padding:2px 4px;border-radius:999px;background:color-mix(in srgb,var(--rc,#7dd3fc) 15%,transparent);color:var(--rc,#7dd3fc);}
.craft-rdesc{font-size:9.5px;line-height:1.38;color:#9bb2cf;min-height:26px;}
.craft-cost{display:flex;flex-wrap:wrap;gap:3px;}
.craft-cost-item{font-size:8.8px;line-height:1.2;padding:2px 4px;border-radius:5px;background:rgba(255,255,255,.04);color:#8aa0c0;border:1px solid transparent;}
.craft-cost-item.ok{color:#b8ffd4;border-color:rgba(30,215,96,.22);background:rgba(30,215,96,.06);}
.craft-cost-item.lack{color:#ffb3c1;border-color:rgba(255,90,120,.24);background:rgba(255,90,120,.07);}
.craft-status-line{font-size:9.5px;color:#9db1cc;line-height:1.3;min-height:13px;}
.craft-btn{margin-top:auto;padding:6px 8px;border-radius:8px;border:1px solid rgba(125,211,252,.42);background:rgba(125,211,252,.15);color:#e2f6ff;font-size:10.5px;font-weight:900;cursor:pointer;}
.craft-btn:hover:not(:disabled){border-color:#7dd3fc;background:rgba(125,211,252,.25);}
.craft-btn:disabled{opacity:1;cursor:not-allowed;background:#172033;border-color:rgba(148,163,184,.28);color:#94a3b8;}
.craft-status{padding:6px 10px;border-radius:9px;background:rgba(6,12,24,.72);border:1px solid rgba(125,211,252,.15);font-size:10.5px;color:#cfe3ff;line-height:1.4;}
.craft-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:10px;color:#7d93b2;}
.craft-foot small{margin-right:auto;}
.craft-close-btn{padding:7px 13px;border-radius:9px;border:1px solid rgba(125,211,252,.32);background:rgba(125,211,252,.11);color:#dff6ff;font-size:11px;font-weight:900;cursor:pointer;}
@media (max-width:900px){.craft-materials{grid-template-columns:repeat(3,minmax(0,1fr));}.craft-recipes{grid-template-columns:repeat(2,minmax(0,1fr));}}
`;

export class CraftingMode {
  constructor(game) {
    this.game = game;
    this.store = craftingStore;
    this.overlay = null;
    this._from = "stronghold";
    this._lastMessage = "";
    this._injectStyles();
    this._mountDom();
    this._bind();
    window.addEventListener("starblade:fishing-catch", e => {
      const res = e.detail?.result || { kind: e.detail?.kind };
      const added = this.store.grantFromFishing(res);
      if (Object.keys(added).length) {
        this._lastMessage = `冰湖收获换来材料：${this._grantText(added)}`;
        if (this.isOpen()) this.render();
      }
    });
    window.addEventListener("starblade:expedition-finish", e => {
      const result = e.detail?.result;
      if (!result) return;
      const added = this.store.grantFromExpedition(result);
      if (Object.keys(added).length) {
        this._lastMessage = `远征带回冰海材料：${this._grantText(added)}`;
        if (this.isOpen()) this.render();
      }
    });
    if (typeof window !== "undefined") window.__STARBLADE_CRAFTING__ = this;
  }
  _injectStyles() {
    if (document.getElementById("crafting-style")) return;
    const st = document.createElement("style");
    st.id = "crafting-style";
    st.textContent = CRAFT_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (document.getElementById("crafting-overlay")) { this.overlay = document.getElementById("crafting-overlay"); return; }
    const el = document.createElement("div");
    el.id = "crafting-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="craft-modal">
        <header class="craft-head">
          <div>
            <div class="craft-kicker">冰海材料工坊</div>
            <h2 class="craft-title">材料与制作</h2>
          </div>
          <div class="craft-head-right">
            <span class="craft-stat">冰海材料 <b id="craft-total">0</b></span>
            <span class="craft-stat" style="border-color:rgba(192,132,252,.32);background:rgba(192,132,252,.08);color:#e5d4ff">已制作 <b id="craft-total-made" style="color:#f0e2ff">0</b></span>
            <button id="craft-close-x" class="craft-x" type="button" title="返回据点">×</button>
          </div>
        </header>
        <div class="craft-section-title"><span>十二种冰海材料</span><small>来自远征结算与冰湖垂钓的收获</small></div>
        <div id="craft-materials" class="craft-materials"></div>
        <div class="craft-section-title"><span>制作配方 · 涂装 / 道具 / 据点装饰</span><small>涂装解锁战甲配色 · 道具进入冒险道具袋 · 装饰摆进据点</small></div>
        <div id="craft-recipes" class="craft-recipes"></div>
        <div id="craft-status" class="craft-status">选择配方制作涂装、道具或据点装饰。</div>
        <div class="craft-foot">
          <small style="color:#9bb2d0">材料由远征归航/折返与冰湖垂钓自动结算 · [ESC] 返回据点</small>
          <button id="craft-close-btn" class="craft-close-btn" type="button">关闭工坊</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      const btn = e.target?.closest?.("[data-craft-btn]");
      if (btn && !btn.disabled) { this.craft(btn.dataset.craftBtn); return; }
      if (e.target?.closest?.("#craft-close-x") || e.target?.closest?.("#craft-close-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
      else if (e.code === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }
  _grantText(added) {
    return Object.entries(added).map(([id, n]) => `${ICE_MATERIAL_BY_ID[id]?.name || id} ×${n}`).join("、");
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
    document.getElementById("showroom-overlay")?.classList.add("hidden");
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
  _recipeState(r) {
    const opts = {};
    if (r.category === "skin") opts.skinUnlocked = skinStore.isUnlocked(r.output.skinId);
    else if (r.category === "decor") opts.decorOwned = !!this.store.data.decor?.[r.id];
    else if (r.category === "item") opts.itemCount = adventureItemCount(r.output.itemId);
    const can = canCraftRecipe(this.store.data, r.id, opts);
    let ownedText, btnText;
    if (r.category === "skin") {
      const unlocked = opts.skinUnlocked;
      ownedText = unlocked ? "已解锁涂装" : "尚未解锁";
      btnText = unlocked ? "已解锁" : can.ok ? "制作涂装" : "材料不足";
    } else if (r.category === "decor") {
      const owned = !!this.store.data.decor?.[r.id];
      ownedText = owned ? "已摆进据点" : "未摆放";
      btnText = owned ? "已拥有" : can.ok ? "制作装饰" : "材料不足";
    } else {
      ownedText = `道具袋持有 ${opts.itemCount} / ${r.output.max || 5}`;
      btnText = can.reason === "max" ? "已达上限" : can.ok ? "制作道具" : "材料不足";
    }
    return { can, opts, ownedText, btnText };
  }
  craft(recipeId) {
    const r = CRAFT_RECIPE_BY_ID[recipeId];
    if (!r) return { ok: false, reason: "invalid_recipe" };
    const st = this._recipeState(r);
    if (!st.can.ok) {
      this._lastMessage = `无法制作「${r.name}」：${st.can.label || st.can.reason}`;
      this.game.audio?.playWarning?.();
      this.render();
      return st.can;
    }
    let external = null;
    if (r.category === "skin") {
      if (!skinStore.isUnlocked(r.output.skinId)) {
        skinStore.data.unlocked.push(r.output.skinId);
        skinStore.save();
      }
      external = { skinId: r.output.skinId, unlocked: true };
      this._lastMessage = `制作成功：解锁涂装「${r.output.name}」！`;
    } else if (r.category === "item") {
      external = addAdventureItem(r.output.itemId, r.output.max || 5);
      if (!external.ok) {
        this._lastMessage = `道具袋已满（${r.output.name} 上限 ${r.output.max || 5}）`;
        this.render();
        return { ok: false, reason: "max" };
      }
      this._lastMessage = `制作成功：${r.output.name} ×1 已放入冒险道具袋（持有 ${external.count}/${r.output.max || 5}）。`;
    } else {
      this._lastMessage = `制作成功：「${r.output.name}」已摆进据点！`;
    }
    const res = this.store.craft(recipeId, st.opts);
    if (!res.ok) return res;
    res.external = external;
    this.game.audio?.playSynergy?.();
    window.__STARBLADE_STRONGHOLD__?.render?.();
    try { window.dispatchEvent(new CustomEvent("starblade:crafting-updated", { detail: { recipeId: res.recipeId, category: res.category, output: res.output } })); } catch {}
    this.render();
    return res;
  }
  render() {
    if (!this.overlay) return;
    const $ = id => this.overlay.querySelector("#" + id);
    const d = this.store.data;
    $("craft-total").textContent = String(materialTotal(d));
    $("craft-total-made").textContent = String(d.craftedTotal || 0);
    $("craft-materials").innerHTML = ICE_MATERIALS.map(m => {
      const c = Number(d.materials?.[m.id]) || 0;
      return `<div class="craft-mat ${c > 0 ? "has" : ""}" data-craft-mat="${m.id}" style="--mc:${m.color}" title="${m.desc}">
        <span class="craft-mat-ic">${iconSvg(m.icon)}</span>
        <span class="craft-mat-meta"><b>${m.name}</b><small>${m.rarity}</small></span>
        <span class="craft-mat-count" id="craft-mat-count-${m.id}">${c}</span>
      </div>`;
    }).join("");
    $("craft-recipes").innerHTML = CRAFT_RECIPES.map(r => {
      const st = this._recipeState(r);
      const isOwned = (r.category === "skin" && st.opts.skinUnlocked) || (r.category === "decor" && st.opts.decorOwned);
      const cost = Object.entries(r.cost).map(([mid, need]) => {
        const have = Number(d.materials?.[mid]) || 0;
        return `<span class="craft-cost-item ${have >= need ? "ok" : "lack"}" data-craft-cost="${r.id}:${mid}">${ICE_MATERIAL_BY_ID[mid].name} ${have}/${need}</span>`;
      }).join("");
      const countNote = r.category === "item" ? ` · 已制作 ×${d.crafted?.[r.id] || 0}` : "";
      return `<article class="craft-recipe ${isOwned ? "owned" : st.can.ok ? "ready" : ""}" data-craft-recipe="${r.id}" style="--rc:${r.color}">
        <div class="craft-rhead">
          <span class="craft-ric">${iconSvg(r.icon)}</span>
          <div><div class="craft-rname">${r.name}<span class="craft-rtag">${r.categoryName}</span></div><div class="craft-rdesc">${r.desc}</div></div>
        </div>
        <div class="craft-cost">${cost}</div>
        <div class="craft-status-line" data-craft-owned="${r.id}">${st.ownedText}${countNote}</div>
        <button type="button" class="craft-btn" data-craft-btn="${r.id}" ${st.can.ok ? "" : "disabled"}>${st.btnText}</button>
      </article>`;
    }).join("");
    $("craft-status").textContent = this._lastMessage || "选择配方制作涂装、道具或据点装饰。";
  }
}
