// V0286 火花弹跳：落地弹跳数次 → 地面聚拢融合成炽亮亮点 → 冷却熄灭，全物理链路与 1280x720 实机截图验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createBouncingSpark, stepBouncingSpark, BouncingSparksEngine } from "../src/bouncing-sparks.js";

// 1. 纯弹跳 + 聚拢融合 + 熄灭物理验证
const sp = createBouncingSpark(0, 0, { angle: 0, speed: 150, vz: 220, z: 24, settleLife: 0.8 });
let maxBouncesSeen = 0;
let sawSettled = false;
for (let i = 0; i < 240; i++) {
  stepBouncingSpark(sp, 1 / 60);
  if (sp.bounces > maxBouncesSeen) maxBouncesSeen = sp.bounces;
  if (sp.phase === "settled") sawSettled = true;
}
assert.ok(maxBouncesSeen >= 2, `火花落地必须至少弹跳 2 次，实际 ${maxBouncesSeen}`);
assert.equal(sawSettled, true, "弹跳动能耗尽后必须进入地面静止亮点阶段");
assert.equal(sp.phase, "extinguished", "亮点冷却后必须最终熄灭");

// 聚拢融合测试
const eng = new BouncingSparksEngine();
eng.spawnBurst(100, 100, 28, { minSpeed: 10, maxSpeed: 38, minVz: 100, maxVz: 160 });
for (let i = 0; i < 95; i++) eng.step(1 / 60);
const midDiag = eng.getDiagnostics();
assert.ok(midDiag.totalBounces >= 50, `28 颗火花应累计弹跳 >=50 次，实际 ${midDiag.totalBounces}`);
assert.ok(midDiag.totalMerges >= 4, `落地静止后相邻火花应聚拢融合成更大亮点，实际融合 ${midDiag.totalMerges} 次`);
for (let i = 0; i < 160; i++) eng.step(1 / 60);
assert.equal(eng.getDiagnostics().active, 0, "所有亮点最终必须完全熄灭清理");
console.log(`[PASS] 纯火花弹跳物理通过：单颗弹跳=${maxBouncesSeen}次 · 群体弹跳=${midDiag.totalBounces} · 融合亮点=${midDiag.totalMerges}次 · 最终全部熄灭`);

// 2. 浏览器实机锤击弹跳火花 + 聚拢亮点 1280x720 截图验证
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18540 + Math.floor(Math.random() * 180));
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
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push("PAGEERROR: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("CONSOLE_ERR: " + m.text()); });

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_SPARKS__, null, { timeout: 15000 });

  const res = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const bs = window.__STARBLADE_SPARKS__;
    g.audio.muted = true;
    g.selectWeapon("hammer");
    g.startRun(true, false, "campaign", 2026286);
    g.player.invuln = 1e9;
    g.pillars = []; g.barrels = []; g.enemies = [];
    g.player.x = 580; g.player.y = 390; g.player.aimAngle = 0;
    g.camX = 640; g.camY = 390; g.camScale = 1.35;

    // 第一波：先制造一批在地面弹跳并聚集成炽亮亮点的火星群
    bs.spawnBurst(680, 395, 36, { minSpeed: 20, maxSpeed: 85, minVz: 120, maxVz: 190, color: "#ffd166" });
    for (let i = 0; i < 62; i++) g._stepPlaying(1 / 60);

    // 第二波：重锤再次落地喷出空中飞溅弹跳火花，让画面同时呈现「空中弹跳火星 + 地面聚拢亮点」！
    g._trySlash();
    for (let i = 0; i < 12; i++) g._stepPlaying(1 / 60);
    g._render();
    return bs.getDiagnostics();
  });

  assert.ok(res.flying >= 8, `画面应同时包含空中弹跳火星，实际 ${res.flying}`);
  assert.ok(res.settled >= 4, `画面应同时包含已落地聚集的炽亮亮点，实际 ${res.settled}`);
  assert.ok(res.totalBounces >= 60, `实战弹跳次数应 >=60，实际 ${res.totalBounces}`);
  assert.ok(res.totalMerges >= 2, `实战应观察到火星融合聚亮，实际 ${res.totalMerges}`);
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  await page.screenshot({ path: "/tmp/starblade-v0286-bouncing-sparks.png" });
  console.log(`[PASS] V0286 火花弹跳全流程通过：flying=${res.flying}, settled=${res.settled}, clustered=${res.clustered}, bounces=${res.totalBounces}, merges=${res.totalMerges}, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
