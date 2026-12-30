// 6 Unlockable Cyber-Samurai Armor Skins for STARBLADE
// Persisted in unified versioned save (legacy starblade_skins_v1 mirrored for compatibility).
import { unifiedSave } from "./unified-save.js";

const SKIN_SAVE_KEY = "starblade_skins_v1";

export const SKINS = [
  {
    id: "kage_cyan",
    name: "苍穹零式",
    en: "ZERO CYAN",
    cost: 0,
    accentHex: "#38f2ff",
    accentRgb: [56, 242, 255],
    armorTint: null, // Original obsidian-gunmetal
    armorLift: 1.0,
    desc: "标准暗夜黑曜装甲配电光青目镜，经典星刃行者涂装。",
  },
  {
    id: "crimson_shura",
    name: "绯红修罗",
    en: "CRIMSON SHURA",
    cost: 60,
    accentHex: "#ff3b6b",
    accentRgb: [255, 59, 107],
    armorTint: [28, 12, 18],
    armorLift: 0.96,
    desc: "深碳血纹暗甲配炽红霓虹锋芒，修罗战场专属杀意涂装。",
  },
  {
    id: "phantom_violet",
    name: "虚空影武",
    en: "VOID PHANTOM",
    cost: 75,
    accentHex: "#c084fc",
    accentRgb: [192, 132, 252],
    armorTint: [18, 12, 32],
    armorLift: 0.94,
    desc: "潜行隐匿紫晶战甲与极光紫能流，宛如双子刺客般的幽影。",
  },
  {
    id: "arctic_zero",
    name: "极地霜刃",
    en: "ARCTIC ZERO",
    cost: 75,
    accentHex: "#7dd3fc",
    accentRgb: [125, 211, 252],
    armorTint: [165, 195, 220],
    armorLift: 1.38,
    desc: "冰川银白合金涂装配冰蓝荧光，冷冽锋利的高对比战甲。",
  },
  {
    id: "solar_emperor",
    name: "星耀黄金",
    en: "SOLAR EMPEROR",
    cost: 95,
    accentHex: "#f5c451",
    accentRgb: [245, 196, 81],
    armorTint: [215, 205, 180],
    armorLift: 1.42,
    desc: "皇家钛白高光装甲镶嵌炽金能量纹路，星渊征服者荣耀。",
  },
  {
    id: "cyber_emerald",
    name: "赛博超频",
    en: "MATRIX OVERDRIVE",
    cost: 110,
    accentHex: "#1ed760",
    accentRgb: [30, 215, 96],
    armorTint: [14, 28, 22],
    armorLift: 1.04,
    desc: "黑铬赛博框架配高能矩阵翠绿光纹，超频黑客武士涂装。",
  },
  {
    id: "sakura_ronin",
    name: "绯樱浪人",
    en: "SAKURA RONIN",
    cost: 120,
    accentHex: "#f472b6",
    accentRgb: [244, 114, 182],
    armorTint: [228, 212, 224],
    armorLift: 1.44,
    desc: "珠光皓白武士甲配炽粉樱花霓虹光刃，优雅凌厉的赛博浪人。",
  },
  {
    id: "abyssal_ember",
    name: "深渊熔核",
    en: "ABYSSAL EMBER",
    cost: 135,
    accentHex: "#fb923c",
    accentRgb: [251, 146, 60],
    armorTint: [34, 16, 10],
    armorLift: 0.96,
    desc: "火山黑曜熔岩装甲配烈日橙金光纹，仿佛从熔炉深渊重生的战神。",
  },
];

export const DIY_FINISHES = {
  obsidian: { name: "暗夜黑曜", tint: [18, 22, 34], lift: 0.98 },
  crimson_carbon: { name: "血纹碳纤", tint: [34, 13, 18], lift: 0.95 },
  titanium: { name: "皓白钛金", tint: [220, 228, 238], lift: 1.44 },
};

function hexToRgb(hex) {
  const clean = String(hex || "#00f5d4").replace("#", "");
  const full = clean.length === 3 ? clean.split("").map(c => c + c).join("") : clean.padEnd(6, "0");
  const n = parseInt(full.slice(0, 6), 16) || 0x00f5d4;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function getSkin(id) {
  if (id === "custom_diy") {
    const c = skinStore?.data?.custom || { accentHex: "#00f5d4", finish: "obsidian" };
    const fin = DIY_FINISHES[c.finish] || DIY_FINISHES.obsidian;
    return {
      id: "custom_diy",
      name: "DIY 定制战甲",
      en: "CUSTOM RGB",
      cost: 0,
      accentHex: c.accentHex || "#00f5d4",
      accentRgb: hexToRgb(c.accentHex),
      armorTint: fin.tint,
      armorLift: fin.lift,
      desc: `玩家专属定制配色（${fin.name}装甲 · ${c.accentHex} 光刃）。`,
    };
  }
  return SKINS.find(s => s.id === id) || SKINS[0];
}

export class SkinStore {
  constructor() {
    this.data = this._load();
    this.listeners = new Set();
  }

  _load() {
    try {
      const parsed = unifiedSave.readSection("skins");
      if (!parsed) return { active: "kage_cyan", unlocked: ["kage_cyan", "custom_diy"], custom: { accentHex: "#00f5d4", finish: "obsidian" } };
      const unlocked = Array.isArray(parsed.unlocked) ? parsed.unlocked : ["kage_cyan"];
      if (!unlocked.includes("kage_cyan")) unlocked.unshift("kage_cyan");
      if (!unlocked.includes("custom_diy")) unlocked.push("custom_diy");
      const active = unlocked.includes(parsed.active) ? parsed.active : "kage_cyan";
      const custom = parsed.custom && typeof parsed.custom === "object"
        ? { accentHex: parsed.custom.accentHex || "#00f5d4", finish: parsed.custom.finish || "obsidian" }
        : { accentHex: "#00f5d4", finish: "obsidian" };
      return { active, unlocked, custom };
    } catch {
      return { active: "kage_cyan", unlocked: ["kage_cyan", "custom_diy"], custom: { accentHex: "#00f5d4", finish: "obsidian" } };
    }
  }

  setCustomSkin(accentHex, finish = "obsidian") {
    this.data.custom = {
      accentHex: /^#[0-9a-fA-F]{6}$/.test(accentHex) ? accentHex : "#00f5d4",
      finish: DIY_FINISHES[finish] ? finish : "obsidian",
    };
    if (!this.data.unlocked.includes("custom_diy")) this.data.unlocked.push("custom_diy");
    this.data.active = "custom_diy";
    this.save();
  }

  save() {
    const res = unifiedSave.writeSection("skins", this.data, { source: "skins" });
    if (!res.ok) { try { localStorage.setItem(SKIN_SAVE_KEY, JSON.stringify(this.data)); } catch {} }
    for (const fn of this.listeners) fn(this.data);
    return res.ok;
  }

  isUnlocked(id) {
    return this.data.unlocked.includes(id);
  }

  getActive() {
    return getSkin(this.data.active);
  }

  equip(id) {
    if (!this.isUnlocked(id)) return false;
    this.data.active = id;
    this.save();
    return true;
  }

  unlockWithMeta(id, meta) {
    const skin = getSkin(id);
    if (!skin) return false;
    if (this.isUnlocked(id)) return this.equip(id);
    const before = this.data;
    return !!meta?.spend(skin.cost, {
      take: () => { this.data = { ...before, active: id, unlocked: [...before.unlocked, id] }; },
      giveBack: () => { this.data = before; for (const fn of this.listeners) fn(before); },
      save: () => this.save(),
    });
  }

  exportData() {
    return { ...this.data };
  }

  importData(obj) {
    if (!obj || typeof obj !== "object") return;
    const unlocked = Array.isArray(obj.unlocked) ? [...new Set(["kage_cyan", "custom_diy", ...obj.unlocked])] : ["kage_cyan", "custom_diy"];
    const active = unlocked.includes(obj.active) ? obj.active : "kage_cyan";
    const custom = obj.custom && typeof obj.custom === "object"
      ? { accentHex: obj.custom.accentHex || "#00f5d4", finish: obj.custom.finish || "obsidian" }
      : this.data.custom || { accentHex: "#00f5d4", finish: "obsidian" };
    this.data = { active, unlocked, custom };
    this.save();
  }
}

export const skinStore = new SkinStore();
