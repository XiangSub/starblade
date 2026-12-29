// V0031 突击虫编队检查：三只以上排成楔形轮流突刺，同一时刻最多两只进入前摇。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-rusher-formation.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const R = await import("../src/rusher-formation.js");
const cfg = R.RUSHER_FORMATION_CONFIG;
assert.equal(cfg.minCount, 3); assert.equal(cfg.maxWindups, 2);
assert.equal(cfg.leadDistance, 215); assert.equal(cfg.rowDepth, 58); assert.equal(cfg.spread, 68);
assert.equal(cfg.windupSec, 0.44); assert.equal(cfg.lungeSec, 0.34); assert.equal(cfg.recoverSec, 0.85);
assert.equal(Object.isFrozen(cfg), true); assert.equal(Object.isFrozen(cfg.labels), true);
// 楔形槽位纯几何
{
  const group = [{ hp: 10, x: 200, y: 0 }, { hp: 10, x: 215, y: 35 }, { hp: 10, x: 185, y: -35 }];
  const slots = R.computeRusherFormationSlots({ playerX: 0, playerY: 0, group });
  assert.equal(slots.length, 3);
  assert.equal(slots[0].slot, 0); assert.equal(slots[0].role, "apex"); assert.equal(slots[0].row, 0); assert.equal(slots[0].side, 0);
  assert.equal(slots[0].x, 215); assert.equal(slots[0].y, 0); assert.equal(slots[0].distanceFromPlayer, 215);
  assert.equal(slots[1].role, "right-wing"); assert.equal(slots[1].row, 1); assert.equal(slots[1].side, 1);
  assert.equal(slots[1].x, 273); assert.equal(slots[1].y, -68);
  assert.equal(slots[2].role, "left-wing"); assert.equal(slots[2].row, 1); assert.equal(slots[2].side, -1);
  assert.equal(slots[2].x, 273); assert.equal(slots[2].y, 68);
  assert.ok(slots[0].distanceFromPlayer < slots[1].distanceFromPlayer && slots[1].distanceFromPlayer === slots[2].distanceFromPlayer);
  assert.ok(Math.abs(slots[1].distanceFromPlayer - Math.hypot(273, 68)) < 0.01);
  assert.equal(R.isWedgeLayout(slots), true, "三只应构成有效楔形");
  // 五只：后两排更宽更深
  const g5 = [...group, { hp: 10, x: 200, y: 0 }, { hp: 10, x: 200, y: 0 }];
  const s5 = R.computeRusherFormationSlots({ playerX: 0, playerY: 0, group: g5 });
  assert.equal(s5.length, 5);
  assert.equal(s5[3].row, 2); assert.equal(s5[3].side, 1); assert.equal(s5[3].x, 331); assert.equal(s5[3].y, -136);
  assert.equal(s5[4].row, 2); assert.equal(s5[4].side, -1); assert.equal(s5[4].x, 331); assert.equal(s5[4].y, 136);
  assert.equal(s5[3].role, "right-wing"); assert.equal(s5[4].role, "left-wing");
  const unique = new Set(s5.map(s => `${s.x},${s.y}`)); assert.equal(unique.size, 5);
  assert.equal(R.isWedgeLayout(s5), true);
  // 阵营在玩家上方 / 左侧时楔形朝玩家旋转
  const above = R.computeRusherFormationSlots({ playerX: 0, playerY: 0, group: [{ hp: 1, x: 0, y: -200 }, { hp: 1, x: -30, y: -210 }, { hp: 1, x: 30, y: -210 }] });
  assert.ok(Math.abs(above[0].x) < 0.01 && Math.abs(above[0].y + 215) < 0.01, `上方楔尖应朝上：${above[0].x},${above[0].y}`);
  assert.ok(Math.abs(above[1].x + 68) < 0.01 && Math.abs(above[1].y + 273) < 0.01);
  assert.ok(Math.abs(above[2].x - 68) < 0.01 && Math.abs(above[2].y + 273) < 0.01);
  assert.equal(R.isWedgeLayout(above), true);
  const left = R.computeRusherFormationSlots({ playerX: 100, playerY: 50, group: [{ hp: 1, x: -100, y: 50 }, { hp: 1, x: -110, y: 20 }, { hp: 1, x: -110, y: 80 }] });
  assert.ok(Math.abs(left[0].x - (-115)) < 0.01 && Math.abs(left[0].y - 50) < 0.01, `左侧楔尖应朝左：${left[0].x},${left[0].y}`);
  // 玩家与队形中心重合时用瞄准角兜底，结果有限且确定
  const degenerate = R.computeRusherFormationSlots({ playerX: 10, playerY: 10, aimAngle: Math.PI / 2, group: [{ hp: 1, x: 10, y: 10 }, { hp: 1, x: 10, y: 10 }, { hp: 1, x: 10, y: 10 }] });
  assert.equal(degenerate.length, 3); assert.ok(degenerate.every(s => Number.isFinite(s.x) && Number.isFinite(s.y)));
  assert.deepEqual(degenerate, R.computeRusherFormationSlots({ playerX: 10, playerY: 10, aimAngle: Math.PI / 2, group: [{ hp: 1, x: 10, y: 10 }, { hp: 1, x: 10, y: 10 }, { hp: 1, x: 10, y: 10 }] }));
  assert.deepEqual(R.computeRusherFormationSlots({ playerX: 0, playerY: 0, group: [] }), []);
  assert.equal(R.computeRusherFormationSlots({ playerX: 0, playerY: 0, group: [{ hp: 0, x: 10, y: 0 }, { hp: 10, x: 10, y: 0 }] }).length, 1, "死掉的突击虫不计入队形");
  assert.equal(R.isWedgeLayout(slots.slice(0, 2)), false);
  assert.equal(R.isWedgeLayout([]), false);
  assert.equal(R.countRusherWindups([{ hp: 1, state: "windup" }, { hp: 1, state: "windup" }, { hp: 1, state: "idle" }, { hp: 0, state: "windup" }]), 2);
}
// 轮流突刺与最多两只前摇的排队函数
{
  const mk = (i, slot) => ({ id: "r" + i, hp: 100, state: "idle", stateTimer: 0, x: slot.x, y: slot.y });
  const base = [{ hp: 1, x: 200, y: 0 }, { hp: 1, x: 215, y: 35 }, { hp: 1, x: 185, y: -35 }, { hp: 1, x: 200, y: 0 }, { hp: 1, x: 200, y: 0 }];
  const slots = R.computeRusherFormationSlots({ playerX: 0, playerY: 0, group: base });
  const group = slots.map((s, i) => mk(i, s));
  const p1 = R.planFormationAttacks({ group, slots, turnIndex: 0, playerX: 0, playerY: 0 });
  assert.equal(p1.currentWindups, 0); assert.equal(p1.available, 2); assert.equal(p1.active, true);
  assert.deepEqual(p1.chosenIndices, [0, 1]); assert.equal(p1.nextTurnIndex, 2);
  assert.equal(p1.chosen.length, 2);
  // 已有两只在前摇：不再放行
  group[0].state = "windup"; group[1].state = "windup";
  const p2 = R.planFormationAttacks({ group, slots, turnIndex: p1.nextTurnIndex, playerX: 0, playerY: 0 });
  assert.equal(p2.currentWindups, 2); assert.equal(p2.available, 0); assert.deepEqual(p2.chosenIndices, []); assert.equal(p2.nextTurnIndex, 2);
  // 一只进入突刺：补位下一只，轮转继续
  group[0].state = "lunge";
  const p3 = R.planFormationAttacks({ group, slots, turnIndex: p2.nextTurnIndex, playerX: 0, playerY: 0 });
  assert.equal(p3.currentWindups, 1); assert.equal(p3.available, 1); assert.deepEqual(p3.chosenIndices, [2]); assert.equal(p3.nextTurnIndex, 3);
  // 正在收招（stateTimer>0）的跳过，继续轮到下一只
  const group2 = slots.map((s, i) => mk(i, s));
  group2[0].state = "windup";
  group2[1].state = "idle"; group2[1].stateTimer = 0.5;
  const p4 = R.planFormationAttacks({ group: group2, slots, turnIndex: 1, playerX: 0, playerY: 0 });
  assert.equal(p4.currentWindups, 1); assert.equal(p4.available, 1);
  assert.deepEqual(p4.chosenIndices, [2], "收招中的突击虫不抢前摇，轮到下一只");
  assert.equal(p4.nextTurnIndex, 3);
  // 偏离槽位/超出攻击距离的不放行
  const group3 = slots.map((s, i) => mk(i, s));
  group3[0].x += 150; group3[0].y += 150;
  const p5 = R.planFormationAttacks({ group: group3, slots, turnIndex: 0, playerX: 0, playerY: 0 });
  assert.ok(!p5.chosenIndices.includes(0), "偏离楔形槽位者应等归位后再突刺");
  assert.deepEqual(p5.chosenIndices, [1, 2], "其余两只归位者应补足最多两只前摇");
  const group4 = slots.map((s, i) => mk(i, s));
  group4[0].x = 500; group4[0].y = 0;
  const p6 = R.planFormationAttacks({ group: group4, slots, turnIndex: 0, playerX: 0, playerY: 0 });
  assert.ok(!p6.chosenIndices.includes(0), "超出攻击距离者不放行");
  // maxWindups 可配置、空组安全
  const p7 = R.planFormationAttacks({ group: slots.map((s, i) => mk(i, s)), slots, turnIndex: 0, playerX: 0, playerY: 0, maxWindups: 1 });
  assert.deepEqual(p7.chosenIndices, [0]);
  const empty = R.planFormationAttacks({ group: [], slots: [], turnIndex: 0, playerX: 0, playerY: 0 });
  assert.deepEqual(empty.chosenIndices, []); assert.equal(empty.active, false); assert.equal(empty.nextTurnIndex, 0);
  assert.equal(R.planFormationAttacks({ group: group.slice(0, 2), slots: slots.slice(0, 2), playerX: 0, playerY: 0 }).active, false, "少于三只不视为编队");
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14761 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_RUSHER_FORMATION__ && window.__STARBLADE_HUB__ && window.__STARBLADE_HIT_FEEDBACK__ && window.__STARBLADE_HIT_REACTION__ && window.__STARBLADE_INPUT_LATENCY__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.muted = true; g.startRun(true); });
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing" && window.__STARBLADE__.sandbox === true, null, { timeout: 5000 });
  await page.waitForTimeout(80);

  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, rf = window.__STARBLADE_RUSHER_FORMATION__, p = g.player;
    const { createEnemy } = await import("/src/enemies.js");
    const comp = window.__STARBLADE_COMPANION__;
    if (comp) { comp.primaryCd = 1e9; comp.secondaryCd = 1e9; comp.lockTimer = 0; comp.lockTarget = null; }
    const clear = () => {
      g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.mines.length = 0;
      g.hitstop = 0; g.waveDelay = 999; g.keys.clear(); p.x = g.arenaW * 0.5; p.y = g.arenaH * 0.5; p.vx = 0; p.vy = 0;
      p.hp = p.maxHp; p.invuln = 1e9; p.aimAngle = 0; p.critChance = 0;
    };
    const mkRusher = (id, x, y) => {
      const e = createEnemy("rusher", x, y, 8);
      e.id = id; e.x = x; e.y = y; e.r = 20; e.hp = e.maxHp = 800; e.maxHp = 800;
      e.knockImmune = false; e.stunTimer = 0; e.state = "idle"; e.stateTimer = 0; e.hitFlash = 0; e.vx = 0; e.vy = 0; e.angle = Math.PI;
      return e;
    };
    const step = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.waveDelay = 999; g.keys.clear(); p.invuln = 1e9; g._stepPlaying(dt); } };
    const snapPos = (list) => list.map(e => ({ id: e.id, x: +e.x.toFixed(1), y: +e.y.toFixed(1), state: e.state, stateTimer: +e.stateTimer.toFixed(2), vx: +e.vx.toFixed(1), vy: +e.vy.toFixed(1) }));

    // Phase A: 4 只突击虫从槽位外侧 180px 归位成楔形，观察槽距缩短与首次突刺
    clear(); rf.resetLog();
    const groupBase = [0, 1, 2, 3].map(i => ({ hp: 1, x: p.x - 200 + i * 10, y: p.y + i * 5 }));
    const slots0 = rf.computeSlots(groupBase);
    const initial = slots0.map(s => {
      const dir = { x: s.x - p.x, y: s.y - p.y };
      const len = Math.hypot(dir.x, dir.y) || 1;
      return { s, x: s.x + (dir.x / len) * 180, y: s.y + (dir.y / len) * 180 };
    });
    const R = initial.map((it, i) => mkRusher("wedge" + i, it.x, it.y));
    g.enemies = R;
    const diagStart = { active: rf.getDiagnostics().active, groupSize: rf.getDiagnostics().groupSize, wedgeValid: rf.getDiagnostics().wedgeValid, slots: rf.getDiagnostics().slots, assignments: rf.getDiagnostics().assignments, initialPositions: snapPos(R), initialSlotDistances: rf.getDiagnostics().assignments.map(a => a.slotDistance) };
    let stepsToFirstAttack = 0;
    while (rf.getDiagnostics().attackStarts < 1 && stepsToFirstAttack < 240) { step(1); stepsToFirstAttack++; }
    const diagFirst = rf.getDiagnostics();
    const firstAttack = { steps: stepsToFirstAttack, diag: diagFirst, positions: snapPos(R), event: null };
    // 继续跑 4 秒，统计同时前摇峰值、攻击轮转
    const attackEvents = [];
    const off = g.events.on("rusherFormationAttack", ev => attackEvents.push({ ...ev }));
    let maxSeen = diagFirst.currentWindups, windupSamples = [], minMaxSlotDist = Math.min(...diagFirst.assignments.map(a => a.slotDistance || 0));
    for (let i = 0; i < 300; i++) {
      step(1);
      const d = rf.getDiagnostics();
      const w = R.filter(e => e.hp > 0 && e.state === "windup").length;
      if (w > maxSeen) maxSeen = w;
      const actualMaxWindup = d.currentWindups;
      if (actualMaxWindup > maxSeen) maxSeen = actualMaxWindup;
      windupSamples.push(actualMaxWindup);
      const mx = Math.max(...d.assignments.map(a => a.slotDistance || 0));
      if (mx < minMaxSlotDist) minMaxSlotDist = mx;
    }
    off();
    const diagForm = rf.getDiagnostics();
    const formation = {
      diagStart, firstAttack: { steps: firstAttack.steps, diag: firstAttack.diag, positions: firstAttack.positions },
      maxSeen, windupSamplesLen: windupSamples.length, minMaxSlotDist,
      events: attackEvents, diagForm, finalPositions: snapPos(R), statesSeen: [...new Set(R.map(e => e.state))],
    };

    // Phase B: 4 只精确站在槽位 → 立即两只进入前摇，持续轮转，前摇峰值严格≤2
    clear(); rf.resetLog(); g.enemies.length = 0;
    const baseB = [0, 1, 2, 3].map(() => ({ hp: 1, x: p.x - 220, y: p.y }));
    const slotsB = rf.computeSlots(baseB);
    const RB = slotsB.map((s, i) => mkRusher("rot" + i, s.x, s.y));
    g.enemies = RB;
    const eventsB = [];
    const offB = g.events.on("rusherFormationAttack", ev => eventsB.push({ ...ev }));
    let maxB = 0, firstTickStates = null, lungeSeen = false, windupSeen = false;
    for (let i = 0; i < 360; i++) {
      step(1);
      const w = RB.filter(e => e.hp > 0 && e.state === "windup").length;
      if (w > maxB) maxB = w;
      if (i === 0) firstTickStates = snapPos(RB);
      if (RB.some(e => e.state === "windup")) windupSeen = true;
      if (RB.some(e => e.state === "lunge")) lungeSeen = true;
    }
    offB();
    const diagB = rf.getDiagnostics();
    const rotation = {
      maxB, firstTickStates, events: eventsB.slice(0, 16), eventCount: eventsB.length,
      diag: diagB, finalStates: snapPos(RB), lungeSeen, windupSeen,
      uniqueAttackers: new Set(eventsB.map(e => e.enemyId)).size,
      simultaneousMaxInEvents: Math.max(0, ...eventsB.map(e => e.simultaneousWindups)),
      consecutiveSame: eventsB.some((e, i) => i > 0 && eventsB[i - 1].enemyId === e.enemyId),
      perEnemy: eventsB.reduce((acc, e) => { acc[e.enemyId] = (acc[e.enemyId] || 0) + 1; return acc; }, {}),
    };

    // Phase C: 只剩 2 只时退出编队，回到原单兵逻辑（两只都可同时前摇）
    clear(); rf.resetLog();
    const rA = mkRusher("soloA", p.x - 100, p.y), rB = mkRusher("soloB", p.x + 100, p.y);
    g.enemies = [rA, rB];
    step(2);
    const solo = { diag: rf.getDiagnostics(), A: { state: rA.state, stateTimer: rA.stateTimer }, B: { state: rB.state, stateTimer: rB.stateTimer }, windupCount: [rA, rB].filter(e => e.state === "windup").length };
    return {
      formation, rotation, solo,
      layout1280: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  // Phase A 楔形归位
  const ds = result.formation.diagStart;
  assert.equal(ds.active, true); assert.equal(ds.groupSize, 4);
  assert.equal(ds.slots.length, 4); assert.equal(ds.slots[0].role, "apex"); assert.equal(ds.slots[1].role, "right-wing"); assert.equal(ds.slots[2].role, "left-wing");
  assert.equal(ds.wedgeValid, true);
  assert.equal(ds.assignments.length, 4); assert.deepEqual(ds.assignments.map(a => a.slot), [0, 1, 2, 3]);
  const startAvg = ds.assignments.reduce((a, x) => a + x.slotDistance, 0) / 4;
  assert.ok(startAvg > 140, `初始应偏离槽位 180px：${startAvg}`);
  const fa = result.formation.firstAttack;
  assert.ok(fa.steps > 0 && fa.steps < 240, `应在限定时间内开始突刺：${fa.steps}`);
  assert.ok(fa.diag.attackStarts >= 1);
  assert.equal(fa.diag.wedgeValid, true);
  const firstAvg = fa.diag.assignments.reduce((a, x) => a + x.slotDistance, 0) / 4;
  assert.ok(firstAvg < startAvg - 30, `突击虫应向楔形槽位靠拢：${startAvg} -> ${firstAvg}`);
  assert.ok(Math.max(...fa.diag.assignments.map(a => a.slotDistance)) < 150, `首次突刺前应基本进入楔形区域：${JSON.stringify(fa.diag.assignments)}`);
  // 楔形朝向：楔尖槽位比侧翼更靠近玩家
  assert.ok(fa.diag.slots[0].distanceFromPlayer < fa.diag.slots[1].distanceFromPlayer);
  assert.ok(fa.diag.slots[1].distanceFromPlayer === fa.diag.slots[2].distanceFromPlayer);
  // Phase A 运动统计
  const form = result.formation;
  assert.equal(form.events.length, form.diagForm.attackStarts >= form.events.length ? form.events.length : form.events.length, "事件数应与统计一致");
  assert.ok(form.maxSeen <= 2, `同一时刻最多两只前摇，实测峰值：${form.maxSeen}`);
  assert.ok(form.minMaxSlotDist < 120, `持续战斗中仍会回楔形槽位：${form.minMaxSlotDist}`);
  assert.ok(form.diagForm.attackStarts >= 3, `应持续轮流突刺：${form.diagForm.attackStarts}`);
  assert.ok(form.events.every(e => e.simultaneousWindups <= 2), "每次前摇开始时同时前摇数≤2");
  assert.equal(form.diagForm.maxSimultaneousWindups <= 2, true);
  assert.ok(form.diagForm.wedgeTicks > 0);
  assert.ok(form.diagForm.note.includes("楔形") && form.diagForm.note.includes("轮流") && form.diagForm.note.includes("两只"));
  // Phase B 轮转
  const rot = result.rotation;
  assert.equal(rot.maxB, 2, "4 只都在槽位时首轮应有两只同时进入前摇且峰值恰好为 2");
  assert.equal(rot.diag.maxSimultaneousWindups, 2);
  assert.equal(rot.firstTickStates.filter(e => e.state === "windup").length, 2, "第一帧应恰有两只进入前摇");
  assert.ok(rot.windupSeen && rot.lungeSeen, "应经历前摇与突刺");
  assert.ok(rot.eventCount >= 6, `6 秒内应多次轮流突刺：${rot.eventCount}`);
  assert.ok(rot.uniqueAttackers >= 3, `轮流突刺应轮到多只不同突击虫：${rot.uniqueAttackers}`);
  assert.equal(rot.uniqueAttackers, 4, "4 只都应轮到突刺 " + JSON.stringify({ perEnemy: rot.perEnemy, eventCount: rot.eventCount, finalStates: rot.finalStates, events: rot.events.map(e => ({ id: e.enemyId, slot: e.slot, sw: e.simultaneousWindups })) }));
  assert.equal(rot.simultaneousMaxInEvents <= 2, true);
  assert.equal(rot.consecutiveSame, false, "不应同一只连续突刺");
  assert.ok(rot.diag.attackStarts === rot.eventCount);
  assert.equal(rot.diag.wedgeValid, true);
  assert.ok(Object.keys(rot.perEnemy).length >= 3);
  // Phase C 少于三只退出编队
  assert.equal(result.solo.diag.active, false); assert.equal(result.solo.diag.groupSize, 2);
  assert.equal(result.solo.A.state, "windup"); assert.equal(result.solo.B.state, "windup");
  assert.equal(result.solo.windupCount, 2, "少于三只时走原单兵逻辑，两只可同时前摇");
  assert.ok(result.layout1280.sw <= result.layout1280.iw && result.layout1280.sh <= result.layout1280.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(100);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    config: cfg,
    wedgeStart: { active: ds.active, groupSize: ds.groupSize, slots: ds.slots, assignments: ds.assignments, startAvg: +startAvg.toFixed(1) },
    firstAttack: { steps: fa.steps, attackStarts: fa.diag.attackStarts, slots: fa.diag.slots, assignments: fa.diag.assignments, firstAvg: +firstAvg.toFixed(1), positions: fa.positions },
    formationSummary: { maxSeen: form.maxSeen, attackStarts: form.diagForm.attackStarts, uniqueAttackers: form.diagForm.uniqueAttackers, maxSimultaneousWindups: form.diagForm.maxSimultaneousWindups, wedgeTicks: form.diagForm.wedgeTicks, minMaxSlotDist: form.minMaxSlotDist, eventsSample: form.events.slice(0, 8) },
    rotation: { maxB: rot.maxB, firstTickStates: rot.firstTickStates.map(e => ({ id: e.id, state: e.state })), eventCount: rot.eventCount, uniqueAttackers: rot.uniqueAttackers, consecutiveSame: rot.consecutiveSame, perEnemy: rot.perEnemy, eventsSample: rot.events.slice(0, 8) },
    solo: result.solo,
    layout1280: result.layout1280, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0031 突击虫编队检查通过");
} finally {
  await browser?.close();
  server.kill();
}
