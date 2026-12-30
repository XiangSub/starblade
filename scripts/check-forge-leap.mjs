// 熔心监工的跳砸：第一阶段看到红圈 0.3 秒后走开就躲得掉；第二阶段起要冲刺才行
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-forge-leap.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14897";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, forgeSwitch: true, ch1Step: 9, keys: ["harbor", "market"], shrine: "harbor", visitedShrines: ["harbor"] })));
  await page.goto(`http://127.0.0.1:${port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForTimeout(500);
  const result = await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, lord = g.enemies.find(e => e.type === "lord_forge"), REACT = 0.3; g._loop = () => {}; window.__STARBLADE_COMPANION__.update = () => {}; g.duelIntro.showFor = () => {}; w._go = () => {};
    // 往一个方向跑，返回落地那一刻离圈外还差多远（负数是已经跑出去了）
    const leap = (phase, key, dash) => {
      const [x, y] = w.map.street(2830, 850); g.enemies = [lord]; g.bullets.length = 0; w.strikes.length = 0; g.keys.clear(); w.entrance = null;
      Object.assign(p, { x, y, vx: 0, vy: 0, safeX: undefined, dashes: 2, dashTimer: 0 }); Object.assign(lord, { x: x + 40, y: y - 150, vx: 0, vy: 0, hp: lord.maxHp * [0.95, 0.6][phase - 1], phase, alert: true, move: "slam", state: "cast", stateTimer: 0.01, staggerTimer: 0 });
      let ring = null, seen = 0, inside = null;
      for (let t = 0; t < 2.2 && inside === null; t += 1 / 120) {
        p.hp = p.maxHp; p.invuln = 1; g.hitstop = 0; for (const b of g.bullets) b.life = 0;
        if (ring && t - seen >= REACT) { g.keys.add(key); if (dash && t - seen < REACT + 0.02) g.buffers.dash = 0.1; }
        const falling = w.strikes[0], left = falling?.left; g._stepPlaying(1 / 120);
        if (!ring && w.strikes[0]) { ring = { ...w.strikes[0] }; seen = t; }
        if (ring && falling && left <= 1 / 100) inside = ring.r + p.r * 0.5 - Math.hypot(p.x - ring.x, p.y - ring.y);
      }
      g.keys.clear(); return { inside: Math.round(inside), delay: ring.delay };
    };
    const ways = ["KeyW", "KeyS"]; // 这条街是南北向的
    return { first: ways.map(k => leap(1, k, false)), later: ways.map(k => leap(2, k, false)), dashed: ways.map(k => leap(2, k, true)) };
  });
  assert.ok(result.first.every(r => r.inside < 0), `第一阶段走着躲不掉：${JSON.stringify(result.first)}`);
  assert.ok(result.later.every(r => r.inside > 0 && r.delay < result.first[0].delay), `第二阶段走着也能躲，没有变难：${JSON.stringify(result.later)}`);
  assert.ok(result.dashed.every(r => r.inside < 0), `第二阶段冲刺也躲不掉：${JSON.stringify(result.dashed)}`);
  assert.deepEqual(errors, []);
  console.log("跳砸检查通过：第一阶段走得开，第二阶段要冲刺。", JSON.stringify(result));
} finally { await browser?.close(); server.kill(); }
