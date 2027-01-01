import { registry } from "./registry.js";
// 8 Playable Starblade Weapons & 4 Difficulty Ascension Tiers

export const WEAPONS = registry.weapons.all;

export const DIFFICULTIES = [
  {
    id: "normal",
    name: "标准裂渊",
    short: "标准",
    color: "#38f2ff",
    hpMult: 1.0,
    speedMult: 1.0,
    dmgTakenMult: 1.0,
    playerDmgMult: 1.0,
    eliteChance: 0.14,
    shardMult: 1.0,
    scoreMult: 1.0,
    desc: "标准 10 关闯关体验，适合熟悉武器与流派构筑。",
  },
  {
    id: "hard",
    name: "超载困难",
    short: "困难 1.5×",
    color: "#f5c451",
    hpMult: 1.35,
    speedMult: 1.16,
    dmgTakenMult: 1.25,
    playerDmgMult: 1.0,
    eliteChance: 0.28,
    shardMult: 1.5,
    scoreMult: 1.5,
    desc: "敌人更强更快，精英翻倍。冒险首领会穿插一招，离开红色区域躲避。星尘与得分 1.5×。",
  },
  {
    id: "nightmare",
    name: "星陨噩梦",
    short: "噩梦 2.2×",
    color: "#ff3b6b",
    hpMult: 1.75,
    speedMult: 1.28,
    dmgTakenMult: 1.55,
    playerDmgMult: 1.05,
    eliteChance: 0.42,
    shardMult: 2.2,
    scoreMult: 2.2,
    desc: "精英更多，冒险首领连续变招两次，每次重新锁定落点。星尘与得分 2.2×。",
  },
  {
    id: "shura",
    name: "一刀修罗",
    short: "修罗 3×",
    color: "#c084fc",
    hpMult: 2, // 你砍得疼一倍多，血不跟着涨的话，首领倒得比噩梦还快一倍多
    speedMult: 1.3,
    dmgTakenMult: 3,
    playerDmgMult: 2.25,
    eliteChance: 0.32,
    shardMult: 3.0,
    scoreMult: 3.0,
    twoWeapons: true, // 只有这一档能随身带两把兵器，见 off-hand.js
    classChange: true, // 也只有这一档能转职，见 content/paths/index.js（用户 2027-01-01）
    desc: "你砍得更狠，受伤三倍，敌人血量翻倍、动作最快。按 V 互换两把兵器，后半程能转职。冒险首领剩 15% 血时解锁三连绝技。血量、治疗和护盾照常。星尘与得分 3.0×。",
  },
];

export function getWeapon(id) {
  return registry.weapons.get(id) || WEAPONS[0];
}

export function getDifficulty(id) {
  return DIFFICULTIES.find(d => d.id === id) || DIFFICULTIES[0];
}
