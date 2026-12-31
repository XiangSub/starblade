// V0077 十五秒高光检查：漂亮一段自动触发、15 秒竖屏 9:16、斩击闪点对齐鼓点、一键保存 webm。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-highlight.mjs
import { enterCity } from "./enter-city.mjs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14901 + Math.floor(Math.random() * 30));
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
  await page.waitForFunction(() => window.__STARBLADE_RECORDER__, null, { timeout: 10000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(350);
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const g = window.__STARBLADE__; if (g.world?.guide) (g.world.guide.skipIntro(), g.world.lesson.finish()); g.player.invuln = 1e9; });

  // 1) 纯逻辑：评分器、15 秒常量、鼓点对齐、竖屏合成
  const pure = await page.evaluate(async () => {
    const H = await import("/src/highlight.js");
    const sc = new H.HighlightScorer();
    // 零散小击杀不触发
    let weakTriggers = 0;
    for (let i = 0; i < 4; i++) { sc.add("kill", i * 0.5); if (sc.shouldTrigger(i * 0.5)) weakTriggers++; }
    // 漂亮一段：弹反 + 终结 + 击杀 → 触发一次，冷却期内不再触发
    sc.reset(); sc.cooldownUntil = 0;
    sc.add("parry", 10); sc.add("finisher", 10.4); sc.add("kill", 11);
    const heat = sc.heat;
    const trig1 = sc.shouldTrigger(11.1);
    sc.add("kill", 12); const trig2 = sc.shouldTrigger(12.1);
    // 鼓点对齐
    const bpm = 132, anchor = 0.37, beat = 60 / bpm;
    const raw = [0.41, 0.88, 1.35, 2.02, 2.51];
    const align = H.alignSlashesToBeats(raw, bpm, anchor);
    const allOnBeat = align.aligned.every(a => a.onBeat && Math.abs((a.aligned - anchor) / beat - Math.round((a.aligned - anchor) / beat)) < 1e-9);
    // 竖屏合成: 不同拍点脉冲亮度不同，画面非空，9:16
    const src = document.createElement("canvas"); src.width = 640; src.height = 360;
    const scx = src.getContext("2d"); const gr = scx.createLinearGradient(0, 0, 640, 360); gr.addColorStop(0, "#123a5a"); gr.addColorStop(1, "#5a1a4a"); scx.fillStyle = gr; scx.fillRect(0, 0, 640, 360); scx.fillStyle = "#38f2ff"; scx.fillRect(200, 140, 240, 80);
    const frame = (t) => {
      const c = document.createElement("canvas"); c.width = H.VERTICAL_W; c.height = H.VERTICAL_H;
      const cx = c.getContext("2d");
      H.composeVerticalFrame(cx, src, { time: t, bpm, anchor, alignedSlashes: align.aligned, streak: 5, parries: 2, finishers: 1 });
      const d = cx.getImageData(0, 0, c.width, c.height).data; let lum = 0, hash = 2166136261, nonblank = 0;
      for (let i = 0; i < d.length; i += 4) { lum += d[i] + d[i + 1] + d[i + 2]; if (d[i] + d[i + 1] + d[i + 2] > 40) nonblank++; if (i % 120 === 0) hash = Math.imul(hash ^ (d[i] + d[i + 1] * 3 + d[i + 2] * 7), 16777619) >>> 0; }
      return { lum: lum / (d.length / 4), hash: String(hash), nonblank, w: c.width, h: c.height, aspect: c.width / c.height };
    };
    const beatFrame = frame(anchor + 0.01);
    const offFrame = frame(anchor + beat * 0.5);
    const slashFrame = frame(align.aligned[0].aligned + 0.02);
    return {
      duration: H.HIGHLIGHT_DURATION, vw: H.VERTICAL_W, vh: H.VERTICAL_H,
      weakTriggers, heat, trig1, trig2, allOnBeat, maxErr: align.maxErrorMs, aligned: align.aligned,
      beatFrame, offFrame, slashFrame,
    };
  });
  assert.equal(pure.duration, 15, "高光时长不是 15 秒");
  assert.equal(pure.vw * 16, pure.vh * 9, "竖屏画布不是 9:16");
  assert.equal(pure.weakTriggers, 0, "零散小击杀也触发了高光");
  assert.ok(pure.heat >= 100 && pure.trig1 === true, "弹反+终结漂亮一段未触发高光");
  assert.equal(pure.trig2, false, "冷却期内重复触发高光");
  assert.equal(pure.allOnBeat, true, "斩击闪点没有对齐鼓点");
  assert.ok(pure.maxErr <= (60 / 132 / 2) * 1000 + 1e-6, `拍点对齐误差过大：${pure.maxErr}`);
  assert.ok(pure.beatFrame.nonblank > 5000 && pure.slashFrame.nonblank > 5000, "竖屏合成画面为空");
  assert.ok(pure.beatFrame.lum > pure.offFrame.lum + 3, "鼓点瞬间竖屏高光没有脉冲提亮");
  assert.notEqual(pure.beatFrame.hash, pure.offFrame.hash, "鼓点脉冲没有绘制");

  // 2) 真实游戏集成：真实事件打出漂亮一段 → 自动截取 → 竖屏画布 540x960 → 斩击对齐鼓点 → 一键保存
  const live = await page.evaluate(async () => {
    const g = window.__STARBLADE__, rec = window.__STARBLADE_RECORDER__;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    if (rec.autoEnabled) throw Error("自动录片段应该默认关闭"); rec.autoEnabled = true;
    rec.autoDuration = 0.55; // 加速自动完成；默认值仍是 15 秒（下方另检）
    const defaultDuration = window.__STARBLADE_RECORDER__.__defaultDuration || rec.autoDuration;
    const btn = document.getElementById("sbx-highlight-save");
    const before = { pending: !!rec.pendingHighlight, btnVisible: btn ? getComputedStyle(btn).display !== "none" : false };
    // 真实事件：弹反 + 擦弹 + 终结打出漂亮一段（>=100 分）
    g.events.emit("parry", { player: g.player });
    g.events.emit("dodge", { player: g.player });
    rec.note("finisher");
    const triggered = rec.autoActive;
    // 截取期间打出多次斩击，验证闪点吸附鼓点
    g.events.emit("slash", { player: g.player, weapon: g.weapon, radius: 90, attack: { step: 0, isHeavy: false, aim: 0 } });
    await sleep(90); g.events.emit("slash", { player: g.player, weapon: g.weapon, radius: 90, attack: { step: 0, isHeavy: false, aim: 0 } });
    await sleep(130); g.events.emit("slash", { player: g.player, weapon: g.weapon, radius: 90, attack: { step: 0, isHeavy: false, aim: 0 } });
    const during = { active: rec.autoActive, frames: rec.autoFrames, vw: rec.verticalCanvas.width, vh: rec.verticalCanvas.height, slashTimes: rec.slashTimes.slice() };
    await sleep(750);
    rec.finishAutoHighlight();
    await sleep(450);
    const pending = rec.pendingHighlight ? {
      filename: rec.pendingHighlight.filename, width: rec.pendingHighlight.width, height: rec.pendingHighlight.height,
      duration: rec.pendingHighlight.duration, blobSize: rec.pendingHighlight.blob?.size || 0,
      frames: rec.pendingHighlight.frames, aligned: rec.pendingHighlight.alignment?.aligned || null,
      maxErr: rec.pendingHighlight.alignment?.maxErrorMs ?? null, bpm: rec.pendingHighlight.alignment?.bpm || null,
    } : null;
    const afterPending = { btnVisible: btn ? getComputedStyle(btn).display !== "none" : false, active: rec.autoActive };
    // 拦截下载，点击「一键保存竖屏高光」
    window.__LAST_DL__ = null;
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { window.__LAST_DL__ = { download: this.download, href: this.href }; };
    let clicked = false;
    if (btn && getComputedStyle(btn).display !== "none") { btn.click(); clicked = true; }
    else clicked = rec.saveHighlight();
    HTMLAnchorElement.prototype.click = origClick;
    const dl = window.__LAST_DL__;
    const saved = rec.lastSaved ? { ...rec.lastSaved } : null;
    const afterSave = { btnVisible: btn ? getComputedStyle(btn).display !== "none" : false, pending: !!rec.pendingHighlight };
    return { defaultAutoDuration: rec.autoDuration, before, triggered, during, pending, afterPending, clicked, dl, saved, afterSave, scorerTriggers: rec.scorer.triggerCount };
  });
  assert.equal(live.before.pending, false); assert.equal(live.before.btnVisible, false);
  assert.equal(live.triggered, true, "打出漂亮一段后没有自动触发高光截取");
  assert.equal(live.during.active, true, "自动高光截取未开始");
  assert.ok(live.during.frames > 2, `竖屏合成没有运行：${live.during.frames} 帧`);
  assert.equal(live.during.vw, 540); assert.equal(live.during.vh, 960, "自动高光不是竖屏 540x960");
  assert.ok(live.during.slashTimes.length >= 2, "截取期间没有记录斩击事件");
  assert.ok(live.pending, "自动截取后没有生成待保存高光");
  assert.ok(live.pending.filename.endsWith(".webm") && live.pending.filename.includes("Vertical"), `高光文件名异常：${live.pending.filename}`);
  assert.equal(live.pending.width, 540); assert.equal(live.pending.height, 960); assert.equal(live.pending.duration, 15, "高光标注时长不是 15 秒");
  assert.ok(live.pending.frames > 2, "竖屏高光没有合成帧");
  assert.ok(live.pending.aligned && live.pending.aligned.length >= 2, "高光没有生成斩击鼓点对齐");
  assert.ok(live.pending.aligned.every(a => a.onBeat), "高光斩击闪点没有吸附到鼓点");
  assert.ok(live.pending.maxErr <= 60000 / live.pending.bpm / 2 + 1e-6, `高光斩击对齐误差超半拍：${live.pending.maxErr}ms @ ${live.pending.bpm}bpm`);
  assert.equal(live.afterPending.btnVisible, true, "生成后没有显示一键保存按钮");
  assert.equal(live.clicked, true, "一键保存按钮未触发");
  assert.ok(live.dl && live.dl.download === live.pending.filename && live.dl.href.startsWith("blob:"), "保存没有下载竖屏 webm blob");
  assert.ok(live.saved && live.saved.width === 540 && live.saved.height === 960 && live.saved.duration === 15 && live.saved.hasBeatAlignment, `保存记录异常：${JSON.stringify(live.saved)}`);
  assert.equal(live.afterSave.btnVisible, false, "保存后按钮没有收起");
  assert.equal(live.afterSave.pending, false, "保存后仍残留待保存项");
  // 独立确认默认时长常量 15 而不是被测试改过的 0.55
  const defaults = await page.evaluate(async () => { const { HIGHLIGHT_DURATION } = await import("/src/highlight.js"); return HIGHLIGHT_DURATION; });
  assert.equal(defaults, 15);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    scorer: { weakTriggers: pure.weakTriggers, heat: pure.heat, trig1: pure.trig1, trig2: pure.trig2 },
    beatAlign: { bpm: 132, raw: 5, allOnBeat: pure.allOnBeat, maxErrMs: +pure.maxErr.toFixed(2), aligned: pure.aligned.map(a => +a.aligned.toFixed(3)) },
    vertical: { size: [pure.vw, pure.vh], beatLum: +pure.beatFrame.lum.toFixed(1), offLum: +pure.offFrame.lum.toFixed(1) },
    autoCapture: { triggered: live.triggered, frames: live.during.frames, slashTimes: live.during.slashTimes.length, pending: live.pending, clicked: live.clicked, saved: live.saved },
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0077 十五秒高光检查通过");
} finally {
  await browser?.close();
  server.kill();
}
