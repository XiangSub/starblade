// 配乐接得上：标题、进城、打架、首领、结局、回标题，每一段都有声音而且放对了曲子；首领一倒就收；短乐句不重复；每张图都是平时＜打架＜首领
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-music-flow.mjs
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), root = new URL("../", import.meta.url).pathname;
const index = JSON.parse(readFileSync(`${root}assets/music/index.json`, "utf8")), maps = Object.entries(index).filter(([, v]) => v?.explore);
for (const [id, v] of maps) for (const [mood, spec] of [...Object.entries(v).filter(([mood]) => mood !== "zones"), ...Object.entries(v.zones || {})]) assert.ok(existsSync(`${root}assets/music/${spec.file}`), `${id} 的 ${mood} 没有文件`);
assert.ok(!index.city.explore.thin && index.metro.explore.thin, "城里完整、城外削薄，是用户对比着选的"); assert.ok(index.city.final, "王座那一战没有自己的曲子");

const server = createStaticServer(root);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.mouse.click(5, 5);
  await page.evaluate(() => {
    const g = window.__STARBLADE__, a = g.audio;
    window.playing = () => ({ synth: !!a.theme?.running, film: a.cinematic?.activeTrack || "", tape: g.world?.score?.on ? g.world.score.mood : "", file: g.world?.score?._activeLane?.()?.spec?.file || "" });
    window.loud = () => { const an = window.AN ||= Object.assign(a.ctx.createAnalyser(), { fftSize: 32768 }); if (!window.TAP) { a.master.connect(an); window.TAP = true; } const d = new Float32Array(32768); an.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; return 10 * Math.log10(s / d.length + 1e-12); };
    window.until = async (ok, sec = 25) => { for (let i = 0; i < sec * 10; i++) { if (ok()) return true; await new Promise(r => setTimeout(r, 100)); } return false; };
    window.synths = 0; const start = a.theme.start.bind(a.theme); a.theme.start = mode => { if (mode !== "title") window.synths++; return start(mode); };
  });
  const r = {};
  r.title = await page.evaluate(async () => [await until(() => playing().film === "title"), await until(() => loud() > -60)]);
  // 标题曲刚开始淡入就走、又回来：音量曲线不能叠在一起报错
  r.quick = await page.evaluate(async () => { const c = window.__STARBLADE__.audio.cinematic, bad = []; for (const ms of [30, 120, 400, 60, 250]) { try { c.leaveTitle({ bridge: false, fadeSec: 0.4 }); await new Promise(r => setTimeout(r, ms)); await c.playTitle(); await new Promise(r => setTimeout(r, ms)); } catch (e) { bad.push(e.message); } } return bad; });
  await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world; g.player.invuln = 1e9; g.damagePlayer = () => {}; w.story.update = () => {}; w.streetEvents.update = () => {}; g.enemies = []; window.mood = m => { const real = Object.getPrototypeOf(w.score).update; w.score.update = function (dt) { return real.call(this, dt, m); }; }; window.mood("explore"); });
  r.city = await page.evaluate(async () => { const g = window.__STARBLADE__, ok = await until(() => playing().tape === "explore"); await new Promise(r => setTimeout(r, 4000)); return { ok, ...playing(), synths, bass: g.audio.musicLowShelf.gain.value, level: loud() }; });
  // 走到哪个区换哪首；沿着交界来回走不跳；打架和首领不分区
  r.zones = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, wait = ms => new Promise(r => setTimeout(r, ms)), at = { market: [2450, 1730], forge: [2825, 640], ice: [720, 600], core: [1700, 600], harbor: [760, 1720] }, go = id => { const [x, y] = at[id]; Object.assign(g.player, { x, y, vx: 0, vy: 0, safeX: x, safeY: y }); g.camX = x; g.camY = y; g.enemies = []; }, out = {};
    for (let i = 0; i < 6; i++) { go(i % 2 ? "harbor" : "market"); await wait(500); } out.edge = playing().file;
    for (const id of Object.keys(at)) { go(id); const want = w.score.want.zones[id]?.file || w.score.want.explore.file; out[id] = await until(() => { g.enemies = []; return playing().file === want && playing().tape === "explore"; }, 14); }
    return out;
  });
  r.fight = await page.evaluate(async () => { mood("battle"); return [await until(() => playing().tape === "battle"), playing().file]; });
  r.boss = await page.evaluate(async () => { mood("boss"); return [await until(() => playing().tape === "boss"), playing().file]; });
  r.final = await page.evaluate(async () => { const s = window.__STARBLADE__.world.score; mood("final"); const first = await until(() => playing().tape === "final"), stand = playing().file; await s.prepareFinal(); return [first, stand, await until(() => playing().file === "final-boss.m4a")]; }); await page.evaluate(() => mood("boss"));
  // 首领二阶段站着打十八秒：短乐句只响一次；首领一倒，五秒之内就不是首领曲了
  r.cues = await page.evaluate(async () => {
    const g = window.__STARBLADE__, { createEnemy } = await import("/src/enemies.js"), { KEYS } = await import("/src/world/city-data.js"), sit = g.audio.situations, e = Object.assign(createEnemy("lord_harbor", g.player.x + 300, g.player.y, 1), { alert: true, speed: 0, phase: 2 }), trigger = sit.trigger; let n = 0; sit.trigger = function (...x) { const ok = trigger.apply(this, x); if (ok && (x[0] === "oppressive" || x[0] === "even_match")) n++; return ok; };
    for (let i = 0; i < 36; i++) { g.enemies = [e]; Object.assign(e, { hp: e.maxHp * 0.5, phase: 2, state: "idle", stateTimer: 1e9 }); await new Promise(r => setTimeout(r, 500)); } sit.trigger = trigger; g.enemies = [];
    e.isLord = true; e.key = { ...KEYS[0], x: e.x, y: e.y }; mood("explore"); g.world._onKill(e); await new Promise(r => setTimeout(r, 150)); g.togglePause(); /* 刚倒下就按暂停，也要收 */ return { n, ended: await until(() => playing().tape === "explore", 4), mode: (g.togglePause(), g.mode) };
  });
  // 按 N 点歌：点了别的，录音让位，换图也不抢回来；点回原版，接着放这张图的录音
  r.radio = await page.evaluate(async () => { const g = window.__STARBLADE__, w = g.world, jb = window.__STARBLADE_JUKEBOX__, wait = ms => new Promise(r => setTimeout(r, ms)); jb.setTrack("phonk", false); await wait(700); const own = !!jb.timer && !playing().tape; w._load(w.map, { x: 760, y: 1720 }); g.enemies = []; await wait(2500); const kept = !!jb.timer && !playing().tape; jb.setTrack("synthwave", false); return [own, kept, await until(() => playing().tape === "explore" && !jb.timer && !playing().synth)]; });
  r.ending = await page.evaluate(async () => { const w = window.__STARBLADE__.world; synths = 0; w.save.done = true; w.ending.begin(); const ok = await until(() => playing().film === "ending"); await new Promise(r => setTimeout(r, 6000)); const during = { ...playing(), level: loud(), synths }; w.ending.close(); return { ok, during, back: await until(() => playing().tape === "explore" && !playing().film) }; });
  r.home = []; for (const id of ["city", "metro"]) { if (id === "metro") { await page.evaluate(() => document.getElementById("btn-adventure").click()); await page.waitForFunction(() => window.__STARBLADE__.world?.map); await page.evaluate(() => { const g = window.__STARBLADE__, m = g.world._mapOf("metro"); g.world._load(m, m.start); g.enemies = []; }); await page.evaluate(() => until(() => playing().tape !== "")); await page.waitForTimeout(3500); r.metro = await page.evaluate(() => window.__STARBLADE__.audio.musicLowShelf.gain.value); } await page.evaluate(() => window.__STARBLADE__.returnToTitle()); r.home.push([id, await page.evaluate(async () => { const ok = await until(() => playing().film === "title" && !playing().tape); await new Promise(r => setTimeout(r, 2500)); return ok && loud() > -60; })]); }

  assert.deepEqual(r.quick, [], "标题淡入时切走报错"); assert.deepEqual(r.title, [true, true], "标题没有声音"); assert.ok(r.city.ok && !r.city.synth && r.city.synths === 0, `进城又先放了合成器 ${JSON.stringify(r.city)}`); assert.equal(r.city.bass, 0, "平时那首的低音又被削掉了"); assert.ok(r.city.level > -60);
  const { edge, ...zones } = r.zones; assert.equal(edge, index.city.zones.harbor.file, "沿着交界走，曲子来回跳"); assert.deepEqual(zones, { market: true, forge: true, ice: true, core: true, harbor: true }, `换区没换曲 ${JSON.stringify(zones)}`);
  assert.deepEqual(r.fight, [true, index.city.battle.file]); assert.deepEqual(r.boss, [true, index.city.boss.file]); assert.deepEqual(r.radio, [true, true, true], `点歌 ${r.radio}`); assert.deepEqual(r.final, [true, index.city.boss.file, true], `终战曲没接上 ${r.final}`); assert.ok(r.cues.n <= 2, `十八秒里短乐句响了 ${r.cues.n} 次`); assert.ok(r.cues.ended, "首领倒了还在放首领曲");
  assert.ok(r.ending.ok && r.ending.during.film === "ending" && !r.ending.during.synth && r.ending.during.synths === 0, `落幕曲没放出来 ${JSON.stringify(r.ending)}`); assert.ok(r.ending.during.level > -45, `对白时落幕曲太轻 ${r.ending.during.level.toFixed(0)}`); assert.ok(r.ending.back, "看完结局没接回这张图的音乐");
  assert.ok(r.metro < -10, `城外平时那段不是选的那个声音 ${r.metro}`);
  for (const [id, ok] of r.home) assert.ok(ok, `从 ${id} 回标题没有声音`); assert.deepEqual(errors, []);
  console.log(`ok 配乐接得上：十八秒里短乐句 ${r.cues.n} 次，对白时落幕曲 ${r.ending.during.level.toFixed(0)} 分贝`);
} finally { await browser.close(); server.close(); }
