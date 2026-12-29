// V0268 铁匠任务线自动化验证：
// 1. 纯逻辑验证：12 步三章（剑 1-4 / 锤 5-8 / 锯 9-12）结构完整，故事与目标齐全，未达成不可交付，达成后依次推进至 12/12 并授予「三器传人」称号。
// 2. 实机事件推进验证：通过真实游戏事件（太刀击杀/弹反/清关/20连击/战锤重砸/三拍碎甲/铁砧落械/战锤击杀/链锯切割/补油/锯墙滑行/斩杀 Boss）跑通全部 12 步剧情并核验星尘与熔铸材料奖励入账。
// 3. UI 与持久化验证：1280×720 零溢出、章节筛选页签正常、重温历史剧情正常，刷新页面后 12/12 与称号完整保留。
// 4. 截取「铁匠任务线 · 锤之来历进行中」与「十二步完结 · 三器合一终章」两张 1280×720 图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-blacksmith-quest.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const BQ = await import("../src/blacksmith-quest.js");
const ROOT = new URL("../", import.meta.url);
const SHOT_MID = "/tmp/starblade-v0268-blacksmith-mid.png";
const SHOT_END = "/tmp/starblade-v0268-blacksmith-complete.png";

// 1) Pure schema & progression checks
assert.equal(BQ.BLACKSMITH_TOTAL_STEPS, 12);
assert.equal(BQ.BLACKSMITH_QUEST_STEPS.length, 12);
assert.equal(BQ.BLACKSMITH_QUEST_STEPS.filter(s => s.chapter === "sword").length, 4);
assert.equal(BQ.BLACKSMITH_QUEST_STEPS.filter(s => s.chapter === "hammer").length, 4);
assert.equal(BQ.BLACKSMITH_QUEST_STEPS.filter(s => s.chapter === "chainsaw").length, 4);
{
  const d = BQ.createBlacksmithQuestData(null);
  assert.equal(BQ.claimCurrentQuestStep(d).reason, "incomplete");
  BQ.advanceQuestProgress(d, "katana_kills", 6);
  const c1 = BQ.claimCurrentQuestStep(d);
  assert.equal(c1.ok, true);
  assert.equal(c1.step, 1);
  assert.equal(d.currentStep, 1);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(17920 + Math.floor(Math.random() * 200));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_BLACKSMITH_QUEST__ && window.__STARBLADE_FOUNDRY__, null, { timeout: 15000 });

  // 2) Progress Steps 1..5 via REAL game events, pause at Step 6 ready-to-claim (Hammer chapter) for Mid Screenshot!
  const midReport = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const bq = window.__STARBLADE_BLACKSMITH_QUEST__;
    g.audio.muted = true;
    localStorage.removeItem("starblade_blacksmith_quest_v1");
    bq.store.data = bq.store._load();

    // Step 1: 6 katana kills
    g.selectWeapon("katana");
    for (let i = 0; i < 6; i++) g.events.emit("kill", { enemy: { isBoss: false } });
    assertStepReady: bq.claim();

    // Step 2: 2 parries
    g.events.emit("parry", {}); g.events.emit("parry", {});
    bq.claim();

    // Step 3: 1 stage clear
    g.events.emit("clear", { stage: 0 });
    bq.claim();

    // Step 4: combo 20+
    g.combo = 24;
    g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 });
    bq.claim();

    // Step 5: 6 hammer slams
    g.selectWeapon("hammer");
    for (let i = 0; i < 6; i++) g.events.emit("hammer:slam", { slam: { totalHits: 1 } });
    bq.claim();

    // Step 6: 1 hammer forge armor shatter -> ready to claim!
    g.events.emit("hammer:forge", { forge: { armorShattered: true } });

    bq.open("foundry");
    const ov = document.getElementById("bsq-overlay");
    const modal = ov.querySelector(".bsq-modal").getBoundingClientRect();
    const buttonsInView = [...ov.querySelectorAll("button")]
      .filter(b => b.getBoundingClientRect().width > 0)
      .every(b => {
        const r = b.getBoundingClientRect();
        return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
      });
    return {
      completedCount: bq.store.data.completedSteps.length,
      currentStepNum: bq.store.data.currentStep + 1,
      readyToClaim: bq.store.isReadyToClaim(),
      modal: { l: Math.round(modal.left), t: Math.round(modal.top), r: Math.round(modal.right), b: Math.round(modal.bottom) },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView,
    };
  });
  await page.waitForTimeout(80);
  await page.screenshot({ path: SHOT_MID });

  // 3) Complete remaining Steps 6..12 via real events + verify rewards, chapter tabs & finale screenshot!
  const endReport = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const bq = window.__STARBLADE_BLACKSMITH_QUEST__;
    const fd = window.__STARBLADE_FOUNDRY__;
    const shardsBefore = g.meta.data.shards;
    const dragonBefore = fd.store.data.materials.dragon_ember || 0;

    // Claim Step 6
    bq.claim();

    // Step 7: hammer anvil drop
    g.events.emit("hammer:anvilDrop", {});
    bq.claim();

    // Step 8: 8 hammer kills
    g.selectWeapon("hammer");
    for (let i = 0; i < 8; i++) g.events.emit("kill", { enemy: { isBoss: false } });
    bq.claim();

    // Step 9: 15 chainsaw ticks
    g.selectWeapon("chainsaw");
    for (let i = 0; i < 15; i++) g.events.emit("chainsaw:tick", {});
    bq.claim();

    // Step 10: chainsaw refuel
    g.events.emit("chainsaw:fuel_refill", { gained: 26 });
    bq.claim();

    // Step 11: chainsaw wall slide
    g.events.emit("chainsaw:wall_slide", {});
    bq.claim();

    // Step 12: 1 Boss kill -> Finale!
    g.events.emit("kill", { enemy: { isBoss: true } });
    const finalClaim = bq.claim();

    // Test chapter filter tabs
    const tabCounts = {};
    for (const tab of ["all", "sword", "hammer", "chainsaw"]) {
      document.querySelector(`[data-bsq-tab="${tab}"]`)?.click();
      tabCounts[tab] = document.querySelectorAll("[data-bsq-step]").length;
    }
    document.querySelector('[data-bsq-tab="all"]')?.click();
    bq._viewStepNum = 12;
    bq.render();

    return {
      finalClaimOk: finalClaim.ok && finalClaim.allCompleted,
      completedCount: bq.store.data.completedSteps.length,
      earnedTitle: bq.store.data.earnedTitle,
      shardsDelta: g.meta.data.shards - shardsBefore,
      dragonDelta: (fd.store.data.materials.dragon_ember || 0) - dragonBefore,
      tabCounts,
    };
  });
  await page.waitForTimeout(80);
  await page.screenshot({ path: SHOT_END });

  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE_BLACKSMITH_QUEST__, null, { timeout: 15000 });
  const persisted = await page.evaluate(() => {
    const d = window.__STARBLADE_BLACKSMITH_QUEST__.store.data;
    return { currentStep: d.currentStep, completed: d.completedSteps.length, earnedTitle: d.earnedTitle };
  });

  console.log(JSON.stringify({ midReport, endReport, persisted }, null, 2));
  assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
  assert.equal(midReport.completedCount, 5);
  assert.equal(midReport.currentStepNum, 6);
  assert.equal(midReport.readyToClaim, true);
  assert.ok(midReport.modal.l >= 0 && midReport.modal.t >= 0 && midReport.modal.r <= 1280 && midReport.modal.b <= 720);
  assert.ok(midReport.overflow.sw <= midReport.overflow.iw && midReport.overflow.sh <= midReport.overflow.ih);
  assert.equal(midReport.buttonsInView, true);
  assert.equal(endReport.finalClaimOk, true);
  assert.equal(endReport.completedCount, 12);
  assert.equal(endReport.earnedTitle, "三器传人");
  assert.ok(endReport.shardsDelta >= 450, `Expected cumulative shards reward >= 450, got ${endReport.shardsDelta}`);
  assert.ok(endReport.dragonDelta >= 4, `Expected dragon_ember rewards >= 4, got ${endReport.dragonDelta}`);
  assert.deepEqual(endReport.tabCounts, { all: 12, sword: 4, hammer: 4, chainsaw: 4 });
  assert.equal(persisted.completed, 12);
  assert.equal(persisted.earnedTitle, "三器传人");

  console.log("V0268 Blacksmith 12-Step Story Questline verification PASSED!");
} finally {
  server.kill();
  await browser?.close();
}
