// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-dagger-step.mjs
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
  page.setDefaultTimeout(10000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({
    lesson: "done", introSeen: true, ch1Plan: 2, ch1Step: 2, shrine: "harbor", visitedShrines: ["harbor"], ch1Fights: ["first_fight"],
  })));
  await page.goto(`http://127.0.0.1:${server.address().port}/?seed=2734`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.evaluate(() => window.__STARBLADE__.selectWeapon("daggers"));
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.active);
  await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player;
    const { createEnemy } = await import("/src/enemies.js");
    g._loop = () => {}; w.skipAreaEntry(); w.streetEvents.update = () => {};
    const tick = (n = 1) => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
    const reset = (x = 760, y = 1720) => {
      g.vfx.clearArena(); g._clearInputs(); g.keys.clear(); g.enemies = []; g.barrels = []; g.bullets.length = 0;
      g.hitstop = g.slowMoTimer = 0; g.timeScale = 1;
      Object.assign(p, { x, y, safeX: x, safeY: y, vx: 0, vy: 0, hp: p.maxHp, stamina: 2, shadowStep: null,
        slashCd: 0, dashTimer: 0, comboStep: 0, parryActive: 0, parryCd: 0, critChance: 0, invuln: 0, energy: 0 });
      g.mouseX = g.viewW - 80; g.mouseY = g.viewH / 2; g.camX = x; g.camY = y;
      tick(); g._render();
    };
    const spawn = (state = "idle") => {
      const e = createEnemy("rusher", p.x + 145, p.y, 1);
      Object.assign(e, { state, stateTimer: 9, hp: 900, maxHp: 900, angle: Math.PI, alert: true });
      g.enemies.push(e); g.enemyGrid.rebuild(g.enemies);
      return e;
    };
    const hits = [], counters = [];
    g.events.on("hit", ev => hits.push([ev.isCrit, ev.damage]));
    g.events.on("parry", ev => counters.push(ev.enemies.length));
    window.t = { g, w, p, tick, reset, spawn, hits, counters };
    reset(); spawn();
  });
  const mouse = async button => page.mouse.click(1720, 540, { button });
  await mouse("right");
  const first = await page.evaluate(() => {
    const { g, p, tick, hits, counters } = window.t;
    tick(); g._syncHud(); g._render();
    return [p.x > g.enemies[0].x, p.shadowStep.charges, p.shadowStep.t, p.stamina, hits.length, counters.length, p.parryActive];
  });
  assert.deepEqual(first, [true, 1, 1.5, 2, 1, 0, 0], "影步应穿身背刺，不能同时弹反、消耗闪避或重复计伤");
  assert.match(await page.innerText("#weapon-state-label"), /左键追击/);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/step.png" });
  await mouse("left");
  const follow = await page.evaluate(() => {
    const { g, p, tick, hits } = window.t;
    tick(6); g._syncHud(); g._render();
    return [hits.length, hits[1]?.[0], p.shadowStep.follow];
  });
  assert.deepEqual(follow, [2, true, 0], "穿身后原地接左键必须回身命中，追击只用一次");
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/follow.png" });
  await page.evaluate(() => { const { reset, spawn, g } = window.t; reset(); spawn("windup"); g.settings.setKeybind("parry", "KeyH"); });
  await page.keyboard.down("KeyH");
  await page.evaluate(() => window.t.tick());
  await page.keyboard.down("KeyH"); // 浏览器的自动重复按键
  await page.keyboard.up("KeyH");
  const counter = await page.evaluate(() => {
    const { g, p, tick, counters } = window.t;
    tick(7); g._syncHud(); g._render();
    return [counters, g.stats.parries, p.shadowStep.charges, g.enemies[0].stunTimer > 0, p.parryCd, p.energy > 0];
  });
  assert.deepEqual(counter, [[1], 1, 1, true, 0, true], "看破只触发一次旧弹反奖励");
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/counter.png" });

  const result = await page.evaluate(async () => {
    const { g, w, p, tick, reset, spawn } = window.t, out = {};
    const { isOpen } = await import("/src/content/dagger-step.js");
    reset();
    const press = () => { g.buffers.parry = 0.14; tick(); };
    const charges = () => p.shadowStep.charges;
    press(); press(); const end = p.x; press();
    out.empty = [charges(), p.x === end, Math.round(end - 760), p.stamina];
    g.selectWeapon("katana"); tick(60); g.selectWeapon("daggers");
    out.swap = [charges(), p.shadowStep.t > 1 && p.shadowStep.t < 1.1];
    tick(177); out.recover = [charges()]; tick(); out.recover.push(charges());
    tick(240); out.recover.push(charges());
    out.ready = g.weapon.status(g)?.bright;
    tick(24); out.idle = g.weapon.status(g);
    reset(); spawn(); press(); g.enemies = []; tick(52);
    out.expired = p.shadowStep.follow;
    reset(410, 1530);
    out.gate = isOpen(g, 410, 1400);
    w.save.shortcuts.push("harbor_alley"); out.opened = isOpen(g, 410, 1400);
    reset(417, 1860); out.wall = isOpen(g, 417, 1970);
    reset(700, 1200); out.abyss = isOpen(g, 700, 1060);
    reset(900, 1630); out.house = isOpen(g, 900, 1430);
    reset(1480, 1450); press(); out.blocked = [charges(), Math.round(p.x)];
    reset(); g.pillars.push({ x: 825, y: 1720, r: 24 }); out.pillar = isOpen(g, 905, 1720);
    out.errors = g.frameErrorCount || 0;
    return out;
  });
  assert.deepEqual(result, { empty: [0,true,300,2], swap: [0,true], recover: [0,1,2], ready: true, idle: null, expired: 0,
    gate: false, opened: true, wall: false, abyss: false, house: false, blocked: [2,1480], pillar: false, errors: 0 });
  assert.deepEqual(errors, []);
  console.log("PASS 双刀背刺、必暴追击、看破、改键、充能、切换与地形阻挡");
} finally {
  await browser?.close();
  server.close();
}
