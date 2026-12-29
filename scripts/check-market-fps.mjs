// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-market-fps.mjs
// Run in isolation. The dense fight uses the same viewport and inputs as the original report.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
// --soak extends just the active battle, retaining the original scene and budget.
const soak = process.argv.includes("--soak");
const port = process.env.PORT || "18794";
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url), env: { ...process.env, NO_OPEN: "1", PORT: port },
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("Server exited"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", '{"lesson":"done"}'); }); // 不走新手教学
  await page.goto("http://127.0.0.1:" + port + "/?seed=1234");
  await page.waitForFunction(() => window.__STARBLADE__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1200);
  const result = await page.evaluate(async soak => {
    const g = window.__STARBLADE__, p = g.player;
    const { createEnemy } = await import("/src/enemies.js");
    const frame = () => new Promise(requestAnimationFrame);
    const samples = [];
    for (const combat of [false, true]) {
      g.world.skipAreaEntry?.();
      Object.assign(p, { x: 2230, y: 1720, invuln: 1000 });
      g.camX = p.x; g.camY = p.y;
      if (combat) {
        const pack = ["lord_ice", "garden_bellbird", "prison_flailer", "hound",
          "metro_ticket", "beast_raider", "library_bat", "clock_guard"];
        g.enemies = pack.map((id, i) => Object.assign(
          createEnemy(id, p.x + 175 * Math.cos(i * 0.785), p.y + 96 * Math.sin(i * 0.785), 1),
          { alert: true, hp: 1e5, maxHp: 1e5 }));
        g.lmbDown = true;
      }
      for (let i = 0; i < 30; i++) await frame();
      let attacks = 0, hits = 0, peakVisible = 0;
      const offSlash = g.events.on("slash", () => attacks++);
      const offHit = g.events.on("hit", () => hits++);
      const start = await frame(), times = [];
      let last = start;
      while (last - start < (soak && combat ? 15000 : 3500)) {
        const n = times.length;
        g.keys.clear();
        g.keys.add((last - start) % 2000 < 1000 ? "KeyD" : "KeyA");
        if (combat) {
          if (n % 15 === 0) {
            const halfW = g.viewW / (2 * g.camScale), halfH = g.viewH / (2 * g.camScale);
            const visible = g.enemies.filter(e => e.hp > 0 && Math.abs(e.x - g.camX) <= halfW && Math.abs(e.y - g.camY) <= halfH);
            peakVisible = Math.max(peakVisible, visible.length);
          }
          g.mouseX = 960 + 200 * Math.cos(n * 0.1);
          g.mouseY = 540 + 200 * Math.sin(n * 0.1);
          if (n % 60 === 5) g.buffers.dash = 0.14;
        }
        const now = await frame();
        times.push(now - last);
        last = now;
      }
      offSlash(); offHit();
      times.sort((a, b) => a - b);
      samples.push({ combat, fps: +(times.length * 1000 / (last - start)).toFixed(1),
        p95ms: +times[Math.floor(times.length * 0.95)].toFixed(1), slow: times.filter(ms => ms > 25).length,
        attacks, hits, peakVisible, scale: g.dpr, mode: g.mode, frameErrors: g.frameErrorCount || 0 });
    }
    return samples;
  }, soak);
  console.table(result);
  assert.deepEqual(errors, []);
  for (const sample of result) {
    assert.equal(sample.mode, "playing");
    assert.equal(sample.frameErrors, 0);
    if (sample.combat) {
      assert.ok(sample.attacks >= 2 && sample.hits > 0, "No sustained attacks or hits during the measured fight");
      assert.ok(sample.peakVisible >= 6, "Crowd left the screen before measurements began");
    }
    if (soak) assert.ok(sample.p95ms <= 17, "Frequent missed frames in sustained run");
    assert.ok(sample.fps >= 59, "Below 60 Hz frame budget");
  }
} finally {
  await browser?.close();
  server.kill();
}
