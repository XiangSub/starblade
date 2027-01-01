// 从空存档重放第一次盲测的回车连按、一直往右走，以及看见住民时的画面。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-blind-start.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  for (const [width, height] of [[1280, 720], [1920, 1080]]) {
    const page = await browser.newPage({ viewport: { width, height } }), errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${server.address().port}/?seed=9`);
    await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
    for (let i = 0; i < 4; i++) await page.keyboard.press("Enter"); // 新的冒险、难度、角色、兵器，一路回车
    await page.waitForFunction(() => window.__STARBLADE__.world?.lesson.active);
    const report = await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world, l = w.lesson, p = g.player;
      g._loop = () => {}; w.skipAreaEntry();
      const tick = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
      const key = (code, down, repeat = false) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, repeat, bubbles: true }));
      const hold = (code, n) => { key(code, true); tick(n); key(code, false); };
      const texts = [], ctx = g.canvas.getContext("2d"), original = ctx.fillText;
      ctx.fillText = function (text, ...args) { texts.push(text); return original.call(this, text, ...args); };
      const frame = () => { texts.length = 0; g._render(); return texts.join("|"); };
      const out = {};
      for (let i = 0; i < 5; i++) { hold("Enter", 2); tick(28); }
      hold("KeyD", 72); tick(48);
      for (let i = 0; i < 6; i++) hold("Enter", 18);
      out.lesson = [l.active, l.stepId, g.enemies.length, l.skipTime, Math.abs(l.dummy.x - p.x) > 50];
      out.slash = frame();
      key("Enter", true); tick(45); key("Escape", true); key("Escape", false);
      out.pause = g.mode;
      key("Escape", true); key("Escape", false); key("Enter", true, true); tick(50); key("Enter", false);
      out.resumed = l.active;
      hold("KeyD", 100); tick(10); out.lost = frame();
      hold("KeyA", 100); tick(20);
      hold("Enter", 80); tick(4);
      out.skipped = [l.active, w.story.current.id];
      hold("KeyD", 14); out.short = w.guide.offCourse;
      hold("KeyD", 82); tick(8); out.wrong = frame();
      g.settings.setKeybind("left", "KeyH");
      out.rebound = frame();
      hold("KeyH", 24); out.back = w.guide.offCourse;
      Object.assign(p, { x: 610, y: 1752, vx: 0, vy: 0, safeX: undefined }); tick(20);
      Object.assign(p, { x: 910, y: 1710, vx: 0, vy: 0, safeX: undefined }); tick(15);
      out.fight = [w.story.current.id, w.fight.running, w.guide.offCourse];
      out.frameErrors = g.frameErrorCount || 0;
      return out;
    });
    assert.deepEqual(report.lesson, [true, "slash", 0, 0, true]);
    assert.match(report.slash, /木人/);
    assert.equal(report.pause, "paused");
    assert.ok(report.resumed, "暂停前半次长按不应延续");
    assert.match(report.lost, /向左回到木人旁/);
    assert.doesNotMatch(report.lost, /老铁/);
    assert.deepEqual(report.skipped, [false, "save"]);
    assert.equal(report.short, false);
    assert.match(report.wrong, /存档点在左方.*按 A 折返/);
    assert.match(report.wrong, /老铁 · 修刀铺主/);
    assert.match(report.rebound, /按 H 折返/);
    assert.equal(report.back, false);
    assert.deepEqual(report.fight, ["first_fight", true, false]);
    assert.equal(report.frameErrors, 0);
    assert.deepEqual(errors, []);
    await page.close();
    console.log("PASS", width, height, "回车防误跳、偏航折返、住民识别、正常开战");
  }
} finally {
  await browser?.close();
  server.close();
}
