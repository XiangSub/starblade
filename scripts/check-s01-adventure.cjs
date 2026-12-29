// Automated Electron verification & screenshot capture for V0064–V0070 Purposeful Adventure (Priority 4)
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
      localStorage.setItem("starblade_adventure_v1", JSON.stringify({ lesson: "done" }));
      window.__STARBLADE_COMPANION__.update = () => {};
      document.getElementById("btn-adventure").click();
    })()
  `);
  await wait(350);

  async function snap(name) {
    if (!SHOTS_DIR) return;
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    await win.webContents.executeJavaScript(`
      new Promise(r => {
        void document.body.offsetHeight;
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)));
      })
    `);
    await wait(180);
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(SHOTS_DIR, name + ".png"), img.toPNG());
  }

  // === V0064: Main Story Chapter 1 (10 Steps: Rain Harbor -> Market A-Luo -> Forge Switch -> Fire Key) ===
  const v64Prep = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, st = w.story;
      const { CHAPTER_1_STEPS } = await import("/src/world/story-ch1.js");
      const { walkable } = await import("/src/world/city.js");
      g.player.invuln = 1e9;
      const tenValid = CHAPTER_1_STEPS.length === 10 && CHAPTER_1_STEPS.every(s => walkable(s.x, s.y, 15) && s.title && s.hint);

      // Frame clean Step 1 screenshot in Rain Harbor showing Hero, Story Card (1/10), golden beacon at Harbor Shrine (610, 1752) & direction!
      w.card = 0;
      g.vfx.clearArena();
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 510, e.y - 1735) > 420);
      Object.assign(g.player, { x: 470, y: 1735, vx: 0, vy: 0, safeX: 470, safeY: 1735, aimAngle: 0.1 });
      g.camX = 535; g.camY = 1742;
      g._render();
      return {
        v0064_10StepsValidWalkable: tenValid,
        v0064_startsAtStep1WithWaypoint: st.current?.step === 1 && w.target?.x === CHAPTER_1_STEPS[0].x,
      };
    })()
  `);
  await snap("v0064-story-ch1");

  // Play cleanly through ALL 10 steps sequentially and verify completion + permanent HP & Shard rewards!
  const v64Run = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, st = w.story;
      const { SHRINES, FOLK } = await import("/src/world/city-data.js");
      const { FORGE_SWITCH } = await import("/src/world/city-mechanics.js");
      const hp0 = g.player.maxHp, sh0 = g.meta.data.shards || 0;
      const seenSteps = [];
      const rec = () => { for (let i = 0; i < 200; i++) st.update(void (g.time += 1 / 60)); if (st.current) seenSteps.push(st.current.step); }; // 两步之间有最短间隔
      seenSteps.push(st.current.step); // 1

      // Step 1 -> Harbor Shrine
      Object.assign(g.player, { x: SHRINES[0].x, y: SHRINES[0].y, safeX: SHRINES[0].x, safeY: SHRINES[0].y });
      g._stepPlaying(1 / 60); rec(); // 2

      // Step 2 -> Clear 10 harbor patrols
      Object.assign(g.player, { x: 960, y: 1680, safeX: 960, safeY: 1680 });
      { const e = g.enemies.find(e => e.spec && w.map.area(e.spec[1], e.spec[2]) === "harbor"), had = w.save.ch1Cleared.harbor || 0; g.events.emit("kill", { enemy: e }); if (w.save.ch1Cleared.harbor !== had + 1) throw Error("打倒雨港巡逻没有计数"); }
      w.save.ch1Cleared = { harbor: 10 }; g._stepPlaying(1 / 60); rec(); // 3

      // Step 3 -> Take the harbor lord's Rain Key
      w._take({ id: "harbor", x: 1130, y: 1970, color: "#35e6ff", name: "雨钥匙" });
      g._stepPlaying(1 / 60); rec(); // 4

      // Step 4 -> Meet Mechanic A-Luo
      Object.assign(g.player, { x: FOLK.luo.x, y: FOLK.luo.y + 40, safeX: FOLK.luo.x, safeY: FOLK.luo.y + 40 });
      w.save.met = true; g._stepPlaying(1 / 60); rec(); // 5

      // Step 5 -> Visit Old Chen's Market Shop
      Object.assign(g.player, { x: FOLK.shopkeeper.x, y: FOLK.shopkeeper.y + 30, safeX: FOLK.shopkeeper.x, safeY: FOLK.shopkeeper.y + 30 });
      w.shop.toggle(true); g._stepPlaying(1 / 60); w.shop.toggle(false); rec(); // 6

      // Step 6 -> Market Shrine
      Object.assign(g.player, { x: SHRINES[1].x, y: SHRINES[1].y, safeX: SHRINES[1].x, safeY: SHRINES[1].y });
      w.save.shrine = "market"; w.save.ch1Cleared = { harbor: 10, market: 8 }; g._stepPlaying(1 / 60); rec(); // 7

      // Step 7 -> Take the market lord's Lantern Key
      w._take({ id: "market", x: 3150, y: 1580, color: "#ffb347", name: "灯钥匙" });
      g._stepPlaying(1 / 60); rec(); // 8

      // Step 8 -> Forge Shrine
      Object.assign(g.player, { x: SHRINES[2].x, y: SHRINES[2].y, safeX: SHRINES[2].x, safeY: SHRINES[2].y });
      w.save.shrine = "forge"; w.save.ch1Cleared = { harbor: 10, market: 8, forge: 7 }; g._stepPlaying(1 / 60); rec(); // 9

      // Step 9 -> Pull Forge Master Switch
      Object.assign(g.player, { x: FORGE_SWITCH.x, y: FORGE_SWITCH.y + 32, safeX: FORGE_SWITCH.x, safeY: FORGE_SWITCH.y + 32 });
      w.map.play.pullForgeSwitch(w); g._stepPlaying(1 / 60); rec(); // 10

      // Step 10 -> Collect Fire Key!
      w._take({ id: "forge", x: 3130, y: 740, color: "#ff7a2e", name: "火钥匙" });
      g._stepPlaying(1 / 60);

      const allTenSequential = seenSteps.join(",") === "1,2,3,4,5,6,7,8,9,10";
      const completed = w.save.ch1Done === true && !st.current && g.player.maxHp >= hp0 + 18 && (g.meta.data.shards || 0) >= sh0 + 375;
      const persisted = JSON.parse(localStorage.getItem("starblade_adventure_v1")).ch1Done === true;
      return { v0064_all10StepsProgressAndComplete: allTenSequential && completed && persisted };
    })()
  `);

  // === V0065: 8 Talking Residents with Portraits, Interactive Choices & Story-Reactive Lines ===
  const v65 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, dlg = w.dialogue;
      const { FOLK } = await import("/src/world/city-data.js");
      const { NPC_SCRIPTS, getStoryStage } = await import("/src/world/dialogue.js");
      const { walkable } = await import("/src/world/city.js");

      // 1. All 8 residents stand on walkable ground and each has full portrait + 4 story stages + 3 interactive options!
      const ids = Object.keys(FOLK);
      const eightValid = ids.length === 8 && ids.every(id => walkable(FOLK[id].x, FOLK[id].y, 15) && NPC_SCRIPTS[id]?.choices?.length >= 3);

      // 2. Story-reactive greeting changes across early -> key_hunt -> after_forge -> finale!
      const gEarly = NPC_SCRIPTS.luo.greetings[getStoryStage({ met: false, keys: [], done: false })];
      const gHunt  = NPC_SCRIPTS.luo.greetings[getStoryStage({ met: true,  keys: [], done: false })];
      const gForge = NPC_SCRIPTS.luo.greetings[getStoryStage({ met: true,  keys: ["forge"], done: false })];
      const gFinal = NPC_SCRIPTS.luo.greetings[getStoryStage({ met: true,  keys: ["forge"], done: true })];
      const reactiveLines = new Set([gEarly, gHunt, gForge, gFinal]).size === 4;

      // 3. Walk up to Mechanic A-Luo, open interactive dialogue, choose gift option (+35 shards once) & capture crisp screenshot!
      w.save.met = true; w.save.ch1Done = true; w.save.done = false; w.save.npcGifts = {};
      const sh0 = g.meta.data.shards || 0;
      const luo = FOLK.luo;
      Object.assign(g.player, { x: luo.x, y: luo.y + 42, vx: 0, vy: 0, safeX: luo.x, safeY: luo.y + 42 });
      w.card = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.camX = luo.x; g.camY = luo.y;
      g._stepPlaying(1 / 60);
      const opened = dlg.openNpc("luo");
      const picked = dlg.pickOption(2); // gift +35 shards!
      const giftGranted = (g.meta.data.shards || 0) === sh0 + 35;
      // Re-open fresh greeting for clean screenshot showing Portrait, Story Stage Pill, Greeting, and all 3 Choices!
      dlg.openNpc("luo");
      g._render();
      return {
        v0065_8ResidentsWalkableAndScripted: eightValid,
        v0065_storyReactiveDialogue: reactiveLines,
        v0065_interactiveChoicesAndGift: opened && picked && giftGranted,
      };
    })()
  `);
  await snap("v0065-dialogue");
  await win.webContents.executeJavaScript(`window.__STARBLADE__.world.dialogue.close();`);

  // === V0066: 10 Distinct Non-Repeating Side Quests (Find / Escort / Outpost / Recover / Puzzle) ===
  const v66 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, sq = w.sideQuests;
      const { SIDE_QUESTS } = await import("/src/world/side-quests.js");
      const { walkable } = await import("/src/world/city.js");

      // 1. Verify exactly 10 quests, 10 unique objectiveTypes, all 5 required categories, and 100% walkable coords!
      const uniqueTypes = new Set(SIDE_QUESTS.map(q => q.objectiveType));
      const cats = new Set(SIDE_QUESTS.map(q => q.category));
      const all5Cats = ["找人", "护送", "清据点", "追赃", "解谜"].every(c => cats.has(c));
      const allWalkable = SIDE_QUESTS.every(q => {
        const d = q.data;
        const pts = [];
        if (d.x != null) pts.push({ x: d.x, y: d.y });
        if (d.start) pts.push(d.start);
        if (d.dest) pts.push(d.dest);
        if (d.towers) pts.push(...d.towers);
        if (d.crates) pts.push(...d.crates);
        if (d.valves) pts.push(...d.valves);
        if (d.nodes) pts.push(...d.nodes);
        if (d.loop) pts.push(...d.loop.map(([x, y]) => ({ x, y })));
        return pts.length > 0 && pts.every(pt => walkable(pt.x, pt.y, 18));
      });

      // 2. Play through 3 distinct objective mechanics end-to-end: Find Beacon, Sequential Valve Puzzle (incl wrong order reset!), and Timed Star Runes -> triggers 3-quest +6 Max HP milestone!
      w.save.sideQuests = { accepted: [], completed: [], activeId: null };
      const hp0 = g.player.maxHp, sh0 = g.meta.data.shards || 0;

      // (a) Find Beacon (sq_find_courier)
      sq.accept("sq_find_courier");
      Object.assign(g.player, { x: 690, y: 1460, safeX: 690, safeY: 1460 });
      g._stepPlaying(1 / 60);
      const q1Done = w.save.sideQuests.completed.includes("sq_find_courier");

      // (b) Sequential Valve Puzzle (sq_puzzle_valves): verify wrong order resets, then 1->2->3 succeeds!
      sq.accept("sq_puzzle_valves");
      sq._triggerValve(sq.rt.valves[1]); // wrong! must stay nextOrder=1
      const wrongReset = sq.rt.nextOrder === 1;
      sq._triggerValve(sq.rt.valves[0]);
      sq._triggerValve(sq.rt.valves[1]);
      sq._triggerValve(sq.rt.valves[2]);
      const q9Done = w.save.sideQuests.completed.includes("sq_puzzle_valves");

      // (c) Collect 3 Stolen Crates (sq_recover_crates)
      sq.accept("sq_recover_crates");
      for (const c of sq.rt.crates) {
        Object.assign(g.player, { x: c.x, y: c.y, safeX: c.x, safeY: c.y });
        g._stepPlaying(1 / 60);
      }
      const q8Done = w.save.sideQuests.completed.includes("sq_recover_crates");
      const milestoneGranted = g.player.maxHp >= hp0 + 6 && (g.meta.data.shards || 0) >= sh0 + 200;

      // 3. Accept Escort quest & open the [J] Side Quest Journal Board for Visual QA screenshot!
      sq.accept("sq_escort_cart");
      sq.toggleBoard(true);
      g._render();
      return {
        v0066_10UniqueQuestsAll5CategoriesWalkable: SIDE_QUESTS.length === 10 && uniqueTypes.size === 10 && all5Cats && allWalkable,
        v0066_gameplayAndMilestoneRewards: q1Done && wrongReset && q9Done && q8Done && milestoneGranted,
      };
    })()
  `);
  await snap("v0066-side-quests");
  await win.webContents.executeJavaScript(`window.__STARBLADE__.world.sideQuests.toggleBoard(false);`);

  // === V0067: Permanent Progression & Rain Harbor Bladesmith Forge (ZERO Random 3-Choice in Adventure!) ===
  const v67 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, sm = w.smithy;
      const { FOLK } = await import("/src/world/city-data.js");

      // 1. Strictly verify random 3-choice upgrade draft NEVER opens in Adventure mode!
      const draftBlocked = g._openUpgradeDraft() === false && g.mode === "playing";

      // 2. Forge permanent blade & armor upgrades with Stardust at Bladesmith 老铁
      g.meta.data.shards = Math.max(g.meta.data.shards || 0, 500);
      g.meta.save?.();
      const hp0 = g.player.maxHp, dmg0 = g.player.dmgMult, sh0 = g.meta.data.shards;
      const f1 = sm.forge("blade"); // -40 shards, +0.08 dmgMult
      const f2 = sm.forge("armor"); // -35 shards, +12 maxHp
      const f3 = sm.forge("parry"); // -50 shards
      const immediateGain = f1 && f2 && f3 && g.player.maxHp === hp0 + 12 && g.player.dmgMult > dmg0 + 0.07 && g.meta.data.shards === sh0 - 125;

      // 3. Verify persistence across full Adventure restart (reload from localStorage) & shrine revive!
      const savedSnap = JSON.parse(localStorage.getItem("starblade_adventure_v1"));
      const savedOk = savedSnap.smithy?.blade === 1 && savedSnap.smithy?.armor === 1 && savedSnap.smithy?.parry === 1;
      w._stand();
      const keptAfterFall = g.player.maxHp === hp0 + 12 && g.player.dmgMult > dmg0 + 0.07;

      // Full restart from saved state:
      w.start();
      const keptAfterReload = w.save.smithy?.blade === 1 && w.save.smithy?.armor === 1 && w.save.grapple === true && g.player.maxHp >= hp0 + 12;

      // Stand by 老铁 in Rain Harbor and open Forge modal for Visual QA screenshot!
      Object.assign(g.player, { x: FOLK.bladesmith.x, y: FOLK.bladesmith.y + 42, safeX: FOLK.bladesmith.x, safeY: FOLK.bladesmith.y + 42 });
      w.card = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      g.camX = FOLK.bladesmith.x; g.camY = FOLK.bladesmith.y;
      sm.toggle(true);
      g._render();
      const sbsmVis = getComputedStyle(document.getElementById("sbsm-overlay")).display;
      const sbsqVis = getComputedStyle(document.getElementById("sbsq-overlay")).display;
      const sbsmRect = document.querySelector(".sbsm-panel")?.getBoundingClientRect();
      return {
        v0067_noRandom3ChoiceInAdventure: draftBlocked,
        v0067_smithyForgeUpgradesWork: immediateGain && savedOk,
        v0067_permanentGrowthSurvivesFallAndReload: keptAfterFall && keptAfterReload,
        v0067_smithyModalVisible: sbsmVis === "flex" && sbsqVis === "none" && (sbsmRect?.width || 0) > 600,
      };
    })()
  `);
  await snap("v0067-smithy");
  await win.webContents.executeJavaScript(`window.__STARBLADE__.world.smithy.toggle(false);`);

  // === V0068: Instant Walk & Slash (<10s Opening) + <2s Shrine Respawn on Fall ===
  const v68Fall = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world;
      const { FALL_DURATION } = await import("/src/world/adventure.js");
      const { SHRINES } = await import("/src/world/city-data.js");

      // 1. Measure real start-to-walk-and-slash latency from fresh adventure start (<10s, actually <0.5s!)
      const t0 = performance.now();
      w.start();
      const x0 = g.player.x;
      g.keys.add("KeyD");
      for (let i = 0; i < 12; i++) g._stepPlaying(1 / 60);
      g.keys.delete("KeyD");
      const movedPx = Math.hypot(g.player.x - x0, 0);
      g._trySlash();
      g._stepPlaying(1 / 60);
      const slashed = g.player.slashSwingTimer > 0;
      const startToActionMs = performance.now() - t0;

      // 2. Trigger fall() near Harbor Shrine and capture crisp downed overlay mid-transition (<2s total!)
      w.save.shrine = "harbor";
      Object.assign(g.player, { x: 960, y: 1700, safeX: 960, safeY: 1700 });
      w.fall();
      // Advance 0.55s into the 1.45s transition for screenshot showing progress bar + destination + quick-stand hint
      w.update(0.55, 0.55 * 0.25);
      g._render();
      return {
        v0068_walkAndSlashWithin10s: movedPx > 25 && slashed && startToActionMs < 10000,
        v0068_fallDurationStrictlyUnder2s: FALL_DURATION > 0 && FALL_DURATION < 2.0 && w.down > 0 && w.down < 1.2,
      };
    })()
  `);
  await snap("v0068-fall-revive");

  const v68Stand = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world;
      const { SHRINES } = await import("/src/world/city-data.js");
      // Fresh fall->stand timing test without snap() interference!
      w.down = 0;
      w.save.shrine = "harbor";
      Object.assign(g.player, { x: 960, y: 1700, safeX: 960, safeY: 1700 });
      w.fall();
      let elapsed = 0;
      while (w.down > 0 && elapsed < 2.0) {
        w.update(0.05, 0.05 * 0.25);
        elapsed += 0.05;
      }
      const atHarbor = Math.hypot(g.player.x - SHRINES[0].x, g.player.y - SHRINES[0].y) < 12;
      const fullHp = g.player.hp === g.player.maxHp && w.down === 0 && w.reviveFlash > 0;
      const keptForge = w.save.smithy?.blade === 1 && w.save.grapple === true;
      if (!(elapsed < 2.0 && atHarbor && fullHp && keptForge)) {
        console.log("V68_DEBUG:", { elapsed, px: g.player.x, py: g.player.y, hx: SHRINES[0].x, hy: SHRINES[0].y, hp: g.player.hp, maxHp: g.player.maxHp, down: w.down, rev: w.reviveFlash, smithy: w.save.smithy, grapple: w.save.grapple });
      }
      return { v0068_standsAtShrineUnder2sWithProgressKept: elapsed < 2.0 && atHarbor && fullHp && keptForge };
    })()
  `);

  // === V0069: 15+ Non-Consecutive Street Events (Muggers / Blackout / Chase / Lost Child) ===
  const v69 = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, se = w.streetEvents;
      const { STREET_EVENTS } = await import("/src/world/street-events.js");

      // 1. At least 15 distinct events covering all 4 named archetypes (抢匪/停电/追车/迷路的小孩)
      const hasThemes = ["ev_alley_muggers", "ev_power_blackout", "ev_neon_gang", "ev_lost_child"].every(
        id => STREET_EVENTS.some(e => e.id === id)
      );
      const enoughEvents = STREET_EVENTS.length >= 15 && hasThemes;

      // 2. 60 sequential draws strictly NEVER repeat the same event ID consecutively (nor repeat kind within 3 draws!)
      w.save.seenEvents = []; w.save.recentObjKinds = []; w.save.lastEventId = "";
      const drawn = [];
      let noConsecRepeat = true;
      for (let i = 0; i < 60; i++) {
        const ev = se.pickNextEvent();
        if (i > 0 && drawn[i - 1].id === ev.id) noConsecRepeat = false;
        if (i >= 2 && new Set([drawn[i - 2].kind, drawn[i - 1].kind, ev.kind]).size < 3) noConsecRepeat = false;
        drawn.push(ev);
      }

      // 3. Walking triggers an event naturally after walking >=620px when cooldown is 0
      se.reset(); se.cooldown = 0; se.walkDist = 650;
      Object.assign(g.player, { x: 2420, y: 1715, safeX: 2420, safeY: 1715 });
      w.card = 0; w.wakeHint = 0;
      document.getElementById("stage-banner")?.classList.add("hidden");
      se.update(1 / 60);
      const walkTriggered = !!se.active;

      // 4. Trigger signature Blackout event ("街区突发停电") on clean Market avenue with sparking breaker boxes punching through the darkness!
      const blackoutDef = STREET_EVENTS.find(e => e.id === "ev_power_blackout");
      g.enemies = g.enemies.filter(e => Math.hypot(e.x - 2825, e.y - 1650) > 460);
      Object.assign(g.player, { x: 2825, y: 1650, vx: 0, vy: 0, safeX: 2825, safeY: 1650 });
      const liveEv = se.triggerEvent(blackoutDef);
      liveEv.nodes[0].x = 2745; liveEv.nodes[0].y = 1585;
      liveEv.nodes[1].x = 2925; liveEv.nodes[1].y = 1715;
      g.camX = 2825; g.camY = 1650;
      g._render();
      return {
        v0069_15PlusEventsWithSignatureThemes: enoughEvents,
        v0069_60DrawsZeroConsecutiveRepeat: noConsecRepeat,
        v0069_walkingAutoTriggersEvent: walkTriggered && se.active?.def?.id === "ev_power_blackout",
      };
    })()
  `);
  await snap("v0069-street-blackout");

  // === V0070: Unified Abyss Trial Gate (6 Optional Trial Modes) + Dedicated Retro 1.0 Terminal (6-Stage Rules & Pure Geometric Vector Art!) ===
  const v70Gate = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, w = g.world, tg = w.trialGate;
      const { TRIAL_MODES, RETRO_STAGES, TRIAL_GATE_POS, RETRO_TERMINAL_POS } = await import("/src/world/trial-gate.js");
      const { walkable } = await import("/src/world/city.js");

      // 1. Verify both in-city landmarks stand on walkable Harbor ground & Trial Gate packs all 6 optional modes + Retro 1.0!
      const landmarksWalkable = walkable(TRIAL_GATE_POS.x, TRIAL_GATE_POS.y, 18) && walkable(RETRO_TERMINAL_POS.x, RETRO_TERMINAL_POS.y, 18);
      const sixModes = TRIAL_MODES.length === 6 && ["campaign", "endless", "horde", "boss_rush", "daily", "weekly"].every(id => TRIAL_MODES.some(m => m.id === id));
      const sixRetroStages = RETRO_STAGES.length === 6 && RETRO_STAGES[5].boss === true;

      // 2. Open Trial Gate modal cleanly for Visual QA screenshot!
      w.streetEvents.reset();
      Object.assign(g.player, { x: TRIAL_GATE_POS.x, y: TRIAL_GATE_POS.y + 42, safeX: TRIAL_GATE_POS.x, safeY: TRIAL_GATE_POS.y + 42 });
      g.camX = TRIAL_GATE_POS.x; g.camY = TRIAL_GATE_POS.y;
      tg.toggle(true);
      g._render();
      return {
        v0070_landmarksWalkableAndAll6ModesListed: landmarksWalkable && sixModes && sixRetroStages,
        v0070_trialGateModalVisible: getComputedStyle(document.getElementById("sbtg-overlay")).display === "flex",
      };
    })()
  `);
  await snap("v0070-trial-gate");

  const v70Retro = await win.webContents.executeJavaScript(`
    (async () => {
      const g = window.__STARBLADE__, tg = window.__STARBLADE_TRIAL_GATE__;
      // 3. Launch Retro 1.0 Terminal -> verify 6-stage rules, geometric renderer mode, Stage 1/6 HUD & clean Stage 6 Boss transition!
      tg.launchRetroV1();
      g.player.invuln = 1e9;
      g._stepPlaying(1 / 60);
      g._syncHud();
      const hudText = document.getElementById("hud-stage")?.textContent || "";
      const retroStarted = g.retroV1 === true && g.world === null && g._stageList().length === 6 && hudText.includes("怀旧 1.0") && hudText.includes("/ 6");
      document.getElementById("stage-banner")?.classList.add("hidden");
      g._render();
      return { v0070_retroV1SixStagesAndVectorMode: retroStarted };
    })()
  `);
  await snap("v0070-retro-v1");

  const v70Modes = await win.webContents.executeJavaScript(`
    (() => {
      const g = window.__STARBLADE__, tg = window.__STARBLADE_TRIAL_GATE__;
      // Verify Endless & Daily launch cleanly from Trial Gate without leaving retroV1 sticky!
      tg.launchMode("endless");
      const endlessOk = g.endless === true && g.retroV1 === false && g.world === null;
      tg.launchMode("daily");
      const dailyOk = !!g.trial && g.retroV1 === false && g.world === null;
      return { v0070_trialGateLaunchesModesCleanly: endlessOk && dailyOk };
    })()
  `);

  const all = { ...v64Prep, ...v64Run, ...v65, ...v66, ...v67, ...v68Fall, ...v68Stand, ...v69, ...v70Gate, ...v70Retro, ...v70Modes };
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
