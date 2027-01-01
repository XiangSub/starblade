// 前后顺序：主角站在裂墙、近路铁门的南边，离镜头更近，要整个人画在它们前面；站在北边，下半身要被挡住。
// 贴着每一栋楼的南、东、西三面走，斗笠和身子都不能被身后的楼切掉，那栋楼也不许变透明；躲在楼后面的敌人仍然看不见。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-depth-order.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const IN_FRONT = 0.95, BEHIND = 0.9, LOST = 0.3; // 看得见的部分占整个人的多少；低于 LOST 就找不到自己了
const BESIDE_HOUSE = 0.85, FOE_BEHIND_HOUSE = 0.35; // 深色的人站在深色墙前，量出来会比 1 低一点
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
const houses = await page.evaluate(async () => {
  const { createEnemy } = await import("/src/enemies.js");
  const g = window.__STARBLADE__, w = g.world, p = g.player, v = w.view, OUT = 22, CHANGED = 12; w.guide.drawScreen = () => {}; // 敌人一出现目标栏就收成一行、箭头跟着挪，不算敌人的像素
  const box = 130 * g.canvas.width / g.viewW * (g.camScale || 1), ctx = g.canvas.getContext("2d");
  // 以 (x, y) 为脚底，量 hide() 前后有多少像素不一样
  const seen = (x, y, hide) => {
    const k = g.canvas.width / g.viewW * (g.camScale || 1), x0 = g.canvas.width / 2 + (x - g.camX) * k - box / 2, y0 = g.canvas.height / 2 + (y - g.camY) * k - box * 0.8, shot = () => { g._render(); return ctx.getImageData(x0, y0, box, box).data; };
    const a = shot(), undo = hide(), b = shot(); undo();
    let n = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); if (d > CHANGED) n += d; }
    return n;
  };
  const noHouses = run => { const own = v.blocks; v.blocks = []; try { return run(); } finally { v.blocks = own; } };
  const put = (x, y) => { Object.assign(p, { x, y, vx: 0, vy: 0, safeX: x, safeY: y, hp: p.maxHp, invuln: 9 }); g.camX = x; g.camY = y; g.enemies = []; g.bullets.length = 0; for (let i = 0; i < 6; i++) { g.time += 0.09; g._render(); } };
  const heroAway = () => { w.hero = () => {}; return () => { delete w.hero; }; };
  const sides = [], foes = [];
  for (const b of v.blocks) for (const [side, x, y] of [["南", b.x + b.w / 2, b.y + b.d + OUT], ["东", b.x + b.w + OUT, b.y + b.d * 0.6], ["西", b.x - OUT, b.y + b.d * 0.6]]) {
    if (!w.map.walkable(x, y, p.r)) continue;
    put(x, y);
    sides.push({ at: `${b.text || "楼"}${side} ${Math.round(x)},${Math.round(y)}`, share: +(seen(x, y, heroAway) / noHouses(() => seen(x, y, heroAway))).toFixed(2), alpha: +(b.alpha ?? 1).toFixed(2) });
    const fx = b.x + b.w / 2, fy = b.y - OUT; // 主角在楼南边时，楼北边贴墙站一个敌人
    if (side !== "南" || foes.length >= 8 || !w.map.walkable(fx, fy, 18) || fy < v.point(b.x, b.y, b.h)[1] + 14) continue; // 楼太矮、盖不到他脚下的不算
    g.enemies = [Object.assign(createEnemy("rusher", fx, fy), { alert: true, spawnTimer: 0 })];
    const foeAway = () => { const all = g.enemies; g.enemies = []; return () => { g.enemies = all; }; }, clear = noHouses(() => seen(fx, fy, foeAway));
    if (clear > 0) foes.push({ at: `${b.text || "楼"} ${Math.round(fx)},${Math.round(fy)}`, share: +(seen(fx, fy, foeAway) / clear).toFixed(2) });
    g.enemies = [];
  }
  return { sides, foes };
});
// 巷子里的藏匣被前面的房顶盖住时，不许画到房顶和招牌上面；走进巷子就看得见。返回 [它在画面上那一块变了多少, 房顶盖没盖住]
const chests = await page.evaluate(async () => {
  const { CITY_SECRETS } = await import("/src/world/city-mechanics.js"), g = window.__STARBLADE__, w = g.world, p = g.player, v = w.view, play = w.map.play, inn = CITY_SECRETS.find(o => o.id === "sec_h_alley_1");
  const look = (x, y) => {
    Object.assign(p, { x, y, vx: 0, vy: 0, safeX: x, safeY: y, hp: p.maxHp, invuln: 9 }); g.camX = x; g.camY = y; g.enemies = []; for (let i = 0; i < 6; i++) { g.time += 0.09; g._render(); }
    const k = g.canvas.width / g.viewW * g.camScale, side = Math.round(46 * k), shot = () => { g._render(); return g.canvas.getContext("2d").getImageData(Math.round(g.canvas.width / 2 + (inn.x - g.camX) * k - side / 2), Math.round(g.canvas.height / 2 + (inn.y - 4 - g.camY) * k - side / 2), side, side).data; };
    const a = shot(), draw = play._drawSecretsAbove; play._drawSecretsAbove = () => {}; const b = shot(); play._drawSecretsAbove = draw;
    let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 12) n++; return +(n / (a.length / 4)).toFixed(2);
  };
  return { street: look(610, 1772), alley: look(560, 2007) };
});
// 城外的图不许冒出城里的灯笼：站到同一个坐标，数画了几个灯笼
const strays = await page.evaluate(async () => {
  const { regions, hiddenRegions } = await import("/src/world/region.js"), g = window.__STARBLADE__, w = g.world, real = w.view.constructor.prototype._paintLantern;
  const drawn = view => { let n = 0; const own = view.point; view.point = (...a) => { n++; return own.apply(view, a); }; Object.assign(view.cam, { x: 2400, y: 1640, vw: 1280, vh: 720 }); view._drawMarketLanterns(document.createElement("canvas").getContext("2d"), 1); delete view.point; return n; };
  return { city: drawn(w.map.scene), others: [...regions, ...hiddenRegions].map(({ id }) => { const map = w._mapOf(id); return drawn(map.scene ||= map.view()); }), painter: typeof real };
});
await browser.close(); server.close();
console.log(spots.map(s => `${s.name} 南${s.south} 北${s.north}`).join("  "));
console.log(`贴着楼站 ${houses.sides.length} 处，最少看得见 ${Math.min(...houses.sides.map(o => o.share))}；楼后面的敌人 ${houses.foes.map(o => `${o.at} 看得见 ${o.share}`).join("，")}`);
assert.deepEqual(errors, []);
assert.ok(houses.sides.length >= 50, "每栋楼的三面都要查到");
assert.deepEqual(houses.sides.filter(o => o.share < BESIDE_HOUSE), [], "贴着楼站，人不能被身后的楼切掉");
assert.deepEqual(houses.sides.filter(o => o.alpha < 0.95), [], "人站在楼前面，楼不许变透明");
assert.ok(houses.foes.length >= 2 && houses.foes.every(o => o.share < FOE_BEHIND_HOUSE), "躲在楼后面的敌人要被楼挡住");
assert.ok(chests.street < 0.02, `在街上看，藏匣盖在「旅店」招牌上：${chests.street}`); assert.ok(chests.alley > 0.2, `走进巷子看不见藏匣：${chests.alley}`);
assert.ok(strays.city > 0 && strays.others.length >= 12, "集市要有灯笼，城外的图都要查到");
assert.deepEqual(strays.others.filter(n => n > 0), [], "城外的图里冒出了集市的灯笼");
assert.ok(spots.length >= 8, "裂墙和铁门都要查到");
assert.deepEqual(spots.filter(s => s.south < IN_FRONT).map(s => s.name), [], "站在南边时整个人要在前面");
assert.deepEqual(spots.filter(s => s.north > BEHIND).map(s => s.name), [], "站在北边时要被挡住一部分");
assert.deepEqual(spots.filter(s => s.north < LOST).map(s => s.name), [], "被挡住时墙和门要变淡，不能找不到自己");
console.log("PASS: 裂墙、铁门和楼房的前后顺序都对");
