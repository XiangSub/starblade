// V0093 性能基线：固定场景放置 150 个敌人与 300 颗子弹（1920x1080），测量平均帧率、1% 低帧（最差 1% 帧）、模拟与渲染耗时，并写入仓库对照。
// 用法：
//   NODE_PATH=/tmp/starblade-qa/node_modules node scripts/bench-baseline.mjs          # 实测并与基线对照
//   NODE_PATH=/tmp/starblade-qa/node_modules node scripts/bench-baseline.mjs --write  # 更新 docs/perf-baseline.json 与 docs/perf-baseline.md
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = path.resolve(new URL("../", import.meta.url).pathname);
const BASELINE_JSON = path.join(ROOT, "docs", "perf-baseline.json");
const BASELINE_MD = path.join(ROOT, "docs", "perf-baseline.md");

const TARGET_ENEMIES = 150;
const TARGET_BULLETS = 300;
const WARMUP_FRAMES = 24;
const SAMPLE_FRAMES = 180;

async function main() {
  const writeMode = process.argv.includes("--write");
  const port = process.env.PORT || String(15600 + Math.floor(Math.random() * 400));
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
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
    page.on("pageerror", err => errors.push(err.message));

    await page.goto("http://127.0.0.1:" + port);
    await page.waitForFunction(() => window.__STARBLADE__?.sprites?.isAllReady(), null, { timeout: 20000 });

    const metrics = await page.evaluate(async ({ TARGET_ENEMIES, TARGET_BULLETS, WARMUP_FRAMES, SAMPLE_FRAMES }) => {
      const g = window.__STARBLADE__;
      const { droneStore } = await import("/src/companion.js");
      const { createEnemy } = await import("/src/enemies.js");
      droneStore.equip("none");
      g.audio.muted = true;
      g.startRun(true, false, "campaign", 2026093);
      g.bannerTimer = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");

      const p = g.player;
      p.x = 720; p.y = 430; p.invuln = 1e9;
      g.pillars = [];
      g.barrels = [];
      g.enemies = [];
      g.bullets = [];

      // Deterministic fixed scene: 150 enemies across 8 archetypes in concentric rings
      const types = ["rusher", "shooter", "spread", "assassin", "warden", "bomber", "sniper", "summoner"];
      const populateScene = () => {
        while (g.enemies.length < TARGET_ENEMIES) {
          const i = g.enemies.length;
          const ring = 140 + (i % 5) * 62;
          const ang = (i / TARGET_ENEMIES) * Math.PI * 2 * 5;
          const x = Math.max(70, Math.min(1370, 720 + Math.cos(ang) * ring * 1.45));
          const y = Math.max(70, Math.min(790, 430 + Math.sin(ang) * ring * 0.92));
          const e = createEnemy(types[i % types.length], x, y, 2.0);
          e.hp = e.maxHp = 99999;
          g.enemies.push(e);
        }
        if (g.enemies.length > TARGET_ENEMIES) g.enemies.length = TARGET_ENEMIES;

        // Maintain exact 300 active bullets orbiting inside the arena
        while (g.bullets.length < TARGET_BULLETS) {
          const j = g.bullets.length;
          const ang = (j / TARGET_BULLETS) * Math.PI * 2;
          const rad = 110 + (j % 6) * 52;
          const bx = 720 + Math.cos(ang) * rad * 1.3;
          const by = 430 + Math.sin(ang) * rad * 0.85;
          const spd = 160 + (j % 4) * 35;
          g.bullets.push({
            x: bx, y: by,
            vx: -Math.sin(ang) * spd,
            vy: Math.cos(ang) * spd,
            r: 7,
            damage: 10,
            color: j % 3 === 0 ? "#ff3b6b" : j % 3 === 1 ? "#f5c451" : "#38f2ff",
            friendly: false,
            life: 99,
            maxLife: 99,
            homing: false,
          });
        }
        if (g.bullets.length > TARGET_BULLETS) g.bullets.length = TARGET_BULLETS;
        for (const b of g.bullets) {
          b.life = 99;
          if (b.x < 40 || b.x > 1400) b.vx = -b.vx;
          if (b.y < 40 || b.y > 820) b.vy = -b.vy;
        }
      };

      populateScene();
      const origLoop = g._loop;
      g._loop = () => {}; // Drive frame-by-frame deterministically for accurate sim + render timing!

      const nextRaf = () => new Promise(r => requestAnimationFrame(r));
      const frameTimes = [], simTimes = [], renderTimes = [];

      // Warmup
      for (let i = 0; i < WARMUP_FRAMES; i++) {
        await nextRaf();
        populateScene();
        g._stepPlaying(1 / 60);
        g._render();
      }

      // Measure 180 consecutive frames
      let prevNow = await nextRaf();
      for (let i = 0; i < SAMPLE_FRAMES; i++) {
        populateScene();
        const tSim0 = performance.now();
        g._stepPlaying(1 / 60);
        const tSim1 = performance.now();
        g._render();
        const tRen1 = performance.now();
        const now = await nextRaf();

        simTimes.push(tSim1 - tSim0);
        renderTimes.push(tRen1 - tSim1);
        frameTimes.push(now - prevNow);
        prevNow = now;
      }

      g._loop = origLoop;

      const avg = arr => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
      const sorted = [...frameTimes].sort((a, b) => b - a); // descending (worst first)
      const worstCount = Math.max(1, Math.ceil(sorted.length * 0.01));
      const worst1PctMs = avg(sorted.slice(0, worstCount));
      const p95Ms = sorted[Math.floor(sorted.length * 0.05)] || worst1PctMs;
      const avgFrameMs = avg(frameTimes);
      const avgSimMs = avg(simTimes);
      const avgRenderMs = avg(renderTimes);

      return {
        viewport: "1920x1080",
        enemies: g.enemies.length,
        bullets: g.bullets.length,
        sampleFrames: SAMPLE_FRAMES,
        avgFrameMs: Number(avgFrameMs.toFixed(2)),
        avgFps: Number((1000 / Math.max(0.01, avgFrameMs)).toFixed(1)),
        low1PctFrameMs: Number(worst1PctMs.toFixed(2)),
        low1PctFps: Number((1000 / Math.max(0.01, worst1PctMs)).toFixed(1)),
        p95FrameMs: Number(p95Ms.toFixed(2)),
        avgSimMs: Number(avgSimMs.toFixed(2)),
        avgRenderMs: Number(avgRenderMs.toFixed(2)),
        workMsTotal: Number((avgSimMs + avgRenderMs).toFixed(2)),
        theoreticalMaxFps: Number((1000 / Math.max(0.1, avgSimMs + avgRenderMs)).toFixed(1)),
      };
    }, { TARGET_ENEMIES, TARGET_BULLETS, WARMUP_FRAMES, SAMPLE_FRAMES });

    assert.deepEqual(errors, [], `Console/Page errors: ${errors.join(" | ")}`);
    assert.equal(metrics.enemies, TARGET_ENEMIES, `Expected ${TARGET_ENEMIES} enemies`);
    assert.equal(metrics.bullets, TARGET_BULLETS, `Expected ${TARGET_BULLETS} bullets`);
    assert.ok(metrics.avgFps > 0 && metrics.low1PctFps > 0 && Number.isFinite(metrics.avgSimMs), "Non-finite metrics");

    const record = {
      version: "V0093",
      recordedAt: new Date().toISOString().slice(0, 10),
      platform: `${process.platform}-${process.arch}`,
      node: process.version,
      scene: "Fixed 150 enemies (8 archetypes) + 300 active bullets @ 1920x1080",
      ...metrics,
    };

    if (writeMode || !fs.existsSync(BASELINE_JSON)) {
      fs.mkdirSync(path.dirname(BASELINE_JSON), { recursive: true });
      fs.writeFileSync(BASELINE_JSON, JSON.stringify(record, null, 2) + "\n");
      const md = [
        "# STARBLADE 性能基线对照（V0093）",
        "",
        "> 固定压力场景：**150 个敌人（8 类均匀环形分布）+ 300 颗实时运动子弹 @ 1920×1080**，预热 24 帧后采样 180 帧。复测命令：`NODE_PATH=/tmp/starblade-qa/node_modules node scripts/bench-baseline.mjs`。",
        "",
        "| 版本 | 日期 | 平台 | 场景 | 平均帧率 (FPS) | 最差 1% 帧 (1% Low FPS) | 平均帧耗时 (ms) | 最差 1% 帧耗时 (ms) | 逻辑耗时 (ms) | 渲染耗时 (ms) | 理论上限 FPS |",
        "|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|",
        `| ${record.version} | ${record.recordedAt} | ${record.platform} | 150 敌 + 300 弹 | **${record.avgFps}** | **${record.low1PctFps}** | ${record.avgFrameMs} | ${record.low1PctFrameMs} | ${record.avgSimMs} | ${record.avgRenderMs} | ${record.theoreticalMaxFps} |`,
        "",
        "- 原始结构化数据：[`docs/perf-baseline.json`](./perf-baseline.json)",
        "- 后续 `V0094 对象池`、`V0095 空间网格` 等优化完成后均在同一脚本上重跑对照，验证逻辑耗时、GC 停顿与最差 1% 帧率提升。",
        "",
      ].join("\n");
      fs.writeFileSync(BASELINE_MD, md);
      console.log("Wrote baseline to docs/perf-baseline.json and docs/perf-baseline.md");
    }

    console.log(JSON.stringify(record, null, 2));
    console.log(`Baseline benchmark OK: avg ${record.avgFps} FPS, 1% Low ${record.low1PctFps} FPS (sim ${record.avgSimMs}ms + render ${record.avgRenderMs}ms)`);
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();
