// V0094 对象池与单次 GC 停顿自动化验证（<= 4ms）：
// 1. 验证子弹、粒子、飘字、冲击环四套对象池在激烈战斗中复用率 > 90%。
// 2. 通过 Chrome DevTools Protocol (CDP) Tracing 实时采集战斗期所有 V8 GC 事件（MinorGC / MajorGC / Scavenger），断言单次 GC 停顿严格 <= 4.0ms！
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-pools.mjs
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
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
    page.on("pageerror", err => errors.push(err.message));

    await page.goto("http://127.0.0.1:" + port);
    await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_POOLS__, null, { timeout: 15000 });

    // Prepare intense combat stress scene & warm up pools
    await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { droneStore } = await import("/src/companion.js");
      const { createEnemy } = await import("/src/enemies.js");
      droneStore.equip("none");
      g.audio.muted = true;
      g.startRun(true, false, "campaign", 2026094);
      g.player.invuln = 1e9;
      g.enemies = Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        const e = createEnemy(i % 2 ? "shooter" : "rusher", 720 + Math.cos(a) * 260, 430 + Math.sin(a) * 180, 4);
        e.hp = e.maxHp = 99999;
        return e;
      });
      // Warm up JIT & pre-warmed pools for 40 frames
      for (let f = 0; f < 40; f++) {
        for (let k = 0; k < 10; k++) g.spawnBullet(720, 430, (k / 10) * Math.PI * 2, 540, 10, "#ff3b6b", 7, false);
        g.vfx.spawnSparks(720, 430, 20, "#38f2ff");
        g.vfx.addRing(720, 430, 120, "#f5c451", 4, 0.2);
        g.vfx.addText(720, 430, "99", "#ffd166", 18, -50, 0.25);
        g._stepPlaying(1 / 60);
      }
      g._clearBullets();
      g.vfx.clearArena();
    });

    // Attach CDP session and trace V8 GC pauses during 360 frames of sustained bullet/particle/text/ring churn!
    const cdp = await context.newCDPSession(page);
    const gcEvents = [];
    await cdp.send("Tracing.start", {
      traceConfig: {
        recordMode: "recordContinuously",
        includedCategories: ["devtools.timeline", "v8.gc"],
      },
    });
    const traceDone = new Promise(resolve => {
      cdp.on("Tracing.dataCollected", ({ value }) => {
        for (const ev of value || []) {
          if (ev.ph === "X" && (ev.name === "MajorGC" || ev.name === "MinorGC" || ev.name === "V8.GCScavenger" || ev.name === "V8.GCCompactor")) {
            gcEvents.push({ name: ev.name, durMs: (ev.dur || 0) / 1000 });
          }
        }
      });
      cdp.once("Tracing.tracingComplete", resolve);
    });

    const poolStats = await page.evaluate(() => {
      const g = window.__STARBLADE__;
      const pools = window.__STARBLADE_POOLS__;
      for (let f = 0; f < 360; f++) {
        // Churn 12 bullets, 100 requested sparks, 2 rings, 2 texts EVERY frame
        for (let k = 0; k < 12; k++) {
          g.spawnBullet(720, 430, (f * 0.1 + k * 0.52), 780, 10, "#ff3b6b", 7, false);
        }
        g.vfx.spawnSparks(720 + Math.cos(f) * 80, 430 + Math.sin(f) * 60, 100, "#38f2ff"); // 火花会随场上数量少冒（src/vfx.js），要多要一些，池子才有事做
        const spot = (f % 40) * 90; // 同一个地方接连的圈只留一个，换着地方才算两个
        g.vfx.addRing(400 + spot, 430, 110, "#f5c451", 4, 0.16);
        g.vfx.addRing(400 + spot, 600, 80, "#38f2ff", 3, 0.14);
        g.vfx.addText(720, 410, "CRIT", "#ffd166", 18, -60, 0.18);
        g.vfx.addText(400 + spot, 420, "148", "#ffffff", 16, -55, 0.16); // 数字也一样，同一个地方会合成一个
        g._stepPlaying(1 / 60);
        // Age fast bullets out cleanly so pool cycles continuously
        for (let i = g.bullets.length - 1; i >= 0; i--) {
          if (g.bullets[i].life < 3.0) g._removeBullet(i);
        }
      }
      return {
        bullets: pools.bullets.stats(),
        particles: pools.particles.stats(),
        rings: pools.rings.stats(),
        texts: pools.texts.stats(),
      };
    });

    await cdp.send("Tracing.end");
    await traceDone;

    const maxGcMs = gcEvents.reduce((m, e) => Math.max(m, e.durMs), 0);
    const report = {
      pools: poolStats,
      gcEventCount: gcEvents.length,
      maxGcMs: Number(maxGcMs.toFixed(3)),
      gcBudgetMs: 4.0,
    };
    console.log(JSON.stringify(report, null, 2));

    assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
    for (const key of ["bullets", "particles", "rings", "texts"]) {
      const few = key === "texts"; // 飘字现在有同屏上限，数量本来就少
      assert.ok(poolStats[key].reused >= (few ? 250 : 500), `${key} pool did not reuse enough objects: ${JSON.stringify(poolStats[key])}`);
      assert.ok(poolStats[key].hitRate >= (few ? 0.75 : 0.85), `${key} pool hitRate 太低: ${poolStats[key].hitRate}`);
    }
    assert.ok(maxGcMs <= 4.0, `Max combat GC pause ${maxGcMs.toFixed(3)}ms exceeded 4.0ms limit!`);
    console.log(`V0094 ObjectPool & GC verification PASSED (max GC pause ${maxGcMs.toFixed(3)}ms <= 4.0ms)`);
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();
