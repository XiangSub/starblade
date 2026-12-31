// V0076 五个区五种编曲检查：同一句主旋律，雨港箫 / 集市弹拨 / 熔炉重鼓 / 水厂钟 / 中枢合唱；离线渲染可听且音色各异，城区切换联动。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-zones.mjs
import { enterCity } from "./enter-city.mjs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14931 + Math.floor(Math.random() * 20));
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
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(450);
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(350);
  await page.evaluate(() => { const g = window.__STARBLADE__; if (g.world?.guide) (g.world.guide.skipIntro(), g.world.lesson.finish()); g.audio.unlock(); });

  // 1) 五个区配置：同一主旋律、不同乐器主奏；离线渲染每一区都能出声且互不相同
  const pure = await page.evaluate(async () => {
    const { CITY_ZONE_ARRANGEMENTS, ARRANGEMENTS, THEME_SCORE, LEAD_BARS, ThemeSynthEngine } = await import("/src/music/theme.js");
    const zones = ["harbor", "market", "forge", "ice", "core"];
    const rows = zones.map(z => {
      const a = CITY_ZONE_ARRANGEMENTS[z];
      return a ? { zone: z, instrument: a.instrument, leadVoice: a.leadVoice, bpm: a.bpm, label: a.label, pluck: a.pluck, drums: a.drums, choir: a.choir } : null;
    });
    const instruments = rows.map(r => r?.instrument);
    const voices = rows.map(r => r?.leadVoice);
    const bpms = rows.map(r => r?.bpm);
    // 离线渲染各区主旋律前两小节，验证可听 + PCM 指纹互异 + 音色亮度差异
    const sr = 16000;
    const renders = [];
    for (const z of zones) {
      const off = new OfflineAudioContext(1, Math.round(sr * 3.2), sr);
      const out = off.createGain(); out.gain.value = 0.8; out.connect(off.destination);
      const fakeSound = { ctx: off, bgmGain: out, layers: null };
      const th = new ThemeSynthEngine(fakeSound);
      th.mode = "explore"; th.playMode = "explore"; th.setZone(z); th.playZone = z;
      th._ensureResources(off);
      const arr = th.playArrangement, dur = 60 / arr.bpm / 4;
      for (const s of [0, 3, 6, 8, 12, 16, 19, 22, 24, 28, 32]) th._triggerStep(s, 0.05 + s * dur, dur);
      const buf = await off.startRendering();
      const d = buf.getChannelData(0);
      let rms = 0, diff = 0, energy = 0, hash = 2166136261;
      for (let i = 0; i < d.length; i++) {
        rms += d[i] * d[i];
        if (i) diff += Math.abs(d[i] - d[i - 1]);
        energy += Math.abs(d[i]);
        if (i % 7 === 0) hash = Math.imul(hash ^ Math.round(d[i] * 32768), 16777619) >>> 0;
      }
      renders.push({ zone: z, instrument: CITY_ZONE_ARRANGEMENTS[z].instrument, rms: +Math.sqrt(rms / d.length).toFixed(4), rough: +(diff / Math.max(1e-6, energy)).toFixed(4), hash: String(hash) });
    }
    return {
      rows, instruments, voices, bpms,
      sameMelody: THEME_SCORE.lead === LEAD_BARS && THEME_SCORE.lead.length === 12 && rows.every(r => !!CITY_ZONE_ARRANGEMENTS[r.zone]) && rows.every(r => r.zone !== "explore" && !ARRANGEMENTS[r.zone]),
      renders, distinctHashes: new Set(renders.map(r => r.hash)).size,
      exploreNoExtraDrums: rows.every(r => r.drums === false && r.pluck === false && r.choir === true),
    };
  });
  assert.deepEqual(pure.instruments, ["箫", "弹拨", "重鼓", "钟", "合唱"], `五区乐器配置错误：${pure.instruments}`);
  assert.equal(new Set(pure.voices).size, 5, "五区主奏音色未全部区分");
  assert.equal(new Set(pure.bpms).size, 5, "五区编曲速度未区分");
  assert.equal(pure.sameMelody, true, "五区没有共用同一条主旋律");
  assert.equal(pure.exploreNoExtraDrums, true, "五区探索编曲仍带有额外鼓/拨弦");
  for (const r of pure.renders) assert.ok(r.rms > 0.008, `${r.zone}（${r.instrument}）离线渲染没有声音：RMS ${r.rms}`);
  assert.equal(pure.distinctHashes, 5, "五区编曲离线渲染音频完全重复");
  assert.ok(new Set(pure.renders.map(r => r.rough)).size >= 4, `五区音色粗糙度/亮度区分不足：${JSON.stringify(pure.renders)}`);

  // 2) 游戏内城区切换：主题编曲乐器随区域变化，探索/遇敌分层仍生效；城外保留录制配乐
  const live = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, th = g.audio.theme, p = g.player;
    const step = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    p.invuln = 1e9;
    const zonePos = { harbor: [420, 1720], market: [2450, 1730], forge: [2825, 640], ice: [720, 600], core: [1700, 600] };
    w.score.leave(); w.score.missing = true; g.audio.startBgm("explore"); // 录音载不到时的备用：五区合成器编曲
    const out = { zones: {}, citySynth: false, scoreOffInCity: false };
    out.citySynth = th.running === true;
    out.scoreOffInCity = w.score.on === false;
    g.enemies = [];
    for (const [zone, [x, y]] of Object.entries(zonePos)) {
      p.x = x; p.y = y; p.vx = p.vy = 0; p.safeX = undefined; w.skipAreaEntry(); g.enemies = []; step(3); w.fighting = false;
      out.zones[zone] = { wZone: w.zone, musicZone: g.audio.musicZone, themeZone: th.zone, instrument: th.arrangement.instrument, label: th.arrangement.label, running: th.running };
    }
    // 雨港→集市切换：同步小节线后 playZone 才换（模拟小节第一步）
    p.x = zonePos.harbor[0]; p.y = zonePos.harbor[1]; step(3); w.skipAreaEntry();
    th.setZone("harbor"); th.playZone = "harbor";
    th.setZone("market"); th.playMode = th.mode; th.playZone = "harbor";
    const midBar = th.syncBarMode(8, null), pzMid = th.playZone;
    const atBar = th.syncBarMode(0, g.audio.ctx.currentTime), pzBar = th.playZone, arrBar = th.playArrangement.instrument;
    // 遇敌分层在城区编曲上仍生效
    const lay = g.audio.layers;
    lay.configure({ bpm: 240, origin: g.audio.ctx.currentTime + 0.03 });
    lay.reset({ explore: true, combat: false, streak: false, lowHp: false });
    for (const e of g.enemies) { e.alert = false; e.post = [[e.x, e.y], [e.x, e.y]]; }
    p.hp = p.maxHp; g.streak = 0; g.combo = 0; step(3);
    const exploreTarget = lay.lastRequest?.target || lay.applied;
    const foe = { alert: true, post: null, x: p.x + 120, y: p.y, hp: 10, maxHp: 10, r: 16, type: "rusher" };
    g.enemies = [foe];
    g.streak = 3; g.streakTime = 2; g.combo = 12; step(2);
    const combatTarget = lay.lastRequest?.target || lay.applied;
    // 切到地铁：主题停、录制配乐启用
    const metro = w._mapOf("metro"); w._load(metro, metro.start); step(2); w.skipAreaEntry();
    const t0 = performance.now();
    while (!w.score.on && performance.now() - t0 < 5000) { step(1); await sleep(60); }
    out.region = { map: w.map.id, musicZone: g.audio.musicZone, themeRunning: th.running, scoreOn: w.score.on };
    out.sync = { midBar, pzMid, atBar, pzBar, arrBar };
    out.adaptive = { explore: { drums: exploreTarget.drums, bass: exploreTarget.bass }, combat: { drums: combatTarget.drums, bass: combatTarget.bass } };
    return out;
  });
  assert.equal(live.citySynth, true, "城内没有启用五区主题编曲");
  assert.equal(live.scoreOffInCity, true, "城内不应同时播放共用的录制区曲");
  const want = { harbor: "箫", market: "弹拨", forge: "重鼓", ice: "钟", core: "合唱" };
  for (const [z, ins] of Object.entries(want)) {
    assert.equal(live.zones[z].wZone, z, `未进入城区 ${z}`);
    assert.equal(live.zones[z].instrument, ins, `城区 ${z} 乐器应为 ${ins}，实际 ${live.zones[z].instrument}`);
    assert.equal(live.zones[z].musicZone, z, `城区 ${z} 音频区域未同步`);
    assert.equal(live.zones[z].themeZone, z, `主题引擎区域未同步 ${z}`);
  }
  assert.deepEqual(live.sync, { midBar: false, pzMid: "harbor", atBar: true, pzBar: "market", arrBar: "弹拨" }, "城区编曲没有在小节线上切换");
  assert.deepEqual(live.adaptive, { explore: { drums: false, bass: false }, combat: { drums: true, bass: true } }, "五区编曲下探索/遇敌/连杀分层失效");
  assert.equal(live.region.map, "metro"); assert.equal(live.region.musicZone, null); assert.equal(live.region.themeRunning, false); assert.equal(live.region.scoreOn, true);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    arrangements: pure.rows,
    offlineRenders: pure.renders,
    zones: Object.fromEntries(Object.entries(live.zones).map(([k, v]) => [k, { instrument: v.instrument, label: v.label, running: v.running }])),
    barAlignedZoneSwitch: live.sync,
    adaptiveUnderZone: live.adaptive,
    regionRecordedScore: live.region,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0076 五个区五种编曲检查通过");
} finally {
  await browser?.close();
  server.kill();
}
