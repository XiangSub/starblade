// V0219 咆哮链锯擦弹反击自动化验证：
// 1. 排空链锯燃料（0% 钝器状态），实测冲刺擦过敌弹触发完美擦弹蓄能（p.riposte > 0）。
// 2. 点击左键释放擦弹反击：掷出旋转链锯进入双环回旋轨迹（总转角 4π，完成 2 圈），期间手持武器隐藏。
// 3. 验证第一圈与第二圈均命中敌人造成真实伤害，并清除沿途敌方弹幕。
// 4. 接住回旋链锯时瞬间加满油（0% -> 100%）、退出钝器模式并恢复高速连锯。
// 5. 截取「双环回旋飞行中」与「接锯瞬间满油」两张 1280×720 实机图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-chainsaw-counter.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const SHOT_ORBIT = "/tmp/starblade-v0219-boomerang-orbit.png";
const SHOT_CATCH = "/tmp/starblade-v0219-catch-refuel.png";

async function main() {
  const port = process.env.PORT || String(17740 + Math.floor(Math.random() * 200));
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

    const phase1 = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { createEnemy } = await import("/src/enemies.js");
      const { getChainsawState } = await import("/src/content/chainsaw.js");
      const { droneStore } = await import("/src/companion.js");
      droneStore.equip("none");
      g.audio.muted = true;
      g.selectWeapon("chainsaw");

      g.startRun(true, false, "campaign", 2026219);
      g.player.invuln = 1e9; g.pillars = []; g.barrels = [];
      g.player.x = 720; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      g.camX = 720; g.camY = 430;
      g.mouseX = g.viewW * 0.5 + 220; g.mouseY = g.viewH * 0.5;
      g.player.aimAngle = 0;

      const st = getChainsawState(g.player);
      // Force tank completely dry (0% blunt mode) to verify graze catch refills 0 -> 100%!
      st.fuel = 0;
      st.outOfFuel = true;
      g.player.chainsawBlunt = true;
      g.player.chainsawFuel = 0;

      // Spawn a hostile bullet right beside the player and dash to trigger real Perfect Dodge (Graze)!
      g.bullets = [{
        x: g.player.x + 28, y: g.player.y,
        vx: -120, vy: 0, r: 9, life: 3, color: "#ff4466", dmg: 12, friendly: false,
      }];
      g.keys.clear(); g.keys.add("KeyW");
      g.buffers.dash = 0.1;
      g._stepPlaying(1 / 60);
      g.keys.clear();
      const riposteArmed = g.player.riposte;
      // Clear slow-mo & reposition hero cleanly at center for deterministic dual-orbit test
      g.slowMoTimer = 0; g.timeScale = 1;
      g.player.dashTimer = 0; g.player.x = 720; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;

      // Place enemies on BOTH Loop 1 outer ring (~215px) and Loop 2 inner ring (~135px) + hostile bullets in orbit!
      const outer1 = createEnemy("warden", 720 - 210, 430, 3);
      const outer2 = createEnemy("warden", 720, 430 + 225, 3);
      const inner1 = createEnemy("warden", 720 + 135, 430 - 30, 3);
      const inner2 = createEnemy("warden", 720 - 125, 430 + 40, 3);
      const foes = [outer1, outer2, inner1, inner2];
      for (const e of foes) { e.hp = e.maxHp = 2000; e.stateTimer = 999; e.knockImmune = true; }
      g.enemies = foes; g.enemyGrid.rebuild(g.enemies);
      g.bullets = [
        { x: 720, y: 430 + 215, vx: 0, vy: 0, r: 10, life: 5, color: "#ff4466", dmg: 12, friendly: false },
        { x: 720 - 210, y: 430, vx: 0, vy: 0, r: 10, life: 5, color: "#ff4466", dmg: 12, friendly: false },
        { x: 720 + 145, y: 430, vx: 0, vy: 0, r: 10, life: 5, color: "#ff4466", dmg: 12, friendly: false },
      ];

      window.__v0219Events = { throws: [], catches: [] };
      g.events.on("chainsaw:graze_throw", ev => window.__v0219Events.throws.push(ev));
      g.events.on("chainsaw:graze_catch", ev => window.__v0219Events.catches.push(ev));

      // Launch graze boomerang!
      g.vfx.clearArena();
      g.lmbDown = true;
      g.weapon.onPrimaryDown(g);
      g.lmbDown = false;
      const launched = !!st.boomerang;
      const riposteConsumed = g.player.riposte === 0;
      const thrownFlag = !!g.player.chainsawThrown;

      // Step to ~74% progress (mid Loop 2!) so both Loop 1 crimson trail and Loop 2 golden trail shine in Screenshot 1!
      const framesToMidLoop2 = Math.round(1.24 * 0.74 * 60);
      for (let i = 0; i < framesToMidLoop2; i++) {
        g.hitstop = 0;
        g._stepPlaying(1 / 60);
        g.player.x = 720; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      }
      g.camX = 720; g.camY = 430;
      g._render();

      return {
        riposteArmed: +riposteArmed.toFixed(3),
        launched,
        riposteConsumed,
        thrownFlag,
        midLoopIndex: st.boomerang?.loopIndex || 0,
        midAngleRad: +(st.boomerang?.angleSwept || 0).toFixed(3),
        midFuel: +st.fuel.toFixed(1),
      };
    });
    await page.screenshot({ path: SHOT_ORBIT });

    // Phase 2: Complete Loop 2 -> Catch -> Verify 100% fuel refill + resume sawing!
    const phase2 = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { getChainsawState } = await import("/src/content/chainsaw.js");
      const st = getChainsawState(g.player);

      let safety = 0;
      while (st.boomerang && safety++ < 90) {
        g.hitstop = 0;
        g._stepPlaying(1 / 60);
        g.player.x = 720; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      }
      // Step 2 frames after catch so catch rings/sparks expand cleanly for Visual QA screenshot!
      for (let i = 0; i < 2; i++) {
        g.hitstop = 0;
        g._stepPlaying(1 / 60);
        g.player.x = 720; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      }
      g.camX = 720; g.camY = 430;
      g._render();

      const foeDamages = g.enemies.map(e => 2000 - e.hp);
      return {
        caught: !st.boomerang && !g.player.chainsawThrown,
        fuelAfterCatch: +st.fuel.toFixed(1),
        outOfFuelAfterCatch: st.outOfFuel,
        bluntAfterCatch: !!g.player.chainsawBlunt,
        lastRun: st.counterStats?.lastRun,
        foeDamages,
        throwEvents: window.__v0219Events.throws.length,
        catchEvents: window.__v0219Events.catches.length,
      };
    });
    await page.screenshot({ path: SHOT_CATCH });

    console.log(JSON.stringify({ phase1, phase2 }, null, 2));
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
    assert.ok(phase1.riposteArmed > 0.5, `Graze did not arm riposte: ${phase1.riposteArmed}`);
    assert.equal(phase1.launched, true, "Graze attack did not launch boomerang chainsaw");
    assert.equal(phase1.riposteConsumed, true, "Riposte charge was not consumed");
    assert.equal(phase1.thrownFlag, true, "chainsawThrown flag not set during flight");
    assert.equal(phase1.midLoopIndex, 2, `Expected Loop 2 at 74% flight, got ${phase1.midLoopIndex}`);
    assert.equal(phase2.caught, true, "Boomerang chainsaw was not caught cleanly");
    assert.equal(phase2.lastRun.loopsCompleted, 2, `Expected 2 full loops, got ${phase2.lastRun.loopsCompleted}`);
    assert.ok(phase2.lastRun.totalAngleRad >= Math.PI * 4 - 0.05, `Sweep angle too small: ${phase2.lastRun.totalAngleRad}`);
    assert.ok(phase2.lastRun.loop1Hits >= 1, `Loop 1 missed enemies: ${phase2.lastRun.loop1Hits}`);
    assert.ok(phase2.lastRun.loop2Hits >= 1, `Loop 2 missed enemies: ${phase2.lastRun.loop2Hits}`);
    assert.ok(phase2.lastRun.bulletsCleared >= 2, `Boomerang should slice enemy bullets: ${phase2.lastRun.bulletsCleared}`);
    assert.equal(phase2.fuelAfterCatch, 100, `Catching chainsaw must refill fuel to 100%, got ${phase2.fuelAfterCatch}`);
    assert.equal(phase2.outOfFuelAfterCatch, false, "Catching chainsaw must clear outOfFuel");
    assert.equal(phase2.bluntAfterCatch, false, "Catching chainsaw must exit blunt mode");
    assert.equal(phase2.throwEvents, 1);
    assert.equal(phase2.catchEvents, 1);

    console.log("V0219 Roaring Chainsaw graze 2-loop boomerang & full refuel verification PASSED!");
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();