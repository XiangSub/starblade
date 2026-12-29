// V0287 部位破坏表现：三阶段破坏（零件飞出 + 管线冒烟 + 露出内部齿轮/断管/核心）逻辑与 1280x720 实机截图验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { evaluatePartBreaks, PART_SLOTS } from "../src/part-break-vfx.js";

// 1. 纯三阶段部位破坏递进验证
assert.equal(PART_SLOTS.length, 3);
const mockBoss = { hp: 1000, maxHp: 1000, isBoss: true, r: 38 };
assert.deepEqual(evaluatePartBreaks(mockBoss), [], "满血不得触发部位破坏");
mockBoss.hp = 680;
assert.deepEqual(evaluatePartBreaks(mockBoss).map(s => s.id), ["left_armor"], "72% 以下应破左甲");
mockBoss.hp = 400;
assert.deepEqual(evaluatePartBreaks(mockBoss).map(s => s.id), ["right_conduit"], "45% 以下应断右管线");
mockBoss.hp = 200;
assert.deepEqual(evaluatePartBreaks(mockBoss).map(s => s.id), ["core_casing"], "24% 以下应裸露核心");
assert.deepEqual(evaluatePartBreaks(mockBoss), [], "已破坏部位不得重复触发");
console.log("[PASS] 纯三阶段部位破坏逻辑通过：left_armor -> right_conduit -> core_casing");

// 2. 浏览器实机 Boss 部位破坏（零件飞出 + 断管冒烟 + 内部齿轮/管线/核心剖面露骨）验证与截图
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18580 + Math.floor(Math.random() * 180));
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
  page.on("pageerror", e => errors.push("PAGEERROR: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("CONSOLE_ERR: " + m.text()); });

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_PART_BREAK__, null, { timeout: 15000 });

  const res = await page.evaluate(async () => {
    const { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__;
    const pb = window.__STARBLADE_PART_BREAK__;
    g.audio.muted = true;
    g.selectWeapon("chainsaw");
    g.startRun(true, false, "campaign", 2026287);
    g.player.invuln = 1e9;
    g.pillars = []; g.barrels = [];
    g.player.x = 520; g.player.y = 390; g.player.aimAngle = 0;
    g.camX = 650; g.camY = 390; g.camScale = 1.45;

    const brokenEvents = [];
    const off = g.events.on("enemy:part_broken", ev => brokenEvents.push(ev.slotId));

    const boss = createEnemy("boss", 710, 390, 1);
    boss.isBoss = true; boss.maxHp = 2000; boss.hp = 1900; boss.speed = 0; boss.stateTimer = 999;
    const warden = createEnemy("warden", 660, 485, 1);
    warden.maxHp = 1000; warden.hp = 950; warden.speed = 0; warden.stateTimer = 999;
    g.enemies = [boss, warden];

    // 依次削血触发 Boss 三阶段全破坏 + 重装骑士两阶段破坏，并推进 14 帧让零件在半空翻滚飞出、黑烟升腾！
    boss.hp = 1300; g.events.emit("hit", { enemy: boss, damage: 200, isCrit: false });
    warden.hp = 400; g.events.emit("hit", { enemy: warden, damage: 250, isCrit: true });
    for (let i = 0; i < 8; i++) g._stepPlaying(1 / 60);

    boss.hp = 820; g.events.emit("hit", { enemy: boss, damage: 260, isCrit: true });
    for (let i = 0; i < 6; i++) g._stepPlaying(1 / 60);

    boss.hp = 380; g.events.emit("hit", { enemy: boss, damage: 320, isCrit: true });
    for (let i = 0; i < 9; i++) g._stepPlaying(1 / 60);

    off();
    g._render();
    return {
      brokenEvents,
      bossParts: [...(boss._brokenParts || [])],
      wardenParts: [...(warden._brokenParts || [])],
      diag: pb.getDiagnostics(),
    };
  });

  assert.deepEqual(res.bossParts, ["left_armor", "right_conduit", "core_casing"], "Boss 应完整经历三部位破坏");
  assert.deepEqual(res.wardenParts, ["left_armor", "right_conduit"], "重装骑士应破坏左甲与管线");
  assert.ok(res.diag.activeDebris >= 15, `半空/地面应有 >=15 件飞出零件，实际 ${res.diag.activeDebris}`);
  assert.ok(res.diag.activeSmoke >= 15, `断管应冒出 >=15 团工业黑烟/蒸汽，实际 ${res.diag.activeSmoke}`);
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  await page.screenshot({ path: "/tmp/starblade-v0287-part-break.png" });
  console.log(`[PASS] V0287 部位破坏表现全流程通过：breaks=${res.diag.totalBreaks}, debris=${res.diag.activeDebris}, smoke=${res.diag.activeSmoke}, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
