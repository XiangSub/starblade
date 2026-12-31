// 升级的通知：打着的时候只在头顶弹一行小字，大横幅等打完、别的横幅也收了才出；连升几级合成一条，学到的新招不会漏说。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-level-news.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "18011";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", ch1Plan: 2, ch1Done: true, keys: ["harbor"] })));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city");
  const seen = await page.evaluate(async () => {
    const { xpAt, LEARN_AT } = await import("/src/world/level.js"), { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__, w = g.world, p = g.player; g._loop = () => {}; w.skipAreaEntry();
    const banners = [], words = [], show = g.showBanner.bind(g), add = g.vfx.addText.bind(g.vfx);
    g.showBanner = (...a) => { banners.push(a.join(" ")); return show(...a); }; g.vfx.addText = (...a) => { words.push(String(a[2])); return add(...a); };
    const foe = () => Object.assign(createEnemy("rusher", p.x + 150, p.y, 1, {}), { hp: 1e6, maxHp: 1e6, alert: true });
    const run = (seconds, fighting) => { for (let i = 0; i < seconds * 60; i++) { g.enemies = fighting ? [Object.assign(foe(), { state: "idle", stateTimer: 9 })] : []; p.invuln = 9; g._stepPlaying(1 / 60); } };
    run(1, false); g.bannerTimer = 0; banners.length = words.length = 0;
    const from = w.growth.level, learn = LEARN_AT.find(l => l > from);
    w.save.xp = xpAt(learn + 1); run(3, true); // 打着的时候一口气升过学新招的那一级
    const during = { banners: banners.filter(b => /升级/.test(b)), words: words.filter(t => /升级/.test(t)), level: w.growth.level };
    g.showBanner("别的", "别的事", ""); run(1, false); const waiting = banners.filter(b => /升级/.test(b)).length;
    run(4, false);
    const after = banners.filter(b => /升级/.test(b)); run(4, false);
    // 没在打的时候升级，马上就说
    w.save.xp = xpAt(learn + 2); run(1.5, false);
    return { from, learn, during, waiting, after, again: banners.filter(b => /升级/.test(b)).length };
  });
  assert.equal(seen.during.banners.length, 0, "打着的时候不出大横幅");
  assert.ok(seen.during.words.length >= 1 && seen.during.words.at(-1).includes(`${seen.learn + 1} 级`), `头顶有一行小字：${seen.during.words}`);
  assert.equal(seen.waiting, 0, "别的横幅还亮着就先等着");
  assert.equal(seen.after.length, 1, `连升几级只出一条：${JSON.stringify(seen.after)}`);
  assert.match(seen.after[0], new RegExp(`${seen.learn + 1} 级`)); assert.match(seen.after[0], /学会新招/, "中途学到的招也要说");
  assert.equal(seen.again, 2, "平静时升级很快就说，说完不重复");
  assert.deepEqual(errors, []);
  console.log("升级通知检查通过", JSON.stringify(seen));
} finally { await browser?.close(); server.kill(); }
