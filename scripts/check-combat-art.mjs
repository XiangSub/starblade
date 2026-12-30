// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-combat-art.mjs
// SHOTS=/tmp/starblade-art also exports the roster and a controlled combat frame.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { flashAlpha } from "../src/combat-art.js";

// 首领每 0.1 秒挨一下：刚打中要看得见闪，但大半时间得是它本来的颜色
const beat = Array.from({ length: 6 }, (_, i) => flashAlpha({ isBoss: true, hitFlash: 0.11 - i / 60 }));
assert.ok(beat[0] >= 0.4, `首领挨打看不见闪：${beat[0]}`); assert.ok(beat.filter(a => a > 0.2).length <= 2, `首领一直是白的：${beat.map(a => a.toFixed(2))}`);
assert.ok(flashAlpha({ hitFlash: 0.11 }) > 0.6 && flashAlpha({ hitFlash: 0 }) === 0 && flashAlpha({ isBoss: true, hitFlash: 0.3 }) <= 0.5);

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18743";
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
  await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", '{"lesson":"done"}'); }); // 不走新手教学
  await page.goto("http://127.0.0.1:" + port + "/?seed=123");
  await page.waitForFunction(() => window.__STARBLADE__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.__STARBLADE__.world.skipAreaEntry?.());
  await page.waitForFunction(() => window.__STARBLADE__.player.iaijutsu?.ready);
  const result = await page.evaluate(async exportShots => {
    const { createEnemy } = await import("/src/enemies.js");
    const { characterStore } = await import("/src/characters.js");
    const g = window.__STARBLADE__, p = g.player;
    g.time = 2.1;
    g.vfx.clearArena(); g.barrels = []; p.iaijutsu.flashTimer = 0;
    g.camX = p.x = 1140; g.camY = p.y = 1715; g.camScale = 1.52;
    Object.assign(p, { invuln: 0, aimAngle: -0.25, bladeSide: 1 });
    for (const point of p.scarf) Object.assign(point, { x: p.x, y: p.y });
    const mob = (type, x, y) => Object.assign(createEnemy(type, p.x + x, p.y + y, 1),
      { angle: Math.atan2(-y, -x), alert: true });
    g.enemies = [mob("rusher", 138, -44), mob("shooter", -170, 0),
      mob("assassin", 255, 0), mob("spread", -157, 91)];
    g.spawnBullet(p.x - 93, p.y - 30, 0.3, 360, 10, "#ff8234", 8, false, false);
    g.spawnBullet(p.x - 114, p.y + 46, -0.3, 340, 10, "#f5c451", 9, false, true);
    const shots = {};
    g._trySlash();
    g.vfx.update(0.054, 0.054);
    p.slashSwingTimer -= 0.054;
    g._render();
    if (exportShots) shots["strike.jpg"] = g.ctx.canvas.toDataURL("image/jpeg", 0.94);

    // Compare silhouettes at identical coordinates, without relying on palette differences.
    const cv = document.createElement("canvas");
    cv.width = 1280; cv.height = 720;
    const c = cv.getContext("2d");
    const mask = document.createElement("canvas");
    mask.width = mask.height = 320;
    const m = mask.getContext("2d", { willReadFrequently: true });
    function silhouette(draw) {
      m.clearRect(0, 0, 320, 320);
      m.save(); m.translate(160, 160); draw(m); m.restore();
      const data = m.getImageData(0, 0, 320, 320).data;
      let count = 0, hash = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 128) { count++; hash = (Math.imul(hash, 31) + i) >>> 0; }
      }
      if (count < 100) throw Error("Empty silhouette");
      return hash;
    }
    c.fillStyle = "#101a2c"; c.fillRect(0, 0, cv.width, cv.height);
    const heroes = [], enemies = [];
    p.slashSwingTimer = 0; p.vx = p.vy = 0; p.bladeSide = -1;
    for (const [i, id] of ["kage", "shura", "yuki"].entries()) {
      characterStore.equip(id);
      p.aimAngle = -0.2;
      c.save(); c.translate(161 + 423 * i, 173); c.scale(1.7, 1.7);
      c.translate(-p.x, -p.y); g._drawPlayer(c, false); c.restore();
      heroes.push(silhouette(ctx => { ctx.translate(-p.x, -p.y); g._drawPlayer(ctx, false); }));
      for (let k = 0; k < 8; k++) {
        p.aimAngle = k * Math.PI / 4;
        silhouette(ctx => { ctx.translate(-p.x, -p.y); g._drawPlayer(ctx, false); });
      }
    }
    const ids = ["rusher", "shooter", "assassin", "spread", "warden", "sniper", "bomber", "summoner"];
    for (const [i, id] of ids.entries()) {
      const e = mob(id, 0, 0);
      g.enemies = [e]; e.angle = -0.26;
      const draw = ctx => { ctx.translate(-e.x, -e.y); g._drawEnemies(ctx, false); };
      c.save(); c.translate(160 + i % 4 * 320, 365 + Math.floor(i / 4) * 212);
      c.scale(2.6, 2.6); draw(c); c.restore();
      enemies.push(silhouette(draw));
      e.hitFlash = 0.11;
      silhouette(draw);
    }
    if (exportShots) shots["roster.png"] = cv.toDataURL();
    return { heroes: new Set(heroes).size, enemies: new Set(enemies).size, shots };
  }, !!process.env.SHOTS);
  if (process.env.SHOTS) {
    await mkdir(process.env.SHOTS, { recursive: true });
    for (const [file, data] of Object.entries(result.shots)) {
      await writeFile(process.env.SHOTS + "/" + file, Buffer.from(data.split(",")[1], "base64"));
    }
  }
  assert.deepEqual(errors, []);
  assert.equal(result.heroes, 3);
  assert.equal(result.enemies, 8);
  console.log("3 heroes × 8 directions, 8 patrol silhouettes, hit and slash rendering OK");
} finally {
  await browser?.close();
  server.kill();
}
