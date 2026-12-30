// 标题页主按钮下面那一行：上次玩到哪、从头开始、换回备份。旧进度只挪到备份，不直接删
import { ADVENTURE_SAVE_KEY } from "./crafting.js";
import { migrateStep, STEP_IDS } from "./world/chapter-ids.js";
import { playTimeText } from "./world/ending.js";
import { SEALS_FOR_THRONE } from "./world/seal-route.js";

export const ADVENTURE_BACKUP_KEY = "starblade_adventure_backup";
const KEYS_IN_CITY = 4;

const readRaw = key => localStorage.getItem(key);
const put = (key, raw) => (raw === null ? localStorage.removeItem(key) : localStorage.setItem(key, raw));
function progressOf(raw) {
  try { return describeProgress(JSON.parse(raw)); }
  catch { return ""; }
}

// 教学和绑定第一个存档点之前，第一章的步数都还是零。
export function describeProgress(save) {
  if (!save || typeof save !== "object" || Array.isArray(save)) return "";
  const keys = Array.isArray(save.keys) ? save.keys.length : 0;
  const seals = Array.isArray(save.seals) ? save.seals.length : 0;
  // 标题和备份预览使用进城读档时的同一套步骤换算，不提前改写旧存档。
  const step = migrateStep(save);
  let place;
  if (save.done) place = "主线已完成";
  else if (save.lesson === "on") place = save.introSeen ? "雨港训练" : "雨港开场";
  else if (!keys && !seals && !step && !save.introSeen && !save.met && !save.ch1Done && !save.shrine) return "";
  else if (keys >= KEYS_IN_CITY || seals) place = `封印 ${seals}/${SEALS_FOR_THRONE}`;
  else if (save.ch1Done || step === STEP_IDS.length) place = `钥匙 ${keys}/${KEYS_IN_CITY}`;
  else place = `第一章 第 ${step + 1} 步`;
  if (!Number.isFinite(save.clock) || save.clock <= 0) return place;
  return save.clock < 60 ? `${place}，已玩不到 1 分钟` : `${place}，已玩 ${playTimeText(save.clock)}`;
}

export class TitleProgress {
  constructor(game, getAdventure) {
    this.getAdventure = getAdventure;
    this.row = document.getElementById("title-progress");
    this.label = document.getElementById("title-progress-text");
    this.restart = document.getElementById("btn-start-over");
    this.swap = document.getElementById("btn-swap-save");
    this.dialog = document.getElementById("start-over-overlay");
    this.detail = document.getElementById("start-over-detail");
    this.dialog.setAttribute("role", "dialog");
    this.dialog.setAttribute("aria-modal", "true");
    this.dialog.setAttribute("aria-describedby", this.detail.id);
    const heading = this.dialog.querySelector(".up-title");
    heading.id = "start-over-title";
    this.dialog.setAttribute("aria-labelledby", heading.id);
    this.title = document.getElementById("title-overlay");
    this.restart.addEventListener("click", () => this.ask());
    this.swap.addEventListener("click", () => this.exchange());
    document.getElementById("btn-start-over-no").addEventListener("click", () => this.dismiss());
    document.getElementById("btn-start-over-yes").addEventListener("click", () => this.startOver());
    window.addEventListener("keydown", e => {
      if (!this.asking) return;
      if (e.code === "Tab") {
        e.preventDefault();
        const no = document.getElementById("btn-start-over-no");
        const yes = document.getElementById("btn-start-over-yes");
        (document.activeElement === no ? yes : no).focus();
      }
      e.stopImmediatePropagation(); // 回车只按到选中的按钮，不会顺手进游戏
      if (e.code === "Escape") { e.preventDefault(); this.dismiss(); }
    }, true);
    game.events.on("title", () => queueMicrotask(() => this.refresh())); // 等冒险那边先存好档
    this.refresh();
  }

  get asking() { return !this.dialog.classList.contains("hidden"); }

  refresh() {
    try {
      this.currentRaw = readRaw(ADVENTURE_SAVE_KEY);
      this.backupRaw = readRaw(ADVENTURE_BACKUP_KEY);
    } catch {
      this.row.classList.add("hidden");
      return;
    }
    const now = progressOf(this.currentRaw), backup = progressOf(this.backupRaw);
    this.label.textContent = now ? `上次玩到：${now}` : "";
    this.restart.classList.toggle("hidden", !now);
    this.swap.textContent = `换回之前的进度（${backup}）`;
    this.swap.classList.toggle("hidden", !backup);
    this.row.classList.toggle("hidden", !now && !backup);
  }

  ask() {
    this.refresh();
    const now = progressOf(this.currentRaw), backup = progressOf(this.backupRaw);
    if (!now || this.row.classList.contains("hidden")) return;
    this.detail.textContent = `现在的进度（${now}）会收进备份，标题页可以随时换回来。星尘、兵器和涂装都不受影响。${backup ? `之前那份备份（${backup}）会被换掉。` : ""}`;
    this.title.inert = true;
    this.dialog.classList.remove("hidden");
    document.getElementById("btn-start-over-no").focus();
  }

  dismiss() {
    this.dialog.classList.add("hidden");
    this.title.inert = false;
    this.restart.focus();
  }

  startOver() { if (this.asking) this._replace(null); }
  exchange() { if (progressOf(this.backupRaw)) this._replace(this.backupRaw); }

  // 确认时仍须是先前展示的两份存档。另一窗口更新过就先刷新提示。
  _replace(next) {
    if (this.leaving) return;
    const now = this.currentRaw, backup = this.backupRaw;
    let wroteBackup = false;
    try {
      if (readRaw(ADVENTURE_SAVE_KEY) !== now || readRaw(ADVENTURE_BACKUP_KEY) !== backup) {
        this.dismiss();
        this.refresh();
        this.label.textContent = "进度已更新，请重新确认。" + this.label.textContent;
        return;
      }
      put(ADVENTURE_BACKUP_KEY, now);
      wroteBackup = true;
      put(ADVENTURE_SAVE_KEY, next);
    } catch {
      // localStorage 单次写入是原子的。只需撤销已经成功的第一步。
      this.dismiss();
      try {
        if (wroteBackup) put(ADVENTURE_BACKUP_KEY, backup);
        this.label.textContent = "无法写入存档，进度没有变";
      } catch {
        this.label.textContent = "当前进度没有变，备份恢复失败。请检查可用存储空间。";
      }
      return;
    }
    this.leaving = true;
    this.getAdventure()?.abandon(); // 离开页面时会自动存档，别把旧进度写回来
    location.reload();
  }
}
