// V0169 远征日志检查：每个节点自动写一行，结束后连成一篇完整故事，持久归档并可回看。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-journal.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const J = await import("../src/expedition-journal.js");
const { ExpeditionRun, buildExpeditionNodes } = await import("../src/expedition.js");
assert.equal(J.JOURNAL_SAVE_KEY, "starblade_expedition_journal_v1");
assert.equal(J.JOURNAL_MAX_ENTRIES, 30);
const nodes = buildExpeditionNodes();

// 单节点自动写一行：休息 / 搜刮 / 赶路 / 救出幸存者 / 致命失败 / 胜利收束
{
  const rest = J.writeNodeStoryLine({ seed: 1, node: nodes[0], action: "rest", before: { vigor: 60 }, supplies: 14, vigor: 84, shards: 0 });
  assert.ok(rest.startsWith("第1站 · 霜原入口："), `休息行格式异常：${rest}`);
  assert.ok(rest.includes("84") && rest.includes("14"));
  assert.ok(!rest.includes("\n"), "每个节点只写一行，不应包含换行");
  assert.equal(rest, J.writeNodeStoryLine({ seed: 1, node: nodes[0], action: "rest", before: { vigor: 60 }, supplies: 14, vigor: 84, shards: 0 }), "同一输入应确定性写出同一行");
  const scav = J.writeNodeStoryLine({ seed: 7, node: nodes[2], action: "scavenge", before: { vigor: 100 }, supplies: 17, vigor: 92, shards: 14, suppliesGain: 4, shardsGain: 14, relicsGain: 1 });
  assert.ok(scav.includes("废弃补给站") && scav.includes("4 份补给") && scav.includes("14 枚星尘") && scav.includes("1 件旧时代遗物") && scav.includes("92") && scav.includes("17"));
  const rescue = J.writeNodeStoryLine({ seed: 1, node: nodes[1], action: "scavenge", before: { vigor: 100 }, supplies: 17, vigor: 92, shards: 10, suppliesGain: 2, shardsGain: 10, rescued: "sun", survivorName: "隼" });
  assert.ok(rescue.includes("救出了隼") && rescue.includes("已送往据点"));
  const pressOk = J.writeNodeStoryLine({ seed: 1, node: nodes[0], action: "press", before: { vigor: 100 }, supplies: 15, vigor: 100, shards: 0 });
  assert.ok(pressOk.includes("霜原入口") && pressOk.includes("补给还剩 15") && !pressOk.includes("折损"));
  const pressHurt = J.writeNodeStoryLine({ seed: 1, node: nodes[1], action: "press", before: { vigor: 100 }, supplies: 14, vigor: 93, shards: 0 });
  assert.ok(pressHurt.includes("折损 7 状态") && pressHurt.includes("93"));
  const dead = J.writeNodeStoryLine({ seed: 1, node: nodes[2], action: "scavenge", before: { vigor: 5 }, supplies: 9, vigor: 0, shards: 20, suppliesGain: 2, shardsGain: 10, finished: true, result: { victory: false, reason: "状态耗尽" } });
  assert.ok(dead.includes("脚步在这里停住——状态耗尽") && dead.includes("20"));
  const win = J.writeNodeStoryLine({ seed: 20261227, node: nodes[19], action: "press", before: { vigor: 68 }, supplies: 13, vigor: 68, shards: 114, finished: true, result: { victory: true, reason: "抵达归航信标" } });
  assert.ok(win.startsWith("第20站 · 归航信标：") && win.includes("归航信标的灯光亮起") && win.includes("114"));
}

// ExpeditionRun 每处理一个节点就自动追加一行
{
  const r = new ExpeditionRun(20261227);
  const lines = [];
  let guard = 0;
  while (r.active && guard++ < 60) {
    const n = r.node;
    let act = r.vigor <= 55 ? "rest" : (n?.type === "cache" || n?.type === "shrine") ? "scavenge" : r.supplies <= 11 ? "scavenge" : (r.supplies <= 13 && r.vigor > 70) ? "scavenge" : "press";
    if (!r.canAct(act).ok) act = r.canAct("press").ok ? "press" : "rest";
    const res = r.act(act);
    lines.push(res.storyLine);
    assert.equal(r.storyLines.at(-1), res.storyLine);
  }
  assert.equal(r.result.victory, true); assert.equal(r.nodesCleared, 20);
  assert.equal(r.storyLines.length, 20, "完成 20 节点应恰好写 20 行");
  assert.deepEqual(lines, r.storyLines);
  for (let i = 0; i < 20; i++) {
    assert.ok(r.storyLines[i].startsWith(`第${i + 1}站 · ${nodes[i].name}：`), `第 ${i + 1} 行节点格式异常：${r.storyLines[i]}`);
    assert.ok(r.storyLines[i].length > 12);
  }
  assert.equal(r.snapshot().storyLines.length, 20);
  // 失败远征：每个已行动节点仍写一行，最后一行为停步原因
  const lose = new ExpeditionRun(1);
  let g2 = 0;
  while (lose.active && g2++ < 40) lose.act("press");
  assert.equal(lose.result.victory, false); assert.equal(lose.result.reason, "补给耗尽");
  assert.equal(lose.storyLines.length, lose.actionsTaken, "每个行动过的节点都应有一行");
  assert.equal(lose.storyLines.length, 16);
  assert.ok(lose.storyLines.at(-1).includes("第16站") && lose.storyLines.at(-1).includes("补给耗尽"));
  // 状态耗尽：致命节点那一步也有一行，并写到状态耗尽
  const dead = new ExpeditionRun(1);
  let g3 = 0;
  while (dead.active && g3++ < 40) dead.act("scavenge");
  assert.equal(dead.result.victory, false); assert.equal(dead.result.reason, "状态耗尽");
  assert.equal(dead.storyLines.length, dead.actionsTaken);
  assert.ok(dead.storyLines.at(-1).includes("状态耗尽"));
  // 不合法动作不写行
  const idle = new ExpeditionRun(1);
  assert.equal(idle.act("invalid").ok, false); assert.equal(idle.storyLines.length, 0);
}

// 连成故事：标题/开篇/逐行/结尾，确定性
{
  const r = new ExpeditionRun(20261227);
  let guard = 0;
  while (r.active && guard++ < 60) {
    const n = r.node;
    let act = r.vigor <= 55 ? "rest" : (n?.type === "cache" || n?.type === "shrine") ? "scavenge" : r.supplies <= 11 ? "scavenge" : (r.supplies <= 13 && r.vigor > 70) ? "scavenge" : "press";
    if (!r.canAct(act).ok) act = r.canAct("press").ok ? "press" : "rest";
    r.act(act);
  }
  const story = J.composeExpeditionStory({ seed: r.seed, result: r.result, lines: r.storyLines, survivorCount: 2 });
  assert.equal(story.victory, true); assert.equal(story.lineCount, 20); assert.deepEqual(story.lines, r.storyLines);
  assert.ok(story.title.length >= 6);
  assert.ok(story.opening.includes("20") && story.opening.includes("幸存者"));
  assert.ok(story.ending.includes("归航信标") && story.ending.includes("198"));
  assert.ok(story.text.startsWith(story.title));
  assert.ok(story.text.includes(story.opening) && story.text.includes(story.ending));
  for (const line of r.storyLines) assert.ok(story.text.includes(line), "故事正文应包含每个节点写下的那一行");
  assert.equal(story.text, J.composeExpeditionStory({ seed: r.seed, result: r.result, lines: r.storyLines, survivorCount: 2 }).text, "同一远征的故事应确定性一致");
  const defeatStory = J.composeExpeditionStory({ seed: 1, result: { victory: false, reason: "补给耗尽", nodesCleared: 16, nodesTotal: 20, shardTotal: 0 }, lines: ["第1站 · 霜原入口：一步。"] });
  assert.equal(defeatStory.victory, false); assert.ok(defeatStory.title.includes("16") || defeatStory.title.includes("未"));
  assert.ok(defeatStory.opening.includes("未走完") && defeatStory.opening.includes("补给耗尽"));
  assert.ok(defeatStory.ending.includes("下一次"));
  const empty = J.composeExpeditionStory({});
  assert.equal(empty.lineCount, 0); assert.ok(empty.text.length > 0);
}
// 日志存档纯函数：最新在前、累计、上限 30、清洗
{
  const d = J.createJournalData(null);
  assert.deepEqual(d, { entries: [], totalStories: 0, latestId: "", updatedAt: 0 });
  const base = J.composeExpeditionStory({ seed: 1, result: { victory: true, nodesCleared: 20, nodesTotal: 20, shardTotal: 198, reason: "抵达归航信标" }, lines: ["第1站 · 霜原入口：一。", "第2站 · 断桥残骸：二。"] });
  const r1 = J.recordJournalStory(d, base, 1000);
  assert.equal(r1.ok, true); assert.equal(d.entries.length, 1); assert.equal(d.totalStories, 1); assert.equal(d.latestId, r1.entry.id);
  assert.equal(r1.entry.lineCount, 2); assert.equal(r1.entry.createdAt, 1000); assert.equal(r1.entry.seed, 1);
  const d2 = J.composeExpeditionStory({ seed: 2, result: { victory: false, reason: "补给耗尽", nodesCleared: 16, nodesTotal: 20, shardTotal: 0 }, lines: ["第1站 · 霜原入口：止步。"] });
  const r2 = J.recordJournalStory(d, d2, 2000);
  assert.notEqual(r2.entry.id, r1.entry.id);
  assert.equal(d.entries[0].id, r2.entry.id, "最新故事应排在最前");
  assert.equal(d.latestId, r2.entry.id); assert.equal(d.totalStories, 2); assert.equal(d.entries[1].id, r1.entry.id);
  for (let i = 0; i < 35; i++) J.recordJournalStory(d, { ...d2, seed: 100 + i }, 3000 + i);
  assert.equal(d.entries.length, 30, "日志最多保留 30 篇"); assert.equal(d.totalStories, 37);
  assert.equal(d.entries[0].seed, 134);
  const clean = J.createJournalData({ entries: [{ title: "T", lines: ["a", "", "b"], victory: true, nodesCleared: 5 }, null, { title: "T2", lines: ["x"] }], totalStories: 9, updatedAt: 5 });
  assert.equal(clean.entries.length, 2); assert.deepEqual(clean.entries[0].lines, ["a", "b"]); assert.equal(clean.entries[0].lineCount, 2); assert.equal(clean.latestId, clean.entries[0].id); assert.equal(clean.totalStories, 9);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14591 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_EXPEDITION__ && window.__STARBLADE_JOURNAL__ && window.__STARBLADE_STRONGHOLD__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; for (const k of ["starblade_expedition_journal_v1", "starblade_expedition_v1", "starblade_stronghold_v1", "starblade_showroom_v1", "starblade_double_tickets_v1", "starblade_crafting_v1", "starblade_fishing_v1", "starblade_companion_quests_v1"]) localStorage.removeItem(k); });
  await page.waitForTimeout(300);

  // 1) 远征界面入口 → 空日志
  await page.click("#btn-armory");
  await page.waitForTimeout(110);
  await page.click("#btn-expedition");
  await page.waitForTimeout(120);
  assert.equal(await page.locator("#exp-open-journal").count(), 1, "远征界面缺少远征日志入口");
  await page.click("#exp-open-journal");
  await page.waitForTimeout(120);
  const empty = await page.evaluate(() => {
    const ov = document.getElementById("journal-overlay");
    const modal = ov.querySelector(".jr-modal").getBoundingClientRect();
    return {
      open: !ov.classList.contains("hidden"),
      expHidden: document.getElementById("expedition-overlay").classList.contains("hidden"),
      titleHidden: document.getElementById("title-overlay").classList.contains("hidden"),
      count: document.getElementById("journal-count").textContent,
      readerEmpty: document.getElementById("journal-reader").classList.contains("empty"),
      readerText: document.getElementById("journal-reader").textContent,
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(empty.open, true); assert.equal(empty.expHidden, true); assert.equal(empty.titleHidden, true);
  assert.equal(empty.count, "0"); assert.equal(empty.readerEmpty, true); assert.ok(empty.readerText.includes("尚无远征故事"));
  assert.ok(empty.modal.l >= 0 && empty.modal.t >= 0 && empty.modal.r <= 1280 && empty.modal.b <= 720, `空日志弹层超出 1280×720：${JSON.stringify(empty.modal)}`);
  assert.ok(empty.overflow.sw <= empty.overflow.iw && empty.overflow.sh <= empty.overflow.ih);
  assert.equal(empty.buttonsInView, true);
  await page.click("#journal-close-btn");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("journal-overlay").classList.contains("hidden") && !document.getElementById("expedition-overlay").classList.contains("hidden")), true, "关闭日志未返回远征界面");

  // 2) 完成一次 20 节点胜利远征：20 行节点日志自动写入并连成故事
  const victory = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__, jr = window.__STARBLADE_JOURNAL__;
    exp.start(20261227);
    const outcomeLines = [];
    const nodesCleared = [];
    let guard = 0;
    while (exp.run.active && guard++ < 60) {
      const r = exp.run, n = r.node;
      let act = r.vigor <= 55 ? "rest" : (n?.type === "cache" || n?.type === "shrine") ? "scavenge" : r.supplies <= 11 ? "scavenge" : (r.supplies <= 13 && r.vigor > 70) ? "scavenge" : "press";
      if (!r.canAct(act).ok) act = r.canAct("press").ok ? "press" : "rest";
      const res = exp.act(act);
      outcomeLines.push(res.storyLine);
      nodesCleared.push(res.nodeNumber);
    }
    const r = exp.run.result;
    const story = jr.store.latest();
    const resEl = document.getElementById("exp-result");
    const ov = document.getElementById("expedition-overlay");
    const modal = ov.querySelector(".exp-modal").getBoundingClientRect();
    return {
      result: { victory: r.victory, nodesCleared: r.nodesCleared, shardTotal: r.shardTotal },
      runLines: [...exp.run.storyLines], outcomeLines, nodesCleared,
      lastStory: { ...(exp._lastStory || {}) },
      journalCount: jr.store.count(),
      story: story ? { ...story, lines: [...story.lines] } : null,
      saved: JSON.parse(localStorage.getItem("starblade_expedition_journal_v1") || "{}"),
      resText: resEl.textContent.replace(/\s+/g, " "),
      resHasBtn: !!resEl.querySelector("#exp-open-story"),
      storyRowText: resEl.querySelector(".exp-story-row")?.textContent.replace(/\s+/g, " ") || "",
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.equal(victory.result.victory, true); assert.equal(victory.result.nodesCleared, 20); assert.equal(victory.result.shardTotal, 198);
  assert.equal(victory.runLines.length, 20, "20 节点远征应自动写 20 行"); assert.deepEqual(victory.outcomeLines, victory.runLines);
  assert.deepEqual(victory.nodesCleared, Array.from({ length: 20 }, (_, i) => i + 1));
  for (let i = 0; i < 20; i++) assert.ok(victory.runLines[i].includes(`第${i + 1}站 · ${nodes[i].name}`), `第 ${i + 1} 行节点名异常`);
  assert.equal(victory.journalCount, 1); assert.ok(victory.story);
  assert.equal(victory.story.victory, true); assert.equal(victory.story.seed, 20261227); assert.equal(victory.story.lines.length, 20); assert.equal(victory.story.lineCount, 20);
  assert.equal(victory.story.nodesCleared, 20); assert.equal(victory.story.shardTotal, 198);
  assert.deepEqual(victory.story.lines, victory.runLines, "故事内节点行应与运行时日志一致");
  assert.ok(victory.story.title.length >= 6 && victory.story.text.includes(victory.story.title));
  assert.ok(victory.story.text.includes(victory.story.opening) && victory.story.text.includes(victory.story.ending));
  for (const line of victory.runLines) assert.ok(victory.story.text.includes(line), "成篇故事正文缺少节点行");
  assert.equal(victory.saved.entries.length, 1); assert.equal(victory.saved.entries[0].lineCount, 20);
  assert.equal(victory.lastStory.id, victory.story.id); assert.equal(victory.lastStory.lineCount, 20); assert.equal(victory.lastStory.title, victory.story.title);
  assert.equal(victory.resHasBtn, true, "结算结果缺少阅读故事按钮");
  assert.ok(victory.resText.includes("远征日志已写成") && victory.resText.includes(victory.story.title) && victory.resText.includes("20 行"));
  assert.ok(victory.storyRowText.includes("阅读远征故事"));
  assert.ok(victory.modal.l >= 0 && victory.modal.t >= 0 && victory.modal.r <= 1280 && victory.modal.b <= 720, `胜利结算含日志行后超出 1280×720：${JSON.stringify(victory.modal)}`);
  assert.ok(victory.overflow.sw <= victory.overflow.iw && victory.overflow.sh <= victory.overflow.ih);

  // 3) 结果页阅读故事：完整故事 UI、20 行逐行显示、Esc 返回远征
  await page.click("#exp-open-story");
  await page.waitForTimeout(130);
  const reader = await page.evaluate(() => {
    const ov = document.getElementById("journal-overlay");
    const readerEl = document.getElementById("journal-reader");
    const modal = ov.querySelector(".jr-modal").getBoundingClientRect();
    return {
      open: !ov.classList.contains("hidden"),
      expHidden: document.getElementById("expedition-overlay").classList.contains("hidden"),
      count: document.getElementById("journal-count").textContent,
      entries: ov.querySelectorAll("[data-journal-entry]").length,
      title: readerEl.querySelector(".jr-story-title")?.textContent,
      meta: readerEl.querySelector(".jr-story-meta")?.textContent.replace(/\s+/g, " "),
      opening: readerEl.querySelector(".jr-story-opening")?.textContent,
      ending: readerEl.querySelector(".jr-story-ending")?.textContent,
      lines: [...readerEl.querySelectorAll("[data-journal-line]")].map(e => e.textContent.replace(/\s+/g, " ").trim()),
      readerText: readerEl.textContent,
      selected: ov.querySelectorAll(".jr-entry.selected").length,
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(reader.open, true); assert.equal(reader.expHidden, true);
  assert.equal(reader.count, "1"); assert.equal(reader.entries, 1); assert.equal(reader.selected, 1);
  assert.equal(reader.title, victory.story.title);
  assert.ok(reader.meta.includes("归航成功") && reader.meta.includes("种子 20261227") && reader.meta.includes("20/20") && reader.meta.includes("20 行") && reader.meta.includes("198"));
  assert.equal(reader.lines.length, 20, "故事阅读器应逐行显示 20 行节点日志");
  assert.equal(reader.opening, victory.story.opening); assert.equal(reader.ending, victory.story.ending);
  assert.ok(reader.lines[0].includes("霜原入口") && reader.lines[19].includes("归航信标"));
  assert.ok(reader.readerText.includes(victory.story.opening) && reader.readerText.includes(victory.story.ending));
  assert.ok(reader.modal.l >= 0 && reader.modal.t >= 0 && reader.modal.r <= 1280 && reader.modal.b <= 720, `故事阅读弹层超出 1280×720：${JSON.stringify(reader.modal)}`);
  assert.ok(reader.overflow.sw <= reader.overflow.iw && reader.overflow.sh <= reader.overflow.ih);
  assert.equal(reader.buttonsInView, true);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(110);
  const escBack = await page.evaluate(() => ({ journalHidden: document.getElementById("journal-overlay").classList.contains("hidden"), expOpen: !document.getElementById("expedition-overlay").classList.contains("hidden"), resWin: document.getElementById("exp-result").classList.contains("win") }));
  assert.equal(escBack.journalHidden, true); assert.equal(escBack.expOpen, true, "Esc 关闭故事未返回远征界面"); assert.equal(escBack.resWin, true);

  // 4) 失败远征：16 节点 16 行，也连成故事并写入列表；列表切换回看胜利故事
  const defeat = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__, jr = window.__STARBLADE_JOURNAL__;
    exp.start(1);
    const outcomeLines = [];
    let guard = 0;
    while (exp.run.active && guard++ < 40) {
      const res = exp.act("press");
      outcomeLines.push(res.storyLine);
    }
    const r = exp.run.result;
    const story = jr.store.latest();
    return {
      result: { victory: r.victory, reason: r.reason, nodesCleared: r.nodesCleared }, actionsTaken: exp.run.actionsTaken,
      runLines: [...exp.run.storyLines], outcomeLines,
      story: story ? { ...story, lines: [...story.lines] } : null,
      count: jr.store.count(), entries: jr.store.data.entries.map(e => ({ id: e.id, victory: e.victory, title: e.title, lineCount: e.lineCount })),
      resText: document.getElementById("exp-result").textContent.replace(/\s+/g, " "),
      storyRow: document.querySelector("#exp-result .exp-story-row")?.textContent.replace(/\s+/g, " ") || "",
      saved: JSON.parse(localStorage.getItem("starblade_expedition_journal_v1") || "{}").entries.length,
    };
  });
  assert.equal(defeat.result.victory, false); assert.equal(defeat.result.reason, "补给耗尽"); assert.equal(defeat.result.nodesCleared, 16);
  assert.equal(defeat.runLines.length, defeat.actionsTaken); assert.equal(defeat.runLines.length, 16, "16 个行动节点应写 16 行");
  assert.deepEqual(defeat.outcomeLines, defeat.runLines);
  assert.ok(defeat.runLines.at(-1).includes("第16站") && defeat.runLines.at(-1).includes("补给耗尽"));
  assert.equal(defeat.count, 2); assert.equal(defeat.saved, 2);
  assert.equal(defeat.story.victory, false); assert.equal(defeat.story.lines.length, 16); assert.equal(defeat.story.lineCount, 16); assert.equal(defeat.story.nodesCleared, 16);
  assert.ok(defeat.story.text.includes("未走完") && defeat.story.text.includes("补给耗尽"));
  for (const line of defeat.runLines) assert.ok(defeat.story.text.includes(line));
  assert.equal(defeat.entries[0].victory, false); assert.equal(defeat.entries[1].victory, true);
  assert.ok(defeat.resText.includes("远征日志已写成") && defeat.resText.includes("16 行"));
  assert.ok(defeat.storyRow.includes("阅读远征故事"));
  assert.ok(defeat.resText.includes("远征失败") || document.querySelector("#exp-result").className.includes("lose"));
  await page.click("#exp-open-journal");
  await page.waitForTimeout(120);
  const listUI = await page.evaluate(() => {
    const ov = document.getElementById("journal-overlay");
    return {
      count: document.getElementById("journal-count").textContent,
      entries: [...ov.querySelectorAll("[data-journal-entry]")].map(e => ({ id: e.dataset.journalEntry, selected: e.classList.contains("selected"), text: e.textContent.replace(/\s+/g, " ").trim() })),
      title: document.querySelector("#journal-reader .jr-story-title")?.textContent,
      lines: document.querySelectorAll("#journal-reader [data-journal-line]").length,
    };
  });
  assert.equal(listUI.count, "2"); assert.equal(listUI.entries.length, 2); assert.equal(listUI.entries[0].selected, true);
  assert.ok(listUI.entries[0].text.includes("折返") && listUI.entries[0].text.includes("16/20") && listUI.entries[0].text.includes("16 行"));
  assert.equal(listUI.title, defeat.story.title); assert.equal(listUI.lines, 16);
  // 点击旧胜利故事切换
  await page.click(`[data-journal-entry="${victory.story.id}"]`);
  await page.waitForTimeout(90);
  const switched = await page.evaluate(() => ({
    selected: document.querySelectorAll(".jr-entry.selected").length,
    title: document.querySelector("#journal-reader .jr-story-title")?.textContent,
    lines: document.querySelectorAll("#journal-reader [data-journal-line]").length,
    meta: document.querySelector("#journal-reader .jr-story-meta")?.textContent.replace(/\s+/g, " "),
    opening: document.querySelector("#journal-reader .jr-story-opening")?.textContent,
  }));
  assert.equal(switched.selected, 1); assert.equal(switched.title, victory.story.title); assert.equal(switched.lines, 20);
  assert.ok(switched.meta.includes("归航成功") && switched.meta.includes("20261227"));
  assert.equal(switched.opening, victory.story.opening);
  await page.click("#journal-close-btn");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("journal-overlay").classList.contains("hidden") && !document.getElementById("expedition-overlay").classList.contains("hidden")), true, "关闭日志未返回远征界面");
  await page.click("#exp-close");
  await page.waitForTimeout(100);

  // 5) 刷新持久化 + 1920×1080 日志布局
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_JOURNAL__ && window.__STARBLADE_EXPEDITION__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(300);
  const persisted = await page.evaluate(() => {
    const jr = window.__STARBLADE_JOURNAL__;
    return { count: jr.store.count(), totalStories: jr.store.data.totalStories, latestId: jr.store.data.latestId, titles: jr.store.data.entries.map(e => e.title), latestLines: jr.store.latest()?.lines?.length, latestSeed: jr.store.latest()?.seed };
  });
  assert.equal(persisted.count, 2, "刷新后远征日志丢失"); assert.equal(persisted.totalStories, 2);
  assert.equal(persisted.latestSeed, 1); assert.equal(persisted.latestLines, 16);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.click("#btn-armory");
  await page.waitForTimeout(100);
  await page.click("#btn-expedition");
  await page.waitForTimeout(100);
  await page.click("#exp-open-journal");
  await page.waitForTimeout(120);
  const fit1080 = await page.evaluate(() => {
    const ov = document.getElementById("journal-overlay");
    const modal = ov.querySelector(".jr-modal").getBoundingClientRect();
    return {
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      count: document.getElementById("journal-count").textContent,
      entries: ov.querySelectorAll("[data-journal-entry]").length,
      lines: ov.querySelectorAll("[data-journal-line]").length,
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }),
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.equal(fit1080.count, "2"); assert.equal(fit1080.entries, 2); assert.equal(fit1080.lines, 16);
  assert.ok(fit1080.modal.l >= 0 && fit1080.modal.t >= 0 && fit1080.modal.r <= 1920 && fit1080.modal.b <= 1080, `1920×1080 日志弹层超出视口：${JSON.stringify(fit1080.modal)}`);
  assert.equal(fit1080.buttonsInView, true);
  assert.ok(fit1080.overflow.sw <= fit1080.overflow.iw && fit1080.overflow.sh <= fit1080.overflow.ih);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("journal-overlay").classList.contains("hidden") && !document.getElementById("expedition-overlay").classList.contains("hidden")), true, "Esc 关闭日志未返回远征界面");

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    sampleLines: { rest: J.writeNodeStoryLine({ seed: 1, node: nodes[0], action: "rest", before: { vigor: 60 }, supplies: 14, vigor: 84, shards: 0 }), scav: J.writeNodeStoryLine({ seed: 7, node: nodes[2], action: "scavenge", before: { vigor: 100 }, supplies: 17, vigor: 92, shards: 14, suppliesGain: 4, shardsGain: 14, relicsGain: 1 }), rescue: J.writeNodeStoryLine({ seed: 1, node: nodes[1], action: "scavenge", before: { vigor: 100 }, supplies: 17, vigor: 92, shards: 10, suppliesGain: 2, shardsGain: 10, rescued: "sun", survivorName: "隼" }) },
    empty: { count: empty.count, modal: empty.modal },
    victory: { result: victory.result, lineCount: victory.runLines.length, storyTitle: victory.story.title, storyLines: victory.story.lines.slice(0, 2).concat(victory.story.lines.slice(-1)), opening: victory.story.opening, ending: victory.story.ending, resText: victory.resText, modal: victory.modal },
    reader: { count: reader.count, entries: reader.entries, title: reader.title, meta: reader.meta, lines: reader.lines.length, modal: reader.modal },
    defeat: { result: defeat.result, lineCount: defeat.runLines.length, storyTitle: defeat.story.title, lines: defeat.story.lines.slice(0, 1).concat(defeat.story.lines.slice(-1)), listUI, switched },
    persisted, fit1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0169 远征日志检查通过");
} finally {
  await browser?.close();
  server.kill();
}
