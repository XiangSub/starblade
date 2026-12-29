// V0095 空间网格正确性与翻倍扩展性自动化验证：
// 1. 校验 SpatialGrid.queryNearest / queryRadius 与暴力线性扫描 100% 一致（0 漏检、0 误判）。
// 2. 在密集碰撞与寻敌战斗负载下（150 敌 vs 300 敌，含追踪友军弹/穿透弹/软分离/最近寻敌），测量逻辑耗时 _stepPlaying 随敌人翻倍的倍率，断言严格 < 2.0（不跟着翻倍）。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-spatial-grid.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);

async function main() {
  const port = process.env.PORT || String(15900 + Math.floor(Math.random() * 400));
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
    page.setDefaultTimeout(25000);
    const errors = [];
    page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
    page.on("pageerror", err => errors.push(err.message));

    await page.goto("http://127.0.0.1:" + port);
    await page.waitForFunction(() => window.__STARBLADE__?.enemyGrid, null, { timeout: 15000 });

    const result = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { createEnemy } = await import("/src/enemies.js");
      const { droneStore } = await import("/src/companion.js");
      droneStore.equip("none");
      g.audio.muted = true;

      // 1. Exactness check: SpatialGrid vs brute-force linear scan across 120 random queries on 240 enemies
      g.startRun(true, false, "campaign", 2026095);
      g.player.invuln = 1e9;
      g.pillars = [];
      g.barrels = [];
      const testEnemies = [];
      const types = ["rusher", "shooter", "spread", "bomber", "assassin", "sniper", "warden", "summoner"];
      for (let i = 0; i < 240; i++) {
        const x = 60 + ((i * 97) % 1320);
        const y = 60 + ((i * 151) % 740);
        const e = createEnemy(types[i % types.length], x, y, 2);
        e.hp = e.maxHp = 999999;
        testEnemies.push(e);
      }
      g.enemies = testEnemies;
      g.enemyGrid.rebuild(g.enemies);

      let nearestMismatches = 0;
      let radiusMisses = 0;
      const buf = [];
      for (let q = 0; q < 120; q++) {
        const qx = (q * 113) % 1440;
        const qy = (q * 179) % 860;
        // Brute force nearest
        let bfBest = null, bfD = Infinity;
        for (const e of testEnemies) {
          const d = Math.hypot(e.x - qx, e.y - qy);
          if (d < bfD) { bfD = d; bfBest = e; }
        }
        const sgBest = g.enemyGrid.queryNearest(qx, qy);
        if (!sgBest || Math.abs(Math.hypot(sgBest.x - qx, sgBest.y - qy) - bfD) > 1e-6) {
          nearestMismatches++;
        }
        // Brute force radius 90
        const r = 90;
        g.enemyGrid.queryRadius(qx, qy, r, buf);
        const got = new Set(buf);
        for (const e of testEnemies) {
          if (Math.hypot(e.x - qx, e.y - qy) <= r + e.r && !got.has(e)) {
            radiusMisses++;
          }
        }
      }

      // 2. Scaling benchmark: N = 150 vs N = 300 enemies (doubled!) with active friendly homing/piercing bullets + enemy bullets + separation + nearest search
      function measureLogic(enemyCount) {
        g.startRun(true, false, "campaign", 2026095 + enemyCount);
        g.player.invuln = 1e9;
        g.player.mods.orbitBlades = 3;
        g.pillars = [];
        g.barrels = [];
        g.enemies = [];
        const cols = Math.ceil(Math.sqrt(enemyCount * (1440 / 860)));
        const rows = Math.ceil(enemyCount / cols);
        for (let i = 0; i < enemyCount; i++) {
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = 60 + (col + 0.5) * (1320 / cols);
          const y = 60 + (row + 0.5) * (740 / rows);
          const e = createEnemy(types[i % types.length], x, y, 2);
          e.hp = e.maxHp = 999999;
          e.stateTimer = 999; // Keep enemy count & bullet load identical while running full AI, movement, separation, and collision
          g.enemies.push(e);
        }

        const refillBullets = () => {
          g._clearBullets();
          // 120 homing friendly bullets (120 nearest-enemy queries + 120 collision checks/frame) + 120 enemy bullets
          for (let i = 0; i < 120; i++) {
            const b = g.bulletPool.acquire();
            b.x = 60 + ((i * 73) % 1320);
            b.y = 60 + ((i * 131) % 740);
            const a = (i / 120) * Math.PI * 2;
            b.vx = Math.cos(a) * 320;
            b.vy = Math.sin(a) * 320;
            b.r = 9; b.dmg = 1; b.color = "#f5c451";
            b.friendly = true; b.gold = false; b.homing = true; b.pierce = true;
            b._hitSet.clear(); b.hitSet = b._hitSet;
            b.life = 10; b.angle = a;
            g.bullets.push(b);
          }
          for (let i = 0; i < 120; i++) {
            g.spawnBullet(60 + ((i * 89) % 1320), 60 + ((i * 107) % 740), (i / 120) * Math.PI * 2, 200, 10, "#ff3b6b", 7, false);
          }
        };

        // Warmup JIT
        refillBullets();
        for (let f = 0; f < 30; f++) {
          if (g.bullets.length < 220) refillBullets();
          g._stepPlaying(1 / 60);
        }

        // Reset grid stats and measure 120 frames (median of 3 runs for low noise)
        const runs = [];
        let lastGridStats = null;
        for (let r = 0; r < 3; r++) {
          refillBullets();
          g.enemyGrid.queries = 0;
          g.enemyGrid.candidatesChecked = 0;
          g.enemyGrid.rebuilds = 0;
          const t0 = performance.now();
          for (let f = 0; f < 100; f++) {
            if (g.bullets.length < 220) refillBullets();
            g._stepPlaying(1 / 60);
          }
          runs.push((performance.now() - t0) / 100);
          lastGridStats = g.enemyGrid.stats();
        }
        runs.sort((a, b) => a - b);
        return {
          enemyCount,
          avgSimMs: Number(runs[1].toFixed(3)),
          gridStats: lastGridStats,
        };
      }

      const n150 = measureLogic(150);
      const n300 = measureLogic(300);
      const ratio = Number((n300.avgSimMs / Math.max(0.001, n150.avgSimMs)).toFixed(3));
      return { nearestMismatches, radiusMisses, n150, n300, ratio };
    });

    console.log(JSON.stringify(result, null, 2));
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
    assert.equal(result.nearestMismatches, 0, `queryNearest mismatches: ${result.nearestMismatches}`);
    assert.equal(result.radiusMisses, 0, `queryRadius misses: ${result.radiusMisses}`);
    assert.ok(result.n300.gridStats.avgCandidatesPerQuery < 45, `Spatial grid checked too many candidates per query: ${result.n300.gridStats.avgCandidatesPerQuery} vs 300 enemies`);
    assert.ok(result.ratio < 1.9, `Doubling enemies (150 -> 300) scaled logic time by ${result.ratio}x (expected < 1.9x, not doubling!)`);
    console.log(`V0095 SpatialGrid verification PASSED (150->300 ratio ${result.ratio}x < 1.9x, avg ${result.n300.gridStats.avgCandidatesPerQuery} candidates/query vs 300 enemies)`);
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();
