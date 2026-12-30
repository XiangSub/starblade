// V0176 暴风雪声场检查：风声随能见度起伏（越低越强越急），冰面滑行低通压低变闷，连续阵风与游戏滑行接入。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-blizzard-soundscape.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const B = await import("../src/blizzard-soundscape.js");
assert.equal(B.BLIZZARD_DEFAULT_VISIBILITY, 0.65);
assert.equal(B.BLIZZARD_MIN_CUTOFF, 140);
// 能见度 → 风声参数：能见度越低，风声越强/越急/越亮/越厚
{
  const clear = B.visibilityWindProfile(1);
  assert.equal(clear.visibility, 1); assert.equal(clear.percent, 100); assert.equal(clear.intensity, 0);
  assert.equal(clear.windGain, 0.06); assert.equal(clear.gustRate, 0.22); assert.equal(clear.gustDepth, 0.12);
  assert.equal(clear.bandCenter, 360); assert.equal(clear.lowpassHz, 950); assert.equal(clear.rumbleGain, 0.05); assert.equal(clear.whistleGain, 0.015);
  assert.ok(clear.label.includes("能见度良好"));
  const storm = B.visibilityWindProfile(0);
  assert.equal(storm.percent, 0); assert.equal(storm.intensity, 1);
  assert.equal(storm.windGain, 0.52); assert.equal(storm.gustRate, 1.77); assert.equal(storm.gustDepth, 0.7);
  assert.equal(storm.bandCenter, 880); assert.equal(storm.lowpassHz, 2100); assert.equal(storm.rumbleGain, 0.37); assert.equal(storm.whistleGain, 0.175);
  assert.equal(storm.label, "暴风雪肆虐");
  const mids = [0.05, 0.2, 0.35, 0.55, 0.7, 0.85, 0.99].map(v => B.visibilityWindProfile(v));
  for (let i = 1; i < mids.length; i++) {
    const lo = mids[i - 1], hi = mids[i];
    assert.ok(hi.visibility > lo.visibility);
    assert.ok(hi.windGain < lo.windGain, "能见度越高风声增益应越低");
    assert.ok(hi.gustRate < lo.gustRate, "能见度越高阵风越慢");
    assert.ok(hi.gustDepth < lo.gustDepth);
    assert.ok(hi.bandCenter < lo.bandCenter);
    assert.ok(hi.lowpassHz < lo.lowpassHz);
    assert.ok(hi.rumbleGain < lo.rumbleGain);
    assert.ok(hi.whistleGain < lo.whistleGain);
  }
  assert.equal(B.visibilityWindProfile(0.8).label, "能见度良好 · 微风");
  assert.equal(B.visibilityWindProfile(0.65).label, "风雪渐起");
  assert.equal(B.visibilityWindProfile(0.3).label, "白毛风逼近");
  assert.equal(B.visibilityWindProfile(0.1).label, "暴风雪肆虐");
  assert.equal(B.visibilityWindProfile(-5).visibility, 0);
  assert.equal(B.visibilityWindProfile(9).visibility, 1);
  assert.equal(B.visibilityWindProfile("bad").visibility, B.BLIZZARD_DEFAULT_VISIBILITY);
}
// 滑行变闷：低通大幅压低、哨音被吸走、低频略抬、增益略降
{
  const base = B.visibilityWindProfile(0.3);
  const dry = B.applySlideMuffle(base, false);
  assert.equal(dry.muffled, false); assert.equal(dry.sliding, false); assert.equal(dry.muffleAmount, 0);
  assert.equal(dry.effectiveCutoff, base.lowpassHz); assert.equal(dry.effectiveGain, base.windGain); assert.equal(dry.effectiveWhistle, base.whistleGain);
  const slow = B.applySlideMuffle(base, true, 30);
  const fast = B.applySlideMuffle(base, true, 320);
  assert.equal(slow.muffled, true); assert.equal(fast.muffled, true); assert.equal(fast.sliding, true); assert.equal(fast.slideSpeed, 320);
  assert.ok(fast.muffleAmount > slow.muffleAmount && fast.muffleAmount <= 1);
  assert.ok(fast.effectiveCutoff < base.lowpassHz * 0.4, `滑行应把低通压到 40% 以下：${fast.effectiveCutoff}/${base.lowpassHz}`);
  assert.ok(fast.effectiveCutoff >= B.BLIZZARD_MIN_CUTOFF);
  assert.ok(fast.effectiveWhistle < base.whistleGain * 0.2, "滑行时高频哨音应被明显吸走");
  assert.ok(fast.effectiveGain < base.windGain, "滑行风声总增益应略降");
  assert.ok(fast.effectiveRumble > base.rumbleGain, "滑行时低频闷响应略增");
  assert.ok(fast.effectiveBandCenter < base.bandCenter);
  assert.ok(fast.soundLabel.includes("滑行闷响"));
  assert.ok(slow.effectiveCutoff > fast.effectiveCutoff, "速度越快闷得越深");
  const stormBase = B.visibilityWindProfile(0.05);
  const stormMuffled = B.applySlideMuffle(stormBase, true, 260);
  assert.ok(stormMuffled.effectiveCutoff >= B.BLIZZARD_MIN_CUTOFF); assert.ok(stormMuffled.effectiveCutoff < stormBase.lowpassHz);
  const summary = B.blizzardSummary(0.3, true, 220);
  assert.equal(summary.percent, 30); assert.equal(summary.sliding, true); assert.ok(summary.muffled && summary.muffleAmount > 0);
  assert.ok(summary.cutoffHz < base.lowpassHz * 0.5);
}
// 阵风调度：能见度越低阵风越密越强
{
  const clear = B.buildBlizzardGusts({ visibility: 0.95, duration: 2, seed: 11 });
  const mid = B.buildBlizzardGusts({ visibility: 0.5, duration: 2, seed: 11 });
  const storm = B.buildBlizzardGusts({ visibility: 0.1, duration: 2, seed: 11 });
  assert.ok(clear.length < mid.length && mid.length < storm.length, `阵风数量应随能见度下降增加：${clear.length}/${mid.length}/${storm.length}`);
  assert.equal(clear.length, Math.round(B.visibilityWindProfile(0.95).gustRate * 2));
  assert.equal(storm.length, Math.round(B.visibilityWindProfile(0.1).gustRate * 2));
  for (const arr of [clear, mid, storm]) {
    for (let i = 0; i < arr.length; i++) {
      const g = arr[i];
      assert.ok(g.t >= 0 && g.t < 2); if (i > 0) assert.ok(g.t > arr[i - 1].t, "阵风时间应递增");
      assert.ok(g.amp > 0 && g.dur > 0 && g.freq > 0 && g.pan >= -0.7 && g.pan <= 0.7);
    }
  }
  const meanAmp = arr => arr.reduce((a, g) => a + g.amp, 0) / arr.length;
  assert.ok(meanAmp(storm) > meanAmp(clear), "暴风雪阵风平均强度应更高");
  assert.deepEqual(storm, B.buildBlizzardGusts({ visibility: 0.1, duration: 2, seed: 11 }), "同种子阵风应确定性一致");
  assert.notDeepEqual(storm, B.buildBlizzardGusts({ visibility: 0.1, duration: 2, seed: 12 }));
  const gap = arr => { const g = []; for (let i = 1; i < arr.length; i++) g.push(arr[i].t - arr[i - 1].t); return Math.max(...g); };
  assert.ok(gap(storm) < gap(mid) && gap(mid) < gap(clear) || storm.length > mid.length, "暴风雪阵风更密");
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14521 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_BLIZZARD__ && window.__STARBLADE_JUKEBOX__ && window.__STARBLADE_REVERB__, null, { timeout: 15000 });
  await page.evaluate(async () => {
    window.__STARBLADE__.audio.muted = false;
    for (const k of ["starblade_jukebox_v1", "starblade_reverb_space_v1"]) localStorage.removeItem(k);
    const a = window.__STARBLADE__.audio; a.unlock();
    if (a.ctx && a.ctx.state !== "running") await a.ctx.resume();
  });
  await page.waitForTimeout(300);

  // 1) 电台页暴风雪声场面板
  await page.click("#btn-armory");
  await page.waitForTimeout(260);
  await page.click("#btn-open-hub");
  await page.waitForTimeout(300);
  await page.click('[data-tab="jukebox"]');
  await page.click(".sbx-audio-labs > summary"); // 声音试验收在折叠栏里，先展开
  await page.waitForTimeout(200);
  const panel = await page.evaluate(() => {
    const el = document.getElementById("sbx-blizzard-panel");
    const slider = el?.querySelector("#blizzard-visibility");
    return {
      exists: !!el,
      title: el?.querySelector(".sbbz-title")?.textContent.replace(/\s+/g, " ").trim(),
      vis: el?.dataset.blizzardVis, sliding: el?.dataset.blizzardSliding, running: el?.dataset.blizzardRunning,
      slider: slider ? { min: slider.min, max: slider.max, value: slider.value } : null,
      presets: el ? [...el.querySelectorAll("[data-blizzard-vis]")].map(b => b.dataset.blizzardVis) : [],
      hasSlide: !!el?.querySelector("[data-blizzard-slide]"), hasPlay: !!el?.querySelector("[data-blizzard-play]"),
      status: el?.querySelector("#blizzard-status")?.textContent.replace(/\s+/g, " ").trim(),
      meta: el?.querySelector(".sbbz-meta")?.textContent.replace(/\s+/g, " ").trim(),
      bars: el?.querySelectorAll(".sbbz-bar").length,
      overflow: { sw: document.documentElement.scrollWidth, iw: innerWidth },
    };
  });
  assert.equal(panel.exists, true, "电台页缺少暴风雪声场面板");
  assert.ok(panel.title.includes("暴风雪声场") && panel.title.includes("能见度") && panel.title.includes("滑行"));
  assert.equal(panel.vis, "65"); assert.equal(panel.sliding, "0"); assert.equal(panel.running, "0");
  assert.deepEqual(panel.slider, { min: "0", max: "100", value: "65" });
  assert.deepEqual(panel.presets, ["100", "65", "30", "5"]);
  assert.equal(panel.hasSlide, true); assert.equal(panel.hasPlay, true);
  assert.ok(panel.status.includes("能见度 65%") && panel.status.includes("风雪渐起"));
  assert.equal(panel.bars, 12); assert.ok(panel.overflow.sw <= panel.overflow.iw);

  // 2) 启动声场：真实噪声节点建立
  await page.click("[data-blizzard-play]");
  await page.waitForTimeout(220);
  const started = await page.evaluate(() => {
    const m = window.__STARBLADE_BLIZZARD__, d = m.getDiagnostics();
    return { diag: d, panelRunning: document.getElementById("sbx-blizzard-panel")?.dataset.blizzardRunning, status: document.getElementById("blizzard-status")?.textContent.replace(/\s+/g, " ").trim(), playText: document.querySelector("[data-blizzard-play]")?.textContent.trim() };
  });
  assert.equal(started.diag.running, true); assert.equal(started.diag.ctxState, "running");
  assert.equal(started.diag.nodesCreated, true); assert.equal(started.diag.nodes.sourceCount, 3, "应创建风声/低频/哨音三层噪声源");
  assert.equal(started.panelRunning, "1"); assert.ok(started.playText.includes("停止声场"));
  assert.ok(started.status.includes("暴风雪声场已启动"));
  assert.equal(started.diag.percent, 65);

  // 3) 能见度预设：晴朗 → 白毛风 → 暴风雪，风声增益/低通/阵风/哨音随能见度下降上升
  await page.click('[data-blizzard-vis="100"]');
  await page.waitForTimeout(120);
  const clear = await page.evaluate(() => {
    const m = window.__STARBLADE_BLIZZARD__, d = m.getDiagnostics();
    return { d, panel: { vis: document.getElementById("sbx-blizzard-panel")?.dataset.blizzardVis, cutoff: document.getElementById("sbx-blizzard-panel")?.dataset.blizzardCutoff, gain: document.getElementById("sbx-blizzard-panel")?.dataset.blizzardGain, status: document.getElementById("blizzard-status")?.textContent.replace(/\s+/g, " ").trim(), meta: document.querySelector(".sbbz-meta")?.textContent.replace(/\s+/g, " ").trim() } };
  });
  assert.equal(clear.d.percent, 100); assert.ok(clear.d.label.includes("能见度良好"));
  assert.equal(clear.d.windGain, 0.06); assert.equal(clear.d.cutoff, 950); assert.equal(clear.d.gustRate, 0.22);
  assert.equal(clear.d.effective.effectiveCutoff, 950); assert.equal(clear.d.effective.effectiveWhistle, 0.015);
  assert.ok(clear.d.nodes.windGain > 0 && clear.d.nodes.windGain < 0.2);
  assert.ok(clear.d.nodes.windCutoff >= 800 && clear.d.nodes.windCutoff <= 2100, `节点低通应更新：${clear.d.nodes.windCutoff}`);
  assert.equal(clear.panel.vis, "100"); assert.ok(clear.panel.status.includes("能见度 100%") && clear.panel.status.includes("微风"));
  assert.ok(clear.panel.meta.includes("低通 950Hz") && clear.panel.meta.includes("阵风 0.22/s"));
  const clearNodeCut = clear.d.nodes.windCutoff, clearNodeGain = clear.d.nodes.windGain;
  await page.click('[data-blizzard-vis="30"]');
  await page.waitForTimeout(140);
  const mid = await page.evaluate(() => {
    const m = window.__STARBLADE_BLIZZARD__, d = m.getDiagnostics();
    return { d, meta: document.querySelector(".sbbz-meta")?.textContent.replace(/\s+/g, " ").trim(), status: document.getElementById("blizzard-status")?.textContent.replace(/\s+/g, " ").trim(), activePreset: document.querySelector("[data-blizzard-vis].on")?.dataset.blizzardVis };
  });
  assert.equal(mid.d.percent, 30); assert.equal(mid.d.label, "白毛风逼近");
  assert.ok(mid.d.windGain > clear.d.windGain); assert.ok(mid.d.cutoff > clear.d.cutoff); assert.ok(mid.d.gustRate > clear.d.gustRate);
  assert.ok(mid.d.rumbleGain > clear.d.rumbleGain); assert.ok(mid.d.whistleGain > clear.d.whistleGain);
  assert.ok(mid.d.nodes.windCutoff > clearNodeCut, `能见度下降后低通应升高：${clearNodeCut}→${mid.d.nodes.windCutoff}`);
  assert.ok(mid.d.nodes.windGain > clearNodeGain);
  assert.equal(mid.activePreset, "30");
  assert.ok(mid.meta.includes(`低通 ${mid.d.cutoff}Hz`)); assert.ok(mid.status.includes("能见度 30%") && mid.status.includes("白毛风"));
  await page.click('[data-blizzard-vis="5"]');
  await page.waitForTimeout(140);
  const storm = await page.evaluate(() => {
    const m = window.__STARBLADE_BLIZZARD__, d = m.getDiagnostics();
    return { d, status: document.getElementById("blizzard-status")?.textContent.replace(/\s+/g, " ").trim(), meta: document.querySelector(".sbbz-meta")?.textContent.replace(/\s+/g, " ").trim() };
  });
  assert.equal(storm.d.percent, 5); assert.equal(storm.d.label, "暴风雪肆虐");
  assert.ok(storm.d.windGain > mid.d.windGain); assert.ok(storm.d.cutoff > mid.d.cutoff); assert.ok(storm.d.gustRate > mid.d.gustRate);
  assert.ok(storm.d.nodes.windCutoff > mid.d.nodes.windCutoff);
  assert.ok(storm.status.includes("能见度 5%") && storm.status.includes("暴风雪肆虐"));
  assert.ok(storm.meta.includes("低通 2042Hz") || storm.meta.includes(`低通 ${storm.d.cutoff}Hz`));

  // 4) 滑行变闷：低通大降/哨音吸收/增益略降/闷度上升，切回恢复
  await page.click('[data-blizzard-vis="30"]');
  await page.waitForTimeout(120);
  const beforeSlide = await page.evaluate(() => window.__STARBLADE_BLIZZARD__.getDiagnostics());
  await page.click("[data-blizzard-slide]");
  await page.waitForTimeout(160);
  const slide = await page.evaluate(() => {
    const m = window.__STARBLADE_BLIZZARD__, d = m.getDiagnostics();
    return { d, panelSliding: document.getElementById("sbx-blizzard-panel")?.dataset.blizzardSliding, panelCutoff: document.getElementById("sbx-blizzard-panel")?.dataset.blizzardCutoff, status: document.getElementById("blizzard-status")?.textContent.replace(/\s+/g, " ").trim(), statusMuffled: document.getElementById("blizzard-status")?.classList.contains("muffled"), btn: document.querySelector("[data-blizzard-slide]")?.textContent.trim(), meta: document.querySelector(".sbbz-meta")?.textContent.replace(/\s+/g, " ").trim(), slideBars: document.querySelectorAll(".sbbz-bar.slide").length };
  });
  assert.equal(slide.d.sliding, true); assert.equal(slide.panelSliding, "1");
  assert.ok(slide.d.muffleAmount >= 0.8); assert.ok(slide.d.cutoff < beforeSlide.cutoff * 0.45, `滑行低通应大幅下降：${beforeSlide.cutoff}→${slide.d.cutoff}`);
  assert.ok(slide.d.whistleGain < beforeSlide.whistleGain * 0.25);
  assert.ok(slide.d.windGain < beforeSlide.windGain);
  assert.ok(slide.d.rumbleGain > beforeSlide.rumbleGain);
  assert.ok(slide.d.nodes.windCutoff < beforeSlide.nodes.windCutoff * 0.6, `真实节点低通应随滑行压低：${beforeSlide.nodes.windCutoff}→${slide.d.nodes.windCutoff}`);
  assert.equal(slide.panelCutoff, String(slide.d.cutoff));
  assert.equal(slide.statusMuffled, true); assert.ok(slide.status.includes("冰面滑行") && slide.status.includes("变闷"));
  assert.ok(slide.btn.includes("滑行中") && slide.btn.includes("ON")); assert.ok(slide.meta.includes(`闷度 ${Math.round(slide.d.muffleAmount * 100)}%`));
  assert.equal(slide.slideBars, 12);
  await page.click("[data-blizzard-slide]");
  await page.waitForTimeout(140);
  const afterSlide = await page.evaluate(() => { const m = window.__STARBLADE_BLIZZARD__, d = m.getDiagnostics(); return { d, status: document.getElementById("blizzard-status")?.textContent.replace(/\s+/g, " ").trim(), panelSliding: document.getElementById("sbx-blizzard-panel")?.dataset.blizzardSliding }; });
  assert.equal(afterSlide.d.sliding, false); assert.equal(afterSlide.panelSliding, "0");
  assert.equal(afterSlide.d.cutoff, beforeSlide.cutoff); assert.ok(afterSlide.d.muffleAmount === 0);
  assert.ok(afterSlide.d.nodes.windCutoff > slide.d.nodes.windCutoff);
  assert.ok(afterSlide.status.includes("停止滑行") && afterSlide.status.includes("恢复清晰"));

  // 5) 滑块实时调整（input 事件）与自由能见度
  const slider = await page.evaluate(() => {
    const el = document.getElementById("blizzard-visibility");
    el.value = "78"; el.dispatchEvent(new Event("input", { bubbles: true }));
    const m = window.__STARBLADE_BLIZZARD__, d = m.getDiagnostics();
    const live = { percent: d.percent, label: d.label, readout: document.getElementById("blizzard-vis-readout")?.textContent, status: document.getElementById("blizzard-status")?.textContent.replace(/\s+/g, " ").trim(), meta: document.querySelector(".sbbz-meta")?.textContent.replace(/\s+/g, " ").trim(), gain: d.windGain, cutoff: d.cutoff };
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return { live, afterChangePercent: m.getDiagnostics().percent, panelVis: document.getElementById("sbx-blizzard-panel")?.dataset.blizzardVis };
  });
  assert.equal(slider.live.percent, 78); assert.ok(slider.live.label.includes("能见度良好"));
  assert.equal(slider.live.readout, "78%"); assert.ok(slider.live.status.includes("能见度 78%"));
  assert.ok(slider.live.meta.includes(`低通 ${slider.live.cutoff}Hz`));
  assert.equal(slider.afterChangePercent, 78); assert.equal(slider.panelVis, "78");

  // 6) 连续阵风：运行一段时间有阵风产生，暴风雪更密；停止后不再增加
  await page.click('[data-blizzard-vis="5"]');
  await page.waitForTimeout(100);
  const gustsBefore = await page.evaluate(() => window.__STARBLADE_BLIZZARD__.getDiagnostics().gustCount);
  await page.waitForTimeout(1250);
  const gustsAfter = await page.evaluate(() => {
    const m = window.__STARBLADE_BLIZZARD__, d = m.getDiagnostics();
    return { gustCount: d.gustCount, recent: d.recentGusts, status: d.label, vis: d.percent, nodeCount: m.engine.nodes?.srcs?.length || 0 };
  });
  assert.ok(gustsAfter.gustCount > gustsBefore, `连续运行应产生阵风事件：${gustsBefore}→${gustsAfter.gustCount}`);
  assert.ok(gustsAfter.recent.length > 0 && gustsAfter.recent.at(-1).visibility === 5 && gustsAfter.recent.at(-1).sliding === false, "最新阵风日志应反映当前低能见度");

  // 7) 游戏滑行接入：冰面滑行自动变闷、离开自动恢复
  const hook = await page.evaluate(() => {
    const g = window.__STARBLADE__, m = window.__STARBLADE_BLIZZARD__;
    m.setVisibility(0.4, { source: "test" });
    m.setSliding(false, 0, { source: "test" });
    const oldPlayer = g.player;
    const fake = { x: 800, y: 700, onIceSheet: true, __iceSlideX: 240, __iceSlideY: 18, vx: 230, vy: 20 };
    g.player = fake;
    m._onGameStep(0.05);
    const on = m.getDiagnostics();
    fake.onIceSheet = false; fake.__iceSlideX = 0; fake.__iceSlideY = 0; fake.vx = 0; fake.vy = 0;
    m._onGameStep(0.05);
    const off = m.getDiagnostics();
    g.player = oldPlayer;
    return { on, off };
  });
  assert.equal(hook.on.sliding, true, "冰面滑行应自动切到变闷"); assert.ok(hook.on.muffleAmount > 0.5);
  assert.ok(hook.on.cutoff < B.visibilityWindProfile(0.4).lowpassHz * 0.5);
  assert.equal(hook.on.lastState.source, "game");
  assert.equal(hook.off.sliding, false); assert.equal(hook.off.cutoff, B.visibilityWindProfile(0.4).lowpassHz);
  // 停止连续声场
  await page.click("[data-blizzard-play]");
  await page.waitForTimeout(100);
  const stopped = await page.evaluate(() => ({ d: window.__STARBLADE_BLIZZARD__.getDiagnostics(), panelRunning: document.getElementById("sbx-blizzard-panel")?.dataset.blizzardRunning, btn: document.querySelector("[data-blizzard-play]")?.textContent.trim() }));
  assert.equal(stopped.d.running, false); assert.equal(stopped.panelRunning, "0"); assert.ok(stopped.btn.includes("启动声场"));

  // 8) 布局与错误
  const layout = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout.sw <= layout.iw && layout.sh <= layout.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(120);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    profiles: [1, 0.65, 0.3, 0.05, 0].map(v => B.visibilityWindProfile(v)),
    muffle: { dry: B.applySlideMuffle(B.visibilityWindProfile(0.3), false, 0), slow: B.applySlideMuffle(B.visibilityWindProfile(0.3), true, 30), fast: B.applySlideMuffle(B.visibilityWindProfile(0.3), true, 320) },
    gusts: { clear: B.buildBlizzardGusts({ visibility: 0.95, duration: 2, seed: 11 }).length, mid: B.buildBlizzardGusts({ visibility: 0.5, duration: 2, seed: 11 }).length, storm: B.buildBlizzardGusts({ visibility: 0.1, duration: 2, seed: 11 }).length },
    panel, started,
    clear: { percent: clear.d.percent, label: clear.d.label, windGain: clear.d.windGain, cutoff: clear.d.cutoff, gustRate: clear.d.gustRate, nodeCutoff: clear.d.nodes.windCutoff, panel: clear.panel },
    mid: { percent: mid.d.percent, label: mid.d.label, windGain: mid.d.windGain, cutoff: mid.d.cutoff, gustRate: mid.d.gustRate, nodeCutoff: mid.d.nodes.windCutoff },
    storm: { percent: storm.d.percent, label: storm.d.label, windGain: storm.d.windGain, cutoff: storm.d.cutoff, gustRate: storm.d.gustRate, nodeCutoff: storm.d.nodes.windCutoff, status: storm.status },
    slide: { before: { cutoff: beforeSlide.cutoff, nodeCutoff: beforeSlide.nodes.windCutoff, gain: beforeSlide.windGain, whistle: beforeSlide.whistleGain, rumble: beforeSlide.rumbleGain }, after: { cutoff: slide.d.cutoff, nodeCutoff: slide.d.nodes.windCutoff, gain: slide.d.windGain, whistle: slide.d.whistleGain, rumble: slide.d.rumbleGain, muffleAmount: slide.d.muffleAmount, status: slide.status, btn: slide.btn } },
    afterSlide: { cutoff: afterSlide.d.cutoff, nodeCutoff: afterSlide.d.nodes.windCutoff, status: afterSlide.status },
    slider, gusts: { before: gustsBefore, after: gustsAfter }, hook: { onSliding: hook.on.sliding, onCutoff: hook.on.cutoff, onMuffle: hook.on.muffleAmount, offSliding: hook.off.sliding, offCutoff: hook.off.cutoff }, stopped: { running: stopped.d.running, panelRunning: stopped.panelRunning },
    layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0176 暴风雪声场检查通过");
} finally {
  await browser?.close();
  server.kill();
}
