// V0277 蠕龙低频：地下潜行纯低频震动（<=120Hz）、越近越强、破土立刻静音验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { wyrmSubbassProfile, WYRM_MAX_CUTOFF_HZ } from "../src/wyrm-subbass.js";

// 1. 纯物理低频与距离衰减验证
const pNear = wyrmSubbassProfile(60, { burrowing: true, speed: 200, dx: -80 });
const pMid = wyrmSubbassProfile(340, { burrowing: true, speed: 200, dx: 120 });
const pFar = wyrmSubbassProfile(740, { burrowing: true, speed: 200, dx: 200 });
const pSurface = wyrmSubbassProfile(60, { burrowing: false, speed: 200 });
const pStill = wyrmSubbassProfile(60, { burrowing: true, speed: 0 });

assert.equal(pNear.active, true);
assert.ok(pNear.gain > pMid.gain && pMid.gain > pFar.gain && pFar.gain > 0, "越近低频震动必须严格越强");
assert.ok(pNear.pulseRateHz > pMid.pulseRateHz && pMid.pulseRateHz > pFar.pulseRateHz, "越近脉动频率必须越快");
assert.ok(pNear.cutoffHz <= WYRM_MAX_CUTOFF_HZ && pMid.cutoffHz <= WYRM_MAX_CUTOFF_HZ && pNear.subHz <= 60, "必须严格限定在 <=120Hz 低频范围");
assert.equal(pSurface.active, false);
assert.equal(pSurface.gain, 0, "破土出地后低频潜行震动必须立刻归零");
assert.equal(pStill.active, false, "静止不移动时不应产生潜地移动震动");
console.log(`[PASS] 纯低频曲线通过：60px(gain=${pNear.gain},sub=${pNear.subHz}Hz,lp=${pNear.cutoffHz}Hz) > 340px(${pMid.gain}) > 740px(${pFar.gain}), surfaced=0`);

// 2. 浏览器 Web Audio 实战潜地敌怪联动验证
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18190 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_WYRM_SUBBASS__ && !!window.__STARBLADE_HUB__, null, { timeout: 15000 });
  await page.mouse.click(640, 360);

  const res = await page.evaluate(async () => {
    const { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__;
    const ws = window.__STARBLADE_WYRM_SUBBASS__;
    g.audio.unlock();
    if (g.audio.ctx?.state === "suspended") await g.audio.ctx.resume();

    g.startRun(true, false, "campaign", 2026277);
    g.player.invuln = 1e9;
    const wyrm = createEnemy("boss", g.player.x + 620, g.player.y, 1);
    wyrm.burrowing = true;
    wyrm.burrowSpeed = 200;
    g.enemies = [wyrm];

    // 远处潜行 (620px)
    g._stepPlaying(1 / 60);
    const farDiag = ws.getDiagnostics();

    // 逼近脚下潜行 (90px)
    wyrm.x = g.player.x + 90; wyrm.y = g.player.y;
    g._stepPlaying(1 / 60);
    const nearDiag = ws.getDiagnostics();

    // 破土而出 -> 低频潜行震动停止
    wyrm.burrowing = false;
    g._stepPlaying(1 / 60);
    const surfacedDiag = ws.getDiagnostics();

    g.returnToTitle();
    const hub = window.__STARBLADE_HUB__;
    hub.activeTab = "jukebox";
    hub.toggle(true);
    const panelPresent = !!document.getElementById("sbws-panel");
    hub.toggle(false);
    return { farDiag, nearDiag, surfacedDiag, panelPresent };
  });

  assert.equal(res.farDiag.running, true);
  assert.equal(res.nearDiag.running, true);
  assert.ok(res.nearDiag.profile.gain > res.farDiag.profile.gain * 3, `近处振幅(${res.nearDiag.profile.gain})必须显著高于远处(${res.farDiag.profile.gain})`);
  assert.ok(res.nearDiag.profile.cutoffHz <= WYRM_MAX_CUTOFF_HZ, "实机低通截止必须 <= 120Hz");
  assert.equal(res.surfacedDiag.running, false, "破土后潜地低频必须停止");
  assert.equal(res.surfacedDiag.profile.gain, 0);
  assert.ok(res.nearDiag.nodesCreated >= 3, "必须实际建立低频振荡器图谱");
  assert.equal(res.panelPresent, true, "点唱机面板必须挂载 V0277 蠕龙低频模块");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0277 蠕龙低频全流程通过：far=${res.farDiag.profile.gain} -> near=${res.nearDiag.profile.gain}(${res.nearDiag.profile.cutoffHz}Hz) -> surfaced=0, nodes=${res.nearDiag.nodesCreated}, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
