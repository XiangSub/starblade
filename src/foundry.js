// V0261 铸造工坊：据点新建筑（Lv.0–3），消耗建材扩建炉膛，用熔铸材料打造永久外观与起始部件（刃/柄/芯）并直接生效于战斗！
import { iconSvg } from "./icons.js";
import { strongholdStore } from "./stronghold.js";
import { skinStore } from "./skins.js";

export const FOUNDRY_SAVE_KEY = "starblade_foundry_v1";
export const FOUNDRY_MAX_LEVEL = 3;

export const FOUNDRY_LEVELS = Object.freeze([
  { level: 1, cost: 10, name: "炉火初燃", slots: 1, discount: 0,    desc: "点燃工坊熔炉：解锁 1 阶永久外观与起始部件，可同时装配 1 件起始部件。" },
  { level: 2, cost: 24, name: "精钢锻砧", slots: 2, discount: 0,    desc: "扩建精钢锻砧：解锁 2 阶外观与部件，起始部件槽位提升至 2 槽。" },
  { level: 3, cost: 48, name: "地心熔炉", slots: 3, discount: 0.15, desc: "引通地心主炉：解锁全部大师外观与部件，满编 3 槽（刃/柄/芯）且锻造省料 15%。" },
]);

export const FORGE_MATERIALS = Object.freeze([
  { id: "slag_iron",    name: "矿渣铁",   rarity: "普通", color: "#94a3b8", icon: "heavy",     desc: "清扫战区与熔炉废铁回收的粗炼钢锭。" },
  { id: "cinder_coal",  name: "余烬焦炭", rarity: "普通", color: "#fb923c", icon: "comet",     desc: "地心炉膛烧结的高热炭块，持续释放赤红火星。" },
  { id: "quench_oil",   name: "淬火机油", rarity: "稀有", color: "#38bdf8", icon: "frost",     desc: "精英机甲溢出的低温淬火液，能赋予锋刃蓝焰韧性。" },
  { id: "molten_core",  name: "熔核晶",   rarity: "稀有", color: "#ff5a36", icon: "nova",      desc: "高阶战区凝结的液态核心晶体，蕴含炽烈热能。" },
  { id: "titan_rivet",  name: "巨匠铆钉", rarity: "史诗", color: "#ffd166", icon: "hammer",    desc: "头目残骸上拆解的王朝精锻铆钉，重若千钧。" },
  { id: "dragon_ember", name: "龙炉余火", rarity: "史诗", color: "#f43f5e", icon: "lightning", desc: "深渊熔龙残存的不灭龙炎，可锻造传奇级外观与核心。" },
]);
export const FORGE_MATERIAL_BY_ID = Object.freeze(Object.fromEntries(FORGE_MATERIALS.map(m => [m.id, m])));
export const FORGE_MATERIAL_IDS = Object.freeze(FORGE_MATERIALS.map(m => m.id));

export const FOUNDRY_COSMETICS = Object.freeze([
  {
    id: "ember_halo",
    name: "熔炉余烬光环",
    en: "EMBER HALO",
    slotLabel: "战阵光环",
    reqLevel: 1,
    icon: "comet",
    color: "#fb923c",
    desc: "在角色脚下常驻旋转熔铁纹章与升腾金红余烬，战斗中永久可见。",
    cost: { slag_iron: 3, cinder_coal: 2 },
  },
  {
    id: "quench_cloak",
    name: "淬火蓝焰流光",
    en: "QUENCH TRAIL",
    slotLabel: "身法流光",
    reqLevel: 1,
    icon: "frost",
    color: "#38bdf8",
    desc: "移动与冲刺时从披风拖曳淬火电蓝火花流光，与冷钢刀光呼应。",
    cost: { slag_iron: 2, cinder_coal: 2, quench_oil: 2 },
  },
  {
    id: "anvil_crest",
    name: "铁砧王冠徽印",
    en: "ANVIL CREST",
    slotLabel: "悬浮徽印",
    reqLevel: 2,
    icon: "hammer",
    color: "#ffd166",
    desc: "角色周身环绕双枚精锻熔金符文并同步解锁「星耀黄金」战甲涂装。",
    cost: { molten_core: 2, quench_oil: 2, titan_rivet: 1 },
    unlockSkinId: "solar_emperor",
  },
  {
    id: "dragon_forge_aura",
    name: "龙炉真焰战体",
    en: "DRAGON FURNACE",
    slotLabel: "终极战体",
    reqLevel: 3,
    icon: "lightning",
    color: "#f43f5e",
    desc: "周身燃起炽红龙炉炎环与热浪脉冲，并同步解锁「深渊熔核」战甲涂装。",
    cost: { molten_core: 3, titan_rivet: 2, dragon_ember: 2 },
    unlockSkinId: "abyssal_ember",
  },
]);
export const FOUNDRY_COSMETIC_BY_ID = Object.freeze(Object.fromEntries(FOUNDRY_COSMETICS.map(c => [c.id, c])));
export const FOUNDRY_COSMETIC_IDS = Object.freeze(FOUNDRY_COSMETICS.map(c => c.id));

export const FOUNDRY_PART_SLOTS = Object.freeze([
  { id: "blade", name: "刃槽", color: "#ff5a36" },
  { id: "grip",  name: "柄槽", color: "#38bdf8" },
  { id: "core",  name: "芯槽", color: "#ffd166" },
]);

export const FOUNDRY_PARTS = Object.freeze([
  {
    id: "part_serrated_edge",
    name: "锯齿淬刃",
    slot: "blade",
    slotName: "刃",
    reqLevel: 1,
    icon: "chainsaw",
    color: "#ff5a36",
    desc: "开局伤害 +12%，暴击率 +5%。",
    cost: { slag_iron: 3, cinder_coal: 2 },
    bonuses: { dmgMult: 0.12, critChance: 0.05 },
  },
  {
    id: "part_tempered_edge",
    name: "长锋精锻刃",
    slot: "blade",
    slotName: "刃",
    reqLevel: 2,
    icon: "heavy",
    color: "#fb923c",
    desc: "开局攻击范围 +14%，击退力 +18%。",
    cost: { slag_iron: 3, molten_core: 2, quench_oil: 1 },
    bonuses: { rangeMult: 0.14, knockMult: 0.18 },
  },
  {
    id: "part_oiled_grip",
    name: "淬油疾柄",
    slot: "grip",
    slotName: "柄",
    reqLevel: 1,
    icon: "frost",
    color: "#38bdf8",
    desc: "开局攻速 +12%，移速 +8%。",
    cost: { slag_iron: 2, quench_oil: 2 },
    bonuses: { atkSpeedMult: 0.12, speedMult: 0.08 },
  },
  {
    id: "part_anvil_pommel",
    name: "铁砧配重柄",
    slot: "grip",
    slotName: "柄",
    reqLevel: 2,
    icon: "parry",
    color: "#7dd3fc",
    desc: "开局弹反窗口与右键恢复 +18%，看破伤害 +25%。",
    cost: { slag_iron: 4, quench_oil: 1, titan_rivet: 1 },
    bonuses: { parryWindowMult: 0.18, parryDmgMult: 0.25 },
  },
  {
    id: "part_cinder_core",
    name: "余烬蓄能芯",
    slot: "core",
    slotName: "芯",
    reqLevel: 2,
    icon: "nova",
    color: "#ffd166",
    desc: "开局自带 +35 能量，能量获取效率 +15%。",
    cost: { cinder_coal: 3, molten_core: 2 },
    bonuses: { startEnergy: 35, energyGainMult: 0.15 },
  },
  {
    id: "part_dragon_core",
    name: "熔心龙核",
    slot: "core",
    slotName: "芯",
    reqLevel: 3,
    icon: "heart",
    color: "#f43f5e",
    desc: "开局最大生命 +25、获得 1 层起始星盾、伤害 +8%。",
    cost: { molten_core: 3, titan_rivet: 2, dragon_ember: 2 },
    bonuses: { maxHp: 25, startShield: true, dmgMult: 0.08 },
  },
]);
export const FOUNDRY_PART_BY_ID = Object.freeze(Object.fromEntries(FOUNDRY_PARTS.map(p => [p.id, p])));
export const FOUNDRY_PART_IDS = Object.freeze(FOUNDRY_PARTS.map(p => p.id));

export function createFoundryData(raw) {
  const out = {
    level: 0,
    materials: {},
    unlockedCosmetics: [],
    equippedCosmetics: [],
    unlockedParts: [],
    equippedParts: { blade: null, grip: null, core: null },
    totalForged: 0,
    updatedAt: 0,
  };
  if (!raw || typeof raw !== "object") return out;
  out.level = Math.max(0, Math.min(FOUNDRY_MAX_LEVEL, Math.floor(Number(raw.level) || 0)));
  if (raw.materials && typeof raw.materials === "object") {
    for (const id of FORGE_MATERIAL_IDS) {
      const v = Math.floor(Number(raw.materials[id]) || 0);
      if (v > 0) out.materials[id] = v;
    }
  }
  if (Array.isArray(raw.unlockedCosmetics)) {
    for (const id of raw.unlockedCosmetics) {
      if (FOUNDRY_COSMETIC_BY_ID[id] && !out.unlockedCosmetics.includes(id)) out.unlockedCosmetics.push(id);
    }
  }
  if (Array.isArray(raw.equippedCosmetics)) {
    for (const id of raw.equippedCosmetics) {
      if (out.unlockedCosmetics.includes(id) && !out.equippedCosmetics.includes(id)) out.equippedCosmetics.push(id);
    }
  }
  if (Array.isArray(raw.unlockedParts)) {
    for (const id of raw.unlockedParts) {
      if (FOUNDRY_PART_BY_ID[id] && !out.unlockedParts.includes(id)) out.unlockedParts.push(id);
    }
  }
  if (raw.equippedParts && typeof raw.equippedParts === "object") {
    let used = 0;
    const maxSlots = getFoundrySlotLimit(out.level);
    for (const slot of ["blade", "grip", "core"]) {
      const pid = raw.equippedParts[slot];
      const part = FOUNDRY_PART_BY_ID[pid];
      if (part && part.slot === slot && out.unlockedParts.includes(pid) && used < maxSlots) {
        out.equippedParts[slot] = pid;
        used++;
      }
    }
  }
  out.totalForged = Math.max(0, Math.floor(Number(raw.totalForged) || 0));
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}

export function getFoundrySlotLimit(level) {
  const lv = Math.max(0, Math.min(FOUNDRY_MAX_LEVEL, Math.floor(Number(level) || 0)));
  return lv > 0 ? FOUNDRY_LEVELS[lv - 1].slots : 0;
}

export function getFoundryCostDiscount(level) {
  const lv = Math.max(0, Math.min(FOUNDRY_MAX_LEVEL, Math.floor(Number(level) || 0)));
  return lv > 0 ? (FOUNDRY_LEVELS[lv - 1].discount || 0) : 0;
}

export function effectiveForgeCost(baseCost, level) {
  const disc = getFoundryCostDiscount(level);
  const out = {};
  for (const [mid, n] of Object.entries(baseCost || {})) {
    out[mid] = Math.max(1, Math.round(n * (1 - disc)));
  }
  return out;
}

export function getEquippedPartList(data) {
  const out = [];
  if (!data?.equippedParts) return out;
  for (const slot of ["blade", "grip", "core"]) {
    const pid = data.equippedParts[slot];
    if (pid && FOUNDRY_PART_BY_ID[pid] && data.unlockedParts?.includes(pid)) {
      out.push(FOUNDRY_PART_BY_ID[pid]);
    }
  }
  return out;
}

export function computeFoundryBonuses(data) {
  const out = {
    dmgMult: 0, critChance: 0, rangeMult: 0, knockMult: 0,
    atkSpeedMult: 0, speedMult: 0, parryWindowMult: 0, parryDmgMult: 0,
    startEnergy: 0, energyGainMult: 0, maxHp: 0, startShield: false,
  };
  for (const part of getEquippedPartList(data)) {
    const b = part.bonuses || {};
    for (const [k, v] of Object.entries(b)) {
      if (k === "startShield") out.startShield = out.startShield || !!v;
      else out[k] = (Number(out[k]) || 0) + (Number(v) || 0);
    }
  }
  return out;
}

export function canUpgradeFoundry(data, strongholdMaterials) {
  const lv = Math.max(0, Math.min(FOUNDRY_MAX_LEVEL, Math.floor(Number(data?.level) || 0)));
  if (lv >= FOUNDRY_MAX_LEVEL) return { ok: false, reason: "max", level: lv };
  const next = FOUNDRY_LEVELS[lv];
  const have = Math.max(0, Math.floor(Number(strongholdMaterials) || 0));
  if (have < next.cost) return { ok: false, reason: "materials", cost: next.cost, have, need: next.cost - have };
  return { ok: true, cost: next.cost, level: next.level, name: next.name, slots: next.slots };
}

export function canForgeItem(data, kind, id) {
  const item = kind === "cosmetic" ? FOUNDRY_COSMETIC_BY_ID[id] : FOUNDRY_PART_BY_ID[id];
  if (!item) return { ok: false, reason: "invalid" };
  const unlockedList = kind === "cosmetic" ? (data?.unlockedCosmetics || []) : (data?.unlockedParts || []);
  if (unlockedList.includes(id)) return { ok: false, reason: "owned" };
  const lv = Math.floor(Number(data?.level) || 0);
  if (lv < item.reqLevel) return { ok: false, reason: "level", reqLevel: item.reqLevel };
  const cost = effectiveForgeCost(item.cost, lv);
  const mats = data?.materials || {};
  const missing = {};
  let ok = true;
  for (const [mid, need] of Object.entries(cost)) {
    const have = Math.floor(Number(mats[mid]) || 0);
    if (have < need) { missing[mid] = need - have; ok = false; }
  }
  if (!ok) return { ok: false, reason: "materials", cost, missing };
  return { ok: true, cost, item };
}

export function forgeItem(data, kind, id) {
  const check = canForgeItem(data, kind, id);
  if (!check.ok) return check;
  data.materials ||= {};
  for (const [mid, need] of Object.entries(check.cost)) {
    data.materials[mid] = Math.max(0, Math.floor(Number(data.materials[mid]) || 0) - need);
  }
  if (kind === "cosmetic") {
    data.unlockedCosmetics ||= [];
    data.equippedCosmetics ||= [];
    data.unlockedCosmetics.push(id);
    if (!data.equippedCosmetics.includes(id)) data.equippedCosmetics.push(id);
  } else {
    data.unlockedParts ||= [];
    data.equippedParts ||= { blade: null, grip: null, core: null };
    data.unlockedParts.push(id);
    const limit = getFoundrySlotLimit(data.level);
    const curCount = getEquippedPartList(data).length;
    if (!data.equippedParts[check.item.slot] && curCount < limit) {
      data.equippedParts[check.item.slot] = id;
    }
  }
  data.totalForged = (Number(data.totalForged) || 0) + 1;
  data.updatedAt = Date.now();
  return { ok: true, kind, id, item: check.item, cost: check.cost };
}

export function toggleFoundryCosmetic(data, id) {
  if (!FOUNDRY_COSMETIC_BY_ID[id] || !data?.unlockedCosmetics?.includes(id)) return { ok: false, reason: "locked" };
  data.equippedCosmetics ||= [];
  const idx = data.equippedCosmetics.indexOf(id);
  const equipped = idx < 0;
  if (equipped) data.equippedCosmetics.push(id);
  else data.equippedCosmetics.splice(idx, 1);
  data.updatedAt = Date.now();
  return { ok: true, id, equipped };
}

export function equipFoundryPart(data, id) {
  const part = FOUNDRY_PART_BY_ID[id];
  if (!part || !data?.unlockedParts?.includes(id)) return { ok: false, reason: "locked" };
  data.equippedParts ||= { blade: null, grip: null, core: null };
  // Clicking already equipped part unequips it
  if (data.equippedParts[part.slot] === id) {
    data.equippedParts[part.slot] = null;
    data.updatedAt = Date.now();
    return { ok: true, id, slot: part.slot, equipped: false };
  }
  const limit = getFoundrySlotLimit(data.level);
  const curEquipped = getEquippedPartList(data);
  const replacingSameSlot = !!data.equippedParts[part.slot];
  if (!replacingSameSlot && curEquipped.length >= limit) {
    return { ok: false, reason: "slot_limit", limit, active: curEquipped.length };
  }
  data.equippedParts[part.slot] = id;
  data.updatedAt = Date.now();
  return { ok: true, id, slot: part.slot, equipped: true };
}

export function applyFoundryPartsToPlayer(player, data) {
  if (!player || !data) return null;
  const parts = getEquippedPartList(data);
  if (!parts.length) return null;
  const b = computeFoundryBonuses(data);
  if (b.dmgMult) player.dmgMult = +(player.dmgMult * (1 + b.dmgMult)).toFixed(4);
  if (b.critChance) player.critChance = +(player.critChance + b.critChance).toFixed(4);
  if (b.rangeMult) player.rangeMult = +(player.rangeMult * (1 + b.rangeMult)).toFixed(4);
  if (b.knockMult) player.knockMult = +(player.knockMult * (1 + b.knockMult)).toFixed(4);
  if (b.atkSpeedMult) player.atkSpeedMult = +(player.atkSpeedMult * (1 + b.atkSpeedMult)).toFixed(4);
  if (b.speedMult) player.speedMult = +(player.speedMult * (1 + b.speedMult)).toFixed(4);
  if (b.parryWindowMult) player.parryWindowMult = +(player.parryWindowMult * (1 + b.parryWindowMult)).toFixed(4);
  if (b.parryDmgMult) player.parryDmgMult = +(player.parryDmgMult * (1 + b.parryDmgMult)).toFixed(4);
  if (b.energyGainMult) player.energyGainMult = +(player.energyGainMult * (1 + b.energyGainMult)).toFixed(4);
  if (b.startEnergy) player.energy = Math.min(100, (player.energy || 0) + b.startEnergy);
  if (b.maxHp && player.maxHp > 1) {
    player.maxHp += b.maxHp;
    player.hp += b.maxHp;
  }
  if (b.startShield && player.maxHp > 1) {
    player.shieldReady = true;
  }
  player.foundryParts = parts.map(p => p.id);
  return { parts: player.foundryParts, bonuses: b };
}

export class FoundryStore {
  constructor() {
    this.listeners = new Set();
    this.data = this._load();
  }
  _load() {
    try { return createFoundryData(JSON.parse(localStorage.getItem(FOUNDRY_SAVE_KEY) || "null")); }
    catch { return createFoundryData(null); }
  }
  save() {
    try { localStorage.setItem(FOUNDRY_SAVE_KEY, JSON.stringify(this.data)); } catch {}
    for (const fn of this.listeners) fn(this.data);
  }
  addMaterials(grants) {
    if (!grants || typeof grants !== "object") return {};
    this.data.materials ||= {};
    const added = {};
    for (const [id, n] of Object.entries(grants)) {
      if (!FORGE_MATERIAL_BY_ID[id]) continue;
      const v = Math.max(0, Math.floor(Number(n) || 0));
      if (!v) continue;
      this.data.materials[id] = (Math.floor(Number(this.data.materials[id]) || 0)) + v;
      added[id] = v;
    }
    if (Object.keys(added).length) {
      this.data.updatedAt = Date.now();
      this.save();
    }
    return added;
  }
  upgradeBuilding() {
    const check = canUpgradeFoundry(this.data, strongholdStore.data.materials);
    if (!check.ok) return check;
    strongholdStore.data.materials = Math.max(0, Math.floor(Number(strongholdStore.data.materials) || 0) - check.cost);
    strongholdStore.data.updatedAt = Date.now();
    strongholdStore.save();
    this.data.level = check.level;
    this.data.updatedAt = Date.now();
    this.save();
    return check;
  }
  forge(kind, id) {
    const res = forgeItem(this.data, kind, id);
    if (res.ok) {
      if (kind === "cosmetic" && res.item?.unlockSkinId && !skinStore.isUnlocked(res.item.unlockSkinId)) {
        skinStore.data.unlocked.push(res.item.unlockSkinId);
        skinStore.save();
      }
      this.save();
    }
    return res;
  }
  toggleCosmetic(id) {
    const res = toggleFoundryCosmetic(this.data, id);
    if (res.ok) this.save();
    return res;
  }
  equipPart(id) {
    const res = equipFoundryPart(this.data, id);
    if (res.ok) this.save();
    return res;
  }
  getBonuses() { return computeFoundryBonuses(this.data); }
  getEquippedCosmetics() { return (this.data.equippedCosmetics || []).slice(); }
  getEquippedParts() { return getEquippedPartList(this.data); }
}
export const foundryStore = new FoundryStore();

const FOUNDRY_CSS = `
#foundry-overlay{position:fixed;inset:0;z-index:99;background:rgba(4,7,14,.86);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:12px;}
#foundry-overlay.hidden{display:none!important;}
.fd-modal{width:min(1120px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:8px;padding:13px 16px;border-radius:18px;background:linear-gradient(160deg,rgba(20,13,12,.98),rgba(8,10,18,.98));border:1px solid rgba(255,140,66,.44);box-shadow:0 24px 90px rgba(0,0,0,.68),inset 0 0 0 1px rgba(255,209,102,.06);color:#f3ece4;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.fd-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.fd-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#ff9f43;}
.fd-title{margin:2px 0 0;font-size:20px;font-weight:900;letter-spacing:.4px;color:#fff4e2;}
.fd-head-right{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap;}
.fd-pill{display:flex;align-items:center;gap:5px;padding:4px 9px;border-radius:5px;background:rgba(255,255,255,.035);border:0;border-left:2.5px solid rgba(255,159,67,.72);font-size:11px;color:#d6cbbd;}
.fd-pill b{font:900 13.5px/1 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums;color:#fff7e6;}
.fd-div{width:1px;height:20px;background:rgba(148,163,184,.26);margin:0 2px;}
.fd-up-btn{padding:6px 12px;border-radius:9px;border:1px solid rgba(255,209,102,.52);background:linear-gradient(135deg,rgba(255,107,53,.32),rgba(255,209,102,.2));color:#fff5d6;font-size:11.5px;font-weight:900;cursor:pointer;}
.fd-up-btn:hover:not(:disabled){border-color:#ffd166;background:linear-gradient(135deg,rgba(255,107,53,.45),rgba(255,209,102,.3));}
.fd-up-btn:disabled{opacity:1;cursor:not-allowed;background:#172033;border-color:rgba(148,163,184,.28);color:#94a3b8;}
.fd-x{width:30px;height:30px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#f3ece4;font-size:18px;line-height:1;cursor:pointer;}
.fd-mats{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;}
.fd-mat{display:flex;align-items:center;gap:6px;padding:5px 8px;border-radius:9px;background:rgba(15,21,34,.84);border:1px solid rgba(148,163,184,.18);min-width:0;}
.fd-mat.has{border-color:color-mix(in srgb,var(--mc,#94a3b8) 48%,transparent);background:color-mix(in srgb,var(--mc,#94a3b8) 10%,rgba(15,21,34,.9));}
.fd-mat .ic{width:15px;height:15px;color:var(--mc,#94a3b8);flex:0 0 15px;}
.fd-mat-name{font-size:10.5px;font-weight:700;color:#e7dfd5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.fd-mat-qty{margin-left:auto;font:900 13px/1 -apple-system,"PingFang SC",sans-serif;font-variant-numeric:tabular-nums;color:#8fa6c4;}
.fd-mat.has .fd-mat-qty{color:var(--mc,#fff);}
.fd-body{display:grid;grid-template-columns:1fr 1.35fr;gap:10px;min-height:0;flex:1;overflow:hidden;}
.fd-col{display:flex;flex-direction:column;gap:6px;min-height:0;background:rgba(12,15,24,.72);border:1px solid rgba(255,159,67,.18);border-radius:12px;padding:9px 10px;overflow:hidden;}
.fd-col-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:4px;border-bottom:1px solid rgba(255,255,255,.07);}
.fd-col-title{font-size:13px;font-weight:900;color:#ffd8a8;}
.fd-col-sub{font-size:10px;color:#9daec7;}
.fd-list{display:grid;grid-template-columns:1fr;gap:6px;overflow-y:auto;padding-right:2px;flex:1;align-content:stretch;}
.fd-parts-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;overflow-y:auto;padding-right:2px;flex:1;grid-auto-rows:1fr;}
.fd-item{padding:8px 10px;border-radius:10px;background:rgba(18,22,34,.9);border:1px solid rgba(255,255,255,.12);display:flex;flex-direction:column;gap:5px;}
.fd-item.equipped{border-color:color-mix(in srgb,var(--ic,#ff9f43) 72%,transparent);background:color-mix(in srgb,var(--ic,#ff9f43) 12%,rgba(18,22,34,.92));box-shadow:inset 0 0 12px color-mix(in srgb,var(--ic,#ff9f43) 12%,transparent);}
.fd-item.locked{opacity:.92;border-color:rgba(148,163,184,.18);}
.fd-item-top{display:flex;align-items:center;gap:6px;}
.fd-ic{width:22px;height:22px;border-radius:6px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);color:var(--ic,#ff9f43);flex:0 0 22px;}
.fd-ic .ic{width:14px;height:14px;}
.fd-item-name{font-size:12px;font-weight:900;color:#fff6ea;}
.fd-badge{margin-left:auto;font-size:9.5px;font-weight:800;padding:2px 6px;border-radius:999px;background:rgba(255,255,255,.07);color:var(--ic,#ffd166);}
.fd-item-desc{font-size:10px;line-height:1.38;color:#b2c0d4;}
.fd-item-foot{display:flex;align-items:center;gap:6px;margin-top:auto;padding-top:2px;}
.fd-costs{display:flex;flex-wrap:wrap;gap:4px;font-size:9.5px;color:#d6cbbd;flex:1;}
.fd-cost-chip{padding:1px 5px;border-radius:5px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);}
.fd-cost-chip.miss{color:#fda4af;border-color:rgba(248,113,113,.4);}
.fd-act-btn{padding:4px 9px;border-radius:7px;border:1px solid rgba(255,159,67,.45);background:rgba(255,140,66,.2);color:#fff4dc;font-size:10.5px;font-weight:900;cursor:pointer;white-space:nowrap;}
.fd-act-btn:hover:not(:disabled){border-color:#ffd166;background:rgba(255,140,66,.34);}
.fd-act-btn.on{border-color:#4ade80;background:rgba(34,197,94,.22);color:#dcfce7;}
.fd-act-btn:disabled{opacity:1;cursor:not-allowed;background:#172033;border-color:rgba(148,163,184,.28);color:#94a3b8;}
.fd-foot{display:flex;align-items:center;gap:8px;padding-top:2px;}
.fd-status{font-size:10.5px;color:#ffd8a8;margin-right:auto;}
.fd-btn{padding:6px 13px;border-radius:8px;border:1px solid rgba(255,159,67,.36);background:rgba(255,159,67,.12);color:#fff3de;font-size:11px;font-weight:900;cursor:pointer;}
.fd-btn:hover{border-color:#ffd166;background:rgba(255,159,67,.24);}
`;

function drawFoundryCosmetics(ctx, isBloom, game, player, store) {
  if (!ctx || !player) return;
  const equipped = store.getEquippedCosmetics();
  if (!equipped.length) return;
  const t = game.time || 0;

  // Track smooth world-space motion ribbon for Quench Cloak trail
  if (equipped.includes("quench_cloak") && !isBloom) {
    player._quenchTrail ||= [];
    const last = player._quenchTrail[player._quenchTrail.length - 1];
    if (!last || Math.hypot(player.x - last.x, player.y - last.y) >= 4) {
      player._quenchTrail.push({ x: player.x, y: player.y });
      if (player._quenchTrail.length > 18) player._quenchTrail.shift();
    }
  }

  // 1. 淬火蓝焰流光 (bold electric quenched-blue twin ribbon streaming behind hero movement!)
  if (equipped.includes("quench_cloak")) {
    const pts = player._quenchTrail?.length >= 3 ? player._quenchTrail : (player.scarf || []);
    if (pts.length >= 2) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 1; i < pts.length; i++) {
        const frac = i / (pts.length - 1);
        const a = pts[i - 1], b = pts[i];
        ctx.strokeStyle = isBloom ? "#38bdf8" : "#7dd3fc";
        ctx.globalAlpha = (isBloom ? 0.78 : 0.86) * frac;
        ctx.lineWidth = (isBloom ? 14 : 6.5) * frac;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y + 4);
        ctx.lineTo(b.x, b.y + 4);
        ctx.stroke();

        if (!isBloom) {
          ctx.strokeStyle = "#f0f9ff";
          ctx.globalAlpha = 0.9 * frac;
          ctx.lineWidth = 2.4 * frac;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y + 4);
          ctx.lineTo(b.x, b.y + 4);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  ctx.save();
  ctx.translate(player.x, player.y);

  // 2. 熔炉余烬光环 (wide rotating molten-iron forge sigil clearly outside hero silhouette + rising ember sparks!)
  if (equipped.includes("ember_halo")) {
    ctx.save();
    ctx.translate(0, 18);
    ctx.scale(1, 0.50);
    ctx.rotate(t * 1.4);

    ctx.strokeStyle = isBloom ? "#ff6b35" : "#ffd166";
    ctx.globalAlpha = isBloom ? 0.78 : 0.92;
    ctx.lineWidth = isBloom ? 9 : 3.2;
    ctx.setLineDash([18, 9]);
    ctx.beginPath();
    ctx.arc(0, 0, 50, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = "#ff5a36";
    ctx.globalAlpha = isBloom ? 0.65 : 0.78;
    ctx.lineWidth = isBloom ? 5 : 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, 39, 0, Math.PI * 2);
    ctx.stroke();

    // 6 orbiting ember studs around the floor sigil
    if (!isBloom) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        ctx.fillStyle = "#fff7d6";
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 50, Math.sin(a) * 50, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 3. 龙炉真焰战体 (commanding crimson-gold Dragon Furnace flame corona & dual counter-rotating flame arcs!)
  if (equipped.includes("dragon_forge_aura")) {
    const pulse = 0.78 + Math.sin(t * 6.5) * 0.22;
    const rad = isBloom ? 66 : 56;
    const grad = ctx.createRadialGradient(0, 0, 22, 0, 0, rad);
    grad.addColorStop(0, "rgba(255, 209, 102, 0)");
    grad.addColorStop(0.55, `rgba(244, 63, 94, ${(isBloom ? 0.36 : 0.22) * pulse})`);
    grad.addColorStop(0.82, `rgba(255, 107, 53, ${(isBloom ? 0.26 : 0.16) * pulse})`);
    grad.addColorStop(1, "rgba(244, 63, 94, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();

    // Dual fiery dragon-flame crown arcs clearly framing hero
    for (let k = 0; k < 2; k++) {
      const start = t * 2.4 + k * Math.PI;
      ctx.strokeStyle = k === 0 ? "#f43f5e" : "#ff9f1c";
      ctx.globalAlpha = (isBloom ? 0.84 : 0.92) * pulse;
      ctx.lineWidth = isBloom ? 7.5 : 3.0;
      ctx.beginPath();
      ctx.arc(0, 0, 44 + Math.sin(t * 7 + k) * 2.5, start, start + Math.PI * 0.72);
      ctx.stroke();
    }
  }

  // 4. 铁砧王冠徽印 (prominent twin orbiting forged-gold Anvil Crest runes clearly outside hero!)
  if (equipped.includes("anvil_crest")) {
    for (let k = 0; k < 2; k++) {
      const ang = t * 2.2 + k * Math.PI + 0.45;
      const rx = Math.cos(ang) * 56;
      const ry = Math.sin(ang) * 34 - 8;
      ctx.save();
      ctx.translate(rx, ry);

      // Warm golden rune halo
      const rg = ctx.createRadialGradient(0, 0, 2, 0, 0, isBloom ? 22 : 16);
      rg.addColorStop(0, "rgba(255, 248, 210, 0.92)");
      rg.addColorStop(0.55, "rgba(255, 209, 102, 0.55)");
      rg.addColorStop(1, "rgba(255, 140, 66, 0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, isBloom ? 22 : 16, 0, Math.PI * 2);
      ctx.fill();

      // Stylized forged Anvil Crown glyph (top horn + waist + base)
      ctx.fillStyle = isBloom ? "#ffd166" : "#fff8dc";
      ctx.strokeStyle = "#ff9f1c";
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.96;
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(10, -4);
      ctx.lineTo(7, 1);
      ctx.lineTo(4, 2);
      ctx.lineTo(7, 7);
      ctx.lineTo(-7, 7);
      ctx.lineTo(-4, 2);
      ctx.lineTo(-7, 1);
      ctx.closePath();
      ctx.fill();
      if (!isBloom) ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

export class FoundryMode {
  constructor(game) {
    this.game = game;
    this.store = foundryStore;
    this.overlay = null;
    this._from = "stronghold";
    this._lastMsg = "";
    this._injectStyles();
    this._mountDom();
    this._bind();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_FOUNDRY__ = this;
  }
  _injectStyles() {
    if (document.getElementById("foundry-style")) return;
    const st = document.createElement("style");
    st.id = "foundry-style";
    st.textContent = FOUNDRY_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (document.getElementById("foundry-overlay")) { this.overlay = document.getElementById("foundry-overlay"); return; }
    const el = document.createElement("div");
    el.id = "foundry-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="fd-modal">
        <header class="fd-head">
          <div>
            <div class="fd-kicker">据点新建筑</div>
            <h2 class="fd-title">地心铸造工坊</h2>
          </div>
          <div class="fd-head-right">
            <span class="fd-pill">炉膛 <b id="fd-level">0 / 3 级</b></span>
            <span class="fd-pill">据点建材 <b id="fd-sh-mats">0</b></span>
            <span class="fd-pill">起始槽位 <b id="fd-slots">0 / 0</b></span>
            <span class="fd-div" aria-hidden="true"></span>
            <button id="fd-open-market" class="fd-up-btn" type="button" style="border-color:rgba(255,209,102,.52);background:rgba(255,209,102,.15);color:#fff6cc">材料行情</button>
            <button id="fd-open-quest" class="fd-up-btn" type="button" style="border-color:rgba(56,242,255,.5);background:rgba(56,242,255,.14);color:#dcf8ff">铁匠任务线</button>
            <button id="fd-upgrade-btn" class="fd-up-btn" type="button">扩建工坊</button>
            <button id="fd-close" class="fd-x" type="button" title="返回据点">×</button>
          </div>
        </header>
        <div id="fd-mats" class="fd-mats"></div>
        <div class="fd-body">
          <section class="fd-col">
            <div class="fd-col-head">
              <span class="fd-col-title">永久外观锻造</span>
              <span class="fd-col-sub" id="fd-cos-count">0 / 4 已打造</span>
            </div>
            <div id="fd-cosmetics" class="fd-list"></div>
          </section>
          <section class="fd-col">
            <div class="fd-col-head">
              <span class="fd-col-title">起始部件锻造（刃 / 柄 / 芯）</span>
              <span class="fd-col-sub" id="fd-part-summary">未装配起始部件</span>
            </div>
            <div id="fd-parts" class="fd-parts-grid"></div>
          </section>
        </div>
        <footer class="fd-foot">
          <span id="fd-status" class="fd-status">通关卡、击败精英/头目或完成远征自动收集熔铸材料。</span>
          <button id="fd-open-dynasty" class="fd-btn" type="button" style="border-color:rgba(244,63,94,.58);background:rgba(244,63,94,.16);color:#ffe2e7">王朝通关礼</button>
          <button id="fd-open-defense" class="fd-btn" type="button" style="border-color:rgba(255,90,54,.62);background:rgba(255,90,54,.2);color:#ffe4dc">守炉模式 · 15 波</button>
          <button id="fd-open-legacy" class="fd-btn" type="button" style="border-color:rgba(255,209,102,.52);color:#fff5cc">兵器传承 · 名刃铭刻</button>
          <button id="fd-back-btn" class="fd-btn" type="button">返回据点</button>
        </footer>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      if (e.target?.closest?.("#fd-open-market")) { window.__STARBLADE_MAT_MARKET__?.open?.("foundry"); return; }
      if (e.target?.closest?.("#fd-open-quest")) { window.__STARBLADE_BLACKSMITH_QUEST__?.open?.("foundry"); return; }
      if (e.target?.closest?.("#fd-upgrade-btn")) { this.upgrade(); return; }
      const fCos = e.target?.closest?.("[data-fd-forge-cos]");
      if (fCos && !fCos.disabled) { this.forge("cosmetic", fCos.dataset.fdForgeCos); return; }
      const tCos = e.target?.closest?.("[data-fd-toggle-cos]");
      if (tCos) { this.toggleCosmetic(tCos.dataset.fdToggleCos); return; }
      const fPart = e.target?.closest?.("[data-fd-forge-part]");
      if (fPart && !fPart.disabled) { this.forge("part", fPart.dataset.fdForgePart); return; }
      const eqPart = e.target?.closest?.("[data-fd-equip-part]");
      if (eqPart) { this.equipPart(eqPart.dataset.fdEquipPart); return; }
      if (e.target?.closest?.("#fd-open-dynasty")) { window.__STARBLADE_DYNASTY_REWARDS__?.open?.("foundry"); return; }
      if (e.target?.closest?.("#fd-open-defense")) { window.__STARBLADE_FURNACE_DEFENSE__?.start?.(); return; }
      if (e.target?.closest?.("#fd-open-legacy")) { window.__STARBLADE_LEGACY__?.open?.("foundry"); return; }
      if (e.target?.closest?.("#fd-close") || e.target?.closest?.("#fd-back-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
    }, true);
    window.addEventListener("starblade:expedition-finish", e => {
      const r = e.detail?.result;
      if (!r) return;
      const grant = { slag_iron: Math.max(1, Math.floor((r.nodesCleared || 0) / 5)), cinder_coal: 1 };
      if (r.victory) { grant.molten_core = 1; grant.titan_rivet = 1; }
      this.store.addMaterials(grant);
      if (this.isOpen()) this.render();
    });
  }
  _hookGame() {
    const g = this.game;
    if (!g || g.__FOUNDRY_HOOKED__ || !g.events?.on) return;
    g.__FOUNDRY_HOOKED__ = true;

    // Apply equipped Starting Parts at run start (skipped in Daily Trial to keep fair standardized seeds!)
    g.events.on("start", ({ player }) => {
      if (!player || g.trial) return;
      const applied = applyFoundryPartsToPlayer(player, this.store.data);
      if (applied?.parts?.length) {
        g.events?.emit?.("foundry:applied", applied);
      }
    });

    // Drop forge materials from combat kills & stage clears
    g.events.on("kill", ({ enemy }) => {
      if (!enemy || g.sandbox) return;
      if (enemy.isBoss) {
        this.store.addMaterials({ molten_core: 2, titan_rivet: 2, dragon_ember: 1 });
      } else if (enemy.elite) {
        this.store.addMaterials({ quench_oil: 1, molten_core: 1 });
      }
    });
    g.events.on("clear", ({ stage }) => {
      if (g.sandbox) return;
      const s = Math.max(1, Number(stage) || 1);
      const grant = { slag_iron: 2, cinder_coal: 1 };
      if (s >= 2) grant.quench_oil = 1;
      if (s >= 4) grant.molten_core = 1;
      this.store.addMaterials(grant);
    });

    // Render permanently forged cosmetics on the hero live in battle!
    g.events.on("draw", ({ ctx, isBloom }) => {
      if (!ctx || !g.player) return;
      drawFoundryCosmetics(ctx, isBloom, g, g.player, this.store);
    });
  }
  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open(from = "stronghold") {
    this._from = from;
    document.getElementById("stronghold-overlay")?.classList.add("hidden");
    document.getElementById("title-overlay")?.classList.add("hidden");
    document.getElementById("armory-overlay")?.classList.add("hidden");
    this.overlay?.classList.remove("hidden");
    this.render();
    return this.store.data;
  }
  close() {
    this.overlay?.classList.add("hidden");
    if (this._from === "stronghold" && window.__STARBLADE_STRONGHOLD__) {
      window.__STARBLADE_STRONGHOLD__.open();
    } else if (this._from === "armory") {
      document.getElementById("title-overlay")?.classList.remove("hidden");
      document.getElementById("armory-overlay")?.classList.remove("hidden");
    } else {
      document.getElementById("title-overlay")?.classList.remove("hidden");
    }
  }
  upgrade() {
    const res = this.store.upgradeBuilding();
    if (res.ok) {
      this._lastMsg = `铸造工坊已扩建至 ${res.level} 级「${res.name}」：起始部件槽位 ${res.slots} 槽！`;
      this.game.audio?.playUpgradePick?.();
      try { window.dispatchEvent(new CustomEvent("starblade:foundry-upgrade", { detail: res })); } catch {}
    } else {
      this._lastMsg = res.reason === "max" ? "铸造工坊已经满级！" : `据点建材不足（还差 ${res.need} 建材）。`;
      this.game.audio?.playWarning?.();
    }
    this.render();
    return res;
  }
  forge(kind, id) {
    const res = this.store.forge(kind, id);
    if (res.ok) {
      this._lastMsg = kind === "cosmetic"
        ? `永久外观「${res.item.name}」打造完成并已穿戴！`
        : `起始部件「${res.item.name}」打造完成，已加入局外起始武装！`;
      this.game.audio?.playSynergy?.();
      try { window.dispatchEvent(new CustomEvent("starblade:foundry-forged", { detail: res })); } catch {}
    } else {
      this._lastMsg = res.reason === "level" ? `需先将铸造工坊升至 ${res.reqLevel} 级。` : "熔铸材料不足，继续闯关或远征收集。";
      this.game.audio?.playWarning?.();
    }
    this.render();
    return res;
  }
  toggleCosmetic(id) {
    const res = this.store.toggleCosmetic(id);
    if (res.ok) {
      const c = FOUNDRY_COSMETIC_BY_ID[id];
      this._lastMsg = `${res.equipped ? "已穿戴" : "已卸下"}永久外观「${c?.name || id}」。`;
      this.game.audio?.playPickup?.(true);
    }
    this.render();
    return res;
  }
  equipPart(id) {
    const res = this.store.equipPart(id);
    if (res.ok) {
      const p = FOUNDRY_PART_BY_ID[id];
      this._lastMsg = `${res.equipped ? "已装配" : "已卸下"}起始部件「${p?.name || id}」。`;
      this.game.audio?.playPickup?.(true);
    } else if (res.reason === "slot_limit") {
      this._lastMsg = `当前起始槽位已满（${res.active}/${res.limit}），请升级工坊或先卸下旧部件。`;
      this.game.audio?.playWarning?.();
    }
    this.render();
    return res;
  }
  _costHtml(baseCost) {
    const lv = this.store.data.level;
    const eff = effectiveForgeCost(baseCost, lv);
    const mats = this.store.data.materials || {};
    return Object.entries(eff).map(([mid, need]) => {
      const m = FORGE_MATERIAL_BY_ID[mid];
      const have = Math.floor(Number(mats[mid]) || 0);
      return `<span class="fd-cost-chip${have < need ? " miss" : ""}">${m?.name || mid} ${have}/${need}</span>`;
    }).join("");
  }
  render() {
    const $ = id => this.overlay.querySelector("#" + id);
    const data = this.store.data;
    const lv = data.level;
    const slotLimit = getFoundrySlotLimit(lv);
    const eqParts = getEquippedPartList(data);
    const up = canUpgradeFoundry(data, strongholdStore.data.materials);

    $("fd-level").textContent = `${lv} / ${FOUNDRY_MAX_LEVEL} 级`;
    $("fd-sh-mats").textContent = String(strongholdStore.data.materials || 0);
    $("fd-slots").textContent = `${eqParts.length} / ${slotLimit}`;

    const upBtn = $("fd-upgrade-btn");
    if (up.ok) {
      upBtn.disabled = false;
      upBtn.textContent = `升至 ${up.level} 级 ${up.name} · ${up.cost} 建材`;
    } else if (up.reason === "max") {
      upBtn.disabled = true;
      upBtn.textContent = "工坊已满级";
    } else {
      upBtn.disabled = true;
      upBtn.textContent = `需 ${up.cost} 建材（差 ${up.need}）`;
    }

    $("fd-mats").innerHTML = FORGE_MATERIALS.map(m => {
      const qty = Math.floor(Number(data.materials?.[m.id]) || 0);
      return `<div class="fd-mat${qty > 0 ? " has" : ""}" data-fd-mat="${m.id}" style="--mc:${m.color}" title="${m.desc}">
        ${iconSvg(m.icon)}
        <span class="fd-mat-name">${m.name}</span>
        <span class="fd-mat-qty" id="fd-mat-${m.id}">${qty}</span>
      </div>`;
    }).join("");

    $("fd-cos-count").textContent = `${data.unlockedCosmetics.length} / ${FOUNDRY_COSMETICS.length} 已打造`;
    $("fd-cosmetics").innerHTML = FOUNDRY_COSMETICS.map(c => {
      const owned = data.unlockedCosmetics.includes(c.id);
      const equipped = data.equippedCosmetics.includes(c.id);
      const chk = canForgeItem(data, "cosmetic", c.id);
      const actionHtml = owned
        ? `<button type="button" class="fd-act-btn${equipped ? " on" : ""}" data-fd-toggle-cos="${c.id}">${equipped ? "穿戴中" : "穿戴"}</button>`
        : `<button type="button" class="fd-act-btn" data-fd-forge-cos="${c.id}" ${chk.ok ? "" : "disabled"}>${chk.reason === "level" ? `需 ${c.reqLevel} 级` : "打造外观"}</button>`;
      return `<article class="fd-item${equipped ? " equipped" : ""}${!owned && lv < c.reqLevel ? " locked" : ""}" data-fd-cos="${c.id}" style="--ic:${c.color}">
        <div class="fd-item-top">
          <span class="fd-ic">${iconSvg(c.icon)}</span>
          <span class="fd-item-name">${c.name}</span>
          <span class="fd-badge">${c.slotLabel} · ${c.reqLevel} 级</span>
        </div>
        <div class="fd-item-desc">${c.desc}</div>
        <div class="fd-item-foot">
          <div class="fd-costs">${owned ? '<span class="fd-cost-chip">永久解锁</span>' : this._costHtml(c.cost)}</div>
          ${actionHtml}
        </div>
      </article>`;
    }).join("");

    $("fd-part-summary").textContent = eqParts.length
      ? `已装配：${eqParts.map(p => `[${p.slotName}]${p.name}`).join(" · ")}`
      : (slotLimit > 0 ? `可装配 ${slotLimit} 件起始部件` : "工坊升到 1 级开启起始部件槽");

    $("fd-parts").innerHTML = FOUNDRY_PARTS.map(p => {
      const owned = data.unlockedParts.includes(p.id);
      const equipped = data.equippedParts?.[p.slot] === p.id;
      const chk = canForgeItem(data, "part", p.id);
      const actionHtml = owned
        ? `<button type="button" class="fd-act-btn${equipped ? " on" : ""}" data-fd-equip-part="${p.id}">${equipped ? "已装配" : "装配"}</button>`
        : `<button type="button" class="fd-act-btn" data-fd-forge-part="${p.id}" ${chk.ok ? "" : "disabled"}>${chk.reason === "level" ? `需 ${p.reqLevel} 级` : "打造部件"}</button>`;
      return `<article class="fd-item${equipped ? " equipped" : ""}${!owned && lv < p.reqLevel ? " locked" : ""}" data-fd-part="${p.id}" style="--ic:${p.color}">
        <div class="fd-item-top">
          <span class="fd-ic">${iconSvg(p.icon)}</span>
          <span class="fd-item-name">${p.name}</span>
          <span class="fd-badge">${p.slotName}槽 · ${p.reqLevel} 级</span>
        </div>
        <div class="fd-item-desc">${p.desc}</div>
        <div class="fd-item-foot">
          <div class="fd-costs">${owned ? '<span class="fd-cost-chip">永久可用</span>' : this._costHtml(p.cost)}</div>
          ${actionHtml}
        </div>
      </article>`;
    }).join("");

    $("fd-status").textContent = this._lastMsg || "扩建地心铸造工坊，打造永久外观与开局生效的起始部件。";
  }
}
