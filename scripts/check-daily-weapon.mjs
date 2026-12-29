// V0267 每日兵器自动化验证：
// 1. 纯逻辑确定性：同一天多次生成完全一致（兵器/三槽部件/规则/种子完全相同）；连续 14 天生成具备多样性且每天固定覆盖刃/柄/芯三槽。
// 2. 面板 UI 验证：1280×720 居中零溢出，展示当日日期、种子、指定兵器、今日规则与三槽部件卡。
// 3. 实机出击与通关验证：自动切换至当日兵器并装载三槽部件与今日规则；三轮通关发放每日首通 +180 ✦ 与熔铸材料，结算后自动恢复玩家原兵器，刷新后战绩完整保留。
// 4. 截取「每日兵器试炼面板」与「每日兵器实机战斗」两张 1280×720 图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-daily-weapon.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const DW = await import("../src/daily-weapon.js");
const ROOT = new URL("../", import.meta.url);
const SHOT_UI = "/tmp/starblade-v0267-daily-weapon-ui.png";
const SHOT_COMBAT = "/tmp/starblade-v0267-daily-weapon-combat.png";

// 1) Pure determinism & multi-day variety checks
{
  const a1 = DW.buildDailyWeaponSpec("2026-12-28");
  const a2 = DW.buildDailyWeaponSpec("2026-12-28");
  assert.deepEqual(
    { seed: a1.seed, w: a1.weaponId, p: a1.partIds, r: a1.ruleId, b: a1.bossType },
    { seed: a2.seed, w: a2.weaponId, p: a2.partIds, r: a2.ruleId, b: a2.bossType },
    "Same date must produce identical weapon, parts, rule & seed"
  );
  assert.deepEqual(a1.parts.map(p => p.slot), ["blade", "grip", "core"]);

  const weaponsSeen = new Set();
  const rulesSeen = new Set();
  for (let i = 0; i < 14; i++) {
    const dt = new Date(Date.UTC(2026, 11, 28 + i));
    const key = dt.toISOString().slice(0, 10);
    const sp = DW.buildDailyWeaponSpec(key);
    assert.deepEqual(sp.parts.map(p => p.slot), ["blade", "grip", "core"]);
    weaponsSeen.add(sp.weaponId);
    rulesSeen.add(sp.ruleId);
  }
  assert.ok(weaponsSeen.size >= 5, `14-day weapon variety too low: ${weaponsSeen.size}`);
  assert.ok(rulesSeen.size >= 3, `14-day rule variety too low: ${rulesSeen.size}`);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(17900 + Math.floor(Math.random() * 200));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_DAILY_WEAPON__, null, { timeout: 15000 });

  // 2) Open Daily Weapon briefing for fixed date 2026-12-28 -> verify 1280x720 zero overflow + screenshot!
  const uiReport = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const dw = window.__STARBLADE_DAILY_WEAPON__;
    g.audio.muted = true;
    localStorage.removeItem("starblade_daily_weapon_v1");
    dw.records = dw._loadRecords();
    const spec = dw.open("2026-12-28");
    const ov = document.getElementById("dw-overlay");
    const modal = ov.querySelector(".dw-modal").getBoundingClientRect();
    const buttonsInView = [...ov.querySelectorAll("button")]
      .filter(b => b.getBoundingClientRect().width > 0)
      .every(b => {
        const r = b.getBoundingClientRect();
        return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
      });
    return {
      open: !ov.classList.contains("hidden"),
      spec: { dateKey: spec.dateKey, weaponId: spec.weaponId, partIds: spec.partIds, ruleId: spec.ruleId },
      partCards: ov.querySelectorAll("[data-dw-part]").length,
      modal: { l: Math.round(modal.left), t: Math.round(modal.top), r: Math.round(modal.right), b: Math.round(modal.bottom) },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView,
    };
  });
  await page.waitForTimeout(80);
  await page.screenshot({ path: SHOT_UI });

  // 3) Launch run for 2026-12-28 -> verify weapon/parts/rule applied + screenshot -> clear all 3 rounds!
  const combatStage = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const dw = window.__STARBLADE_DAILY_WEAPON__;
    g.selectWeapon("katana");
    const { spec } = dw.start("2026-12-28");
    g.player.invuln = 1e9;
    g._render();
    return {
      activeWeapon: g.weapon.id,
      expectedWeapon: spec.weaponId,
      appliedParts: g.player.foundryParts || [],
      expectedParts: spec.partIds,
      ruleId: spec.ruleId,
      hudShown: !!document.getElementById("dw-hud")?.classList.contains("show"),
      hudText: document.getElementById("dw-hud")?.textContent?.trim(),
    };
  });
  await page.screenshot({ path: SHOT_COMBAT });

  const clearReport = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const dw = window.__STARBLADE_DAILY_WEAPON__;
    const shardsBefore = g.meta.data.shards;
    for (let r = 1; r <= 3; r++) {
      let guard = 0;
      while (g.enemies.length > 0 && guard++ < 6) {
        for (const e of g.enemies.slice()) { e.hp = 1; g._killEnemy(e); }
      }
      g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 });
      if (r < 3) g.events.emit("step", { dt: 0.9, realDt: 0.9 });
    }
    return {
      victory: dw.state.victory,
      restoredWeapon: g.weapon.id,
      shardsDelta: g.meta.data.shards - shardsBefore,
      todayRec: dw.records.byDate["2026-12-28"],
      totalClears: dw.records.totalClears,
    };
  });

  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE_DAILY_WEAPON__, null, { timeout: 15000 });
  const persisted = await page.evaluate(() => {
    const dw = window.__STARBLADE_DAILY_WEAPON__;
    return { totalClears: dw.records.totalClears, rec: dw.records.byDate["2026-12-28"] };
  });

  console.log(JSON.stringify({ uiReport, combatStage, clearReport, persisted }, null, 2));
  assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
  assert.equal(uiReport.open, true);
  assert.equal(uiReport.partCards, 3);
  assert.ok(uiReport.modal.l >= 0 && uiReport.modal.t >= 0 && uiReport.modal.r <= 1280 && uiReport.modal.b <= 720);
  assert.ok(uiReport.overflow.sw <= uiReport.overflow.iw && uiReport.overflow.sh <= uiReport.overflow.ih);
  assert.equal(uiReport.buttonsInView, true);
  assert.equal(combatStage.activeWeapon, combatStage.expectedWeapon);
  assert.deepEqual(combatStage.appliedParts, combatStage.expectedParts);
  assert.equal(combatStage.hudShown, true);
  assert.equal(clearReport.victory, true);
  assert.equal(clearReport.restoredWeapon, "katana", "Player's original weapon must be restored after Daily Weapon run");
  assert.ok(clearReport.shardsDelta >= 180, `Daily first-clear bonus missing: ${clearReport.shardsDelta}`);
  assert.equal(persisted.totalClears, 1);
  assert.equal(persisted.rec.cleared, true);

  console.log("V0267 Daily Weapon deterministic mode verification PASSED!");
} finally {
  server.kill();
  await browser?.close();
}
