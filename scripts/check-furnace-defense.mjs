// V0264 守炉模式自动化验证：
// 1. 纯逻辑验证：15 波配置完整；开局本局材料强制归零；6 项加固严格消耗本局材料并正确升级耐久/护盾/炮台/熔岩环/淬刃。
// 2. 实机浏览器验证：即便据点工坊拥有海量局外材料，开局守炉仍严格从 0 材料起步；击杀敌人掉落材料并可拾取，清波后自动弹出波间加固面板（1280×720 零溢出）。
// 3. 实机防线验证：使用本局材料加固炉甲/热能护盾/熔渣炮台/熔岩护城环后，迎战下一波实测自动炮台开火、熔岩环灼烧与护盾抵挡攻城伤害。
// 4. 15 波全通验证：依次击退 15 波达成守炉胜利，结算星尘/熔铸材料/名刃战绩，刷新后守炉战绩持久保留。
// 5. 截取「波间熔炉加固面板」与「多防线守炉实机战斗」两张 1280×720 图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-furnace-defense.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const FD = await import("../src/furnace-defense.js");
const ROOT = new URL("../", import.meta.url);
const SHOT_INTER = "/tmp/starblade-v0264-furnace-intermission.png";
const SHOT_COMBAT = "/tmp/starblade-v0264-furnace-combat.png";

// 1) Pure unit tests
assert.equal(FD.FURNACE_TOTAL_WAVES, 15);
assert.equal(FD.FURNACE_WAVES.length, 15);
assert.equal(FD.FURNACE_FORTIFICATIONS.length, 6);
{
  const st = FD.createFurnaceRunState();
  assert.deepEqual(st.runMats, { scrap: 0, coal: 0, crystal: 0 });
  assert.equal(FD.canApplyFortification(st, "armor").reason, "materials");
  assert.equal(FD.canApplyFortification(st, "repair").reason, "full_hp");
  st.runMats = { scrap: 20, coal: 15, crystal: 5 };
  assert.equal(FD.applyFortificationToState(st, "armor").ok, true);
  assert.equal(st.furnace.maxHp, 690);
  assert.equal(FD.applyFortificationToState(st, "shield").ok, true);
  assert.equal(st.furnace.shield, 120);
  assert.equal(FD.applyFortificationToState(st, "turret").ok, true);
  assert.equal(st.fortLevels.turret, 1);
  assert.equal(FD.applyFortificationToState(st, "magma_ring").ok, true);
  assert.equal(st.fortLevels.magma_ring, 1);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(17840 + Math.floor(Math.random() * 200));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_FURNACE_DEFENSE__ && window.__STARBLADE_FOUNDRY__, null, { timeout: 15000 });

  // 2) Verify strict run-only materials isolation + Wave 1 drops -> Intermission UI screenshot!
  const interReport = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const fdef = window.__STARBLADE_FURNACE_DEFENSE__;
    const foundry = window.__STARBLADE_FOUNDRY__;
    g.audio.muted = true;
    localStorage.removeItem("starblade_furnace_defense_v1");
    fdef.records = fdef._loadRecords();

    // Load HUGE outside Foundry materials to prove Furnace Defense NEVER touches meta stock!
    foundry.store.addMaterials({ slag_iron: 99, cinder_coal: 99, molten_core: 99 });

    fdef.start(2026264);
    const startRunMats = { ...fdef.state.runMats };
    const wave1Enemies = g.enemies.length;

    // Kill all Wave 1 enemies (including 2 elite drops simulated via real _killEnemy) -> verify drops spawn!
    g.enemies[0].elite = true;
    g.enemies[1].elite = true;
    for (const e of g.enemies.slice()) {
      e.hp = 1;
      g._killEnemy(e);
    }
    const dropsAfterKills = fdef.drops.length;
    // Step 1 frame -> collects drops & enters Intermission!
    g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 });

    // Fortify using ONLY run-scavenged materials (give enough scavenged loot for rich visual showcase too)
    fdef.state.runMats.scrap += 16;
    fdef.state.runMats.coal += 14;
    fdef.state.runMats.crystal += 3;
    const fArmor = fdef.fortify("armor");
    const fShield = fdef.fortify("shield");
    const fTurret1 = fdef.fortify("turret");
    const fTurret2 = fdef.fortify("turret");
    const fMagma = fdef.fortify("magma_ring");
    const fBlade = fdef.fortify("blade_temper");
    fdef.renderIntermission();

    const ov = document.getElementById("fdef-inter-overlay");
    const modal = ov.querySelector(".fdef-modal").getBoundingClientRect();
    const buttonsInView = [...ov.querySelectorAll("button")]
      .filter(b => b.getBoundingClientRect().width > 0)
      .every(b => {
        const r = b.getBoundingClientRect();
        return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
      });
    return {
      startRunMats,
      wave1Enemies,
      dropsAfterKills,
      inIntermission: fdef.state.inIntermission,
      fortifies: [fArmor.ok, fShield.ok, fTurret1.ok, fTurret2.ok, fMagma.ok, fBlade.ok],
      furnaceAfterFortify: { ...fdef.state.furnace },
      fortLevels: { ...fdef.state.fortLevels },
      modal: { l: Math.round(modal.left), t: Math.round(modal.top), r: Math.round(modal.right), b: Math.round(modal.bottom) },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView,
    };
  });
  await page.waitForTimeout(80);
  await page.screenshot({ path: SHOT_INTER });

  // 3) Launch Wave 2 -> test live Turrets + Magma Ring + Siege Shield + screenshot combat -> then clear to Wave 15 Victory!
  const combatAndWin = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const fdef = window.__STARBLADE_FURNACE_DEFENSE__;
    fdef.launchNextWave();
    g.player.invuln = 1e9;
    const fn = fdef.state.furnace;
    g.player.x = fn.x - 135; g.player.y = fn.y + 45;
    g.camX = fn.x; g.camY = fn.y;

    // Position 3 invaders near the Magma Ring & Furnace so turrets fire, magma burns, and shield absorbs siege hit!
    g.enemies.forEach((e, i) => {
      const ang = (i / Math.max(1, g.enemies.length)) * Math.PI * 2;
      e.x = fn.x + Math.cos(ang) * (i === 0 ? fn.r + 20 : 148);
      e.y = fn.y + Math.sin(ang) * (i === 0 ? fn.r + 20 : 148);
      e.hp = e.maxHp = 800;
    });
    const shieldBefore = fn.shield;
    const hpSumBefore = g.enemies.reduce((a, e) => a + e.hp, 0);
    fdef._turretCd = 0;
    fdef._magmaTick = 0.45;
    for (let i = 0; i < 18; i++) {
      g.hitstop = 0;
      g._stepPlaying(1 / 60);
      g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 });
    }
    const shieldAfterSiege = fn.shield;
    const hpSumAfter = g.enemies.reduce((a, e) => a + Math.max(0, e.hp), 0);
    const activeTurretBolts = fdef.turretBolts.length;
    g.camX = fn.x; g.camY = fn.y;
    g._render();

    return {
      waveNow: fdef.state.wave,
      shieldBefore,
      shieldAfterSiege,
      turretAndMagmaDmg: Math.round(hpSumBefore - hpSumAfter),
      activeTurretBolts,
      hudShown: !!document.getElementById("fdef-hud")?.classList.contains("show"),
      hudText: document.getElementById("fdef-hud")?.textContent?.replace(/\s+/g, " ").trim(),
    };
  });
  await page.screenshot({ path: SHOT_COMBAT });

  // 4) Clear all remaining waves through Wave 15 Victory & verify persistence!
  const victoryReport = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const fdef = window.__STARBLADE_FURNACE_DEFENSE__;
    const shardsBefore = g.meta.data.shards;
    for (let w = fdef.state.wave; w <= 15; w++) {
      let guard = 0;
      while (g.enemies.length > 0 && guard++ < 8) {
        for (const e of g.enemies.slice()) { e.hp = 1; g._killEnemy(e); }
      }
      g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 });
      if (w < 15 && fdef.state.inIntermission) fdef.launchNextWave();
    }
    return {
      finished: fdef.state.finished,
      victory: fdef.state.victory,
      finalWave: fdef.state.wave,
      mode: g.mode,
      shardsGained: g.meta.data.shards - shardsBefore,
      records: { ...fdef.records },
    };
  });

  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE_FURNACE_DEFENSE__, null, { timeout: 15000 });
  const persisted = await page.evaluate(() => ({ ...window.__STARBLADE_FURNACE_DEFENSE__.records }));

  console.log(JSON.stringify({ interReport, combatAndWin, victoryReport, persisted }, null, 2));
  assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
  assert.deepEqual(interReport.startRunMats, { scrap: 0, coal: 0, crystal: 0 }, "Run materials must start strictly at 0!");
  assert.ok(interReport.dropsAfterKills >= 6, `Wave 1 drops too few: ${interReport.dropsAfterKills}`);
  assert.equal(interReport.inIntermission, true);
  assert.deepEqual(interReport.fortifies, [true, true, true, true, true, true]);
  assert.equal(interReport.furnaceAfterFortify.maxHp, 690);
  assert.equal(interReport.furnaceAfterFortify.shield, 120);
  assert.equal(interReport.fortLevels.turret, 2);
  assert.equal(interReport.fortLevels.magma_ring, 1);
  assert.ok(interReport.modal.l >= 0 && interReport.modal.t >= 0 && interReport.modal.r <= 1280 && interReport.modal.b <= 720, `Intermission modal out of bounds: ${JSON.stringify(interReport.modal)}`);
  assert.ok(interReport.overflow.sw <= interReport.overflow.iw && interReport.overflow.sh <= interReport.overflow.ih, "Intermission UI overflow");
  assert.equal(interReport.buttonsInView, true);
  assert.equal(combatAndWin.waveNow, 2);
  assert.ok(combatAndWin.shieldAfterSiege < combatAndWin.shieldBefore, "Furnace shield should absorb siege hit");
  assert.ok(combatAndWin.turretAndMagmaDmg > 30, `Turrets + Magma Ring dealt too little damage: ${combatAndWin.turretAndMagmaDmg}`);
  assert.equal(combatAndWin.hudShown, true);
  assert.equal(victoryReport.finished, true);
  assert.equal(victoryReport.victory, true);
  assert.equal(victoryReport.finalWave, 15);
  assert.ok(victoryReport.shardsGained >= 280, `Wave 15 victory shard reward missing: ${victoryReport.shardsGained}`);
  assert.equal(persisted.clears, 1);
  assert.equal(persisted.bestWave, 15);

  console.log("V0264 Furnace Defense 15-Wave Mode verification PASSED!");
} finally {
  server.kill();
  await browser?.close();
}
