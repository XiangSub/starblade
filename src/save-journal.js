// 一笔买卖要改好几份存档（星尘在科技树那份，东西在冒险那份）：要么全都存进去，要么一份都不动。
// 动手之前先把原样记在 JOURNAL_KEY 里；存到一半关掉游戏，下次打开时照着退回去
export const JOURNAL_KEY = "starblade_tx";
const COVERED = ["starblade_save", "starblade_save_backup", "starblade_save_v2", "starblade_skins_v1", "starblade_drones_v1", "starblade_adventure_v1"];

function undo(before, storage) {
  for (const [key, raw] of before) {
    if (raw === null) storage.removeItem(key);
    else if (storage.getItem(key) !== raw) storage.setItem(key, raw);
  }
  storage.removeItem(JOURNAL_KEY);
}

/** 执行 write；它抛出错误就把几份存档都退回原样。返回有没有全部存进去 */
export function writeTogether(write, storage = localStorage) {
  let before = null;
  try {
    before = COVERED.map(key => [key, storage.getItem(key)]);
    storage.setItem(JOURNAL_KEY, JSON.stringify(before));
    write();
    storage.removeItem(JOURNAL_KEY);
    return true;
  } catch (error) {
    console.warn("这一笔没有存进去，退回原样", error);
    try { if (before) undo(before, storage); }
    catch (failed) { console.error("退回原样时又出错", failed); storage.removeItem(JOURNAL_KEY); /* 留着的话，下次打开会把之后存好的进度也退回去 */ }
    return false;
  }
}

/** 游戏一打开就调用，要早于任何人读存档。返回有没有退回过 */
export function recoverInterrupted(storage = globalThis.localStorage) {
  if (!storage) return false; // 不在浏览器里（跑检查时）
  try {
    const raw = storage.getItem(JOURNAL_KEY);
    if (raw === null) return false;
    let before = null;
    try { before = JSON.parse(raw); } catch { /* 记到一半就断了，存档还没动过 */ }
    const sound = Array.isArray(before) && before.every(o => Array.isArray(o) && COVERED.includes(o[0]) && (o[1] === null || typeof o[1] === "string"));
    if (sound) undo(before, storage); else storage.removeItem(JOURNAL_KEY);
    return sound;
  } catch (error) {
    console.error("上次没存完的一笔退不回去", error);
    return false;
  }
}
