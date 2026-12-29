// V0216 咆哮链锯基础自动化验证：
// 1. 军械库可选「咆哮链锯」，独立立绘正常加载零 404，截图核验。
// 2. 按住左键（lmbDown=true）持续高速切割：连续触发多次锯切伤害，贴住敌人越久单跳伤害显著爬升（末段 >= 2.0× 首跳），松开立刻停锯。
// 3. 持续切割期间移动速度明显变慢（< 正常跑速 68%），松开左键后移动速度恢复正常。
// 4. 截取高热持续切割实机图与军械库持锯图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-chainsaw-base.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const SHOT_ARMORY = "/tmp/starblade-v0216-chainsaw-armory.png";
const SHOT_GRIND = "/tmp/starblade-v0216-chainsaw-grind.png";

async function main() {
  const port = process.env.PORT || String(17600 + Math.floor(Math.random() * 200));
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
    const errors = [];
    page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
    page.on("pageerror", err => errors.push(err.message));

    await page.goto("http://127.0.0.1:" + port);
    await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });

    // 1) Select Chainsaw in Armory & verify portrait loads cleanly
    await page.click("#btn-armory");
    await page.waitForSelector('[data-weapon="chainsaw"]', { timeout: 5000 });
    await page.click('[data-weapon="chainsaw"]');
    await page.waitForFunction(() => {
      const img = document.getElementById("armory-hero-img");
      return img && img.src.includes("-chainsaw-") && img.complete && img.naturalWidth > 0;
    }, null, { timeout: 5000 });
    await page.screenshot({ path: SHOT_ARMORY });
    await page.click("#btn-armory-close");

    // 2) Verify continuous sawing, stick-ramp damage scaling, and movement slowdown
    const report = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { createEnemy } = await import("/src/enemies.js");
      const { getChainsawState } = await import("/src/content/chainsaw.js");
      const { droneStore } = await import("/src/companion.js");
      droneStore.equip("none");
      g.audio.muted = true;
      g.selectWeapon("chainsaw");
      g.startRun(true, false, "campaign", 2026216);
      g.player.invuln = 1e9;
      g.pillars = [];
      g.barrels = [];
      g.enemies = [];

      // Test A: Movement speed normal vs while holding saw (lmbDown=true)
      g.player.x = 300; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      g.keys.add("KeyD");
      g.lmbDown = false;
      for (let i = 0; i < 30; i++) g._stepPlaying(1 / 60);
      const normalSpeed = Math.hypot(g.player.vx, g.player.vy);

      g.lmbDown = true;
      g.weapon.onPrimaryDown(g);
      for (let i = 0; i < 30; i++) g._stepPlaying(1 / 60);
      const sawingSpeed = Math.hypot(g.player.vx, g.player.vy);

      g.lmbDown = false;
      g.weapon.onPrimaryUp(g);
      for (let i = 0; i < 30; i++) g._stepPlaying(1 / 60);
      const recoveredSpeed = Math.hypot(g.player.vx, g.player.vy);
      g.keys.clear();

      // Test B: Continuous sawing stick-ramp damage on close Elite Warden!
      g.player.x = 640; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      g.camX = 680; g.camY = 430;
      g.mouseX = g.viewW * 0.5 + 240; g.mouseY = g.viewH * 0.5;
      g.player.aimAngle = 0;
      const w1 = createEnemy("warden", 714, 430, 3, { elite: true });
      w1.hp = w1.maxHp = 6000; w1.stateTimer = 999; w1.knockImmune = true;
      const w2 = createEnemy("rusher", 748, 442, 2);
      w2.hp = w2.maxHp = 4000; w2.stateTimer = 999; w2.knockImmune = true;
      g.enemies = [w1, w2];
      g.enemyGrid.rebuild(g.enemies);

      const st = getChainsawState(g.player);
      st.grindTime = 0; st.firstTickDmg = null; st.lastTickDmg = 0; st.totalHits = 0; st.tickLog.length = 0;

      g.lmbDown = true;
      g.weapon.onPrimaryDown(g);
      // Hold continuously for 2.3s (138 ticks!)
      for (let i = 0; i < 138; i++) {
        g.hitstop = 0;
        g._stepPlaying(1 / 60);
        g.player.x = 640; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      }
      g._render();
      const firstTickDmg = st.firstTickDmg;
      const lastTickDmg = st.lastTickDmg;
      const peakMult = st.maxHeatMult;
      const totalHits = st.totalHits;
      const w1DmgTotal = 6000 - w1.hp;

      return {
        normalSpeed: +normalSpeed.toFixed(1),
        sawingSpeed: +sawingSpeed.toFixed(1),
        recoveredSpeed: +recoveredSpeed.toFixed(1),
        slowRatio: +(sawingSpeed / Math.max(1, normalSpeed)).toFixed(3),
        firstTickDmg,
        lastTickDmg,
        rampRatio: +(lastTickDmg / Math.max(1, firstTickDmg)).toFixed(2),
        peakMult,
        totalHits,
        w1DmgTotal,
        sawingActive: g.player.chainsawSawing,
      };
    });

    await page.screenshot({ path: SHOT_GRIND });

    // Verify releasing LMB stops sawing immediately!
    const afterRelease = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { getChainsawState } = await import("/src/content/chainsaw.js");
      const st = getChainsawState(g.player);
      g.lmbDown = false;
      g.weapon.onPrimaryUp(g);
      const hitsAtRelease = st.totalHits;
      for (let i = 0; i < 20; i++) g._stepPlaying(1 / 60);
      return {
        sawingActive: g.player.chainsawSawing,
        extraHitsAfterRelease: st.totalHits - hitsAtRelease,
      };
    });

    console.log(JSON.stringify({ report, afterRelease }, null, 2));
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
    assert.ok(report.slowRatio < 0.65, `Sawing movement was not slowed enough: ${report.slowRatio}`);
    assert.ok(report.recoveredSpeed > report.sawingSpeed * 1.4, "Movement speed did not recover after releasing saw");
    assert.ok(report.totalHits >= 20, `Continuous saw ticks too few: ${report.totalHits}`);
    assert.ok(report.lastTickDmg >= report.firstTickDmg * 2.0, `Stick-ramp damage did not scale >= 2.0x: ${report.firstTickDmg} -> ${report.lastTickDmg}`);
    assert.ok(report.peakMult >= 2.4, `Peak heat mult too low: ${report.peakMult}`);
    assert.equal(afterRelease.sawingActive, false);
    assert.equal(afterRelease.extraHitsAfterRelease, 0, "Chainsaw kept cutting after releasing LMB");

    console.log("V0216 Roaring Chainsaw base verification PASSED!");
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();
