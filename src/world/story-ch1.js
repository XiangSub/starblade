// 主线第一章，共 16 步：先打几架、变强、买装备、学会新招，再见第一个首领。为什么这么排见 docs/PACING.md
import { hasOwnGear } from "./gear.js";
import { SHRINES, KEYS, FOLK } from "./city-data.js";
import { FORGE_SWITCH } from "./city-mechanics.js";
import { STEP_IDS, stepIndex } from "./chapter-ids.js";

const SHORTEST_STEP = 2.5; // 两步之间至少隔这么久，让人看清下一步是什么
const CHEAPEST_GEAR = 60; // 老陈那里最便宜的装备；钱不够就不勉强，逛过也算

const at = ({ x, y }) => ({ x, y });
// fight：走到地方就开打，waves 一行是一批，other 是换着来的另外几套（每批人数、批数都和 waves 一样，开新档时挑一套，见 varied.js），hp 是血量倍数（一对一要撑到他出手几次，才练得到弹反和绕背）。boss：这一步打哪个首领，toughness 是他血量的倍数：第一个松一点，后面跟着玩家的等级往上走。shrine：要点亮哪个存档点，after 是打完以后目标卡改写成什么。folk：要找谁
const STEPS = {
  save: { title: "雨港苏醒 · 绑定存档点", hint: "走到金色菱形下的绿色方块旁", ...at(SHRINES[0]), reward: 20 },
  first_fight: {
    title: "雨夜试刀 · 打退街头混混", hint: "按左键连砍。红圈亮起时用右键打断他，或按空格冲刺躲开", x: 960, y: 1696, reward: 25,
    fight: { waves: [["rusher", "rusher"], ["rusher", "harbor_bug"], ["rusher", "harbor_bug", "rusher"]] },
  },
  smith: { title: "修刀铺 · 给刀淬一次火", hint: "到老铁身边按 G，打开锻造，选一样升级。头一次不收钱", ...at(FOLK.bladesmith), folk: "bladesmith", reward: 20 },
  docks: {
    title: "码头仓库 · 清掉偷货的", hint: "这批人里有放枪的。按空格闪开子弹，贴近了再打", x: 700, y: 2010, reward: 30,
    fight: {
      waves: [["rusher", "harbor_bug", "rusher"], ["shooter", "rusher"], ["shooter", "rusher", "harbor_bug"]],
      other: [[["harbor_bug", "harbor_bug", "rusher"], ["rusher", "shooter"], ["shooter", "harbor_bug", "harbor_bug"]], [["rusher", "harbor_bug", "harbor_bug"], ["shooter", "harbor_bug"], ["shooter", "rusher", "rusher"]]],
    },
  },
  luo: { title: "过天桥 · 寻找机修师阿洛", hint: "向东过天桥，在集市西侧找阿洛按 G 对话", ...at(FOLK.luo), folk: "luo", reward: 35 },
  shop: { title: "整装待发 · 买第一件装备", hint: "到阿洛西南侧找老陈，按 G 打开商店，挑一件买下", ...at(FOLK.shopkeeper), folk: "shopkeeper", reward: 25 },
  lantern: {
    title: "灯笼主街 · 赶走收保护费的", hint: "沿灯笼主街向东，打退他们，再点亮旁边的存档点", x: 2700, y: 1716, reward: 35, shrine: "market",
    after: { title: "灯笼主街 · 点亮集市存档点", hint: "街上清净了。走到绿色方块旁就会点亮，血也会回满" },
    fight: {
      waves: [["rusher", "market_thief"], ["shooter", "rusher", "market_thief"], ["assassin", "rusher"], ["assassin", "shooter", "market_thief"]],
      other: [[["market_thief", "market_thief"], ["assassin", "rusher", "market_thief"], ["shooter", "rusher"], ["shooter", "assassin", "rusher"]], [["rusher", "rusher"], ["shooter", "market_thief", "market_thief"], ["assassin", "market_thief"], ["assassin", "shooter", "rusher"]]],
    },
  },
  duelist: {
    title: "街头剑客 · 一对一", hint: "他拔刀前刀会发亮，那一下用右键打断他，他就露出破绽。首领也会这一招", x: 2825, y: 1990, reward: 45,
    fight: { waves: [["duelist"]], hp: 9, name: "街头剑客" },
  },
  guards: {
    title: "回雨港 · 清掉刽子手的手下", hint: "过天桥回雨港，桥头有人拦路。哨兵开枪前会亮一条线，别站在线上", x: 1480, y: 1720, reward: 40,
    fight: {
      waves: [["harbor_bug", "harbor_sentinel", "rusher"], ["assassin", "harbor_bug", "harbor_bug"], ["harbor_sentinel", "rusher", "shooter"]],
      other: [[["harbor_bug", "harbor_bug", "rusher"], ["harbor_sentinel", "assassin", "harbor_bug"], ["harbor_sentinel", "shooter", "rusher"]], [["harbor_sentinel", "harbor_bug", "harbor_bug"], ["rusher", "assassin", "rusher"], ["shooter", "harbor_sentinel", "harbor_bug"]]],
    },
  },
  lord_harbor: { title: "雨港首领 · 夺取雨钥匙", hint: "「雨夜刽子手」等在码头。血不满先去存档点回满。看清他冲刺的方向再躲，打倒后捡起雨钥匙", ...at(KEYS[0]), reward: 60, boss: "harbor", toughness: 0.58 },
  north: {
    title: "集市北街 · 追上逃走的同伙", hint: "回到集市往北走。隐身的家伙靠近时会露出轮廓", x: 2790, y: 1180, reward: 35,
    fight: {
      waves: [["rusher", "assassin", "market_thief"], ["market_illusion", "rusher"], ["spread", "market_thief", "market_illusion"]],
      other: [[["market_thief", "assassin", "market_thief"], ["market_illusion", "market_thief"], ["spread", "rusher", "market_illusion"]], [["market_illusion", "rusher", "market_thief"], ["assassin", "rusher"], ["market_illusion", "spread", "market_thief"]]],
    },
  },
  lord_market: { title: "集市首领 · 夺取灯钥匙", hint: "「千面商人」会丢地雷、叫帮手。先清帮手，打倒他后捡起灯钥匙", ...at(KEYS[1]), reward: 60, boss: "market", toughness: 0.8 },
  forge_gate: {
    title: "炉膛前哨 · 打进熔炉区", hint: "从集市向北过吊桥，避开冲压机与熔岩槽，打退守门的，再点亮存档点", x: 2825, y: 820, reward: 35, shrine: "forge",
    after: { title: "炉膛前哨 · 点亮熔炉存档点", hint: "守门的倒下了。继续往北，走到绿色方块旁就会点亮，血也会回满" },
    fight: {
      waves: [["bomber", "rusher"], ["shooter", "forge_priest", "rusher"], ["bomber", "rusher", "shooter"]],
      other: [[["shooter", "rusher"], ["bomber", "rusher", "rusher"], ["forge_priest", "shooter", "bomber"]], [["rusher", "rusher"], ["forge_priest", "bomber", "rusher"], ["shooter", "bomber", "rusher"]]],
    },
  },
  forge_elite: {
    title: "矿渣傀儡 · 一对一", hint: "他一身重甲，正面砍不动。等他砸下来，绕到背后打", x: 3130, y: 520, reward: 50,
    fight: { waves: [["forge_golem"]], hp: 5 },
  },
  switch: { title: "重启能源 · 拉下熔炉总闸", hint: "在熔炉中轴总闸挥刀或按 G 启动，唤醒熔心监工", ...at(FORGE_SWITCH), reward: 40 },
  lord_forge: { title: "熔炉决战 · 夺取火钥匙", hint: "击败熔心监工并拾取「火钥匙」与电磁抓钩", ...at(KEYS[2]), reward: 120, boss: "forge", toughness: 0.95 },
};
export const CHAPTER_1_STEPS = STEP_IDS.map((id, i) => ({ id, step: i + 1, ...STEPS[id] }));
const bossStep = id => CHAPTER_1_STEPS.findIndex(o => o.boss === id);

export class StoryChapter1 {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    window.__STARBLADE_STORY__ = this;
  }

  _ensureSave() {
    const s = this.adv.save;
    if (typeof s.ch1Step !== "number") s.ch1Step = 0;
    if (typeof s.ch1Done !== "boolean") s.ch1Done = false;
    if (!Array.isArray(s.ch1Fights)) s.ch1Fights = []; // 打完了哪几场架
    return s;
  }

  applyRewardPassives() {
    const s = this._ensureSave();
    if (s.ch1Done && this.game?.player) {
      this.game.player.maxHp += 10;
      this.game.player.hp = this.game.player.maxHp;
    }
  }

  get current() {
    const s = this._ensureSave();
    if (s.ch1Done || s.ch1Step >= CHAPTER_1_STEPS.length) return null;
    return CHAPTER_1_STEPS[s.ch1Step];
  }

  // 还没轮到打的首领不在街上。冻湖女王排在第一章之后
  isWaiting(lordId) {
    const s = this._ensureSave(), due = bossStep(lordId);
    return !s.ch1Done && (due < 0 || s.ch1Step < due);
  }

  lordHp(lordId) { return (!this._ensureSave().ch1Done && CHAPTER_1_STEPS[bossStep(lordId)]?.toughness) || 1; }

  _hasShrine(id) { const s = this.adv.save; return s.shrine === id || (s.visitedShrines || []).includes(id); }

  // 打完了、只差点亮存档点
  get _needsShrine() { const cur = this.current; return !!cur?.after && this.adv.save.ch1Fights.includes(cur.id) && !this._hasShrine(cur.shrine); }

  // 目标卡上写的标题和做法
  get goal() { const cur = this.current; return this._needsShrine ? cur.after : cur; }

  // 该往哪走：首领倒下就去捡钥匙；打架时指着最近的敌人；打完再去点存档点
  get spot() {
    const cur = this.current, { fight } = this.adv;
    if (!cur) return cur;
    if (cur.boss) return this.adv.droppedKey(cur.boss) || cur;
    if (!cur.fight) return cur;
    if (!this.adv.save.ch1Fights.includes(cur.id)) return fight.nearest || cur;
    return this._needsShrine ? SHRINES.find(o => o.id === cur.shrine) : cur;
  }

  get isActive() {
    return this.adv.active && this.adv.map?.id === "city" && !!this.current;
  }

  get goalText() {
    const cur = this.current;
    if (!cur) return null;
    return `主线 ${cur.step}/${CHAPTER_1_STEPS.length} · ${this.goal.title}`;
  }

  get waypoint() {
    const cur = this.current, spot = this.spot;
    return cur ? { x: spot.x, y: spot.y, title: this.goal.title } : null;
  }

  _advance() {
    const s = this._ensureSave();
    const doneStep = CHAPTER_1_STEPS[s.ch1Step];
    if (!doneStep) return;
    const g = this.game, p = g.player;
    this.adv.earn(doneStep.reward, save => { save.ch1Step++; save.ch1Done = save.ch1Step >= CHAPTER_1_STEPS.length; });
    this.adv.gear.collectGifts(true);
    if (s.ch1Done) {
      p.maxHp += 10; p.hp = Math.min(p.maxHp, p.hp + 40);
      this.adv._persist();
      this.adv.enterLord("ice");
      g.audio?.playSynergy?.();
      g.vfx?.addRing?.(p.x, p.y, 240, "#f5c451", 9, 0.55);
      g.showBanner("主线第一章完成", "熔炉重燃 · 抓钩入手", "获得永久生命 +10 与 +120✦ 星尘，继续收集其余钥匙与城外封印！");
      return;
    }
    this.adv._persist();
    if (this.current.boss) this.adv.enterLord(this.current.boss);
    g.audio?.playPickup?.(true);
    g.vfx?.addRing?.(p.x, p.y, 130, "#f5c451", 5, 0.35);
    g.vfx?.addText?.(p.x, p.y - 58, `主线推进 · +${doneStep.reward}✦`, "#f5c451", 19, -40, 1.1); // 下一步写什么由左上角的目标卡说
  }

  _isDone(step) {
    const s = this.adv.save, { keys = [] } = s, index = stepIndex(step.id);
    if (step.boss) return keys.includes(step.boss);
    if (step.id === "luo") return !!s.met; // 他要讲清楚钥匙和王座：在旁边听完，或者打开过对话
    if (step.id === "switch") return !!s.forgeSwitch;
    if (CHAPTER_1_STEPS.some((o, i) => i > index && o.boss && keys.includes(o.boss))) return true; // 后面的首领都打过了，前面练手的不用补
    if (step.id === "save") return this._hasShrine("harbor") || s.met;
    if (step.id === "smith") return Object.values(s.smithy || {}).some(rank => rank > 0);
    if (step.id === "shop") return Object.keys(s.bought || {}).length > 0 || hasOwnGear(s) || (!!s.shopVisited && !this.adv.shop?.open && (this.game.meta?.data?.shards ?? 0) < CHEAPEST_GEAR);
    return s.ch1Fights.includes(step.id) && (!step.shrine || this._hasShrine(step.shrine));
  }

  update() {
    if (!this.isActive || this.adv.down > 0) return;
    const s = this._ensureSave();
    const cur = this.current;
    if (!cur) return;

    const ok = this._isDone(cur);
    const time = this.game.time;
    if (this._stepAt === undefined || time < this._stepAt) this._stepAt = time; // 刚进游戏或重新开局，重新计时
    // 教学最后一步已经引导玩家完成绑定，退出教学时直接显示巡逻目标。
    if (ok && (cur.id === "save" || time - this._stepAt >= SHORTEST_STEP)) { this._stepAt = time; this._advance(); }
  }
}
