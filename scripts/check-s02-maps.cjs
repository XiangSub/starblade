// Automated Electron verification & screenshot capture for V0151–V0160 New Maps Features (V0157 Three Faces per Map, V0159 Objective Rotation & 30 Events)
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
      localStorage.setItem("starblade_adventure_v1", JSON.stringify({ keys: ["harbor", "market", "forge", "ice"], seals: [], met: true, map: "metro", been: ["city"] }));
      window.__STARBLADE_COMPANION__.update = () => {};
      document.getElementById("btn-adventure").click();
    })()
  `);
  await wait(400);

  async function snap(name) {
    if (!SHOTS_DIR) return;
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    await win.webContents.executeJavaScript(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
    await wait(90);
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(SHOTS_DIR, name + ".png"), img.toPNG());
  }

  // === V0157: Three Faces Per Map (first / aftermath / night -> distinct enemies, shortcuts, bounties, lighting, auto-rotate on revisit!) ===
  const v157First = await win.webContents.executeJavaScript(`
    (() => {
      const g = window.__STARBLADE__, w = g.world, ph = w.phases;
      g.player.invuln = 1e9;
      const firstId = ph.phase.id;
      const firstTypes = [...new Set(g.enemies.filter(e => e.post && !e.isLord).map(e => e.type))].sort().join(",");
      w.card = 1.65;
      g.vfx.clearArena();
      document.getElementById("stage-banner")?.classList.add("hidden");
      const sh = w.map.shrines[0];
      Object.assign(g.player, { x: sh.x, y: sh.y + 68, vx: 0, vy: 0, safeX: sh.x, safeY: sh.y + 68 });
      g.camX = sh.x; g.camY = sh.y + 52;
      g._render();
      return { firstId, firstTypes, firstPads: ph.shortcutPads.length };
    })()
  `);
  await snap("v0157-metro-first");

  const v157Aftermath = await win.webContents.executeJavaScript(`
    (() => {
      const g = window.__STARBLADE__, w = g.world, ph = w.phases;
      // Simulate clearing Metro seal and returning -> automatically enters "aftermath"!
      w.save.seals = ["metro"];
      w._load(w.map, w.map.shrines[0]);
      const afterId = ph.phase.id;
      const afterTypes = [...new Set(g.enemies.filter(e => e.post && !e.isLord).map(e => e.type))].sort().join(",");
      const afterPads = ph.shortcutPads.length;
      const afterBounties = ph.bountyNodes.length;
      w.card = 1.65;
      g.vfx.clearArena();
      document.getElementById("stage-banner")?.classList.add("hidden");
      const sh = w.map.shrines[0];
      Object.assign(g.player, { x: sh.x, y: sh.y + 68, vx: 0, vy: 0, safeX: sh.x, safeY: sh.y + 68 });
      g.camX = sh.x; g.camY = sh.y + 52;
      g._render();
      return { afterId, afterTypes, afterPads, afterBounties };
    })()
  `);
  await snap("v0157-metro-aftermath");

  const v157Night = await win.webContents.executeJavaScript(`
    (() => {
      const g = window.__STARBLADE__, w = g.world, ph = w.phases;
      // Return to Metro a 3rd time -> automatically rotates to "night" (never repeating aftermath)!
      w._load(w.map, w.map.shrines[0]);
      const nightId = ph.phase.id;
      const nightTypes = [...new Set(g.enemies.filter(e => e.post && !e.isLord).map(e => e.type))].sort().join(",");
      const nightPads = ph.shortcutPads.length;
      const nightBounties = ph.bountyNodes.length;
      // Claim night bounty nodes -> grants permanent dmg + 75 shards & persists!
      const dmg0 = g.player.dmgMult, sh0 = g.meta.data.shards || 0;
      for (const nd of ph.bountyNodes) {
        Object.assign(g.player, { x: nd.x, y: nd.y, vx: 0, vy: 0, safeX: nd.x, safeY: nd.y });
        g._stepPlaying(1 / 60);
      }
      const nightBountyDone = g.player.dmgMult > dmg0 && (g.meta.data.shards || 0) === sh0 + 75 && !!w.save.phaseBounties["metro:night"];
      // Re-position cleanly south of shrine 0 with clear VFX for crisp Midnight screenshot!
      w.card = 1.65;
      g.vfx.clearArena();
      document.getElementById("stage-banner")?.classList.add("hidden");
      const sh = w.map.shrines[0];
      Object.assign(g.player, { x: sh.x, y: sh.y + 68, vx: 0, vy: 0, safeX: sh.x, safeY: sh.y + 68, aimAngle: Math.PI * 0.5 });
      g.camX = sh.x; g.camY = sh.y + 52;
      g._render();
      return { nightId, nightTypes, nightPads, nightBounties, nightBountyDone };
    })()
  `);
  await snap("v0157-metro-night");

  // === V0159: Objective Rotation (3 Consecutive Tasks Never Repeat Kind) & 30 Street Events (Unseen-First Priority!) ===
  const v159 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, se = w.streetEvents;
      const { STREET_EVENTS, OBJECTIVE_KINDS } = await import("/src/world/street-events.js");
      const { city } = await import("/src/world/city.js");

      // 1. Switch back to Abyss City & reset seen/recent event history
      w.save.seenEvents = [];
      w.save.recentObjKinds = [];
      w.save.ch1Done = true;
      w._load(city, { x: 860, y: 1715 });
      w.phases.enterMap(city, "first");
      g.player.invuln = 1e9;

      // 2. Pick 30 events sequentially -> verify ZERO repeats within any window of 3 consecutive tasks AND all 30 unique unseen events appear in first 30 picks!
      const picked = [];
      for (let i = 0; i < 30; i++) picked.push(se.pickNextEvent());
      let noThreeRepeat = true;
      for (let i = 0; i <= picked.length - 3; i++) {
        const set3 = new Set([picked[i].kind, picked[i + 1].kind, picked[i + 2].kind]);
        if (set3.size < 3) noThreeRepeat = false;
      }
      const uniqueFirst30 = new Set(picked.map(e => e.id)).size === 30;

      // 3. Trigger a live interactive Recover Street Event right beside hero in Rain Harbor for visual QA screenshot + verify completion reward!
      w.save.seenEvents = ["ev_lost_child"];
      w.save.recentObjKinds = ["rescue"];
      const evDef = STREET_EVENTS.find(e => e.id === "ev_stolen_cargo");
      w.card = 0;
      g.vfx.clearArena();
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 860, e.y - 1715) > 460);
      Object.assign(g.player, { x: 860, y: 1715, vx: 0, vy: 0, safeX: 860, safeY: 1715 });
      const liveEv = se.triggerEvent(evDef);
      // Place the 2 recover cargo nodes cleanly on Harbor promenade right next to hero so both markers & HUD tracker are crystal clear!
      liveEv.x = 940; liveEv.y = 1715;
      liveEv.nodes[0].x = 965; liveEv.nodes[0].y = 1690;
      liveEv.nodes[1].x = 1045; liveEv.nodes[1].y = 1745;
      g.camX = 935; g.camY = 1715;
      g._render();
      return {
        v0159_30Events6Kinds: STREET_EVENTS.length === 30 && OBJECTIVE_KINDS.length === 6,
        v0159_noRepeatIn3Consecutive: noThreeRepeat,
        v0159_unseenFirstAll30: uniqueFirst30,
      };
    })()
  `);
  await snap("v0159-street-event");

  const v159Finish = await win.webContents.executeJavaScript(`
    (() => {
      const g = window.__STARBLADE__, w = g.world, se = w.streetEvents;
      const sh0 = g.meta.data.shards || 0;
      for (const nd of se.active.nodes) {
        Object.assign(g.player, { x: nd.x, y: nd.y, vx: 0, vy: 0, safeX: nd.x, safeY: nd.y });
        g._stepPlaying(1 / 60);
      }
      return { v0159_eventCompletesAndRewards: !se.active && (g.meta.data.shards || 0) === sh0 + 45 };
    })()
  `);

  const results = {
    v0157_threeDistinctPhasesAutoRotate: v157First.firstId === "first" && v157Aftermath.afterId === "aftermath" && v157Night.nightId === "night",
    v0157_distinctEnemyRosters: v157First.firstTypes !== v157Aftermath.afterTypes && v157Aftermath.afterTypes !== v157Night.nightTypes,
    v0157_shortcutsAndBountiesPerPhase: v157First.firstPads === 0 && v157Aftermath.afterPads >= 2 && v157Aftermath.afterBounties >= 2 && v157Night.nightPads >= 2 && v157Night.nightBounties >= 2,
    v0157_bountyRewardPersists: v157Night.nightBountyDone === true,
    ...v159,
    ...v159Finish,
  };
  console.log(JSON.stringify(results, null, 2));
  assert(errors.length === 0, "Console errors: " + errors.join(" | "));
  for (const [k, v] of Object.entries(results)) assert(v === true, `${k} was ${v}`);
  srv.close();
  app.quit();
}).catch(err => {
  console.error(err);
  app.quit();
  process.exit(1);
});
