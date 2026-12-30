// V0272 敲击入拍：战锤落点自动对齐最近的十六分音符验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { quantizeToSixteenth, DEFAULT_SNAP_BPM } from "../src/hammer-beat-snap.js";

// 1. 纯数学十六分音符量化验证（覆盖 40 个任意随机偏移时间点）
const stepSec = 60 / DEFAULT_SNAP_BPM / 4; // 0.1375s
for (let i = 0; i < 40; i++) {
  const t = 1.0 + i * 0.0317;
  const q = quantizeToSixteenth(t, 1.0, DEFAULT_SNAP_BPM);
  assert.ok(q.gridResidualMs <= 0.05, `时间 ${t} 对齐后残差应 <= 0.05ms，实际 ${q.gridResidualMs}ms`);
  assert.ok(q.waitMs >= 0 && q.waitMs <= stepSec * 1000 + 0.5, `等待量应在 1 个十六分音符内，实际 ${q.waitMs}ms`);
  assert.ok(q.snappedTime >= t - 0.0025, "调度时间不得倒流");
}
// 精准入拍窗口测试（距离 16 分网格 5ms 内）
const exact = quantizeToSixteenth(1.0 + stepSec * 4 + 0.005, 1.0, DEFAULT_SNAP_BPM);
assert.equal(exact.isPerfect, true, "距最近 16 分音符 5ms 内应标记为精准入拍");
assert.equal(exact.isDownbeat, true, "第 4 个十六分音符应识别为正拍");
console.log(`[PASS] 纯数学量化通过：40 个任意落点全部对齐 16 分网格（残差 <= 0.05ms），精准窗与正拍识别准确`);

// 2. 浏览器实机战锤挥砸联动验证
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18020 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_FORGE_MUSIC__ && !!window.__STARBLADE_HAMMER_BEAT__, null, { timeout: 15000 });
  await page.mouse.click(640, 360);

  const res = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const fm = window.__STARBLADE_FORGE_MUSIC__;
    const hb = window.__STARBLADE_HAMMER_BEAT__;
    g.audio.unlock();
    if (g.audio.ctx?.state === "suspended") await g.audio.ctx.resume();

    // 开启熔炉配乐，在实战中挥动熔锻战锤触发真实 hammer:slam -> hammer:beat_snap
    fm.engine.start({ intensity: 1.0 });
    const snappedEvents = [];
    const off = g.events.on("hammer:beat_snap", ev => snappedEvents.push(ev));

    g.selectWeapon("hammer");
    g.startRun(true, false, "campaign", 2026272);
    g.player.invuln = 1e9;
    for (let s = 0; s < 3; s++) {
      g.player.slashCd = 0;
      g._trySlash();
      await new Promise(r => setTimeout(r, 70));
    }
    off();
    fm.engine.stop();
    const diag = hb.getDiagnostics();

    const hub = window.__STARBLADE_HUB__;
    hub.activeTab = "jukebox";
    hub.toggle(true);
    const panelPresent = !!document.getElementById("sbhb-panel");
    hub.toggle(false);
    return { snappedCount: snappedEvents.length, sources: snappedEvents.map(e => e.source), diag, panelPresent };
  });

  assert.equal(res.snappedCount, 3, `3 次战锤挥砸应全部触发 hammer:beat_snap，实际 ${res.snappedCount}`);
  assert.ok(res.sources.every(s => s === "forge_music"), `应锁相到正在播放的熔炉配乐，实际 ${JSON.stringify(res.sources)}`);
  assert.ok(res.diag.maxGridResidualMs <= 0.05, `最大网格残差应 <= 0.05ms，实际 ${res.diag.maxGridResidualMs}ms`);
  assert.ok(res.diag.nodesCreated >= 12, `Web Audio 应实际合成 3 次锤击声波节点，实际 ${res.diag.nodesCreated}`);
  assert.equal(res.panelPresent, true, "点唱机面板必须显示 V0272 敲击入拍模块");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0272 敲击入拍全流程通过：snaps=${res.diag.snapCount}, nodes=${res.diag.nodesCreated}, maxResidual=${res.diag.maxGridResidualMs}ms, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
