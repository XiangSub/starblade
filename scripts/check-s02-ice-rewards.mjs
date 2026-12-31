// V0170 冰海通关奖励检查：远征通关解锁新称号、剑姬外观、冰海版标题画面，可切换并持久化。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-ice-rewards.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const IR = await import("../src/ice-clear-rewards.js");
assert.equal(IR.ICE_CLEAR_SAVE_KEY, "starblade_ice_clear_rewards_v1");
assert.deepEqual(IR.ICE_CLEAR_REWARD_IDS, ["title", "swordMaiden", "titleTheme"]);
assert.equal(IR.ICE_CLEAR_REWARDS.length, 3);
for (const r of IR.ICE_CLEAR_REWARDS) assert.ok(r.name && r.en && r.icon && r.color && r.desc, `${r.id} 奖励配置不完整`);
assert.ok(IR.ICE_CLEAR_REWARD_BY_ID.title.name.includes("冰海归航者"));
assert.ok(IR.ICE_CLEAR_REWARD_BY_ID.swordMaiden.name.includes("霜刃剑姬"));
assert.ok(IR.ICE_CLEAR_REWARD_BY_ID.titleTheme.name.includes("冰海版标题画面"));

// 纯数据：初始锁定、首次解锁全部装备、重复解锁不覆盖开关、切换、清洗
{
  const d = IR.createIceClearData(null);
  assert.equal(d.unlocked, false);
  for (const id of IR.ICE_CLEAR_REWARD_IDS) { assert.equal(d[id].unlocked, false); assert.equal(d[id].equipped, true); }
  assert.equal(IR.toggleIceClearReward(d, "title").ok, false, "未解锁不能切换");
  assert.equal(IR.isIceRewardEquipped(d, "title"), false);
  const u1 = IR.unlockIceClearRewards(d, { source: "expedition_victory", time: 1000 });
  assert.equal(u1.ok, true); assert.equal(u1.firstTime, true);
  assert.equal(d.unlocked, true); assert.equal(d.unlockedAt, 1000); assert.equal(d.source, "expedition_victory");
  for (const id of IR.ICE_CLEAR_REWARD_IDS) { assert.equal(d[id].unlocked, true); assert.equal(d[id].equipped, true); assert.equal(IR.isIceRewardEquipped(d, id), true); }
  assert.equal(IR.toggleIceClearReward(d, "titleTheme").equipped, false);
  assert.equal(IR.isIceRewardEquipped(d, "titleTheme"), false);
  const u2 = IR.unlockIceClearRewards(d, { time: 2000 });
  assert.equal(u2.ok, true); assert.equal(u2.firstTime, false);
  assert.equal(d.unlockedAt, 1000, "重复解锁不应改写首次时间");
  assert.equal(d.titleTheme.equipped, false, "重复解锁不应重新启用已停用奖励");
  assert.equal(IR.toggleIceClearReward(d, "titleTheme").equipped, true);
  assert.equal(IR.toggleIceClearReward(d, "swordMaiden").equipped, false);
  assert.equal(IR.toggleIceClearReward(d, "wat").ok, false);
  const clean = IR.createIceClearData({ unlocked: true, title: { unlocked: true, equipped: false }, swordMaiden: { equipped: false }, bogus: {} });
  assert.equal(clean.unlocked, true); assert.equal(clean.title.equipped, false); assert.equal(clean.swordMaiden.unlocked, true); assert.equal(clean.swordMaiden.equipped, false); assert.equal(clean.titleTheme.unlocked, true); assert.equal(clean.titleTheme.equipped, true);
  const lockedRaw = IR.createIceClearData({ unlocked: false, title: { unlocked: true, equipped: false } });
  assert.equal(lockedRaw.unlocked, false); assert.equal(lockedRaw.title.unlocked, true); assert.equal(lockedRaw.title.equipped, false);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14581 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", '{"lesson":"done"}'); }); // 不走新手教学
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_ICE_REWARDS__ && window.__STARBLADE_STRONGHOLD__ && window.__STARBLADE_EXPEDITION__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; for (const k of ["starblade_ice_clear_rewards_v1", "starblade_expedition_v1", "starblade_expedition_journal_v1", "starblade_stronghold_v1", "starblade_showroom_v1", "starblade_double_tickets_v1", "starblade_crafting_v1", "starblade_fishing_v1", "starblade_companion_quests_v1"]) localStorage.removeItem(k); });
  await page.waitForTimeout(350);

  // 1) 解锁前：标题保持原雨夜版；据点奖励页锁定
  const lockedTitle = await page.evaluate(() => {
    const t = document.getElementById("title-overlay");
    const r = t.querySelector(".title-card").getBoundingClientRect();
    return {
      classes: t.className, kicker: t.querySelector(".title-kicker")?.textContent,
      sub: t.querySelector(".game-title span")?.textContent,
      scene: !!document.getElementById("ice-title-scene"), badge: !!document.getElementById("title-ice-title-badge"), maiden: !!document.getElementById("title-ice-maiden"),
      bodyClasses: document.body.className, buttons: [...t.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).map(b => b.id),
      card: { l: r.left, t: r.top, r: r.right, b: r.bottom },
      buttonsInView: [...t.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const x = b.getBoundingClientRect(); return x.left >= -1 && x.top >= -1 && x.right <= innerWidth + 1 && x.bottom <= innerHeight + 1; }),
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.ok(!lockedTitle.classes.includes("ice-title-theme")); assert.equal(lockedTitle.kicker, "雨夜屋顶 · 裂渊城"); assert.equal(lockedTitle.sub, "STARBLADE · ABYSSAL OVERDRIVE");
  assert.equal(lockedTitle.scene, false); assert.equal(lockedTitle.badge, false); assert.equal(lockedTitle.maiden, false);
  assert.deepEqual(lockedTitle.buttons, ["btn-adventure", "btn-new-game", "btn-trial-gate", "btn-armory", "btn-saves", "btn-settings"]);
  assert.equal(lockedTitle.buttonsInView, true); assert.ok(lockedTitle.overflow.sw <= lockedTitle.overflow.iw && lockedTitle.overflow.sh <= lockedTitle.overflow.ih);

  await page.click("#btn-armory");
  await page.waitForTimeout(110);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(110);
  assert.equal(await page.locator("#sh-open-ice-rewards").count(), 1, "据点缺少冰海奖励入口");
  await page.click("#sh-open-ice-rewards");
  await page.waitForTimeout(120);
  const lockedUI = await page.evaluate(() => {
    const ov = document.getElementById("ice-reward-overlay");
    const modal = ov.querySelector(".icr-modal").getBoundingClientRect();
    return {
      open: !ov.classList.contains("hidden"),
      strongholdHidden: document.getElementById("stronghold-overlay").classList.contains("hidden"),
      state: document.getElementById("ice-reward-state").textContent,
      banner: document.getElementById("ice-reward-banner").textContent,
      bannerClass: document.getElementById("ice-reward-banner").className,
      cards: [...ov.querySelectorAll("[data-ice-reward]")].map(c => ({ id: c.dataset.iceReward, unlocked: c.classList.contains("unlocked"), status: c.querySelector("[data-ice-status]")?.textContent, btn: c.querySelector("[data-ice-toggle]")?.textContent, disabled: !!c.querySelector("[data-ice-toggle]")?.disabled })),
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(lockedUI.open, true); assert.equal(lockedUI.strongholdHidden, true);
  assert.equal(lockedUI.state, "未解锁"); assert.ok(lockedUI.banner.includes("尚未解锁") && lockedUI.banner.includes("冰海归航者") && lockedUI.banner.includes("霜刃剑姬"));
  assert.equal(lockedUI.cards.length, 3); assert.deepEqual(lockedUI.cards.map(c => c.id), ["title", "swordMaiden", "titleTheme"]);
  assert.ok(lockedUI.cards.every(c => !c.unlocked && c.disabled && c.status.includes("未解锁") && c.btn === "未解锁"));
  assert.ok(lockedUI.modal.l >= 0 && lockedUI.modal.t >= 0 && lockedUI.modal.r <= 1280 && lockedUI.modal.b <= 720, `锁定奖励弹层超出 1280×720：${JSON.stringify(lockedUI.modal)}`);
  assert.ok(lockedUI.overflow.sw <= lockedUI.overflow.iw && lockedUI.overflow.sh <= lockedUI.overflow.ih);
  assert.equal(lockedUI.buttonsInView, true);
  await page.click("#ice-reward-close-btn");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("ice-reward-overlay").classList.contains("hidden") && !document.getElementById("stronghold-overlay").classList.contains("hidden")), true, "关闭奖励页未返回据点");
  await page.click("#sh-close-btn");
  await page.waitForTimeout(90);
  await page.click("#btn-armory-close");
  await page.waitForTimeout(110);
  assert.equal(await page.evaluate(() => !document.getElementById("title-overlay").classList.contains("hidden") && window.__STARBLADE__.mode === "title"), true, "应返回标题界面");

  // 2) 真实冰海远征通关（种子 20261227）自动解锁三项奖励
  const unlocked = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__, ir = window.__STARBLADE_ICE_REWARDS__;
    exp.start(20261227);
    let guard = 0;
    while (exp.run.active && guard++ < 60) {
      const r = exp.run, n = r.node;
      let act = r.vigor <= 55 ? "rest" : (n?.type === "cache" || n?.type === "shrine") ? "scavenge" : r.supplies <= 11 ? "scavenge" : (r.supplies <= 13 && r.vigor > 70) ? "scavenge" : "press";
      if (!r.canAct(act).ok) act = r.canAct("press").ok ? "press" : "rest";
      exp.act(act);
    }
    return { victory: exp.run.result.victory, unlocked: ir.store.data.unlocked, data: JSON.parse(JSON.stringify(ir.store.data)), saved: JSON.parse(localStorage.getItem("starblade_ice_clear_rewards_v1") || "{}"), toast: document.getElementById("toast-stack").textContent };
  });
  assert.equal(unlocked.victory, true);
  assert.equal(unlocked.unlocked, true); assert.equal(unlocked.data.unlocked, true); assert.equal(unlocked.data.source, "expedition_victory"); assert.ok(unlocked.data.unlockedAt > 0);
  for (const id of ["title", "swordMaiden", "titleTheme"]) { assert.equal(unlocked.data[id].unlocked, true); assert.equal(unlocked.data[id].equipped, true); }
  assert.equal(unlocked.saved.unlocked, true); assert.equal(unlocked.saved.title.equipped, true);
  await page.waitForTimeout(280);
  const themed = await page.evaluate(async () => {
    const t = document.getElementById("title-overlay");
    const img = document.querySelector("#title-ice-maiden img");
    if (img && !img.complete) await new Promise(res => { img.onload = res; img.onerror = res; setTimeout(res, 1200); });
    const card = t.querySelector(".title-card").getBoundingClientRect();
    const scene = document.getElementById("ice-title-scene");
    const badge = document.getElementById("title-ice-title-badge");
    const maiden = document.getElementById("title-ice-maiden");
    const aura = document.getElementById("ice-maiden-aura");
    return {
      classes: t.className, bodyClasses: document.body.className,
      kicker: t.querySelector(".title-kicker")?.textContent, sub: t.querySelector(".game-title span")?.textContent,
      scene: scene ? { exists: true, display: getComputedStyle(scene).display, children: scene.children.length, peaks: scene.querySelectorAll(".ice-peak").length, snow: !!scene.querySelector(".ice-snow"), aurora: !!scene.querySelector(".ice-aurora") } : { exists: false },
      badge: badge ? { display: getComputedStyle(badge).display, text: badge.textContent.replace(/\s+/g, " ").trim() } : null,
      maiden: maiden ? { display: getComputedStyle(maiden).display, text: maiden.textContent.replace(/\s+/g, " ").trim(), imgSrc: img?.getAttribute("src"), imgLoaded: !!(img && img.complete && img.naturalWidth > 0) } : null,
      auraDisplay: aura ? getComputedStyle(aura).display : null,
      titleCardStyle: { border: getComputedStyle(t.querySelector(".title-card")).borderColor, background: getComputedStyle(t.querySelector(".title-card")).backgroundImage.slice(0, 80) },
      overlayBackground: getComputedStyle(t).backgroundImage.slice(0, 120),
      buttons: [...t.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).map(b => b.id),
      buttonsInView: [...t.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const x = b.getBoundingClientRect(); return x.left >= -1 && x.top >= -1 && x.right <= innerWidth + 1 && x.bottom <= innerHeight + 1; }),
      card: { l: card.left, t: card.top, r: card.right, b: card.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.ok(themed.classes.includes("ice-title-theme") && themed.classes.includes("ice-has-title"));
  assert.ok(themed.bodyClasses.includes("sword-maiden-look") && themed.bodyClasses.includes("ice-theme-active"));
  assert.equal(themed.kicker, "霜寂星海 · 远征归航");
  assert.equal(themed.sub, "STARBLADE · FROST SEA EDITION");
  assert.equal(themed.scene.exists, true); assert.equal(themed.scene.display, "block"); assert.ok(themed.scene.peaks >= 2 && themed.scene.snow && themed.scene.aurora);
  assert.ok(themed.badge.display.includes("flex")); assert.ok(themed.badge.text.includes("称号") && themed.badge.text.includes("冰海归航者"));
  assert.equal(themed.maiden.display, "flex"); assert.ok(themed.maiden.text.includes("剑姬外观") && themed.maiden.text.includes("霜刃剑姬")); assert.equal(themed.maiden.imgSrc, "assets/portraits/hero-yuki-katana-arctic_zero.png"); assert.equal(themed.maiden.imgLoaded, true, "剑姬外观立绘未加载");
  assert.equal(themed.auraDisplay, "block");
  assert.ok(themed.overlayBackground.includes("gradient"), "冰海版标题背景未生效");
  assert.deepEqual(themed.buttons, ["btn-adventure", "btn-new-game", "btn-trial-gate", "btn-armory", "btn-saves", "btn-settings"], "冰海版标题不应改变按钮结构");
  assert.equal(themed.buttonsInView, true, "冰海版标题按钮超出视口");
  assert.ok(themed.card.l >= 0 && themed.card.t >= 0 && themed.card.r <= 1280 && themed.card.b <= 720, `冰海版标题卡超出 1280×720：${JSON.stringify(themed.card)}`);
  assert.ok(themed.overflow.sw <= themed.overflow.iw && themed.overflow.sh <= themed.overflow.ih, "冰海版标题页溢出");

  // 3) 奖励页已解锁，切换三项奖励并校验标题界面联动
  await page.click("#btn-armory");
  await page.waitForTimeout(100);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(100);
  await page.click("#sh-open-ice-rewards");
  await page.waitForTimeout(120);
  const unlockedUI = await page.evaluate(() => {
    const ov = document.getElementById("ice-reward-overlay");
    const modal = ov.querySelector(".icr-modal").getBoundingClientRect();
    return {
      state: document.getElementById("ice-reward-state").textContent,
      banner: document.getElementById("ice-reward-banner").textContent,
      bannerClass: document.getElementById("ice-reward-banner").className,
      cards: [...ov.querySelectorAll("[data-ice-reward]")].map(c => ({ id: c.dataset.iceReward, unlocked: c.classList.contains("unlocked"), equipped: c.classList.contains("equipped"), status: c.querySelector("[data-ice-status]")?.textContent, btn: c.querySelector("[data-ice-toggle]")?.textContent, disabled: !!c.querySelector("[data-ice-toggle]")?.disabled })),
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(unlockedUI.state, "已解锁"); assert.ok(unlockedUI.banner.includes("三项奖励已解锁") && unlockedUI.bannerClass.includes("unlocked"));
  assert.equal(unlockedUI.cards.length, 3); assert.ok(unlockedUI.cards.every(c => c.unlocked && c.equipped && c.status.includes("已启用") && c.btn === "停用" && !c.disabled));
  assert.ok(unlockedUI.modal.l >= 0 && unlockedUI.modal.t >= 0 && unlockedUI.modal.r <= 1280 && unlockedUI.modal.b <= 720, `已解锁奖励弹层超出 1280×720：${JSON.stringify(unlockedUI.modal)}`);
  assert.ok(unlockedUI.overflow.sw <= unlockedUI.overflow.iw && unlockedUI.overflow.sh <= unlockedUI.overflow.ih);
  assert.equal(unlockedUI.buttonsInView, true);
  // 切换冰海版标题画面
  await page.click('[data-ice-toggle="titleTheme"]');
  await page.waitForTimeout(90);
  const offTheme = await page.evaluate(() => {
    const t = document.getElementById("title-overlay");
    const card = document.querySelector('[data-ice-reward="titleTheme"]');
    return {
      equipped: window.__STARBLADE_ICE_REWARDS__.store.data.titleTheme.equipped,
      saved: JSON.parse(localStorage.getItem("starblade_ice_clear_rewards_v1") || "{}").titleTheme.equipped,
      classOn: t.classList.contains("ice-title-theme"), kicker: t.querySelector(".title-kicker")?.textContent, sub: t.querySelector(".game-title span")?.textContent,
      sceneDisplay: getComputedStyle(document.getElementById("ice-title-scene")).display,
      status: card.querySelector("[data-ice-status]").textContent, btn: card.querySelector("[data-ice-toggle]").textContent,
      bodyIce: document.body.classList.contains("ice-theme-active"),
      badgeStill: getComputedStyle(document.getElementById("title-ice-title-badge")).display,
      maidenStill: getComputedStyle(document.getElementById("title-ice-maiden")).display,
    };
  });
  assert.equal(offTheme.equipped, false); assert.equal(offTheme.saved, false); assert.equal(offTheme.classOn, false);
  assert.equal(offTheme.kicker, "雨夜屋顶 · 裂渊城"); assert.equal(offTheme.sub, "STARBLADE · ABYSSAL OVERDRIVE");
  assert.equal(offTheme.sceneDisplay, "none"); assert.ok(offTheme.status.includes("已停用") && offTheme.btn === "启用"); assert.equal(offTheme.bodyIce, false);
  assert.ok(offTheme.badgeStill.includes("flex")); assert.equal(offTheme.maidenStill, "flex", "停用标题画面不应隐藏称号/外观");
  await page.click('[data-ice-toggle="titleTheme"]');
  await page.waitForTimeout(70);
  // 切换剑姬外观
  await page.click('[data-ice-toggle="swordMaiden"]');
  await page.waitForTimeout(80);
  const offMaiden = await page.evaluate(() => ({
    equipped: window.__STARBLADE_ICE_REWARDS__.store.data.swordMaiden.equipped,
    bodyLook: document.body.classList.contains("sword-maiden-look"),
    maidenDisplay: getComputedStyle(document.getElementById("title-ice-maiden")).display,
    auraDisplay: getComputedStyle(document.getElementById("ice-maiden-aura")).display,
    badgeDisplay: getComputedStyle(document.getElementById("title-ice-title-badge")).display,
    status: document.querySelector('[data-ice-status="swordMaiden"]').textContent,
    saved: JSON.parse(localStorage.getItem("starblade_ice_clear_rewards_v1") || "{}").swordMaiden.equipped,
  }));
  assert.equal(offMaiden.equipped, false); assert.equal(offMaiden.bodyLook, false); assert.equal(offMaiden.maidenDisplay, "none"); assert.equal(offMaiden.auraDisplay, "none"); assert.ok(offMaiden.badgeDisplay.includes("flex")); assert.ok(offMaiden.status.includes("已停用")); assert.equal(offMaiden.saved, false);
  await page.click('[data-ice-toggle="swordMaiden"]');
  await page.waitForTimeout(70);
  // 切换称号
  await page.click('[data-ice-toggle="title"]');
  await page.waitForTimeout(80);
  const offTitle = await page.evaluate(() => ({
    equipped: window.__STARBLADE_ICE_REWARDS__.store.data.title.equipped,
    classOn: document.getElementById("title-overlay").classList.contains("ice-has-title"),
    badgeDisplay: getComputedStyle(document.getElementById("title-ice-title-badge")).display,
    themeOn: document.getElementById("title-overlay").classList.contains("ice-title-theme"),
    maidenDisplay: getComputedStyle(document.getElementById("title-ice-maiden")).display,
    status: document.querySelector('[data-ice-status="title"]').textContent,
  }));
  assert.equal(offTitle.equipped, false); assert.equal(offTitle.classOn, false); assert.equal(offTitle.badgeDisplay, "none"); assert.equal(offTitle.themeOn, true); assert.equal(offTitle.maidenDisplay, "flex"); assert.ok(offTitle.status.includes("已停用"));
  await page.click('[data-ice-toggle="title"]');
  await page.waitForTimeout(70);
  const restored = await page.evaluate(() => {
    const ir = window.__STARBLADE_ICE_REWARDS__;
    const t = document.getElementById("title-overlay");
    return {
      data: JSON.parse(JSON.stringify(ir.store.data)), saved: JSON.parse(localStorage.getItem("starblade_ice_clear_rewards_v1") || "{}"),
      allOn: ["title", "swordMaiden", "titleTheme"].every(id => ir.store.data[id].equipped),
      classOn: t.classList.contains("ice-title-theme") && t.classList.contains("ice-has-title"),
      badge: getComputedStyle(document.getElementById("title-ice-title-badge")).display,
      maiden: getComputedStyle(document.getElementById("title-ice-maiden")).display,
      buttons: [...t.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).map(b => b.id),
    };
  });
  assert.equal(restored.allOn, true); assert.equal(restored.saved.title.equipped, true); assert.equal(restored.saved.swordMaiden.equipped, true); assert.equal(restored.saved.titleTheme.equipped, true);
  assert.equal(restored.classOn, true); assert.ok(restored.badge.includes("flex")); assert.equal(restored.maiden, "flex");
  await page.click("#ice-reward-close-btn");
  await page.waitForTimeout(90);
  await page.click("#sh-close-btn");
  await page.waitForTimeout(90);
  await page.click("#btn-armory-close");
  await page.waitForTimeout(100);

  // 4) 刷新持久化 + 1920×1080 冰海版标题与奖励弹层布局
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_ICE_REWARDS__ && window.__STARBLADE_STRONGHOLD__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(350);
  const persisted = await page.evaluate(() => {
    const ir = window.__STARBLADE_ICE_REWARDS__;
    const t = document.getElementById("title-overlay");
    return {
      unlocked: ir.store.data.unlocked, equipped: { title: ir.store.data.title.equipped, swordMaiden: ir.store.data.swordMaiden.equipped, titleTheme: ir.store.data.titleTheme.equipped },
      classOn: t.classList.contains("ice-title-theme") && t.classList.contains("ice-has-title"), bodyLook: document.body.classList.contains("sword-maiden-look"),
      kicker: t.querySelector(".title-kicker")?.textContent, sub: t.querySelector(".game-title span")?.textContent,
      sceneDisplay: getComputedStyle(document.getElementById("ice-title-scene")).display,
      badgeText: document.getElementById("title-ice-title-badge")?.textContent.replace(/\s+/g, " ").trim(),
      maidenSrc: document.querySelector("#title-ice-maiden img")?.getAttribute("src"),
      buttons: [...t.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).map(b => b.id),
      buttonsInView: [...t.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const x = b.getBoundingClientRect(); return x.left >= 0 && x.top >= 0 && x.right <= innerWidth && x.bottom <= innerHeight; }),
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.equal(persisted.unlocked, true); assert.deepEqual(persisted.equipped, { title: true, swordMaiden: true, titleTheme: true });
  assert.equal(persisted.classOn, true); assert.equal(persisted.bodyLook, true);
  assert.equal(persisted.kicker, "霜寂星海 · 远征归航"); assert.equal(persisted.sub, "STARBLADE · FROST SEA EDITION");
  assert.equal(persisted.sceneDisplay, "block"); assert.ok(persisted.badgeText.includes("冰海归航者")); assert.equal(persisted.maidenSrc, "assets/portraits/hero-yuki-katana-arctic_zero.png");
  assert.deepEqual(persisted.buttons, ["btn-adventure", "btn-new-game", "btn-trial-gate", "btn-armory", "btn-saves", "btn-settings"]);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(120);
  const title1080 = await page.evaluate(() => {
    const t = document.getElementById("title-overlay");
    const c = t.querySelector(".title-card").getBoundingClientRect();
    return { card: { l: c.left, t: c.top, r: c.right, b: c.bottom }, buttonsInView: [...t.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const x = b.getBoundingClientRect(); return x.left >= 0 && x.top >= 0 && x.right <= innerWidth && x.bottom <= innerHeight; }), overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight } };
  });
  assert.ok(title1080.card.l >= 0 && title1080.card.t >= 0 && title1080.card.r <= 1920 && title1080.card.b <= 1080, `1920×1080 冰海版标题卡超出视口：${JSON.stringify(title1080.card)}`);
  assert.equal(title1080.buttonsInView, true);
  assert.ok(title1080.overflow.sw <= title1080.overflow.iw && title1080.overflow.sh <= title1080.overflow.ih);
  await page.click("#btn-armory");
  await page.waitForTimeout(100);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(100);
  await page.click("#sh-open-ice-rewards");
  await page.waitForTimeout(120);
  const fit1080 = await page.evaluate(() => {
    const ov = document.getElementById("ice-reward-overlay");
    const modal = ov.querySelector(".icr-modal").getBoundingClientRect();
    return {
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      state: document.getElementById("ice-reward-state").textContent,
      cards: ov.querySelectorAll("[data-ice-reward].unlocked").length,
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }),
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.equal(fit1080.state, "已解锁"); assert.equal(fit1080.cards, 3);
  assert.ok(fit1080.modal.l >= 0 && fit1080.modal.t >= 0 && fit1080.modal.r <= 1920 && fit1080.modal.b <= 1080, `1920×1080 奖励弹层超出视口：${JSON.stringify(fit1080.modal)}`);
  assert.equal(fit1080.buttonsInView, true);
  assert.ok(fit1080.overflow.sw <= fit1080.overflow.iw && fit1080.overflow.sh <= fit1080.overflow.ih);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("ice-reward-overlay").classList.contains("hidden") && !document.getElementById("stronghold-overlay").classList.contains("hidden")), true, "Esc 关闭奖励页未返回据点");

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    lockedTitle, lockedUI,
    unlocked: { victory: unlocked.victory, data: unlocked.data, saved: unlocked.saved, toast: unlocked.toast },
    themed: { classes: themed.classes, bodyClasses: themed.bodyClasses, kicker: themed.kicker, sub: themed.sub, scene: themed.scene, badge: themed.badge, maiden: themed.maiden, auraDisplay: themed.auraDisplay, buttons: themed.buttons, card: themed.card },
    unlockedUI,
    toggles: { offTheme, offMaiden, offTitle, restored: { allOn: restored.allOn, classOn: restored.classOn, buttons: restored.buttons } },
    persisted, title1080, fit1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0170 冰海通关奖励检查通过");
} finally {
  await browser?.close();
  server.kill();
}
