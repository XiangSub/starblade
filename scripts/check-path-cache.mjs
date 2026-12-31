// 画图的路径缓存有上限：形状每帧都变的东西（战意的火、飘动的旗）玩多久都不会越占越多；常用的形状不会被挤掉，画出来也没变
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-path-cache.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), LIMIT = 6000;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 6, shrine: "harbor", ch1Fights: ["first_fight", "docks"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, p = g.player, { characterStore } = await import("/src/characters.js"), { cachedPaths, ink } = await import("/src/combat-art.js"); g._loop = () => {}; g.audio.muted = true;
    // 剑鬼战意烧满站五秒：缓存不该跟着涨
    characterStore.equip("shura"); const burn = frames => { for (let i = 0; i < frames; i++) { g._stepPlaying(1 / 60); if (p.spirit) Object.assign(p.spirit, { fury: 1, t: 9 }); g._render(); } }; burn(120); const before = cachedPaths(); burn(300); const grown = cachedPaths() - before;
    // 硬塞两万种不同的形状：到顶就忘掉旧的；一直在用的那个形状画出来不变
    const c = Object.assign(document.createElement("canvas"), { width: 40, height: 40 }).getContext("2d", { willReadFrequently: true }), star = "M20 2L26 14L38 20L26 26L20 38L14 26L2 20L14 14Z", shot = () => { c.clearRect(0, 0, 40, 40); ink(c, star, "#fff", "#000", 2); return c.getImageData(0, 0, 40, 40).data.join(); }, first = shot(); let most = 0;
    for (let i = 0; i < 20000; i++) { ink(c, `M0 0L${i} 1L1 ${i}Z`, "#000"); if (i % 500 === 0) { shot(); most = Math.max(most, cachedPaths()); } }
    return { grown, most, same: shot() === first };
  });
  assert.ok(r.grown < 60, `战意的火让缓存五秒涨了 ${r.grown} 条`); assert.ok(r.most <= LIMIT, `缓存没有上限：${r.most}`); assert.ok(r.same, "形状画出来变了"); assert.deepEqual(errors, []);
  console.log(`ok 路径缓存有上限：战意烧五秒只多 ${r.grown} 条，硬塞两万种形状最多留 ${r.most} 条`);
} finally { await browser.close(); server.close(); }
