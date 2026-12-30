// 网页版首次升级时空档开局。已进过新版的玩家保留进度，桌面版和本地开发不迁移。
import { ADVENTURE_SAVE_KEY } from "./crafting.js";
import { ADVENTURE_BACKUP_KEY, describeProgress } from "./title-progress.js";
import { isSound } from "./save-history.js";

const ERA_KEY = "starblade_era", ERA = "2";
const LOCAL = /^(127\.0\.0\.1|localhost)$/;
// 标题页已经留了另一份旧档时单独收好升级前的主档，不占用三份自动备份。
export const PRE_UPDATE_KEY = "starblade_adventure_pre_update";

export function startNewEra(storage = localStorage, host = location.hostname) {
  if (LOCAL.test(host) || globalThis.starbladeDesktop?.isDesktop) return false;
  try {
    if (storage.getItem(ERA_KEY) === ERA) return false;
    const raw = storage.getItem(ADVENTURE_SAVE_KEY);
    // 坏档交给存档管理恢复，不能移走后被当成新玩家。
    const moved = isSound(raw) && !!describeProgress(JSON.parse(raw));
    if (moved) {
      const backup = storage.getItem(ADVENTURE_BACKUP_KEY);
      const key = backup === null || backup === raw ? ADVENTURE_BACKUP_KEY : PRE_UPDATE_KEY;
      const previous = storage.getItem(key);
      if (previous !== null && previous !== raw) return false;
      if (previous === null) storage.setItem(key, raw);
      if (storage.getItem(key) !== raw || storage.getItem(ADVENTURE_SAVE_KEY) !== raw) return false;
    }
    // 先写版本号，空间不足或中断也不会删掉唯一的主档，重试可复用已写好的备份。
    storage.setItem(ERA_KEY, ERA);
    if (storage.getItem(ERA_KEY) !== ERA) return false;
    if (moved) storage.removeItem(ADVENTURE_SAVE_KEY);
    return moved;
  } catch (error) {
    console.warn("旧进度没能收进备份，保持原样", error);
    return false;
  }
}
