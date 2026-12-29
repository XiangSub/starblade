// V0220 咆哮链锯精通自动化验证：
// 1. 过载路线（overload）：[T] 启动等离子过载、突破 3.0× 极热、每 5 跳引爆青金过载脉冲、完成全部 5 步教学并记录最快用时。
// 2. 双锯路线（dual）：左右双锯同时命中 2 名错位目标、高速锯切游走、[T] 十字剪斩暴击、完成全部 5 步教学并记录最快用时。
// 3. 屠夫路线（butcher）：28% 血量以下直接斩决、双倍击杀补油（+52）、嗜血狂奔提速、[T] 血锯突进处决、完成全部 5 步教学并记录最快用时。
// 4. 校验三条路线最快记录与当前路线写入 localStorage 并在刷新后完整保留。
// 5. 截取「道场咆哮链锯三路线面板」与「等离子过载脉冲实机战斗」两张 1280×720 图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-chainsaw-mastery.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const SHOT_DOJO = "/tmp/starblade-v0220-chainsaw-dojo.png";
const SHOT_COMBAT = "/tmp/starblade-v0220-chainsaw-mastery-combat.png";

async function main() {
  const port = process.env.PORT || String(17760 + Math.floor(Math.random() * 200));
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
    await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_DOJO__ && window.__STARBLADE_CHAINSAW_ROUTES__, null, { timeout: 15000 });

    const report = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const dojo = window.__STARBLADE_DOJO__;
      const store = window.__STARBLADE_CHAINSAW_ROUTES__;
      const { getChainsawState } = await import("/src/content/chainsaw.js");
      const { droneStore } = await import("/src/companion.js");
      droneStore.equip("none");
      g.audio.muted = true;
      localStorage.removeItem("starblade_chainsaw_routes_v1");

      const stepFrame = (n = 1) => {
        for (let i = 0; i < n; i++) {
          g.hitstop = 0;
          g.slowMoTimer = 0;
          g.timeScale = 1;
          g._stepPlaying(1 / 60);
          dojo.update(1 / 60);
        }
      };

      const aimRight = () => {
        g.camX = g.player.x; g.camY = g.player.y;
        g.mouseX = g.viewW * 0.5 + 220; g.mouseY = g.viewH * 0.5;
        g.player.aimAngle = 0;
      };

      const doGrazeThrow = (waitCatch = true) => {
        const p = g.player;
        const st = getChainsawState(p);
        g.bullets = [{ x: p.x + 28, y: p.y, vx: -60, vy: 0, r: 9, life: 3, color: "#ff3b6b", dmg: 0, friendly: false }];
        g.keys.clear(); g.keys.add("KeyW");
        g.buffers.dash = 0.1;
        stepFrame(2);
        g.keys.clear();
        p.dashTimer = 0; p.vx = 0; p.vy = 0;
        aimRight();
        g.lmbDown = true; g.weapon.onPrimaryDown(g); g.lmbDown = false;
        if (waitCatch) {
          let guard = 0;
          while (st.boomerang && guard++ < 110) stepFrame(1);
          stepFrame(2);
        } else {
          stepFrame(4);
        }
      };

      // ================= Route 1: OVERLOAD (过载) =================
      dojo.startChainsawRoute("overload");
      const ovSteps = [];
      // ov-1: 3 continuous saw ticks
      aimRight();
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      stepFrame(26);
      g.lmbDown = false; g.weapon.onPrimaryUp(g);
      ovSteps.push(dojo.stepIndex);

      // ov-2: [T] ignite overload
      aimRight();
      g.weapon.onTKey(g);
      stepFrame(2);
      ovSteps.push(dojo.stepIndex);

      // ov-3: [T] + hold LMB past 3.0x heat!
      aimRight();
      g.weapon.onTKey(g);
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      let peakOverloadHeat = 1;
      for (let i = 0; i < 60 && dojo.stepIndex === 2; i++) {
        g.hitstop = 0; g._stepPlaying(1 / 60);
        peakOverloadHeat = Math.max(peakOverloadHeat, getChainsawState(g.player).heatMult);
        dojo.update(1 / 60);
      }
      g.lmbDown = false; g.weapon.onPrimaryUp(g);
      ovSteps.push(dojo.stepIndex);

      // ov-4: [T] + hold LMB 5 ticks to detonate overload burst!
      aimRight();
      g.weapon.onTKey(g);
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      for (let i = 0; i < 65 && dojo.stepIndex === 3; i++) stepFrame(1);
      g.lmbDown = false; g.weapon.onPrimaryUp(g);
      ovSteps.push(dojo.stepIndex);

      // ov-5: graze throw & catch full fuel!
      doGrazeThrow(true);
      ovSteps.push(dojo.completed ? 5 : dojo.stepIndex);
      const ovRes = dojo.lastResult;

      // ================= Route 2: DUAL (双锯) =================
      dojo.startChainsawRoute("dual");
      const duSteps = [];
      // du-1: hit both widely offset dummies in 1 saw tick
      aimRight();
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      stepFrame(10);
      g.lmbDown = false; g.weapon.onPrimaryUp(g);
      duSteps.push(dojo.stepIndex);

      // du-2: move at >= 235 px/s while holding LMB sawing!
      aimRight();
      g.keys.clear(); g.keys.add("KeyD");
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      let dualPeakSpd = 0;
      for (let i = 0; i < 35 && dojo.stepIndex === 1; i++) {
        g.hitstop = 0; g._stepPlaying(1 / 60);
        dualPeakSpd = Math.max(dualPeakSpd, Math.hypot(g.player.vx, g.player.vy));
        dojo.update(1 / 60);
      }
      g.keys.clear(); g.lmbDown = false; g.weapon.onPrimaryUp(g);
      duSteps.push(dojo.stepIndex);

      // du-3: [T] Cross-Shear hitting front pair
      aimRight();
      g.weapon.onTKey(g);
      stepFrame(3);
      duSteps.push(dojo.stepIndex);

      // du-4: wall-grind slide along top wall
      g.camX = g.player.x; g.camY = 240;
      g.mouseX = g.viewW * 0.5 + 120; g.mouseY = 20;
      g.keys.clear(); g.keys.add("KeyD");
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      for (let i = 0; i < 20 && dojo.stepIndex === 3; i++) stepFrame(1);
      g.keys.clear(); g.lmbDown = false; g.weapon.onPrimaryUp(g);
      duSteps.push(dojo.stepIndex);

      // du-5: [T] Cross-Shear then graze boomerang throw
      aimRight();
      g.weapon.onTKey(g);
      stepFrame(3);
      doGrazeThrow(false);
      duSteps.push(dojo.completed ? 5 : dojo.stepIndex);
      const duRes = dojo.lastResult;

      // ================= Route 3: BUTCHER (屠夫) =================
      dojo.startChainsawRoute("butcher");
      const buSteps = [];
      // bu-1: saw enemy below 28% HP -> Butcher instant execute!
      aimRight();
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      for (let i = 0; i < 25 && dojo.stepIndex === 0; i++) stepFrame(1);
      g.lmbDown = false; g.weapon.onPrimaryUp(g);
      buSteps.push(dojo.stepIndex);

      // bu-2: kill weak mob at 25% fuel -> +52 double fuel refill!
      aimRight();
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      for (let i = 0; i < 25 && dojo.stepIndex === 1; i++) stepFrame(1);
      g.lmbDown = false; g.weapon.onPrimaryUp(g);
      buSteps.push(dojo.stepIndex);

      // bu-3: execute enemy to ignite Bloodrush, then sprint holding D!
      aimRight();
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      stepFrame(8);
      g.lmbDown = false; g.weapon.onPrimaryUp(g);
      g.keys.clear(); g.keys.add("KeyD");
      let butcherRushSpd = 0;
      for (let i = 0; i < 25 && dojo.stepIndex === 2; i++) {
        g.hitstop = 0; g._stepPlaying(1 / 60);
        butcherRushSpd = Math.max(butcherRushSpd, Math.hypot(g.player.vx, g.player.vy));
        dojo.update(1 / 60);
      }
      g.keys.clear();
      buSteps.push(dojo.stepIndex);

      // bu-4: [T] Butcher Cleave Dash through low-HP warden -> instant execute!
      aimRight();
      g.weapon.onTKey(g);
      stepFrame(4);
      buSteps.push(dojo.stepIndex);

      // bu-5: execute 2 low-HP enemies in sequence!
      aimRight();
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      for (let i = 0; i < 35 && !dojo.completed; i++) stepFrame(1);
      g.lmbDown = false; g.weapon.onPrimaryUp(g);
      buSteps.push(dojo.completed ? 5 : dojo.stepIndex);
      const buRes = dojo.lastResult;

      // Stage live combat checks for all 3 mastery routes (cleanly decoupled from Dojo step resets!)
      dojo.stop(false, false);
      const { createEnemy } = await import("/src/enemies.js");

      // Live Check A: Dual Saw speed & twin-hit
      store.setActive("dual");
      g.startRun(true, false, "campaign", 2026221);
      g.selectWeapon("chainsaw");
      g.player.invuln = 1e9; g.pillars = []; g.barrels = []; g.enemies = [];
      g.player.x = 500; g.player.y = 430; g.camX = 600; g.camY = 430;
      g.mouseX = g.viewW * 0.5 + 220; g.mouseY = g.viewH * 0.5;
      g.keys.clear(); g.keys.add("KeyD");
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      let liveDualPeakSpd = 0;
      for (let i = 0; i < 30; i++) {
        g.hitstop = 0; g._stepPlaying(1 / 60);
        liveDualPeakSpd = Math.max(liveDualPeakSpd, Math.hypot(g.player.vx, g.player.vy));
      }
      g.keys.clear(); g.lmbDown = false; g.weapon.onPrimaryUp(g);

      // Live Check B: Butcher Bloodrush speed & double fuel refill
      store.setActive("butcher");
      g.startRun(true, false, "campaign", 2026222);
      g.selectWeapon("chainsaw");
      g.player.invuln = 1e9; g.pillars = []; g.barrels = [];
      g.player.x = 500; g.player.y = 430; g.camX = 600; g.camY = 430;
      g.mouseX = g.viewW * 0.5 + 220; g.mouseY = g.viewH * 0.5;
      g.player.aimAngle = 0;
      const bst = getChainsawState(g.player);
      bst.fuel = 25;
      const weak = createEnemy("rusher", 574, 430, 1);
      weak.hp = 40; weak.maxHp = 200; weak.stateTimer = 999; weak.knockImmune = true;
      g.enemies = [weak]; g.enemyGrid.rebuild(g.enemies);
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      g.lmbDown = false; g.weapon.onPrimaryUp(g);
      const butcherRefillFuel = +bst.fuel.toFixed(1);
      g.keys.clear(); g.keys.add("KeyD");
      let liveButcherRushSpd = 0;
      for (let i = 0; i < 20; i++) {
        g.hitstop = 0; g._stepPlaying(1 / 60);
        liveButcherRushSpd = Math.max(liveButcherRushSpd, Math.hypot(g.player.vx, g.player.vy));
      }
      g.keys.clear();

      // Live Check C: Overload cyan-plasma 4.2x burst + stage Visual QA combat screenshot!
      store.setActive("overload");
      g.startRun(true, false, "campaign", 2026220);
      g.selectWeapon("chainsaw");
      g.player.invuln = 1e9; g.pillars = []; g.barrels = [];
      g.player.x = 640; g.player.y = 430; g.camX = 690; g.camY = 430;
      g.mouseX = g.viewW * 0.5 + 240; g.mouseY = g.viewH * 0.5;
      const t1 = createEnemy("warden", 726, 420, 3);
      const t2 = createEnemy("warden", 748, 456, 3);
      t1.hp = t1.maxHp = 9999; t1.stateTimer = 999; t1.knockImmune = true;
      t2.hp = t2.maxHp = 9999; t2.stateTimer = 999; t2.knockImmune = true;
      g.enemies = [t1, t2]; g.enemyGrid.rebuild(g.enemies);
      const st = getChainsawState(g.player);
      st.grindTime = 1.8;
      g.weapon.onTKey(g);
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      // Saw organically to 4.2x Overload heat so activation banner clears, then capture one crisp Plasma Burst frame!
      for (let i = 0; i < 48; i++) {
        g.hitstop = 0; g._stepPlaying(1 / 60);
        g.player.x = 640; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      }
      g.vfx.clearArena();
      st.mastery.overloadTickHits = 4;
      st.mastery.overloadToastCd = 0;
      st.tickAcc = 0.095;
      for (let i = 0; i < 3; i++) {
        g.hitstop = 0; g._stepPlaying(1 / 60);
        g.player.x = 640; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      }
      g._render();

      return {
        ovSteps, ovBest: store.getBest("overload"), ovCompleted: !!ovRes && ovRes.routeId === "overload",
        duSteps, duBest: store.getBest("dual"), duCompleted: !!duRes && duRes.routeId === "dual", dualPeakSpd: +liveDualPeakSpd.toFixed(1),
        buSteps, buBest: store.getBest("butcher"), buCompleted: !!buRes && buRes.routeId === "butcher",
        butcherRefillFuel, butcherRushSpd: +liveButcherRushSpd.toFixed(1),
        overloadShotHeat: +st.heatMult.toFixed(2),
        overloadBurstsShot: st.mastery.overloadBursts,
      };
    });
    await page.screenshot({ path: SHOT_COMBAT });

    // Open Weapon Dojo overlay scrolled cleanly to the Chainsaw card & capture Dojo UI screenshot!
    const dojoUi = await page.evaluate(() => {
      const dojo = window.__STARBLADE_DOJO__;
      dojo.openMenu(false);
      const modal = document.querySelector("#weapon-dojo-overlay .dojo-modal");
      const grid = document.getElementById("dojo-grid");
      if (modal) modal.scrollTop = modal.scrollHeight;
      if (grid) grid.scrollTop = grid.scrollHeight;
      const card = document.querySelector('[data-weapon="chainsaw"]');
      card?.scrollIntoView({ block: "end", behavior: "instant" });
      const rows = [...document.querySelectorAll("[data-chainsaw-route-row]")].map(el => ({
        id: el.dataset.chainsawRouteRow,
        bestText: el.querySelector(".dojo-route-best")?.textContent?.trim(),
      }));
      return { hasCard: !!card, rows };
    });
    await page.waitForTimeout(80);
    await page.screenshot({ path: SHOT_DOJO });

    // Verify localStorage persistence across reload
    await page.reload();
    await page.waitForFunction(() => window.__STARBLADE_CHAINSAW_ROUTES__, null, { timeout: 15000 });
    const persisted = await page.evaluate(() => {
      const s = window.__STARBLADE_CHAINSAW_ROUTES__;
      return {
        active: s.getActiveId(),
        overloadBest: s.getBest("overload"),
        dualBest: s.getBest("dual"),
        butcherBest: s.getBest("butcher"),
      };
    });

    console.log(JSON.stringify({ report, dojoUi, persisted }, null, 2));
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
    assert.equal(report.ovCompleted, true, `Overload dojo failed: ${JSON.stringify(report.ovSteps)}`);
    assert.ok(report.overloadShotHeat >= 3.5, `Overload heat failed to exceed 3.5x: ${report.overloadShotHeat}`);
    assert.ok(report.overloadBurstsShot >= 1, `Overload plasma burst did not fire`);
    assert.equal(report.duCompleted, true, `Dual dojo failed: ${JSON.stringify(report.duSteps)}`);
    assert.ok(report.dualPeakSpd >= 245, `Dual sawing speed too slow: ${report.dualPeakSpd}`);
    assert.equal(report.buCompleted, true, `Butcher dojo failed: ${JSON.stringify(report.buSteps)}`);
    assert.ok(report.butcherRefillFuel >= 75, `Butcher double fuel refill too low: ${report.butcherRefillFuel}`);
    assert.ok(report.butcherRushSpd >= 400, `Butcher bloodrush speed too slow: ${report.butcherRushSpd}`);
    assert.equal(dojoUi.hasCard, true, "Chainsaw Dojo card missing");
    assert.equal(dojoUi.rows.length, 3, "Expected 3 chainsaw route rows in Dojo UI");
    assert.ok(persisted.overloadBest > 0 && persisted.dualBest > 0 && persisted.butcherBest > 0, "Route best times failed to persist");

    console.log("V0220 Roaring Chainsaw Mastery (Overload / Dual / Butcher + 15 Dojo steps) PASSED!");
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();