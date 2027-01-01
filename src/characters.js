// V0090 可玩角色名录与选择存储：后续新增角色只需在 CHARACTERS 里加一项并重跑 portraits 生成脚本。
const SAVE_KEY = "starblade_character_v1";

export const CHARACTERS = Object.freeze([
  {
    id: "kage", name: "星刃行者", en: "KAGE-ZERO", title: "裂渊浪人",
    accent: "#38f2ff", accentRgb: [56, 242, 255], coat: "#16263e", hat: "#111a2c", mask: "#0a1322",
    look: { hat: "kasa", visor: "slit", crest: "diamond" },
    desc: "从裂渊底下爬出来的最后一名浪人，黑曜轻甲配青色目镜，标准星刃行者。",
    dodge: "闪避 · 侧滑：短、收得快，更容易贴着攻击闪开，闪完马上能出刀。",
    passive: "剑意：打断敌人出招、贴身闪开攻击，都攒一层。攒满五层，连招最后一下特别重。",
  },
  {
    id: "shura", name: "绯红剑鬼", en: "CRIMSON SHURA", title: "雨港修罗",
    accent: "#ff3b6b", accentRgb: [255, 59, 107], coat: "#32101a", hat: "#241018", mask: "#180810",
    look: { hat: "horns", visor: "slit", crest: "claw" },
    desc: "在雨港刀街杀出名号的剑鬼，鬼角兜与血纹暗甲，出刀只求一击分胜负。",
    dodge: "闪避 · 踏步：撞开挡路的小怪，首领也会被撞松一点。不怕打的时间短一些。",
    passive: "战意：打人、挨打都会涨，停手就掉。越高出手越快，快没血时打得更疼。连招最后一下把人打飞得更远。",
  },
  {
    id: "yuki", name: "霜月影", en: "FROST MIRAGE", title: "月下影刃",
    accent: "#c084fc", accentRgb: [192, 132, 252], coat: "#1d1636", hat: "#17122c", mask: "#0d0a1c",
    look: { hat: "hood", visor: "eyes", crest: "crescent" },
    desc: "只在雨夜月色里现身的影刃，霜紫兜帽与双点幽光，行动无声无息。",
    dodge: "闪避 · 留影：原地留一个分身，小怪会先去打分身，首领不上当。",
    passive: "霜印：从背后打、闪避完马上打、连着打同一个人，都会留印。留满四层，就有幻影追上来补一刀。",
  },
]);
export const CHARACTER_MAP = Object.freeze(Object.fromEntries(CHARACTERS.map(c => [c.id, c])));
export function getCharacter(id) { return CHARACTER_MAP[id] || CHARACTERS[0]; }

class CharacterStore {
  constructor() {
    this.listeners = new Set();
    this.data = { active: "kage" };
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
      if (raw?.active && CHARACTER_MAP[raw.active]) this.data.active = raw.active;
    } catch { /* 默认角色 */ }
    if (typeof window !== "undefined") window.__STARBLADE_CHARACTER__ = this;
  }
  getActive() { return getCharacter(this.data.active); }
  equip(id) {
    if (!CHARACTER_MAP[id] || this.data.active === id) return false;
    this.data.active = id;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch { /* ignore */ }
    for (const fn of this.listeners) fn(this.getActive());
    return true;
  }
}
export const characterStore = new CharacterStore();
