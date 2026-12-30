// V0271 熔炉配乐：工业打击乐 + 低音铜管 + 冲压机 4.4s 整周期锁相验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  FORGE_PRESS_PERIOD,
  FORGE_PRESS_SLAM_AT,
  FORGE_BEAT_SEC,
  FORGE_STEP_SEC,
  FORGE_MUSIC_BPM,
  pressCycleToMusicPos,
  pressSyncErrorMs,
  buildForgeMusicPattern,
} from "../src/forge-music.js";

// 1. 纯数学锁相与配器验证
assert.equal(FORGE_PRESS_PERIOD, 4.4);
assert.ok(Math.abs(FORGE_BEAT_SEC - 0.55) < 1e-9);
assert.ok(Math.abs(FORGE_STEP_SEC - 0.1375) < 1e-9);
assert.equal(FORGE_MUSIC_BPM, 109.09);

for (let cycle = 0; cycle < 4; cycle++) {
  const slamT = FORGE_PRESS_SLAM_AT + cycle * FORGE_PRESS_PERIOD;
  const pos = pressCycleToMusicPos(slamT, 0);
  const errMs = pressSyncErrorMs(slamT, 0);
  assert.equal(pos.step, 0, `周期 ${cycle} 冲压机落锤必须对齐第 0 十六分音符重拍`);
  assert.equal(pos.isDownbeat, true);
  assert.ok(errMs <= 0.2, `周期 ${cycle} 锁相误差必须 <= 0.2ms，实际 ${errMs}ms`);
}

const pat = buildForgeMusicPattern(1.0);
assert.ok(pat.counts.kick >= 10, "工业液压底鼓密度必须达标");
assert.ok(pat.counts.anvil >= 8, "铁砧打击乐必须存在");
assert.ok(pat.counts.steam_hat >= 16, "高压蒸汽镲必须存在");
assert.ok(pat.counts.low_brass >= 6, "低音铜管声部必须存在");
assert.ok(pat.events.some(e => e.layer === "anvil" && e.step === 0 && e.pressLock), "重拍 step 0 必须锁定铁砧主锤");
assert.ok(pat.events.some(e => e.layer === "low_brass" && e.step === 0), "重拍 step 0 必须触发低音铜管重音");
console.log(`[PASS] 纯数学锁相通过：${FORGE_MUSIC_BPM} BPM · 周期 ${FORGE_PRESS_PERIOD}s · 4 声部事件=${pat.events.length}`);

// 2. 浏览器 Web Audio 实机合成与冲压机事件联调验证
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(17980 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_FORGE_MUSIC__ && !!window.__STARBLADE_HUB__, null, { timeout: 15000 });

  await page.mouse.click(640, 360);
  const res = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const fm = window.__STARBLADE_FORGE_MUSIC__;
    g.audio.unlock();
    if (g.audio.ctx?.state === "suspended") await g.audio.ctx.resume();
    fm.engine.start({ pressTime: 3.35, intensity: 1.0 });
    await new Promise(r => setTimeout(r, 950));
    g.events.emit("forge:press_slam", { index: 0, x: 2620, y: 622, t: 3.35, phase: 0, period: 4.4 });
    const snap = fm.engine.getClockSnapshot();
    const diag = fm.getDiagnostics();
    fm.engine.stop();

    // Verify Jukebox Sound Lab UI mounts panel cleanly
    const hub = window.__STARBLADE_HUB__;
    hub.activeTab = "jukebox";
    hub.toggle(true);
    const panelPresent = !!document.getElementById("sbfm-panel");
    hub.toggle(false);
    return { diag, snap, panelPresent };
  });

  assert.equal(res.diag.ctxState, "running", "Web Audio Context 必须处于 running");
  assert.ok(res.diag.layerCounts.kick >= 2, `液压底鼓必须实际触发，实际 ${res.diag.layerCounts.kick}`);
  assert.ok(res.diag.layerCounts.anvil >= 2, `铁砧打击乐必须实际触发，实际 ${res.diag.layerCounts.anvil}`);
  assert.ok(res.diag.layerCounts.steam_hat >= 3, `蒸汽镲必须实际触发，实际 ${res.diag.layerCounts.steam_hat}`);
  assert.ok(res.diag.layerCounts.low_brass >= 2, `低音铜管必须实际触发，实际 ${res.diag.layerCounts.low_brass}`);
  assert.ok(res.diag.nodesCreated >= 20, `Web Audio 合成节点数应 >= 20，实际 ${res.diag.nodesCreated}`);
  assert.equal(res.diag.pressSyncHits, 1, "冲压机事件必须触发同步命中");
  assert.ok(res.diag.lastPressSyncErrorMs <= 0.2, `实机锁相误差应 <= 0.2ms，实际 ${res.diag.lastPressSyncErrorMs}ms`);
  assert.equal(res.panelPresent, true, "点唱机声学面板必须挂载 V0271 熔炉配乐模块");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0271 熔炉配乐全流程通过：nodes=${res.diag.nodesCreated}, layers=${JSON.stringify(res.diag.layerCounts)}, pressSyncErr=${res.diag.lastPressSyncErrorMs}ms, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
