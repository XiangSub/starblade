// 标题页的「存档管理」：看现在的进度，下载、导入，恢复最近三份自动备份。
// 冒险存档读坏时，点「进入裂渊城」会先到这里选一份，没选之前不碰原来的存档
import { ADVENTURE_SAVE_KEY } from "./crafting.js";
import { describeProgress } from "./title-progress.js";
import { progressOf, createBackup, createFullBackup, localDay, readBackup, restoreBackup } from "./save-backup.js";
import { downloadSave, pickSaveFile } from "./save-file.js";
import { PRE_UPDATE_KEY } from "./new-era.js";
import { activeSlot, fillSlots, sealStorage, spareSlots, switchSlot } from "./save-slots.js";
import { slotCards } from "./slot-cards.js";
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
  // openSlots：打开五个存档位那一页
  constructor(game, getAdventure, openSlots) {
    Object.assign(this, { game, getAdventure, openSlots });
    this.overlay = byId("saves-overlay");
    byId("btn-saves").addEventListener("click", () => this.open());
    byId("btn-saves-close").addEventListener("click", () => this.close());
    window.addEventListener("keydown", e => this._onKey(e), true);
    if (this.broken) this.open();
  }

  get broken() { return findBroken(); }
  get usedSlots() { return slotCards().filter(o => o.state === "used").length; }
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
      el("button", { type: "button", id: "btn-saves-slots", textContent: "读取存档", onclick: () => { this.close(); this.openSlots(); } }),
      el("button", { type: "button", id: "btn-saves-download", textContent: "下载到本地", disabled: broken, onclick: () => this._download() }),
      ...(this.usedSlots > 1 ? [el("button", { type: "button", id: "btn-saves-download-all", textContent: `${this.usedSlots} 档一起下载`, onclick: () => this._downloadAll() })] : []),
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
      ...this.asking.ways.map(({ id, text, main, act }) => el("button", { type: "button", id, className: main ? "saves-main" : "", textContent: text, onclick: act })),
      el("button", { type: "button", id: "btn-saves-no", className: this.asking.ways.some(o => o.main) ? "" : "saves-main", textContent: "先不要", onclick: () => { this.asking = null; this.render(); } }),
    ] : []));
  }

  _who() { return byId("title-hero-name")?.textContent || ""; }
  _say(text) { this.message = text; this.asking = null; this.render(); }
  _ask(text, yes, act) { this._offer(text, [{ id: "btn-saves-yes", text: yes, act }]); }
  // ways：几个可以选的做法，main 是不会弄丢东西的那个，光标先停在它上面；没有就停在「先不要」
  _offer(text, ways) { this.message = ""; this.asking = { text, ways }; this.render(); byId(ways.find(o => o.main)?.id || "btn-saves-no").focus(); }
  _play() { this.close(); byId("btn-adventure").click(); }

  async _download() {
    const where = await downloadSave();
    if (where) this._say(`已经下载到${where}`);
  }

  async _downloadAll() {
    const where = await downloadSave(createFullBackup(), "all");
    if (where) this._say(`${this.usedSlots} 档一起下载到${where}`);
  }

  async _import() {
    const text = await pickSaveFile();
    if (text === null) return;
    let backup;
    try { backup = readBackup(text); } catch (error) { this._say(`没有导入：${error.message}`); return; }
    const day = localDay(backup.savedAt), from = `这份文件${day ? `是 ${day} 下载的，` : ""}`;
    if (backup.slots) this._offerSet(from, backup.slots); else this._offerOne(from, backup);
  }

  // 单独一档：有空位就放空位，不碰现在这档；要换掉现在这档得另外点
  _offerOne(from, backup) {
    const mine = this.broken ? "" : progressOf(createBackup().entries), incoming = backup.entries ? progressOf(backup.entries) || "还没开始" : "只有科技树、涂装和伴侣机", spare = backup.entries && (mine || this.broken) ? spareSlots()[0] : 0;
    const swap = { id: "btn-saves-yes", text: mine ? "换掉现在这档" : "放进现在这档", act: () => this._reload(() => { this._keepMine(); restoreBackup(backup); }) };
    const place = spare && { id: "btn-saves-place", text: `放进 ${spare} 号位`, main: true, act: () => this._place([{ n: spare, entries: backup.entries }]) };
    const full = !spare && mine && backup.entries ? "另外几个位子都有人，只能换掉现在这档。" : "";
    this._offer(`${from}进度：${incoming}。${place ? `${spare} 号位空着，放那里不会动现在这档。` : full}${mine ? `${place ? "也可以换掉现在这档：" : ""}会换掉主线、星尘、兵器熟练度和涂装，只有主线（${mine}）留一份备份，想全留下就先下载。` : ""}`, [place, swap].filter(Boolean));
  }

  // 几档一起的：一份一个空位，按原来的顺序放。空位不够就先放得下的那几份
  _offerSet(from, saves) {
    const spare = spareSlots(), here = !this.broken && !progressOf(createBackup().entries) ? [activeSlot()] : [], room = [...here, ...spare], put = saves.slice(0, room.length), names = saves.map(o => progressOf(o.entries) || "刚开始");
    const list = names.map((name, i) => `${i + 1}. ${name}`).join("　");
    if (!put.length) { this._say(`没有导入：里面有 ${saves.length} 档，可是五个位子都满了。先删掉一档再来。`); return; }
    this._offer(`${from}里面有 ${saves.length} 档：${list}。${put.length < saves.length ? `空位只有 ${put.length} 个，先放前 ${put.length} 档。` : `正好放进 ${put.map((_, i) => room[i]).join("、")} 号位。`}有人的位子都不动。`,
      [{ id: "btn-saves-place", text: put.length < saves.length ? `放前 ${put.length} 档` : `${saves.length} 档都放进去`, main: true, act: () => this._place(put.map((o, i) => ({ n: room[i], entries: o.entries }))) }]);
  }

  // 放进空位。现在这档本来就是空的，那一份直接摊开来用，要重新载入
  _place(list) {
    const here = list.find(o => o.n === activeSlot()), others = list.filter(o => o !== here);
    if (here) { this._reload(() => { fillSlots(others); restoreBackup({ entries: here.entries }); }); return; }
    try { fillSlots(others); } catch (error) { console.error("没有放进空位", error); this._say("没有导入：浏览器空间不够。现有进度没有变。"); return; }
    const [{ n }] = others, where = others.map(o => o.n).join("、");
    if (others.length > 1) { this._say(`放进 ${where} 号位了。点「读取存档」就能换过去。`); return; }
    this._offer(`放进 ${n} 号位了，现在这档没有动。现在就换过去玩吗？`, [{ id: "btn-saves-switch", text: `换到 ${n} 号位`, main: true, act: () => this._reload(() => switchSlot(n)) }]);
  }

  _keepMine() {
    const raw = localStorage.getItem(ADVENTURE_SAVE_KEY);
    if (raw) keepCopy(raw, { who: this._who(), force: true });
  }

  // 改完存档要重新载入，每个系统才会从新的进度读起。写不进去就说清楚什么都没变
  _reload(change) {
    try { change(); } catch (error) { console.error("存档没有换成", error); this._say("没有换成：浏览器空间不够。现有进度没有变。"); return; }
    this.getAdventure()?.abandon();
    sealStorage(); // 重载之前这一页不许再写，不然旧的会盖到新的上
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
