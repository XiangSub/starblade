// V0268 铁匠任务线：十二步剧情任务，分三章（剑·星光太刀 / 锤·熔锻战锤 / 锯·咆哮链锯）讲清三把传奇兵器的来历，实机自动追踪进度并发放星尘与熔铸材料。
import { iconSvg } from "./icons.js";
import { FOUNDRY_SAVE_KEY } from "./foundry.js";

export const BLACKSMITH_QUEST_SAVE_KEY = "starblade_blacksmith_quest_v1";
export const BLACKSMITH_TOTAL_STEPS = 12;

export const BLACKSMITH_CHAPTERS = Object.freeze([
  { id: "sword",    name: "第一章 · 剑之来历", weaponName: "星光太刀", color: "#38f2ff", icon: "parry" },
  { id: "hammer",   name: "第二章 · 锤之来历", weaponName: "熔锻战锤", color: "#ffd166", icon: "hammer" },
  { id: "chainsaw", name: "第三章 · 锯之来历", weaponName: "咆哮链锯", color: "#ff3b5c", icon: "chainsaw" },
]);

export const BLACKSMITH_QUEST_STEPS = Object.freeze([
  // 第一章：剑的来历（1–4）
  {
    step: 1, chapter: "sword", weaponHint: "katana", color: "#38f2ff", icon: "parry",
    title: "裂渊初火",
    speaker: "老铸师 · 铁砧赫菲",
    story: "「你以为星光太刀生来就是武士刀？错。旧历崩塌前，它是轨道天梯最核心的『相位切割缆』残段。我从裂渊底扒出这截发蓝光的合金时，它还在微微震鸣，像一根不肯断掉的脊梁。」",
    objectiveType: "katana_kills", target: 6, objectiveText: "使用星光太刀击败 6 名敌人",
    reward: { shards: 25, materials: { slag_iron: 3 } },
  },
  {
    step: 2, chapter: "sword", weaponHint: "katana", color: "#38f2ff", icon: "parry",
    title: "鞘中听潮",
    speaker: "老铸师 · 铁砧赫菲",
    story: "「天梯残缆太烫手，寻常铁鞘一插就融。我只好用零下两百度的液态星氮反复制冷，把鞘身淬成霜镜。收刀越静，压在鞘里的星光越烈——这就是居合拔刀斩的由来。去看破对手两次，听一听它的回音吧。」",
    objectiveType: "parries", target: 2, objectiveText: "在战斗中成功看破 2 次",
    reward: { shards: 30, materials: { quench_oil: 2 } },
  },
  {
    step: 3, chapter: "sword", weaponHint: "katana", color: "#38f2ff", icon: "nova",
    title: "断渊誓约",
    speaker: "老铸师 · 铁砧赫菲",
    story: "「旧城坠落那一夜，第一位浪人提着这柄尚未完工的太刀冲上电梯井，一刀斩断失控的坠落舱，把自己连同半座高塔封进了深渊。去清扫一处战区，把当年刻在路碑上的残拓带回来。」",
    objectiveType: "stage_clears", target: 1, objectiveText: "清空任意 1 个完整关卡",
    reward: { shards: 35, materials: { cinder_coal: 3 } },
  },
  {
    step: 4, chapter: "sword", weaponHint: "katana", color: "#38f2ff", icon: "lightning",
    title: "星刃归鞘",
    speaker: "老铸师 · 铁砧赫菲",
    story: "「残拓上只写着一句话：『星光太刀并非为杀戮而铸，它只为在漆黑的渊底切开第一道缝隙。』剑的来历你已经接住了——打出一轮行云流水的 20 连击，让这把启明之刃彻底认主！」",
    objectiveType: "combo_reach", target: 20, objectiveText: "单局达成 20 连击以上",
    reward: { shards: 45, materials: { molten_core: 2 } },
  },
  // 第二章：锤的来历（5–8）
  {
    step: 5, chapter: "hammer", weaponHint: "hammer", color: "#ffd166", icon: "hammer",
    title: "暴君的弃锤",
    speaker: "老铸师 · 铁砧赫菲",
    story: "「说完剑，该讲讲那柄沉得要命的熔锻战锤了。它本来是地心三号炉的手操校准锤——直到熔炉暴君夺权，亲自用它砸碎了旧工会的徽章，随手丢进了废渣池。去挥动它重砸六次，听听铁砧里的不甘。」",
    objectiveType: "hammer_slams", target: 6, objectiveText: "使用熔锻战锤打出 6 次重砸",
    reward: { shards: 40, materials: { slag_iron: 4 } },
  },
  {
    step: 6, chapter: "hammer", weaponHint: "hammer", color: "#ffd166", icon: "heavy",
    title: "三拍碎甲诀",
    speaker: "老铸师 · 铁砧赫菲",
    story: "「我们老铸师打铁从不蛮砸，全靠呼吸节拍：一拍探缝、二拍引热、三拍震骨！暴君手下的重甲卫队以为厚壳无敌，却忘了那身铠甲正是按我们的节奏铸出来的。按节拍连砸三下，直接震碎它的重甲！」",
    objectiveType: "hammer_forge", target: 1, objectiveText: "用熔锻战锤触发 1 次三拍锻打碎甲",
    reward: { shards: 50, materials: { molten_core: 2 } },
  },
  {
    step: 7, chapter: "hammer", weaponHint: "hammer", color: "#ffd166", icon: "parry",
    title: "夺械反击",
    speaker: "老铸师 · 铁砧赫菲",
    story: "「暴君卫队来拆工坊时嘲笑我们没枪没炮。大师兄迎着光束挥锤一磕，把敌人的重械震飞落地，顺手抄起来反掷回去——铁砧落械就是这么诞生的。去实战里重演这一手吧。」",
    objectiveType: "hammer_anvil", target: 1, objectiveText: "用熔锻战锤触发 1 次铁砧落械或投掷",
    reward: { shards: 55, materials: { titan_rivet: 1 } },
  },
  {
    step: 8, chapter: "hammer", weaponHint: "hammer", color: "#ffd166", icon: "comet",
    title: "巨匠之魂",
    speaker: "老铸师 · 铁砧赫菲",
    story: "「你擦弹时身后浮现的巨匠虚影，并不是幻觉——锤柄核心封着三代铸师临终前打进铁里的共鸣印。重器不求快，只要落下去，就能把铁王座砸出裂纹。提锤斩杀八敌，继承锤章之誓！」",
    objectiveType: "hammer_kills", target: 8, objectiveText: "使用熔锻战锤击败 8 名敌人",
    reward: { shards: 65, materials: { titan_rivet: 2 } },
  },
  // 第三章：锯的来历（9–12）
  {
    step: 9, chapter: "chainsaw", weaponHint: "chainsaw", color: "#ff3b5c", icon: "chainsaw",
    title: "矿坑切岩机",
    speaker: "老铸师 · 铁砧赫菲",
    story: "「至于最疯的那把咆哮链锯，出身最卑微——它诞生在裂渊最深处的赤铜矿坑，原本是切开活体熔岩晶壁的采掘机。矿难封井那天，矿工们卸掉保险阀、焊接钨钢护齿，硬生生把它改成了破壁凶器。」",
    objectiveType: "chainsaw_ticks", target: 15, objectiveText: "使用咆哮链锯持续切割命中 15 跳",
    reward: { shards: 55, materials: { cinder_coal: 4 } },
  },
  {
    step: 10, chapter: "chainsaw", weaponHint: "chainsaw", color: "#ff3b5c", icon: "bomb",
    title: "燃尽再点火",
    speaker: "老铸师 · 铁砧赫菲",
    story: "「被困井下七天，油箱早干了。矿工头子把排油管直接反接到机甲核心裂口——每撕开一台镇压机甲，它的燃料就能灌回油箱继续咆哮。这就是链锯『空转掉油、击杀补油』的疯狂油路。」",
    objectiveType: "chainsaw_refuel", target: 1, objectiveText: "用咆哮链锯完成 1 次击杀补油或接锯满油",
    reward: { shards: 65, materials: { quench_oil: 3 } },
  },
  {
    step: 11, chapter: "chainsaw", weaponHint: "chainsaw", color: "#ff3b5c", icon: "sprint",
    title: "贴壁火星路",
    speaker: "老铸师 · 铁砧赫菲",
    story: "「竖井升降梯缆绳崩断的瞬间，第一位锯手把满转的链锯斜切进钢壁，借锯齿反推力沿井壁一路狂飙冲出深坑，火星照亮了整条黑渊。去贴墙滑行一次，重燃那条逃生轨！」",
    objectiveType: "chainsaw_wallslide", target: 1, objectiveText: "用咆哮链锯触发 1 次锯墙滑行",
    reward: { shards: 75, materials: { dragon_ember: 1 } },
  },
  {
    step: 12, chapter: "chainsaw", weaponHint: "any", color: "#ffd166", icon: "nova",
    title: "三器合一 · 铸师终章",
    speaker: "老铸师 · 铁砧赫菲",
    story: "「剑为『启明』，切开渊底第一道光；锤为『镇渊』，砸碎暴君的铁王座；锯为『破壁』，沿绝壁撕出生路。三把兵器虽分属浪人、铸师与矿工，却共享同一团不灭炉火。去斩杀一名首领，让三器传奇在裂渊响彻！」",
    objectiveType: "boss_kills", target: 1, objectiveText: "击败任意 1 名首领，完成十二步铁匠任务线",
    reward: { shards: 150, materials: { titan_rivet: 3, dragon_ember: 3 }, title: "三器传人" },
  },
]);

export function createBlacksmithQuestData(raw) {
  const out = {
    currentStep: 0, // 0..11 active index, 12 means ALL 12 completed!
    progress: 0,
    completedSteps: [],
    earnedTitle: "",
    updatedAt: 0,
  };
  if (!raw || typeof raw !== "object") return out;
  const completed = Array.isArray(raw.completedSteps)
    ? [...new Set(raw.completedSteps.map(n => Math.floor(Number(n))).filter(n => n >= 1 && n <= BLACKSMITH_TOTAL_STEPS))].sort((a, b) => a - b)
    : [];
  out.completedSteps = completed;
  const idx = Math.floor(Number(raw.currentStep) || 0);
  out.currentStep = Math.max(completed.length, Math.min(BLACKSMITH_TOTAL_STEPS, idx));
  out.progress = Math.max(0, Math.floor(Number(raw.progress) || 0));
  out.earnedTitle = String(raw.earnedTitle || "").slice(0, 24);
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}

export function getActiveQuestStep(data) {
  if (!data || data.currentStep >= BLACKSMITH_TOTAL_STEPS) return null;
  return BLACKSMITH_QUEST_STEPS[data.currentStep] || null;
}

export function advanceQuestProgress(data, objectiveType, delta = 1, { setValue = false } = {}) {
  const step = getActiveQuestStep(data);
  if (!step || step.objectiveType !== objectiveType) return { changed: false };
  const prev = data.progress || 0;
  const next = setValue ? Math.max(prev, Math.floor(Number(delta) || 0)) : prev + Math.max(1, Math.floor(Number(delta) || 1));
  const clamped = Math.min(step.target, next);
  if (clamped === prev) return { changed: false, ready: clamped >= step.target };
  data.progress = clamped;
  data.updatedAt = Date.now();
  return { changed: true, step: step.step, progress: clamped, target: step.target, ready: clamped >= step.target };
}

export function claimCurrentQuestStep(data) {
  const step = getActiveQuestStep(data);
  if (!step) return { ok: false, reason: "all_done" };
  if ((data.progress || 0) < step.target) return { ok: false, reason: "incomplete", progress: data.progress || 0, target: step.target };
  if (!data.completedSteps.includes(step.step)) data.completedSteps.push(step.step);
  data.currentStep = Math.min(BLACKSMITH_TOTAL_STEPS, data.currentStep + 1);
  data.progress = 0;
  if (step.reward?.title) data.earnedTitle = step.reward.title;
  data.updatedAt = Date.now();
  return {
    ok: true,
    step: step.step,
    title: step.title,
    reward: step.reward,
    allCompleted: data.currentStep >= BLACKSMITH_TOTAL_STEPS,
    nextStep: getActiveQuestStep(data),
  };
}

export class BlacksmithQuestStore {
  constructor() {
    this.listeners = new Set();
    this.data = this._load();
  }
  _load() {
    try { return createBlacksmithQuestData(JSON.parse(localStorage.getItem(BLACKSMITH_QUEST_SAVE_KEY) || "null")); }
    catch { return createBlacksmithQuestData(null); }
  }
  save() {
    try { localStorage.setItem(BLACKSMITH_QUEST_SAVE_KEY, JSON.stringify(this.data)); } catch {}
    for (const fn of this.listeners) fn(this.data);
  }
  getActiveStep() { return getActiveQuestStep(this.data); }
  isReadyToClaim() {
    const s = this.getActiveStep();
    return !!s && (this.data.progress || 0) >= s.target;
  }
  record(objectiveType, delta = 1, opts = {}) {
    const res = advanceQuestProgress(this.data, objectiveType, delta, opts);
    if (res.changed) this.save();
    return res;
  }
  claim() {
    const res = claimCurrentQuestStep(this.data);
    if (res.ok) this.save();
    return res;
  }
}
export const blacksmithQuestStore = new BlacksmithQuestStore();

const BSQ_CSS = `
#bsq-overlay{position:fixed;inset:0;z-index:103;background:rgba(4,6,14,.88);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:12px;}
#bsq-overlay.hidden{display:none!important;}
.bsq-modal{width:min(1120px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:9px;padding:14px 18px;border-radius:18px;background:linear-gradient(160deg,rgba(22,14,12,.98),rgba(8,10,18,.98));border:1px solid rgba(255,159,67,.5);box-shadow:0 24px 90px rgba(0,0,0,.74);color:#f5ede3;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.bsq-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.bsq-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#ff9f43;}
.bsq-title{margin:2px 0 0;font-size:20px;font-weight:900;color:#fff7e6;}
.bsq-head-right{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap;}
.bsq-pill{display:flex;align-items:center;gap:5px;padding:5px 10px;border-radius:9px;background:rgba(255,159,67,.12);border:1px solid rgba(255,159,67,.38);font-size:11px;color:#ffe6c2;}
.bsq-pill b{font:900 14px/1 ui-monospace,Menlo,monospace;color:#fff8dc;}
.bsq-x{width:30px;height:30px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#f5ede3;font-size:18px;line-height:1;cursor:pointer;}
.bsq-body{display:grid;grid-template-columns:360px 1fr;gap:12px;min-height:0;flex:1;overflow:hidden;}
.bsq-left{display:flex;flex-direction:column;gap:6px;min-height:0;}
.bsq-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;}
.bsq-tab{padding:5px 4px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#b7c9e2;font-size:10px;font-weight:800;cursor:pointer;}
.bsq-tab.active{border-color:#ffd166;background:rgba(255,159,67,.22);color:#fff7e0;}
.bsq-list{display:flex;flex-direction:column;gap:4px;overflow-y:auto;padding-right:6px;}
.bsq-list::-webkit-scrollbar{width:7px;}
.bsq-list::-webkit-scrollbar-track{background:rgba(255,255,255,.05);border-radius:99px;}
.bsq-list::-webkit-scrollbar-thumb{background:rgba(255,159,67,.58);border-radius:99px;}
.bsq-row{display:flex;align-items:center;gap:8px;padding:6px 9px;border-radius:9px;background:rgba(16,20,32,.86);border:1px solid rgba(255,255,255,.09);text-align:left;cursor:pointer;color:#edf4fc;}
.bsq-row.selected{border-color:var(--sc,#ffd166);background:color-mix(in srgb,var(--sc,#ffd166) 15%,rgba(16,20,32,.94));}
.bsq-row.locked{opacity:1;background:rgba(15,21,34,.82);border-color:rgba(148,163,184,.18);color:#9db1cc;}
.bsq-ric{width:24px;height:24px;border-radius:6px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);color:var(--sc,#ffd166);flex:0 0 24px;}
.bsq-ric .ic{width:14px;height:14px;}
.bsq-rtitle{font-size:11.5px;font-weight:900;}
.bsq-rsub{font-size:9.5px;color:#9db1cc;}
.bsq-rtag{margin-left:auto;font-size:9.5px;font-weight:900;padding:2px 6px;border-radius:999px;background:rgba(255,255,255,.06);color:#93a8c4;white-space:nowrap;}
.bsq-rtag.done{background:rgba(34,197,94,.2);color:#86efac;}
.bsq-rtag.cur{background:rgba(255,209,102,.2);color:#ffd166;}
.bsq-right{display:flex;flex-direction:column;gap:10px;background:rgba(12,15,24,.82);border:1px solid rgba(255,159,67,.24);border-radius:14px;padding:14px 16px;overflow-y:auto;}
.bsq-ch-banner{display:flex;align-items:center;gap:11px;padding:10px 13px;border-radius:11px;background:color-mix(in srgb,var(--sc,#ffd166) 11%,rgba(10,14,24,.9));border:1px solid color-mix(in srgb,var(--sc,#ffd166) 44%,transparent);}
.bsq-ch-ic{width:42px;height:42px;border-radius:11px;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.35);color:var(--sc,#ffd166);flex:0 0 42px;}
.bsq-ch-ic .ic{width:24px;height:24px;}
.bsq-ch-kicker{font-size:10px;font-weight:900;color:var(--sc,#ffd166);letter-spacing:.6px;}
.bsq-ch-name{font-size:18px;font-weight:900;color:#fff7e8;margin-top:2px;}
.bsq-story{padding:12px 14px;border-radius:11px;background:rgba(255,255,255,.035);border-left:3px solid var(--sc,#ffd166);display:flex;flex-direction:column;gap:6px;}
.bsq-speaker{font-size:11px;font-weight:900;color:#ffd166;}
.bsq-story-txt{font-size:13px;line-height:1.68;color:#f3ece2;}
.bsq-obj{padding:11px 13px;border-radius:11px;background:rgba(16,22,36,.88);border:1px solid rgba(255,255,255,.1);display:flex;flex-direction:column;gap:7px;}
.bsq-obj-top{display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:900;color:#fff;}
.bsq-bar{height:9px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden;}
.bsq-bar-fill{height:100%;background:linear-gradient(90deg,#ff5a36,#ffd166);transition:width .2s;}
.bsq-rew{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px;color:#d6e3f3;}
.bsq-chip{padding:3px 8px;border-radius:7px;background:rgba(255,209,102,.12);border:1px solid rgba(255,209,102,.36);color:#ffeab8;font-weight:800;}
.bsq-act-row{display:flex;align-items:center;gap:9px;margin-top:4px;}
.bsq-claim{padding:9px 18px;border-radius:10px;border:1px solid rgba(255,209,102,.68);background:linear-gradient(135deg,#ff5a36,#ffd166);color:#140c08;font-size:12.5px;font-weight:900;cursor:pointer;}
.bsq-claim:disabled{opacity:1;cursor:not-allowed;background:#172033;color:#94a3b8;border-color:rgba(148,163,184,.28);}
.bsq-foot{display:flex;align-items:center;gap:10px;padding-top:2px;}
.bsq-status{font-size:11px;color:#ffd8a8;margin-right:auto;}
.bsq-btn{padding:7px 14px;border-radius:9px;border:1px solid rgba(255,159,67,.38);background:rgba(255,159,67,.12);color:#fff4dc;font-size:11.5px;font-weight:900;cursor:pointer;}
`;

export class BlacksmithQuestMode {
  constructor(game) {
    this.game = game;
    this.store = blacksmithQuestStore;
    this.overlay = null;
    this._from = "foundry";
    this._chapterFilter = "all";
    this._viewStepNum = Math.min(BLACKSMITH_TOTAL_STEPS, this.store.data.currentStep + 1);
    this._lastMsg = "";
    this._injectStyles();
    this._mountDom();
    this._bind();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_BLACKSMITH_QUEST__ = this;
  }
  _injectStyles() {
    if (document.getElementById("bsq-style")) return;
    const st = document.createElement("style");
    st.id = "bsq-style";
    st.textContent = BSQ_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (document.getElementById("bsq-overlay")) { this.overlay = document.getElementById("bsq-overlay"); return; }
    const el = document.createElement("div");
    el.id = "bsq-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="bsq-modal">
        <header class="bsq-head">
          <div>
            <div class="bsq-kicker">十二步兵器起源剧情线</div>
            <h2 class="bsq-title">铁匠任务线 · 剑、锤、锯之章</h2>
          </div>
          <div class="bsq-head-right">
            <span class="bsq-pill">剧情进度 <b id="bsq-prog">0 / 12</b></span>
            <span class="bsq-pill" id="bsq-title-pill">称号 <b id="bsq-earned-title">尚未授衔</b></span>
            <button id="bsq-close" class="bsq-x" type="button" title="返回">×</button>
          </div>
        </header>
        <div class="bsq-body">
          <div class="bsq-left">
            <div class="bsq-tabs">
              <button type="button" class="bsq-tab active" data-bsq-tab="all">全部 12 步</button>
              <button type="button" class="bsq-tab" data-bsq-tab="sword">剑 · 1-4</button>
              <button type="button" class="bsq-tab" data-bsq-tab="hammer">锤 · 5-8</button>
              <button type="button" class="bsq-tab" data-bsq-tab="chainsaw">锯 · 9-12</button>
            </div>
            <div id="bsq-list" class="bsq-list"></div>
          </div>
          <section id="bsq-right" class="bsq-right"></section>
        </div>
        <footer class="bsq-foot">
          <span id="bsq-status" class="bsq-status">完成当前步骤目标后即可在炉边交付任务、解锁下一段剑/锤/锯起源剧情！</span>
          <button id="bsq-back-btn" class="bsq-btn" type="button">返回铸造工坊</button>
        </footer>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      const tab = e.target?.closest?.("[data-bsq-tab]");
      if (tab) { this._chapterFilter = tab.dataset.bsqTab || "all"; this.render(); return; }
      const row = e.target?.closest?.("[data-bsq-step]");
      if (row) {
        const n = Number(row.dataset.bsqStep);
        if (n <= Math.min(BLACKSMITH_TOTAL_STEPS, this.store.data.currentStep + 1)) {
          this._viewStepNum = n;
          this.render();
        }
        return;
      }
      if (e.target?.closest?.("#bsq-claim-btn")) { this.claim(); return; }
      if (e.target?.closest?.("#bsq-close") || e.target?.closest?.("#bsq-back-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
    }, true);
  }
  _hookGame() {
    const g = this.game;
    if (!g || g.__BLACKSMITH_QUEST_HOOKED__ || !g.events?.on) return;
    g.__BLACKSMITH_QUEST_HOOKED__ = true;

    const bump = (type, delta = 1, opts = {}) => {
      const res = this.store.record(type, delta, opts);
      if (res.changed && res.ready) {
        const s = this.store.getActiveStep();
        if (!(g.world?.active && !g.world.save?.ch1Done)) {
          g.ui?.showToast?.(`铁匠任务第 ${s.step} 步达成!`, `「${s.title}」可回铸造工坊交付`, s.color, "quiet");
        }
      }
    };

    g.events.on("kill", ({ enemy }) => {
      if (!enemy) return;
      const wid = g.weapon?.id;
      if (wid === "katana") bump("katana_kills", 1);
      if (wid === "hammer") bump("hammer_kills", 1);
      if (enemy.isBoss) bump("boss_kills", 1);
    });
    g.events.on("parry", () => bump("parries", 1));
    g.events.on("clear", () => bump("stage_clears", 1));
    g.events.on("step", () => {
      if ((g.combo || 0) >= 20) bump("combo_reach", g.combo, { setValue: true });
    });
    g.events.on("hammer:slam", () => bump("hammer_slams", 1));
    g.events.on("hammer:forge", d => { if (d?.forge?.armorShattered) bump("hammer_forge", 1); });
    g.events.on("hammer:anvilDrop", () => bump("hammer_anvil", 1));
    g.events.on("hammer:anvilThrow", () => bump("hammer_anvil", 1));
    g.events.on("chainsaw:tick", () => bump("chainsaw_ticks", 1));
    g.events.on("chainsaw:fuel_refill", () => bump("chainsaw_refuel", 1));
    g.events.on("chainsaw:graze_catch", () => bump("chainsaw_refuel", 1));
    g.events.on("chainsaw:wall_slide", () => bump("chainsaw_wallslide", 1));
  }

  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open(from = "foundry") {
    this._from = from;
    this._viewStepNum = Math.min(BLACKSMITH_TOTAL_STEPS, this.store.data.currentStep + 1);
    document.getElementById("foundry-overlay")?.classList.add("hidden");
    document.getElementById("stronghold-overlay")?.classList.add("hidden");
    document.getElementById("title-overlay")?.classList.add("hidden");
    this.overlay?.classList.remove("hidden");
    this.render();
    return this.store.data;
  }
  close() {
    this.overlay?.classList.add("hidden");
    if (this._from === "foundry" && window.__STARBLADE_FOUNDRY__) window.__STARBLADE_FOUNDRY__.open();
    else document.getElementById("title-overlay")?.classList.remove("hidden");
  }

  claim() {
    let res = { ok: false, progress: this.store.data.progress, target: this.store.getActiveStep()?.target };
    const foundry = window.__STARBLADE_FOUNDRY__?.store, ready = this.store.isReadyToClaim(), stores = [[this.store, BLACKSMITH_QUEST_SAVE_KEY], ...(foundry ? [[foundry, FOUNDRY_SAVE_KEY]] : [])];
    const saved = !ready || this.game.meta.settleWith(stores, this.store.getActiveStep().reward?.shards || 0, () => { // 任务、星尘、材料要么都存进去，要么都不动
      res = this.store.claim();
      if (res.ok && res.reward?.materials) foundry?.addMaterials(res.reward.materials);
    });
    if (!saved) {
      this._lastMsg = "没有领到：存档没有写进去，任务还在，可以再领。浏览器可能没有空间了，先从工坊导出一份进度。";
      this.game.audio?.playWarning?.();
      this.render();
      return { ok: false, reason: "unsaved" };
    }
    this.game.ui?.syncMeta?.(this.game.meta);
    if (!res.ok) {
      this._lastMsg = `当前步骤进度不足（${res.progress || 0}/${res.target || 0}）。`;
      this.game.audio?.playWarning?.();
      this.render();
      return res;
    }
    const rw = res.reward || {};
    this.game.audio?.playSynergy?.();
    this._viewStepNum = res.allCompleted ? BLACKSMITH_TOTAL_STEPS : Math.min(BLACKSMITH_TOTAL_STEPS, this.store.data.currentStep + 1);
    this._lastMsg = res.allCompleted
      ? `十二步铁匠任务线全部完结！获颁永久称号「${rw.title || "三器传人"}」！`
      : `已交付第 ${res.step} 步「${res.title}」，解锁第 ${res.nextStep.step} 步「${res.nextStep.title}」！`;
    try { window.dispatchEvent(new CustomEvent("starblade:blacksmith-quest-claim", { detail: res })); } catch {}
    this.render();
    return res;
  }

  render() {
    if (!this.overlay) return;
    const d = this.store.data;
    const $ = id => this.overlay.querySelector("#" + id);
    $("bsq-prog").textContent = `${d.completedSteps.length} / ${BLACKSMITH_TOTAL_STEPS}`;
    $("bsq-earned-title").textContent = d.earnedTitle || "尚未授衔";

    this.overlay.querySelectorAll("[data-bsq-tab]").forEach(b => b.classList.toggle("active", b.dataset.bsqTab === this._chapterFilter));

    const visible = this._chapterFilter === "all"
      ? BLACKSMITH_QUEST_STEPS
      : BLACKSMITH_QUEST_STEPS.filter(s => s.chapter === this._chapterFilter);
    const activeNum = d.currentStep + 1;

    $("bsq-list").innerHTML = visible.map(s => {
      const done = d.completedSteps.includes(s.step);
      const isCur = s.step === activeNum && d.currentStep < BLACKSMITH_TOTAL_STEPS;
      const locked = s.step > activeNum;
      const sel = s.step === this._viewStepNum;
      return `<button type="button" class="bsq-row${sel ? " selected" : ""}${locked ? " locked" : ""}" data-bsq-step="${s.step}" style="--sc:${s.color}">
        <span class="bsq-ric">${iconSvg(s.icon)}</span>
        <div>
          <div class="bsq-rtitle">第 ${String(s.step).padStart(2, "0")} 步 · ${s.title}</div>
          <div class="bsq-rsub">${locked ? "推进前置剧情解锁" : s.objectiveText}</div>
        </div>
        <span class="bsq-rtag${done ? " done" : isCur ? " cur" : ""}">${done ? "已完成" : isCur ? "当前" : "未解锁"}</span>
      </button>`;
    }).join("");

    const s = BLACKSMITH_QUEST_STEPS[Math.max(0, Math.min(BLACKSMITH_TOTAL_STEPS - 1, this._viewStepNum - 1))];
    const ch = BLACKSMITH_CHAPTERS.find(c => c.id === s.chapter) || BLACKSMITH_CHAPTERS[0];
    const done = d.completedSteps.includes(s.step);
    const isCur = s.step === activeNum && d.currentStep < BLACKSMITH_TOTAL_STEPS;
    const prog = done ? s.target : isCur ? Math.min(s.target, d.progress || 0) : 0;
    const pct = Math.min(100, (prog / Math.max(1, s.target)) * 100);
    const canClaim = isCur && prog >= s.target;
    const matNames = { slag_iron: "矿渣铁", cinder_coal: "余烬焦炭", quench_oil: "淬火机油", molten_core: "熔核晶", titan_rivet: "巨匠铆钉", dragon_ember: "龙炉余火" };
    const rewChips = [
      `<span class="bsq-chip">+${s.reward.shards} ✦ 星尘</span>`,
      ...Object.entries(s.reward.materials || {}).map(([k, v]) => `<span class="bsq-chip">${matNames[k] || k} ×${v}</span>`),
      ...(s.reward.title ? [`<span class="bsq-chip" style="border-color:#ffd166;color:#ffd166">永久称号：${s.reward.title}</span>`] : []),
    ].join("");

    $("bsq-right").innerHTML = `
      <div class="bsq-ch-banner" style="--sc:${s.color}">
        <div class="bsq-ch-ic">${iconSvg(s.icon)}</div>
        <div>
          <div class="bsq-ch-kicker">${ch.name} · ${ch.weaponName} · 第 ${s.step} / ${BLACKSMITH_TOTAL_STEPS} 步</div>
          <div class="bsq-ch-name">${s.title}</div>
        </div>
      </div>
      <div class="bsq-story" style="--sc:${s.color}">
        <div class="bsq-speaker">${s.speaker}</div>
        <div class="bsq-story-txt">${s.story}</div>
      </div>
      <div class="bsq-obj">
        <div class="bsq-obj-top"><span>任务目标：${s.objectiveText}</span><span>${prog} / ${s.target}</span></div>
        <div class="bsq-bar"><div class="bsq-bar-fill" style="width:${pct.toFixed(1)}%"></div></div>
        <div class="bsq-rew"><span>本章奖励：</span>${rewChips}</div>
      </div>
      <div class="bsq-act-row">
        <button id="bsq-claim-btn" class="bsq-claim" type="button" ${canClaim ? "" : "disabled"}>
          ${done ? "本章已完结（可随时重温）" : canClaim ? (s.step === BLACKSMITH_TOTAL_STEPS ? "交付终章 · 继承三器传人!" : "交付任务 · 聆听下一章") : `进行中 (${prog} / ${s.target})`}
        </button>
      </div>`;

    $("bsq-status").textContent = this._lastMsg || (d.currentStep >= BLACKSMITH_TOTAL_STEPS
      ? "十二步铁匠任务线已全部完结，剑、锤、锯的来历已尽数铭刻于此。"
      : `当前正在进行第 ${activeNum} 步「${BLACKSMITH_QUEST_STEPS[d.currentStep].title}」，战斗中自动累计进度。`);
  }
}
