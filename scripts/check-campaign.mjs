// V0091 快速回归：将战役回归拆分为 5 组独立隔离上下文并行执行，60 秒内完成全量回归。
// 用法（需安装 Chrome 与 /tmp/starblade-qa 的 playwright-core）：
//   NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-campaign.mjs
// 可选参数：--group <1..5>（仅跑指定分组） | --serial（串行调试）
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { checkReplay } from "./check-replay.mjs";
import { checkTrial } from "./check-trial.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");

async function openIsolatedPage(browser, url, width) {
  const context = await browser.newContext({ viewport: { width, height: Math.round(width * 9 / 16) } });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("console", msg => {
    if (msg.type() === "error") errors.push(msg.location().url + " " + msg.text());
  });
  page.on("pageerror", error => {
    console.error(error);
    errors.push(error.message);
  });
  page.on("response", res => {
    if (!res.ok()) errors.push(`${res.status()} ${res.url()}`);
  });
  await page.goto(url);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(async () => {
    const { droneStore } = await import("/src/companion.js");
    if (!droneStore.equip("none")) throw Error("Cannot isolate combat from drone damage");
  });
  return { context, page, errors };
}

// === Group 1: 帧容错、工坊持久化、注册表完整性、6 兵器连招与靶场帧率 ===
async function group1MetaRegistryWeapons(page, width) {
  await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const render = g._render, logger = console.error;
    const fault = new Error("single-frame recovery probe");
    let recovered = false, logged = false;
    try {
      console.error = (...args) => {
        if (args[1]?.error === fault) logged = true;
        else logger(...args);
      };
      g._render = () => {
        if (!logged) throw fault;
        render.call(g);
        recovered = true;
      };
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
      if (!logged || !recovered || g.frameErrorCount !== 1 || g.lastFrameError?.error !== fault)
        throw Error("Frame recovery failed");
    } finally {
      console.error = logger;
      g._render = render;
    }
  });
  await page.click("#btn-armory");
  await page.click('[data-talent="vitality"]');
  await page.click('[data-weapon="lance"]');
  await page.click('[data-diff="hard"]');
  await page.click("#btn-armory-close");
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  assert.deepEqual(await page.evaluate(() => {
    const g = window.__STARBLADE__;
    return [g.weapon.id, g.difficulty.id, g.meta.getTalentRank("vitality")];
  }), ["lance", "hard", 1]);
  await page.click("#btn-armory");
  await page.click('[data-diff="normal"]');
  await page.click("#btn-armory-close");
  await page.evaluate(async () => {
    const { registry, catalog } = await import("/src/registry.js");
    const { createEnemy, createStageTerrain, updateEnemyAI } = await import("/src/enemies.js");
    const { getWeapon } = await import("/src/weapons.js");
    const g = window.__STARBLADE__;
    for (const w of registry.weapons.all) if (getWeapon(w.id) !== w) throw Error(w.id);
    for (const def of [...registry.enemies.all, ...registry.bosses.all]) {
      const e = createEnemy(def.id, g.player.x + 100, g.player.y);
      if (!(e.hp > 0 && e.r > 0 && e.type === def.id && def.size > 0)) throw Error(def.id);
      e.stateTimer = 0;
      updateEnemyAI(e, 0.01, g);
      if (def.id === "rusher" && e.state !== "windup") throw Error("Rusher AI");
    }
    for (const layout of registry.terrain.all) {
      const terrain = createStageTerrain(layout.id, 1440, 860);
      if (!terrain.pillars.length && !terrain.barrels.length) throw Error(layout.id);
    }
    let caught = false;
    try { catalog([{ id: "a" }, { id: "a" }]); } catch { caught = true; }
    if (!caught) throw Error("Duplicate ID accepted");
  });
  for (const id of ["chakram", "gauntlets", "lance", "scythe", "daggers", "katana"]) {
    await page.click("#btn-armory");
    await page.click('[data-weapon="' + id + '"]');
    await page.click("#btn-sandbox");
    assert.equal(await page.evaluate(() => {
      const g = window.__STARBLADE__;
      for (let i = 0; i < g.weapon.comboLen; i++) {
        g.player.slashCd = 0;
        g._trySlash();
      }
      return g.player.comboStep === 0 && g.weapon.id;
    }), id);
    if (id !== "katana") await page.evaluate(() => window.__STARBLADE__.returnToTitle());
  }
  const fps = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const frame = () => new Promise(requestAnimationFrame);
    for (let i = 0; i < 15; i++) await frame();
    const start = await frame(), time = g.runTime;
    for (let i = 0; i < 90; i++) await frame();
    if (g.runTime <= time) throw Error("Simulation stopped");
    return 91000 / (await frame() - start);
  });
  return `Weapon combos, registry, frame recovery & Sandbox ${width}x${Math.round(width * 9 / 16)} FPS ${fps.toFixed(1)} OK`;
}

// === Group 2: 弹反、掩体遮挡、破防终结、连锁击杀、油桶连爆、20 强化与 6 共鸣 ===
async function group2CombatAndSynergies(page) {
  return page.evaluate(async () => {
    const g = window.__STARBLADE__;
    g.selectWeapon("katana");
    g.startRun(true);
    const { createEnemy } = await import("/src/enemies.js");
    const check = (condition, message) => { if (!condition) throw Error(message); };
    const key = code => {
      for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code }));
    };
    const frame = () => { g._stepPlaying(1 / 60); g._render(); };
    const p = g.player;
    const boss = createEnemy("boss", p.x + 110, p.y, 1);
    g.enemies = [boss];
    p.parryCd = 0;
    p.vx = p.vy = 0;
    g.barrels = [];
    g.pillars = [];
    g.bullets = [];
    g.hitstop = 0;
    boss.state = "lunge";
    key("KeyE");
    frame();
    check(p.parryCd === 0 && boss.staggerTimer > 0, "Parry / instant reset");
    const hp = boss.hp;
    g.pillars = [{ x: p.x + 55, y: p.y, r: 22, hitFlash: 0 }];
    key("KeyX");
    for (let i = 0; i < 12; i++) frame();
    check(boss.hp === hp, "Finisher passed through cover");
    g.pillars = [];
    key("KeyX");
    frame();
    check(boss.hp > 0 && boss.hp < hp && boss.finisherUsed, "Boss finisher");
    const after = boss.hp;
    key("KeyX");
    for (let i = 0; i < 12; i++) frame();
    check(boss.hp === after, "Double finisher");
    const elite = createEnemy("warden", p.x + 65, p.y, 2, { elite: true });
    g.enemies = [elite];
    p.aimAngle = 0;
    for (let i = 0; i < 3; i++) {
      p.slashCd = 0;
      g._trySlash();
    }
    check(elite.breakDuration > 0 && elite.hp > 0, "Heavy guard break");
    key("KeyX");
    for (let i = 0; i < 6; i++) frame();
    check(!g.enemies.includes(elite), "Buffered elite execution");
    for (const mod of ["lightning", "frost", "comet"]) {
      const before = g.stats.kills;
      p.mods[mod] = 2;
      p.comboStep = 2;
      p.comboReset = 0.6;
      p.slashCd = 0;
      p.aimAngle = 0;
      g.enemies = Array.from({ length: 4 }, (_, i) =>
        createEnemy("rusher", p.x + 60, p.y + i * 5, 0.3));
      const { withRandom } = await import("/src/rng.js");
      if (mod === "comet") withRandom(() => 0.5, () => g._trySlash());
      else g._trySlash();
      check(g.stats.kills === before + 4 && !g.enemies.length, mod + " multi-kill");
      p.mods[mod] = 0;
    }
    g.barrels = [0, 40, 80].map(dx => ({ x: p.x + dx, y: p.y, r: 19, hp: 20 }));
    g.detonateBarrel(g.barrels[0]);
    check(!g.barrels.length, "Barrel chain");
    const { UPGRADES, SYNERGIES } = await import("/src/upgrades.js");
    for (const card of UPGRADES) {
      g.currentDraft = [card];
      g.pickUpgrade(0);
    }
    check(SYNERGIES.every(syn => p.synergies.has(syn.id)), "Missing synergy");
    check(g.meta.data.achievements.synergy_1, "Missing achievement");
    g.enemies = Array.from({ length: 12 }, (_, i) =>
      createEnemy("rusher", p.x + 50, p.y + i * 3, 1));
    p.slashCd = 0;
    p.comboReset = 0.5;
    p.comboStep = 2;
    p.aimAngle = 0;
    g._trySlash();
    frame();
    check(!g.enemies.length, "Combined proc chain");
    return "Parry, cover, finishers, multi-kills, barrels, all 20 upgrades & 6 synergies OK";
  });
}

// === Group 3: 十关完整战役、双子血条、重随选卡、16:9 视口零溢出与无尽继承 ===
async function group3CampaignAndEndless(page) {
  const res = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const { STAGES } = await import("/src/enemies.js");
    const check = (condition, message) => { if (!condition) throw Error(message); };
    const layout = () => {
      const root = document.documentElement;
      check(root.scrollWidth <= innerWidth && root.scrollHeight <= innerHeight, "Viewport overflow");
      for (const el of document.querySelectorAll("button, canvas")) {
        const r = el.getBoundingClientRect();
        if (r.width && r.height) check(r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 &&
          r.bottom <= innerHeight + 1, "Outside viewport " + (el.id || el.className));
      }
    };
    g.returnToTitle();
    layout();
    document.querySelector("#btn-start").click();
    let waves = 0;
    for (let i = 0; i < STAGES.length; i++) {
      const stage = STAGES[i];
      for (let j = 0; j < stage.waves.length; j++) {
        check(g.mode === "playing" && g.stageIdx === i && g.waveIdx === j && g.enemies.length, stage.name);
        g._stepPlaying(1 / 60);
        g._render();
        layout();
        if (i === 4) {
          const twins = g.enemies.filter(e => e.isTwinBoss);
          check(twins.length === 2, "Twin encounter");
          g.damageEnemy(twins[0], 1e6, false, 0, 0);
          g._syncHud();
          check(parseFloat(document.querySelector("#boss-fill").style.width) <= 50,
            "Twin health inflated after kill");
        }
        for (let pass = 0; pass < 2; pass++) {
          for (const e of [...g.enemies]) if (e.hp > 0) g.damageEnemy(e, 1e6, false, 0, 0);
        }
        check(!g.enemies.length && g.waveDelay > 0, "Clear " + stage.name);
        g.hitstop = 0;
        g.waveDelay = 0.001;
        g._stepPlaying(1 / 60);
        waves++;
      }
      if (i < STAGES.length - 1) {
        check(g.mode === "upgrade" && g.currentDraft.length === 3, "Draft " + stage.name);
        if (i === 0) {
          const old = g.currentDraft.map(card => card.id);
          document.querySelector("#btn-reroll").click();
          check(g.rerollsLeft === 0 && g.currentDraft.every(card => !old.includes(card.id)), "Reroll");
        }
        layout();
        document.querySelector("#upgrade-cards button").click();
      }
    }
    check(g.mode === "victory", "Victory");
    layout();
    const summary = g._buildSummary().stage;
    const relics = g.player.relics.length;
    document.querySelector("#btn-endless").click();
    g._stepPlaying(1 / 60);
    check(g.endless && g.player.relics.length === relics && g.enemies.length, "Endless carry-over");
    g._syncHud();
    const hud = document.querySelector("#hud-stage").textContent;
    check(summary.includes(STAGES.length + "/" + STAGES.length) && /\b1$/.test(hud),
      "Stage labels " + summary + " " + hud);
    return { stages: STAGES.length, waves, summary, hud };
  });
  return `Campaign ${res.stages} stages (${res.waves} waves), layout & Endless carry-over OK (${res.hud})`;
}

// === Group 4: 每日试炼、靶场练习、六兵器反击、战斗事件总线、Boss Rush 与狂潮路由 ===
async function group4TrialEventsAndModes(page) {
  await checkTrial(page);
  await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const names = ["start", "wave", "hit", "kill", "parry", "dodge", "hurt", "pick", "clear"];
    const seen = [];
    const off = names.map(name => g.events.on(name, () => seen.push(name)));
    g.startRun(false);
    g.damagePlayer(1, 0, 0);
    g.spawnBullet(g.player.x, g.player.y, 0, 0, 1);
    g._tryParry();
    g._triggerPerfectDodge();
    g.damageEnemy(g.enemies[0], 1e6, false, 0, 0);
    g.enemies = [];
    g.waveIdx = 1;
    g._advanceWaveOrStage();
    g.pickUpgrade(0);
    if (!names.every(name => seen.includes(name))) throw Error("Missing events " + seen);
    off.forEach(fn => fn());
    const length = seen.length;
    const rush = window.__STARBLADE_BOSSRUSH__, horde = window.__STARBLADE_HORDE__;
    rush.start();
    g.enemies = [];
    g._advanceWaveOrStage();
    g.pickUpgrade(0);
    if (rush.roundIdx !== 1 || g.stageIdx !== 0 || !g.enemies.length) throw Error("Rush routing");
    horde.start();
    if (rush.active || !horde.active) throw Error("Horde routing");
    g.startRun(false);
    if (horde.active || seen.length !== length) throw Error("Run reset / unsubscribe");
  });
  return "Daily trial, 6 weapon ripostes, 9 combat events, unsubscribe, Boss Rush & Horde OK";
}

// === Group 5: 120Hz 固定步长与 60/120/144Hz 跨刷新率确定性回放 ===
async function group5DeterministicReplay(page) {
  await checkReplay(page);
  return "Deterministic 60/120/144 Hz replay, seed sensitivity & interpolation OK";
}

export const CAMPAIGN_GROUPS = [
  { id: 1, name: "meta-registry-weapons", fn: group1MetaRegistryWeapons },
  { id: 2, name: "combat-mechanics-synergies", fn: group2CombatAndSynergies },
  { id: 3, name: "campaign-10stages-endless", fn: group3CampaignAndEndless },
  { id: 4, name: "trial-events-modes", fn: group4TrialEventsAndModes },
  { id: 5, name: "deterministic-replay", fn: group5DeterministicReplay },
];

async function runGroup(browser, url, width, group) {
  const t0 = performance.now();
  const { context, page, errors } = await openIsolatedPage(browser, url, width);
  try {
    const summary = await group.fn(page, width);
    assert.deepEqual(errors, [], `Group ${group.id} (${group.name}) errors: ${errors.join(" | ")}`);
    const ms = Math.round(performance.now() - t0);
    return { id: group.id, name: group.name, ms, summary };
  } finally {
    await context.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const serial = args.includes("--serial");
  const gIdx = args.indexOf("--group");
  const selectedIds = gIdx >= 0 && args[gIdx + 1]
    ? args[gIdx + 1].split(",").map(Number).filter(n => n >= 1 && n <= 5)
    : CAMPAIGN_GROUPS.map(g => g.id);
  const groups = CAMPAIGN_GROUPS.filter(g => selectedIds.includes(g.id));
  assert.ok(groups.length > 0, "No valid groups selected (use --group 1..5)");

  const wallStart = performance.now();
  const port = process.env.PORT || String(14731 + Math.floor(Math.random() * 400));
  const server = spawn(process.execPath, ["server.mjs"], {
    cwd: new URL("../", import.meta.url),
    env: { ...process.env, PORT: port, NO_OPEN: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  let browser;
  try {
    await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(() => { throw Error("Server failed to start. Try another PORT."); }),
    ]);
    const url = "http://127.0.0.1:" + port;
    const width = Number(process.env.WIDTH || 1280);
    browser = await chromium.launch({ channel: "chrome", headless: true });

    let results;
    if (serial) {
      results = [];
      for (const grp of groups) results.push(await runGroup(browser, url, width, grp));
    } else {
      results = await Promise.all(groups.map(grp => runGroup(browser, url, width, grp)));
    }
    const wallSec = (performance.now() - wallStart) / 1000;
    for (const r of results.sort((a, b) => a.id - b.id)) {
      console.log(`[Group ${r.id}/5 · ${r.name}] (${(r.ms / 1000).toFixed(2)}s) ${r.summary}`);
    }
    console.log(`Campaign regression (${groups.length} groups, ${serial ? "serial" : "parallel"}) PASSED in ${wallSec.toFixed(2)}s`);
    if (!serial && groups.length === 5) {
      assert.ok(wallSec < 60, `Parallel 5-group regression exceeded 60s budget: ${wallSec.toFixed(2)}s`);
    }
  } finally {
    server.kill();
    await browser?.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
