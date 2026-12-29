// NODE_PATH=/tmp/starblade-qa/node_modules SHOTS=/tmp/field-art node scripts/check-field-art.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18671";
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" },
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("Server exited"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("http://127.0.0.1:" + port + "/?seed=123");
  await page.waitForFunction(() => window.__STARBLADE__?.sprites.isAllReady());
  const result = await page.evaluate(async exportShots => {
    const { registry } = await import("/src/registry.js");
    const { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__;
    const groups = [registry.bosses.all, registry.enemies.all.filter(d => d.draw)];
    const shots = {}, failures = [], counts = [];
    const names = { twin_a: "极光幻影", twin_b: "绯红狙影", carrier: "天基母舰", boss: "星渊巨像" };
    const cv = document.createElement("canvas"); cv.width = cv.height = 320;
    const c = cv.getContext("2d", { willReadFrequently: true });
    for (const [index, group] of groups.entries()) {
      const atlas = document.createElement("canvas"), w = index ? 180 : 272, h = index ? 159 : 246;
      atlas.width = w * (index ? 10 : 5); atlas.height = h * (index ? 5 : 4);
      const a = atlas.getContext("2d");
      a.fillStyle = "#0b1122"; a.fillRect(0, 0, atlas.width, atlas.height);
      a.font = 'bold 15px "PingFang SC", sans-serif'; a.textAlign = "center";
      const shapes = new Set();
      for (const [i, def] of group.entries()) {
        const e = createEnemy(def.id, 0, 0, 1); g.enemies = [e]; g.time = 0.87;
        const x = i * w % atlas.width, y = Math.floor(i * w / atlas.width) * h;
        const render = (state, bloom = false, phase = 1, hitFlash = 0) => {
          Object.assign(e, { state, phase, hitFlash, move: "charge", stateTimer: 0.28 });
          c.clearRect(0, 0, 320, 320);
          c.save(); c.translate(160, 160); c.scale(1.5, 1.5);
          g._drawEnemies(c, bloom); c.restore();
          const pixels = c.getImageData(0, 0, 320, 320).data;
          let hash = 0, mask = 0, count = 0;
          for (let k = 0; k < pixels.length; k += 4) {
            if (pixels[k + 3] > 15) count++;
            if (pixels[k + 3] > 165) mask = (Math.imul(mask, 31) + k) >>> 0;
            hash = (Math.imul(hash, 31) + pixels[k] + pixels[k+1] * 3 + pixels[k+2] * 7) >>> 0;
          }
          if (count < 20) failures.push([def.id, state, "empty", bloom]);
          return { hash, mask };
        };
        const base = render("idle"); shapes.add(base.mask);
        const scale = (index ? 33 : 53) / (e.r * 1.5);
        a.save(); a.translate(x + w/2, y + (h-24)/2);
        a.drawImage(cv, -160 * scale, -160 * scale, 320 * scale, 320 * scale); a.restore();
        a.fillStyle = "#c4d7f4"; a.fillText(def.name || names[def.id], x + w/2, y+h-11);
        render("idle", true);
        const states = [base, render("windup"), render("lunge"), render("idle", false, 1, 0.1)];
        if (!index) states.push(render("idle", false, 3));
        if (new Set(states.map(s => s.hash)).size !== states.length) failures.push([def.id, "poses"]);
      }
      counts.push([group.length, shapes.size]);
      if (exportShots) shots[index ? "foes" : "bosses"] = atlas.toDataURL();
    }
    g.startRun(true);
    g.ui.hideBanner();
    g.vfx.clearArena();
    g.barrels = []; g.pillars = []; g.bullets = [];
    const p = g.player;
    Object.assign(p, { x: 606, y: 458, aimAngle: -0.18, energy: 0, comboStep: 2, comboReset: 0.3 });
    const boss = createEnemy("lord_ice", 850, 405);
    boss.angle = Math.PI - 0.18; boss.phase = 3;
    const mob = createEnemy("ice_jelly", 734, 436);
    mob.hp = 1;
    g.enemies = [boss, mob];
    g.camX = 720; g.camY = 430; g.camScale = 3.25;
    g._trySlash();
    g.vfx.update(0.085, 0.085);
    p.slashSwingTimer -= 0.085;
    g._render();
    if (!g.vfx.deaths[0]?.image) failures.push(["ice_jelly", "missing cut model"]);
    if (exportShots) shots.duel = g.ctx.canvas.toDataURL("image/jpeg", 0.93);
    g.vfx.soft = true;
    g._render();
    g.vfx.setQuality("low");
    g._render();
    return { counts, shots, failures };
  }, !!process.env.SHOTS);
  if (process.env.SHOTS) {
    await mkdir(process.env.SHOTS, { recursive: true });
    for (const [name, data] of Object.entries(result.shots)) {
      await writeFile(process.env.SHOTS + "/" + name + (name === "duel" ? ".jpg" : ".png"), Buffer.from(data.split(",")[1], "base64"));
    }
  }
  console.log(result.counts, result.failures);
  assert.deepEqual(errors, []);
  assert.deepEqual(result.counts, [[20, 20], [58, 58]]);
  assert.deepEqual(result.failures, []);
} finally {
  await browser?.close();
  server.kill();
}
