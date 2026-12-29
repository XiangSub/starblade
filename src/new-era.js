// 新手开局整个重做过（2026-12-29）。以前装过旧版的电脑，第一次打开新版时从头开始：
// 旧进度挪进备份，标题页随时能换回来。本机开发（127.0.0.1）不受影响
import { ADVENTURE_SAVE_KEY } from "./crafting.js";
import { ADVENTURE_BACKUP_KEY, describeProgress } from "./title-progress.js";

const ERA_KEY = "starblade_era", ERA = "2";
const LOCAL = /^(127\.0\.0\.1|localhost)$/;

export function startNewEra(storage = localStorage, host = location.hostname) {
  if (LOCAL.test(host) || storage.getItem(ERA_KEY) === ERA) return false;
  try {
    const raw = storage.getItem(ADVENTURE_SAVE_KEY);
    let old = null;
    try { old = JSON.parse(raw || "null"); } catch { /* 坏存档也照样收进备份 */ }
    const moved = !!raw && (!old || !!describeProgress(old));
    if (moved) { storage.setItem(ADVENTURE_BACKUP_KEY, raw); storage.removeItem(ADVENTURE_SAVE_KEY); }
    storage.setItem(ERA_KEY, ERA);
    return moved;
  } catch (error) {
    console.error("旧进度没能收进备份，保持原样", error);
    return false;
  }
}
