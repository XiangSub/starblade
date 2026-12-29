// V0180 点唱机分季检查：每季配乐成一辑（3 季 5 曲），曲目实际聆听 0.25s 才解锁，分辑任一听过即解锁、听完标记整辑收录并持久化。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-jukebox-seasons.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const S = await import("../src/jukebox-seasons.js");
const J = await import("../src/jukebox.js");
assert.equal(S.JUKEBOX_SEASONS.length, 4);
assert.equal(S.JUKEBOX_SEASON_COUNT, 4);
assert.equal(S.JUKEBOX_HEARD_SAVE_KEY, "starblade_jukebox_heard_v1");
assert.equal(S.JUKEBOX_LISTEN_CONFIRM_SEC, 0.25);
assert.equal(J.TRACKS.length, 9);
// 分辑覆盖全部曲目、各季信息完整
{
  assert.deepEqual(S.JUKEBOX_SEASONS.map(s => s.season), [1, 2, 3, 4]);
  assert.deepEqual(S.JUKEBOX_SEASONS.map(s => s.label), ["第一季", "第二季", "第三季", "第四季"]);
  assert.deepEqual(S.JUKEBOX_SEASONS.map(s => s.name), ["霓虹裂变", "机甲围城", "冰下回响", "铁与火"]);
  for (const s of S.JUKEBOX_SEASONS) {
    assert.ok(s.id && s.en && s.color && s.accent && s.icon && s.desc && s.trackIds.length >= 1);
    for (const id of s.trackIds) assert.ok(J.TRACKS.some(t => t.id === id), `分辑 ${s.id} 引用了不存在的曲目 ${id}`);
  }
  const all = S.JUKEBOX_SEASONS.flatMap(s => [...s.trackIds]);
  assert.equal(all.length, 9); assert.equal(new Set(all).size, 9);
  assert.deepEqual(all, J.TRACKS.map(t => t.id), "每首曲目应恰好归入一辑");
  assert.deepEqual([...S.JUKEBOX_SEASONS[2].trackIds], ["ice_sea"]);
  assert.deepEqual([...S.JUKEBOX_SEASONS[3].trackIds], ["anvil_march", "slag_techno", "piston_break", "molten_requiem"]);
}
// 存档解析与序列化
{
  assert.deepEqual(S.parseHeardSave('["phonk","nope","phonk","metal",123]'), ["phonk", "metal"]);
  assert.deepEqual(S.parseHeardSave("bad json"), []);
  assert.deepEqual(S.parseHeardSave(null), []);
  assert.deepEqual(S.parseHeardSave({ heard: ["phonk"] }), []);
  const st = S.createSeasonCollection(["phonk", "phonk"]);
  assert.deepEqual(st.heard, ["phonk"]); assert.equal(st.tracksHeard, 1); assert.equal(st.tracksTotal, 9);
  assert.equal(S.serializeHeardSave(st), '["phonk"]');
  assert.deepEqual(S.parseHeardSave(S.serializeHeardSave(st)), ["phonk"]);
}
// 未听过全部锁定
{
  const st = S.createSeasonCollection([]);
  const albums = S.buildSeasonAlbums(st);
  assert.equal(albums.length, 4);
  for (const a of albums) {
    assert.equal(a.unlocked, false); assert.equal(a.complete, false); assert.equal(a.heardCount, 0);
    assert.equal(a.lockedCount, a.total); assert.equal(a.progressPercent, 0);
    assert.ok(a.statusLabel.includes("未解锁"));
    assert.ok(a.tracks.every(t => t.locked && !t.unlocked && !t.heard && t.buttonLabel === "试听并解锁"));
  }
  assert.deepEqual(albums.map(a => a.tracks.map(t => t.id)), [["synthwave", "phonk"], ["metal", "trance"], ["ice_sea"], ["anvil_march", "slag_techno", "piston_break", "molten_requiem"]]);
  const sum = S.getSeasonSummary(st);
  assert.equal(sum.tracksHeard, 0); assert.equal(sum.tracksLocked, 9); assert.equal(sum.albumsUnlocked, 0); assert.equal(sum.albumsComplete, 0);
  assert.equal(sum.allUnlocked, false); assert.equal(sum.nextLockedTrack.id, "synthwave"); assert.equal(sum.nextLockedTrack.albumId, "season_1");
  assert.equal(S.getTrackAlbum(st, "ice_sea").id, "season_3"); assert.equal(S.getTrackAlbum(st, "nope"), null);
  assert.equal(S.isTrackHeard(st, "phonk"), false);
}
// 听过才解锁：单曲 → 分辑解锁 → 整辑收录
{
  const st = S.createSeasonCollection([]);
  assert.equal(S.markTrackHeard(st, "unknown").ok, false);
  const r1 = S.markTrackHeard(st, "phonk");
  assert.equal(r1.ok, true); assert.equal(r1.newlyUnlocked, true); assert.equal(r1.album.id, "season_1");
  assert.equal(r1.albumNewlyUnlocked, true); assert.equal(r1.albumNewlyComplete, false);
  assert.equal(r1.albumUnlocked, true); assert.equal(r1.albumComplete, false);
  assert.deepEqual(st.heard, ["phonk"]);
  let albums = S.buildSeasonAlbums(st);
  let a1 = albums[0];
  assert.equal(a1.unlocked, true); assert.equal(a1.complete, false); assert.equal(a1.heardCount, 1); assert.equal(a1.lockedCount, 1);
  assert.equal(a1.progressPercent, 50); assert.deepEqual(a1.remainingTracks, ["synthwave"]);
  assert.ok(a1.statusLabel.includes("已解锁"));
  assert.equal(a1.tracks.find(t => t.id === "phonk").unlocked, true);
  assert.equal(a1.tracks.find(t => t.id === "synthwave").locked, true);
  assert.equal(albums[1].unlocked, false); assert.equal(albums[2].unlocked, false);
  const dup = S.markTrackHeard(st, "phonk");
  assert.equal(dup.newlyUnlocked, false); assert.equal(dup.albumNewlyUnlocked, false); assert.deepEqual(st.heard, ["phonk"]);
  const r2 = S.markTrackHeard(st, "synthwave");
  assert.equal(r2.newlyUnlocked, true); assert.equal(r2.albumNewlyComplete, true); assert.equal(r2.albumComplete, true);
  albums = S.buildSeasonAlbums(st); a1 = albums[0];
  assert.equal(a1.complete, true); assert.equal(a1.heardCount, 2); assert.equal(a1.lockedCount, 0); assert.equal(a1.progressPercent, 100);
  assert.ok(a1.statusLabel.includes("整辑已收录"));
  const sum2 = S.getSeasonSummary(st);
  assert.equal(sum2.tracksHeard, 2); assert.equal(sum2.tracksLocked, 7); assert.equal(sum2.albumsUnlocked, 1); assert.equal(sum2.albumsComplete, 1);
  assert.equal(sum2.nextLockedTrack.id, "metal"); assert.equal(sum2.nextLockedTrack.albumId, "season_2");
  S.markTrackHeard(st, "metal");
  albums = S.buildSeasonAlbums(st);
  assert.equal(albums[1].unlocked, true); assert.equal(albums[1].complete, false); assert.equal(albums[1].progressPercent, 50);
  const rTr = S.markTrackHeard(st, "trance");
  assert.equal(rTr.albumNewlyComplete, true); assert.equal(rTr.albumComplete, true);
  const rIce = S.markTrackHeard(st, "ice_sea");
  assert.equal(rIce.album.id, "season_3"); assert.equal(rIce.albumNewlyUnlocked, true); assert.equal(rIce.albumNewlyComplete, true);
  for (const id of ["anvil_march", "slag_techno", "piston_break", "molten_requiem"]) S.markTrackHeard(st, id);
  const sumFull = S.getSeasonSummary(st);
  assert.equal(sumFull.tracksHeard, 9); assert.equal(sumFull.tracksLocked, 0); assert.equal(sumFull.albumsUnlocked, 4); assert.equal(sumFull.albumsComplete, 4);
  assert.equal(sumFull.allUnlocked, true); assert.equal(sumFull.nextLockedTrack, null);
  assert.ok(sumFull.albums.every(a => a.complete && a.unlocked && a.statusLabel.includes("整辑已收录")));
  assert.deepEqual(st.heard, ["phonk", "synthwave", "metal", "trance", "ice_sea", "anvil_march", "slag_techno", "piston_break", "molten_requiem"]);
  assert.equal(st.history.filter(h => h.kind === "heard").length, 9);
}
// 聆听计时器：需连续聆听确认时长，换曲/停播清零
{
  const tr = S.createListenTracker(0.25);
  assert.equal(tr.trackId, null); assert.equal(tr.elapsed, 0); assert.equal(tr.unlocked, false);
  let r = S.accumulateListen(tr, { trackId: "ice_sea", dt: 0.1 });
  assert.equal(r.reached, false); assert.equal(r.elapsed, 0.1); assert.equal(r.reset, false);
  r = S.accumulateListen(tr, { trackId: "ice_sea", dt: 0.12 });
  assert.equal(r.reached, false); assert.equal(r.elapsed, 0.22);
  r = S.accumulateListen(tr, { trackId: "phonk", dt: 0.1 });
  assert.equal(r.reset, false); assert.equal(r.elapsed, 0.1, "换曲应重新累计");
  r = S.accumulateListen(tr, { trackId: "phonk", dt: 0.16 });
  assert.equal(r.reached, true); assert.equal(r.elapsed, 0.26); assert.equal(tr.unlocked, true);
  r = S.accumulateListen(tr, { trackId: null, dt: 0.5 });
  assert.equal(r.reset, true); assert.equal(r.reached, false); assert.equal(tr.trackId, null); assert.equal(tr.elapsed, 0);
  r = S.accumulateListen(tr, { trackId: "metal", dt: 0.3 });
  assert.equal(r.reached, true);
  const tr2 = S.createListenTracker(0.5);
  assert.equal(S.accumulateListen(tr2, { trackId: "metal", dt: 0.3 }).reached, false);
  assert.equal(S.accumulateListen(tr2, { trackId: "metal", dt: 0.2 }).reached, true);
  // 负数/空值不推进
  const tr3 = S.createListenTracker(0.25);
  assert.equal(S.accumulateListen(tr3, { trackId: "metal", dt: -1 }).elapsed, 0);
  assert.equal(S.accumulateListen(tr3, { trackId: "metal", dt: 0 }).elapsed, 0);
  assert.equal(S.accumulateListen(null, { trackId: "metal", dt: 0.2 }).reached, false);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14481 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_JUKEBOX_SEASONS__ && window.__STARBLADE_JUKEBOX__ && window.__STARBLADE_REVERB__ && window.__STARBLADE_HUB__, null, { timeout: 15000 });
  // 初始状态：未触发任何指针手势 / BGM 尚未播放，全部锁定
  const initial = await page.evaluate(async () => {
    const a = window.__STARBLADE__.audio;
    a.muted = false; a.unlock();
    if (a.ctx && a.ctx.state !== "running") await a.ctx.resume();
    const m = window.__STARBLADE_JUKEBOX_SEASONS__;
    return { ctx: a.ctx?.state, diag: m.getDiagnostics(), saved: localStorage.getItem("starblade_jukebox_heard_v1") };
  });
  assert.equal(initial.ctx, "running");
  assert.equal(initial.diag.tracksHeard, 0); assert.equal(initial.diag.tracksLocked, 9);
  assert.equal(initial.diag.albumsUnlocked, 0); assert.equal(initial.diag.albumsComplete, 0);
  assert.deepEqual(initial.diag.albums.map(a => ({ id: a.id, unlocked: a.unlocked, complete: a.complete, heard: a.heardCount, total: a.total })), [
    { id: "season_1", unlocked: false, complete: false, heard: 0, total: 2 },
    { id: "season_2", unlocked: false, complete: false, heard: 0, total: 2 },
    { id: "season_3", unlocked: false, complete: false, heard: 0, total: 1 },
    { id: "season_4", unlocked: false, complete: false, heard: 0, total: 4 },
  ]);
  assert.equal(initial.saved, null);

  // 打开电台（编程点击，不触发 title 的 pointerdown 自动起播）
  await page.evaluate(() => {
    document.getElementById("btn-armory").click();
    document.getElementById("btn-open-hub").click();
    document.querySelector('[data-tab="jukebox"]').click();
  });
  await page.waitForTimeout(180);
  // 未播放任何曲目时等待 0.4s 仍不解锁（“听过才解锁”）
  await page.waitForTimeout(400);
  const locked = await page.evaluate(() => {
    const m = window.__STARBLADE_JUKEBOX_SEASONS__, d = m.getDiagnostics();
    const sum = document.getElementById("sbx-seasons-summary");
    const seasons = [...document.querySelectorAll(".sbjs-season")].map(s => ({
      id: s.dataset.seasonAlbum, label: s.dataset.seasonLabel, unlocked: s.dataset.seasonUnlocked, complete: s.dataset.seasonComplete,
      heard: s.dataset.seasonHeard, total: s.dataset.seasonTotal,
      title: s.querySelector(".sbjs-album-titles strong")?.textContent.replace(/\s+/g, " ").trim(),
      desc: s.querySelector(".sbjs-album-titles small")?.textContent.replace(/\s+/g, " ").trim(),
      badge: s.querySelector(".sbjs-album-badge")?.textContent.replace(/\s+/g, " ").trim(),
      progress: s.querySelector(".sbjs-album-progress span")?.textContent.trim(),
      bar: s.querySelector(".sbjs-album-bar i")?.style.width,
      trackIds: [...s.querySelectorAll("[data-track-id]")].map(t => t.dataset.trackId),
    }));
    const cards = [...document.querySelectorAll(".sbx-card")].map(c => ({
      id: c.dataset.trackId, locked: c.dataset.trackLocked, heard: c.dataset.trackHeard, cls: c.className,
      lockText: c.querySelector(".sbjs-track-lock")?.textContent.trim(), btn: c.querySelector("[data-track]")?.textContent.trim(),
      text: c.textContent.replace(/\s+/g, " ").trim(),
    }));
    return {
      d, header: document.querySelector(".sbx-banner-bar")?.textContent.replace(/\s+/g, " ").trim(),
      summary: sum ? { heard: sum.dataset.heard, total: sum.dataset.total, auctions: {
        unlocked: sum.dataset.albumsUnlocked, complete: sum.dataset.albumsComplete,
      }, text: sum.textContent.replace(/\s+/g, " ").trim() } : null,
      seasons, cards,
      overflow: { sw: document.documentElement.scrollWidth, iw: innerWidth },
    };
  });
  assert.equal(locked.d.tracksHeard, 0, "未播放曲目时不应解锁");
  assert.equal(locked.d.playingTrack, null);
  assert.ok(locked.header.includes("4 季分辑") && locked.header.includes("9 套"), `电台标题应显示分季与曲目数：${locked.header}`);
  assert.equal(locked.summary.heard, "0"); assert.equal(locked.summary.total, "9");
  assert.equal(locked.summary.auctions.unlocked, "0"); assert.equal(locked.summary.auctions.complete, "0");
  assert.ok(locked.summary.text.includes("点唱机分季") && locked.summary.text.includes("每季配乐成一辑") && locked.summary.text.includes("听过才解锁"));
  assert.ok(locked.summary.text.includes("已听 0/9") && locked.summary.text.includes("已解锁分辑 0/4") && locked.summary.text.includes("整辑收录 0/4"));
  assert.ok(locked.summary.text.includes("下一首待听：暗夜合成器"));
  assert.equal(locked.seasons.length, 4);
  assert.deepEqual(locked.seasons.map(s => s.label), ["第一季", "第二季", "第三季", "第四季"]);
  assert.deepEqual(locked.seasons.map(s => s.trackIds), [["synthwave", "phonk"], ["metal", "trance"], ["ice_sea"], ["anvil_march", "slag_techno", "piston_break", "molten_requiem"]]);
  assert.deepEqual(locked.seasons.map(s => s.unlocked), ["0", "0", "0", "0"]);
  assert.deepEqual(locked.seasons.map(s => s.complete), ["0", "0", "0", "0"]);
  assert.deepEqual(locked.seasons.map(s => s.progress), ["0/2", "0/2", "0/1", "0/4"]);
  for (const s of locked.seasons) { assert.ok(s.badge.includes("未解锁")); assert.equal(s.bar, "0%"); assert.ok(s.desc.length > 8); }
  assert.ok(locked.seasons[0].title.includes("霓虹裂变") && locked.seasons[1].title.includes("机甲围城") && locked.seasons[2].title.includes("冰下回响") && locked.seasons[3].title.includes("铁与火"));
  assert.equal(locked.cards.length, 9, "电台应保持渲染 9 张曲目卡");
  assert.ok(locked.cards.every(c => c.locked === "1" && c.heard === "0" && c.cls.includes("track-locked") && c.lockText === "未听过" && c.btn.includes("试听并解锁")));
  const iceCard = locked.cards.find(c => c.id === "ice_sea");
  assert.ok(iceCard.text.includes("冰海 · 冰下回响") && iceCard.text.includes("78 拍/分") && iceCard.text.includes("稀疏钢琴") && iceCard.text.includes("冰裂打击乐"), "锁定卡片仍应保留曲目信息");
  assert.ok(locked.overflow.sw <= locked.overflow.iw);

  // 2) 点播锁定的 phonk：先播放，聆听未满 0.25s 不解锁；听满后解锁单曲与第一季分辑
  await page.evaluate(() => document.querySelector('[data-track="phonk"]').click());
  await page.waitForTimeout(110);
  const early = await page.evaluate(() => {
    const m = window.__STARBLADE_JUKEBOX_SEASONS__, d = m.getDiagnostics();
    return { heard: d.tracksHeard, listener: d.listener, playing: d.playingTrack, current: d.currentTrack, jukebox: window.__STARBLADE_JUKEBOX__.getTrack().id };
  });
  assert.equal(early.jukebox, "phonk"); assert.equal(early.current, "phonk"); assert.equal(early.playing, "phonk");
  assert.ok(early.listener.elapsed < 0.25, `聆听未满 0.25s 不应解锁：${JSON.stringify(early.listener)}`);
  assert.equal(early.heard, 0, "聆听计时尚短时曲目仍锁定");
  await page.waitForTimeout(450);
  const phonk = await page.evaluate(() => {
    const m = window.__STARBLADE_JUKEBOX_SEASONS__, d = m.getDiagnostics();
    const el = document.getElementById("sbx-season-1") || document.querySelector('[data-season-album="season_1"]');
    const cards = [...document.querySelectorAll(".sbx-card")].map(c => ({ id: c.dataset.trackId, locked: c.dataset.trackLocked, heard: c.dataset.trackHeard, btn: c.querySelector("[data-track]")?.textContent.trim(), lock: c.querySelector(".sbjs-track-lock")?.textContent.trim() }));
    const sum = document.getElementById("sbx-seasons-summary");
    return {
      d, cards,
      season1: { unlocked: el?.dataset.seasonUnlocked, complete: el?.dataset.seasonComplete, heard: el?.dataset.seasonHeard, badge: el?.querySelector(".sbjs-album-badge")?.textContent.replace(/\s+/g, " ").trim(), progress: el?.querySelector(".sbjs-album-progress span")?.textContent.trim(), bar: el?.querySelector(".sbjs-album-bar i")?.style.width },
      summary: { heard: sum?.dataset.heard, unlocked: sum?.dataset.albumsUnlocked, complete: sum?.dataset.albumsComplete, text: sum?.textContent.replace(/\s+/g, " ").trim() },
      saved: JSON.parse(localStorage.getItem("starblade_jukebox_heard_v1") || "[]"),
    };
  });
  assert.deepEqual(phonk.saved, ["phonk"], "听过 phonk 后应立即持久化解锁");
  assert.deepEqual(phonk.d.heard, ["phonk"]);
  assert.equal(phonk.d.tracksHeard, 1); assert.equal(phonk.d.albumsUnlocked, 1); assert.equal(phonk.d.albumsComplete, 0);
  assert.equal(phonk.d.albums[0].unlocked, true); assert.equal(phonk.d.albums[0].complete, false); assert.equal(phonk.d.albums[0].heardCount, 1); assert.deepEqual(phonk.d.albums[0].remainingTracks, ["synthwave"]);
  assert.equal(phonk.d.albums[1].unlocked, false); assert.equal(phonk.d.albums[2].unlocked, false);
  assert.ok(phonk.d.playLog.some(l => l.trackId === "phonk" && l.source === "listening" && l.albumNewlyUnlocked === true));
  assert.equal(phonk.d.listener.unlocked, true); assert.equal(phonk.d.listener.trackId, "phonk");
  assert.equal(phonk.d.nextLockedTrack.id, "synthwave");
  assert.equal(phonk.season1.unlocked, "1"); assert.equal(phonk.season1.complete, "0"); assert.equal(phonk.season1.heard, "1"); assert.equal(phonk.season1.progress, "1/2"); assert.equal(phonk.season1.bar, "50%");
  assert.ok(phonk.season1.badge.includes("已解锁"));
  assert.equal(phonk.cards.find(c => c.id === "phonk").locked, "0"); assert.equal(phonk.cards.find(c => c.id === "phonk").lock, "已解锁");
  assert.ok(phonk.cards.find(c => c.id === "phonk").btn.includes("正在播放"));
  assert.equal(phonk.cards.find(c => c.id === "synthwave").locked, "1");
  assert.equal(phonk.summary.heard, "1"); assert.equal(phonk.summary.unlocked, "1"); assert.equal(phonk.summary.complete, "0");
  assert.ok(phonk.summary.text.includes("已听 1/9") && phonk.summary.text.includes("已解锁分辑 1/4") && phonk.summary.text.includes("整辑收录 0/4"));

  // 3) 点播冰海：单曲分辑第三季直接「整辑已收录」
  await page.evaluate(() => document.querySelector('[data-track="ice_sea"]').click());
  await page.waitForTimeout(480);
  const ice = await page.evaluate(() => {
    const m = window.__STARBLADE_JUKEBOX_SEASONS__, d = m.getDiagnostics();
    const el = document.querySelector('[data-season-album="season_3"]');
    const sum = document.getElementById("sbx-seasons-summary");
    return {
      d,
      s3: { unlocked: el?.dataset.seasonUnlocked, complete: el?.dataset.seasonComplete, heard: el?.dataset.seasonHeard, total: el?.dataset.seasonTotal, badge: el?.querySelector(".sbjs-album-badge")?.textContent.replace(/\s+/g, " ").trim(), progress: el?.querySelector(".sbjs-album-progress span")?.textContent.trim(), bar: el?.querySelector(".sbjs-album-bar i")?.style.width, card: { locked: el?.querySelector('[data-track-id="ice_sea"]')?.dataset.trackLocked, btn: el?.querySelector('[data-track="ice_sea"]')?.textContent.trim() } },
      summary: { heard: sum?.dataset.heard, unlocked: sum?.dataset.albumsUnlocked, complete: sum?.dataset.albumsComplete },
      saved: JSON.parse(localStorage.getItem("starblade_jukebox_heard_v1") || "[]"),
      jukebox: window.__STARBLADE_JUKEBOX__.getTrack().id, iceRunning: window.__STARBLADE__.audio.iceSea?.running || false,
    };
  });
  assert.deepEqual(ice.saved, ["phonk", "ice_sea"]);
  assert.equal(ice.jukebox, "ice_sea"); assert.equal(ice.iceRunning, true);
  assert.equal(ice.d.tracksHeard, 2); assert.equal(ice.d.albumsUnlocked, 2); assert.equal(ice.d.albumsComplete, 1);
  assert.equal(ice.d.albums[2].unlocked, true); assert.equal(ice.d.albums[2].complete, true);
  assert.equal(ice.s3.unlocked, "1"); assert.equal(ice.s3.complete, "1"); assert.equal(ice.s3.heard, "1"); assert.equal(ice.s3.total, "1");
  assert.ok(ice.s3.badge.includes("整辑已收录")); assert.equal(ice.s3.progress, "1/1"); assert.equal(ice.s3.bar, "100%");
  assert.equal(ice.s3.card.locked, "0"); assert.ok(ice.s3.card.btn.includes("正在播放"));
  assert.equal(ice.summary.heard, "2"); assert.equal(ice.summary.unlocked, "2"); assert.equal(ice.summary.complete, "1");

  // 4) 依次听完余下 7 曲：全部 9 曲解锁，四辑整辑收录
  for (const id of ["metal", "trance", "synthwave", "anvil_march", "slag_techno", "piston_break", "molten_requiem"]) {
    await page.evaluate(id => document.querySelector(`[data-track="${id}"]`).click(), id);
    await page.waitForTimeout(420);
  }
  const all = await page.evaluate(() => {
    const m = window.__STARBLADE_JUKEBOX_SEASONS__, d = m.getDiagnostics();
    const sum = document.getElementById("sbx-seasons-summary");
    const seasons = [...document.querySelectorAll(".sbjs-season")].map(s => ({ id: s.dataset.seasonAlbum, unlocked: s.dataset.seasonUnlocked, complete: s.dataset.seasonComplete, heard: s.dataset.seasonHeard, badge: s.querySelector(".sbjs-album-badge")?.textContent.replace(/\s+/g, " ").trim(), progress: s.querySelector(".sbjs-album-progress span")?.textContent.trim(), bar: s.querySelector(".sbjs-album-bar i")?.style.width }));
    const cards = [...document.querySelectorAll(".sbx-card")].map(c => ({ id: c.dataset.trackId, locked: c.dataset.trackLocked, heard: c.dataset.trackHeard, lock: c.querySelector(".sbjs-track-lock")?.textContent.trim() }));
    return {
      d, seasons, cards,
      summary: { heard: sum?.dataset.heard, total: sum?.dataset.total, unlocked: sum?.dataset.albumsUnlocked, complete: sum?.dataset.albumsComplete, text: sum?.textContent.replace(/\s+/g, " ").trim() },
      saved: JSON.parse(localStorage.getItem("starblade_jukebox_heard_v1") || "[]"),
      overflow: { sw: document.documentElement.scrollWidth, iw: innerWidth },
    };
  });
  assert.deepEqual(all.saved, ["phonk", "ice_sea", "metal", "trance", "synthwave", "anvil_march", "slag_techno", "piston_break", "molten_requiem"]);
  assert.equal(all.d.tracksHeard, 9); assert.equal(all.d.tracksLocked, 0);
  assert.equal(all.d.albumsUnlocked, 4); assert.equal(all.d.albumsComplete, 4); assert.equal(all.d.allUnlocked, true);
  assert.equal(all.d.nextLockedTrack, null);
  assert.ok(all.seasons.every(s => s.unlocked === "1" && s.complete === "1" && s.badge.includes("整辑已收录") && s.bar === "100%"));
  assert.deepEqual(all.seasons.map(s => s.progress), ["2/2", "2/2", "1/1", "4/4"]);
  assert.equal(all.cards.length, 9); assert.ok(all.cards.every(c => c.locked === "0" && c.heard === "1" && c.lock === "已解锁"));
  assert.equal(all.summary.heard, "9"); assert.equal(all.summary.total, "9"); assert.equal(all.summary.unlocked, "4"); assert.equal(all.summary.complete, "4");
  assert.ok(all.summary.text.includes("已听 9/9") && all.summary.text.includes("已解锁分辑 4/4") && all.summary.text.includes("整辑收录 4/4") && all.summary.text.includes("全辑解锁"));
  assert.ok(all.overflow.sw <= all.overflow.iw);

  // 5) 刷新页面：解锁记录持久化，无需再次聆听
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_JUKEBOX_SEASONS__ && window.__STARBLADE_JUKEBOX__ && window.__STARBLADE_HUB__, null, { timeout: 15000 });
  const persisted = await page.evaluate(async () => {
    const a = window.__STARBLADE__.audio; a.unlock();
    if (a.ctx && a.ctx.state !== "running") await a.ctx.resume();
    const m = window.__STARBLADE_JUKEBOX_SEASONS__;
    const d = m.getDiagnostics();
    document.getElementById("btn-armory").click();
    document.getElementById("btn-open-hub").click();
    document.querySelector('[data-tab="jukebox"]').click();
    await new Promise(r => setTimeout(r, 140));
    const sum = document.getElementById("sbx-seasons-summary");
    return {
      d: { heard: d.heard, tracksHeard: d.tracksHeard, albumsUnlocked: d.albumsUnlocked, albumsComplete: d.albumsComplete, allUnlocked: d.allUnlocked },
      cards: [...document.querySelectorAll(".sbx-card")].map(c => ({ id: c.dataset.trackId, locked: c.dataset.trackLocked })),
      seasons: [...document.querySelectorAll(".sbjs-season")].map(s => ({ unlocked: s.dataset.seasonUnlocked, complete: s.dataset.seasonComplete })),
      summaryText: sum?.textContent.replace(/\s+/g, " ").trim(),
      saved: JSON.parse(localStorage.getItem("starblade_jukebox_heard_v1") || "[]"),
    };
  });
  assert.equal(persisted.d.tracksHeard, 9); assert.equal(persisted.d.albumsUnlocked, 4); assert.equal(persisted.d.albumsComplete, 4); assert.equal(persisted.d.allUnlocked, true);
  assert.equal(persisted.d.heard.length, 9); assert.equal(persisted.saved.length, 9);
  assert.ok(persisted.cards.every(c => c.locked === "0"));
  assert.ok(persisted.seasons.every(s => s.unlocked === "1" && s.complete === "1"));
  assert.ok(persisted.summaryText.includes("全辑解锁"));

  // 6) 下一首按钮与布局/错误
  const nextInfo = await page.evaluate(async () => {
    const before = window.__STARBLADE_JUKEBOX__.getTrack().id;
    document.getElementById("sbx-next-track").click();
    await new Promise(r => setTimeout(r, 120));
    return { before, after: window.__STARBLADE_JUKEBOX__.getTrack().id, cards: document.querySelectorAll(".sbx-card").length, seasons: document.querySelectorAll(".sbjs-season").length };
  });
  assert.notEqual(nextInfo.after, nextInfo.before); assert.equal(nextInfo.cards, 9); assert.equal(nextInfo.seasons, 4);
  const layout = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout.sw <= layout.iw && layout.sh <= layout.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(120);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    seasons: S.JUKEBOX_SEASONS.map(s => ({ id: s.id, label: s.label, name: s.name, tracks: [...s.trackIds] })),
    initial: { heard: initial.diag.tracksHeard, albumsUnlocked: initial.diag.albumsUnlocked, albumsComplete: initial.diag.albumsComplete },
    locked: { header: locked.header, summary: locked.summary, seasons: locked.seasons, cards: locked.cards.map(c => ({ id: c.id, locked: c.locked, btn: c.btn })) },
    early,
    phonk: { d: { heard: phonk.d.heard, tracksHeard: phonk.d.tracksHeard, albumsUnlocked: phonk.d.albumsUnlocked, albumsComplete: phonk.d.albumsComplete, albums: phonk.d.albums, playLog: phonk.d.playLog }, season1: phonk.season1, summary: phonk.summary, saved: phonk.saved },
    ice: { heard: ice.d.heard, tracksHeard: ice.d.tracksHeard, albumsUnlocked: ice.d.albumsUnlocked, albumsComplete: ice.d.albumsComplete, s3: ice.s3, summary: ice.summary, saved: ice.saved },
    all: { heard: all.d.heard, tracksHeard: all.d.tracksHeard, albumsUnlocked: all.d.albumsUnlocked, albumsComplete: all.d.albumsComplete, allUnlocked: all.d.allUnlocked, seasons: all.seasons, summary: all.summary, saved: all.saved },
    persisted, nextInfo,
    layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0180 点唱机分季检查通过");
} finally {
  await browser?.close();
  server.kill();
}
