// V0088 任务与目标指引自动验收：开场四句可跳过、唯一主目标卡、第一章后接第二章、支线/街头事件降级可选、统一图标与说法。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-guide.cjs
const { chromium } = require("playwright-core");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const assert = require("node:assert/strict");

const port = process.env.PORT || String(14961 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: require("node:path").resolve(__dirname, ".."),
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
(async () => {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.muted = true; });
  await page.waitForTimeout(450);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(200);

  // 1) 开场三到五句可跳过的话
  const intro = await page.evaluate(async () => {
    const { INTRO_LINES } = await import("/src/world/guide.js");
    const w = window.__STARBLADE__.world;
    return {
      lines: INTRO_LINES.map(l => ({ who: l.who, text: l.text })),
      active: w.guide.introActive,
      index: w.guide.introIndex,
    };
  });
  assert.ok(intro.lines.length >= 3 && intro.lines.length <= 5, `开场句数不在 3~5：${intro.lines.length}`);
  assert.equal(intro.active, true, "首次进入没有播放开场");
  const allText = intro.lines.map(l => l.text).join("");
  for (const kw of ["浪人", "首领", "钥匙", "封印", "今天"]) assert.ok(allText.includes(kw), `开场缺少关键信息：${kw}`);
  // 空格推进、点击推进、ESC 跳过
  await page.keyboard.press("Space");
  assert.equal(await page.evaluate(() => window.__STARBLADE__.world.guide.introIndex), 1, "空格没有推进开场");
  await page.mouse.click(640, 360);
  assert.equal(await page.evaluate(() => window.__STARBLADE__.world.guide.introIndex), 2, "左键没有推进开场");
  await page.keyboard.press("Escape");
  const skipped = await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world;
    const saved = JSON.parse(localStorage.getItem("starblade_adventure_v1") || "{}");
    return { active: w.guide.introActive, seen: w.save.introSeen, savedSeen: saved.introSeen, mode: g.mode };
  });
  assert.deepEqual(skipped, { active: false, seen: true, savedSeen: true, mode: "playing" }, "ESC 没有跳过开场或没有存档");
  // 刷新后不再重复播放
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.waitForTimeout(400);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.__STARBLADE__.world.guide.introActive), false, "看过开场后重进仍重复播放");

  // 2) 唯一主目标卡 + 第一章 -> 第二章 -> 自由探索
  const objective = await page.evaluate(async () => {
    const { GUIDE_LEGEND, drawGuideMarker } = await import("/src/world/guide.js");
    const g = window.__STARBLADE__, w = g.world, p = g.player;
    p.invuln = 1e9;
    const step = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
    w.skipAreaEntry(); step(2);
    const ch1 = w.guide.buildObjective();
    // 第一章完成后自动接第二章
    w.save.ch1Done = true; w.save.ch1Step = 10; w.save.keys = []; w.save.seals = []; w.save.done = false;
    const ch2Keys = w.guide.buildObjective();
    w.save.keys = ["harbor", "market", "forge", "ice"];
    const ch2Seals = w.guide.buildObjective();
    w.save.seals = ["metro", "wreck", "garden", "park", "temple", "prison", "clock", "mirror"];
    const ch2Throne = w.guide.buildObjective();
    w.save.done = true;
    const free = w.guide.buildObjective();
    w.save.done = false; w.save.ch1Done = false; w.save.ch1Step = 0; w.save.keys = []; w.save.seals = [];
    // 支线与街头事件激活时只进入「可选」行
    w.sideQuests.activeId = "sq_01";
    if (!w.sideQuests.activeQuest) { const prev = w.sideQuests.activeId; w.sideQuests.activeId = null; void prev; }
    w.streetEvents.active = { def: { id: "ev_ronin_challenge", name: "流浪浪人切磋" }, kind: "duel", nodes: [], color: "#c084fc" };
    const withOptional = w.guide.buildObjective();
    w.streetEvents.active = null;
    // 城外地图目标
    const metro = w._mapOf("metro"); w._load(metro, metro.start); step(2); w.skipAreaEntry();
    const mapObj = w.guide.buildObjective();
    const cityMap = w._mapOf("city"); w._load(cityMap, cityMap.start); step(2); w.skipAreaEntry();
    // 形状图例区分度
    const cv = document.createElement("canvas"); cv.width = 240; cv.height = 40;
    const marks = ["main", "optional", "shrine", "gate", "shop", "danger", "parry", "ally"].map((kind, i) => {
      const c = document.createElement("canvas"); c.width = 64; c.height = 64;
      const x = c.getContext("2d"); drawGuideMarker(x, 32, 32, kind, 11, null);
      const d = x.getImageData(0, 0, 64, 64).data; let hash = 2166136261, cover = 0;
      for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 20) { cover++; hash = Math.imul(hash ^ (d[k] + d[k + 1] * 3 + d[k + 2] * 7 + d[k + 3]), 16777619) >>> 0; }
      return { kind, hash: String(hash), cover };
    });
    const chartUsesGuide = w._chart.toString().includes("drawGuideMarker") && (await (await fetch("/src/world/map-screen.js")).text()).includes("GUIDE_LEGEND");
    const screenUsesGuide = w.screen.toString().includes("guide.drawScreen") && !w.screen.toString().includes("story.drawScreen");
    // 支线、街头事件只能是主目标下面的一行小字，打首领时收起来
    const boss = { isBoss: true, alert: true, hp: 1, x: p.x, y: p.y }; w.streetEvents.active = { def: { id: "x", name: "街头", desc: "" }, kind: "duel", nodes: [], color: "#c084fc" };
    const sideLine = { shown: !!w.sideQuests.secondLine, below: w.sideQuests.drawScreen.toString().includes("cardBottom") }; g.enemies.push(boss); sideLine.inBossFight = !!w.sideQuests.secondLine; g.enemies.pop(); w.streetEvents.active = null;
    const streetCardGone = !w.streetEvents.drawScreen.toString().includes("街头事件 ·");
    const tutorial = await import("/src/tutorial.js");
    const tutorialAligned = tutorial.TUTORIAL_STEPS.some(s => s.hint.includes("金色菱形")) && tutorial.TUTORIAL_STEPS.some(s => s.hint.includes("红色三角"));
    return {
      ch1, ch2Keys, ch2Seals, ch2Throne, free, withOptional, mapObj,
      legend: GUIDE_LEGEND.map(e => ({ kind: e.kind, shape: e.shape, label: e.label })),
      legendLabels: GUIDE_LEGEND.map(e => e.label),
      marksDistinct: new Set(marks.map(m => m.hash)).size, marksCover: marks.map(m => m.cover),
      chartUsesGuide, screenUsesGuide, sideLine, streetCardGone, tutorialAligned,
      guideCardHasLabels: ["obj.title", "obj.distance", "obj.how"].every(t => w.guide.drawScreen.toString().includes(t)) // 一行字：去哪、多远、怎么做,
    };
  });
  assert.ok(objective.ch1.tag.includes("主线 第一章") && objective.ch1.tag.includes("第 1 / 16 步"), `第一章主目标卡异常：${JSON.stringify(objective.ch1)}`);
  for (const k of ["title", "where", "how", "outcome", "reward", "optional"]) assert.ok(objective.ch1[k] && String(objective.ch1[k]).length > 0, `主目标卡缺少字段 ${k}`);
  assert.ok(objective.ch1.optional.startsWith("可选：") && objective.ch1.optional.includes("支线") && objective.ch1.optional.includes("街头事件"));
  assert.ok(objective.ch1.target && objective.ch1.distance !== null, "主目标没有目标点/距离");
  // 第二章四钥八封
  assert.ok(objective.ch2Keys.tag.includes("第二章") && objective.ch2Keys.title.includes("夺取钥匙") && objective.ch2Keys.where && objective.ch2Keys.how && objective.ch2Keys.outcome, `第二章钥匙目标异常：${JSON.stringify(objective.ch2Keys)}`);
  assert.ok(objective.ch2Keys.target, "钥匙目标缺少目标点");
  assert.ok(objective.ch2Seals.tag.includes("封印 0/8") && objective.ch2Seals.title.includes("带回封印") && objective.ch2Seals.how && objective.ch2Seals.outcome, `第二章封印目标异常：${JSON.stringify(objective.ch2Seals)}`);
  assert.ok(objective.ch2Throne.title.includes("王座") && objective.ch2Throne.how.includes("星渊巨像") && objective.ch2Throne.outcome, `第二章王座目标异常：${JSON.stringify(objective.ch2Throne)}`);
  assert.ok(objective.free.kind === "free" && objective.free.tag.includes("自由探索"), `主线完成后目标异常：${JSON.stringify(objective.free)}`);
  assert.ok(objective.withOptional.tag.includes("主线 第一章") && objective.withOptional.optional.startsWith("可选：") && objective.withOptional.optional.includes("流浪浪人切磋"), `可选事件抢了主线或没标可选：${JSON.stringify(objective.withOptional.optional)}`);
  assert.ok(objective.mapObj.tag.includes("当前地图目标") && objective.mapObj.where.includes("地铁环线") && objective.mapObj.how && objective.mapObj.outcome && objective.mapObj.target, `城外地图目标异常：${JSON.stringify(objective.mapObj)}`);
  assert.ok(objective.legend.length >= 8 && objective.legendLabels.every(l => l.includes("（")), "统一图例缺失形状说明");
  assert.equal(objective.marksDistinct, 8, `图例形状未全部区分：${objective.marksDistinct}/8`);
  assert.ok(objective.marksCover.every(n => n > 120), `图例标记过小：${objective.marksCover}`);
  assert.deepEqual(objective.sideLine, { shown: true, below: true, inBossFight: false }, "支线那一行抢了主目标的位置，或者打首领时没有收起来");
  assert.ok(objective.chartUsesGuide && objective.screenUsesGuide && objective.streetCardGone && objective.tutorialAligned && objective.guideCardHasLabels, "路标/小地图/大地图/教学/卡片未统一使用新图例");

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    introLines: intro.lines.length,
    introSkippedAndPersisted: true,
    chapter1: { tag: objective.ch1.tag, title: objective.ch1.title, outcome: objective.ch1.outcome },
    chapter2: { keys: objective.ch2Keys.tag, seals: objective.ch2Seals.tag, throne: objective.ch2Throne.title },
    freeRoam: objective.free.tag,
    optionalLine: objective.withOptional.optional,
    mapObjective: objective.mapObj.tag,
    legendShapesDistinct: objective.marksDistinct,
    unified: { chartUsesGuide: objective.chartUsesGuide, screenUsesGuide: objective.screenUsesGuide, streetCardGone: objective.streetCardGone, tutorialAligned: objective.tutorialAligned },
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0088 任务与目标指引检查通过");
})().catch(err => { console.error(err); process.exitCode = 1; }).finally(async () => { await browser?.close(); server.kill(); });
