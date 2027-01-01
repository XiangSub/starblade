// V0259 冷图统计与重做检查：每图停留时间/重玩次数持久化统计，冷图排序，废弃游乐园与倒影街推倒重来后的玩法与地图验收。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-cold-maps.mjs
import { enterCity } from "./enter-city.mjs";
import { createRequire } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const maps = JSON.parse(fs.readFileSync(path.join(root, "docs/concept/maps.json"), "utf8"));
const sample = JSON.parse(fs.readFileSync(path.join(root, "docs/concept/map-usage.json"), "utf8"));
const { FLOORS } = await import("../src/world/floors.js");
const { DEFS } = await import("../src/world/region-data.js");
const usageMod = await import("../src/world/map-usage.js");

const parkBp = maps.find(m => m.id === "park"), mirrorBp = maps.find(m => m.id === "mirror");
assert.ok(parkBp.play.startsWith("打气球。"), "废弃游乐园未重做为打气球玩法");
assert.ok(parkBp.goal.includes("头奖气球") && parkBp.landmark.includes("旋转木马") && parkBp.air === "彩纸雨与灯串");
assert.ok(!parkBp.floor.some(s => s.ring), "废弃游乐园仍是旧圆环布局");
assert.ok(mirrorBp.play.startsWith("照镜子。"), "倒影街未重做为镜面换位玩法");
assert.ok(mirrorBp.goal.includes("真名牌") && mirrorBp.landmark.includes("水镜") && mirrorBp.air === "镜面灯雾");
assert.equal(mirrorBp.floor.filter(s => s.poly).length, 2, "倒影街应为断开的左右两半");
assert.deepEqual(FLOORS.park, parkBp.floor, "废弃游乐园 floors.js 与图纸不一致");
assert.deepEqual(FLOORS.mirror, mirrorBp.floor, "倒影街 floors.js 与图纸不一致");
const parkDef = DEFS.find(d => d.id === "park"), mirrorDef = DEFS.find(d => d.id === "mirror");
assert.equal(parkDef.task.label, "打爆头奖气球"); assert.equal(parkDef.task.kind, "strike");
assert.equal(mirrorDef.task.label, "取得真名牌"); assert.equal(mirrorDef.task.kind, "collect");
assert.equal(parkDef.mix.length, 2); assert.equal(mirrorDef.mix.length, 2);
try {
  const out = execFileSync(process.execPath, [path.join(root, "scripts/check-maps.mjs")], { encoding: "utf8" });
  assert.ok(out.includes("没有重复"), "重做后的图纸未通过查重");
} catch (e) { throw Error("check-maps.mjs 失败：" + (e.stdout || e.message)); }
assert.equal(usageMod.TRACKED_MAPS.length, 20, "应统计全部 20 张图");
assert.deepEqual([...usageMod.COLD_REDESIGN_IDS], ["park", "mirror"]);
assert.equal(sample.rows.length, 20);
const sampleSave = { mapUsage: Object.fromEntries(sample.rows.map(r => [r.id, { dwellMs: r.dwellSec * 1000, visits: r.visits, lastAt: 0 }])) };
assert.deepEqual(usageMod.rankColdMaps(sampleSave).map(r => r.id), ["park", "mirror"], "样本统计冷图应为 park/mirror");
assert.deepEqual(usageMod.rankColdMaps(sampleSave, { includeHidden: true }).map(r => r.id), ["lantern", "inkhall"]);
assert.ok(usageMod.rankColdMaps(sampleSave, { limit: 17, includeHidden: false }).map(r => r.id).every(id => !["bellwell", "inkhall", "lantern"].includes(id)));

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14821 + Math.floor(Math.random() * 20));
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
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(250);

  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player;
    const step = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
    (w.guide.skipIntro(), w.lesson.finish()); p.invuln = 1e9;
    const out = {};
    // 1) 停留与重玩统计：城市分区独立统计；重玩次数随区域再入递增
    out.initial = { tracked: w.usage.snapshot().length, current: w.usage.currentMapId(), harbor: w.usage.rowFor("harbor") };
    const before = w.usage.rowFor("harbor").dwellSec;
    p.x = 1000; p.y = 1900; p.vx = p.vy = 0; step(90);
    const afterHarbor = w.usage.rowFor("harbor").dwellSec;
    // 去集市分区
    p.x = 2670; p.y = 1770; p.vx = p.vy = 0; step(4);
    const zoneNow = w.zone;
    step(45);
    const marketRow = w.usage.rowFor("market");
    // 回雨港 -> 重玩 +1
    p.x = 1000; p.y = 1900; p.vx = p.vy = 0; step(4);
    const harborAgain = w.usage.rowFor("harbor");
    w._persist();
    out.usage = { before, afterHarbor, zoneNow, marketRow, harborAgain, persisted: JSON.parse(localStorage.getItem("starblade_adventure_v1") || "{}").mapUsage };
    // 冷图排序（独立存档对象）
    const { rankColdMaps, TRACKED_MAPS } = await import("/src/world/map-usage.js");
    const base = Object.fromEntries(TRACKED_MAPS.map(m => [m.id, { dwellMs: 50000, visits: 10 }]));
    const fake = { mapUsage: { ...base, park: { dwellMs: 1000, visits: 1 }, mirror: { dwellMs: 2000, visits: 2 }, bellwell: { dwellMs: 10, visits: 1 } } };
    out.ranking = rankColdMaps(fake).map(x => x.id);
    out.leaksStats = /本图停留|最冷两张/.test(w._drawMap.toString()); // 这些统计给开发者看，不该出现在玩家的地图上
    // 打开大地图渲染
    w.mapOpen = true; g._render(); w.mapOpen = false;
    // 2) 废弃游乐园：新地面 + 打气球玩法
    w.travel = null; const pm = w._mapOf("park"); w._load(pm, pm.start); step(2); w.skipAreaEntry(); p.invuln = 1e9;
    const park = w.map, parkPlay = park.play, ps = parkPlay.state;
    const { createEnemy } = await import("/src/enemies.js");
    const b = ps.balloons[0]; ps.balloons.slice(1).forEach((o, i) => Object.assign(o, { x: 1760 + (b.x < 1760 ? 1 : -1) * (400 + i * 120), y: b.y })); // 位置是随机的，别让两个叠在一起被一刀打爆
    p.x = b.x; p.y = b.y; p.vx = p.vy = 0; p.slashSwingTimer = 0.2; p.energy = 10; p.hp = p.maxHp - 10;
    const dummy = createEnemy("park_clown", b.x + 24, b.y, 1, {}); dummy.hp = 100; g.enemies.push(dummy);
    const balloonsBefore = ps.balloons.length, hpBefore = dummy.hp;
    parkPlay.update(w, 0.016);
    out.park = {
      id: park.id, floorKinds: [...new Set(park.floor.map(s => s.ring ? "ring" : s.oval ? "oval" : s.poly ? "poly" : s.rect ? "rect" : s.disc ? "disc" : "road"))],
      balloonsBefore, balloonsAfter: ps.balloons.length, popped: ps.popped, energy: p.energy, hp: p.hp, dummyHpBefore: hpBefore, dummyHpAfter: dummy.hp,
      hasState: !!ps, taskLabel: park.task.label, usageRow: w.usage.rowFor("park"),
      goal: w.guide.buildObjective().title,
    };
    // 打爆头奖气球任务点
    p.x = park.task.at[0].x; p.y = park.task.at[0].y; p.slashSwingTimer = 0.2; step(2);
    out.park.task0 = (w.save.tasks.park || []).includes(0);
    g._render();
    // 3) 倒影街：左右断开，G 镜面换位；任务在右侧
    w.travel = null; const mm = w._mapOf("mirror"); w._load(mm, mm.start); step(2); w.skipAreaEntry(); p.invuln = 1e9;
    const mir = w.map, mplay = mir.play, ms = mplay.state;
    const centerWalk = mir.walkable(160 * 11, 100 * 11, 12), leftWalk = mir.walkable(mir.start.x, mir.start.y, 15);
    const clockGate = mir.gates.find(k => k.to === "clock");
    const port = mplay.portals[0];
    p.x = port[0]; p.y = port[1]; p.vx = p.vy = 0;
    mplay.update(w, 0.016);
    const nearBefore = !!ms.near;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyG", bubbles: true }));
    const afterSwap = { x: p.x, y: p.y, swaps: ms.swaps, cd: ms.cd, expectX: port[2], expectY: port[3] };
    mplay.update(w, 0.7);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyG", bubbles: true }));
    const backSwap = { x: p.x, y: p.y, swaps: ms.swaps };
    // 右侧任务 0：清掉看守后靠近取得真名牌
    const task0 = mir.task.at[0];
    g.enemies = g.enemies.filter(e => e.squad !== "mirror:0");
    p.x = task0.x; p.y = task0.y; p.vx = p.vy = 0; step(3);
    out.mirror = {
      id: mir.id, centerWalk, leftWalk, rightGateWalkable: mir.walkable(clockGate.x, clockGate.y, 15),
      portals: mplay.portals.length, nearBefore, afterSwap, backSwap,
      allTasksOnRight: mir.task.at.every(o => o.x > 160 * 11), taskLabel: mir.task.label, task0Done: (w.save.tasks.mirror || []).includes(0),
      usageRow: w.usage.rowFor("mirror"), goal: w.guide.buildObjective().title,
    };
    g._render();
    return out;
  });
  assert.equal(r.initial.tracked, 20, "统计应覆盖 20 张图");
  assert.equal(r.initial.current, "harbor");
  assert.ok(r.usage.afterHarbor > r.usage.before + 0.8, `停留时间没有累计：${r.usage.before}→${r.usage.afterHarbor}`);
  assert.equal(r.usage.zoneNow, "market");
  assert.ok(r.usage.marketRow.visits >= 1 && r.usage.marketRow.dwellSec > 0.3, `集市分区未计入统计：${JSON.stringify(r.usage.marketRow)}`);
  assert.ok(r.usage.harborAgain.visits >= r.initial.harbor.visits + 1, `重玩次数没有累加：${r.initial.harbor.visits}→${r.usage.harborAgain.visits}`);
  assert.ok(r.usage.persisted && r.usage.persisted.park && r.usage.persisted.harbor.dwellMs > 0, "mapUsage 未写入存档");
  assert.deepEqual(r.ranking, ["park", "mirror"], "冷图排序错误");
  assert.equal(r.leaksStats, false, "大地图把开发统计显示给玩家了");
  assert.equal(r.park.id, "park");
  assert.ok(!r.park.floorKinds.includes("ring") && r.park.floorKinds.includes("oval") && r.park.floorKinds.includes("rect"), `游乐园仍是旧布局：${r.park.floorKinds}`);
  assert.ok(r.park.balloonsBefore >= 6 && r.park.balloonsAfter === r.park.balloonsBefore - 1, "挥刀没有打爆气球");
  assert.equal(r.park.popped, 1);
  assert.ok(r.park.energy > 10, "气球未回能 energy=" + r.park.energy);
  assert.ok(r.park.dummyHpAfter < r.park.dummyHpBefore, "气球爆炸没有炸伤附近敌人");
  assert.equal(r.park.taskLabel, "打爆头奖气球");
  assert.equal(r.park.task0, true, "打爆头奖气球任务未完成");
  assert.ok(r.park.usageRow.visits >= 1 && r.park.goal.includes("打爆头奖气球"), `游乐园目标/统计异常：${JSON.stringify(r.park)}`);
  assert.equal(r.mirror.centerWalk, false, "倒影街中央仍可通行，未断开 " + JSON.stringify(r.mirror));
  assert.equal(r.mirror.leftWalk, true);
  assert.equal(r.mirror.rightGateWalkable, true);
  assert.equal(r.mirror.portals, 2, "镜面换位踏板数量异常");
  assert.equal(r.mirror.nearBefore, true);
  assert.ok(Math.abs(r.mirror.afterSwap.x - r.mirror.afterSwap.expectX) < 1 && Math.abs(r.mirror.afterSwap.y - r.mirror.afterSwap.expectY) < 1 && r.mirror.afterSwap.swaps === 1, "按 G 没有与倒影换位");
  assert.ok(r.mirror.afterSwap.cd > 0, "换位冷却未生效");
  assert.ok(Math.abs(r.mirror.backSwap.x - 70 * 11) < 1 && r.mirror.backSwap.swaps === 2, "无法从右侧换回左侧");
  assert.equal(r.mirror.allTasksOnRight, true, "倒影街任务不在右侧断街");
  assert.equal(r.mirror.taskLabel, "取得真名牌");
  assert.equal(r.mirror.task0Done, true, "右侧真名牌任务未完成");
  assert.ok(r.mirror.usageRow.visits >= 1 && r.mirror.goal.includes("拿回真名牌"), `倒影街目标/统计异常：${JSON.stringify(r.mirror)}`);

  // 刷新后 mapUsage 持久化保留
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.waitForTimeout(300);
  await enterCity(page);
  await page.waitForFunction(() => !!window.__STARBLADE__?.world?.map?.id, null, { timeout: 10000 });
  await page.waitForTimeout(250);
  const persisted = await page.evaluate(() => {
    const w = window.__STARBLADE__.world;
    return { park: w.usage.rowFor("park"), mirror: w.usage.rowFor("mirror"), harbor: w.usage.rowFor("harbor") };
  });
  assert.ok(persisted.park && persisted.park.visits >= 1 && persisted.park.dwellSec > 0, "刷新后游乐园统计丢失");
  assert.ok(persisted.mirror && persisted.mirror.visits >= 1 && persisted.mirror.dwellSec > 0, "刷新后倒影街统计丢失");
  assert.ok(persisted.harbor.visits >= 2, "刷新后重玩次数丢失");
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    blueprints: { park: parkBp.play.slice(0, 18), mirror: mirrorBp.play.slice(0, 18) },
    sampleColdest: ["park", "mirror"],
    usage: { harbor: r.usage.harborAgain, market: r.usage.marketRow, parkVisits: r.park.usageRow.visits, mirrorVisits: r.mirror.usageRow.visits },
    parkRework: { floorKinds: r.park.floorKinds, popped: r.park.popped, taskLabel: r.park.taskLabel, task0: r.park.task0 },
    mirrorRework: { centerWalk: r.mirror.centerWalk, portals: r.mirror.portals, swaps: r.mirror.afterSwap.swaps, taskLabel: r.mirror.taskLabel, task0: r.mirror.task0Done },
    persistedAfterReload: persisted,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0259 冷图统计与重做检查通过");
} finally {
  await browser?.close();
  server.kill();
}
