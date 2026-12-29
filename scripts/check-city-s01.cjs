// Automated Headless Electron Verification + Real Visual Screenshot Capture for Abyss City (V0054–V0060)
const { app, BrowserWindow, ipcMain } = require("electron");
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SHOT_DIR = process.env.SHOTS || "";
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });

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

const wait = ms => new Promise(r => setTimeout(r, ms));
const assert = (ok, msg) => { if (!ok) throw new Error("ASSERT FAILED: " + msg); };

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
        if (window.__STARBLADE__?.sprites?.isAllReady() && window.__STARBLADE_COMPANION__ && document.getElementById("btn-adventure")) {
          clearInterval(t); resolve(true);
        }
      }, 40);
    })
  `);

  // Enter Abyss City Adventure Mode!
  await win.webContents.executeJavaScript(`
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ lesson: "done" }));
    window.__STARBLADE__.meta.data.shards = 400;
    window.__STARBLADE__.meta.save();
    if (window.__STARBLADE_COMPANION__) window.__STARBLADE_COMPANION__.update = () => {};
    document.getElementById("btn-adventure").click();
  `);
  await wait(350);

  const snap = async name => {
    if (!SHOT_DIR) return;
    await win.webContents.executeJavaScript(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
    await wait(80);
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(SHOT_DIR, name + ".png"), img.toPNG());
  };

  // === V0054: Skybridge Market verification ===
  const v54 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world;
      const { walkable } = await import("/src/world/city.js");
      const { FOLK, PROPS } = await import("/src/world/city-data.js");
      const out = {};

      // 1. All 5 residents stand on walkable ground
      const residents = Object.values(FOLK);
      out.v0054_fiveResidentsWalkable = residents.length >= 5 && residents.every(f => walkable(f.x, f.y, 15));
      out.v0054_stallsPresent = PROPS.filter(p => p.kind === "stall").length >= 8;

      // 2. Move player onto Harbor->Market Skybridge to inspect under-bridge express trains!
      g.player.invuln = 1e9;
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 1720, e.y - 1720) > 420);
      w.card = 0;
      Object.assign(g.player, { x: 1720, y: 1720, vx: 0, vy: 0, safeX: 1720, safeY: 1720 });
      g.camX = 1720; g.camY = 1720;
      g.time = 1.65; // align trains cleanly passing right beneath the bridge!
      for (let i = 0; i < 4; i++) g._stepPlaying(1 / 60);
      g.camX = 1720; g.camY = 1720;
      g._render();
      out.v0054_bridgeWalkable = walkable(1720, 1720, g.player.r);
      return out;
    })()
  `);
  await snap("v0054-bridge-trains");

  // Move to Skybridge Market street right beside Shopkeeper 老陈, 阿洛 & stalls!
  const v54Shop = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world;
      const { FOLK } = await import("/src/world/city-data.js");
      // Clear nearby patrols so market street shot is calm & readable
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 2160, e.y - 1740) > 520);
      w.save.met = true; // let ambient folk & shopkeeper shine without intro monologue blocking
      w.talkAt = -1;
      Object.assign(g.player, { x: 2115, y: 1735, vx: 0, vy: 0, safeX: undefined });
      g.camX = 2210; g.camY = 1735;
      for (let i = 0; i < 6; i++) g._stepPlaying(1 / 60);
      g._render();
      const promptVisible = document.getElementById("sbmkt-prompt")?.classList.contains("show");
      return { v0054_shopPromptNearKeeper: !!promptVisible, v0054_ambientFolkShown: !!w.ambientFolk };
    })()
  `);
  await snap("v0054-market-folk");

  // Open Market Shop & purchase permanent upgrades (armor_plate + market_map) -> verify persistence!
  const v54Buy = await win.webContents.executeJavaScript(`
    (() => {
      const g = window.__STARBLADE__, w = g.world, shop = w.shop;
      const hpBefore = g.player.maxHp;
      const shardsBefore = g.meta.data.shards;
      shop.toggle(true);
      const opened = shop.open && document.getElementById("sbmkt-overlay")?.classList.contains("open");
      const boughtArmor = shop.buy("armor_plate");
      const boughtMap = shop.buy("market_map");
      const hpRaised = g.player.maxHp === hpBefore + 25;
      const shardsSpent = g.meta.data.shards === shardsBefore - 60 - 45;
      const mapRevealed = w.seen.size >= 800;
      const savedBought = JSON.parse(localStorage.getItem("starblade_adventure_v1")).bought?.armor_plate === 1;
      return {
        v0054_shopOpened: !!opened,
        v0054_buyPermanentWorks: boughtArmor && boughtMap && hpRaised && shardsSpent && mapRevealed && savedBought,
      };
    })()
  `);
  await snap("v0054-market-shop");

  // === V0055: Forge District (Conveyor Belts, Stamping Presses, Steam Vents, Master Switch -> Boss & Grapple Reward) ===
  const v55 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world;
      w.shop.toggle(false);
      const { FORGE_BELTS, FORGE_PRESSES, FORGE_SWITCH } = await import("/src/world/city-mechanics.js");
      // 1. Test Conveyor Belt pushes player smoothly east!
      const belt = FORGE_BELTS[0];
      g.player.invuln = 1e9;
      Object.assign(g.player, { x: belt.x + 80, y: belt.y + 30, vx: 0, vy: 0, safeX: belt.x + 80, safeY: belt.y + 30 });
      const bx0 = g.player.x;
      for (let i = 0; i < 30; i++) g._stepPlaying(1 / 60);
      const beltPushed = g.player.x > bx0 + 40;

      // 2. Test Stamping Press damages an enemy lured underneath during slam!
      const { createEnemy } = await import("/src/enemies.js");
      const pr = FORGE_PRESSES[0];
      const victim = createEnemy("rusher", pr.x, pr.y, 1);
      victim.hp = victim.maxHp = 500; victim.speed = 0; victim.alert = true;
      g.enemies.push(victim);
      w.map.play.t = 3.28; // right before slam (3.35..3.55)!
      for (let i = 0; i < 16; i++) { victim.x = pr.x; victim.y = pr.y; g._stepPlaying(1 / 60); }
      const pressCrushedEnemy = victim.hp < 500;
      g.enemies = g.enemies.filter(e => e !== victim);

      // 3. Pull Forge Master Switch -> awakens Forge Boss!
      const forgeLord = g.enemies.find(e => e.squad === "forge" && e.isLord);
      if (forgeLord) forgeLord.alert = false;
      Object.assign(g.player, { x: FORGE_SWITCH.x, y: FORGE_SWITCH.y + 36, vx: 0, vy: 0, safeX: FORGE_SWITCH.x, safeY: FORGE_SWITCH.y + 36 });
      w.map.play.pullForgeSwitch(w);
      const switchAwokeBoss = !!w.save.forgeSwitch && (!forgeLord || forgeLord.alert);

      // 4. Taking Forge Key grants permanent Grapple unlock!
      w._take({ id: "forge", x: 3130, y: 740, color: "#ff7a2e", name: "火钥匙" });
      const grappleUnlocked = !!w.save.grapple && JSON.parse(localStorage.getItem("starblade_adventure_v1")).grapple === true;

      // Position camera cleanly in Forge casting corridor showing belts, stamping presses (one warning!), steam vents, lava & switch!
      w.map.play.forgePowerOn = true;
      w.map.play.t = 3.05; // Press 0 warning glow + Steam Vent billowing!
      w.card = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      Object.assign(g.player, { x: 2825, y: 582, vx: 0, vy: 0, safeX: 2825, safeY: 582 });
      g.camX = 2825; g.camY = 582;
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 2825, e.y - 582) > 460);
      g._render();
      return {
        v0055_beltPushed: beltPushed,
        v0055_pressCrushedEnemy: pressCrushedEnemy,
        v0055_switchAwokeBoss: switchAwokeBoss,
        v0055_grappleUnlocked: grappleUnlocked,
      };
    })()
  `);
  await snap("v0055-forge-press");

  // === V0056: Frozen Waterworks (Ice Slide Inertia, Coolant Water Level, Destructible Cryo Tanks, Broken Bridge Grapple & Detour) ===
  const v56 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, play = w.map.play;
      const { ICE_SHEETS, WATER_BASIN, ICE_BRIDGE_GAP } = await import("/src/world/city-mechanics.js");
      const { createEnemy } = await import("/src/enemies.js");

      // 1. Ice sheet inertia: run across ice with KeyD, release keys -> keeps gliding forward!
      g.player.invuln = 1e9;
      Object.assign(g.player, { x: ICE_SHEETS[0].x + 60, y: ICE_SHEETS[0].y + 120, vx: 0, vy: 0, safeX: ICE_SHEETS[0].x + 60, safeY: ICE_SHEETS[0].y + 120 });
      g.keys.clear();
      g.keys.add("KeyD");
      for (let i = 0; i < 16; i++) g._stepPlaying(1 / 60);
      g.keys.clear(); // 松手，看能不能靠惯性继续滑
      const xBeforeGlide = g.player.x;
      for (let i = 0; i < 24; i++) g._stepPlaying(1 / 60);
      const iceGlided = g.player.onIceSheet && g.player.x > xBeforeGlide + 25;

      // 2. Coolant water basin rises cyclically and slows player!
      play.t = 16.5; // high tide (level === 1)!
      Object.assign(g.player, { x: WATER_BASIN.x + 140, y: WATER_BASIN.y + 60, vx: 0, vy: 0, safeX: WATER_BASIN.x + 140, safeY: WATER_BASIN.y + 60 });
      g._stepPlaying(1 / 60);
      const waterHigh = play.waterLevel >= 0.99;

      // 3. Destructible Cryo Tank explodes, freezes & damages nearby enemy, leaves frost slip patch!
      const tank = play.cryoTanks[0];
      const foe = createEnemy("rusher", tank.x + 65, tank.y, 1);
      foe.hp = foe.maxHp = 500; foe.speed = 0; foe.alert = true;
      g.enemies.push(foe);
      const detonated = play.detonateCryoTank(w, tank);
      const cryoTankWorked = detonated && !tank.alive && foe.hp < 500 && foe.chillTimer > 2 && play.cryoPatches.length >= 1;
      g.enemies = g.enemies.filter(e => e !== foe);

      // 4. Broken bridge grapple swing works with Forge Grapple!
      w.save.grapple = true;
      Object.assign(g.player, { x: ICE_BRIDGE_GAP.southPad.x, y: ICE_BRIDGE_GAP.southPad.y, vx: 0, vy: 0, safeX: ICE_BRIDGE_GAP.southPad.x, safeY: ICE_BRIDGE_GAP.southPad.y });
      g._stepPlaying(1 / 60);
      const grappled = play.tryBridgeGrapple(w);
      for (let i = 0; i < 30; i++) g._stepPlaying(1 / 60);
      const landedNorth = grappled && Math.hypot(g.player.x - ICE_BRIDGE_GAP.northPad.x, g.player.y - ICE_BRIDGE_GAP.northPad.y) < 30;

      // Frame clean Waterworks screenshot showing slick ice, flooded coolant basin, cryo tanks & frozen architecture!
      play.resetCryoTanks();
      play.t = 16.5; // high-water coolant glow!
      w.card = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 560, e.y - 520) > 520);
      Object.assign(g.player, { x: 520, y: 480, vx: 0, vy: 0, safeX: 520, safeY: 480 });
      g.camX = 560; g.camY = 520;
      g._render();
      return {
        v0056_iceGlided: iceGlided,
        v0056_waterHigh: waterHigh,
        v0056_cryoTankWorked: cryoTankWorked,
        v0056_bridgeGrappleWorked: landedNorth,
      };
    })()
  `);
  await snap("v0056-ice-waterworks");

  // Also capture broken bridge + detour catwalk + grapple crane close-up!
  await win.webContents.executeJavaScript(`
    (() => {
      const g = window.__STARBLADE__, w = g.world;
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 696, e.y - 1127) > 380);
      Object.assign(g.player, { x: 676, y: 1192, vx: 0, vy: 0, safeX: 676, safeY: 1192 });
      g.camX = 696; g.camY = 1127;
      g._render();
    })()
  `);
  await snap("v0056-ice-bridge");

  // === V0057: Rift Core Suspended Throne (4 Key Pylons, 8-Seal Gate, Floating Monoliths, Boss Unlock) ===
  const v57 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world;
      const { THRONE } = await import("/src/world/city-data.js");
      // Light 2 keys & 4 seals first -> verify Throne stays locked and renders 4 key pylons cleanly
      w.save.keys = ["harbor", "forge"];
      w.save.seals = ["metro", "wreck", "garden", "park"];
      w.boss = null;
      w.card = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - THRONE.x, e.y - THRONE.y) > 480);
      Object.assign(g.player, { x: THRONE.x, y: THRONE.y + 110, vx: 0, vy: 0, safeX: THRONE.x, safeY: THRONE.y + 110 });
      g.camX = THRONE.x; g.camY = THRONE.y;
      g._stepPlaying(1 / 60);
      const lockedPartial = !w.boss && w.map.play._corePylons().length === 4;
      g._render();
      return { v0057_corePylonsAndLocked: lockedPartial };
    })()
  `);
  await snap("v0057-core-throne");

  const v57Unlock = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world;
      const { THRONE } = await import("/src/world/city-data.js");
      w.save.keys = ["harbor", "market", "forge", "ice"];
      w.save.seals = ["metro", "wreck", "garden", "park", "temple", "prison", "clock", "mirror"];
      Object.assign(g.player, { x: THRONE.x, y: THRONE.y + 60, vx: 0, vy: 0, safeX: THRONE.x, safeY: THRONE.y + 60 });
      g._stepPlaying(1 / 60);
      return { v0057_throneSummonsAstraCore: !!w.boss && w.boss.type === "boss" };
    })()
  `);

  // === V0058: Big Map & Minimap (M opens map, NOT mute; Mute moved to Pause Settings; fog + locked gates + target beacon) ===
  const v58 = await win.webContents.executeJavaScript(`
    (() => {
      const g = window.__STARBLADE__, w = g.world;
      w.boss = null;
      g.enemies = g.enemies.filter(e => !e.isBoss || e.post);
      // 1. Pressing KeyM toggles Big Map and does NOT toggle audio mute!
      const mutedBefore = g.audio.muted;
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyM", bubbles: true, cancelable: true }));
      const mapOpenedNoMute = w.mapOpen === true && g.audio.muted === mutedBefore;
      // 2. Mute checkbox exists in Pause Settings and toggles audio mute cleanly!
      const muteBox = document.getElementById("mute-audio");
      let muteSettingWorks = false;
      if (muteBox) {
        muteBox.checked = true;
        muteBox.dispatchEvent(new Event("change"));
        const turnedOn = g.audio.muted === true;
        muteBox.checked = false;
        muteBox.dispatchEvent(new Event("change"));
        muteSettingWorks = turnedOn && g.audio.muted === false;
      }
      // Show partial fog-of-war + unlocked & locked gates on Big Map for screenshot!
      w.save.keys = ["harbor", "forge"];
      w.save.seals = ["metro", "wreck"];
      w.seen = new Set([...w.seen].filter(id => (id % 40) < 28 || Math.floor(id / 40) > 10));
      g._render();
      return { v0058_mOpensMapNotMute: mapOpenedNoMute, v0058_muteInPauseSettings: muteSettingWorks };
    })()
  `);
  await snap("v0058-bigmap");
  await win.webContents.executeJavaScript(`window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", bubbles: true, cancelable: true }));`);
  const v58Esc = await win.webContents.executeJavaScript(`({ v0058_escClosesMap: !window.__STARBLADE__.world.mapOpen && window.__STARBLADE__.mode === "playing" })`);

  // === V0059: Shrines & Permanent One-Way Iron Gate Shortcuts ===
  const v59 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, play = w.map.play;
      const { SHORTCUT_GATES } = await import("/src/world/city-mechanics.js");
      const sg = SHORTCUT_GATES[0]; // harbor_alley: x1=380..440, y=1472, inside="north"
      const mx = (sg.x1 + sg.x2) * 0.5;
      w.save.shortcuts = [];
      play.shortcutAnim[sg.id] = 0;

      // 1. From OUTER side (south: y = 1502), cannot open AND collide blocks crossing!
      Object.assign(g.player, { x: mx, y: sg.y + 34, vx: 0, vy: 0, safeX: mx, safeY: sg.y + 34 });
      const blockedOutside = !play.openShortcut(w, sg) && play.isShortcutClosed(w, mx, sg.y, g.player.r);

      // 2. Move to INNER side (north: y = 1396) cleanly above latch pad & barred gate!
      w.card = 0;
      g.vfx.texts.length = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - mx, e.y - sg.y) > 420);
      Object.assign(g.player, { x: mx, y: sg.y - 72, vx: 0, vy: 0, safeX: mx, safeY: sg.y - 72 });
      g.camX = mx; g.camY = sg.y - 25;
      g._stepPlaying(1 / 60);
      g._render();
      return { v0059_blockedFromOutside: blockedOutside };
    })()
  `);
  await snap("v0059-shortcut-gate");

  const v59Open = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, play = w.map.play;
      const { SHORTCUT_GATES } = await import("/src/world/city-mechanics.js");
      const sg = SHORTCUT_GATES[0];
      const mx = (sg.x1 + sg.x2) * 0.5;
      // Open from inside -> permanent & persisted in save & stays open after falling!
      const openedInside = play.openShortcut(w, sg);
      const passableNow = !play.isShortcutClosed(w, mx, sg.y, g.player.r);
      const persisted = (JSON.parse(localStorage.getItem("starblade_adventure_v1")).shortcuts || []).includes(sg.id);
      // Simulate fall & shrine respawn -> shortcut remains permanently open!
      w._stand();
      const keptAfterDeath = w.save.shortcuts.includes(sg.id) && !play.isShortcutClosed(w, mx, sg.y, g.player.r);
      return { v0059_openedFromInsidePermanent: openedInside && passableNow && persisted && keptAfterDeath };
    })()
  `);

  // === V0060: 20 Hidden Secrets (Breakable Cracked Walls, Rooftop Chests, Side-Alley Coffers) ===
  const v60Prep = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, play = w.map.play;
      const { CITY_SECRETS } = await import("/src/world/city-mechanics.js");
      const { walkable } = await import("/src/world/city.js");
      w.save.secrets = [];
      const count20 = CITY_SECRETS.length === 20;
      const hasAllKinds = ["wall", "roof", "alley"].every(k => CITY_SECRETS.some(s => s.kind === k));
      const allWalkable = CITY_SECRETS.every(s => walkable(s.x, s.y, 20));
      // Frame both sec_h_roof_1 (608, 1396) AND sec_h_wall_1 (608, 1550) in Rain Harbor!
      w.card = 0;
      g.vfx.texts.length = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 610, e.y - 1475) > 480);
      Object.assign(g.player, { x: 642, y: 1474, vx: 0, vy: 0, safeX: 642, safeY: 1474 });
      g.camX = 602; g.camY = 1474;
      g._stepPlaying(1 / 60);
      g._render();
      return { v0060_20SecretsValid: count20 && hasAllKinds && allWalkable };
    })()
  `);
  await snap("v0060-secrets");

  const v60Claim = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, play = w.map.play;
      const { CITY_SECRETS } = await import("/src/world/city-mechanics.js");
      const roofSec = CITY_SECRETS.find(s => s.id === "sec_h_roof_1");
      const wallSec = CITY_SECRETS.find(s => s.id === "sec_h_wall_1");
      const alleySec = CITY_SECRETS.find(s => s.id === "sec_h_alley_1");

      // 1. Roof chest claimed via [G] -> permanent +6 Max HP!
      const hp0 = g.player.maxHp;
      Object.assign(g.player, { x: roofSec.x, y: roofSec.y, vx: 0, vy: 0, safeX: roofSec.x, safeY: roofSec.y });
      g._stepPlaying(1 / 60);
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyG", bubbles: true, cancelable: true }));
      const roofOk = w.save.secrets.includes(roofSec.id) && g.player.maxHp === hp0 + 6;

      // 2. Cracked wall shattered by slash -> permanent speed + 45 shards!
      const spd0 = g.player.speedMult || 1;
      const sh0 = g.meta.data.shards || 0;
      Object.assign(g.player, { x: wallSec.x + 26, y: wallSec.y, vx: 0, vy: 0, safeX: wallSec.x + 26, safeY: wallSec.y });
      g.player.slashSwingTimer = 0.2;
      play._secHitLock = 0;
      g._stepPlaying(1 / 60);
      const wallOk = w.save.secrets.includes(wallSec.id) && g.player.speedMult > spd0 && g.meta.data.shards === sh0 + 45;

      // 3. Alley coffer auto-claimed by stepping close -> permanent +6 Max HP!
      const hp1 = g.player.maxHp;
      Object.assign(g.player, { x: alleySec.x, y: alleySec.y, vx: 0, vy: 0, safeX: alleySec.x, safeY: alleySec.y });
      g._stepPlaying(1 / 60);
      const alleyOk = w.save.secrets.includes(alleySec.id) && g.player.maxHp === hp1 + 6;

      // 4. Persisted in localStorage and survives shrine death respawn!
      const persisted = (JSON.parse(localStorage.getItem("starblade_adventure_v1")).secrets || []).length === 3;
      w._stand();
      const survived = w.save.secrets.length === 3 && g.player.maxHp === hp1 + 6;
      return {
        v0060_roofWallAlleyClaimed: roofOk && wallOk && alleyOk,
        v0060_permanentPersisted: persisted && survived,
      };
    })()
  `);

  const all = { ...v54, ...v54Shop, ...v54Buy, ...v55, ...v56, ...v57, ...v57Unlock, ...v58, ...v58Esc, ...v59, ...v59Open, ...v60Prep, ...v60Claim };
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
