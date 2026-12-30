// 冒险存档的自动备份：有进展时、或者隔十分钟留一份，只留最近三份。
// 存档读坏了不能当成新档：先放到一边，让玩家选一份恢复（见 save-manager.js）
import { ADVENTURE_SAVE_KEY } from "./crafting.js";

export const HISTORY_KEY = "starblade_adventure_history", BROKEN_KEY = "starblade_adventure_broken";
export const KEEP = 3;
const SPACING = 10 * 60 * 1000;

function parse(raw) { try { return JSON.parse(raw); } catch { return null; } }
const milestone = save => [save.ch1Step || 0, (save.keys || []).length, (save.seals || []).length, !!save.done].join();

/** 这份存档能不能用：是完整的 JSON，要紧的几项没有变样 */
export function isSound(raw) {
  const save = parse(raw);
  if (!save || typeof save !== "object" || Array.isArray(save)) return false;
  return Array.isArray(save.keys ?? []) && Array.isArray(save.seals ?? []) && typeof (save.ch1Step ?? 0) === "number";
}

/** 最近的几份，新的在前。读不出来的不列 */
export function readHistory(storage = localStorage) {
  const list = parse(storage.getItem(HISTORY_KEY) ?? "[]");
  return Array.isArray(list) ? list.filter(o => o && typeof o.raw === "string" && Number.isFinite(o.at) && isSound(o.raw)).slice(0, KEEP) : [];
}

const write = (list, storage) => storage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, KEEP)));

/** 该留的时候留一份；force 是不管隔了多久都留。返回有没有留 */
export function keepCopy(raw, { who = "", now = Date.now(), force = false } = {}, storage = localStorage) {
  if (!isSound(raw)) return false;
  const list = readHistory(storage), last = list[0];
  if (list.some(o => o.raw === raw)) return false;
  if (last && !force && now - last.at < SPACING && milestone(parse(last.raw)) === milestone(parse(raw))) return false;
  try { write([{ at: now, who, raw }, ...list], storage); return true; }
  catch (error) { console.warn("自动备份没有留成", error); return false; }
}

/** 空间不够时让出最旧的一份，最后一份不让。返回有没有让出来 */
export function dropOldest(storage = localStorage) {
  const list = readHistory(storage);
  if (list.length < 2) return false;
  write(list.slice(0, -1), storage);
  return true;
}

/** 现在的冒险存档是不是坏了。坏的先抄一份放到一边，原件不动 */
export function findBroken(storage = localStorage) {
  const raw = storage.getItem(ADVENTURE_SAVE_KEY);
  if (raw === null || isSound(raw)) return false;
  try { storage.setItem(BROKEN_KEY, raw); } catch { /* 原件还在，抄不了也不要紧 */ }
  return true;
}

/** 换上备份里的一份。现在这份还好的话先留下来，随时能换回去；中途写不进去就还原再抛出错误 */
export function restoreCopy(copy, { who = "", now = Date.now() } = {}, storage = localStorage) {
  const mine = storage.getItem(ADVENTURE_SAVE_KEY), before = storage.getItem(HISTORY_KEY), rest = readHistory(storage).filter(o => o.raw !== copy.raw && o.raw !== mine);
  try {
    write(isSound(mine) ? [{ at: now, who, raw: mine }, ...rest] : rest, storage);
    storage.setItem(ADVENTURE_SAVE_KEY, copy.raw);
  } catch (error) {
    if (before === null) storage.removeItem(HISTORY_KEY); else storage.setItem(HISTORY_KEY, before);
    throw error;
  }
}
