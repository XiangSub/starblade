// 淬火、升级和在老陈处消费，先后顺序和重新读档都不应改变最终属性。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-forge-reload.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const errors = [];
  async function upgrade(first) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    await page.addInitScript(() => {
      const key = "starblade_adventure_v1";
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
        lesson: "done", introSeen: true, xp: 70, ch1Plan: 2, ch1Step: 2, ch1Fights: ["first_fight"],
        shrine: "harbor", visitedShrines: ["harbor"],
      }));
    });
    const enter = async () => {
      await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
      await page.click("#btn-adventure");
      await page.waitForFunction(() => window.__STARBLADE__.world?.active);
      await page.evaluate(() => { window.__STARBLADE__._loop = () => {}; });
    };
    const stats = () => page.evaluate(() => {
      const p = window.__STARBLADE__.player;
      return [p.dmgMult, p.atkSpeedMult, p.speedMult, p.energyGainMult].map(x => +x.toFixed(8));
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/?seed=2734`);
    await enter();
    await page.evaluate(async first => {
      const g = window.__STARBLADE__, w = g.world;
      const { xpAt } = await import("/src/world/level.js");
      g.meta.data.shards = 5000;
      const forge = () => ["blade", "parry", "blade", "haste", "energy", "haste"].every(id => w.smithy.forge(id));
      const equip = () => {
        w.save.xp = xpAt(3); w.growth.update();
        return w.shop.buy("blade_hone") && w.gear.buyOrEquip("hat", "hat_gilded")
          && w.gear.buyOrEquip("cloak", "cloak_phantom") && w.gear.buyOrEquip("bracer", "brac_plasma");
      };
      if (!(first ? forge() && equip() : equip() && forge())) throw Error("升级或购买失败");
    }, first);
    const before = await stats();
    await page.reload();
    await enter();
    const after = await stats();
    await page.close();
    assert.deepEqual(after, before, "重新读档后，伤害、攻速、移速或充能发生变化");
    return after;
  }
  const result = await upgrade(true);
  assert.deepEqual(await upgrade(false), result, "先后顺序影响了升级效果");
  // 淬火两级和见切一级共加 19%，疾风两级加 12% 攻速和 8% 移速，同一来源不能复利。
  const expected = [1.07 * 1.12 * 1.19, 1.07 * 1.12, 1.06 * 1.08, 1.18 * 1.12];
  assert.deepEqual(result, expected.map(x => +x.toFixed(8)));
  assert.deepEqual(errors, []);
  console.log("PASS 先锻造或先买装备、升到三级和重开游戏，倍率相同", result);
} finally {
  await browser?.close();
  server.close();
}
