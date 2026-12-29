// V0119 冰弦弓擦弹反击检查：擦弹时间慢半拍，连射六支自动分给六个目标（不足六敌时均分循环）。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-bow-counter.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const B = await import("../src/content/bow.js");
assert.equal(B.BOW_COUNTER_ARROWS, 6);
assert.equal(B.BOW_COUNTER_DAMAGE, 38);
assert.equal(B.BOW_COUNTER_INTERVAL, 0.05);
assert.equal(B.BOW_COUNTER_SLOWMO, 1.35);
assert.equal(B.BOW_COUNTER_COOLDOWN, 0.85);
assert.equal(B.BOW_COUNTER_SPEED, 1250);
assert.equal(typeof B.performBowGrazeCounter, "function");

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14691 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(350);

  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const mod = await import("/src/content/bow.js");
    const adef = mod.bow, doCounter = mod.performBowGrazeCounter;
    const { createEnemy } = await import("/src/enemies.js");
    const { droneStore } = await import("/src/companion.js");
    droneStore.equip("none");
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const waitFor = async (pred, max = 4500) => { const t0 = Date.now(); while (!pred() && Date.now() - t0 < max) await sleep(20); return pred(); };
    const out = {};
    let p;
    const fresh = () => {
      g.selectWeapon("bow");
      g.startRun(true);
      g.enemies = []; g.bullets = []; g.pillars = [];
      p = g.player;
      p.invuln = 1e9; p.x = g.arenaW * 0.42; p.y = g.arenaH * 0.5; p.aimAngle = 0; p.critChance = 0; p.dmgMult = 1;
      g.lastBowCounter = null; g.lastBowCounterVolley = null;
      adef.update(g, 0);
      return p;
    };
    const mk = (x, y, hp = 5000) => { const e = createEnemy("rusher", x, y, 1, {}); e.hp = e.maxHp = hp; e.speed = 0; e.knockImmune = true; e.armor = false; return e; };

    // 1) 真实冲刺擦弹触发：六个目标各分一支，额外第七个远处目标不分
    fresh();
    const near = [], far = [];
    const angles = [0, 1.05, 2.1, 3.14, 4.18, 5.24];
    // 第 7 个远处敌人放远一点，确保最近 6 个优先
    const farE = mk(p.x + 390, p.y); far.push(farE);
    angles.forEach((a, i) => { const r = 140 + (i % 2) * 20; near.push(mk(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r)); });
    g.enemies = [...near, farE];
    // 将远处的敌人移开，避免与某些近敌同角度影响排序
    farE.x = p.x + 390; farE.y = p.y + 5;
    const counterEvents = [], arrowEvents = [], volleyEvents = [];
    g.events.on("bow:counter", d => { if (d.counter) counterEvents.push({ ...d.counter, slowMoNow: +g.slowMoTimer.toFixed(3), timeScaleNow: +g.timeScale.toFixed(3) }); });
    g.events.on("bow:counter_arrow", d => { if (d.arrow) arrowEvents.push({ targetId: d.targetId, index: d.index, damage: d.arrow.dmg, bowType: d.arrow.bowType, x: +d.arrow.x.toFixed(1), y: +d.arrow.y.toFixed(1) }); });
    g.events.on("bow:counter_volley", d => { if (d.volley) volleyEvents.push({ ...d.volley }); });
    // 真实擦弹：玩家旁放一颗敌弹，按空格冲刺
    g.bullets = [{ x: p.x + 42, y: p.y, vx: 0, vy: 0, r: 8, dmg: 4, color: "#c084fc", friendly: false, life: 99, angle: 0 }];
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", bubbles: true }));
    await waitFor(() => !!g.lastBowCounter, 800);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space", bubbles: true }));
    const firstCounter = g.lastBowCounter ? { ...g.lastBowCounter } : null;
    const firstEvent = counterEvents[0] ? { ...counterEvents[0] } : null;
    // 冷却中再次触发 dodge 不重复
    const countersBefore = p.bowState.counterVolleys;
    g.events.emit("dodge", { player: p });
    const cooldown = { last: g.lastBowCounter ? { ...g.lastBowCounter } : null, countersDelta: p.bowState.counterVolleys - countersBefore, arrowsSoFar: arrowEvents.length };
    // 等待六箭全部命中
    await waitFor(() => near.every(e => e.hp < 5000) && g.lastBowCounterVolley, 5000);
    if (!g.lastBowCounterVolley) await waitFor(() => !!g.lastBowCounterVolley, 2500);
    g._render();
    out.six = {
      grazed: g.stats.perfectDodges, firstCounter, firstEvent,
      cooldown, counterEvents: counterEvents.length,
      arrowEvents: arrowEvents.slice(), uniqueArrowTargets: [...new Set(arrowEvents.map(a => a.targetId))],
      nearHps: near.map(e => e.hp), nearHpMinus: near.map(e => 5000 - e.hp),
      farHp: farE.hp, farTargeted: arrowEvents.some(a => a.targetId === farE.id) || (firstCounter?.targets || []).includes(farE.id),
      nearTargetedAll: near.every(e => (firstCounter?.targets || []).includes(e.id)),
      volley: g.lastBowCounterVolley ? { ...g.lastBowCounterVolley } : null,
      volleyEvents: volleyEvents.map(v => ({ arrows: v.arrows, fired: v.fired, hits: v.hits, uniqueTargets: v.uniqueTargets, duration: v.duration })),
      state: { counterVolleys: p.bowState.counterVolleys, counterShots: p.bowState.counterShots, counterHits: p.bowState.counterHits, counterLog: p.bowState.counterLog.length, volleysLog: p.bowState.counterVolleysLog.length, volleyNull: p.bowState.counterVolley === null },
      slowMo: g.slowMoTimer, slowMoFlags: { audioSlow: true },
    };

    // 2) 少于六敌：循环均分（2 敌各 3 箭）
    fresh();
    const a2 = mk(p.x + 120, p.y), b2 = mk(p.x + 160, p.y + 40);
    g.enemies = [a2, b2];
    const ce2 = [], ae2 = [];
    const offC2 = g.events.on("bow:counter", d => { if (d.counter) ce2.push({ ...d.counter }); });
    const offA2 = g.events.on("bow:counter_arrow", d => { if (d.arrow) ae2.push(d.targetId); });
    adef.update(g, 0);
    const rec2 = doCounter(g);
    await waitFor(() => g.lastBowCounterVolley && g.lastBowCounterVolley.volleyId === rec2.volleyId, 5000);
    const arrowTargets2 = ae2.slice();
    offC2?.(); offA2?.();
    out.two = {
      rec: rec2 ? { ok: rec2.ok, arrows: rec2.arrows, uniqueTargets: rec2.uniqueTargets, targets: rec2.targets?.slice(), slowMo: rec2.slowMo } : null,
      arrowTargets: arrowTargets2, hpA: a2.hp, hpB: b2.hp, hps: [a2.hp, b2.hp],
      volley: g.lastBowCounterVolley ? { ...g.lastBowCounterVolley } : null,
      slowMoTimer: +g.slowMoTimer.toFixed(2),
    };

    // 3) 无目标：仍连射六支，不报错
    fresh();
    g.enemies = []; g.bullets = [];
    let ce3 = 0, ae3 = 0;
    g.events.on("bow:counter", () => ce3++);
    g.events.on("bow:counter_arrow", () => ae3++);
    const rec3 = doCounter(g);
    await waitFor(() => ae3 >= 6, 3000);
    await sleep(80);
    g._render();
    out.empty = { ok: rec3.ok, arrows: rec3.arrows, uniqueTargets: rec3.uniqueTargets, targets: rec3.targets, counterEvents: ce3, arrowEvents: ae3, shots: p.bowState.counterShots, bulletsInAir: g.bullets.filter(b => b.bowType === "counter").length };

    // 4) 其它兵器擦弹不触发冰弦弓反击
    fresh();
    const volleysBefore = p.bowState.counterVolleys;
    g.selectWeapon("katana");
    g.events.emit("dodge", { player: p });
    await adef.update(g, 0.05);
    out.otherWeapon = { weapon: g.weapon.id, volleysBefore, volleysAfter: p.bowState.counterVolleys };
    g.selectWeapon("bow"); g.lastBowCounter = null;
    g.events.emit("dodge", { player: g.player });
    out.otherWeapon.bowAfter = g.lastBowCounter ? g.lastBowCounter.ok : null;
    return out;
  });

  // 断言 1
  assert.equal(r.six.grazed, 1, "真实冲刺擦弹未触发完美擦弹");
  assert.equal(r.six.firstCounter?.ok, true, "冰弦弓擦弹反击未触发");
  assert.equal(r.six.firstCounter?.type, "bow_graze_counter");
  assert.equal(r.six.firstCounter?.arrows, 6);
  assert.equal(r.six.firstCounter?.targets.length, 6);
  assert.equal(r.six.firstCounter?.uniqueTargets, 6, "六支箭应分给六个不同目标");
  assert.equal(r.six.nearTargetedAll, true, "六个近处目标未全部分配");
  assert.equal(r.six.farTargeted, false, "远处第 7 个目标不应被分配");
  assert.equal(r.six.firstEvent?.slowMoNow >= 1.35, true, `擦弹未延长子弹时间（时间慢半拍）：${JSON.stringify(r.six.firstEvent)}`);
  assert.ok(r.six.firstCounter.slowMo >= 1.35, `擦弹记录 slowMo 不足：${r.six.firstCounter.slowMo}`);
  assert.equal(r.six.cooldown.last?.reason, "cooldown", "冷却中再次擦弹应被拦截");
  assert.equal(r.six.cooldown.countersDelta, 0, "冷却中不应开新的一轮六矢");
  assert.equal(r.six.arrowEvents.length, 6, `应连射 6 支反击箭：${r.six.arrowEvents.length}`);
  assert.deepEqual(r.six.arrowEvents.map(a => a.index), [0, 1, 2, 3, 4, 5], "六箭应按序连射");
  assert.equal(r.six.arrowEvents.every(a => a.bowType === "counter" && a.damage === 38), true, "反击箭类型/伤害异常");
  assert.equal(r.six.uniqueArrowTargets.length, 6, "六箭锁定目标应互不相同");
  assert.ok(r.six.nearHpMinus.every(d => d === 38), `六个目标应各中一箭扣 38：${r.six.nearHpMinus}`);
  assert.equal(r.six.farHp, 5000, "远处目标不应受伤");
  assert.equal(r.six.volley?.ok, true, "六矢连射未结算");
  assert.equal(r.six.volley?.arrows, 6);
  assert.equal(r.six.volley?.fired, 6);
  assert.equal(r.six.volley?.hits, 6, `连射命中数应为 6：${JSON.stringify(r.six.volley)}`);
  assert.equal(r.six.volley?.uniqueTargets, 6);
  assert.equal(r.six.volleyEvents.length, 1);
  assert.deepEqual(r.six.volleyEvents[0], { arrows: 6, fired: 6, hits: 6, uniqueTargets: 6, duration: r.six.volleyEvents[0].duration });
  assert.equal(r.six.state.counterVolleys, 1);
  assert.equal(r.six.state.counterShots, 6);
  assert.equal(r.six.state.counterHits, 6);
  assert.equal(r.six.state.volleyNull, true);

  // 断言 2
  assert.equal(r.two.rec?.ok, true);
  assert.equal(r.two.rec?.arrows, 6);
  assert.equal(r.two.rec?.uniqueTargets, 2, "两个敌人时六箭应均分给 2 个目标");
  assert.equal(r.two.arrowTargets.length, 6);
  assert.equal(new Set(r.two.arrowTargets).size, 2);
  const countA = r.two.arrowTargets.filter(id => id === r.two.arrowTargets[0]).length;
  assert.equal(countA, 3, "2 个目标应各分 3 箭");
  assert.equal(r.two.hpA, 5000 - 3 * 38, `目标 A 应中 3 箭扣 114：${r.two.hpA}`);
  assert.equal(r.two.hpB, 5000 - 3 * 38, `目标 B 应中 3 箭扣 114：${r.two.hpB}`);
  assert.equal(r.two.volley?.fired, 6);
  assert.equal(r.two.volley?.hits, 6);
  assert.equal(r.two.volley?.uniqueTargets, 2);
  assert.ok(r.two.rec.slowMo >= 1.35, "直接反击也应触发慢半拍");

  // 断言 3
  assert.equal(r.empty.ok, true, "无目标时擦弹反击不应失败");
  assert.equal(r.empty.arrows, 6);
  assert.equal(r.empty.uniqueTargets, 0);
  assert.deepEqual(r.empty.targets, [null, null, null, null, null, null]);
  assert.equal(r.empty.counterEvents, 1);
  assert.equal(r.empty.arrowEvents, 6, "无目标时仍应连射 6 支");
  assert.equal(r.empty.shots, 6);

  // 断言 4
  assert.equal(r.otherWeapon.weapon, "katana");
  assert.equal(r.otherWeapon.volleysAfter, r.otherWeapon.volleysBefore, "其它兵器擦弹不应触发冰弦弓反击");
  assert.equal(r.otherWeapon.bowAfter, true, "换回冰弦弓后擦弹应重新生效");
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    six: {
      grazed: r.six.grazed, counter: r.six.firstCounter, slowMoNow: r.six.firstEvent?.slowMoNow,
      arrows: r.six.arrowEvents, nearHpMinus: r.six.nearHpMinus, farHp: r.six.farHp,
      volley: r.six.volley, cooldown: r.six.cooldown.last?.reason, state: r.six.state,
    },
    two: r.two,
    empty: r.empty,
    otherWeapon: r.otherWeapon,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0119 冰弦弓擦弹反击检查通过");
} finally {
  await browser?.close();
  server.kill();
}
