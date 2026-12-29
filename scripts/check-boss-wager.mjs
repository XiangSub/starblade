// V0266 Boss 赌斗自动化验证：
// 1. 纯逻辑验证：3 名首领与 8 条可叠加赌约条件；条件越狠赔率与星尘/稀有材料奖励越高（最高 ×6.25）；超时/受击/弹反/连击不足严格判负。
// 2. 赌斗台 UI 验证：1280×720 居中零溢出，自选首领与叠加 5 条苛刻条件实时更新总赔率 ×4.85 与赏金 776 ✦。
// 3. 实机违约与获胜验证：无伤赌约受击立即判负；叠加一血/狂暴/无伤/速斩/三弹反实战核验 1 HP 与 Boss 1.6× 血量，达成 3 次弹反斩杀后完整兑现 776 ✦ 赏金与龙炉余火，刷新持久保留。
// 4. 截取「深渊首领赌斗台」与「×4.85 弑神豪赌实机战斗」两张 1280×720 图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-boss-wager.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const W = await import("../src/boss-wager.js");
const ROOT = new URL("../", import.meta.url);
const SHOT_SETUP = "/tmp/starblade-v0266-wager-setup.png";
const SHOT_COMBAT = "/tmp/starblade-v0266-wager-combat.png";

// 1) Pure payout & rule checks
assert.equal(W.WAGER_BOSSES.length, 3);
assert.equal(W.WAGER_CONDITIONS.length, 8);
{
  const p0 = W.computeWagerPayout("astra", []);
  const p2 = W.computeWagerPayout("astra", ["no_hit", "speed_45"]);
  const pAll = W.computeWagerPayout("carrier", W.WAGER_CONDITIONS.map(c => c.id));
  assert.equal(p0.multiplier, 1);
  assert.equal(p0.shards, 160);
  assert.equal(p2.multiplier, 2.45);
  assert.ok(p2.shards > p0.shards);
  assert.equal(pAll.multiplier, 6.25);
  assert.equal(pAll.shards, 1188);
  assert.ok(pAll.materials.dragon_ember >= 3);
  assert.equal(W.evaluateWagerCompletion({ elapsed: 50, hitsTaken: 0, parries: 3, maxCombo: 35 }, ["speed_45"]).ok, false);
  assert.equal(W.evaluateWagerCompletion({ elapsed: 20, hitsTaken: 0, parries: 2, maxCombo: 35 }, ["parry_3"]).ok, false);
  assert.equal(W.evaluateWagerCompletion({ elapsed: 20, hitsTaken: 0, parries: 3, maxCombo: 35 }, ["parry_3", "combo_30", "speed_45", "no_hit"]).ok, true);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(17880 + Math.floor(Math.random() * 200));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_BOSS_WAGER__ && window.__STARBLADE_FOUNDRY__, null, { timeout: 15000 });

  // 2) Open Wager Setup UI, stack 5 brutal conditions on Astra Core -> verify payout preview & zero overflow!
  const setupReport = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const bw = window.__STARBLADE_BOSS_WAGER__;
    g.audio.muted = true;
    localStorage.removeItem("starblade_boss_wager_v1");
    bw.records = bw._loadRecords();
    bw.selectedBossId = "astra";
    bw.selectedConds = new Set(["one_hp", "no_hit", "boss_frenzy", "speed_45", "parry_3"]);
    bw.open();
    const ov = document.getElementById("bwag-overlay");
    const modal = ov.querySelector(".bw-modal").getBoundingClientRect();
    const buttonsInView = [...ov.querySelectorAll("button")]
      .filter(b => b.getBoundingClientRect().width > 0)
      .every(b => {
        const r = b.getBoundingClientRect();
        return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
      });
    return {
      open: !ov.classList.contains("hidden"),
      preview: bw.getPreviewPayout(),
      modal: { l: Math.round(modal.left), t: Math.round(modal.top), r: Math.round(modal.right), b: Math.round(modal.bottom) },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView,
    };
  });
  await page.waitForTimeout(80);
  await page.screenshot({ path: SHOT_SETUP });

  // 3) Negative no_hit violation test + High-Stakes ×4.85 live combat capture!
  const combatStage = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const bw = window.__STARBLADE_BOSS_WAGER__;
    const { createEnemy } = await import("/src/enemies.js");
    const baseBossHp = createEnemy("boss", 600, 300, 1.0).maxHp;

    // Violation check: no_hit immediately fails on hurt
    bw.start({ bossId: "astra", conditions: ["no_hit"], seed: 2026266 });
    g.events.emit("hurt", { damage: 10 });
    const noHitFail = { finished: bw.state.finished, victory: bw.state.victory, reason: bw.state.failReason };

    // Real ×4.85 high-stakes fight!
    bw.start({ bossId: "astra", conditions: ["one_hp", "no_hit", "boss_frenzy", "speed_45", "parry_3"], seed: 2026267 });
    const boss = g.enemies.find(e => e.wagerBoss);
    const frenzyHpRatio = +(boss.maxHp / baseBossHp).toFixed(2);
    const oneHpLocked = g.player.maxHp === 1 && g.player.hp === 1;
    // Land 2 parries so HUD shows 2/3 parries live!
    g.events.emit("parry", { player: g.player });
    g.events.emit("parry", { player: g.player });
    g._render();

    return {
      noHitFail,
      frenzyHpRatio,
      oneHpLocked,
      hudShown: !!document.getElementById("bwag-hud")?.classList.contains("show"),
      hudText: document.getElementById("bwag-hud")?.textContent?.replace(/\s+/g, " ").trim(),
    };
  });
  await page.screenshot({ path: SHOT_COMBAT });

  // 4) Complete 3rd parry & slay Boss -> collect full ×4.85 payout (776 shards + dragon_ember) + verify persistence!
  const winReport = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const bw = window.__STARBLADE_BOSS_WAGER__;
    const fd = window.__STARBLADE_FOUNDRY__;
    const shardsBefore = g.meta.data.shards;
    const dragonBefore = fd.store.data.materials.dragon_ember || 0;
    g.events.emit("parry", { player: g.player }); // 3/3 parries met!
    for (const e of g.enemies.slice()) { e.hp = 1; g._killEnemy(e); }
    g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 });
    return {
      finished: bw.state.finished,
      victory: bw.state.victory,
      shardsDelta: g.meta.data.shards - shardsBefore,
      dragonDelta: (fd.store.data.materials.dragon_ember || 0) - dragonBefore,
      records: { ...bw.records },
    };
  });

  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE_BOSS_WAGER__, null, { timeout: 15000 });
  const persisted = await page.evaluate(() => ({ ...window.__STARBLADE_BOSS_WAGER__.records }));

  console.log(JSON.stringify({ setupReport, combatStage, winReport, persisted }, null, 2));
  assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
  assert.equal(setupReport.open, true);
  assert.equal(setupReport.preview.multiplier, 4.85);
  assert.equal(setupReport.preview.shards, 776);
  assert.ok(setupReport.modal.l >= 0 && setupReport.modal.t >= 0 && setupReport.modal.r <= 1280 && setupReport.modal.b <= 720, `Wager modal out of bounds: ${JSON.stringify(setupReport.modal)}`);
  assert.ok(setupReport.overflow.sw <= setupReport.overflow.iw && setupReport.overflow.sh <= setupReport.overflow.ih, "Wager UI overflow");
  assert.equal(setupReport.buttonsInView, true);
  assert.equal(combatStage.noHitFail.finished, true);
  assert.equal(combatStage.noHitFail.victory, false);
  assert.equal(combatStage.oneHpLocked, true);
  assert.equal(combatStage.frenzyHpRatio, 1.6);
  assert.equal(combatStage.hudShown, true);
  assert.equal(winReport.victory, true);
  assert.ok(winReport.shardsDelta >= 776, `Expected >= 776 shards payout, got ${winReport.shardsDelta}`);
  assert.ok(winReport.dragonDelta >= 2, `Expected dragon_ember bonus from 4.85x wager, got ${winReport.dragonDelta}`);
  assert.equal(persisted.wins, 1);
  assert.equal(persisted.bestMultiplier, 4.85);
  assert.equal(persisted.highestPayout, 776);

  console.log("V0266 Boss Wager high-stakes mode verification PASSED!");
} finally {
  server.kill();
  await browser?.close();
}
