// V0279 响度管理：大场面自动压限 + 耳机/外放两套预设与持久化验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { LOUDNESS_PRESETS, computeLoudnessProfile, computeSceneChaos } from "../src/loudness-manager.js";

// 1. 纯算法验证：耳机/外放参数区分 + 大场面自动压限拉深阈值与压缩比
const hpCalm = computeLoudnessProfile("headphones", { enemies: 2, bullets: 2, bursts: 0 });
const spCalm = computeLoudnessProfile("speakers", { enemies: 2, bullets: 2, bursts: 0 });
const hpCrowd = computeLoudnessProfile("headphones", { enemies: 20, bullets: 45, bursts: 12, hasBoss: true });
const spCrowd = computeLoudnessProfile("speakers", { enemies: 20, bullets: 45, bursts: 12, hasBoss: true });

assert.ok(spCalm.threshold < hpCalm.threshold && spCalm.ratio > hpCalm.ratio && spCalm.masterGain > hpCalm.masterGain, "外放预设应比耳机预设压限更紧密且输出响度更高");
assert.equal(hpCalm.crowdLimiting, false);
assert.equal(hpCrowd.crowdLimiting, true, "大场面必须激活自动压限");
assert.ok(hpCrowd.threshold < hpCalm.threshold - 5, "大场面必须显著拉深压缩阈值");
assert.ok(hpCrowd.ratio > hpCalm.ratio + 5, "大场面必须显著提高压缩比");
assert.ok(hpCrowd.duckDb <= -3.5 && hpCrowd.sfxScale < 0.7, "大场面必须柔和压低 SFX 避免削波");
assert.ok(spCrowd.duckDb < hpCrowd.duckDb, "外放模式大场面衰减应更严格防止破音");
assert.ok(computeSceneChaos({ enemies: 24, bullets: 50, bursts: 15, hasBoss: true }) === 1);
console.log(`[PASS] 纯响度曲线通过：HP calm(${hpCalm.threshold}dB/${hpCalm.ratio}:1) -> crowd(${hpCrowd.threshold}dB/${hpCrowd.ratio}:1, duck=${hpCrowd.duckDb}dB) | SP calm(${spCalm.threshold}dB/${spCalm.ratio}:1) -> crowd(${spCrowd.threshold}dB/${spCrowd.ratio}:1)`);

// 2. 浏览器 Web Audio DynamicsCompressorNode 实机联动 + 刷新持久化验证
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18260 + Math.floor(Math.random() * 180));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: ROOT,
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => { throw Error("server failed"); }),
  ]);
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push("PAGEERROR: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("CONSOLE_ERR: " + m.text()); });

  await page.addInitScript(() => localStorage.setItem("starblade_labs", "1")); // 开发面板平时对玩家隐藏
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_LOUDNESS__ && !!window.__STARBLADE_HUB__, null, { timeout: 15000 });
  await page.mouse.click(640, 360);

  const res = await page.evaluate(async () => {
    const { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__;
    const lm = window.__STARBLADE_LOUDNESS__;
    g.audio.unlock();
    if (g.audio.ctx?.state === "suspended") await g.audio.ctx.resume();

    // 1) 切到耳机预设，平静单怪状态
    lm.setPreset("headphones");
    g.startRun(true, false, "campaign", 2026279);
    g.player.invuln = 1e9;
    g.enemies = [createEnemy("rusher", 300, 300, 1)];
    g._stepPlaying(1 / 60);
    const calmDiag = lm.getDiagnostics();

    // 2) 塞入大场面（18 敌 + 1 Boss + 36 弹幕）-> 自动触发压限！
    const swarm = [];
    for (let i = 0; i < 18; i++) swarm.push(createEnemy("rusher", 200 + i * 25, 250, 1));
    const boss = createEnemy("boss", 700, 360, 1); boss.isBoss = true;
    swarm.push(boss);
    g.enemies = swarm;
    for (let i = 0; i < 36; i++) g.bullets.push({ x: 400, y: 300, vx: 10, vy: 10, r: 5, life: 2, fromEnemy: true });
    g._stepPlaying(1 / 60);
    await new Promise(r => setTimeout(r, 120));
    const crowdDiag = lm.getDiagnostics();

    // 3) 切到外放预设并通过点唱机面板校验
    lm.setPreset("speakers");
    await new Promise(r => setTimeout(r, 120));
    const spDiag = lm.getDiagnostics();
    g.returnToTitle();

    const hub = window.__STARBLADE_HUB__;
    hub.activeTab = "jukebox";
    hub.toggle(true);
    const panelPresent = !!document.getElementById("sblm-panel");
    hub.toggle(false);
    return { calmDiag, crowdDiag, spDiag, panelPresent };
  });

  assert.equal(res.calmDiag.profile.crowdLimiting, false);
  assert.equal(res.crowdDiag.profile.crowdLimiting, true, "大场面实战必须自动触发压限");
  assert.ok(res.crowdDiag.crowdEngageCount >= 1);
  assert.ok(res.crowdDiag.profile.threshold < res.calmDiag.profile.threshold - 4, "大场面应自动拉深压限阈值");
  assert.equal(res.spDiag.presetId, "speakers");
  assert.ok(res.spDiag.liveCompressor && res.spDiag.liveCompressor.threshold <= -18, `外放预设应同步到真实 DynamicsCompressorNode，实际 ${JSON.stringify(res.spDiag.liveCompressor)}`);
  assert.equal(res.panelPresent, true, "点唱机面板必须挂载 V0279 响度管理模块");

  // 4) 刷新页面验证「外放预设」持久化
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE_LOUDNESS__, null, { timeout: 15000 });
  const persistedPreset = await page.evaluate(() => window.__STARBLADE_LOUDNESS__.getDiagnostics().presetId);
  assert.equal(persistedPreset, "speakers", "所选音频输出预设必须跨刷新持久化");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0279 响度管理全流程通过：calm=${res.calmDiag.profile.threshold}dB -> crowd=${res.crowdDiag.profile.threshold}dB(duck=${res.crowdDiag.profile.duckDb}dB) -> speakers=${res.spDiag.liveCompressor.threshold}dB, 持久化一致, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
