// Optional test tooling only. With Chrome installed:
// npm install --prefix /tmp/starblade-qa playwright-core
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-campaign.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";


const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "14732";
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => {
    throw Error("Server failed to start. Try another PORT.");
  })]);
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const width = Number(process.env.WIDTH || 1920);
  const page = await browser.newPage({ viewport: { width, height: width * 9 / 16 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", error => { console.error(error); errors.push(error.message); });
  page.on("response", res => { if (!res.ok()) errors.push(res.url()); });
  await page.goto("http://127.0.0.1:" + port);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.click("#btn-armory");
  await page.evaluate(() => document.getElementById("btn-daily").click()); // 按钮先收起来了，玩法还在
  // Full real-time soak. Keep the pilot alive so all three phases run even
  // without human dodges. Only steer via the existing aim and input buffers.
  const report = await page.evaluate(() => new Promise((resolve, reject) => {
    const g = window.__STARBLADE__;
    const start = performance.now();
    let frames = 0, slow = 0, prev = start, peak = 0, phases = new Set();
    function steer(now) {
      if (now - start > 130000 || g.mode === "paused") return reject(Error("Trial interrupted"));
      if (now - prev > 34) slow++;
      prev = now;
      frames++;
      const p = g.player;
      phases.add(g.trial.phase);
      peak = Math.max(peak, g.vfx.particles.length);
      if (g.mode !== "playing") {
        resolve({ mode: g.mode, frames, fps: frames * 1000 / (now - start), slow, peak,
          phases: phases.size, waves: g.waveIdx + 1, stats: g.stats, score: g.meta.data.records.trialBest });
        return;
      }
      p.hp = p.maxHp;
      const target = g._nearestEnemy(p.x, p.y);
      g.keys.clear();
      if (target) {
        g.mouseX = (target.x - g.camX) * g.camScale + g.viewW / 2;
        g.mouseY = (target.y - g.camY) * g.camScale + g.viewH / 2;
        for (const [delta, pos, neg] of [[target.x-p.x,"KeyD","KeyA"],[target.y-p.y,"KeyS","KeyW"]]) {
          if (Math.abs(delta) > 48) g.keys.add(delta > 0 ? pos : neg);
        }
        g.lmbDown = true;
        if (g.trial.strike?.remaining < 0.23) g.buffers.dash = 0.14;
        if (g.bullets.some(b => !b.friendly && Math.hypot(p.x-b.x,p.y-b.y) < 65)) {
          if (g.stats.parries % 2 && p.dashes > 0) g.buffers.dash = 0.14;
          else g.buffers.parry = 0.14;
        }
        if (p.energy >= 100) g.buffers.ult = 0.16;
        g.buffers.finisher = 0.14;
      }
      requestAnimationFrame(steer);
    }
    requestAnimationFrame(steer);
  }));
  console.log(report);
  assert.equal(report.mode, "victory");
  assert.equal(report.phases, 3);
  assert.ok(report.stats.kills > 0);
  assert.deepEqual(errors, []);
} finally {
  server.kill();
  await browser?.close();
}
