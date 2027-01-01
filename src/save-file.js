// 把全部进度下载成一个文件，或者选一个文件读进来。桌面版走系统的保存、打开窗口
import { createBackup, localDay } from "./save-backup.js";

/** 返回存到了哪里（给玩家看的一句话），取消了就是空字串。backup 不写就是正在玩的这档，tag 写进文件名 */
export async function downloadSave(backup = createBackup(), tag = "") {
  const payload = JSON.stringify(backup);
  if (window.starbladeDesktop?.exportSave) {
    const res = await window.starbladeDesktop.exportSave(payload);
    return res?.ok ? res.filePath : "";
  }
  const name = `starblade-save-${tag ? `${tag}-` : ""}${localDay(new Date())}.json`;
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([payload], { type: "application/json" })), download: name });
  link.click();
  URL.revokeObjectURL(link.href);
  return `浏览器的下载文件夹，${name}`;
}

/** 返回文件内容，取消了是 null */
export async function pickSaveFile() {
  if (window.starbladeDesktop?.importSave) {
    const res = await window.starbladeDesktop.importSave();
    return res?.ok ? res.content : null;
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement("input"), { type: "file", accept: ".json,application/json" });
    input.addEventListener("change", async () => resolve(await input.files?.[0]?.text() ?? null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
