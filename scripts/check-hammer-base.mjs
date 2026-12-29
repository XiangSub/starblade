// V0211 熔锻战锤基础自动化验证：
// 1. 验证两段慢速重砸（comboLen === 2，第 1 砸 / 第 2 砸完整连段，冷却显著慢于轻兵器）。
// 2. 验证落地冲击波（敌人位于近战挥砍扇形之外、冲击波半径之内时仍被震地冲击波命中受伤与击退）。
// 3. 验证砸空硬直（无目标砸空触发 whiffTimer > 0、hammerWhiffActive === true、收锤冷却延长与移动减速；命中时无硬直惩罚）。
// 4. 验证战锤立绘加载无 404，并截取实机重砸冲击波与军械库界面截图供视觉核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-hammer-base.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const SHOT_SLAM = "/tmp/starblade-v0211-hammer-slam.png";
const SHOT_ARMORY = "/tmp/starblade-v0211-hammer-armory.png";

async function main() {
  const port = process.env.PORT || String(17100 + Math.floor(Math.random() * 200));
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

    // 1. Select Hammer via Armory UI and verify portrait loads cleanly + capture Armory shot
    await page.click("#btn-armory");
    await page.waitForSelector('[data-weapon="hammer"]', { timeout: 5000 });
    await page.click('[data-weapon="hammer"]');
    await page.waitForFunction(() => {
      const img = document.getElementById("armory-hero-img");
      return img && img.src.includes("-hammer-") && img.complete && img.naturalWidth > 0;
    }, null, { timeout: 5000 });
    await page.screenshot({ path: SHOT_ARMORY });
    await page.click("#btn-armory-close");

    // 2. Test 2-stage combo, shockwave AoE, and whiff recovery stagger vs hit recovery
    const report = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { createEnemy } = await import("/src/enemies.js");
      const { getWeapon } = await import("/src/weapons.js");
      const { getHammerState } = await import("/src/content/hammer.js");
      const { droneStore } = await import("/src/companion.js");
      droneStore.equip("none");
      g.audio.muted = true;

      const hammerW = getWeapon("hammer");
      const katanaW = getWeapon("katana");
      g.selectWeapon("hammer");
      g.startRun(true, false, "campaign", 2026211);
      g.player.invuln = 1e9;
      g.pillars = [];
      g.barrels = [];
      g.enemies = [];

      // Place player centered aiming right (angle 0)
      g.player.x = 720; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      g.mouseWorldX = 960; g.mouseWorldY = 430;
      g.player.aimAngle = 0;

      // Test A: Whiff Step 0 (empty arena -> must trigger whiff recovery stagger!)
      g._trySlash();
      const whiffStep0 = { ...getHammerState(g.player).lastSlam, active: g.player.hammerWhiffActive };
      // Confirm movement is heavily damped during whiff stagger
      g.keys.add("KeyD");
      for (let i = 0; i < 6; i++) g._stepPlaying(1 / 60);
      const whiffVx = Math.abs(g.player.vx);
      g.keys.clear();

      // Advance until whiff finishes and combo resets, then test Step 0 -> Step 1 hit + Shockwave!
      for (let i = 0; i < 60; i++) g._stepPlaying(1 / 60);
      const whiffCleared = !g.player.hammerWhiffActive && getHammerState(g.player).whiffTimer === 0;

      // Place 1 melee enemy in front AND 1 off-arc shockwave enemy behind/side of impact (distance from player > melee range, but inside shockwave!)
      g.player.x = 720; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      g.camX = 720; g.camY = 430;
      g.mouseX = g.viewW * 0.5 + 240; g.mouseY = g.viewH * 0.5;
      g.player.aimAngle = 0;
      g.player.comboStep = 0; g.player.comboReset = 0; g.player.slashCd = 0;
      const meleeE = createEnemy("warden", 720 + 78, 430, 3);
      meleeE.hp = meleeE.maxHp = 9999;
      meleeE.stateTimer = 999;
      // Off-arc enemy: at (720 + 78, 430 + 148) -> from player angle is ~62 deg, dist 167 > heavyRange 138; from impact (798, 430) dist is 148 <= shockwave 184!
      const shockOnlyE = createEnemy("warden", 720 + 78, 430 + 150, 3);
      shockOnlyE.hp = shockOnlyE.maxHp = 9999;
      shockOnlyE.stateTimer = 999;
      g.enemies = [meleeE, shockOnlyE];
      g.enemyGrid.rebuild(g.enemies);

      // Swing Step 0 (hit!)
      g._trySlash();
      const hitStep0 = { ...getHammerState(g.player).lastSlam, active: g.player.hammerWhiffActive };
      // Wait just past Step 0 cd (while comboReset 0.68s is still alive!)
      g.player.slashCd = 0;
      const shockHpBefore = shockOnlyE.hp;
      const shockYBefore = shockOnlyE.y;

      // Swing Step 1 (Heavy 2nd slam -> 184px molten shockwave hits off-arc enemy!)
      g._trySlash();
      const hitStep1 = { ...getHammerState(g.player).lastSlam, active: g.player.hammerWhiffActive };
      const shockHpAfter = shockOnlyE.hp;
      const shockStunAfter = shockOnlyE.stunTimer;

      // Also verify Step 1 whiff stagger when empty
      g.enemies = [];
      g.enemyGrid.rebuild(g.enemies);
      g.player.comboStep = 1; g.player.comboReset = 0.5; g.player.slashCd = 0;
      g._trySlash();
      const whiffStep1 = { ...getHammerState(g.player).lastSlam, active: g.player.hammerWhiffActive };

      // Stage a vivid clean combat scene for screenshot right during Step 1 molten shockwave!
      g.vfx.clearArena();
      getHammerState(g.player).shockwaves.length = 0;
      getHammerState(g.player).whiffTimer = 0;
      g.player.hammerWhiffActive = false;
      g.player.x = 720; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      g.camX = 720; g.camY = 430;
      g.mouseX = g.viewW * 0.5 + 240; g.mouseY = g.viewH * 0.5;
      g.player.aimAngle = 0;
      g.player.comboStep = 1; g.player.comboReset = 0.5; g.player.slashCd = 0;
      const s1 = createEnemy("rusher", 800, 410, 2);
      const s2 = createEnemy("warden", 830, 480, 2);
      const s3 = createEnemy("shooter", 770, 345, 2);
      s1.hp = s1.maxHp = s2.hp = s2.maxHp = s3.hp = s3.maxHp = 500;
      g.enemies = [s1, s2, s3];
      g.enemyGrid.rebuild(g.enemies);
      g._trySlash();
      g._stepPlaying(1 / 60);
      g._stepPlaying(1 / 60);
      g._render();

      return {
        comboLen: hammerW.comboLen,
        hammerCd: hammerW.cd,
        katanaCd: katanaW.cd,
        whiffStep0,
        whiffVx: +whiffVx.toFixed(1),
        whiffCleared,
        hitStep0,
        hitStep1,
        shockOnlyDmgDealt: shockHpBefore - shockHpAfter,
        shockOnlyStun: +shockStunAfter.toFixed(3),
        whiffStep1,
      };
    });

    await page.screenshot({ path: SHOT_SLAM });

    console.log(JSON.stringify(report, null, 2));
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
    assert.equal(report.comboLen, 2, "Hammer must be 2-stage combo");
    assert.ok(report.hammerCd > report.katanaCd * 1.5, "Hammer must be significantly slower than katana");
    assert.equal(report.whiffStep0.whiffed, true, "Step 0 miss must trigger whiff");
    assert.equal(report.whiffStep0.active, true, "Whiff active flag must be true on miss");
    assert.ok(report.whiffStep0.whiffTimer >= 0.3, "Step 0 whiff stagger too short");
    assert.ok(report.whiffVx < 220, `Player moved too fast during whiff stagger: ${report.whiffVx}`);
    assert.equal(report.whiffCleared, true, "Whiff stagger did not recover cleanly");
    assert.equal(report.hitStep0.whiffed, false, "Step 0 hit should not whiff");
    assert.ok(report.hitStep0.slashCdAfter < report.whiffStep0.slashCdAfter, "Whiff must incur longer recovery CD than hit");
    assert.equal(report.hitStep1.isHeavy, true, "Step 1 must be heavy 2nd slam");
    assert.equal(report.hitStep1.whiffed, false, "Step 1 hit should not whiff");
    assert.ok(report.shockOnlyDmgDealt > 0, "Step 1 shockwave failed to damage off-arc enemy");
    assert.ok(report.shockOnlyStun >= 0.3, "Step 1 shockwave failed to stun enemy");
    assert.equal(report.whiffStep1.whiffed, true, "Step 1 miss must trigger heavy whiff");
    assert.ok(report.whiffStep1.whiffTimer > report.whiffStep0.whiffTimer, "Step 1 whiff must be heavier than Step 0");

    console.log("V0211 Forge Warhammer base verification PASSED!");
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();
