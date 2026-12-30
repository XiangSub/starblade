// V0173 鲸歌检查：霜鲸靠近时低频吟唱、左右声像可辨方向、距离衰减与三连音出招预告、游戏事件接入。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-whale-song.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const W = await import("../src/whale-song.js");
assert.equal(W.WHALE_SONG_MAX_RANGE, 760);
assert.ok(Math.abs(W.WHALE_TELEGRAPH_LEAD - 1.35) < 1e-9);
assert.ok(W.WHALE_SONG.name.includes("霜鲸"));
assert.equal(W.WHALE_SONG.approachNotes.length, 3);
assert.equal(W.WHALE_SONG.telegraphNotes.length, 3);
for (const n of W.WHALE_SONG.approachNotes) {
  assert.ok(n.freq <= 170 && n.to <= 170 && n.freq >= 30 && n.to >= 30, `靠近吟唱应为低频：${n.freq}→${n.to}`);
  assert.ok(n.dur >= 0.9, "靠近吟唱歌声应悠长");
}
for (let i = 0; i < W.WHALE_SONG.telegraphNotes.length; i++) {
  const n = W.WHALE_SONG.telegraphNotes[i];
  assert.ok(n.freq <= 170 && n.to <= 170 && n.dur <= 0.4, "出招预告应为短促低频三连音");
  if (i > 0) assert.ok(n.freq > W.WHALE_SONG.telegraphNotes[i - 1].freq && n.to > W.WHALE_SONG.telegraphNotes[i - 1].to, "出招预告音高应逐步上扬");
}
// 方向/距离计算
{
  const left = W.computeWhaleAudioSpace({ whaleX: -260, whaleY: 0, listenerX: 0, listenerY: 0 });
  assert.ok(left.pan < -0.18 && left.direction === "左" && left.side === "left");
  const right = W.computeWhaleAudioSpace({ whaleX: 260, whaleY: 0, listenerX: 0, listenerY: 0 });
  assert.ok(right.pan > 0.18 && right.direction === "右" && right.side === "right");
  const center = W.computeWhaleAudioSpace({ whaleX: 0, whaleY: 260, listenerX: 0, listenerY: 0 });
  assert.equal(center.pan, 0); assert.equal(center.direction, "正前方"); assert.equal(center.side, "center");
  assert.equal(W.whaleDirectionOf(-0.1), "正前方"); assert.equal(W.whaleDirectionOf(-0.5), "左"); assert.equal(W.whaleDirectionOf(0.5), "右");
  const near = W.computeWhaleAudioSpace({ whaleX: 80, whaleY: 40, listenerX: 0, listenerY: 0 });
  const far = W.computeWhaleAudioSpace({ whaleX: 560, whaleY: 280, listenerX: 0, listenerY: 0 });
  assert.ok(near.gain > far.gain, "越近应越响"); assert.ok(near.cutoff > far.cutoff, "越近低通越通透");
  assert.ok(far.distanceNorm > near.distanceNorm);
  const extreme = W.computeWhaleAudioSpace({ whaleX: 99999, whaleY: 0, listenerX: 0, listenerY: 0 });
  assert.equal(extreme.pan, 1); assert.equal(extreme.direction, "右");
  assert.ok(extreme.distanceNorm === 1 && extreme.audible === false, "超出最大范围应不可闻");
  // 方向相同但更远：pan相同、gain更低、cutoff更低
  const mid = W.computeWhaleAudioSpace({ whaleX: -380, whaleY: 0, listenerX: 0, listenerY: 0 });
  assert.ok(mid.gain < left.gain && mid.cutoff < left.cutoff);
}
// 靠近吟唱 / 出招预告构造
{
  const spL = W.computeWhaleAudioSpace({ whaleX: -260, whaleY: 120, listenerX: 0, listenerY: 0 });
  const approach = W.buildWhaleCall("approach", spL);
  assert.equal(approach.kind, "approach"); assert.equal(approach.warning, false); assert.equal(approach.leadTime, 0);
  assert.equal(approach.pan, spL.pan); assert.equal(approach.direction, "左"); assert.equal(approach.noteCount, 3);
  assert.ok(approach.totalDur > 3.5, "靠近吟唱应悠长");
  assert.ok(approach.text.includes("靠近") && approach.text.includes("左") && approach.text.includes("低频吟唱"));
  const range = W.whaleCallFreqRange(approach);
  assert.ok(range.min >= 30 && range.max <= 170, `靠近吟唱频率范围异常：${JSON.stringify(range)}`);
  const teleg = W.buildWhaleCall("telegraph", spL, { urgency: 0.9 });
  assert.equal(teleg.kind, "telegraph"); assert.equal(teleg.warning, true); assert.equal(teleg.leadTime, W.WHALE_TELEGRAPH_LEAD);
  assert.equal(teleg.attackAt, W.WHALE_TELEGRAPH_LEAD); assert.equal(teleg.noteCount, 3); assert.equal(teleg.pan, spL.pan);
  assert.ok(teleg.totalDur <= 1.4, "出招预告应短促并留出闪避窗口"); assert.ok(teleg.urgency >= 0.65);
  assert.ok(teleg.text.includes("出招预告") && teleg.text.includes("左") && teleg.text.includes("蓄力"));
  assert.ok(teleg.notes[2].freq > teleg.notes[0].freq && teleg.notes[2].to > teleg.notes[0].to, "预告音高应递进");
  assert.ok(teleg.notes.every(n => n.dur <= 0.4), "预告音应短促");
  for (const n of teleg.notes) assert.ok(n.freq <= 180 && n.to <= 180, "冰裂预告仍应保持低频");
  const spR = W.computeWhaleAudioSpace({ whaleX: 260, whaleY: 120, listenerX: 0, listenerY: 0 });
  assert.ok(W.buildWhaleCall("telegraph", spR).pan > 0.4 && W.buildWhaleCall("telegraph", spR).text.includes("右"));
  const spC = W.computeWhaleAudioSpace({ whaleX: 0, whaleY: 100, listenerX: 0, listenerY: 0 });
  assert.equal(W.buildWhaleCall("telegraph", spC).direction, "正前方");
  // 距离衰减传入构造
  const nearSp = W.computeWhaleAudioSpace({ whaleX: -260, whaleY: 0, listenerX: 0, listenerY: 0 });
  const farSp = W.computeWhaleAudioSpace({ whaleX: -520, whaleY: 0, listenerX: 0, listenerY: 0 });
  assert.ok(W.buildWhaleCall("approach", nearSp).gain > W.buildWhaleCall("approach", farSp).gain);
  assert.ok(W.buildWhaleCall("approach", nearSp).cutoff > W.buildWhaleCall("approach", farSp).cutoff);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14551 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_WHALE_SONG__ && window.__STARBLADE_REVERB__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  await page.evaluate(async () => {
    window.__STARBLADE__.audio.muted = false;
    for (const k of ["starblade_jukebox_v1", "starblade_reverb_space_v1"]) localStorage.removeItem(k);
    const a = window.__STARBLADE__.audio; a.unlock();
    if (a.ctx && a.ctx.state !== "running") await a.ctx.resume();
  });
  await page.waitForTimeout(300);

  // 1) 电台页鲸歌面板
  await page.click("#btn-armory");
  await page.waitForTimeout(260);
  await page.click("#btn-open-hub");
  await page.waitForTimeout(300);
  await page.click('[data-tab="jukebox"]');
  await page.click(".sbx-audio-labs > summary"); // 声音试验收在折叠栏里，先展开
  await page.waitForTimeout(200);
  const panel = await page.evaluate(() => {
    const el = document.getElementById("sbx-whale-panel");
    return {
      exists: !!el,
      title: el?.querySelector(".sbwh-title")?.textContent.replace(/\s+/g, " ").trim(),
      dirs: el ? [...el.querySelectorAll("[data-whale-dir]")].map(b => b.dataset.whaleDir) : [],
      calls: el ? [...el.querySelectorAll("[data-whale-call]")].map(b => b.dataset.whaleCall) : [],
      hasSim: !!el?.querySelector("[data-whale-simulate]"),
      status: el?.querySelector("#whale-song-status")?.textContent.replace(/\s+/g, " ").trim(),
      bannerHidden: !document.getElementById("whale-telegraph-banner")?.classList.contains("show"),
      overflow: { sw: document.documentElement.scrollWidth, iw: innerWidth },
    };
  });
  assert.equal(panel.exists, true, "电台页缺少霜鲸鲸歌面板");
  assert.ok(panel.title.includes("霜鲸鲸歌") && panel.title.includes("出招预告"));
  assert.deepEqual(panel.dirs, ["-1", "0", "1"]);
  assert.deepEqual(panel.calls.sort(), ["approach", "telegraph"]);
  assert.equal(panel.hasSim, true);
  assert.ok(panel.status.includes("霜鲸尚未靠近"));
  assert.equal(panel.bannerHidden, true);
  assert.ok(panel.overflow.sw <= panel.overflow.iw);

  // 2) 方向可听：右 → 靠近吟唱；左 → 出招预告；正前方 → 中央声像
  await page.click('[data-whale-dir="1"]');
  await page.waitForTimeout(60);
  const selectedRight = await page.evaluate(() => ({
    dir: window.__STARBLADE_WHALE_SONG__.activeDir,
    panText: document.querySelector("[data-whale-pan]")?.textContent,
    rightOn: document.querySelector('[data-whale-dir="1"]')?.classList.contains("on"),
  }));
  assert.equal(selectedRight.dir, 1); assert.equal(selectedRight.rightOn, true); assert.ok(Number(selectedRight.panText) > 0.4, `右侧预览声像应偏右：${selectedRight.panText}`);
  const rightCall = await page.evaluate(async () => {
    document.querySelector('[data-whale-call="approach"]').click();
    await new Promise(r => setTimeout(r, 120));
    const ws = window.__STARBLADE_WHALE_SONG__, d = ws.getDiagnostics();
    return { diag: d, lastCall: d.lastCall, status: document.getElementById("whale-song-status").textContent.replace(/\s+/g, " ").trim(), panText: document.querySelector("[data-whale-pan]")?.textContent, dotLeft: document.querySelector(".sbwh-dot")?.style.left };
  });
  assert.equal(rightCall.lastCall.kind, "approach"); assert.equal(rightCall.lastCall.direction, "右"); assert.ok(rightCall.lastCall.pan > 0.5);
  assert.equal(rightCall.lastCall.warning, false); assert.equal(rightCall.lastCall.noteCount, 3);
  assert.ok(rightCall.diag.oscCount >= 6, "应实际创建低频振荡器"); assert.ok(rightCall.diag.pannerCount >= 1, "应创建声像节点"); assert.ok(rightCall.diag.synthEvents >= 3);
  assert.ok(rightCall.diag.lastSynth.every(e => e.freq <= 200 && e.pan > 0.5), "合成事件应保持低频并带右声像");
  assert.ok(rightCall.status.includes("右侧") && rightCall.status.includes("靠近吟唱"));
  await page.click('[data-whale-dir="-1"]');
  await page.waitForTimeout(50);
  const leftTelegraph = await page.evaluate(async () => {
    document.querySelector('[data-whale-call="telegraph"]').click();
    await new Promise(r => setTimeout(r, 160));
    const ws = window.__STARBLADE_WHALE_SONG__, d = ws.getDiagnostics();
    const banner = document.getElementById("whale-telegraph-banner");
    const st = document.getElementById("whale-song-status");
    return {
      diag: d, lastCall: d.lastCall,
      banner: { shown: banner.classList.contains("show"), arrow: document.getElementById("whale-banner-arrow").textContent, title: document.getElementById("whale-banner-title").textContent, sub: document.getElementById("whale-banner-sub").textContent },
      status: st.textContent.replace(/\s+/g, " ").trim(), statusWarn: st.classList.contains("warn"),
      indicatorWarn: document.querySelector(".sbwh-indicator")?.classList.contains("warn"),
      dotLeft: document.querySelector(".sbwh-dot")?.style.left,
    };
  });
  assert.equal(leftTelegraph.lastCall.kind, "telegraph"); assert.equal(leftTelegraph.lastCall.warning, true);
  assert.equal(leftTelegraph.lastCall.direction, "左"); assert.ok(leftTelegraph.lastCall.pan < -0.5);
  assert.ok(Math.abs(leftTelegraph.lastCall.leadTime - 1.35) < 1e-9);
  assert.equal(leftTelegraph.lastCall.noteCount, 3);
  assert.ok(leftTelegraph.diag.calls.approach >= 1 && leftTelegraph.diag.calls.telegraph >= 1);
  assert.ok(leftTelegraph.diag.lastSynth.some(e => e.warning && e.freq <= 180), "出招预告应调度短促低频音");
  assert.equal(leftTelegraph.banner.shown, true, "出招预告未显示方向横幅");
  assert.equal(leftTelegraph.banner.arrow, "←"); assert.ok(leftTelegraph.banner.title.includes("左侧蓄力")); assert.ok(leftTelegraph.banner.sub.includes("1.4"));
  assert.ok(leftTelegraph.status.includes("出招预告") && leftTelegraph.status.includes("左侧") && leftTelegraph.status.includes("蓄力"));
  assert.equal(leftTelegraph.statusWarn, true); assert.equal(leftTelegraph.indicatorWarn, true);
  await page.waitForTimeout(1700);
  assert.equal(await page.evaluate(() => document.getElementById("whale-telegraph-banner").classList.contains("show")), false, "出招预告横幅应在预警窗口后消失");
  await page.click('[data-whale-dir="0"]');
  await page.waitForTimeout(50);
  const centerCall = await page.evaluate(async () => {
    document.querySelector('[data-whale-call="approach"]').click();
    await new Promise(r => setTimeout(r, 100));
    const ws = window.__STARBLADE_WHALE_SONG__, d = ws.getDiagnostics();
    return { lastCall: d.lastCall, dotLeft: document.querySelector(".sbwh-dot")?.style.left, status: document.getElementById("whale-song-status").textContent.replace(/\s+/g, " ").trim() };
  });
  assert.equal(centerCall.lastCall.direction, "正前方"); assert.ok(Math.abs(centerCall.lastCall.pan) < 1e-9);
  assert.ok(centerCall.status.includes("正前方"));
  assert.ok(centerCall.dotLeft.startsWith("50%"), `正前方指示点应居中：${centerCall.dotLeft}`);

  // 3) 模拟靠近→出招：远吟唱→近吟唱→三连预告
  const beforeSim = await page.evaluate(() => window.__STARBLADE_WHALE_SONG__.getDiagnostics().totalCalls);
  await page.click("[data-whale-simulate]");
  await page.waitForTimeout(1900);
  const sim = await page.evaluate(() => {
    const ws = window.__STARBLADE_WHALE_SONG__, d = ws.getDiagnostics();
    const banner = document.getElementById("whale-telegraph-banner");
    return { total: d.totalCalls, calls: d.calls, lastCall: d.lastCall, engineLog: ws.engine.callLog.slice(-3).map(c => ({ kind: c.kind, pan: c.pan, dir: c.direction, source: c.source, warning: c.warning })), bannerShown: banner.classList.contains("show"), bannerTitle: document.getElementById("whale-banner-title").textContent };
  });
  assert.ok(sim.total >= beforeSim + 3, `模拟靠近→出招应发出 3 次鲸歌：${sim.total - beforeSim}`);
  assert.ok(sim.calls.approach >= 3 && sim.calls.telegraph >= 2);
  assert.ok(sim.engineLog.some(c => c.kind === "approach" && c.source === "simulate"), "模拟应包含靠近吟唱");
  assert.ok(sim.engineLog.some(c => c.kind === "telegraph" && c.source === "simulate" && c.warning), "模拟应包含出招预告");
  assert.equal(sim.bannerShown, true); assert.ok(sim.bannerTitle.includes("左侧蓄力"));

  // 4) 游戏事件接入：wave 发现霜鲸 → step/updateWhale 输出方向吟唱与蓄力预告
  const hook = await page.evaluate(async () => {
    const g = window.__STARBLADE__, ws = window.__STARBLADE_WHALE_SONG__;
    const fake = { id: "whale-test", type: "frost_whale", isWhale: true, x: -280, y: 120, hp: 500, state: "idle" };
    ws._lastApproachAt = 0; ws._lastTelegraphKey = ""; ws.trackWhale(null);
    g.events.emit("wave", { enemies: [fake] });
    const tracked = ws.trackedWhale === fake;
    const listener = { x: 0, y: 0 };
    const approachRes = ws.updateWhale(fake, listener, 0.016);
    const call1 = ws.getDiagnostics().lastCall;
    const repeatRes = ws.updateWhale(fake, listener, 0.016); // 冷却内不应重复靠近吟唱
    fake.state = "windup"; fake.telegraphing = true;
    const teleRes = ws.updateWhale(fake, listener, 0.016);
    const call2 = ws.getDiagnostics().lastCall;
    const repeatTele = ws.updateWhale(fake, listener, 0.016); // 同一预告窗口不重复
    const banner = document.getElementById("whale-telegraph-banner");
    return {
      tracked, approachOk: !!approachRes, call1: { kind: call1.kind, direction: call1.direction, pan: call1.pan, source: call1.source },
      repeatNull: repeatRes === null, teleOk: !!teleRes, call2: { kind: call2.kind, warning: call2.warning, direction: call2.direction, pan: call2.pan, source: call2.source, leadTime: call2.leadTime },
      repeatTeleNull: repeatTele === null,
      bannerShown: banner.classList.contains("show"), bannerTitle: document.getElementById("whale-banner-title").textContent,
      diag: ws.getDiagnostics(),
    };
  });
  assert.equal(hook.tracked, true, "wave 事件应捕获霜鲸");
  assert.equal(hook.approachOk, true); assert.equal(hook.call1.kind, "approach"); assert.equal(hook.call1.direction, "左"); assert.ok(hook.call1.pan < -0.3); assert.equal(hook.call1.source, "game");
  assert.equal(hook.repeatNull, true, "靠近吟唱应有节流冷却");
  assert.equal(hook.teleOk, true); assert.equal(hook.call2.kind, "telegraph"); assert.equal(hook.call2.warning, true); assert.equal(hook.call2.direction, "左"); assert.ok(hook.call2.pan < -0.3); assert.equal(hook.call2.source, "game"); assert.ok(Math.abs(hook.call2.leadTime - 1.35) < 1e-9);
  assert.equal(hook.repeatTeleNull, true, "同一蓄力窗口不应重复预告");
  assert.equal(hook.bannerShown, true); assert.ok(hook.bannerTitle.includes("左侧蓄力"));
  assert.ok(hook.diag.calls.approach >= 5 && hook.diag.calls.telegraph >= 3);

  // 5) 布局与错误
  const layout = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout.sw <= layout.iw && layout.sh <= layout.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(120);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    song: W.WHALE_SONG,
    sampleSpaces: {
      left: W.computeWhaleAudioSpace({ whaleX: -260, whaleY: 0, listenerX: 0, listenerY: 0 }),
      right: W.computeWhaleAudioSpace({ whaleX: 260, whaleY: 0, listenerX: 0, listenerY: 0 }),
      farLeft: W.computeWhaleAudioSpace({ whaleX: -520, whaleY: 0, listenerX: 0, listenerY: 0 }),
      center: W.computeWhaleAudioSpace({ whaleX: 0, whaleY: 120, listenerX: 0, listenerY: 0 }),
    },
    panel, selectedRight, rightCall, leftTelegraph, centerCall,
    sim, hook, layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0173 鲸歌检查通过");
} finally {
  await browser?.close();
  server.kill();
}
