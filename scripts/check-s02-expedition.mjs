// V0161 远征模式检查：有限补给连闯 20 节点，每站三选一（休息/搜刮/赶路），结算奖励与记录持久化。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-expedition.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const E = await import("../src/expedition.js");
assert.equal(E.EXPEDITION_NODES, 20);
assert.equal(E.EXPEDITION_START_SUPPLIES, 16);
assert.equal(E.EXPEDITION_START_VIGOR, 100);
assert.equal(E.EXPEDITION_MAX_SUPPLIES, 24);
assert.equal(E.EXPEDITION_MAX_VIGOR, 100);
assert.equal(E.EXPEDITION_REWARD_COMPLETE, 60);
assert.deepEqual([...E.EXPEDITION_ACTION_IDS], ["rest", "scavenge", "press"]);
assert.deepEqual(E.EXPEDITION_ACTION_IDS.map(id => E.EXPEDITION_ACTIONS[id].name), ["休息", "搜刮", "赶路"]);
assert.deepEqual(E.EXPEDITION_ACTION_IDS.map(id => E.EXPEDITION_ACTIONS[id].cost), [2, 2, 1]);
const nodesTemplate = E.buildExpeditionNodes();
assert.equal(nodesTemplate.length, 20);
assert.equal(nodesTemplate[19].final, true);
assert.equal(nodesTemplate[19].type, "goal");
assert.equal(nodesTemplate[19].name, "归航信标");
const types = new Set(nodesTemplate.map(n => n.type));
for (const t of ["calm", "skirmish", "elite", "cache", "frost", "shrine", "goal"]) assert.ok(types.has(t), `节点类型缺少 ${t}`);

// 纯状态机测试
{
  const r = new E.ExpeditionRun(1);
  assert.equal(r.nodeNumber, 1); assert.equal(r.supplies, 16); assert.equal(r.vigor, 100); assert.equal(r.shards, 0); assert.equal(r.relics, 0);
  assert.equal(r.active, true); assert.equal(r.finished, false);
  const av = r.actionsAvailable();
  assert.deepEqual([av.rest.ok, av.scavenge.ok, av.press.ok], [true, true, true]);
  const rest = r.act("rest");
  assert.equal(rest.ok, true); assert.equal(rest.action, "rest"); assert.equal(rest.suppliesDelta, -2); assert.equal(rest.vigorDelta, 0);
  assert.equal(r.supplies, 14); assert.equal(r.vigor, 100); assert.equal(r.nodeNumber, 2); assert.equal(r.nodesCleared, 1);
  assert.ok(rest.text.includes("休息"));
}
{
  const r = new E.ExpeditionRun(1);
  const sc = r.act("scavenge");
  assert.equal(sc.ok, true); assert.equal(sc.action, "scavenge");
  assert.ok(sc.suppliesGain >= 2 && sc.suppliesGain <= 4, `搜刮补给应在 2~4：${sc.suppliesGain}`);
  assert.equal(sc.suppliesDelta, sc.suppliesGain - 2);
  assert.equal(r.supplies, 16 + sc.suppliesDelta);
  assert.equal(r.vigor, 92);
  assert.ok(sc.shardsGain >= 10 && sc.shardsGain <= 18, `搜刮星尘应在 10~18：${sc.shardsGain}`);
  assert.equal(r.shards, sc.shardsGain);
  assert.equal(r.relics, 0);
  assert.equal(r.nodeNumber, 2);
  assert.ok(sc.text.includes("搜刮") && sc.text.includes("星尘"));
}
{
  const r = new E.ExpeditionRun(1);
  const pr = r.act("press");
  assert.equal(pr.ok, true); assert.equal(pr.suppliesDelta, -1); assert.equal(pr.vigorDelta, 0);
  assert.equal(r.supplies, 15); assert.equal(r.vigor, 100); assert.equal(r.nodeNumber, 2); assert.equal(r.shards, 0);
  assert.ok(pr.text.includes("赶路"));
}
{
  const r = new E.ExpeditionRun(1);
  r.supplies = 1;
  const av = r.actionsAvailable();
  assert.equal(av.rest.ok, false); assert.equal(av.rest.reason, "supplies");
  assert.equal(av.scavenge.ok, false); assert.equal(av.scavenge.reason, "supplies");
  assert.equal(av.press.ok, true);
  const bad = r.act("rest");
  assert.equal(bad.ok, false); assert.equal(bad.reason, "supplies");
  assert.equal(r.supplies, 1); assert.equal(r.nodeNumber, 1); assert.equal(r.finished, false);
  const res = r.act("press");
  assert.equal(res.ok, true); assert.equal(res.finished, true);
  assert.equal(r.finished, true); assert.equal(r.result.victory, false); assert.equal(r.result.reason, "补给耗尽");
  assert.equal(r.result.nodesCleared, 1); assert.equal(r.result.shardTotal, 0); assert.equal(r.supplies, 0);
  assert.equal(r.actionsAvailable().press.ok, false);
}
function runPolicy(seed, policy) {
  const r = new E.ExpeditionRun(seed);
  let guard = 0;
  while (r.active && guard++ < 60) {
    let act = policy(r, r.node);
    if (!r.canAct(act).ok) act = r.canAct("press").ok ? "press" : "rest";
    const res = r.act(act);
    assert.equal(res.ok, true);
  }
  assert.equal(r.finished, true);
  return r;
}
const allPress = runPolicy(1, () => "press");
assert.equal(allPress.result.victory, false, "全程赶路应因有限补给失败");
assert.equal(allPress.result.reason, "补给耗尽");
assert.equal(allPress.result.nodesCleared, 16);
assert.equal(allPress.supplies, 0);
const allRest = runPolicy(1, () => "rest");
assert.equal(allRest.result.victory, false);
assert.equal(allRest.result.reason, "补给耗尽");
const allScav = runPolicy(1, () => "scavenge");
assert.equal(allScav.result.victory, false);
assert.equal(allScav.result.reason, "状态耗尽");
const greedy = (r, n) => {
  if (r.vigor <= 55) return "rest";
  if (n?.type === "cache" || n?.type === "shrine") return "scavenge";
  if (r.supplies <= 11) return "scavenge";
  if (r.supplies <= 13 && r.vigor > 70) return "scavenge";
  return "press";
};
const win = runPolicy(20261227, greedy);
assert.equal(win.result.victory, true, "规划路线应能抵达归航信标");
assert.equal(win.result.reason, "抵达归航信标");
assert.equal(win.result.nodesCleared, 20);
assert.equal(win.nodeNumber, 20);
assert.equal(win.result.bonus, 60 + win.result.supplies * 2);
assert.equal(win.result.shardTotal, win.result.shards + win.result.bonus);
assert.ok(win.result.supplies > 0 && win.result.vigor > 0);
assert.ok(win.result.shards > 0);
assert.ok(win.relics >= 1, "规划路线搜刮遗迹应带回遗物");
assert.equal(win.decisions.length, 20, "抵达终点应完成 20 站决策");
{
  // 状态耗尽失败只带回一半星尘
  const r = new E.ExpeditionRun(1);
  r.nodeIndex = 6; r.nodesCleared = 6; r.supplies = 10; r.vigor = 5; r.shards = 20;
  const res = r.act("press");
  assert.equal(res.finished, true);
  assert.equal(r.result.victory, false); assert.equal(r.result.reason, "状态耗尽");
  assert.equal(r.result.bonus, 0); assert.equal(r.result.shardTotal, 10);
  assert.equal(r.result.nodesCleared, 6);
  assert.equal(r.result.shards, 20);
}
{
  // 持久记录纯函数：只累计、取最优
  const d = {};
  E.recordExpeditionResult(d, { victory: true, reason: "抵达归航信标", nodesCleared: 20, supplies: 12, vigor: 68, shardTotal: 282, relics: 2 });
  assert.equal(d.runs, 1); assert.equal(d.wins, 1); assert.equal(d.bestNodes, 20); assert.equal(d.bestVictorySupplies, 12); assert.equal(d.totalShards, 282); assert.equal(d.bestShardRun, 282); assert.equal(d.winsNoRelic, 0);
  E.recordExpeditionResult(d, { victory: false, reason: "补给耗尽", nodesCleared: 16, supplies: 0, vigor: 17, shardTotal: 0, relics: 0 });
  assert.equal(d.runs, 2); assert.equal(d.wins, 1); assert.equal(d.bestNodes, 20); assert.equal(d.totalShards, 282); assert.equal(d.lastResult.victory, false); assert.equal(d.lastResult.nodesCleared, 16);
  E.recordExpeditionResult(d, { victory: true, reason: "抵达归航信标", nodesCleared: 20, supplies: 3, vigor: 40, shardTotal: 90, relics: 0 });
  assert.equal(d.runs, 3); assert.equal(d.wins, 2); assert.equal(d.bestShardRun, 282); assert.equal(d.winsNoRelic, 1);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14671 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_EXPEDITION__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(300);
  const shardsBefore = await page.evaluate(() => window.__STARBLADE__.meta.data.shards || 0);

  // 1) 从工坊进入远征：入口、弹层、16:9 布局与初始 UI
  await page.click("#btn-armory");
  await page.waitForTimeout(120);
  assert.equal(await page.locator("#btn-expedition").count(), 1, "工坊缺少远征模式入口");
  await page.click("#btn-expedition");
  await page.waitForTimeout(160);
  const initial = await page.evaluate(() => {
    const ov = document.getElementById("expedition-overlay");
    const modal = ov.querySelector(".exp-modal").getBoundingClientRect();
    const buttons = [...ov.querySelectorAll("[data-exp-action]")].map(b => ({ action: b.dataset.expAction, text: b.textContent.replace(/\s+/g, " ").trim(), disabled: b.disabled, rect: (() => { const r = b.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; })() }));
    const allBtns = [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0);
    const exp = window.__STARBLADE_EXPEDITION__;
    return {
      open: !ov.classList.contains("hidden"),
      titleHidden: document.getElementById("title-overlay").classList.contains("hidden"),
      armoryHidden: document.getElementById("armory-overlay").classList.contains("hidden"),
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom, w: modal.width, h: modal.height },
      viewport: { w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight },
      routeNodes: [...ov.querySelectorAll(".exp-node")].map(n => ({ n: +n.dataset.expNode, cls: n.className })),
      stats: { node: document.getElementById("exp-node").textContent, supplies: document.getElementById("exp-supplies").textContent, vigor: document.getElementById("exp-vigor").textContent, shards: document.getElementById("exp-shards").textContent, relics: document.getElementById("exp-relics").textContent },
      nodeName: document.getElementById("exp-node-name").textContent,
      nodeTag: document.getElementById("exp-node-tag").textContent,
      buttons,
      buttonsInView: allBtns.every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
      state: { node: exp.run.nodeNumber, supplies: exp.run.supplies, vigor: exp.run.vigor, active: exp.run.active, finished: exp.run.finished },
    };
  });
  assert.equal(initial.open, true, "远征弹层未打开");
  assert.equal(initial.titleHidden, true, "打开远征时标题页未隐藏");
  assert.equal(initial.armoryHidden, true, "打开远征时工坊未隐藏");
  assert.equal(initial.routeNodes.length, 20, "路线图应显示 20 个节点");
  assert.deepEqual(initial.routeNodes.map(n => n.n), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.ok(initial.routeNodes[0].cls.includes("current") && !initial.routeNodes[0].cls.includes("done"));
  assert.equal(initial.stats.node, "1 / 20"); assert.equal(initial.stats.supplies, "16"); assert.equal(initial.stats.vigor, "100"); assert.equal(initial.stats.shards, "0"); assert.equal(initial.stats.relics, "0");
  assert.ok(initial.nodeName.includes("霜原入口"));
  assert.ok(initial.nodeTag.includes("平静路段"));
  assert.equal(initial.buttons.length, 3, "每站应有 3 个决策按钮");
  assert.deepEqual(initial.buttons.map(b => b.action), ["rest", "scavenge", "press"]);
  assert.ok(initial.buttons[0].text.includes("休息") && initial.buttons[0].text.includes("2 补给"));
  assert.ok(initial.buttons[1].text.includes("搜刮") && initial.buttons[1].text.includes("2 补给"));
  assert.ok(initial.buttons[2].text.includes("赶路") && initial.buttons[2].text.includes("1 补给"));
  assert.ok(initial.buttons.every(b => !b.disabled), "初始三个决策按钮都应可用");
  assert.ok(initial.modal.l >= 0 && initial.modal.t >= 0 && initial.modal.r <= 1280 && initial.modal.b <= 720, `1280×720 远征弹层超出视口：${JSON.stringify(initial.modal)}`);
  assert.ok(initial.viewport.sw <= initial.viewport.w && initial.viewport.sh <= initial.viewport.h, "远征弹层导致页面溢出");
  assert.equal(initial.buttonsInView, true, "远征按钮超出视口");

  // 2) 点击三按钮分别生效并推进节点
  await page.click('[data-exp-action="scavenge"]');
  await page.waitForTimeout(80);
  const afterScav = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__, ov = document.getElementById("expedition-overlay");
    return {
      node: exp.run.nodeNumber, supplies: exp.run.supplies, vigor: exp.run.vigor, shards: exp.run.shards,
      uiNode: document.getElementById("exp-node").textContent,
      uiSupplies: document.getElementById("exp-supplies").textContent,
      uiVigor: document.getElementById("exp-vigor").textContent,
      uiShards: document.getElementById("exp-shards").textContent,
      done: ov.querySelectorAll(".exp-node.done").length,
      current: ov.querySelector(".exp-node.current")?.dataset.expNode,
      log: [...ov.querySelectorAll(".exp-log-line")].map(e => e.textContent),
      lastDecision: exp.run.decisions.at(-1)?.action,
    };
  });
  assert.equal(afterScav.node, 2); assert.equal(afterScav.lastDecision, "scavenge");
  assert.equal(afterScav.uiNode, "2 / 20");
  assert.equal(afterScav.uiSupplies, String(afterScav.supplies));
  assert.equal(afterScav.uiVigor, String(afterScav.vigor));
  assert.equal(afterScav.uiShards, String(afterScav.shards));
  assert.ok(afterScav.shards > 0 && afterScav.vigor < 100, "搜刮应获得星尘并损失状态");
  assert.equal(afterScav.done, 1); assert.equal(afterScav.current, "2");
  assert.ok(afterScav.log.some(l => l.includes("搜刮") && l.includes("星尘")));
  const vigorBeforeRest = afterScav.vigor, suppliesBeforeRest = afterScav.supplies;
  await page.click('[data-exp-action="rest"]');
  await page.waitForTimeout(80);
  const afterRest = await page.evaluate(() => { const e = window.__STARBLADE_EXPEDITION__; return { node: e.run.nodeNumber, supplies: e.run.supplies, vigor: e.run.vigor, log: [...document.querySelectorAll(".exp-log-line")].map(x => x.textContent) }; });
  assert.equal(afterRest.node, 3);
  assert.equal(afterRest.supplies, suppliesBeforeRest - 2, "休息应消耗 2 补给");
  assert.ok(afterRest.vigor > vigorBeforeRest, "休息应恢复状态");
  assert.ok(afterRest.log.some(l => l.includes("休息")));
  await page.click('[data-exp-action="press"]');
  await page.waitForTimeout(80);
  const afterPress = await page.evaluate(() => { const e = window.__STARBLADE_EXPEDITION__; return { node: e.run.nodeNumber, supplies: e.run.supplies, vigor: e.run.vigor, done: document.querySelectorAll(".exp-node.done").length, log: [...document.querySelectorAll(".exp-log-line")].map(x => x.textContent) }; });
  assert.equal(afterPress.node, 4);
  assert.equal(afterPress.supplies, afterRest.supplies - 1, "赶路应只消耗 1 补给");
  assert.equal(afterPress.done, 3);
  assert.ok(afterPress.log.some(l => l.includes("赶路")));
  // 刷新式重开
  await page.click("#exp-restart");
  await page.waitForTimeout(100);
  const restarted = await page.evaluate(() => { const e = window.__STARBLADE_EXPEDITION__; return { node: e.run.nodeNumber, supplies: e.run.supplies, vigor: e.run.vigor, shards: e.run.shards, done: document.querySelectorAll(".exp-node.done").length, resultHidden: document.getElementById("exp-result").classList.contains("hidden") }; });
  assert.deepEqual(restarted, { node: 1, supplies: 16, vigor: 100, shards: 0, done: 0, resultHidden: true });

  // 3) 有限补给 UI：补给不足时休息/搜刮禁用，赶路仍可用
  const lowSupply = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__;
    exp.run.supplies = 1; exp.render();
    return [...document.querySelectorAll("[data-exp-action]")].map(b => ({ action: b.dataset.expAction, disabled: b.disabled }));
  });
  assert.deepEqual(lowSupply, [{ action: "rest", disabled: true }, { action: "scavenge", disabled: true }, { action: "press", disabled: false }], "补给不足时按钮禁用状态异常");
  await page.click('[data-exp-action="press"]');
  await page.waitForTimeout(100);
  const stranded = await page.evaluate(() => { const exp = window.__STARBLADE_EXPEDITION__; const res = document.getElementById("exp-result"); return { finished: exp.run.finished, victory: exp.run.result?.victory, reason: exp.run.result?.reason, resText: res.textContent, resClass: res.className, allDisabled: [...document.querySelectorAll("[data-exp-action]")].every(b => b.disabled) }; });
  assert.equal(stranded.finished, true); assert.equal(stranded.victory, false); assert.equal(stranded.reason, "补给耗尽");
  assert.ok(stranded.resText.includes("远征失败") && stranded.resText.includes("补给耗尽"));
  assert.ok(stranded.resClass.includes("lose"));
  assert.equal(stranded.allDisabled, true, "远征结束后决策按钮应全部禁用");

  // 4) 完整胜利：确定性种子 + 规划策略走完 20 节点，结算星尘与记录
  const victory = await page.evaluate(async () => {
    const exp = window.__STARBLADE_EXPEDITION__;
    const g = window.__STARBLADE__;
    exp.start(20261227);
    const shardsBefore = g.meta.data.shards || 0;
    const pageErrors = [];
    const actions = [];
    let guard = 0;
    while (exp.run.active && guard++ < 60) {
      const r = exp.run, n = r.node;
      let act = r.vigor <= 55 ? "rest" : (n?.type === "cache" || n?.type === "shrine") ? "scavenge" : r.supplies <= 11 ? "scavenge" : (r.supplies <= 13 && r.vigor > 70) ? "scavenge" : "press";
      if (!r.canAct(act).ok) act = r.canAct("press").ok ? "press" : "rest";
      const res = exp.act(act);
      actions.push({ action: act, ok: res.ok, node: res.nodeNumber, suppliesDelta: res.suppliesDelta, vigorDelta: res.vigorDelta, shardsGain: res.shardsGain });
    }
    const res = exp.run.result;
    const ov = document.getElementById("expedition-overlay");
    const resEl = document.getElementById("exp-result");
    const recEl = document.getElementById("exp-record");
    const modal = ov.querySelector(".exp-modal").getBoundingClientRect();
    return {
      actions, result: { ...res },
      shardsBefore, shardsAfter: g.meta.data.shards || 0,
      doneNodes: ov.querySelectorAll(".exp-node.done").length,
      resVisible: !resEl.classList.contains("hidden"), resClass: resEl.className, resText: resEl.textContent,
      recordText: recEl.textContent,
      saved: JSON.parse(localStorage.getItem("starblade_expedition_v1") || "{}"),
      stats: { node: document.getElementById("exp-node").textContent, supplies: document.getElementById("exp-supplies").textContent, vigor: document.getElementById("exp-vigor").textContent, shards: document.getElementById("exp-shards").textContent },
      logLast: ov.querySelector(".exp-log-line")?.textContent,
      btnDisabled: [...ov.querySelectorAll("[data-exp-action]")].every(b => b.disabled),
      modalFit: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.equal(victory.actions.length, 20, "胜利路线应完成 20 站决策");
  assert.ok(victory.actions.every(a => a.ok), "胜利路线存在非法动作");
  assert.equal(victory.result.victory, true); assert.equal(victory.result.reason, "抵达归航信标"); assert.equal(victory.result.nodesCleared, 20);
  assert.equal(victory.result.nodesTotal, 20);
  assert.equal(victory.result.bonus, 60 + victory.result.supplies * 2);
  assert.equal(victory.result.shardTotal, victory.result.shards + victory.result.bonus);
  assert.equal(victory.result.shards, 114);
  assert.equal(victory.result.supplies, 12);
  assert.equal(victory.result.vigor, 68);
  assert.equal(victory.result.relics, 2);
  assert.equal(victory.result.shardTotal, 198);
  assert.equal(victory.shardsAfter, victory.shardsBefore + 198, "胜利奖励星尘未发放到 meta");
  assert.equal(victory.doneNodes, 20, "路线图应 20 节点全部完成");
  assert.equal(victory.resVisible, true); assert.ok(victory.resClass.includes("win"));
  assert.ok(victory.resText.includes("远征成功") && victory.resText.includes("归航信标") && victory.resText.includes("198"));
  assert.ok(victory.recordText.includes("出击 2 次") && victory.recordText.includes("归航 1 次") && victory.recordText.includes("20 / 20"));
  assert.equal(victory.saved.runs, 2); assert.equal(victory.saved.wins, 1); assert.equal(victory.saved.bestNodes, 20); assert.equal(victory.saved.totalShards, 198); assert.equal(victory.saved.lastResult.victory, true);
  assert.equal(victory.stats.node, "20 / 20"); assert.equal(victory.stats.supplies, "12"); assert.equal(victory.stats.vigor, "68"); assert.equal(victory.stats.shards, "114");
  assert.ok(victory.logLast.includes("远征成功") && victory.logLast.includes("198"));
  assert.equal(victory.btnDisabled, true);
  assert.ok(victory.modalFit.l >= 0 && victory.modalFit.t >= 0 && victory.modalFit.r <= 1280 && victory.modalFit.b <= 720, "胜利结算弹层超出 1280×720");
  assert.ok(victory.overflow.sw <= victory.overflow.iw && victory.overflow.sh <= victory.overflow.ih);

  // 5) 失败累计记录（全程赶路补给耗尽）且不重复发奖
  const defeat = await page.evaluate(async () => {
    const exp = window.__STARBLADE_EXPEDITION__;
    const g = window.__STARBLADE__;
    exp.start(1);
    const shardsBefore = g.meta.data.shards || 0;
    let guard = 0;
    while (exp.run.active && guard++ < 30) exp.act("press");
    const res = exp.run.result;
    return {
      result: { ...res }, shardsBefore, shardsAfter: g.meta.data.shards || 0,
      saved: JSON.parse(localStorage.getItem("starblade_expedition_v1") || "{}"),
      resText: document.getElementById("exp-result").textContent,
      resClass: document.getElementById("exp-result").className,
      doneNodes: document.querySelectorAll(".exp-node.done").length,
      recordText: document.getElementById("exp-record").textContent,
    };
  });
  assert.equal(defeat.result.victory, false); assert.equal(defeat.result.reason, "补给耗尽"); assert.equal(defeat.result.nodesCleared, 16);
  assert.equal(defeat.shardsAfter, defeat.shardsBefore, "无星尘失败不应加星尘");
  assert.equal(defeat.saved.runs, 3); assert.equal(defeat.saved.wins, 1); assert.equal(defeat.saved.bestNodes, 20); assert.equal(defeat.saved.lastResult.victory, false);
  assert.ok(defeat.resText.includes("远征失败") && defeat.resText.includes("补给耗尽") && defeat.resText.includes("16 / 20"));
  assert.ok(defeat.resClass.includes("lose"));
  assert.equal(defeat.doneNodes, 16);
  assert.ok(defeat.recordText.includes("出击 3 次") && defeat.recordText.includes("归航 1 次"));

  // 6) 胜利后重开重置结算；返回标题恢复标题页
  await page.click("#exp-restart");
  await page.waitForTimeout(100);
  const resetAfter = await page.evaluate(() => { const e = window.__STARBLADE_EXPEDITION__; return { node: e.run.nodeNumber, active: e.run.active, finished: e.run.finished, resultHidden: document.getElementById("exp-result").classList.contains("hidden") }; });
  assert.deepEqual(resetAfter, { node: 1, active: true, finished: false, resultHidden: true });
  await page.click("#exp-close");
  await page.waitForTimeout(180);
  const closed = await page.evaluate(() => ({
    overlayHidden: document.getElementById("expedition-overlay").classList.contains("hidden"),
    titleVisible: !document.getElementById("title-overlay").classList.contains("hidden"),
    armoryHidden: document.getElementById("armory-overlay").classList.contains("hidden"),
    mode: window.__STARBLADE__.mode,
    metaShards: window.__STARBLADE__.meta.data.shards || 0,
  }));
  assert.equal(closed.overlayHidden, true); assert.equal(closed.titleVisible, true); assert.equal(closed.armoryHidden, true); assert.equal(closed.mode, "title");
  assert.equal(closed.metaShards, shardsBefore + 198, "归航奖励未保留在 meta 星尘中");

  // 7) 1920×1080 布局与滚动溢出
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.click("#btn-armory");
  await page.waitForTimeout(120);
  await page.click("#btn-expedition");
  await page.waitForTimeout(160);
  const fit1080 = await page.evaluate(() => {
    const ov = document.getElementById("expedition-overlay");
    const modal = ov.querySelector(".exp-modal").getBoundingClientRect();
    const btns = [...ov.querySelectorAll("[data-exp-action]")].map(b => b.getBoundingClientRect());
    return {
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      btnsInView: btns.every(r => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight),
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.ok(fit1080.modal.l >= 0 && fit1080.modal.t >= 0 && fit1080.modal.r <= 1920 && fit1080.modal.b <= 1080, `1920×1080 远征弹层超出视口：${JSON.stringify(fit1080.modal)}`);
  assert.equal(fit1080.btnsInView, true);
  assert.ok(fit1080.overflow.sw <= fit1080.overflow.iw && fit1080.overflow.sh <= fit1080.overflow.ih);
  await page.click("#exp-close");
  await page.waitForTimeout(120);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    mode: { nodes: E.EXPEDITION_NODES, startSupplies: E.EXPEDITION_START_SUPPLIES, startVigor: E.EXPEDITION_START_VIGOR, actions: E.EXPEDITION_ACTION_IDS },
    pure: { allPress: { victory: allPress.result.victory, reason: allPress.result.reason, nodes: allPress.result.nodesCleared }, allRest: { victory: allRest.result.victory, reason: allRest.result.reason }, allScav: { victory: allScav.result.victory, reason: allScav.result.reason, nodes: allScav.result.nodesCleared }, win: { victory: win.result.victory, nodes: win.result.nodesCleared, supplies: win.result.supplies, vigor: win.result.vigor, shards: win.result.shards, relics: win.result.relics, bonus: win.result.bonus, shardTotal: win.result.shardTotal } },
    ui: { initialModal: initial.modal, afterScav, afterRest, afterPress, victory: { result: victory.result, saved: victory.saved, shardsAdded: victory.shardsAfter - victory.shardsBefore, doneNodes: victory.doneNodes, modalFit: victory.modalFit }, defeat: { result: defeat.result, saved: defeat.saved, doneNodes: defeat.doneNodes }, fit1080 },
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0161 远征模式检查通过");
} finally {
  await browser?.close();
  server.kill();
}
