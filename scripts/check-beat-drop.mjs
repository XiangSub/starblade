// 踩点：弹反、终结时音乐留的那半拍，要落在正在放的那首录音的拍子上；连着弹反，音乐也会回到原来的音量
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-beat-drop.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  // 城里放的是合成器，录音在城外的图：去地铁
  await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world, m = w._mapOf("metro"); w.story.update = () => {}; g.player.invuln = 1e9; w._load(m, m.start); g.enemies = []; });
  await page.waitForFunction(() => { const s = window.__STARBLADE__.world?.score; return s?.on && s.lanes[s.mood]?.source; });
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, a = g.audio, bs = a.beatSync, s = g.world.score, wait = ms => new Promise(done => setTimeout(done, ms)), out = { off: [], accents: 0 };
    const lane = s.lanes[s.mood], beat = 60 / lane.spec.bpm, origin = lane.from + lane.spec.start;
    // 在一拍里的不同时刻弹反，落点都要在录音的拍子上
    for (let i = 0; i < 6; i++) { const e = bs.trigger("finisher"), k = (e.dropTime - origin) / beat; out.off.push(Math.abs(k - Math.round(k)) * beat * 1000); await wait(170); }
    await wait(1600); out.start = a.bgmGain.gain.value;
    // 连着触发，间隔有长有短：总有几次正好落在停顿里
    out.lowest = 1; for (let round = 0; round < 5; round++) { for (let i = 0; i < 5; i++) { bs.trigger(i % 2 ? "finisher" : "boss_phase"); await wait(60 + (round * 37 + i * 53) % 260); } await wait(1300); out.lowest = Math.min(out.lowest, a.bgmGain.gain.value); }
    out.end = a.bgmGain.gain.value; out.base = a.bgmBaseGain; out.quiet = false;
    // 单独一次：停顿里真的压低过
    const e = bs.trigger("finisher"); for (let i = 0; i < 200 && a.ctx.currentTime < e.dropTime + 0.1; i++) { if (a.bgmGain.gain.value < 0.05) out.quiet = true; await wait(5); }
    return out;
  });
  for (const ms of r.off) assert.ok(ms < 20, `停顿没落在录音的拍子上，差 ${r.off.map(v => v.toFixed(0)).join("、")} 毫秒`);
  assert.ok(Math.abs(r.start - r.base) < 0.01 && Math.abs(r.end - r.base) < 0.01 && r.lowest > r.base - 0.01, `连着弹反后音乐变小：${r.base} → ${r.lowest.toFixed(3)}`);
  assert.ok(r.quiet, "弹反时音乐没有停顿"); assert.deepEqual(errors, []);
  console.log(`ok 踩点：离录音的拍子最多差 ${Math.max(...r.off).toFixed(1)} 毫秒，连着弹反后音量还是 ${r.end.toFixed(2)}`);
} finally { await browser.close(); server.close(); }
