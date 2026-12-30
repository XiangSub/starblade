// V0274 熔岩与蒸汽环境声：近处咕嘟 + 远处轰鸣 + 高压蒸汽距离衰减与 Web Audio 实机验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { lavaSteamProfile, nearestLavaDist, nearestSteamDist } from "../src/lava-steam-ambience.js";
import { LAVA } from "../src/world/city-data.js";
import { FORGE_VENTS } from "../src/world/city-mechanics.js";

// 1. 纯距离声场曲线验证
const near = lavaSteamProfile(35, 60, { steamSurge: 0.9 });
const mid = lavaSteamProfile(220, 220, { steamSurge: 0.5 });
const far = lavaSteamProfile(560, 560, { steamSurge: 0.5 });
assert.equal(near.zoneFeel, "近处咕嘟");
assert.ok(near.bubbleGain > 0.7 && near.bubbleRateHz > 4.5, "近处必须高密度咕嘟冒泡");
assert.ok(near.bubbleGain > mid.bubbleGain && mid.bubbleGain > far.bubbleGain, "近处咕嘟层必须随距离单调衰减");
assert.equal(far.zoneFeel, "远处轰鸣");
assert.equal(far.bubbleGain, 0, "远处(560px)近距气泡层应衰减至 0");
assert.ok(far.rumbleGain > 0.45 && far.rumbleCutoffHz < near.rumbleCutoffHz, "远处必须保留低沉宽域轰鸣且高频更暗");
assert.ok(near.steamGain > far.steamGain, "蒸汽嘶鸣必须随距离衰减");

const [lx, ly, lw, lh] = LAVA[0];
const lavaCheck = nearestLavaDist(lx + lw * 0.5, ly + lh * 0.5);
assert.equal(lavaCheck.dist, 0, `站在熔岩槽中心距离应为 0，实际 ${lavaCheck.dist}`);
const v0 = FORGE_VENTS[0];
const steamCheck = nearestSteamDist(v0.x, v0.y);
assert.equal(steamCheck.dist, 0, `站在蒸汽口中心距离应为 0，实际 ${steamCheck.dist}`);
console.log(`[PASS] 纯声场距离曲线通过：near(bubble=${near.bubbleGain},rate=${near.bubbleRateHz}/s) -> far(bubble=${far.bubbleGain},rumble=${far.rumbleGain},lp=${far.rumbleCutoffHz}Hz)`);

// 2. 浏览器 Web Audio 气泡合成与守炉距离联动验证
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18090 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_LAVA_STEAM__ && !!window.__STARBLADE_HUB__, null, { timeout: 15000 });
  await page.mouse.click(640, 360);

  const res = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const ls = window.__STARBLADE_LAVA_STEAM__;
    g.audio.unlock();
    if (g.audio.ctx?.state === "suspended") await g.audio.ctx.resume();

    // 近处咕嘟测试：开启 40px 距熔岩，等待 650ms 收集真实冒泡节点
    ls.setPreviewDistance(40);
    ls.togglePreview();
    await new Promise(r => setTimeout(r, 650));
    const nearDiag = ls.getDiagnostics();

    // 拉远到 600px -> 切换为远处轰鸣，气泡计数不再增长
    ls.setPreviewDistance(600);
    const bubblesAtSwitch = ls.getDiagnostics().bubbleCount;
    await new Promise(r => setTimeout(r, 320));
    const farDiag = ls.getDiagnostics();
    ls.togglePreview();

    const hub = window.__STARBLADE_HUB__;
    hub.activeTab = "jukebox";
    hub.toggle(true);
    const panelPresent = !!document.getElementById("sbls-panel");
    hub.toggle(false);
    return { nearDiag, bubblesAtSwitch, farDiag, panelPresent };
  });

  assert.equal(res.nearDiag.ctxState, "running");
  assert.equal(res.nearDiag.profile.zoneFeel, "近处咕嘟");
  assert.ok(res.nearDiag.bubbleCount >= 2, `近处 650ms 内应至少触发 2 个熔岩冒泡声，实际 ${res.nearDiag.bubbleCount}`);
  assert.equal(res.farDiag.profile.zoneFeel, "远处轰鸣");
  assert.equal(res.farDiag.bubbleCount, res.bubblesAtSwitch, "拉远至 600px 后不应继续触发近距冒泡声");
  assert.ok(res.farDiag.profile.rumbleGain > 0.4, "远处轰鸣层必须保持活跃");
  assert.equal(res.panelPresent, true, "点唱机面板必须显示 V0274 环境声模块");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0274 熔岩与蒸汽环境声全流程通过：nearBubbles=${res.nearDiag.bubbleCount}, farRumble=${res.farDiag.profile.rumbleGain}, nodes=${res.farDiag.nodesCreated}, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
