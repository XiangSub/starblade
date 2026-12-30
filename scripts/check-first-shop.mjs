// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-first-shop.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { PLAN, stepIndex } from "../src/world/chapter-ids.js";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const errors = [];
  for (const [width, height, balance, id, cost] of [
    [1920, 1080, 340, "armor_plate", 60], [1280, 720, 150, "blade_hone", 75],
    [1440, 900, 110, "dash_boots", 110], [2560, 1440, 120, "parry_core", 120],
    [1366, 768, 45, "market_map", 45], [1280, 720, 0], [1600, 900, 59],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(7000);
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    await page.addInitScript(save => localStorage.setItem("starblade_adventure_v1", JSON.stringify(save)), {
      introSeen: true, lesson: "done", met: true, ch1Plan: PLAN, ch1Step: stepIndex("shop"),
      shrine: "harbor", visitedShrines: ["harbor"], ch1Fights: ["first_fight", "docks"], smithy: { blade: 1 },
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/?seed=2734`);
    await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
    await page.click("#btn-adventure");
    await page.waitForFunction(() => window.__STARBLADE__.world?.active);
    await page.evaluate(balance => {
      const g = window.__STARBLADE__, w = g.world, { x, y } = w.story.current;
      g._loop = () => {}; w.skipAreaEntry(); g.meta.data.shards = balance;
      Object.assign(g.player, { x, y: y - 40, vx: 0, vy: 0 });
      for (let i = 0; i < 10; i++) g._stepPlaying(1 / 60);
      g.player.hp = g.player.maxHp; g.player.energy = 100;
      w.shop.tab = "items";
    }, balance);
    await page.keyboard.press("KeyG");
    const grid = page.locator("#sbmkt-overlay.open #sbmkt-grid");
    await grid.waitFor();
    assert.equal(await grid.locator("[data-shop-buy]").count(), 6);
    assert.equal(await grid.locator('[data-shop-buy="med_vial"]').isDisabled(), true);
    const brief = await grid.locator(".keeper-brief").innerText();
    assert.match(brief, balance < 60 ? /离店也能继续/ : /装备或情报图/);
    const checkLayout = async () => {
      const clipped = await page.locator("#sbmkt-overlay :is(button, .keeper-brief, .keeper-result, .sbmkt-name)").evaluateAll(nodes =>
        nodes.filter(el => {
          const r = el.getBoundingClientRect();
          return r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth ||
            !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }).map(el => el.textContent.trim()));
      assert.deepEqual(clipped, [], `${width}×${height} 遮挡或裁切`);
    };
    await checkLayout();
    const state = () => page.evaluate(() => {
      const g = window.__STARBLADE__;
      return [g.meta.data.shards, JSON.parse(localStorage.getItem("starblade_adventure_v1")).bought];
    });
    if (id) {
      const button = grid.locator(`[data-shop-buy="${id}"]`);
      await button.hover();
      assert.equal(await grid.locator(".sbmkt-buy").evaluateAll(nodes =>
        nodes.filter(el => getComputedStyle(el).backgroundColor === "rgb(219, 21, 61)").length), 1);
      await button.dblclick();
      assert.deepEqual(await state(), [balance - cost, { [id]: 1 }]);
      assert.match(await grid.innerText(), new RegExp(`消耗 ${cost} 星尘.*剩余 ${balance - cost}.*灯笼主街`, "s"));
      assert.equal(await page.evaluate(() => document.activeElement.id), "shop-return");
      assert.equal(await page.locator("#shop-return").evaluate(b => getComputedStyle(b).backgroundColor), "rgb(228, 25, 63)");
      await checkLayout();
      if (id === "armor_plate") {
        await page.click("#shop-more");
        await button.dblclick();
        assert.deepEqual(await state(), [185, { armor_plate: 2 }]);
        await page.click('[data-sbmkt-tab="items"]');
        await page.dblclick('[data-item-buy="smoke"]');
        assert.equal((await state())[0], 160);
        await page.keyboard.press("Escape");
      } else if (id === "blade_hone") await page.keyboard.press("Enter");
      else await page.click("#shop-return");
    } else {
      assert.match(await grid.locator('[data-shop-buy="armor_plate"]').innerText(), new RegExp(`还差 ${60 - balance} 星尘`));
      await page.keyboard.press("Escape");
      assert.deepEqual(await state(), [balance, {}]);
    }
    assert.equal(await page.evaluate(() => {
      const g = window.__STARBLADE__;
      for (let i = 0; i < 200; i++) g._stepPlaying(1 / 60);
      return g.world.story.current.id;
    }), "lantern");
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("PASS 老陈首次购买、满状态急救剂、低余额、连点、道具、返回灯笼主街");
} finally {
  await browser?.close();
  server.close();
}
