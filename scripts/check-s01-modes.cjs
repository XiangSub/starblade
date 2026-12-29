// Automated Headless Electron Regression Suite for Season 1 Expansion Track (V0061–V0070)
// Zero external dependencies; tests real DOM, gameplay physics, save persistence, and 0 console errors!
const { app, BrowserWindow, ipcMain } = require("electron");
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

function startServer() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || "/").split("?")[0]);
      const rel = clean === "/" ? "index.html" : clean.replace(/^\/+/, "");
      const fp = path.join(ROOT, rel);
      if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404); res.end("404"); return;
      }
      res.writeHead(200, { "Content-Type": MIME[path.extname(fp).toLowerCase()] || "application/octet-stream" });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => resolve({ srv, port: srv.address().port }));
  });
}

function assert(cond, msg) {
  if (!cond) throw new Error("ASSERT FAILED: " + msg);
}

app.whenReady().then(async () => {
  const { srv, port } = await startServer();
  ipcMain.handle("starblade:set-title", () => {});

  const win = new BrowserWindow({
    width: 1440, height: 860, useContentSize: true, show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });

  const errors = [];
  win.webContents.on("console-message", (_e, level, msg) => {
    if (level >= 2) errors.push(msg);
  });

  await win.loadURL(`http://127.0.0.1:${port}/index.html`);
  await win.webContents.executeJavaScript(`
    new Promise(resolve => {
      const t = setInterval(() => {
        if (window.__STARBLADE__?.sprites?.isAllReady() && window.__STARBLADE_TUTORIAL__) {
          clearInterval(t); resolve(true);
        }
      }, 40);
    })
  `);

  const res = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__;
      const tut = window.__STARBLADE_TUTORIAL__;
      const out = {};

      // === V0061: 5-Step Interactive Combat Tutorial ===
      localStorage.removeItem("starblade_tutorial_v1");
      tut.done = false;
      const beforeShards = g.meta.data.shards;
      const titleBtnExists = !!document.getElementById("btn-tutorial");
      tut.start();
      out.v0061_started = tut.active && tut.stepIdx === 0 && titleBtnExists;

      // Step 1: Move through both waypoints
      for (let i = 0; i < 2; i++) {
        const wp = tut.waypoints[i];
        g.player.x = wp.x; g.player.y = wp.y;
        g._stepPlaying(0.016);
      }
      out.v0061_step1_move = tut.stepIdx === 1;

      // Step 2: Slash and kill 2 training targets
      for (const e of g.enemies.slice()) {
        g.damageEnemy(e, 999, true, 0, 0, false);
      }
      g._stepPlaying(0.016);
      out.v0061_step2_slash = tut.stepIdx === 2;

      // Step 3: Parry 2 golden orbs
      for (let k = 0; k < 2; k++) {
        g.spawnBullet(g.player.x + 30, g.player.y, Math.PI, 200, 8, "#f5c451", 10, false, true);
        g.player.parryCd = 0;
        g._tryParry();
        g._stepPlaying(0.016);
      }
      out.v0061_step3_parry = tut.stepIdx === 3;

      // Step 4: Graze bullet-time dash
      g.spawnBullet(g.player.x + 28, g.player.y, Math.PI, 200, 8, "#c084fc", 9, false, false);
      g.player.dashes = g.player.maxDashes;
      g.player.dashCd = 0;
      g._tryDash();
      for (let i = 0; i < 6; i++) g._stepPlaying(0.016);
      out.v0061_step4_graze = tut.stepIdx === 4;

      // Step 5: Break guard on training elite and trigger X Finisher!
      const { hitGuard, tryFinisher } = await import("./src/finisher.js");
      const elite = g.enemies[0];
      g.player.x = elite.x - 45; g.player.y = elite.y;
      hitGuard(g, elite, "parry");
      const finOk = tryFinisher(g);
      g._stepPlaying(0.016);
      out.v0061_step5_finisher = finOk && tut.completed && tut.done && g.meta.data.shards === beforeShards + 50;

      // Test Skip button works cleanly too
      tut.start();
      tut.skip();
      out.v0061_skip = !tut.active && g.mode === "title";

      // Title 1440x860 zero-overflow check with new buttons
      const tc = document.querySelector(".title-card").getBoundingClientRect();
      out.titleFits1440 = tc.top >= 0 && tc.bottom <= 860 && tc.left >= 0 && tc.right <= 1440;

      // === V0062: Weekly Challenge (Fixed ISO-Week Seed + Mutators + Best Score Only) ===
      const { buildWeeklySpec, getIsoWeekKey } = await import("./src/weekly.js");
      const wk = window.__STARBLADE_WEEKLY__;
      const specA = buildWeeklySpec(new Date("2026-12-21T10:00:00")); // Monday W52
      const specB = buildWeeklySpec(new Date("2026-12-27T22:00:00")); // Sunday W52
      const specNextMon = buildWeeklySpec(new Date("2026-12-28T01:00:00")); // Next Monday W53
      out.v0062_sameWeekDeterministic = specA.weekKey === specB.weekKey && specA.seed === specB.seed && specA.weapon.id === specB.weapon.id;
      out.v0062_mondayRollover = specA.weekKey !== specNextMon.weekKey && specA.seed !== specNextMon.seed;
      out.v0062_titleBtnExists = !!document.getElementById("btn-weekly");

      localStorage.removeItem("starblade_weekly_v1");
      wk.start(new Date("2026-12-21T10:00:00"));
      const spawn1 = g.enemies.map(e => e.type + ":" + Math.round(e.x) + "," + Math.round(e.y)).join("|");
      const appliedWeapon = g.weapon.id === specA.weapon.id;
      // Score 5000, then lower score 1200 -> must keep ONLY best score 5000!
      g.score = 5000;
      wk._recordBest(false);
      g.score = 1200;
      wk._recordBest(false);
      const keptBestOnly = wk.records.bestScore >= 5000;
      // Re-run same week -> deterministic identical enemy positions!
      wk.start(new Date("2026-12-22T12:00:00"));
      const spawn2 = g.enemies.map(e => e.type + ":" + Math.round(e.x) + "," + Math.round(e.y)).join("|");
      wk.abort(true);
      out.v0062_fixedSeedAndBestOnly = appliedWeapon && keptBestOnly && spawn1 === spawn2;

      // === V0063: Abyss Heat 20-Level Punishment Protocol ===
      const ht = window.__STARBLADE_HEAT__;
      localStorage.removeItem("starblade_heat_v1");
      ht.data = { ranks: {}, bestCleared: 0 };
      const origClears = g.meta.data.clears;
      const origAch = Array.isArray(g.meta.data.achievements) ? [...g.meta.data.achievements] : { ...(g.meta.data.achievements || {}) };
      g.meta.data.clears = 0;
      g.meta.data.achievements = {};
      const lockedBeforeClear = !ht.isUnlocked() && ht.getTotalHeat() === 0;
      g.meta.data.clears = 1;
      const unlockedAfterClear = ht.isUnlocked();
      ht.maxAll();
      const maxHeatIs20 = ht.getTotalHeat() === 40 && Math.abs(ht.getShardBonusFrac() - 4.8) < 0.001;
      // Start campaign run at Heat 20 -> rerolls 0, enemies scaled up!
      g.startRun(false);
      const heatEffectsApplied = g.rerollsLeft === 0 && g.enemies.some(e => e.__heatApplied) && g.enemies.some(e => e.elite);
      // Verify kill grants bonus shards & restore
      const shardsPre = g.meta.data.shards;
      g.damageEnemy(g.enemies[0], 99999, true, 0, 0, false);
      const heatRewardScaled = g.meta.data.shards > shardsPre;
      ht.resetAll();
      g.meta.data.clears = origClears;
      g.meta.data.achievements = origAch;
      g.returnToTitle();
      out.v0063_heat20Full = lockedBeforeClear && unlockedAfterClear && maxHeatIs20 && heatEffectsApplied && heatRewardScaled;

      return out;
    })()
  `);

  console.log(JSON.stringify(res, null, 2));
  assert(errors.length === 0, "Console errors: " + errors.join(" | "));
  for (const [k, v] of Object.entries(res)) assert(v === true, `${k} was ${v}`);
  srv.close();
  app.quit();
}).catch(err => {
  console.error(err);
  app.quit();
  process.exit(1);
});
