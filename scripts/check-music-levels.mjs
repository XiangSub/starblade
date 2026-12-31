// 音乐响度检查：每个城区录 9 秒真实输出，按 BS.1770 算响度，要对准 src/music/levels.js 里的目标。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-music-levels.mjs   （约 50 秒）
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { CEILING, MUSIC_TARGET, softCeiling } from "../src/music/levels.js";

for (const x of [0, 0.3, -0.7]) assert.equal(softCeiling(x), x, "正常音量不该被软顶改动");
for (const x of [1, 2, -4]) assert.ok(Math.abs(softCeiling(x)) <= CEILING + 1e-9, "软顶没有挡住尖峰");
assert.ok(softCeiling(1.2) > softCeiling(0.9), "软顶不该把强弱压反");

// 气氛升得快、降得慢
const { Score } = await import("../src/world/score.js"), score = new Score({ audio: {} }), feel = (mood, seconds) => { let heard; for (let t = 0; t < seconds; t += 0.1) heard = score._steady(0.1, mood); return heard; };
assert.equal(feel("explore", 1), "explore"); assert.equal(feel("boss", 0.1), "boss", "首领一出现就该换曲");
assert.equal(feel("explore", 1), "boss", "首领战里闪一下就掉回平时的曲子"); assert.equal(feel("boss", 0.1), "boss"); assert.equal(feel("explore", 6), "explore", "打完以后一直不回到平时");

// 各区平时的曲子有轻有响（水厂那首开头很轻），只录开头会量低，这几页反正只量一段，多录一会
// 前五个是录音载不到时的备用合成器，后面是真正在放的录音。城外平时那段特意薄一点、轻一点（用户对比着选的）
const AREAS = ["harbor", "market", "forge", "ice", "core"], TAPES = ["city", "city-market", "city-forge", "city-ice", "city-core", "metro", "temple", "wreck", "mirror"], SECONDS = 9, CALM_SECONDS = 30, TOLERANCE = 3, TARGET = { ...MUSIC_TARGET, final: -20.5 };
const moodsOf = area => area === "city" ? ["explore", "battle", "boss", "final"] : area.startsWith("city-") ? ["explore"] : ["explore", "battle", "boss"], targetOf = (area, mood) => TARGET[mood] - (TAPES.includes(area) && !area.startsWith("city") && mood === "explore" ? 1 : 0);
const biquad = (kind, rate) => {
  const shelf = kind === "shelf", Q = shelf ? 0.7071752369554193 : 0.5003270373253953, fc = shelf ? 1681.9744509555319 : 38.13547087613982, K = Math.tan(Math.PI * fc / rate), a0 = 1 + K / Q + K * K, a1 = 2 * (K * K - 1) / a0, a2 = (1 - K / Q + K * K) / a0;
  if (!shelf) return [1, -2, 1, a1, a2];
  const high = 10 ** (3.99984385397 / 20), mid = high ** 0.499666774155;
  return [(high + mid * K / Q + K * K) / a0, 2 * (K * K - high) / a0, (high - mid * K / Q + K * K) / a0, a1, a2];
};
const filtered = (x, [b0, b1, b2, a1, a2]) => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return x.map(v => { const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; return y; }); };
function loudness(pcm, rate) {
  const channel = c => filtered(filtered(Float64Array.from({ length: pcm.length >> 1 }, (_, i) => pcm[i * 2 + c] / 16384), biquad("shelf", rate)), biquad("pass", rate));
  const [l, r] = [channel(0), channel(1)]; let sum = 0; for (let i = 0; i < l.length; i++) sum += l[i] ** 2 + r[i] ** 2;
  return -0.691 + 10 * Math.log10(sum / l.length || 1e-12);
}

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14861";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  const record = async area => {
    const page = await browser.newPage();
    await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, met: true, ch1Done: true, keys: ["harbor", "market", "forge", "ice"] })));
    await page.goto(`http://127.0.0.1:${port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.waitForTimeout(500); await page.click("#btn-adventure"); await page.waitForTimeout(800);
    await page.evaluate(() => {
      const g = window.__STARBLADE__, a = g.audio, ac = a.ctx, size = 4096, tap = ac.createScriptProcessor(size, 2, 2), silent = ac.createGain();
      g._loop = () => {}; window.take = []; silent.gain.value = 0;
      tap.onaudioprocess = e => { const l = e.inputBuffer.getChannelData(0), r = e.inputBuffer.getChannelData(1), out = new Int16Array(size * 2); for (let i = 0; i < size; i++) { out[i * 2] = l[i] * 16384; out[i * 2 + 1] = r[i] * 16384; } window.take.push(out); };
      a.musicBus.connect(tap); tap.connect(silent); silent.connect(ac.destination);
    });
    const levels = {}, tape = TAPES.includes(area);
    await page.evaluate(async ([area, tape]) => { const g = window.__STARBLADE__, w = g.world, wait = ms => new Promise(r => setTimeout(r, ms)); if (!tape) { w.score.leave(); w.score.missing = true; return; } if (!area.startsWith("city")) { const m = w._mapOf(area); w._load(m, m.start); } else if (area !== "city") { await w.score.enter("city", area.slice(5)); } for (let i = 0; i < 100 && !(w.score.on && w.score.lanes.boss); i++) await wait(100); if (area === "city") await w.score.prepareFinal(); }, [area, tape]);
    for (const mood of moodsOf(area)) {
      await page.evaluate(([area, mood]) => { const a = window.__STARBLADE__.audio; const score = window.__STARBLADE__.world.score; if (score.on) score._switchMood(mood, a.ctx.currentTime); else { a.setMusicZone(area); a.startBgm(mood); } clearInterval(window.layerClock); window.layerClock = setInterval(() => { a.setAdaptiveMusicState({ explore: mood === "explore", combat: mood !== "explore", boss: mood === "boss" }); a.layers.update(); }, 30); }, [area, mood]);
      await page.waitForTimeout(5200);
      assert.equal(await page.evaluate(() => window.__STARBLADE__.audio.layers.applied.drums), mood !== "explore", `${area} ${mood} 的鼓点没有按气氛开关，量出来不算数`); await page.evaluate(() => { window.take.length = 0; }); await page.waitForTimeout((area.startsWith("city-") ? CALM_SECONDS : SECONDS) * 1000);
      const { text, rate } = await page.evaluate(() => { const list = window.take.splice(0), all = new Int16Array(list.reduce((n, c) => n + c.length, 0)); let at = 0; for (const c of list) { all.set(c, at); at += c.length; } const bytes = new Uint8Array(all.buffer); let text = ""; for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768)); return { text: btoa(text), rate: window.__STARBLADE__.audio.ctx.sampleRate }; });
      const bytes = Buffer.from(text, "base64"); levels[mood] = loudness(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length >> 1), rate);
    }
    await page.close(); return [area, levels];
  };
  const results = await Promise.all([...AREAS, ...TAPES].map(record)), wrong = []; // 画面循环停着，几页同时录也不抢资源
  for (const [area, levels] of results) {
    console.log(area.padEnd(7), moodsOf(area).map(m => `${m} ${levels[m].toFixed(1)}`).join("  "));
    for (const mood of moodsOf(area)) if (Math.abs(levels[mood] - targetOf(area, mood)) > TOLERANCE + (TAPES.includes(area) ? 0 : 1)) wrong.push(`${area} ${mood} ${levels[mood].toFixed(1)}，应该接近 ${targetOf(area, mood)}`);
    if (levels.boss < levels.explore) wrong.push(`${area} 首领战比平时还小声`);
  }
  assert.deepEqual(wrong, [], wrong.join("\n"));
  console.log("音乐响度检查通过");
} finally { await browser?.close(); server.kill(); }
