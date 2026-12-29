// V0218 咆哮链锯锯墙滑行自动化验证：
// 1. 贴墙切割沿墙高速滑行：对比平地移动与平地锯切速度，实测贴墙滑行位移速度远高于普通移速与锯切移速。
// 2. 火花伤人：将敌人置于链锯直接切割范围外、墙面喷射火花轨迹内，验证火花命中并造成真实扣血。
// 3. 掩体柱同样支持锯墙滑行并向外喷射灼热火花。
// 4. 截取「墙面锯墙滑行与火花伤人」与「立柱贴壁绕行」两张实机图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-chainsaw-wallslide.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const SHOT_WALL = "/tmp/starblade-v0218-wall-slide.png";
const SHOT_PILLAR = "/tmp/starblade-v0218-pillar-grind.png";

async function main() {
  const port = process.env.PORT || String(17720 + Math.floor(Math.random() * 200));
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

    // Phase 1: Speed comparison + Top Wall Grind Slide + Damaging Sparks hitting out-of-melee-reach enemies!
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
        }
      };

      // A) Baseline open-arena walk speed (0.5s holding D)
      g.startRun(true, false, "campaign", 2026218);
      g.player.invuln = 1e9; g.pillars = []; g.barrels = []; g.enemies = [];
      g.player.x = 500; g.player.y = 480; g.player.vx = 0; g.player.vy = 0;
      g.keys.clear(); g.keys.add("KeyD");
      g.lmbDown = false;
      stepSec(0.15); // accelerate
      const walkStartX = g.player.x;
      stepSec(0.5);
      const normalSpeed = +((g.player.x - walkStartX) / 0.5).toFixed(1);

      // B) Open-arena sawing speed (0.5s holding D + LMB away from walls)
      g.player.x = 500; g.player.y = 480; g.player.vx = 0; g.player.vy = 0;
      g.mouseX = g.viewW * 0.5 + 220; g.mouseY = g.viewH * 0.5;
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      stepSec(0.15);
      const sawStartX = g.player.x;
      stepSec(0.5);
      const sawSpeed = +((g.player.x - sawStartX) / 0.5).toFixed(1);

      // C) Top-wall grind slide + enemies placed cleanly outside melee reach (y = 195..220, > 155px from wall!)
      g.startRun(true, false, "campaign", 2026219);
      g.player.invuln = 1e9; g.pillars = []; g.barrels = [];
      g.player.x = 340; g.player.y = 42; g.player.vx = 0; g.player.vy = 0;
      g.camX = 620; g.camY = 250;
      // Aim up-right toward the top wall
      g.mouseX = g.viewW * 0.5 + 120; g.mouseY = 20;
      const foes = [
        createEnemy("warden", 470, 196, 2),
        createEnemy("warden", 585, 204, 2),
        createEnemy("warden", 700, 198, 2),
      ];
      for (const e of foes) { e.hp = e.maxHp = 600; e.stateTimer = 999; e.knockImmune = true; }
      g.enemies = foes; g.enemyGrid.rebuild(g.enemies);

      const st = getChainsawState(g.player);
      const slideEvents = [];
      const sparkHitEvents = [];
      const off1 = g.events.on("chainsaw:wall_slide", ev => slideEvents.push(ev));
      const off2 = g.events.on("chainsaw:wall_spark_hit", ev => sparkHitEvents.push(ev));

      g.keys.clear(); g.keys.add("KeyD");
      g.lmbDown = true; g.weapon.onPrimaryDown(g);
      const slideStartX = g.player.x;
      stepSec(0.75);
      const slideEndX = g.player.x;
      const wallSlideSpeed = +((slideEndX - slideStartX) / 0.75).toFixed(1);
      const wallSliding = st.wallSliding;
      const wallSlideType = st.wallSlideType;
      const wallSparksSpawned = st.wallSparksSpawned;
      const wallSparkHits = st.wallSparkHits;
      const wallSparkDmgTotal = st.wallSparkDmgTotal;
      const foeHpLosses = foes.map(e => 600 - e.hp);
      const totalFoeLoss = foeHpLosses.reduce((a, b) => a + b, 0);

      // Keep camera neatly framed on the blazing top-wall slide + sparks + damaged wardens for screenshot
      g.camX = Math.max(g.arenaW * 0.25, Math.min(g.arenaW * 0.75, g.player.x - 40));
      g.camY = Math.max(g.arenaH * 0.25, 240);
      g._render();
      off1(); off2();

      return {
        normalSpeed,
        sawSpeed,
        wallSlideSpeed,
        wallSliding,
        wallSlideType,
        wallSparksSpawned,
        wallSparkHits,
        wallSparkDmgTotal,
        foeHpLosses,
        totalFoeLoss,
        slideEventCount: slideEvents.length,
        sparkHitEventCount: sparkHitEvents.length,
        fuelAfterSlide: +st.fuel.toFixed(1),
      };
    });
    await page.screenshot({ path: SHOT_WALL });

    // Phase 2: Cyber Pillar Wall-Grind Slide!
    const phase2 = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { createEnemy } = await import("/src/enemies.js");
      const { getChainsawState } = await import("/src/content/chainsaw.js");
      g.startRun(true, false, "campaign", 2026220);
      g.player.invuln = 1e9; g.barrels = [];
      const pillar = { x: 820, y: 480, r: 48 };
      g.pillars = [pillar];
      // Place hero right beside the top edge of the pillar
      g.player.x = 820; g.player.y = 480 - 48 - 18;
      g.player.vx = 0; g.player.vy = 0;
      g.camX = 840; g.camY = 470;
      g.mouseX = g.viewW * 0.5 + 120; g.mouseY = g.viewH * 0.5 + 30;
      const target = createEnemy("warden", 930, 355, 2);
      target.hp = target.maxHp = 600; target.stateTimer = 999; target.knockImmune = true;
      g.enemies = [target]; g.enemyGrid.rebuild(g.enemies);

      const st = getChainsawState(g.player);
      g.keys.clear(); g.keys.add("KeyD");
      g.lmbDown = true; g.weapon.onPrimaryDown(g);

      let pillarGrindFrames = 0;
      for (let i = 0; i < 24; i++) {
        g.hitstop = 0;
        g._stepPlaying(1 / 60);
        if (st.wallSliding && st.wallSlideType === "pillar") pillarGrindFrames++;
      }
      g.camX = 840; g.camY = 460;
      g._render();
      return {
        pillarGrindFrames,
        wallSlideType: st.wallSlideType,
        wallSliding: st.wallSliding,
        wallSparksSpawned: st.wallSparksSpawned,
        heroX: +g.player.x.toFixed(1),
        heroY: +g.player.y.toFixed(1),
      };
    });
    await page.screenshot({ path: SHOT_PILLAR });

    console.log(JSON.stringify({ phase1, phase2 }, null, 2));
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
    assert.equal(phase1.wallSliding, true, "Top wall grind did not stay active");
    assert.equal(phase1.wallSlideType, "wall-top", `Unexpected wall type: ${phase1.wallSlideType}`);
    assert.ok(phase1.wallSlideSpeed > phase1.normalSpeed * 1.45,
      `Wall slide (${phase1.wallSlideSpeed}) should be much faster than normal walk (${phase1.normalSpeed})`);
    assert.ok(phase1.wallSlideSpeed > phase1.sawSpeed * 2.4,
      `Wall slide (${phase1.wallSlideSpeed}) should be >2.4x normal sawing speed (${phase1.sawSpeed})`);
    assert.ok(phase1.wallSparksSpawned >= 12, `Too few wall sparks spawned: ${phase1.wallSparksSpawned}`);
    assert.ok(phase1.wallSparkHits >= 2, `Wall sparks must damage nearby enemies: ${phase1.wallSparkHits}`);
    assert.ok(phase1.totalFoeLoss >= 30, `Enemies near wall took insufficient spark damage: ${phase1.totalFoeLoss}`);
    assert.ok(phase1.slideEventCount >= 1 && phase1.sparkHitEventCount >= 2, "Expected wall_slide and wall_spark_hit events");
    assert.ok(phase2.pillarGrindFrames >= 12, `Pillar wall grind did not hold: ${phase2.pillarGrindFrames} frames`);
    assert.ok(phase2.wallSparksSpawned >= 6, `Pillar grind spawned too few sparks: ${phase2.wallSparksSpawned}`);

    console.log("V0218 Roaring Chainsaw wall-grind slide & damaging sparks verification PASSED!");
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();