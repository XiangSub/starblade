// V0288 处决镜头：24 种处决各配一段不超过 1 秒构图 + 真实 X 键处决自动触发缩放、黑边与恢复验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { FINISHER_COMPOSITIONS, selectFinisherComposition, evaluateFinisherCut } from "../src/finisher-cameras.js";

// 1. 纯 24 套处决构图完整性与严格 <= 1 秒验证
assert.equal(FINISHER_COMPOSITIONS.length, 24, "必须精确配备 24 种处决构图");
assert.equal(new Set(FINISHER_COMPOSITIONS.map(c => c.id)).size, 24, "24 种处决 ID 必须互不重复");
assert.equal(new Set(FINISHER_COMPOSITIONS.map(c => c.name)).size, 24, "24 种处决构图命名必须互不重复");
for (const c of FINISHER_COMPOSITIONS) {
  assert.ok(c.durationSec > 0.5 && c.durationSec < 1.0, `${c.id} 时长必须不超过 1 秒，实际 ${c.durationSec}s`);
  assert.ok(c.zoomPeak >= 1.25 && c.zoomPeak <= 1.55, `${c.id} 推镜缩放应合理`);
  const mid = evaluateFinisherCut(c, c.durationSec * 0.45);
  const end = evaluateFinisherCut(c, c.durationSec + 0.01);
  assert.equal(mid.weight, 1.0, `${c.id} 中段应达到满构图权重`);
  assert.equal(end.done, true, `${c.id} 结束时必须干净退出`);
}
// 选镜覆盖验证
assert.equal(selectFinisherComposition({ weaponId: "katana", enemy: { isBoss: true } }).archetype, "boss");
assert.equal(selectFinisherComposition({ weaponId: "hammer", enemy: { elite: true }, player: { hp: 20, maxHp: 100 } }).archetype, "crisis");
assert.equal(selectFinisherComposition({ weaponId: "chainsaw", enemy: { elite: true, aimAngle: 0 }, angle: 0.1 }).archetype, "backstab");
console.log(`[PASS] 24 套处决构图纯逻辑通过：时长区间 ${Math.min(...FINISHER_COMPOSITIONS.map(c=>c.durationSec))}s..${Math.max(...FINISHER_COMPOSITIONS.map(c=>c.durationSec))}s (< 1.0s)`);

// 2. 浏览器实机 X 键处决触发构图 + 自动恢复 + 双兵器处决实机截图
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18620 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_FINISHER_CAM__, null, { timeout: 15000 });

  // 场景 A：太刀对破防 Boss 触发真实 tryFinisher -> 捕获取镜瞬间截图
  const cutA = await page.evaluate(async () => {
    const { createEnemy } = await import("/src/enemies.js");
    const { tryFinisher } = await import("/src/finisher.js");
    const g = window.__STARBLADE__;
    const fc = window.__STARBLADE_FINISHER_CAM__;
    g.audio.muted = true;
    g.selectWeapon("katana");
    g.startRun(true, false, "campaign", 2026288);
    g.player.invuln = 1e9;
    g.pillars = []; g.barrels = [];
    g.player.x = 600; g.player.y = 390; g.player.aimAngle = 0;

    const boss = createEnemy("boss", 685, 390, 1);
    boss.isBoss = true; boss.maxHp = 3000; boss.hp = 1200; boss.speed = 0;
    boss.staggerTimer = 2.0; boss.breakDuration = 2.0; boss.finisherUsed = false;
    g.enemies = [boss];

    const baseScale = g.camScale;
    const executed = tryFinisher(g);
    // 推进 0.30s 到处决镜头最高潮帧
    for (let i = 0; i < 18; i++) g._stepPlaying(1 / 60);
    g._render();
    return {
      executed,
      activeId: fc.getDiagnostics().activeId,
      baseScale: +baseScale.toFixed(3),
      camScaleMid: +g.camScale.toFixed(3),
      zoomRatio: +(g.camScale / baseScale).toFixed(3),
      overlayVisible: getComputedStyle(document.getElementById("finisher-cam-overlay")).display !== "none",
    };
  });
  assert.equal(cutA.executed, true, "真实 tryFinisher 必须成功触发");
  assert.ok(cutA.activeId && cutA.activeId.includes("katana_boss"), `应选中太刀 Boss 处决构图，实际 ${cutA.activeId}`);
  assert.ok(cutA.zoomRatio >= 1.38, `处决高潮帧相对推镜倍数应 >=1.38x，实际 ${cutA.zoomRatio}x`);
  assert.equal(cutA.overlayVisible, true, "宽银幕电影构图画布必须显示");
  await page.screenshot({ path: "/tmp/starblade-v0288-finisher-katana.png" });

  // 验证 1 秒内自动结束并干净恢复原始缩放
  const afterA = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const fc = window.__STARBLADE_FINISHER_CAM__;
    for (let i = 0; i < 45; i++) g._stepPlaying(1 / 60);
    return {
      activeId: fc.getDiagnostics().activeId,
      camScaleAfter: +g.camScale.toFixed(3),
      overlayHidden: getComputedStyle(document.getElementById("finisher-cam-overlay")).display === "none",
    };
  });
  assert.equal(afterA.activeId, null, "1 秒内处决镜头必须自动结束");
  assert.ok(Math.abs(afterA.camScaleAfter - cutA.baseScale) < 0.03, `处决结束后镜头缩放必须恢复原值 ${cutA.baseScale}，实际 ${afterA.camScaleAfter}`);
  assert.equal(afterA.overlayHidden, true, "结束后宽银幕遮罩必须隐藏");

  // 场景 B：战锤绝境/Boss 处决构图截图 + 轮播全部 24 套确认零报错
  const all24 = await page.evaluate(async () => {
    const { FINISHER_COMPOSITIONS } = await import("/src/finisher-cameras.js");
    const g = window.__STARBLADE__;
    const fc = window.__STARBLADE_FINISHER_CAM__;
    for (const c of FINISHER_COMPOSITIONS) {
      fc.trigger(c.id, { x: 640, y: 390, angle: 0.25 });
      fc._step(c.durationSec * 0.45);
    }
    // 定格在战锤 Boss 处决「地心·崩穹震镜」拍照
    g.selectWeapon("hammer");
    fc.trigger("fin_06_hammer_boss", { x: 660, y: 390, angle: 0.1 });
    for (let i = 0; i < 20; i++) g._stepPlaying(1 / 60);
    g._render();
    return fc.getDiagnostics();
  });
  assert.equal(all24.uniquePlayed, 24, "24 种处决构图必须全部可无错播放");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);
  await page.screenshot({ path: "/tmp/starblade-v0288-finisher-hammer.png" });

  console.log(`[PASS] V0288 处决镜头全流程通过：24/24 构图全部通过(最长 ${all24.maxDurationSec}s < 1s)，实机推镜 ${cutA.camScaleMid}x -> 恢复 ${afterA.camScaleAfter}x，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
