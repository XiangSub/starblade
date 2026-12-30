// V0172 程序混响检查：自生成空间脉冲，冰洞/甲板/旷野三种空间感，卷积混响接入 SFX 总线并可在电台页切换试听。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-reverb-spaces.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const R = await import("../src/reverb-spaces.js");
assert.equal(R.REVERB_SPACE_SAVE_KEY, "starblade_reverb_space_v1");
assert.deepEqual(R.REVERB_SPACE_IDS, ["ice_cave", "deck", "open_field"]);
assert.deepEqual(R.REVERB_SPACES.map(s => s.name), ["冰洞", "甲板", "旷野"]);
for (const p of R.REVERB_SPACES) {
  assert.ok(p.en && p.desc && p.icon && p.color && p.rt60 > 0 && p.preDelay > 0 && p.sendGain > 0 && p.early.length >= 2);
  assert.ok(p.width > 0 && p.width <= 1 && p.rt60 >= 1.5);
}
// 纯脉冲生成：确定性、无 NaN、预处理、采样率一致、峰值归一
const irs = {};
const metrics = {};
for (const id of R.REVERB_SPACE_IDS) {
  const ir = R.generateImpulseResponse(id, 44100);
  const ir2 = R.generateImpulseResponse(id, 44100);
  irs[id] = ir;
  assert.equal(ir.spaceId, id); assert.equal(ir.sampleRate, 44100); assert.equal(ir.left.length, ir.right.length);
  assert.equal(ir.length, ir.left.length);
  assert.equal(ir.left.length, ir2.left.length);
  for (let i = 0; i < ir.left.length; i += 97) { assert.equal(ir.left[i], ir2.left[i], `${id} 脉冲生成应确定性`); assert.equal(ir.right[i], ir2.right[i]); }
  let peak = 0, nan = 0, preMax = 0;
  const pre = Math.round(ir.preDelay * 44100);
  for (let i = 0; i < ir.left.length; i++) {
    const l = ir.left[i], r = ir.right[i];
    if (!Number.isFinite(l) || !Number.isFinite(r)) nan++;
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
    if (i < pre - 1) preMax = Math.max(preMax, Math.abs(l), Math.abs(r));
  }
  assert.equal(nan, 0, `${id} 脉冲不应有 NaN`); assert.ok(peak > 0.1 && peak <= 1, `${id} 峰值异常 ${peak}`);
  assert.ok(preMax < 1e-5, `${id} 预延迟区间应为静音，实际 ${preMax}`);
  assert.equal(ir.earlyReflectionCount, R.REVERB_SPACE_BY_ID[id].early.length);
  const m = R.analyzeImpulseResponse(ir);
  metrics[id] = m;
  assert.ok(m.stereoWidth > 0.3, `${id} 应具有立体声差异`);
  assert.ok(m.rms > 0 && m.lateToEarly > 0);
  assert.ok(m.peak <= 1);
  // 左右声道确实不同
  let diff = 0;
  for (let i = 0; i < ir.left.length; i += 53) diff += Math.abs(ir.left[i] - ir.right[i]);
  assert.ok(diff > 0, `${id} 左右声道应不同`);
}
// 三种空间感应有明确差异：冰洞最长最亮、甲板最短早期反射最强、旷野稀疏长尾立体声宽
assert.ok(irs.ice_cave.duration > irs.open_field.duration && irs.open_field.duration > irs.deck.duration, `时长顺序异常：${irs.ice_cave.duration}/${irs.open_field.duration}/${irs.deck.duration}`);
assert.ok(metrics.ice_cave.rmsAt1200ms > metrics.open_field.rmsAt1200ms && metrics.open_field.rmsAt1200ms > metrics.deck.rmsAt1200ms, "长尾衰减顺序异常");
assert.ok(metrics.ice_cave.highFreqRatio > metrics.open_field.highFreqRatio && metrics.open_field.highFreqRatio > metrics.deck.highFreqRatio, "高频亮度顺序异常");
assert.ok(metrics.ice_cave.earlyEnergyRatio < metrics.deck.earlyEnergyRatio, "冰洞应比甲板更偏扩散尾音");
assert.ok(metrics.deck.earlyReflectionCount > metrics.ice_cave.earlyReflectionCount && metrics.ice_cave.earlyReflectionCount > metrics.open_field.earlyReflectionCount, "早期反射数量顺序异常");
assert.ok(metrics.open_field.stereoWidth > metrics.deck.stereoWidth, "旷野应比甲板更宽");
assert.ok(metrics.deck.rmsAt2200ms < 0.001 && metrics.ice_cave.rmsAt2200ms > 0.005, "甲板短尾 vs 冰洞长尾应明显");
assert.equal(R.getReverbSpace("bogus").id, "ice_cave");
// 不同采样率也稳定
const ir48 = R.generateImpulseResponse("deck", 48000);
assert.equal(ir48.sampleRate, 48000); assert.ok(Math.abs(ir48.duration - irs.deck.duration) < 0.001);

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14561 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_REVERB__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; for (const k of ["starblade_reverb_space_v1", "starblade_jukebox_v1"]) localStorage.removeItem(k); });
  await page.waitForTimeout(300);

  // 1) 音频初始化：自生成卷积脉冲接入 SFX 总线
  const audioInit = await page.evaluate(async () => {
    const a = window.__STARBLADE__.audio;
    a.unlock();
    if (a.ctx && a.ctx.state !== "running") await a.ctx.resume();
    const buf = a.spaceConvolver?.buffer;
    const l = buf?.getChannelData(0), r = buf?.getChannelData(1);
    let diff = 0;
    if (l && r) for (let i = 0; i < l.length; i += 151) diff += Math.abs(l[i] - r[i]);
    return {
      ctxState: a.ctx?.state,
      space: a.reverbSpace, info: a.getReverbSpaceInfo(),
      hasConvolver: !!a.spaceConvolver, hasSend: !!a.reverbSend, hasReturn: !!a.reverbReturn,
      bufferDuration: buf?.duration || 0, bufferLength: buf?.length || 0, sampleRate: buf?.sampleRate || 0,
      channels: buf?.numberOfChannels || 0, channelDiff: diff,
      sendGain: a.reverbSend?.gain?.value,
      globalSpace: window.__STARBLADE_REVERB__.currentSpace,
    };
  });
  assert.equal(audioInit.ctxState, "running");
  assert.equal(audioInit.space, "ice_cave"); assert.equal(audioInit.globalSpace, "ice_cave");
  assert.equal(audioInit.hasConvolver, true); assert.equal(audioInit.hasSend, true); assert.equal(audioInit.hasReturn, true);
  assert.equal(audioInit.channels, 2);
  assert.ok([44100, 48000].includes(audioInit.sampleRate), `采样率异常：${audioInit.sampleRate}`);
  const SR = audioInit.sampleRate;
  const irsAt = Object.fromEntries(R.REVERB_SPACE_IDS.map(id => [id, R.generateImpulseResponse(id, SR)]));
  assert.equal(audioInit.bufferLength, irsAt.ice_cave.length); 
  assert.ok(Math.abs(audioInit.bufferDuration - irsAt.ice_cave.duration) < 0.001, "AudioBuffer 时长应与冰洞脉冲一致");
  assert.ok(audioInit.channelDiff > 0, "卷积脉冲立体声通道应有差异");
  assert.ok(Math.abs(audioInit.sendGain - 0.24) < 1e-6);
  assert.equal(audioInit.info.space, "ice_cave"); assert.equal(audioInit.info.name, "冰洞");
  assert.ok(audioInit.info.impulseMs >= 4790 && audioInit.info.impulseMs <= 4810);

  // 2) 电台页面板：三空间切换 / 缓冲变化 / 试听 / 持久化
  await page.click("#btn-armory");
  await page.waitForTimeout(260);
  await page.click("#btn-open-hub");
  await page.waitForTimeout(300);
  await page.click('[data-tab="jukebox"]');
  await page.click(".sbx-audio-labs > summary"); // 声音试验收在折叠栏里，先展开
  await page.waitForTimeout(200);
  const panel = await page.evaluate(() => {
    const el = document.getElementById("sbx-reverb-panel");
    return {
      exists: !!el,
      cards: el ? [...el.querySelectorAll("[data-reverb-space]")].map(b => ({ id: b.dataset.reverbSpace, active: b.classList.contains("active"), text: b.textContent.replace(/\s+/g, " ").trim() })) : [],
      stats: el?.querySelector(".sbrv-stats")?.textContent.replace(/\s+/g, " ").trim() || "",
      hasPreview: !!el?.querySelector("[data-reverb-preview]"),
      overflow: { sw: document.documentElement.scrollWidth, iw: innerWidth },
      panelWidth: el?.getBoundingClientRect().width || 0,
    };
  });
  assert.equal(panel.exists, true, "电台页缺少程序混响面板");
  assert.equal(panel.cards.length, 3);
  assert.deepEqual(panel.cards.map(c => c.id), ["ice_cave", "deck", "open_field"]);
  assert.ok(panel.cards.find(c => c.id === "ice_cave").active, "默认应激活冰洞");
  assert.ok(panel.cards.find(c => c.id === "deck").text.includes("甲板") && panel.cards.find(c => c.id === "open_field").text.includes("旷野"));
  assert.ok(panel.cards.every(c => c.text.includes("RT60") && c.text.includes("早期反射")));
  assert.ok(panel.stats.includes("当前") && panel.stats.includes("冰洞") && panel.stats.includes("4.80 秒") && panel.stats.includes("24%") && panel.stats.includes("程序生成"));
  assert.equal(panel.hasPreview, true, "缺少试听按钮");
  assert.ok(panel.overflow.sw <= panel.overflow.iw);
  // 切到甲板
  await page.click('[data-reverb-space="deck"]');
  await page.waitForTimeout(160);
  const deckState = await page.evaluate(() => {
    const a = window.__STARBLADE__.audio, rv = window.__STARBLADE_REVERB__;
    const buf = a.spaceConvolver.buffer;
    return {
      current: rv.currentSpace, audioSpace: a.reverbSpace, info: a.getReverbSpaceInfo(),
      bufferDuration: buf.duration, bufferLength: buf.length,
      sendGain: a.reverbSend.gain.value,
      saved: JSON.parse(localStorage.getItem("starblade_reverb_space_v1") || "{}").space,
      activeCard: document.querySelector(".sbrv-card.active")?.dataset.reverbSpace,
      stats: document.querySelector(".sbrv-stats")?.textContent.replace(/\s+/g, " ").trim(),
      cardActiveClass: document.querySelector('[data-reverb-space="deck"]')?.classList.contains("active"),
    };
  });
  assert.equal(deckState.current, "deck"); assert.equal(deckState.audioSpace, "deck");
  assert.equal(deckState.activeCard, "deck"); assert.equal(deckState.cardActiveClass, true);
  assert.equal(deckState.bufferLength, irsAt.deck.length); assert.ok(Math.abs(deckState.bufferDuration - irsAt.deck.duration) < 0.001);
  assert.ok(Math.abs(deckState.sendGain - 0.16) < 1e-6);
  assert.equal(deckState.saved, "deck"); assert.equal(deckState.info.name, "甲板");
  assert.ok(deckState.stats.includes("甲板") && deckState.stats.includes("1.64 秒") && deckState.stats.includes("16%"));
  // 试听
  const preview = await page.evaluate(() => {
    const rv = window.__STARBLADE_REVERB__;
    const before = rv.previewLog.length;
    document.getElementById("sbx-reverb-preview").click();
    return { before, after: rv.previewLog.length, last: rv.previewLog.at(-1) };
  });
  assert.equal(preview.after, preview.before + 1, "试听按钮未触发混响试听"); assert.equal(preview.last.space, "deck");
  // 切到旷野
  await page.click('[data-reverb-space="open_field"]');
  await page.waitForTimeout(140);
  const fieldState = await page.evaluate(() => {
    const a = window.__STARBLADE__.audio, rv = window.__STARBLADE_REVERB__;
    return {
      current: rv.currentSpace, activeCard: document.querySelector(".sbrv-card.active")?.dataset.reverbSpace,
      bufferLength: a.spaceConvolver.buffer.length, bufferDuration: a.spaceConvolver.buffer.duration,
      sendGain: a.reverbSend.gain.value, saved: JSON.parse(localStorage.getItem("starblade_reverb_space_v1") || "{}").space,
      stats: document.querySelector(".sbrv-stats")?.textContent.replace(/\s+/g, " ").trim(),
    };
  });
  assert.equal(fieldState.current, "open_field"); assert.equal(fieldState.activeCard, "open_field");
  assert.equal(fieldState.bufferLength, irsAt.open_field.length); assert.ok(Math.abs(fieldState.bufferDuration - irsAt.open_field.duration) < 0.001);
  assert.ok(Math.abs(fieldState.sendGain - 0.11) < 1e-6); assert.equal(fieldState.saved, "open_field");
  assert.ok(fieldState.stats.includes("旷野") && fieldState.stats.includes("3.41 秒") && fieldState.stats.includes("11%"));
  // 切回冰洞
  await page.click('[data-reverb-space="ice_cave"]');
  await page.waitForTimeout(140);
  const backCave = await page.evaluate(() => ({ space: window.__STARBLADE_REVERB__.currentSpace, dur: window.__STARBLADE__.audio.spaceConvolver.buffer.duration, gain: window.__STARBLADE__.audio.reverbSend.gain.value }));
  assert.ok(Math.abs(backCave.dur - irsAt.ice_cave.duration) < 0.001); assert.ok(Math.abs(backCave.gain - 0.24) < 1e-6);
  await page.click("#sbx-close-btn");
  await page.waitForTimeout(100);

  // 3) 持久化：选甲板后刷新，音频解锁时自动重建对应脉冲
  await page.evaluate(() => { window.__STARBLADE_REVERB__.setSpace("deck"); });
  await page.waitForTimeout(80);
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_REVERB__, null, { timeout: 15000 });
  await page.evaluate(async () => { const a = window.__STARBLADE__.audio; a.muted = true; a.unlock(); if (a.ctx && a.ctx.state !== "running") await a.ctx.resume(); });
  await page.waitForTimeout(250);
  const persisted = await page.evaluate(() => {
    const a = window.__STARBLADE__.audio, rv = window.__STARBLADE_REVERB__;
    return { current: rv.currentSpace, audioSpace: a.reverbSpace, bufferLength: a.spaceConvolver.buffer?.length || 0, bufferDuration: a.spaceConvolver.buffer?.duration || 0, sendGain: a.reverbSend?.gain?.value, info: a.getReverbSpaceInfo(), ctxState: a.ctx?.state };
  });
  assert.equal(persisted.current, "deck"); assert.equal(persisted.audioSpace, "deck");
  assert.equal(persisted.bufferLength, irsAt.deck.length, "刷新后应按持久化甲板重建脉冲");
  assert.ok(Math.abs(persisted.bufferDuration - irsAt.deck.duration) < 0.001);
  assert.ok(Math.abs(persisted.sendGain - 0.16) < 1e-6);
  assert.equal(persisted.info.space, "deck"); assert.equal(persisted.info.name, "甲板");
  // 面板也显示持久化的甲板
  await page.click("#btn-armory");
  await page.waitForTimeout(240);
  await page.click("#btn-open-hub");
  await page.waitForTimeout(280);
  await page.click('[data-tab="jukebox"]');
  await page.click(".sbx-audio-labs > summary"); // 声音试验收在折叠栏里，先展开
  await page.waitForTimeout(180);
  const panel2 = await page.evaluate(() => ({
    active: document.querySelector(".sbrv-card.active")?.dataset.reverbSpace,
    cards: document.querySelectorAll("[data-reverb-space]").length,
    stats: document.querySelector(".sbrv-stats")?.textContent.replace(/\s+/g, " ").trim(),
  }));
  assert.equal(panel2.active, "deck"); assert.equal(panel2.cards, 3); assert.ok(panel2.stats.includes("甲板") && panel2.stats.includes("1.64 秒"));
  // 1920×1080 页面零溢出
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(120);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    spaces: R.REVERB_SPACES.map(p => ({ id: p.id, name: p.name, rt60: p.rt60, preDelay: p.preDelay, sendGain: p.sendGain, early: p.early.length, width: p.width })),
    impulseMetrics: Object.fromEntries(R.REVERB_SPACE_IDS.map(id => [id, { duration: +irs[id].duration.toFixed(3), length: irs[id].length, earlyReflectionCount: irs[id].earlyReflectionCount, ...metrics[id] }])),
    audioInit, panel,
    deckState, preview,
    fieldState, backCave,
    persisted, panel2, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0172 程序混响检查通过");
} finally {
  await browser?.close();
  server.kill();
}
