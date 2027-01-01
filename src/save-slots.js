// 五个存档位。正在玩的那一档还放在原来的键里，别处的代码不用知道有几档；没在玩的几档各收成一包，换档时整包对调。
// 换完要马上重载页面，每个系统才会从新的一档读起。这个文件不引别的东西：开机时要赶在所有系统读档之前先跑（save-slots-boot.js）
export const SLOTS = 5;
export const ACTIVE_KEY = "starblade@active";
const MOVING_KEY = "starblade@moving", TRASH_KEY = "starblade@trash"; // 换到一半的记号；刚删掉的那一档
const boxKey = n => `starblade@slot/${n}`;
const OWN_KEY = /^starblade_[a-z0-9_]{1,60}$/;
// 几档共用的：画质音量键位、录像开关、错误日志这些只跟这台电脑有关的。没写在这里的一律归各自的档，漏写也不会串
const SHARED = new Set(["starblade_settings_v1", "starblade_loudness_preset_v1", "starblade_reverb_space_v1", "starblade_auto_clip", "starblade_era", "starblade_error_log_v1", "starblade_feel_lab_export_v1", "starblade_input_latency_visible_v1", "starblade_labs"]);

const belongs = key => !!key && OWN_KEY.test(key) && !SHARED.has(key);
const inRange = n => Number.isInteger(n) && n >= 1 && n <= SLOTS;
const slots = () => Array.from({ length: SLOTS }, (_, i) => i + 1);

export function activeSlot(storage = localStorage) {
  const n = Number(storage.getItem(ACTIVE_KEY));
  return inRange(n) ? n : 1; // 以前的玩家没有这个键，他的存档就是 1 号位
}

function live(storage) {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(belongs);
  return Object.fromEntries(keys.map(key => [key, storage.getItem(key)]));
}
const pack = (entries, more = {}) => JSON.stringify({ ...more, at: Date.now(), entries });
function unpack(raw) {
  try {
    const box = JSON.parse(raw), entries = box?.entries;
    const sound = entries && typeof entries === "object" && Object.entries(entries).every(([key, value]) => belongs(key) && typeof value === "string");
    return sound ? box : null;
  } catch { return null; }
}
function put(storage, key, value) { if (value === null) storage.removeItem(key); else storage.setItem(key, value); }
function replaceLive(storage, next) {
  for (const key of Object.keys(live(storage))) if (!(key in next)) storage.removeItem(key);
  for (const [key, value] of Object.entries(next)) storage.setItem(key, value);
}

/** 某一档的全部内容。空位是 {}，坏了读不出来是 null */
export function entriesOf(n, storage = localStorage) {
  if (n === activeSlot(storage)) return live(storage);
  const raw = storage.getItem(boxKey(n));
  return raw === null ? {} : unpack(raw)?.entries ?? null;
}
/** 除了正在玩的，还有哪几个位子没开过冒险 */
export const spareSlots = (storage = localStorage) => slots().filter(n => n !== activeSlot(storage) && isEmpty(n, storage));
const isEmpty = (n, storage) => { const entries = entriesOf(n, storage); return !!entries && !("starblade_adventure_v1" in entries); };
/** 第一个没开过冒险的位子，都满了是 0 */
export const firstEmpty = (storage = localStorage) => slots().find(n => isEmpty(n, storage)) ?? 0;

/**
 * 换到第 to 档。fresh 是在那里开新档。哪一步写不进去就原样退回再抛出错误。
 * @param {number} to
 * @param {{ fresh?: boolean, seed?: Record<string, string> }} [options] seed 是新档一开始就要有的键
 */
export function switchSlot(to, { fresh = false, seed = {} } = {}, storage = localStorage) {
  if (!inRange(to)) throw Error("没有这个存档位");
  const from = activeSlot(storage);
  if (to === from && !fresh) return;
  const next = fresh ? seed : unpack(storage.getItem(boxKey(to)))?.entries;
  if (!next) throw Error("这一档读不出来，没有换过去");
  const before = live(storage), held = [ACTIVE_KEY, MOVING_KEY, boxKey(from), boxKey(to)].map(key => [key, storage.getItem(key)]);
  try {
    if (to !== from) storage.setItem(boxKey(from), pack(before)); // 先把现在这档收好，再动原来的键
    storage.setItem(MOVING_KEY, String(from));
    replaceLive(storage, next);
    storage.setItem(ACTIVE_KEY, String(to));
    storage.removeItem(MOVING_KEY);
    storage.removeItem(boxKey(to)); // 已经摊开在原来的键里，不占两份地方
  } catch (error) {
    replaceLive(storage, before);
    for (const [key, value] of held) put(storage, key, value);
    throw error;
  }
}

/**
 * 把几份进度各放进一个空位，正在玩的这档和有人的位子都不碰。有一份写不进去，前面放好的也拿走，再抛出错误。
 * @param {{ n: number, entries: Record<string, string> }[]} list
 */
export function fillSlots(list, storage = localStorage) {
  const spare = spareSlots(storage), held = list.map(({ n }) => [boxKey(n), storage.getItem(boxKey(n))]);
  if (new Set(list.map(o => o.n)).size < list.length || list.some(({ n }) => !spare.includes(n))) throw Error("这个位子有人了");
  try {
    for (const { n, entries } of list) storage.setItem(boxKey(n), pack(Object.fromEntries(Object.entries(entries).filter(([key]) => belongs(key))))); // 画质、音量是几档共用的，不带进来
  } catch (error) {
    for (const [key, value] of held) put(storage, key, value);
    throw error;
  }
}

/** 上次换到一半就断了（关机、浏览器崩溃）：退回换之前的那一档。开机时最先跑 */
export function recoverSwitch(storage = localStorage) {
  const from = Number(storage.getItem(MOVING_KEY));
  if (!inRange(from)) return false;
  const box = unpack(storage.getItem(boxKey(from)));
  if (box) {
    replaceLive(storage, box.entries);
    storage.setItem(ACTIVE_KEY, String(from));
    storage.removeItem(boxKey(from));
  }
  storage.removeItem(MOVING_KEY);
  return !!box;
}

/** 删掉一档，留一次反悔的机会。删的是正在玩的这档时，调用的人要接着重载 */
export function deleteSlot(n, storage = localStorage) {
  const entries = entriesOf(n, storage);
  storage.setItem(TRASH_KEY, pack(entries ?? {}, { slot: n }));
  if (n === activeSlot(storage)) replaceLive(storage, {});
  else storage.removeItem(boxKey(n));
}

/** 刚删掉的那一档 { slot, at, entries }，没有就是 null */
export const trashed = (storage = localStorage) => unpack(storage.getItem(TRASH_KEY));

/** 把刚删的放回去。原来的位子有人了就放到第一个空位。返回放到了几号，没地方放是 0 */
export function undoDelete(storage = localStorage) {
  const box = trashed(storage);
  if (!box) return 0;
  const n = isEmpty(box.slot, storage) ? box.slot : firstEmpty(storage);
  if (!n) return 0;
  if (n === activeSlot(storage)) replaceLive(storage, box.entries);
  else storage.setItem(boxKey(n), pack(box.entries));
  storage.removeItem(TRASH_KEY);
  return n;
}

/** 换完档、重载之前，这一页谁都不许再写，不然旧档的东西会盖到新档上 */
export function sealStorage() { Storage.prototype.setItem = Storage.prototype.removeItem = () => {}; }
