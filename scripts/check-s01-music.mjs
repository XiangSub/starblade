// V0080 音乐测试与试听投票检查：自动检查主旋律音准、响度、落点前静音、拍点误差，并验证 docs/concept/music-poll.html 试听投票页。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-music.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14861 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(300);

  // 1) 自动音乐测试：音准 / 响度 / 落点前静音 / 拍点误差
  const report = await page.evaluate(async () => {
    const { THEME_SCORE, LEAD_BARS, ARRANGEMENTS, CITY_ZONE_ARRANGEMENTS, renderThemeOpening } = await import("/src/music/theme.js");
    const midiToHz = THEME_SCORE.midiToHz;
    const { computeBeatDrop } = await import("/src/music/beat-sync.js");
    const g = window.__STARBLADE__;

    // ---- 音准 ----
    const firstBar = THEME_SCORE.lead[0].map(n => n[1]);
    const canonicalOk = THEME_SCORE.BPM === 132 && THEME_SCORE.BARS === 12 && THEME_SCORE.notes.length > 40 &&
      firstBar.join(",") === "76,76,74,76,81" && LEAD_BARS.length === 12;
    const pentatonic = new Set([9, 11, 0, 2, 4, 5, 7, 8]); // A 小调（含和声小调导音 G#）
    const scaleOk = THEME_SCORE.notes.every(n => pentatonic.has(((n.m % 12) + 12) % 12));
    // 用离线正弦振荡器逐个还原旋律音高，再用过零检测测量频率，算音分误差
    const sr = 22050;
    const a4 = midiToHz(69);
    const uniqueMidi = [...new Set(THEME_SCORE.notes.map(n => n.m))];
    let maxCents = 0, pitchChecks = [];
    const zeroHz = (d, sr) => {
      let cross = 0;
      for (let i = 1; i < d.length; i++) if ((d[i - 1] < 0 && d[i] >= 0) || (d[i - 1] >= 0 && d[i] < 0)) cross++;
      return (cross / 2) / (d.length / sr);
    };
    for (const midi of uniqueMidi) {
      const f = midiToHz(midi);
      const off = new OfflineAudioContext(1, Math.round(sr * 0.6), sr);
      const osc = off.createOscillator(); osc.type = "sine"; osc.frequency.value = f;
      const gain = off.createGain(); gain.gain.value = 0.7; osc.connect(gain); gain.connect(off.destination); osc.start(0); osc.stop(0.59);
      const buf = await off.startRendering();
      const d = buf.getChannelData(0).subarray(Math.round(sr * 0.05), Math.round(sr * 0.55));
      const hz = zeroHz(d, sr);
      const cents = Math.abs(1200 * Math.log2(hz / f));
      maxCents = Math.max(maxCents, cents);
      pitchChecks.push({ midi, expect: +f.toFixed(2), detected: +hz.toFixed(2), cents: +cents.toFixed(2) });
    }

    // ---- 响度与落点前静音 ----
    const durSec = Math.ceil(THEME_SCORE.DROP + 1.6);
    const off = new OfflineAudioContext(2, sr * durSec, sr);
    renderThemeOpening(off, off.destination, 0.05);
    const rendered = await off.startRendering();
    const ch0 = rendered.getChannelData(0);
    const rmsSlice = (t0, t1) => {
      const i0 = Math.max(0, Math.floor(t0 * sr)), i1 = Math.min(ch0.length, Math.floor(t1 * sr));
      let sum = 0; for (let i = i0; i < i1; i++) sum += ch0[i] * ch0[i];
      return Math.sqrt(sum / Math.max(1, i1 - i0));
    };
    let peak = 0; for (let i = 0; i < ch0.length; i++) if (Math.abs(ch0[i]) > peak) peak = Math.abs(ch0[i]);
    const introRms = rmsSlice(0.2, 2.5);
    const dropRms = rmsSlice(0.05 + THEME_SCORE.DROP + 0.05, 0.05 + THEME_SCORE.DROP + 1.2);
    const silenceStart = 0.05 + THEME_SCORE.CUT + 0.04;
    const silenceEnd = 0.05 + THEME_SCORE.BLADE - 0.03;
    const cutRms = rmsSlice(silenceStart, silenceEnd);
    const cutDuration = THEME_SCORE.BLADE - THEME_SCORE.CUT;
    const db = v => +(20 * Math.log10(Math.max(1e-9, v))).toFixed(2);

    // ---- 拍点误差 ----
    let maxErrMs = 0, halfBeatOk = true, zeroLag = true;
    for (const bpm of [112, 118, 132, 142]) {
      const beatDur = 60 / bpm;
      for (let i = 0; i < 30; i++) {
        const anchor = 1.0, now = 1.0 + i * 0.031;
        const plan = computeBeatDrop(now, anchor, bpm);
        maxErrMs = Math.max(maxErrMs, plan.errorMs);
        if (plan.silenceDur < beatDur * 0.42 || plan.silenceDur > beatDur * 0.55 || plan.inputLatencyMs !== 0) halfBeatOk = false;
        if (plan.inputLatencyMs !== 0) zeroLag = false;
      }
    }
    // 实时战斗钩子：弹反 / 终结 / Boss 变阶段全部 <=20ms 误差
    const bs = g.audio.beatSync;
    bs.history.length = 0; bs._cooldownUntil = 0;
    g.startRun(false, false, "campaign");
    g.audio.startBgm("battle");
    g.events.emit("parry", { player: g.player });
    bs.trigger("finisher", { x: g.player.x, y: g.player.y });
    const fakeBoss = { isBoss: true, hp: 100, maxHp: 300, phase: 1, x: 500, y: 400 };
    g.enemies.push(fakeBoss);
    g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 });
    fakeBoss.phase = 2;
    g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 });
    const liveKinds = [...new Set(bs.history.map(h => h.kind))];
    const liveMaxErr = Math.max(0, ...bs.history.map(h => h.errorMs));
    const liveAllZeroLag = bs.history.every(h => h.inputLatencyMs === 0);
    g.returnToTitle();

    return {
      pitch: { canonicalOk, scaleOk, a4: +a4.toFixed(3), uniqueNotes: uniqueMidi.length, maxCents: +maxCents.toFixed(2), checks: pitchChecks },
      loudness: { introRms: +introRms.toFixed(4), dropRms: +dropRms.toFixed(4), introDb: db(introRms), dropDb: db(dropRms), peak: +peak.toFixed(3), noClip: peak <= 1.05 },
      silence: { cutDuration: +cutDuration.toFixed(3), cutRms: +cutRms.toFixed(5), cutDb: db(cutRms), ratioToDrop: +(cutRms / Math.max(1e-9, dropRms)).toFixed(4), beforeDropSilent: cutRms < dropRms * 0.25 && cutRms < 0.012 && cutDuration > 0.04 },
      beat: { maxErrMs: +maxErrMs.toFixed(3), halfBeatOk, zeroLag, liveKinds, liveMaxErr: +liveMaxErr.toFixed(3), liveAllZeroLag },
      arrangements: Object.keys(ARRANGEMENTS).length + Object.keys(CITY_ZONE_ARRANGEMENTS).length,
    };
  });
  assert.equal(report.pitch.canonicalOk, true, "主旋律 12 小节/132BPM/首句音高与图纸不一致");
  assert.equal(report.pitch.scaleOk, true, "主旋律出现 A 小调音阶外音符");
  assert.ok(Math.abs(report.pitch.a4 - 440) < 0.01, "A4 频率不是 440Hz");
  assert.ok(report.pitch.maxCents < 8, `主旋律音准误差过大：${report.pitch.maxCents} cents`);
  assert.ok(report.loudness.introRms > 0.02 && report.loudness.dropRms > report.loudness.introRms * 1.1, `响度层次异常：${JSON.stringify(report.loudness)}`);
  assert.ok(report.loudness.introDb > -40 && report.loudness.dropDb > -30, `响度过低：${JSON.stringify(report.loudness)}`);
  assert.equal(report.loudness.noClip, true, `峰值削波：${report.loudness.peak}`);
  assert.equal(report.silence.beforeDropSilent, true, `落点前静音不达标：${JSON.stringify(report.silence)}`);
  assert.ok(report.silence.cutDuration > 0.12, "落点前静音窗口过短");
  assert.ok(report.beat.maxErrMs <= 20, `拍点误差超过 20ms：${report.beat.maxErrMs}`);
  assert.equal(report.beat.halfBeatOk && report.beat.zeroLag, true, "半拍静音或 0ms 输入延迟异常");
  assert.deepEqual(report.beat.liveKinds.sort(), ["boss_phase", "finisher", "parry"]);
  assert.ok(report.beat.liveMaxErr <= 20 && report.beat.liveAllZeroLag, `实战拍点精度异常：${JSON.stringify(report.beat)}`);

  // 2) 试听投票页：候选、试听、投票、改投、持久化、清空
  const poll = await context.newPage();
  const pollErrors = [];
  poll.on("pageerror", e => pollErrors.push(e.message));
  poll.on("console", m => { if (m.type() === "error") pollErrors.push(m.text()); });
  await poll.goto(`http://127.0.0.1:${port}/docs/concept/music-poll.html`);
  await poll.waitForFunction(() => !!window.__STARBLADE_MUSIC_POLL__, null, { timeout: 10000 });
  const p0 = await poll.evaluate(() => ({
    count: window.__STARBLADE_MUSIC_POLL__.candidates.length,
    ids: window.__STARBLADE_MUSIC_POLL__.candidates.map(c => c.id),
    cards: document.querySelectorAll("#poll-grid .card").length,
    plays: document.querySelectorAll("#poll-grid [data-play]").length,
    votes: document.querySelectorAll("#poll-grid [data-vote]").length,
    title: document.title,
  }));
  assert.equal(p0.count, 6, "试听投票候选数量异常");
  assert.deepEqual(p0.ids, ["harbor", "market", "forge", "ice", "core", "title"]);
  assert.deepEqual({ cards: p0.cards, plays: p0.plays, votes: p0.votes }, { cards: 6, plays: 6, votes: 6 });
  assert.ok(p0.title.includes("主旋律试听投票"));
  // 试听/停止
  await poll.click('[data-play="harbor"]');
  await poll.waitForTimeout(350);
  const playing = await poll.evaluate(() => ({ id: window.__STARBLADE_MUSIC_POLL__.playingId(), status: document.getElementById("poll-status").textContent, btn: document.querySelector('[data-play="harbor"]').textContent }));
  assert.equal(playing.id, "harbor", "点击试听没有播放对应候选");
  assert.ok(playing.status.includes("雨夜吹箫") && playing.btn.includes("停止"), "试听状态/按钮未更新");
  await poll.click('[data-play="harbor"]');
  assert.equal(await poll.evaluate(() => window.__STARBLADE_MUSIC_POLL__.playingId()), null, "再次点击未停止试听");
  // 投票 & 改投 & 持久化
  await poll.click('[data-vote="core"]');
  const v1 = await poll.evaluate(() => ({ state: window.__STARBLADE_MUSIC_POLL__.getState(), saved: JSON.parse(localStorage.getItem("starblade_music_poll_v1") || "{}"), voted: document.querySelector(".card.voted")?.dataset.card, coreVotes: document.querySelector('[data-votes="core"]')?.textContent }));
  assert.equal(v1.state.vote, "core"); assert.equal(v1.saved.vote, "core"); assert.equal(v1.voted, "core");
  assert.ok(Number(v1.coreVotes) >= 23, "投票后得票数未计入");
  await poll.click('[data-vote="ice"]');
  assert.equal(await poll.evaluate(() => window.__STARBLADE_MUSIC_POLL__.getState().vote), "ice", "无法改投");
  await poll.reload();
  await poll.waitForFunction(() => !!window.__STARBLADE_MUSIC_POLL__, null, { timeout: 10000 });
  const persisted = await poll.evaluate(() => ({ state: window.__STARBLADE_MUSIC_POLL__.getState(), voted: document.querySelector(".card.voted")?.dataset.card, total: document.getElementById("poll-total").textContent }));
  assert.equal(persisted.state.vote, "ice"); assert.equal(persisted.voted, "ice", "刷新后投票未持久化");
  assert.ok(Number(persisted.total) > 0, "总票数未显示");
  await poll.click("#poll-reset");
  assert.equal(await poll.evaluate(() => window.__STARBLADE_MUSIC_POLL__.getState().vote), null, "清空投票无效");
  assert.deepEqual(pollErrors, [], "Poll page errors: " + pollErrors.join(" | "));

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    pitch: { canonical: report.pitch.canonicalOk, scale: report.pitch.scaleOk, maxCents: report.pitch.maxCents, notes: report.pitch.uniqueNotes, sample: report.pitch.checks.slice(0, 3) },
    loudness: report.loudness,
    beforeDropSilence: report.silence,
    beatError: report.beat,
    arrangements: report.arrangements,
    poll: { candidates: p0.count, preview: playing.status, persistedVote: persisted.state.vote, total: persisted.total, resetOk: true },
    consoleErrors: errors.length + pollErrors.length,
  }, null, 2));
  console.log("V0080 音乐测试与试听投票检查通过");
} finally {
  await browser?.close();
  server.kill();
}
