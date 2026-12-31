// 住民的半身像：八个人都有、互不相同、画得满、不出界；和街上的小人同一个人（主色对得上）；对话框、商店、修刀铺都用它
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-folk-bust.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, shrine: "market", ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const people = await page.evaluate(async () => {
    const { drawBust, hasBust } = await import("/src/world/folk-bust.js"), { drawFolk } = await import("/src/world/folk.js"), { FOLK } = await import("/src/world/city-data.js"), { keeperPoster } = await import("/src/world/keeper-art.js");
    const paint = (w, h, draw) => { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d"); draw(c); return c.getImageData(0, 0, w, h).data; };
    const tones = data => { const n = new Map(); let ink = 0; for (let i = 0; i < data.length; i += 16) if (data[i + 3] > 200) { ink++; const [r, g, b] = [data[i], data[i + 1], data[i + 2]], max = Math.max(r, g, b), min = Math.min(r, g, b); if (max - min < 40) continue; const hue = Math.round((max === r ? ((g - b) / (max - min) + 6) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4)); n.set(hue % 6, (n.get(hue % 6) || 0) + 1); } return { ink, hues: [...n].sort((a, b) => b[1] - a[1]).slice(0, 3).map(o => o[0]) }; };
    return Object.entries(FOLK).map(([id, f]) => {
      const big = paint(1000, 1060, c => drawBust(c, id)), small = paint(300, 300, c => { c.translate(150, 170); c.scale(3.6, 3.6); drawFolk(c, { ...f, x: 0, y: 0 }, 0.5, id, 1); }), face = tones(big), street = tones(small);
      let top = 1060; for (let i = 3; i < big.length; i += 4) if (big[i] > 200) { top = Math.min(top, Math.floor(i / 4000)); break; }
      let foot = 0; for (let x = 0; x < 1000; x++) if (big[(1058 * 1000 + x) * 4 + 3] > 200) foot++;
      return { id, has: hasBust(id), top, foot, full: +(face.ink * 4 / 1060000).toFixed(2), same: face.hues.some(h => street.hues.includes(h)), url: keeperPoster(id).length, data: keeperPoster(id) };
    });
  });
  assert.equal(people.length, 8); assert.equal(new Set(people.map(o => o.data)).size, 8);
  for (const o of people) { assert.ok(o.has, `${o.id} 没有立绘`); assert.ok(o.top >= 0 && o.top < 200, `${o.id} 头顶在 ${o.top}`); assert.ok(o.foot > 600, `${o.id} 身子没有画到底，会悬空`); assert.ok(o.full > 0.35, `${o.id} 太空 ${o.full}`); assert.ok(o.same, `${o.id} 和街上的小人颜色对不上`); }
  // 三个地方真的换上了，图加载得出来，没有伸出屏幕
  const shown = {};
  for (const [id, look] of [["luo", ".sbdlg-av-svg"], ["shopkeeper", ".sbmkt-av"], ["bladesmith", ".sbdlg-av-svg"]]) {
    await page.evaluate(async id => { const g = window.__STARBLADE__, f = (await import("/src/world/city-data.js")).FOLK[id]; clearInterval(window.keep); window.keep = setInterval(() => { g.enemies = []; }, 30); Object.assign(g.player, { x: f.x, y: f.y + 55, safeX: f.x, safeY: f.y + 55, vx: 0, vy: 0 }); }, id);
    await page.waitForTimeout(500); await page.keyboard.press("g"); await page.waitForFunction(look => { const i = document.querySelector(look); return i?.complete && i.naturalWidth === 1000 && i.getClientRects().length; }, look);
    shown[id] = await page.evaluate(look => { const b = document.querySelector(look).getBoundingClientRect(); return b.width > 150 && b.top > -20; }, look); await page.keyboard.press("Escape"); await page.waitForTimeout(200);
  }
  assert.deepEqual(shown, { luo: true, shopkeeper: true, bladesmith: true }); assert.deepEqual(errors, []);
  console.log(`ok 住民立绘：${people.map(o => o.id).join("、")}，对话、商店、修刀铺都换上了`);
} finally { await browser.close(); server.close(); }
