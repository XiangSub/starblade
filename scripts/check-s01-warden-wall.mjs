import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { blocksWave, updateWalls, cutWalls } from "../src/content/warden-wall.js";
import { combatMethods } from "../src/game/combat.js";

const knight = (x, y) => ({ x, y, type: "warden", hp: 200 });
const a = knight(100, 0), b = knight(100, 250);
const noop = () => {};
const g = {
  enemies: [a, b], pillars: [], player: { x: 0, y: 125 }, _pointInAttack: combatMethods._pointInAttack,
  audio: { playWarning: noop, playLightning: noop }, vfx: { spawnSparks: noop, addRing: noop, addBolt: noop },
};
const wave = { x: 190, y: 125, r: 15, isWave: true, pierce: true, friendly: true };
updateWalls(g, 0.01);
assert.equal(g.wardenWalls.length, 1);
assert.ok(!blocksWave(g, wave, 0, 125));
updateWalls(g, 0.6);
assert.ok(blocksWave(g, wave, 0, 125));
assert.ok(!blocksWave(g, { ...wave, isWave: false }, 0, 125));
assert.ok(!blocksWave(g, { ...wave, friendly: false }, 0, 125));
assert.ok(!blocksWave(g, { ...wave, y: 290 }, 0, 290));
cutWalls(g, Math.PI, 200, 0.8, false);
cutWalls(g, 0, 50, 1, false);
assert.equal(g.wardenWalls.length, 1);
g.pillars = [{ x: 50, y: 125, r: 22 }];
cutWalls(g, 0, 120, 1, false);
assert.equal(g.wardenWalls.length, 1);
g.pillars = [];
cutWalls(g, 0, 120, 1, false);
updateWalls(g, 3.9);
assert.equal(g.wardenWalls.length, 0);
updateWalls(g, 0.11);
assert.equal(g.wardenWalls.length, 1);
g.pillars = [{ x: 100, y: 125, r: 22 }];
updateWalls(g, 0.1);
assert.equal(g.wardenWalls.length, 0);
g.pillars = []; g.enemies.push(knight(180, 0), knight(180, 250));
updateWalls(g, 0.1);
assert.equal(g.wardenWalls.length, 2);
assert.equal(new Set(g.wardenWalls.flatMap(w => [w.a, w.b])).size, 4);
g.enemies = [a, b]; updateWalls(g, 0.1);
b.hp = 0; updateWalls(g, 0.1);
assert.equal(g.wardenWalls.length, 0);
b.hp = 20; b.y = 500; updateWalls(g, 0.1);
assert.equal(g.wardenWalls.length, 0);
b.y = 200; g.retroV1 = true; updateWalls(g, 0.1);
assert.equal(g.wardenWalls, null);

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18873";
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
    const { updateWalls } = await import("/src/content/warden-wall.js");
    const g = window.__STARBLADE__, host = document.createElement("div");
    window.__STARBLADE_HUB__._renderLab(host);
    host.querySelector('[data-preset="warden_wall"]').click();
    const p = g.player;
    g.ui.hideBanner();
    g._stepPlaying(1 / 120);
    updateWalls(g, 0.6);
    g._render();
    const wall = g.wardenWalls[0];
    const x = (wall.a.x + wall.b.x) / 2, y = (wall.a.y + wall.b.y) / 2;
    p.aimAngle = -Math.PI / 2;
    g._trySlash();
    const fired = g.bullets.some(b => b.isWave);
    for (let i = 0; i < 44; i++) g._updateBullets(1 / 120);
    const blocked = wall.flash > 0 && !g.bullets.some(b => b.isWave);
    Object.assign(p, { x, y: y + 60, slashCd: 0 });
    g._trySlash(); g._render();
    const cut = !g.wardenWalls.length && wall.a.wallCooldown > 0;
    for (let i = 0; i < 12; i++) g._updateBullets(1 / 120);
    return { fired, blocked, cut, passed: g.bullets.some(b => b.isWave && b.y < y) };
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(result, { fired: true, blocked: true, cut: true, passed: true });
  console.log("V0035 双骑士预警、剑气拦截、斩断、复原、遮挡、配对、怀旧及靶场通过");
} finally {
  await browser?.close();
  server.kill();
}
