// 街头混混：雨港和集市街上的突击虫画成人，别处照旧是虫；只换样子，数值、受击范围和出招都不变
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-street-thugs.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", ch1Plan: 2, ch1Step: 1, shrine: "harbor" })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const { streetLook } = await import("/src/content/street-thugs.js"), { createEnemy } = await import("/src/enemies.js"), g = window.__STARBLADE__, w = g.world, out = {}; g._loop = () => {};
    const at = (x, y, type = "rusher") => createEnemy(type, x, y, 1), spots = { harbor: [960, 1696], market: [2700, 1716], forge: [3130, 520], ice: [660, 1010], core: [1760, 800] };
    out.zones = Object.fromEntries(Object.entries(spots).map(([id, [x, y]]) => [id, [w.map.area(x, y), !!streetLook(w, at(x, y))]]));
    const e = at(960, 1696), bare = { ...e }; streetLook(w, e); out.same = ["type", "r", "hp", "maxHp", "speed", "score", "shardDrop"].every(k => e[k] === bare[k]);
    const first = streetLook(w, e); Object.assign(e, { x: 3130, y: 520 }); out.keeps = streetLook(w, e) === first; // 追着人跑进熔炉区，不会变回虫
    out.kinds = new Set(Array.from({ length: 40 }, (_, i) => streetLook(w, at(900 + i * 9, 1696)))).size; out.other = streetLook(w, at(960, 1696, "shooter")); out.arena = streetLook(null, at(960, 1696));
    // 每种都真的画得出来，个子和主角差不多，各种状态都不报错
    const tall = look => { const c = Object.assign(document.createElement("canvas"), { width: 200, height: 200 }).getContext("2d"); c.translate(100, 100); look.draw(c, { ...at(960, 1696), angle: 0, state: "idle" }, 1, false); const d = c.getImageData(0, 0, 200, 200).data; let top = 200, low = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) { const y = Math.floor(i / 4 / 200); top = Math.min(top, y); low = Math.max(low, y); } for (const state of ["windup", "lunge"]) look.draw(c, { ...at(0, 0), angle: 2, state, windupAngle: 2 }, 2, true); return low - top; };
    out.tall = [...new Set(Array.from({ length: 40 }, (_, i) => streetLook(w, at(900 + i * 9, 1696))))].map(tall); return out;
  });
  assert.deepEqual(Object.fromEntries(Object.entries(r.zones).map(([id, [area, human]]) => [id, [area, human]])), { harbor: ["harbor", true], market: ["market", true], forge: ["forge", false], ice: ["ice", false], core: ["core", false] });
  assert.ok(r.same, "换样子把数值也改了"); assert.ok(r.keeps, "走到别的区就变样"); assert.equal(r.kinds, 3); assert.equal(r.other, null); assert.equal(r.arena, null);
  for (const h of r.tall) assert.ok(h >= 50 && h <= 82, `个子 ${h}，普通敌人该在 50 到 75 上下`); assert.deepEqual(errors, []); console.log(`ok 街头混混：三种样子（高 ${r.tall.join("、")}），只在雨港和集市，数值不变`);
} finally { await browser.close(); server.close(); }
