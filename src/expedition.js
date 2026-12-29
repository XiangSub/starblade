// V0161 远征模式：带着有限补给连闯二十个节点，每站决定休息、搜刮还是赶路。
import { iconSvg } from "./icons.js";
import { SURVIVORS, SURVIVOR_BY_ID } from "./survivors.js";
import { writeNodeStoryLine, composeExpeditionStory } from "./expedition-journal.js";

export const EXPEDITION_NODES = 20;
export const EXPEDITION_START_SUPPLIES = 16;
export const EXPEDITION_MAX_SUPPLIES = 24;
export const EXPEDITION_START_VIGOR = 100;
export const EXPEDITION_MAX_VIGOR = 100;
export const EXPEDITION_REWARD_COMPLETE = 60;
export const EXPEDITION_SAVE_KEY = "starblade_expedition_v1";

export const EXPEDITION_ACTIONS = Object.freeze({
  rest: {
    id: "rest", name: "休息", icon: "heart", cost: 2, tag: "恢复状态",
    desc: "安营休整：消耗 2 补给，恢复 24 状态（霜暴路段额外 +4）；不搜刮战利品。",
  },
  scavenge: {
    id: "scavenge", name: "搜刮", icon: "bomb", cost: 2, tag: "补给与星尘",
    desc: "搜索当前站点：消耗 2 补给，找到 2~4 补给与 10~18 星尘，但会损失 8 状态并承受站点危险。",
  },
  press: {
    id: "press", name: "赶路", icon: "sprint", cost: 1, tag: "节省补给",
    desc: "立刻启程：只消耗 1 补给，不搜刮不休息；遭遇战、精英与霜暴路段会折损状态。",
  },
});
export const EXPEDITION_ACTION_IDS = Object.freeze(["rest", "scavenge", "press"]);

export const EXPEDITION_NODE_TYPES = Object.freeze({
  calm: { id: "calm", name: "平静路段", color: "#7dd3fc", desc: "风雪暂歇，适合休整或安心搜刮。" },
  skirmish: { id: "skirmish", name: "遭遇战", color: "#f5c451", desc: "游荡霜械出没：赶路会被追击，搜刮更危险。" },
  elite: { id: "elite", name: "精英拦路", color: "#ff5a78", desc: "霜甲精英把守：强行赶路代价惨重，搜刮风险更高但战利品更肥。" },
  cache: { id: "cache", name: "补给残骸", color: "#7dffb4", desc: "废弃补给站：搜刮可多找到 2 份补给。" },
  frost: { id: "frost", name: "霜暴路段", color: "#a5f3ff", desc: "极寒风暴：赶路会冻伤，休息恢复更多。" },
  shrine: { id: "shrine", name: "旧时代遗迹", color: "#c084fc", desc: "遗迹残响：搜刮能额外获得星尘与遗物，风险较低。" },
  goal: { id: "goal", name: "归航信标", color: "#f5c451", desc: "远征终点：完成最后一次补给决策，带着战利品归航。" },
});

const NODE_TEMPLATE = [
  { type: "calm", name: "霜原入口" },
  { type: "skirmish", name: "断桥残骸", survivor: "sun" },
  { type: "cache", name: "废弃补给站" },
  { type: "frost", name: "冰棱峡谷" },
  { type: "skirmish", name: "游荡霜械", survivor: "alan" },
  { type: "shrine", name: "旧时代遗迹" },
  { type: "elite", name: "霜甲卫士" },
  { type: "calm", name: "雪原静区", survivor: "bailu" },
  { type: "skirmish", name: "裂冰哨站" },
  { type: "cache", name: "沉没货舱" },
  { type: "frost", name: "白夜风暴" },
  { type: "elite", name: "霜械督军", survivor: "aqi" },
  { type: "skirmish", name: "冻湖栈道" },
  { type: "shrine", name: "星图圣所" },
  { type: "calm", name: "风蚀雪岭", survivor: "laozhou" },
  { type: "skirmish", name: "霜原伏兵" },
  { type: "frost", name: "寒潮过境" },
  { type: "cache", name: "冰封军械库" },
  { type: "elite", name: "终关守卫", survivor: "xiaoman" },
  { type: "goal", name: "归航信标" },
];

const NODE_EFFECTS = Object.freeze({
  calm:     { restBonus: 0,  scavDanger: 0, pressDanger: 0, scavShardBonus: 0,  findBonus: 0, relicChance: 0 },
  skirmish: { restBonus: -4, scavDanger: 4, pressDanger: 7, scavShardBonus: 2,  findBonus: 0, relicChance: 0 },
  elite:    { restBonus: -4, scavDanger: 8, pressDanger: 14, scavShardBonus: 8, findBonus: 0, relicChance: 0 },
  cache:    { restBonus: 0,  scavDanger: 0, pressDanger: 0, scavShardBonus: 2,  findBonus: 2, relicChance: 0 },
  frost:    { restBonus: 4,  scavDanger: 2, pressDanger: 8, scavShardBonus: 0,  findBonus: 0, relicChance: 0 },
  shrine:   { restBonus: 0,  scavDanger: 2, pressDanger: 2, scavShardBonus: 12, findBonus: 0, relicChance: 1 },
  goal:     { restBonus: 0,  scavDanger: 0, pressDanger: 0, scavShardBonus: 0,  findBonus: 0, relicChance: 0 },
});

export function mulberry32(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildExpeditionNodes() {
  return NODE_TEMPLATE.map((tpl, i) => {
    const meta = EXPEDITION_NODE_TYPES[tpl.type];
    const survivor = tpl.survivor ? SURVIVOR_BY_ID[tpl.survivor] : null;
    return {
      index: i, number: i + 1, type: tpl.type, typeName: meta.name, color: meta.color,
      name: tpl.name, desc: meta.desc, final: i === EXPEDITION_NODES - 1,
      survivorId: survivor ? survivor.id : null,
      survivor: survivor ? { id: survivor.id, name: survivor.name, role: survivor.role, functionName: survivor.functionName, effectText: survivor.effectText, color: survivor.color } : null,
      effects: { ...NODE_EFFECTS[tpl.type] },
    };
  });
}

export class ExpeditionRun {
  constructor(seed = 1, bonuses = {}, opts = {}) {
    this.seed = (Number(seed) >>> 0) || 1;
    this.rng = mulberry32(this.seed);
    this.nodes = buildExpeditionNodes();
    const b = bonuses && typeof bonuses === "object" ? bonuses : {};
    this.bonuses = {
      startSupplies: Number(b.startSupplies) || 0,
      scavengeFind: Number(b.scavengeFind) || 0,
      restCostReduction: Number(b.restCostReduction) || 0,
      maxVigor: Number(b.maxVigor) || 0,
      restHeal: Number(b.restHeal) || 0,
      dangerReduction: Number(b.dangerReduction) || 0,
      completionBonus: Number(b.completionBonus) || 0,
      scavengeShard: Number(b.scavengeShard) || 0,
      defeatRetain: Number.isFinite(Number(b.defeatRetain)) ? Number(b.defeatRetain) : 0.5,
    };
    this.maxVigor = EXPEDITION_MAX_VIGOR + this.bonuses.maxVigor;
    this.rescuedIds = new Set(Array.isArray(opts?.rescuedIds) ? opts.rescuedIds : []);
    this.rescuedLog = [];
    for (const n of this.nodes) n.survivorAlreadyRescued = !!(n.survivorId && this.rescuedIds.has(n.survivorId));
    this.nodeIndex = 0;
    this.turn = 0;
    this.supplies = EXPEDITION_START_SUPPLIES + this.bonuses.startSupplies;
    this.vigor = this.maxVigor;
    this.shards = 0;
    this.relics = 0;
    this.actionsTaken = 0;
    this.nodesCleared = 0;
    this.decisions = [];
    this.log = [];
    this.storyLines = [];
    this.active = true;
    this.finished = false;
    this.result = null;
    this._log(`远征启程：携带 ${this.supplies} 份补给，目标穿过 20 个节点抵达归航信标。`);
  }
  _log(text) {
    this.log.push({ turn: this.turn, node: this.nodeNumber, text });
    if (this.log.length > 80) this.log.shift();
  }
  _recordStory(outcome, node, before) {
    const line = writeNodeStoryLine({
      seed: this.seed, node, action: outcome.action, before,
      supplies: this.supplies, vigor: this.vigor, shards: this.shards,
      suppliesGain: outcome.suppliesGain, shardsGain: outcome.shardsGain, relicsGain: outcome.relicsGain,
      rescued: outcome.rescued, survivorName: outcome.survivorName,
      finished: this.finished, result: this.result ? { ...this.result } : null,
    });
    this.storyLines.push(line);
    outcome.storyLine = line;
    return line;
  }
  _randInt(min, max) { return min + Math.floor(this.rng() * (max - min + 1)); }
  get node() { return this.nodes[this.nodeIndex] || null; }
  get nodeNumber() { return Math.min(EXPEDITION_NODES, this.nodeIndex + 1); }
  actionCost(action) {
    const def = EXPEDITION_ACTIONS[action];
    if (!def) return 0;
    if (action === "rest") return Math.max(1, def.cost - (this.bonuses.restCostReduction || 0));
    return def.cost;
  }
  canAct(action) {
    if (!this.active || this.finished) return { ok: false, reason: "finished" };
    const def = EXPEDITION_ACTIONS[action];
    if (!def) return { ok: false, reason: "invalid_action" };
    const cost = this.actionCost(action);
    if (this.supplies < cost) return { ok: false, reason: "supplies", need: cost, have: this.supplies };
    return { ok: true, cost };
  }
  actionsAvailable() {
    const out = {};
    for (const id of EXPEDITION_ACTION_IDS) out[id] = this.canAct(id);
    return out;
  }
  act(action) {
    const check = this.canAct(action);
    if (!check.ok) return { ok: false, action, reason: check.reason, need: check.need, have: check.have };
    const def = EXPEDITION_ACTIONS[action];
    const cost = check.cost;
    const node = this.node;
    const eff = node.effects;
    const b = this.bonuses;
    const before = { supplies: this.supplies, vigor: this.vigor, shards: this.shards, relics: this.relics, node: this.nodeNumber };
    let suppliesDelta = -cost;
    let suppliesGain = 0, vigorDelta = 0, shardsGain = 0, relicsGain = 0;
    let rescued = null, survivorName = null, survivorFunction = null;
    let text = "";
    if (action === "rest") {
      const heal = 24 + eff.restBonus + b.restHeal;
      const beforeV = this.vigor;
      this.vigor = Math.min(this.maxVigor, this.vigor + heal);
      vigorDelta = this.vigor - beforeV;
      text = `休息：消耗 ${cost} 补给，恢复 ${vigorDelta} 状态${eff.restBonus > 0 ? "（霜暴营地额外 +4）" : eff.restBonus < 0 ? "（危险路段仅能恢复 20）" : ""}${b.restHeal ? "（医疗舱 +" + b.restHeal + "）" : ""}。`;
    } else if (action === "scavenge") {
      suppliesGain = this._randInt(2, 4) + eff.findBonus + b.scavengeFind;
      suppliesDelta = -cost + suppliesGain;
      const loss = Math.max(0, 8 + eff.scavDanger - b.dangerReduction);
      this.vigor = Math.max(0, this.vigor - loss);
      vigorDelta = loss ? -loss : 0;
      shardsGain = this._randInt(10, 18) + eff.scavShardBonus + b.scavengeShard;
      this.shards += shardsGain;
      relicsGain = eff.relicChance > 0 ? 1 : 0;
      this.relics += relicsGain;
      if (node.survivor && !this.rescuedIds.has(node.survivor.id)) {
        rescued = node.survivor.id; survivorName = node.survivor.name; survivorFunction = node.survivor.functionName;
        this.rescuedIds.add(rescued);
        this.rescuedLog.push({ id: rescued, name: survivorName, functionName: survivorFunction, node: node.number, role: node.survivor.role });
      }
      text = `搜刮：消耗 ${cost} 补给，找到 +${suppliesGain} 补给与 +${shardsGain} 星尘${relicsGain ? "，并带回 1 件旧时代遗物" : ""}；搜索中损失 ${loss} 状态。`;
      if (rescued) text += `并在残骸中救出幸存者「${survivorName}」（${survivorFunction}），已送往据点！`;
    } else {
      const loss = Math.max(0, eff.pressDanger - b.dangerReduction);
      this.vigor = Math.max(0, this.vigor - loss);
      vigorDelta = loss ? -loss : 0;
      text = `赶路：消耗 ${cost} 补给直接启程${loss > 0 ? `，途中遭遇折损 ${loss} 状态` : "，一路平安"}。`;
    }
    this.supplies = Math.max(0, this.supplies + suppliesDelta);
    // 如果成本加搜刮补给超过上限
    this.supplies = Math.min(this.supplies, EXPEDITION_MAX_SUPPLIES + b.startSupplies);
    const outcome = {
      ok: true, action, actionName: def.name, nodeNumber: node.number, nodeName: node.name, nodeType: node.type,
      text, cost,
      suppliesDelta, suppliesGain, vigorDelta, shardsGain, relicsGain,
      rescued, survivorName, survivorFunction,
      before, after: null, result: null, finished: false,
    };
    this._log(text);
    this.decisions.push({ turn: this.turn, node: node.number, action, suppliesDelta, vigorDelta, shardsGain, relicsGain, rescued });
    this.turn++;
    this.actionsTaken++;
    // 状态耗尽：当前节点未通过
    if (this.vigor <= 0) {
      this._finish(false, "状态耗尽");
      outcome.finished = true; outcome.result = { ...this.result };
      outcome.after = { supplies: this.supplies, vigor: this.vigor, shards: this.shards, relics: this.relics, node: this.nodeNumber };
      this._recordStory(outcome, node, before);
      return outcome;
    }
    this.nodesCleared = this.nodeIndex + 1;
    this.nodeIndex++;
    if (this.nodeIndex >= this.nodes.length) {
      this._finish(true, "抵达归航信标");
    } else if (this.supplies <= 0) {
      this._finish(false, "补给耗尽");
    }
    outcome.after = { supplies: this.supplies, vigor: this.vigor, shards: this.shards, relics: this.relics, node: this.nodeNumber };
    outcome.finished = this.finished;
    if (this.result) outcome.result = { ...this.result };
    this._recordStory(outcome, node, before);
    return outcome;
  }
  _finish(victory, reason) {
    if (this.finished) return;
    this.active = false;
    this.finished = true;
    const bonus = victory ? EXPEDITION_REWARD_COMPLETE + this.supplies * 2 + (this.bonuses.completionBonus || 0) : 0;
    const shardTotal = victory ? this.shards + bonus : Math.floor(this.shards * (this.bonuses.defeatRetain || 0.5));
    this.result = {
      victory, reason, seed: this.seed,
      nodesCleared: this.nodesCleared, nodesTotal: EXPEDITION_NODES,
      supplies: this.supplies, vigor: this.vigor, maxVigor: this.maxVigor,
      shards: this.shards, relics: this.relics, bonus, shardTotal,
      actionsTaken: this.actionsTaken,
    };
    this._log(victory
      ? `远征成功！带回 ${this.shards} 星尘 + 归航奖励 ${bonus} 星尘（共 ${shardTotal}）。`
      : `远征失败（${reason}）：推进 ${this.nodesCleared} / ${EXPEDITION_NODES} 节点，带回 ${shardTotal} 星尘。`);
  }
  snapshot() {
    return {
      seed: this.seed, nodeIndex: this.nodeIndex, nodeNumber: this.nodeNumber, turn: this.turn,
      supplies: this.supplies, vigor: this.vigor, maxVigor: this.maxVigor, shards: this.shards, relics: this.relics,
      bonuses: { ...this.bonuses }, actionCosts: { rest: this.actionCost("rest"), scavenge: this.actionCost("scavenge"), press: this.actionCost("press") },
      rescuedIds: [...this.rescuedIds], rescuedLog: this.rescuedLog.map(r => ({ ...r })),
      storyLines: [...this.storyLines],
      active: this.active, finished: this.finished, nodesCleared: this.nodesCleared,
      nodes: this.nodes, decisions: this.decisions, log: this.log,
      result: this.result ? { ...this.result } : null,
      actionsAvailable: this.actionsAvailable(),
    };
  }
}

// ---------- 持久记录 ----------
function sanitizeExpeditionData(raw) {
  const out = {
    runs: 0, wins: 0, bestNodes: 0, bestVictorySupplies: 0, winsNoRelic: 0,
    totalShards: 0, bestShardRun: 0, lastResult: null, updatedAt: 0,
  };
  if (!raw || typeof raw !== "object") return out;
  for (const k of ["runs", "wins", "bestNodes", "bestVictorySupplies", "winsNoRelic", "totalShards", "bestShardRun"]) {
    const v = Number(raw[k]);
    if (Number.isFinite(v) && v > 0) out[k] = Math.floor(v);
  }
  if (raw.lastResult && typeof raw.lastResult === "object") {
    out.lastResult = {
      victory: !!raw.lastResult.victory, reason: String(raw.lastResult.reason || ""),
      nodesCleared: Math.max(0, Number(raw.lastResult.nodesCleared) || 0),
      supplies: Math.max(0, Number(raw.lastResult.supplies) || 0),
      vigor: Math.max(0, Number(raw.lastResult.vigor) || 0),
      shardTotal: Math.max(0, Number(raw.lastResult.shardTotal) || 0),
      relics: Math.max(0, Number(raw.lastResult.relics) || 0),
    };
  }
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}

export function recordExpeditionResult(data, result) {
  const next = data && typeof data === "object" ? data : {};
  for (const k of ["runs", "wins", "bestNodes", "bestVictorySupplies", "winsNoRelic", "totalShards", "bestShardRun"]) {
    if (!Number.isFinite(Number(next[k]))) next[k] = 0;
  }
  next.runs = (Number(next.runs) || 0) + 1;
  next.bestNodes = Math.max(Number(next.bestNodes) || 0, result.nodesCleared || 0);
  next.totalShards = (Number(next.totalShards) || 0) + (result.shardTotal || 0);
  next.bestShardRun = Math.max(Number(next.bestShardRun) || 0, result.shardTotal || 0);
  if (result.victory) {
    next.wins = (Number(next.wins) || 0) + 1;
    next.bestVictorySupplies = Math.max(Number(next.bestVictorySupplies) || 0, result.supplies || 0);
    if (!result.relics) next.winsNoRelic = (Number(next.winsNoRelic) || 0) + 1;
  }
  next.lastResult = {
    victory: !!result.victory, reason: result.reason || "",
    nodesCleared: result.nodesCleared || 0, supplies: result.supplies || 0,
    vigor: result.vigor || 0, shardTotal: result.shardTotal || 0, relics: result.relics || 0,
  };
  next.updatedAt = Date.now();
  return next;
}

export class ExpeditionStore {
  constructor() {
    this.listeners = new Set();
    this.data = this._load();
  }
  _load() {
    try { return sanitizeExpeditionData(JSON.parse(localStorage.getItem(EXPEDITION_SAVE_KEY) || "null")); }
    catch { return sanitizeExpeditionData(null); }
  }
  save() {
    try { localStorage.setItem(EXPEDITION_SAVE_KEY, JSON.stringify(this.data)); } catch {}
    for (const fn of this.listeners) fn(this.data);
  }
  record(result) {
    recordExpeditionResult(this.data, result);
    this.save();
    return this.data;
  }
}
export const expeditionStore = new ExpeditionStore();

// ---------- UI 模式 ----------
const EXP_CSS = `
#expedition-overlay{position:fixed;inset:0;z-index:96;background:rgba(2,6,14,.82);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;}
#expedition-overlay.hidden{display:none!important;}
.exp-modal{width:min(1120px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:9px;padding:15px 18px;border-radius:18px;background:linear-gradient(160deg,rgba(9,17,32,.98),rgba(5,10,20,.98));border:1px solid rgba(125,211,252,.32);box-shadow:0 24px 90px rgba(0,0,0,.6),inset 0 0 0 1px rgba(255,255,255,.03);color:#e8f2ff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.exp-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.exp-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#7dd3fc;}
.exp-title{margin:2px 0 0;font-size:21px;font-weight:900;letter-spacing:.5px;}
.exp-stats{display:flex;gap:7px;margin-left:auto;flex-wrap:wrap;}
.exp-stat{min-width:66px;padding:6px 10px;border-radius:10px;background:rgba(126,200,255,.07);border:1px solid rgba(126,200,255,.18);display:flex;flex-direction:column;gap:2px;}
.exp-stat small{font-size:9.5px;color:#8aa0c0;letter-spacing:.6px;}
.exp-stat b{font:900 15px/1.1 ui-monospace,Menlo,monospace;color:#eaf6ff;}
.exp-stat.warn b{color:#ff7a90;}
.exp-x{width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#cfe3ff;font-size:18px;line-height:1;cursor:pointer;}
.exp-route{display:flex;gap:4px;overflow:hidden;}
.exp-node{flex:1;min-width:0;height:26px;border-radius:7px;border:1px solid rgba(126,200,255,.18);background:rgba(10,20,36,.8);display:flex;align-items:center;justify-content:center;font:900 10px/1 ui-monospace,Menlo,monospace;color:#6f86a7;position:relative;}
.exp-node.done{color:#041019;background:linear-gradient(135deg,#38bdf8,#7dd3fc);border-color:transparent;}
.exp-node.current{color:#fff3b0;border-color:#f5d06a;box-shadow:0 0 0 2px rgba(245,208,106,.22);}
.exp-node.final{border-style:dashed;}
.exp-main{display:grid;grid-template-columns:1.12fr 1fr;gap:11px;min-height:0;}
.exp-event-card{padding:11px 13px;border-radius:13px;background:rgba(8,16,30,.8);border:1px solid rgba(125,211,252,.18);display:flex;flex-direction:column;gap:6px;}
.exp-node-tag{display:inline-flex;align-items:center;gap:5px;font-size:10.5px;font-weight:900;letter-spacing:.5px;}
.exp-node-tag .ic{width:14px;height:14px;}
.exp-node-name{font-size:18px;font-weight:900;margin:0;}
.exp-node-desc{font-size:12px;line-height:1.55;color:#a9bdd7;margin:0;}
.exp-bars{display:flex;flex-direction:column;gap:5px;margin-top:3px;}
.exp-bar{height:8px;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden;}
.exp-bar i{display:block;height:100%;border-radius:999px;}
.exp-bar.supplies i{background:linear-gradient(90deg,#1ed760,#7dffb4);}
.exp-bar.vigor i{background:linear-gradient(90deg,#38bdf8,#a5f3ff);}
.exp-barrow{display:flex;justify-content:space-between;font-size:10px;color:#8aa0c0;}
.exp-hint{font-size:11px;line-height:1.5;color:#f5d06a;min-height:16px;}
.exp-actions{display:flex;flex-direction:column;gap:7px;}
.exp-action-btn{text-align:left;display:flex;gap:9px;align-items:flex-start;padding:9px 11px;border-radius:12px;border:1px solid rgba(125,211,252,.24);background:rgba(12,24,44,.85);color:#e8f2ff;cursor:pointer;transition:border-color .15s,transform .15s,background .15s;}
.exp-action-btn:hover:not(:disabled){border-color:#7dd3fc;background:rgba(20,42,72,.95);transform:translateY(-1px);}
.exp-action-btn:disabled{opacity:1;cursor:not-allowed;background:#172033;border-color:rgba(148,163,184,.26);color:#94a3b8;}
.exp-action-btn.soft-warn{background:rgba(16,24,40,.82);border-color:rgba(148,163,184,.28);color:#b7c9e2;}
.exp-action-btn.soft-warn .ic{color:#7c93b2;}
.exp-action-btn:disabled .ic{color:#64748b;}
.exp-action-btn .ic{width:20px;height:20px;flex:0 0 20px;margin-top:2px;color:#7dd3fc;}
.exp-action-body{display:flex;flex-direction:column;gap:2px;min-width:0;}
.exp-action-title{display:flex;align-items:center;gap:7px;font-size:13.5px;font-weight:900;}
.exp-action-cost{font:900 10px/1 ui-monospace,Menlo,monospace;padding:2px 7px;border-radius:999px;background:rgba(255,159,67,.16);color:#ffd166;border:1px solid rgba(255,159,67,.42);}
.exp-action-tag{font-size:10px;color:#7dd3fc;font-weight:800;}
.exp-action-desc{font-size:10.8px;line-height:1.45;color:#9db1cc;}
.exp-bottom{display:grid;grid-template-columns:1.12fr 1fr;gap:11px;min-height:0;flex:1;}
.exp-log-wrap{min-height:0;display:flex;flex-direction:column;padding:9px 11px;border-radius:12px;background:rgba(6,12,24,.72);border:1px solid rgba(125,211,252,.13);}
.exp-log-title,.exp-record-title{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.1px;color:#6f89ab;margin-bottom:5px;}
.exp-log{overflow:auto;max-height:120px;display:flex;flex-direction:column;gap:3px;padding-right:4px;}
.exp-log-line{font-size:10.6px;line-height:1.42;color:#a9bdd7;border-left:2px solid rgba(125,211,252,.25);padding-left:6px;}
.exp-log-line.good{color:#8dffbd;border-left-color:#1ed760;}
.exp-log-line.bad{color:#ff8a9d;border-left-color:#ff5a78;}
.exp-side{display:flex;flex-direction:column;gap:7px;min-height:0;}
.exp-record{padding:8px 10px;border-radius:11px;background:rgba(6,12,24,.72);border:1px solid rgba(125,211,252,.13);font-size:10.5px;line-height:1.5;color:#9fb2cc;}
.exp-record b{color:#eaf6ff;}
.exp-result{padding:9px 11px;border-radius:12px;border:1px solid rgba(125,211,252,.28);background:rgba(9,20,36,.9);font-size:11px;line-height:1.55;}
.exp-result.hidden{display:none;}
.exp-result.win{border-color:rgba(30,215,96,.45);box-shadow:0 0 0 1px rgba(30,215,96,.12) inset;}
.exp-result.lose{border-color:rgba(255,90,120,.45);}
.exp-result-title{font-size:14.5px;font-weight:900;margin-bottom:2px;}
.exp-result.win .exp-result-title{color:#8dffbd;}
.exp-result.lose .exp-result-title{color:#ff8a9d;}
.exp-foot{display:flex;gap:7px;margin-top:auto;flex-wrap:wrap;}
.exp-btn{padding:7px 13px;border-radius:9px;border:1px solid rgba(125,211,252,.32);background:rgba(125,211,252,.12);color:#dff6ff;font-size:11.5px;font-weight:900;cursor:pointer;}
.exp-btn:hover:not(:disabled){border-color:#7dd3fc;background:rgba(125,211,252,.2);}
.exp-btn.ghost{background:rgba(255,255,255,.04);color:#b9cbe4;border-color:rgba(255,255,255,.14);}
.exp-btn.warn-btn{background:rgba(255,159,67,.12);color:#ffd8a8;border-color:rgba(255,159,67,.38);}
.exp-btn:disabled{opacity:1;cursor:not-allowed;background:#172033;color:#94a3b8;border-color:rgba(148,163,184,.26);}
@media (max-width:860px){.exp-main,.exp-bottom{grid-template-columns:1fr;}.exp-log{max-height:80px;}}
`;

export class ExpeditionMode {
  constructor(game) {
    this.game = game;
    this.store = expeditionStore;
    this.run = null;
    this.overlay = null;
    this._resultApplied = false;
    this._lastUiRecord = null;
    this._lastStory = null;
    this._injectStyles();
    this._mountDom();
    this._bind();
    if (typeof window !== "undefined") window.__STARBLADE_EXPEDITION__ = this;
  }
  _injectStyles() {
    if (document.getElementById("expedition-style")) return;
    const st = document.createElement("style");
    st.id = "expedition-style";
    st.textContent = EXP_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (document.getElementById("expedition-overlay")) { this.overlay = document.getElementById("expedition-overlay"); return; }
    const el = document.createElement("div");
    el.id = "expedition-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="exp-modal">
        <header class="exp-head">
          <div>
            <div class="exp-kicker">二十节点远征</div>
            <h2 class="exp-title">霜原远征</h2>
          </div>
          <div class="exp-stats">
            <span class="exp-stat"><small>节点</small><b id="exp-node">1 / 20</b></span>
            <span class="exp-stat" id="exp-supplies-wrap"><small>补给</small><b id="exp-supplies">16</b></span>
            <span class="exp-stat" id="exp-vigor-wrap"><small>状态</small><b id="exp-vigor">100</b></span>
            <span class="exp-stat"><small>星尘</small><b id="exp-shards">0</b></span>
            <span class="exp-stat"><small>遗物</small><b id="exp-relics">0</b></span>
          </div>
          <button id="exp-close" class="exp-x" type="button" title="返回标题">×</button>
        </header>
        <div id="exp-route" class="exp-route"></div>
        <section class="exp-main">
          <div class="exp-event-card">
            <div id="exp-node-tag" class="exp-node-tag"></div>
            <h3 id="exp-node-name" class="exp-node-name"></h3>
            <p id="exp-node-desc" class="exp-node-desc"></p>
            <div id="exp-survivor" class="exp-hint" style="display:none;color:#7dffb4"></div>
            <div class="exp-bars">
              <div class="exp-barrow"><span>补给</span><span id="exp-supplies-label">16 / 24</span></div>
              <div class="exp-bar supplies"><i id="exp-supplies-bar" style="width:66%"></i></div>
              <div class="exp-barrow"><span>状态</span><span id="exp-vigor-label">100 / 100</span></div>
              <div class="exp-bar vigor"><i id="exp-vigor-bar" style="width:100%"></i></div>
            </div>
            <div id="exp-hint" class="exp-hint"></div>
          </div>
          <div id="exp-actions" class="exp-actions"></div>
        </section>
        <div class="exp-bottom">
          <div class="exp-log-wrap">
            <div class="exp-log-title">远征日志</div>
            <div id="exp-log" class="exp-log"></div>
          </div>
          <div class="exp-side">
            <div id="exp-record" class="exp-record"></div>
            <div id="exp-result" class="exp-result hidden"></div>
            <div class="exp-foot">
              <button id="exp-restart" class="exp-btn warn-btn" type="button">重新远征</button>
              <button id="exp-open-journal" class="exp-btn ghost" type="button">远征日志</button>
              <button id="exp-open-stronghold" class="exp-btn ghost" type="button">据点建造</button>
              <button id="exp-return" class="exp-btn ghost" type="button">返回标题</button>
            </div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _bind() {
    document.getElementById("btn-expedition")?.addEventListener("click", () => this.open());
    this.overlay?.addEventListener("click", e => {
      const actBtn = e.target?.closest?.("[data-exp-action]");
      if (actBtn && !actBtn.disabled) { this.act(actBtn.dataset.expAction); return; }
      if (e.target?.closest?.("#exp-restart")) { this.start(Date.now() & 0x7fffffff); return; }
      if (e.target?.closest?.("#exp-open-journal")) { window.__STARBLADE_JOURNAL__?.open?.("expedition"); return; }
      if (e.target?.closest?.("#exp-open-story")) { window.__STARBLADE_JOURNAL__?.open?.("expedition", this._lastStory?.id || ""); return; }
      if (e.target?.closest?.("#exp-open-stronghold")) { window.__STARBLADE_STRONGHOLD__?.open?.("expedition"); return; }
      if (e.target?.closest?.("#exp-return") || e.target?.closest?.("#exp-close")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); return; }
      if (e.code === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (this.run?.active && !this.run.finished) {
        if (e.code === "Digit1") { e.preventDefault(); e.stopImmediatePropagation(); this.act("rest"); }
        else if (e.code === "Digit2") { e.preventDefault(); e.stopImmediatePropagation(); this.act("scavenge"); }
        else if (e.code === "Digit3") { e.preventDefault(); e.stopImmediatePropagation(); this.act("press"); }
      }
    }, true);
  }
  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open(seed) {
    document.getElementById("title-overlay")?.classList.add("hidden");
    document.getElementById("armory-overlay")?.classList.add("hidden");
    this.overlay?.classList.remove("hidden");
    this.start(seed ?? ((Date.now() ^ 0x5bd1e995) & 0x7fffffff));
    return this.run;
  }
  start(seed) {
    const sh = window.__STARBLADE_STRONGHOLD__;
    const bonuses = sh?.getExpeditionBonuses?.() || {};
    const rescuedIds = sh?.store?.getSurvivorIds?.() || [];
    this.run = new ExpeditionRun(seed == null ? ((Date.now() ^ 0x5bd1e995) & 0x7fffffff) : seed, bonuses, { rescuedIds });
    this._resultApplied = false;
    this._lastUiRecord = null;
    this._lastStory = null;
    try { window.dispatchEvent(new CustomEvent("starblade:expedition-start", { detail: { seed: this.run.seed } })); } catch {}
    this.render();
    return this.run;
  }
  act(action) {
    if (!this.run) return { ok: false, reason: "no_run" };
    const res = this.run.act(action);
    if (res.ok) {
      if (res.rescued) {
        try {
          window.dispatchEvent(new CustomEvent("starblade:survivor-rescued", { detail: { survivorId: res.rescued, survivorName: res.survivorName, survivorFunction: res.survivorFunction } }));
        } catch {}
      }
      if (this.run.finished) this._applyFinish();
      this.render();
      this.game.audio?.playPickup?.(true);
    } else {
      this.game.audio?.playWarning?.();
      this.render();
    }
    return res;
  }
  restart() { return this.start((Date.now() ^ 0x4011) & 0x7fffffff); }
  _applyFinish() {
    if (!this.run?.result || this._resultApplied) return;
    this._resultApplied = true;
    const result = this.run.result;
    try {
      const ticket = window.__STARBLADE_DOUBLE_TICKET__?.applyExpeditionBonus?.(result);
      if (ticket) result.ticket = ticket;
    } catch {}
    const story = composeExpeditionStory({
      seed: this.run.seed, result, lines: this.run.storyLines || [],
      survivorCount: (this.run.rescuedLog || []).length,
    });
    try {
      const jr = window.__STARBLADE_JOURNAL__;
      const rec = jr?.store?.record?.(story);
      this._lastStory = rec?.entry ? { id: rec.entry.id, title: rec.entry.title, lineCount: rec.entry.lineCount } : null;
    } catch { this._lastStory = null; }
    this._lastUiRecord = this.store.record(result);
    if (result.shardTotal > 0) {
      const meta = this.game?.meta;
      if (meta) {
        if (typeof meta.addShards === "function") meta.addShards(result.shardTotal);
        else { meta.data.shards = (meta.data.shards || 0) + result.shardTotal; meta.save?.(); }
      }
    }
    this.game?.ui?.syncMeta?.(this.game.meta);
    try {
      const materials = typeof window.__STARBLADE_STRONGHOLD__?.materialsForResult === "function"
        ? window.__STARBLADE_STRONGHOLD__.materialsForResult(result) : 0;
      window.dispatchEvent(new CustomEvent("starblade:expedition-finish", { detail: { result: { ...result }, materials, story } }));
    } catch {}
  }
  _bonusLabels(b = this.run?.bonuses) {
    if (!b) return [];
    const out = [];
    if (b.startSupplies) out.push(`初始补给 +${b.startSupplies}`);
    if (b.scavengeFind) out.push(`搜刮补给 +${b.scavengeFind}`);
    if (b.restCostReduction) out.push(`休息消耗 -${b.restCostReduction}`);
    if (b.maxVigor) out.push(`状态上限 +${b.maxVigor}`);
    if (b.restHeal) out.push(`休息恢复 +${b.restHeal}`);
    if (b.dangerReduction) out.push(`路段折损 -${b.dangerReduction}`);
    if (b.completionBonus) out.push(`归航奖励 +${b.completionBonus}`);
    if (b.scavengeShard) out.push(`搜刮星尘 +${b.scavengeShard}`);
    if ((b.defeatRetain || 0.5) > 0.5) out.push(`失败保留 ${Math.round((b.defeatRetain || 0.5) * 100)}%`);
    return out;
  }
  _recordHtml() {
    const d = this.store.data;
    const bonus = this._bonusLabels();
    const bonusLine = bonus.length ? `<br><span style="color:#f5d06a">据点加成：${bonus.join(" · ")}</span>` : "";
    if (!d.runs) return `<div class="exp-record-title">远征记录</div>尚无远征记录：带着有限补给穿过 20 个节点，每站决定休息、搜刮或赶路。${bonusLine}`;
    const last = d.lastResult;
    return `<div class="exp-record-title">远征记录</div>` +
      `出击 <b>${d.runs}</b> 次 · 归航 <b>${d.wins}</b> 次 · 最远 <b>${d.bestNodes} / ${EXPEDITION_NODES}</b> 节点 · 累计星尘 <b>${d.totalShards}</b> ✦` +
      (last ? `<br>上次：<b>${last.victory ? "远征成功" : "远征失败 · " + last.reason}</b> · ${last.nodesCleared}/${EXPEDITION_NODES} 节点 · +${last.shardTotal} ✦` : "") +
      bonusLine;
  }
  render() {
    const run = this.run;
    if (!run) return;
    const $ = id => this.overlay.querySelector("#" + id);
    $("exp-node").textContent = `${run.nodeNumber} / ${EXPEDITION_NODES}`;
    $("exp-supplies").textContent = String(run.supplies);
    $("exp-vigor").textContent = String(run.vigor);
    $("exp-shards").textContent = String(run.shards);
    $("exp-relics").textContent = String(run.relics);
    $("exp-supplies-wrap")?.classList.toggle("warn", run.supplies <= 3);
    $("exp-vigor-wrap")?.classList.toggle("warn", run.vigor <= 30);
    $("exp-supplies-label").textContent = `${run.supplies} / ${EXPEDITION_MAX_SUPPLIES}`;
    $("exp-vigor-label").textContent = `${run.vigor} / ${run.maxVigor}`;
    $("exp-supplies-bar").style.width = `${Math.max(0, Math.min(100, run.supplies / EXPEDITION_MAX_SUPPLIES * 100))}%`;
    $("exp-vigor-bar").style.width = `${Math.max(0, Math.min(100, run.vigor / run.maxVigor * 100))}%`;
    // 路线 20 节点
    const route = $("exp-route");
    route.innerHTML = run.nodes.map((n, i) => {
      const cls = i < run.nodeIndex ? "done" : i === run.nodeIndex && !run.finished ? "current" : i === run.nodeIndex && run.finished && run.result?.victory ? "done" : "";
      return `<div class="exp-node ${cls}${n.final ? " final" : ""}" data-exp-node="${n.number}" title="${n.number}. ${n.name} · ${n.typeName}" style="border-color:${i === run.nodeIndex && !run.finished ? n.color : ""}">${n.number}</div>`;
    }).join("");
    const node = run.node || run.nodes[EXPEDITION_NODES - 1];
    const meta = EXPEDITION_NODE_TYPES[node.type];
    const tag = $("exp-node-tag");
    tag.innerHTML = `${iconSvg(node.type === "elite" ? "heavy" : node.type === "cache" ? "bomb" : node.type === "frost" ? "frost" : node.type === "goal" ? "comet" : node.type === "shrine" ? "nova" : node.type === "skirmish" ? "clash" : "sprint")}<span style="color:${meta.color}">${meta.name}</span>`;
    $("exp-node-name").textContent = `${node.number}. ${node.name}`;
    $("exp-node-desc").textContent = node.desc;
    const survEl = $("exp-survivor");
    if (survEl) {
      const s = node.survivor;
      if (!s) { survEl.style.display = "none"; survEl.textContent = ""; }
      else if (node.survivorAlreadyRescued || run.rescuedIds?.has(s.id)) {
        survEl.style.display = "";
        survEl.textContent = `幸存者已安置在据点：${s.name}（${s.role}）· ${s.functionName}：${s.effectText}`;
      } else {
        survEl.style.display = "";
        survEl.textContent = `幸存者求救：${s.name}（${s.role}）被困此地——选择「搜刮」可救出并送回据点 · 功能「${s.functionName}」：${s.effectText}`;
      }
    }
    const actions = run.actionsAvailable();
    const actionsHost = $("exp-actions");
    actionsHost.innerHTML = EXPEDITION_ACTION_IDS.map(id => {
      const a = EXPEDITION_ACTIONS[id];
      const ok = actions[id]?.ok;
      const cost = run.actionCost ? run.actionCost(id) : a.cost;
      const b = run.bonuses || {};
      const restFull = id === "rest" && run.vigor >= run.maxVigor;
      const canAct = ok && run.active && !run.finished;
      const extra = id === "rest" ? (restFull ? "状态已满，无需消耗补给休息" : `预计恢复 ${Math.min(run.maxVigor - run.vigor, 24 + node.effects.restBonus + (b.restHeal || 0))} 状态`)
        : id === "scavenge" ? `预计找到 ${2 + node.effects.findBonus + (b.scavengeFind || 0)}~${4 + node.effects.findBonus + (b.scavengeFind || 0)} 补给 · 损失 ${Math.max(0, 8 + node.effects.scavDanger - (b.dangerReduction || 0))} 状态`
        : `预计折损 ${Math.max(0, node.effects.pressDanger - (b.dangerReduction || 0))} 状态`;
      return `<button type="button" class="exp-action-btn${restFull ? " soft-warn" : ""}" data-exp-action="${id}" ${canAct ? "" : "disabled"}>
        ${iconSvg(a.icon)}
        <span class="exp-action-body">
          <span class="exp-action-title"><span>${a.name}</span><span class="exp-action-cost">${cost} 补给</span><span class="exp-action-tag">${a.tag}</span></span>
          <span class="exp-action-desc">${a.desc}</span>
          <span class="exp-action-desc" style="color:${restFull ? "#94a3b8" : "#7dd3fc"}">${extra}</span>
        </span>
      </button>`;
    }).join("");
    const restartBtn = $("exp-restart");
    if (restartBtn) restartBtn.disabled = !run.finished && run.turn === 0;
    const hint = $("exp-hint");
    if (run.finished) hint.textContent = run.result?.victory ? "远征完成：补给结算与星尘奖励已发放。" : `远征中断：${run.result?.reason || "补给耗尽"}。可重新远征或返回标题。`;
    else if (run.supplies <= 1) hint.textContent = "补给见底：只有「赶路」还能负担，抵达补给残骸或搜刮才能续命！";
    else if (run.vigor <= 30) hint.textContent = "状态告急：优先「休息」恢复，否则遭遇战与赶路可能让远征中断。";
    else hint.textContent = "每站三选一：休息回状态、搜刮换补给与星尘、赶路省补给但有路段风险。";
    $("exp-record").innerHTML = this._recordHtml();
    // 日志
    const logs = run.log.slice(-8).reverse();
    $("exp-log").innerHTML = logs.map(l => `<div class="exp-log-line ${/成功|找到|恢复|平安/.test(l.text) ? "good" : /损失|耗尽|失败|折损/.test(l.text) ? "bad" : ""}">[${l.node}] ${l.text}</div>`).join("");
    // 结果
    const resEl = $("exp-result");
    if (run.finished && run.result) {
      const r = run.result;
      resEl.className = `exp-result ${r.victory ? "win" : "lose"}`;
      resEl.innerHTML = `<div class="exp-result-title">${r.victory ? "✦ 远征成功 · 抵达归航信标" : "✕ 远征失败 · " + r.reason}</div>` +
        `推进 <b>${r.nodesCleared} / ${r.nodesTotal}</b> 节点 · 剩余补给 <b>${r.supplies}</b> · 剩余状态 <b>${r.vigor}</b><br>` +
        `带回星尘 <b>${r.shards}</b>${r.bonus ? ` + 归航奖励 <b>${r.bonus}</b>` : ""} = <b style="color:#f5d06a">${r.shardTotal} ✦</b>${r.relics ? ` · 遗物 ${r.relics}` : ""}` +
        (r.doubleTicket ? `<br><span style="color:#f5c451">双倍挑战券生效：星尘奖励 ×2（原 ${r.baseShardTotal}）· 建材收益 ×2 · 热度 +${r.heatBonus || 3}</span>` : "") +
        (this._lastStory ? `<div class="exp-story-row" style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:5px;padding-top:5px;border-top:1px dashed rgba(245,196,81,.28)"><span style="color:#ffe6a8">远征日志已写成：《${this._lastStory.title}》· ${this._lastStory.lineCount} 行 · 已连成故事</span><button id="exp-open-story" type="button" class="exp-action-btn" style="flex-direction:row;align-items:center;padding:4px 9px;width:auto;min-height:0;font-size:10.5px">阅读远征故事</button></div>` : "");
    } else {
      resEl.className = "exp-result hidden";
      resEl.innerHTML = "";
    }
  }
  close() {
    this.overlay?.classList.add("hidden");
    document.getElementById("armory-overlay")?.classList.add("hidden");
    if (this.game?.returnToTitle) this.game.returnToTitle();
    else document.getElementById("title-overlay")?.classList.remove("hidden");
  }
}
