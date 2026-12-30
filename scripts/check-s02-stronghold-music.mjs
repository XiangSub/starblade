// V0179 据点音乐检查：建造越完整乐器越多——设施9级/幸存者6人/装饰3件换算建造度，依次解锁6种乐器并真实发声。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-stronghold-music.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const M = await import("../src/stronghold-music.js");
assert.equal(M.STRONGHOLD_MUSIC_BPM, 96);
assert.equal(M.STRONGHOLD_MUSIC_MAX_POINTS, 99);
assert.equal(M.STRONGHOLD_MUSIC_LAYERS.length, 6);
assert.deepEqual(M.STRONGHOLD_MUSIC_LAYER_IDS, ["harp", "flute", "strings", "chimes", "bass", "choir"]);
for (const l of M.STRONGHOLD_MUSIC_LAYERS) assert.ok(l.name && l.en && l.icon && l.color && l.desc && l.threshold >= 0 && l.threshold < 1);
assert.deepEqual(M.STRONGHOLD_MUSIC_LAYERS.map(l => l.threshold), [0, 0.15, 0.32, 0.5, 0.68, 0.86]);
// 建造度换算
{
  const empty = M.strongholdCompleteness({});
  assert.equal(empty.points, 0); assert.equal(empty.ratio, 0); assert.equal(empty.percent, 0);
  assert.equal(empty.buildingLevels, 0); assert.equal(empty.survivorCount, 0); assert.equal(empty.decorCount, 0);
  assert.ok(empty.detail.includes("0/9") && empty.detail.includes("0/6") && empty.detail.includes("0/3"));
  const one = M.strongholdCompleteness({ levels: { workshop: 1 } });
  assert.equal(one.points, 8); assert.equal(one.buildingPoints, 8); assert.equal(one.percent, 8);
  const surv = M.strongholdCompleteness({ survivors: { sun: { rescuedAt: 1 }, alan: { rescuedAt: 2 } } });
  assert.equal(surv.survivorCount, 2); assert.equal(surv.survivorPoints, 6); assert.equal(surv.points, 6);
  const dec = M.strongholdCompleteness({ decor: { decor_whale: true, decor_aurora: true } });
  assert.equal(dec.decorCount, 2); assert.equal(dec.decorPoints, 6);
  const arr = M.strongholdCompleteness({ levels: { workshop: 3, medbay: 3, radar: 3 }, survivors: ["sun", "alan", "bailu", "aqi", "laozhou", "xiaoman"], decor: ["decor_whale", "decor_aurora", "decor_gear"] });
  assert.equal(arr.points, 99); assert.equal(arr.ratio, 1); assert.equal(arr.percent, 100);
  assert.equal(arr.buildingPoints, 72); assert.equal(arr.survivorPoints, 18); assert.equal(arr.decorPoints, 9);
  const clamp = M.strongholdCompleteness({ levels: { workshop: 9, medbay: -3, radar: 2.9 }, survivors: new Array(12).fill(1), decor: { a: true, b: true, c: true, d: true } });
  assert.equal(clamp.buildingLevels, 5); assert.equal(clamp.survivorCount, 6); assert.equal(clamp.decorCount, 3);
  assert.equal(clamp.buildingPoints, 40); assert.equal(clamp.survivorPoints, 18); assert.equal(clamp.decorPoints, 9);
  assert.equal(clamp.points, 67);
}
// 乐器解锁：随建造度单调增加
{
  assert.deepEqual(M.unlockedStrongholdInstruments(0).map(l => l.id), ["harp"]);
  assert.deepEqual(M.unlockedStrongholdInstruments(0.149).map(l => l.id), ["harp"]);
  assert.deepEqual(M.unlockedStrongholdInstruments(0.15).map(l => l.id), ["harp", "flute"]);
  assert.deepEqual(M.unlockedStrongholdInstruments(0.32).map(l => l.id), ["harp", "flute", "strings"]);
  assert.deepEqual(M.unlockedStrongholdInstruments(0.5).map(l => l.id), ["harp", "flute", "strings", "chimes"]);
  assert.deepEqual(M.unlockedStrongholdInstruments(0.68).map(l => l.id), ["harp", "flute", "strings", "chimes", "bass"]);
  assert.deepEqual(M.unlockedStrongholdInstruments(0.86).map(l => l.id), ["harp", "flute", "strings", "chimes", "bass", "choir"]);
  assert.equal(M.unlockedStrongholdInstruments(1).length, 6);
  assert.equal(M.unlockedStrongholdInstruments(-5).length, 1); assert.equal(M.unlockedStrongholdInstruments(9).length, 6);
  let prev = 0;
  for (let r = 0; r <= 1.0001; r += 0.02) {
    const n = M.unlockedStrongholdInstruments(r).length;
    assert.ok(n >= prev, "建造度上升乐器数量不应减少"); prev = n;
  }
  const p0 = M.strongholdMusicProfile(0);
  assert.equal(p0.count, 1); assert.equal(p0.complete, false); assert.equal(p0.nextLayer.id, "flute");
  assert.ok(p0.label.includes("1/6") && p0.label.includes("霜原长笛") && p0.label.includes("15%"));
  const p3 = M.strongholdMusicProfile({ levels: { workshop: 3, medbay: 1 } });
  assert.equal(p3.ratio, +((24 + 8) / 99).toFixed(4)); assert.equal(p3.count, 3, "32/99=32.3% 解锁前三种乐器");
  assert.equal(p3.nextLayer.id, "chimes"); assert.ok(p3.progressToNext >= 0 && p3.progressToNext <= 1);
  const full = M.strongholdMusicProfile({ levels: { workshop: 3, medbay: 3, radar: 3 }, survivors: ["sun", "alan", "bailu", "aqi", "laozhou", "xiaoman"], decor: ["decor_whale", "decor_aurora", "decor_gear"] });
  assert.equal(full.count, 6); assert.equal(full.complete, true); assert.equal(full.nextLayer, null); assert.equal(full.progressToNext, 1);
  assert.ok(full.label.includes("全部 6 种乐器"));
  assert.equal(M.strongholdMusicProfile(0.2).count, 2); assert.equal(M.strongholdMusicProfile(0.6).count, 4);
}
// 乐句事件随乐器增多而变密
{
  const p0 = M.buildStrongholdMusicPattern(0, { bars: 2 });
  const pLow = M.buildStrongholdMusicPattern(0.2, { bars: 2 });
  const pMid = M.buildStrongholdMusicPattern(0.6, { bars: 2 });
  const pFull = M.buildStrongholdMusicPattern(1, { bars: 2 });
  assert.equal(p0.noteCount, 8); assert.deepEqual([...new Set(p0.notes.map(n => n.layer))], ["harp"]);
  assert.equal(pLow.noteCount, 16); assert.deepEqual(pLow.layers, ["harp", "flute"]);
  assert.equal(pMid.noteCount, 24); assert.deepEqual(pMid.layers, ["harp", "flute", "strings", "chimes"]);
  assert.equal(pFull.noteCount, 32); assert.equal(pFull.layers.length, 6);
  assert.ok(p0.noteCount < pLow.noteCount && pLow.noteCount < pMid.noteCount && pMid.noteCount < pFull.noteCount, "建造越完整音符事件越多");
  for (const pat of [p0, pLow, pMid, pFull]) for (const n of pat.notes) assert.ok(pat.layers.includes(n.layer), "只能演奏已解锁乐器");
  assert.deepEqual(pFull.notes.map(n => n.beat), [...pFull.notes.map(n => n.beat)].sort((a, b) => a - b), "事件应按拍点排序");
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14491 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => localStorage.setItem("starblade_labs", "1")); // 开发面板平时对玩家隐藏
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_STRONGHOLD_MUSIC__ && window.__STARBLADE_JUKEBOX__ && window.__STARBLADE_STRONGHOLD__ && window.__STARBLADE_CRAFTING__ && window.__STARBLADE_REVERB__, null, { timeout: 15000 });
  await page.evaluate(async () => {
    window.__STARBLADE__.audio.muted = false;
    for (const k of ["starblade_jukebox_v1", "starblade_reverb_space_v1"]) localStorage.removeItem(k);
    const a = window.__STARBLADE__.audio; a.unlock();
    if (a.ctx && a.ctx.state !== "running") await a.ctx.resume();
  });
  await page.waitForTimeout(300);

  // 1) 电台页据点音乐面板：空据点只解锁竖琴
  await page.click("#btn-armory");
  await page.waitForTimeout(260);
  await page.click("#btn-open-hub");
  await page.waitForTimeout(300);
  await page.click('[data-tab="jukebox"]');
  await page.click(".sbx-audio-labs > summary"); // 声音试验收在折叠栏里，先展开
  await page.waitForTimeout(200);
  const panel = await page.evaluate(() => {
    const el = document.getElementById("sbx-stronghold-music-panel");
    return {
      exists: !!el,
      title: el?.querySelector(".sbsm-title")?.textContent.replace(/\s+/g, " ").trim(),
      sub: el?.querySelector(".sbsm-sub")?.textContent.replace(/\s+/g, " ").trim(),
      ratio: el?.dataset.shmRatio, percent: el?.dataset.shmPercent, layers: el?.dataset.shmLayers, running: el?.dataset.shmRunning, points: el?.dataset.shmPoints,
      layerChips: [...(el?.querySelectorAll("[data-shm-layer]") || [])].map(c => ({ id: c.dataset.shmLayer, on: c.classList.contains("on"), text: c.textContent.replace(/\s+/g, " ").trim() })),
      hasToggle: !!el?.querySelector("[data-shm-toggle]"), hasRefresh: !!el?.querySelector("[data-shm-refresh]"),
      status: el?.querySelector("#shm-status")?.textContent.replace(/\s+/g, " ").trim(),
      meta: el?.querySelector(".sbsm-meta")?.textContent.replace(/\s+/g, " ").trim(),
      bar: el?.querySelector(".sbsm-bar i")?.style.width,
      overflow: { sw: document.documentElement.scrollWidth, iw: innerWidth },
    };
  });
  assert.equal(panel.exists, true, "电台页缺少据点音乐面板");
  assert.ok(panel.title.includes("据点音乐") && panel.title.includes("建造得越完整") && panel.title.includes("乐器越多"));
  assert.ok(panel.sub.includes("99 建造点") && panel.sub.includes("6 种乐器"));
  assert.equal(panel.ratio, "0"); assert.equal(panel.percent, "0"); assert.equal(panel.layers, "1"); assert.equal(panel.points, "0"); assert.equal(panel.running, "0");
  assert.equal(panel.layerChips.length, 6); assert.deepEqual(panel.layerChips.map(c => c.id), M.STRONGHOLD_MUSIC_LAYER_IDS);
  assert.equal(panel.layerChips.filter(c => c.on).length, 1); assert.equal(panel.layerChips[0].on, true);
  assert.ok(panel.layerChips[0].text.includes("竖琴拨弦")); assert.ok(panel.layerChips[1].text.includes("霜原长笛") && panel.layerChips[1].text.includes("15%") && !panel.layerChips[1].on);
  assert.equal(panel.hasToggle, true); assert.equal(panel.hasRefresh, true);
  assert.ok(panel.status.includes("0%") && panel.status.includes("1/6") && panel.status.includes("霜原长笛"));
  assert.ok(panel.meta.includes("1/6 乐器") && panel.meta.includes("0/9 级") && panel.meta.includes("0/6 人") && panel.meta.includes("0/3 饰"));
  assert.equal(panel.bar, "0%"); assert.ok(panel.overflow.sw <= panel.overflow.iw);

  // 2) 空据点起播：只有竖琴在响
  await page.click("[data-shm-toggle]");
  await page.waitForTimeout(950);
  const startEmpty = await page.evaluate(() => {
    const m = window.__STARBLADE_STRONGHOLD_MUSIC__, d = m.getDiagnostics();
    return { d, panelRunning: document.getElementById("sbx-stronghold-music-panel")?.dataset.shmRunning, status: document.getElementById("shm-status")?.textContent.replace(/\s+/g, " ").trim(), btn: document.querySelector("[data-shm-toggle]")?.textContent.trim() };
  });
  assert.equal(startEmpty.d.running, true); assert.equal(startEmpty.d.ctxState, "running"); assert.deepEqual(startEmpty.d.unlocked, ["harp"]); assert.equal(startEmpty.d.count, 1);
  assert.ok((startEmpty.d.layerNoteCounts.harp || 0) > 0, "竖琴应实际调度音符");
  assert.equal(startEmpty.d.layerNoteCounts.flute || 0, 0); assert.equal(startEmpty.d.layerNoteCounts.strings || 0, 0);
  assert.ok(startEmpty.d.nodesCreated > 0 && startEmpty.d.pannerCount > 0);
  assert.equal(startEmpty.panelRunning, "1"); assert.ok(startEmpty.btn.includes("停止据点音乐"));
  assert.ok(startEmpty.status.includes("播放中") && startEmpty.status.includes("1/6"));
  assert.ok(startEmpty.d.lastEvents.every(e => e.layer === "harp"));

  // 3) 真实升级设施：建造度上升，乐器逐步加入（工坊3级→长笛；医疗舱1级→弦乐；升满三设施→钟琴+低音）
  const step1 = await page.evaluate(async () => {
    const sh = window.__STARBLADE_STRONGHOLD__, m = window.__STARBLADE_STRONGHOLD_MUSIC__;
    sh.addMaterials(500);
    for (let i = 0; i < 3; i++) sh.upgrade("workshop");
    const afterWorkshop = m.getDiagnostics();
    sh.upgrade("medbay");
    const afterMedbay = m.getDiagnostics();
    for (const id of ["medbay", "medbay", "radar", "radar", "radar"]) sh.upgrade(id);
    const afterAll = m.getDiagnostics();
    return {
      afterWorkshop: { ratio: afterWorkshop.ratio, percent: afterWorkshop.percent, unlocked: afterWorkshop.unlocked, count: afterWorkshop.count },
      afterMedbay: { ratio: afterMedbay.ratio, percent: afterMedbay.percent, unlocked: afterMedbay.unlocked, count: afterMedbay.count },
      afterAll: { ratio: afterAll.ratio, percent: afterAll.percent, unlocked: afterAll.unlocked, count: afterAll.count, next: afterAll.nextLayer, layerLog: afterAll.layerLog.slice(-4) },
      levels: { ...sh.store.data.levels },
    };
  });
  assert.deepEqual(step1.levels, { workshop: 3, medbay: 3, radar: 3 });
  assert.equal(step1.afterWorkshop.percent, 24); assert.deepEqual(step1.afterWorkshop.unlocked, ["harp", "flute"]); assert.equal(step1.afterWorkshop.count, 2);
  assert.equal(step1.afterMedbay.percent, 32); assert.deepEqual(step1.afterMedbay.unlocked, ["harp", "flute", "strings"]); assert.equal(step1.afterMedbay.count, 3);
  assert.equal(step1.afterAll.percent, 73); assert.deepEqual(step1.afterAll.unlocked, ["harp", "flute", "strings", "chimes", "bass"]); assert.equal(step1.afterAll.count, 5);
  assert.equal(step1.afterAll.next.id, "choir");
  // 等待一个 8 步循环（8×0.3125s=2.5s）让新增层实际发声
  await page.waitForTimeout(2850);
  const fiveLayers = await page.evaluate(() => {
    const m = window.__STARBLADE_STRONGHOLD_MUSIC__, d = m.getDiagnostics();
    const el = document.getElementById("sbx-stronghold-music-panel");
    return {
      d,
      panel: { ratio: el?.dataset.shmRatio, percent: el?.dataset.shmPercent, layers: el?.dataset.shmLayers, points: el?.dataset.shmPoints, onChips: [...el.querySelectorAll("[data-shm-layer].on")].map(c => c.dataset.shmLayer), chips: [...el.querySelectorAll("[data-shm-layer]")].map(c => ({ id: c.dataset.shmLayer, text: c.textContent.replace(/\s+/g, " ").trim() })), meta: el?.querySelector(".sbsm-meta")?.textContent.replace(/\s+/g, " ").trim(), bar: el?.querySelector(".sbsm-bar i")?.style.width, status: el?.querySelector("#shm-status")?.textContent.replace(/\s+/g, " ").trim() },
    };
  });
  assert.equal(fiveLayers.d.count, 5); assert.deepEqual(fiveLayers.d.unlocked, ["harp", "flute", "strings", "chimes", "bass"]);
  for (const layer of ["harp", "flute", "strings", "chimes", "bass"]) assert.ok((fiveLayers.d.layerNoteCounts[layer] || 0) > 0, `乐器 ${layer} 应实际发声：${JSON.stringify(fiveLayers.d.layerNoteCounts)}`);
  assert.equal(fiveLayers.d.layerNoteCounts.choir || 0, 0, "未解锁的合唱不应发声");
  assert.equal(fiveLayers.panel.points, "72"); assert.equal(fiveLayers.panel.layers, "5"); assert.equal(fiveLayers.panel.percent, "73");
  assert.deepEqual(fiveLayers.panel.onChips, ["harp", "flute", "strings", "chimes", "bass"]);
  assert.equal(fiveLayers.panel.bar, "73%");
  assert.ok(fiveLayers.panel.chips[0].text.includes("音") && fiveLayers.panel.chips[2].text.includes("音"));
  assert.ok(fiveLayers.panel.meta.includes("5/6 乐器") && fiveLayers.panel.meta.includes("9/9 级"));

  // 4) 救回幸存者：六人入住后建造度≥86% 解锁合唱，6 种乐器齐鸣
  const rescued = await page.evaluate(async () => {
    const m = window.__STARBLADE_STRONGHOLD_MUSIC__;
    for (const id of ["sun", "alan", "bailu", "aqi", "laozhou", "xiaoman"]) {
      window.dispatchEvent(new CustomEvent("starblade:survivor-rescued", { detail: { survivorId: id } }));
    }
    const d = m.getDiagnostics();
    return { ratio: d.ratio, percent: d.percent, unlocked: d.unlocked, count: d.count, complete: d.complete, next: d.nextLayer, humans: window.__STARBLADE_STRONGHOLD__.store.survivorCount() };
  });
  assert.equal(rescued.humans, 6); assert.equal(rescued.ratio, +((72 + 18) / 99).toFixed(4)); assert.equal(rescued.percent, 91);
  assert.deepEqual(rescued.unlocked, ["harp", "flute", "strings", "chimes", "bass", "choir"]); assert.equal(rescued.count, 6); assert.equal(rescued.complete, true); assert.equal(rescued.next, null);
  await page.waitForTimeout(2700);
  const allSix = await page.evaluate(() => {
    const m = window.__STARBLADE_STRONGHOLD_MUSIC__, d = m.getDiagnostics();
    const el = document.getElementById("sbx-stronghold-music-panel");
    return { d, onChips: el.querySelectorAll("[data-shm-layer].on").length, layers: el.dataset.shmLayers, status: el.querySelector("#shm-status")?.textContent.replace(/\s+/g, " ").trim(), meta: el.querySelector(".sbsm-meta")?.textContent.replace(/\s+/g, " ").trim() };
  });
  assert.equal(allSix.d.count, 6);
  for (const layer of M.STRONGHOLD_MUSIC_LAYER_IDS) assert.ok((allSix.d.layerNoteCounts[layer] || 0) > 0, `六种乐器都应发声：${layer} → ${JSON.stringify(allSix.d.layerNoteCounts)}`);
  assert.equal(allSix.onChips, 6); assert.equal(allSix.layers, "6"); assert.ok(allSix.meta.includes("6/6 乐器") && allSix.meta.includes("6/6 人"));

  // 5) 制作据点装饰：建造度 91%→100%，三件装饰齐全
  const decor = await page.evaluate(() => {
    const cr = window.__STARBLADE_CRAFTING__;
    for (const id of ["frost_wood", "ice_salt", "whale_bone", "deep_scale", "aurora_sand", "snow_cotton", "star_ore", "cold_iron", "ice_gel", "wreck_nail", "relic_gear", "frozen_pearl"]) cr.store.addMaterials({ [id]: 20 });
    const r1 = cr.craft("decor_whale"), r2 = cr.craft("decor_aurora"), r3 = cr.craft("decor_gear");
    const m = window.__STARBLADE_STRONGHOLD_MUSIC__;
    const d = m.getDiagnostics();
    const el = document.getElementById("sbx-stronghold-music-panel");
    return { crafts: [r1.ok, r2.ok, r3.ok], percent: d.percent, ratio: d.ratio, points: d.completeness.points, unlocked: d.unlocked, layerLog: d.layerLog.slice(-2), panel: { ratio: el.dataset.shmRatio, percent: el.dataset.shmPercent, points: el.dataset.shmPoints, layers: el.dataset.shmLayers, bar: el.querySelector(".sbsm-bar i")?.style.width, meta: el.querySelector(".sbsm-meta")?.textContent.replace(/\s+/g, " ").trim(), status: el.querySelector("#shm-status")?.textContent.replace(/\s+/g, " ").trim() } };
  });
  assert.deepEqual(decor.crafts, [true, true, true]);
  assert.equal(decor.points, 99); assert.equal(decor.ratio, 1); assert.equal(decor.percent, 100);
  assert.deepEqual(decor.unlocked, M.STRONGHOLD_MUSIC_LAYER_IDS);
  assert.equal(decor.panel.ratio, "1"); assert.equal(decor.panel.percent, "100"); assert.equal(decor.panel.points, "99"); assert.equal(decor.panel.layers, "6");
  assert.equal(decor.panel.bar, "100%"); assert.ok(decor.panel.meta.includes("6/6 乐器") && decor.panel.meta.includes("3/3 饰"));

  // 6) 停止与刷新；布局与错误
  await page.click("[data-shm-refresh]");
  await page.waitForTimeout(90);
  const refreshed = await page.evaluate(() => window.__STARBLADE_STRONGHOLD_MUSIC__.getDiagnostics());
  assert.equal(refreshed.percent, 100); assert.equal(refreshed.count, 6);
  await page.click("[data-shm-toggle]");
  await page.waitForTimeout(120);
  const stopped = await page.evaluate(() => { const m = window.__STARBLADE_STRONGHOLD_MUSIC__, d = m.getDiagnostics(); return { d, panelRunning: document.getElementById("sbx-stronghold-music-panel")?.dataset.shmRunning, btn: document.querySelector("[data-shm-toggle]")?.textContent.trim() }; });
  assert.equal(stopped.d.running, false); assert.equal(stopped.panelRunning, "0"); assert.ok(stopped.btn.includes("播放据点音乐"));
  const layout = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout.sw <= layout.iw && layout.sh <= layout.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(120);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    layers: M.STRONGHOLD_MUSIC_LAYERS.map(l => ({ id: l.id, name: l.name, threshold: l.threshold })),
    completeness: { empty: M.strongholdCompleteness({}), full: M.strongholdCompleteness({ levels: { workshop: 3, medbay: 3, radar: 3 }, survivors: ["sun", "alan", "bailu", "aqi", "laozhou", "xiaoman"], decor: ["decor_whale", "decor_aurora", "decor_gear"] }) },
    profiles: [0, 0.2, 0.35, 0.6, 0.8, 1].map(r => M.strongholdMusicProfile(r)),
    patternCounts: [0, 0.2, 0.6, 1].map(r => ({ ratio: r, count: M.buildStrongholdMusicPattern(r, { bars: 2 }).noteCount, layers: M.buildStrongholdMusicPattern(r, { bars: 2 }).layers })),
    panel,
    startEmpty: { unlocked: startEmpty.d.unlocked, counts: startEmpty.d.layerNoteCounts, nodes: startEmpty.d.nodesCreated, panners: startEmpty.d.pannerCount, status: startEmpty.status },
    step1,
    fiveLayers: { counts: fiveLayers.d.layerNoteCounts, nodes: fiveLayers.d.nodesCreated, unlocked: fiveLayers.d.unlocked, panel: fiveLayers.panel },
    rescued,
    allSix: { counts: allSix.d.layerNoteCounts, nodes: allSix.d.nodesCreated, panners: allSix.d.pannerCount, meta: allSix.meta },
    decor,
    stopped: { running: stopped.d.running, btn: stopped.btn },
    layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0179 据点音乐检查通过");
} finally {
  await browser?.close();
  server.kill();
}
