// 标题页角色下面那一行：上次玩到哪、换回更新前收进备份的进度。开新的一局在 new-game.js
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
    this.swap = document.getElementById("btn-swap-save");
    this.swap.addEventListener("click", () => this.exchange());
    game.events.on("title", () => queueMicrotask(() => this.refresh())); // 等冒险那边先存好档
    this.refresh();
  }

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
    this.swap.textContent = `换回之前的进度（${backup}）`;
    this.swap.classList.toggle("hidden", !backup);
    this.row.classList.toggle("hidden", !now && !backup);
  }

  exchange() { if (progressOf(this.backupRaw)) this._replace(this.backupRaw); }

  // 确认时仍须是先前展示的两份存档。另一窗口更新过就先刷新提示。
  _replace(next) {
    if (this.leaving) return;
    const now = this.currentRaw, backup = this.backupRaw;
    let wroteBackup = false;
    try {
      if (readRaw(ADVENTURE_SAVE_KEY) !== now || readRaw(ADVENTURE_BACKUP_KEY) !== backup) {
        this.refresh();
        this.label.textContent = "进度已更新，请重新确认。" + this.label.textContent;
        return;
      }
      put(ADVENTURE_BACKUP_KEY, now);
      wroteBackup = true;
      put(ADVENTURE_SAVE_KEY, next);
    } catch {
      // localStorage 单次写入是原子的。只需撤销已经成功的第一步。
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
