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
    desc: "敌人更强更快、精英翻倍；星尘结晶与得分 1.5×。",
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
    desc: "高密度精英狂潮与高压首领战；星尘与得分 2.2×。",
  },
  {
    id: "shura",
    name: "一刀修罗",
    short: "修罗 3×",
    color: "#c084fc",
    hpMult: 1.15,
    speedMult: 1.22,
    dmgTakenMult: 99,
    playerDmgMult: 2.25,
    eliteChance: 0.32,
    shardMult: 3.0,
    scoreMult: 3.0,
    oneHit: true,
    desc: "1 点生命极限武士模式：一刀秒怪、挨打即死，星尘与得分 3.0×！",
  },
];

export function getWeapon(id) {
  return registry.weapons.get(id) || WEAPONS[0];
}

export function getDifficulty(id) {
  return DIFFICULTIES.find(d => d.id === id) || DIFFICULTIES[0];
}
