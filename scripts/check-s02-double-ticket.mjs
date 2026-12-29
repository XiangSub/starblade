// V0167 双倍挑战券检查：每日三张、指定一局奖励翻倍（星尘/远征建材）、该局热度+3、持久化与界面。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-double-ticket.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const D = await import("../src/double-ticket.js");
assert.equal(D.DOUBLE_TICKET_SAVE_KEY, "starblade_double_tickets_v1");
assert.equal(D.DAILY_TICKETS, 3); assert.equal(D.TICKET_REWARD_MULT, 2); assert.equal(D.TICKET_HEAT_BONUS, 3);
assert.equal(D.localDayKey(new Date(2026, 11, 27, 10, 30)), "2026-12-27");
assert.equal(D.localDayKey(new Date(2026, 0, 5, 23, 59)), "2026-01-05");

// 纯数据：每日刷新、指定/取消、消耗、结算
{
  const day1 = "2026-12-27", day2 = "2026-12-28";
  const d = D.createTicketData(null, day1);
  assert.deepEqual(d, { date: day1, remaining: 3, usedToday: 0, totalUsed: 0, armed: false, lastResult: null, updatedAt: 0 });
  assert.deepEqual(D.canArmTicket(d, day1), { ok: true, remaining: 3, label: "指定下一局" });
  const a1 = D.armTicket(d, day1);
  assert.equal(a1.ok, true); assert.equal(d.armed, true); assert.equal(d.remaining, 3);
  assert.equal(D.armTicket(d, day1).reason, "armed");
  assert.equal(D.consumeTicketForRun(d, day1, "run").ok, true, "已指定可以消耗");
}
{
  const day1 = "2026-12-27", day2 = "2026-12-28";
  const d = D.createTicketData(null, day1);
  const arm = D.armTicket(d, day1);
  assert.equal(arm.ok, true); assert.equal(arm.rewardMultiplier, 2); assert.equal(arm.heatBonus, 3);
  assert.equal(d.armed, true); assert.equal(d.remaining, 3, "指定时不立即扣券");
  const abortCancel = D.cancelArmTicket(d);
  assert.equal(abortCancel.ok, true); assert.equal(d.armed, false); assert.equal(d.remaining, 3, "取消指定不消耗券");
  assert.equal(D.cancelArmTicket(d).ok, false);
  assert.equal(D.consumeTicketForRun(d, day1, "run").ok, false, "取消指定后不能消耗");
  D.armTicket(d, day1);
  const c1 = D.consumeTicketForRun(d, day1, "run");
  assert.equal(c1.ok, true); assert.equal(c1.ticketNo, 1); assert.equal(c1.remaining, 2); assert.equal(c1.rewardMultiplier, 2); assert.equal(c1.heatBonus, 3);
  assert.equal(d.armed, false); assert.equal(d.remaining, 2); assert.equal(d.usedToday, 1); assert.equal(d.totalUsed, 1);
  assert.equal(D.consumeTicketForRun(d, day1, "run").ok, false, "未再指定不能继续消耗");
  D.armTicket(d, day1); const c2 = D.consumeTicketForRun(d, day1, "expedition");
  assert.equal(c2.ok, true); assert.equal(c2.kind, "expedition"); assert.equal(d.remaining, 1); assert.equal(d.usedToday, 2); assert.equal(d.totalUsed, 2);
  D.armTicket(d, day1); const c3 = D.consumeTicketForRun(d, day1, "run");
  assert.equal(c3.ok, true); assert.equal(d.remaining, 0); assert.equal(d.usedToday, 3); assert.equal(d.totalUsed, 3);
  const empty = D.armTicket(d, day1);
  assert.equal(empty.ok, false); assert.equal(empty.reason, "empty");
  const fin = D.finishTicketRun(d, { kind: "run", victory: true, shardsBase: 30, shardsBonus: 30, shardTotal: 60, score: 1234, stage: "STAGE 10/10" });
  assert.equal(fin.ok, true);
  assert.equal(d.lastResult.kind, "run"); assert.equal(d.lastResult.victory, true); assert.equal(d.lastResult.shardsBase, 30); assert.equal(d.lastResult.shardsBonus, 30); assert.equal(d.lastResult.shardTotal, 60); assert.equal(d.lastResult.rewardMultiplier, 2); assert.equal(d.lastResult.heatBonus, 3); assert.equal(d.lastResult.score, 1234); assert.equal(d.lastResult.stage, "STAGE 10/10");
  // 跨天刷新：每日重新 3 张，清空今日已用与指定，保留累计与上次记录
  assert.equal(D.refreshTicketDay(d, day1), false);
  assert.equal(D.refreshTicketDay(d, day2), true);
  assert.equal(d.date, day2); assert.equal(d.remaining, 3); assert.equal(d.usedToday, 0); assert.equal(d.armed, false);
  assert.equal(d.totalUsed, 3); assert.equal(d.lastResult.shardTotal, 60);
  // createTicketData 跨天也重置
  const rolled = D.createTicketData({ date: day1, remaining: 0, usedToday: 3, totalUsed: 7, armed: true, lastResult: { kind: "expedition", victory: false, shardsBase: 0, shardsBonus: 0, shardTotal: 0, nodesCleared: 12 } }, day2);
  assert.equal(rolled.date, day2); assert.equal(rolled.remaining, 3); assert.equal(rolled.usedToday, 0); assert.equal(rolled.armed, false); assert.equal(rolled.totalUsed, 7);
  assert.equal(rolled.lastResult.kind, "expedition"); assert.equal(rolled.lastResult.nodesCleared, 12);
  // 清洗范围
  const clean = D.createTicketData({ date: day1, remaining: 99, usedToday: -2, totalUsed: -5, armed: "yes", lastResult: { kind: "weird", victory: 1, shardsBase: -3 } }, day1);
  assert.equal(clean.remaining, 3); assert.equal(clean.usedToday, 0); assert.equal(clean.totalUsed, 0); assert.equal(clean.armed, true); assert.equal(clean.lastResult.kind, "run"); assert.equal(clean.lastResult.shardsBase, 0);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14611 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_DOUBLE_TICKET__ && window.__STARBLADE_HEAT__ && window.__STARBLADE_STRONGHOLD__ && window.__STARBLADE_EXPEDITION__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; for (const k of ["starblade_double_tickets_v1", "starblade_heat_v1", "starblade_stronghold_v1", "starblade_expedition_v1", "starblade_showroom_v1", "starblade_crafting_v1", "starblade_fishing_v1", "starblade_adventures_v1"]) localStorage.removeItem(k); window.__STARBLADE_HEAT__.data = { ranks: {}, bestCleared: 0 }; window.__STARBLADE_HEAT__._tempHeatBonus = 0; window.__STARBLADE_HEAT__.save(); });
  await page.waitForTimeout(300);

  // 1) 据点→双倍挑战券：初始 3 张与 1280×720 布局
  await page.click("#btn-armory");
  await page.waitForTimeout(110);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(110);
  assert.equal(await page.locator("#sh-open-double").count(), 1, "据点缺少双倍挑战券入口");
  await page.click("#sh-open-double");
  await page.waitForTimeout(130);
  const initial = await page.evaluate(() => {
    const ov = document.getElementById("double-overlay");
    const modal = ov.querySelector(".dt-modal").getBoundingClientRect();
    return {
      open: !ov.classList.contains("hidden"),
      strongholdHidden: document.getElementById("stronghold-overlay").classList.contains("hidden"),
      armoryHidden: document.getElementById("armory-overlay").classList.contains("hidden"),
      titleHidden: document.getElementById("title-overlay").classList.contains("hidden"),
      remaining: document.getElementById("double-remaining").textContent,
      used: document.getElementById("double-used-today").textContent,
      tickets: [...ov.querySelectorAll("[data-double-ticket]")].map(e => ({ n: e.dataset.doubleTicket, remaining: e.classList.contains("remaining"), reserved: e.classList.contains("reserved"), text: e.textContent.replace(/\s+/g, " ").trim() })),
      state: document.getElementById("double-state").textContent,
      arm: { text: document.getElementById("double-arm").textContent, disabled: document.getElementById("double-arm").disabled },
      cancelShown: getComputedStyle(document.getElementById("double-cancel")).display !== "none",
      last: document.getElementById("double-last").textContent,
      hudShown: document.getElementById("double-hud").classList.contains("show"),
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(initial.open, true); assert.equal(initial.strongholdHidden, true); assert.equal(initial.armoryHidden, true); assert.equal(initial.titleHidden, true);
  assert.equal(initial.remaining, "3 / 3"); assert.equal(initial.used, "0");
  assert.equal(initial.tickets.length, 3); assert.ok(initial.tickets.every(t => t.remaining && !t.reserved && t.text.includes("可用")));
  assert.ok(initial.state.includes("尚未指定"));
  assert.equal(initial.arm.disabled, false); assert.ok(initial.arm.text.includes("指定下一局")); assert.equal(initial.cancelShown, false);
  assert.ok(initial.last.includes("尚无记录"));
  assert.equal(initial.hudShown, false);
  assert.ok(initial.modal.l >= 0 && initial.modal.t >= 0 && initial.modal.r <= 1280 && initial.modal.b <= 720, `1280×720 双倍挑战券弹层超出视口：${JSON.stringify(initial.modal)}`);
  assert.ok(initial.overflow.sw <= initial.overflow.iw && initial.overflow.sh <= initial.overflow.ih, "双倍挑战券弹层导致页面溢出");
  assert.equal(initial.buttonsInView, true);
  await page.click("#double-close-btn");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("double-overlay").classList.contains("hidden") && !document.getElementById("stronghold-overlay").classList.contains("hidden")), true, "关闭双倍挑战券未返回据点");
  await page.click("#sh-open-double");
  await page.waitForTimeout(70);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("double-overlay").classList.contains("hidden") && !document.getElementById("stronghold-overlay").classList.contains("hidden")), true, "Esc 关闭双倍挑战券未返回据点");

  // 2) 指定/取消/再指定
  await page.click("#sh-open-double");
  await page.waitForTimeout(70);
  await page.click("#double-arm");
  await page.waitForTimeout(70);
  const armed = await page.evaluate(() => {
    const d = window.__STARBLADE_DOUBLE_TICKET__.store.data;
    const ov = document.getElementById("double-overlay");
    return {
      armed: d.armed, remaining: d.remaining, usedToday: d.usedToday,
      remainingText: document.getElementById("double-remaining").textContent,
      state: document.getElementById("double-state").textContent,
      arm: { text: document.getElementById("double-arm").textContent, disabled: document.getElementById("double-arm").disabled },
      cancelShown: getComputedStyle(document.getElementById("double-cancel")).display !== "none",
      reserved: ov.querySelectorAll(".dt-ticket.reserved").length,
      hud: { shown: document.getElementById("double-hud").classList.contains("show"), text: document.getElementById("double-hud").textContent },
      saved: JSON.parse(localStorage.getItem("starblade_double_tickets_v1") || "{}").armed,
    };
  });
  assert.equal(armed.armed, true); assert.equal(armed.remaining, 3, "指定时不应立即扣券"); assert.equal(armed.usedToday, 0);
  assert.equal(armed.remainingText, "3 / 3");
  assert.ok(armed.state.includes("已指定下一局") && armed.state.includes("热度 +3"));
  assert.equal(armed.arm.disabled, true); assert.ok(armed.arm.text.includes("已指定")); assert.equal(armed.cancelShown, true);
  assert.equal(armed.reserved, 1);
  assert.equal(armed.hud.shown, true); assert.ok(armed.hud.text.includes("双倍挑战券已指定下一局"));
  assert.equal(armed.saved, true);
  await page.click("#double-cancel");
  await page.waitForTimeout(70);
  const canceled = await page.evaluate(() => {
    const m = window.__STARBLADE_DOUBLE_TICKET__;
    return { armed: m.store.data.armed, remaining: m.store.data.remaining, state: document.getElementById("double-state").textContent, cancelShown: getComputedStyle(document.getElementById("double-cancel")).display !== "none", armDisabled: document.getElementById("double-arm").disabled, hudShown: document.getElementById("double-hud").classList.contains("show"), saved: JSON.parse(localStorage.getItem("starblade_double_tickets_v1") || "{}").armed };
  });
  assert.equal(canceled.armed, false); assert.equal(canceled.remaining, 3); assert.ok(canceled.state.includes("尚未指定")); assert.equal(canceled.cancelShown, false); assert.equal(canceled.armDisabled, false); assert.equal(canceled.hudShown, false); assert.equal(canceled.saved, false);
  await page.click("#double-arm");
  await page.waitForTimeout(60);
  await page.click("#double-close-btn");
  await page.waitForTimeout(100);

  // 3) 指定一局战役/试炼：开局消耗 1 张，星尘奖励 ×2，热度 +3
  const runTest = await page.evaluate(() => {
    const g = window.__STARBLADE__, dt = window.__STARBLADE_DOUBLE_TICKET__, heat = window.__STARBLADE_HEAT__;
    // 先解锁深渊热度并配置基础热度 2 级（enemy_hp x2），验证 +3 后总热度 5
    g.meta.data.clears = 1;
    heat.data.ranks = { enemy_hp: 2 }; heat._tempHeatBonus = 0; heat.save();
    const baseHeat = heat.getTotalHeat();
    const shardsBefore = g.meta.data.shards;
    g.startRun(false, false, "campaign", 12345);
    const afterStart = {
      mode: g.mode, remaining: dt.store.data.remaining, usedToday: dt.store.data.usedToday, totalUsed: dt.store.data.totalUsed, armed: dt.store.data.armed,
      activeKind: dt.activeRun?.kind || null, activeRunKind: dt.activeRun?.runKind || null,
      heatTotal: heat.getTotalHeat(), heatTemp: heat.getTemporaryHeat(), heatBase: heat.getBaseHeat(),
      heatHudShown: document.getElementById("sbht-hud").classList.contains("show"),
      heatHudText: document.getElementById("sbht-hud").textContent,
      hudShown: document.getElementById("double-hud").classList.contains("show"),
      hudText: document.getElementById("double-hud").textContent,
      savedRemaining: JSON.parse(localStorage.getItem("starblade_double_tickets_v1") || "{}").remaining,
    };
    // 模拟游戏内两笔星尘奖励（游戏代码习惯同时加 runShards 与 meta.addShards）
    g.runShards += 10; g.meta.addShards(10);
    g.runShards += 5; g.meta.addShards(5);
    const afterShards = {
      metaDelta: g.meta.data.shards - shardsBefore,
      runShards: g.runShards,
      activeBase: dt.activeRun?.shardsBase, activeBonus: dt.activeRun?.shardsBonus,
    };
    const sum = g._buildSummary();
    g.ui.showEnd(true, sum);
    const endText = document.getElementById("end-stats").textContent.replace(/\s+/g, " ");
    const afterEnd = {
      activeRun: dt.activeRun,
      heatTotal: heat.getTotalHeat(), heatTemp: heat.getTemporaryHeat(),
      remaining: dt.store.data.remaining, usedToday: dt.store.data.usedToday, totalUsed: dt.store.data.totalUsed,
      hudShown: document.getElementById("double-hud").classList.contains("show"),
      lastResult: { ...(dt.store.data.lastResult || {}) },
      savedLast: { ...(JSON.parse(localStorage.getItem("starblade_double_tickets_v1") || "{}").lastResult || {}) },
      toastText: document.getElementById("toast-stack").textContent,
    };
    g.returnToTitle();
    const afterTitle = { mode: g.mode, activeRun: dt.activeRun, heatTemp: heat.getTemporaryHeat(), heatTotal: heat.getTotalHeat() };
    // 未指定时开局不应翻倍或消耗
    const beforePlain = g.meta.data.shards;
    g.startRun(false, false, "campaign", 12345);
    g.runShards += 10; g.meta.addShards(10);
    const plainDelta = g.meta.data.shards - beforePlain;
    g.ui.showEnd(false, g._buildSummary());
    g.returnToTitle();
    return { baseHeat, afterStart, afterShards, endText, afterEnd, afterTitle, plain: { delta: plainDelta, remaining: dt.store.data.remaining, activeRun: dt.activeRun, heatTemp: heat.getTemporaryHeat() }, shardsBefore };
  });
  assert.equal(runTest.baseHeat, 2);
  assert.equal(runTest.afterStart.mode, "playing");
  assert.equal(runTest.afterStart.remaining, 2, "开局应消耗 1 张挑战券"); assert.equal(runTest.afterStart.usedToday, 1); assert.equal(runTest.afterStart.totalUsed, 1); assert.equal(runTest.afterStart.armed, false);
  assert.equal(runTest.afterStart.savedRemaining, 2);
  assert.equal(runTest.afterStart.activeKind, "run"); assert.equal(runTest.afterStart.activeRunKind, "campaign");
  assert.equal(runTest.afterStart.heatBase, 2); assert.equal(runTest.afterStart.heatTemp, 3); assert.equal(runTest.afterStart.heatTotal, 5, "指定局热度应加三（2→5）");
  assert.equal(runTest.afterStart.heatHudShown, true); assert.ok(runTest.afterStart.heatHudText.includes("5/40 级") && runTest.afterStart.heatHudText.includes("挑战券+3"));
  assert.equal(runTest.afterStart.hudShown, true); assert.ok(runTest.afterStart.hudText.includes("星尘 ×2") && runTest.afterStart.hudText.includes("热度 +3"));
  assert.equal(runTest.afterShards.metaDelta, 30, "指定局星尘奖励应翻倍（10+5 → 30）");
  assert.equal(runTest.afterShards.runShards, 30, "本局收获显示也应翻倍");
  assert.equal(runTest.afterShards.activeBase, 15); assert.equal(runTest.afterShards.activeBonus, 15);
  assert.ok(runTest.endText.includes("+30"), `结算界面应显示翻倍星尘：${runTest.endText}`);
  assert.equal(runTest.afterEnd.activeRun, null);
  assert.equal(runTest.afterEnd.heatTemp, 0); assert.equal(runTest.afterEnd.heatTotal, 2, "结算后临时热度应清零回到基础热度 2");
  assert.equal(runTest.afterEnd.remaining, 2); assert.equal(runTest.afterEnd.usedToday, 1); assert.equal(runTest.afterEnd.totalUsed, 1);
  assert.equal(runTest.afterEnd.hudShown, false);
  assert.equal(runTest.afterEnd.lastResult.kind, "run"); assert.equal(runTest.afterEnd.lastResult.victory, true); assert.equal(runTest.afterEnd.lastResult.shardsBase, 15); assert.equal(runTest.afterEnd.lastResult.shardsBonus, 15); assert.equal(runTest.afterEnd.lastResult.shardTotal, 30); assert.equal(runTest.afterEnd.lastResult.rewardMultiplier, 2); assert.equal(runTest.afterEnd.lastResult.heatBonus, 3);
  assert.deepEqual(runTest.afterEnd.savedLast, runTest.afterEnd.lastResult);
  assert.ok(runTest.afterEnd.toastText.includes("双倍挑战券结算") || runTest.afterEnd.toastText.includes("双倍挑战券"));
  assert.equal(runTest.afterTitle.mode, "title"); assert.equal(runTest.afterTitle.activeRun, null); assert.equal(runTest.afterTitle.heatTemp, 0); assert.equal(runTest.afterTitle.heatTotal, 2);
  assert.equal(runTest.plain.delta, 10, "未指定时不应翻倍"); assert.equal(runTest.plain.remaining, 2); assert.equal(runTest.plain.activeRun, null); assert.equal(runTest.plain.heatTemp, 0);

  // 4) 指定远征：星尘与建材 ×2、热度 +3、结果 UI 展示
  const expTest = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__, dt = window.__STARBLADE_DOUBLE_TICKET__, sh = window.__STARBLADE_STRONGHOLD__, heat = window.__STARBLADE_HEAT__, g = window.__STARBLADE__;
    const arm = dt.arm();
    const before = { shards: g.meta.data.shards, materials: sh.store.data.materials, remaining: dt.store.data.remaining, usedToday: dt.store.data.usedToday };
    exp.start(20261227);
    const afterStart = { remaining: dt.store.data.remaining, usedToday: dt.store.data.usedToday, totalUsed: dt.store.data.totalUsed, activeKind: dt.activeRun?.kind || null, heatTemp: heat.getTemporaryHeat(), heatTotal: heat.getTotalHeat(), hudText: document.getElementById("double-hud").textContent, hudShown: document.getElementById("double-hud").classList.contains("show") };
    let guard = 0;
    while (exp.run.active && guard++ < 60) {
      const r = exp.run, n = r.node;
      let act = r.vigor <= 55 ? "rest" : (n?.type === "cache" || n?.type === "shrine") ? "scavenge" : r.supplies <= 11 ? "scavenge" : (r.supplies <= 13 && r.vigor > 70) ? "scavenge" : "press";
      if (!r.canAct(act).ok) act = r.canAct("press").ok ? "press" : "rest";
      exp.act(act);
    }
    const r = exp.run.result;
    return {
      armOk: arm.ok, before, afterStart,
      result: { victory: r.victory, baseShardTotal: r.baseShardTotal, shardTotal: r.shardTotal, heatBonus: r.heatBonus, rewardMultiplier: r.rewardMultiplier, doubleTicket: r.doubleTicket, doubleFlag: r.doubleTicket },
      resultText: document.getElementById("exp-result").textContent.replace(/\s+/g, " "),
      metaDelta: g.meta.data.shards - before.shards,
      materialsDelta: sh.store.data.materials - before.materials,
      lastReward: { ...(sh.store.data.lastReward || {}) },
      expLast: { ...(exp.store.data.lastResult || {}) },
      totalShards: exp.store.data.totalShards,
      after: { activeRun: dt.activeRun, heatTemp: heat.getTemporaryHeat(), heatTotal: heat.getTotalHeat(), remaining: dt.store.data.remaining, usedToday: dt.store.data.usedToday, totalUsed: dt.store.data.totalUsed, hudShown: document.getElementById("double-hud").classList.contains("show"), lastResult: { ...(dt.store.data.lastResult || {}) } },
    };
  });
  assert.equal(expTest.armOk, true); assert.equal(expTest.before.remaining, 2);
  assert.equal(expTest.afterStart.remaining, 1, "远征开局应消耗第 2 张挑战券"); assert.equal(expTest.afterStart.usedToday, 2); assert.equal(expTest.afterStart.totalUsed, 2);
  assert.equal(expTest.afterStart.activeKind, "expedition");
  assert.equal(expTest.afterStart.heatTemp, 3); assert.equal(expTest.afterStart.heatTotal, 5);
  assert.equal(expTest.afterStart.hudShown, true); assert.ok(expTest.afterStart.hudText.includes("远征奖励 ×2") && expTest.afterStart.hudText.includes("热度 +3"));
  assert.equal(expTest.result.victory, true); assert.equal(expTest.result.baseShardTotal, 198, "基础远征星尘应为 198");
  assert.equal(expTest.result.shardTotal, 396, "双倍挑战券下远征星尘应为 396"); assert.equal(expTest.result.rewardMultiplier, 2); assert.equal(expTest.result.heatBonus, 3); assert.equal(expTest.result.doubleTicket, true);
  assert.equal(expTest.metaDelta, 396, "远征星尘应翻倍到账");
  assert.equal(expTest.materialsDelta, 78, "远征建材 39→78 应翻倍");
  assert.equal(expTest.lastReward.materials, 78); assert.equal(expTest.expLast.shardTotal, 396); assert.equal(expTest.totalShards, 396);
  assert.ok(expTest.resultText.includes("双倍挑战券生效") && expTest.resultText.includes("396") && expTest.resultText.includes("原 198") && expTest.resultText.includes("热度 +3"), `远征结果未显示双倍券信息：${expTest.resultText}`);
  assert.equal(expTest.after.activeRun, null); assert.equal(expTest.after.heatTemp, 0); assert.equal(expTest.after.heatTotal, 2);
  assert.equal(expTest.after.remaining, 1); assert.equal(expTest.after.usedToday, 2); assert.equal(expTest.after.totalUsed, 2);
  assert.equal(expTest.after.hudShown, false);
  assert.equal(expTest.after.lastResult.kind, "expedition"); assert.equal(expTest.after.lastResult.victory, true); assert.equal(expTest.after.lastResult.shardsBase, 198); assert.equal(expTest.after.lastResult.shardsBonus, 198); assert.equal(expTest.after.lastResult.shardTotal, 396); assert.equal(expTest.after.lastResult.nodesCleared, 20); assert.equal(expTest.after.lastResult.heatBonus, 3);
  // 第三张：指定一次失败远征（全程赶路），验证券耗尽、建材仍翻倍
  const third = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__, dt = window.__STARBLADE_DOUBLE_TICKET__, sh = window.__STARBLADE_STRONGHOLD__, heat = window.__STARBLADE_HEAT__;
    dt.arm();
    const beforeMat = sh.store.data.materials;
    exp.start(1);
    let guard = 0;
    while (exp.run.active && guard++ < 30) exp.act("press");
    const r = exp.run.result;
    return { result: { victory: r.victory, nodesCleared: r.nodesCleared, base: r.baseShardTotal, total: r.shardTotal, mult: r.rewardMultiplier, heatBonus: r.heatBonus }, materialsDelta: sh.store.data.materials - beforeMat, remaining: dt.store.data.remaining, usedToday: dt.store.data.usedToday, totalUsed: dt.store.data.totalUsed, armed: dt.store.data.armed, activeRun: dt.activeRun, heatTemp: heat.getTemporaryHeat(), lastResult: { ...(dt.store.data.lastResult || {}) } };
  });
  assert.equal(third.result.victory, false); assert.equal(third.result.nodesCleared, 16); assert.equal(third.result.base, 0); assert.equal(third.result.total, 0); assert.equal(third.result.mult, 2); assert.equal(third.result.heatBonus, 3);
  assert.equal(third.materialsDelta, 32, "失败远征节点建材 16→32 应翻倍（券仍生效）");
  assert.equal(third.remaining, 0); assert.equal(third.usedToday, 3); assert.equal(third.totalUsed, 3); assert.equal(third.armed, false); assert.equal(third.activeRun, null); assert.equal(third.heatTemp, 0);
  assert.equal(third.lastResult.kind, "expedition"); assert.equal(third.lastResult.victory, false); assert.equal(third.lastResult.shardsBase, 0); assert.equal(third.lastResult.shardsBonus, 0); assert.equal(third.lastResult.heatBonus, 3);

  // 5) 券耗尽 UI + 跨天刷新 + 1920×1080 布局
  await page.click("#sh-open-double");
  await page.waitForTimeout(120);
  const emptyUI = await page.evaluate(() => {
    const ov = document.getElementById("double-overlay");
    const modal = ov.querySelector(".dt-modal").getBoundingClientRect();
    return {
      remaining: document.getElementById("double-remaining").textContent, used: document.getElementById("double-used-today").textContent,
      ticketsRemaining: ov.querySelectorAll(".dt-ticket.remaining").length,
      state: document.getElementById("double-state").textContent,
      arm: { text: document.getElementById("double-arm").textContent, disabled: document.getElementById("double-arm").disabled },
      last: document.getElementById("double-last").textContent,
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(emptyUI.remaining, "0 / 3"); assert.equal(emptyUI.used, "3"); assert.equal(emptyUI.ticketsRemaining, 0);
  assert.ok(emptyUI.state.includes("今日三张挑战券已用完")); assert.equal(emptyUI.arm.disabled, true); assert.ok(emptyUI.arm.text.includes("已用完"));
  assert.ok(emptyUI.last.includes("远征") && emptyUI.last.includes("星尘 +0") && emptyUI.last.includes("热度 +3"));
  assert.ok(emptyUI.modal.l >= 0 && emptyUI.modal.t >= 0 && emptyUI.modal.r <= 1280 && emptyUI.modal.b <= 720, `券耗尽弹层超出 1280×720：${JSON.stringify(emptyUI.modal)}`);
  assert.ok(emptyUI.overflow.sw <= emptyUI.overflow.iw && emptyUI.overflow.sh <= emptyUI.overflow.ih);
  assert.equal(emptyUI.buttonsInView, true);
  const dailyReset = await page.evaluate(() => {
    const dt = window.__STARBLADE_DOUBLE_TICKET__;
    dt.store.data.date = "2000-01-01"; dt.store.data.remaining = 0; dt.store.data.usedToday = 3; dt.store.data.armed = true; dt.store.save();
    const changed = dt.syncDaily();
    return { date: dt.store.data.date, remaining: dt.store.data.remaining, usedToday: dt.store.data.usedToday, totalUsed: dt.store.data.totalUsed, armed: dt.store.data.armed, changed, today: new Date().toISOString().slice(0, 10) };
  });
  assert.equal(dailyReset.remaining, 3, "跨天应刷新为三张"); assert.equal(dailyReset.usedToday, 0); assert.equal(dailyReset.totalUsed, 3); assert.equal(dailyReset.armed, false); assert.equal(dailyReset.changed, true);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(dailyReset.date) && dailyReset.date !== "2000-01-01");
  // 恢复今日日期并校验 UI 刷新
  const backToday = await page.evaluate(() => {
    const dt = window.__STARBLADE_DOUBLE_TICKET__;
    dt.store.data.date = "2000-01-01"; dt.store.data.remaining = 0; dt.store.data.usedToday = 3; dt.store.syncDaily();
    dt.render();
    return { remaining: dt.store.data.remaining, usedToday: dt.store.data.usedToday, totalUsed: dt.store.data.totalUsed, uiRemaining: document.getElementById("double-remaining").textContent, uiUsed: document.getElementById("double-used-today").textContent, armDisabled: document.getElementById("double-arm").disabled };
  });
  assert.equal(backToday.remaining, 3); assert.equal(backToday.usedToday, 0); assert.equal(backToday.totalUsed, 3);
  assert.equal(backToday.uiRemaining, "3 / 3"); assert.equal(backToday.uiUsed, "0"); assert.equal(backToday.armDisabled, false);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(80);
  const fit1080 = await page.evaluate(() => {
    const ov = document.getElementById("double-overlay");
    const modal = ov.querySelector(".dt-modal").getBoundingClientRect();
    return {
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      tickets: ov.querySelectorAll("[data-double-ticket]").length,
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }),
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.equal(fit1080.tickets, 3);
  assert.ok(fit1080.modal.l >= 0 && fit1080.modal.t >= 0 && fit1080.modal.r <= 1920 && fit1080.modal.b <= 1080, `1920×1080 双倍挑战券弹层超出视口：${JSON.stringify(fit1080.modal)}`);
  assert.equal(fit1080.buttonsInView, true);
  assert.ok(fit1080.overflow.sw <= fit1080.overflow.iw && fit1080.overflow.sh <= fit1080.overflow.ih);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("double-overlay").classList.contains("hidden") && !document.getElementById("stronghold-overlay").classList.contains("hidden")), true, "Esc 关闭双倍挑战券未返回据点");
  // 刷新后今日剩余 3 张与累计次数持久化
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_DOUBLE_TICKET__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(280);
  const persisted = await page.evaluate(() => {
    const d = window.__STARBLADE_DOUBLE_TICKET__.store.data;
    return { remaining: d.remaining, usedToday: d.usedToday, totalUsed: d.totalUsed, armed: d.armed, lastKind: d.lastResult?.kind, lastShards: d.lastResult?.shardTotal, lastHeat: d.lastResult?.heatBonus };
  });
  assert.equal(persisted.remaining, 3); assert.equal(persisted.usedToday, 0); assert.equal(persisted.totalUsed, 3); assert.equal(persisted.armed, false);
  assert.equal(persisted.lastKind, "expedition"); assert.equal(persisted.lastShards, 0); assert.equal(persisted.lastHeat, 3);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    initial: { remaining: initial.remaining, tickets: initial.tickets, modal: initial.modal },
    armed, canceled,
    runTest: { afterStart: runTest.afterStart, afterShards: runTest.afterShards, afterEnd: { heatTotal: runTest.afterEnd.heatTotal, remaining: runTest.afterEnd.remaining, lastResult: runTest.afterEnd.lastResult }, plain: runTest.plain },
    expTest: { afterStart: expTest.afterStart, result: expTest.result, metaDelta: expTest.metaDelta, materialsDelta: expTest.materialsDelta, resultText: expTest.resultText, after: expTest.after },
    third, emptyUI, dailyReset, backToday, fit1080, persisted,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0167 双倍挑战券检查通过");
} finally {
  await browser?.close();
  server.kill();
}
