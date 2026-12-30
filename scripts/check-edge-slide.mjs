// 贴着斜边、弯边走要顺着滑过去，不能粘住；在弯道里斜着走不能被当成往深渊里跳；正对着深渊硬推还是会掉。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-edge-slide.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const STUCK_SHARE = 0.15; // 真正的死角允许走不动，图书馆书架多，死角也最多
const SAVE = JSON.stringify({ lesson: "done", introSeen: true, met: true, keys: ["harbor", "market", "forge", "ice"], seals: ["metro", "prison"], ch1Step: 10, ch1Done: true, been: ["city", "metro", "prison"], map: "prison", clock: 3000 });
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
page.setDefaultTimeout(40000);
page.on("pageerror", e => errors.push(e.message));

// 每张城外图沿边取点，斜着往边上推一秒左右，看有多少次几乎没动
await page.goto(url + "package.json");
const maps = await page.evaluate(async () => {
  const { regions, hiddenRegions, openRegion } = await import("/src/world/region.js"), R = 15, STEP = 5.6, DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
  return [...regions, ...hiddenRegions].map(({ id }) => {
    const map = openRegion(id); let tries = 0, stuck = 0;
    for (let y = 60; y < map.H; y += 90) for (let x = 60; x < map.W; x += 90) {
      if (!map.walkable(x, y, R) || map.depth(x, y) > 40) continue;
      const gx = map.depth(x + 18, y) - map.depth(x - 18, y), gy = map.depth(x, y + 18) - map.depth(x, y - 18), slope = Math.hypot(gx, gy) || 1;
      for (const [dx, dy] of DIRS) {
        const into = -(dx * gx + dy * gy) / slope;
        if (into < 0.25 || into > 0.88) continue; // 只看斜着往边上推的
        const o = { x, y, safeX: x, safeY: y };
        for (let i = 0; i < 50; i++) { o.x += dx * STEP; o.y += dy * STEP; map.collide(o, R); }
        tries++; if (Math.hypot(o.x - x, o.y - y) < 45) stuck++;
      }
    }
    return { id: map.id, tries, share: +(stuck / Math.max(1, tries)).toFixed(3) };
  });
});
// 最终首领的圆形王座：贴着圆边斜走
const throne = await page.evaluate(async () => {
  const { cityPhysics } = await import("/src/world/city.js"), { THRONE } = await import("/src/world/city-data.js"), R = 15, moved = [];
  for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12, far = THRONE.r - 12, o = { x: THRONE.x + Math.cos(a) * far, y: THRONE.y + Math.sin(a) * far }, from = { ...o };
    if (!cityPhysics.walkable(o.x, o.y, R)) continue;
    for (let i = 0; i < 40; i++) { o.x += Math.cos(a + 0.9) * 5.6; o.y += Math.sin(a + 0.9) * 5.6; cityPhysics.collide(o, R); }
    moved.push(Math.round(Math.hypot(o.x - from.x, o.y - from.y)));
  }
  return { tries: moved.length, least: Math.min(...moved) };
});
console.log(maps.map(m => `${m.id} ${(m.share * 100).toFixed(1)}%`).join("  "));

// 真游戏里走一遍：监狱高塔的弯道
await page.addInitScript(save => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", save); }, SAVE);
await page.goto(url);
await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_S01_BOOTED__);
await page.click("#btn-adventure");
await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "prison" && window.__STARBLADE__.mode === "playing");
const walk = await page.evaluate(() => {
  const g = window.__STARBLADE__, w = g.world, p = g.player; g._loop = () => {}; w.guide.skipIntro?.();
  const hold = (x, y, keys, steps) => {
    Object.assign(p, { x, y, vx: 0, vy: 0, safeX: undefined, hp: p.maxHp, invuln: 0, hitFlash: 0 }); w.abyssFall.reset(); g.keys.clear(); keys.forEach(k => g.keys.add(k));
    let fell = false;
    for (let i = 0; i < steps; i++) { g.enemies = []; g.bullets.length = 0; w.strikes && (w.strikes.length = 0); p.dashTimer = 0; g._stepPlaying(1 / 60); fell ||= !!w.abyssFall.playerFall; }
    g.keys.clear();
    return { moved: Math.round(Math.hypot(p.x - x, p.y - y)), fell, hurt: Math.round(p.maxHp - p.hp) };
  };
  return { alongTop: hold(1871, 268, ["KeyA"], 60), diagonal: hold(2380, 1095, ["KeyS", "KeyA"], 60), straightIn: hold(2380, 1095, ["KeyA"], 60) };
});
await browser.close(); server.close();
console.log(JSON.stringify({ throne, ...walk }));

assert.deepEqual(errors, []);
assert.ok(maps.length >= 12, "要查到所有城外地图");
for (const map of maps) assert.ok(map.tries > 30 && map.share < STUCK_SHARE, `${map.id}：贴边斜走有 ${(map.share * 100).toFixed(0)}% 会粘住`);
assert.ok(throne.tries >= 12 && throne.least > 60, `王座圆边有地方只走得动 ${throne.least}`);
assert.ok(walk.alongTop.moved > 250 && !walk.alongTop.fell, "沿弯墙往左走要走得动");
assert.ok(walk.diagonal.moved > 180 && !walk.diagonal.fell && walk.diagonal.hurt === 0, "弯道里斜着走不能掉下去");
assert.equal(walk.straightIn.fell, true, "正对着深渊硬推还是要掉");
console.log("PASS: 弯边顺滑，斜走不摔，硬推照掉");
