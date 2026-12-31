// Automated Electron verification & screenshot capture for V0041–V0050 Abilities & Progression
const { app, BrowserWindow } = require("electron");
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SHOTS_DIR = process.env.SHOTS || "";
const MIME = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };

function startServer() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const p = path.join(ROOT, (req.url || "/").split("?")[0] === "/" ? "index.html" : (req.url || "/").split("?")[0]);
      if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "application/octet-stream" });
      fs.createReadStream(p).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => resolve({ srv, port: srv.address().port }));
  });
}

function assert(cond, msg) { if (!cond) throw new Error("FAIL: " + msg); }
const wait = ms => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  const { srv, port } = await startServer();
  const win = new BrowserWindow({
    width: 1440, height: 860, useContentSize: true, show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  const errors = [];
  win.webContents.on("console-message", (_e, level, msg) => { if (level >= 3) errors.push(msg); });
  win.webContents.on("page-error", err => errors.push(err.message));

  await win.loadURL(`http://127.0.0.1:${port}/index.html`);
  await win.webContents.executeJavaScript(`
    new Promise(resolve => {
      const t = setInterval(() => {
        if (window.__STARBLADE__?.sprites?.isAllReady() && window.__STARBLADE_COMPANION__ && document.getElementById("btn-adventure")) {
          clearInterval(t); resolve(true);
        }
      }, 40);
    })
  `);
  await win.webContents.executeJavaScript(`
    (() => {
      localStorage.setItem("starblade_adventure_v1", JSON.stringify({ lesson: "done", ch1Plan: 2, ch1Step: 4 })); // 停在「找阿洛」：这一步不会在旁边开打，也不会自己往下走
      window.__STARBLADE_COMPANION__.update = () => {};
      document.getElementById("btn-adventure").click();
    })()
  `);
  await wait(350);

  async function snap(name) {
    if (!SHOTS_DIR) return;
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    await win.webContents.executeJavaScript(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
    await wait(90);
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(SHOTS_DIR, name + ".png"), img.toPNG());
  }

  // === V0041: Universal Grapple Hook (Middle Click -> Lamps, Tower Cranes, Light Enemies, Abyss Plunge, Sandbox) ===
  const v41 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, gr = w.grapple;
      const { createEnemy } = await import("/src/enemies.js");
      const { CITY_CRANES } = await import("/src/world/grapple.js");
      g.player.invuln = 1e9;

      // 1. Locked before Forge Boss unless grapple unlocked
      w.save.grapple = false;
      const lockedCheck = !gr.fire(g.player.x + 120, g.player.y);
      w.save.grapple = true;

      // 2. Grapple Tower Crane across Harbor->Market Skybridge!
      const cr = CITY_CRANES[1]; // (1725, 1720)
      Object.assign(g.player, { x: 1555, y: 1720, vx: 0, vy: 0, safeX: 1555, safeY: 1720 });
      gr.cd = 0;
      const craneFired = gr.fire(cr.x, cr.y);
      for (let i = 0; i < 32; i++) g._stepPlaying(1 / 60);
      const craneSwung = craneFired && g.player.x > 1840;

      // 3. Grapple Street Lamp zip!
      const lamp = w.view.lamps.find(l => Math.hypot(l.x - 900, l.y - 1720) < 250);
      Object.assign(g.player, { x: lamp.x - 220, y: 1720, vx: 0, vy: 0, safeX: lamp.x - 220, safeY: 1720 });
      gr.cd = 0;
      const lampFired = gr.fire(lamp.x, lamp.y);
      for (let i = 0; i < 30; i++) g._stepPlaying(1 / 60);
      const lampZipped = lampFired && Math.hypot(g.player.x - lamp.x, g.player.y - lamp.y) < 110;

      // 4. Grapple Light Enemy pull on street (while Heavy Warden is strictly ignored!)
      const light = createEnemy("rusher", 980, 1720, 1); light.hp = light.maxHp = 400; light.speed = 0; light.alert = true;
      const heavy = createEnemy("warden", 960, 1668, 1); heavy.hp = heavy.maxHp = 600; heavy.speed = 0; heavy.alert = true;
      g.enemies.push(light, heavy);
      Object.assign(g.player, { x: 760, y: 1720, vx: 0, vy: 0, safeX: 760, safeY: 1720 });
      gr.cd = 0;
      const heavyIgnored = gr.findTarget(heavy.x, heavy.y)?.obj !== heavy;
      const pullFired = gr.fire(980, 1720);
      for (let i = 0; i < 24; i++) g._stepPlaying(1 / 60);
      const lightPulledHeavyIgnored = heavyIgnored && pullFired && light.x < 850;
      g.enemies = g.enemies.filter(e => e !== light && e !== heavy);

      // 5. Pull Light Enemy INTO THE ABYSS across Harbor Skybridge railing!
      // Player stands near north bridge edge (y=1652), enemy stands south (y=1770) -> whip throw flings enemy over north railing (y < 1636) into abyss!
      const victim = createEnemy("rusher", 1725, 1768, 1); victim.hp = victim.maxHp = 800; victim.speed = 0; victim.alert = true;
      g.enemies.push(victim);
      Object.assign(g.player, { x: 1725, y: 1656, vx: 0, vy: 0, safeX: 1725, safeY: 1656 });
      gr.cd = 0;
      const abyssFired = gr.fire(1725, 1768);
      for (let i = 0; i < 22; i++) g._stepPlaying(1 / 60);
      const abyssPlunged = abyssFired && victim.hp <= 0 && gr.cd === 0;

      // 6. Frame crisp V0041 screenshot: mid-grapple cable + Harbor Skybridge Tower Crane + hover reticle + under-bridge trains!
      w.card = 0;
      g.vfx.texts.length = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 1725, e.y - 1720) > 480);
      const demoFoe = createEnemy("rusher", 1845, 1756, 1); demoFoe.hp = demoFoe.maxHp = 500; demoFoe.speed = 0; demoFoe.alert = true;
      g.enemies.push(demoFoe);
      Object.assign(g.player, { x: 1625, y: 1690, vx: 0, vy: 0, safeX: 1625, safeY: 1690, aimAngle: 0.28 });
      g.time = 1.65; // align illuminated express trains right beneath the skybridge!
      g.camX = 1725; g.camY = 1715;
      // Hold an active grapple cable cleanly across the rAF frames for capture, then clean up!
      gr.pulls = [{ enemy: demoFoe, sx: demoFoe.x, sy: demoFoe.y, ex: demoFoe.x, ey: demoFoe.y, ux: -1, uy: 0, t: 0.35, dur: 99, plunge: false }];
      g.mouseX = g.viewW * 0.5; g.mouseY = g.viewH * 0.5; // cursor directly over Harbor Skybridge Tower Crane!
      g._stepPlaying(1 / 60);
      g.camX = 1725; g.camY = 1715;
      g._render();
      return {
        v0041_lockedBeforeForge: lockedCheck,
        v0041_craneBridgeSwing: craneSwung,
        v0041_lampZip: lampZipped,
        v0041_lightPullHeavyIgnored: lightPulledHeavyIgnored,
        v0041_abyssPlungeKillAndReset: abyssPlunged,
      };
    })()
  `);
  await snap("v0041-grapple");
  await win.webContents.executeJavaScript(`window.__STARBLADE_GRAPPLE__.pulls.length = 0;`);

  // === V0042: Abyss Fall (Knock Enemies Off Bridge, Player Edge Fall Penalty & Return, Edge Warning) ===
  const v42 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, ab = w.abyssFall;
      const { createEnemy } = await import("/src/enemies.js");
      const { walkable } = await import("/src/world/city.js");

      // 1. Knock light enemy off Harbor Skybridge north railing (y < 1636) -> instant abyss plunge kill + energy!
      const foe = createEnemy("rusher", 1725, 1650, 1);
      foe.hp = foe.maxHp = 600; foe.speed = 0; foe.alert = true;
      g.enemies.push(foe);
      g.player.energy = 10;
      g.damageEnemy(foe, 30, false, 0, -520, false); // knock straight north off the skybridge!
      for (let i = 0; i < 10; i++) g._stepPlaying(1 / 60);
      const enemyKnockedOff = foe.hp <= 0 && g.player.energy >= 25;

      // 2. Boss/Lord CANNOT be knocked into abyss!
      const bossDummy = createEnemy("lord_harbor", 1725, 1656, 1);
      bossDummy.hp = bossDummy.maxHp = 2000; bossDummy.speed = 0; bossDummy.alert = true;
      g.enemies.push(bossDummy);
      g.damageEnemy(bossDummy, 20, false, 0, -600, false);
      for (let i = 0; i < 8; i++) g._stepPlaying(1 / 60);
      const bossSafeOnBridge = bossDummy.hp > 0 && walkable(bossDummy.x, bossDummy.y, bossDummy.r);
      g.enemies = g.enemies.filter(e => e !== bossDummy);

      // 3. Standing near Skybridge north edge triggers clear Edge Warning (vector chevron + pill)!
      Object.assign(g.player, { x: 1595, y: 1652, vx: 0, vy: 0, safeX: 1595, safeY: 1652, invuln: 0, hp: g.player.maxHp });
      ab.reset();
      g._stepPlaying(1 / 60);
      const edgeWarnActive = !!ab.edgeWarn && ab.edgeWarn.ny < -0.5;

      // Capture crisp V0042 screenshot: Hero on west Skybridge north rim with unobstructed north chevrons, safe-side pill, plunging enemy & tower crane east!
      w.card = 0;
      g.vfx.texts.length = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 1630, e.y - 1680) > 480);
      ab.falls = [{ x: 1648, y: 1582, r: 22, color: "#ff5a78", t: 0.12, dur: 99, vx: 0, vy: 0 }];
      w.grapple.hoverTarget = null;
      g.mouseX = 10; g.mouseY = 10;
      g.camX = 1655; g.camY = 1685;
      g._stepPlaying(1 / 60);
      g.camX = 1655; g.camY = 1685;
      g._render();
      return { v0042_enemyKnockedOff: enemyKnockedOff, v0042_bossSafeOnBridge: bossSafeOnBridge, v0042_edgeWarnActive: edgeWarnActive };
    })()
  `);
  await snap("v0042-abyss-fall");

  const v42PlayerFall = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, ab = w.abyssFall;
      const { walkable } = await import("/src/world/city.js");
      ab.falls.length = 0;
      g.enemies = []; g.pickups.length = 0; // 上一步留在桥上的首领会打人，掉下的回血球会把血补满，这里只测坠落
      // 4. Player dashing straight off the Skybridge north rim takes fall damage & returns cleanly to safe edge!
      g.hitstop = 0;
      g.slowMoTimer = 0;
      g.bullets.length = 0;
      g.player.hp = g.player.maxHp = 100;
      g.player.invuln = 0;
      g.player.dashes = g.player.maxDashes;
      Object.assign(g.player, { x: 1680, y: 1654, vx: 0, vy: 0, dashTimer: 0, safeX: 1680, safeY: 1654 });
      ab._recoverCd = 0;
      ab.playerFall = null;
      g.keys.clear();
      g.keys.add("KeyW");
      g.buffers.dash = 0.14;
      for (let i = 0; i < 10; i++) g._stepPlaying(1 / 60);
      g.keys.clear();
      const fellAndDamaged = !!ab.playerFall && g.player.hp < 100 && g.player.hp >= 75;
      for (let i = 0; i < 45; i++) g._stepPlaying(1 / 60);
      const returnedToEdge = !ab.playerFall && walkable(g.player.x, g.player.y, g.player.r) && Math.hypot(g.player.x - 1680, g.player.y - 1654) < 55;
      return { v0042_playerFallDamagedAndReturned: fellAndDamaged && returnedToEdge };
    })()
  `);

  // === V0043: Wall-Breaker Charged Heavy Finisher (Light Slash Bounces, Charged Heavy Shatters Marked Passage Walls & Opens New Path) ===
  const v43Prep = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, wb = w.wallBreaker;
      const { BREAKABLE_WALLS, wallCenter } = await import("/src/world/wall-breaker.js");
      const bw = BREAKABLE_WALLS[0]; // wall_harbor_inn (390..445, y=1914)
      const [cx, cy] = wallCenter(bw);
      w.save.brokenWalls = [];
      g.player.invuln = 1e9;
      g.hitstop = 0;

      // 1. Intact wall blocks passage!
      const blockedBefore = wb.isWallClosed(w, cx, cy, g.player.r);

      // 2. Normal light hit (step 0, not holding LMB) CANNOT break the wall!
      Object.assign(g.player, { x: cx, y: cy - 52, vx: 0, vy: 0, safeX: cx, safeY: cy - 52, aimAngle: Math.PI * 0.5, comboStep: 0, comboReset: 0, slashCd: 0 });
      g.lmbDown = false;
      wb.charge = 0;
      g._trySlash();
      const lightBounced = wb.isWallClosed(w, cx, cy, g.player.r);

      // 3. Frame crisp V0043 screenshot: hero charging golden aura right north of marked breakable passage wall!
      w.card = 0;
      g.vfx.texts.length = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - cx, e.y - cy) > 460);
      Object.assign(g.player, { x: cx, y: cy - 64, vx: 0, vy: 0, safeX: cx, safeY: cy - 64, aimAngle: Math.PI * 0.5 });
      g.lmbDown = true;
      wb.charge = 0.85;
      g.camX = cx; g.camY = cy - 18;
      g._stepPlaying(1 / 60);
      g.camX = cx; g.camY = cy - 18;
      g._render();
      return { v0043_fiveMarkedWalls: BREAKABLE_WALLS.length === 5, v0043_blocksAndLightBounces: blockedBefore && lightBounced };
    })()
  `);
  await snap("v0043-wall-breaker");

  const v43Smash = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, wb = w.wallBreaker;
      const { BREAKABLE_WALLS, wallCenter } = await import("/src/world/wall-breaker.js");
      const bw = BREAKABLE_WALLS[0];
      const [cx, cy] = wallCenter(bw);
      const shardsBefore = g.meta.data.shards || 0;
      Object.assign(g.player, { x: cx, y: cy - 52, vx: 0, vy: 0, safeX: cx, safeY: cy - 52, aimAngle: Math.PI * 0.5 });
      g.lmbDown = true;
      const smashed = wb.unleashChargedFinisher();
      g.lmbDown = false;
      const passableNow = !wb.isWallClosed(w, cx, cy, g.player.r);
      const persisted = (JSON.parse(localStorage.getItem("starblade_adventure_v1")).brokenWalls || []).includes(bw.id);
      const rewarded = (g.meta.data.shards || 0) === shardsBefore + 30;
      return { v0043_chargedFinisherBreaksWall: smashed && passableNow && persisted && rewarded };
    })()
  `);

  // === V0044: Magnetic Hand (Attract Iron Crates, Unlock Magnetic Locks, Repulse Enemy Shells Back) ===
  const v44Prep = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, mg = w.magnetHand;
      w.save.magLocks = [];
      mg.resetCityCrates();
      g.player.invuln = 1e9;
      g.hitstop = 0;

      // 1. Repulse enemy shells straight back as friendly violet counter projectiles!
      const shell = { x: 880, y: 1790, vx: -340, vy: 0, r: 9, dmg: 22, color: "#ff5a78", friendly: false, life: 3 };
      g.bullets.push(shell);
      Object.assign(g.player, { x: 790, y: 1790, vx: 0, vy: 0, safeX: 790, safeY: 1790, aimAngle: 0 });
      mg.pulseCd = 0;
      const pushed = mg.pushProjectiles();
      const shellReflected = pushed === 1 && shell.friendly === true && shell.isCounter === true && shell.vx > 500;
      g.bullets = g.bullets.filter(b => b !== shell);

      // 2. Frame crisp V0044 screenshot: hero near Harbor Magnetic Lock pulling Iron Crate with violet tractor beam + glowing repulse arc!
      w.card = 0;
      g.vfx.texts.length = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 840, e.y - 1790) > 480);
      const crate = mg.crates[0]; // (920, 1790)
      crate.x = 932; crate.y = 1790; crate.lifted = 1;
      Object.assign(g.player, { x: 812, y: 1742, vx: 0, vy: 0, safeX: 812, safeY: 1742, aimAngle: 0.38 });
      mg.holdingG = true;
      mg.pulledCrate = crate;
      mg.waves = [{ x: 812, y: 1742, aim: 0.38, t: 0.08, dur: 99, r: 240, color: "#c084fc" }];
      g.camX = 845; g.camY = 1785;
      g._render();
      return { v0044_shellReflected: shellReflected };
    })()
  `);
  await snap("v0044-magnet-hand");

  const v44Attract = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, mg = w.magnetHand;
      mg.waves.length = 0;
      const crate = mg.crates[0];
      crate.x = 920; crate.y = 1790; crate.vx = 0; crate.vy = 0; crate.snapped = false;
      const hp0 = g.player.maxHp, sh0 = g.meta.data.shards || 0;
      // Hold G right beside Harbor Magnetic Lock (760, 1790) -> pulls Iron Crate straight into the socket & unlocks it!
      Object.assign(g.player, { x: 760, y: 1790, vx: 0, vy: 0, safeX: 760, safeY: 1790, aimAngle: 0 });
      mg.holdingG = true;
      mg.pulledCrate = crate;
      for (let i = 0; i < 42; i++) g._stepPlaying(1 / 60);
      mg.holdingG = false;
      mg.pulledCrate = null;
      const lockOpened = (w.save.magLocks || []).includes("lock_harbor_1") && crate.snapped && g.player.maxHp === hp0 + 5 && (g.meta.data.shards || 0) === sh0 + 50;
      const persisted = (JSON.parse(localStorage.getItem("starblade_adventure_v1")).magLocks || []).includes("lock_harbor_1");
      return { v0044_cratePulledAndLockUnlocked: lockOpened && persisted };
    })()
  `);

  // === V0045: Stealth Backstab Execution (Blind-Spot Approach -> One-Shot Kill) & Alarm Reinforcements ===
  const v45Prep = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, st = w.stealth;
      const { createEnemy } = await import("/src/enemies.js");
      st.reset();
      g.player.invuln = 1e9;
      g.hitstop = 0;

      // Clear street around Rain Harbor East Promenade (1060, 1715) and place an unalerted elite sentry facing EAST (angle = 0)!
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 1060, e.y - 1715) > 460);
      const sentry = createEnemy("rusher", 1090, 1715, 2, { elite: true });
      sentry.hp = sentry.maxHp = 2500;
      sentry.post = [[1090, 1715], [1420, 1715]];
      sentry.leg = 1;
      sentry.angle = 0; // facing east; red vision cone sweeps east!
      sentry.alert = false;
      sentry._demoSentry = true;
      g.enemies.push(sentry);

      // 1. Approach silently from BEHIND (west: x=1016, dist=74px) -> stays UNALERTED & locks Backstab Execution Crosshair!
      Object.assign(g.player, { x: 1016, y: 1715, vx: 0, vy: 0, safeX: 1016, safeY: 1715, aimAngle: 0 });
      w.card = 0;
      g.vfx.texts.length = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      for (let i = 0; i < 4; i++) g._stepPlaying(1 / 60);
      const silentApproachLocked = !sentry.alert && st.backstabTarget === sentry;

      g.camX = 1095; g.camY = 1715;
      g._render();
      return { v0045_silentBlindSpotLock: silentApproachLocked };
    })()
  `);
  await snap("v0045-stealth-backstab");

  const v45ExecAlarm = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, st = w.stealth;
      const { createEnemy } = await import("/src/enemies.js");
      const sentry = g.enemies.find(e => e._demoSentry) || st.backstabTarget;
      if (sentry && sentry.hp > 0) {
        sentry.alert = false; sentry.angle = 0;
        Object.assign(g.player, { x: sentry.x - 74, y: sentry.y, vx: 0, vy: 0, safeX: sentry.x - 74, safeY: sentry.y, aimAngle: 0 });
        g._stepPlaying(1 / 60);
      }

      // 2. Press [X] Backstab Execution -> one-shots 2500 HP elite silently without raising any alarm!
      g.player.energy = 10;
      if (!w.save.keys.includes("harbor")) w.save.keys.push("harbor"); // 打败第一个首领之后敌人才会叫增援
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyX", bubbles: true, cancelable: true }));
      const backstabOneShotSilent = !!sentry && sentry.hp <= 0 && !st.activeAlarm && g.player.energy >= 35;

      // 3. Openly step IN FRONT of a patrol sentry -> triggers Alarm Siren -> spawns 2 Reinforcements after 1.15s!
      g.hitstop = 0;
      const spotter = createEnemy("shooter", 1120, 1715, 1);
      spotter.hp = spotter.maxHp = 800;
      spotter.post = [[1120, 1715], [1220, 1715]];
      spotter.leg = 1;
      spotter.angle = Math.PI; // facing west right at player!
      spotter.alert = false;
      g.enemies.push(spotter);
      st.alarmCd = 0;
      st.activeAlarm = null;

      Object.assign(g.player, { x: 960, y: 1715, vx: 0, vy: 0, safeX: 960, safeY: 1715 });
      for (let i = 0; i < 40 && !st.activeAlarm; i++) g._stepPlaying(1 / 60); // 哨兵不是每一帧都在看，等到他发现
      const alarmStarted = spotter.alert && !!st.activeAlarm;
      for (let i = 0; i < 80; i++) g._stepPlaying(1 / 60);
      const reinforcementsArrived = g.enemies.filter(e => e.reinforcement).length >= 2; // 只数援兵：场上别的敌人可能正好倒下，总数不准
      return { v0045_backstabOneShotSilent: backstabOneShotSilent, v0045_alarmCallsReinforcements: alarmStarted && reinforcementsArrived };
    })()
  `);

  // === V0046: Active Item Slot ([C] to use, 8 Tactical Items sold in Market Shop) ===
  const v46 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, ai = w.items;
      const { ACTIVE_ITEMS } = await import("/src/world/active-items.js");
      ai.resetArena();
      g.meta.data.shards = 500;
      g.meta.save();
      w.save.items = { smoke: 2, decoy: 1, med_stim: 1 };
      w.save.equippedItem = "smoke";

      // 1. Buy active item in Market Shop & persist!
      const boughtEmp = ai.buyItem("emp_grenade");
      const savedEmp = (JSON.parse(localStorage.getItem("starblade_adventure_v1")).items?.emp_grenade || 0) === 1;

      // 2. Use Med Stim via [C] heals HP!
      g.player.maxHp = 150; g.player.hp = 40;
      ai.equip("med_stim");
      ai.cd = 0;
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyC", bubbles: true, cancelable: true }));
      const healedByC = g.player.hp >= 115 && ai.getCount("med_stim") === 0;

      // 3. Deploy Smoke Cloud + Decoy on Rain Harbor street for live action screenshot!
      w.card = 0;
      g.vfx.texts.length = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 900, e.y - 1715) > 460);
      Object.assign(g.player, { x: 890, y: 1715, vx: 0, vy: 0, safeX: 890, safeY: 1715, aimAngle: 0 });
      ai.equip("smoke"); ai.cd = 0; ai.useEquipped("smoke");
      ai.cd = 0; ai.useEquipped("decoy");
      const smokeAndDecoyActive = ai.smokes.length === 1 && ai.inSmoke && g.decoys.length === 1;
      ai.cd = 0; ai._syncHud();
      g.camX = 915; g.camY = 1715;
      g._render();
      return {
        v0046_eightItemsExist: ACTIVE_ITEMS.length === 8,
        v0046_shopBuyPersists: boughtEmp && savedEmp,
        v0046_cKeyUsesMedStim: healedByC,
        v0046_smokeAndDecoyWork: smokeAndDecoyActive,
      };
    })()
  `);
  await snap("v0046-active-slot");

  // Also capture Market Shop "Active Items (8)" tab screenshot standing right beside Old Chen!
  await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world;
      const { FOLK } = await import("/src/world/city-data.js");
      const k = FOLK.shopkeeper;
      Object.assign(g.player, { x: k.x, y: k.y + 42, vx: 0, vy: 0, safeX: k.x, safeY: k.y + 42 });
      g.camX = k.x; g.camY = k.y;
      g._stepPlaying(1 / 60);
      w.shop.tab = "items";
      w.shop.toggle(true);
    })()
  `);
  await snap("v0046-shop-items");

  // === V0047: Weapon Move Tree (8 Weapons × 6 Unlockable Permanent Moves Replacing Random Cards) ===
  const v47 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, mt = w.moveTree;
      const { WEAPON_TREES } = await import("/src/world/move-tree.js");
      const { WEAPONS } = await import("/src/weapons.js");
      w.save.moveTree = {};
      g.meta.data.shards = 600;
      g.meta.save();

      // 1. All weapons have exactly 6 distinct branching moves
      const allWeapons = WEAPONS.length >= 11 && WEAPONS.every(wp => (WEAPON_TREES[wp.id] || []).length === 6);

      // 2. Tier 2 locked before Tier 1 root; unlocking k1 enables k2; unlocking k2 fires real slash wave on Katana heavy hit!
      const blockedBeforeReq = !mt.canUnlock("katana", "k2");
      const unlockedK1 = mt.unlock("katana", "k1");
      const unlockedK2 = mt.unlock("katana", "k2");
      const persisted = (JSON.parse(localStorage.getItem("starblade_adventure_v1")).moveTree?.katana || []).length === 2;

      // Verify k2 genuinely fires a friendly cyan sword-wave projectile on Katana heavy finisher!
      g.switchWeapon?.("katana");
      g.bullets.length = 0;
      g.player.comboStep = 2; g.player.comboReset = 0.6; g.player.slashCd = 0;
      g._trySlash();
      const k2FiredWave = g.bullets.some(b => b.friendly && b.color === "#38f2ff");

      // Open Market Shop -> Tab 3 ("兵器招式树") for crisp visual QA screenshot!
      w.shop.tab = "tree";
      mt.selectedWeapon = "katana";
      w.shop.toggle(true);
      return {
        v0047_60MovesAcross10Weapons: allWeapons,
        v0047_prereqAndPermanentPersist: blockedBeforeReq && unlockedK1 && unlockedK2 && persisted,
        v0047_moveEffectWorksInCombat: k2FiredWave,
      };
    })()
  `);
  await snap("v0047-move-tree");

  // === V0048: 4-Slot Gear & Appearance (Hat, Cloak, Scabbard, Bracer -> Visible Ronin Makeover + Passive Traits) ===
  const v48 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, gr = w.gear;
      const { GEAR_SLOTS, GEAR_CATALOG } = await import("/src/world/gear.js");
      g.meta.data.shards = 800;
      g.meta.save();
      const hp0 = g.player.maxHp, dmg0 = g.player.dmgMult, rng0 = g.player.rangeMult, spd0 = g.player.atkSpeedMult;

      // Unlock & equip 1 distinct high-contrast piece in each of the 4 slots!
      const okHat = gr.buyOrEquip("hat", "hat_crimson");      // Crimson horned iron hat (+6% dmg)
      const okCloak = gr.buyOrEquip("cloak", "cloak_ember");  // Blazing forge ember cloak (+18 maxHp)
      const okScab = gr.buyOrEquip("scabbard", "scab_star");  // Violet-gold astral scabbard (+10% heavy dmg)
      const okBrac = gr.buyOrEquip("bracer", "brac_gold");    // White-gold armored bracers (+10 parry energy)

      const traitsApplied = g.player.maxHp === hp0 + 18 && g.player.dmgMult > dmg0 * 1.05;
      const persisted = JSON.parse(localStorage.getItem("starblade_adventure_v1")).gear?.hat === "hat_crimson";

      // Open Tab 4 ("装备外观 · 4部位") for UI screenshot!
      w.shop.tab = "wardrobe";
      w.shop.toggle(true);
      return {
        v0048_fourSlots16Pieces: ["hat", "cloak", "scabbard", "bracer"].every(id => GEAR_SLOTS.some(s => s.id === id) && GEAR_CATALOG[id].length === 4),
        v0048_equipAll4AndTraitsPersist: okHat && okCloak && okScab && okBrac && traitsApplied && persisted,
      };
    })()
  `);
  await snap("v0048-gear-ui");

  // Close shop and capture clean street closeup of the transformed Ronin (crimson horned hat + ember cloak + astral scabbard + gold bracers)!
  await win.webContents.executeJavaScript(`
    (() => {
      const g = window.__STARBLADE__, w = g.world;
      w.shop.toggle(false);
      w.shop.tab = "gear";
      w.card = 0;
      g.vfx.texts.length = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 2140, e.y - 1710) > 420);
      Object.assign(g.player, { x: 2140, y: 1710, vx: 0, vy: 0, safeX: 2140, safeY: 1710, aimAngle: 0.25, invuln: 0, hitFlash: 0 });
      g.camX = 2140; g.camY = 1710;
      g._render();
    })()
  `);
  await snap("v0048-gear-look");

  // === V0049: Regional Difficulty Scaling (Closer to Core = Stronger; Old Zones Stay Fixed So Power Growth Feels Huge!) ===
  const v49 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world;
      const { getZoneThreat, getPlayerPowerRank, getDominanceState } = await import("/src/world/zone-tier.js");

      // 1. Verify monotone zone difficulty increase from Harbor (Lv.1) -> Market (Lv.2) -> Ice (Lv.3) -> Forge (Lv.4) -> Core (Lv.5)!
      const tHarbor = w.map.tier(850, 1720);
      const tMarket = w.map.tier(2500, 1720);
      const tIce = w.map.tier(700, 560);
      const tForge = w.map.tier(2850, 600);
      const tCore = w.map.tier(1775, 585);
      const monotone = tHarbor < tMarket && tMarket < tIce && tIce < tForge && tForge < tCore;

      // 2. Compare patrol HP at Harbor vs Core -> Core patrols are > 3× tougher than Harbor patrols!
      w.save.keys = []; w.save.seals = [];
      const hEarly = w._post("rusher", 850, 1720, 950, 1720, false);
      const cEarly = w._post("rusher", 1775, 585, 1850, 585, false);
      const coreMuchStronger = cEarly.maxHp >= hEarly.maxHp * 3.0;

      // 3. After winning 4 Keys + 4 Seals, returning to Rain Harbor patrols MUST keep the SAME Lv.1 HP (no artificial bloat!)
      //    while playerPowerRank shows clear "dominant" advantage over Harbor!
      w.save.keys = ["harbor", "market", "forge", "ice"];
      w.save.seals = ["metro", "wreck", "park", "garden"];
      const hLate = w._post("rusher", 850, 1720, 950, 1720, false);
      const oldZoneNoBloat = hLate.maxHp === hEarly.maxHp;
      const pRank = getPlayerPowerRank(w);
      const domHarbor = getDominanceState(pRank, getZoneThreat(w, "harbor", tHarbor).rank).code === "dominant";

      // Frame crisp V0049 screenshot returning to Rain Harbor showing Zone Entry Card ("Lv.1 外环雨港 · 实力压制 · 游刃有余") + Minimap Threat Badge!
      w.zone = "harbor";
      w.card = 2.1;
      g.vfx.texts.length = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      Object.assign(g.player, { x: 860, y: 1715, vx: 0, vy: 0, safeX: 860, safeY: 1715, invuln: 0 });
      g.camX = 860; g.camY = 1715;
      g._render();
      return {
        v0049_monotoneZoneTiers: monotone,
        v0049_coreMuchStrongerThanHarbor: coreMuchStronger,
        v0049_oldZonePowerDominance: oldZoneNoBloat && domHarbor,
      };
    })()
  `);
  await snap("v0049-zone-tier");

  // === V0050: Trial-Only Build Isolation & Independent Balance (20 Upgrades & 6 Synergies ONLY in Abyss Trial!) ===
  const v50 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world;
      const { UPGRADES, SYNERGIES, TRIAL_BALANCE, isTrialMode, rollUpgrades, checkNewSynergies, applyTrialUpgrade } = await import("/src/upgrades.js");

      // 1. Inside Adventure Mode: random 3-choice draft & synergies MUST be strictly blocked!
      const advBlocked = !isTrialMode(g) && g._openUpgradeDraft() === false && rollUpgrades(g.player, 3, [], 0, g).length === 0 && checkNewSynergies(g.player, g).length === 0;

      // 2. Switch to Abyss Trial (10-Stage Campaign): 20 upgrades & 6 synergies unlock cleanly with independent diminishing-returns balance!
      g.setWorld(null);
      g.startRun(false, false, "campaign");
      const trialAllowed = isTrialMode(g) && UPGRADES.length === 20 && SYNERGIES.length === 6 && TRIAL_BALANCE.scope === "trial_only";

      // 3. Test diminishing returns & caps via applyTrialUpgrade on repeat picks of "heavy" (+0.24 dmgMult base -> rank2 +0.204, rank3 +0.1728)!
      const heavyCard = UPGRADES.find(u => u.id === "heavy");
      const d0 = g.player.dmgMult;
      g.player.pickedCounts.heavy = 0; applyTrialUpgrade(g.player, heavyCard); const d1 = g.player.dmgMult - d0;
      g.player.pickedCounts.heavy = 1; applyTrialUpgrade(g.player, heavyCard); const d2 = g.player.dmgMult - d0 - d1;
      const diminishingWorks = d1 > 0.23 && d2 < d1 * 0.9 && g.player.dmgMult <= TRIAL_BALANCE.caps.maxDmgMult;

      // 4. Synergy awakens in Trial mode!
      g.player.pickedCounts.lightning = 1; g.player.pickedCounts.wave = 1;
      const syns = checkNewSynergies(g.player, g);
      const synergyWorksInTrial = syns.some(s => s.id === "thunder_wave");

      // 5. Open Trial Upgrade Draft Overlay cleanly for V0050 screenshot!
      g._openUpgradeDraft();
      const draftOpen = g.mode === "upgrade" && g.currentDraft.length === 3 && !document.getElementById("upgrade-overlay").classList.contains("hidden");
      return {
        v0050_adventureBlocksRandomCards: advBlocked,
        v0050_trialHas20CardsAnd6Synergies: trialAllowed && draftOpen,
        v0050_trialIndependentBalanceAndSynergy: diminishingWorks && synergyWorksInTrial,
      };
    })()
  `);
  await snap("v0050-trial-build");
  await win.webContents.executeJavaScript(`window.__STARBLADE__.ui.hideUpgradeDraft();`);

  // 7. Also verify Sandbox practice mode allows middle-click Grapple & Wall-Breaker!
  const v41Sandbox = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, gr = window.__STARBLADE_GRAPPLE__;
      const { createEnemy } = await import("/src/enemies.js");
      g.setWorld(null);
      g.startRun(true, false, "sandbox");
      const foe = createEnemy("rusher", g.player.x + 240, g.player.y, 1);
      foe.hp = foe.maxHp = 400; foe.speed = 0;
      g.enemies = [foe];
      gr.cd = 0;
      const ok = gr.fire(foe.x, foe.y);
      for (let i = 0; i < 20; i++) g._stepPlaying(1 / 60);
      const wb = window.__STARBLADE_WALLBREAKER__;
      wb.sandboxWall.broken = false;
      Object.assign(g.player, { x: wb.sandboxWall.x, y: wb.sandboxWall.y + 52, aimAngle: -Math.PI * 0.5 });
      g.lmbDown = true;
      wb.unleashChargedFinisher();
      g.lmbDown = false;
      const mg = window.__STARBLADE_MAGNET__;
      const sbShell = { x: g.player.x + 120, y: g.player.y, vx: -300, vy: 0, r: 9, dmg: 20, color: "#ff5a78", friendly: false, life: 3 };
      g.bullets.push(sbShell);
      g.player.aimAngle = 0;
      mg.pulseCd = 0;
      const sbMagOk = mg.pushProjectiles() === 1 && sbShell.friendly === true;
      return { v0041_sandboxGrappleWorks: ok && foe.x < g.player.x + 110, v0043_sandboxWallWorks: wb.sandboxWall.broken === true, v0044_sandboxMagnetWorks: sbMagOk };
    })()
  `);

  const all = { ...v41, ...v42, ...v42PlayerFall, ...v43Prep, ...v43Smash, ...v44Prep, ...v44Attract, ...v45Prep, ...v45ExecAlarm, ...v46, ...v47, ...v48, ...v49, ...v50, ...v41Sandbox };
  console.log(JSON.stringify(all, null, 2));
  assert(errors.length === 0, "Console errors: " + errors.join(" | "));
  for (const [k, v] of Object.entries(all)) assert(v === true, `${k} was ${v}`);
  srv.close();
  app.quit();
}).catch(err => {
  console.error(err);
  app.quit();
  process.exit(1);
});
