// V0075 音乐随战况分层检查：探索只留旋律+铺底、遇敌加鼓、连杀加低音、残血抽高频、切换落在小节线上。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-layers.mjs
import { enterCity } from "./enter-city.mjs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14951 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.muted = true; });
  await page.waitForTimeout(500);
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(350);
  await page.evaluate(() => { const g = window.__STARBLADE__; if (g.world?.guide) (g.world.guide.skipIntro(), g.world.lesson.finish()); g.audio.unlock(); });

  // 1) 纯函数 / 编曲配置 / 主题引擎小节线切换
  const pure = await page.evaluate(async () => {
    const layers = await import("/src/music/layers.js");
    const { ARRANGEMENTS } = await import("/src/music/theme.js");
    const g = window.__STARBLADE__, a = g.audio, th = a.theme;
    const ex = ARRANGEMENTS.explore, bt = ARRANGEMENTS.battle;
    const exploreOnly = ex.pluck === false && ex.bass === false && ex.drums === false && ex.hats === false && ex.taiko === false && ex.choir === true && bt.drums === true;
    const tExplore = layers.adaptiveTargets({ explore: true, combat: false });
    const tBattle = layers.adaptiveTargets({ explore: false, combat: true });
    const tStreak = layers.adaptiveTargets({ explore: false, combat: true, streak: true });
    const tLow = layers.adaptiveTargets({ explore: false, combat: true, streak: true, lowHp: true });
    // 小节线边界计算
    const bars = {};
    for (const bpm of [84, 118, 132, 148, 240]) {
      const origin = 1.234, now = 3.9;
      const r = layers.nextBarBoundary(now, origin, bpm);
      bars[bpm] = { at: r.at, barLen: r.barLen, aligned: Math.abs((r.at - origin) / r.barLen - Math.round((r.at - origin) / r.barLen)) < 1e-8 && r.at > now };
    }
    // 主题引擎：mode 即时，playMode 只在小节第一步切换
    th.mode = "explore"; th.playMode = "explore";
    th.mode = "battle";
    const midBar = th.syncBarMode(8, null);
    const playAfterMid = th.playMode;
    const atBar = th.syncBarMode(0, null);
    const playAfterBar = th.playMode;
    // 恢复
    th.mode = "explore"; th.playMode = "explore";
    return {
      exploreOnly, tExplore, tBattle, tStreak, tLow, bars, modeAligned: { midBar, playAfterMid, atBar, playAfterBar },
      shape: { exploreLow: tExplore.lowShelfDb, exploreHigh: tExplore.highShelfDb, lowHigh: tLow.highShelfDb, lowCut: tLow.lowpassHz },
      hasMixer: !!a.layers, bgmShelf: !!(a.musicLowShelf && a.musicHighShelf),
    };
  });
  assert.equal(pure.exploreOnly, true, "探索编曲仍然带拨弦/低音/鼓，不是只剩旋律和铺底");
  assert.equal(pure.tExplore.explore, true); assert.equal(pure.tExplore.drums, false); assert.equal(pure.tExplore.bass, false);
  assert.ok(pure.tExplore.lowShelfDb < -10 && pure.tExplore.highShelfDb < 0, "探索未压掉低频/高频");
  assert.equal(pure.tBattle.drums, true, "遇敌没有加鼓");
  assert.equal(pure.tBattle.bass, false, "未连杀就提前加了低音");
  assert.equal(pure.tStreak.drums, true); assert.equal(pure.tStreak.bass, true, "连杀没有加低音");
  assert.equal(pure.tLow.lowHp, true); assert.ok(pure.tLow.lowpassHz <= 1500 && pure.tLow.highShelfDb < -10, "残血没有抽掉高频");
  for (const [bpm, v] of Object.entries(pure.bars)) assert.equal(v.aligned, true, `BPM ${bpm} 小节线边界计算错误`);
  assert.deepEqual(pure.modeAligned, { midBar: false, playAfterMid: "explore", atBar: true, playAfterBar: "battle" }, "主题编曲模式未在小节线上切换");
  assert.equal(pure.hasMixer && pure.bgmShelf, true, "分层混音器或音色架未初始化");

  // 2) 真实 WebAudio 自适应混音器：每一步都排到小节线，探索/遇敌/连杀/残血逐层生效
  const mixer = await page.evaluate(async () => {
    const g = window.__STARBLADE__, a = g.audio, lay = a.layers, ac = a.ctx;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const w = g.world, origUpdate = w.update; w.update = () => {};
    w.score.leave(); w.score.missing = true; g.audio.startBgm("explore"); // 录音载不到时的备用：合成器编曲，鼓和低音一层层加
    const out = { boundaries: [], aligned: [] };
    try {
    // 用 240 BPM（1 秒一小节）加速自动化验证，仍走同一小节线逻辑
    lay.configure({ bpm: 240, origin: ac.currentTime + 0.05 });
    lay.reset({ explore: true, combat: false });
    const barLen = lay.barLength;
    await sleep(180);
    out.exploreStart = { ...lay.applied };
    // 探索期间不应有鼓/低音命中
    lay.hitLog.length = 0; await sleep(260);
    out.exploreHits = lay.hitLog.filter(h => h.layer === "drums" || h.layer === "bass").length;
    // 遇敌：排到下一小节线
    const req1 = lay.setState({ explore: false, combat: true, streak: false, lowHp: false });
    const lr1 = lay.lastRequest;
    out.aligned.push(Math.abs((lr1.at - lay.barOrigin) / barLen - Math.round((lr1.at - lay.barOrigin) / barLen)) < 1e-4 && lr1.aligned && lr1.at > ac.currentTime - 0.02);
    out.boundaries.push({ phase: "combat", at: lr1.at, barLen });
    out.immediateBeforeBar = { ...lay.applied };
    await sleep(Math.max(0, (lr1.at - ac.currentTime) * 1000) + 180);
    lay.update(0.016);
    out.combatApplied = { ...lay.applied };
    out.combatHits = lay.hitLog.filter(h => h.layer === "drums").length;
    out.bassBeforeStreak = lay.hitLog.filter(h => h.layer === "bass").length;
    // 连杀：加低音
    lay.hitLog.length = 0;
    lay.setState({ explore: false, combat: true, streak: true, lowHp: false });
    const lr2 = lay.lastRequest;
    out.aligned.push(Math.abs((lr2.at - lay.barOrigin) / barLen - Math.round((lr2.at - lay.barOrigin) / barLen)) < 1e-4 && lr2.aligned);
    await sleep(Math.max(0, (lr2.at - ac.currentTime) * 1000) + 200);
    lay.update(0.016);
    out.streakApplied = { ...lay.applied };
    out.streakBassHits = lay.hitLog.filter(h => h.layer === "bass").length;
    out.bassGridOk = lay.hitLog.filter(h => h.layer === "bass").every(h => Math.abs((h.at - h.barOrigin) / (h.barLength / 16) - Math.round((h.at - h.barOrigin) / (h.barLength / 16))) < 0.02);
    // 残血：抽高频（低通 + 高架）
    lay.setState({ explore: false, combat: true, streak: true, lowHp: true });
    const lr3 = lay.lastRequest;
    out.aligned.push(Math.abs((lr3.at - lay.barOrigin) / barLen - Math.round((lr3.at - lay.barOrigin) / barLen)) < 1e-4 && lr3.aligned);
    await sleep(Math.max(0, (lr3.at - ac.currentTime) * 1000) + 200);
    lay.update(0.016);
    out.lowHpApplied = { ...lay.applied };
    out.lowHpAudio = { flag: a.lowHpCut, shape: a.scheduledShape ? { ...a.scheduledShape } : null };
    // 回到探索：鼓/低音关闭，恢复旋律+铺底音色
    lay.setState({ explore: true, combat: false, streak: false, lowHp: false });
    const lr4 = lay.lastRequest;
    out.aligned.push(Math.abs((lr4.at - lay.barOrigin) / barLen - Math.round((lr4.at - lay.barOrigin) / barLen)) < 1e-4 && lr4.aligned);
    await sleep(Math.max(0, (lr4.at - ac.currentTime) * 1000) + 200);
    lay.update(0.016);
    out.backExplore = { ...lay.applied };
    out.exploreShape = a.scheduledShape ? { ...a.scheduledShape } : null;
    lay.hitLog.length = 0; await sleep(220);
    out.afterExploreHits = lay.hitLog.filter(h => h.layer === "drums" || h.layer === "bass").length;
    out.switchLogCount = lay.switchLog.length;
    } finally { w.update = origUpdate; }
    return out;
  });
  assert.equal(mixer.exploreStart.drums, false); assert.equal(mixer.exploreStart.bass, false);
  assert.equal(mixer.exploreHits, 0, "探索状态仍然在敲鼓/出低音");
  assert.ok(mixer.aligned.every(Boolean), `存在未对齐小节线的切换：${JSON.stringify(mixer.aligned)}`);
  assert.equal(mixer.immediateBeforeBar.drums, false, "遇敌鼓点在下一小节线之前就提前切入");
  assert.equal(mixer.combatApplied.drums, true, "遇敌后没有加鼓");
  assert.ok(mixer.combatHits > 0, "遇敌后没有排到鼓点");
  assert.equal(mixer.bassBeforeStreak, 0, "未连杀就出现低音层");
  assert.equal(mixer.streakApplied.bass, true, "连杀后没有加低音");
  assert.ok(mixer.streakBassHits > 0, "连杀后没有低音命中");
  assert.equal(mixer.bassGridOk, true, "低音层没有落在节拍网格上");
  assert.equal(mixer.lowHpApplied.lowHp, true, "残血状态未生效");
  assert.equal(mixer.lowHpAudio.flag, true, "残血低通未标记");
  assert.ok(mixer.lowHpAudio.shape && mixer.lowHpAudio.shape.lowpassHz <= 1500 && mixer.lowHpAudio.shape.highShelfDb < -10, `残血高频未抽掉：${JSON.stringify(mixer.lowHpAudio)}`);
  assert.equal(mixer.backExplore.drums, false); assert.equal(mixer.backExplore.bass, false); assert.equal(mixer.backExplore.lowHp, false);
  assert.ok(mixer.exploreShape && mixer.exploreShape.lowShelfDb < -10 && mixer.exploreShape.lowpassHz === 18000, "回到探索未恢复旋律+铺底音色");
  assert.equal(mixer.afterExploreHits, 0, "回到探索后仍有鼓/低音在响");

  // 3) 真实战况联动 + 冒险配乐小节线切换
  const live = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, lay = g.audio.layers, p = g.player;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const step = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
    p.invuln = 1e9; lay.configure({ bpm: 240, origin: g.audio.ctx.currentTime + 0.03 });
    lay.reset({ explore: true, combat: false, streak: false, lowHp: false });
    p.hp = p.maxHp; g.streak = 0; g.combo = 0;
    for (const e of g.enemies) { e.alert = false; e.post = [[e.x, e.y], [e.x, e.y]]; }
    step(4);
    const exploreReq = lay.lastRequest?.target || lay.applied;
    p.hp = Math.max(1, Math.floor(p.maxHp * 0.2)); step(4);
    const lowHpReq = lay.lastRequest?.target || lay.applied;
    p.hp = p.maxHp; step(4);
    const foe = g.enemies[0];
    if (foe) { foe.alert = true; foe.x = p.x + 120; foe.y = p.y; foe.post = null; }
    g.streak = 4; g.combo = 12; step(4);
    const combatReq = lay.lastRequest?.target || lay.applied;
    g.streak = 0; g.combo = 0;
    for (const e of g.enemies) e.alert = false;
    // V0076 后城内走五区主题编曲；录制配乐在城外地区播放，切到地铁测录制曲小节线切换
    const metro = w._mapOf("metro"); w._load(metro, metro.start); step(3); w.skipAreaEntry();
    p.invuln = 1e9;
    const score = w.score;
    const t0 = performance.now();
    while (!(score.on && Object.values(score.lanes).some(l => l.source)) && performance.now() - t0 < 6000) { step(1); await sleep(50); }
    const scoreReady = score.on && Object.values(score.lanes).some(l => l.source);
    score.calm = 99; // 跳过安静 5 秒的等待
    // 等进入纯探索
    const tExp = performance.now();
    while (score.mood !== "explore" && performance.now() - tExp < 3000) { step(1); await sleep(50); }
    const metroFoe = g.enemies.find(e => e.isBoss || e.post) || g.enemies[0];
    if (metroFoe) { metroFoe.alert = true; metroFoe.post = null; metroFoe.x = p.x + 100; metroFoe.y = p.y; }
    const t1 = performance.now();
    while (!(score.lastPlan && score.lastPlan.to === "battle") && performance.now() - t1 < 1500) { step(1); await sleep(50); }
    const plan = score.lastPlan ? { ...score.lastPlan } : null;
    const t2 = performance.now();
    while (!(score.lastSwitch && score.lastSwitch.to === "battle") && performance.now() - t2 < 4500) { step(1); await sleep(80); }
    const switched = score.lastSwitch ? { ...score.lastSwitch } : null;
    return { exploreReq, lowHpReq, combatReq, scoreReady, plan, switched, barInfo: score.barInfo ? score.barInfo() : null };
  });
  assert.equal(live.exploreReq.explore, true, "纯探索未进入探索分层");
  assert.equal(live.exploreReq.drums, false, "纯探索不应有鼓");
  assert.equal(live.lowHpReq.lowHp, true, "残血未触发抽高频状态");
  assert.equal(live.combatReq.drums, true, "遇敌未触发加鼓");
  assert.equal(live.combatReq.bass, true, "连杀未触发加低音");
  assert.equal(live.scoreReady, true, "冒险录制配乐未启动");
  assert.ok(live.plan && live.plan.aligned, "冒险配乐切换没有排队");
  const planLen = live.plan.barLength;
  assert.ok(Math.abs((live.plan.at - live.plan.origin) / planLen - Math.round((live.plan.at - live.plan.origin) / planLen)) < 0.02, `冒险配乐切换点不在小节线上：${JSON.stringify(live.plan)}`);
  assert.ok(live.switched && live.switched.to === "battle" && live.switched.aligned, "冒险配乐未在小节线切到战斗");
  assert.ok(Math.abs((live.switched.at - live.plan.origin) / planLen - Math.round((live.switched.at - live.plan.origin) / planLen)) < 0.02, "冒险配乐实际切换点偏离小节线");

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    exploreOnlyArrangement: pure.exploreOnly,
    targets: { explore: { drums: pure.tExplore.drums, bass: pure.tExplore.bass, shelf: [pure.tExplore.lowShelfDb, pure.tExplore.highShelfDb] }, combat: { drums: pure.tBattle.drums, bass: pure.tBattle.bass }, streak: { drums: pure.tStreak.drums, bass: pure.tStreak.bass }, lowHp: { cut: pure.tLow.lowpassHz, highShelf: pure.tLow.highShelfDb } },
    barBounds: Object.fromEntries(Object.entries(pure.bars).map(([k, v]) => [k, v.aligned])),
    themeModeSwitch: pure.modeAligned,
    mixer: { exploreHits: mixer.exploreHits, combatHits: mixer.combatHits, streakBassHits: mixer.streakBassHits, lowHpShape: mixer.lowHpAudio.shape, exploreShape: mixer.exploreShape, allAligned: mixer.aligned, switches: mixer.switchLogCount },
    live: { exploreReq: { explore: live.exploreReq.explore, drums: live.exploreReq.drums }, lowHp: live.lowHpReq.lowHp, combat: { drums: live.combatReq.drums, bass: live.combatReq.bass }, scorePlan: live.plan, scoreSwitch: live.switched },
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0075 音乐随战况分层检查通过");
} finally {
  await browser?.close();
  server.kill();
}
