// V0168 伴侣机任务线：四台伴侣机各有五步任务，完成后解锁第二形态。
import { iconSvg } from "./icons.js";

export const COMPANION_QUEST_SAVE_KEY = "starblade_companion_quests_v1";

export const COMPANION_QUEST_STATS = Object.freeze({
  sortie: "出击", kill: "击破敌人", parry: "成功弹反", dodge: "极限擦弹", clear: "通关关卡", bossKill: "击败首领",
});

export const COMPANION_QUESTS = Object.freeze([
  {
    id: "aegis_pod", name: "脉冲拦截机", en: "AEGIS POD", color: "#38f2ff", icon: "parry", cost: 0, costUnlocked: true,
    form1Name: "标准拦截型", form2Name: "苍穹拦截阵列",
    desc: "拦截弹幕与掩护射击的浮游伴侣机。",
    steps: [
      { stat: "sortie", label: "出击就位", target: 1 },
      { stat: "parry", label: "弹反协防", target: 3 },
      { stat: "dodge", label: "擦弹规避", target: 4 },
      { stat: "kill", label: "火力掩护", target: 40 },
      { stat: "clear", label: "阵地推进", target: 2 },
    ],
  },
  {
    id: "volt_wasp", name: "连锁电弧蜂", en: "VOLT WASP", color: "#c084fc", icon: "lightning", cost: 70, costUnlocked: false,
    form1Name: "三连电弧型", form2Name: "雷暴蜂后",
    desc: "在敌群间弹跳高压电弧的群体清场伴侣机。",
    steps: [
      { stat: "sortie", label: "出击就位", target: 1 },
      { stat: "kill", label: "连锁清场", target: 50 },
      { stat: "clear", label: "战场压制", target: 2 },
      { stat: "parry", label: "剑舞配合", target: 4 },
      { stat: "bossKill", label: "精英猎手", target: 1 },
    ],
  },
  {
    id: "nova_collector", name: "星尘磁吸仪", en: "NOVA COLLECTOR", color: "#1ed760", icon: "nova", cost: 85, costUnlocked: false,
    form1Name: "广域磁吸型", form2Name: "星海引力核",
    desc: "全图吸附星尘并自动修复的续航伴侣机。",
    steps: [
      { stat: "sortie", label: "出击就位", target: 1 },
      { stat: "kill", label: "磁吸收集", target: 35 },
      { stat: "dodge", label: "极限走位", target: 5 },
      { stat: "clear", label: "稳定续航", target: 2 },
      { stat: "parry", label: "满载而归", target: 3 },
    ],
  },
  {
    id: "orbital_striker", name: "轨道轰炸信标", en: "ORBITAL STRIKER", color: "#f5c451", icon: "comet", cost: 120, costUnlocked: false,
    form1Name: "单发轨道炮", form2Name: "天穹审判阵列",
    desc: "锁定高血量目标或首领呼叫天基炮击的攻坚伴侣机。",
    steps: [
      { stat: "sortie", label: "出击就位", target: 1 },
      { stat: "kill", label: "重火力授权", target: 60 },
      { stat: "parry", label: "弹幕对抗", target: 5 },
      { stat: "clear", label: "攻坚推进", target: 3 },
      { stat: "bossKill", label: "斩首行动", target: 2 },
    ],
  },
]);
export const COMPANION_QUEST_IDS = Object.freeze(COMPANION_QUESTS.map(q => q.id));
export const COMPANION_QUEST_BY_ID = Object.freeze(Object.fromEntries(COMPANION_QUESTS.map(q => [q.id, q])));

export const COMPANION_FORM_STATS = Object.freeze({
  aegis_pod: {
    1: { interceptCd: 1.35, fireCd: 0.82, range: 185, dmg: 14 },
    2: { interceptCd: 0.95, fireCd: 0.55, range: 240, dmg: 20 },
  },
  volt_wasp: {
    1: { lightningCd: 1.85, dmg: 24, jumps: 3, range: 430, stun: 0.25 },
    2: { lightningCd: 1.35, dmg: 34, jumps: 5, range: 480, stun: 0.4 },
  },
  nova_collector: {
    1: { magnetDist: 180, magnetForce: 560, healCd: 11, heal: 5, fireCd: 1.3, dmg: 12 },
    2: { magnetDist: 260, magnetForce: 820, healCd: 7, heal: 8, fireCd: 0.95, dmg: 18 },
  },
  orbital_striker: {
    1: { lockTimer: 0.72, strikeCd: 4.0, blastDmg: 82, blastRadius: 130 },
    2: { lockTimer: 0.5, strikeCd: 2.8, blastDmg: 115, blastRadius: 155 },
  },
});
export function getCompanionFormStats(droneId, form = 1) {
  const entry = COMPANION_FORM_STATS[droneId];
  if (!entry) return null;
  return { ...(entry[form === 2 ? 2 : 1]) };
}

export function createCompanionQuestData(raw) {
  const out = { drones: {}, totalSteps: 0, formsUnlocked: 0, updatedAt: 0 };
  for (const id of COMPANION_QUEST_IDS) out.drones[id] = { step: 0, progress: 0, done: false, form2: false, useForm2: true, completedAt: 0 };
  if (!raw || typeof raw !== "object") return out;
  if (raw.drones && typeof raw.drones === "object") {
    for (const id of COMPANION_QUEST_IDS) {
      const r = raw.drones[id];
      if (!r || typeof r !== "object") continue;
      const q = COMPANION_QUEST_BY_ID[id];
      const step = Math.max(0, Math.min(q.steps.length, Math.floor(Number(r.step) || 0)));
      const done = step >= q.steps.length;
      const cur = q.steps[Math.min(step, q.steps.length - 1)];
      const progress = done ? 0 : Math.max(0, Math.min(cur.target, Math.floor(Number(r.progress) || 0)));
      out.drones[id] = {
        step: done ? q.steps.length : step, progress: done ? 0 : progress, done,
        form2: done && !!r.form2, useForm2: r.useForm2 !== false, completedAt: Number(r.completedAt) || 0,
      };
    }
  }
  out.totalSteps = COMPANION_QUEST_IDS.reduce((a, id) => a + out.drones[id].step, 0);
  out.formsUnlocked = COMPANION_QUEST_IDS.filter(id => out.drones[id].form2).length;
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}
export function getQuestProgress(data, droneId) {
  const q = COMPANION_QUEST_BY_ID[droneId];
  const e = data?.drones?.[droneId] || { step: 0, progress: 0, done: false, form2: false, useForm2: true };
  if (!q) return null;
  const currentStep = e.done ? null : q.steps[Math.min(e.step, q.steps.length - 1)];
  return {
    step: e.step, progress: e.progress, done: e.done, form2: e.form2, useForm2: e.useForm2,
    currentStep: currentStep ? { ...currentStep } : null,
    percent: e.done ? 100 : Math.round((e.step + (currentStep ? Math.min(1, e.progress / currentStep.target) : 0)) / q.steps.length * 100),
  };
}
export function recordQuestAction(data, droneId, statKey, amount = 1) {
  const q = COMPANION_QUEST_BY_ID[droneId];
  if (!q || !data?.drones?.[droneId] || !COMPANION_QUEST_STATS[statKey]) return { changed: false };
  const e = data.drones[droneId];
  if (e.done) return { changed: false, done: true };
  let remaining = Math.max(0, Math.floor(Number(amount) || 0));
  if (!remaining) return { changed: false };
  const beforeStep = e.step, beforeProgress = e.progress;
  let stepCompleted = false, form2Unlocked = false;
  while (remaining > 0 && !e.done) {
    const step = q.steps[e.step];
    if (!step || step.stat !== statKey) break;
    const need = step.target - e.progress;
    if (remaining >= need) {
      remaining -= need;
      e.step++;
      e.progress = 0;
      stepCompleted = true;
      if (e.step >= q.steps.length) {
        e.done = true; e.form2 = true; e.useForm2 = true; e.completedAt = Date.now();
        form2Unlocked = true;
        data.formsUnlocked = COMPANION_QUEST_IDS.filter(id => data.drones[id]?.form2).length;
        break;
      }
    } else {
      e.progress += remaining;
      remaining = 0;
    }
  }
  data.totalSteps = COMPANION_QUEST_IDS.reduce((a, id) => a + (data.drones[id]?.step || 0), 0);
  const changed = e.step !== beforeStep || e.progress !== beforeProgress || form2Unlocked;
  if (changed) data.updatedAt = Date.now();
  return { changed, stepCompleted, form2Unlocked, droneId, step: e.step, progress: e.progress, done: e.done };
}
export function isForm2Unlocked(data, droneId) {
  return !!data?.drones?.[droneId]?.form2;
}
export function isForm2Active(data, droneId) {
  const e = data?.drones?.[droneId];
  return !!e && !!e.form2 && e.useForm2 !== false;
}
export function toggleCompanionForm(data, droneId) {
  const e = data?.drones?.[droneId];
  if (!e || !e.form2) return { ok: false, reason: "locked" };
  e.useForm2 = !e.useForm2;
  data.updatedAt = Date.now();
  return { ok: true, form: e.useForm2 ? 2 : 1 };
}

export class CompanionQuestStore {
  constructor() {
    this.data = this._load();
  }
  _load() {
    try { return createCompanionQuestData(JSON.parse(localStorage.getItem(COMPANION_QUEST_SAVE_KEY) || "null")); }
    catch { return createCompanionQuestData(null); }
  }
  save() {
    try { localStorage.setItem(COMPANION_QUEST_SAVE_KEY, JSON.stringify(this.data)); } catch {}
  }
  recordAction(droneId, statKey, amount = 1) {
    const res = recordQuestAction(this.data, droneId, statKey, amount);
    if (res.changed) this.save();
    return res;
  }
  toggleForm(droneId) {
    const res = toggleCompanionForm(this.data, droneId);
    if (res.ok) this.save();
    return res;
  }
  getProgress(droneId) { return getQuestProgress(this.data, droneId); }
  isForm2Unlocked(droneId) { return isForm2Unlocked(this.data, droneId); }
  isForm2Active(droneId) { return isForm2Active(this.data, droneId); }
  completedCount() { return COMPANION_QUEST_IDS.filter(id => this.data.drones[id]?.done).length; }
  formsCount() { return COMPANION_QUEST_IDS.filter(id => this.data.drones[id]?.form2).length; }
}
export const companionQuestStore = new CompanionQuestStore();

const CQ_CSS = `
#companion-quest-overlay{position:fixed;inset:0;z-index:102;background:rgba(2,6,14,.86);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:14px;}
#companion-quest-overlay.hidden{display:none!important;}
.cq-modal{width:min(1040px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:8px;padding:14px 17px;border-radius:18px;background:radial-gradient(circle at 50% 0%,rgba(18,43,70,.6),rgba(7,13,24,.98) 46%,rgba(4,8,16,.99));border:1px solid rgba(56,242,255,.4);box-shadow:0 24px 90px rgba(0,0,0,.65),inset 0 0 0 1px rgba(255,255,255,.03);color:#e8f2ff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.cq-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.cq-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#38f2ff;}
.cq-title{margin:2px 0 0;font-size:20px;font-weight:900;}
.cq-head-right{display:flex;align-items:center;gap:7px;margin-left:auto;flex-wrap:wrap;}
.cq-stat{display:flex;align-items:center;gap:5px;padding:6px 10px;border-radius:10px;background:rgba(56,242,255,.09);border:1px solid rgba(56,242,255,.28);font-size:10.5px;color:#cfeaff;}
.cq-stat b{font:900 14px/1 ui-monospace,Menlo,monospace;color:#fff;}
.cq-x{width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#cfe3ff;font-size:18px;line-height:1;cursor:pointer;}
.cq-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;overflow:auto;max-height:430px;padding:1px 4px 3px 1px;}
.cq-card{padding:9px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.11);background:rgba(7,14,26,.82);display:flex;flex-direction:column;gap:6px;min-width:0;}
.cq-card.done{border-color:color-mix(in srgb,var(--qc,#38f2ff) 50%,transparent);background:linear-gradient(150deg,color-mix(in srgb,var(--qc,#38f2ff) 9%,rgba(7,14,26,.9)),rgba(6,11,22,.92));}
.cq-card.active{border-color:color-mix(in srgb,var(--qc,#38f2ff) 70%,transparent);box-shadow:inset 0 0 18px color-mix(in srgb,var(--qc,#38f2ff) 10%,transparent);}
.cq-chead{display:flex;gap:8px;align-items:flex-start;}
.cq-cic{width:30px;height:30px;flex:0 0 30px;border-radius:9px;display:flex;align-items:center;justify-content:center;border:1px solid color-mix(in srgb,var(--qc,#38f2ff) 50%,transparent);color:var(--qc,#38f2ff);background:color-mix(in srgb,var(--qc,#38f2ff) 12%,rgba(7,14,26,.9));}
.cq-cic .ic{width:18px;height:18px;}
.cq-name{font-size:12.5px;font-weight:900;line-height:1.2;color:#eef7ff;display:flex;align-items:center;gap:5px;flex-wrap:wrap;}
.cq-form{font:900 8.5px/1 ui-monospace,Menlo,monospace;padding:2px 5px;border-radius:999px;background:color-mix(in srgb,var(--qc,#38f2ff) 16%,transparent);color:var(--qc,#38f2ff);}
.cq-card.done .cq-form{background:rgba(245,196,81,.18);color:#fff3c4;}
.cq-sub{font-size:9.5px;line-height:1.35;color:#8aa0c0;}
.cq-steps{display:flex;flex-direction:column;gap:3px;}
.cq-step{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:3px 6px;border-radius:6px;font-size:9.5px;line-height:1.3;background:rgba(255,255,255,.025);color:#6f86a7;border:1px solid transparent;}
.cq-step.current{color:#fff3c4;border-color:color-mix(in srgb,var(--qc,#38f2ff) 42%,transparent);background:color-mix(in srgb,var(--qc,#38f2ff) 8%,transparent);}
.cq-step.done{color:#b8ffd4;border-color:rgba(30,215,96,.2);background:rgba(30,215,96,.05);}
.cq-step b{font-weight:800;}
.cq-step .cq-prog{font:900 9px/1 ui-monospace,Menlo,monospace;color:#dfeaf8;white-space:nowrap;}
.cq-step.done .cq-prog{color:#7dffb4;}
.cq-actions{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:auto;}
.cq-btn{padding:5px 9px;border-radius:8px;border:1px solid rgba(56,242,255,.35);background:rgba(56,242,255,.11);color:#dff6ff;font-size:10px;font-weight:900;cursor:pointer;}
.cq-btn:hover:not(:disabled){border-color:#38f2ff;background:rgba(56,242,255,.2);}
.cq-btn:disabled{opacity:.45;cursor:not-allowed;background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.14);color:#8aa0c0;}
.cq-btn.gold{border-color:rgba(245,196,81,.45);background:rgba(245,196,81,.13);color:#fff3c4;}
.cq-btn.ghost{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.16);color:#b9cbe4;}
.cq-badge{font-size:9.5px;font-weight:900;padding:3px 6px;border-radius:999px;background:rgba(30,215,96,.13);border:1px solid rgba(30,215,96,.32);color:#9dffc4;}
.cq-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:10px;color:#7d93b2;}
.cq-foot small{margin-right:auto;}
.cq-close-btn{padding:7px 13px;border-radius:9px;border:1px solid rgba(56,242,255,.32);background:rgba(56,242,255,.11);color:#dff6ff;font-size:11px;font-weight:900;cursor:pointer;}
@media (max-width:900px){.cq-grid{grid-template-columns:1fr;}}
`;

export class CompanionQuestMode {
  constructor(game) {
    this.game = game;
    this.store = companionQuestStore;
    this.overlay = null;
    this._from = "stronghold";
    this._lastMessage = "";
    this._injectStyles();
    this._mountDom();
    this._bind();
    this._hookEvents();
    if (typeof window !== "undefined") window.__STARBLADE_COMPANION_QUESTS__ = this;
  }
  _injectStyles() {
    if (document.getElementById("companion-quest-style")) return;
    const st = document.createElement("style");
    st.id = "companion-quest-style";
    st.textContent = CQ_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (document.getElementById("companion-quest-overlay")) { this.overlay = document.getElementById("companion-quest-overlay"); return; }
    const el = document.createElement("div");
    el.id = "companion-quest-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="cq-modal">
        <header class="cq-head">
          <div>
            <div class="cq-kicker">伴侣机任务线</div>
            <h2 class="cq-title">伴侣机第二形态任务</h2>
          </div>
          <div class="cq-head-right">
            <span class="cq-stat">任务完成 <b id="cq-completed">0 / 4</b></span>
            <span class="cq-stat" style="border-color:rgba(245,196,81,.34);background:rgba(245,196,81,.09);color:#ffe6a8">第二形态 <b id="cq-forms" style="color:#fff3c4">0 / 4</b></span>
            <button id="cq-close-x" class="cq-x" type="button" title="返回据点">×</button>
          </div>
        </header>
        <div id="cq-grid" class="cq-grid"></div>
        <div class="cq-foot">
          <small>携带对应伴侣机出击并完成当前步骤自动推进下一步 · 五步全部完成后解锁第二形态（更强战斗数值与全新造型）· Esc 返回据点</small>
          <button id="cq-close-btn" class="cq-close-btn" type="button">关闭任务线</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      const unlock = e.target?.closest?.("[data-cq-unlock]");
      if (unlock) { this.unlockAndEquip(unlock.dataset.cqUnlock); return; }
      const equip = e.target?.closest?.("[data-cq-equip]");
      if (equip) { this.equip(equip.dataset.cqEquip); return; }
      const toggle = e.target?.closest?.("[data-cq-toggle]");
      if (toggle && !toggle.disabled) { this.toggleForm(toggle.dataset.cqToggle); return; }
      if (e.target?.closest?.("#cq-close-x") || e.target?.closest?.("#cq-close-btn")) { this.close(); return; }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
      else if (e.code === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }
  _hookEvents() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("start", info => {
      if (info?.kind === "sandbox" || g.sandbox) return;
      this._advance("sortie", 1);
    });
    g.events.on("kill", ({ enemy } = {}) => {
      if (!enemy) return;
      this._advance("kill", 1);
      if (enemy.isBoss || enemy.isLord) this._advance("bossKill", 1);
    });
    g.events.on("parry", () => this._advance("parry", 1));
    g.events.on("dodge", () => this._advance("dodge", 1));
    g.events.on("clear", () => this._advance("clear", 1));
  }
  _droneStore() { return typeof window !== "undefined" ? window.__STARBLADE_DRONE_STORE__ : null; }
  _activeDroneId() {
    const ds = this._droneStore();
    const id = ds?.getActive?.().id;
    return id && id !== "none" && COMPANION_QUEST_BY_ID[id] ? id : null;
  }
  _advance(statKey, amount = 1) {
    const activeId = this._activeDroneId();
    if (!activeId) return null;
    const res = this.store.recordAction(activeId, statKey, amount);
    if (res.changed) {
      if (res.form2Unlocked) {
        const q = COMPANION_QUEST_BY_ID[activeId];
        this._lastMessage = `「${q.name}」五步任务完成，解锁第二形态「${q.form2Name}」！`;
        this.game.audio?.playSynergy?.();
        this.game.ui?.showToast?.(`${q.name} · 第二形态解锁`, q.form2Name, q.color);
      }
      if (this.isOpen()) this.render();
    }
    return res;
  }
  unlockAndEquip(id) {
    const q = COMPANION_QUEST_BY_ID[id];
    const ds = this._droneStore();
    if (!q || !ds) return { ok: false };
    if (ds.isUnlocked(id)) return this.equip(id);
    const ok = ds.unlockWithMeta(id, this.game.meta);
    if (ok) {
      this.game.audio?.playSynergy?.();
      this.game.ui?.syncMeta?.(this.game.meta);
      this.game.ui?.showToast?.("新伴侣机研发完成!", `已部署 ${q.name}`, q.color);
      this._lastMessage = `已研发并部署「${q.name}」，开始推进五步任务。`;
    } else {
      this.game.audio?.playWarning?.();
    }
    this.render();
    return { ok };
  }
  equip(id) {
    const ds = this._droneStore();
    if (!ds || !COMPANION_QUEST_BY_ID[id]) return { ok: false };
    if (!ds.isUnlocked(id)) return { ok: false, reason: "locked" };
    const ok = ds.equip(id);
    if (ok) {
      this.game.audio?.playUpgradePick?.();
      this._lastMessage = `已部署「${COMPANION_QUEST_BY_ID[id].name}」出战。`;
    }
    this.render();
    return { ok };
  }
  toggleForm(id) {
    const res = this.store.toggleForm(id);
    if (res.ok) {
      this.game.audio?.playUpgradePick?.();
      const q = COMPANION_QUEST_BY_ID[id];
      this._lastMessage = `「${q.name}」切换为${res.form === 2 ? "第二形态 · " + q.form2Name : "第一形态 · " + q.form1Name}。`;
    }
    this.render();
    return res;
  }
  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open(from) {
    const shOpen = !document.getElementById("stronghold-overlay")?.classList.contains("hidden");
    const armOpen = !document.getElementById("armory-overlay")?.classList.contains("hidden");
    this._from = from || (shOpen ? "stronghold" : armOpen ? "armory" : "title");
    document.getElementById("title-overlay")?.classList.add("hidden");
    document.getElementById("armory-overlay")?.classList.add("hidden");
    document.getElementById("expedition-overlay")?.classList.add("hidden");
    document.getElementById("stronghold-overlay")?.classList.add("hidden");
    document.getElementById("fishing-overlay")?.classList.add("hidden");
    document.getElementById("showroom-overlay")?.classList.add("hidden");
    document.getElementById("crafting-overlay")?.classList.add("hidden");
    document.getElementById("double-overlay")?.classList.add("hidden");
    this.overlay?.classList.remove("hidden");
    this.render();
    return this.store.data;
  }
  close() {
    this.overlay?.classList.add("hidden");
    if (this._from === "stronghold") {
      document.getElementById("stronghold-overlay")?.classList.remove("hidden");
      window.__STARBLADE_STRONGHOLD__?.render?.();
    } else if (this._from === "armory") {
      document.getElementById("title-overlay")?.classList.remove("hidden");
      document.getElementById("armory-overlay")?.classList.remove("hidden");
    } else {
      document.getElementById("title-overlay")?.classList.remove("hidden");
    }
  }
  render() {
    if (!this.overlay) return;
    const $ = id => this.overlay.querySelector("#" + id);
    const ds = this._droneStore();
    const activeId = ds?.getActive?.().id;
    const shards = Number(this.game?.meta?.data?.shards) || 0;
    $("cq-completed").textContent = `${this.store.completedCount()} / ${COMPANION_QUESTS.length}`;
    $("cq-forms").textContent = `${this.store.formsCount()} / ${COMPANION_QUESTS.length}`;
    $("cq-grid").innerHTML = COMPANION_QUESTS.map(q => {
      const e = this.store.data.drones[q.id];
      const prog = getQuestProgress(this.store.data, q.id);
      const unlocked = ds ? ds.isUnlocked(q.id) : !!q.costUnlocked;
      const equipped = unlocked && activeId === q.id;
      const form = e.form2 && e.useForm2 !== false ? 2 : 1;
      const steps = q.steps.map((st, i) => {
        const cls = i < e.step ? "done" : i === e.step && !e.done ? "current" : "";
        const right = i < e.step ? "✓ 已完成" : i === e.step && !e.done ? `${e.progress} / ${st.target}` : `0 / ${st.target}`;
        const statTxt = COMPANION_QUEST_STATS[st.stat] || "";
        const detail = statTxt && !st.label.includes(statTxt) ? ` · ${statTxt}` : (st.stat === "sorties" ? " · 携带出战" : "");
        return `<div class="cq-step ${cls}" data-cq-step="${i}"><span><b>${i + 1}. ${st.label}</b>${detail}</span><span class="cq-prog">${right}</span></div>`;
      }).join("");
      let actions = "";
      if (!unlocked) {
        const canBuy = shards >= q.cost;
        actions += `<button type="button" class="cq-btn gold" data-cq-unlock="${q.id}" ${canBuy ? "" : "disabled"}>研发解锁 · ✦ ${q.cost}</button>`;
      } else if (!equipped) {
        actions += `<button type="button" class="cq-btn" data-cq-equip="${q.id}">设为出战</button>`;
      } else {
        actions += `<span class="cq-badge">✓ 出战中</span>`;
      }
      if (e.form2) {
        actions += `<button type="button" class="cq-btn ghost" data-cq-toggle="${q.id}">${e.useForm2 !== false ? "切换为第一形态" : "切换为第二形态"}</button>`;
      } else {
        actions += `<span class="cq-step" style="padding:3px 6px;font-size:9px">完成五步解锁第二形态「${q.form2Name}」</span>`;
      }
      return `<article class="cq-card ${e.done ? "done" : ""} ${equipped ? "active" : ""}" data-cq-drone="${q.id}" style="--qc:${q.color}">
        <div class="cq-chead">
          <span class="cq-cic">${iconSvg(q.icon)}</span>
          <div>
            <div class="cq-name">${q.name} · 第${form === 2 ? "二" : "一"}形态<span class="cq-form">${form === 2 ? q.form2Name : q.form1Name}</span></div>
            <div class="cq-sub">${q.desc}</div>
          </div>
        </div>
        <div class="cq-steps">${steps}</div>
        <div class="cq-actions">${actions}</div>
      </article>`;
    }).join("");
    if (this._lastMessage) {
      const foot = this.overlay.querySelector(".cq-foot small");
      if (foot) foot.textContent = this._lastMessage + " · 携带对应伴侣机出击完成当前步骤自动推进 · Esc 返回据点";
    }
  }
}
