// V0265 角斗合约自动化验证：
// 1. 纯逻辑验证：10 场指定精英配置完整且条件逐场加码（第 1 场 1 条条件 → 第 10 场 5 条严苛条件）；超时/受击/弹反不足/连击不足均严格判违约。
// 2. 负向违约实机验证：第 3 场未弹反直接击杀判违约失败；第 6 场无伤合约受击立即判违约失败。
// 3. 正向十连全通实机验证：验证禁冲刺锁 0 冲刺、禁奥义锁 0 能量、第 9/10 场锁 1 HP；逐场满足全部条件连斩 10 名指定精英达成十连制霸，奖励入账且刷新后持久。
// 4. 截取「裂渊角斗合约榜」与「第 10 场 1 HP 终极角斗实机」两张 1280×720 图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-gladiator.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const G = await import("../src/gladiator-contracts.js");
const ROOT = new URL("../", import.meta.url);
const SHOT_BOARD = "/tmp/starblade-v0265-gladiator-board.png";
const SHOT_BOUT10 = "/tmp/starblade-v0265-gladiator-bout10.png";

// 1) Pure unit checks
assert.equal(G.GLADIATOR_TOTAL_BOUTS, 10);
assert.equal(G.GLADIATOR_BOUTS.length, 10);
assert.ok(G.ruleCountOf(G.GLADIATOR_BOUTS[9]) >= 5, "Bout 10 must stack at least 5 harsh conditions");
{
  const s = G.createGladiatorState();
  s.boutElapsed = 40;
  assert.equal(G.evaluateBoutCompletion(s, G.GLADIATOR_BOUTS[0]).ok, false);
  const s2 = G.createGladiatorState();
  s2.boutParries = 0;
  assert.equal(G.evaluateBoutCompletion(s2, G.GLADIATOR_BOUTS[2]).ok, false);
  s2.boutParries = 1;
  assert.equal(G.evaluateBoutCompletion(s2, G.GLADIATOR_BOUTS[2]).ok, true);
  const s3 = G.createGladiatorState();
  s3.boutHitsTaken = 1;
  assert.equal(G.evaluateBoutCompletion(s3, G.GLADIATOR_BOUTS[5]).ok, false);
  const s4 = G.createGladiatorState();
  s4.boutMaxCombo = 12;
  assert.equal(G.evaluateBoutCompletion(s4, G.GLADIATOR_BOUTS[7]).ok, false);
  s4.boutMaxCombo = 16;
  assert.equal(G.evaluateBoutCompletion(s4, G.GLADIATOR_BOUTS[7]).ok, true);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(17860 + Math.floor(Math.random() * 200));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_GLADIATOR__, null, { timeout: 15000 });

  // 2) Open Contract Board -> verify 1280x720 layout + screenshot!
  const boardReport = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const gl = window.__STARBLADE_GLADIATOR__;
    g.audio.muted = true;
    localStorage.removeItem("starblade_gladiator_v1");
    gl.records = gl._loadRecords();
    gl.open();
    const ov = document.getElementById("glad-overlay");
    const modal = ov.querySelector(".gl-modal").getBoundingClientRect();
    const buttonsInView = [...ov.querySelectorAll("button")]
      .filter(b => b.getBoundingClientRect().width > 0)
      .every(b => {
        const r = b.getBoundingClientRect();
        return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
      });
    return {
      open: !ov.classList.contains("hidden"),
      cards: ov.querySelectorAll("[data-gl-bout]").length,
      modal: { l: Math.round(modal.left), t: Math.round(modal.top), r: Math.round(modal.right), b: Math.round(modal.bottom) },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView,
    };
  });
  await page.waitForTimeout(80);
  await page.screenshot({ path: SHOT_BOARD });

  // 3) Negative tests: Bout 3 parry violation & Bout 6 noHit violation!
  const negativeReport = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const gl = window.__STARBLADE_GLADIATOR__;
    gl.start(2026265);
    gl._spawnBout(2); // Bout 3: requires 1 parry
    for (const e of g.enemies.slice()) { e.hp = 1; g._killEnemy(e); }
    g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 });
    const parryFail = { finished: gl.state.finished, victory: gl.state.victory, reason: gl.state.failReason };

    gl.start(2026266);
    gl._spawnBout(5); // Bout 6: noHit
    g.events.emit("hurt", { damage: 10 });
    const noHitFail = { finished: gl.state.finished, victory: gl.state.victory, reason: gl.state.failReason };
    return { parryFail, noHitFail };
  });

  // 4) Full 10-Bout Gauntlet run checking live restrictions + capturing Bout 10 1-HP screenshot!
  const bout10Stage = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const gl = window.__STARBLADE_GLADIATOR__;
    gl.start(2026267);
    const checks = {};

    for (let idx = 0; idx < 9; idx++) {
      const spec = gl.state.boutIdx;
      assertIdx: if (spec !== idx) gl._spawnBout(idx);
      if (idx === 1) checks.bout2NoDash = g.player.maxDashes === 0 && g.player.dashes === 0;
      if (idx === 3) {
        g.player.energy = 80;
        g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 });
        checks.bout4NoUlt = g.player.energy === 0;
      }
      if (idx === 8) checks.bout9OneHp = g.player.maxHp === 1 && g.player.hp === 1;

      // Fulfill exact contract requirements before defeating the champion!
      if (idx === 2) g.events.emit("parry", { player: g.player });
      if (idx === 4) { g.events.emit("parry", { player: g.player }); g.events.emit("parry", { player: g.player }); }
      if (idx === 7) { g.combo = 18; g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 }); }
      if (idx === 8) { g.events.emit("parry", { player: g.player }); g.events.emit("parry", { player: g.player }); }

      for (const e of g.enemies.slice()) { e.hp = 1; g._killEnemy(e); }
      g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 });
      // Advance breather timer into next bout!
      g.events.emit("step", { dt: 0.9, realDt: 0.9 });
    }

    // Now inside Bout 10 (1 HP · 禁冲刺 · 禁奥义 · 22s · 弹反 2 次)!
    g.events.emit("parry", { player: g.player }); // show 1/2 parry in HUD!
    g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 }); // 看破会攒星核，禁奥义的场次每一帧都清掉
    checks.bout10OneHp = g.player.maxHp === 1 && g.player.hp === 1;
    checks.bout10NoDash = g.player.maxDashes === 0;
    checks.bout10NoUlt = g.player.energy === 0;
    g._render();

    return {
      checks,
      boutNow: gl.state.boutIdx + 1,
      hudShown: !!document.getElementById("glad-hud")?.classList.contains("show"),
      hudText: document.getElementById("glad-hud")?.textContent?.replace(/\s+/g, " ").trim(),
    };
  });
  await page.screenshot({ path: SHOT_BOUT10 });

  // Finish Bout 10 cleanly -> verify 10/10 Victory & reload persistence!
  const victoryReport = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const gl = window.__STARBLADE_GLADIATOR__;
    const shardsBefore = g.meta.data.shards;
    g.events.emit("parry", { player: g.player }); // 2/2 parries met!
    for (const e of g.enemies.slice()) { e.hp = 1; g._killEnemy(e); }
    g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 });
    return {
      finished: gl.state.finished,
      victory: gl.state.victory,
      boutsCleared: gl.state.boutsCleared,
      shardsDelta: g.meta.data.shards - shardsBefore,
      records: { ...gl.records },
    };
  });

  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE_GLADIATOR__, null, { timeout: 15000 });
  const persisted = await page.evaluate(() => ({ ...window.__STARBLADE_GLADIATOR__.records }));

  console.log(JSON.stringify({ boardReport, negativeReport, bout10Stage, victoryReport, persisted }, null, 2));
  assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
  assert.equal(boardReport.open, true);
  assert.equal(boardReport.cards, 10);
  assert.ok(boardReport.modal.l >= 0 && boardReport.modal.t >= 0 && boardReport.modal.r <= 1280 && boardReport.modal.b <= 720, `Gladiator modal out of bounds: ${JSON.stringify(boardReport.modal)}`);
  assert.ok(boardReport.overflow.sw <= boardReport.overflow.iw && boardReport.overflow.sh <= boardReport.overflow.ih, "Gladiator board overflow");
  assert.equal(boardReport.buttonsInView, true);
  assert.equal(negativeReport.parryFail.finished, true);
  assert.equal(negativeReport.parryFail.victory, false);
  assert.ok(negativeReport.parryFail.reason.includes("看破"));
  assert.equal(negativeReport.noHitFail.finished, true);
  assert.equal(negativeReport.noHitFail.victory, false);
  assert.ok(negativeReport.noHitFail.reason.includes("无伤"));
  assert.equal(bout10Stage.checks.bout2NoDash, true);
  assert.equal(bout10Stage.checks.bout4NoUlt, true);
  assert.equal(bout10Stage.checks.bout9OneHp, true);
  assert.equal(bout10Stage.checks.bout10OneHp, true);
  assert.equal(bout10Stage.checks.bout10NoDash, true);
  assert.equal(bout10Stage.checks.bout10NoUlt, true);
  assert.equal(bout10Stage.boutNow, 10);
  assert.equal(bout10Stage.hudShown, true);
  assert.equal(victoryReport.victory, true);
  assert.equal(victoryReport.boutsCleared, 10);
  assert.ok(victoryReport.shardsDelta >= 450, `Bout 10 + gauntlet clear reward missing: ${victoryReport.shardsDelta}`);
  assert.equal(persisted.clears, 1);
  assert.equal(persisted.bestBout, 10);

  console.log("V0265 Gladiator Contracts 10-Bout Elite Gauntlet verification PASSED!");
} finally {
  server.kill();
  await browser?.close();
}
