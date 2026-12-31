// V0257 三张隐藏地图检查：图纸通过查重、入口藏在其他地图暗门、三张图各有独有玩法且可完成、不影响原有十二图。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-hidden.mjs
import { enterCity } from "./enter-city.mjs";
import { createRequire } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const maps = JSON.parse(fs.readFileSync(path.join(root, "docs/concept/maps.json"), "utf8"));
const hiddenIds = ["bellwell", "inkhall", "lantern"];
assert.equal(maps.length, 20, `图纸总数应为 20（17 + 3 隐藏），实际 ${maps.length}`);
for (const id of hiddenIds) {
  const m = maps.find(x => x.id === id);
  assert.ok(m, `图纸缺少隐藏地图 ${id}`);
  for (const k of ["name", "play", "goal", "landmark", "again", "air"]) assert.ok(m[k] && String(m[k]).length > 1, `${id} 缺少 ${k}`);
  assert.ok((m.foes || []).length >= 2, `${id} 专属敌人不足 2 种`);
  assert.ok(m.to.length >= 2, `${id} 至少要有两个互通的出口`);
  for (const t of m.to) { const other = maps.find(x => x.id === t); assert.ok(other, `${id} 出口 ${t} 不存在`); assert.ok(other.to.includes(id), `${id} → ${t} 不是双向通道`); }
}
const hiddenDefs = await import("../src/world/region-data.js");
const { DEFS, HIDDEN_DEFS } = hiddenDefs;
const { FLOORS } = await import("../src/world/floors.js");
assert.equal(DEFS.length, 12, "原有十二张城外地图数量被改动");
assert.equal(HIDDEN_DEFS.length, 3, "隐藏地图定义应为 3 张");
for (const def of HIDDEN_DEFS) {
  const bp = maps.find(m => m.id === def.id);
  assert.ok(def.hidden && def.noLord, `${def.id} 未标记 hidden/noLord`);
  assert.deepEqual(FLOORS[def.id], bp.floor, `${def.id} 的 floors.js 与图纸不一致`);
  assert.equal(def.name, bp.name);
  assert.ok((def.gates || []).length === 2, `${def.id} 出入口数量异常`);
  assert.ok(!def.gates.some(([, , o]) => o?.hidden), "隐藏地图自己的出口不应再隐藏");
}
let hostHiddenGates = 0;
for (const def of DEFS) for (const [, , opt] of def.gates || []) if (opt?.hidden) { hostHiddenGates++; assert.ok(hiddenIds.includes(opt.hiddenId), `暗门指向未知隐藏图：${opt.hiddenId}`); assert.ok(opt.clue, "暗门缺少线索文案"); }
assert.equal(hostHiddenGates, 6, `六张宿主地图应各有暗门，实际 ${hostHiddenGates}`);
try {
  const out = execFileSync(process.execPath, [path.join(root, "scripts/check-maps.mjs")], { encoding: "utf8" });
  assert.ok(out.includes("没有重复"), "check-maps.mjs 未通过查重");
} catch (e) { throw Error("check-maps.mjs 失败：" + (e.stdout || e.message)); }

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14841 + Math.floor(Math.random() * 20));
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
  await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world; (w.guide.skipIntro(), w.lesson.finish()); g.player.invuln = 1e9; });

  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player;
    const step = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
    const direct = async id => { const m = w._mapOf(id); w.travel = null; w._load(m, m.start); step(2); w.skipAreaEntry(); w.card = 0; g.player.invuln = 1e9; return w.map; };
    const pressG = () => window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyG", bubbles: true }));
    const out = { unlocked: [], maps: {} };
    const hosts = { bellwell: "temple", inkhall: "library", lantern: "wreck" };
    // 1) 暗门藏在宿主图：未解锁不可见/不可用，靠近按 G 撬开并持久化
    for (const [id, host] of Object.entries(hosts)) {
      const map = await direct(host);
      const gate = map.gates.find(k => k.hidden && k.to === id);
      if (!gate) throw Error(`${host} 没有通往 ${id} 的暗门`);
      const lockedBefore = !w._hiddenUnlocked(gate) && !w._open(gate);
      p.x = gate.x + 30; p.y = gate.y; p.vx = p.vy = 0; w.skipAreaEntry(); step(1);
      pressG();
      const unlockedNow = w._hiddenUnlocked(gate) && w._open(gate);
      out.unlocked.push({ id, host, lockedBefore, unlockedNow, saved: w.save.hiddenEntrances.includes(id), clue: gate.clue });
      // 从暗门自动旅行进入隐藏图
      p.x = gate.x; p.y = gate.y; w.gateLock = false; step(1);
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyG", key: "g", bubbles: true }));
      if (!w.travel) throw Error(`解锁后站在暗门前没有触发旅行 → ${id}`);
      step(30); w.skipAreaEntry(); w.card = 0; w.travel = null; g.player.invuln = 1e9;
      if (w.map.id !== id) throw Error(`没有进入隐藏地图 ${id}，当前 ${w.map.id}`);
      const hiddenMap = w.map;
      const obj = w.guide.buildObjective();
      out.maps[id] = {
        loaded: w.map.id, hidden: !!hiddenMap.hidden, lords: hiddenMap.lords.length, name: hiddenMap.name,
        taskLabel: hiddenMap.task?.label, taskCount: hiddenMap.task?.at.length,
        gatesOpen: hiddenMap.gates.map(k => w._open(k)),
        guide: { tag: obj.tag, title: obj.title, where: obj.where, how: obj.how, outcome: obj.outcome },
        hasPlay: !!hiddenMap.play && typeof hiddenMap.play.update === "function",
        floors: hiddenMap.floor.length,
      };
    }
    // 2) 倒悬钟井：钟响/静拍关闭钟舌，按拍跨过；敲响三钟完成
    {
      const id = "bellwell"; const map = await direct(id); const play = map.play, st = play.state;
      p.x = 100 * 11; p.y = 95 * 11; // 左室
      st.t = 1.05; play.update(w, 0); const silentRing = st.ringing, silentClosed = map.closed(145 * 11, 95 * 11);
      st.t = 2.45; play.update(w, 0.01); const ringRing = st.ringing, ringClosed = map.closed(145 * 11, 95 * 11);
      { const was = p.x, room = p.invuln; p.x = 145 * 11; p.y = 95 * 11; st.t = 1.05; play.update(w, 0.01); if (!(p.x < 145 * 11)) throw Error("钟声停了还踩在井上，没有被推回去"); p.x = was; p.invuln = room; } // 这里曾经因为少了一个函数，整张图的机关都停摆
      let done = 0;
      for (const o of map.task.at) { p.x = o.x; p.y = o.y; p.vx = p.vy = 0; p.slashSwingTimer = 0.2; step(2); }
      done = (w.save.tasks[id] || []).length;
      out.maps[id].gameplay = { silentRing, silentClosed, ringRing, ringClosed, done, guideAfter: w.guide.buildObjective().title };
      if (!(silentRing === false && silentClosed === true && ringRing === true && ringClosed === false && done === 3)) throw Error("钟井拍点闭路玩法异常 " + JSON.stringify(out.maps[id].gameplay));
    }
    // 3) 墨影回廊：挥刀留墨痕（3秒）、拖慢敌人、站墨痕挡墨雨、拓三页完成
    {
      const id = "inkhall"; const map = await direct(id); const play = map.play, st = play.state;
      p.x = 160 * 11; p.y = 116 * 11; p.aimAngle = 0; p.slashSwingTimer = 0.16; p.vx = p.vy = 0;
      play.update(w, 0.016);
      const markCount = st.marks.length, markLife = st.marks[0]?.life || 0;
      const mk0 = st.marks[0];
      const fake = { x: mk0.x, y: mk0.y, isBoss: false, vx: 100, vy: 0, hp: 10 };
      g.enemies.push(fake); play.update(w, 0.1); const slow = fake.inkSlow === 1 && fake.vx < 100; g.enemies.pop();
      // 墨雨：站墨痕上不扣血，离开墨痕扣血
      p.invuln = 0; p.hp = p.maxHp;
      const mk = st.marks[0] || { x: p.x, y: p.y };
      p.x = mk.x; p.y = mk.y; st.marks = [{ x: mk.x, y: mk.y, life: 3, max: 3 }];
      st.warn = { x: p.x, y: p.y, t: 0.01 }; st.rainT = 5; play.update(w, 0.02); const hpOnInk = p.hp;
      st.warn = { x: p.x, y: p.y, t: 0.01 }; st.marks = []; play.update(w, 0.02); const hpOffInk = p.hp;
      p.invuln = 1e9; p.hp = p.maxHp;
      st.rainT = 999; st.warn = null;
      for (const o of map.task.at) { p.x = o.x; p.y = o.y; p.vx = p.vy = 0; p.slashSwingTimer = 0.2; step(2); }
      const done = (w.save.tasks[id] || []).length;
      out.maps[id].gameplay = { markCount, markLife: +markLife.toFixed(2), slow, hpOnInk: +hpOnInk.toFixed(1), hpOffInk: +hpOffInk.toFixed(1), done, guideAfter: w.guide.buildObjective().title };
      if (!(markCount >= 1 && markLife > 2.5 && slow && hpOnInk === p.maxHp && hpOffInk < p.maxHp && done === 3)) throw Error("墨影回廊玩法异常 " + JSON.stringify(out.maps[id].gameplay));
    }
    // 4) 纸灯渡：灯未亮灯桥不可走，砍亮纸灯浮桥可走，灯灭沉回，点亮三灯完成
    {
      const id = "lantern"; const map = await direct(id); const play = map.play, st = play.state;
      const bridgeMid = [(80 + 102) / 2 * 11, (74 + 80) / 2 * 11];
      const beforeWalk = map.walkable(bridgeMid[0], bridgeMid[1], 15);
      const lamp0 = map.task.at[0]; p.x = lamp0.x; p.y = lamp0.y; p.vx = p.vy = 0; st.slashHeld = false; p.slashSwingTimer = 0; step(1); p.slashSwingTimer = 0.2; step(2);
      const lit = st.lamps[0].lit, onWalk = map.walkable(bridgeMid[0], bridgeMid[1], 15);
      play.update(w, 9.5); const afterExpire = map.walkable(bridgeMid[0], bridgeMid[1], 15);
      for (const o of map.task.at) { st.slashHeld = false; p.x = o.x; p.y = o.y; p.vx = p.vy = 0; p.slashSwingTimer = 0; step(1); p.slashSwingTimer = 0.2; step(2); }
      const done = (w.save.tasks[id] || []).length;
      out.maps[id].gameplay = { beforeWalk, lit: +lit.toFixed(1), onWalk, afterExpire, done, guideAfter: w.guide.buildObjective().title };
      if (!(beforeWalk === false && lit > 0 && onWalk === true && afterExpire === false && done === 3)) throw Error("纸灯渡玩法异常 " + JSON.stringify(out.maps[id].gameplay));
    }
    return out;
  });

  for (const u of result.unlocked) {
    assert.equal(u.lockedBefore, true, `${u.host} 的 ${u.id} 暗门一开始就能用`);
    assert.equal(u.unlockedNow, true, `${u.host} 的 ${u.id} 暗门按 G 未解锁`);
    assert.equal(u.saved, true, `${u.id} 暗门解锁未写入存档`);
    assert.ok(u.clue && u.clue.length > 2, "暗门缺少线索");
  }
  for (const id of hiddenIds) {
    const m = result.maps[id];
    assert.equal(m.loaded, id, `未进入隐藏图 ${id}`);
    assert.equal(m.hidden, true, `${id} 未标记隐藏图`);
    assert.equal(m.lords, 0, `${id} 不应有普通首领封印`);
    assert.equal(m.hasPlay, true, `${id} 缺少独有玩法`);
    assert.equal(m.floors, { bellwell: 9, inkhall: 11, lantern: 4 }[id], `${id} 地面形状数量异常`);
    assert.ok(m.taskCount >= 3, `${id} 机关数量不足`);
    assert.ok(m.guide.tag.includes("隐藏区域") && m.guide.tag.includes(m.name) && m.guide.where && m.guide.how && m.guide.outcome, `${id} 隐藏目标卡异常：${JSON.stringify(m.guide)}`);
    assert.deepEqual(m.gatesOpen, [true, true], `${id} 隐藏图出口未开放`);
    assert.ok(m.gameplay, `${id} 玩法未验证`);
    assert.ok(m.gameplay.done === 3, `${id} 机关未全部完成`);
    assert.ok(m.gameplay.guideAfter.includes("隐藏结局已揭开"), `${id} 完成后目标卡未变为隐藏结局：${m.gameplay.guideAfter}`);
  }
  assert.deepEqual(result.maps.bellwell.gameplay.silentClosed, true);
  assert.equal(result.maps.bellwell.gameplay.ringClosed, false);
  assert.equal(result.maps.inkhall.gameplay.slow, true);
  assert.equal(result.maps.lantern.gameplay.beforeWalk, false);
  assert.equal(result.maps.lantern.gameplay.onWalk, true);
  assert.equal(result.maps.lantern.gameplay.afterExpire, false);
  assert.equal(result.maps.bellwell.gameplay.guideAfter, "隐藏结局已揭开");
  assert.equal(result.maps.inkhall.gameplay.guideAfter, "隐藏结局已揭开");
  assert.equal(result.maps.lantern.gameplay.guideAfter, "隐藏结局已揭开");

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    blueprints: maps.length, hidden: hiddenIds, hostHiddenGates,
    unlocked: result.unlocked,
    maps: result.maps,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0257 三张隐藏地图检查通过");
} finally {
  await browser?.close();
  server.kill();
}
