// V0108 屏息：站定 1.0 秒进入屏息 -> 下一击零前摇瞬发(windup=0, swingTimer<=0.04, 强制暴击增伤) -> 屏息期间寒区体温下降严格加倍(2.0x) + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  createBreathHoldState,
  stepBreathHold,
  consumeBreathHoldStrike,
  BREATH_HOLD_STILL_SEC,
  BREATH_HOLD_TEMP_DRAIN_MULT,
} from "../src/breath-hold.js";
import { createBodyTempState, stepBodyTemp } from "../src/body-temp.js";

// 1. 纯屏息与体温双倍掉温公式验证
{
  const bh = createBreathHoldState();
  for (let i = 0; i < 9; i++) stepBreathHold(bh, 0.1, { isMoving: false, isBusy: false });
  assert.equal(bh.holding, false, "站定 0.9s 尚不应进入屏息");
  const ev = stepBreathHold(bh, 0.12, { isMoving: false, isBusy: false });
  assert.equal(ev.entered, true);
  assert.equal(bh.holding, true, "站定满 1.0s 必须进入屏息");
  assert.equal(bh.tempDrainMult, BREATH_HOLD_TEMP_DRAIN_MULT);

  // 对比普通寒区 1s 掉温 vs 屏息 2.0x 掉温
  const tNorm = createBodyTempState(100);
  const tHold = createBodyTempState(100);
  for (let i = 0; i < 10; i++) {
    stepBodyTemp(tNorm, 0.1, { inColdZone: true, onIceOrCryo: false, coldDrainMult: 1.0 });
    stepBodyTemp(tHold, 0.1, { inColdZone: true, onIceOrCryo: false, coldDrainMult: bh.tempDrainMult });
  }
  const dropNorm = 100 - tNorm.temp;
  const dropHold = 100 - tHold.temp;
  assert.ok(Math.abs(dropHold / dropNorm - 2.0) < 0.02, `屏息寒区掉温必须严格 2.0x：hold=${dropHold.toFixed(2)} vs norm=${dropNorm.toFixed(2)}`);

  const strike = consumeBreathHoldStrike(bh);
  assert.equal(strike.consumed, true);
  assert.equal(strike.zeroWindup, true);
  assert.equal(bh.holding, false);
  console.log(`[PASS] 纯屏息状态机通过：站定 ${BREATH_HOLD_STILL_SEC}s 入屏息 -> 寒区掉温 ${dropHold.toFixed(1)} vs ${dropNorm.toFixed(1)} (${(dropHold / dropNorm).toFixed(2)}x) -> 零前摇瞬发消耗`);
}

// 2. 浏览器实机验证（裂渊城冰封水厂：站定 1s 进入屏息 -> 对比寒区体温下降严格 2.0x -> 下一击零前摇瞬斩 + 双 1280x720 截图）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18950 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_BREATH_HOLD__ && !!window.__STARBLADE_BODY_TEMP__, null, { timeout: 15000 });

  const holdRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const bh = window.__STARBLADE_BREATH_HOLD__;
    const bt = window.__STARBLADE_BODY_TEMP__;
    const { createEnemy } = await import("/src/enemies.js");
    g.audio.muted = true;
    if (window.__STARBLADE_COMPANION__) window.__STARBLADE_COMPANION__.update = () => {};
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    window.__STARBLADE_BODY_TEMP__._forceColdZone = true; // 这一招只在冷的地方有
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    g.player.invuln = 1e9;
    g.enemies.length = 0;

    const p = g.player;
    p.x = 390; p.y = 385; p.vx = 0; p.vy = 0; p.aimAngle = 0;
    g.keys.clear();

    // A) 对比 1：移动状态下（不屏息）在冰封水厂冰面停留 0.6s 测量正常掉温速率
    bt.state.temp = 100;
    g.keys.add("KeyD");
    for (let i = 0; i < 36; i++) g._stepPlaying(1 / 60);
    const normalDropPerSec = (100 - bt.state.temp) / 0.6;
    g.keys.clear();

    // B) 站定 1.0 秒进入屏息！
    p.x = 390; p.y = 385; p.vx = 0; p.vy = 0; p.aimAngle = 0;
    bh.state.stillTimer = 0; bh.state.holding = false;
    for (let i = 0; i < 50; i++) g._stepPlaying(1 / 60); // 0.83s -> 还没入屏息
    const holdingBefore1s = bh.getDiagnostics().holding;
    for (let i = 0; i < 15; i++) g._stepPlaying(1 / 60); // 满 1.08s -> 进入屏息！
    const holdingAfter1s = bh.getDiagnostics().holding;

    // C) 屏息状态下测 0.6s 掉温速率 -> 必须严格为正常的 2.0 倍！
    bt.state.temp = 100;
    for (let i = 0; i < 36; i++) g._stepPlaying(1 / 60);
    const holdDropPerSec = (100 - bt.state.temp) / 0.6;

    // 放一名敌人在右侧拍第 1 张截图：屏息就绪 + 脚下凝霜静心环 + 刀柄四芒星 + HUD「体温 ×2」
    const foe = createEnemy("rusher", 490, 385, 1);
    foe.hp = foe.maxHp = 1000; foe.stunTimer = 2.0; foe.knockImmune = true;
    g.enemies = [foe];
    g.camX = 435; g.camY = 385;
    g._render();

    return {
      holdingBefore1s,
      holdingAfter1s,
      normalDropPerSec: +normalDropPerSec.toFixed(2),
      holdDropPerSec: +holdDropPerSec.toFixed(2),
      drainRatio: +(holdDropPerSec / Math.max(0.1, normalDropPerSec)).toFixed(2),
      hudText: document.getElementById("temp-text")?.textContent,
    };
  });

  assert.equal(holdRes.holdingBefore1s, false, "站定不足 1.0s 时不得提前进入屏息");
  assert.equal(holdRes.holdingAfter1s, true, "站定满 1.0s 必须进入屏息态");
  assert.ok(holdRes.drainRatio >= 1.9 && holdRes.drainRatio <= 2.1, `屏息时体温下降必须加倍(2.0x)，实际 ${holdRes.drainRatio}x (${holdRes.holdDropPerSec} vs ${holdRes.normalDropPerSec})`);
  await page.screenshot({ path: "/tmp/starblade-v0108-breath-ready.png" });

  // D) 屏息状态下出刀 -> 零前摇瞬斩（swingTimer <= 0.05、zeroWindup=true、强制暴击、消耗屏息并恢复正常掉温）！
  const strikeRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const bh = window.__STARBLADE_BREATH_HOLD__;
    const p = g.player;
    const foe = g.enemies[0];
    p.aimAngle = 0; p.slashCd = 0; p.critChance = 0;
    let breathEv = null;
    const unsub = g.events.on("breath:strike", ev => { breathEv = ev; });

    const hp0 = foe.hp;
    g._trySlash();
    unsub();

    const swingAfter = +p.slashSwingTimer.toFixed(3);
    const dmg = hp0 - foe.hp;
    const holdingAfterStrike = bh.getDiagnostics().holding;

    g.camX = 440; g.camY = 385;
    g._stepPlaying(1 / 60);
    g._render();

    return {
      zeroWindup: !!breathEv?.attack?.zeroWindup,
      windupSec: breathEv?.attack?.windupSec,
      swingAfter,
      dmg,
      holdingAfterStrike,
      drainMultAfter: p.breathTempDrainMult,
    };
  });

  assert.equal(strikeRes.zeroWindup, true, "屏息下一击必须标记 zeroWindup=true");
  assert.equal(strikeRes.windupSec, 0, "屏息下一击前摇必须为 0");
  assert.ok(strikeRes.swingAfter <= 0.05, `屏息零前摇瞬斩收招硬直应极短(<=0.05s)，实际 ${strikeRes.swingAfter}`);
  assert.ok(strikeRes.dmg >= 45, `屏息瞬斩应高伤暴击命中敌人，实际伤害 ${strikeRes.dmg}`);
  assert.equal(strikeRes.holdingAfterStrike, false, "出刀后必须消耗屏息态");
  assert.equal(strikeRes.drainMultAfter, 1.0, "消耗屏息后体温下降倍率必须恢复 1.0x");
  await page.screenshot({ path: "/tmp/starblade-v0108-breath-strike.png" });
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0108 屏息全流程通过：站定 1s 入屏息 -> 寒区掉温 ${holdRes.holdDropPerSec}/${holdRes.normalDropPerSec} (${holdRes.drainRatio}x) -> 零前摇瞬斩伤 ${strikeRes.dmg} (swing=${strikeRes.swingAfter}s)，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
