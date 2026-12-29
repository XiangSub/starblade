// V0269 材料行情：纯逻辑确定性行情验证 + 浏览器 1280x720 交易闭环 + 持久化与截图验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { buildDailyMarket, MARKET_CATALOG, sparklineSvg } from "../src/material-market.js";

// 1. 纯逻辑行情验证
const m1 = buildDailyMarket("2026-12-28");
const m2 = buildDailyMarket("2026-12-28");
assert.deepEqual(m1, m2, "同一天行情必须完全确定一致");
assert.equal(m1.list.length, 18, "必须涵盖 6 熔铸 + 12 冰海共 18 种材料");
assert.equal(MARKET_CATALOG.length, 18);
assert.equal(m1.hotIds.length, 2, "每日必须有 2 个暴涨热销品种（1 熔铸 + 1 冰海）");
const hotForge = m1.quotes[m1.hotIds[0]];
const hotIce = m1.quotes[m1.hotIds[1]];
assert.equal(hotForge.source, "forge");
assert.equal(hotIce.source, "ice");
assert.ok(hotForge.deltaPct >= 55 && hotForge.deltaPct <= 85, `熔铸暴涨幅度应 +55%..+85%，实际 +${hotForge.deltaPct}%`);
assert.ok(hotIce.deltaPct >= 55 && hotIce.deltaPct <= 85, `冰海暴涨幅度应 +55%..+85%，实际 +${hotIce.deltaPct}%`);
for (const q of m1.list) {
  assert.equal(q.trend7d.length, 7, `${q.id} 必须有 7 日走势`);
  assert.equal(q.trend7d[6], q.shardPrice, `${q.id} 第 7 点必须等于当日报价`);
  assert.ok(q.shardPrice >= 3 && q.buildPrice >= 1, `${q.id} 价格必须合法`);
  assert.ok(sparklineSvg(q.trend7d, q.color).includes("<polyline"), "走势图必须返回内联 SVG");
}
const days = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"];
const distinctPrices = new Set(days.map(d => buildDailyMarket(d).quotes.slag_iron.shardPrice));
assert.ok(distinctPrices.size >= 3, "7 天内同一种材料价格必须有波动变化");
console.log(`[PASS] 纯逻辑验证通过：18 种材料 · 暴涨 ${hotForge.name}(+${hotForge.deltaPct}%) / ${hotIce.name}(+${hotIce.deltaPct}%) · 7 日波动种类 ${distinctPrices.size}`);

// 2. 浏览器 1280x720 交互闭环验证
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(17900 + Math.floor(Math.random() * 200));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_FOUNDRY__ && !!window.__STARBLADE_MAT_MARKET__, null, { timeout: 15000 });

  // 注入多余材料 + 从铸造工坊入口点击打开行情
  const setup = await page.evaluate(async () => {
    const { foundryStore } = await import("/src/foundry.js");
    const { craftingStore } = await import("/src/crafting.js");
    const { strongholdStore } = await import("/src/stronghold.js");
    const g = window.__STARBLADE__;
    const mkt = window.__STARBLADE_MAT_MARKET__;
    g.audio.muted = true;
    localStorage.removeItem("starblade_material_market_v1");
    mkt.store.data = { totalSold: 0, totalShardsEarned: 0, totalBuildMatsEarned: 0, recent: [] };
    mkt.store.save();

    foundryStore.data.materials.slag_iron = 12;
    foundryStore.data.materials.cinder_coal = 9;
    foundryStore.data.materials.quench_oil = 6;
    foundryStore.data.materials.molten_core = 5;
    foundryStore.data.materials.titan_rivet = 4;
    foundryStore.data.materials.dragon_ember = 3;
    foundryStore.save();
    craftingStore.data.materials.frost_wood = 14;
    craftingStore.data.materials.ice_salt = 10;
    craftingStore.data.materials.whale_bone = 7;
    craftingStore.data.materials.star_ore = 4;
    craftingStore.save();

    window.__STARBLADE_FOUNDRY__.open();
    document.getElementById("fd-open-market").click();
    mkt.open("foundry", "2026-12-28");
    const modal = document.querySelector("#mkt-overlay .mk-modal");
    const r = modal.getBoundingClientRect();
    return {
      open: mkt.isOpen(),
      shardsBefore: g.meta.data.shards,
      buildBefore: strongholdStore.data.materials,
      hotIds: mkt.getMarket().hotIds,
      forgeCards: document.querySelectorAll("#mk-grid .mk-card").length,
      modalRect: { l: r.left, t: r.top, r: r.right, b: r.bottom },
      overflow: modal.scrollHeight > window.innerHeight,
    };
  });
  assert.equal(setup.open, true, "必须能从铸造工坊入口打开材料行情");
  assert.equal(setup.forgeCards, 6, "熔铸材料页应显示 6 张报价卡");
  assert.equal(setup.overflow, false, "1280x720 弹窗不得纵向溢出");
  assert.ok(setup.modalRect.r <= 1280 && setup.modalRect.b <= 720, "弹窗不得超出 1280x720 视口");

  await page.screenshot({ path: "/tmp/starblade-v0269-market-forge.png" });

  // 交易验证：1) 熔铸暴涨品「售 ×1」 2) 熔铸「全换星尘」 3) 切换冰海标签页「换建材」 4) 暴涨热销标签页
  const tradeRes = await page.evaluate(async () => {
    const { foundryStore } = await import("/src/foundry.js");
    const { craftingStore } = await import("/src/crafting.js");
    const { strongholdStore } = await import("/src/stronghold.js");
    const g = window.__STARBLADE__;
    const mkt = window.__STARBLADE_MAT_MARKET__;
    const q = mkt.getMarket("2026-12-28").quotes;

    const hotForgeId = mkt.getMarket("2026-12-28").hotIds[0];
    const startForgeQty = foundryStore.data.materials[hotForgeId];
    const s0 = g.meta.data.shards;
    document.querySelector(`[data-mk-sell="${hotForgeId}"][data-mk-qty="1"][data-mk-cur="shards"]`).click();
    const afterOneQty = foundryStore.data.materials[hotForgeId];
    const s1 = g.meta.data.shards;

    document.querySelector(`[data-mk-sell="${hotForgeId}"][data-mk-qty="all"][data-mk-cur="shards"]`).click();
    const afterAllQty = foundryStore.data.materials[hotForgeId];
    const s2 = g.meta.data.shards;

    document.querySelector('[data-mk-tab="ice"]').click();
    const iceCards = document.querySelectorAll("#mk-grid .mk-card").length;
    const iceOverflow = document.querySelector("#mkt-overlay .mk-modal").scrollHeight > window.innerHeight;
    const b0 = strongholdStore.data.materials;
    const w0 = craftingStore.data.materials.whale_bone;
    document.querySelector('[data-mk-sell="whale_bone"][data-mk-qty="1"][data-mk-cur="build"]').click();
    const b1 = strongholdStore.data.materials;
    const w1 = craftingStore.data.materials.whale_bone;

    return {
      hotForgeId,
      hotPrice: q[hotForgeId].shardPrice,
      startForgeQty, afterOneQty, afterAllQty,
      deltaS1: s1 - s0,
      deltaS2: s2 - s1,
      iceCards, iceOverflow,
      whaleBuildPrice: q.whale_bone.buildPrice,
      deltaBuild: b1 - b0,
      w0, w1,
      storeData: structuredClone(mkt.store.data),
    };
  });

  assert.equal(tradeRes.afterOneQty, tradeRes.startForgeQty - 1, "售 ×1 必须扣除 1 件库存");
  assert.equal(tradeRes.deltaS1, tradeRes.hotPrice, "售 ×1 星尘收益必须精确等于当日报价");
  assert.equal(tradeRes.afterAllQty, 0, "全换星尘必须清零当前库存");
  assert.equal(tradeRes.deltaS2, tradeRes.hotPrice * (tradeRes.startForgeQty - 1), "全换星尘收益必须精确匹配");
  assert.equal(tradeRes.iceCards, 12, "冰海材料页必须展示 12 张卡片");
  assert.equal(tradeRes.iceOverflow, false, "冰海材料 4 列网格不得纵向溢出");
  assert.equal(tradeRes.w1, tradeRes.w0 - 1, "换建材必须扣除 1 件冰海材料");
  assert.equal(tradeRes.deltaBuild, tradeRes.whaleBuildPrice, "据点建材增量必须精确等于当日建材报价");
  assert.equal(tradeRes.storeData.totalSold, tradeRes.startForgeQty + 1, "累计兑换件数必须正确统计");

  await page.screenshot({ path: "/tmp/starblade-v0269-market-ice.png" });

  // 切到暴涨标签并验证数量
  const surgeCount = await page.evaluate(() => {
    document.querySelector('[data-mk-tab="surge"]').click();
    return document.querySelectorAll("#mk-grid .mk-card").length;
  });
  assert.equal(surgeCount, 2, "暴涨热销页应精确展示 2 张热销卡");

  // 刷新页面验证交易历史持久化
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE_MAT_MARKET__, null, { timeout: 15000 });
  const persisted = await page.evaluate(() => structuredClone(window.__STARBLADE_MAT_MARKET__.store.data));
  assert.equal(persisted.totalSold, tradeRes.storeData.totalSold, "累计兑换件数必须跨刷新持久化");
  assert.equal(persisted.totalShardsEarned, tradeRes.storeData.totalShardsEarned, "累计星尘获利必须跨刷新持久化");
  assert.equal(persisted.totalBuildMatsEarned, tradeRes.storeData.totalBuildMatsEarned, "累计建材获利必须跨刷新持久化");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0269 材料行情全流程通过：卖出 ${tradeRes.hotForgeId} ×${tradeRes.startForgeQty} (+${tradeRes.deltaS1 + tradeRes.deltaS2} ✦)、whale_bone ×1 (+${tradeRes.deltaBuild} 建材)、刷新持久化一致、0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
