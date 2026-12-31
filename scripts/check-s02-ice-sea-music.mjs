// V0171 冰海配乐检查：稀疏钢琴、4.2s 长混响铺底、低频脉冲，战斗时加入冰裂打击乐；电台可选并随战斗自动切换。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-ice-sea-music.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const M = await import("../src/music/ice-sea.js");
const J = await import("../src/jukebox.js");
assert.equal(M.ICE_SEA_BPM, 78);
assert.equal(M.ICE_SEA_BARS, 12);
assert.equal(M.ICE_SEA_REVERB_SECONDS, 4.2);
assert.ok(M.ICE_SEA_REVERB_SECONDS >= 3.0, "长混响应明显长于常规铺底");
assert.equal(M.ICE_SEA_SCORE.id, "ice_sea");
assert.ok(M.ICE_SEA_SCORE.name.includes("冰海"));
assert.deepEqual([...M.ICE_SEA_SCORE.layers.calm], ["sparsePiano", "longReverbPad", "lowPulse"]);
assert.deepEqual([...M.ICE_SEA_SCORE.layers.battle], ["sparsePiano", "longReverbPad", "lowPulse", "iceCrackPercussion"]);
assert.ok(J.TRACKS.some(t => t.id === "ice_sea"), "电台应包含冰海配乐");
const track = J.TRACKS.find(t => t.id === "ice_sea");
assert.equal(track.bpm, 78); assert.ok(track.name.includes("冰海")); assert.ok(track.desc.includes("钢琴") && track.desc.includes("混响") && track.desc.includes("脉冲") && track.desc.includes("冰裂"));

// 谱面结构：稀疏钢琴 / 长混响铺底 / 低频脉冲 / 战斗冰裂打击乐
{
  const pentatonic = new Set([9, 0, 2, 4, 7]); // A minor pentatonic: A C D E G
  const pianoByBar = {};
  for (const p of M.ICE_SEA_PIANO) {
    pianoByBar[p.bar] = (pianoByBar[p.bar] || 0) + 1;
    assert.ok(pentatonic.has(p.midi % 12), `钢琴音应在 A 小调五声内：${p.midi}`);
    assert.ok(p.vel > 0 && p.vel < 1 && p.beats >= 1.4, "钢琴应为长音留白");
  }
  assert.equal(M.ICE_SEA_PIANO.length, 16);
  assert.ok(M.ICE_SEA_PIANO.length <= 24, "钢琴应稀疏（12 小节最多 24 音）");
  assert.ok(Object.keys(pianoByBar).length <= 12);
  for (const bar of Object.keys(pianoByBar)) assert.ok(pianoByBar[bar] <= 2, `第 ${bar} 小节钢琴音过多，不够稀疏`);
  assert.ok(M.ICE_SEA_PIANO.length / M.ICE_SEA_BARS <= 1.5, "平均每小节不超过 1.5 个钢琴音");
  assert.equal(M.ICE_SEA_PAD.length, 4);
  let padBars = 0;
  for (const p of M.ICE_SEA_PAD) { assert.ok(p.bars >= 2 && p.midis.length >= 3 && p.midis.length <= 4); padBars += p.bars; }
  assert.equal(padBars, 12, "铺底和弦应覆盖全部 12 小节");
  assert.equal(M.ICE_SEA_PULSE.length, 24);
  for (const p of M.ICE_SEA_PULSE) {
    const hz = 440 * (2 ** ((p.midi - 69) / 12));
    assert.ok(hz <= 70, `低频脉冲应低于 70Hz，实际 ${hz.toFixed(1)}Hz`);
  }
  assert.equal(M.ICE_SEA_BATTLE_PERCUSSION.length, 60);
  const variants = new Set(M.ICE_SEA_BATTLE_PERCUSSION.map(p => p.kind));
  assert.deepEqual([...variants].sort(), ["glassSnare", "iceCrack", "iceThud", "iceTick"]);
  for (const p of M.ICE_SEA_BATTLE_PERCUSSION) assert.ok(p.vel > 0 && p.bar >= 0 && p.bar < 12 && p.beat >= 0 && p.beat < 4);
  // 编曲层：平静无打击乐，战斗加冰裂打击乐
  const calm = M.getIceSeaArrangement(false), battle = M.getIceSeaArrangement(true);
  assert.equal(calm.bpm, 78); assert.equal(battle.bpm, 78);
  assert.equal(calm.combat, false); assert.equal(battle.combat, true);
  assert.equal(calm.percussionLayer, "none"); assert.equal(battle.percussionLayer, "iceCrackPercussion");
  assert.equal(calm.counts.percussion, 0); assert.equal(battle.counts.percussion, 60);
  assert.equal(calm.reverbSeconds, 4.2); assert.equal(battle.reverbSeconds, 4.2);
  assert.equal(calm.counts.piano, 16); assert.equal(calm.counts.pad, 4); assert.equal(calm.counts.pulse, 24);
  // 时间表：平静不含冰裂，战斗包含冰裂与全部基础层，按拍点升序
  const cs = M.ICE_SEA_CALM_SCHEDULE, bs = M.ICE_SEA_BATTLE_SCHEDULE;
  assert.equal(cs.filter(e => e.type === "iceCrack").length, 0, "平静冰海不应有打击乐");
  assert.equal(bs.filter(e => e.type === "iceCrack").length, 60);
  for (const arr of [cs, bs]) {
    for (let i = 1; i < arr.length; i++) assert.ok(arr[i].beat >= arr[i - 1].beat, "时间表应按拍点排序");
    assert.equal(arr.filter(e => e.type === "piano").length, 16);
    assert.equal(arr.filter(e => e.type === "pad").length, 4);
    assert.equal(arr.filter(e => e.type === "pulse").length, 24);
    for (const ev of arr) assert.ok(ev.beat >= 0 && ev.beat < 48, "拍点应落在 12 小节内");
  }
}

// 开打和收场都要接在当下这一拍：不能空一大段，也不能把好几个音挤在一起。用假的时钟跑，不受电脑快慢影响
{
  const { IceSeaSynthEngine, ICE_SEA_CYCLE, ICE_SEA_CALM_SCHEDULE, ICE_SEA_BEAT } = await import("../src/music/ice-sea.js");
  const calmGap = Math.max(...ICE_SEA_CALM_SCHEDULE.map((e, i, all) => (all[i + 1]?.beat ?? all[0].beat + ICE_SEA_CYCLE / ICE_SEA_BEAT) - e.beat)) * ICE_SEA_BEAT;
  let longest = 0, crowd = 0;
  for (let from = 0.5; from < ICE_SEA_CYCLE; from += 0.7) {
    const ac = { currentTime: 0, state: "running" }, eng = new IceSeaSynthEngine({ ctx: ac }), notes = [];
    eng._ensureResources = () => ({}); eng._accentCombat = () => {}; eng._playEvent = (t, ev) => notes.push({ t, type: ev.type });
    eng.start("explore"); clearInterval(eng.timer);
    const run = until => { while (ac.currentTime < until) { ac.currentTime += 0.04; eng._schedule(); } };
    run(from); eng.setMode("battle"); run(from + 5); eng.setMode("explore"); const back = ac.currentTime; run(back + 24); eng.stop();
    const after = notes.filter(n => n.t >= back - 0.5).map(n => n.t); after.forEach((t, i) => { if (i) longest = Math.max(longest, t - after[i - 1]); });
    longest = Math.max(longest, (after[0] ?? back + 24) - back);
    for (const n of notes) crowd = Math.max(crowd, notes.filter(o => Math.abs(o.t - n.t) < 0.02).length);
  }
  assert.ok(longest <= calmGap + 0.5, `打完架以后音乐空了 ${longest.toFixed(1)} 秒，平时最长只空 ${calmGap.toFixed(1)} 秒`);
  assert.ok(crowd <= 4, `切换时一下子挤出 ${crowd} 个音`);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14571 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  await page.evaluate(() => { for (const k of ["starblade_jukebox_v1", "starblade_companion_quests_v1", "starblade_stronghold_v1", "starblade_showroom_v1", "starblade_crafting_v1", "starblade_expedition_v1"]) localStorage.removeItem(k); });
  await page.waitForTimeout(300);

  // 1) 电台 UI：新增第五首「冰海 · 冰下回响」，点击切歌启动冰海引擎
  await page.click("#btn-armory");
  await page.waitForTimeout(260);
  await page.click("#btn-open-hub");
  await page.waitForTimeout(300);
  const tabs = await page.evaluate(() => ({ open: !document.querySelector("#sbx-hub-overlay")?.classList.contains("sbx-hidden"), tab: !!document.querySelector('[data-tab="jukebox"]') }));
  assert.equal(tabs.open, true, "超频中枢未打开"); assert.equal(tabs.tab, true);
  await page.click('[data-tab="jukebox"]');
  await page.waitForTimeout(180);
  const radio = await page.evaluate(async () => {
    const mod = await import("/src/jukebox.js");
    const cards = [...document.querySelectorAll(".sbx-card")].map(c => ({ text: c.textContent.replace(/\s+/g, " ").trim(), track: c.querySelector("[data-track]")?.dataset.track }));
    return {
      trackCount: mod.TRACKS.length, cardCount: cards.length,
      iceCard: cards.find(c => c.track === "ice_sea"),
      header: document.querySelector(".sbx-banner-bar")?.textContent.replace(/\s+/g, " ").trim(),
    };
  });
  assert.ok(radio.trackCount >= 5, "电台至少有 5 首配乐"); assert.equal(radio.cardCount, radio.trackCount, "电台 UI 应渲染每一张曲目卡");
  assert.ok(radio.iceCard, "缺少冰海配乐卡片");
  assert.ok(radio.iceCard.text.includes("冰海 · 冰下回响") && radio.iceCard.text.includes("78 拍/分") && radio.iceCard.text.includes("稀疏钢琴") && radio.iceCard.text.includes("冰裂打击乐"));
  assert.ok(radio.header.includes(`${radio.trackCount} 套`), `电台标题应显示实际首数：${radio.header}`);
  await page.click('[data-track="ice_sea"]');
  await page.waitForTimeout(250);
  const started = await page.evaluate(() => {
    const a = window.__STARBLADE__.audio;
    const eng = a.iceSea;
    return {
      ctxState: a.ctx?.state || "none",
      jukeboxTrack: window.__STARBLADE_JUKEBOX__.getTrack().id,
      hasEngine: !!eng, globalEngine: !!window.__STARBLADE_ICE_SEA__ && window.__STARBLADE_ICE_SEA__ === eng,
      running: eng?.running || false, combat: eng?.combat ?? null, mode: eng?.mode,
      diag: eng?.getDiagnostics() || null,
      savedTrack: localStorage.getItem("starblade_jukebox_v1"),
    };
  });
  assert.equal(started.ctxState, "running", `AudioContext 应运行：${started.ctxState}`);
  assert.equal(started.jukeboxTrack, "ice_sea"); assert.equal(started.hasEngine, true); assert.equal(started.globalEngine, true);
  assert.equal(started.running, true); assert.equal(started.combat, false); assert.equal(started.mode, "title");
  assert.ok(started.diag.reverbSeconds >= 4.0, `长混响应约 4.2s：${started.diag.reverbSeconds}`);
  assert.ok(started.diag.layer.includes("sparsePiano") && started.diag.layer.includes("longReverbPad") && started.diag.layer.includes("lowPulse"));
  assert.equal(started.savedTrack, "ice_sea");
  await page.waitForTimeout(1100);
  const calmDiag = await page.evaluate(() => {
    const eng = window.__STARBLADE_ICE_SEA__;
    const d = eng.getDiagnostics();
    const ev = eng.eventLog;
    return {
      ...d,
      piano: ev.filter(e => e.kind === "piano").map(e => ({ freq: e.freq, vel: e.vel, seconds: e.seconds })),
      pad: ev.filter(e => e.kind === "pad").map(e => ({ chord: e.chord, seconds: e.seconds, reverbSeconds: e.reverbSeconds })),
      pulse: ev.filter(e => e.kind === "pulse").map(e => ({ freq: e.freq, vel: e.vel })),
      cracks: ev.filter(e => e.kind === "iceCrack").length,
    };
  });
  assert.ok(calmDiag.kinds.piano >= 1, `平静冰海应弹奏稀疏钢琴：${JSON.stringify(calmDiag.kinds)}`);
  assert.ok(calmDiag.kinds.pad >= 1, "平静冰海应有长混响铺底");
  assert.ok(calmDiag.kinds.pulse >= 1, "平静冰海应有低频脉冲");
  assert.equal(calmDiag.cracks, 0, "平静冰海不应有冰裂打击乐");
  assert.ok(calmDiag.piano.every(p => p.seconds >= 1.4), "钢琴音应留白悠长");
  assert.ok(calmDiag.pad.every(p => p.seconds >= 8 && p.reverbSeconds >= 4), "铺底应跨多小节且送长混响");
  assert.ok(calmDiag.pulse.every(p => p.freq <= 70), "脉冲应低于 70Hz");
  assert.ok(calmDiag.piano.length <= 2, "稀疏钢琴在 1.1s 内不应堆积多音");
  await page.click("#sbx-close-btn");
  await page.waitForTimeout(100);

  // 2) 战斗切换：进入 battle/boss 加冰裂打击乐，回 explore 停打击乐
  const battle = await page.evaluate(async () => {
    const a = window.__STARBLADE__.audio, eng = a.iceSea;
    a.setMusicMode("battle");
    const immediate = { combat: eng.combat, mode: eng.mode };
    await new Promise(r => setTimeout(r, 520));
    const d = eng.getDiagnostics();
    const cracks = eng.eventLog.filter(e => e.kind === "iceCrack").map(e => ({ variant: e.variant, vel: e.vel }));
    const beforeExplore = cracks.length;
    const beforeTotal = eng.eventLog.length;
    a.setMusicMode("explore");
    const afterExploreMode = { combat: eng.combat, mode: eng.mode };
    await new Promise(r => setTimeout(r, 600));
    const cracks0 = eng.eventLog.filter(e => e.kind === "iceCrack").length;
    const last0 = eng.eventLog.at(-1); // 记录只留最近 160 条，记满后数量不变，所以看最后一条是不是新的
    for (let i = 0; i < 40 && (i < 6 || eng.eventLog.at(-1) === last0); i++) await new Promise(r => setTimeout(r, 100));
    const cracks1 = eng.eventLog.filter(e => e.kind === "iceCrack").length;
    const playsOn = eng.eventLog.at(-1) !== last0;
    return { immediate, diag: d, cracks, beforeExplore, beforeTotal, afterExploreMode, cracks0, cracks1, playsOn };
  });
  assert.equal(battle.immediate.combat, true); assert.equal(battle.immediate.mode, "battle");
  assert.ok(battle.diag.kinds.iceCrack >= 1, `战斗应加入冰裂打击乐：${JSON.stringify(battle.diag.kinds)}`);
  assert.ok(battle.cracks.some(c => c.variant === "iceCrack") && battle.cracks.some(c => c.variant === "iceTick" || c.variant === "iceThud" || c.variant === "glassSnare"), "应出现多种冰裂打击乐");
  assert.equal(battle.afterExploreMode.combat, false); assert.equal(battle.afterExploreMode.mode, "explore");
  assert.ok(battle.cracks1 <= battle.cracks0, "回到探索后不应继续排入冰裂打击乐");
  assert.ok(battle.playsOn, "回到探索后钢琴/铺底/脉冲应继续演奏");
  // boss 模式也应保持战斗层
  const boss = await page.evaluate(async () => {
    const a = window.__STARBLADE__.audio, eng = a.iceSea;
    a.setBossMode(true); await new Promise(r => setTimeout(r, 420));
    const on = { combat: eng.combat, mode: eng.mode, cracks: eng.eventLog.filter(e => e.kind === "iceCrack").length };
    a.setBossMode(false); a.setMusicMode("explore");
    return on;
  });
  assert.equal(boss.combat, true); assert.equal(boss.mode, "boss"); assert.ok(boss.cracks >= 1);

  // 3) 实际开局自动进入战斗层；回到标题并停乐
  const run = await page.evaluate(async () => {
    const g = window.__STARBLADE__, a = g.audio;
    g.startRun(false, false, "campaign", 12345);
    await new Promise(r => setTimeout(r, 520));
    const eng = a.iceSea;
    const d = eng?.getDiagnostics();
    const out = { combat: eng?.combat, mode: eng?.mode, running: eng?.running, kinds: d?.kinds || {}, cracks: eng?.eventLog?.filter(e => e.kind === "iceCrack").length || 0 };
    g.returnToTitle();
    a.stopBgm();
    out.afterStopRunning = eng?.running;
    out.bgmRunning = a.bgmRunning;
    return out;
  });
  assert.equal(run.combat, true, "开战时冰海配乐应切到战斗层"); assert.equal(run.running, true);
  assert.ok(run.cracks >= 1, "开战后应响冰裂打击乐"); assert.equal(run.afterStopRunning, false); assert.equal(run.bgmRunning, false);

  // 4) 切歌：离开冰海停引擎并恢复原主题/自定义电台，切回冰海重新启动
  const switching = await page.evaluate(async () => {
    const a = window.__STARBLADE__.audio, jb = window.__STARBLADE_JUKEBOX__;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    jb.setTrack("ice_sea", false);
    a.startBgm("title");
    await sleep(220);
    const onIce = { running: a.iceSea.running, combat: a.iceSea.combat, timer: !!jb.timer };
    jb.setTrack("phonk", false);
    await sleep(200);
    const onPhonk = { iceRunning: a.iceSea.running, customTimer: !!jb.timer, track: jb.getTrack().id };
    jb.setTrack("ice_sea", false);
    await sleep(350);
    const backIce = { running: a.iceSea.running, customTimer: !!jb.timer, track: jb.getTrack().id, kinds: a.iceSea.getDiagnostics().kinds };
    jb.setTrack("synthwave", false);
    await sleep(220);
    const onSynth = { iceRunning: a.iceSea.running, themeRunning: a.theme.running || a.cinematic?.activeTrack === "title" /* 标题的原版现在是录音 */, customTimer: !!jb.timer, track: jb.getTrack().id };
    a.stopBgm();
    return { onIce, onPhonk, backIce, onSynth, finalStop: { iceRunning: a.iceSea.running, bgmRunning: a.bgmRunning } };
  });
  assert.equal(switching.onIce.running, true); assert.equal(switching.onIce.combat, false); assert.equal(switching.onIce.timer, false);
  assert.equal(switching.onPhonk.iceRunning, false, "切到 phonk 应停掉冰海引擎"); assert.equal(switching.onPhonk.customTimer, true); assert.equal(switching.onPhonk.track, "phonk");
  assert.equal(switching.backIce.running, true, "切回冰海应重启引擎"); assert.equal(switching.backIce.customTimer, false); assert.equal(switching.backIce.track, "ice_sea");
  assert.ok((switching.backIce.kinds.piano || 0) >= 1 && (switching.backIce.kinds.pad || 0) >= 1 && (switching.backIce.kinds.pulse || 0) >= 1);
  assert.equal(switching.onSynth.iceRunning, false, "切回原版主题应停掉冰海引擎"); assert.equal(switching.onSynth.themeRunning, true); assert.equal(switching.onSynth.track, "synthwave");
  assert.equal(switching.finalStop.iceRunning, false); assert.equal(switching.finalStop.bgmRunning, false);

  // 5) 页面 16:9 零溢出与 0 报错
  const layout = await page.evaluate(() => ({ overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight } }));
  assert.ok(layout.overflow.sw <= layout.overflow.iw && layout.overflow.sh <= layout.overflow.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(100);
  const layout1080 = await page.evaluate(() => ({ overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight } }));
  assert.ok(layout1080.overflow.sw <= layout1080.overflow.iw && layout1080.overflow.sh <= layout1080.overflow.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    score: M.ICE_SEA_SCORE,
    arrangements: { calm: M.getIceSeaArrangement(false), battle: M.getIceSeaArrangement(true) },
    radio: { trackCount: radio.trackCount, iceCard: radio.iceCard, header: radio.header },
    started, calmDiag: { kinds: calmDiag.kinds, piano: calmDiag.piano, pad: calmDiag.pad, pulse: calmDiag.pulse, cracks: calmDiag.cracks, reverbSeconds: calmDiag.reverbSeconds },
    battle: { immediate: battle.immediate, kinds: battle.diag.kinds, cracks: battle.cracks.slice(0, 6), afterExplore: battle.afterExploreMode, crackStop: { before: battle.cracks0, after: battle.cracks1 }, total: { before: battle.total0, after: battle.total1 } },
    boss, run, switching, layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0171 冰海配乐检查通过");
} finally {
  await browser?.close();
  server.kill();
}
