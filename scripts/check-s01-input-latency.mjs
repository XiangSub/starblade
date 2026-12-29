// V0021 输入延迟测量检查：调试面板显示按键→出刀毫秒数与等待帧数；就绪主攻击当帧立即出刀（去掉等待帧），目标 ≤2 帧。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-input-latency.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const L = await import("../src/input-latency.js");
assert.equal(L.LATENCY_BUDGET_FRAMES, 2);
assert.equal(L.LATENCY_CAPACITY, 60);
// 纯逻辑：采样归一化、统计、预算判定与容量
{
  const tr = L.createLatencyTracker();
  assert.equal(tr.budgetFrames, 2); assert.equal(tr.capacity, 60); assert.deepEqual(tr.samples, []); assert.equal(tr.totalSamples, 0);
  const empty = L.summarizeLatency(tr, { frameMs: 16.6667 });
  assert.equal(empty.verdict, "empty"); assert.equal(empty.statusLabel, "待测"); assert.equal(empty.count, 0);
  assert.equal(empty.budgetFrames, 2); assert.ok(Math.abs(empty.budgetMs - 33.33) < 0.02);
  assert.equal(empty.withinBudget, null); assert.equal(empty.lastMs, null); assert.equal(empty.lastFrames, null);
  const s0 = L.recordLatencySample(tr, { ms: 0.4, frames: 0, frameMs: 16.6667, source: "mouse", weapon: "katana", immediate: true, inputAt: 10, slashAt: 10.4 });
  assert.equal(s0.ms, 0.4); assert.equal(s0.frames, 0); assert.equal(s0.overBudget, false); assert.equal(s0.immediate, true); assert.equal(s0.source, "mouse");
  const s1 = L.recordLatencySample(tr, { ms: 12.34, frames: 1, frameMs: 16.6667, source: "mouse" });
  const s2 = L.recordLatencySample(tr, { ms: 18.5, frames: 2, frameMs: 16.6667, source: "mouse" });
  assert.equal(s1.overBudget, false); assert.equal(s2.overBudget, false);
  let sum = L.summarizeLatency(tr, { frameMs: 16.6667 });
  assert.equal(sum.count, 3); assert.equal(sum.totalSamples, 3); assert.equal(sum.overBudgetRecent, 0); assert.equal(sum.withinBudget, true);
  assert.equal(sum.lastMs, 18.5); assert.equal(sum.lastFrames, 2);
  assert.equal(sum.avgMs, +((0.4 + 12.34 + 18.5) / 3).toFixed(2));
  assert.equal(sum.avgFrames, 1); assert.equal(sum.maxMs, 18.5); assert.equal(sum.maxFrames, 2);
  assert.equal(sum.p95Ms, 18.5); assert.equal(sum.verdict, "pass"); assert.equal(sum.statusLabel, "达标 ≤2帧");
  assert.equal(sum.history.length, 3); assert.equal(sum.history[0].immediate, true);
  const s3 = L.recordLatencySample(tr, { ms: 50, frames: 3, frameMs: 16.6667, source: "mouse" });
  assert.equal(s3.overBudget, true);
  sum = L.summarizeLatency(tr, { frameMs: 16.6667 });
  assert.equal(sum.verdict, "fail"); assert.equal(sum.statusLabel, "超标 3 帧"); assert.equal(sum.withinBudget, false);
  assert.equal(sum.overBudgetRecent, 1); assert.equal(sum.overBudgetTotal, 1); assert.equal(sum.recentAllWithin, false); assert.equal(sum.maxFrames, 3);
  // 优秀：最近全部 ≤1 帧且平均 ms 不超一帧余量
  const fast = L.createLatencyTracker();
  L.recordLatencySample(fast, { ms: 0.2, frames: 0, frameMs: 16.667, immediate: true });
  L.recordLatencySample(fast, { ms: 4.8, frames: 1, frameMs: 16.667 });
  const fastSum = L.summarizeLatency(fast, { frameMs: 16.667 });
  assert.equal(fastSum.verdict, "excellent"); assert.equal(fastSum.statusLabel, "优秀 ≤1帧"); assert.equal(fastSum.withinBudget, true);
  // 高刷新率预算随帧长缩小，但判定按帧数 ≤2
  const hi = L.createLatencyTracker();
  L.recordLatencySample(hi, { ms: 4, frames: 1, frameMs: 8.333 });
  L.recordLatencySample(hi, { ms: 9, frames: 2, frameMs: 8.333 });
  const hiSum = L.summarizeLatency(hi, { frameMs: 8.333 });
  assert.ok(Math.abs(hiSum.budgetMs - 16.67) < 0.02); assert.equal(hiSum.withinBudget, true); assert.equal(hiSum.overBudgetRecent, 0);
  L.recordLatencySample(hi, { ms: 14, frames: 3, frameMs: 8.333 });
  assert.equal(L.summarizeLatency(hi, { frameMs: 8.333 }).withinBudget, false);
  // 归一化与容量
  const norm1 = L.normalizeLatencySample({ ms: -5, frames: -2 });
  assert.equal(norm1.ms, 0); assert.equal(norm1.frames, 0);
  const norm2 = L.normalizeLatencySample({ ms: 20 });
  assert.equal(norm2.frames, 1, "缺帧时应按 ms/帧长估算");
  const norm3 = L.normalizeLatencySample({ ms: "bad", frames: "bad" });
  assert.equal(norm3.ms, 0); assert.equal(norm3.frames, 0); assert.equal(norm3.source, "mouse");
  const small = L.createLatencyTracker({ capacity: 4, budgetFrames: 2 });
  for (let i = 0; i < 8; i++) L.recordLatencySample(small, { ms: i, frames: i % 4 });
  assert.equal(small.samples.length, 4); assert.equal(small.totalSamples, 8);
  assert.equal(small.samples[0].ms, 4); assert.equal(small.samples[3].ms, 7);
  assert.equal(small.overBudgetTotal, 2);
  assert.equal(L.percentile([1, 2, 3, 4, 5], 95), 5); assert.equal(L.percentile([10, 20, 30, 40], 50), 20); assert.equal(L.percentile([], 50), 0);
  L.resetLatencyTracker(small); assert.equal(small.samples.length, 0); assert.equal(small.totalSamples, 0); assert.equal(small.overBudgetTotal, 0);
  assert.equal(L.recordLatencySample(null, { ms: 1 }), null);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14651 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_INPUT_LATENCY__ && window.__STARBLADE_HUB__ && window.__STARBLADE_COMPANION__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  await page.evaluate(() => { localStorage.removeItem("starblade_input_latency_visible_v1"); window.__STARBLADE__.audio.muted = true; });

  // 1) 中枢「图鉴与工具」里的切换按钮 + 面板初始状态
  const hubBtn = await page.evaluate(async () => {
    const hub = window.__STARBLADE_HUB__;
    hub.activeTab = "bestiary"; hub.toggle(true);
    await new Promise(r => setTimeout(r, 80));
    const btn = document.querySelector("#sbx-toggle-latency");
    const exists = !!btn;
    const text = btn?.textContent.replace(/\s+/g, " ").trim();
    btn?.click();
    const on = window.__STARBLADE_INPUT_LATENCY__.visible;
    const panelClassOn = document.getElementById("sbx-latency-panel")?.classList.contains("on");
    document.querySelector("#sbx-toggle-latency")?.click();
    const off = window.__STARBLADE_INPUT_LATENCY__.visible;
    hub.toggle(false);
    return { exists, text, on, panelClassOn, off };
  });
  assert.equal(hubBtn.exists, true, "中枢工具页缺少输入延迟面板按钮");
  assert.ok(hubBtn.text.includes("输入延迟") && hubBtn.text.includes("F3"));
  assert.equal(hubBtn.on, true); assert.equal(hubBtn.panelClassOn, true); assert.equal(hubBtn.off, false);

  // 2) 进入战斗，F3 打开面板
  await page.evaluate(() => {
    const g = window.__STARBLADE__;
    g.audio.muted = true;
    g.startRun(false);
    g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.mines.length = 0; g.hitstop = 0; g.waveDelay = 999;
  });
  await page.waitForTimeout(180);
  await page.evaluate(() => { const g = window.__STARBLADE__; g.enemies.length = 0; g.bullets.length = 0; g.hitstop = 0; g.player.slashCd = 0; });
  const beforeF3 = await page.evaluate(() => ({ visible: window.__STARBLADE_INPUT_LATENCY__.visible, display: getComputedStyle(document.getElementById("sbx-latency-panel")).display, mode: window.__STARBLADE__.mode }));
  assert.equal(beforeF3.mode, "playing");
  assert.equal(beforeF3.visible, false); assert.equal(beforeF3.display, "none");
  await page.keyboard.press("F3");
  await page.waitForTimeout(80);
  const panelInit = await page.evaluate(() => {
    const el = document.getElementById("sbx-latency-panel");
    const r = el.getBoundingClientRect();
    return {
      visible: window.__STARBLADE_INPUT_LATENCY__.visible, display: getComputedStyle(el).display, cls: el.classList.contains("on"),
      text: el.textContent.replace(/\s+/g, " ").trim(), verdict: el.dataset.verdict, budgetFrames: el.dataset.budgetFrames,
      badge: document.getElementById("sbl-badge")?.textContent.trim(), lastMs: document.getElementById("sbl-last-ms")?.textContent.trim(),
      rect: { l: r.left, t: r.top, r: r.right, b: r.bottom }, viewport: { w: innerWidth, h: innerHeight },
    };
  });
  assert.equal(panelInit.visible, true); assert.equal(panelInit.display, "block"); assert.equal(panelInit.cls, true);
  assert.ok(panelInit.text.includes("输入延迟") && panelInit.text.includes("按键→出刀") && panelInit.text.includes("毫秒") && panelInit.text.includes("帧"));
  assert.ok(panelInit.text.includes("≤2 帧") && panelInit.text.includes("立即出刀"));
  assert.equal(panelInit.verdict, "empty"); assert.equal(panelInit.badge, "待测"); assert.equal(panelInit.lastMs, "—"); assert.equal(panelInit.budgetFrames, "2");
  assert.ok(panelInit.rect.l >= 0 && panelInit.rect.t >= 0 && panelInit.rect.r <= panelInit.viewport.w && panelInit.rect.b <= panelInit.viewport.h, "延迟面板应在视口内");
  assert.ok(/1 帧≈\d+(?:\.\d+)? 毫秒/.test(panelInit.text) && /预算 ≤\d+(?:\.\d+)? 毫秒/.test(panelInit.text), `应显示当前帧长预算：${panelInit.text}`);

  // 3) 真实左键点击 x5：按下当次事件立即出刀，0 帧等待、毫秒数 < 1 帧预算
  const measured = await page.evaluate(async () => {
    const g = window.__STARBLADE__, m = window.__STARBLADE_INPUT_LATENCY__;
    g.audio.muted = true;
    m.reset();
    const slashEvents = [];
    const off = g.events.on("slash", ({ attack, weapon }) => slashEvents.push({ at: performance.now(), step: attack.step, weapon: weapon.id }));
    const rect = g.canvas.getBoundingClientRect();
    const x = rect.left + innerWidth * 0.55, y = rect.top + innerHeight * 0.5;
    const trials = [];
    for (let i = 0; i < 5; i++) {
      g.enemies.length = 0; g.bullets.length = 0; g.hitstop = 0; g.player.slashCd = 0;
      await new Promise(r => setTimeout(r, 55));
      const beforeCount = slashEvents.length;
      const pressAt = performance.now();
      g.canvas.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
      const afterDispatch = performance.now();
      const slashImmediate = slashEvents.length === beforeCount + 1;
      const sampleAfter = m.getDiagnostics().samples.at(-1);
      window.dispatchEvent(new MouseEvent("mouseup", { button: 0, clientX: x, clientY: y, bubbles: true }));
      await new Promise(r => setTimeout(r, 30));
      trials.push({
        pressAt: +pressAt.toFixed(2), dispatchMs: +(afterDispatch - pressAt).toFixed(3), slashImmediate,
        event: slashEvents.at(-1), sample: sampleAfter, slashCount: slashEvents.length,
        slashCdAfter: +g.player.slashCd.toFixed(3), comboStepAfter: g.player.comboStep,
      });
    }
    off();
    const diag = m.getDiagnostics();
    const el = document.getElementById("sbx-latency-panel");
    return {
      trials, slashCount: slashEvents.length, diag, stats: diag.stats,
      panel: {
        verdict: el.dataset.verdict, lastMs: el.dataset.lastMs, lastFrames: el.dataset.lastFrames, budgetFrames: el.dataset.budgetFrames,
        badge: document.getElementById("sbl-badge")?.textContent.trim(), lastMsText: document.getElementById("sbl-last-ms")?.textContent.trim(),
        lastFramesText: document.getElementById("sbl-last-frames")?.textContent.trim(),
        text: el.textContent.replace(/\s+/g, " ").trim(),
        avg: document.getElementById("sbl-avg")?.textContent.trim(), p95: document.getElementById("sbl-p95")?.textContent.trim(),
        max: document.getElementById("sbl-max")?.textContent.trim(), count: document.getElementById("sbl-count")?.textContent.trim(),
        over: document.getElementById("sbl-over")?.textContent.trim(), avgFrames: document.getElementById("sbl-avg-frames")?.textContent.trim(),
        imm: document.getElementById("sbl-imm")?.textContent.trim(), bars: el.querySelectorAll(".sbl-bar").length,
      },
    };
  });
  assert.equal(measured.slashCount, 5, "5 次左键应各出刀 1 次");
  assert.deepEqual(measured.trials.map(t => t.event.step), [0, 1, 2, 0, 1], "出刀连段步进应正常轮转");
  for (const tr of measured.trials) {
    assert.equal(tr.slashImmediate, true, "就绪主攻击输入应在按下当次事件立即出刀（去掉等待帧）");
    assert.ok(tr.sample, "每次出刀都应记录延迟采样");
    assert.ok(tr.sample.ms >= 0 && tr.sample.ms < 16.667, `实测按键→出刀应小于一帧：${tr.sample.ms}ms`);
    assert.equal(tr.sample.frames, 0, `立即出刀应等待 0 帧：${tr.sample.frames}`);
    assert.equal(tr.sample.immediate, true);
    assert.equal(tr.sample.overBudget, false);
    assert.equal(tr.sample.source, "mouse"); assert.equal(tr.sample.weapon, "katana");
    assert.ok(tr.slashCdAfter > 0, "出刀后冷却应正常生效"); assert.ok(tr.comboStepAfter >= 0);
  }
  assert.equal(measured.diag.immediateCount, 5); assert.equal(measured.diag.bufferedCount, 0); assert.equal(measured.diag.inputCount, 5);
  assert.equal(measured.diag.removedWaitingFrames, 5);
  assert.equal(measured.diag.budgetFrames, 2); assert.equal(measured.diag.samples.length, 5);
  assert.equal(measured.stats.count, 5); assert.equal(measured.stats.withinBudget, true); assert.equal(measured.stats.overBudgetRecent, 0);
  assert.equal(measured.stats.maxFrames, 0); assert.equal(measured.stats.avgFrames, 0);
  assert.ok(measured.stats.avgMs < 16.667 && measured.stats.maxMs < 16.667);
  assert.equal(measured.stats.verdict, "excellent"); assert.equal(measured.stats.statusLabel, "优秀 ≤1帧");
  assert.equal(measured.panel.verdict, "excellent"); assert.equal(measured.panel.lastFrames, "0"); assert.equal(measured.panel.budgetFrames, "2");
  assert.equal(measured.panel.lastFramesText, "等待 0 帧"); assert.equal(measured.panel.lastMsText, measured.stats.lastMs < 10 ? measured.stats.lastMs.toFixed(1) : String(Math.round(measured.stats.lastMs)));
  assert.ok(measured.panel.badge.includes("优秀") || measured.panel.badge.includes("达标")); assert.equal(measured.panel.count, "5");
  assert.equal(measured.panel.over, "0"); assert.equal(measured.panel.avgFrames, "0.00 帧"); assert.equal(measured.panel.imm, "5");
  assert.equal(measured.panel.avg, measured.stats.avgMs.toFixed(1) + " 毫秒"); assert.equal(measured.panel.max, measured.stats.maxMs.toFixed(1) + " 毫秒");
  assert.equal(measured.panel.bars, 5);
  assert.ok(/^\d+(\.\d+)?$/.test(measured.panel.lastMsText), `面板最近毫秒应可读：${measured.panel.lastMsText}`);
  assert.ok(measured.panel.text.includes("毫秒") && measured.panel.text.includes("等待 0 帧") && measured.panel.text.includes("立即出刀"));

  // 4) 冷却中按键仍走原输入缓冲（不抢跑、不双刀），顿帧/蓄力兵器同样不误触立即出刀
  const buffered = await page.evaluate(async () => {
    const g = window.__STARBLADE__, m = window.__STARBLADE_INPUT_LATENCY__;
    g.enemies.length = 0; g.bullets.length = 0; g.hitstop = 0;
    m.reset();
    let count = 0; const off = g.events.on("slash", () => count++);
    g.player.slashCd = 0.05;
    const rect = g.canvas.getBoundingClientRect();
    const x = rect.left + innerWidth * 0.55, y = rect.top + innerHeight * 0.5;
    g.canvas.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: x, clientY: y, bubbles: true }));
    const slashRightAfterPress = count;
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0, clientX: x, clientY: y, bubbles: true }));
    await new Promise(r => setTimeout(r, 140));
    const afterCooldown = count;
    const diagCooldown = m.getDiagnostics();
    off();
    // 顿帧时不立即出刀，保持缓冲
    g.enemies.length = 0; g.bullets.length = 0; g.player.slashCd = 0; g.hitstop = 0.08; m.reset();
    let hitstopCount = 0; const off2 = g.events.on("slash", () => hitstopCount++);
    g.canvas.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: x, clientY: y, bubbles: true }));
    const hitstopSlashNow = hitstopCount;
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0, clientX: x, clientY: y, bubbles: true }));
    g.hitstop = 0; g.buffers.slash = 0; // 清掉缓冲避免影响后续测试
    off2();
    // 蓄力兵器（冰弦弓）不应被当作点击出刀立即结算
    const prevWeapon = g.weapon.id;
    g.selectWeapon("bow"); g.player.slashCd = 0; g.hitstop = 0; m.reset();
    const inputBefore = m.getDiagnostics().inputCount;
    g.canvas.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: x, clientY: y, bubbles: true }));
    const bowDiag = m.getDiagnostics();
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0, clientX: x, clientY: y, bubbles: true }));
    g.selectWeapon(prevWeapon); g.buffers.slash = 0;
    return {
      slashRightAfterPress, afterCooldown, diagCooldown: { immediateCount: diagCooldown.immediateCount, bufferedCount: diagCooldown.bufferedCount, inputCount: diagCooldown.inputCount, sample: diagCooldown.samples.at(-1) },
      hitstopSlashNow, hitstopSlashCount: hitstopCount,
      bow: { inputBefore, inputAfter: bowDiag.inputCount, pending: bowDiag.pending, immediateCount: bowDiag.immediateCount, weapon: bowDiag.lastError },
    };
  });
  assert.equal(buffered.slashRightAfterPress, 0, "冷却中按下不应抢跑立即出刀");
  assert.equal(buffered.afterCooldown, 1, "冷却结束后原输入缓冲应正常出刀一次");
  assert.ok(buffered.diagCooldown.bufferedCount >= 1, "冷却等待应记为缓冲路径"); assert.equal(buffered.diagCooldown.immediateCount, 0);
  assert.ok(buffered.diagCooldown.sample && buffered.diagCooldown.sample.immediate === false, "冷却等待采样不应标为立即出刀");
  assert.equal(buffered.hitstopSlashNow, 0, "顿帧期间不应绕过缓冲立即出刀");
  assert.equal(buffered.bow.inputBefore, buffered.bow.inputAfter, "蓄力兵器按下不纳入点击出刀测量"); assert.equal(buffered.bow.pending, null); assert.equal(buffered.bow.immediateCount, 0);

  // 5) 重新测一次正常立即出刀恢复达标显示；F3 可关闭/打开面板
  await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.muted = true; g.enemies.length = 0; g.bullets.length = 0; g.hitstop = 0; g.player.slashCd = 0; window.__STARBLADE_INPUT_LATENCY__.reset(); });
  await page.evaluate(async () => {
    const g = window.__STARBLADE__, m = window.__STARBLADE_INPUT_LATENCY__;
    g.player.slashCd = 0;
    const rect = g.canvas.getBoundingClientRect();
    g.canvas.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: rect.left + innerWidth * 0.55, clientY: rect.top + innerHeight * 0.5, bubbles: true }));
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0, bubbles: true }));
    await new Promise(r => setTimeout(r, 30));
    m.updatePanel();
  });
  const finalState = await page.evaluate(() => {
    const m = window.__STARBLADE_INPUT_LATENCY__, el = document.getElementById("sbx-latency-panel");
    const r = el.getBoundingClientRect();
    return { visible: m.visible, clazz: el.classList.contains("on"), display: getComputedStyle(el).display, verdict: el.dataset.verdict, badge: document.getElementById("sbl-badge")?.textContent.trim(), lastFrames: el.dataset.lastFrames, lastMs: Number(el.dataset.lastMs), stats: m.getStats(), rect: { l: r.left, t: r.top, r: r.right, b: r.bottom }, vw: innerWidth, vh: innerHeight, doc: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight } };
  });
  assert.equal(finalState.visible, true); assert.equal(finalState.clazz, true); assert.equal(finalState.display, "block");
  assert.equal(finalState.verdict, "excellent"); assert.ok(finalState.badge.includes("优秀"));
  assert.equal(finalState.lastFrames, "0"); assert.ok(finalState.lastMs >= 0 && finalState.lastMs < 16.667);
  assert.equal(finalState.stats.overBudgetRecent, 0); assert.equal(finalState.stats.withinBudget, true);
  assert.ok(finalState.rect.l >= 0 && finalState.rect.t >= 0 && finalState.rect.r <= finalState.vw && finalState.rect.b <= finalState.vh);
  assert.ok(finalState.doc.sw <= finalState.doc.iw && finalState.doc.sh <= finalState.doc.ih);
  await page.keyboard.press("F3");
  await page.waitForTimeout(70);
  const offState = await page.evaluate(() => ({ visible: window.__STARBLADE_INPUT_LATENCY__.visible, display: getComputedStyle(document.getElementById("sbx-latency-panel")).display, clazz: document.getElementById("sbx-latency-panel").classList.contains("on") }));
  assert.equal(offState.visible, false); assert.equal(offState.display, "none"); assert.equal(offState.clazz, false);
  await page.keyboard.press("F3");
  await page.waitForTimeout(70);
  assert.equal(await page.evaluate(() => window.__STARBLADE_INPUT_LATENCY__.visible), true);

  // 6) 1920×1080 面板与页面零溢出
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(140);
  const layout1080 = await page.evaluate(() => {
    const el = document.getElementById("sbx-latency-panel"); const r = el.getBoundingClientRect();
    return { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight, r: { l: r.left, t: r.top, r: r.right, b: r.bottom }, display: getComputedStyle(el).display };
  });
  assert.equal(layout1080.display, "block");
  assert.ok(layout1080.r.l >= 0 && layout1080.r.t >= 0 && layout1080.r.r <= layout1080.iw && layout1080.r.b <= layout1080.ih);
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    pure: { budgetFrames: L.LATENCY_BUDGET_FRAMES, sample: L.normalizeLatencySample({ ms: 0.4, frames: 0, immediate: true }) },
    hubBtn, beforeF3, panelInit,
    measured: { stats: measured.stats, immediateCount: measured.diag.immediateCount, removedWaitingFrames: measured.diag.removedWaitingFrames, trials: measured.trials.map(t => ({ dispatchMs: t.dispatchMs, slashImmediate: t.slashImmediate, sample: t.sample, step: t.event.step })), panel: measured.panel },
    buffered, finalState: { visible: finalState.visible, verdict: finalState.verdict, badge: finalState.badge, lastMs: finalState.lastMs, lastFrames: finalState.lastFrames, stats: finalState.stats, rect: finalState.rect },
    offState, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0021 输入延迟测量检查通过");
} finally {
  await browser?.close();
  server.kill();
}
