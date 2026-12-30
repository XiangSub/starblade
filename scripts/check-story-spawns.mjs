// 从不同方向走进每一处主线遭遇，检查整批敌人的落脚点。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-story-spawns.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ lesson: "done", introSeen: true })));
  await page.goto(`http://127.0.0.1:${server.address().port}/?seed=2734`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city");
  const result = await page.evaluate(async () => {
    const { CHAPTER_1_STEPS } = await import("/src/world/story-ch1.js");
    const { FOLK } = await import("/src/world/city-data.js");
    const g = window.__STARBLADE__, { fight, map } = g.world, p = g.player;
    g._loop = () => {};
    // 在同一帧里连续试站位，不叠放几千次出场特效。
    g.vfx.addRing = g.vfx.spawnSparks = g.audio.playWarning = g.showBanner = () => {};
    const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 72;
    const stats = {}, sample = {}, residents = [...Object.values(FOLK), ...map.shrines];
    let waves = 0, foes = 0, retries = 0;
    for (const step of CHAPTER_1_STEPS.filter(s => s.fight)) {
      for (const radius of [0, 80, 120, 178, 260, 269, 330, 450, 565, 680, 750]) for (let i = 0; i < 64; i++) {
        const angle = i * Math.PI / 32, vx = Math.cos(angle), vy = Math.sin(angle);
        const x = step.x - radius * vx, y = step.y - radius * vy;
        if (!map.walkable(x, y, p.r)) continue;
        Object.assign(p, { x, y, vx: vx * 120, vy: vy * 120 });
        for (const [wave, types] of step.fight.waves.entries()) {
          if (!wave && radius > 270) continue;
          fight.id = step.id; fight.wave = wave; fight._spawn(step.fight);
          // 退到主战场外的死巷可以暂缓出场。回到街上后，必须由 update 补齐原来那一波。
          if (!fight.running) {
            if (radius < 270 || fight.foes.length || g.enemies.some(e => e.fight) || fight.wait <= 0) {
              throw Error(`${step.id} 第 ${wave + 1} 批在 (${x}, ${y}) 无法正常出场`);
            }
            retries++;
            g.world.save.ch1Step = step.step - 1;
            Object.assign(p, { x: step.x, y: step.y });
            for (let frame = 0; frame < 30 && !fight.running; frame++) fight.update(1 / 60);
            if (!fight.running || fight.wave !== wave) throw Error(`${step.id} 第 ${wave + 1} 批退回街上没有接着打`);
          }
          if (fight.foes.length !== types.length) throw Error("出场数量改变");
          waves++;
          for (const [j, e] of fight.foes.entries()) {
            foes++;
            const issue = reason => {
              stats[reason] = (stats[reason] || 0) + 1;
              sample[reason] ??= [step.id, wave, x, y, e.x, e.y].map(v => typeof v === "number" ? Math.round(v) : v);
            };
            if (!map.walkable(e.x, e.y, Math.max(20, e.r)) || !map.sight(p.x, p.y, e.x, e.y)) issue("隔墙");
            if (Math.hypot(e.x - p.x, e.y - p.y) < 110) issue("贴脸");
            if (g.barrels.some(b => b.hp > 0 && near(e, b))) issue("油桶");
            if (residents.some(o => near(e, o))) issue("住民或存档点");
            if (fight.foes.slice(0, j).some(o => near(e, o))) issue("同伴");
          }
          fight.clear();
          Object.assign(p, { x, y });
        }
      }
    }
    // 小怪跑到楼后面看不见人：两秒多就回到玩家附近；玩家自己走远了不追
    const step = CHAPTER_1_STEPS.find(s => s.id === "first_fight"), HIDE = [803, 1360], back = {};
    g.world.save.ch1Step = step.step - 1;
    Object.assign(p, { x: step.x, y: step.y, vx: 0, vy: 0 }); fight.id = step.id; fight.wave = 0; fight._spawn(step.fight);
    const hide = () => { for (const e of fight.foes) Object.assign(e, { x: HIDE[0], y: HIDE[1], hidden: 0 }); }, wait = seconds => { for (let i = 0; i < seconds * 60; i++) fight._bringBack(1 / 60); };
    hide(); back.hidden = !map.sight(p.x, p.y, ...HIDE); wait(1.5); back.early = fight.foes.every(e => e.x === HIDE[0]); wait(1);
    back.seen = fight.foes.map(e => map.sight(p.x, p.y, e.x, e.y) && map.walkable(e.x, e.y, Math.max(20, e.r)) && Math.hypot(e.x - p.x, e.y - p.y) > 110); back.apart = !near(fight.foes[0], fight.foes[1]);
    // 暂时无处落脚时不能每帧扫描整条街，也不能把敌人删掉或直接算赢。
    const spot = fight._spot;
    let attempts = 0;
    fight._spot = () => { attempts++; };
    hide(); wait(3.2);
    back.blocked = attempts > 0 && attempts <= fight.foes.length * 6 && fight.foes.every(e => e.x === HIDE[0]);
    fight._spot = spot; wait(0.3);
    back.recovered = fight.foes.every(e => map.sight(p.x, p.y, e.x, e.y));
    hide(); [p.x, p.y] = map.street(step.x + 1100, step.y); wait(4); back.left = fight.foes.every(e => e.x === HIDE[0]); fight.clear();
    return { waves, foes, retries, stats, sample, back };
  });
  console.log(JSON.stringify(result));
  assert.ok(result.waves > 6000 && result.foes > 15000);
  assert.deepEqual(result.stats, {});
  assert.deepEqual(result.back, { hidden: true, early: true, seen: [true, true], apart: true, blocked: true, recovered: true, left: true }, "小怪卡在楼后面没有回来，或者玩家走远了还追");
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
}
