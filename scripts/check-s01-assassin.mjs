import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { planBlink } from "../src/content/assassin.js";
import { seedRun, withRandom } from "../src/rng.js";

const player = { x: 540, y: 400, aimAngle: 0 };
const g = { arenaW: 1200, arenaH: 800, pillars: [], audio: { playWarning() {} } };
function trial(value, game = g) {
  const e = { r: 16, x: 100, y: 100 };
  let calls = 0;
  withRandom(() => ++calls === 1 ? 0.5 : value, () => planBlink(e, player, game));
  return e;
}
assert.equal(trial(0.2).feintAt, null);
assert.equal(trial(0.199).targetX, 645);
assert.equal(trial(0.1, { ...g, retroV1: true }).targetX, 435);
assert.equal(trial(0.1, { ...g, retroV1: true }).feintAt, null);
const pillar = { x: 645, y: 400, r: 32 };
const shifted = trial(0, { ...g, pillars: [pillar] });
assert.ok(Math.hypot(shifted.targetX - pillar.x, shifted.targetY - pillar.y) > 48);
assert.equal(trial(0, { ...g, world: { map: { walkable: x => x < 540 } } }).feintAt, null);
function sequence() {
  seedRun(34);
  return Array.from({ length: 1000 }, () => {
    const e = { r: 16 };
    planBlink(e, player, g);
    if (!e.feintAt) return false;
    assert.ok(Math.hypot(e.targetX + e.feintAt.x - 1080, e.targetY + e.feintAt.y - 800) < 1e-6);
    return true;
  });
}
const seq = sequence();
assert.deepEqual(seq, sequence());
assert.ok(Math.abs(seq.filter(Boolean).length - 200) < 50);

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18872";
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
  await page.goto("http://127.0.0.1:" + port + "/?seed=34");
  await page.waitForFunction(() => window.__STARBLADE_HUB__);
  const result = await page.evaluate(async () => {
    const { updateEnemyAI } = await import("/src/enemies.js");
    const g = window.__STARBLADE__, host = document.createElement("div");
    window.__STARBLADE_HUB__._renderLab(host);
    host.querySelector('[data-preset="assassin_feint"]').click();
    const e = g.enemies[0], p = g.player;
    Object.assign(p, { x: 720, y: 440, aimAngle: 0 });
    e.stateTimer = 0;
    const step = () => updateEnemyAI(e, 1 / 120, g);
    step();
    const canvas = document.createElement("canvas");
    canvas.width = 1440; canvas.height = 860;
    const c = canvas.getContext("2d");
    g._drawTelegraphs(c);
    function pixels({x,y}) {
      const d = c.getImageData(x - 30, y - 30, 60, 60).data;
      let red = 0, violet = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i+3] > 90) {
        if (d[i] > d[i+2]+60) red++;
        if (d[i+2] > d[i]+35) violet++;
      }
      return { red, violet };
    }
    const hit = pixels({ x: e.targetX, y: e.targetY }), miss = pixels(e.feintAt);
    const x = e.targetX, y = e.targetY;
    p.aimAngle = Math.PI; p.y += 30;
    for (let n = 0; n < 70; n++) step();
    g._render();
    return { hit, miss, locked: x === e.x && y === e.y, state: e.state, count: g.enemies.length };
  });
  assert.deepEqual(errors, []);
  assert.ok(result.hit.red > 50 && result.miss.violet > 50);
  assert.ok(result.locked && result.state === "windup" && result.count === 1);
  console.log("V0034 刺客虚实预警、单人练习、锁定、障碍、回放与怀旧通过", seq.filter(Boolean).length);
} finally {
  await browser?.close();
  server.kill();
}
