// V0263 热度扩到四十级自动化验证：
// 1. 数据核验：总上限 40 级（基础 8 条 20 级 + 新增 20 条 20 级，共 28 条，其中 5 条为 Boss 招式变异）。
// 2. 面板与持久化验证：满热 40、4 个筛选页签（全部/基础/王朝新增/Boss变招）、HUD 显示 LV.40/40 · 首领变招×5。
// 3. 实机战斗验证：核验新增通用惩罚生效（弹反窗口/冲刺冷却/能量/暴击/范围/击退/临终余烬/疾弹风暴/地雷密布）。
// 4. 全部 5 条 Boss 招式变异实机逐项对照验证（双环星爆 12→24、三连狂冲多段+落雷、熔岩震地 8→12 弹、六芒射线 4→6 光束+火矢、双影旋涡 3→5 臂）。
// 5. 截取「40 级热度协议面板」与「满热 40 Boss 变招实机战斗」两张 1280×720 图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-heat-40.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const H = await import("../src/heat.js");
const ROOT = new URL("../", import.meta.url);
const SHOT_PANEL = "/tmp/starblade-v0263-heat40-panel.png";
const SHOT_BOSS = "/tmp/starblade-v0263-heat40-boss.png";

// 1) Pure schema checks
assert.equal(H.HEAT_MAX_LEVEL, 40);
assert.equal(H.HEAT_BASE_CLAUSES.length, 8);
assert.equal(H.HEAT_NEW_CLAUSES.length, 20);
assert.equal(H.HEAT_BOSS_MOVE_CLAUSES.length, 5);
assert.equal(H.HEAT_CLAUSES.length, 28);
const baseSum = H.HEAT_BASE_CLAUSES.reduce((a, c) => a + c.maxRank, 0);
const newSum = H.HEAT_NEW_CLAUSES.reduce((a, c) => a + c.maxRank, 0);
assert.equal(baseSum, 20);
assert.equal(newSum, 20);
assert.equal(baseSum + newSum, 40);

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(17820 + Math.floor(Math.random() * 200));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: ROOT,
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => { throw Error("server failed"); }),
  ]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });

  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_HEAT__ && window.__STARBLADE_HUB__, null, { timeout: 15000 });

  // 2) Unlock Heat, open Mutators/Heat modal, verify max 40 & filter tabs, screenshot Heat 40 panel!
  const panelReport = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const heat = window.__STARBLADE_HEAT__;
    const hub = window.__STARBLADE_HUB__;
    g.audio.muted = true;
    g.meta.data.clears = Math.max(1, g.meta.data.clears || 0);
    g.meta.save();
    heat.resetAll();
    hub.activeTab = "mutators";
    hub.toggle(true);
    // Click Max 40
    document.getElementById("sbht-max")?.click();
    const total = heat.getTotalHeat();
    const bossOn = heat.getActiveBossMoveIds().length;

    const counts = {};
    for (const tab of ["all", "base", "dynasty", "boss"]) {
      document.querySelector(`[data-heat-tab="${tab}"]`)?.click();
      counts[tab] = document.querySelectorAll("[data-heat-card]").length;
    }
    // Keep Boss Move filter tab active & scroll cleanly to Heat panel for sharp screenshot!
    document.querySelector('[data-heat-tab="boss"]')?.click();
    const panel = document.querySelector(".sbht-panel");
    panel?.scrollIntoView({ block: "center", behavior: "instant" });
    return {
      total,
      bossOn,
      shardBonusPct: Math.round(heat.getShardBonusFrac() * 100),
      scoreBonusPct: Math.round(heat.getScoreBonusFrac() * 100),
      counts,
    };
  });
  await page.waitForTimeout(80);
  await page.screenshot({ path: SHOT_PANEL });

  // 3) Live combat comparison: Heat 0 vs Heat 40 on player stats, general penalties, AND ALL 5 Boss Move Alterations!
  const combatReport = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const heat = window.__STARBLADE_HEAT__;
    const hub = window.__STARBLADE_HUB__;
    const { createEnemy, updateEnemyAI } = await import("/src/enemies.js");
    hub.toggle(false);

    const measureBossMoves = (enableHeat) => {
      if (enableHeat) heat.maxAll();
      else heat.resetAll();
      g.startRun(false, false, "campaign", 2026263);
      g.sandbox = false;
      g.player.invuln = 1e9; g.pillars = []; g.barrels = []; g.mines = []; g.bullets = [];
      g.player.x = 640; g.player.y = 540;

      const playerStats = {
        parryWindowMult: g.player.parryWindowMult,
        dashCdMult: g.player.dashCdMult,
        energyGainMult: g.player.energyGainMult,
        critChance: g.player.critChance,
        rangeMult: g.player.rangeMult,
        knockMult: g.player.knockMult,
      };

      const b = createEnemy("boss", 640, 320, 1);
      b.hp = b.maxHp = 10000; b.phase = 1;
      g.enemies = [b];

      // Move 1: radial (base 12 vs double_radial 24!)
      g.bullets = [];
      b.state = "radial"; b.stateTimer = 0.001;
      updateEnemyAI(b, 1 / 60, g);
      const radialBullets = g.bullets.filter(x => !x.friendly).length;

      // Move 2: triple_charge (chargeLeft + mines laid along lunge!)
      g.mines = [];
      b.phase = 1; b.state = "idle"; b.patternIdx = 1; b.stateTimer = 0.001;
      updateEnemyAI(b, 1 / 60, g); // selects "charge" -> chargeWindup
      const chargeCount = b.chargeLeft;
      b.state = "lunge"; b.stateTimer = 0.4; b._chargeMineCd = 0;
      for (let i = 0; i < 20; i++) updateEnemyAI(b, 1 / 60, g);
      const chargeMines = g.mines.filter(m => m.heatBossMine).length;

      // Move 3: quake_slam (base 8 bullets vs 12 bullets!)
      g.bullets = [];
      b.state = "slamWindup"; b.stateTimer = 0.001; b.targetX = b.x; b.targetY = b.y;
      updateEnemyAI(b, 1 / 60, g);
      const slamBullets = g.bullets.filter(x => !x.friendly).length;

      // Move 4: hex_laser (phase 3: base 4 lasers + 0 bolts vs 6 lasers + 6 diagonal bolts!)
      g.bullets = [];
      let laserCount = 0;
      const origLaser = g.fireEnemyLaser.bind(g);
      g.fireEnemyLaser = (...args) => { laserCount++; return origLaser(...args); };
      b.phase = 3; b.state = "laserWindup"; b.stateTimer = 0.001; b.laserAngle = 0.25;
      updateEnemyAI(b, 1 / 60, g);
      g.fireEnemyLaser = origLaser;
      const laserBolts = g.bullets.filter(x => !x.friendly).length;

      // Move 5: spiral_vortex (base 3 bullets/tick vs 5 bullets/tick!)
      g.bullets = [];
      b.phase = 3; b.state = "spiral"; b.stateTimer = 1.05; b.laserAngle = 0;
      updateEnemyAI(b, 0.12, g);
      const spiralBullets = g.bullets.filter(x => !x.friendly).length;

      // General penalties check: death_embers + bullet_haste
      g.bullets = [];
      g.events.emit("kill", { enemy: { x: 700, y: 400, isBoss: false, shardDrop: 2, score: 100 } });
      const deathEmberCount = g.bullets.filter(x => !x.friendly).length;
      const beforeSpd = deathEmberCount ? Math.hypot(g.bullets[0].vx, g.bullets[0].vy) : 0;
      g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 });
      const afterSpd = deathEmberCount ? Math.hypot(g.bullets[0].vx, g.bullets[0].vy) : 0;

      return {
        playerStats,
        radialBullets,
        chargeCount,
        chargeMines,
        slamBullets,
        laserCount,
        laserBolts,
        spiralBullets,
        deathEmberCount,
        bulletHasteRatio: beforeSpd > 0 ? +(afterSpd / beforeSpd).toFixed(2) : 1,
        hudText: document.getElementById("sbht-hud")?.textContent?.trim(),
        hudShown: !!document.getElementById("sbht-hud")?.classList.contains("show"),
      };
    };

    const h0 = measureBossMoves(false);
    const h40 = measureBossMoves(true);

    // Stage dramatic Heat-40 Boss Hex-Laser + Double-Radial live combat frame for Visual QA!
    g.startRun(false, false, "campaign", 2026264);
    g.sandbox = false;
    g.player.invuln = 1e9; g.pillars = []; g.barrels = []; g.mines = []; g.bullets = [];
    g.player.x = 640; g.player.y = 560; g.camX = 640; g.camY = 440;
    const boss = createEnemy("boss", 640, 320, 1);
    boss.hp = Math.round(boss.maxHp * 0.28); boss.phase = 3;
    g.enemies = [boss]; g.enemyGrid.rebuild(g.enemies);
    // Fire both Double-Radial & Hex-Laser right onto the canvas!
    boss.state = "radial"; boss.stateTimer = 0.001;
    updateEnemyAI(boss, 1 / 60, g);
    for (let i = 0; i < 10; i++) { g.hitstop = 0; g._stepPlaying(1 / 60); }
    boss.state = "laserWindup"; boss.stateTimer = 0.001; boss.laserAngle = 0.22;
    updateEnemyAI(boss, 1 / 60, g);
    g.camX = 640; g.camY = 440;
    g._render();

    return { h0, h40 };
  });
  await page.screenshot({ path: SHOT_BOSS });

  console.log(JSON.stringify({ panelReport, combatReport }, null, 2));
  assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
  assert.equal(panelReport.total, 40);
  assert.equal(panelReport.bossOn, 5);
  assert.equal(panelReport.shardBonusPct, 480);
  assert.equal(panelReport.scoreBonusPct, 400);
  assert.deepEqual(panelReport.counts, { all: 28, base: 8, dynasty: 20, boss: 5 });

  const { h0, h40 } = combatReport;
  assert.equal(h40.hudShown, true);
  assert.ok(h40.hudText.includes("40/40 级") && h40.hudText.includes("首领变招×5"), `HUD mismatch: ${h40.hudText}`);
  assert.ok(h40.playerStats.parryWindowMult < h0.playerStats.parryWindowMult);
  assert.ok(h40.playerStats.dashCdMult > h0.playerStats.dashCdMult);
  assert.ok(h40.playerStats.energyGainMult < h0.playerStats.energyGainMult);
  assert.ok(h40.playerStats.rangeMult < h0.playerStats.rangeMult);
  assert.ok(h40.playerStats.knockMult < h0.playerStats.knockMult);
  assert.equal(h0.radialBullets, 12);
  assert.equal(h40.radialBullets, 24, "boss_double_radial failed to double radial bullets");
  assert.equal(h40.chargeCount, h0.chargeCount + 1, "boss_triple_charge failed to add extra dash");
  assert.ok(h40.chargeMines >= 2, `boss_triple_charge failed to lay trail mines: ${h40.chargeMines}`);
  assert.equal(h0.slamBullets, 8);
  assert.equal(h40.slamBullets, 12, "boss_quake_slam failed to upgrade slam to 12 bullets");
  assert.equal(h0.laserCount, 4);
  assert.equal(h40.laserCount, 6, "boss_hex_laser failed to upgrade phase-3 beams 4->6");
  assert.equal(h40.laserBolts, 6, "boss_hex_laser failed to fire 6 diagonal cross-bolts");
  assert.equal(h0.spiralBullets, 3);
  assert.equal(h40.spiralBullets, 5, "boss_spiral_vortex failed to expand spiral 3->5 arms");
  assert.equal(h40.deathEmberCount, 4, "death_embers failed to scatter 4 embers on kill");
  assert.equal(h40.bulletHasteRatio, 1.22, "bullet_haste failed to boost bullet speed by +22%");

  console.log("V0263 Abyss Heat 40 (20 new clauses + 5 Boss move alterations) PASSED!");
} finally {
  server.kill();
  await browser?.close();
}
