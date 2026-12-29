import { drawLordArt } from "./lord-art.js";
export const enemies = [
  {
    id: "shooter", name: "棱镜炮手", size: 70,
    create({ base, scale, spdMult, opts, type }) {
      return { ...base, r: 18, hp: Math.round(48 * scale), maxHp: Math.round(48 * scale), speed: 96 * spdMult, color: "#ff9f1c", score: 150, shardDrop: 3 };
    },
  },
  {
    id: "spread", name: "散射体", size: 86,
    create({ base, scale, spdMult, opts, type }) {
      return { ...base, r: 21, hp: Math.round(78 * scale), maxHp: Math.round(78 * scale), speed: 82 * spdMult, color: "#fb7185", score: 220, shardDrop: 4 };
    },
  },
  {
    id: "assassin", name: "幻影刺客", size: 76,
    create({ base, scale, spdMult, opts, type }) {
      return { ...base, r: 16, hp: Math.round(64 * scale), maxHp: Math.round(64 * scale), speed: 188 * spdMult, color: "#c084fc", score: 260, shardDrop: 5 };
    },
  },
  {
    id: "warden", name: "光束骑士", size: 108,
    create({ base, scale, spdMult, opts, type }) {
      return { ...base, r: 28, hp: Math.round(195 * scale), maxHp: Math.round(195 * scale), speed: 70 * spdMult, color: "#f97316", score: 420, shardDrop: 8, armor: true };
    },
  },
  {
    id: "bomber", name: "自爆蜂", size: 68,
    create({ base, scale, spdMult, opts, type }) {
      return { ...base, r: 17, hp: Math.round(44 * scale), maxHp: Math.round(44 * scale), speed: 176 * spdMult, color: "#ff5c33", score: 190, shardDrop: 4, armTimer: 0 };
    },
  },
  {
    id: "sniper", name: "狙击手", size: 76,
    create({ base, scale, spdMult, opts, type }) {
      return { ...base, r: 19, hp: Math.round(68 * scale), maxHp: Math.round(68 * scale), speed: 88 * spdMult, color: "#38bdf8", score: 310, shardDrop: 6 };
    },
  },
  {
    id: "summoner", name: "召唤体", size: 96,
    create({ base, scale, spdMult, opts, type }) {
      return { ...base, r: 25, hp: Math.round(150 * scale), maxHp: Math.round(150 * scale), speed: 62 * spdMult, color: "#a855f7", score: 390, shardDrop: 8, armor: true };
    },
  },
];

export const bosses = [
  {
    id: "twin_a", size: 122,
    draw: drawLordArt,
    create({ base, scale, spdMult, opts, type }) {
      const isA = type === "twin_a";
      const hp = Math.round(780 * scale);
      return {
        ...base,
        r: 29, hp, maxHp: hp,
        speed: (isA ? 210 : 175) * spdMult,
        color: isA ? "#c084fc" : "#ff3b6b",
        score: 1800,
        shardDrop: 36,
        isBoss: true,
        isTwinBoss: true,
        twinRole: isA ? "blade" : "rail",
        knockImmune: true,
        phase: 1,
        staggerTimer: 0,
        enraged: false,
        patternIdx: isA ? 0 : 1,
      };
    },
  },
  {
    id: "twin_b", size: 122,
    draw: drawLordArt,
    create({ base, scale, spdMult, opts, type }) {
      const isA = type === "twin_a";
      const hp = Math.round(780 * scale);
      return {
        ...base,
        r: 29, hp, maxHp: hp,
        speed: (isA ? 210 : 175) * spdMult,
        color: isA ? "#c084fc" : "#ff3b6b",
        score: 1800,
        shardDrop: 36,
        isBoss: true,
        isTwinBoss: true,
        twinRole: isA ? "blade" : "rail",
        knockImmune: true,
        phase: 1,
        staggerTimer: 0,
        enraged: false,
        patternIdx: isA ? 0 : 1,
      };
    },
  },
  {
    id: "boss", size: 210,
    draw: drawLordArt,
    create({ base, scale, spdMult, opts, type }) {
      const hp = Math.round(1750 * scale);
      return {
        ...base,
        r: 52, hp, maxHp: hp,
        speed: 108 * spdMult,
        color: "#ff3b6b",
        score: 3600,
        shardDrop: 80,
        isBoss: true,
        knockImmune: true,
        phase: 1,
        staggerTimer: 0,
        laserAngle: 0,
        chargeLeft: 0,
        patternIdx: 0,
      };
    },
  },
  {
    id: "carrier", size: 232,
    draw: drawLordArt,
    create({ base, scale, spdMult, opts, type }) {
      const hp = Math.round(1980 * scale);
      return {
        ...base,
        r: 58, hp, maxHp: hp,
        speed: 86 * spdMult,
        color: "#38f2ff",
        score: 4200,
        shardDrop: 95,
        isBoss: true,
        isCarrier: true,
        knockImmune: true,
        phase: 1,
        staggerTimer: 0,
        laserAngle: 0,
        patternIdx: 0,
        bombTargets: [],
      };
    },
  },
];
