// V0174 冰裂颗粒声检查：裂纹越多颗粒速率/密度越高，颗粒时长更短更密，冰面滑行自动踩裂与连续播放。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-ice-crack-sound.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const C = await import("../src/ice-crack-sound.js");
assert.equal(C.ICE_CRACK_MAX, 24);
assert.equal(C.ICE_CRACK_SAVE_KEY, "starblade_ice_cracks_v1");
// 裂纹场
{
  const f = C.createIceCrackField();
  assert.deepEqual(f.cracks, []); assert.equal(f.nextId, 1); assert.equal(f.stress, 0);
  const c1 = C.addIceCrack(f, { x: 10, y: 20, size: 22, angle: 0.5, severity: 0.8 });
  assert.equal(c1.id, 1); assert.equal(c1.x, 10); assert.equal(c1.y, 20); assert.equal(c1.size, 22); assert.equal(c1.angle, 0.5); assert.equal(c1.severity, 0.8);
  assert.equal(f.cracks.length, 1); assert.equal(f.totalCracks, 1);
  for (let i = 0; i < 40; i++) C.addIceCrack(f, { x: i, y: -i });
  assert.equal(f.cracks.length, C.ICE_CRACK_MAX, "裂纹场上限应封顶 24");
  assert.equal(f.totalCracks, 24, "满裂纹后不应继续累计新增");
  const capped = C.addIceCrack(f, { x: 999 });
  assert.equal(capped.id, 24, "满裂纹时 add 应返回最后一道裂纹且不新增");
  assert.equal(f.cracks.length, C.ICE_CRACK_MAX); assert.equal(f.totalCracks, 24);
  C.resetIceCrackField(f);
  assert.equal(f.cracks.length, 0); assert.equal(f.stress, 0); assert.equal(f.totalCracks, 0); assert.equal(f.nextId, 1);
  assert.equal(C.addIceCrack(null), null);
}
// 密度/速率单调：裂纹越多，声音越密
{
  assert.equal(C.iceCrackDensity(0), 0); assert.equal(C.iceCrackDensity(12), 0.5); assert.equal(C.iceCrackDensity(24), 1);
  assert.equal(C.crackleRate(0), 0);
  let prevRate = -1, prevGap = Infinity;
  for (let n = 1; n <= 24; n++) {
    const rate = C.crackleRate(n), gap = C.crackleAverageGap(n);
    assert.ok(rate > prevRate, `颗粒速率应随裂纹增加：${n} → ${rate}`);
    assert.ok(gap < prevGap, `平均间隔应随裂纹减少：${n} → ${gap}`);
    assert.ok(Math.abs(gap - 1 / rate) < 0.001);
    prevRate = rate; prevGap = gap;
  }
  assert.equal(C.crackleRate(2), 1.6); assert.equal(C.crackleRate(24), 19.2);
  assert.equal(C.crackleAverageGap(0), Infinity);
  const stats = C.iceCrackStats(10);
  assert.equal(stats.crackCount, 10); assert.equal(stats.rate, 8); assert.equal(stats.density, +((10 / 24).toFixed(3))); assert.equal(stats.grainsPerMinute, 480);
  assert.ok(stats.label.includes("蔓延"));
  assert.ok(C.iceCrackStats(0).label.includes("完整")); assert.ok(C.iceCrackStats(24).label.includes("密布"));
  assert.equal(C.iceCrackStats(99).crackCount, 24);
}
// 颗粒调度：数量/密度/粒度随裂纹数变化
{
  assert.deepEqual(C.generateCrackleGrains({ crackCount: 0, duration: 1, seed: 1 }), []);
  const counts = {};
  const metrics = {};
  for (const n of [1, 2, 4, 8, 16, 24]) {
    const gs = C.generateCrackleGrains({ crackCount: n, duration: 2, seed: 4242 });
    counts[n] = gs.length;
    const expected = Math.round(C.crackleRate(n) * 2);
    assert.equal(gs.length, expected, `${n} 道裂纹 2 秒应调度 ${expected} 粒，实际 ${gs.length}`);
    for (let i = 0; i < gs.length; i++) {
      const g = gs[i];
      assert.ok(g.t >= 0 && g.t < 2, `颗粒应落在时长内：${g.t}`);
      if (i > 0) assert.ok(g.t > gs[i - 1].t, "颗粒时间应递增");
      assert.ok(g.durMs >= 2 && g.durMs <= 16, `颗粒时长应为毫秒级短粒：${g.durMs}`);
      assert.ok(g.freq >= 1600 && g.freq <= 5400, `颗粒频率应高频冰裂：${g.freq}`);
      assert.ok(g.gain > 0 && g.gain <= 0.6); assert.ok(g.pan >= -1 && g.pan <= 1);
      assert.equal(g.crackCount, n); assert.equal(g.density, +C.iceCrackDensity(n).toFixed(3)); assert.equal(g.rate, C.crackleRate(n));
    }
    metrics[n] = { avgDur: gs.reduce((a, g) => a + g.durMs, 0) / gs.length, avgFreq: gs.reduce((a, g) => a + g.freq, 0) / gs.length, avgGain: gs.reduce((a, g) => a + g.gain, 0) / gs.length, maxGap: Math.max(...gs.map((g, i) => g.t - (i ? gs[i - 1].t : 0))) };
  }
  for (let i = 1; i < [1, 2, 4, 8, 16, 24].length; i++) {
    const a = [1, 2, 4, 8, 16, 24][i - 1], b = [1, 2, 4, 8, 16, 24][i];
    assert.ok(counts[b] > counts[a], `裂纹越多 2 秒内颗粒应越多：${a}→${counts[a]}, ${b}→${counts[b]}`);
  }
  assert.ok(metrics[24].avgDur < metrics[4].avgDur, "裂纹多时颗粒应更短更细");
  assert.ok(metrics[24].avgFreq > metrics[4].avgFreq, "裂纹多时冰晶泛音应更亮");
  assert.ok(metrics[24].avgGain > metrics[4].avgGain, "裂纹多时颗粒应更强");
  // 确定性
  const a = C.generateCrackleGrains({ crackCount: 10, duration: 1.5, seed: 77 });
  const b = C.generateCrackleGrains({ crackCount: 10, duration: 1.5, seed: 77 });
  assert.deepEqual(a, b, "同种子颗粒调度应确定性一致");
  assert.notDeepEqual(a, C.generateCrackleGrains({ crackCount: 10, duration: 1.5, seed: 78 }));
  // 使用裂纹场坐标取声像
  const f = C.createIceCrackField();
  for (let i = 0; i < 6; i++) C.addIceCrack(f, { x: -200 + i * 80, y: i * 10 });
  const fieldGrains = C.generateCrackleGrains({ crackCount: 6, duration: 1.5, seed: 5, fieldCracks: f.cracks });
  assert.ok(fieldGrains.length >= 5);
  assert.ok(fieldGrains.every(g => g.crackId >= 1 && f.cracks.some(cr => cr.id === g.crackId)), "颗粒应绑定到具体裂纹");
  assert.ok(new Set(fieldGrains.map(g => g.pan)).size >= 2, "多裂纹颗粒应分布不同声像");
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14541 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_ICE_CRACK__ && window.__STARBLADE_JUKEBOX__ && window.__STARBLADE_REVERB__, null, { timeout: 15000 });
  await page.evaluate(async () => {
    window.__STARBLADE__.audio.muted = false;
    for (const k of ["starblade_jukebox_v1", "starblade_reverb_space_v1"]) localStorage.removeItem(k);
    const a = window.__STARBLADE__.audio; a.unlock();
    if (a.ctx && a.ctx.state !== "running") await a.ctx.resume();
  });
  await page.waitForTimeout(300);

  // 1) 电台页冰裂颗粒声面板
  await page.click("#btn-armory");
  await page.waitForTimeout(260);
  await page.click("#btn-open-hub");
  await page.waitForTimeout(300);
  await page.click('[data-tab="jukebox"]');
  await page.click(".sbx-audio-labs > summary"); // 声音试验收在折叠栏里，先展开
  await page.waitForTimeout(200);
  const panel = await page.evaluate(() => {
    const el = document.getElementById("sbx-ice-crack-panel");
    return {
      exists: !!el,
      title: el?.querySelector(".sbic-title")?.textContent.replace(/\s+/g, " ").trim(),
      sets: el ? [...el.querySelectorAll("[data-ice-crack-set]")].map(b => b.dataset.iceCrackSet) : [],
      hasAdd: !!el?.querySelector("[data-ice-crack-add]"), hasReset: !!el?.querySelector("[data-ice-crack-reset]"), hasToggle: !!el?.querySelector("[data-ice-crack-toggle]"),
      count: el?.dataset.crackCount, rate: el?.dataset.crackRate,
      stat: el?.querySelector(".sbic-stat")?.textContent.replace(/\s+/g, " ").trim(),
      status: el?.querySelector("#ice-crack-status")?.textContent.replace(/\s+/g, " ").trim(),
      barWidth: el?.querySelector(".sbic-bar i")?.style.width,
      overflow: { sw: document.documentElement.scrollWidth, iw: innerWidth },
    };
  });
  assert.equal(panel.exists, true, "电台页缺少冰裂颗粒声面板");
  assert.ok(panel.title.includes("冰裂颗粒声") && panel.title.includes("裂纹越多") && panel.title.includes("声音越密"));
  assert.deepEqual(panel.sets, ["0", "2", "5", "10", "16", "24"]);
  assert.equal(panel.hasAdd, true); assert.equal(panel.hasReset, true); assert.equal(panel.hasToggle, true);
  assert.equal(panel.count, "0"); assert.equal(panel.rate, "0"); assert.equal(panel.barWidth, "0%");
  assert.ok(panel.stat.includes("0/24") && panel.stat.includes("0%") && panel.stat.includes("0.0/s") && panel.stat.includes("冰面完整"));
  assert.ok(panel.status.includes("冰面完整"));
  assert.ok(panel.overflow.sw <= panel.overflow.iw);

  // 2) 稀疏 vs 密集：2 道裂纹 1 粒，24 道裂纹 17 粒，颗粒更短
  await page.click('[data-ice-crack-set="2"]');
  await page.waitForTimeout(120);
  const low = await page.evaluate(() => {
    const m = window.__STARBLADE_ICE_CRACK__, d = m.getDiagnostics();
    return { diag: d, preview: d.previewLog.at(-1), setCount: m.field.cracks.length, nodes: d.nodesCreated, panners: d.pannerCount, panel: { count: document.querySelector("#sbx-ice-crack-panel")?.dataset.crackCount, rate: document.querySelector("#sbx-ice-crack-panel")?.dataset.crackRate, stat: document.querySelector(".sbic-stat")?.textContent.replace(/\s+/g, " ").trim(), status: document.getElementById("ice-crack-status")?.textContent.replace(/\s+/g, " ").trim(), bar: document.querySelector(".sbic-bar i")?.style.width, active: [...document.querySelectorAll("[data-ice-crack-set].on")].map(b => b.dataset.iceCrackSet) } };
  });
  assert.equal(low.setCount, 2); assert.deepEqual(low.panel.active, ["2"]);
  assert.equal(low.panel.count, "2"); assert.equal(low.panel.rate, "1.6");
  assert.equal(low.preview.crackCount, 2); assert.equal(low.preview.rate, 1.6); assert.equal(low.preview.grains, 1, "2 道裂纹 0.9s 应调度 1 粒");
  assert.ok(low.diag.nodesCreated >= 2 && low.diag.pannerCount >= 1, "应创建真实 WebAudio 颗粒节点");
  assert.ok(low.panel.stat.includes("2/24") && low.panel.stat.includes("8%") && low.panel.stat.includes("1.6/s"));
  assert.ok(low.panel.status.includes("2 道裂纹") && low.panel.status.includes("1.6/s") && low.panel.status.includes("1 粒"));
  assert.equal(low.diag.lastGrains.at(-1).source, "preview");
  await page.click('[data-ice-crack-set="24"]');
  await page.waitForTimeout(150);
  const high = await page.evaluate(() => {
    const m = window.__STARBLADE_ICE_CRACK__, d = m.getDiagnostics();
    return { diag: d, preview: d.previewLog.at(-1), setCount: m.field.cracks.length, grains: d.lastGrains, panel: { count: document.querySelector("#sbx-ice-crack-panel")?.dataset.crackCount, rate: document.querySelector("#sbx-ice-crack-panel")?.dataset.crackRate, stat: document.querySelector(".sbic-stat")?.textContent.replace(/\s+/g, " ").trim(), status: document.getElementById("ice-crack-status")?.textContent.replace(/\s+/g, " ").trim(), bar: document.querySelector(".sbic-bar i")?.style.width } };
  });
  assert.equal(high.setCount, 24);
  assert.equal(high.panel.count, "24"); assert.equal(high.panel.rate, "19.2"); assert.equal(high.panel.bar, "100%");
  assert.ok(high.panel.stat.includes("24/24") && high.panel.stat.includes("100%") && high.panel.stat.includes("19.2/s") && high.panel.stat.includes("密布冰裂"));
  assert.equal(high.preview.crackCount, 24); assert.equal(high.preview.rate, 19.2); assert.equal(high.preview.grains, 17);
  assert.ok(high.preview.grains > low.preview.grains, "裂纹更多时调度的颗粒数应更多");
  assert.ok(high.diag.nodesCreated > low.diag.nodesCreated && high.diag.pannerCount > low.diag.pannerCount);
  assert.ok(high.panel.status.includes("24 道裂纹") && high.panel.status.includes("19.2/s") && high.panel.status.includes("17 粒"));
  assert.ok(high.grains.every(g => g.crackCount === 24 && g.rate === 19.2 && g.durMs <= 16));
  // 0 道：完全静止
  await page.click('[data-ice-crack-set="0"]');
  await page.waitForTimeout(100);
  const zero = await page.evaluate(() => ({ cracks: window.__STARBLADE_ICE_CRACK__.field.cracks.length, rate: window.__STARBLADE_ICE_CRACK__.engine.crackCount, status: document.getElementById("ice-crack-status").textContent, previewLen: window.__STARBLADE_ICE_CRACK__.engine.previewLog.length }));
  assert.equal(zero.cracks, 0); assert.equal(zero.rate, 0); assert.ok(zero.status.includes("冰面完整"));
  // 敲裂 +1 与重置
  await page.click("[data-ice-crack-add]");
  await page.waitForTimeout(80);
  await page.click("[data-ice-crack-add]");
  await page.waitForTimeout(80);
  const added = await page.evaluate(() => {
    const m = window.__STARBLADE_ICE_CRACK__, d = m.getDiagnostics();
    return { count: m.field.cracks.length, total: m.field.totalCracks, rate: d.rate, triggerGrains: d.grainsLogged, status: document.getElementById("ice-crack-status").textContent.replace(/\s+/g, " ").trim(), panelCount: document.getElementById("sbx-ice-crack-panel")?.dataset.crackCount };
  });
  assert.equal(added.count, 2); assert.equal(added.rate, 1.6); assert.ok(added.triggerGrains >= 8, "敲裂应立即触发裂纹颗粒"); assert.ok(added.status.includes("2/24") && added.status.includes("1.6/s")); assert.equal(added.panelCount, "2");
  await page.click("[data-ice-crack-reset]");
  await page.waitForTimeout(80);
  assert.equal(await page.evaluate(() => window.__STARBLADE_ICE_CRACK__.field.cracks.length), 0);

  // 3) 连续颗粒流：同样 0.9s 内 24 道裂纹远密于 2 道
  const streamLow = await page.evaluate(async () => {
    const m = window.__STARBLADE_ICE_CRACK__;
    m.setCrackCount(2);
    const before = m.engine.grainsLog.filter(g => g.source === "stream").length;
    m.toggleRun(true);
    await new Promise(r => setTimeout(r, 900));
    m.toggleRun(false);
    return { grains: m.engine.grainsLog.filter(g => g.source === "stream").length - before, diagnostics: m.getDiagnostics() };
  });
  const streamHigh = await page.evaluate(async () => {
    const m = window.__STARBLADE_ICE_CRACK__;
    m.setCrackCount(24);
    const before = m.engine.grainsLog.filter(g => g.source === "stream").length;
    m.toggleRun(true);
    await new Promise(r => setTimeout(r, 900));
    m.toggleRun(false);
    return { grains: m.engine.grainsLog.filter(g => g.source === "stream").length - before, diagnostics: m.getDiagnostics() };
  });
  assert.ok(streamHigh.grains > streamLow.grains, `连续颗粒流应随裂纹增多而变密：低 ${streamLow.grains} / 高 ${streamHigh.grains}`);
  assert.ok(streamHigh.grains >= 6, `24 道裂纹 0.9s 应发出多粒颗粒：${streamHigh.grains}`);
  assert.equal(streamLow.diagnostics.running, false); assert.equal(streamHigh.diagnostics.running, false);

  // 4) 冰面滑行自动踩裂：裂纹增加 → 颗粒声启动并随密度升高；离开冰面停止但裂纹保留
  const slide = await page.evaluate(() => {
    const g = window.__STARBLADE__, m = window.__STARBLADE_ICE_CRACK__;
    m.resetCracks();
    const oldPlayer = g.player;
    const fake = { x: 800, y: 700, __prevIceX: 790, __iceSlideX: 310, __iceSlideY: 24, vx: 300, vy: 20, onIceSheet: true };
    g.player = fake;
    const before = m.field.cracks.length;
    for (let i = 0; i < 50; i++) m._onGameStep(0.05);
    const diagNow = m.getDiagnostics();
    const onIce = { cracks: m.field.cracks.length, engineCount: m.engine.crackCount, engineRunning: m.engine.running, autoOnIce: m._autoOnIce, rate: diagNow.rate, diag: diagNow, panelCount: document.getElementById("sbx-ice-crack-panel")?.dataset.crackCount, status: document.getElementById("ice-crack-status")?.textContent.replace(/\s+/g, " ").trim() };
    fake.onIceSheet = false; fake.__iceSlideX = 0; fake.__iceSlideY = 0; fake.vx = 0; fake.vy = 0;
    for (let i = 0; i < 4; i++) m._onGameStep(0.05);
    const offIce = { cracks: m.field.cracks.length, engineRunning: m.engine.running, autoOnIce: m._autoOnIce, status: document.getElementById("ice-crack-status")?.textContent.replace(/\s+/g, " ").trim() };
    g.player = oldPlayer;
    return { before, onIce, offIce };
  });
  assert.equal(slide.before, 0);
  assert.ok(slide.onIce.cracks >= 2, `冰面滑行应自动产生裂纹：${slide.onIce.cracks}`);
  assert.equal(slide.onIce.engineCount, slide.onIce.cracks);
  assert.equal(slide.onIce.engineRunning, true, "有裂纹时冰面滑行应自动启动颗粒声");
  assert.equal(slide.onIce.autoOnIce, true);
  assert.ok(slide.onIce.rate > 0 && slide.onIce.diag.rate === slide.onIce.rate);
  assert.ok(slide.onIce.status.includes("冰面滑行") && slide.onIce.status.includes("裂纹"));
  assert.ok(Number(slide.onIce.panelCount) === slide.onIce.cracks, "面板应同步冰面裂纹数");
  assert.equal(slide.offIce.cracks, slide.onIce.cracks, "离开冰面裂纹应保留"); assert.equal(slide.offIce.engineRunning, false, "离开冰面应停止自动颗粒声"); assert.equal(slide.offIce.autoOnIce, false);
  assert.ok(slide.offIce.status.includes("离开冰面"));

  // 5) 布局与错误
  const layout = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout.sw <= layout.iw && layout.sh <= layout.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(120);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    rateTable: [0, 1, 2, 4, 8, 16, 24].map(n => ({ cracks: n, rate: C.crackleRate(n), gap: C.crackleAverageGap(n), density: C.iceCrackDensity(n), grains2s: C.generateCrackleGrains({ crackCount: n, duration: 2, seed: 4242 }).length })),
    panel, low: { preview: low.preview, nodes: low.diag.nodesCreated, panners: low.diag.pannerCount, panel: low.panel },
    high: { preview: high.preview, nodes: high.diag.nodesCreated, panners: high.diag.pannerCount, panel: high.panel, lastGrains: high.grains.slice(-2) },
    zero, added,
    stream: { low: streamLow.grains, high: streamHigh.grains },
    slide,
    layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0174 冰裂颗粒声检查通过");
} finally {
  await browser?.close();
  server.kill();
}
