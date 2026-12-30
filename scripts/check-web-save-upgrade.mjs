// 用本机服务器模拟非 localhost 的网页首访，不访问正式站点或玩家的浏览器存档。
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = "http://starblade.test:" + server.address().port;
const main = "starblade_adventure_v1", backup = "starblade_adventure_backup";
const old = JSON.stringify({ ch1Step: 4, introSeen: true, lesson: "done", keys: ["harbor"], met: true, shrine: "harbor", clock: 900 });
const manual = JSON.stringify({ ch1Plan: 2, ch1Step: 7, clock: 3600, keys: ["harbor"] });
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--host-resolver-rules=MAP starblade.test 127.0.0.1", "--no-proxy-server"] });
  const errors = [];
  const ready = page => page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  const load = async (entries, desktop = false) => {
    const localStorage = Object.entries(entries).map(([name, value]) => ({ name, value }));
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, storageState: { cookies: [], origins: [{ origin, localStorage }] } });
    page.setDefaultTimeout(8000);
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    if (desktop) await page.addInitScript(() => { window.starbladeDesktop = { isDesktop: true }; });
    await page.goto(origin); await ready(page);
    return page;
  };
  const read = (page, key) => page.evaluate(k => localStorage.getItem(k), key);
  const fresh = await load({});
  assert.equal(await read(fresh, main), null);
  assert.equal(await read(fresh, backup), null);
  await fresh.close();
  const history = JSON.stringify([1,2,3].map(n => ({ at: n, raw: JSON.stringify({ ch1Step: n, ch1Plan: 2 }) })));
  const both = await load({ [main]: old, [backup]: manual, starblade_adventure_history: history });
  assert.equal(await read(both, main), null);
  assert.equal(await read(both, backup), manual);
  assert.equal(await read(both, "starblade_adventure_history"), history);
  await both.click("#btn-saves");
  assert.equal(await both.innerText("#btn-saves-play"), "新建冒险");
  const item = both.locator("#saves-copies li").filter({ hasText: "升级前的进度" });
  assert.match(await item.innerText(), /第 6 步.*15 分钟/);
  await item.locator("button").click();
  if (process.env.SHOTS) await both.screenshot({ path: process.env.SHOTS + "/upgrade.png" });
  await Promise.all([both.waitForNavigation(), both.click("#btn-saves-yes")]); await ready(both);
  assert.equal(await read(both, main), old);
  assert.equal(await read(both, backup), manual);
  await both.click("#btn-adventure");
  await both.waitForFunction(() => window.__STARBLADE__.world?.active);
  assert.deepEqual(await both.evaluate(() => {
    const w = window.__STARBLADE__.world;
    return [w.lesson.active, w.story.current.id, w.save.keys];
  }), [false, "shop", ["harbor"]]);
  await both.reload(); await ready(both);
  assert.match(await both.innerText("#title-progress"), /第 6 步/);
  assert.equal(await read(both, backup), manual);
  await both.close();
  for (const desktop of [false, true]) {
    const p = await load({ [main]: old, [backup]: manual, ...(!desktop && { starblade_era: "2" }) }, desktop);
    assert.equal(await read(p, main), old); assert.equal(await read(p, backup), manual);
    await p.close();
  }
  const broken = await load({ [main]: "{bad", [backup]: manual });
  assert.ok(await broken.isVisible("#saves-overlay"));
  assert.equal(await read(broken, main), "{bad"); assert.equal(await read(broken, backup), manual);
  await broken.close();
  assert.deepEqual(errors, []);
  console.log("PASS 网页首次升级空档、旧主档恢复、原备份保留、坏档提示、再次进入与桌面标识");
} finally {
  await browser?.close(); server.close();
}
