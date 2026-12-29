// 标题页的版本号与更新提示（src/update-notice.js）。
//   node --test scripts/check-update-notice.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { describeUpdate, watchUpdates } from "../src/update-notice.js";

const element = () => {
  const el = { textContent: "", hidden: true, disabled: false, clicks: [] };
  el.classList = { toggle: (name, on) => { assert.equal(name, "hidden"); el.hidden = on; } };
  el.addEventListener = (type, fn) => { assert.equal(type, "click"); el.clicks.push(fn); };
  el.click = () => { if (!el.disabled) el.clicks.forEach(fn => fn()); };
  return el;
};
const settle = () => new Promise(r => setImmediate(r));

test("每种状态说人话，只有真的能换时才能点", () => {
  assert.equal(describeUpdate({ version: "5.0.0" }), null);
  assert.deepEqual(describeUpdate({ version: "5.0.0", next: { version: "5.0.1" } }), { text: "新版 v5.0.1 已就绪，点这里换上", ready: true });
  assert.deepEqual(describeUpdate({ version: "5.0.0", next: { version: "5.0.0" } }), { text: "新版已就绪，点这里换上", ready: true });
  assert.deepEqual(describeUpdate({ version: "5.0.0", app: "6.0.0" }), { text: "新程序 v6.0.0 已下载，退出游戏时自动安装", ready: false });
  assert.deepEqual(describeUpdate({ version: "5.0.0", blocked: true }), { text: "把游戏移到「应用程序」文件夹，才能自动更新", ready: false });
  assert.deepEqual(describeUpdate({ version: "5.0.0", failed: "6.0.0" }), { text: "新程序 v6.0.0 没有装上，请到 ensis.pages.dev 重新下载安装", ready: false });
  assert.equal(describeUpdate({ version: "5.0.0", next: { version: "5.0.1" }, app: "6.0.0", blocked: true }).ready, true, "能马上换的先说");
});

test("桌面版：外壳说有新版就提示，点了才换", async () => {
  const version = element(), notice = element();
  let tell, applied = 0;
  watchUpdates({ version, notice, desktop: { onUpdate: fn => { tell = fn; }, applyUpdate: () => { applied++; } } });
  tell({ version: "5.0.0" });
  assert.equal(version.textContent, "版本 v5.0.0");
  assert.equal(notice.hidden, true);
  tell({ version: "5.0.0", next: { version: "5.0.1" } });
  assert.equal(notice.hidden, false);
  assert.equal(notice.disabled, false);
  notice.click();
  assert.equal(applied, 1);
  tell({ version: "5.0.1", next: null, app: "6.0.0" });
  assert.equal(version.textContent, "版本 v5.0.1");
  assert.equal(notice.disabled, true);
  notice.click();
  assert.equal(applied, 1, "提示文字不能点");
  tell({ version: "7.0.0", local: true });
  assert.equal(version.textContent, "版本 v7.0.0 · 本机项目");
});

test("旧外壳没有更新接口时照常启动", () => {
  const version = element(), notice = element();
  watchUpdates({ version, notice, desktop: { isDesktop: true } });
  assert.equal(notice.hidden, true);
});

function web(versions) {
  const version = element(), notice = element(), reloads = [];
  let poll, reads = 0;
  watchUpdates({
    version, notice, desktop: null,
    read: async () => { reads++; const v = versions.shift(); if (v instanceof Error) throw v; return v; },
    every: fn => { poll = fn; }, reload: () => reloads.push(1),
  });
  return { version, notice, reloads, poll: async () => { poll?.(); await settle(); }, reads: () => reads, polling: () => !!poll };
}

test("网页版：线上换了新版才提示，点了刷新", async () => {
  const w = web([{ version: "5.0.0", starbladeBuild: 100 }, { version: "5.0.0", starbladeBuild: 100 }, Error("offline"), null, { version: "5.0.1", starbladeBuild: 200 }]);
  await settle();
  assert.equal(w.version.textContent, "版本 v5.0.0");
  for (let i = 0; i < 3; i++) { await w.poll(); assert.equal(w.notice.hidden, true, "没变、断网、读不到都不提示"); }
  await w.poll();
  assert.equal(w.notice.hidden, false);
  assert.equal(w.notice.textContent, "新版 v5.0.1 已就绪，点这里换上");
  w.notice.click();
  assert.equal(w.reloads.length, 1);
});

test("网页版：线上退回旧版时不催人刷新", async () => {
  const w = web([{ version: "5.0.1", starbladeBuild: 200 }, { version: "5.0.0", starbladeBuild: 100 }]);
  await settle(); await w.poll();
  assert.equal(w.notice.hidden, true);
});

test("本机开发服务器只显示版本，不轮询", async () => {
  const w = web([{ version: "5.0.0" }]);
  await settle();
  assert.equal(w.version.textContent, "版本 v5.0.0");
  assert.equal(w.polling(), false);
  assert.equal(w.reads(), 1);
});
