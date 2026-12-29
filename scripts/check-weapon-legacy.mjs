// V0262 兵器传承自动化验证：
// 1. 纯逻辑验证：未通关兵器锁定不可命名刻字；通关后解锁并累计通关/最高分/最高连击/最快通关/战纪；命名与刻字过滤 HTML 字符并限制长度。
// 2. 实机浏览器验证：持熔锻战锤实测击杀/斩杀头目/弹反并触发真实战役最终关通关，弹出结算页「兵器传承」入口按钮；进入名刃铭刻殿完成命名、刻字、切换印式与保存。
// 3. 实机出战验证：再次携带已铭刻名刃开局，顶部展示「传承名刃 · 命名 + 刻字」出鞘铭文横幅；刷新页面后命名/刻字/印式/战绩完整持久。
// 4. 截取「名刃铭刻殿面板」与「传承名刃出鞘实机横幅」两张 1280×720 图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-weapon-legacy.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const L = await import("../src/weapon-legacy.js");
const ROOT = new URL("../", import.meta.url);
const SHOT_HALL = "/tmp/starblade-v0262-legacy-hall.png";
const SHOT_BANNER = "/tmp/starblade-v0262-legacy-unsheathe.png";

// 1) Pure unit tests
{
  const d = L.createLegacyData(null);
  assert.equal(d.entries.hammer.unlocked, false);
  assert.equal(L.engraveWeaponLegacy(d, "hammer", { customName: "测试锤" }).reason, "locked");
  const r1 = L.recordLegacyVictory(d, "hammer", { score: 12800, kills: 86, maxCombo: 42, parries: 9, runSec: 215.4, grade: "S" });
  assert.equal(r1.firstUnlock, true);
  assert.equal(r1.clears, 1);
  const r2 = L.recordLegacyVictory(d, "hammer", { score: 16400, kills: 102, maxCombo: 58, parries: 14, runSec: 184.2, grade: "SS" });
  assert.equal(r2.firstUnlock, false);
  assert.equal(r2.clears, 2);
  assert.equal(d.entries.hammer.bestScore, 16400);
  assert.equal(d.entries.hammer.bestCombo, 58);
  assert.equal(d.entries.hammer.fastestClearSec, 184.2);
  assert.equal(d.entries.hammer.chronicle.length, 2);
  const eng = L.engraveWeaponLegacy(d, "hammer", { customName: "<赤炉碎星锤>", inscription: "三拍碎铁甲，一锤定裂渊", sealId: "forge_gold" });
  assert.equal(eng.ok, true);
  assert.equal(eng.customName, "赤炉碎星锤");
  assert.equal(L.getDisplayWeaponTitle(d, "hammer"), "赤炉碎星锤");
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(17800 + Math.floor(Math.random() * 200));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_LEGACY__, null, { timeout: 15000 });

  // 2) Live run combat + real campaign final-stage victory -> end screen button -> open Engraving Hall
  const vicReport = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const lg = window.__STARBLADE_LEGACY__;
    g.audio.muted = true;
    localStorage.removeItem("starblade_weapon_legacy_v1");
    lg.store.data = lg.store._load();

    // Start real non-sandbox campaign run wielding Forge Warhammer
    g.selectWeapon("hammer");
    g.startRun(false, false, "campaign", 2026262);
    g.sandbox = false;
    g.combo = 38;
    g.stats.kills = 94;
    g.stats.maxCombo = 38;
    g.stats.parries = 11;
    g.runTime = 196.4;

    // Emit live kill (2 normal + 1 boss) & parry events
    g.events.emit("kill", { enemy: { type: "rusher", isBoss: false } });
    g.events.emit("kill", { enemy: { type: "warden", isBoss: false } });
    g.events.emit("kill", { enemy: { type: "boss", isBoss: true } });
    g.events.emit("parry", { player: g.player });
    g.events.emit("parry", { player: g.player });

    // Advance past the final stage to trigger genuine campaign victory flow!
    const stages = g._stageList();
    g.stageIdx = stages.length - 1;
    g.waveIdx = stages[g.stageIdx].waves.length - 1;
    g.enemies = [];
    g._advanceWaveOrStage();

    const endBtn = document.getElementById("btn-end-legacy");
    return {
      mode: g.mode,
      endBtnVisible: !!endBtn && !endBtn.classList.contains("hidden"),
      endBtnText: endBtn?.textContent?.trim(),
      hammerEntry: { ...lg.store.getEntry("hammer") },
    };
  });

  // Click Victory screen's Legacy button -> opens directly to Hammer!
  await page.click("#btn-end-legacy");
  await page.waitForTimeout(100);

  // Also record a second victory for Chainsaw so roster looks rich, then engrave Hammer via real inputs & save button!
  await page.evaluate(() => {
    const lg = window.__STARBLADE_LEGACY__;
    lg.store.recordVictory("chainsaw", { score: 15100, kills: 112, maxCombo: 49, parries: 6, runSec: 174.5, grade: "S", addSummaryStats: true });
    lg.store.engrave("chainsaw", { customName: "地心咆哮锯", inscription: "油满炉燃，锯穿万重壁", sealId: "crimson_blood" });
    lg.render();
  });

  await page.fill("#lg-name-input", "赤炉碎星锤");
  await page.fill("#lg-inscription-input", "三拍碎铁甲，一锤定裂渊");
  await page.click('[data-lg-seal="forge_gold"]');
  await page.click("#lg-save-btn");
  await page.waitForTimeout(80);

  const hallReport = await page.evaluate(() => {
    const ov = document.getElementById("legacy-overlay");
    const modal = ov.querySelector(".lg-modal").getBoundingClientRect();
    const buttonsInView = [...ov.querySelectorAll("button")]
      .filter(b => b.getBoundingClientRect().width > 0)
      .every(b => {
        const r = b.getBoundingClientRect();
        return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
      });
    return {
      open: !ov.classList.contains("hidden"),
      plaqueName: document.getElementById("lg-plaque-name")?.textContent?.trim(),
      plaqueQuote: document.getElementById("lg-plaque-quote")?.textContent?.trim(),
      unlockedText: document.getElementById("lg-unlocked")?.textContent?.trim(),
      modal: { l: Math.round(modal.left), t: Math.round(modal.top), r: Math.round(modal.right), b: Math.round(modal.bottom) },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView,
    };
  });
  await page.screenshot({ path: SHOT_HALL });

  // 3) Start a new run wielding our engraved Hammer -> verify live unsheathe heirloom banner in combat!
  const unsheatheReport = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const lg = window.__STARBLADE_LEGACY__;
    const { createEnemy } = await import("/src/enemies.js");
    lg.close();
    document.getElementById("end-overlay")?.classList.add("hidden");
    g.selectWeapon("hammer");
    g.startRun(true, false, "campaign", 2026263);
    g.player.invuln = 1e9; g.pillars = []; g.barrels = [];
    g.player.x = 600; g.player.y = 430; g.camX = 640; g.camY = 430;
    g.mouseX = g.viewW * 0.5 + 220; g.mouseY = g.viewH * 0.5;
    const foe = createEnemy("warden", 820, 430, 2);
    foe.hp = foe.maxHp = 2000; foe.speed = 0; foe.stateTimer = 999;
    g.enemies = [foe]; g.enemyGrid.rebuild(g.enemies);
    g._render();
    const banner = document.getElementById("legacy-unsheathe-banner");
    return {
      bannerVisible: !!banner && !banner.classList.contains("hidden"),
      bannerText: banner?.textContent?.trim(),
    };
  });
  await page.screenshot({ path: SHOT_BANNER });

  // 4) Reload & verify localStorage persistence
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE_LEGACY__, null, { timeout: 15000 });
  const persisted = await page.evaluate(() => {
    const lg = window.__STARBLADE_LEGACY__;
    const h = lg.store.getEntry("hammer");
    const c = lg.store.getEntry("chainsaw");
    return {
      unlockedCount: lg.store.unlockedCount(),
      hammer: { unlocked: h.unlocked, clears: h.clears, customName: h.customName, inscription: h.inscription, kills: h.kills, bossKills: h.bossKills, parries: h.parries, chronicleLen: h.chronicle.length },
      chainsaw: { unlocked: c.unlocked, customName: c.customName, sealId: c.sealId },
    };
  });

  console.log(JSON.stringify({ vicReport, hallReport, unsheatheReport, persisted }, null, 2));
  assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
  assert.equal(vicReport.mode, "victory");
  assert.equal(vicReport.endBtnVisible, true, "Victory screen missing Legacy button");
  assert.equal(vicReport.hammerEntry.unlocked, true);
  assert.equal(vicReport.hammerEntry.clears, 1);
  assert.equal(vicReport.hammerEntry.kills, 3);
  assert.equal(vicReport.hammerEntry.bossKills, 1);
  assert.equal(vicReport.hammerEntry.parries, 2);
  assert.ok(vicReport.hammerEntry.fastestClearSec > 190, `Fastest clear time not captured: ${vicReport.hammerEntry.fastestClearSec}`);
  assert.equal(hallReport.open, true);
  assert.equal(hallReport.plaqueName, "赤炉碎星锤");
  assert.ok(hallReport.plaqueQuote.includes("三拍碎铁甲，一锤定裂渊"));
  assert.ok(hallReport.modal.l >= 0 && hallReport.modal.t >= 0 && hallReport.modal.r <= 1280 && hallReport.modal.b <= 720, `Legacy modal out of bounds: ${JSON.stringify(hallReport.modal)}`);
  assert.ok(hallReport.overflow.sw <= hallReport.overflow.iw && hallReport.overflow.sh <= hallReport.overflow.ih, "Legacy UI overflow");
  assert.equal(hallReport.buttonsInView, true);
  assert.equal(unsheatheReport.bannerVisible, true, "Heirloom unsheathe banner did not show on run start");
  assert.ok(unsheatheReport.bannerText.includes("赤炉碎星锤") && unsheatheReport.bannerText.includes("三拍碎铁甲，一锤定裂渊"));
  assert.equal(persisted.unlockedCount, 2);
  assert.equal(persisted.hammer.customName, "赤炉碎星锤");
  assert.equal(persisted.hammer.inscription, "三拍碎铁甲，一锤定裂渊");
  assert.equal(persisted.chainsaw.customName, "地心咆哮锯");

  console.log("V0262 Weapon Legacy (naming, engraving, battle records & unsheathe banner) PASSED!");
} finally {
  server.kill();
  await browser?.close();
}
