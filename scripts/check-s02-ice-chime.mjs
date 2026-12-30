// V0178 碎冰连音检查：连续碎冰沿 D 小调音阶上行，1.6s 内连到八次奏出完整乐句与终止和弦。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-ice-chime.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const C = await import("../src/ice-chime-chain.js");
assert.equal(C.ICE_CHIME_WINDOW, 1.6);
assert.equal(C.ICE_CHIME_PHRASE_LENGTH, 8);
assert.deepEqual([...C.ICE_CHIME_SCALE], [62, 64, 65, 67, 69, 70, 72, 74]);
assert.deepEqual([...C.ICE_CHIME_NOTE_NAMES], ["D4", "E4", "F4", "G4", "A4", "Bb4", "C5", "D5"]);
assert.deepEqual([...C.ICE_CHIME_CADENCE], [50, 57, 62, 65, 69]);
assert.ok(C.ICE_CHIME_PHRASE_NAME.includes("D 小调"));
// 八音上行音阶
{
  for (let i = 1; i < C.ICE_CHIME_SCALE.length; i++) assert.ok(C.ICE_CHIME_SCALE[i] > C.ICE_CHIME_SCALE[i - 1], "音阶应严格上行");
  assert.deepEqual(C.ICE_CHIME_SCALE.slice(1).map((m, i) => m - C.ICE_CHIME_SCALE[i]), [2, 1, 2, 2, 1, 2, 2], "应为 D 小调音阶（全半全全半全全）");
  assert.equal(C.ICE_CHIME_SCALE[7] - C.ICE_CHIME_SCALE[0], 12, "八音应由 D4 上行到 D5 八度");
  for (let i = 0; i < 8; i++) {
    const info = C.iceChimeStepInfo(i);
    assert.equal(info.step, i); assert.equal(info.degree, i + 1); assert.equal(info.midi, C.ICE_CHIME_SCALE[i]); assert.equal(info.name, C.ICE_CHIME_NOTE_NAMES[i]);
    assert.ok(Math.abs(info.freq - 440 * 2 ** ((info.midi - 69) / 12)) < 0.01);
    if (i > 0) assert.ok(info.freq > C.iceChimeStepInfo(i - 1).freq);
    assert.equal(info.ascending, true);
  }
  assert.ok(Math.abs(C.iceChimeFreq(69) - 440) < 0.01);
  assert.equal(C.iceChimeStepInfo(99).step, 7); assert.equal(C.iceChimeStepInfo(-5).step, 0);
}
// 完整乐句构造
{
  const phrase = C.buildIceChimePhrase(1);
  assert.equal(phrase.name, C.ICE_CHIME_PHRASE_NAME); assert.equal(phrase.phraseNumber, 1); assert.equal(phrase.noteCount, 8); assert.equal(phrase.ascending, true);
  assert.equal(phrase.notes.length, 8);
  for (let i = 0; i < 8; i++) {
    assert.equal(phrase.notes[i].midi, C.ICE_CHIME_SCALE[i]); assert.equal(phrase.notes[i].degree, i + 1); assert.equal(phrase.notes[i].name, C.ICE_CHIME_NOTE_NAMES[i]);
    if (i > 0) { assert.ok(phrase.notes[i].midi > phrase.notes[i - 1].midi); assert.ok(phrase.notes[i].at > phrase.notes[i - 1].at); }
  }
  assert.equal(phrase.notes[7].dur, 0.62); assert.equal(phrase.cadence.length, 5);
  assert.deepEqual(phrase.cadence.map(c => c.midi), [50, 57, 62, 65, 69]);
  assert.equal(phrase.cadenceName, "Dm 终止和弦");
  const p2 = C.buildIceChimePhrase(2);
  assert.equal(p2.phraseNumber, 2); assert.equal(p2.phraseNumberLabel, "第 2 句");
}
// 连音链：1..7 逐级上行，第 8 次成句后重置，超时重新起音
{
  const s = C.createIceChimeChainState();
  assert.equal(s.count, 0); assert.equal(s.phrasesCompleted, 0); assert.equal(s.windowSec, 1.6);
  const notes = [];
  for (let i = 0; i < 7; i++) {
    const r = C.triggerIceChime(s, { time: i * 0.2, source: "test" });
    notes.push(r);
    assert.equal(r.ok, true); assert.equal(r.count, i + 1); assert.equal(r.step, i); assert.equal(r.degree, i + 1);
    assert.equal(r.midi, C.ICE_CHIME_SCALE[i]); assert.equal(r.name, C.ICE_CHIME_NOTE_NAMES[i]); assert.equal(r.phraseComplete, false);
    assert.equal(r.brokePrevious, false);
    if (i > 0) assert.ok(r.freq > notes[i - 1].freq, "连续碎冰应逐音上行");
  }
  assert.equal(s.count, 7); assert.equal(s.phrasesCompleted, 0); assert.equal(s.totalHits, 7);
  const r8 = C.triggerIceChime(s, { time: 1.5, source: "test" });
  assert.equal(r8.ok, true); assert.equal(r8.phraseComplete, true); assert.equal(r8.count, 8); assert.equal(r8.step, 7); assert.equal(r8.degree, 8);
  assert.equal(r8.midi, 74); assert.equal(r8.name, "D5"); assert.ok(Math.abs(r8.freq - 587.33) < 0.02);
  assert.ok(r8.text.includes("完整乐句完成") && r8.phrase);
  assert.equal(r8.phrase.notes.length, 8); assert.equal(r8.phrase.ascending, true);
  assert.deepEqual(r8.phrase.notes.map(n => n.midi), [62, 64, 65, 67, 69, 70, 72, 74]);
  assert.equal(r8.phrase.cadence.length, 5); assert.equal(r8.cadence.length, 5);
  assert.equal(s.phrasesCompleted, 1); assert.equal(s.count, 0, "成句后重新从第一音起链"); assert.equal(s.lastTime, null);
  assert.ok(s.lastPhrase && s.lastPhrase.phraseNumber === 1); assert.equal(s.history.at(-1).kind, "phrase");
  // 成句后下一次从 D4 重新开始
  const r9 = C.triggerIceChime(s, { time: 5, source: "test" });
  assert.equal(r9.count, 1); assert.equal(r9.step, 0); assert.equal(r9.midi, 62); assert.equal(r9.phraseComplete, false);
  // 超时中断：1.6s 内可续，超过则断链从 D4 重新起音
  const t = C.createIceChimeChainState();
  C.triggerIceChime(t, { time: 10 });
  const within = C.triggerIceChime(t, { time: 11.6 }); // 恰好 1.6s 不超时
  assert.equal(within.brokePrevious, false); assert.equal(within.count, 2); assert.equal(within.step, 1); assert.equal(within.midi, 64);
  const reset = C.triggerIceChime(t, { time: 13.3 }); // 距离 11.6 已 1.7s > 1.6
  assert.equal(reset.brokePrevious, true); assert.equal(reset.dropped, 2); assert.equal(reset.count, 1); assert.equal(reset.step, 0); assert.equal(reset.midi, 62);
  assert.ok(t.history.some(h => h.kind === "timeout" && h.dropped === 2));
  assert.equal(t.phrasesCompleted, 0);
  // 连续 16 次（两组八音）→ 两句完整乐句
  const seq = C.createIceChimeChainState();
  for (let i = 0; i < 16; i++) C.triggerIceChime(seq, { time: i * 0.1 });
  assert.equal(seq.phrasesCompleted, 2); assert.equal(seq.totalHits, 16); assert.equal(seq.count, 0);
  assert.equal(seq.lastPhrase.phraseNumber, 2);
  C.resetIceChimeChain(seq);
  assert.equal(seq.count, 0); assert.equal(seq.lastPhrase, null);
  assert.equal(C.triggerIceChime(null, { time: 1 }).ok, false);
  assert.equal(C.expireIceChimeChain(t, 14).expired, false);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14501 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => localStorage.setItem("starblade_labs", "1")); // 开发面板平时对玩家隐藏
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_ICE_CHIME__ && window.__STARBLADE_JUKEBOX__ && window.__STARBLADE_REVERB__, null, { timeout: 15000 });
  await page.evaluate(async () => {
    window.__STARBLADE__.audio.muted = false;
    for (const k of ["starblade_jukebox_v1", "starblade_reverb_space_v1"]) localStorage.removeItem(k);
    const a = window.__STARBLADE__.audio; a.unlock();
    if (a.ctx && a.ctx.state !== "running") await a.ctx.resume();
  });
  await page.waitForTimeout(300);

  // 1) 电台页碎冰连音面板
  await page.click("#btn-armory");
  await page.waitForTimeout(260);
  await page.click("#btn-open-hub");
  await page.waitForTimeout(300);
  await page.click('[data-tab="jukebox"]');
  await page.click(".sbx-audio-labs > summary"); // 声音试验收在折叠栏里，先展开
  await page.waitForTimeout(200);
  const panel = await page.evaluate(() => {
    const el = document.getElementById("sbx-chime-panel");
    return {
      exists: !!el,
      title: el?.querySelector(".sbch-title")?.textContent.replace(/\s+/g, " ").trim(),
      sub: el?.querySelector(".sbch-sub")?.textContent.replace(/\s+/g, " ").trim(),
      steps: [...(el?.querySelectorAll("[data-chime-step]") || [])].map(s => ({ i: s.dataset.chimeStep, text: s.textContent.trim(), cls: s.className.replace("sbch-step", "").trim() })),
      count: el?.dataset.chimeCount, window: el?.dataset.chimeWindow, phrases: el?.dataset.chimePhrases,
      hasHit: !!el?.querySelector("[data-chime-hit]"), hasAuto: !!el?.querySelector("[data-chime-auto]"), hasReset: !!el?.querySelector("[data-chime-reset]"),
      countLabel: el?.querySelector("[data-chime-count-label]")?.textContent,
      status: el?.querySelector("#chime-status")?.textContent.replace(/\s+/g, " ").trim(),
      meta: el?.querySelector(".sbch-meta")?.textContent.replace(/\s+/g, " ").trim(),
      overflow: { sw: document.documentElement.scrollWidth, iw: innerWidth },
    };
  });
  assert.equal(panel.exists, true, "电台页缺少碎冰连音面板");
  assert.ok(panel.title.includes("碎冰连音") && panel.title.includes("八音上行乐句"));
  assert.ok(panel.sub.includes("D 小调音阶") && panel.sub.includes("1.6 秒") && panel.sub.includes("8 次"));
  assert.equal(panel.steps.length, 8);
  assert.deepEqual(panel.steps.map(s => s.text), ["D4", "E4", "F4", "G4", "A4", "Bb4", "C5", "D5"]);
  assert.equal(panel.steps[0].cls, "now"); assert.ok(panel.steps[1].cls === "");
  assert.equal(panel.count, "0"); assert.equal(panel.window, "1.6"); assert.equal(panel.phrases, "0");
  assert.equal(panel.hasHit, true); assert.equal(panel.hasAuto, true); assert.equal(panel.hasReset, true);
  assert.equal(panel.countLabel, "0/8");
  assert.ok(panel.status.includes("尚未碎冰")); assert.ok(panel.meta.includes("1.6 秒") && panel.meta.includes("D 小调 8 音"));
  assert.ok(panel.overflow.sw <= panel.overflow.iw);

  // 2) 连续三次碎冰：沿音阶上行 D4→E4→F4，真实节点创建
  for (let i = 0; i < 3; i++) { await page.click("[data-chime-hit]"); await page.waitForTimeout(70); }
  const three = await page.evaluate(() => {
    const m = window.__STARBLADE_ICE_CHIME__, d = m.getDiagnostics();
    const el = document.getElementById("sbx-chime-panel");
    return {
      d,
      panel: {
        count: el?.dataset.chimeCount, countLabel: el?.querySelector("[data-chime-count-label]")?.textContent,
        steps: [...el.querySelectorAll("[data-chime-step]")].map(s => ({ text: s.textContent.trim(), cls: s.className.replace("sbch-step", "").trim() })),
        status: el?.querySelector("#chime-status")?.textContent.replace(/\s+/g, " ").trim(),
      },
    };
  });
  assert.equal(three.d.count, 3); assert.equal(three.d.phrasesCompleted, 0); assert.equal(three.d.noteEvents, 3);
  assert.ok(three.d.nodesCreated >= 12, "每次碎冰应创建钟音+冰裂节点"); assert.ok(three.d.pannerCount >= 6);
  const recent3 = three.d.recent.filter(e => e.kind === "note");
  assert.deepEqual(recent3.map(e => e.midi), [62, 64, 65], "前三音应沿 D 小调上行");
  assert.deepEqual(recent3.map(e => e.name), ["D4", "E4", "F4"]);
  assert.ok(recent3[0].freq < recent3[1].freq && recent3[1].freq < recent3[2].freq);
  assert.equal(three.panel.count, "3"); assert.equal(three.panel.countLabel, "3/8");
  assert.ok(three.panel.steps[0].cls.includes("done") && three.panel.steps[1].cls.includes("done") && three.panel.steps[2].cls.includes("done") && three.panel.steps[3].cls.includes("now"));
  assert.ok(three.panel.status.includes("3/8") && three.panel.status.includes("F4") && three.panel.status.includes("上行"));

  // 3) 连击 8 次成句：八音上行 + Dm 终止和弦，完整乐句写入日志与 UI
  await page.click("[data-chime-auto]");
  await page.waitForTimeout(180);
  const phrase = await page.evaluate(() => {
    const m = window.__STARBLADE_ICE_CHIME__, d = m.getDiagnostics();
    const el = document.getElementById("sbx-chime-panel");
    const phraseEvents = m.engine.eventLog.filter(e => e.kind === "phrase");
    return {
      d, phraseEvents: phraseEvents.map(e => ({ phraseNumber: e.phraseNumber, phraseName: e.phraseName, phraseNotes: e.phraseNotes, cadence: e.cadence, cadenceName: e.cadenceName, totalNodes: e.totalNodesScheduled, source: e.source })),
      panel: {
        count: el?.dataset.chimeCount, phrases: el?.dataset.chimePhrases, lastMidi: el?.dataset.chimeLastmidi,
        steps: [...el.querySelectorAll("[data-chime-step]")].map(s => ({ text: s.textContent.trim(), cls: s.className.replace("sbch-step", "").trim() })),
        status: el?.querySelector("#chime-status")?.textContent.replace(/\s+/g, " ").trim(),
        statusDone: el?.querySelector("#chime-status")?.classList.contains("done"),
        meta: el?.querySelector(".sbch-meta")?.textContent.replace(/\s+/g, " ").trim(),
      },
    };
  });
  assert.equal(phrase.d.count, 0, "成句后链计数应回到 0 准备下一句"); assert.equal(phrase.d.phrasesCompleted, 1); assert.equal(phrase.d.phraseEvents, 1);
  assert.equal(phrase.d.lastPhrase.name, C.ICE_CHIME_PHRASE_NAME); assert.equal(phrase.d.lastPhrase.notes, 8); assert.equal(phrase.d.lastPhrase.cadenceName, "Dm 终止和弦"); assert.equal(phrase.d.lastPhrase.ascending, true);
  assert.equal(phrase.d.lastResult.phraseComplete, true); assert.equal(phrase.d.lastResult.midi, 74);
  assert.equal(phrase.phraseEvents.length, 1);
  const pe = phrase.phraseEvents[0];
  assert.equal(pe.phraseNumber, 1); assert.deepEqual(pe.phraseNotes.map(n => n.midi), [62, 64, 65, 67, 69, 70, 72, 74], "完整乐句应含八音上行音阶");
  assert.deepEqual(pe.cadence.map(c => c.midi), [50, 57, 62, 65, 69], "终止和弦应为 Dm（D3 A3 D4 F4 A4）");
  assert.equal(pe.totalNodes, 13); assert.equal(pe.source, "auto");
  assert.ok(phrase.d.nodesCreated >= 12 + 8 * 4, "成句应调度八音重奏与终止和弦节点");
  assert.equal(phrase.panel.count, "0"); assert.equal(phrase.panel.phrases, "1"); assert.equal(phrase.panel.lastMidi, "74");
  assert.ok(phrase.panel.steps.every(s => s.cls.includes("done") && s.cls.includes("phrase")), "成句后八音阶梯应全部点亮");
  assert.ok(phrase.panel.status.includes("完整乐句完成") && phrase.panel.status.includes("D 小调") && phrase.panel.status.includes("Dm 终止和弦"));
  assert.equal(phrase.panel.statusDone, true);

  // 4) 超时断链：1.7s 后重新从 D4 起音
  const timeout = await page.evaluate(() => {
    const m = window.__STARBLADE_ICE_CHIME__;
    const a = m.triggerChime({ time: 100, source: "test" });
    const b = m.triggerChime({ time: 101.2, source: "test" });
    const c = m.triggerChime({ time: 102.9, source: "test" });
    const d = m.getDiagnostics();
    return { a: { count: a.count, midi: a.midi, degree: a.degree }, b: { count: b.count, midi: b.midi, broke: b.brokePrevious }, c: { count: c.count, midi: c.midi, broke: c.brokePrevious, dropped: c.dropped }, diag: { count: d.count }, status: document.getElementById("chime-status")?.textContent.replace(/\s+/g, " ").trim() };
  });
  assert.equal(timeout.a.count, 1); assert.equal(timeout.a.midi, 62); assert.equal(timeout.a.degree, 1);
  assert.equal(timeout.b.count, 2); assert.equal(timeout.b.midi, 64); assert.equal(timeout.b.broke, false);
  assert.equal(timeout.c.count, 1); assert.equal(timeout.c.midi, 62); assert.equal(timeout.c.broke, true); assert.equal(timeout.c.dropped, 2);
  assert.equal(timeout.diag.count, 1); assert.ok(timeout.status.includes("1.6 秒") && timeout.status.includes("重新起音"));

  // 5) 重置按钮与游戏事件接入：冻结击杀/碎冰事件触发连音，普通击杀不触发
  await page.click("[data-chime-reset]");
  await page.waitForTimeout(80);
  const reset = await page.evaluate(() => { const m = window.__STARBLADE_ICE_CHIME__, d = m.getDiagnostics(); return { count: d.count, status: document.getElementById("chime-status")?.textContent.replace(/\s+/g, " ").trim(), stepsNow: document.querySelectorAll(".sbch-step.now").length }; });
  assert.equal(reset.count, 0); assert.ok(reset.status.includes("已重置") && reset.status.includes("D4")); assert.equal(reset.stepsNow, 1);
  const hooks = await page.evaluate(() => {
    const g = window.__STARBLADE__, m = window.__STARBLADE_ICE_CHIME__;
    const before = m.getDiagnostics().count;
    g.events.emit("kill", { enemy: { id: "n1", chillTimer: 0, frozen: false }, isBarrelKill: false });
    const afterPlain = m.getDiagnostics().count;
    g.events.emit("kill", { enemy: { id: "f1", chillTimer: 2.4, frozen: true }, isBarrelKill: false });
    const afterFrozen = m.getDiagnostics();
    window.dispatchEvent(new CustomEvent("starblade:ice-shatter", { detail: { source: "test_shatter" } }));
    const afterEvent = m.getDiagnostics();
    return { before, afterPlain, afterFrozenCount: afterFrozen.count, frozenSource: afterFrozen.lastEvent.source, afterEventCount: afterEvent.count, eventSource: afterEvent.lastEvent.source, recent: afterEvent.recent };
  });
  assert.equal(hooks.before, 0); assert.equal(hooks.afterPlain, 0, "普通击杀不应触发碎冰连音");
  assert.equal(hooks.afterFrozenCount, 1); assert.equal(hooks.frozenSource, "game_frozen_kill");
  assert.equal(hooks.afterEventCount, 2); assert.equal(hooks.eventSource, "test_shatter");
  assert.ok(hooks.recent.filter(e => e.source === "game_frozen_kill" || e.source === "test_shatter").every(e => e.midi >= 62 && e.midi <= 74));

  // 6) 布局与错误
  const layout = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout.sw <= layout.iw && layout.sh <= layout.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(120);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    scale: { midis: C.ICE_CHIME_SCALE, names: C.ICE_CHIME_NOTE_NAMES, cadence: C.ICE_CHIME_CADENCE, phraseName: C.ICE_CHIME_PHRASE_NAME },
    phrase: C.buildIceChimePhrase(1),
    panel,
    three: { diag: three.d, panel: three.panel },
    phraseResult: { diag: { count: phrase.d.count, phrasesCompleted: phrase.d.phrasesCompleted, lastPhrase: phrase.d.lastPhrase, lastResult: phrase.d.lastResult, phraseEvents: phrase.d.phraseEvents, nodesCreated: phrase.d.nodesCreated }, events: phrase.phraseEvents, panel: phrase.panel },
    timeout, reset, hooks,
    layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0178 碎冰连音检查通过");
} finally {
  await browser?.close();
  server.kill();
}
