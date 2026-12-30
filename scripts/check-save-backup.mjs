// 存档备份：导出带上全部进度，换一台电脑导入后原样恢复；坏文件、空间不够时现有进度一点不变；旧格式的备份也认。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-save-backup.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
const errors = [];
// 每次都是一台新电脑
async function computer(seed = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true }), page = await context.newPage();
  page.setDefaultTimeout(40000);
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(entries => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); } }, seed);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await ready(page);
  return page;
}
const ready = page => page.waitForFunction(() => window.__STARBLADE_HUB__ && window.__STARBLADE_COMPANION__);
// 刚打开时各系统还在补写默认值，等半秒没有变化再读
const stored = page => page.evaluate(async () => {
  const read = () => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith("starblade_")).sort().map(k => [k, localStorage.getItem(k)]));
  for (let last = ""; ;) { const now = JSON.stringify(read()); if (now === last) return read(); last = now; await new Promise(r => setTimeout(r, 500)); }
});
// 点一下页面会开始放音乐、记下听过的曲子，那不算进度
const progress = s => [s.starblade_adventure_v1, s.starblade_adventure_backup, s.starblade_weapon_mastery_v1, JSON.parse(s.starblade_save).data.techTree];
const tools = page => page.evaluate(() => { const hub = window.__STARBLADE_HUB__; hub.toggle(true); for (const tab of document.querySelectorAll("[data-tab]")) { tab.click(); if (document.getElementById("sbx-export-save")) return true; } return false; });
const adventure = { lesson: "done", introSeen: true, met: true, ch1Plan: 2, ch1Step: 6, keys: ["harbor"], seals: [], been: ["city"], shrine: "harbor", clock: 1980 };
try {
  // 1) 导出：主线、兵器熟练度、打造这些都要在文件里
  const from = await computer({ starblade_adventure_v1: JSON.stringify(adventure), starblade_weapon_mastery_v1: JSON.stringify({ probe: 7 }), starblade_error_log_v1: "[]" });
  assert.ok(await tools(from), "找不到导出按钮");
  const [download] = await Promise.all([from.waitForEvent("download"), from.click("#sbx-export-save")]);
  const text = fs.readFileSync(await download.path(), "utf8"), file = JSON.parse(text);
  assert.equal(JSON.parse(file.entries.starblade_adventure_v1).ch1Step, 6, "导出的存档里没有主线进度");
  assert.ok(file.entries.starblade_weapon_mastery_v1, "没有兵器熟练度");
  assert.equal("starblade_error_log_v1" in file.entries, false, "错误日志不该带走");

  // 2) 新电脑导入：先说清楚会换掉什么，确认后才换，然后标题页显示那份进度
  const to = await computer({ starblade_adventure_v1: JSON.stringify({ ...adventure, ch1Step: 1, keys: [], clock: 60 }) });
  const importFile = async (page, content) => { await tools(page); const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.click("#sbx-import-save")]); await chooser.setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(content) }); };
  const before = await stored(to);
  await importFile(to, text);
  await to.waitForSelector("#sbx-import-yes");
  assert.match(await to.textContent("#sbx-import-ask"), /33 分钟/, "没有说明要换成哪份进度");
  assert.deepEqual(progress(await stored(to)), progress(before), "还没确认就动了存档");
  await to.click("#sbx-import-no"); assert.equal(await to.locator("#sbx-import-yes").count(), 0);
  await importFile(to, text);
  await Promise.all([to.waitForNavigation(), to.click("#sbx-import-yes")]); await ready(to);
  let now = await stored(to);
  assert.equal(JSON.parse(now.starblade_adventure_v1).ch1Step, 6); assert.equal(JSON.parse(now.starblade_weapon_mastery_v1).probe, 7);
  assert.equal(JSON.parse(now.starblade_adventure_backup).ch1Step, 1, "原来的主线进度没有留一份备份");
  assert.match(await to.textContent("#title-progress"), /33 分钟/);
  // 正在城里玩的时候导入，离开页面不会把旧进度写回来
  await to.click("#btn-adventure"); await to.waitForFunction(() => window.__STARBLADE__.world?.map); await to.evaluate(() => { window.__STARBLADE__.world.save.ch1Step = 9; });
  await importFile(to, text); await Promise.all([to.waitForNavigation(), to.click("#sbx-import-yes")]); await ready(to);
  assert.equal(JSON.parse((await stored(to)).starblade_adventure_v1).ch1Step, 6, "离开页面时旧进度又写回来了");

  // 3) 坏文件：说人话，什么都不动
  now = await stored(to);
  const bad = { "不是存档": "hello", "别的 JSON": '{"a":1}', "被截断": text.slice(0, -40), "被改过": text.replace(/\\"ch1Step\\":6/, '\\"ch1Step\\":9'), "混进别的键": JSON.stringify({ ...file, entries: { ...file.entries, evil: "x" } }), "更新的版本": JSON.stringify({ ...file, version: 99 }) };
  for (const [name, content] of Object.entries(bad)) {
    const said = await to.evaluate(async content => { const { readBackup } = await import("/src/save-backup.js"); try { readBackup(content); return null; } catch (e) { return e.message; } }, content);
    assert.ok(said && /[\u4e00-\u9fa5]/.test(said), `${name}：没有拦住或没说人话（${said}）`);
  }
  await importFile(to, "hello"); await to.waitForTimeout(200);
  assert.equal(await to.locator("#sbx-import-yes").count(), 0); assert.deepEqual(progress(await stored(to)), progress(now), "坏文件改动了存档");

  // 4) 写到一半空间不够：全部还原
  const undone = await to.evaluate(async content => {
    const { readBackup, restoreBackup } = await import("/src/save-backup.js"), data = new Map([["starblade_adventure_v1", '{"ch1Step":3}'], ["starblade_quests_v1", "{}"], ["other_app", "keep"]]); let left = 2;
    const storage = { get length() { return data.size; }, key: i => [...data.keys()][i] ?? null, getItem: k => data.get(k) ?? null, removeItem: k => void data.delete(k), setItem(k, v) { if (left-- === 0) throw new DOMException("满了", "QuotaExceededError"); data.set(k, String(v)); } };
    let failed = false; try { restoreBackup(readBackup(content), storage); } catch { failed = true; } return { failed, data: Object.fromEntries(data) };
  }, text);
  assert.deepEqual(undone, { failed: true, data: { starblade_adventure_v1: '{"ch1Step":3}', starblade_quests_v1: "{}", other_app: "keep" } });

  // 5) 以前导出的旧格式：能带的带上，主线不受影响
  const old = await computer({ starblade_adventure_v1: JSON.stringify(adventure) });
  await importFile(old, JSON.stringify({ format: "starblade_backup_v2", meta: { shards: 4321 }, skins: null, drones: null, mutators: [], bossRush: null }));
  await Promise.all([old.waitForNavigation(), old.click("#sbx-import-yes")]); await ready(old);
  assert.equal(await old.evaluate(() => window.__STARBLADE__.meta.data.shards), 4321); assert.equal(JSON.parse((await stored(old)).starblade_adventure_v1).ch1Step, 6);
  assert.deepEqual(errors, []);
  console.log(`存档备份检查通过：${Object.keys(file.entries).length} 份数据全部带走，坏文件和空间不够都不动现有进度`);
} finally { await browser.close(); server.close(); }
