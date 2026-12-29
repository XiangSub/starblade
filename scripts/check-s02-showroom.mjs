// V0165 陈列室检查：击败 Boss 与完成挑战变成实体展品，持久展示且接入远征/据点/垂钓/幸存者。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-showroom.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const SR = await import("../src/showroom.js");
const { registry } = await import("../src/registry.js");
assert.equal(SR.BOSS_EXHIBITS.length, 20, "Boss 展品目录应覆盖全部 20 个首领");
assert.deepEqual(SR.BOSS_EXHIBITS.map(b => b.id), registry.bosses.all.map(b => b.id));
assert.equal(new Set(SR.BOSS_EXHIBITS.map(b => b.id)).size, 20);
for (const b of SR.BOSS_EXHIBITS) assert.ok(b.id && b.name && b.color && b.icon && b.kind, `${b.id} 展品目录不完整`);
assert.equal(SR.SHOWROOM_CHALLENGES.length, 6, "应有 6 项挑战展牌");
assert.equal(new Set(SR.SHOWROOM_CHALLENGES.map(c => c.id)).size, 6);
assert.deepEqual(SR.SHOWROOM_CHALLENGES.map(c => c.id), ["expedition_clear", "stronghold_max", "fishing_relic", "fishing_bonk", "survivors_all", "campaign_clear"]);
for (const c of SR.SHOWROOM_CHALLENGES) assert.ok(c.name && c.icon && c.color && c.desc, `${c.id} 挑战配置不完整`);
assert.ok(SR.BOSS_EXHIBIT_BY_ID.lord_ice); assert.ok(SR.BOSS_EXHIBIT_BY_ID.boss);

// 纯数据增减与清洗
{
  const d = SR.createShowroomData(null);
  assert.deepEqual(d, { bosses: {}, challenges: {}, defeatedTotal: 0, challengesTotal: 0, updatedAt: 0 });
  assert.equal(SR.recordShowroomBoss(d, "not_a_boss").ok, false);
  assert.equal(SR.recordShowroomChallenge(d, "not_a_chal").ok, false);
  const b1 = SR.recordShowroomBoss(d, "lord_ice", { time: 1000 });
  assert.equal(b1.ok, true); assert.equal(b1.newExhibit, true); assert.equal(b1.kills, 1);
  assert.equal(d.bosses.lord_ice.kills, 1); assert.equal(d.bosses.lord_ice.firstAt, 1000);
  const b2 = SR.recordShowroomBoss(d, "lord_ice", { time: 2000 });
  assert.equal(b2.ok, true); assert.equal(b2.newExhibit, false); assert.equal(b2.kills, 2);
  assert.equal(d.bosses.lord_ice.firstAt, 1000); assert.equal(d.bosses.lord_ice.lastAt, 2000);
  assert.equal(d.defeatedTotal, 2);
  const b3 = SR.recordShowroomBoss(d, "boss", { time: 3000 });
  assert.equal(b3.newExhibit, true); assert.equal(d.defeatedTotal, 3);
  const c1 = SR.recordShowroomChallenge(d, "fishing_relic", 4000);
  assert.equal(c1.ok, true); assert.equal(c1.newExhibit, true); assert.equal(c1.times, 1);
  const c2 = SR.recordShowroomChallenge(d, "fishing_relic", 5000);
  assert.equal(c2.newExhibit, false); assert.equal(c2.times, 2);
  assert.equal(d.challenges.fishing_relic.firstAt, 4000); assert.equal(d.challenges.fishing_relic.lastAt, 5000);
  assert.equal(d.challengesTotal, 2);
  assert.deepEqual(SR.showroomCounts(d), { bosses: 2, bossesMax: 20, challenges: 1, challengesMax: 6, total: 3 });
  const clean = SR.createShowroomData({ bosses: { lord_ice: { kills: 3, firstAt: 1, lastAt: 2 }, bogus: { kills: 9 } }, challenges: { fishing_bonk: { times: 0 }, nope: {} }, updatedAt: 77 });
  assert.deepEqual(Object.keys(clean.bosses), ["lord_ice"]);
  assert.equal(clean.bosses.lord_ice.kills, 3);
  assert.deepEqual(Object.keys(clean.challenges), ["fishing_bonk"]);
  assert.equal(clean.challenges.fishing_bonk.times, 1);
  assert.equal(clean.updatedAt, 77);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14631 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_SHOWROOM__ && window.__STARBLADE_EXPEDITION__ && window.__STARBLADE_STRONGHOLD__ && window.__STARBLADE_FISHING__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; for (const k of ["starblade_showroom_v1", "starblade_stronghold_v1", "starblade_expedition_v1", "starblade_fishing_v1"]) localStorage.removeItem(k); });
  await page.waitForTimeout(280);

  // 1) 据点→陈列室：初始空展厅与 1280×720 布局
  await page.click("#btn-armory");
  await page.waitForTimeout(110);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(110);
  assert.equal(await page.locator("#sh-open-showroom").count(), 1, "据点缺少陈列室入口");
  await page.click("#sh-open-showroom");
  await page.waitForTimeout(130);
  const initial = await page.evaluate(() => {
    const ov = document.getElementById("showroom-overlay");
    const modal = ov.querySelector(".show-modal").getBoundingClientRect();
    return {
      open: !ov.classList.contains("hidden"),
      strongholdHidden: document.getElementById("stronghold-overlay").classList.contains("hidden"),
      armoryHidden: document.getElementById("armory-overlay").classList.contains("hidden"),
      titleHidden: document.getElementById("title-overlay").classList.contains("hidden"),
      stats: { bosses: document.getElementById("show-boss-count").textContent, challenges: document.getElementById("show-challenge-count").textContent },
      bossSlots: [...ov.querySelectorAll("[data-show-boss]")].map(e => ({ id: e.dataset.showBoss, owned: e.classList.contains("owned"), text: e.textContent.replace(/\s+/g, " ").trim() })),
      challenges: [...ov.querySelectorAll("[data-show-challenge]")].map(e => ({ id: e.dataset.showChallenge, done: e.classList.contains("done"), text: e.textContent.replace(/\s+/g, " ").trim() })),
      empty: { hidden: document.getElementById("show-empty").classList.contains("hidden"), text: document.getElementById("show-empty").textContent },
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(initial.open, true); assert.equal(initial.strongholdHidden, true); assert.equal(initial.armoryHidden, true); assert.equal(initial.titleHidden, true);
  assert.deepEqual(initial.stats, { bosses: "0 / 20", challenges: "0 / 6" });
  assert.equal(initial.bossSlots.length, 20); assert.ok(initial.bossSlots.every(s => !s.owned && s.text.includes("？？？") && s.text.includes("未击败")));
  assert.equal(initial.challenges.length, 6); assert.ok(initial.challenges.every(c => !c.done && c.text.includes("未完成")));
  assert.equal(initial.empty.hidden, false); assert.ok(initial.empty.text.includes("陈列室空空如也"));
  assert.ok(initial.modal.l >= 0 && initial.modal.t >= 0 && initial.modal.r <= 1280 && initial.modal.b <= 720, `1280×720 陈列室弹层超出视口：${JSON.stringify(initial.modal)}`);
  assert.ok(initial.overflow.sw <= initial.overflow.iw && initial.overflow.sh <= initial.overflow.ih, "陈列室弹层导致页面溢出");
  assert.equal(initial.buttonsInView, true, "陈列室按钮超出视口");
  await page.click("#show-close-btn");
  await page.waitForTimeout(110);
  assert.equal(await page.evaluate(() => document.getElementById("showroom-overlay").classList.contains("hidden") && !document.getElementById("stronghold-overlay").classList.contains("hidden")), true, "关闭陈列室未返回据点");

  // 2) 击败 Boss 事件 → 实体展品 + 重复击败累计次数
  const bossHooks = await page.evaluate(() => {
    const g = window.__STARBLADE__, sr = window.__STARBLADE_SHOWROOM__;
    g.events.emit("kill", { enemy: { id: "e1", type: "rusher", isBoss: false, isLord: false }, isBarrelKill: false });
    g.events.emit("kill", { enemy: { id: "e2", type: "lord_ice", isBoss: true, isLord: true }, isBarrelKill: false });
    g.events.emit("kill", { enemy: { id: "e3", type: "lord_ice", isBoss: true, isLord: true }, isBarrelKill: false });
    g.events.emit("kill", { enemy: { id: "e4", type: "boss", isBoss: true }, isBarrelKill: false });
    return {
      bosses: { ...sr.store.data.bosses }, defeatedTotal: sr.store.data.defeatedTotal,
      hasRusher: !!sr.store.data.bosses.rusher,
      saved: JSON.parse(localStorage.getItem("starblade_showroom_v1") || "{}").bosses,
    };
  });
  assert.equal(bossHooks.hasRusher, false, "普通敌人不应成为 Boss 展品");
  assert.equal(bossHooks.bosses.lord_ice.kills, 2, "重复击败 Boss 应累计次数");
  assert.equal(bossHooks.bosses.boss.kills, 1);
  assert.equal(bossHooks.defeatedTotal, 3);
  assert.equal(bossHooks.saved.lord_ice.kills, 2);
  await page.click("#sh-open-showroom");
  await page.waitForTimeout(110);
  const bossUI = await page.evaluate(() => {
    const ov = document.getElementById("showroom-overlay");
    const li = ov.querySelector('[data-show-boss="lord_ice"]');
    const bo = ov.querySelector('[data-show-boss="boss"]');
    const un = ov.querySelector('[data-show-boss="lord_market"]');
    return {
      stats: document.getElementById("show-boss-count").textContent,
      ownedCount: ov.querySelectorAll(".show-pedestal.owned").length,
      li: { owned: li.classList.contains("owned"), text: li.textContent.replace(/\s+/g, " ").trim() },
      bo: { owned: bo.classList.contains("owned"), text: bo.textContent.replace(/\s+/g, " ").trim() },
      un: { owned: un.classList.contains("owned"), text: un.textContent.replace(/\s+/g, " ").trim() },
      emptyHidden: document.getElementById("show-empty").classList.contains("hidden"),
    };
  });
  assert.equal(bossUI.stats, "2 / 20");
  assert.equal(bossUI.ownedCount, 2);
  assert.equal(bossUI.li.owned, true); assert.ok(bossUI.li.text.includes(SR.BOSS_EXHIBIT_BY_ID.lord_ice.name) && bossUI.li.text.includes("击败 ×2"));
  assert.equal(bossUI.bo.owned, true); assert.ok(bossUI.bo.text.includes(SR.BOSS_EXHIBIT_BY_ID.boss.name) && bossUI.bo.text.includes("击败 ×1"));
  assert.equal(bossUI.un.owned, false); assert.ok(bossUI.un.text.includes("？？？"));
  assert.equal(bossUI.emptyHidden, true);

  // 3) 六项挑战通过真实事件/玩法完成并成为展牌
  const challenges = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const exp = window.__STARBLADE_EXPEDITION__;
    const sh = window.__STARBLADE_STRONGHOLD__;
    const fish = window.__STARBLADE_FISHING__;
    const sr = window.__STARBLADE_SHOWROOM__;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const out = {};
    // 3.1 快速试炼通关挑战：低于 10 关不触发，第 10 关（stage 9）通关触发；重打通关累计次数
    g.events.emit("clear", { stage: 4, endless: false });
    out.campaignBefore = !!sr.store.data.challenges.campaign_clear;
    g.events.emit("clear", { stage: 9, endless: true });
    out.campaignEndlessIgnored = !!sr.store.data.challenges.campaign_clear;
    g.events.emit("clear", { stage: 9, endless: false });
    out.campaignAfter = sr.store.data.challenges.campaign_clear ? { ...sr.store.data.challenges.campaign_clear } : null;
    g.events.emit("clear", { stage: 9, endless: false });
    out.campaignTimes = sr.store.data.challenges.campaign_clear?.times || 0;
    // 3.2 远征归航：种子 20261227 规划策略胜利（此前无幸存者节点触发）
    exp.start(20261227);
    let guard = 0;
    while (exp.run.active && guard++ < 60) {
      const r = exp.run, n = r.node;
      let act = r.vigor <= 55 ? "rest" : (n?.type === "cache" || n?.type === "shrine") ? "scavenge" : r.supplies <= 11 ? "scavenge" : (r.supplies <= 13 && r.vigor > 70) ? "scavenge" : "press";
      if (!r.canAct(act).ok) act = r.canAct("press").ok ? "press" : "rest";
      exp.act(act);
    }
    out.expedition = { victory: exp.run.result?.victory, challenge: sr.store.data.challenges.expedition_clear ? { ...sr.store.data.challenges.expedition_clear } : null };
    // 3.3 据点满级：三座设施升满触发
    sh.addMaterials(500);
    for (const id of ["workshop", "workshop", "workshop", "medbay", "medbay", "medbay", "radar", "radar", "radar"]) sh.upgrade(id);
    out.stronghold = { levels: { ...sh.store.data.levels }, challenge: sr.store.data.challenges.stronghold_max ? { ...sr.store.data.challenges.stronghold_max } : null };
    // 3.4 冰湖垂钓：真实一轮 5 次收竿与怪鱼敲晕触发遗物/怪鱼挑战
    fish.startTrip(20261227);
    const seen = new Set();
    for (let i = 0; i < 6 && !(seen.has("relic") && seen.has("monster_bonked")); i++) {
      if (fish.session.casts <= 0) fish.restock();
      const c = fish.cast(); if (!c.ok) break;
      fish.fastForward(fish.session.waitTimer + 0.02);
      const res = fish.reel();
      if (res.kind === "relic") seen.add("relic");
      if (res.kind === "monster") { fish.bonk(); seen.add("monster_bonked"); }
      await sleep(0);
    }
    out.fishing = {
      seen: [...seen],
      relicChallenge: sr.store.data.challenges.fishing_relic ? { ...sr.store.data.challenges.fishing_relic } : null,
      bonkChallenge: sr.store.data.challenges.fishing_bonk ? { ...sr.store.data.challenges.fishing_bonk } : null,
    };
    // 3.5 幸存者全救：远征种子 1 策略救出六人触发
    let rescuedRuns = 0;
    for (let seed = 1; seed <= 6 && sh.store.survivorCount() < 6; seed++) {
      rescuedRuns++;
      exp.start(seed);
      let g2 = 0;
      while (exp.run.active && g2++ < 80) {
        const r = exp.run, n = r.node;
        let act;
        if (n.survivor && !r.rescuedIds.has(n.survivor.id) && r.supplies >= 2) act = "scavenge";
        else if (r.vigor <= 55 && r.supplies >= 2) act = "rest";
        else if (r.supplies <= 9) act = "scavenge";
        else act = "press";
        if (!r.canAct(act).ok) act = r.canAct("press").ok ? "press" : r.canAct("rest").ok ? "rest" : null;
        if (!act) break;
        exp.act(act);
      }
    }
    out.survivors = { rescuedRuns, count: sh.store.survivorCount(), challenge: sr.store.data.challenges.survivors_all ? { ...sr.store.data.challenges.survivors_all } : null };
    // 3.6 全 20 位 Boss 都击败：填满首领展厅
    for (const id of sr.constructor === Object ? [] : []) { /* noop */ }
    const bossIds = [...document.querySelectorAll("#showroom-overlay [data-show-boss]")].map(e => e.dataset.showBoss);
    for (const id of bossIds) g.events.emit("kill", { enemy: { id: "fake-" + id, type: id, isBoss: true, isLord: id.startsWith("lord_") }, isBarrelKill: false });
    out.counts = sr.store.counts();
    out.allChallenges = Object.keys(sr.store.data.challenges).sort();
    out.saved = JSON.parse(localStorage.getItem("starblade_showroom_v1") || "{}");
    return out;
  });
  assert.equal(challenges.campaignBefore, false); assert.equal(challenges.campaignEndlessIgnored, false);
  assert.ok(challenges.campaignAfter && challenges.campaignAfter.times === 1);
  assert.equal(challenges.campaignTimes, 2, "重复通关应累计挑战次数");
  assert.equal(challenges.expedition.victory, true); assert.ok(challenges.expedition.challenge && challenges.expedition.challenge.times === 1);
  assert.deepEqual(challenges.stronghold.levels, { workshop: 3, medbay: 3, radar: 3 }); assert.ok(challenges.stronghold.challenge && challenges.stronghold.challenge.times === 1);
  assert.ok(challenges.fishing.seen.includes("relic") && challenges.fishing.seen.includes("monster_bonked"));
  assert.ok(challenges.fishing.relicChallenge && challenges.fishing.relicChallenge.times === 1);
  assert.ok(challenges.fishing.bonkChallenge && challenges.fishing.bonkChallenge.times === 1);
  assert.equal(challenges.survivors.count, 6); assert.ok(challenges.survivors.challenge && challenges.survivors.challenge.times === 1);
  assert.deepEqual(challenges.allChallenges, [...SR.SHOWROOM_CHALLENGES.map(c => c.id)].sort());
  assert.equal(challenges.counts.bosses, 20, "全部 20 位 Boss 应成为展品");
  assert.equal(challenges.counts.challenges, 6);
  assert.equal(challenges.saved.bosses.lord_ice.kills, 3, "Boss 累计击败次数应保留 2+1");
  assert.equal(challenges.saved.challenges.campaign_clear.times, 2);

  // 4) 展厅 UI 全满：20 Boss 展品 + 6 挑战展牌 + 次数展示 + 布局
  const fullUI = await page.evaluate(() => {
    const sr = window.__STARBLADE_SHOWROOM__;
    sr.render();
    const ov = document.getElementById("showroom-overlay");
    const modal = ov.querySelector(".show-modal").getBoundingClientRect();
    const empty = document.getElementById("show-empty");
    return {
      stats: { bosses: document.getElementById("show-boss-count").textContent, challenges: document.getElementById("show-challenge-count").textContent },
      bossOwned: ov.querySelectorAll(".show-pedestal.owned").length,
      bossLocked: ov.querySelectorAll(".show-pedestal:not(.owned)").length,
      challengeDone: ov.querySelectorAll(".show-challenge.done").length,
      li: ov.querySelector('[data-show-boss="lord_ice"]').textContent.replace(/\s+/g, " ").trim(),
      campaign: ov.querySelector('[data-show-challenge="campaign_clear"]').textContent.replace(/\s+/g, " ").trim(),
      bonk: ov.querySelector('[data-show-challenge="fishing_bonk"]').textContent.replace(/\s+/g, " ").trim(),
      emptyHidden: empty.classList.contains("hidden"),
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.deepEqual(fullUI.stats, { bosses: "20 / 20", challenges: "6 / 6" });
  assert.equal(fullUI.bossOwned, 20); assert.equal(fullUI.bossLocked, 0);
  assert.equal(fullUI.challengeDone, 6);
  assert.ok(fullUI.li.includes(SR.BOSS_EXHIBIT_BY_ID.lord_ice.name) && fullUI.li.includes("击败 ×3"));
  assert.ok(fullUI.campaign.includes("已完成 ×2") && fullUI.campaign.includes("星渊破局"));
  assert.ok(fullUI.bonk.includes("已完成 ×1") && fullUI.bonk.includes("怪鱼克星"));
  assert.equal(fullUI.emptyHidden, true);
  assert.ok(fullUI.modal.l >= 0 && fullUI.modal.t >= 0 && fullUI.modal.r <= 1280 && fullUI.modal.b <= 720, `全满陈列室超出 1280×720：${JSON.stringify(fullUI.modal)}`);
  assert.ok(fullUI.overflow.sw <= fullUI.overflow.iw && fullUI.overflow.sh <= fullUI.overflow.ih);
  assert.equal(fullUI.buttonsInView, true);

  // 5) 刷新持久化 + 1920×1080 布局 + Esc 返回据点
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_SHOWROOM__ && window.__STARBLADE_STRONGHOLD__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(280);
  const persisted = await page.evaluate(() => {
    const sr = window.__STARBLADE_SHOWROOM__;
    return { counts: sr.store.counts(), lordIceKills: sr.store.data.bosses.lord_ice?.kills, campaignTimes: sr.store.data.challenges.campaign_clear?.times, totalBossKills: sr.store.data.defeatedTotal };
  });
  assert.equal(persisted.counts.bosses, 20, "刷新后 Boss 展品丢失");
  assert.equal(persisted.counts.challenges, 6, "刷新后挑战展牌丢失");
  assert.equal(persisted.lordIceKills, 3);
  assert.equal(persisted.campaignTimes, 2);
  assert.equal(persisted.totalBossKills, 23);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.click("#btn-armory");
  await page.waitForTimeout(100);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(100);
  await page.click("#sh-open-showroom");
  await page.waitForTimeout(120);
  const fit1080 = await page.evaluate(() => {
    const ov = document.getElementById("showroom-overlay");
    const modal = ov.querySelector(".show-modal").getBoundingClientRect();
    return {
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      owned: ov.querySelectorAll(".show-pedestal.owned").length,
      done: ov.querySelectorAll(".show-challenge.done").length,
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }),
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.equal(fit1080.owned, 20); assert.equal(fit1080.done, 6);
  assert.ok(fit1080.modal.l >= 0 && fit1080.modal.t >= 0 && fit1080.modal.r <= 1920 && fit1080.modal.b <= 1080, `1920×1080 陈列室弹层超出视口：${JSON.stringify(fit1080.modal)}`);
  assert.equal(fit1080.buttonsInView, true);
  assert.ok(fit1080.overflow.sw <= fit1080.overflow.iw && fit1080.overflow.sh <= fit1080.overflow.ih);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(110);
  const escBack = await page.evaluate(() => ({
    showroomHidden: document.getElementById("showroom-overlay").classList.contains("hidden"),
    strongholdOpen: !document.getElementById("stronghold-overlay").classList.contains("hidden"),
  }));
  assert.equal(escBack.showroomHidden, true); assert.equal(escBack.strongholdOpen, true, "Esc 关闭陈列室未返回据点");
  await page.click("#sh-close-btn");
  await page.waitForTimeout(80);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    catalog: { bosses: SR.BOSS_EXHIBITS.length, challenges: SR.SHOWROOM_CHALLENGES.map(c => ({ id: c.id, name: c.name })) },
    initial: { stats: initial.stats, bossSlots: initial.bossSlots.length, challenges: initial.challenges.length, modal: initial.modal },
    bossHooks, bossUI,
    challenges: { campaign: challenges.campaignAfter, campaignTimes: challenges.campaignTimes, expedition: challenges.expedition, stronghold: challenges.stronghold, fishing: challenges.fishing, survivors: challenges.survivors, counts: challenges.counts, all: challenges.allChallenges },
    fullUI, persisted, fit1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0165 陈列室检查通过");
} finally {
  await browser?.close();
  server.kill();
}
