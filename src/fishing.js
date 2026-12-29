// V0163 冰湖垂钓：据点小游戏，抛竿等待咬钩，钓上来的可能是材料、遗物，也可能是怪。
import { iconSvg } from "./icons.js";

export const FISHING_SAVE_KEY = "starblade_fishing_v1";
export const FISHING_CATCHES_PER_TRIP = 5;
export const FISHING_WAIT_MIN = 0.8;
export const FISHING_WAIT_RANGE = 1.2;
export const FISHING_BITE_WINDOW = 0.9;
export const FISHING_OUTCOME_BAG = Object.freeze(["material", "material", "relic", "monster", "material"]);

export const FISHING_RELICS = Object.freeze([
  { id: "frost_coin", name: "霜纹古币", rarity: "稀有", desc: "冰湖底下旧时代的霜纹钱币，边缘凝着不化的白霜。" },
  { id: "lake_watch", name: "沉湖怀表", rarity: "珍品", desc: "停摆的银壳怀表，指针停在霜暴降临的那一夜。" },
  { id: "ice_fishbone", name: "冰晶鱼骨", rarity: "稀有", desc: "半透明的冰晶鱼骨，在灯下会折出淡蓝极光。" },
  { id: "old_float", name: "旧时代鱼漂", rarity: "传说", desc: "刻着远征队编号的旧鱼漂，据说能带来好运。" },
]);
export const FISHING_MONSTERS = Object.freeze([
  { id: "frost_fin", name: "霜鳍鱼怪", desc: "背鳍结满冰刃的湖底怪鱼，被敲晕后会掉下一块冰晶建材。" },
  { id: "snow_pike", name: "雪齿狗鱼", desc: "满口雪齿的凶猛狗鱼，力气大得几乎把鱼竿拖进冰湖。" },
  { id: "ice_eel", name: "冰湖电鳗", desc: "通体透蓝的冰湖电鳗，出水时还会噼啪放电。" },
]);

export function mulberry32(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class FishingSession {
  constructor(seed = 1, opts = {}) {
    this.seed = (Number(seed) >>> 0) || 1;
    this.rng = mulberry32(this.seed);
    this.bonusCasts = Math.max(0, Math.floor(Number(opts?.bonusCasts) || 0));
    this.casts = FISHING_CATCHES_PER_TRIP + this.bonusCasts;
    this.castsMax = FISHING_CATCHES_PER_TRIP + this.bonusCasts;
    this.phase = "idle"; // idle | waiting | bite | monster
    this.waitTimer = 0;
    this.biteTimer = 0;
    this.pending = null;
    this.currentMonster = null;
    this.totalCasts = 0;
    this.catches = 0;
    this.misses = 0;
    this.results = [];
    this.seq = 0;
    this.bag = [];
    this._refillBag();
  }
  _refillBag() {
    const bag = [...FISHING_OUTCOME_BAG];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    this.bag = bag;
  }
  _randInt(min, max) { return min + Math.floor(this.rng() * (max - min + 1)); }
  _record(res) {
    const entry = { ...res, seq: ++this.seq };
    this.results.push(entry);
    return entry;
  }
  cast() {
    if (this.phase !== "idle") return { ok: false, reason: "busy", phase: this.phase };
    if (this.casts <= 0) return { ok: false, reason: "no_bait", casts: this.casts, phase: this.phase };
    this.casts--;
    this.totalCasts++;
    this.phase = "waiting";
    this.waitTimer = FISHING_WAIT_MIN + this.rng() * FISHING_WAIT_RANGE;
    this.biteTimer = 0;
    this.pending = null;
    this.currentMonster = null;
    return { ok: true, castsLeft: this.casts, waitTimer: +this.waitTimer.toFixed(3), phase: this.phase };
  }
  tick(dt) {
    let t = Math.max(0, Number(dt) || 0);
    if (this.phase === "waiting") {
      if (t < this.waitTimer) { this.waitTimer -= t; return { phase: this.phase, bite: false }; }
      t -= this.waitTimer;
      this.waitTimer = 0;
      this.phase = "bite";
      this.biteTimer = FISHING_BITE_WINDOW;
      if (t <= 0) return { phase: this.phase, bite: true };
    }
    if (this.phase === "bite") {
      if (t < this.biteTimer) { this.biteTimer -= t; return { phase: this.phase, bite: false }; }
      this.biteTimer = 0;
      this.phase = "idle";
      this.misses++;
      const res = this._record({ ok: false, kind: "miss", reason: "鱼脱钩了", text: "浮漂沉下去又浮起来——鱼脱钩了。" });
      return { phase: this.phase, bite: false, missed: true, result: res };
    }
    return { phase: this.phase, bite: false };
  }
  reel() {
    if (this.phase === "idle") return { ok: false, reason: "idle" };
    if (this.phase === "monster") return { ok: false, reason: "monster_pending", phase: this.phase };
    if (this.phase === "waiting") {
      this.phase = "idle";
      this.waitTimer = 0;
      this.misses++;
      return this._record({ ok: false, kind: "miss", reason: "收竿太早", text: "收竿太早了——鱼还没咬钩，鱼饵被吃掉了一半。" });
    }
    // bite
    if (!this.bag.length) this._refillBag();
    const kind = this.bag.shift() || "material";
    if (!this.bag.length) this._refillBag();
    if (kind === "material") {
      const amount = this._randInt(3, 8);
      this.phase = "idle";
      this.catches++;
      return this._record({ ok: true, kind: "material", name: "冰湖材料", amount, text: `钓上一包冰湖材料 ×${amount} 建材！` });
    }
    if (kind === "relic") {
      const relic = FISHING_RELICS[Math.floor(this.rng() * FISHING_RELICS.length)];
      this.phase = "idle";
      this.catches++;
      return this._record({ ok: true, kind: "relic", relicId: relic.id, name: relic.name, rarity: relic.rarity, desc: relic.desc, text: `钓上遗物「${relic.name}」（${relic.rarity}）！` });
    }
    const m = FISHING_MONSTERS[Math.floor(this.rng() * FISHING_MONSTERS.length)];
    this.phase = "monster";
    this.pending = { kind: "monster", monsterId: m.id, name: m.name, desc: m.desc };
    this.currentMonster = { ...m };
    return this._record({ ok: true, kind: "monster", monsterId: m.id, name: m.name, desc: m.desc, text: `钓上了${m.name}！它咬住鱼钩不放——敲它一棒还是放它走？` });
  }
  resolveMonster(choice = "bonk") {
    if (this.phase !== "monster" || !this.currentMonster) return { ok: false, reason: "no_monster" };
    const m = this.currentMonster;
    this.currentMonster = null;
    this.pending = null;
    this.phase = "idle";
    this.catches++;
    if (choice === "release") {
      return this._record({ ok: true, kind: "monster_released", monsterId: m.id, name: m.name, materials: 0, text: `放走了${m.name}，它甩甩尾巴沉回冰湖。` });
    }
    return this._record({ ok: true, kind: "monster_bonked", monsterId: m.id, name: m.name, materials: 1, text: `敲晕了${m.name}，从它身上捡到冰晶建材 ×1！` });
  }
  restock() {
    this.casts = this.castsMax;
    this.phase = "idle";
    this.waitTimer = 0; this.biteTimer = 0;
    this.pending = null; this.currentMonster = null;
    this._refillBag();
    return this.casts;
  }
  snapshot() {
    return {
      seed: this.seed, casts: this.casts, castsMax: this.castsMax, phase: this.phase,
      waitTimer: +this.waitTimer.toFixed(3), biteTimer: +this.biteTimer.toFixed(3),
      totalCasts: this.totalCasts, catches: this.catches, misses: this.misses,
      currentMonster: this.currentMonster ? { ...this.currentMonster } : null,
      results: this.results.map(r => ({ ...r })),
    };
  }
}

// ---------- 持久记录 ----------
export function createFishingData(raw) {
  const out = {
    trips: 0, casts: 0, catches: 0, misses: 0,
    materialCatches: 0, relicCatches: 0, monsterCatches: 0, monsterBonks: 0, monsterReleased: 0,
    materialsEarned: 0, relics: {}, lastResult: null, updatedAt: 0,
  };
  if (!raw || typeof raw !== "object") return out;
  for (const k of ["trips", "casts", "catches", "misses", "materialCatches", "relicCatches", "monsterCatches", "monsterBonks", "monsterReleased", "materialsEarned"]) {
    const v = Math.floor(Number(raw[k]) || 0);
    if (v > 0) out[k] = v;
  }
  if (raw.relics && typeof raw.relics === "object") {
    for (const [id, n] of Object.entries(raw.relics)) {
      const v = Math.floor(Number(n) || 0);
      if (v > 0) out.relics[String(id)] = v;
    }
  }
  if (raw.lastResult && typeof raw.lastResult === "object") {
    out.lastResult = {
      kind: String(raw.lastResult.kind || ""), name: String(raw.lastResult.name || ""),
      text: String(raw.lastResult.text || ""), amount: Math.max(0, Number(raw.lastResult.amount) || 0),
      relicId: raw.lastResult.relicId ? String(raw.lastResult.relicId) : "",
      monsterId: raw.lastResult.monsterId ? String(raw.lastResult.monsterId) : "",
    };
  }
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}

export function recordFishingTrip(data) {
  const next = data && typeof data === "object" ? data : {};
  next.trips = (Number(next.trips) || 0) + 1;
  next.updatedAt = Date.now();
  return next;
}
export function recordFishingCast(data) {
  const next = data && typeof data === "object" ? data : {};
  for (const k of ["trips", "casts", "catches", "misses", "materialCatches", "relicCatches", "monsterCatches", "monsterBonks", "monsterReleased", "materialsEarned"]) {
    if (!Number.isFinite(Number(next[k]))) next[k] = 0;
  }
  next.casts = (Number(next.casts) || 0) + 1;
  next.updatedAt = Date.now();
  return next;
}
export function recordFishingOutcome(data, result) {
  const next = data && typeof data === "object" ? data : {};
  for (const k of ["trips", "casts", "catches", "misses", "materialCatches", "relicCatches", "monsterCatches", "monsterBonks", "monsterReleased", "materialsEarned"]) {
    if (!Number.isFinite(Number(next[k]))) next[k] = 0;
  }
  next.relics ||= {};
  if (!result || typeof result !== "object") return next;
  const kind = result.kind;
  if (kind === "miss") next.misses = (Number(next.misses) || 0) + 1;
  else if (kind === "material") {
    next.catches = (Number(next.catches) || 0) + 1;
    next.materialCatches = (Number(next.materialCatches) || 0) + 1;
    next.materialsEarned = (Number(next.materialsEarned) || 0) + (Number(result.amount) || 0);
  } else if (kind === "relic") {
    next.catches = (Number(next.catches) || 0) + 1;
    next.relicCatches = (Number(next.relicCatches) || 0) + 1;
    const id = String(result.relicId || "unknown");
    next.relics[id] = (Number(next.relics[id]) || 0) + 1;
  } else if (kind === "monster") {
    next.catches = (Number(next.catches) || 0) + 1;
    next.monsterCatches = (Number(next.monsterCatches) || 0) + 1;
  } else if (kind === "monster_bonked") {
    next.monsterBonks = (Number(next.monsterBonks) || 0) + 1;
    next.materialsEarned = (Number(next.materialsEarned) || 0) + (Number(result.materials) || 1);
  } else if (kind === "monster_released") {
    next.monsterReleased = (Number(next.monsterReleased) || 0) + 1;
  }
  next.lastResult = {
    kind: kind || "", name: result.name || "", text: result.text || "",
    amount: Number(result.amount) || 0, relicId: result.relicId || "", monsterId: result.monsterId || "",
  };
  next.updatedAt = Date.now();
  return next;
}

export class FishingStore {
  constructor() {
    this.data = this._load();
  }
  _load() {
    try { return createFishingData(JSON.parse(localStorage.getItem(FISHING_SAVE_KEY) || "null")); }
    catch { return createFishingData(null); }
  }
  save() {
    try { localStorage.setItem(FISHING_SAVE_KEY, JSON.stringify(this.data)); } catch {}
  }
  relicCount() { return Object.values(this.data.relics || {}).reduce((a, b) => a + (Number(b) || 0), 0); }
}
export const fishingStore = new FishingStore();

const FISH_CSS = `
#fishing-overlay{position:fixed;inset:0;z-index:98;background:rgba(2,6,14,.84);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:14px;}
#fishing-overlay.hidden{display:none!important;}
.fish-modal{width:min(1020px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:9px;padding:14px 17px;border-radius:18px;background:linear-gradient(160deg,rgba(8,19,36,.98),rgba(4,10,20,.98));border:1px solid rgba(125,211,252,.36);box-shadow:0 24px 90px rgba(0,0,0,.6),inset 0 0 0 1px rgba(255,255,255,.03);color:#e8f2ff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.fish-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.fish-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#7dd3fc;}
.fish-title{margin:2px 0 0;font-size:20px;font-weight:900;}
.fish-head-right{display:flex;align-items:center;gap:7px;margin-left:auto;flex-wrap:wrap;}
.fish-res{display:flex;align-items:center;gap:5px;padding:6px 10px;border-radius:10px;background:rgba(125,211,252,.08);border:1px solid rgba(125,211,252,.24);font-size:11px;color:#cfeaff;}
.fish-res b{font:900 14px/1 ui-monospace,Menlo,monospace;color:#fff;}
.fish-x{width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#cfe3ff;font-size:18px;line-height:1;cursor:pointer;}
.fish-main{display:grid;grid-template-columns:1.15fr .85fr;gap:11px;min-height:0;}
.fish-scene{position:relative;border-radius:14px;overflow:hidden;min-height:262px;border:2px solid #050817;box-shadow:inset 0 0 0 1px rgba(125,211,252,.28);background:radial-gradient(circle at 64% 18%,#122b4d 0%,#0b1a36 44%,#060f22 78%,#030812 100%);}
.fish-ice{position:absolute;top:0;left:0;right:0;height:36px;background:linear-gradient(180deg,#1a3356 0%,#284e75 68%,#5da8d4 100%);clip-path:polygon(0 0,100% 0,100% 56%,89% 82%,77% 46%,65% 84%,51% 48%,38% 80%,24% 46%,12% 84%,0 56%);filter:drop-shadow(0 3px 0 #050817);opacity:.96;}
.fish-waves{position:absolute;inset:36px 0 58px;background:repeating-linear-gradient(180deg,rgba(125,211,252,.07) 0 1px,transparent 1px 24px);}
.fish-lake-label{position:absolute;left:12px;top:40px;padding:2px 8px;border-radius:6px;background:rgba(5,8,20,.65);border:1px solid rgba(125,211,252,.24);font:900 10px/1.3 ui-monospace,Menlo,monospace;letter-spacing:1.2px;color:#bde6ff;}
.fish-rod{position:absolute;left:8%;top:42%;width:56%;height:5px;background:linear-gradient(90deg,#17243b 0%,#3a567d 55%,#7dd3fc 100%);border:1.5px solid #050817;transform-origin:left center;transform:rotate(-13deg);border-radius:999px;box-shadow:0 3px 0 rgba(5,8,20,.6);}
.fish-line{position:absolute;left:62%;top:15.5%;width:1.6px;height:42.5%;background:linear-gradient(180deg,rgba(224,242,254,.92),rgba(125,211,252,.42));pointer-events:none;}
.fish-bobber{position:absolute;left:62%;top:57%;margin-left:-9px;width:18px;height:24px;border-radius:9px 9px 11px 11px;border:2.5px solid #050817;background:linear-gradient(180deg,#fff3b0 0 42%,#ff4d72 42% 100%);box-shadow:0 0 14px rgba(255,243,176,.45);transition:top .12s ease,transform .12s ease;}
.fish-scene.phase-waiting .fish-bobber{animation:fishBob 1.4s ease-in-out infinite;}
.fish-scene.phase-bite .fish-bobber{top:62%;transform:scale(1.18);box-shadow:0 0 20px rgba(255,90,120,.9);}
.fish-scene.phase-monster .fish-bobber{top:64%;transform:scale(1.3);box-shadow:0 0 24px rgba(192,132,252,.95);}
.fish-scene.phase-monster{box-shadow:inset 0 0 70px rgba(192,132,252,.28);}
.fish-scene.phase-bite{box-shadow:inset 0 0 60px rgba(255,90,120,.25);}
@keyframes fishBob{0%,100%{top:56%;transform:rotate(-4deg);}50%{top:60%;transform:rotate(5deg);}}
.fish-ripple{position:absolute;left:62%;top:62%;width:52px;height:16px;margin-left:-26px;border-radius:50%;border:1.5px solid rgba(186,230,253,.42);animation:fishRipple 2.2s ease-out infinite;}
@keyframes fishRipple{0%{transform:scale(.5);opacity:.75;}100%{transform:scale(2);opacity:0;}}
.fish-status{position:absolute;left:12px;right:12px;bottom:10px;padding:7px 10px;border-radius:10px;background:rgba(4,9,18,.88);border:1px solid rgba(125,211,252,.26);font-size:11.5px;line-height:1.45;color:#dbeafe;z-index:2;}
.fish-scene.phase-bite .fish-status{border-color:rgba(255,90,120,.55);color:#ffd3da;}
.fish-bitebar{margin-top:4px;height:5px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden;}
.fish-bitebar i{display:block;height:100%;width:0%;background:linear-gradient(90deg,#ff5a78,#fff3b0);border-radius:999px;}
.fish-side{display:flex;flex-direction:column;gap:8px;min-height:0;}
.fish-panel{padding:10px 11px;border-radius:13px;background:rgba(7,15,28,.86);border:1px solid rgba(125,211,252,.18);display:flex;flex-direction:column;gap:7px;}
.fish-panel.grow{flex:1;min-height:0;}
.fish-phase{display:flex;align-items:center;gap:6px;font:900 11px/1.2 ui-monospace,Menlo,monospace;letter-spacing:.6px;color:#7dd3fc;}
.fish-controls{display:flex;gap:6px;flex-wrap:wrap;}
.fish-btn{padding:8px 12px;border-radius:9px;border:1px solid rgba(125,211,252,.36);background:rgba(125,211,252,.13);color:#e2f6ff;font-size:11.5px;font-weight:900;cursor:pointer;}
.fish-btn:hover:not(:disabled){border-color:#7dd3fc;background:rgba(125,211,252,.22);}
.fish-btn.reel{border-color:rgba(255,90,120,.65);background:rgba(255,90,120,.18);color:#ffd3da;}
.fish-btn.cast{border-color:rgba(30,215,96,.5);background:rgba(30,215,96,.14);color:#b8ffd4;}
.fish-btn.ghost{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.15);color:#b9cbe4;}
.fish-btn:disabled{opacity:1;cursor:not-allowed;background:#172033;border-color:rgba(148,163,184,.28);color:#94a3b8;}
.fish-monster{padding:8px 10px;border-radius:10px;border:1px solid rgba(192,132,252,.45);background:rgba(60,28,92,.35);font-size:10.8px;line-height:1.45;color:#e9d7ff;}
.fish-monster.hidden{display:none;}
.fish-monster b{font-size:12.5px;color:#fff;}
.fish-stats{font-size:10px;line-height:1.5;color:#91a7c5;}
.fish-stats b{color:#eaf6ff;}
.fish-log{overflow:auto;max-height:100px;display:flex;flex-direction:column;gap:3px;padding-right:3px;}
.fish-log-line{font-size:10.5px;line-height:1.4;color:#a9bdd7;border-left:2px solid rgba(125,211,252,.25);padding-left:6px;}
.fish-log-line.good{color:#b8ffd4;border-left-color:#1ed760;}
.fish-log-line.relic{color:#e5d4ff;border-left-color:#c084fc;}
.fish-log-line.monster{color:#ffb3c1;border-left-color:#ff5a78;}
.fish-log-line.miss{color:#8aa0c0;border-left-color:#5f748f;}
.fish-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:10px;color:#7d93b2;}
.fish-foot small{margin-right:auto;}
.fish-close-btn{padding:7px 13px;border-radius:9px;border:1px solid rgba(125,211,252,.3);background:rgba(125,211,252,.1);color:#dff6ff;font-size:11px;font-weight:900;cursor:pointer;}
@media (max-width:860px){.fish-main{grid-template-columns:1fr;}}
`;

export class FishingMode {
  constructor(game) {
    this.game = game;
    this.store = fishingStore;
    this.session = null;
    this.overlay = null;
    this._from = "stronghold";
    this._uiLog = [];
    this._timer = null;
    this._lastTick = 0;
    this._injectStyles();
    this._mountDom();
    this._bind();
    if (typeof window !== "undefined") window.__STARBLADE_FISHING__ = this;
  }
  _injectStyles() {
    if (document.getElementById("fishing-style")) return;
    const st = document.createElement("style");
    st.id = "fishing-style";
    st.textContent = FISH_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (document.getElementById("fishing-overlay")) { this.overlay = document.getElementById("fishing-overlay"); return; }
    const el = document.createElement("div");
    el.id = "fishing-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="fish-modal">
        <header class="fish-head">
          <div>
            <div class="fish-kicker">据点小游戏</div>
            <h2 class="fish-title">冰湖垂钓</h2>
          </div>
          <div class="fish-head-right">
            <span class="fish-res">鱼饵 <b id="fish-bait">5 / 5</b></span>
            <span class="fish-res">建材 <b id="fish-materials">0</b></span>
            <span class="fish-res" style="border-color:rgba(192,132,252,.35);background:rgba(192,132,252,.1);color:#e5d4ff">遗物 <b id="fish-relics">0</b></span>
            <button id="fish-close-x" class="fish-x" type="button" title="收竿返回">×</button>
          </div>
        </header>
        <div class="fish-main">
          <div id="fish-scene" class="fish-scene phase-idle">
            <div class="fish-ice"></div><div class="fish-waves"></div>
            <div class="fish-lake-label">冰湖 · 归航信标北岸</div>
            <div class="fish-rod"></div><div class="fish-line"></div>
            <div class="fish-ripple"></div><div id="fish-bobber" class="fish-bobber"></div>
            <div class="fish-status">
              <div id="fish-status-text">湖面平静，点击抛竿开始垂钓。</div>
              <div class="fish-bitebar"><i id="fish-bitebar"></i></div>
            </div>
          </div>
          <div class="fish-side">
            <div class="fish-panel">
              <div class="fish-phase"><span id="fish-phase-label">准备抛竿</span></div>
              <div id="fish-monster" class="fish-monster hidden"></div>
              <div class="fish-controls">
                <button id="fish-cast" class="fish-btn cast" type="button">抛竿 · 消耗 1 鱼饵</button>
                <button id="fish-reel" class="fish-btn reel" type="button" disabled>收竿！</button>
                <button id="fish-bonk" class="fish-btn reel" type="button" style="display:none">敲它一棒</button>
                <button id="fish-release" class="fish-btn ghost" type="button" style="display:none">放它走</button>
                <button id="fish-restock" class="fish-btn ghost" type="button" style="display:none">重新备饵 (5 枚)</button>
              </div>
              <div id="fish-stats" class="fish-stats"></div>
            </div>
            <div class="fish-panel grow">
              <div class="fish-phase">垂钓记录</div>
              <div id="fish-log" class="fish-log" style="max-height:none;flex:1"></div>
            </div>
          </div>
        </div>
        <div class="fish-foot">
          <small style="color:#9bb2d0">空格/回车 抛竿或收竿 · [ESC] 返回据点 · 5 枚鱼饵必含一枚遗物与一条怪鱼</small>
          <button id="fish-close-btn" class="fish-close-btn" type="button">收竿返回</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      if (e.target?.closest?.("#fish-cast")) { this.cast(); return; }
      if (e.target?.closest?.("#fish-reel")) { this.reel(); return; }
      if (e.target?.closest?.("#fish-bonk")) { this.bonk(); return; }
      if (e.target?.closest?.("#fish-release")) { this.release(); return; }
      if (e.target?.closest?.("#fish-restock")) { this.restock(); return; }
      if (e.target?.closest?.("#fish-close-x") || e.target?.closest?.("#fish-close-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); return; }
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault(); e.stopImmediatePropagation();
        if (!this.session) return;
        if (this.session.phase === "idle") { if (this.session.casts > 0) this.cast(); }
        else if (this.session.phase === "waiting" || this.session.phase === "bite") this.reel();
        return;
      }
    }, true);
  }
  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  _stopTimer() { if (this._timer) { clearInterval(this._timer); this._timer = null; } }
  _startTimer() {
    this._stopTimer();
    this._lastTick = performance.now();
    this._timer = setInterval(() => {
      if (!this.isOpen() || !this.session) return;
      const now = performance.now();
      const dt = Math.min(0.25, Math.max(0, (now - this._lastTick) / 1000));
      this._lastTick = now;
      if (this.session.phase === "waiting" || this.session.phase === "bite") {
        const r = this.session.tick(dt);
        if (r.result) this._applyOutcome(r.result);
        this.render();
      }
    }, 50);
  }
  open(from) {
    const shOpen = !document.getElementById("stronghold-overlay")?.classList.contains("hidden");
    const armOpen = !document.getElementById("armory-overlay")?.classList.contains("hidden");
    this._from = from || (shOpen ? "stronghold" : armOpen ? "armory" : "title");
    document.getElementById("title-overlay")?.classList.add("hidden");
    document.getElementById("armory-overlay")?.classList.add("hidden");
    document.getElementById("expedition-overlay")?.classList.add("hidden");
    document.getElementById("stronghold-overlay")?.classList.add("hidden");
    this.overlay?.classList.remove("hidden");
    this._startTimer();
    if (!this.session) this.startTrip();
    else this.render();
    return this.session;
  }
  startTrip(seed) {
    const s = seed == null ? ((Date.now() ^ 0x2f6e2b1) & 0x7fffffff) : seed;
    const bonusCasts = window.__STARBLADE_STRONGHOLD__?.getFishingBonuses?.().castsBonus || 0;
    this.session = new FishingSession(s, { bonusCasts });
    this._uiLog = [];
    recordFishingTrip(this.store.data);
    this.store.save();
    this.render();
    return this.session;
  }
  close() {
    this._stopTimer();
    this.overlay?.classList.add("hidden");
    if (this._from === "stronghold") {
      const sh = window.__STARBLADE_STRONGHOLD__;
      document.getElementById("stronghold-overlay")?.classList.remove("hidden");
      sh?.render?.();
    } else if (this._from === "armory") {
      document.getElementById("title-overlay")?.classList.remove("hidden");
      document.getElementById("armory-overlay")?.classList.remove("hidden");
    } else {
      document.getElementById("title-overlay")?.classList.remove("hidden");
    }
  }
  _applyOutcome(res) {
    if (!res) return;
    const sh = window.__STARBLADE_STRONGHOLD__;
    if (res.kind === "material") {
      sh?.store?.addMaterials?.(res.amount || 0);
      sh?.render?.();
      this.game.audio?.playPickup?.(true);
    } else if (res.kind === "relic") {
      sh?.store?.addRelic?.(res.relicId);
      sh?.render?.();
      this.game.audio?.playSynergy?.();
    } else if (res.kind === "monster_bonked") {
      sh?.store?.addMaterials?.(res.materials || 1);
      sh?.render?.();
      this.game.audio?.playSynergy?.();
    } else if (res.kind === "monster") {
      this.game.audio?.playWarning?.();
    } else if (res.kind === "miss") {
      this.game.audio?.playWarning?.();
    }
    recordFishingOutcome(this.store.data, res);
    this.store.save();
    this._uiLog.push(res);
    if (this._uiLog.length > 20) this._uiLog.shift();
    try { window.dispatchEvent(new CustomEvent("starblade:fishing-catch", { detail: { kind: res.kind, result: { ...res } } })); } catch {}
  }
  cast() {
    if (!this.session) return { ok: false, reason: "no_session" };
    const res = this.session.cast();
    if (res.ok) {
      recordFishingCast(this.store.data);
      this.store.save();
      this.game.audio?.playPickup?.(true);
      this.render();
    }
    return res;
  }
  reel() {
    if (!this.session) return { ok: false, reason: "no_session" };
    const res = this.session.reel();
    if (res.kind) this._applyOutcome(res);
    this.render();
    return res;
  }
  bonk() {
    if (!this.session) return { ok: false, reason: "no_session" };
    const res = this.session.resolveMonster("bonk");
    if (res.ok) this._applyOutcome(res);
    this.render();
    return res;
  }
  release() {
    if (!this.session) return { ok: false, reason: "no_session" };
    const res = this.session.resolveMonster("release");
    if (res.ok) this._applyOutcome(res);
    this.render();
    return res;
  }
  restock() {
    if (!this.session) return { ok: false, reason: "no_session" };
    const n = this.session.restock();
    this.game.audio?.playPickup?.(true);
    this.render();
    return { ok: true, casts: n };
  }
  fastForward(seconds) {
    if (!this.session) return null;
    const r = this.session.tick(seconds);
    if (r.result) this._applyOutcome(r.result);
    this.render();
    return r;
  }
  render() {
    if (!this.session || !this.overlay) return;
    const s = this.session, $ = id => this.overlay.querySelector("#" + id);
    const sh = window.__STARBLADE_STRONGHOLD__;
    $("fish-bait").textContent = `${s.casts} / ${s.castsMax}`;
    $("fish-materials").textContent = String(sh?.store?.data?.materials || 0);
    $("fish-relics").textContent = String(sh?.store?.relicCount?.() || this.store.relicCount());
    const scene = $("fish-scene");
    scene.className = `fish-scene phase-${s.phase}`;
    const castBtn = $("fish-cast"), reelBtn = $("fish-reel"), restockBtn = $("fish-restock"), bonkBtn = $("fish-bonk"), relBtn = $("fish-release"), monsterEl = $("fish-monster");
    castBtn.disabled = s.phase !== "idle" || s.casts <= 0;
    castBtn.style.display = s.phase === "monster" ? "none" : "";
    reelBtn.disabled = !(s.phase === "waiting" || s.phase === "bite");
    reelBtn.style.display = s.phase === "monster" ? "none" : "";
    reelBtn.textContent = s.phase === "waiting" ? "早收竿" : "收竿！";
    restockBtn.style.display = s.phase === "idle" && s.casts <= 0 ? "" : "none";
    const isMonster = s.phase === "monster" && s.currentMonster;
    bonkBtn.style.display = isMonster ? "" : "none";
    relBtn.style.display = isMonster ? "" : "none";
    monsterEl.classList.toggle("hidden", !isMonster);
    const phaseLabel = { idle: s.casts > 0 ? "准备抛竿" : "鱼饵用尽", waiting: "等待咬钩", bite: "咬钩！立即收竿", monster: "怪鱼上钩！" }[s.phase];
    $("fish-phase-label").textContent = phaseLabel;
    let status = "湖面平静，点击抛竿开始垂钓。";
    if (s.phase === "waiting") status = "浮漂轻轻晃动…耐心等待咬钩（现在收竿会空竿）。";
    else if (s.phase === "bite") status = "咬钩了！在进度条走完前立刻点击「收竿！」。";
    else if (s.phase === "monster" && s.currentMonster) status = `${s.currentMonster.name} 咬住鱼钩不放！敲它一棒拿建材，或者放它走。`;
    else if (s.casts <= 0) status = "鱼饵用完了，点击「重新备饵」再钓一竿。";
    else if (s.catches > 0 || s.misses > 0) status = "浮漂恢复平静，可以继续抛竿。";
    $("fish-status-text").textContent = status;
    $("fish-bitebar").style.width = s.phase === "bite" ? `${Math.max(0, Math.min(100, s.biteTimer / FISHING_BITE_WINDOW * 100))}%` : "0%";
    monsterEl.innerHTML = isMonster ? `<b>${s.currentMonster.name}</b> · 冰湖怪鱼<br>${s.currentMonster.desc}` : "";
    const d = this.store.data;
    $("fish-stats").innerHTML = `出击 <b>${d.trips || 0}</b> 次 · 抛竿 <b>${d.casts || 0}</b> · 渔获 <b>${d.catches || 0}</b> · 空竿 <b>${d.misses || 0}</b><br>` +
      `材料 <b>${d.materialCatches || 0}</b> · 遗物 <b>${d.relicCatches || 0}</b> · 怪鱼 <b>${d.monsterCatches || 0}</b>（敲晕 ${d.monsterBonks || 0} / 放走 ${d.monsterReleased || 0}）`;
    const logs = this._uiLog.slice(-8).reverse();
    $("fish-log").innerHTML = logs.length ? logs.map(r => {
      const cls = r.kind === "material" || r.kind === "monster_bonked" ? "good" : r.kind === "relic" ? "relic" : r.kind === "monster" || r.kind === "monster_released" ? "monster" : "miss";
      return `<div class="fish-log-line ${cls}">${r.text}</div>`;
    }).join("") : `<div class="fish-log-line miss">还没有渔获：先抛一竿试试冰湖的运气。</div>`;
  }
}
