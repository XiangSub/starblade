// 在隔离浏览器里模拟切换标签页。观察真正的 AudioContext 和总音量，不依赖系统扬声器。
import { enterCity } from "./enter-city.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18843";
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" },
});
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__.audio.ctx?.state === "running");
  await page.keyboard.press("Escape");
  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, a = g.audio, ctx = a.ctx;
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    let hidden = false;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    function change(value) {
      hidden = value;
      document.dispatchEvent(new Event("visibilitychange"));
    }
    const read = () => [ctx.state, +a.master.gain.value.toFixed(3), g.mode];
    await wait(650);
    const initial = read();
    // 切出后别的系统又请求解锁音频，也不能把后台声音打开。
    change(true);
    a.unlock();
    await wait(230);
    const background = read();
    change(false);
    await wait(450);
    const returned = read();
    // 在淡出中、暂停前后和恢复尚未完成时再次切换。
    for (const delay of [0, 10, 50, 70, 140]) {
      change(true);
      await wait(delay);
      change(false);
    }
    await wait(450);
    const quick = read();
    change(true);
    a.toggleMute();
    await wait(240);
    change(false);
    await wait(400);
    const muted = read();
    change(true);
    a.toggleMute();
    await wait(230);
    const unmutedInBackground = read();
    change(false);
    await wait(450);
    const restored = read();
    change(true);
    const speakerLevel = window.__STARBLADE_LOUDNESS__.setPreset("speakers").profile.masterGain;
    await wait(230);
    const hiddenSpeaker = read();
    change(false);
    await wait(450);
    const speaker = read();
    return { initial, background, returned, quick, muted, unmutedInBackground, restored, speakerLevel, hiddenSpeaker, speaker };
  });
  console.table(result);
  assert.deepEqual(errors, []);
  assert.equal(result.initial[2], "playing");
  const full = result.initial[1];
  assert.ok(full > 0.5);
  for (const stage of ["background", "unmutedInBackground", "hiddenSpeaker"]) {
    const [state, level, mode] = result[stage];
    assert.equal(state, "suspended", stage);
    assert.ok(level < 0.02, stage);
    assert.equal(mode, "paused");
  }
  assert.equal(result.speaker[0], "running");
  assert.equal(result.speaker[2], "paused");
  assert.ok(result.speakerLevel > full);
  assert.ok(Math.abs(result.speaker[1] - result.speakerLevel) < 0.01);
  assert.deepEqual(result.muted, ["running", 0, "paused"]);
  for (const stage of ["returned", "quick", "restored"]) {
    const [state, level, mode] = result[stage];
    assert.equal(state, "running", stage);
    assert.ok(Math.abs(level - full) < 0.01, stage);
    assert.equal(mode, "paused");
  }
} finally {
  await browser?.close();
  server.kill();
}
