// V0177 体温心跳检查：体温低于三成环境声渐隐，独立 body 总线只剩心跳和呼吸，游戏体温字段与事件接入。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-body-heartbeat.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const H = await import("../src/body-heartbeat.js");
assert.equal(H.BODY_TEMP_THRESHOLD, 0.3);
assert.equal(H.BODY_TEMP_DEFAULT, 0.75);
// 体温映射：>=30% 环境声满、无心跳呼吸；<30% 环境声渐隐、心跳/呼吸增益与频率上升
{
  const normal = H.temperatureAudioMix(0.75);
  assert.equal(normal.hypothermic, false); assert.equal(normal.ambientGain, 1); assert.equal(normal.ambientFadeAmount, 0);
  assert.equal(normal.heartbeatGain, 0); assert.equal(normal.breathingGain, 0);
  assert.equal(normal.heartBpm, 58); assert.equal(normal.breathRate, 14); assert.equal(normal.ambientCutoff, 18000);
  assert.ok(normal.stage.includes("体温正常"));
  const edge = H.temperatureAudioMix(0.3);
  assert.equal(edge.hypothermic, false); assert.equal(edge.ambientGain, 1); assert.equal(edge.heartbeatGain, 0); assert.equal(edge.breathingGain, 0);
  const p29 = H.temperatureAudioMix(0.29);
  assert.equal(p29.hypothermic, true); assert.ok(p29.ambientGain < 1 && p29.ambientGain > 0.9);
  assert.ok(p29.heartbeatGain > 0 && p29.heartbeatGain < 0.25); assert.ok(p29.breathingGain > 0 && p29.breathingGain < 0.12);
  assert.ok(Math.abs(p29.ambientGain - (0.27 / 0.28)) < 0.002);
  assert.ok(p29.stage.includes("失温") && p29.stage.includes("环境声渐隐"));
  const p15 = H.temperatureAudioMix(0.15);
  assert.equal(p15.percent, 15); assert.ok(Math.abs(p15.ambientGain - 0.4643) < 0.002);
  assert.ok(p15.heartbeatGain > p29.heartbeatGain && p15.breathingGain > p29.breathingGain);
  assert.ok(p15.heartBpm > p29.heartBpm && p15.breathRate > p29.breathRate);
  assert.ok(p15.ambientCutoff < p29.ambientCutoff && p15.ambientCutoff === 10000);
  assert.equal(p15.heartBpm, 77); assert.equal(p15.breathRate, 21);
  const p5 = H.temperatureAudioMix(0.05);
  assert.ok(p5.ambientGain > 0.09 && p5.ambientGain < 0.13);
  assert.ok(p5.heartbeatGain > 0.8 && p5.breathingGain > 0.7);
  assert.equal(p5.heartBpm, 90); assert.equal(p5.breathRate, 26);
  assert.ok(p5.stage.includes("重度失温") && p5.stage.includes("只剩心跳与呼吸"));
  const p2 = H.temperatureAudioMix(0.02), p0 = H.temperatureAudioMix(0);
  assert.equal(p2.ambientGain, 0); assert.equal(p0.ambientGain, 0); assert.equal(p0.onlyHeartbeatBreath, true);
  assert.equal(p0.ambientFadeAmount, 1);
  assert.ok(p0.heartbeatGain >= 0.9 && p0.breathingGain >= 0.8);
  // 单调性
  let prev = null;
  for (const t of [0, 0.05, 0.1, 0.15, 0.2, 0.24, 0.28, 0.3, 0.5, 1]) {
    const m = H.temperatureAudioMix(t);
    if (prev) {
      assert.ok(m.ambientGain >= prev.ambientGain, "体温回升环境声应回升");
      assert.ok(m.heartbeatGain <= prev.heartbeatGain, "体温回升心跳增益应下降");
      assert.ok(m.breathingGain <= prev.breathingGain);
      assert.ok(m.heartBpm <= prev.heartBpm && m.breathRate <= prev.breathRate);
      assert.ok(m.ambientCutoff >= prev.ambientCutoff);
    }
    prev = m;
  }
  assert.equal(H.temperatureAudioMix(-1).temperature, 0);
  assert.equal(H.temperatureAudioMix(9).temperature, 1);
  assert.equal(H.temperatureAudioMix("bad").percent, 75);
  assert.ok(H.bodyTempStage(0.2).includes("失温"));
}
// 寒冷事件调度：>=30% 无事件；体温越低，心跳/呼吸越密越强
{
  assert.deepEqual(H.buildColdBodyEvents({ temperature: 0.6, duration: 2, seed: 1 }).heartbeats, []);
  assert.deepEqual(H.buildColdBodyEvents({ temperature: 0.6, duration: 2, seed: 1 }).breaths, []);
  assert.deepEqual(H.buildColdBodyEvents({ temperature: 0.3, duration: 2, seed: 1 }).heartbeats, []);
  const a = H.buildColdBodyEvents({ temperature: 0.25, duration: 3, seed: 7 });
  const b = H.buildColdBodyEvents({ temperature: 0.05, duration: 3, seed: 7 });
  assert.equal(a.mix.hypothermic, true); assert.equal(b.mix.hypothermic, true);
  assert.ok(b.heartbeats.length > a.heartbeats.length, `低体温心跳事件应更密：${a.heartbeats.length}→${b.heartbeats.length}`);
  assert.ok(b.breaths.length > a.breaths.length, `低体温呼吸事件应更密：${a.breaths.length}→${b.breaths.length}`);
  const avg = (arr, k) => arr.reduce((s, x) => s + x[k], 0) / arr.length;
  assert.ok(avg(b.heartbeats, "gain") > avg(a.heartbeats, "gain"));
  assert.ok(avg(b.breaths, "gain") > avg(a.breaths, "gain"));
  for (const [ev, maxT] of [[a.heartbeats, 3], [b.heartbeats, 3], [a.breaths, 3], [b.breaths, 3]]) {
    for (let i = 0; i < ev.length; i++) {
      assert.ok(ev[i].t >= 0 && ev[i].t < maxT);
      if (i > 0) assert.ok(ev[i].t >= ev[i - 1].t);
    }
  }
  assert.equal(a.heartbeats[0].thumps, 2); assert.equal(a.heartbeats[0].bpm, a.mix.heartBpm);
  assert.equal(a.breaths[0].phase, "inhale"); assert.equal(a.breaths[1].phase, "exhale");
  assert.equal(a.breaths[0].filterHz, 620); assert.equal(a.breaths[1].filterHz, 410);
  assert.deepEqual(a, H.buildColdBodyEvents({ temperature: 0.25, duration: 3, seed: 7 }), "同种子事件应确定性一致");
  assert.notDeepEqual(a, H.buildColdBodyEvents({ temperature: 0.25, duration: 3, seed: 8 }));
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14511 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_BODY_HEARTBEAT__ && window.__STARBLADE_JUKEBOX__ && window.__STARBLADE_REVERB__, null, { timeout: 15000 });
  const initAudio = await page.evaluate(async () => {
    window.__STARBLADE__.audio.muted = false;
    for (const k of ["starblade_jukebox_v1", "starblade_reverb_space_v1"]) localStorage.removeItem(k);
    const a = window.__STARBLADE__.audio; a.unlock();
    if (a.ctx && a.ctx.state !== "running") await a.ctx.resume();
    return { ctx: a.ctx?.state, fade: a.getEnvironmentalFade(), hasFade: !!a.worldFadeGain, hasBody: !!a.bodyGain };
  });
  assert.equal(initAudio.ctx, "running");
  assert.equal(initAudio.hasFade, true); assert.equal(initAudio.hasBody, true);
  assert.equal(initAudio.fade.level, 1); assert.ok(Math.abs(initAudio.fade.gain - 1) < 1e-6);
  await page.waitForTimeout(250);

  // 1) 电台页体温心跳面板
  await page.click("#btn-armory");
  await page.waitForTimeout(260);
  await page.click("#btn-open-hub");
  await page.waitForTimeout(300);
  await page.click('[data-tab="jukebox"]');
  await page.click(".sbx-audio-labs > summary"); // 声音试验收在折叠栏里，先展开
  await page.waitForTimeout(200);
  const panel = await page.evaluate(() => {
    const el = document.getElementById("sbx-body-panel");
    const slider = el?.querySelector("#body-temp-slider");
    return {
      exists: !!el,
      title: el?.querySelector(".sbbh-title")?.textContent.replace(/\s+/g, " ").trim(),
      temp: el?.dataset.bodyTemp, hypo: el?.dataset.bodyHypo, running: el?.dataset.bodyRunning,
      slider: slider ? { min: slider.min, max: slider.max, value: slider.value } : null,
      presets: el ? [...el.querySelectorAll("button[data-temp-set]")].map(b => b.dataset.tempSet) : [],
      hasToggle: !!el?.querySelector("[data-body-toggle]"),
      meters: [...(el?.querySelectorAll(".sbbh-meter") || [])].map(m => ({ cls: m.className, text: m.textContent.replace(/\s+/g, " ").trim() })),
      status: el?.querySelector("#body-temp-status")?.textContent.replace(/\s+/g, " ").trim(),
      meta: el?.querySelector(".sbbh-meta")?.textContent.replace(/\s+/g, " ").trim(),
      overflow: { sw: document.documentElement.scrollWidth, iw: innerWidth },
    };
  });
  assert.equal(panel.exists, true, "电台页缺少体温心跳面板");
  assert.ok(panel.title.includes("体温心跳") && panel.title.includes("低于三成") && panel.title.includes("环境声渐隐"));
  assert.equal(panel.temp, "75"); assert.equal(panel.hypo, "0"); assert.equal(panel.running, "0");
  assert.deepEqual(panel.slider, { min: "0", max: "100", value: "75" });
  assert.deepEqual(panel.presets, ["80", "45", "29", "15", "5"]);
  assert.equal(panel.hasToggle, true); assert.equal(panel.meters.length, 3);
  assert.ok(panel.meters[0].cls.includes("ambient") && panel.meters[0].text.includes("100%"));
  assert.ok(panel.meters[1].text.includes("0%") && panel.meters[2].text.includes("0%"));
  assert.ok(panel.status.includes("体温 75%") && panel.status.includes("体温正常"));
  assert.ok(panel.overflow.sw <= panel.overflow.iw);

  // 2) 启动后正常体温：环境声保持 100%，无心跳/呼吸事件
  await page.click("[data-body-toggle]");
  await page.waitForTimeout(420);
  const normal = await page.evaluate(() => {
    const m = window.__STARBLADE_BODY_HEARTBEAT__, d = m.getDiagnostics();
    return { d, fade: window.__STARBLADE__.audio.getEnvironmentalFade(), panelRunning: document.getElementById("sbx-body-panel")?.dataset.bodyRunning, btn: document.querySelector("[data-body-toggle]")?.textContent.trim() };
  });
  assert.equal(normal.d.running, true); assert.equal(normal.d.temperature, 0.75); assert.equal(normal.d.hypothermic, false);
  assert.equal(normal.d.mix.ambientGain, 1); assert.equal(normal.d.heartbeatEvents, 0); assert.equal(normal.d.breathEvents, 0);
  assert.ok(Math.abs(normal.fade.gain - 1) < 1e-6); assert.equal(normal.panelRunning, "1"); assert.ok(normal.btn.includes("停止体温声场"));
  assert.equal(normal.d.hasBodyBus, true); assert.equal(normal.d.hasWorldFade, true);

  // 3) 体温 29%：进入失温，环境声开始渐隐，心跳/呼吸节点出现
  await page.click('[data-temp-set="29"]');
  await page.waitForTimeout(720);
  const p29 = await page.evaluate(() => {
    const m = window.__STARBLADE_BODY_HEARTBEAT__, d = m.getDiagnostics();
    return { d, fade: window.__STARBLADE__.audio.getEnvironmentalFade(), panel: { temp: document.getElementById("sbx-body-panel")?.dataset.bodyTemp, hypo: document.getElementById("sbx-body-panel")?.dataset.bodyHypo, ambient: document.getElementById("sbx-body-panel")?.dataset.bodyAmbient, heart: document.getElementById("sbx-body-panel")?.dataset.bodyHeart, breath: document.getElementById("sbx-body-panel")?.dataset.bodyBreath, status: document.getElementById("body-temp-status")?.textContent.replace(/\s+/g, " ").trim(), statusCold: document.getElementById("body-temp-status")?.classList.contains("cold"), meta: document.querySelector(".sbbh-meta")?.textContent.replace(/\s+/g, " ").trim(), meters: [...document.querySelectorAll(".sbbh-meter")].map(m => m.textContent.replace(/\s+/g, " ").trim()) } };
  });
  const exp29 = H.temperatureAudioMix(0.29);
  assert.equal(p29.d.temperature, 0.29); assert.equal(p29.d.hypothermic, true); assert.equal(p29.d.percent, 29);
  assert.ok(Math.abs(p29.d.mix.ambientGain - exp29.ambientGain) < 0.001);
  assert.ok(Math.abs(p29.d.mix.heartbeatGain - exp29.heartbeatGain) < 0.001);
  assert.ok(Math.abs(p29.d.audioFade.level - exp29.ambientGain) < 0.001);
  assert.ok(Math.abs(p29.fade.gain - exp29.ambientGain) < 0.01, `环境声总线应开始渐隐：${p29.fade.gain} vs ${exp29.ambientGain}`);
  assert.ok(p29.d.heartbeatEvents >= 1, "低于 30% 应出现心跳事件"); assert.ok(p29.d.breathEvents >= 1, "低于 30% 应出现呼吸事件");
  assert.ok(p29.d.heartThumps >= 2, "每次心跳应有两下 lub-dub"); assert.ok(p29.d.breathNodes >= 1);
  assert.equal(p29.d.lastHeart.thumps, 2); assert.equal(p29.d.lastHeart.bpm, exp29.heartBpm); assert.equal(p29.d.lastHeart.temperature, 29);
  assert.ok(p29.d.lastBreath.phase === "inhale" || p29.d.lastBreath.phase === "exhale");
  assert.equal(p29.d.lastState.source, "ui"); assert.equal(p29.d.lastState.percent, 29);
  assert.equal(p29.panel.temp, "29"); assert.equal(p29.panel.hypo, "1"); assert.equal(p29.panel.statusCold, true);
  assert.ok(p29.panel.status.includes("体温 29%") && p29.panel.status.includes("失温") && p29.panel.status.includes("环境声渐隐"));
  assert.ok(p29.panel.meta.includes("体温 29%") && p29.panel.meta.includes("环境 96%") && p29.panel.meta.includes(`心跳 ${exp29.heartBpm} 拍/分`));
  assert.ok(Math.abs(Number(p29.panel.ambient) - exp29.ambientGain) < 0.001);

  // 4) 体温 15% → 5%：环境声进一步渐隐到低位，心跳/呼吸更强更快
  await page.click('[data-temp-set="15"]');
  await page.waitForTimeout(680);
  const p15 = await page.evaluate(() => {
    const m = window.__STARBLADE_BODY_HEARTBEAT__, d = m.getDiagnostics();
    return { d, fade: window.__STARBLADE__.audio.getEnvironmentalFade(), status: document.getElementById("body-temp-status")?.textContent.replace(/\s+/g, " ").trim(), meta: document.querySelector(".sbbh-meta")?.textContent.replace(/\s+/g, " ").trim() };
  });
  const exp15 = H.temperatureAudioMix(0.15);
  assert.ok(p15.d.mix.ambientGain < p29.d.mix.ambientGain && Math.abs(p15.d.mix.ambientGain - exp15.ambientGain) < 0.001);
  assert.ok(p15.d.mix.heartbeatGain > p29.d.mix.heartbeatGain && p15.d.mix.breathingGain > p29.d.mix.breathingGain);
  assert.ok(p15.d.mix.heartBpm > p29.d.mix.heartBpm && p15.d.mix.breathRate > p29.d.mix.breathRate);
  assert.ok(p15.fade.gain < p29.fade.gain, "体温更低时环境声总线应更安静");
  assert.ok(p15.d.heartbeatEvents >= p29.d.heartbeatEvents && p15.d.breathEvents >= p29.d.breathEvents);
  assert.ok(p15.status.includes("体温 15%") && p15.status.includes("环境声 46%"));
  assert.ok(p15.meta.includes("环境 46%") && p15.meta.includes("心跳 77 拍/分") && p15.meta.includes("呼吸 21/分"));
  await page.click('[data-temp-set="5"]');
  await page.waitForTimeout(820);
  const p5 = await page.evaluate(() => {
    const m = window.__STARBLADE_BODY_HEARTBEAT__, d = m.getDiagnostics();
    return { d, fade: window.__STARBLADE__.audio.getEnvironmentalFade(), panel: { temp: document.getElementById("sbx-body-panel")?.dataset.bodyTemp, status: document.getElementById("body-temp-status")?.textContent.replace(/\s+/g, " ").trim(), meta: document.querySelector(".sbbh-meta")?.textContent.replace(/\s+/g, " ").trim(), meters: [...document.querySelectorAll(".sbbh-meter")].map(x => x.textContent.replace(/\s+/g, " ").trim()) } };
  });
  const exp5 = H.temperatureAudioMix(0.05);
  assert.equal(p5.d.percent, 5); assert.ok(Math.abs(p5.d.mix.ambientGain - exp5.ambientGain) < 0.001);
  assert.ok(p5.d.mix.ambientGain < p15.d.mix.ambientGain);
  assert.ok(p5.d.mix.heartbeatGain > p15.d.mix.heartbeatGain && p5.d.mix.breathingGain > p15.d.mix.breathingGain);
  assert.ok(p5.d.mix.heartBpm === 90 && p5.d.mix.breathRate === 26);
  assert.ok(p5.fade.gain < 0.2, `5% 体温时环境声总线应压到很低：${p5.fade.gain}`);
  assert.ok(p5.d.heartbeatEvents > p15.d.heartbeatEvents && p5.d.breathEvents > p15.d.breathEvents);
  assert.ok(p5.panel.temp === "5" && p5.panel.status.includes("重度失温") && p5.panel.status.includes("只剩心跳与呼吸"));
  assert.ok(p5.panel.meta.includes("环境 11%") && p5.panel.meta.includes("心跳 90 拍/分") && p5.panel.meta.includes("呼吸 26/分"));
  assert.ok(p5.panel.meters[0].includes("11%") && p5.panel.meters[1].includes("87%") || p5.panel.meters[1].includes("86%"));
  assert.ok(p5.panel.meters[2].includes("76%") || p5.panel.meters[2].includes("75%"));

  // 5) 回到 80%：环境声恢复 100%，心跳/呼吸事件停止
  await page.click('[data-temp-set="80"]');
  await page.waitForTimeout(360);
  const warm = await page.evaluate(() => {
    const m = window.__STARBLADE_BODY_HEARTBEAT__, d = m.getDiagnostics();
    return { d, fade: window.__STARBLADE__.audio.getEnvironmentalFade(), status: document.getElementById("body-temp-status")?.textContent.replace(/\s+/g, " ").trim(), statusCold: document.getElementById("body-temp-status")?.classList.contains("cold") };
  });
  assert.equal(warm.d.temperature, 0.8); assert.equal(warm.d.hypothermic, false); assert.equal(warm.d.mix.ambientGain, 1);
  assert.equal(warm.d.mix.heartbeatGain, 0); assert.equal(warm.d.mix.breathingGain, 0);
  assert.ok(Math.abs(warm.fade.gain - 1) < 0.01, "体温恢复后环境声总线应回到 100%");
  assert.equal(warm.statusCold, false); assert.ok(warm.status.includes("体温 80%") && warm.status.includes("体温正常"));
  const warmCounts = { h: warm.d.heartbeatEvents, b: warm.d.breathEvents };
  await page.waitForTimeout(500);
  const warmAfter = await page.evaluate(() => { const d = window.__STARBLADE_BODY_HEARTBEAT__.getDiagnostics(); return { h: d.heartbeatEvents, b: d.breathEvents }; });
  assert.equal(warmAfter.h, warmCounts.h, "体温正常时不应继续产生心跳事件"); assert.equal(warmAfter.b, warmCounts.b, "体温正常时不应继续产生呼吸事件");

  // 6) 滑块实时输入：拖到 10% 立即失温并渐隐
  const slider = await page.evaluate(() => {
    const el = document.getElementById("body-temp-slider");
    el.value = "10"; el.dispatchEvent(new Event("input", { bubbles: true }));
    const m = window.__STARBLADE_BODY_HEARTBEAT__, d = m.getDiagnostics();
    const live = { percent: d.percent, hypo: d.hypothermic, ambient: d.mix.ambientGain, heart: d.mix.heartbeatGain, breath: d.mix.breathingGain, readout: document.getElementById("body-temp-readout")?.textContent, status: document.getElementById("body-temp-status")?.textContent.replace(/\s+/g, " ").trim(), meta: document.querySelector(".sbbh-meta")?.textContent.replace(/\s+/g, " ").trim(), panelAmbient: document.getElementById("sbx-body-panel")?.dataset.bodyAmbient, meterAmbient: document.querySelectorAll(".sbbh-meter")[0]?.textContent.replace(/\s+/g, " ").trim() };
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return { live, panelTemp: document.getElementById("sbx-body-panel")?.dataset.bodyTemp, lastSource: d.lastState.source };
  });
  const exp10 = H.temperatureAudioMix(0.1);
  assert.equal(slider.live.percent, 10); assert.equal(slider.live.hypo, true);
  assert.ok(Math.abs(slider.live.ambient - exp10.ambientGain) < 0.001);
  assert.ok(Math.abs(slider.live.heart - exp10.heartbeatGain) < 0.001);
  assert.equal(slider.live.readout, "10%"); assert.ok(slider.live.status.includes("体温 10%") && slider.live.status.includes("失温"));
  assert.ok(slider.live.meta.includes("环境 29%"));
  assert.ok(Math.abs(Number(slider.live.panelAmbient) - exp10.ambientGain) < 0.001);
  assert.equal(slider.panelTemp, "10");

  // 7) 游戏体温字段与事件接入
  const hook = await page.evaluate(() => {
    const g = window.__STARBLADE__, m = window.__STARBLADE_BODY_HEARTBEAT__;
    const old = g.player;
    g.player = { bodyTemperature: 0.22 };
    m._onGameStep();
    const fromPlayer = m.getDiagnostics();
    g.player = old;
    window.dispatchEvent(new CustomEvent("starblade:temperature", { detail: { temperature: 0.55 } }));
    const fromEvent = m.getDiagnostics();
    return { fromPlayer: { percent: fromPlayer.percent, source: fromPlayer.lastState.source, ambient: fromPlayer.mix.ambientGain, heart: fromPlayer.mix.heartbeatGain, hypo: fromPlayer.hypothermic }, fromEvent: { percent: fromEvent.percent, source: fromEvent.lastState.source, ambient: fromEvent.mix.ambientGain, heart: fromEvent.mix.heartbeatGain, hypo: fromEvent.hypothermic } };
  });
  assert.equal(hook.fromPlayer.percent, 22); assert.equal(hook.fromPlayer.source, "game"); assert.equal(hook.fromPlayer.hypo, true);
  assert.ok(hook.fromPlayer.ambient < 0.85 && hook.fromPlayer.heart > 0.3);
  assert.equal(hook.fromEvent.percent, 55); assert.equal(hook.fromEvent.source, "event"); assert.equal(hook.fromEvent.hypo, false);
  assert.equal(hook.fromEvent.ambient, 1); assert.equal(hook.fromEvent.heart, 0);

  // 8) 停止声场恢复环境声
  await page.click("[data-body-toggle]");
  await page.waitForTimeout(140);
  const stopped = await page.evaluate(() => {
    const m = window.__STARBLADE_BODY_HEARTBEAT__, d = m.getDiagnostics();
    return { d, fade: window.__STARBLADE__.audio.getEnvironmentalFade(), panelRunning: document.getElementById("sbx-body-panel")?.dataset.bodyRunning, btn: document.querySelector("[data-body-toggle]")?.textContent.trim() };
  });
  assert.equal(stopped.d.running, false); assert.equal(stopped.panelRunning, "0"); assert.ok(stopped.btn.includes("启动体温声场"));
  assert.ok(Math.abs(stopped.fade.gain - 1) < 0.01, "停止体温声场后应恢复环境声 100%"); assert.equal(stopped.fade.level, 1);

  // 9) 布局与错误
  const layout = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout.sw <= layout.iw && layout.sh <= layout.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(120);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    mixes: [0.75, 0.3, 0.29, 0.15, 0.05, 0.02, 0].map(t => H.temperatureAudioMix(t)),
    events: { p25: H.buildColdBodyEvents({ temperature: 0.25, duration: 3, seed: 7 }).heartbeats.length, p05: H.buildColdBodyEvents({ temperature: 0.05, duration: 3, seed: 7 }).heartbeats.length, breaths25: H.buildColdBodyEvents({ temperature: 0.25, duration: 3, seed: 7 }).breaths.length, breaths05: H.buildColdBodyEvents({ temperature: 0.05, duration: 3, seed: 7 }).breaths.length },
    initAudio, panel, normal,
    p29: { percent: p29.d.percent, mix: p29.d.mix, fade: p29.fade, heartEvents: p29.d.heartbeatEvents, breathEvents: p29.d.breathEvents, heartThumps: p29.d.heartThumps, lastHeart: p29.d.lastHeart, lastBreath: p29.d.lastBreath, panel: p29.panel },
    p15: { mix: p15.d.mix, fade: p15.fade, heartEvents: p15.d.heartbeatEvents, breathEvents: p15.d.breathEvents, status: p15.status },
    p5: { mix: p5.d.mix, fade: p5.fade, heartEvents: p5.d.heartbeatEvents, breathEvents: p5.d.breathEvents, panel: p5.panel },
    warm: { fade: warm.fade, countsAfter: warmAfter, status: warm.status },
    slider, hook,
    stopped: { running: stopped.d.running, fade: stopped.fade, btn: stopped.btn },
    layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0177 体温心跳检查通过");
} finally {
  await browser?.close();
  server.kill();
}
