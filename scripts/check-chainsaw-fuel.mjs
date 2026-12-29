// V0217 咆哮链锯燃料自动化验证：
// 1. 空转掉油：按住左键空转迅速掉油，耗尽后进入「无油 · 钝器模式」。
// 2. 咬合耗油远低于空转（贴身切割耗油 < 空转耗油 40%）。
// 3. 没油变钝器：油量为 0 时无法高速连锯，改为慢速高击退灰铁钝器挥砸（无升温倍率）。
// 4. 击杀补油与重新点火：用钝器击杀敌人后立即回满一截燃油并自动重新点火，恢复高速链锯切割！
// 5. 截取「无油钝器模式」与「击杀补油点火」两张实机图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-chainsaw-fuel.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const SHOT_BLUNT = "/tmp/starblade-v0217-chainsaw-blunt.png";
const SHOT_REFUEL = "/tmp/starblade-v0217-chainsaw-refuel.png";

async function main() {
  const port = process.env.PORT || String(17700 + Math.floor(Math.random() * 200));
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

    // 1) Idle drain vs Bite drain + Drain to 0 -> Blunt mode screenshot
    const phase1 = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { createEnemy } = await import("/src/enemies.js");
      const { getChainsawState } = await import("/src/content/chainsaw.js");
      const { droneStore } = await import("/src/companion.js");
      droneStore.equip("none");
      g.audio.muted = true;
      g.selectWeapon("chainsaw");

      const stepSec = sec => {
        const n = Math.round(sec * 60);
        for (let i = 0; i < n; i++) {
          g.hitstop = 0;
          g._stepPlaying(1 / 60);
          g.player.x = 640; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
        }
      };

      // A) Measure bite drain over 1.0s while biting a tanky enemy
      g.startRun(true, false, "campaign", 2026217);
      g.player.invuln = 1e9; g.pillars = []; g.barrels = [];
      g.player.x = 640; g.player.y = 430; g.camX = 680; g.camY = 430;
      g.mouseX = g.viewW * 0.5 + 240; g.mouseY = g.viewH * 0.5; g.player.aimAngle = 0;
      const tank = createEnemy("warden", 714, 430, 3);
      tank.hp = tank.maxHp = 9999; tank.stateTimer = 999; tank.knockImmune = true;
      g.enemies = [tank]; g.enemyGrid.rebuild(g.enemies);
      const st = getChainsawState(g.player);
      const fuelStart = st.fuel;
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      stepSec(1.0);
      const biteDrain1s = +(fuelStart - st.fuel).toFixed(1);

      // B) Remove enemy & rev empty air -> measure 1.0s idle drain, then drain completely to 0!
      g.enemies = []; g.enemyGrid.rebuild(g.enemies);
      stepSec(0.15); // let biting flip false on next tick
      const fuelBeforeIdle = st.fuel;
      stepSec(1.0);
      const idleDrain1s = +(fuelBeforeIdle - st.fuel).toFixed(1);
      stepSec(3.0);
      const fuelEmpty = st.fuel;
      const outOfFuel = st.outOfFuel;
      const bluntFlag = !!g.player.chainsawBlunt;

      // C) Blunt Club Mode test on a live enemy while fuel === 0!
      const mob = createEnemy("warden", 714, 430, 2);
      mob.hp = mob.maxHp = 1000; mob.stateTimer = 999;
      g.enemies = [mob]; g.enemyGrid.rebuild(g.enemies);
      const sawTicksBefore = st.totalTicks;
      const bluntHitsBefore = st.bluntHits;
      g.lmbDown = true;
      stepSec(1.15);
      const sawTicksDeltaWhileDry = st.totalTicks - sawTicksBefore;
      const bluntHitsWhileDry = st.bluntHits - bluntHitsBefore;
      const mobDmgDry = 1000 - mob.hp;
      const mobPushedX = mob.x - 714;

      // Stage crisp blunt-club swing frame for Visual QA screenshot!
      mob.x = 718; mob.y = 430; mob.vx = 0; mob.vy = 0;
      g.enemyGrid.rebuild(g.enemies);
      st.bluntCd = 0;
      g.weapon.onPrimaryDown(g);
      g._render();

      return {
        biteDrain1s,
        idleDrain1s,
        fuelEmpty,
        outOfFuel,
        bluntFlag,
        sawTicksDeltaWhileDry,
        bluntHitsWhileDry,
        mobDmgDry,
        mobPushedX: +mobPushedX.toFixed(1),
        heatWhileDry: st.heatMult,
      };
    });
    await page.screenshot({ path: SHOT_BLUNT });

    // 2) Blunt-kill refills fuel & reignites roaring chainsaw!
    const phase2 = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { createEnemy } = await import("/src/enemies.js");
      const { getChainsawState } = await import("/src/content/chainsaw.js");
      const st = getChainsawState(g.player);
      g.vfx.clearArena();

      // Weak enemy right in front + tanky enemy behind it so after blunt-kill refuel we can resume sawing!
      const weak = createEnemy("rusher", 706, 430, 1);
      weak.hp = 15; weak.maxHp = 60; weak.stateTimer = 999;
      const nextFoe = createEnemy("warden", 724, 430, 3);
      nextFoe.hp = nextFoe.maxHp = 4000; nextFoe.stateTimer = 999; nextFoe.knockImmune = true;
      g.enemies = [weak, nextFoe];
      g.enemyGrid.rebuild(g.enemies);

      st.bluntCd = 0;
      g.lmbDown = true;
      g.weapon.onPrimaryDown(g); // kills weak enemy with blunt swing -> triggers kill refill & reignition!
      const fuelAfterKill = +st.fuel.toFixed(1);
      const reignited = !st.outOfFuel && !g.player.chainsawBlunt;
      const ticksBeforeResume = st.totalTicks;

      // Hold saw for 0.45s to prove roaring continuous sawing resumed cleanly!
      for (let i = 0; i < 27; i++) {
        g.hitstop = 0;
        g._stepPlaying(1 / 60);
        g.player.x = 640; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      }
      g._render();
      return {
        fuelAfterKill,
        reignited,
        resumedSawTicks: st.totalTicks - ticksBeforeResume,
        lastRefill: st.lastRefill,
      };
    });
    await page.screenshot({ path: SHOT_REFUEL });

    console.log(JSON.stringify({ phase1, phase2 }, null, 2));
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
    assert.ok(phase1.idleDrain1s >= 22, `Idle fuel drain too weak: ${phase1.idleDrain1s}/s`);
    assert.ok(phase1.biteDrain1s < phase1.idleDrain1s * 0.45, `Bite drain (${phase1.biteDrain1s}) should be far lower than idle drain (${phase1.idleDrain1s})`);
    assert.equal(phase1.fuelEmpty, 0);
    assert.equal(phase1.outOfFuel, true);
    assert.equal(phase1.bluntFlag, true);
    assert.equal(phase1.sawTicksDeltaWhileDry, 0, "Dry chainsaw must NOT emit rapid saw ticks");
    assert.ok(phase1.bluntHitsWhileDry >= 2, `Dry chainsaw must swing as blunt club: ${phase1.bluntHitsWhileDry}`);
    assert.equal(phase1.heatWhileDry, 1, "Blunt club mode must not build saw heat");
    assert.ok(phase1.mobPushedX > 30, `Blunt club must knock enemy back: ${phase1.mobPushedX}`);
    assert.ok(phase2.fuelAfterKill >= 24, `Kill did not refill fuel: ${phase2.fuelAfterKill}`);
    assert.equal(phase2.reignited, true, "Kill refill did not reignite chainsaw");
    assert.ok(phase2.resumedSawTicks >= 3, `Sawing did not resume after reignition: ${phase2.resumedSawTicks}`);

    console.log("V0217 Roaring Chainsaw fuel & blunt mode verification PASSED!");
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();
