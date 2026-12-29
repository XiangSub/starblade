// V0162 据点建造检查：工坊/医疗舱/雷达站各三级，远征产出建材、永久加成生效、持久化与 UI。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-stronghold.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const S = await import("../src/stronghold.js");
const { ExpeditionRun } = await import("../src/expedition.js");
assert.equal(S.STRONGHOLD_MAX_LEVEL, 3);
assert.equal(S.STRONGHOLD_SAVE_KEY, "starblade_stronghold_v1");
assert.deepEqual(S.STRONGHOLD_BUILDINGS.map(b => b.id), ["workshop", "medbay", "radar"]);
assert.deepEqual(S.STRONGHOLD_BUILDINGS.map(b => b.name), ["工坊", "医疗舱", "雷达站"]);
for (const b of S.STRONGHOLD_BUILDINGS) {
  assert.equal(b.levels.length, 3, `${b.id} 应有三级`);
  assert.deepEqual(b.levels.map(l => l.cost), [12, 28, 55]);
  assert.deepEqual(b.levels.map(l => l.level), [1, 2, 3]);
  for (const l of b.levels) assert.ok(l.name && l.desc && l.effect, `${b.id} Lv${l.level} 配置不完整`);
}

// 纯数据与升级规则
{
  const d = S.createStrongholdData(null);
  assert.deepEqual(d.levels, { workshop: 0, medbay: 0, radar: 0 });
  assert.equal(d.materials, 0); assert.equal(d.totalUpgrades, 0);
  const fail = S.canUpgradeStronghold(d, "workshop");
  assert.equal(fail.ok, false); assert.equal(fail.reason, "materials"); assert.equal(fail.cost, 12); assert.equal(fail.need, 12);
  const bad = S.upgradeStronghold(d, "workshop");
  assert.equal(bad.ok, false); assert.equal(bad.reason, "materials");
  assert.equal(d.levels.workshop, 0); assert.equal(d.materials, 0);
  assert.equal(S.canUpgradeStronghold(d, "unknown").ok, false);
  d.materials = 12;
  const up1 = S.upgradeStronghold(d, "workshop");
  assert.equal(up1.ok, true); assert.equal(up1.level, 1); assert.equal(up1.cost, 12); assert.equal(d.materials, 0); assert.equal(d.levels.workshop, 1); assert.equal(d.totalUpgrades, 1);
  const up2fail = S.upgradeStronghold(d, "workshop");
  assert.equal(up2fail.ok, false); assert.equal(up2fail.reason, "materials"); assert.equal(up2fail.cost, 28);
  d.materials = 1000;
  assert.equal(S.upgradeStronghold(d, "workshop").level, 2);
  assert.equal(S.upgradeStronghold(d, "workshop").level, 3);
  const maxed = S.upgradeStronghold(d, "workshop");
  assert.equal(maxed.ok, false); assert.equal(maxed.reason, "max");
  assert.equal(d.levels.workshop, 3);
  assert.equal(d.materials, 1000 - 28 - 55);
  assert.equal(d.totalUpgrades, 3);
  // 三级配置组合
  const dAll = S.createStrongholdData({ levels: { workshop: 3, medbay: 3, radar: 3 }, materials: 54, totalUpgrades: 9, expeditions: 1 });
  assert.deepEqual(dAll.levels, { workshop: 3, medbay: 3, radar: 3 });
  assert.equal(dAll.materials, 54); assert.equal(dAll.expeditions, 1);
  const clamped = S.createStrongholdData({ levels: { workshop: 99, medbay: -5, radar: 2.9 }, materials: -3 });
  assert.deepEqual(clamped.levels, { workshop: 3, medbay: 0, radar: 2 });
  assert.equal(clamped.materials, 0);
}

// 加成计算与远征建材
{
  const b0 = S.getStrongholdBonuses({});
  assert.deepEqual(b0, { startSupplies: 0, scavengeFind: 0, restCostReduction: 0, maxVigor: 0, restHeal: 0, dangerReduction: 0, completionBonus: 0, scavengeShard: 0, defeatRetain: 0.5 });
  assert.deepEqual(S.getStrongholdBonuses({ workshop: 1 }), { ...b0, startSupplies: 1 });
  assert.deepEqual(S.getStrongholdBonuses({ workshop: 2 }), { ...b0, startSupplies: 1, scavengeFind: 1 });
  assert.deepEqual(S.getStrongholdBonuses({ workshop: 3 }), { ...b0, startSupplies: 1, scavengeFind: 1, restCostReduction: 1 });
  assert.deepEqual(S.getStrongholdBonuses({ medbay: 1 }), { ...b0, maxVigor: 10 });
  assert.deepEqual(S.getStrongholdBonuses({ medbay: 2 }), { ...b0, maxVigor: 10, restHeal: 6 });
  assert.deepEqual(S.getStrongholdBonuses({ medbay: 3 }), { ...b0, maxVigor: 10, restHeal: 6, dangerReduction: 2 });
  assert.deepEqual(S.getStrongholdBonuses({ radar: 1 }), { ...b0, completionBonus: 25 });
  assert.deepEqual(S.getStrongholdBonuses({ radar: 2 }), { ...b0, completionBonus: 25, scavengeShard: 4 });
  assert.deepEqual(S.getStrongholdBonuses({ radar: 3 }), { ...b0, completionBonus: 25, scavengeShard: 4, defeatRetain: 0.75 });
  assert.deepEqual(S.getStrongholdBonuses({ workshop: 3, medbay: 3, radar: 3 }), { startSupplies: 1, scavengeFind: 1, restCostReduction: 1, maxVigor: 10, restHeal: 6, dangerReduction: 2, completionBonus: 25, scavengeShard: 4, defeatRetain: 0.75 });
  assert.equal(S.materialsForExpedition({ victory: true, nodesCleared: 20, relics: 2 }), 39);
  assert.equal(S.materialsForExpedition({ victory: true, nodesCleared: 20, relics: 0 }), 35);
  assert.equal(S.materialsForExpedition({ victory: false, nodesCleared: 16, relics: 0 }), 16);
  assert.equal(S.materialsForExpedition({ victory: false, nodesCleared: 8, relics: 3 }), 14);
  assert.equal(S.materialsForExpedition(null), 0);
}

// 据点加成接入 ExpeditionRun（同种子对照）
{
  const base = new ExpeditionRun(1);
  const maxB = S.getStrongholdBonuses({ workshop: 3, medbay: 3, radar: 3 });
  const boosted = new ExpeditionRun(1, maxB);
  assert.equal(base.supplies, 16); assert.equal(base.vigor, 100); assert.equal(base.maxVigor, 100); assert.equal(base.actionCost("rest"), 2);
  assert.equal(boosted.supplies, 17, "工坊 Lv1 初始补给应 +1");
  assert.equal(boosted.vigor, 110, "医疗舱 Lv1 初始状态应 110");
  assert.equal(boosted.maxVigor, 110);
  assert.equal(boosted.actionCost("rest"), 1, "工坊 Lv3 休息消耗应 -1");
  const baseSc = new ExpeditionRun(1).act("scavenge");
  const boostSc = new ExpeditionRun(1, maxB).act("scavenge");
  assert.equal(boostSc.suppliesGain, baseSc.suppliesGain + 1, "工坊 Lv2 搜刮补给应 +1");
  assert.equal(boostSc.shardsGain, baseSc.shardsGain + 4, "雷达 Lv2 搜刮星尘应 +4");
  assert.equal(boostSc.vigorDelta, baseSc.vigorDelta + 2, "医疗舱 Lv3 状态损失应 -2（-8→-6）");
  const baseRest = new ExpeditionRun(1); baseRest.vigor = 50;
  const boostRest = new ExpeditionRun(1, { restHeal: 6 }); boostRest.vigor = 50;
  const baseRestOut = baseRest.act("rest");
  const boostRestOut = boostRest.act("rest");
  assert.equal(baseRestOut.vigorDelta, 24);
  assert.equal(boostRestOut.vigorDelta, 30, "医疗舱 Lv2 休息恢复应 +6");
  // 节点危险折损 -2：种子 1 节点 2 遭遇战赶路 7→5
  const baseRoute = new ExpeditionRun(1); baseRoute.act("press"); baseRoute.act("press");
  const boostRoute = new ExpeditionRun(1, maxB); boostRoute.act("press"); boostRoute.act("press");
  assert.equal(baseRoute.vigor, 93, "基础遭遇战赶路应 -7");
  assert.equal(boostRoute.vigor, 110 - 5, "防寒护具后遭遇战赶路应 -5");
  // 归航奖励 +25
  const baseWin = new ExpeditionRun(1); baseWin.nodeIndex = 19; baseWin.nodesCleared = 19; baseWin.supplies = 5; baseWin.vigor = 50; baseWin.shards = 10;
  const baseWinOut = baseWin.act("press");
  const boostWin = new ExpeditionRun(1, { completionBonus: 25 }); boostWin.nodeIndex = 19; boostWin.nodesCleared = 19; boostWin.supplies = 5; boostWin.vigor = 50; boostWin.shards = 10;
  const boostWinOut = boostWin.act("press");
  assert.equal(baseWinOut.result.victory, true); assert.equal(baseWinOut.result.bonus, 60 + 4 * 2);
  assert.equal(boostWinOut.result.bonus, baseWinOut.result.bonus + 25, "雷达 Lv1 归航奖励应 +25");
  assert.equal(boostWinOut.result.shardTotal, baseWinOut.result.shardTotal + 25);
  // 失败保留 75%
  const baseLose = new ExpeditionRun(1); baseLose.nodeIndex = 6; baseLose.nodesCleared = 6; baseLose.supplies = 10; baseLose.vigor = 5; baseLose.shards = 20;
  const baseLoseOut = baseLose.act("press");
  const boostLose = new ExpeditionRun(1, { defeatRetain: 0.75 }); boostLose.nodeIndex = 6; boostLose.nodesCleared = 6; boostLose.supplies = 10; boostLose.vigor = 5; boostLose.shards = 20;
  const boostLoseOut = boostLose.act("press");
  assert.equal(baseLoseOut.result.victory, false);
  assert.equal(baseLoseOut.result.shardTotal, 10);
  assert.equal(boostLoseOut.result.shardTotal, 15, "雷达 Lv3 失败应保留 75% 星尘");
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14661 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_EXPEDITION__ && window.__STARBLADE_STRONGHOLD__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; localStorage.removeItem("starblade_expedition_v1"); });
  await page.waitForTimeout(300);

  // 1) 工坊→据点：初始界面与布局
  await page.click("#btn-armory");
  await page.waitForTimeout(120);
  assert.equal(await page.locator("#btn-stronghold").count(), 1, "工坊缺少据点建造入口");
  await page.click("#btn-stronghold");
  await page.waitForTimeout(140);
  const initial = await page.evaluate(() => {
    const ov = document.getElementById("stronghold-overlay");
    const modal = ov.querySelector(".sh-modal").getBoundingClientRect();
    const cards = [...ov.querySelectorAll("[data-sh-building]")].map(c => ({
      id: c.dataset.shBuilding, name: c.querySelector(".sh-name")?.textContent,
      level: c.querySelector(".sh-lv")?.textContent,
      pipsOn: c.querySelectorAll(".sh-pip.on").length,
      btn: c.querySelector("[data-sh-upgrade]")?.textContent, disabled: !!c.querySelector("[data-sh-upgrade]")?.disabled,
    }));
    return {
      open: !ov.classList.contains("hidden"),
      armoryHidden: document.getElementById("armory-overlay").classList.contains("hidden"),
      titleHidden: document.getElementById("title-overlay").classList.contains("hidden"),
      materials: document.getElementById("sh-materials").textContent,
      expeditions: document.getElementById("sh-expeditions").textContent,
      cards, summary: document.getElementById("sh-summary").textContent,
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(initial.open, true); assert.equal(initial.armoryHidden, true); assert.equal(initial.titleHidden, true);
  assert.equal(initial.materials, "0"); assert.equal(initial.expeditions, "0");
  assert.deepEqual(initial.cards.map(c => c.id), ["workshop", "medbay", "radar"]);
  assert.deepEqual(initial.cards.map(c => c.name), ["工坊", "医疗舱", "雷达站"]);
  assert.ok(initial.cards.every(c => c.level === "0 / 3 级" && c.pipsOn === 0 && c.disabled && c.btn.includes("建材不足") && c.btn.includes("12")), `初始据点卡片异常：${JSON.stringify(initial.cards)}`);
  assert.ok(initial.summary.includes("尚未建造"));
  assert.ok(initial.modal.l >= 0 && initial.modal.t >= 0 && initial.modal.r <= 1280 && initial.modal.b <= 720, `1280×720 据点弹层超出视口：${JSON.stringify(initial.modal)}`);
  assert.ok(initial.overflow.sw <= initial.overflow.iw && initial.overflow.sh <= initial.overflow.ih, "据点弹层导致页面溢出");
  assert.equal(initial.buttonsInView, true, "据点按钮超出视口");
  // 关闭回工坊；Esc 也可回工坊
  await page.click("#sh-close");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("stronghold-overlay").classList.contains("hidden") && !document.getElementById("armory-overlay").classList.contains("hidden")), true, "关闭据点未返回工坊");
  await page.click("#btn-stronghold");
  await page.waitForTimeout(80);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("stronghold-overlay").classList.contains("hidden") && !document.getElementById("armory-overlay").classList.contains("hidden")), true, "Esc 关闭据点未返回工坊");

  // 2) 远征胜利带回建材 → 据点升级 → 加成反馈到下一次远征
  await page.click("#btn-expedition");
  await page.waitForTimeout(140);
  const expResult = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__;
    exp.start(20261227);
    let guard = 0;
    while (exp.run.active && guard++ < 60) {
      const r = exp.run, n = r.node;
      let act = r.vigor <= 55 ? "rest" : (n?.type === "cache" || n?.type === "shrine") ? "scavenge" : r.supplies <= 11 ? "scavenge" : (r.supplies <= 13 && r.vigor > 70) ? "scavenge" : "press";
      if (!r.canAct(act).ok) act = r.canAct("press").ok ? "press" : "rest";
      exp.act(act);
    }
    const sh = window.__STARBLADE_STRONGHOLD__;
    return {
      victory: exp.run.result.victory, shardTotal: exp.run.result.shardTotal,
      materials: sh.store.data.materials, expeditions: sh.store.data.expeditions,
      lastReward: sh.store.data.lastReward,
      saved: JSON.parse(localStorage.getItem("starblade_stronghold_v1") || "{}"),
      hasStrongholdBtn: !!document.getElementById("exp-open-stronghold"),
      expOpen: !document.getElementById("expedition-overlay").classList.contains("hidden"),
    };
  });
  assert.equal(expResult.victory, true); assert.equal(expResult.shardTotal, 198);
  assert.equal(expResult.materials, 39, "远征胜利应带回 20+2×2+15=39 建材");
  assert.equal(expResult.expeditions, 1);
  assert.deepEqual(expResult.lastReward, { materials: 39, nodesCleared: 20, victory: true, shardTotal: 198 });
  assert.equal(expResult.saved.materials, 39);
  assert.equal(expResult.hasStrongholdBtn, true, "远征界面缺少据点按钮");
  assert.equal(expResult.expOpen, true);
  // 从远征界面打开据点
  await page.click("#exp-open-stronghold");
  await page.waitForTimeout(130);
  const fromExp = await page.evaluate(() => ({
    strongholdOpen: !document.getElementById("stronghold-overlay").classList.contains("hidden"),
    expHidden: document.getElementById("expedition-overlay").classList.contains("hidden"),
    materials: document.getElementById("sh-materials").textContent,
    workshopBtn: (() => { const b = document.querySelector('[data-sh-upgrade="workshop"]'); return { text: b.textContent, disabled: b.disabled }; })(),
    summary: document.getElementById("sh-summary").textContent,
  }));
  assert.equal(fromExp.strongholdOpen, true); assert.equal(fromExp.expHidden, true);
  assert.equal(fromExp.materials, "39");
  assert.equal(fromExp.workshopBtn.disabled, false); assert.ok(fromExp.workshopBtn.text.includes("升级") && fromExp.workshopBtn.text.includes("12"));
  await page.click('[data-sh-upgrade="workshop"]');
  await page.waitForTimeout(100);
  await page.click('[data-sh-upgrade="medbay"]');
  await page.waitForTimeout(100);
  const afterUp = await page.evaluate(() => {
    const sh = window.__STARBLADE_STRONGHOLD__;
    return {
      materials: sh.store.data.materials, levels: { ...sh.store.data.levels }, totalUpgrades: sh.store.data.totalUpgrades,
      workshopLv: document.getElementById("sh-level-workshop").textContent,
      medbayLv: document.getElementById("sh-level-medbay").textContent,
      pips: { workshop: document.querySelector('[data-sh-building="workshop"] .sh-pip.on')?.parentElement.querySelectorAll(".sh-pip.on").length, medbay: document.querySelector('[data-sh-building="medbay"]').querySelectorAll(".sh-pip.on").length },
      summary: document.getElementById("sh-summary").textContent,
      saved: JSON.parse(localStorage.getItem("starblade_stronghold_v1") || "{}"),
      nextBtnDisabled: document.querySelector('[data-sh-upgrade="workshop"]').disabled,
      nextBtnText: document.querySelector('[data-sh-upgrade="workshop"]').textContent,
    };
  });
  assert.equal(afterUp.materials, 15, "升级工坊 Lv1(12)+医疗舱 Lv1(12) 后应余 15 建材");
  assert.deepEqual(afterUp.levels, { workshop: 1, medbay: 1, radar: 0 });
  assert.equal(afterUp.totalUpgrades, 2);
  assert.equal(afterUp.workshopLv, "1 / 3 级"); assert.equal(afterUp.medbayLv, "1 / 3 级");
  assert.deepEqual(afterUp.pips, { workshop: 1, medbay: 1 });
  assert.ok(afterUp.summary.includes("初始补给 +1") && afterUp.summary.includes("状态上限 +10"));
  assert.equal(afterUp.saved.materials, 15);
  assert.equal(afterUp.nextBtnDisabled, true); assert.ok(afterUp.nextBtnText.includes("需 28"));
  // 关闭据点回到远征界面（结果仍保留）
  await page.click("#sh-close-btn");
  await page.waitForTimeout(100);
  const backExp = await page.evaluate(() => ({
    strongholdHidden: document.getElementById("stronghold-overlay").classList.contains("hidden"),
    expOpen: !document.getElementById("expedition-overlay").classList.contains("hidden"),
    resText: document.getElementById("exp-result").textContent,
    resWin: document.getElementById("exp-result").classList.contains("win"),
  }));
  assert.equal(backExp.strongholdHidden, true); assert.equal(backExp.expOpen, true); assert.equal(backExp.resWin, true);
  assert.ok(backExp.resText.includes("远征成功"));
  // 重新远征：工坊/医疗舱加成生效
  await page.click("#exp-restart");
  await page.waitForTimeout(120);
  const boostedRun = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__;
    return {
      supplies: exp.run.supplies, vigor: exp.run.vigor, maxVigor: exp.run.maxVigor,
      uiSupplies: document.getElementById("exp-supplies").textContent, uiVigor: document.getElementById("exp-vigor").textContent,
      vigorLabel: document.getElementById("exp-vigor-label").textContent,
      record: document.getElementById("exp-record").textContent,
      restText: document.querySelector('[data-exp-action="rest"]').textContent.replace(/\s+/g, " "),
      scavText: document.querySelector('[data-exp-action="scavenge"]').textContent.replace(/\s+/g, " "),
      pressText: document.querySelector('[data-exp-action="press"]').textContent.replace(/\s+/g, " "),
    };
  });
  assert.equal(boostedRun.supplies, 17, "工坊 Lv1 应让远征初始补给 17");
  assert.equal(boostedRun.vigor, 110, "医疗舱 Lv1 应让远征初始状态 110");
  assert.equal(boostedRun.maxVigor, 110);
  assert.equal(boostedRun.uiSupplies, "17"); assert.equal(boostedRun.uiVigor, "110"); assert.equal(boostedRun.vigorLabel, "110 / 110");
  assert.ok(boostedRun.record.includes("据点加成") && boostedRun.record.includes("初始补给 +1") && boostedRun.record.includes("状态上限 +10"));
  assert.ok(boostedRun.restText.includes("2 补给"));
  await page.click("#exp-close");
  await page.waitForTimeout(120);
  assert.equal(await page.evaluate(() => !document.getElementById("title-overlay").classList.contains("hidden") && window.__STARBLADE__.mode === "title"), true, "关闭远征未返回标题");

  // 3) 三级全部升满：模拟更多建材，通过 UI 点满三座设施
  await page.click("#btn-armory");
  await page.waitForTimeout(100);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(100);
  await page.evaluate(() => window.__STARBLADE_STRONGHOLD__.addMaterials(400));
  await page.waitForTimeout(80);
  for (const id of ["workshop", "workshop", "medbay", "medbay", "radar", "radar", "radar"]) {
    const btn = page.locator(`[data-sh-upgrade="${id}"]`);
    if (await btn.isEnabled()) await btn.click();
    await page.waitForTimeout(45);
  }
  const maxed = await page.evaluate(() => {
    const sh = window.__STARBLADE_STRONGHOLD__;
    const ov = document.getElementById("stronghold-overlay");
    return {
      levels: { ...sh.store.data.levels }, materials: sh.store.data.materials, totalUpgrades: sh.store.data.totalUpgrades,
      cards: [...ov.querySelectorAll("[data-sh-building]")].map(c => ({ id: c.dataset.shBuilding, level: c.querySelector(".sh-lv").textContent, pipsOn: c.querySelectorAll(".sh-pip.on").length, btn: c.querySelector("[data-sh-upgrade]").textContent, disabled: c.querySelector("[data-sh-upgrade]").disabled, tiersUnlocked: c.querySelectorAll(".sh-tier.unlocked").length })),
      summary: document.getElementById("sh-summary").textContent,
      bonuses: sh.getExpeditionBonuses(),
      saved: JSON.parse(localStorage.getItem("starblade_stronghold_v1") || "{}"),
    };
  });
  // 初始 15 + 400 = 415；剩余升级花费 28+55 + 28+55 + 12+28+55 = 261 → 154
  assert.deepEqual(maxed.levels, { workshop: 3, medbay: 3, radar: 3 }, "三座设施未全部升到三级");
  assert.equal(maxed.materials, 154, "升满建材扣除异常");
  assert.equal(maxed.totalUpgrades, 9);
  assert.ok(maxed.cards.every(c => c.level === "3 / 3 级" && c.pipsOn === 3 && c.tiersUnlocked === 3 && c.disabled && c.btn.includes("已满级")), `满级卡片异常：${JSON.stringify(maxed.cards)}`);
  for (const txt of ["初始补给 +1", "搜刮补给 +1", "休息消耗 -1", "状态上限 +10", "休息恢复 +6", "路段折损 -2", "归航奖励 +25", "搜刮星尘 +4", "失败保留 75%"]) {
    assert.ok(maxed.summary.includes(txt), `据点加成汇总缺少：${txt}`);
  }
  assert.deepEqual(maxed.bonuses, { startSupplies: 1, scavengeFind: 1, restCostReduction: 1, maxVigor: 10, restHeal: 6, dangerReduction: 2, completionBonus: 25, scavengeShard: 4, defeatRetain: 0.75 });
  assert.deepEqual(maxed.saved.levels, { workshop: 3, medbay: 3, radar: 3 });
  // 点击已满级按钮不变化
  await page.locator('[data-sh-upgrade="workshop"]').click({ force: true });
  await page.waitForTimeout(60);
  assert.equal(await page.evaluate(() => window.__STARBLADE_STRONGHOLD__.store.data.materials), 154, "已满级按钮不应扣建材");
  await page.click("#sh-close");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => !document.getElementById("armory-overlay").classList.contains("hidden")), true);

  // 4) 刷新后持久化；满级加成在远征界面生效（休息 1 补给、散箭危险 -2、失败保留 75% 通过实战失败验证）
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_EXPEDITION__ && window.__STARBLADE_STRONGHOLD__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(300);
  const persisted = await page.evaluate(() => {
    const sh = window.__STARBLADE_STRONGHOLD__;
    return { levels: { ...sh.store.data.levels }, materials: sh.store.data.materials, expeditions: sh.store.data.expeditions };
  });
  assert.deepEqual(persisted.levels, { workshop: 3, medbay: 3, radar: 3 }, "刷新后据点等级丢失");
  assert.equal(persisted.materials, 154, "刷新后建材丢失");
  assert.equal(persisted.expeditions, 1);
  await page.click("#btn-armory");
  await page.waitForTimeout(100);
  await page.click("#btn-expedition");
  await page.waitForTimeout(120);
  const fullBonusRun = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__;
    exp.start(1);
    const state0 = {
      supplies: exp.run.supplies, vigor: exp.run.vigor, maxVigor: exp.run.maxVigor, restCost: exp.run.actionCost("rest"),
      restText: document.querySelector('[data-exp-action="rest"]').textContent.replace(/\s+/g, " "),
      scavText: document.querySelector('[data-exp-action="scavenge"]').textContent.replace(/\s+/g, " "),
      pressText: document.querySelector('[data-exp-action="press"]').textContent.replace(/\s+/g, " "),
      record: document.getElementById("exp-record").textContent,
    };
    const base = new (exp.run.constructor)(1, {});
    const baseSc = base.act("scavenge");
    const boostSc = exp.act("scavenge");
    return {
      state0,
      baseSc: { suppliesGain: baseSc.suppliesGain, vigorDelta: baseSc.vigorDelta, shardsGain: baseSc.shardsGain },
      boostSc: { suppliesGain: boostSc.suppliesGain, vigorDelta: boostSc.vigorDelta, shardsGain: boostSc.shardsGain },
    };
  });
  assert.equal(fullBonusRun.state0.supplies, 17); assert.equal(fullBonusRun.state0.vigor, 110); assert.equal(fullBonusRun.state0.restCost, 1);
  assert.ok(fullBonusRun.state0.restText.includes("1 补给"), "满级工坊休息按钮应显示 1 补给");
  assert.ok(fullBonusRun.state0.scavText.includes("3~5 补给") && fullBonusRun.state0.scavText.includes("损失 6 状态"), `满级搜刮预计数异常：${fullBonusRun.state0.scavText}`);
  assert.ok(fullBonusRun.state0.pressText.includes("折损 0 状态"), `平静节点赶路预计折损异常：${fullBonusRun.state0.pressText}`);
  assert.ok(fullBonusRun.state0.record.includes("初始补给 +1") && fullBonusRun.state0.record.includes("失败保留 75%"));
  assert.equal(fullBonusRun.boostSc.suppliesGain, fullBonusRun.baseSc.suppliesGain + 1);
  assert.equal(fullBonusRun.boostSc.vigorDelta, fullBonusRun.baseSc.vigorDelta + 2);
  assert.equal(fullBonusRun.boostSc.shardsGain, fullBonusRun.baseSc.shardsGain + 4);
  // 失败带回建材 + 75% 星尘：先攒一点星尘再故意在精英节点阵亡
  const defeatGrant = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__;
    const sh = window.__STARBLADE_STRONGHOLD__;
    const matBefore = sh.store.data.materials, expBefore = sh.store.data.expeditions;
    const run = new (exp.run.constructor)(1, sh.getExpeditionBonuses());
    run.nodeIndex = 6; run.nodesCleared = 6; run.supplies = 10; run.vigor = 5; run.shards = 20;
    const out = run.act("press");
    exp._applyFinish.call({ ...exp, run, store: exp.store, _resultApplied: false, game: exp.game, _lastUiRecord: null });
    return { result: { ...run.result }, matBefore, matAfter: sh.store.data.materials, expBefore, expAfter: sh.store.data.expeditions };
  });
  // 注：直接调用 _applyFinish 时事件仍会派发，验证 75% 保留与建材 6+0+0=6（非胜利）
  assert.equal(defeatGrant.result.victory, false);
  assert.equal(defeatGrant.result.shardTotal, 15, "雷达站 Lv3 失败应带回 75% 星尘");
  assert.equal(defeatGrant.matAfter - defeatGrant.matBefore, 6, "失败应带回节点数建材 6");
  assert.equal(defeatGrant.expAfter - defeatGrant.expBefore, 1);
  await page.click("#exp-close");
  await page.waitForTimeout(120);

  // 5) 1920×1080 据点布局
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.click("#btn-armory");
  await page.waitForTimeout(100);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(120);
  const fit1080 = await page.evaluate(() => {
    const ov = document.getElementById("stronghold-overlay");
    const modal = ov.querySelector(".sh-modal").getBoundingClientRect();
    const cards = [...ov.querySelectorAll("[data-sh-building]")].map(c => c.getBoundingClientRect());
    return {
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      cardsInView: cards.every(r => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight),
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }),
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.ok(fit1080.modal.l >= 0 && fit1080.modal.t >= 0 && fit1080.modal.r <= 1920 && fit1080.modal.b <= 1080, `1920×1080 据点弹层超出视口：${JSON.stringify(fit1080.modal)}`);
  assert.equal(fit1080.cardsInView, true); assert.equal(fit1080.buttonsInView, true);
  assert.ok(fit1080.overflow.sw <= fit1080.overflow.iw && fit1080.overflow.sh <= fit1080.overflow.ih);
  await page.click("#sh-close");
  await page.waitForTimeout(100);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    buildings: S.STRONGHOLD_BUILDINGS.map(b => ({ id: b.id, name: b.name, levels: b.levels.map(l => ({ lv: l.level, cost: l.cost, name: l.name })) })),
    pure: { maxBonuses: S.getStrongholdBonuses({ workshop: 3, medbay: 3, radar: 3 }), materials: { win: S.materialsForExpedition({ victory: true, nodesCleared: 20, relics: 2 }), lose: S.materialsForExpedition({ victory: false, nodesCleared: 16, relics: 0 }) } },
    ui: { initial: { materials: initial.materials, cards: initial.cards, modal: initial.modal }, expResult, fromExp, afterUp: { materials: afterUp.materials, levels: afterUp.levels, summary: afterUp.summary }, boostedRun: { supplies: boostedRun.supplies, vigor: boostedRun.vigor, restText: boostedRun.restText }, maxed: { levels: maxed.levels, materials: maxed.materials, summary: maxed.summary }, persisted, fullBonusRun: fullBonusRun.state0, defeatGrant, fit1080 },
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0162 据点建造检查通过");
} finally {
  await browser?.close();
  server.kill();
}
