// 标题页的「存档管理」：看现在的进度，下载、导入，恢复最近三份自动备份。
// 冒险存档读坏时，点「进入裂渊城」会先到这里选一份，没选之前不碰原来的存档
import { ADVENTURE_SAVE_KEY } from "./crafting.js";
import { describeProgress } from "./title-progress.js";
import { progressOf, createBackup, readBackup, restoreBackup } from "./save-backup.js";
import { downloadSave, pickSaveFile } from "./save-file.js";
import { PRE_UPDATE_KEY } from "./new-era.js";
import { findBroken, isSound, keepCopy, readHistory, restoreCopy } from "./save-history.js";
import { levelOf } from "./world/level.js";

const byId = id => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const when = at => { const d = new Date(at), two = n => String(n).padStart(2, "0"); return `${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };

function describe(raw) {
  const save = JSON.parse(raw), progress = describeProgress(save);
  return progress && Number.isFinite(save.xp) ? `${progress} · ${levelOf(save.xp)} 级` : progress;
}

export class SaveManager {
  constructor(game, getAdventure) {
    this.game = game;
    this.getAdventure = getAdventure;
    this.overlay = byId("saves-overlay");
    byId("btn-saves").addEventListener("click", () => this.open());
    byId("btn-saves-close").addEventListener("click", () => this.close());
    window.addEventListener("keydown", e => this._onKey(e), true);
    if (this.broken) this.open();
  }

  get broken() { return findBroken(); }
  get isOpen() { return !this.overlay.classList.contains("hidden"); }

  open() {
    this.message = "";
    this.asking = null;
    this.render();
    this.overlay.classList.remove("hidden");
    byId("title-overlay").inert = true;
    this.overlay.querySelector("button.saves-main:enabled")?.focus({ preventScroll: true });
  }

  close() {
    this.overlay.classList.add("hidden");
    byId("title-overlay").inert = false;
    byId("btn-saves").focus({ preventScroll: true });
  }

  render() {
    const broken = this.broken, raw = broken ? null : localStorage.getItem(ADVENTURE_SAVE_KEY), now = raw && describe(raw), saved = raw && JSON.parse(raw).savedAt;
    byId("saves-now").textContent = broken ? "上次的冒险存档坏了，读不出来。选一份恢复，或者重新开始。坏掉的那份会另外留着，不会删。" :
      now ? `现在的进度：${now}${saved ? `，${when(saved)} 保存` : ""}` : "这个浏览器里还没有冒险进度。";
    byId("saves-now").classList.toggle("warn", broken);
    const prior = localStorage.getItem(PRE_UPDATE_KEY);
    const hasPrior = prior !== raw && isSound(prior);
    const copies = readHistory().filter(o => o.raw !== raw && o.raw !== prior);
    if (hasPrior) copies.unshift({ raw: prior, label: "升级前的进度" });
    const rescue = broken && copies.length > 0; // 坏了又有备份时，主按钮是「恢复」
    byId("saves-actions").replaceChildren(
      el("button", { type: "button", id: "btn-saves-play", className: rescue ? "" : "saves-main", textContent: broken ? "重新开始" : now ? "继续" : "新建冒险", onclick: () => (broken ? this._ask("重新开始？会从开场放起。坏掉的那份另外留着，星尘和涂装不受影响。", "重新开始", () => this._reload(() => localStorage.removeItem(ADVENTURE_SAVE_KEY))) : this._play()) }),
      el("button", { type: "button", id: "btn-saves-download", textContent: "下载到本地", disabled: broken, onclick: () => this._download() }),
      el("button", { type: "button", id: "btn-saves-import", textContent: "从本地导入", onclick: () => this._import() }),
    );
    byId("saves-copies").replaceChildren(...copies.map((copy, i) => el("li", {},
      el("span", { textContent: `${copy.label || when(copy.at)}　${describe(copy.raw) || "刚开始"}${copy.who ? ` · ${copy.who}` : ""}` }),
      el("button", { type: "button", className: rescue && i === 0 ? "saves-main" : "", textContent: "恢复", onclick: () => this._ask(`换成${copy.label || when(copy.at) + " 的进度"}（${describe(copy.raw) || "刚开始"}）？${now ? `现在的进度（${now}）会留在这个列表里，可以再换回来。` : ""}`, "换成这份", () => this._reload(() => restoreCopy(copy, { who: this._who() }))) }))));
    byId("saves-copies-title").textContent = hasPrior ? "升级前的进度与自动备份" : copies.length ? "自动留的备份" : "还没有自动备份。有进展时会自己留，最多三份。";
    byId("saves-message").textContent = this.message;
    const ask = byId("saves-ask");
    ask.classList.toggle("hidden", !this.asking);
    ask.replaceChildren(...(this.asking ? [
      el("p", { textContent: this.asking.text }),
      el("button", { type: "button", id: "btn-saves-yes", textContent: this.asking.yes, onclick: this.asking.act }),
      el("button", { type: "button", id: "btn-saves-no", className: "saves-main", textContent: "先不要", onclick: () => { this.asking = null; this.render(); } }),
    ] : []));
  }

  _who() { return byId("title-hero-name")?.textContent || ""; }
  _say(text) { this.message = text; this.asking = null; this.render(); }
  _ask(text, yes, act) { this.message = ""; this.asking = { text, yes, act }; this.render(); byId("btn-saves-no").focus(); }
  _play() { this.close(); byId("btn-adventure").click(); }

  async _download() {
    const where = await downloadSave();
    if (where) this._say(`已经下载到${where}`);
  }

  async _import() {
    const text = await pickSaveFile();
    if (text === null) return;
    let backup;
    try { backup = readBackup(text); } catch (error) { this._say(`没有导入：${error.message}`); return; }
    const mine = this.broken ? "" : progressOf(createBackup().entries), day = backup.savedAt.slice(0, 10), incoming = backup.entries ? progressOf(backup.entries) || "还没开始" : "只有科技树、涂装和伴侣机";
    this._ask(`这份文件${day ? `是 ${day} 下载的，` : ""}进度：${incoming}。导入后会换掉这个浏览器里的主线、星尘、兵器熟练度和涂装。${mine ? `现在的主线（${mine}）会留一份备份；想把其他的也留下，先点「先不要」再下载一份。` : ""}`, "换成这份", () => this._reload(() => {
      const raw = localStorage.getItem(ADVENTURE_SAVE_KEY);
      if (raw) keepCopy(raw, { who: this._who(), force: true });
      restoreBackup(backup);
    }));
  }

  // 改完存档要重新载入，每个系统才会从新的进度读起。写不进去就说清楚什么都没变
  _reload(change) {
    try { change(); } catch (error) { console.error("存档没有换成", error); this._say("没有换成：浏览器空间不够。现有进度没有变。"); return; }
    this.getAdventure()?.abandon();
    location.reload();
  }

  _onKey(e) {
    if (!this.isOpen) return;
    if (e.code === "Tab") {
      const buttons = [...this.overlay.querySelectorAll("button:enabled")].filter(b => b.getClientRects().length), at = buttons.indexOf(document.activeElement);
      e.preventDefault();
      buttons[(at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
    } else if (e.code === "Escape") {
      e.preventDefault();
      if (this.asking) { this.asking = null; this.render(); } else this.close();
    }
    e.stopImmediatePropagation(); // 回车只按到选中的按钮，不会顺手进游戏
  }
}
