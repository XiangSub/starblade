// 标题页写明上次玩到哪；「从头开始」要先确认，旧进度收进备份，还能换回来。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-start-over.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14939", shots = process.env.SHOTS;
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
const SAVE = "starblade_adventure_v1", BACKUP = "starblade_adventure_backup";
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.setDefaultTimeout(20000);
  page.on("pageerror", e => errors.push(e.message));
  const ready = () => page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  const read = () => page.evaluate(([save, backup]) => {
    const row = document.getElementById("title-progress"), box = row.getBoundingClientRect(), get = key => JSON.parse(localStorage.getItem(key) || "null");
    return { shown: !row.classList.contains("hidden"), text: row.innerText.replace(/\s+/g, " ").trim(), inside: box.bottom <= innerHeight && box.right <= innerWidth, save: get(save), backup: get(backup), asking: !document.getElementById("start-over-overlay").classList.contains("hidden") };
  }, [SAVE, BACKUP]);
  await page.goto(`http://127.0.0.1:${port}/`); await ready();
  assert.equal((await read()).shown, false, "没玩过的人看到了进度行");

  // 还没拿钥匙或推进主线时，也能重看开场。确认框的 Tab 不会掉回主菜单。
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.lesson.active);
  await page.evaluate(() => window.__STARBLADE__.world.guide.skipIntro());
  await page.keyboard.press("KeyP");
  await page.click("#btn-home-pause");
  assert.match((await read()).text, /雨港训练.*从头开始/);
  await page.click("#btn-start-over");
  for (const key of ["Tab", "Shift+Tab", "Shift+Tab", "Tab"]) {
    await page.keyboard.press(key);
    assert.ok(await page.locator("#start-over-overlay button:focus").count());
  }
  await page.keyboard.press("Escape");
  assert.ok(await page.locator("#btn-start-over:focus").count());
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.lesson.active);
  await page.evaluate(() => {
    const g = window.__STARBLADE__;
    g.world.lesson.finish();
    g.returnToTitle();
  });
  assert.match((await read()).text, /第一章 第 1 步.*从头开始/);
  // 另一窗口写入新的备份后，原来的确认决定不应再生效。
  await page.click("#btn-start-over");
  await page.evaluate(k => localStorage.setItem(k, JSON.stringify({ ch1Step: 6 })), BACKUP);
  await page.click("#btn-start-over-yes");
  const changed = await read();
  assert.equal(changed.backup.ch1Step, 6);
  assert.equal(changed.save.lesson, "done");
  assert.match(changed.text, /重新确认/);
  // 对调时的第二次写入失败，原备份仍能恢复。当前进度不做多余的回写。
  await page.evaluate(k => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === k) throw new DOMException("写入失败", "QuotaExceededError");
      return original.call(this, key, value);
    };
    window.__restoreStorage = () => { Storage.prototype.setItem = original; };
  }, SAVE);
  await page.click("#btn-swap-save");
  const denied = await read();
  assert.deepEqual(denied.save, changed.save);
  assert.deepEqual(denied.backup, changed.backup);
  assert.match(denied.text, /进度没有变/);
  await page.evaluate(key => { window.__restoreStorage(); localStorage.removeItem(key); }, BACKUP);

  // 真的玩一小会儿再回标题：进度行要跟着更新
  const old = { introSeen: true, met: true, ch1Done: true, keys: ["harbor", "market", "forge", "ice"], seals: ["metro", "wreck", "garden"], been: ["city"], shrine: "harbor", clock: 1920 };
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [SAVE, old]);
  await page.reload(); await ready();
  let s = await read();
  assert.ok(s.shown && s.inside); assert.match(s.text, /封印 3 ?\/ ?8/); assert.match(s.text, /32 分钟/); assert.match(s.text, /从头开始/);
  if (shots) await page.screenshot({ path: `${shots}/title-progress.png` });
  await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.guide?.objective);
  await page.evaluate(() => { const g = window.__STARBLADE__; g.world.save.seals.push("park"); g.returnToTitle(); });
  assert.match((await read()).text, /封印 4 ?\/ ?8/, "回到标题后进度行没更新");

  // 先问一句；取消和回车都不会误删
  await page.click("#btn-start-over"); s = await read(); assert.ok(s.asking, "没有先确认");
  if (shots) await page.screenshot({ path: `${shots}/start-over.png` });
  await page.keyboard.press("Escape"); s = await read(); assert.ok(!s.asking && s.save.seals.length === 4, "ESC 没有取消");
  await page.click("#btn-start-over"); await page.keyboard.press("Enter"); s = await read(); assert.equal(s.save.seals.length, 4, "手快按回车就把进度清了");
  if (!s.asking) await page.click("#btn-start-over");
  // 存储写不进去：两份都要原样留着，之后照常存档
  await page.evaluate(() => { const real = Storage.prototype.setItem; let left = 1; Storage.prototype.setItem = function (key, value) { if (key === "starblade_adventure_backup" && left-- > 0) throw new DOMException("满了", "QuotaExceededError"); return real.call(this, key, value); }; window.__restoreStorage = () => { Storage.prototype.setItem = real; }; });
  await page.click("#btn-start-over-yes"); await page.waitForTimeout(150); s = await read();
  assert.equal(s.save.seals.length, 4, "写入失败时丢了进度"); assert.equal(s.backup, null); assert.match(s.text, /进度没有变/); await page.evaluate(() => window.__restoreStorage());
  await page.click("#btn-start-over");
  await Promise.all([page.waitForNavigation(), page.evaluate(() => { const yes = document.getElementById("btn-start-over-yes"); yes.click(); yes.click(); yes.click(); })]); await ready(); // 手快连点
  s = await read(); assert.equal(s.save, null, "新的一局还带着旧进度"); assert.equal(s.backup.seals.length, 4, "旧进度没有备份"); assert.match(s.text, /换回.*封印 4 ?\/ ?8/);
  await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.guide);
  assert.ok(await page.evaluate(() => { const w = window.__STARBLADE__.world; return w.guide.introActive && w.save.keys.length === 0 && w.save.clock < 1; }), "从头开始没有从开场放起");

  // 换回来：新局打了一段以后也还能换，两份对调，都不丢
  await page.evaluate(() => { const g = window.__STARBLADE__; (g.world.guide.skipIntro(), g.world.lesson.finish()); g.world.save.ch1Step = 2; g.returnToTitle(); });
  assert.match((await read()).text, /第一章 第 3 步.*换回.*封印 4 ?\/ ?8/, "新局有进度以后，就找不到换回的按钮了");
  await Promise.all([page.waitForNavigation(), page.click("#btn-swap-save")]); await ready();
  s = await read(); assert.equal(s.save.seals.length, 4, "没有换回旧进度"); assert.equal(s.backup.ch1Step, 2, "换回来以后新局丢了");

  // 旧版第 4 步是阿洛，新版是第 5 步。预览与进城应一致，且预览不能写回存档。
  await page.evaluate(([key, backup]) => {
    localStorage.setItem(key, JSON.stringify({ ch1Step: 3, introSeen: true, lesson: "done", keys: ["harbor"] }));
    localStorage.setItem(backup, JSON.stringify({ ch1Step: 9, keys: ["harbor", "market"] }));
  }, [SAVE, BACKUP]);
  await page.reload(); await ready();
  const legacy = await read();
  assert.match(legacy.text, /第一章 第 5 步.*换回.*第一章 第 16 步/);
  assert.equal(legacy.save.ch1Step, 3);
  assert.equal(legacy.backup.ch1Step, 9);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.story?.current);
  assert.equal(await page.evaluate(() => window.__STARBLADE__.world.story.current.id), "luo");
  await page.evaluate(() => window.__STARBLADE__.returnToTitle());
  assert.match((await read()).text, /第一章 第 5 步/);

  // 存档坏了也打得开标题
  await page.evaluate(key => localStorage.setItem(key, "{坏了"), SAVE); await page.reload(); await ready();
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById("btn-adventure")).visibility), "visible");
  assert.deepEqual(errors, [], errors.join("\n"));
  console.log("从头开始检查通过：进度行正确，先确认再开新局，旧进度有备份、能换回来。");
} finally {
  await browser?.close();
  server.kill();
}
