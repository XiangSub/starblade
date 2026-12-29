import { random } from "./rng.js";
import { registry } from "./registry.js";
// 20 Build-Defining Roguelike Upgrades + 6 Legendary Duo Synergies for STARBLADE
// Uses real vector SVG keys from src/icons.js (game-icons.net CC BY 3.0)

export const UPGRADES = registry.upgrades.all;

// 6 Legendary Duo Synergies (auto-awaken when player holds both prerequisite upgrades!)
export const SYNERGIES = [
  {
    id: "thunder_wave",
    name: "雷霆剑圣",
    req: ["lightning", "wave"],
    icon: "lightning",
    color: "#38f2ff",
    desc: "飞行中的月牙剑气持续向沿途敌人释放连锁雷弧！",
  },
  {
    id: "thermal_shatter",
    name: "冰火风暴",
    req: ["frost", "blaze"],
    icon: "frost",
    color: "#f97316",
    desc: "烈焰火池或重击命中冻结敌人触发 2.4× 热胀碎裂大爆炸！",
  },
  {
    id: "chrono_parry",
    name: "时停打铁王",
    req: ["parryNova", "chrono"],
    icon: "clash",
    color: "#f5c451",
    desc: "每次弹反齐射 5 道追踪金光，并立刻回满全部冲刺与触发子弹时间！",
  },
  {
    id: "comet_reaper",
    name: "陨星收割者",
    req: ["comet", "execute"],
    icon: "comet",
    color: "#c084fc",
    desc: "每次处决斩杀额外召唤 3 道轨道星陨精准轰炸残存敌群！",
  },
  {
    id: "orbital_storm",
    name: "星轨风暴",
    req: ["orbitBlades", "rapid"],
    icon: "blade",
    color: "#38f2ff",
    desc: "等离子环刃转速翻倍，连斩时同步向外激射追踪微光刃！",
  },
  {
    id: "nova_minefield",
    name: "毁灭新星",
    req: ["ultStorm", "dashBomb"],
    icon: "nova",
    color: "#f5c451",
    desc: "释放 Q 键星核爆发时在全场额外布下 6 枚连锁引爆星雷！",
  },
];

// V0050 裂渊试炼专用构筑：20 种强化与 6 种传奇共鸣严格限定于裂渊试炼，采用独立阶梯衰减与上限平衡（绝不渗入冒险模式）！
export const TRIAL_BALANCE = {
  scope: "trial_only",
  rankScale: [1.0, 0.85, 0.72],
  caps: {
    maxDmgMult: 3.6,
    maxAtkSpeed: 2.35,
    maxCritChance: 0.78,
    maxSpeedMult: 1.75,
    maxRangeMult: 1.95,
    minDashCdMult: 0.45,
  },
};

export function isTrialMode(game) {
  return !game?.world;
}

export function applyTrialUpgrade(player, upgrade) {
  if (!player || !upgrade?.apply) return false;
  const rankIdx = Math.min(2, Math.max(0, player.pickedCounts?.[upgrade.id] || 0));
  const scale = upgrade.supply ? 1.0 : (TRIAL_BALANCE.rankScale[rankIdx] ?? 0.72);
  const before = {
    dmgMult: player.dmgMult,
    atkSpeedMult: player.atkSpeedMult,
    critChance: player.critChance,
    speedMult: player.speedMult,
    rangeMult: player.rangeMult,
  };
  upgrade.apply(player);
  if (scale < 1) {
    for (const k of Object.keys(before)) {
      const delta = player[k] - before[k];
      if (delta > 0) player[k] = +(before[k] + delta * scale).toFixed(4);
    }
  }
  const c = TRIAL_BALANCE.caps;
  player.dmgMult = Math.min(c.maxDmgMult, player.dmgMult);
  player.atkSpeedMult = Math.min(c.maxAtkSpeed, player.atkSpeedMult);
  player.critChance = Math.min(c.maxCritChance, player.critChance);
  player.speedMult = Math.min(c.maxSpeedMult, player.speedMult);
  player.rangeMult = Math.min(c.maxRangeMult, player.rangeMult);
  if (typeof player.dashCdMult === "number") player.dashCdMult = Math.max(c.minDashCdMult, player.dashCdMult);
  return true;
}

export function rollUpgrades(player, count = 3, excludeIds = [], luckRank = 0, gameCtx = null) {
  if (gameCtx && !isTrialMode(gameCtx)) return [];
  const excl = new Set(excludeIds);
  let pool = UPGRADES.filter(u => (player.pickedCounts[u.id] || 0) < 3 && !excl.has(u.id));
  if (pool.length < count) {
    pool = UPGRADES.filter(u => (player.pickedCounts[u.id] || 0) < 3);
  }

  // Boost weight for upgrades that complete a Legendary Synergy or Epic upgrades with Luck talent
  const weighted = pool.map(u => {
    let w = 1.0;
    if (u.epic) w += luckRank * 0.25;
    // Slight nudge toward synergy partner if player already owns the other half!
    for (const syn of SYNERGIES) {
      if (player.synergies.has(syn.id)) continue;
      if (syn.req.includes(u.id)) {
        const other = syn.req[0] === u.id ? syn.req[1] : syn.req[0];
        if ((player.pickedCounts[other] || 0) > 0) w += 1.35;
      }
    }
    return { u, score: random() * w };
  });

  weighted.sort((a, b) => b.score - a.score);
  return weighted.slice(0, count).map(x => {
    // Annotate if picking this card completes a Legendary Synergy!
    let synergyHint = null;
    for (const syn of SYNERGIES) {
      if (player.synergies.has(syn.id)) continue;
      if (syn.req.includes(x.u.id)) {
        const other = syn.req[0] === x.u.id ? syn.req[1] : syn.req[0];
        if ((player.pickedCounts[other] || 0) > 0) {
          synergyHint = syn.name;
          break;
        }
      }
    }
    return { ...x.u, synergyHint, nextRank: (player.pickedCounts[x.u.id] || 0) + 1 };
  });
}

export function checkNewSynergies(player, gameCtx = null) {
  if (gameCtx && !isTrialMode(gameCtx)) return [];
  const newly = [];
  for (const syn of SYNERGIES) {
    if (player.synergies.has(syn.id)) continue;
    if (syn.req.every(id => (player.pickedCounts[id] || 0) > 0)) {
      player.synergies.add(syn.id);
      newly.push(syn);
    }
  }
  return newly;
}
