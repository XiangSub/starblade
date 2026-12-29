import { questRandom } from "./rng.js";
import { unifiedSave } from "./unified-save.js";
// Infinite Rotating Cross-Run Bounty Quest Board (3 Active Quests, Auto-Tracked, Instant Shard Rewards!)

const QUEST_SAVE_KEY = "starblade_quests_v1";

const QUEST_POOL = [
  { kind: "kills",          target: 20, reward: 55, title: "星刃清剿",   desc: "累计斩杀 20 名敌军" },
  { kind: "kills_scythe",   target: 14, reward: 70, title: "重镰收割",   desc: "使用「裂渊重镰」斩杀 14 名敌军" },
  { kind: "kills_daggers",  target: 16, reward: 70, title: "双影猎手",   desc: "使用「双星影刃」斩杀 16 名敌军" },
  { kind: "kills_lance",    target: 14, reward: 70, title: "磁轨穿刺",   desc: "使用「磁轨星矛」斩杀 14 名敌军" },
  { kind: "parries",        target: 6,  reward: 75, title: "铁壁反击",   desc: "累计成功弹反 6 次" },
  { kind: "dodges",         target: 4,  reward: 70, title: "子弹时间",   desc: "累计触发 4 次极限擦弹慢放" },
  { kind: "barrels",        target: 3,  reward: 65, title: "爆破专家",   desc: "引爆 3 个高能油桶" },
  { kind: "elites",         target: 4,  reward: 85, title: "精英猎头",   desc: "累计击杀 4 名精英敌" },
  { kind: "supplies",       target: 2,  reward: 65, title: "空投搜寻者", desc: "开启 2 个星轨空投补给舱" },
  { kind: "mutator_kills",  target: 15, reward: 95, title: "深渊契约者", desc: "激活任意深渊词缀斩杀 15 名敌军" },
  { kind: "boss_kills",     target: 1,  reward: 110, title: "弑王试炼",  desc: "击败任意 1 名首领（含双子或首领连战）" },
];

function makeQuest(template) {
  return {
    uid: questRandom().toString(36).slice(2, 9),
    ...template,
    progress: 0,
    notified: false,
  };
}

export class QuestBoard {
  constructor(game) {
    this.game = game;
    this.data = this._load();
    this._fillSlots();
  }

  _load() {
    try {
      const parsed = unifiedSave.readSection("quests");
      if (!parsed) return { completedTotal: 0, active: [] };
      return {
        completedTotal: parsed.completedTotal || 0,
        active: Array.isArray(parsed.active) ? parsed.active : [],
      };
    } catch {
      return { completedTotal: 0, active: [] };
    }
  }

  save() {
    const res = unifiedSave.writeSection("quests", this.data, { source: "quests" });
    if (!res.ok) { try { localStorage.setItem(QUEST_SAVE_KEY, JSON.stringify(this.data)); } catch {} }
  }

  _fillSlots() {
    const usedKinds = new Set(this.data.active.map(q => q.kind));
    while (this.data.active.length < 3) {
      const candidates = QUEST_POOL.filter(t => !usedKinds.has(t.kind));
      const pick = candidates[Math.floor(questRandom() * candidates.length)] || QUEST_POOL[0];
      usedKinds.add(pick.kind);
      this.data.active.push(makeQuest(pick));
    }
    this.save();
  }

  advance(kind, delta = 1) {
    let changed = false;
    for (const q of this.data.active) {
      if (q.kind !== kind || q.progress >= q.target) continue;
      q.progress = Math.min(q.target, q.progress + delta);
      changed = true;
      if (q.progress >= q.target && !q.notified) {
        q.notified = true;
        if (!(this.game.world?.active && !this.game.world.save?.ch1Done)) {
          this.game.audio?.playAchievement?.();
          this.game.ui?.showToast?.(`悬赏达成：${q.title}`, `前往「星刃工坊 → 星刃超频中枢」领取 +${q.reward} ✦ 星尘！`, "#1ed760", "quiet");
        }
      }
    }
    if (changed) this.save();
  }

  claim(uid) {
    const idx = this.data.active.findIndex(q => q.uid === uid);
    if (idx < 0) return false;
    const q = this.data.active[idx];
    if (q.progress < q.target) return false;
    this.data.active.splice(idx, 1);
    this.data.completedTotal++;
    this.game.meta?.addShards?.(q.reward);
    this.game.ui?.syncMeta?.(this.game.meta);
    this.game.audio?.playSynergy?.();
    this._fillSlots();
    return true;
  }

  getClaimableCount() {
    return this.data.active.filter(q => q.progress >= q.target).length;
  }
}
