// 路标实走。清掉看守以隔离移动逻辑，保留碰撞、坠落、跳台及镜面的真实判定。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-crossings.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18871";
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" },
});
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({
    lesson: "done", introSeen: true, ch1Done: true, met: true, keys: ["harbor", "market", "forge", "ice"],
    seals: ["metro", "wreck"], map: "garden", been: ["city"],
  })));
  await page.goto(`http://127.0.0.1:${port}/?seed=115`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "garden");
  const reports = await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world, p = g.player;
    g._loop = () => {};
    g.audio.muted = true;
    g.settings.setKeybind("interact", "KeyH");
    return ["garden", "airship", "mirror"].map(id => {
      const map = w._mapOf(id);
      w._load(map, map.start);
      w.skipAreaEntry();
      g.enemies = [];
      let jumps = 0, swaps = 0, reached = false;
      const first = w.guide.buildObjective();
      if (id === "mirror" && !first.how.includes("按 H")) throw Error("镜面没有提示重绑后的交互键");
      for (let i = 0; i < 60 * 40; i++) {
        const goal = w.guide.buildObjective(), o = goal.target;
        if (w.down > 0 || w.abyssFall.playerFall) throw Error(id + " 沿目标走进了深渊");
        const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy);
        if (w.waypoint.x !== o.x || w.waypoint.y !== o.y || goal.distance !== Math.round(d / 10))
          throw Error(id + " 主目标、地图与箭头不一致");
        if (i % 60 === 0) g._render();
        if (!w.hop && !goal.destination && (map.task ? !w._tasks().length : d < 140)) {
          reached = true;
          break;
        }
        g.keys.clear();
        const airborne = !!w.hop;
        if (!airborne) {
          // 只按八方向走，不传送、不冲刺。镜面必须按当前交互键才能穿过。
          if (Math.abs(dx) > 0.38 * d) g.keys.add(dx > 0 ? "KeyD" : "KeyA");
          if (Math.abs(dy) > 0.38 * d) g.keys.add(dy > 0 ? "KeyS" : "KeyW");
          if (o.kind === "mirror" && d < 40) {
            for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code: "KeyH" }));
            swaps++;
          }
        }
        g._stepPlaying(1 / 60);
        if (!airborne && w.hop) jumps++;
      }
      g.keys.clear();
      return { id, reached, jumps, swaps, tasks: w.save.tasks[id]?.length || 0 };
    });
  });
  console.table(reports);
  assert.deepEqual(errors, []);
  for (const r of reports) assert.ok(r.reached, r.id + " 路线没有走通");
  assert.equal(reports[0].tasks, 3);
  assert.ok(reports[0].jumps >= 3);
  assert.equal(reports[1].jumps, 3);
  assert.equal(reports[2].tasks, 3);
  assert.equal(reports[2].swaps, 1);
} finally {
  await browser?.close();
  server.kill();
}
