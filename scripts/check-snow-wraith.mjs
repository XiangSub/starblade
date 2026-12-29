// V0127 雪暴幽灵群：成群在雪雾中掠过(隐身 veil=0.14) -> 仅在出手瞬间骤然显形(veil=1.0) -> 单只极脆一刀即碎 + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(19220 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_FROST_FLEET__, null, { timeout: 15000 });

  // 场景 A：召唤 6 只雪暴幽灵群在冰封水厂雪雾中掠过 —— 验证平时近乎隐身(veil<=0.2)，出手瞬间骤然显形(veil=1.0)！
  const swarmRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const ff = window.__STARBLADE_FROST_FLEET__;
    const { createEnemy } = await import("/src/enemies.js");
    g.audio.muted = true;
    if (window.__STARBLADE_COMPANION__) window.__STARBLADE_COMPANION__.update = () => {};
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    if (g.world?.map?.cars) g.world.map.cars.length = 0;
    g.player.invuln = 1e9;
    g._clearBullets();
    g.enemies.length = 0;

    const p = g.player;
    p.x = 440; p.y = 365; p.vx = 0; p.vy = 0; p.aimAngle = 0;

    // 召唤 6 只雪暴幽灵群，先验证全部处于隐身游走状态 (veil=0.14) 且单只脆皮 (hp <= 28)
    const swarm = ff.spawnWraithSwarm(440, 365, 6, createEnemy);
    const maxHpEach = Math.max(...swarm.map(w => w.maxHp));
    const initialHidden = swarm.every(w => !w.materialized && w.veil <= 0.2);

    // 推进 0.55 秒：一部分仍在雪雾中隐身掠过，最前两只刚好触发出手瞬间显形(veil=1.0)！
    let revealCount = 0;
    const unsub = g.events.on("frost:wraith_reveal", () => revealCount++);
    for (let i = 0; i < 34; i++) g._stepPlaying(1 / 60);
    unsub();

    const revealedNow = swarm.filter(w => w.materialized && w.veil >= 0.95).length;
    const cloakedNow = swarm.filter(w => !w.materialized && w.veil <= 0.25).length;

    // 把两只已显形幽灵与两只隐身幽灵框在开阔镜面冰区中央（远离底部按键提示栏），清晰展示「显形 vs 雪雾潜行」对比！
    const rev = swarm.filter(w => w.materialized);
    const clk = swarm.filter(w => !w.materialized);
    if (rev[0]) { rev[0].x = 365; rev[0].y = 355; rev[0].angle = 0; }
    if (rev[1]) { rev[1].x = 520; rev[1].y = 355; rev[1].angle = Math.PI; }
    if (clk[0]) { clk[0].x = 375; clk[0].y = 290; }
    if (clk[1]) { clk[1].x = 515; clk[1].y = 290; }
    if (clk[2]) { clk[2].x = 385; clk[2].y = 425; }
    if (clk[3]) { clk[3].x = 505; clk[3].y = 425; }
    g.camX = 445; g.camY = 365;
    g._render();
    return {
      count: swarm.length,
      maxHpEach,
      initialHidden,
      revealCount,
      revealedNow,
      cloakedNow,
    };
  });

  assert.equal(swarmRes.count, 6, "应成群生成 6 只雪暴幽灵");
  assert.ok(swarmRes.maxHpEach <= 28, `单只雪暴幽灵必须很脆(HP<=28)，实际 ${swarmRes.maxHpEach}`);
  assert.equal(swarmRes.initialHidden, true, "平时雪雾中掠过必须处于近乎隐身状态");
  assert.ok(swarmRes.revealCount >= 1 && swarmRes.revealedNow >= 1, `出手瞬间必须骤然显形：revealCount=${swarmRes.revealCount}, revealedNow=${swarmRes.revealedNow}`);
  assert.ok(swarmRes.cloakedNow >= 2, `未出手的其余幽灵仍应在雪雾中保持半透明潜行，实际 ${swarmRes.cloakedNow}`);
  await page.screenshot({ path: "/tmp/starblade-v0127-wraith-swarm.png" });

  // 场景 B：主角一刀横斩面前显形的幽灵群 -> 单只极脆一刀秒杀！
  const killRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const p = g.player;
    const aliveBefore = g.enemies.length;
    // 把两只刚显形的幽灵放到主角挥刀前方验证普通一刀即可瞬秒多只脆皮幽灵！
    const targets = g.enemies.slice(0, 2);
    if (targets[0]) { targets[0].x = p.x + 56; targets[0].y = p.y - 16; targets[0].materialized = true; targets[0].veil = 1.0; targets[0].state = "windup"; }
    if (targets[1]) { targets[1].x = p.x + 68; targets[1].y = p.y + 18; targets[1].materialized = true; targets[1].veil = 1.0; targets[1].state = "windup"; }
    p.aimAngle = 0; p.comboStep = 0; p.comboReset = 0; p.slashCd = 0;
    g._trySlash();
    g._stepPlaying(1 / 60);
    g._stepPlaying(1 / 60);
    g.camX = 450; g.camY = 365;
    g._render();
    return { killedInOneSlash: aliveBefore - g.enemies.length };
  });

  assert.ok(killRes.killedInOneSlash >= 2, `单只极脆幽灵必须普通一刀即秒杀（本次一刀斩杀 >=2 只），实际 ${killRes.killedInOneSlash}`);
  await page.screenshot({ path: "/tmp/starblade-v0127-wraith-cleave.png" });
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0127 雪暴幽灵群全流程通过：6 只成群雪雾潜行(veil=0.14) -> 出手瞬间显形(${swarmRes.revealedNow} 显/${swarmRes.cloakedNow} 隐) -> 单只 HP=${swarmRes.maxHpEach} 一刀瞬斩 ${killRes.killedInOneSlash} 只，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
