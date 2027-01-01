// 存档备份：把这台电脑上的全部进度装进一个文件，换电脑、从网页版搬到桌面版时原样恢复。
// 以前的备份只带科技树、涂装等五样，主线、兵器熟练度、打造、远征都没有带走。
import { ADVENTURE_SAVE_KEY } from "./crafting.js";
import { ADVENTURE_BACKUP_KEY, describeProgress } from "./title-progress.js";
import { SLOTS, activeSlot, entriesOf } from "./save-slots.js";
import { fnv1a, unifiedSave } from "./unified-save.js";

const FORMAT = "starblade-backup", VERSION = 3, OLD_FORMAT = "starblade_backup_v2";
const ALL_FORMAT = "starblade-backup-all", ALL_VERSION = 1; // 几档一起的
const OWN_KEY = /^starblade_[a-z0-9_]{1,60}$/;
// 只跟这台电脑有关，或者能从别的数据重新得到的，不带走也不清掉
const STAYS_HERE = new Set(["starblade_era", "starblade_tx", "starblade_adventure_history", "starblade_adventure_broken", "starblade_save_backup", "starblade_error_log_v1", "starblade_feel_lab_export_v1", "starblade_input_latency_visible_v1"]);
const MAX_CHARACTERS = 4_500_000; // 浏览器给每个网站大约 5 MB

/** 玩家当地的日期，2027-01-01 这样。at 是时间或者文件里存的那一串；读不出来就是空字串 */
export function localDay(at) {
  const d = new Date(at), two = n => String(n).padStart(2, "0");
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

const isRecord = value => !!value && typeof value === "object" && !Array.isArray(value);
const travels = key => OWN_KEY.test(key) && !STAYS_HERE.has(key);
const checksum = entries => fnv1a(JSON.stringify(Object.keys(entries).sort().map(key => [key, entries[key]])));
function parse(raw) { try { return JSON.parse(raw); } catch { return null; } }

function collect(storage) {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(key => key && travels(key));
  return Object.fromEntries(keys.map(key => [key, storage.getItem(key)]));
}

/** 主线进度的一句话说明，没有进度时返回空字串 */
export function progressOf(entries) { return describeProgress(parse(entries[ADVENTURE_SAVE_KEY] ?? "null")); }

/**
 * @param {Storage} [storage]
 * @returns {{ format: string, version: number, savedAt: string, checksum: string, entries: Record<string, string> }}
 */
export function createBackup(storage = localStorage) { return wrap(collect(storage)); }
const wrap = entries => ({ format: FORMAT, version: VERSION, savedAt: new Date().toISOString(), checksum: checksum(entries), entries });
const packable = entries => Object.fromEntries(Object.entries(entries || {}).filter(([key]) => travels(key)));
const hasAdventure = entries => ADVENTURE_SAVE_KEY in entries;

/** 单独一档的备份。不用先换过去 */
export const createSlotBackup = (n, storage = localStorage) => (n === activeSlot(storage) ? createBackup(storage) : wrap(packable(entriesOf(n, storage))));

/** 开过冒险的每一档，一起装进一个文件 */
export function createFullBackup(storage = localStorage) {
  const slots = Array.from({ length: SLOTS }, (_, i) => ({ slot: i + 1, entries: packable(entriesOf(i + 1, storage)) })).filter(o => hasAdventure(o.entries));
  return { format: ALL_FORMAT, version: ALL_VERSION, savedAt: new Date().toISOString(), checksum: sumOf(slots), slots };
}
const sumOf = slots => fnv1a(JSON.stringify(slots.map(o => [o.slot, checksum(o.entries)])));
const isSoundSet = entries => isRecord(entries) && Object.entries(entries).every(([key, value]) => travels(key) && typeof value === "string");
const sizeOf = entries => Object.entries(entries).reduce((sum, [key, value]) => sum + key.length + value.length, 0);

function readFullBackup({ version, slots, checksum: sum, savedAt }) {
  if (!(version <= ALL_VERSION)) throw Error("这份存档来自更新的版本，先更新游戏再导入");
  const sound = Array.isArray(slots) && slots.length > 0 && slots.length <= SLOTS && slots.every(o => isRecord(o) && isSoundSet(o.entries) && hasAdventure(o.entries));
  if (!sound || slots.reduce((all, o) => all + sizeOf(o.entries), 0) > MAX_CHARACTERS || sum !== sumOf(slots)) throw Error("存档文件已经损坏或被改动过，没有导入");
  return { savedAt: String(savedAt || ""), slots: slots.map(({ slot, entries }) => ({ slot, entries })) };
}

/**
 * 检查一份备份文件。有问题就抛出能直接给玩家看的话。
 * @param {string} text
 * @returns {{ savedAt: string, entries?: Record<string, string>, sections?: Record<string, unknown>, slots?: { slot: number, entries: Record<string, string> }[] }}
 */
export function readBackup(text) {
  const file = text.length <= MAX_CHARACTERS * 2 ? parse(text) : null;
  if (!isRecord(file)) throw Error("这不是星刃裂渊的存档文件，或者文件没有下载完整");
  if (file.format === OLD_FORMAT) return readOldBackup(file);
  if (file.format === ALL_FORMAT) return readFullBackup(file);
  if (file.format !== FORMAT || !isRecord(file.entries)) throw Error("这不是星刃裂渊的存档文件");
  if (!(file.version <= VERSION)) throw Error("这份存档来自更新的版本，先更新游戏再导入");
  const sound = isSoundSet(file.entries) && sizeOf(file.entries) <= MAX_CHARACTERS;
  if (!sound || file.checksum !== checksum(file.entries)) throw Error("存档文件已经损坏或被改动过，没有导入");
  return { savedAt: String(file.savedAt || ""), entries: file.entries };
}

// 2026 年底以前导出的格式，只有这五样
function readOldBackup({ exportedAt, meta, skins, drones, mutators, bossRush }) {
  const sections = Object.fromEntries(Object.entries({ techTree: meta, skins, companion: drones, mutators, bossRush }).filter(([, value]) => value));
  if (!Object.keys(sections).length) throw Error("这份旧存档里没有可以恢复的内容");
  return { savedAt: String(exportedAt || ""), sections };
}

/**
 * 换上备份里的进度。现在的主线进度会留在标题页的备份里；中途写不进去就全部还原再抛出错误。
 * 换完要重新载入页面，每个系统才会从新的进度读起。
 */
export function restoreBackup({ entries, sections }, storage = localStorage) {
  if (sections) {
    for (const [name, value] of Object.entries(sections)) unifiedSave.writeSection(name, value, { source: "import" });
    return;
  }
  if (!isRecord(entries)) throw Error("这份不是单独一档的存档"); // 几档一起的走 fillSlots
  const before = collect(storage), mine = progressOf(before) && before[ADVENTURE_SAVE_KEY];
  const next = mine ? { ...entries, [ADVENTURE_BACKUP_KEY]: mine } : entries;
  const replace = (from, to) => {
    for (const key of Object.keys(from)) storage.removeItem(key);
    for (const [key, value] of Object.entries(to)) storage.setItem(key, value);
  };
  try {
    replace(before, next);
  } catch (error) {
    replace(collect(storage), before);
    throw error;
  }
}
