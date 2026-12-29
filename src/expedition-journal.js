// V0169 远征日志：每个节点自动写一行，结束后连成一篇故事。
import { iconSvg } from "./icons.js";

export const JOURNAL_SAVE_KEY = "starblade_expedition_journal_v1";
export const JOURNAL_MAX_ENTRIES = 30;

export function journalHash(seed, nodeNum, action) {
  let h = (Number(seed) >>> 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (Number(nodeNum) || 0), 0x85ebca6b);
  const s = String(action || "");
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15;
  return (h >>> 0);
}
function pick(arr, h) { return arr[h % arr.length]; }

const REST_OPEN = {
  calm: ["在{n}背风处支起小帐，把冻僵的手指贴近炉火。", "借着{n}的安静雪坡坐下，慢慢把呼吸调匀。"],
  skirmish: ["在{n}的断墙后轮流守夜，听着远处霜械的余响。", "清理完{n}的残骸，靠着断梁抓紧时间歇脚。"],
  elite: ["在{n}外围找到一处死角，包扎伤口、重新缠紧握柄。", "倚着{n}冰冷的石柱喘息，把心跳一点点压回胸腔。"],
  cache: ["在{n}腾空半只箱子，生火烤干浸雪的绑腿。", "借着{n}残存的灯油，在铁皮挡风板后短暂休整。"],
  shrine: ["在{n}的旧祭台旁静坐片刻，让冷雾慢慢散开。", "把{n}的微光挡在斗篷外，围着小火堆缓一口气。"],
  frost: ["顶着{n}的风雪勉强点起营火，火舌在冰粒里摇晃。", "在{n}的冰棱下缩成一团，等最猛的一阵霜风过去。"],
  goal: ["在{n}前最后一次休整，把呼吸放慢。", "在{n}外抖掉肩上的雪，确认每个人都还能迈步。"],
};
const SCAV_OPEN = {
  calm: ["在{n}的雪层下翻找能带走的东西。", "沿着{n}的旧路痕细细搜索每一处雪窝。"],
  skirmish: ["在{n}的战后残骸里翻检散落的补给箱。", "撬开{n}边被雪埋住的军用箱，指尖冻得发麻。"],
  elite: ["冒险摸进{n}的指挥残骸，搜刮还没被冻坏的物资。", "在{n}的甲胄碎片间翻找可用的零件与口粮。"],
  cache: ["在{n}一层层翻找货架，把能带的都塞进行囊。", "撬开{n}最深处的货柜，冰屑簌簌落在手背上。"],
  shrine: ["在{n}的旧时代遗迹里轻手轻脚地翻找。", "借着{n}残存的微光检查每一个石匣与暗格。"],
  frost: ["顶着风雪在{n}边缘搜刮被吹露的物资。", "在{n}的冰缝里摸索，每一次伸手都像握住刀锋。"],
  goal: ["在{n}旁最后清点一遍遗落的行囊。", "在{n}外捡起前人留下的补给与记号。"],
};
const PRESS_OK = {
  calm: ["穿过{n}时一路顺风，队伍踩着雪线继续向前。", "越过{n}的平缓雪坡，脚步没有停顿。"],
  skirmish: ["趁敌人换防穿过{n}，霜雾掩住了行踪。", "贴着{n}的断桥阴影快步通过，没惊动游荡的霜械。"],
  elite: ["绕开{n}的正面警戒，从侧翼雪沟悄悄通过。", "在{n}的哨光间隙里屏息穿行，有惊无险。"],
  cache: ["不舍地离开{n}，踩着硬雪继续向霜原深处进发。", "在{n}门口留下一枚记号，转身继续赶路。"],
  shrine: ["穿过{n}的寂静回廊，没有惊动沉睡的旧时代造物。", "向{n}深深看了一眼，收好行囊继续前行。"],
  frost: ["硬着头皮冲过{n}的风口，冰粒抽打着脸颊。", "贴着{n}的冰壁挪过最滑的一段，好在没被吹偏。"],
  goal: ["归航信标的灯光就在{n}尽头，脚步不由自主地加快。", "穿过{n}最后一道雪脊，那束光已经近在眼前。"],
};
const PRESS_HURT = {
  calm: ["在{n}的暗冰上滑了一跤，爬起来时浑身发酸。"],
  skirmish: ["在{n}遭到伏击，硬拼着杀出缺口，身上添了几道冻伤。"],
  elite: ["在{n}撞上精英巡逻，边打边退才冲过封锁线。"],
  cache: ["在{n}触发了旧时代的警戒机关，狼狈躲闪后继续赶路。"],
  shrine: ["在{n}的走廊里被残存守卫追着跑了好一阵。"],
  frost: ["在{n}被霜暴正面掀翻，咬着牙才重新站稳。"],
  goal: ["在最后一段雪脊上被暗冰划伤，但归航信标就在前方。"],
};

export function writeNodeStoryLine(input) {
  const {
    seed = 1, node, action, before = {}, supplies = 0, vigor = 0, shards = 0,
    suppliesGain = 0, shardsGain = 0, relicsGain = 0, rescued = null, survivorName = "",
    finished = false, result = null,
  } = input || {};
  const n = node?.number || 1;
  const name = node?.name || `第${n}站`;
  const type = node?.type || "calm";
  const h = journalHash(seed, n, action);
  let body = "";
  if (action === "rest") {
    const open = pick(REST_OPEN[type] || REST_OPEN.calm, h).replace("{n}", name);
    const heal = Math.max(0, vigor - (before.vigor ?? vigor));
    body = `${open}${heal > 0 ? `休息后状态恢复到 ${vigor}。` : "只是勉强喘了口气。"}补给还剩 ${supplies}。`;
  } else if (action === "scavenge") {
    const open = pick(SCAV_OPEN[type] || SCAV_OPEN.calm, h).replace("{n}", name);
    const parts = [];
    if (suppliesGain > 0) parts.push(`${suppliesGain} 份补给`);
    if (shardsGain > 0) parts.push(`${shardsGain} 枚星尘`);
    if (relicsGain > 0) parts.push(`${relicsGain} 件旧时代遗物`);
    const found = parts.length ? `找到${parts.join("、")}` : "只翻出几片碎冰";
    body = `${open}${found}，状态落到 ${vigor}，补给还剩 ${supplies}。`;
    if (rescued) body += `残骸下传来敲击声——救出了${survivorName || "一名幸存者"}，已送往据点。`;
  } else {
    const lost = Math.max(0, (before.vigor ?? vigor) - vigor);
    const open = pick(lost > 0 ? (PRESS_HURT[type] || PRESS_HURT.calm) : (PRESS_OK[type] || PRESS_OK.calm), h).replace("{n}", name);
    const sep = /[。！？]$/.test(open) ? "" : "，";
    body = `${open}${sep}${lost > 0 ? `折损 ${lost} 状态，剩余 ${vigor}。` : `状态保持在 ${vigor}。`}补给还剩 ${supplies}。`;
  }
  if (rescued && action !== "scavenge") body += `救出了${survivorName || "一名幸存者"}。`;
  let line = `第${n}站 · ${name}：${body}`;
  if (finished && result && !result.victory) {
    line += `脚步在这里停住——${result.reason || "远征中止"}，星尘停在 ${shards}。`;
  } else if (finished && result && result.victory) {
    line += `归航信标的灯光亮起，${shards} 枚星尘与一路风雪都被甩在身后。`;
  }
  return line;
}

const STORY_TITLES_WIN = [
  "霜原二十站：归航信标下的故事",
  "雪线尽头的光：一次完整的远征",
  "二十行风雪：从霜原入口到归航信标",
  "冰海归航记：每一站都算数",
];
const STORY_TITLES_LOSE = [
  "未竟的雪线：留在第{n}站的回声",
  "风雪止步处：第{n}站的未寄之信",
  "折返的脚印：第{n}站手记",
  "半途的星尘：第{n}站的故事",
];
export function composeExpeditionStory({ seed = 1, result, lines = [], survivorCount = 0 } = {}) {
  const victory = !!result?.victory;
  const nodesCleared = Math.max(0, Math.floor(Number(result?.nodesCleared) || 0));
  const h = journalHash(seed, nodesCleared + 1, victory ? "victory" : "defeat");
  const title = victory
    ? STORY_TITLES_WIN[h % STORY_TITLES_WIN.length]
    : (STORY_TITLES_LOSE[h % STORY_TITLES_LOSE.length] || STORY_TITLES_LOSE[0]).replace("{n}", String(nodesCleared || 1));
  const cleanLines = (Array.isArray(lines) ? lines : []).map(l => String(l)).filter(Boolean);
  const opening = victory
    ? `这是一次从霜原入口走到归航信标的远征。${cleanLines.length} 个节点，每个节点留下一行字；${survivorCount > 0 ? `途中救下的 ${survivorCount} 名幸存者，让这段路多了一点温度。` : "没有奇迹，只有一步一步走完的雪线。"}`
    : `这是一次未走完的远征。队伍在第 ${nodesCleared} 站停下（${result?.reason || "远征中止"}），${cleanLines.length} 行记录被完整带了回来。`;
  const ending = victory
    ? `合上日志时，归航信标的灯还亮着。${result?.shardTotal ?? 0} 枚星尘是这一路的注脚，而真正被记住的，是那 ${cleanLines.length} 行风雪里的脚步。`
    : `日志写到这里便断了。${result?.shardTotal ? `带回来的 ${result.shardTotal} 枚星尘不算多，` : ""}但第 ${nodesCleared || 1} 站之后的路，下一次会有人接着写下去。`;
  const text = `${title}\n\n${opening}\n\n${cleanLines.join("\n")}\n\n${ending}`;
  return {
    title, opening, ending, lines: cleanLines, text,
    victory, seed: Number(seed) >>> 0, reason: result?.reason || "",
    nodesCleared, nodesTotal: result?.nodesTotal || 20,
    shardTotal: Math.max(0, Math.floor(Number(result?.shardTotal) || 0)),
    supplies: Number(result?.supplies) || 0, vigor: Number(result?.vigor) || 0,
    relics: Number(result?.relics) || 0, lineCount: cleanLines.length,
  };
}

export function createJournalData(raw) {
  const out = { entries: [], totalStories: 0, latestId: "", updatedAt: 0 };
  if (!raw || typeof raw !== "object") return out;
  if (Array.isArray(raw.entries)) {
    for (const e of raw.entries.slice(0, JOURNAL_MAX_ENTRIES)) {
      if (!e || typeof e !== "object") continue;
      const lines = Array.isArray(e.lines) ? e.lines.map(l => String(l)).filter(Boolean) : [];
      const title = String(e.title || "远征故事");
      const victory = !!e.victory;
      const reason = String(e.reason || "");
      const entry = {
        id: String(e.id || `story-${out.entries.length + 1}`),
        seed: Number(e.seed) >>> 0, victory, reason,
        nodesCleared: Math.max(0, Math.floor(Number(e.nodesCleared) || 0)),
        nodesTotal: Math.max(1, Math.floor(Number(e.nodesTotal) || 20)),
        shardTotal: Math.max(0, Math.floor(Number(e.shardTotal) || 0)),
        supplies: Math.max(0, Math.floor(Number(e.supplies) || 0)),
        vigor: Math.max(0, Math.floor(Number(e.vigor) || 0)),
        relics: Math.max(0, Math.floor(Number(e.relics) || 0)),
        lineCount: lines.length, lines,
        title, opening: String(e.opening || ""), ending: String(e.ending || ""),
        text: String(e.text || `${title}\n\n${lines.join("\n")}`),
        createdAt: Number(e.createdAt) || 0,
      };
      out.entries.push(entry);
    }
  }
  out.totalStories = Math.max(out.entries.length, Math.floor(Number(raw.totalStories) || 0));
  out.latestId = out.entries[0]?.id || "";
  if (raw.latestId && out.entries.some(e => e.id === raw.latestId) && !out.latestId) out.latestId = raw.latestId;
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}
export function recordJournalStory(data, story, createdAt = Date.now()) {
  if (!data || typeof data !== "object" || !story) return { ok: false };
  data.entries ||= [];
  const entry = {
    id: `story-${(Number(data.totalStories) || 0) + 1}-${Number(story.seed) || 0}`,
    seed: Number(story.seed) >>> 0, victory: !!story.victory, reason: String(story.reason || ""),
    nodesCleared: Math.max(0, Math.floor(Number(story.nodesCleared) || 0)),
    nodesTotal: Math.max(1, Math.floor(Number(story.nodesTotal) || 20)),
    shardTotal: Math.max(0, Math.floor(Number(story.shardTotal) || 0)),
    supplies: Math.max(0, Math.floor(Number(story.supplies) || 0)),
    vigor: Math.max(0, Math.floor(Number(story.vigor) || 0)),
    relics: Math.max(0, Math.floor(Number(story.relics) || 0)),
    lines: (story.lines || []).map(l => String(l)),
    title: String(story.title || "远征故事"), opening: String(story.opening || ""),
    ending: String(story.ending || ""), text: String(story.text || ""),
    lineCount: Array.isArray(story.lines) ? story.lines.length : 0,
    createdAt: Number(createdAt) || Date.now(),
  };
  data.entries.unshift(entry);
  if (data.entries.length > JOURNAL_MAX_ENTRIES) data.entries.length = JOURNAL_MAX_ENTRIES;
  data.totalStories = (Number(data.totalStories) || 0) + 1;
  data.latestId = entry.id;
  data.updatedAt = entry.createdAt;
  return { ok: true, entry };
}

export class JournalStore {
  constructor() {
    this.listeners = new Set();
    this.data = this._load();
  }
  _load() {
    try { return createJournalData(JSON.parse(localStorage.getItem(JOURNAL_SAVE_KEY) || "null")); }
    catch { return createJournalData(null); }
  }
  save() {
    try { localStorage.setItem(JOURNAL_SAVE_KEY, JSON.stringify(this.data)); } catch {}
    for (const fn of this.listeners) fn(this.data);
  }
  record(story) {
    const res = recordJournalStory(this.data, story);
    if (res.ok) this.save();
    return res;
  }
  latest() { return this.data.entries[0] || null; }
  count() { return this.data.entries.length; }
}
export const journalStore = new JournalStore();

const JOURNAL_CSS = `
#journal-overlay{position:fixed;inset:0;z-index:103;background:rgba(2,6,14,.86);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:14px;}
#journal-overlay.hidden{display:none!important;}
.jr-modal{width:min(1020px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:8px;padding:14px 17px;border-radius:18px;background:linear-gradient(160deg,rgba(12,19,34,.99),rgba(4,9,18,.99));border:1px solid rgba(245,196,81,.38);box-shadow:0 24px 90px rgba(0,0,0,.65),inset 0 0 0 1px rgba(255,255,255,.03);color:#e8f2ff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.jr-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.jr-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#f5c451;}
.jr-title{margin:2px 0 0;font-size:20px;font-weight:900;}
.jr-head-right{display:flex;align-items:center;gap:7px;margin-left:auto;flex-wrap:wrap;}
.jr-stat{display:flex;align-items:center;gap:5px;padding:6px 10px;border-radius:10px;background:rgba(245,196,81,.1);border:1px solid rgba(245,196,81,.3);font-size:10.5px;color:#ffe6a8;}
.jr-stat b{font:900 14px/1 ui-monospace,Menlo,monospace;color:#fff3c4;}
.jr-x{width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#cfe3ff;font-size:18px;line-height:1;cursor:pointer;}
.jr-main{display:grid;grid-template-columns:270px 1fr;gap:9px;min-height:0;}
.jr-list{display:flex;flex-direction:column;gap:5px;overflow:auto;max-height:430px;padding-right:6px;}
.jr-list::-webkit-scrollbar,.jr-reader::-webkit-scrollbar{width:7px;}
.jr-list::-webkit-scrollbar-track,.jr-reader::-webkit-scrollbar-track{background:rgba(255,255,255,.05);border-radius:99px;}
.jr-list::-webkit-scrollbar-thumb,.jr-reader::-webkit-scrollbar-thumb{background:rgba(245,196,81,.48);border-radius:99px;}
.jr-entry{text-align:left;padding:7px 9px;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:rgba(7,14,26,.78);color:#cfe3ff;cursor:pointer;font-family:inherit;display:flex;flex-direction:column;gap:2px;}
.jr-entry:hover{border-color:rgba(245,196,81,.4);}
.jr-entry.selected{border-color:rgba(245,196,81,.65);background:rgba(245,196,81,.09);}
.jr-entry b{font-size:10.5px;line-height:1.25;font-weight:900;color:#f5e6bd;}
.jr-entry small{font-size:9px;line-height:1.3;color:#8aa0c0;}
.jr-entry .win{color:#7dffb4;} .jr-entry .lose{color:#ff9fb0;}
.jr-reader{padding:10px 13px;border-radius:12px;border:1px solid rgba(245,196,81,.22);background:linear-gradient(165deg,rgba(16,22,32,.85),rgba(5,9,17,.92));overflow:auto;max-height:430px;min-height:240px;}
.jr-reader.empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;color:#b8cae2;font-size:12.5px;line-height:1.65;border-style:solid;border-color:rgba(245,196,81,.26);}
.jr-go-exp{padding:8px 16px;border-radius:9px;border:1px solid rgba(56,242,255,.5);background:linear-gradient(135deg,rgba(56,242,255,.22),rgba(245,196,81,.16));color:#eafcff;font-size:12px;font-weight:900;cursor:pointer;}
.jr-go-exp:hover{filter:brightness(1.1);}
.jr-story-title{font-size:17px;font-weight:900;color:#fff3dc;line-height:1.35;margin-bottom:3px;}
.jr-story-meta{font:900 9.5px/1.4 ui-monospace,Menlo,monospace;color:#c9a85e;margin-bottom:6px;}
.jr-story-opening{font-size:11px;line-height:1.65;color:#cfe0f5;margin-bottom:6px;}
.jr-story-line{display:flex;gap:6px;font-size:10.5px;line-height:1.6;color:#c1d5ed;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.05);}
.jr-story-line b{flex:0 0 22px;color:#f5c451;font:900 9px/1.6 ui-monospace,Menlo,monospace;text-align:right;}
.jr-story-ending{margin-top:7px;padding-top:6px;border-top:1px dashed rgba(245,196,81,.25);font-size:11px;line-height:1.65;color:#ffe6a8;}
.jr-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px;color:#9db1cc;}
.jr-foot small{margin-right:auto;font-size:11px;}
.jr-close-btn{padding:7px 14px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#e2ecf8;font-size:11.5px;font-weight:800;cursor:pointer;}
@media (max-width:900px){.jr-main{grid-template-columns:1fr;}.jr-list{max-height:130px;}}
`;

export class JournalMode {
  constructor(game) {
    this.game = game;
    this.store = journalStore;
    this.overlay = null;
    this._from = "expedition";
    this._selectedId = "";
    this._injectStyles();
    this._mountDom();
    this._bind();
    if (typeof window !== "undefined") window.__STARBLADE_JOURNAL__ = this;
  }
  _injectStyles() {
    if (document.getElementById("journal-style")) return;
    const st = document.createElement("style");
    st.id = "journal-style";
    st.textContent = JOURNAL_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (document.getElementById("journal-overlay")) { this.overlay = document.getElementById("journal-overlay"); return; }
    const el = document.createElement("div");
    el.id = "journal-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="jr-modal">
        <header class="jr-head">
          <div>
            <div class="jr-kicker">远征故事集</div>
            <h2 class="jr-title">远征日志</h2>
          </div>
          <div class="jr-head-right">
            <span class="jr-stat">收录故事 <b id="journal-count">0</b></span>
            <button id="journal-close-x" class="jr-x" type="button" title="关闭日志">×</button>
          </div>
        </header>
        <div class="jr-main">
          <div id="journal-list" class="jr-list"></div>
          <div id="journal-reader" class="jr-reader empty">尚无远征故事：完成一次远征，每个节点会自动写下一行，最后连成一篇故事。</div>
        </div>
        <div class="jr-foot">
          <small>每个节点自动写一行，结束后连成一篇故事 · 日志永久保存在本地 · 按 ESC 返回</small>
          <button id="journal-close-btn" class="jr-close-btn" type="button">返回</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      const entry = e.target?.closest?.("[data-journal-entry]");
      if (entry) { this._selectedId = entry.dataset.journalEntry; this.render(); return; }
      if (e.target?.closest?.("#journal-go-exp")) { this.overlay?.classList.add("hidden"); window.__STARBLADE_EXPEDITION__?.open?.(); return; }
      if (e.target?.closest?.("#journal-close-x") || e.target?.closest?.("#journal-close-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
      else if (e.code === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }
  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open(from, storyId = "") {
    const expOpen = !document.getElementById("expedition-overlay")?.classList.contains("hidden");
    const armOpen = !document.getElementById("armory-overlay")?.classList.contains("hidden");
    this._from = from || (expOpen ? "expedition" : armOpen ? "armory" : "title");
    for (const id of ["title-overlay", "armory-overlay", "expedition-overlay", "stronghold-overlay", "fishing-overlay", "showroom-overlay", "crafting-overlay", "double-overlay", "companion-quest-overlay"]) {
      document.getElementById(id)?.classList.add("hidden");
    }
    this.overlay?.classList.remove("hidden");
    const entries = this.store.data.entries || [];
    if (storyId && entries.some(e => e.id === storyId)) this._selectedId = storyId;
    else this._selectedId = entries[0]?.id || "";
    this.render();
    return this.store.data;
  }
  close() {
    this.overlay?.classList.add("hidden");
    if (this._from === "expedition") document.getElementById("expedition-overlay")?.classList.remove("hidden");
    else if (this._from === "stronghold") document.getElementById("stronghold-overlay")?.classList.remove("hidden");
    else if (this._from === "armory") document.getElementById("armory-overlay")?.classList.remove("hidden");
    else document.getElementById("title-overlay")?.classList.remove("hidden");
  }
  select(id) {
    if (this.store.data.entries.some(e => e.id === id)) { this._selectedId = id; this.render(); }
  }
  render() {
    if (!this.overlay) return;
    const $ = id => this.overlay.querySelector("#" + id);
    const entries = this.store.data.entries || [];
    $("journal-count").textContent = String(entries.length);
    if (!entries.some(e => e.id === this._selectedId)) this._selectedId = entries[0]?.id || "";
    $("journal-list").innerHTML = entries.length ? entries.map(e => {
      const sel = e.id === this._selectedId;
      const kind = e.victory ? "win" : "lose";
      const outcome = e.victory ? "归航成功" : `折返 · ${e.reason || "中止"}`;
      return `<button type="button" class="jr-entry ${sel ? "selected" : ""}" data-journal-entry="${e.id}">
        <b>${e.title}</b>
        <small class="${kind}">${outcome} · ${e.nodesCleared}/${e.nodesTotal} 节点 · ${e.lineCount} 行</small>
        <small>种子 ${e.seed} · ${e.shardTotal} ✦</small>
      </button>`;
    }).join("") : `<div class="jr-entry" style="cursor:default;color:#94a3b8"><b>待收录故事</b><small>首次出征后自动记录于此</small></div>`;
    const entry = entries.find(e => e.id === this._selectedId);
    const reader = $("journal-reader");
    if (!entry) {
      reader.className = "jr-reader empty";
      reader.innerHTML = `<div style="font-size:15px;font-weight:900;color:#fff3dc">尚无远征故事</div><div>完成一次霜原远征，二十个节点会自动写下沿途抉择与遭遇，最终连成一篇完整战纪。</div><button id="journal-go-exp" type="button" class="jr-go-exp">前往霜原远征 →</button>`;
      return;
    }
    reader.className = "jr-reader";
    reader.innerHTML = `<div class="jr-story-title">${entry.title}</div>` +
      `<div class="jr-story-meta">${entry.victory ? "✦ 归航成功" : "✕ 远征折返 · " + entry.reason} · 种子 ${entry.seed} · ${entry.nodesCleared}/${entry.nodesTotal} 节点 · ${entry.lineCount} 行 · ${entry.shardTotal} ✦</div>` +
      `<div class="jr-story-opening">${entry.opening}</div>` +
      entry.lines.map((line, i) => `<div class="jr-story-line" data-journal-line="${i}"><b>${String(i + 1).padStart(2, "0")}</b><span>${line.replace(/^第\d+站 · [^：]+：/, "")}</span></div>`).join("") +
      `<div class="jr-story-ending">${entry.ending}</div>`;
  }
}
