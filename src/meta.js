// Persistent Meta-Progression, Starcore Tech Tree, Records & 12 Achievements (unified versioned save)
import { unifiedSave } from "./unified-save.js";
import { changeStores, writeTogether } from "./save-journal.js";

const SAVE_KEY = "starblade_save_v2";

export const TALENTS = [
  {
    id: "vitality",
    name: "纳米装甲矩阵",
    icon: "heart",
    maxRank: 5,
    baseCost: 45,
    stepCost: 40,
    desc: "永久提升最大生命值",
    effectText: r => `最大生命 +${r * 15}`,
  },
  {
    id: "overclock",
    name: "星刃超频核心",
    icon: "heavy",
    maxRank: 5,
    baseCost: 55,
    stepCost: 50,
    desc: "永久提升所有武器基础伤害",
    effectText: r => `基础伤害 +${r * 8}%`,
  },
  {
    id: "thrusters",
    name: "相位推进器",
    icon: "sprint",
    maxRank: 3,
    baseCost: 75,
    stepCost: 75,
    desc: "多一段体力，恢复得更快",
    effectText: r => r === 0 ? "未解锁" : r === 1 ? "体力恢复时间 -12%" : r === 2 ? "体力 +1 段 · 恢复时间 -12%" : "体力 +1 段 · 恢复时间 -24%",
  },
  {
    id: "reactor",
    name: "星核聚能回路",
    icon: "nova",
    maxRank: 4,
    baseCost: 60,
    stepCost: 55,
    desc: "开局自带星核能量并加快 Q 键充能",
    effectText: r => `开局能量 +${r * 20}% · 充能 +${r * 14}%`,
  },
  {
    id: "parryMaster",
    name: "打铁神经直觉",
    icon: "clash",
    maxRank: 3,
    baseCost: 70,
    stepCost: 65,
    desc: "放宽弹反窗口、加快右键恢复，并大幅提高看破伤害",
    effectText: r => `弹反窗口与右键恢复 +${r * 16}% · 看破伤害 +${r * 25}%`,
  },
  {
    id: "reroll",
    name: "星核重铸模块",
    icon: "dodge",
    maxRank: 3,
    baseCost: 65,
    stepCost: 65,
    desc: "每局获得强化三选一「重随」次数（按 R 键）",
    effectText: r => `每局免费重随 ${r} 次`,
  },
  {
    id: "luck",
    name: "高阶共鸣芯片",
    icon: "comet",
    maxRank: 3,
    baseCost: 85,
    stepCost: 80,
    desc: "提升史诗强化出现率，满级开局额外赠送 1 次强化",
    effectText: r => r >= 3 ? "史诗率 +36% · 开局赠 1 强" : `史诗出现率 +${r * 12}%`,
  },
  {
    id: "revive",
    name: "星核复苏协议",
    icon: "lightning",
    maxRank: 2,
    baseCost: 140,
    stepCost: 180,
    desc: "致命伤害时星核炸开、当场复活，恢复 55% 生命",
    effectText: r => `每局死里逃生 ${r} 次`,
  },
];

export const ACHIEVEMENTS = [
  { id: "first_blood",  name: "初试星刃",   icon: "blade",     reward: 40,  desc: "累计斩杀 25 名敌人" },
  { id: "parry_god",    name: "打铁宗师",   icon: "clash",     reward: 90,  desc: "单局成功看破 8 次" },
  { id: "bullet_time",  name: "零点幻影",   icon: "dodge",     reward: 80,  desc: "单局触发极限擦弹 5 次" },
  { id: "wall_crusher", name: "破墙粉碎者", icon: "heavy",     reward: 75,  desc: "单局触发撞墙/撞柱粉碎 8 次" },
  { id: "sss_style",    name: "SSS 剑舞",   icon: "rapid",     reward: 100, desc: "战斗中达到 SSS 风格评级" },
  { id: "mid_boss",     name: "斩断双影",   icon: "parry",     reward: 110, desc: "击败第 5 关中首领《双子棱镜刺客》" },
  { id: "boss_slayer",  name: "星渊破局者", icon: "nova",      reward: 180, desc: "通关第 10 关击败终极首领《星渊巨像》" },
  { id: "synergy_1",    name: "传奇共鸣",   icon: "lightning", reward: 100, desc: "单局觉醒任意 1 项双流派传奇共鸣" },
  { id: "barrel_boom",  name: "连锁爆破手", icon: "bomb",      reward: 65,  desc: "引爆高能油桶炸死至少 5 名敌人（累计）" },
  { id: "flawless",     name: "无伤宗师",   icon: "frost",     reward: 95,  desc: "无伤通过任意 1 关（非靶场）" },
  { id: "endless_12",   name: "深渊行者",   icon: "comet",     reward: 160, desc: "进入无尽深渊并推进至第 12 关" },
  { id: "shura_win",    name: "修罗剑圣",   icon: "heart",     reward: 260, desc: "在「一刀修罗」难度下击败至少 1 个首领" },
];

function defaultSave() {
  return {
    version: 2,
    shards: 80, // Small starter stipend so players can immediately try the Starcore Armory!
    selectedWeapon: "katana",
    offWeapon: "",
    ultsSeen: [], // 放过哪几招大招，第一次放的时候切入图停得久
    selectedDifficulty: "normal",
    talents: {
      vitality: 0,
      overclock: 0,
      thrusters: 0,
      reactor: 0,
      parryMaster: 0,
      reroll: 1, // 1 free reroll unlocked by default for instant roguelike fun!
      luck: 0,
      revive: 0,
    },
    achievements: {},
    records: {
      totalRuns: 0,
      totalClears: 0,
      totalKills: 0,
      totalParries: 0,
      totalBarrelKills: 0,
      bestScore: 0,
      bestStage: 0,
      bestCombo: 0,
      fastestClearSec: 0,
      weaponClears: {},
    },
  };
}

export class MetaStore {
  constructor() {
    this.data = this._load();
    this.onAchievement = null;
    this.onUnsaved = null; // 没存进去、钱退回来时告诉玩家
  }

  _load() {
    try {
      const parsed = unifiedSave.readSection("techTree");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return defaultSave();
      const base = defaultSave();
      const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
      const num = (v, fb = 0) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : fb);
      const rawTalents = obj(parsed.talents);
      const talents = { ...base.talents };
      for (const [k, v] of Object.entries(rawTalents)) talents[k] = Math.floor(num(v, 0));
      const rawRec = obj(parsed.records);
      const rawClears = obj(rawRec.weaponClears);
      const weaponClears = {};
      for (const [k, v] of Object.entries(rawClears)) weaponClears[k] = Math.floor(num(v, 0));
      const records = {
        ...base.records,
        ...rawRec,
        totalRuns: Math.floor(num(rawRec.totalRuns, 0)),
        totalClears: Math.floor(num(rawRec.totalClears, 0)),
        totalKills: Math.floor(num(rawRec.totalKills, 0)),
        totalParries: Math.floor(num(rawRec.totalParries, 0)),
        totalBarrelKills: Math.floor(num(rawRec.totalBarrelKills, 0)),
        bestScore: Math.floor(num(rawRec.bestScore, 0)),
        bestStage: Math.floor(num(rawRec.bestStage, 0)),
        bestCombo: Math.floor(num(rawRec.bestCombo, 0)),
        fastestClearSec: num(rawRec.fastestClearSec, 0),
        weaponClears,
      };
      return {
        ...base,
        ...parsed,
        shards: Math.floor(num(parsed.shards, 0)),
        talents,
        achievements: { ...obj(parsed.achievements) },
        records,
      };
    } catch {
      return defaultSave();
    }
  }

  save() {
    const res = unifiedSave.writeSection("techTree", this.data, { source: "meta" });
    if (!res.ok) {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch { /* 返回值会告诉调用的人没存进去 */ }
    }
    return res.ok;
  }

  getTalentRank(id) {
    return this.data.talents[id] || 0;
  }

  getTalentCost(talent) {
    const rank = this.getTalentRank(talent.id);
    if (rank >= talent.maxRank) return null;
    return talent.baseCost + rank * talent.stepCost;
  }

  buyTalent(id) {
    const t = TALENTS.find(x => x.id === id);
    if (!t) return false;
    const cost = this.getTalentCost(t);
    if (cost === null || this.data.shards < cost) return false;
    const rank = this.getTalentRank(id);
    this.data.shards -= cost;
    this.data.talents[id] = rank + 1;
    if (this.save()) return true;
    this.data.shards += cost; // 没存进去就不算买到
    this.data.talents[id] = rank;
    this.onUnsaved?.();
    return false;
  }

  // 花星尘解锁涂装、伴侣机：星尘和东西都存进去才算数，不然两边都退回
  spend(cost, { take, giveBack, save }) {
    if (this.data.shards < cost) return false;
    this.data.shards -= cost;
    take();
    if (writeTogether(() => { if (!this.save() || !save()) throw Error("解锁没有写进去"); })) return true;
    this.data.shards += cost;
    giveBack();
    unifiedSave.reload();
    this.onUnsaved?.();
    return false;
  }

  // 拿别的仓库里的东西换星尘、领星尘：星尘和那几份仓库是一笔，见 changeStores
  settleWith(stores, shards, change) {
    const had = this.data.shards;
    const ok = changeStores(stores, () => {
      this.data.shards = (Number.isFinite(had) ? had : 0) + Math.round(shards);
      change();
      if (!this.save()) throw Error("星尘没有写进去");
    });
    if (ok) return true;
    this.data.shards = had;
    unifiedSave.reload();
    return false;
  }

  addShards(n) {
    if (!Number.isFinite(n) || n <= 0) return;
    if (!Number.isFinite(this.data.shards)) this.data.shards = 0;
    this.data.shards += Math.round(n);
    this.save();
  }

  setWeapon(id, off = null) {
    this.data.selectedWeapon = id;
    if (off && off !== id) this.data.offWeapon = off; // 背后那把
    this.save();
  }

  setDifficulty(id) {
    this.data.selectedDifficulty = id;
    this.save();
  }

  unlockAchievement(id) {
    if (this.data.achievements[id]) return false;
    const ach = ACHIEVEMENTS.find(a => a.id === id);
    if (!ach) return false;
    this.data.achievements[id] = Date.now();
    this.data.shards += ach.reward;
    this.save();
    if (this.onAchievement) this.onAchievement(ach);
    return true;
  }

  recordRunEnd({ victory, score, stageNum, kills, maxCombo, parries, runSec, weaponId }) {
    const r = this.data.records;
    r.totalRuns++;
    if (victory) {
      r.totalClears++;
      r.weaponClears[weaponId] = (r.weaponClears[weaponId] || 0) + 1;
      if (!r.fastestClearSec || runSec < r.fastestClearSec) r.fastestClearSec = Math.round(runSec);
    }
    if (score > r.bestScore) r.bestScore = score;
    if (stageNum > r.bestStage) r.bestStage = stageNum;
    if (maxCombo > r.bestCombo) r.bestCombo = maxCombo;
    this.save();
  }

  addCareerKill(isBarrel = false) {
    this.data.records.totalKills++;
    if (isBarrel) this.data.records.totalBarrelKills++;
    if (this.data.records.totalKills >= 25) this.unlockAchievement("first_blood");
    if (this.data.records.totalBarrelKills >= 5) this.unlockAchievement("barrel_boom");
  }

  addCareerParry() {
    this.data.records.totalParries++;
  }
}
