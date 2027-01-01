// 电影级无缝循环 BGM（未开门登录曲 + 主线落幕曲 + 推门过门桥 + 等功率淡化 + 极限反杀/无伤归鞘/倒地挽歌）回归验证
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-bgm-seamless.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(18490 + Math.floor(Math.random() * 80));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url),
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});

let browser;
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => { throw Error("server failed"); }),
  ]);
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push("PAGEERROR: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("CONSOLE_ERR: " + m.text()); });

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_CINEMATIC_BGM__, null, { timeout: 15000 });

  const report = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const a = g.audio;
    const cin = a.cinematic;
    const sit = a.situations;
    a.muted = true;
    a.unlock();
    if (a.ctx?.state === "suspended") await a.ctx.resume();

    // 1. 未开门登录曲加载与 2 拍等功率无缝循环点验证
    a.startBgm("title");
    await cin.playTitle();
    const titleLane = cin.lanes.title;
    const titleCheck = {
      activeTrack: cin.activeTrack,
      file: titleLane?.spec.file,
      loop: !!titleLane?.source?.loop,
      loopStart: +(titleLane?.source?.loopStart || 0).toFixed(2),
      loopEnd: +(titleLane?.source?.loopEnd || 0).toFixed(4),
      scoreActive: !!a.scoreActive,
      fadeCurve: cin.fadeCurve,
    };

    // 验证 real .m4a 播放期间 AdaptiveLayerMixer 不再叠加廉价合成鼓点
    a.layers.hitLog.length = 0;
    a.layers.reset({ explore: false, combat: true, streak: true, lowHp: false });
    a.layers.update(0.05);
    const hitsDuringRealM4a = a.layers.hitLog.length;

    // 2. 点击开始 / 离开标题 -> 触发推门星光过门桥并柔滑淡出标题曲
    const bridgesBefore = cin.bridgeCount;
    a.startBgm("explore");
    const afterLeaveTitle = {
      activeTrack: cin.activeTrack,
      bridgeTriggered: cin.bridgeCount > bridgesBefore,
    };

    // 3. 主线落幕曲接入验证
    await cin.playEnding();
    const endingLane = cin.lanes.ending;
    const endingCheck = {
      activeTrack: cin.activeTrack,
      loop: !!endingLane?.source?.loop,
      loopStart: +(endingLane?.source?.loopStart || 0).toFixed(2),
      loopEnd: +(endingLane?.source?.loopEnd || 0).toFixed(4),
    };
    cin.stopEnding(0.1);
    const endingAfterStop = cin.activeTrack;

    // 4. 三大操作动态音乐反馈：极限反杀 / 无伤归鞘 / 倒地短挽歌
    sit.lastPlayed = {};
    sit.history.length = 0;
    g.startRun(true);
    g.player.maxHp = 100;
    g.player.hp = 20; // <= 28%
    a.lowHpCut = true;
    g.events.emit("kill", { enemy: { isBoss: true, isLord: false, hp: 0 } });
    const clutchOk = sit.history.some(h => h.id === "clutch_kill") && a.lowHpCut === false;

    sit.lastPlayed = {};
    sit.history.length = 0;
    g.stageDamageTaken = 0;
    g.events.emit("clear", { stage: 0 });
    const flawlessOk = sit.history.some(h => h.id === "flawless_clear");

    sit.lastPlayed = {};
    sit.history.length = 0;
    g.mode = "gameover";
    a.slowMoActive = false;
    a.setSlowMo(true);
    const fallenOk = sit.history.some(h => h.id === "fallen_elegy");
    a.setSlowMo(false);
    g.returnToTitle();

    // 5. 主城正式启用真实录制 .m4a（city-explore / 新交响 city-battle / 新交响 city-boss）
    localStorage.getItem("starblade_adventure_v1") ?? localStorage.setItem("starblade_adventure_v1", '{"lesson":"done"}'); // 有存档就直接进城，不先问难度
    document.getElementById("btn-adventure")?.click();
    const deadline = performance.now() + 8000;
    while (performance.now() < deadline && !(g.world?.score?.on && g.world.score.lanes.battle && g.world.score.lanes.boss)) { // 先放平时那首，另外两首随后才到
      await new Promise(r => setTimeout(r, 120));
    }
    const cityScore = {
      on: !!g.world?.score?.on,
      lanes: Object.keys(g.world?.score?.lanes || {}).sort(),
      battleBpm: g.world?.score?.lanes?.battle?.spec?.bpm || 0,
      bossBpm: g.world?.score?.lanes?.boss?.spec?.bpm || 0,
      scoreActive: !!a.scoreActive,
    };
    g.returnToTitle();

    return {
      titleCheck,
      hitsDuringRealM4a,
      afterLeaveTitle,
      endingCheck,
      endingAfterStop,
      clutchOk,
      flawlessOk,
      fallenOk,
      cityScore,
    };
  });

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  assert.equal(report.titleCheck.activeTrack, "title");
  assert.equal(report.titleCheck.loop, true);
  const { city: { zones: { ice } } } = JSON.parse(fs.readFileSync(new URL("../assets/music/index.json", import.meta.url), "utf8"));
  assert.deepEqual([report.titleCheck.file, report.titleCheck.loopStart, report.titleCheck.loopEnd], [ice.file, +ice.start.toFixed(2), +ice.end.toFixed(4)], "标题和水厂是同一首，循环的那一段要一样");
  assert.equal(report.titleCheck.scoreActive, true);
  assert.equal(report.titleCheck.fadeCurve, "equal-power");
  assert.equal(report.hitsDuringRealM4a, 0, "播放真实录制 .m4a 时不应叠加合成器鼓点");
  assert.equal(report.afterLeaveTitle.bridgeTriggered, true, "离开标题画面应触发推门星光过门桥");
  assert.equal(report.endingCheck.activeTrack, "ending");
  assert.equal(report.endingCheck.loop, true);
  assert.equal(report.endingAfterStop, null);
  assert.equal(report.clutchOk, true, "极限反杀未触发或未掀开残血低通滤镜");
  assert.equal(report.flawlessOk, true, "无伤通关未触发无伤归鞘反馈");
  assert.equal(report.fallenOk, true, "倒地/战败未触发落刃短挽歌");
  assert.equal(report.cityScore.on, true, "主城应启用真实 .m4a 音轨");
  assert.deepEqual(report.cityScore.lanes, ["battle", "boss", "explore"]);
  assert.equal(report.cityScore.battleBpm, 128, "主城战斗曲应已换为 128 BPM 新交响战斗曲");
  assert.equal(report.cityScore.bossBpm, 138, "主城首领曲应已换为 138 BPM 新交响首领曲");
  assert.equal(report.cityScore.scoreActive, true, "主城真实音轨播放时应屏蔽合成器鼓点叠加");

  console.log(JSON.stringify(report, null, 2));
  console.log("[PASS] 电影级无缝循环登录曲/落幕曲 + 推门过门桥 + 极限反杀/无伤归鞘/倒地短挽歌全流程通过！");
} finally {
  await browser?.close();
  server.kill();
}
