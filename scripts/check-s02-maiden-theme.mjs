// V0175 剑姬主题检查：三拍子弦乐（低音-和弦-和弦），拼刀乐队骤停，胜负重音落在强拍（玩家大调高音/剑姬小调低音）。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-maiden-theme.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const M = await import("../src/maiden-theme.js");
assert.equal(M.MAIDEN_THEME_BPM, 126);
assert.equal(M.MAIDEN_BEATS_PER_BAR, 3);
assert.equal(M.MAIDEN_BARS, 8);
assert.equal(M.MAIDEN_TOTAL_BEATS, 24);
assert.equal(M.MAIDEN_SCORE.timeSignature, "3/4");
assert.ok(M.MAIDEN_SCORE.name.includes("剑姬"));
assert.ok(Math.abs(M.MAIDEN_BEAT_SECONDS - 60 / 126) < 1e-9);
assert.ok(Math.abs(M.MAIDEN_BAR_SECONDS - (60 / 126) * 3) < 1e-9);
assert.ok(Math.abs(M.MAIDEN_SCORE.loopSeconds - M.MAIDEN_BAR_SECONDS * 8) < 1e-9);
// 三拍子圆舞曲结构：每小节强拍低音 + 二/三拍和弦 + 旋律
{
  assert.equal(M.MAIDEN_BASS.length, 8);
  assert.equal(M.MAIDEN_CHORDS.length, 8);
  for (let bar = 0; bar < 8; bar++) {
    const bass = M.MAIDEN_BASS.find(b => b.bar === bar);
    assert.ok(bass, `第 ${bar + 1} 小节缺少低音`); assert.ok(bass.midi < 45, "低音应由大提琴低音区演奏");
    const chord = M.MAIDEN_CHORDS.find(c => c.bar === bar);
    assert.ok(chord && chord.midis.length === 3 && chord.name, `第 ${bar + 1} 小节缺少三和弦`);
    const melody = M.MAIDEN_MELODY.filter(n => n.bar === bar);
    assert.ok(melody.length >= 2, `第 ${bar + 1} 小节旋律过稀`);
    for (const n of melody) { assert.ok(n.beat >= 0 && n.beat < 3, "旋律拍点必须在三拍子内"); assert.ok(n.midi >= 70 && n.midi <= 88, "旋律应位于小提琴高音区"); }
  }
  assert.equal(M.MAIDEN_CHORDS[0].name, "Dm"); assert.equal(M.MAIDEN_CHORDS[3].name, "A"); assert.equal(M.MAIDEN_CHORDS[7].name, "A");
  for (let bar = 0; bar < 8; bar++) {
    const mel = M.MAIDEN_MELODY.filter(n => n.bar === bar);
    assert.ok(mel.some(n => n.beat === 0), `第 ${bar + 1} 小节强拍应有旋律重音`);
  }
  assert.equal(M.maidenBeatIndex(2, 1), 7);
}
// 胜负重音：落在下一小节强拍，玩家大调高音 / 剑姬小调低音
{
  const p = M.buildMaidenResolution("player", { cutBeat: 0.5 });
  const l = M.buildMaidenResolution("maiden", { cutBeat: 0.5 });
  assert.equal(p.winner, "player"); assert.equal(p.chordName, "D major"); assert.equal(p.mode, "major"); assert.equal(p.register, "high");
  assert.equal(l.winner, "maiden"); assert.equal(l.chordName, "D minor"); assert.equal(l.mode, "minor"); assert.equal(l.register, "low");
  assert.equal(p.alignedToDownbeat, true); assert.equal(l.alignedToDownbeat, true);
  assert.equal(p.accentBeat % 3, 0); assert.equal(l.accentBeat % 3, 0);
  assert.equal(p.accentBeat, 3); assert.ok(p.delayBeats > 0 && p.delayBeats <= 3);
  assert.ok(p.delayMs > 0); assert.ok(p.strongAccent && l.strongAccent);
  assert.ok(p.notes.every(n => n.midi >= 74 && n.freq > 400), "玩家胜重音应为高音明亮大调");
  assert.ok(l.notes.every(n => n.midi <= 53 && n.freq < 200), "剑姬胜重音应为低音压迫小调");
  assert.ok(p.avgFreq > l.avgFreq * 3, "玩家胜重音平均频率应远高于剑姬胜");
  assert.equal(p.durationBeats, 2); assert.equal(l.durationBeats, 2);
  assert.ok(p.label.includes("玩家胜") && p.label.includes("高音")); assert.ok(l.label.includes("剑姬胜") && l.label.includes("低音"));
  for (const cut of [0, 0.5, 1.99, 2.95, 3.1, 7.5, 23.8]) {
    for (const winner of ["player", "maiden"]) {
      const r = M.buildMaidenResolution(winner, { cutBeat: cut });
      assert.equal(r.accentBeat % 3, 0, `cut ${cut} 重音应落在强拍`);
      assert.ok(r.accentBeat > cut, "重音必须在拼刀之后");
      assert.ok(r.delayBeats > 0 && r.delayBeats <= 3.0001);
    }
  }
  assert.equal(M.nextDownbeat(0), 3); assert.equal(M.nextDownbeat(1.2), 3); assert.equal(M.nextDownbeat(2.9), 3); assert.equal(M.nextDownbeat(3.2), 6);
  assert.equal(M.buildMaidenResolution("unknown").winner, "player");
}
// 决斗状态机：拼刀骤停时三拍子不前进，重音后恢复
{
  const s = M.createMaidenDuelState();
  assert.equal(s.phase, "idle");
  M.tickMaidenDuel(s, 1); assert.equal(s.beat, 0, "未起拍不应走拍");
  M.startMaidenDuel(s);
  assert.equal(s.phase, "playing");
  M.tickMaidenDuel(s, 1.0);
  assert.ok(s.beat > 2 && s.beat < 2.2); assert.equal(s.bar, Math.floor(s.beat / 3)); assert.equal(s.beatInBar, s.beat % 3);
  const cut = M.triggerMaidenClash(s);
  assert.equal(cut.ok, true); assert.equal(s.phase, "clash"); assert.equal(s.clashCount, 1); assert.ok(cut.cutBeat > 2);
  const frozen = s.beat;
  M.tickMaidenDuel(s, 2.5);
  assert.equal(s.beat, frozen, "拼刀乐队骤停期间三拍子拍点必须冻结");
  assert.equal(M.triggerMaidenClash(s).ok, false, "拼刀中不能重复触发骤停");
  const res = M.resolveMaidenClash(s, "player");
  assert.equal(res.ok, true); assert.equal(s.phase, "victory"); assert.equal(s.accentCount, 1);
  assert.equal(res.accent.alignedToDownbeat, true); assert.equal(res.accent.chordName, "D major");
  assert.ok(res.accent.accentBeat > cut.cutBeat);
  M.tickMaidenDuel(s, 1.0); assert.equal(s.beat, frozen, "重音期间不应恢复走拍");
  const fin = M.finishMaidenAccent(s, { continueWaltz: true });
  assert.equal(fin.ok, true); assert.equal(s.phase, "playing"); assert.equal(s.beat, res.accent.accentBeat % 24);
  M.tickMaidenDuel(s, 1.0); assert.ok(s.beat > frozen);
  const cut2 = M.triggerMaidenClash(s); assert.equal(cut2.ok, true);
  const res2 = M.resolveMaidenClash(s, "maiden");
  assert.equal(res2.ok, true); assert.equal(s.phase, "defeat"); assert.equal(res2.accent.mode, "minor"); assert.ok(res2.accent.avgFreq < 200);
  assert.equal(M.finishMaidenAccent(s, { continueWaltz: false }).ok, true); assert.equal(s.phase, "idle");
  assert.equal(M.resolveMaidenClash(s, "player").ok, false);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14531 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_MAIDEN_THEME__ && window.__STARBLADE_JUKEBOX__ && window.__STARBLADE_REVERB__, null, { timeout: 15000 });
  await page.evaluate(async () => {
    window.__STARBLADE__.audio.muted = false;
    for (const k of ["starblade_jukebox_v1", "starblade_reverb_space_v1"]) localStorage.removeItem(k);
    const a = window.__STARBLADE__.audio; a.unlock();
    if (a.ctx && a.ctx.state !== "running") await a.ctx.resume();
  });
  await page.waitForTimeout(300);

  // 1) 电台页剑姬主题面板
  await page.click("#btn-armory");
  await page.waitForTimeout(260);
  await page.click("#btn-open-hub");
  await page.waitForTimeout(300);
  await page.click('[data-tab="jukebox"]');
  await page.click(".sbx-audio-labs > summary"); // 声音试验收在折叠栏里，先展开
  await page.waitForTimeout(200);
  const panel = await page.evaluate(() => {
    const el = document.getElementById("sbx-maiden-panel");
    return {
      exists: !!el,
      title: el?.querySelector(".sbmd-title")?.textContent.replace(/\s+/g, " ").trim(),
      sub: el?.querySelector(".sbmd-sub")?.textContent.replace(/\s+/g, " ").trim(),
      actions: el ? [...el.querySelectorAll("[data-maiden-action]")].map(b => b.dataset.maidenAction) : [],
      dots: el?.querySelectorAll(".sbmd-dot").length,
      phase: el?.dataset.maidenPhase, bpm: el?.dataset.maidenBpm, beats: el?.dataset.maidenBeats,
      status: el?.querySelector("#maiden-status")?.textContent.replace(/\s+/g, " ").trim(),
      meta: el?.querySelector(".sbmd-meta")?.textContent.replace(/\s+/g, " ").trim(),
      overflow: { sw: document.documentElement.scrollWidth, iw: innerWidth },
    };
  });
  assert.equal(panel.exists, true, "电台页缺少剑姬主题面板");
  assert.ok(panel.title.includes("剑姬主题") && panel.title.includes("三拍子弦乐"));
  assert.ok(panel.sub.includes("3/4") && panel.sub.includes("126 拍/分") && panel.sub.includes("骤停") && panel.sub.includes("重音"));
  assert.deepEqual(panel.actions, ["start", "stop", "clash", "win", "lose"]);
  assert.equal(panel.dots, 3); assert.equal(panel.phase, "idle"); assert.equal(panel.bpm, "126"); assert.equal(panel.beats, "3");
  assert.ok(panel.status.includes("待命")); assert.ok(panel.meta.includes("idle") && panel.meta.includes("拼刀 0") && panel.meta.includes("重音 0"));
  assert.ok(panel.overflow.sw <= panel.overflow.iw);

  // 2) 起拍三拍子：真实弦乐节点 + 低音-和弦-和弦拍型
  await page.click('[data-maiden-action="start"]');
  await page.waitForTimeout(950);
  const playing = await page.evaluate(() => {
    const m = window.__STARBLADE_MAIDEN_THEME__, d = m.getDiagnostics();
    const ev = m.engine.eventLog;
    const waltz = ev.filter(e => e.kind === "waltz");
    return {
      diag: d, waltz: waltz.map(w => ({ bar: w.bar, beatInBar: w.beatInBar, strong: w.strong, chord: w.chord, notes: w.notes })),
      panel: { phase: document.getElementById("sbx-maiden-panel")?.dataset.maidenPhase, dotsOn: document.querySelectorAll(".sbmd-dot.on").length, status: document.getElementById("maiden-status")?.textContent.replace(/\s+/g, " ").trim(), meta: document.querySelector(".sbmd-meta")?.textContent.replace(/\s+/g, " ").trim() },
    };
  });
  assert.equal(playing.diag.phase, "playing"); assert.equal(playing.diag.running, true);
  assert.equal(playing.diag.bandScheduled, true); assert.ok(playing.diag.activeNodes > 0, "应实际创建弦乐振荡器节点");
  assert.ok(playing.waltz.length >= 2, `三拍子应已演出至少 2 拍：${playing.waltz.length}`);
  assert.equal(playing.waltz[0].beatInBar, 0); assert.equal(playing.waltz[0].strong, true);
  assert.ok(playing.waltz[0].notes.some(n => n.voice === "cello" && n.role === "bass"), "强拍应有大提琴低音");
  assert.ok(playing.waltz[0].notes.some(n => n.voice === "violin" && n.role === "melody"), "强拍应有小提琴旋律");
  const secondBeat = playing.waltz.find(w => w.beatInBar === 1 || w.beatInBar === 2);
  assert.ok(secondBeat, "应进入第 2/3 拍"); assert.equal(secondBeat.strong, false);
  assert.ok(secondBeat.notes.some(n => n.voice === "viola" && n.role === "chord"), "弱拍应由中提琴奏和弦");
  assert.equal(playing.panel.phase, "playing"); assert.equal(playing.panel.dotsOn, 1);
  assert.ok(playing.panel.status.includes("三拍子进行中"));

  // 3) 拼刀 → 乐队骤停（无新拍点、节点停掉），玩家胜强拍大调重音
  const beforeClash = await page.evaluate(() => {
    const m = window.__STARBLADE_MAIDEN_THEME__;
    const waltzBefore = m.engine.eventLog.filter(e => e.kind === "waltz").length;
    document.querySelector('[data-maiden-action="clash"]').click();
    const d = m.getDiagnostics();
    return { waltzBefore, diag: d, status: document.getElementById("maiden-status")?.textContent.replace(/\s+/g, " ").trim(), statusCut: document.getElementById("maiden-status")?.classList.contains("cut"), panelPhase: document.getElementById("sbx-maiden-panel")?.dataset.maidenPhase };
  });
  assert.equal(beforeClash.diag.phase, "clash"); assert.equal(beforeClash.diag.bandScheduled, false, "拼刀时乐队调度应骤停");
  assert.equal(beforeClash.diag.activeNodes, 0, "拼刀时已发声弦乐节点应立即停止");
  assert.equal(beforeClash.diag.clashCount, 1); assert.equal(beforeClash.diag.lastClash.bandStopped, true);
  assert.equal(beforeClash.statusCut, true); assert.ok(beforeClash.status.includes("拼刀！乐队骤停")); assert.equal(beforeClash.panelPhase, "clash");
  await page.waitForTimeout(360);
  const silence = await page.evaluate(() => {
    const m = window.__STARBLADE_MAIDEN_THEME__, d = m.getDiagnostics();
    return { waltz: m.engine.eventLog.filter(e => e.kind === "waltz").length, diag: d };
  });
  assert.equal(silence.waltz, beforeClash.waltzBefore, "拼刀静默期不应继续排入三拍子拍点");
  assert.equal(silence.diag.phase, "clash"); assert.equal(silence.diag.activeNodes, 0);
  await page.click('[data-maiden-action="win"]');
  await page.waitForTimeout(120);
  const win = await page.evaluate(() => {
    const m = window.__STARBLADE_MAIDEN_THEME__, d = m.getDiagnostics();
    return { diag: d, accent: d.lastAccent, status: document.getElementById("maiden-status")?.textContent.replace(/\s+/g, " ").trim(), panelPhase: document.getElementById("sbx-maiden-panel")?.dataset.maidenPhase, meta: document.querySelector(".sbmd-meta")?.textContent.replace(/\s+/g, " ").trim() };
  });
  assert.equal(win.diag.phase, "victory"); assert.equal(win.diag.accentCount, 1);
  assert.equal(win.accent.winner, "player"); assert.equal(win.accent.chordName, "D major"); assert.equal(win.accent.mode, "major"); assert.equal(win.accent.register, "high");
  assert.equal(win.accent.alignedToDownbeat, true); assert.equal(win.accent.accentBeat % 3, 0); assert.ok(win.accent.notes.every(n => n >= 74));
  assert.ok(win.accent.delayMs > 0 && win.accent.delayMs <= Math.round(M.MAIDEN_BAR_SECONDS * 1000) + 5);
  assert.ok(win.status.includes("玩家胜") && win.status.includes("D major") && win.status.includes("强拍") && win.status.includes("高音"));
  assert.equal(win.panelPhase, "victory"); assert.ok(win.meta.includes("重音 1"));
  assert.ok(win.diag.activeNodes > 0, "重音应实际调度弦乐节点");
  // 等待重音演奏完并恢复三拍子
  await page.waitForFunction(() => window.__STARBLADE_MAIDEN_THEME__.getDiagnostics().phase === "playing", null, { timeout: 4500 });
  const resumed = await page.evaluate(() => {
    const m = window.__STARBLADE_MAIDEN_THEME__, d = m.getDiagnostics();
    return { diag: d, waltzCount: m.engine.eventLog.filter(e => e.kind === "waltz").length, resumeLogged: m.engine.eventLog.some(e => e.kind === "resumeWaltz"), panelPhase: document.getElementById("sbx-maiden-panel")?.dataset.maidenPhase };
  });
  assert.equal(resumed.diag.phase, "playing"); assert.equal(resumed.diag.bandScheduled, true); assert.equal(resumed.resumeLogged, true);
  assert.equal(resumed.panelPhase, "playing");
  await page.waitForTimeout(520);
  assert.ok(await page.evaluate(() => window.__STARBLADE_MAIDEN_THEME__.engine.eventLog.filter(e => e.kind === "waltz").length) > resumed.waltzCount, "重音后应恢复三拍子弦乐");

  // 4) 第二次拼刀 → 剑姬胜：小调低音重音
  await page.click('[data-maiden-action="clash"]');
  await page.waitForTimeout(120);
  await page.click('[data-maiden-action="lose"]');
  await page.waitForTimeout(120);
  const lose = await page.evaluate(() => {
    const m = window.__STARBLADE_MAIDEN_THEME__, d = m.getDiagnostics();
    return { diag: d, accent: d.lastAccent, status: document.getElementById("maiden-status")?.textContent.replace(/\s+/g, " ").trim(), panelPhase: document.getElementById("sbx-maiden-panel")?.dataset.maidenPhase };
  });
  assert.equal(lose.diag.phase, "defeat"); assert.equal(lose.diag.clashCount, 2); assert.equal(lose.diag.accentCount, 2);
  assert.equal(lose.accent.winner, "maiden"); assert.equal(lose.accent.chordName, "D minor"); assert.equal(lose.accent.mode, "minor"); assert.equal(lose.accent.register, "low");
  assert.equal(lose.accent.accentBeat % 3, 0); assert.ok(lose.accent.notes.every(n => n <= 53));
  assert.ok(lose.status.includes("剑姬胜") && lose.status.includes("D minor") && lose.status.includes("低音") && lose.status.includes("强拍"));
  assert.equal(lose.panelPhase, "defeat");
  await page.click('[data-maiden-action="stop"]');
  await page.waitForTimeout(100);
  const stopped = await page.evaluate(() => { const m = window.__STARBLADE_MAIDEN_THEME__; return { diag: m.getDiagnostics(), panelPhase: document.getElementById("sbx-maiden-panel")?.dataset.maidenPhase, status: document.getElementById("maiden-status")?.textContent.replace(/\s+/g, " ").trim() }; });
  assert.equal(stopped.diag.running, false); assert.equal(stopped.diag.phase, "idle"); assert.equal(stopped.diag.activeNodes, 0); assert.equal(stopped.panelPhase, "idle"); assert.ok(stopped.status.includes("已停止"));

  // 5) 游戏事件接入：parry 拼刀自动骤停→玩家胜自动重音；hurt 在拼刀静默期判剑姬胜
  const parry = await page.evaluate(async () => {
    const g = window.__STARBLADE__, m = window.__STARBLADE_MAIDEN_THEME__;
    m.engine.stop(); m.startTheme();
    await new Promise(r => setTimeout(r, 620));
    const waltzBefore = m.engine.eventLog.filter(e => e.kind === "waltz").length;
    g.events.emit("parry", { player: g.player || {} });
    const cut = m.getDiagnostics();
    const waltzAtCut = m.engine.eventLog.filter(e => e.kind === "waltz").length;
    await new Promise(r => setTimeout(r, 720));
    const afterAuto = m.getDiagnostics();
    return { waltzBefore, cut, waltzAtCut, afterAuto };
  });
  assert.equal(parry.cut.phase, "clash"); assert.equal(parry.cut.lastClash.source, "game_parry"); assert.equal(parry.cut.bandScheduled, false);
  assert.equal(parry.waltzAtCut, parry.waltzBefore, "parry 拼刀瞬间三拍子立即停拍");
  assert.ok(parry.afterAuto.accentCount >= 1, "自动结算后应落在玩家胜重音");
  assert.equal(parry.afterAuto.lastAccent.winner, "player"); assert.equal(parry.afterAuto.lastAccent.source, "auto_game_parry");
  assert.equal(parry.afterAuto.lastAccent.accentBeat % 3, 0);
  const hurt = await page.evaluate(async () => {
    const g = window.__STARBLADE__, m = window.__STARBLADE_MAIDEN_THEME__;
    m.engine.stop(); m.startTheme();
    await new Promise(r => setTimeout(r, 520));
    const beforeAccents = m.getDiagnostics().accentCount;
    g.events.emit("parry", { player: g.player || {} });
    const cut = m.getDiagnostics();
    await new Promise(r => setTimeout(r, 80));
    g.events.emit("hurt", { damage: 10 });
    const afterHurt = m.getDiagnostics();
    return { beforeAccents, cutPhase: cut.phase, afterHurt };
  });
  assert.equal(hurt.cutPhase, "clash");
  assert.equal(hurt.afterHurt.lastAccent.winner, "maiden", "拼刀静默期受伤应由剑姬胜出");
  assert.equal(hurt.afterHurt.lastAccent.source, "game_hurt");
  assert.ok(hurt.afterHurt.accentCount >= hurt.beforeAccents + 1);
  assert.equal(hurt.afterHurt.lastAccent.accentBeat % 3, 0);
  await page.evaluate(() => window.__STARBLADE_MAIDEN_THEME__.stopTheme());
  await page.waitForTimeout(100);

  // 6) 布局与错误
  const layout = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout.sw <= layout.iw && layout.sh <= layout.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(120);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    score: { name: M.MAIDEN_SCORE.name, time: M.MAIDEN_SCORE.timeSignature, bpm: M.MAIDEN_SCORE.bpm, bars: M.MAIDEN_SCORE.bars, loopSeconds: +M.MAIDEN_SCORE.loopSeconds.toFixed(3) },
    resolutions: { player: M.buildMaidenResolution("player", { cutBeat: 1.2 }), maiden: M.buildMaidenResolution("maiden", { cutBeat: 1.2 }) },
    panel, playing: { diag: playing.diag, waltz: playing.waltz, panel: playing.panel },
    beforeClash, silence, win, resumed, lose, stopped,
    parry: { waltzBefore: parry.waltzBefore, cut: { phase: parry.cut.phase, bandScheduled: parry.cut.bandScheduled, lastClash: parry.cut.lastClash }, afterAuto: parry.afterAuto.lastAccent },
    hurt: { cutPhase: hurt.cutPhase, lastAccent: hurt.afterHurt.lastAccent },
    layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0175 剑姬主题检查通过");
} finally {
  await browser?.close();
  server.kill();
}
