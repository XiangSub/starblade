// V0270 王朝通关奖励：纯逻辑 + 自动解锁 + 熔炉版标题画面 + 暴君面具 & 熔岩涂装实战渲染 + 持久化验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  createDynastyClearData,
  unlockDynastyClearRewards,
  toggleDynastyClearReward,
  isDynastyRewardEquipped,
  DYNASTY_REWARDS,
} from "../src/dynasty-clear-rewards.js";

// 1. 纯逻辑验证
assert.equal(DYNASTY_REWARDS.length, 3);
const d = createDynastyClearData(null);
assert.equal(d.unlocked, false);
assert.equal(isDynastyRewardEquipped(d, "tyrantMask"), false);
assert.equal(toggleDynastyClearReward(d, "tyrantMask").ok, false, "未解锁时不得切换");
const u1 = unlockDynastyClearRewards(d, { source: "furnace_defense_15" });
assert.equal(u1.ok, true);
assert.equal(u1.firstTime, true);
assert.equal(isDynastyRewardEquipped(d, "tyrantMask"), true);
assert.equal(isDynastyRewardEquipped(d, "lavaCoat"), true);
assert.equal(isDynastyRewardEquipped(d, "furnaceTitle"), true);
assert.equal(unlockDynastyClearRewards(d, { source: "campaign_victory" }).firstTime, false, "重复解锁 firstTime 必须为 false");
const t1 = toggleDynastyClearReward(d, "lavaCoat");
assert.equal(t1.ok, true);
assert.equal(t1.equipped, false);
assert.equal(isDynastyRewardEquipped(d, "lavaCoat"), false);
assert.equal(toggleDynastyClearReward(d, "lavaCoat").equipped, true);
console.log("[PASS] 纯逻辑验证通过：三项王朝通关奖励解锁、幂等与独立开关正常");

// 2. 浏览器 1280x720 实机闭环验证
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(17950 + Math.floor(Math.random() * 200));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: ROOT,
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => { throw Error("server failed"); }),
  ]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push("PAGEERROR: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("CONSOLE_ERR: " + m.text()); });

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_FOUNDRY__ && !!window.__STARBLADE_DYNASTY_REWARDS__, null, { timeout: 15000 });

  // 初始未解锁状态检查
  const lockedState = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const dr = window.__STARBLADE_DYNASTY_REWARDS__;
    g.audio.muted = true;
    localStorage.removeItem("starblade_dynasty_clear_rewards_v1");
    dr.store.data = dr.store._load();
    dr.applyTitleRewards();

    window.__STARBLADE_FOUNDRY__.open();
    document.getElementById("fd-open-dynasty").click();
    return {
      open: dr.isOpen(),
      stateText: document.getElementById("dyn-reward-state").textContent,
      disabledBtns: document.querySelectorAll("#dyn-reward-cards [data-dyn-toggle]:disabled").length,
      hasFurnaceClass: document.getElementById("title-overlay").classList.contains("furnace-title-theme"),
    };
  });
  assert.equal(lockedState.open, true, "必须能从铸造工坊打开王朝通关礼");
  assert.equal(lockedState.stateText, "未解锁");
  assert.equal(lockedState.disabledBtns, 3, "未解锁时三个开关必须禁用");
  assert.equal(lockedState.hasFurnaceClass, false);

  // 通过守炉 15 波胜利事件自动解锁三件奖励
  const unlockedModal = await page.evaluate(async () => {
    const { skinStore } = await import("/src/skins.js");
    const g = window.__STARBLADE__;
    const dr = window.__STARBLADE_DYNASTY_REWARDS__;
    g.events.emit("furnace:finish", { victory: true, clearedWaves: 15, furnaceHp: 580, rewardShards: 420 });
    const modal = document.querySelector("#dynasty-reward-overlay .dcr-modal");
    const r = modal.getBoundingClientRect();
    return {
      unlocked: dr.store.data.unlocked,
      source: dr.store.data.source,
      stateText: document.getElementById("dyn-reward-state").textContent,
      enabledBtns: document.querySelectorAll("#dyn-reward-cards [data-dyn-toggle]:not(:disabled)").length,
      abyssUnlocked: skinStore.data.unlocked.includes("abyssal_ember"),
      overflow: modal.scrollHeight > window.innerHeight,
      rect: { r: r.right, b: r.bottom },
    };
  });
  assert.equal(unlockedModal.unlocked, true, "守炉 15 波胜利事件必须自动解锁王朝通关礼");
  assert.equal(unlockedModal.source, "furnace_defense_15");
  assert.equal(unlockedModal.enabledBtns, 3);
  assert.equal(unlockedModal.abyssUnlocked, true, "必须同步解锁 abyssal_ember 赤炎涂装");
  assert.equal(unlockedModal.overflow, false, "1280x720 弹窗不得溢出");
  assert.ok(unlockedModal.rect.r <= 1280 && unlockedModal.rect.b <= 720);

  await page.screenshot({ path: "/tmp/starblade-v0270-rewards-modal.png" });

  // 点击「返回标题查看外观」检查熔炉版标题画面 + 暴君面具徽印 + 熔岩涂装卡片
  const titleState = await page.evaluate(() => {
    document.getElementById("dyn-preview-title").click();
    const title = document.getElementById("title-overlay");
    return {
      titleVisible: !title.classList.contains("hidden"),
      furnaceTheme: title.classList.contains("furnace-title-theme"),
      sceneVisible: getComputedStyle(document.getElementById("furnace-title-scene")).display !== "none",
      maskBadgeVisible: getComputedStyle(document.getElementById("title-dynasty-mask-badge")).display !== "none",
      lavaBadgeVisible: getComputedStyle(document.getElementById("title-dynasty-lava-badge")).display !== "none",
      kicker: title.querySelector(".title-kicker")?.textContent,
      sub: title.querySelector(".game-title span")?.textContent,
      cardRect: title.querySelector(".title-card").getBoundingClientRect().toJSON(),
    };
  });
  assert.equal(titleState.titleVisible, true);
  assert.equal(titleState.furnaceTheme, true, "熔炉版标题画面必须激活");
  assert.equal(titleState.sceneVisible, true, "熔炉场景层必须显示");
  assert.equal(titleState.maskBadgeVisible, true, "标题暴君面具徽章必须显示");
  assert.equal(titleState.lavaBadgeVisible, true, "标题熔岩涂装徽章必须显示");
  assert.equal(titleState.kicker, "地心熔炉 · 熔铸王朝");
  assert.equal(titleState.sub, "STARBLADE · FORGE DYNASTY EDITION");
  assert.ok(titleState.cardRect.bottom <= 720 && titleState.cardRect.top >= 0, "熔炉标题卡必须在 1280x720 内");

  await page.screenshot({ path: "/tmp/starblade-v0270-furnace-title.png" });

  // 独立开关验证：停用熔炉版标题画面后再重新启用
  const toggleCheck = await page.evaluate(() => {
    const dr = window.__STARBLADE_DYNASTY_REWARDS__;
    dr.toggle("furnaceTitle");
    const offHas = document.getElementById("title-overlay").classList.contains("furnace-title-theme");
    dr.toggle("furnaceTitle");
    const onHas = document.getElementById("title-overlay").classList.contains("furnace-title-theme");
    return { offHas, onHas };
  });
  assert.equal(toggleCheck.offHas, false, "停用后应撤下熔炉标题主题");
  assert.equal(toggleCheck.onHas, true, "重新启用后应恢复熔炉标题主题");

  // 实战验证：暴君面具 + 熔岩涂装实时渲染与岩浆尾迹
  const combatCheck = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    g.selectWeapon("hammer");
    g.startRun(true, false, "campaign", 2026270);
    g.player.invuln = 1e9;
    g.pillars = []; g.barrels = [];
    g.player.x = 500; g.player.y = 420;
    g.camX = 600; g.camY = 420;
    g.keys.clear(); g.keys.add("KeyD");
    for (let i = 0; i < 28; i++) {
      g.hitstop = 0;
      g._stepPlaying(1 / 60);
      g._render();
    }
    g.keys.clear();
    g.camX = g.player.x; g.camY = g.player.y;
    g._render();
    return {
      mode: g.mode,
      trailLen: g.player._dynastyLavaTrail?.length || 0,
    };
  });
  assert.equal(combatCheck.mode, "playing");
  assert.ok(combatCheck.trailLen >= 6, `实战熔岩涂装尾迹应持续累积，实际 ${combatCheck.trailLen}`);

  await page.screenshot({ path: "/tmp/starblade-v0270-combat-tyrant-lava.png" });

  // 刷新页面验证持久化与熔炉标题自动保持
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE_DYNASTY_REWARDS__, null, { timeout: 15000 });
  const persisted = await page.evaluate(() => ({
    unlocked: window.__STARBLADE_DYNASTY_REWARDS__.store.data.unlocked,
    furnaceTheme: document.getElementById("title-overlay").classList.contains("furnace-title-theme"),
    kicker: document.querySelector("#title-overlay .title-kicker")?.textContent,
  }));
  assert.equal(persisted.unlocked, true, "解锁状态必须跨刷新持久化");
  assert.equal(persisted.furnaceTheme, true, "刷新后熔炉版标题画面必须保持生效");
  assert.equal(persisted.kicker, "地心熔炉 · 熔铸王朝");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0270 王朝通关奖励全流程通过：自动解锁 + 熔炉标题画面 + 暴君面具/熔岩涂装实战尾迹(${combatCheck.trailLen}点) + 刷新持久化，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
