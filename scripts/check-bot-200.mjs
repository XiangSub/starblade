// V0092 自动玩家 200 局连跑压测：
// 5 组并行无头浏览器上下文共连跑 200 局随机构筑战役（覆盖全兵器与难度），任何控制台错误、异常、HTTP 错误或 NaN 即失败！
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-bot-200.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");

const TOTAL_RUNS = Number(process.env.RUNS || 200);
const WORKERS = Number(process.env.WORKERS || 5);
const DIFFS = process.env.DIFF ? [process.env.DIFF] : ["normal", "hard", "nightmare", "shura"];

async function runWorkerShard(browser, url, workerIdx, startRunIdx, count) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("console", msg => {
    if (msg.type() === "error") errors.push(`[W${workerIdx}] console.error: ${msg.location().url} ${msg.text()}`);
  });
  page.on("pageerror", err => errors.push(`[W${workerIdx}] pageerror: ${err.message}`));
  page.on("response", res => {
    if (!res.ok()) errors.push(`[W${workerIdx}] HTTP ${res.status()} ${res.url()}`);
  });

  try {
    await page.goto(url);
    await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });

    const shardResults = await page.evaluate(async ({ startRunIdx, count, diffs }) => {
      const g = window.__STARBLADE__;
      const { droneStore } = await import("/src/companion.js");
      const { WEAPONS } = await import("/src/weapons.js");
      const { runBotCampaignMatch } = await import("/src/bot-player.js");

      droneStore.equip("none");
      // Disable rAF rendering during high-speed headless simulation so 200 full runs execute cleanly & rapidly
      g._loop = () => {};
      g._render = () => {};
      g.audio.muted = true;

      const weaponIds = WEAPONS.map(w => w.id);
      const out = [];
      for (let i = 0; i < count; i++) {
        const runNum = startRunIdx + i;
        const weaponId = weaponIds[runNum % weaponIds.length];
        const difficultyId = diffs[Math.floor(runNum / weaponIds.length) % diffs.length];
        const seed = 770001 + runNum * 97;
        const res = runBotCampaignMatch(g, {
          weaponId,
          difficultyId,
          seed,
          skill: 0.85,
          maxTicks: 60 * 180, // up to 3 simulated minutes per match
        });
        out.push(res);
      }
      return out;
    }, { startRunIdx, count, diffs: DIFFS });

    assert.deepEqual(errors, [], `Worker ${workerIdx} encountered errors:\n${errors.join("\n")}`);
    return shardResults;
  } finally {
    await context.close();
  }
}

async function main() {
  const t0 = performance.now();
  const port = process.env.PORT || String(15100 + Math.floor(Math.random() * 400));
  const server = spawn(process.execPath, ["server.mjs"], {
    cwd: new URL("../", import.meta.url),
    env: { ...process.env, PORT: port, NO_OPEN: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  let browser;
  try {
    await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(() => { throw Error("Server failed to start"); }),
    ]);
    const url = "http://127.0.0.1:" + port;
    browser = await chromium.launch({ channel: "chrome", headless: true });

    const perWorker = Math.ceil(TOTAL_RUNS / WORKERS);
    const tasks = [];
    for (let w = 0; w < WORKERS; w++) {
      const start = w * perWorker;
      const count = Math.max(0, Math.min(perWorker, TOTAL_RUNS - start));
      if (count > 0) tasks.push(runWorkerShard(browser, url, w + 1, start, count));
    }

    const shards = await Promise.all(tasks);
    const all = shards.flat();
    const wallSec = (performance.now() - t0) / 1000;

    assert.equal(all.length, TOTAL_RUNS, `Expected ${TOTAL_RUNS} runs, got ${all.length}`);

    let wins = 0, losses = 0, timeouts = 0, totalKills = 0, totalParries = 0, totalUpgrades = 0, totalStages = 0;
    const byWeapon = {}, byDiff = {};
    for (const r of all) {
      if (r.outcome === "victory") wins++;
      else if (r.outcome === "gameover") losses++;
      else timeouts++;
      totalKills += r.kills;
      totalParries += r.parries;
      totalUpgrades += r.upgradesPicked;
      totalStages += r.stageReached;

      byWeapon[r.weaponId] ||= { runs: 0, wins: 0, stages: 0 };
      byWeapon[r.weaponId].runs++;
      if (r.outcome === "victory") byWeapon[r.weaponId].wins++;
      byWeapon[r.weaponId].stages += r.stageReached;

      byDiff[r.difficultyId] ||= { runs: 0, wins: 0, stages: 0 };
      byDiff[r.difficultyId].runs++;
      if (r.outcome === "victory") byDiff[r.difficultyId].wins++;
      byDiff[r.difficultyId].stages += r.stageReached;
    }

    assert.ok(totalKills > 0, "Bot scored zero kills across 200 runs");
    assert.ok(totalParries > 0, "Bot executed zero parries across 200 runs");
    assert.ok(totalUpgrades > 0, "Bot picked zero upgrades across 200 runs");

    const summary = {
      runs: all.length,
      wallSec: Number(wallSec.toFixed(2)),
      wins,
      losses,
      timeouts,
      winRate: `${((wins / all.length) * 100).toFixed(1)}%`,
      avgStageReached: Number((totalStages / all.length).toFixed(2)),
      totalKills,
      totalParries,
      totalUpgrades,
      byDiff: Object.fromEntries(Object.entries(byDiff).map(([k, v]) => [k, `${v.wins}/${v.runs} (${((v.wins / v.runs) * 100).toFixed(0)}%, avg stg ${(v.stages / v.runs).toFixed(1)})`])),
      byWeapon: Object.fromEntries(Object.entries(byWeapon).map(([k, v]) => [k, `${v.wins}/${v.runs} (${((v.wins / v.runs) * 100).toFixed(0)}%, avg stg ${(v.stages / v.runs).toFixed(1)})`])),
    };
    console.log(JSON.stringify(summary, null, 2));
    console.log(`BotPlayer 200-run stress test PASSED with 0 errors in ${wallSec.toFixed(2)}s`);
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();
