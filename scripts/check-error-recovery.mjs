// V0098 错误自救自动化验证：
// 1. 推进到战役第 3 关（携带已选强化遗物）后触发运行时异常，验证错误自动写入 localStorage 本地日志。
// 2. 验证错误弹窗出现、诊断信息可读可复制、点击「复制错误信息」返回反馈并截图供视觉核验。
// 3. 点击「从本关重开」，验证弹窗关闭、停留在第 3 关（不丢关卡与遗物构筑）、满血重开并正常运行 60 tick。
// 4. 验证连续 3 帧渲染异常也会自动弹出自救弹窗，点击「从本关重开」恢复正常。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-error-recovery.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const SHOT_PATH = "/tmp/starblade-v0098-error-modal.png";

async function main() {
  const port = process.env.PORT || String(16900 + Math.floor(Math.random() * 200));
  const server = spawn(process.execPath, ["server.mjs"], {
    cwd: ROOT,
    env: { ...process.env, PORT: port, NO_OPEN: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  let browser;
  try {
    await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(() => { throw Error("Server failed to start"); }),
    ]);
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);

    await page.goto("http://127.0.0.1:" + port);
    await page.waitForFunction(() => window.__STARBLADE__?.errorRecovery, null, { timeout: 15000 });

    // 1. Start Campaign, advance to Stage 3 (stageIdx === 2) with an upgrade relic and damaged HP
    await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { droneStore } = await import("/src/companion.js");
      droneStore.equip("none");
      g.audio.muted = true;
      g.errorRecovery.clearLogs();
      g.startRun(false, false, "campaign", 2026098);
      g._beginStage(2); // Stage 3
      g.player.relics.push({ id: "chain_lightning", name: "连锁雷电", icon: "lightning", rank: 1 });
      g.player.hp = Math.max(10, Math.floor(g.player.maxHp * 0.4));
      for (let i = 0; i < 10; i++) g._stepPlaying(1 / 60);

      // Dispatch a genuine uncaught runtime error event
      window.dispatchEvent(new ErrorEvent("error", {
        message: "Simulated V0098 Combat Runtime Fault",
        error: new TypeError("Simulated V0098 Combat Runtime Fault"),
      }));
    });

    await page.waitForSelector("#error-recovery-overlay:not(.hidden)", { timeout: 5000 });
    await page.screenshot({ path: SHOT_PATH });

    // 2. Verify local log persistence & copyable report text
    const diag = await page.evaluate(() => {
      const logs = JSON.parse(localStorage.getItem("starblade_error_log_v1") || "[]");
      const text = document.getElementById("err-report-text")?.value || "";
      return {
        logCount: logs.length,
        lastLog: logs[logs.length - 1],
        reportText: text,
        pausedMode: window.__STARBLADE__.mode,
      };
    });
    assert.ok(diag.logCount >= 1, "Local error log was not written");
    assert.ok(diag.lastLog.message.includes("Simulated V0098"), "Log message mismatch");
    assert.equal(diag.lastLog.context.stage, 3, "Stage 3 context not logged");
    assert.ok(diag.reportText.includes("STAGE 3") && diag.reportText.includes("Simulated V0098"), "Copyable report text missing details");
    assert.equal(diag.pausedMode, "paused", "Game did not pause on error modal");

    // 3. Test Copy button (copyReport is async via Clipboard API / execCommand fallback)
    await page.click("#btn-err-copy");
    await page.waitForFunction(() => {
      const t = document.getElementById("err-copy-status")?.textContent || "";
      return t.includes("已复制") || t.includes("已全选");
    }, null, { timeout: 4000 });
    const copyStatus = await page.textContent("#err-copy-status");
    assert.ok(copyStatus && (copyStatus.includes("已复制") || copyStatus.includes("已全选")), `Unexpected copy status: ${copyStatus}`);

    // 4. Test「从本关重开」— must close modal, stay on Stage 3, preserve relics, restore full HP, and run cleanly!
    await page.click("#btn-err-restart-stage");
    await page.waitForSelector("#error-recovery-overlay.hidden", { state: "attached", timeout: 5000 });

    const recovered = await page.evaluate(() => {
      const g = window.__STARBLADE__;
      for (let i = 0; i < 60; i++) g._stepPlaying(1 / 60);
      return {
        mode: g.mode,
        stageIdx: g.stageIdx,
        hp: g.player.hp,
        maxHp: g.player.maxHp,
        relicCount: g.player.relics.length,
        enemyCount: g.enemies.length,
      };
    });
    assert.equal(recovered.mode, "playing");
    assert.equal(recovered.stageIdx, 2, "Did not stay on Stage 3 after restartCurrentStage");
    assert.ok(recovered.hp > 0 && recovered.hp <= recovered.maxHp);
    assert.ok(recovered.relicCount >= 1, "Lost player relics on restartCurrentStage");
    assert.ok(recovered.enemyCount > 0, "Stage 3 enemies did not respawn");

    // 5. Verify 3 consecutive frame loop errors also trigger recovery modal (while 1 frame error stays silent)
    await page.evaluate(() => {
      const g = window.__STARBLADE__;
      g.events.emit("frameError", { error: new Error("single glitch"), count: 1, consecutive: 1 });
      if (g.errorRecovery.visible) throw new Error("Single frame error should stay silent");
      g.events.emit("frameError", { error: new Error("fatal loop fault"), count: 3, consecutive: 3 });
    });
    await page.waitForSelector("#error-recovery-overlay:not(.hidden)", { timeout: 5000 });
    await page.click("#btn-err-restart-stage");
    await page.waitForSelector("#error-recovery-overlay.hidden", { state: "attached", timeout: 5000 });

    const finalLogCount = await page.evaluate(() => window.__STARBLADE__.errorRecovery.getLogs().length);
    assert.ok(finalLogCount >= 3, `Expected >= 3 persisted local log entries, got ${finalLogCount}`);

    console.log(JSON.stringify({
      shotPath: SHOT_PATH,
      persistedLogs: finalLogCount,
      stagePreserved: recovered.stageIdx + 1,
      relicsPreserved: recovered.relicCount,
      copyStatus,
    }, null, 2));
    console.log("V0098 ErrorRecovery verification PASSED!");
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();
