// 镜头跟随。首领战：他快出画或要钻到血条底下时镜头让一让；主角不出中间那块；没有首领、首领没醒、离得太远时和平常一样；不甩。来回闪的大招：主角不出画面，镜头停在中间，不跟着一跳一跳。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-boss-framing.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { bossNudge } from "../src/game/camera-follow.js";

const view = { w: 1920, h: 1080, scale: 1.94 }, hero = { x: 0, y: 0 }, at = (x, y) => bossNudge(hero, hero, { x, y, r: 45 }, view), still = ({ x, y }) => !x && !y;
assert.ok(still(at(0, 0)), "首领就在跟前，镜头不动");
assert.ok(still(at(150, 100)), "首领在画面里，镜头不动");
assert.ok(at(0, -260).y < -60 && at(0, -260).x === 0, "首领到了血条底下，镜头往上让");
assert.ok(at(0, 260).y > 40, "首领到了下边，镜头往下让");
assert.ok(at(470, 0).x > 50 && at(-470, 0).x < -50, "首领到了左右两边也让");
assert.ok(Math.abs(at(0, -600).y) <= 1080 / 1.94 * 0.28 + 1e-6, "再远也不把主角挤到画面边上");
assert.ok(still(at(0, -801)), "离得太远就不管他");
assert.ok(Math.abs(at(0, -799).y) < 3, "从管到不管是慢慢过渡的，不会突然跳");

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "16131";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", ch1Plan: 2 })));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city");
  const seen = await page.evaluate(async () => {
    const { stepIndex } = await import("/src/world/chapter-ids.js");
    const g = window.__STARBLADE__, w = g.world, p = g.player; g._loop = () => {};
    Object.assign(w.save, { keys: [], ch1Done: false, ch1Step: stepIndex("lord_harbor") }); const city = w._mapOf("city"); w._load(city, city.start); w.skipAreaEntry();
    const lord = g.enemies.find(e => e.type === "lord_harbor"), home = { x: lord.x, y: lord.y + 60 }; let spot = [0, 0]; // 首领只占位置：不走路、不被墙挤开
    for (const [i, axis] of ["x", "y"].entries()) Object.defineProperty(lord, axis, { get: () => home[axis] + spot[i], set() {}, configurable: true });
    // 主角站在 home，首领按 path(秒) 站位；准星一直指着 aim。返回最后一帧两人在画面上的位置（占几成）和镜头最快一帧挪了几像素
    const run = (seconds, path, { alert = true, foes = [lord], aim = [0, 0] } = {}) => {
      g.enemies = foes; Object.assign(p, home, { vx: 0, vy: 0 }); g.camX = home.x; g.camY = home.y; g.camFrame = null; let fast = 0;
      for (let i = 1; i <= seconds * 60; i++) {
        spot = path(i / 60); Object.assign(lord, { alert, hp: lord.maxHp, state: "idle", stateTimer: 9, lost: 0 }); Object.assign(p, home, { invuln: 9, hp: p.maxHp }); g.bullets.length = 0; g.hazards.length = 0;
        g.mouseX = (p.x + aim[0] - g.camX) * g.camScale + g.viewW / 2; g.mouseY = (p.y + aim[1] - g.camY) * g.camScale + g.viewH / 2;
        const [cx, cy] = [g.camX, g.camY]; g._stepPlaying(1 / 60); if (i > 20) fast = Math.max(fast, Math.hypot(g.camX - cx, g.camY - cy) * g.camScale);
      }
      const on = o => [(o.x - g.camX) * g.camScale / g.viewW + 0.5, (o.y - g.camY) * g.camScale / g.viewH + 0.5];
      return { boss: on({ x: home.x + path(seconds)[0], y: home.y + path(seconds)[1] }), hero: on(p), fast, r: lord.r * g.camScale / g.viewH };
    };
    const still = (x, y) => () => [x, y];
    return {
      above: run(2, still(0, -270)), below: run(2, still(0, 270)), right: run(2, still(480, 0)), near: run(2, still(120, 0)),
      asleep: run(1, still(0, -270), { alert: false }), alone: run(1, still(0, -270), { foes: [] }),
      swing: run(4, t => [Math.floor(t / 0.8) % 2 ? 480 : -480, 0]),
    };
  });
  // 太刀、双匕的 Q 在人堆里来回闪：六个人散在四周，记主角离画面中心最远多少、在画面边上待了几帧、镜头一共走了多少路
  const blinks = await page.evaluate(async () => {
    const { pressUlt } = await import("/src/game/ult.js"), { createEnemy } = await import("/src/enemies.js"), { characterStore } = await import("/src/characters.js");
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, open = w.map.walkable.bind(w.map); w.map.walkable = () => true;
    for (const id of ["katana", "daggers"]) {
      g.selectWeapon(id); p.ult = null; const [x, y] = [p.x, p.y], ring = [[0, -185], [40, 180], [-300, -30], [310, 20], [30, -190], [-20, 185]];
      const spots = ring.map(([a, b]) => ({ x: x + a, y: y + b })), foes = spots.map(o => Object.assign(createEnemy("rusher", o.x, o.y, 1, 1), { hp: 1e6, maxHp: 1e6, alert: true, armor: 0 }));
      g.enemies = foes; g.camX = x; g.camY = y; g.camFrame = null; p.energy = 100; p.dashTimer = 0; pressUlt(g); g.keys.clear(); let worst = 0, lost = 0, travel = 0, hops = 0;
      for (let i = 0; i < 420 && (i < 30 || p.ult); i++) {
        foes.forEach((e, k) => Object.assign(e, spots[k], { state: "idle", stateTimer: 9 })); p.invuln = 9; const was = [p.x, p.y], cam = [g.camX, g.camY]; g._stepPlaying(1 / 60);
        if (Math.hypot(p.x - was[0], p.y - was[1]) > 60) hops++; travel += Math.hypot(g.camX - cam[0], g.camY - cam[1]);
        const off = Math.max(Math.abs(p.x - g.camX) * g.camScale / g.viewW, Math.abs(p.y - g.camY) * g.camScale / g.viewH); worst = Math.max(worst, off); if (off > 0.47) lost++;
      }
      out[id] = { hero: characterStore.getActive().id, hops, lost, worst: +worst.toFixed(2), travel: Math.round(travel * g.camScale) };
    }
    w.map.walkable = open; return out;
  });
  for (const [id, b] of Object.entries(blinks)) {
    assert.ok(b.hops >= 3, `${id} 的大招确实在来回闪：${JSON.stringify(b)}`);
    assert.ok(b.lost <= 3 && b.worst < 0.6, `${id} 来回闪的时候主角几乎一直在画面里：${JSON.stringify(b)}`);
    assert.ok(b.travel < 180 * b.hops, `${id} 来回闪的时候镜头不跟着甩：${JSON.stringify(b)}`);
  }
  const centre = ([x, y]) => Math.abs(x - 0.5) < 0.01 && Math.abs(y - 0.5) < 0.01;
  assert.ok(seen.above.boss[1] - seen.above.r * 1.4 > 0.07, `首领在上面时不被血条盖住：${JSON.stringify(seen.above)}`);
  assert.ok(seen.below.boss[1] + seen.below.r * 1.4 < 0.96, `首领在下面时不出画：${JSON.stringify(seen.below)}`);
  assert.ok(seen.right.boss[0] < 0.95, `首领在右边时不出画：${JSON.stringify(seen.right)}`);
  for (const k of ["above", "below", "right", "swing"]) assert.ok(Math.abs(seen[k].hero[0] - 0.5) <= 0.205 && Math.abs(seen[k].hero[1] - 0.5) <= 0.285, `主角还在画面中间那块：${k} ${seen[k].hero}`);
  for (const k of ["near", "asleep", "alone"]) assert.ok(centre(seen[k].hero), `这时候镜头和平常一样：${k} ${seen[k].hero}`);
  assert.ok(seen.swing.fast < 16, `首领来回冲时镜头不甩，一帧最多挪 ${seen.swing.fast.toFixed(1)} 像素`);
  assert.deepEqual(errors, []);
  console.log("首领战镜头检查通过", JSON.stringify(seen), JSON.stringify(blinks));
} finally { await browser?.close(); server.kill(); }
