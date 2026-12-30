// 前后顺序：主角站在裂墙、近路铁门的南边，离镜头更近，要整个人画在它们前面；站在北边，下半身要被挡住。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-depth-order.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const IN_FRONT = 0.95, BEHIND = 0.9, LOST = 0.3; // 看得见的部分占整个人的多少；低于 LOST 就找不到自己了
const SAVE = JSON.stringify({ lesson: "done", introSeen: true, met: true, keys: ["harbor", "market", "forge", "ice"], seals: ["metro"], ch1Step: 16, ch1Done: true, been: ["city"], map: "city", shrine: "" });
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
page.setDefaultTimeout(40000);
page.on("pageerror", e => errors.push(e.message));
await page.addInitScript(save => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", save); }, SAVE);
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_S01_BOOTED__);
await page.click("#btn-adventure");
await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city" && window.__STARBLADE__.mode === "playing");

const spots = await page.evaluate(async () => {
  const { BREAKABLE_WALLS } = await import("/src/world/wall-breaker.js"), { SHORTCUT_GATES } = await import("/src/world/city-mechanics.js");
  const g = window.__STARBLADE__, w = g.world, p = g.player, wb = w.wallBreaker, play = w.map.play, CHANGED = 12;
  g._loop = () => {}; w.guide.skipIntro?.();
  // 同一帧画两次，一次不画主角：不一样的像素就是看得见的主角。再跟同一个位置没有墙和门时比，算出被挡掉多少
  const share = (x, y) => {
    Object.assign(p, { x, y, vx: 0, vy: 0, safeX: x, safeY: y, hp: p.maxHp, invuln: 9 }); g.keys.clear();
    for (let i = 0; i < 3; i++) { g.enemies = []; g._stepPlaying(1 / 60); }
    p.x = x; p.y = y; g.camX = x; g.camY = y; g.enemies = [];
    const scale = g.canvas.width / g.viewW * (g.camScale || 1), side = Math.round(150 * scale), shot = () => { g._render(); return g.canvas.getContext("2d").getImageData((g.canvas.width - side) >> 1, (g.canvas.height - side * 1.3) >> 1, side, side).data; };
    const count = () => {
      const withHero = shot(); w.hero = () => {}; const without = shot(); delete w.hero;
      let n = 0; for (let i = 0; i < withHero.length; i += 4) { const d = Math.abs(withHero[i] - without[i]) + Math.abs(withHero[i + 1] - without[i + 1]) + Math.abs(withHero[i + 2] - without[i + 2]); if (d > CHANGED) n += d; }
      return n;
    };
    const now = count(), draws = [[wb, "drawBelow"], [wb, "drawAbove"], [play, "_drawShortcutsBelow"], [play, "_drawShortcutsAbove"]], own = draws.map(([o, k]) => Object.getOwnPropertyDescriptor(o, k));
    draws.forEach(([o, k]) => { o[k] = () => {}; }); const clear = count(); draws.forEach(([o, k], i) => own[i] ? Object.defineProperty(o, k, own[i]) : delete o[k]);
    return +(now / clear).toFixed(2);
  };
  const things = [...BREAKABLE_WALLS.filter(b => b.dir === "h"), ...SHORTCUT_GATES];
  return things.map(o => { const x = (o.x1 + o.x2) / 2; return { name: o.name, south: share(x, o.y + 32), north: share(x, o.y - 32) }; });
});
await browser.close(); server.close();
console.log(spots.map(s => `${s.name} 南${s.south} 北${s.north}`).join("  "));
assert.deepEqual(errors, []);
assert.ok(spots.length >= 8, "裂墙和铁门都要查到");
assert.deepEqual(spots.filter(s => s.south < IN_FRONT).map(s => s.name), [], "站在南边时整个人要在前面");
assert.deepEqual(spots.filter(s => s.north > BEHIND).map(s => s.name), [], "站在北边时要被挡住一部分");
assert.deepEqual(spots.filter(s => s.north < LOST).map(s => s.name), [], "被挡住时墙和门要变淡，不能找不到自己");
console.log("PASS: 裂墙和铁门的前后顺序对");
