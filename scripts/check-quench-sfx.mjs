// V0278 淬火音效：嘶鸣 -> 骤停 -> 爆裂 三段时序、静音断层与 Web Audio 实机合成验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { buildQuenchStages, QUENCH_STAGE_NAMES } from "../src/quench-sfx.js";

// 1. 纯三段包络与严格时序验证
const std = buildQuenchStages({ intensity: 1, whiteHot: false });
const hot = buildQuenchStages({ intensity: 1.2, whiteHot: true });
assert.deepEqual(std.stages.map(s => s.id), QUENCH_STAGE_NAMES, "必须严格为 hiss -> stop -> burst 三段");
assert.equal(std.stages[0].startSec, 0);
assert.equal(std.stages[1].startSec, std.stages[0].endSec, "骤停段必须紧接嘶鸣段结束");
assert.equal(std.stages[2].startSec, std.stages[1].endSec, "爆裂段必须紧接骤停段结束");
assert.ok(std.stages[1].durSec >= 0.08 && std.stages[1].silenceFloor <= 0.001, "骤停段必须具备明显静默真空时长");
assert.ok(std.stages[0].freqStartHz > std.stages[0].freqEndHz, "嘶鸣段频谱必须由高向低冷却扫频");
assert.equal(std.stages[2].ringHarmonics.length, 3, "爆裂段必须包含三音晶体淬钢余韵");
assert.ok(hot.totalDur > std.totalDur && hot.stages[0].freqStartHz > std.stages[0].freqStartHz, "白热剧淬应更长更炙烈");
console.log(`[PASS] 三段时序通过：hiss(${std.stages[0].durSec}s) -> stop(${std.stages[1].durSec}s) -> burst(${std.stages[2].durSec}s), total=${std.totalDur}s`);

// 2. 浏览器 Web Audio 实机触发与碎甲联动验证
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18230 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_QUENCH_SFX__ && !!window.__STARBLADE_HUB__, null, { timeout: 15000 });
  await page.mouse.click(640, 360);

  const res = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const qs = window.__STARBLADE_QUENCH_SFX__;
    g.audio.unlock();
    if (g.audio.ctx?.state === "suspended") await g.audio.ctx.resume();

    const played = [];
    const off = g.events.on("quench:played", p => played.push(p));

    // 1) 直接淬火事件
    g.events.emit("quench:trigger", { intensity: 1.0, whiteHot: false, reason: "forge_oil" });
    // 2) 战锤碎甲自动触发白热淬火音效
    g.events.emit("hammer:slam", { slam: { armorShattered: true, isHeavy: true } });
    off();

    const diag = qs.getDiagnostics();
    const hub = window.__STARBLADE_HUB__;
    hub.activeTab = "jukebox";
    hub.toggle(true);
    const panelPresent = !!document.getElementById("sbqs-panel");
    hub.toggle(false);
    return { played, diag, panelPresent };
  });

  assert.equal(res.played.length, 2, "两次淬火触发均应广播 quench:played");
  assert.equal(res.diag.playCount, 2);
  assert.deepEqual(res.diag.stageTriggers, { hiss: 2, stop: 2, burst: 2 }, "三段各自必须完整触发 2 次");
  assert.ok(res.diag.nodesCreated >= 12, `两次三段淬火应创建 >=12 个 Web Audio 节点，实际 ${res.diag.nodesCreated}`);
  assert.equal(res.panelPresent, true, "点唱机面板必须挂载 V0278 淬火音效模块");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0278 淬火音效全流程通过：plays=${res.diag.playCount}, stages=${JSON.stringify(res.diag.stageTriggers)}, nodes=${res.diag.nodesCreated}, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
