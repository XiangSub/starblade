// V0164 幸存者检查：战场上搜刮救下的人住进据点，六人各带来一项永久功能并接入远征/垂钓。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-survivors.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const SV = await import("../src/survivors.js");
const E = await import("../src/expedition.js");
const F = await import("../src/fishing.js");
assert.equal(SV.SURVIVORS.length, 6, "应有六名幸存者");
assert.equal(new Set(SV.SURVIVORS.map(s => s.id)).size, 6);
assert.equal(new Set(SV.SURVIVORS.map(s => s.functionName)).size, 6, "六名幸存者功能名应互不相同");
for (const s of SV.SURVIVORS) {
  assert.ok(s.id && s.name && s.role && s.icon && s.functionName && s.effectText && s.desc, `${s.id} 配置不完整`);
  assert.ok(s.bonus && Object.keys(s.bonus).length === 1, `${s.id} 应只带来一项功能`);
}
assert.deepEqual(SV.getSurvivorBonuses([]), { startSupplies: 0, restHeal: 0, dangerReduction: 0, defeatRetainBonus: 0, materialsBonus: 0, fishingBait: 0 });
assert.deepEqual(SV.getSurvivorBonuses(["sun"]), { startSupplies: 0, restHeal: 0, dangerReduction: 1, defeatRetainBonus: 0, materialsBonus: 0, fishingBait: 0 });
assert.deepEqual(SV.getSurvivorBonuses(["alan"]), { startSupplies: 0, restHeal: 0, dangerReduction: 0, defeatRetainBonus: 0, materialsBonus: 0.25, fishingBait: 0 });
assert.deepEqual(SV.getSurvivorBonuses(["bailu"]), { startSupplies: 0, restHeal: 5, dangerReduction: 0, defeatRetainBonus: 0, materialsBonus: 0, fishingBait: 0 });
assert.deepEqual(SV.getSurvivorBonuses(["aqi"]), { startSupplies: 0, restHeal: 0, dangerReduction: 0, defeatRetainBonus: 0.15, materialsBonus: 0, fishingBait: 0 });
assert.deepEqual(SV.getSurvivorBonuses(["laozhou"]), { startSupplies: 1, restHeal: 0, dangerReduction: 0, defeatRetainBonus: 0, materialsBonus: 0, fishingBait: 0 });
assert.deepEqual(SV.getSurvivorBonuses(["xiaoman"]), { startSupplies: 0, restHeal: 0, dangerReduction: 0, defeatRetainBonus: 0, materialsBonus: 0, fishingBait: 1 });
assert.deepEqual(SV.getSurvivorBonuses([...SV.SURVIVOR_IDS]), { startSupplies: 1, restHeal: 5, dangerReduction: 1, defeatRetainBonus: 0.15, materialsBonus: 0.25, fishingBait: 1 });

// 节点上的幸存者
const nodes = E.buildExpeditionNodes();
const survivorNodes = nodes.filter(n => n.survivorId);
assert.equal(survivorNodes.length, 6, "20 个远征节点中应有 6 处幸存者求救");
assert.deepEqual(survivorNodes.map(n => n.survivorId), ["sun", "alan", "bailu", "aqi", "laozhou", "xiaoman"]);
assert.deepEqual(survivorNodes.map(n => n.number), [2, 5, 8, 12, 15, 19]);
for (const n of survivorNodes) {
  const s = SV.SURVIVOR_BY_ID[n.survivorId];
  assert.equal(n.survivor.name, s.name); assert.equal(n.survivor.role, s.role); assert.equal(n.survivor.functionName, s.functionName);
}
assert.equal(nodes.filter(n => !n.survivorId).length, 14);

// 救援纯状态机
{
  const r = new E.ExpeditionRun(1);
  r.act("press"); // 节点1 → 节点2（断桥残骸·隼）
  assert.equal(r.nodeNumber, 2);
  assert.equal(r.node.survivorId, "sun");
  assert.equal(r.node.survivor.name, "隼");
  const noRescue = r.act("press");
  assert.equal(noRescue.rescued, null, "赶路不应救出幸存者");
  assert.equal(r.nodeNumber, 3);
  assert.equal(r.rescuedIds.has("sun"), false);
  assert.equal(r.rescuedLog.length, 0);
}
{
  const r = new E.ExpeditionRun(1);
  r.act("press");
  const res = r.act("scavenge");
  assert.equal(res.ok, true);
  assert.equal(res.rescued, "sun", "在幸存者节点搜刮应救出幸存者");
  assert.equal(res.survivorName, "隼");
  assert.equal(res.survivorFunction, "前路预警");
  assert.ok(res.text.includes("救出幸存者") && res.text.includes("隼") && res.text.includes("据点"));
  assert.equal(r.rescuedIds.has("sun"), true);
  assert.equal(r.rescuedLog.length, 1);
  assert.equal(r.rescuedLog[0].name, "隼");
  assert.equal(r.decisions.at(-1).rescued, "sun");
  const snap = r.snapshot();
  assert.deepEqual(snap.rescuedIds, ["sun"]);
  assert.equal(snap.rescuedLog[0].functionName, "前路预警");
}
{
  // 已经在据点里的幸存者不会重复救出；节点标记已安置
  const r = new E.ExpeditionRun(1, {}, { rescuedIds: ["sun"] });
  assert.equal(r.nodes[1].survivorAlreadyRescued, true);
  r.act("press");
  const res = r.act("scavenge");
  assert.equal(res.rescued, null, "已救出的幸存者不应重复触发救援");
  assert.equal(r.rescuedLog.length, 0);
  assert.equal(r.rescuedIds.has("sun"), true);
  assert.equal(r.nodes[4].survivorAlreadyRescued, false);
}
{
  const r = new E.ExpeditionRun(1);
  r.act("press");
  const res = r.act("rest");
  assert.equal(res.rescued, null, "休息不应救出幸存者");
  assert.equal(r.rescuedIds.has("sun"), false);
}
// 六项幸存者功能数值（同种子对照）
{
  assert.equal(new E.ExpeditionRun(1, {}).supplies, 16);
  assert.equal(new E.ExpeditionRun(1, { startSupplies: 1 }).supplies, 17, "老周：初始补给 +1");
  const baseRest = new E.ExpeditionRun(1); baseRest.vigor = 50;
  const boostRest = new E.ExpeditionRun(1, { restHeal: 5 }); boostRest.vigor = 50;
  assert.equal(baseRest.act("rest").vigorDelta, 24);
  assert.equal(boostRest.act("rest").vigorDelta, 29, "白露：休息额外恢复 +5");
  const basePress = new E.ExpeditionRun(1); basePress.act("press");
  const boostPress = new E.ExpeditionRun(1, { dangerReduction: 1 }); boostPress.act("press");
  assert.equal(basePress.act("press").vigorDelta, -7);
  assert.equal(boostPress.act("press").vigorDelta, -6, "隼：路段折损 -1");
  const baseLose = new E.ExpeditionRun(1, { defeatRetain: 0.5 });
  const boostLose = new E.ExpeditionRun(1, { defeatRetain: 0.5 + SV.getSurvivorBonuses(["aqi"]).defeatRetainBonus });
  for (const r of [baseLose, boostLose]) { r.nodeIndex = 6; r.nodesCleared = 6; r.supplies = 10; r.vigor = 5; r.shards = 20; r.act("press"); }
  assert.equal(baseLose.result.shardTotal, 10);
  assert.equal(boostLose.result.shardTotal, 13, "阿七：失败多保留 15% 星尘（20×65%=13）");
  const fsBase = new F.FishingSession(1);
  const fsBoost = new F.FishingSession(1, { bonusCasts: SV.getSurvivorBonuses(["xiaoman"]).fishingBait });
  assert.equal(fsBase.castsMax, 5); assert.equal(fsBoost.castsMax, 6, "小满：垂钓鱼饵 +1");
  assert.equal(fsBoost.casts, 6);
  fsBoost.cast(); fsBoost.tick(fsBoost.waitTimer + 0.02); const out = fsBoost.reel();
  assert.ok(["material", "relic", "monster"].includes(out.kind));
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14641 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_EXPEDITION__ && window.__STARBLADE_STRONGHOLD__ && window.__STARBLADE_FISHING__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; for (const k of ["starblade_stronghold_v1", "starblade_expedition_v1", "starblade_fishing_v1"]) localStorage.removeItem(k); });
  await page.waitForTimeout(280);

  // 1) 据点幸存者栏初始为空 + 布局
  await page.click("#btn-armory");
  await page.waitForTimeout(110);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(130);
  const shInit = await page.evaluate(() => {
    const ov = document.getElementById("stronghold-overlay");
    const modal = ov.querySelector(".sh-modal").getBoundingClientRect();
    return {
      slots: [...ov.querySelectorAll("[data-sh-survivor]")].map(e => ({ id: e.dataset.shSurvivor, rescued: e.classList.contains("rescued"), text: e.textContent })),
      header: ov.querySelector("#sh-survivors")?.textContent || "",
      summary: document.getElementById("sh-summary").textContent,
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(shInit.slots.length, 6, "据点应显示六名幸存者槽位");
  assert.deepEqual(shInit.slots.map(s => s.id), ["sun", "alan", "bailu", "aqi", "laozhou", "xiaoman"]);
  assert.ok(shInit.slots.every(s => !s.rescued && s.text.includes("空置")));
  assert.ok(shInit.header.includes("据点幸存者 0 / 6"));
  assert.ok(!shInit.summary.includes("建材收益") && !shInit.summary.includes("垂钓鱼饵"));
  assert.ok(shInit.modal.l >= 0 && shInit.modal.t >= 0 && shInit.modal.r <= 1280 && shInit.modal.b <= 720, `含幸存者栏据点弹层超出 1280×720：${JSON.stringify(shInit.modal)}`);
  assert.ok(shInit.overflow.sw <= shInit.overflow.iw && shInit.overflow.sh <= shInit.overflow.ih);
  assert.equal(shInit.buttonsInView, true);
  await page.click("#sh-close");
  await page.waitForTimeout(100);

  // 2) 远征节点2真实按钮：看到求救 → 搜刮救出隼 → 住进据点
  await page.click("#btn-expedition");
  await page.waitForTimeout(130);
  await page.evaluate(() => window.__STARBLADE_EXPEDITION__.start(1));
  await page.waitForTimeout(60);
  await page.click('[data-exp-action="press"]');
  await page.waitForTimeout(70);
  const atNode2 = await page.evaluate(() => ({
    node: window.__STARBLADE_EXPEDITION__.run.nodeNumber,
    survivorLine: document.getElementById("exp-survivor").textContent,
    survivorShown: getComputedStyle(document.getElementById("exp-survivor")).display !== "none",
    nodeName: document.getElementById("exp-node-name").textContent,
  }));
  assert.equal(atNode2.node, 2);
  assert.ok(atNode2.nodeName.includes("断桥残骸"));
  assert.equal(atNode2.survivorShown, true, "幸存者节点未显示求救提示");
  assert.ok(atNode2.survivorLine.includes("幸存者求救") && atNode2.survivorLine.includes("隼") && atNode2.survivorLine.includes("前路预警"));
  await page.click('[data-exp-action="scavenge"]');
  await page.waitForTimeout(100);
  const afterRescue = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__, sh = window.__STARBLADE_STRONGHOLD__;
    const res = exp.run.decisions.at(-1);
    const sv = window.__STARBLADE_SURVIVOR_DEBUG__ || null;
    return {
      decisionRescued: res.rescued,
      rescuedLog: exp.run.rescuedLog,
      log: [...document.querySelectorAll(".exp-log-line")].map(e => e.textContent).join(" | "),
      strongholdSurvivors: { ...(sh.store.data.survivors || {}) },
      survivorCount: sh.store.survivorCount(),
      saved: JSON.parse(localStorage.getItem("starblade_stronghold_v1") || "{}").survivors,
      survivorLineAfter: document.getElementById("exp-survivor").textContent,
      survivorShownAfter: getComputedStyle(document.getElementById("exp-survivor")).display !== "none",
      rescueEvents: window.__RESCUE_LOG__ || null,
    };
  });
  assert.equal(afterRescue.decisionRescued, "sun");
  assert.equal(afterRescue.rescuedLog.length, 1); assert.equal(afterRescue.rescuedLog[0].name, "隼");
  assert.ok(afterRescue.log.includes("救出幸存者") && afterRescue.log.includes("隼") && afterRescue.log.includes("据点"));
  assert.equal(afterRescue.survivorCount, 1);
  assert.equal(!!afterRescue.strongholdSurvivors.sun, true, "幸存者未写入据点数据");
  assert.equal(!!afterRescue.saved?.sun, true, "幸存者未持久化到据点存档");
  assert.equal(afterRescue.survivorShownAfter, false, "离开幸存者节点后仍显示求救提示");
  // 关闭远征回标题 → 据点查看隼已入住
  await page.click("#exp-close");
  await page.waitForTimeout(110);
  await page.click("#btn-armory");
  await page.waitForTimeout(100);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(120);
  const shAfterOne = await page.evaluate(() => {
    const ov = document.getElementById("stronghold-overlay");
    const sun = ov.querySelector('[data-sh-survivor="sun"]');
    return {
      header: ov.querySelector("#sh-survivors")?.textContent || "",
      sunRescued: sun.classList.contains("rescued"), sunText: sun.textContent,
      emptyCount: [...ov.querySelectorAll("[data-sh-survivor]:not(.rescued)")].length,
      summary: document.getElementById("sh-summary").textContent,
    };
  });
  assert.ok(shAfterOne.header.includes("据点幸存者 1 / 6"));
  assert.equal(shAfterOne.sunRescued, true); assert.ok(shAfterOne.sunText.includes("隼") && shAfterOne.sunText.includes("侦察兵") && shAfterOne.sunText.includes("前路预警") && shAfterOne.sunText.includes("-1"));
  assert.equal(shAfterOne.emptyCount, 5);
  assert.ok(shAfterOne.summary.includes("路段折损 -1"), "隼的功能未加入据点加成汇总");
  await page.click("#sh-close");
  await page.waitForTimeout(100);

  // 3) 用按钮/策略继续远征，救出其余 5 人并全部住进据点
  const allRescued = await page.evaluate(async () => {
    const exp = window.__STARBLADE_EXPEDITION__, sh = window.__STARBLADE_STRONGHOLD__;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const rescueEvents = [];
    window.addEventListener("starblade:survivor-rescued", e => rescueEvents.push({ ...e.detail }));
    let runs = 0;
    for (let seed = 1; seed <= 6 && sh.store.survivorCount() < 6; seed++) {
      runs++;
      exp.open(seed);
      await sleep(50);
      let guard = 0;
      while (exp.run.active && guard++ < 80) {
        const r = exp.run, n = r.node;
        let act;
        if (n.survivor && !r.rescuedIds.has(n.survivor.id) && r.supplies >= 2) act = "scavenge";
        else if (r.vigor <= 55 && r.supplies >= 2) act = "rest";
        else if (r.supplies <= 9) act = "scavenge";
        else act = "press";
        if (!r.canAct(act).ok) act = r.canAct("press").ok ? "press" : r.canAct("rest").ok ? "rest" : null;
        if (!act) break;
        exp.act(act);
        await sleep(0);
      }
    }
    return {
      runs, survivorCount: sh.store.survivorCount(), ids: sh.store.getSurvivorIds(),
      rescueEvents: rescueEvents.map(e => e.survivorId),
      survivors: { ...(sh.store.data.survivors || {}) },
      saved: JSON.parse(localStorage.getItem("starblade_stronghold_v1") || "{}").survivors,
      currentSeed: exp.run.seed,
    };
  });
  assert.equal(allRescued.survivorCount, 6, `其余幸存者未全部救出：${JSON.stringify(allRescued)}`);
  assert.deepEqual(allRescued.ids, ["sun", "alan", "bailu", "aqi", "laozhou", "xiaoman"]);
  assert.ok(allRescued.rescueEvents.includes("alan") && allRescued.rescueEvents.includes("bailu") && allRescued.rescueEvents.includes("aqi") && allRescued.rescueEvents.includes("laozhou") && allRescued.rescueEvents.includes("xiaoman"));
  assert.equal(allRescued.rescueEvents.filter(id => id === "sun").length, 0, "已救出的隼不应重复救援");
  assert.equal(Object.keys(allRescued.saved || {}).length, 6);
  // 关闭远征回标题，打开据点查看六人入住
  await page.click("#exp-close");
  await page.waitForTimeout(110);
  await page.click("#btn-armory");
  await page.waitForTimeout(100);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(120);
  const shAll = await page.evaluate(() => {
    const ov = document.getElementById("stronghold-overlay");
    const modal = ov.querySelector(".sh-modal").getBoundingClientRect();
    return {
      header: ov.querySelector("#sh-survivors")?.textContent || "",
      slots: [...ov.querySelectorAll("[data-sh-survivor]")].map(e => ({ id: e.dataset.shSurvivor, rescued: e.classList.contains("rescued"), text: e.textContent.replace(/\s+/g, " ").trim() })),
      summary: document.getElementById("sh-summary").textContent,
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.ok(shAll.header.includes("据点幸存者 6 / 6"));
  assert.equal(shAll.slots.filter(s => s.rescued).length, 6);
  for (const s of SV.SURVIVORS) {
    const slot = shAll.slots.find(x => x.id === s.id);
    assert.equal(slot.rescued, true, `${s.name} 未入住`);
    assert.ok(slot.text.includes(s.name) && slot.text.includes(s.role) && slot.text.includes(s.functionName) && slot.text.includes(s.effectText), `幸存者槽位文案异常：${s.id} → ${slot.text}`);
  }
  for (const txt of ["初始补给 +1", "休息恢复 +5", "路段折损 -1", "建材收益 +25%", "失败保留 65%", "垂钓鱼饵 +1"]) {
    assert.ok(shAll.summary.includes(txt), `满编据点加成汇总缺少：${txt}（${shAll.summary}）`);
  }
  assert.ok(shAll.modal.l >= 0 && shAll.modal.t >= 0 && shAll.modal.r <= 1280 && shAll.modal.b <= 720, `六人入住后据点弹层超出 1280×720：${JSON.stringify(shAll.modal)}`);
  assert.ok(shAll.overflow.sw <= shAll.overflow.iw && shAll.overflow.sh <= shAll.overflow.ih);
  assert.equal(shAll.buttonsInView, true);

  // 4) 小满功能：冰湖垂钓鱼饵 5→6
  await page.click("#sh-open-fishing");
  await page.waitForTimeout(130);
  const fishingUi = await page.evaluate(() => {
    const f = window.__STARBLADE_FISHING__;
    f.startTrip(1);
    f.render();
    return { bait: document.getElementById("fish-bait").textContent, casts: f.session.casts, castsMax: f.session.castsMax };
  });
  assert.deepEqual(fishingUi, { bait: "6 / 6", casts: 6, castsMax: 6 }, "小满应让每轮鱼饵 +1");
  await page.evaluate(() => { window.__STARBLADE_FISHING__.session.casts = 0; window.__STARBLADE_FISHING__.render(); });
  await page.click("#fish-restock");
  await page.waitForTimeout(60);
  assert.equal(await page.evaluate(() => document.getElementById("fish-bait").textContent), "6 / 6", "重新备饵应补满 6 枚");
  await page.click("#fish-close-btn");
  await page.waitForTimeout(100);
  await page.click("#sh-close-btn");
  await page.waitForTimeout(100);

  // 5) 远征加成：老周/白露/隼/阿七/阿岚功能生效；已救出节点显示已安置且不重复救援
  await page.click("#btn-expedition");
  await page.waitForTimeout(120);
  const expBonus = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__, sh = window.__STARBLADE_STRONGHOLD__;
    exp.start(1);
    const run = exp.run;
    const bonuses = sh.getExpeditionBonuses();
    const state0 = { supplies: run.supplies, vigor: run.vigor, bonuses: run.bonuses, node2Already: run.nodes[1].survivorAlreadyRescued };
    const beforeMat = sh.store.data.materials;
    const matWin = sh.materialsForResult({ victory: true, nodesCleared: 20, relics: 2 });
    const loseRun = new run.constructor(1, bonuses);
    loseRun.nodeIndex = 6; loseRun.nodesCleared = 6; loseRun.supplies = 10; loseRun.vigor = 5; loseRun.shards = 20;
    loseRun.act("press");
    return {
      state0, bonuses,
      matWin,
      loseResult: { victory: loseRun.result.victory, shards: loseRun.result.shards, shardTotal: loseRun.result.shardTotal },
      beforeMat,
    };
  });
  assert.equal(expBonus.state0.supplies, 17, "老周未让初始补给 +1");
  assert.equal(expBonus.state0.vigor, 100);
  assert.equal(expBonus.state0.node2Already, true, "已救出的隼节点应标记已安置");
  assert.equal(expBonus.state0.bonuses.restHeal, 5, "白露未让休息恢复 +5");
  assert.equal(expBonus.state0.bonuses.dangerReduction, 1, "隼未让路段折损 -1");
  assert.equal(expBonus.state0.bonuses.startSupplies, 1, "老周未让初始补给 +1");
  assert.equal(expBonus.state0.bonuses.defeatRetain, 0.65, "阿七未让失败保留 +15%");
  assert.equal(expBonus.loseResult.victory, false);
  assert.equal(expBonus.loseResult.shardTotal, 13, "阿七+失败保留应带回 65% 星尘（20→13）");
  assert.equal(expBonus.matWin, 48, "阿岚未让远征建材收益 +25%（39×1.25=floor 48）");
  // 节点2显示已安置；搜刮不重复救援
  await page.click('[data-exp-action="press"]');
  await page.waitForTimeout(60);
  const atNode2Again = await page.evaluate(() => ({
    line: document.getElementById("exp-survivor").textContent,
    shown: getComputedStyle(document.getElementById("exp-survivor")).display !== "none",
    count: window.__STARBLADE_STRONGHOLD__.store.survivorCount(),
  }));
  assert.equal(atNode2Again.shown, true); assert.ok(atNode2Again.line.includes("已安置在据点") && atNode2Again.line.includes("隼"));
  await page.click('[data-exp-action="scavenge"]');
  await page.waitForTimeout(70);
  const dup = await page.evaluate(() => ({ rescued: window.__STARBLADE_EXPEDITION__.run.decisions.at(-1).rescued, count: window.__STARBLADE_STRONGHOLD__.store.survivorCount(), logCount: window.__STARBLADE_EXPEDITION__.run.rescuedLog.length }));
  assert.equal(dup.rescued, null, "已救出的幸存者不应重复救援");
  assert.equal(dup.count, 6);
  assert.equal(dup.logCount, 0);
  // 全程赶路失败：建材收益 16→20（+25%）并记录
  const defeatGain = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__, sh = window.__STARBLADE_STRONGHOLD__;
    exp.start(1);
    const before = { materials: sh.store.data.materials, expeditions: sh.store.data.expeditions };
    let guard = 0;
    while (exp.run.active && guard++ < 30) exp.act("press");
    return {
      result: { ...exp.run.result }, before, after: { materials: sh.store.data.materials, expeditions: sh.store.data.expeditions },
      lastReward: { ...sh.store.data.lastReward },
    };
  });
  assert.equal(defeatGain.result.victory, false); assert.equal(defeatGain.result.nodesCleared, 17); assert.equal(defeatGain.result.reason, "补给耗尽");
  assert.equal(defeatGain.after.materials - defeatGain.before.materials, 21, "阿岚未让失败带回建材 17→21");
  assert.equal(defeatGain.after.expeditions - defeatGain.before.expeditions, 1);
  assert.equal(defeatGain.lastReward.materials, 21);
  await page.click("#exp-close");
  await page.waitForTimeout(110);

  // 6) 刷新持久化与 1920×1080 布局
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_EXPEDITION__ && window.__STARBLADE_STRONGHOLD__ && window.__STARBLADE_FISHING__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(280);
  const persisted = await page.evaluate(() => {
    const sh = window.__STARBLADE_STRONGHOLD__;
    const exp = window.__STARBLADE_EXPEDITION__;
    const bonuses = sh.getExpeditionBonuses();
    return { ids: sh.store.getSurvivorIds(), count: sh.store.survivorCount(), bonuses: { startSupplies: bonuses.startSupplies, restHeal: bonuses.restHeal, dangerReduction: bonuses.dangerReduction, defeatRetain: bonuses.defeatRetain }, matWin: sh.materialsForResult({ victory: true, nodesCleared: 20, relics: 2 }) };
  });
  assert.deepEqual(persisted.ids, ["sun", "alan", "bailu", "aqi", "laozhou", "xiaoman"], "刷新后幸存者入住状态丢失");
  assert.equal(persisted.count, 6);
  assert.equal(persisted.bonuses.startSupplies, 1); assert.equal(persisted.bonuses.restHeal, 5); assert.equal(persisted.bonuses.dangerReduction, 1); assert.equal(persisted.bonuses.defeatRetain, 0.65);
  assert.equal(persisted.matWin, 48);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.click("#btn-armory");
  await page.waitForTimeout(100);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(120);
  const fit1080 = await page.evaluate(() => {
    const ov = document.getElementById("stronghold-overlay");
    const modal = ov.querySelector(".sh-modal").getBoundingClientRect();
    return {
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      slots: [...ov.querySelectorAll("[data-sh-survivor]")].length,
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }),
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.equal(fit1080.slots, 6);
  assert.ok(fit1080.modal.l >= 0 && fit1080.modal.t >= 0 && fit1080.modal.r <= 1920 && fit1080.modal.b <= 1080, `1920×1080 据点弹层超出视口：${JSON.stringify(fit1080.modal)}`);
  assert.equal(fit1080.buttonsInView, true);
  assert.ok(fit1080.overflow.sw <= fit1080.overflow.iw && fit1080.overflow.sh <= fit1080.overflow.ih);
  await page.click("#sh-close");
  await page.waitForTimeout(90);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    survivors: SV.SURVIVORS.map(s => ({ id: s.id, name: s.name, role: s.role, functionName: s.functionName, bonus: s.bonus })),
    rescue: { node2: atNode2, afterRescue: { rescuedLog: afterRescue.rescuedLog, strongholdSurvivors: afterRescue.strongholdSurvivors, log: afterRescue.log }, all: { runs: allRescued.runs, ids: allRescued.ids, events: allRescued.rescueEvents } },
    stronghold: { initHeader: shInit.header, oneHeader: shAfterOne.header, allHeader: shAll.header, allSummary: shAll.summary, modal720: shAll.modal },
    fishing: fishingUi,
    bonuses: { state0: expBonus.state0.bonuses, matWin: expBonus.matWin, loseResult: expBonus.loseResult, defeatGain },
    persisted, fit1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0164 幸存者检查通过");
} finally {
  await browser?.close();
  server.kill();
}
