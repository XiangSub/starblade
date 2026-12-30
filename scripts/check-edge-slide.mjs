// 贴着斜边、弯边走要顺着滑过去，不能粘住；在弯道里斜着走不能被当成往深渊里跳；正对着深渊硬推还是会掉。
// 只差不到半个身子的拐角（桥口、墙角、箱子角）要自动绕过去；正对着墙中间推，不能自己往旁边跑。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-edge-slide.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const R_HALF = 15; // 半个身子，就是主角走路的半径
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
// 城里每面墙、每样东西的拐角：差 8 个像素就能过去，直直往前走要绕得过去；对着正中间推则一步都不许横移
const corners = await page.evaluate(async () => {
  const { cityPhysics: map } = await import("/src/world/city.js"), { BUILDINGS, PROPS } = await import("/src/world/city-data.js"), R = 15, STEP = 5.6, INSIDE = 8, RUN = 40;
  const walk = (x, y, dx, dy) => { const o = { x, y, safeX: x, safeY: y }; for (let i = 0; i < RUN; i++) { o.x += dx * STEP; o.y += dy * STEP; map.collide(o, R); } return o; };
  let tries = 0, stuck = 0, middles = 0, drift = 0;
  for (const [list, margin] of [[BUILDINGS, R], [PROPS, R * 0.8]]) for (const b of list) {
    const [x0, x1, y0, y1] = [b.x - margin, b.x + b.w + margin, b.y - margin, b.y + b.d + margin];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const face = dx > 0 ? x0 : dx < 0 ? x1 : dy > 0 ? y0 : y1, [lo, hi] = dx ? [y0, y1] : [x0, x1], at = (ahead, side) => dx ? [face + dx * ahead, side] : [side, face + dy * ahead];
      for (const [end, out] of [[lo, -1], [hi, 1]]) {
        const inside = end - out * INSIDE, clear = [-30, -15, 0, 15, 30, 60].every(k => map.walkable(...at(k, end + out * 3), R)); // 拐角外面真的有路才算
        if (!clear || hi - lo < 2 * R || !map.walkable(...at(-30, inside), R)) continue;
        const from = at(-30, inside), o = walk(...from, dx, dy); tries++; if ((o.x - from[0]) * dx + (o.y - from[1]) * dy < 90) stuck++;
      }
      if (hi - lo < 90) continue;
      const from = at(-30, (lo + hi) / 2); if (!map.walkable(...from, R)) continue;
      const o = walk(...from, dx, dy); middles++; drift = Math.max(drift, Math.abs(dx ? o.y - from[1] : o.x - from[0]));
    }
  }
  return { tries, stuck, middles, drift: Math.round(drift) };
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
// 城里每座桥的桥口：比桥面偏出去一点点，走过去、冲过去都要上得了桥，不许绊住，也不许掉下去
const mouths = await page.evaluate(async () => {
  const { PLATES } = await import("/src/world/city-data.js"), { city } = await import("/src/world/city.js"), g = window.__STARBLADE__, w = g.world, p = g.player, R = p.r, BEFORE = 50, seen = [];
  w._load(city, { x: 1400, y: 1720 });
  const enter = (x, y, [dx, dy], dash) => {
    Object.assign(p, { x, y, vx: 0, vy: 0, safeX: x, safeY: y, hp: p.maxHp, invuln: 0, hitFlash: 0, dashes: p.maxDashes, dashTimer: 0 }); w.abyssFall.reset(); g.keys.clear(); g.keys.add(dx ? (dx > 0 ? "KeyD" : "KeyA") : dy > 0 ? "KeyS" : "KeyW");
    let fell = false;
    for (let i = 0; i < 50; i++) { g.enemies = []; g.bullets.length = 0; w.strikes && (w.strikes.length = 0); if (dash && i === 1) g.buffers.dash = 0.14; g._stepPlaying(1 / 60); fell ||= !!w.abyssFall.playerFall; }
    g.keys.clear(); g.buffers.dash = 0;
    return { on: (p.x - x) * dx + (p.y - y) * dy > BEFORE + 60, fell };
  };
  for (const b of PLATES.filter(b => b.bridge)) for (const dir of [1, -1]) for (const side of [1, -1]) for (const off of [2, 7, 12, 30, 40, 55]) {
    const along = b.bridge === "x", across = along ? (side > 0 ? b.y + b.h - R * 0.6 : b.y + R * 0.6) : (side > 0 ? b.x + b.w - R * 0.6 : b.x + R * 0.6), end = along ? (dir > 0 ? b.x : b.x + b.w) : (dir > 0 ? b.y : b.y + b.h);
    const from = along ? [end - dir * BEFORE, across + side * off] : [across + side * off, end - dir * BEFORE];
    if (!city.walkable(...from, R) || city.walkable(...(along ? [end + dir * 20, from[1]] : [from[0], end + dir * 20]), R)) continue;
    for (const dash of [false, true]) seen.push({ at: from.map(Math.round).join(","), off, dash, ...enter(...from, along ? [dir, 0] : [0, dir], dash) });
  }
  return seen;
});
await browser.close(); server.close();
const near = mouths.filter(m => m.off < R_HALF), wide = mouths.filter(m => m.off > R_HALF && !m.dash);
console.log(JSON.stringify({ throne, ...walk, corners, mouths: { tries: near.length, missed: near.filter(m => !m.on).length, fell: near.filter(m => m.fell).length, wide: wide.length, wideFell: wide.filter(m => m.fell).length } }));

assert.deepEqual(errors, []);
assert.ok(maps.length >= 12, "要查到所有城外地图");
for (const map of maps) assert.ok(map.tries > 30 && map.share < STUCK_SHARE, `${map.id}：贴边斜走有 ${(map.share * 100).toFixed(0)}% 会粘住`);
assert.ok(throne.tries >= 12 && throne.least > 60, `王座圆边有地方只走得动 ${throne.least}`);
assert.ok(walk.alongTop.moved > 250 && !walk.alongTop.fell, "沿弯墙往左走要走得动");
assert.ok(walk.diagonal.moved > 180 && !walk.diagonal.fell && walk.diagonal.hurt === 0, "弯道里斜着走不能掉下去");
assert.equal(walk.straightIn.fell, true, "正对着深渊硬推还是要掉");
assert.ok(corners.tries >= 60 && corners.stuck <= corners.tries * 0.02, `城里 ${corners.tries} 个拐角有 ${corners.stuck} 个会绊住人`);
assert.ok(corners.middles >= 20 && corners.drift <= 1, `对着墙中间推，人自己横移了 ${corners.drift}`);
assert.ok(near.length >= 24, `桥口只查到 ${near.length} 次`);
assert.deepEqual(near.filter(m => !m.on || m.fell), [], "桥口差一点点也要走得上去，不能绊住或掉下去");
assert.ok(wide.length >= 4 && wide.every(m => m.fell), "离桥口太远还硬推，照样会掉");
console.log("PASS: 弯边顺滑，拐角和桥口不绊人，斜走不摔，硬推照掉");
