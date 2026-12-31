// NODE_PATH=/tmp/starblade-qa/node_modules SHOTS=/tmp/landmarks node scripts/check-landmarks.mjs
import { enterCity } from "./enter-city.mjs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18683";
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" },
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("Server exited"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("http://127.0.0.1:" + port + "/?seed=2734");
  await page.waitForFunction(() => window.__STARBLADE__);
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city");
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    const w = window.__STARBLADE__.world;
    (w.guide.skipIntro(), w.lesson.finish()); w.skipAreaEntry(); w.card = 0;
  });
  if (process.env.SHOTS) await mkdir(process.env.SHOTS, { recursive: true });
  for (const [width, height] of [[1280,720],[1440,900],[1920,1080],[2560,1440]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(450);
    const report = await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world;
      const target = w.map.shrines.find(s => s.id === "harbor");
      const chart = w._chart;
      let bounds;
      try {
        w._chart = function(ctx, x, y, scale, big) {
          if (!big) bounds = { x: x - 7, y: y - 7 };
          return chart.call(this, ctx, x, y, scale, big);
        };
        g._render();
      } finally { w._chart = chart; }
      const right = (target.x - g.camX + 33) * g.camScale + innerWidth / 2;
      const bottom = (target.y - g.camY + 27) * g.camScale + innerHeight / 2;
      return { clear: !!bounds && (right < bounds.x || bottom < bounds.y),
        fits: document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth };
    });
    assert.deepEqual(report, { clear: true, fits: true }, width + "×" + height + " first waypoint");
    if (process.env.SHOTS && width === 1280) await page.screenshot({ path: process.env.SHOTS + "/harbor.png" });
  }
  const atlas = await page.evaluate(async () => {
    const { checkpoint, gate, launchPad, taskPlate, arcade } = await import("/src/world/landmark-art.js");
    const { coolant, ramCap, grate, breaker, pylon } = await import("/src/world/machine-art.js");
    const rows = [
      ["存档点", c => checkpoint(c, false, 0.4)], ["已绑定", c => checkpoint(c, true, 0.4)],
      ["封锁", c => gate(c, false, "#93a3b4", 0.4)], ["通行", c => gate(c, true, "#50e0ff", 0.4)],
      ["试炼门", c => gate(c, true, "#c084fc", 0.4, true)], ["怀旧终端", c => arcade(c, 0.4)],
      ["任务点", c => taskPlate(c, false)], ["已完成", c => taskPlate(c, true)],
      ["飞跃台", c => launchPad(c, 0.4)], ["熔炉总闸", c => breaker(c, 0, 0, false)],
      ["冲压机", c => ramCap(c, -50, -41, 100, 82, { mode: "up", warn: 0 })],
      ["冲压预警", c => ramCap(c, -50, -41, 100, 82, { mode: "slam", warn: 1 })],
      ["蒸汽口", c => grate(c, 0, 0, true)], ["液氮罐", c => coolant(c, 0, 0, 25)],
      ["钥匙柱", c => pylon(c, 0, 0, "#ffcb73")],
    ];
    const grid = document.createElement("canvas");
    grid.width = 1200; grid.height = 660;
    const pen = grid.getContext("2d"), unique = new Set();
    pen.fillStyle = "#0b1122"; pen.fillRect(0, 0, grid.width, grid.height);
    pen.textAlign = "center"; pen.font = 'bold 17px "PingFang SC", sans-serif';
    for (const [i, [name, paint]] of rows.entries()) {
      const c = document.createElement("canvas");
      c.width = c.height = 240;
      const ctx = c.getContext("2d");
      ctx.translate(120,120); ctx.scale(2,2); paint(ctx);
      unique.add(c.toDataURL());
      const x = i % 5 * 240 + 120, y = Math.floor(i / 5) * 220 + 100;
      pen.drawImage(c, x - 100, y - 95, 200, 200);
      pen.fillStyle = "#cfdfef"; pen.fillText(name, x, y + 91);
    }
    return { count: unique.size, png: grid.toDataURL() };
  });
  assert.equal(atlas.count, 15);
  assert.deepEqual(errors, []);
  if (process.env.SHOTS) await writeFile(process.env.SHOTS + "/landmarks.png", Buffer.from(atlas.png.split(",")[1], "base64"));
  console.log("15 landmark states, four desktop sizes, first checkpoint unobstructed, no errors");
} finally {
  await browser?.close();
  server.kill();
}
