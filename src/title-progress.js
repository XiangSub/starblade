// 标题页主按钮下面那一行：上次玩到哪、从头开始、换回备份。旧进度只挪到备份，不直接删
import { ADVENTURE_SAVE_KEY } from "./crafting.js";
import { playTimeText } from "./world/ending.js";
import { SEALS_FOR_THRONE } from "./world/seal-route.js";

export const ADVENTURE_BACKUP_KEY = "starblade_adventure_backup";
const KEYS_IN_CITY = 4;

const readRaw = key => localStorage.getItem(key);
const put = (key, raw) => (raw === null ? localStorage.removeItem(key) : localStorage.setItem(key, raw));
function readSave(key) {
  try { const save = JSON.parse(readRaw(key) || "null"); return save && typeof save === "object" ? save : null; }
  catch { return null; } // 坏存档当作没有，标题页照样打得开
}

// 没有进度时返回空字串
export function describeProgress(save) {
  const keys = save?.keys?.length || 0, seals = save?.seals?.length || 0, step = save?.ch1Step || 0;
  if (!save || (!keys && !step)) return "";
  const place = save.done ? "主线已完成" : !save.ch1Done && keys < KEYS_IN_CITY ? `第一章 第 ${step + 1} 步` : keys < KEYS_IN_CITY ? `钥匙 ${keys}/${KEYS_IN_CITY}` : `封印 ${seals}/${SEALS_FOR_THRONE}`;
  return save.clock > 0 ? `${place}，已玩 ${playTimeText(save.clock)}` : place;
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
    this.restart.addEventListener("click", () => this.ask());
    this.swap.addEventListener("click", () => this.exchange());
    document.getElementById("btn-start-over-no").addEventListener("click", () => this.dismiss());
    document.getElementById("btn-start-over-yes").addEventListener("click", () => this.startOver());
    window.addEventListener("keydown", e => {
      if (!this.asking || e.code === "Tab") return;
      e.stopImmediatePropagation(); // 回车只按到选中的按钮，不会顺手进游戏
      if (e.code === "Escape") { e.preventDefault(); this.dismiss(); }
    }, true);
    game.events.on("title", () => queueMicrotask(() => this.refresh())); // 等冒险那边先存好档
    this.refresh();
  }

  get asking() { return !this.dialog.classList.contains("hidden"); }

  refresh() {
    const now = describeProgress(readSave(ADVENTURE_SAVE_KEY)), backup = describeProgress(readSave(ADVENTURE_BACKUP_KEY));
    this.label.textContent = now ? `上次玩到：${now}` : "";
    this.restart.classList.toggle("hidden", !now);
    this.swap.textContent = `换回之前的进度（${backup}）`;
    this.swap.classList.toggle("hidden", !backup);
    this.row.classList.toggle("hidden", !now && !backup);
  }

  ask() {
    const now = describeProgress(readSave(ADVENTURE_SAVE_KEY)), backup = describeProgress(readSave(ADVENTURE_BACKUP_KEY));
    this.detail.textContent = `现在的进度（${now}）会收进备份，标题页可以随时换回来。星尘、兵器和涂装都不受影响。${backup ? `之前那份备份（${backup}）会被换掉。` : ""}`;
    this.dialog.classList.remove("hidden");
    document.getElementById("btn-start-over-no").focus();
  }

  dismiss() { this.dialog.classList.add("hidden"); this.restart.focus(); }

  startOver() { this._replace(null); }
  exchange() { this._replace(readRaw(ADVENTURE_BACKUP_KEY)); }

  // 现在的进度挪进备份，next 换成当前进度。写不进去就全部还原，绝不会两份都没了
  _replace(next) {
    const now = readRaw(ADVENTURE_SAVE_KEY), backup = readRaw(ADVENTURE_BACKUP_KEY);
    if (this.leaving || now === null && next === null) return; // 页面重新载入之前还点得到按钮，第二下不算
    try { put(ADVENTURE_BACKUP_KEY, now); put(ADVENTURE_SAVE_KEY, next); }
    catch (error) {
      console.error("换存档失败，已还原", error);
      put(ADVENTURE_BACKUP_KEY, backup); put(ADVENTURE_SAVE_KEY, now);
      this.dismiss();
      this.label.textContent = "存储空间不够，没有换成，进度没有变";
      return;
    }
    this.leaving = true;
    this.getAdventure()?.abandon(); // 离开页面时会自动存档，别把旧进度写回来
    location.reload(); // 让每个系统都从新存档读起
  }
}
