// Automated Headless Electron Regression Suite for Season 1 Weapons Mastery Track (V0011–V0020)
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
    width: 1280, height: 720, useContentSize: true, show: false,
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
        if (window.__STARBLADE__?.sprites?.isAllReady() && window.__STARBLADE_MASTERY__) {
          clearInterval(t); resolve(true);
        }
      }, 40);
    })
  `);

  const res = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__;
      const out = {};

      // === V0011: Katana Iaijutsu (0.6s sheath -> +60% range, Just-Frame guaranteed crit) ===
      g.selectWeapon("katana");
      g.startRun(true);
      g.enemies = [];
      // 0.3s idle -> not ready yet
      for (let i = 0; i < 18; i++) g._stepPlaying(0.016);
      const notReadyEarly = !g.player.iaijutsu?.ready;
      // +0.35s idle -> ready & in Just-Frame flash window!
      for (let i = 0; i < 24; i++) g._stepPlaying(0.016);
      const readyAt06 = !!g.player.iaijutsu?.ready && g.player.iaijutsu.flashTimer > 0;
      // Place an enemy at extended range (124px：平砍最远 92 + 8 + 16 = 116，居合 92*1.2 + 24 = 134) to verify +20% reach + forced crit!
      const { createEnemy } = await import("./src/enemies.js");
      const target = createEnemy("rusher", g.player.x + 124, g.player.y, 1);
      target.hp = target.maxHp = 500;
      g.enemies = [target];
      g.player.aimAngle = 0;
      g.player.slashCd = 0;
      let sawCritHit = false;
      const offHit = g.events.on("hit", ({ isCrit }) => { if (isCrit) sawCritHit = true; });
      g._trySlash();
      offHit();
      const justDraw = g.player.iaijutsu.lastDraw;
      out.v0011_sheathTiming = notReadyEarly && readyAt06;
      out.v0011_justFrameDraw = !!(justDraw && justDraw.isJust && Math.abs(justDraw.rangeMult - 1.2) < 0.01 && justDraw.forceCrit && sawCritHit && target.hp < 500);

      // Wait past flash window (>0.6s + >0.4s) -> standard draw slash (range +20%, forceCrit false)
      g.player.slashSwingTimer = 0;
      g.player.slashCd = 0;
      for (let i = 0; i < 70; i++) g._stepPlaying(0.016);
      const readyLate = !!g.player.iaijutsu?.ready && g.player.iaijutsu.flashTimer === 0;
      g._trySlash();
      const lateDraw = g.player.iaijutsu.lastDraw;
      out.v0011_lateDrawNoForceCrit = readyLate && !!(lateDraw && !lateDraw.isJust && Math.abs(lateDraw.rangeMult - 1.2) < 0.01 && !lateDraw.forceCrit);

      // === V0012: Katana Lingering Blade (hold on 3rd combo -> outbound hit, 1.2s spin, return hit) ===
      g.startRun(true);
      g.selectWeapon("katana");
      const dummy = createEnemy("rusher", g.player.x + 120, g.player.y, 1);
      dummy.hp = dummy.maxHp = 2000;
      dummy.speed = 0;
      g.enemies = [dummy];
      g.player.aimAngle = 0;
      g.player.comboStep = 2; // 3rd hit (isHeavy)
      g.player.comboReset = 0.5;
      g.player.slashCd = 0;
      g.mouseDown = true;
      g._trySlash();
      g.mouseDown = false;
      const spawnedLinger = g.player.lingerBlades?.length === 1;
      // Step 0.3s -> outbound hit & enters 1.2s stationary spin!
      for (let i = 0; i < 20; i++) { dummy.vx = dummy.vy = 0; dummy.x = g.player.x + 120; dummy.y = g.player.y; g._stepPlaying(0.016); }
      const enteredSpin = g.player.lingerBlades[0]?.phase === "spin" && g.player.lingerBlades[0]?.outHits >= 1;
      // Step 1.5s -> finishes 1.2s spin, recalls back through enemy and triggers return hit!
      for (let i = 0; i < 110; i++) { dummy.vx = dummy.vy = 0; dummy.x = g.player.x + 120; dummy.y = g.player.y; g._stepPlaying(0.016); }
      const ls = g.player.lastLingerStats;
      out.v0012_lingerOutSpinReturn = spawnedLinger && enteredSpin && !!(ls && ls.outHits >= 1 && ls.returnHits >= 1);

      // === V0013: Twin Daggers Shadow Pin (4th hit throws pin -> next LMB teleports & crit backstabs!) ===
      g.startRun(true);
      g.selectWeapon("daggers");
      const farEnemy = createEnemy("rusher", g.player.x + 280, g.player.y, 1);
      farEnemy.hp = farEnemy.maxHp = 800;
      farEnemy.speed = 0;
      g.enemies = [farEnemy];
      g.player.aimAngle = 0;
      g.player.comboStep = 3; // 4th hit!
      g.player.comboReset = 0.5;
      g.player.slashCd = 0;
      g._trySlash();
      const pinThrown = !!g.player.shadowPin?.proj;
      // Step until Shadow Pin hits farEnemy (~0.26s)
      for (let i = 0; i < 24; i++) { farEnemy.vx = farEnemy.vy = 0; g._stepPlaying(0.016); }
      const enemyPinned = g.player.shadowPin?.pinned === farEnemy;
      // Next left click -> teleports right beside farEnemy and deals guaranteed crit follow-up!
      const preWarpX = g.player.x;
      const preHp = farEnemy.hp;
      g.player.slashCd = 0;
      let warpedCrit = false;
      const offW = g.events.on("hit", ({ isCrit }) => { if (isCrit) warpedCrit = true; });
      g._trySlash();
      offW();
      const warpedNear = Math.hypot(g.player.x - farEnemy.x, g.player.y - farEnemy.y) < 90 && Math.abs(g.player.x - preWarpX) > 200;
      out.v0013_shadowPinAndWarp = pinThrown && enemyPinned && warpedNear && warpedCrit && farEnemy.hp < preHp;

      // === V0014: Scythe Soul Siphon (whirlwind >=3 hits grows stacks up to 3; 8s idle decays to 0) ===
      g.startRun(true);
      g.selectWeapon("scythe");
      const spawnCluster = () => {
        g.enemies = [];
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2;
          const e = createEnemy("rusher", g.player.x + Math.cos(a) * 75, g.player.y + Math.sin(a) * 75, 1);
          e.hp = e.maxHp = 900; e.speed = 0;
          g.enemies.push(e);
        }
      };
      // Trigger 4 consecutive whirlwinds -> caps at exact 3 stacks and boosts rangeMult by +21%!
      for (let w = 0; w < 4; w++) {
        spawnCluster();
        g.player.comboStep = 2; g.player.comboReset = 0.5; g.player.slashCd = 0;
        g._trySlash();
        g._stepPlaying(0.016);
      }
      const cappedAt3 = g.player.scytheSoul?.stacks === 3;
      g.player.comboStep = 0; g.player.slashCd = 0; g.enemies = [];
      g._trySlash();
      const rangeExpanded = Math.abs((g.player.scytheSoul?.lastRangeMult || 0) - 1.21) < 0.01;
      // Wait 8.2s with no hits -> stacks shrink back to 0!
      for (let i = 0; i < 520; i++) g._stepPlaying(0.016);
      const decayedAfter8s = g.player.scytheSoul?.stacks === 0;
      out.v0014_scytheSoulGrowAndDecay = cappedAt3 && rangeExpanded && decayedAfter8s;

      // === V0015: Railgun Lance Throw (full-arena pierce -> unarmed kick -> manual pickup & 1.5s auto-return) ===
      g.startRun(true);
      g.selectWeapon("lance");
      g.player.x = 220; g.player.y = 420; g.player.aimAngle = 0;
      const line1 = createEnemy("rusher", 520, 420, 1); line1.hp = line1.maxHp = 800; line1.speed = 0;
      const line2 = createEnemy("rusher", 860, 420, 1); line2.hp = line2.maxHp = 800; line2.speed = 0;
      g.enemies = [line1, line2];
      g.player.comboStep = 2; g.player.comboReset = 0.5; g.player.slashCd = 0; g.mouseDown = true;
      g._trySlash();
      g.mouseDown = false;
      const lanceLaunched = g.player.lanceThrow?.state === "flying";
      // Empty-handed kick while flying!
      g.player.slashCd = 0;
      g._trySlash();
      const kickedUnarmed = g.player.lanceThrow?.kicksUsed >= 1;
      // Step until spear pierces both enemies across arena & embeds in wall
      for (let i = 0; i < 65; i++) { line1.vx = line2.vx = 0; g._stepPlaying(0.016); }
      const piercedBothAndStuck = g.player.lanceThrow?.state === "stuck" && g.player.lanceThrow?.pierceHits >= 2;
      // Wait 1.6s + flight back -> auto-returns to hand!
      for (let i = 0; i < 165; i++) g._stepPlaying(0.016);
      const autoReturnedOk = g.player.lanceThrow?.state === "held" && g.player.lanceThrow?.autoReturned;
      // Throw again & test manual pickup!
      g.player.comboStep = 2; g.player.comboReset = 0.5; g.player.slashCd = 0; g.mouseDown = true;
      g._trySlash(); g.mouseDown = false;
      for (let i = 0; i < 65; i++) g._stepPlaying(0.016);
      g.player.x = g.player.lanceThrow.x; g.player.y = g.player.lanceThrow.y; g.hitstop = 0; // 顿帧里不算捡
      g._stepPlaying(0.016);
      const manualPickupOk = g.player.lanceThrow?.state === "held" && g.player.lanceThrow?.pickedUp;
      out.v0015_lanceThrowKickAndReturn = lanceLaunched && kickedUnarmed && piercedBothAndStuck && autoReturnedOk && manualPickupOk;

      // === V0016: Phase Chakram Multi-Ring (graze adds rings up to 3; catch returning ring boosts next throw +40%) ===
      g.startRun(true);
      g.selectWeapon("chakram");
      g.enemies = [];
      g.bullets = [];
      // 3 grazes -> extraRings caps cleanly at 2 (1 base + 2 extra = 3 max simultaneous!)
      g.events.emit("dodge", { player: g.player });
      g.events.emit("dodge", { player: g.player });
      g.events.emit("dodge", { player: g.player });
      const extraCapped = g.player.chakramMastery?.extraRings === 2;
      g.player.comboStep = 0; g.player.slashCd = 0; g.player.aimAngle = 0;
      g._trySlash();
      const threeOnField = g.bullets.filter(b => b.isChakram).length === 3;
      // Let chakrams fly out and return into player's hands -> catchEmpowered activates!
      for (let i = 0; i < 95; i++) g._stepPlaying(0.016);
      const caughtRing = !!g.player.chakramMastery?.catchEmpowered && g.player.chakramMastery.caughtCount >= 1;
      // Next throw consumes catchEmpowered for +40% damageMult!
      g.player.comboStep = 0; g.player.slashCd = 0;
      g._trySlash();
      const empoweredThrow = (g.player.chakramMastery?.lastDamageMult || 0) >= 1.39 && !g.player.chakramMastery?.catchEmpowered;
      out.v0016_chakramMultiAndCatchBoost = extraCapped && threeOnField && caughtRing && empoweredThrow;

      // === V0017: Nova Gauntlets Fist Ki Burst (10 hits detonate Bulldozer Shockwave pushing a row of enemies!) ===
      g.startRun(true);
      g.selectWeapon("gauntlets");
      g.player.x = 220; g.player.y = 420; g.player.aimAngle = 0;
      const rowA = createEnemy("rusher", 330, 405, 1); rowA.hp = rowA.maxHp = 2000; rowA.speed = 0;
      const rowB = createEnemy("rusher", 410, 435, 1); rowB.hp = rowB.maxHp = 2000; rowB.speed = 0;
      g.enemies = [rowA, rowB]; g.pillars = []; // 柱子会把人挡住，这里只看冲击波
      const startAx = rowA.x, startBx = rowB.x;
      // Land 10 hits -> detonates Fist Ki Bulldozer Wave!
      for (let h = 0; h < 10; h++) g.damageEnemy(rowA, 10, false, 0, 0, false);
      const kept = g.player.gauntletFury?.ki === 10 && !g.player.gauntletFury.detonations; // 攒满不会自己放
      g.weapon.rightClick(g);
      const waveDetonated = kept && g.player.gauntletFury?.detonations === 1 && g.player.gauntletFury.waves.length === 1;
      for (let i = 0; i < 44; i++) g._stepPlaying(0.016);
      const pushedRowForward = rowA.x > startAx + 120 && rowB.x > startBx + 120;
      out.v0017_gauntletsKiBulldozerWave = waveDetonated && pushedRowForward;

      // === V0018: Weapon Mastery (10 Levels via Kills & Parries -> Move Variants at Lv 2/4/6/8/10, no raw stat bloat) ===
      const mast = window.__STARBLADE_MASTERY__;
      localStorage.removeItem("starblade_weapon_mastery_v1");
      mast.data.katana = { xp: 0, kills: 0, parries: 0 };
      const lv1Start = mast.getLevel("katana") === 1 && !mast.hasVariant("katana", "fast_sheath");
      // Earn 50 XP via 2 parries -> hits Lv 2 & unlocks fast_sheath (0.42s sheath instead of 0.6s)!
      mast.addXp("katana", 25, "parry");
      mast.addXp("katana", 25, "parry");
      const lv2Unlocked = mast.getLevel("katana") === 2 && mast.hasVariant("katana", "fast_sheath");
      // Verify Katana now sheaths in 0.45s (<0.6s)!
      g.startRun(true);
      g.selectWeapon("katana");
      for (let i = 0; i < 29; i++) g._stepPlaying(0.016); // 0.464s
      const fastSheathWorks = !!g.player.iaijutsu?.ready;
      // Level Katana to Lv 6 -> parry triggers instant Just-Frame Iaijutsu!
      mast.addXp("katana", 600, "kill");
      g.player.iaijutsu.ready = false; g.player.iaijutsu.flashTimer = 0;
      g.events.emit("parry", { player: g.player });
      const parryIaiWorks = !!g.player.iaijutsu?.ready && g.player.iaijutsu.flashTimer > 0;
      // Max XP caps cleanly at Lv 10 with all 5 variants unlocked!
      mast.addXp("katana", 5000, "kill");
      const maxLv10All5 = mast.getLevel("katana") === 10 && mast.getUnlockedVariants("katana").length === 5;
      out.v0018_weaponMasteryVariants = lv1Start && lv2Unlocked && fastSheathWorks && parryIaiWorks && maxLv10All5;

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
