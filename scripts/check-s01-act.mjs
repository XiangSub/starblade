// V0085 敌人/首领/住民动作与死亡检查：移动/前摇/受击姿态可区分、前摇亮边清晰、刀斩沿刀路切开、爆炸碎开、住民有呼吸动作、16 首领独立辨识。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-act.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14891 + Math.floor(Math.random() * 60));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url),
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", '{"lesson":"done"}'); }); // 不走新手教学
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.muted = true; });
  await page.waitForTimeout(500);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(300);

  const report = await page.evaluate(async () => {
    const { foes } = await import("/src/content/foes.js");
    const { lords } = await import("/src/content/lords.js");
    const { createEnemy } = await import("/src/enemies.js");
    const { FOLK } = await import("/src/world/city-data.js");
    const { drawFolk } = await import("/src/world/hero.js");
    const { VfxEngine } = await import("/src/vfx.js");
    const g = window.__STARBLADE__, w = g.world;

    const shot = (fn, thr = 14) => {
      const cv = document.createElement("canvas"); cv.width = 400; cv.height = 400;
      const c = cv.getContext("2d"); c.translate(200, 200); fn(c);
      const d = c.getImageData(0, 0, 400, 400).data;
      let cover = 0, hash = 2166136261;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > thr) { cover++; hash = Math.imul(hash ^ (d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3]), 16777619) >>> 0; }
      }
      return { cover, hash: String(hash) };
    };
    const distinct = arr => new Set(arr.map(x => x.hash)).size;

    // 1) 十种敌人 + 十六首领：待机 / 前摇 / 受击 三种姿态可区分，前摇亮边环画出来
    const foeStates = foes.map(def => {
      const e = createEnemy(def.id, 10, 20, 1); e.state = "idle"; e.stateTimer = 1;
      const idle = shot(c => { c.scale(2.1, 2.1); def.draw(c, e, 0.4, false); });
      e.state = "windup"; e.stateTimer = 0.4;
      const wind = shot(c => { c.scale(2.1, 2.1); def.draw(c, e, 0.4, false); });
      e.state = "lunge";
      const lunge = shot(c => { c.scale(2.1, 2.1); def.draw(c, e, 0.4, false); });
      e.hitFlash = 0.1;
      const hit = shot(c => { c.scale(2.1, 2.1); def.draw(c, e, 0.4, false); });
      return { id: def.id, idle, wind, lunge, hit };
    });
    const lordStates = lords.map(def => {
      const e = createEnemy(def.id, 10, 20, 1); e.state = "idle"; e.stateTimer = 1;
      const idle = shot(c => { c.scale(1.05, 1.05); def.draw(c, e, 0.4, false); });
      e.state = "windup"; e.stateTimer = 0.4;
      const wind = shot(c => { c.scale(1.05, 1.05); def.draw(c, e, 0.4, false); });
      e.state = "lunge";
      const lunge = shot(c => { c.scale(1.05, 1.05); def.draw(c, e, 0.4, false); });
      e.hitFlash = 0.1;
      const hit = shot(c => { c.scale(1.05, 1.05); def.draw(c, e, 0.4, false); });
      return { id: def.id, idle, wind, lunge, hit };
    });

    // 2) 住民有呼吸/摆动动作
    const folkPairs = Object.entries(FOLK).map(([id, f]) => {
      const a = shot(c => { c.scale(1.8, 1.8); drawFolk(c, { ...f, x: 0, y: 0 }, 0.15, id); });
      const b = shot(c => { c.scale(1.8, 1.8); drawFolk(c, { ...f, x: 0, y: 0 }, 0.65, id); });
      return { id, changed: a.hash !== b.hash, cover: a.cover };
    });

    // 3) 刀斩死亡切片：切两半滑出并在 0.6 秒内淡完；首领切片维持到 0.95 秒
    const v = new VfxEngine(640, 360);
    v.addDeathCleave(320, 180, -0.4, "#38f2ff", 26, false);
    const cv = document.createElement("canvas"); cv.width = 640; cv.height = 360;
    const dc = cv.getContext("2d");
    v.drawWorldVfx(dc, false);
    const dd = dc.getImageData(0, 0, 640, 360).data;
    let cleavePixels = 0, bright = 0;
    for (let i = 0; i < dd.length; i += 4) if (dd[i + 3] > 20) { cleavePixels++; if (Math.max(dd[i], dd[i + 1], dd[i + 2]) > 170) bright++; }
    const bossV = new VfxEngine(640, 360);
    bossV.addDeathCleave(320, 180, 0.8, "#f5c451", 46, true);
    bossV.update(0.6, 0.6);
    const bossAliveAt06 = bossV.deaths.length === 1;
    bossV.update(0.4, 0.4);
    v.update(0.6, 0.6);

    // 4) 实战挂钩：刀斩击杀生成切片，爆炸击杀只碎不切
    g.player.invuln = 1e9;
    const beforeDeaths = g.vfx.deaths.length;
    const e1 = createEnemy("skater", g.player.x + 80, g.player.y, 1);
    e1.hp = 5; e1.maxHp = 5; g.enemies.push(e1);
    g.damageEnemy(e1, 9999, true, 120, 0, false, false, { slash: true, angle: 0.7 });
    const afterSlash = { deaths: g.vfx.deaths.length, angle: g.vfx.deaths.at(-1)?.angle ?? null };
    const e2 = createEnemy("skater", g.player.x + 80, g.player.y, 1);
    e2.hp = 5; e2.maxHp = 5; g.enemies.push(e2);
    const partBefore = g.vfx.particles.length;
    g.damageEnemy(e2, 9999, false, 100, 0, false, true);
    const afterBoom = { deaths: g.vfx.deaths.length, particlesGain: g.vfx.particles.length - partBefore };

    return {
      foe: {
        windChanged: foeStates.filter(x => x.wind.hash !== x.idle.hash).length,
        lungeChanged: foeStates.filter(x => x.lunge.hash !== x.idle.hash).length,
        hitChanged: foeStates.filter(x => x.hit.hash !== x.idle.hash).length,
        idleDistinct: distinct(foeStates.map(x => x.idle)),
        minCover: Math.min(...foeStates.map(x => x.idle.cover)),
      },
      lord: {
        windChanged: lordStates.filter(x => x.wind.hash !== x.idle.hash).length,
        lungeChanged: lordStates.filter(x => x.lunge.hash !== x.idle.hash).length,
        hitChanged: lordStates.filter(x => x.hit.hash !== x.idle.hash).length,
        idleDistinct: distinct(lordStates.map(x => x.idle)),
        minCover: Math.min(...lordStates.map(x => x.idle.cover)),
      },
      folk: { changedPairs: folkPairs.filter(x => x.changed).length, minCover: Math.min(...folkPairs.map(x => x.cover)) },
      cleave: { pixels: cleavePixels, bright, bossAliveAt06, clearedAt06: v.deaths.length === 0 },
      hooks: { beforeDeaths, afterSlash, afterBoom },
    };
  });

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  const r = report;
  assert.equal(r.foe.windChanged, 10, `敌人前摇动作区分不足：${r.foe.windChanged}/10`);
  assert.equal(r.foe.lungeChanged, 10, `敌人出手动作区分不足：${r.foe.lungeChanged}/10`);
  assert.equal(r.foe.hitChanged, 10, `敌人受击动作区分不足：${r.foe.hitChanged}/10`);
  assert.equal(r.foe.idleDistinct, 10, "十种敌人待机外观未全部区分");
  assert.ok(r.foe.minCover > 250, `敌人绘制过小：${r.foe.minCover}`);
  assert.equal(r.lord.windChanged, 16, `首领前摇动作区分不足：${r.lord.windChanged}/16`);
  assert.equal(r.lord.lungeChanged, 16, `首领出手动作区分不足：${r.lord.lungeChanged}/16`);
  assert.equal(r.lord.hitChanged, 16, `首领受击动作区分不足：${r.lord.hitChanged}/16`);
  assert.equal(r.lord.idleDistinct, 16, "十六名首领外观未全部区分");
  assert.ok(r.lord.minCover > 600, `首领绘制过小：${r.lord.minCover}`);
  assert.equal(r.folk.changedPairs, 8, `住民待机动作不足：${r.folk.changedPairs}/8`);
  assert.ok(r.folk.minCover > 300, "住民绘制过小");
  assert.ok(r.cleave.pixels > 1200 && r.cleave.bright > 60, `刀斩切片画面不足：${JSON.stringify(r.cleave)}`);
  assert.ok(r.cleave.bossAliveAt06 && r.cleave.clearedAt06, "刀斩切片寿命异常");
  assert.equal(r.hooks.afterSlash.deaths, r.hooks.beforeDeaths + 1, "刀斩击杀没有生成切片");
  assert.ok(Math.abs(r.hooks.afterSlash.angle - 0.7) < 0.01, "切片角度没有沿刀路");
  assert.equal(r.hooks.afterBoom.deaths, r.hooks.afterSlash.deaths, "爆炸击杀不应生成刀斩切片");
  assert.ok(r.hooks.afterBoom.particlesGain > 10, "爆炸击杀没有碎开飞片");

  console.log(JSON.stringify({
    foes: { wind: r.foe.windChanged, lunge: r.foe.lungeChanged, hit: r.foe.hitChanged, distinct: r.foe.idleDistinct },
    lords: { wind: r.lord.windChanged, lunge: r.lord.lungeChanged, hit: r.lord.hitChanged, distinct: r.lord.idleDistinct },
    folkChanged: r.folk.changedPairs,
    cleave: r.cleave,
    hooks: r.hooks,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0085 敌人/首领/住民动作与死亡检查通过");
} finally {
  await browser?.close();
  server.kill();
}
