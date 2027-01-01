// V0262 兵器传承：陪你通关的兵器可以命名、刻字、选择铭文印式，并永久记录累计击杀/头目/弹反/连击/最快通关与战纪。
import { WEAPONS, getWeapon } from "./weapons.js";
import { iconSvg } from "./icons.js";
import { ownWeapons } from "./loadout-lock.js";

export const LEGACY_SAVE_KEY = "starblade_weapon_legacy_v1";
export const LEGACY_MAX_NAME_LEN = 16;
export const LEGACY_MAX_INSCRIPTION_LEN = 36;

export const LEGACY_SEALS = Object.freeze([
  { id: "forge_gold",    name: "熔金铭文", color: "#ffd166", bg: "rgba(255,209,102,.12)", border: "rgba(255,209,102,.46)" },
  { id: "cyan_arc",      name: "星光篆刻", color: "#38f2ff", bg: "rgba(56,242,255,.10)",  border: "rgba(56,242,255,.45)" },
  { id: "crimson_blood", name: "绯红战印", color: "#ff3b5c", bg: "rgba(255,59,92,.12)",   border: "rgba(255,59,92,.48)" },
  { id: "frost_silver",  name: "霜银古纹", color: "#bae6fd", bg: "rgba(186,230,253,.10)", border: "rgba(186,230,253,.44)" },
]);
export const LEGACY_SEAL_BY_ID = Object.freeze(Object.fromEntries(LEGACY_SEALS.map(s => [s.id, s])));

export const LEGACY_PRESETS = Object.freeze({
  katana:    { name: "斩星初雪", inscription: "收刀蓄静，出鞘定裂渊" },
  daggers:   { name: "双影无踪", inscription: "影钉所落，皆为绝命处" },
  scythe:    { name: "裂渊收割者", inscription: "三魂聚刃，一旋清星海" },
  lance:     { name: "贯日磁矛", inscription: "千军万马，一枪贯通" },
  chakram:   { name: "流光三环", inscription: "去若惊鸿，归若奔雷" },
  gauntlets: { name: "裂星铁拳", inscription: "十重拳劲，碎铁破穹" },
  anchor:    { name: "深海霜鲸", inscription: "长链百尺，镇渊定浪" },
  bow:       { name: "霜月神弦", inscription: "满弦无虚，冰矢穿云" },
  hammer:    { name: "赤炉碎星锤", inscription: "三拍锻甲，一锤定乾坤" },
  whipsword: { name: "盘江游龙", inscription: "一寸长，一寸险，尽在龙首" },
  flyswords: { name: "六星归位", inscription: "令出剑行，令收剑还" },
  pistols: { name: "双星不坠", inscription: "六响之后，天还没亮" },
  bulwark: { name: "镇岳不移", inscription: "山在，人在" },
  swordshield: { name: "玉阙长守", inscription: "一盾当关，剑在盾后" },
  greatsword: { name: "断江镇渊", inscription: "三息蓄势，一剑断江流" },
  chainsaw:  { name: "地心咆哮锯", inscription: "油满炉燃，锯穿万重壁" },
});

function cleanText(str, maxLen) {
  return String(str ?? "")
    .replace(/[\r\n\t<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatLegacySec(sec) {
  if (sec == null || !Number.isFinite(Number(sec)) || Number(sec) <= 0) return "--:--";
  const total = Math.round(Number(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function createLegacyEntry(weaponId, raw) {
  const out = {
    weaponId: String(weaponId || "katana"),
    unlocked: false,
    clears: 0,
    customName: "",
    inscription: "",
    sealId: "forge_gold",
    kills: 0,
    bossKills: 0,
    parries: 0,
    bestScore: 0,
    bestCombo: 0,
    fastestClearSec: null,
    firstClearAt: 0,
    lastClearAt: 0,
    chronicle: [],
  };
  if (!raw || typeof raw !== "object") return out;
  out.unlocked = !!raw.unlocked || Number(raw.clears) > 0;
  out.clears = Math.max(0, Math.floor(Number(raw.clears) || 0));
  out.customName = cleanText(raw.customName, LEGACY_MAX_NAME_LEN);
  out.inscription = cleanText(raw.inscription, LEGACY_MAX_INSCRIPTION_LEN);
  out.sealId = LEGACY_SEAL_BY_ID[raw.sealId] ? raw.sealId : "forge_gold";
  for (const k of ["kills", "bossKills", "parries", "bestScore", "bestCombo", "firstClearAt", "lastClearAt"]) {
    const v = Math.floor(Number(raw[k]) || 0);
    if (v > 0) out[k] = v;
  }
  const fast = Number(raw.fastestClearSec);
  if (Number.isFinite(fast) && fast > 0) out.fastestClearSec = +fast.toFixed(1);
  if (Array.isArray(raw.chronicle)) {
    out.chronicle = raw.chronicle.slice(0, 6).map(c => ({
      clearNo: Math.max(1, Math.floor(Number(c?.clearNo) || 1)),
      mode: cleanText(c?.mode || "战役通关", 16),
      score: Math.max(0, Math.floor(Number(c?.score) || 0)),
      kills: Math.max(0, Math.floor(Number(c?.kills) || 0)),
      maxCombo: Math.max(0, Math.floor(Number(c?.maxCombo) || 0)),
      grade: cleanText(c?.grade || "S", 4),
      runSec: Math.max(0, Number(c?.runSec) || 0),
      at: Number(c?.at) || 0,
    }));
  }
  return out;
}

export function createLegacyData(raw) {
  const out = { entries: {}, lastClearedWeapon: null, updatedAt: 0 };
  for (const w of WEAPONS) {
    out.entries[w.id] = createLegacyEntry(w.id, raw?.entries?.[w.id]);
  }
  if (raw?.entries && typeof raw.entries === "object") {
    for (const [wid, val] of Object.entries(raw.entries)) {
      if (!out.entries[wid]) out.entries[wid] = createLegacyEntry(wid, val);
    }
  }
  if (raw?.lastClearedWeapon && out.entries[raw.lastClearedWeapon]) {
    out.lastClearedWeapon = raw.lastClearedWeapon;
  }
  out.updatedAt = Number(raw?.updatedAt) || 0;
  return out;
}

export function recordLegacyVictory(data, weaponId, summary = {}) {
  if (!data || !weaponId) return null;
  data.entries ||= {};
  const entry = data.entries[weaponId] || (data.entries[weaponId] = createLegacyEntry(weaponId, null));
  const now = Number(summary.at) || Date.now();
  const firstUnlock = !entry.unlocked;
  entry.unlocked = true;
  entry.clears++;
  if (!entry.firstClearAt) entry.firstClearAt = now;
  entry.lastClearAt = now;

  const score = Math.max(0, Math.floor(Number(summary.score) || 0));
  const kills = Math.max(0, Math.floor(Number(summary.kills) || 0));
  const maxCombo = Math.max(0, Math.floor(Number(summary.maxCombo) || 0));
  const parries = Math.max(0, Math.floor(Number(summary.parries) || 0));
  const runSec = Math.max(0, Number(summary.runSec ?? summary.timeSec) || 0);
  const grade = cleanText(summary.grade || "S", 4) || "S";
  const mode = cleanText(summary.mode || "战役通关", 16) || "战役通关";

  if (score > entry.bestScore) entry.bestScore = score;
  if (maxCombo > entry.bestCombo) entry.bestCombo = maxCombo;
  if (runSec > 0 && (entry.fastestClearSec == null || runSec < entry.fastestClearSec)) {
    entry.fastestClearSec = +runSec.toFixed(1);
  }
  if (summary.addSummaryStats) {
    entry.kills += kills;
    entry.parries += parries;
  }

  entry.chronicle.unshift({
    clearNo: entry.clears,
    mode,
    score,
    kills,
    maxCombo,
    grade,
    runSec: +runSec.toFixed(1),
    at: now,
  });
  if (entry.chronicle.length > 6) entry.chronicle.length = 6;

  data.lastClearedWeapon = weaponId;
  data.updatedAt = now;
  return { weaponId, firstUnlock, clears: entry.clears, entry };
}

export function engraveWeaponLegacy(data, weaponId, { customName, inscription, sealId } = {}) {
  const entry = data?.entries?.[weaponId];
  if (!entry) return { ok: false, reason: "invalid_weapon" };
  if (!entry.unlocked) return { ok: false, reason: "locked" };
  if (customName !== undefined) entry.customName = cleanText(customName, LEGACY_MAX_NAME_LEN);
  if (inscription !== undefined) entry.inscription = cleanText(inscription, LEGACY_MAX_INSCRIPTION_LEN);
  if (sealId !== undefined && LEGACY_SEAL_BY_ID[sealId]) entry.sealId = sealId;
  data.updatedAt = Date.now();
  return { ok: true, weaponId, customName: entry.customName, inscription: entry.inscription, sealId: entry.sealId };
}

export function getDisplayWeaponTitle(data, weaponId) {
  const base = getWeapon(weaponId);
  const entry = data?.entries?.[weaponId];
  if (entry?.unlocked && entry.customName) return entry.customName;
  return base?.name || weaponId;
}

export class WeaponLegacyStore {
  constructor() {
    this.listeners = new Set();
    this.data = this._load();
  }
  _load() {
    try { return createLegacyData(JSON.parse(localStorage.getItem(LEGACY_SAVE_KEY) || "null")); }
    catch { return createLegacyData(null); }
  }
  save() {
    try { localStorage.setItem(LEGACY_SAVE_KEY, JSON.stringify(this.data)); } catch {}
    for (const fn of this.listeners) fn(this.data);
  }
  getEntry(weaponId) {
    if (!this.data.entries[weaponId]) this.data.entries[weaponId] = createLegacyEntry(weaponId, null);
    return this.data.entries[weaponId];
  }
  getDisplayName(weaponId) {
    return getDisplayWeaponTitle(this.data, weaponId);
  }
  recordKill(weaponId, isBoss = false, combo = 0) {
    if (!weaponId) return;
    const e = this.getEntry(weaponId);
    e.kills++;
    if (isBoss) e.bossKills++;
    if (combo > e.bestCombo) e.bestCombo = combo;
    this.data.updatedAt = Date.now();
    this.save();
  }
  recordParry(weaponId) {
    if (!weaponId) return;
    const e = this.getEntry(weaponId);
    e.parries++;
    this.data.updatedAt = Date.now();
    this.save();
  }
  recordVictory(weaponId, summary) {
    const res = recordLegacyVictory(this.data, weaponId, summary);
    if (res) this.save();
    return res;
  }
  engrave(weaponId, payload) {
    const res = engraveWeaponLegacy(this.data, weaponId, payload);
    if (res.ok) this.save();
    return res;
  }
  unlockedCount() {
    return WEAPONS.filter(w => !!this.data.entries[w.id]?.unlocked).length;
  }
}
export const weaponLegacyStore = new WeaponLegacyStore();

const LEGACY_CSS = `
#legacy-overlay{position:fixed;inset:0;z-index:101;background:rgba(4,6,14,.88);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:12px;}
#legacy-overlay.hidden{display:none!important;}
.lg-modal{width:min(1120px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:8px;padding:13px 16px;border-radius:18px;background:linear-gradient(160deg,rgba(18,14,12,.98),rgba(8,10,18,.98));border:1px solid rgba(255,209,102,.44);box-shadow:0 24px 90px rgba(0,0,0,.7),inset 0 0 0 1px rgba(255,209,102,.06);color:#f3ece4;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.lg-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.lg-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#ffd166;}
.lg-title{margin:2px 0 0;font-size:20px;font-weight:900;color:#fff7e6;}
.lg-head-right{display:flex;align-items:center;gap:8px;margin-left:auto;}
.lg-pill{display:flex;align-items:center;gap:5px;padding:5px 10px;border-radius:9px;background:rgba(255,209,102,.12);border:1px solid rgba(255,209,102,.36);font-size:11px;color:#ffeab8;}
.lg-pill b{font:900 14px/1 ui-monospace,Menlo,monospace;color:#fff8dc;}
.lg-x{width:30px;height:30px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#f3ece4;font-size:18px;line-height:1;cursor:pointer;}
.lg-body{display:grid;grid-template-columns:320px 1fr;gap:12px;min-height:0;flex:1;overflow:hidden;}
.lg-roster{display:grid;grid-template-columns:1fr 1fr;align-content:start;gap:6px;overflow-y:auto;padding-right:6px;}
.lg-roster::-webkit-scrollbar{width:7px;}
.lg-roster::-webkit-scrollbar-track{background:rgba(255,255,255,.05);border-radius:99px;}
.lg-roster::-webkit-scrollbar-thumb{background:rgba(255,209,102,.5);border-radius:99px;}
.lg-wrow{display:flex;align-items:center;gap:8px;padding:9px 8px;min-width:0;border-radius:10px;background:rgba(16,20,32,.84);border:1px solid rgba(255,255,255,.1);cursor:pointer;text-align:left;color:#e8f0fa;transition:border-color .15s,background .15s;}
.lg-wrow:hover{border-color:rgba(255,209,102,.42);}
.lg-wrow.selected{border-color:var(--wc,#ffd166);background:color-mix(in srgb,var(--wc,#ffd166) 14%,rgba(16,20,32,.92));box-shadow:inset 0 0 12px color-mix(in srgb,var(--wc,#ffd166) 12%,transparent);}
.lg-wrow.locked{opacity:.82;}
.lg-wic{width:26px;height:26px;border-radius:7px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);color:var(--wc,#ffd166);flex:0 0 26px;}
.lg-wic .ic{width:16px;height:16px;}
.lg-winfo{min-width:0;flex:1;}
.lg-wname{font-size:12px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.lg-wsub{font-size:9.5px;color:#9db1cc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.lg-wtag{display:none;font-size:9.5px;font-weight:900;padding:2px 6px;border-radius:999px;background:rgba(255,255,255,.06);color:#8aa0c0;}
.lg-wtag.on{background:rgba(255,209,102,.18);color:#ffd166;}
.lg-detail{display:flex;flex-direction:column;gap:8px;min-height:0;background:rgba(12,15,24,.78);border:1px solid rgba(255,209,102,.2);border-radius:14px;padding:12px 14px;overflow-y:auto;}
.lg-plaque{padding:11px 14px;border-radius:12px;border:1px solid var(--sb,rgba(255,209,102,.42));background:var(--sbg,rgba(255,209,102,.1));display:flex;align-items:center;gap:12px;}
.lg-plaque-ic{width:46px;height:46px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.36);border:1px solid var(--sb,rgba(255,209,102,.46));color:var(--sc,#ffd166);flex:0 0 46px;}
.lg-plaque-ic .ic{width:28px;height:28px;}
.lg-plaque-name{font-size:18px;font-weight:900;color:var(--sc,#fff7e6);letter-spacing:.5px;}
.lg-plaque-orig{font-size:10.5px;color:#b8c7dc;margin-top:2px;}
.lg-plaque-quote{font-size:12px;color:#f5ede0;margin-top:4px;font-style:italic;}
.lg-form{display:grid;grid-template-columns:1fr 1.4fr;gap:8px;padding:9px 11px;border-radius:11px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);}
.lg-field{display:flex;flex-direction:column;gap:4px;}
.lg-field label{font-size:10px;font-weight:800;color:#cbd5e1;letter-spacing:.4px;}
.lg-input{padding:6px 9px;border-radius:8px;border:1px solid rgba(255,209,102,.32);background:rgba(6,10,18,.9);color:#fff8e8;font-size:12px;font-weight:700;outline:none;}
.lg-input:focus{border-color:#ffd166;}
.lg-input:disabled{opacity:1;cursor:not-allowed;background:#121a2a;border-color:rgba(148,163,184,.26);color:#94a3b8;}
.lg-form-row{grid-column:1 / -1;display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-top:2px;}
.lg-seal-btn{padding:4px 9px;border-radius:7px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.04);color:#d7e3f4;font-size:10.5px;font-weight:800;cursor:pointer;}
.lg-seal-btn.active{border-color:var(--sc,#ffd166);background:color-mix(in srgb,var(--sc,#ffd166) 20%,transparent);color:#fff;}
.lg-seal-btn:disabled{opacity:1;cursor:not-allowed;background:#172033;border-color:rgba(148,163,184,.26);color:#94a3b8;}
.lg-save-btn{margin-left:auto;padding:6px 14px;border-radius:8px;border:1px solid rgba(255,209,102,.6);background:linear-gradient(135deg,rgba(255,159,67,.35),rgba(255,209,102,.25));color:#fff8e6;font-size:11.5px;font-weight:900;cursor:pointer;}
.lg-save-btn:hover:not(:disabled){border-color:#ffd166;background:linear-gradient(135deg,rgba(255,159,67,.5),rgba(255,209,102,.36));}
.lg-save-btn:disabled{opacity:1;cursor:not-allowed;background:#172033;border-color:rgba(148,163,184,.26);color:#94a3b8;}
.lg-preset-btn{padding:5px 10px;border-radius:8px;border:1px solid rgba(125,211,252,.36);background:rgba(56,189,248,.12);color:#dcf3ff;font-size:10.5px;font-weight:800;cursor:pointer;}
.lg-preset-btn:disabled{opacity:1;cursor:not-allowed;background:#172033;border-color:rgba(148,163,184,.26);color:#94a3b8;}
.lg-stats{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;}
.lg-stat{padding:7px 8px;border-radius:9px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);text-align:center;}
.lg-stat small{display:block;font-size:9.5px;color:#93a8c4;}
.lg-stat b{display:block;margin-top:3px;font:900 14px/1 ui-monospace,Menlo,monospace;color:#fff3d4;}
.lg-chronicle{display:flex;flex-direction:column;gap:4px;}
.lg-ch-title{font-size:11px;font-weight:900;color:#ffd166;}
.lg-ch-row{display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:8px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);font-size:10.5px;color:#d6e3f3;}
.lg-ch-row b{color:#ffd166;}
.lg-ch-empty{font-size:11px;color:#9db1cc;padding:14px 16px;border-radius:10px;background:rgba(15,21,36,.72);border:1px solid rgba(148,163,184,.2);line-height:1.55;}
.lg-foot{display:flex;align-items:center;gap:8px;padding-top:2px;}
.lg-status{font-size:10.5px;color:#ffe2a8;margin-right:auto;}
.lg-btn{padding:6px 13px;border-radius:8px;border:1px solid rgba(255,209,102,.36);background:rgba(255,209,102,.12);color:#fff4dc;font-size:11px;font-weight:900;cursor:pointer;}
#btn-end-legacy{border-color:rgba(255,209,102,.65);background:linear-gradient(135deg,rgba(255,159,67,.28),rgba(255,209,102,.22));color:#fff7dc;}
#legacy-unsheathe-banner{position:fixed;left:50%;top:78px;transform:translateX(-50%);z-index:45;padding:7px 18px;border-radius:12px;background:rgba(10,14,24,.88);border:1px solid rgba(255,209,102,.52);box-shadow:0 8px 30px rgba(0,0,0,.55);text-align:center;pointer-events:none;transition:opacity .35s ease;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;}
#legacy-unsheathe-banner.hidden{display:none!important;}
#legacy-unsheathe-banner .lg-ub-name{font-size:14px;font-weight:900;letter-spacing:.6px;}
#legacy-unsheathe-banner .lg-ub-quote{font-size:10.5px;color:#e2d7c5;margin-top:2px;}
`;

export class WeaponLegacyMode {
  constructor(game) {
    this.game = game;
    this.store = weaponLegacyStore;
    this.overlay = null;
    this.banner = null;
    this._from = "foundry";
    this._selectedId = game?.weapon?.id || "katana";
    this._draftSeal = "forge_gold";
    this._lastMsg = "";
    this._bannerTimer = null;
    this._injectStyles();
    this._mountDom();
    this._mountEndButton();
    this._bind();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_LEGACY__ = this;
  }
  _injectStyles() {
    if (document.getElementById("legacy-style")) return;
    const st = document.createElement("style");
    st.id = "legacy-style";
    st.textContent = LEGACY_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (!document.getElementById("legacy-unsheathe-banner")) {
      const b = document.createElement("div");
      b.id = "legacy-unsheathe-banner";
      b.className = "hidden";
      document.body.appendChild(b);
      this.banner = b;
    } else {
      this.banner = document.getElementById("legacy-unsheathe-banner");
    }

    if (document.getElementById("legacy-overlay")) { this.overlay = document.getElementById("legacy-overlay"); return; }
    const el = document.createElement("div");
    el.id = "legacy-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="lg-modal">
        <header class="lg-head">
          <div>
            <div class="lg-kicker">兵器传承</div>
            <h2 class="lg-title">名刃铭刻殿</h2>
          </div>
          <div class="lg-head-right">
            <span class="lg-pill">已传承兵器 <b id="lg-unlocked">0 / 10</b></span>
            <button id="lg-close" class="lg-x" type="button" title="关闭">×</button>
          </div>
        </header>
        <div class="lg-body">
          <div id="lg-roster" class="lg-roster"></div>
          <section id="lg-detail" class="lg-detail"></section>
        </div>
        <footer class="lg-foot">
          <span id="lg-status" class="lg-status">携带任意兵器完成一次通关即可解锁该兵器的永久命名与刻字传承。</span>
          <button id="lg-back-btn" class="lg-btn" type="button">返回</button>
        </footer>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _mountEndButton() {
    const actions = document.querySelector("#end-overlay .modal-actions");
    if (!actions || document.getElementById("btn-end-legacy")) return;
    const btn = document.createElement("button");
    btn.id = "btn-end-legacy";
    btn.className = "btn-secondary hidden";
    btn.type = "button";
    btn.textContent = "兵器传承 · 命名刻字";
    actions.insertBefore(btn, actions.children[1] || null);
    btn.addEventListener("click", () => {
      const wid = this.game?.weapon?.id || this.store.data.lastClearedWeapon || "katana";
      this.open("end", wid);
    });
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      const row = e.target?.closest?.("[data-lg-weapon]");
      if (row) {
        this._selectedId = row.dataset.lgWeapon;
        this._draftSeal = this.store.getEntry(this._selectedId).sealId || "forge_gold";
        this._lastMsg = "";
        this.render();
        return;
      }
      const sealBtn = e.target?.closest?.("[data-lg-seal]");
      if (sealBtn && !sealBtn.disabled) {
        this._draftSeal = sealBtn.dataset.lgSeal;
        this.overlay.querySelectorAll("[data-lg-seal]").forEach(b => b.classList.toggle("active", b.dataset.lgSeal === this._draftSeal));
        return;
      }
      if (e.target?.closest?.("#lg-preset-btn")) {
        const preset = LEGACY_PRESETS[this._selectedId] || { name: "星渊名刃", inscription: "星刃所指，无坚不摧" };
        const ni = this.overlay.querySelector("#lg-name-input");
        const ii = this.overlay.querySelector("#lg-inscription-input");
        if (ni && !ni.disabled) ni.value = preset.name;
        if (ii && !ii.disabled) ii.value = preset.inscription;
        this._lastMsg = `已填入推荐铭文「${preset.name}」，点击「保存铭刻」生效。`;
        const st = this.overlay.querySelector("#lg-status");
        if (st) st.textContent = this._lastMsg;
        return;
      }
      if (e.target?.closest?.("#lg-save-btn")) {
        this.saveCurrentEngraving();
        return;
      }
      if (e.target?.closest?.("#lg-close") || e.target?.closest?.("#lg-back-btn")) {
        this.close();
        return;
      }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
    }, true);
  }
  _hookGame() {
    const g = this.game;
    if (!g || g.__WEAPON_LEGACY_HOOKED__ || !g.events?.on) return;
    g.__WEAPON_LEGACY_HOOKED__ = true;

    g.events.on("kill", ({ enemy }) => {
      if (!g.weapon?.id || g.sandbox) return;
      this.store.recordKill(g.weapon.id, !!enemy?.isBoss, g.combo || 0);
    });
    g.events.on("parry", () => {
      if (!g.weapon?.id || g.sandbox) return;
      this.store.recordParry(g.weapon.id);
    });
    g.events.on("victory", ({ weaponId, summary }) => {
      const wid = weaponId || g.weapon?.id;
      if (!wid) return;
      const res = this.store.recordVictory(wid, { ...(summary || {}), runSec: Number(summary?.runSec) || Number(g.runTime) || 0, mode: "战役通关" });
      const endBtn = document.getElementById("btn-end-legacy");
      if (endBtn) {
        endBtn.classList.remove("hidden");
        const title = this.store.getDisplayName(wid);
        endBtn.textContent = res?.firstUnlock ? `兵器传承解锁 · 为「${title}」命名刻字` : `兵器传承 · 「${title}」战绩已铭刻`;
      }
      try { window.dispatchEvent(new CustomEvent("starblade:legacy-victory", { detail: res })); } catch {}
    });
    g.events.on("start", () => {
      document.getElementById("btn-end-legacy")?.classList.add("hidden");
      const wid = g.weapon?.id;
      if (!wid) return;
      const entry = this.store.getEntry(wid);
      if (entry.unlocked && (entry.customName || entry.inscription)) {
        this.showUnsheatheBanner(entry);
      }
    });
    g.events.on("title", () => {
      this.hideUnsheatheBanner();
    });
  }
  showUnsheatheBanner(entry) {
    if (!this.banner || !entry) return;
    const seal = LEGACY_SEAL_BY_ID[entry.sealId] || LEGACY_SEALS[0];
    const base = getWeapon(entry.weaponId);
    const title = entry.customName || base?.name || entry.weaponId;
    this.banner.style.borderColor = seal.border;
    this.banner.innerHTML = `
      <div class="lg-ub-name" style="color:${seal.color}">传承名刃 · 「${escapeHtml(title)}」</div>
      ${entry.inscription ? `<div class="lg-ub-quote">${escapeHtml(entry.inscription)}</div>` : ""}`;
    this.banner.classList.remove("hidden");
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => this.hideUnsheatheBanner(), 2600);
  }
  hideUnsheatheBanner() {
    clearTimeout(this._bannerTimer);
    this.banner?.classList.add("hidden");
  }
  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open(from = "foundry", weaponId) {
    this._from = from;
    if (weaponId && getWeapon(weaponId)) this._selectedId = weaponId;
    else if (this.store.data.lastClearedWeapon) this._selectedId = this.store.data.lastClearedWeapon;
    else this._selectedId = this.game?.weapon?.id || "katana";
    this._draftSeal = this.store.getEntry(this._selectedId).sealId || "forge_gold";
    this._lastMsg = "";

    document.getElementById("foundry-overlay")?.classList.add("hidden");
    document.getElementById("stronghold-overlay")?.classList.add("hidden");
    document.getElementById("end-overlay")?.classList.add("hidden");
    document.getElementById("title-overlay")?.classList.add("hidden");
    this.overlay?.classList.remove("hidden");
    this.render();
    return this.store.data;
  }
  close() {
    this.overlay?.classList.add("hidden");
    if (this._from === "foundry" && window.__STARBLADE_FOUNDRY__) {
      window.__STARBLADE_FOUNDRY__.open();
    } else if (this._from === "end") {
      document.getElementById("end-overlay")?.classList.remove("hidden");
    } else if (this._from === "stronghold" && window.__STARBLADE_STRONGHOLD__) {
      window.__STARBLADE_STRONGHOLD__.open();
    } else {
      document.getElementById("title-overlay")?.classList.remove("hidden");
    }
  }
  saveCurrentEngraving() {
    const ni = this.overlay?.querySelector("#lg-name-input");
    const ii = this.overlay?.querySelector("#lg-inscription-input");
    const res = this.store.engrave(this._selectedId, {
      customName: ni ? ni.value : "",
      inscription: ii ? ii.value : "",
      sealId: this._draftSeal,
    });
    if (res.ok) {
      const disp = this.store.getDisplayName(this._selectedId);
      this._lastMsg = `铭刻已保存：「${disp}」${res.inscription ? ` · ${res.inscription}` : ""}！`;
      this.game.audio?.playSynergy?.();
      try { window.dispatchEvent(new CustomEvent("starblade:legacy-engraved", { detail: res })); } catch {}
    } else {
      this._lastMsg = "需先携带该兵器通关一次才能命名与刻字。";
      this.game.audio?.playWarning?.();
    }
    this.render();
    return res;
  }
  render() {
    const $ = id => this.overlay.querySelector("#" + id);
    const own = WEAPONS.filter(w => ownWeapons(this.game).includes(w) || this.store.getEntry(w.id).unlocked); // 自己的兵器，和以前带着通关过的
    if (!own.some(w => w.id === this._selectedId)) this._selectedId = this.game.weapon.id;
    $("lg-unlocked").textContent = `${this.store.unlockedCount()} / ${own.length}`;

    $("lg-roster").innerHTML = own.map(w => {
      const e = this.store.getEntry(w.id);
      const disp = e.unlocked && e.customName ? e.customName : w.name;
      const sel = w.id === this._selectedId;
      return `<button type="button" class="lg-wrow${sel ? " selected" : ""}${e.unlocked ? "" : " locked"}" data-lg-weapon="${w.id}" style="--wc:${w.color}">
        <span class="lg-wic">${iconSvg(w.icon)}</span>
        <span class="lg-winfo">
          <div class="lg-wname">${escapeHtml(disp)}</div>
          <div class="lg-wsub">${e.unlocked ? (e.inscription || `通关 ${e.clears} 次`) : "待通关解锁"}</div>
        </span>
        <span class="lg-wtag${e.unlocked ? " on" : ""}">${e.unlocked ? `${e.clears}胜` : "未解锁"}</span>
      </button>`;
    }).join("");

    const w = getWeapon(this._selectedId) || WEAPONS[0];
    const e = this.store.getEntry(w.id);
    const seal = LEGACY_SEAL_BY_ID[this._draftSeal] || LEGACY_SEAL_BY_ID[e.sealId] || LEGACY_SEALS[0];
    const dispName = e.unlocked && e.customName ? e.customName : w.name;

    $("lg-detail").innerHTML = `
      <div class="lg-plaque" style="--sc:${seal.color};--sb:${seal.border};--sbg:${seal.bg}">
        <div class="lg-plaque-ic">${iconSvg(w.icon)}</div>
        <div>
          <div class="lg-plaque-name" id="lg-plaque-name">${escapeHtml(dispName)}</div>
          <div class="lg-plaque-orig">${dispName !== w.name ? `${escapeHtml(w.name)} · ` : ""}${e.unlocked ? `已通关 ${e.clears} 次 · ${seal.name}` : "尚未通关 · 通关后开放命名与刻字"}</div>
          <div class="lg-plaque-quote" id="lg-plaque-quote">${e.inscription ? `「${escapeHtml(e.inscription)}」` : (e.unlocked ? "尚未刻字，可在下方为这把功勋兵器留下专属铭文。" : "携带此兵器击败最终首领通关，即刻铭记于名刃殿。")}</div>
        </div>
      </div>

      <div class="lg-form">
        <div class="lg-field">
          <label for="lg-name-input">兵器命名（最多 ${LEGACY_MAX_NAME_LEN} 字）</label>
          <input id="lg-name-input" class="lg-input" type="text" maxlength="${LEGACY_MAX_NAME_LEN}" value="${escapeHtml(e.customName)}" placeholder="${escapeHtml(LEGACY_PRESETS[w.id]?.name || w.name)}" ${e.unlocked ? "" : "disabled"} />
        </div>
        <div class="lg-field">
          <label for="lg-inscription-input">刃身刻字（最多 ${LEGACY_MAX_INSCRIPTION_LEN} 字）</label>
          <input id="lg-inscription-input" class="lg-input" type="text" maxlength="${LEGACY_MAX_INSCRIPTION_LEN}" value="${escapeHtml(e.inscription)}" placeholder="${escapeHtml(LEGACY_PRESETS[w.id]?.inscription || "写下这把兵器的战绩铭文")}" ${e.unlocked ? "" : "disabled"} />
        </div>
        <div class="lg-form-row">
          ${LEGACY_SEALS.map(s => `<button type="button" class="lg-seal-btn${this._draftSeal === s.id ? " active" : ""}" data-lg-seal="${s.id}" style="--sc:${s.color}" ${e.unlocked ? "" : "disabled"}>${s.name}</button>`).join("")}
          <button id="lg-preset-btn" type="button" class="lg-preset-btn" ${e.unlocked ? "" : "disabled"}>填入推荐铭文</button>
          <button id="lg-save-btn" type="button" class="lg-save-btn" ${e.unlocked ? "" : "disabled"}>保存铭刻</button>
        </div>
      </div>

      <div class="lg-stats">
        <div class="lg-stat"><small>通关次数</small><b id="lg-st-clears">${e.clears}</b></div>
        <div class="lg-stat"><small>累计击杀</small><b id="lg-st-kills">${e.kills}</b></div>
        <div class="lg-stat"><small>斩杀头目</small><b id="lg-st-boss">${e.bossKills}</b></div>
        <div class="lg-stat"><small>累计看破</small><b id="lg-st-parry">${e.parries}</b></div>
        <div class="lg-stat"><small>最高连击</small><b id="lg-st-combo">${e.bestCombo}</b></div>
        <div class="lg-stat"><small>最快通关</small><b id="lg-st-fast">${formatLegacySec(e.fastestClearSec)}</b></div>
      </div>

      <div class="lg-chronicle">
        <div class="lg-ch-title">功勋战纪（最高分 ${e.bestScore}）</div>
        ${e.chronicle.length
          ? e.chronicle.map(c => `<div class="lg-ch-row"><b>第 ${c.clearNo} 胜</b><span>${escapeHtml(c.mode)}</span><span>评级 <b>${escapeHtml(c.grade)}</b></span><span>击杀 ${c.kills}</span><span>连击 ${c.maxCombo}</span><span>得分 ${c.score}</span><span style="margin-left:auto;color:#93a8c4">${formatLegacySec(c.runSec)}</span></div>`).join("")
          : `<div class="lg-ch-empty">暂无通关记录。携带「${escapeHtml(w.name)}」完成战役通关后，每次胜利战绩都将自动铭刻在此。</div>`}
      </div>`;

    $("lg-status").textContent = this._lastMsg || (e.unlocked ? `正在检视功勋名刃「${dispName}」，可随时修改命名与刻字。` : `携带「${w.name}」通关一次即可解锁命名与刻字。`);
  }
}
