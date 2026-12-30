// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-first-forge.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { PLAN, stepIndex } from "../src/world/chapter-ids.js";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18793";
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" },
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("Server exited"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const errors = [];
  const cases = [
    ["blade", 1920, 1080], ["armor", 1280, 720], ["energy", 1440, 900],
    ["parry", 2560, 1440], ["haste", 1366, 768], ["crit", 1600, 900],
  ];
  for (const [id, width, height] of cases) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(6000);
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    await page.addInitScript(save => localStorage.setItem("starblade_adventure_v1", JSON.stringify(save)), {
      introSeen: true, lesson: "done", ch1Plan: PLAN, ch1Step: stepIndex("smith"), ch1Fights: ["first_fight"],
      shrine: "harbor", visitedShrines: ["harbor"],
    });
    await page.goto(`http://127.0.0.1:${port}/?seed=2734`);
    await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
    await page.click("#btn-adventure");
    await page.waitForFunction(() => window.__STARBLADE__.world?.active);
    await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world, { x, y } = w.story.current;
      g._loop = () => {}; w.skipAreaEntry(); g.meta.data.shards = 200;
      Object.assign(g.player, { x, y: y + 45, vx: 0, vy: 0 });
      for (let i = 0; i < 10; i++) g._stepPlaying(1 / 60);
    });
    const checkLayout = async () => {
      const clipped = await page.locator("#sbsm-overlay :is(button, .sbsm-name, .sbsm-desc, .forge-brief, .forge-result)").evaluateAll(nodes =>
        nodes.filter(el => {
          const r = el.getBoundingClientRect();
          return r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth ||
            !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }).map(el => el.textContent.trim()));
      assert.deepEqual(clipped, [], `${width}×${height} 遮挡或裁切`);
    };
    const state = () => page.evaluate(id => {
      const g = window.__STARBLADE__;
      return [g.world.smithy.rankOf(id), g.meta.data.shards, g.world.smithy.open];
    }, id);
    if (id === "armor" || id === "parry") {
      await page.click("#sbdlg-prompt.show");
      assert.equal(await page.locator("#sbdlg-overlay.open").count(), 0, "点击淬火提示却打开了闲聊");
    } else await page.keyboard.press("KeyG");
    const choices = page.locator("[data-forge-id]");
    await choices.first().waitFor();
    assert.deepEqual((await choices.allTextContents()).map(s => s.trim()), Array(6).fill("免费淬火"));
    await checkLayout();
    const choice = page.locator(`[data-forge-id="${id}"]`);
    const name = await page.locator(".sbsm-card").filter({ has: choice }).locator(".sbsm-name").innerText();
    await choice.dblclick();
    assert.deepEqual(await state(), [1, 200, true]);
    assert.equal(await choices.count(), 0);
    assert.ok((await page.locator(".forge-result h3").innerText()).includes(name));
    assert.match(await page.locator(".forge-result").innerText(), /未消耗星尘.*码头仓库/s);
    assert.equal(await page.evaluate(() => document.activeElement.id), "forge-return");
    await checkLayout();
    if (id === "blade") {
      await page.click("#forge-more");
      await checkLayout();
      assert.match(await choice.innerText(), /65/);
      await choice.dblclick();
      assert.deepEqual(await state(), [2, 135, true]);
      await page.keyboard.press("Escape");
    } else if (id === "armor") await page.keyboard.press("Enter");
    else await page.click("#forge-return");
    assert.equal((await state())[2], false);
    assert.equal(await page.evaluate(() => {
      const g = window.__STARBLADE__;
      for (let i = 0; i < 200; i++) g._stepPlaying(1 / 60);
      return g.world.story.current.id;
    }), "docks");
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("PASS 首次淬火六项、连点、付费升级、返回码头，六档桌面分辨率");
} finally {
  await browser?.close();
  server.kill();
}
