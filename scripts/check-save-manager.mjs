// 存档管理：自动留最近三份；存档读坏时先让玩家选，不会当成新档盖掉；标题页能下载、导入、恢复
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-save-manager.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), SAVE = "starblade_adventure_v1", shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const ready = page => page.waitForFunction(() => window.__STARBLADE_COMPANION__);
const computer = async (entries = {}, { now, ...where } = {}) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true, ...where })).newPage(); if (now) await page.clock.setFixedTime(now); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(8000);
  await page.goto(url); await page.evaluate(o => { localStorage.clear(); for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, entries); await page.reload(); await ready(page); return page;
};
const text = (page, id) => page.textContent(id), stored = page => page.evaluate(k => localStorage.getItem(k), SAVE), copies = page => page.locator("#saves-copies li").allTextContents();
const save = (step, more = {}) => JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: step, xp: 200, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600, ...more });
try {
  // 一、空档
  let page = await computer(); await page.click("#btn-saves"); assert.match(await text(page, "#saves-now"), /还没有冒险进度/); assert.equal(await text(page, "#btn-saves-play"), "新建冒险"); assert.deepEqual(await copies(page), []); assert.match(await text(page, ".saves-note"), /清理网站数据/);
  await page.keyboard.press("Escape"); assert.ok(await page.locator("#saves-overlay").isHidden()); assert.ok(await page.locator("#btn-saves:focus").count(), "关掉以后焦点没有回到菜单"); await page.close();

  // 二、边玩边留：有进展才留，只留三份；小改动不留
  page = await computer({ [SAVE]: save(3) }); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world; g._loop = () => {}; for (const step of [4, 5, 6, 7]) { w.save.ch1Step = step; w._persist(); w.save.falls++; w._persist(); } g.returnToTitle(); });
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("starblade_adventure_history")).map(o => [JSON.parse(o.raw).ch1Step, o.who])); assert.deepEqual(kept.map(o => o[0]), [7, 6, 5]); assert.ok(kept[0][1], "没有记下是哪个角色");
  await page.click("#btn-saves"); assert.match(await text(page, "#saves-now"), /第 8 步.*级.*保存/); let list = await copies(page); assert.ok(list.length >= 2 && /第 7 步/.test(list.at(-2)), list.join("|"));
  if (shots) await page.screenshot({ path: `${shots}/存档管理.png` });
  // 恢复旧的一份：先问；现在这份留在列表里
  const before = await stored(page); await page.locator("#saves-copies li", { hasText: "第 6 步" }).locator("button").click(); assert.match(await text(page, "#saves-ask"), /第 6 步.*现在的进度（.*第 8 步/); assert.equal(await stored(page), before, "还没确认就换了"); await page.click("#btn-saves-no"); assert.ok(await page.locator("#saves-ask").isHidden());
  await page.locator("#saves-copies li", { hasText: "第 6 步" }).locator("button").click(); if (shots) await page.screenshot({ path: `${shots}/存档管理-确认.png` }); await Promise.all([page.waitForNavigation(), page.click("#btn-saves-yes")]); await ready(page);
  assert.equal(JSON.parse(await stored(page)).ch1Step, 5); await page.click("#btn-saves"); list = await copies(page); assert.ok(list.some(o => /第 8 步/.test(o)), `换掉的那份找不回来：${list}`);

  // 三、下载，再到另一台电脑的空档里导入
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#btn-saves-download")]), file = fs.readFileSync(await download.path(), "utf8"); assert.match(download.suggestedFilename(), /^starblade-save-.*\.json$/); await page.waitForFunction(() => /已经下载到/.test(document.getElementById("saves-message").textContent)); assert.equal(Object.keys(JSON.parse(file).entries).some(k => /history|broken|_tx/.test(k)), false, "自动备份不该跟着文件走"); await page.close();
  const pick = async (page, content) => { const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.click("#btn-saves-import")]); await chooser.setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(content) }); };
  page = await computer({ [SAVE]: save(9) }); await page.click("#btn-saves"); await pick(page, "hello"); await page.waitForFunction(() => /没有导入/.test(document.getElementById("saves-message").textContent)); await pick(page, file); await page.waitForSelector("#btn-saves-yes"); assert.match(await text(page, "#saves-ask"), /第 6 步.*会换掉.*主线、星尘.*第 10 步/);
  await Promise.all([page.waitForNavigation(), page.click("#btn-saves-yes")]); await ready(page); assert.equal(JSON.parse(await stored(page)).ch1Step, 5); await page.click("#btn-saves"); assert.ok((await copies(page)).some(o => /第 10 步/.test(o)), "导入前的进度没有留下"); await page.close();

  // 四、存档读坏：打开就说清楚，不进游戏、不盖掉；能恢复，也能重新开始
  const good = save(6, { keys: ["harbor"] }), history = JSON.stringify([{ at: Date.now() - 6e5, who: "霜月影", raw: good }, { at: 5, who: "x", raw: "{坏了" }]);
  for (const bad of [good.slice(0, -30), "[]", '{"keys":"x"}']) {
    page = await computer({ [SAVE]: bad, starblade_adventure_history: history }); assert.ok(await page.locator("#saves-overlay").isVisible(), "存档坏了却没有告诉玩家"); assert.match(await text(page, "#saves-now"), /读不出来/); assert.deepEqual((await copies(page)).length, 1, "坏的备份也列出来了"); assert.match((await copies(page))[0], /第 7 步.*霜月影/); assert.equal(await page.evaluate(() => document.activeElement.textContent), "恢复", "手快按回车会变成重新开始");
    if (shots && bad === "[]") await page.screenshot({ path: `${shots}/存档坏了.png` });
    await page.keyboard.press("Escape"); await page.click("#btn-adventure"); assert.ok(await page.locator("#saves-overlay").isVisible()); assert.equal(await page.evaluate(() => !!window.__STARBLADE__.world), false, "存档坏了还是进了游戏"); assert.equal(await stored(page), bad, "坏档被盖掉了"); assert.equal(await page.evaluate(() => localStorage.getItem("starblade_adventure_broken")), bad);
    await page.locator("#saves-copies button").click(); await Promise.all([page.waitForNavigation(), page.click("#btn-saves-yes")]); await ready(page); assert.equal(await stored(page), good); assert.ok(await page.locator("#saves-overlay").isHidden()); await page.close();
  }
  page = await computer({ [SAVE]: "{坏了" }); await page.click("#btn-saves-play"); await Promise.all([page.waitForNavigation(), page.click("#btn-saves-yes")]); await ready(page); assert.equal(await stored(page), null); assert.equal(await page.evaluate(() => localStorage.getItem("starblade_adventure_broken")), "{坏了", "重新开始时把坏档扔了"); await page.close();

  // 五、旧格式：换成新格式之前先留一份原样的
  const old = JSON.stringify({ ch1Step: 4, introSeen: true, lesson: "done", keys: ["harbor"], met: true }); page = await computer({ [SAVE]: old }); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map); await page.evaluate(() => { window.__STARBLADE__.world._persist(); });
  assert.ok((await page.evaluate(() => JSON.parse(localStorage.getItem("starblade_adventure_history")).map(o => o.raw))).includes(old), "更新存档格式之前没有留下原档");
  // 六、空间不够：先让出旧备份，主线照样存得进去
  const room = await page.evaluate(() => { const w = window.__STARBLADE__.world, put = Storage.prototype.setItem; window.__STARBLADE__._loop = () => {}; for (const step of [6, 7, 8]) { w.save.ch1Step = step; w._persist(); } const had = JSON.parse(localStorage.getItem("starblade_adventure_history")).length; Storage.prototype.setItem = function (k, v) { if (k === "starblade_adventure_v1" && JSON.parse(localStorage.getItem("starblade_adventure_history")).length > 1) throw new DOMException("满了", "QuotaExceededError"); return put.call(this, k, v); }; w.save.falls = 77; const ok = w._persist(); Storage.prototype.setItem = put; return [had, ok, JSON.parse(localStorage.getItem("starblade_adventure_v1")).falls]; });
  assert.deepEqual(room, [3, true, 77]); await page.close();

  // 七、导入到空位：默认放空位、现在这档一个字不动；放好可以直接换过去
  const step = raw => JSON.parse(raw).ch1Step, slot = (page, n) => page.evaluate(async n => (await import("/src/save-slots.js")).entriesOf(n)?.starblade_adventure_v1 ?? null, n), active = page => page.evaluate(async () => (await import("/src/save-slots.js")).activeSlot());
  const asked = page => page.waitForFunction(() => !document.getElementById("saves-ask").classList.contains("hidden"));
  page = await computer({ [SAVE]: save(9) }); await page.click("#btn-saves"); assert.equal(await page.locator("#btn-saves-download-all").count(), 0, "只有一档时不用一起下载"); const own = await stored(page);
  await pick(page, file); await asked(page); assert.match(await text(page, "#saves-ask"), /2 号位空着.*不会动现在这档/); assert.equal(await page.evaluate(() => document.activeElement.id), "btn-saves-place", "手快按回车不该把现在这档换掉");
  if (shots) await page.screenshot({ path: `${shots}/导入-放空位.png` });
  await page.click("#btn-saves-place"); assert.equal(await stored(page), own, "导入到空位，却动了现在这档"); assert.equal(step(await slot(page, 2)), 5); assert.match(await text(page, "#saves-ask"), /放进 2 号位了/);
  await Promise.all([page.waitForNavigation(), page.click("#btn-saves-switch")]); await ready(page); assert.equal(await active(page), 2); assert.equal(step(await stored(page)), 5); assert.equal(step(await slot(page, 1)), 9, "换过去以后原来那档不见了");

  // 八、几档一起下载，到另一台电脑一次放回；单独一档也能下载
  await page.click("#btn-saves"); assert.match(await text(page, "#btn-saves-download-all"), /2 档/); const [whole] = await Promise.all([page.waitForEvent("download"), page.click("#btn-saves-download-all")]), all = fs.readFileSync(await whole.path(), "utf8"); assert.match(whole.suggestedFilename(), /^starblade-save-all-/);
  await page.keyboard.press("Escape"); await page.click("#btn-new-game"); assert.equal(await page.locator(".ng-keep").count(), 2); if (shots) await page.screenshot({ path: `${shots}/选存档位.png` });
  const [single] = await Promise.all([page.waitForEvent("download"), page.locator('[data-slot="1"] .ng-keep').click()]), one = JSON.parse(fs.readFileSync(await single.path(), "utf8")); assert.equal(step(one.entries[SAVE]), 9, "下载的不是 1 号位"); await page.close();
  page = await computer(); await page.click("#btn-saves"); await pick(page, all); await asked(page); assert.match(await text(page, "#saves-ask"), /里面有 2 档.*1、2 号位/); if (shots) await page.screenshot({ path: `${shots}/导入-几档一起.png` });
  await Promise.all([page.waitForNavigation(), page.click("#btn-saves-place")]); await ready(page); assert.deepEqual([step(await stored(page)), step(await slot(page, 2)), await active(page)], [9, 5, 1]); await page.close();
  const taken = raw => JSON.stringify({ at: 1, entries: { [SAVE]: raw } }), crowd = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`starblade@slot/${i + 2}`, taken(save(20 + i))]));
  page = await computer({ [SAVE]: save(9), ...crowd(3) }); await page.click("#btn-saves"); await pick(page, all); await asked(page); assert.match(await text(page, "#saves-ask"), /空位只有 1 个，先放前 1 档/); await page.click("#btn-saves-place"); await page.waitForFunction(() => /5 号位/.test(document.getElementById("saves-ask").textContent)); assert.equal(step(await slot(page, 5)), 9); assert.equal(step(await slot(page, 2)), 20); await page.close();
  page = await computer({ [SAVE]: save(9), ...crowd(4) }); await page.click("#btn-saves"); await pick(page, all); await page.waitForFunction(() => /五个位子都满了/.test(document.getElementById("saves-message").textContent)); await pick(page, file); await asked(page); assert.match(await text(page, "#saves-ask"), /只能换掉现在这档/); assert.equal(await page.evaluate(() => document.activeElement.id), "btn-saves-no");
  await pick(page, all.replace(/"slot":1/, '"slot":4')); await page.waitForFunction(() => /损坏或被改动/.test(document.getElementById("saves-message").textContent)); assert.equal(step(await stored(page)), 9);

  // 九、文件名和导入时说的日期是玩家当地的：上海早上五点，世界时间还是前一天
  page = await computer({ [SAVE]: save(9), ...crowd(1) }, { timezoneId: "Asia/Shanghai", now: new Date("2026-12-31T21:15:00Z") }); await page.click("#btn-saves"); const names = [], fetch = async button => { const [o] = await Promise.all([page.waitForEvent("download"), page.click(button)]); names.push(o.suggestedFilename()); return fs.readFileSync(await o.path(), "utf8"); };
  const mine = await fetch("#btn-saves-download"); await fetch("#btn-saves-download-all"); assert.deepEqual(names, ["starblade-save-2027-01-01.json", "starblade-save-all-2027-01-01.json"], "文件名写的是前一天"); await pick(page, mine); await asked(page); assert.match(await text(page, "#saves-ask"), /是 2027-01-01 下载的/, "导入时说成了前一天"); await page.close();
  assert.deepEqual(errors, []);
  console.log("ok 自动留三份；读坏了先让玩家选、原档不动；下载、导入、恢复都能换回来；空间不够先让旧备份；导入先放空位，几档能一起带走");
} finally { await browser.close(); server.close(); }
