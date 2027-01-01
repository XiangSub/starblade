// 隔了一阵子再回来：进城时说离开了多久、上次做完什么、接下来做什么；刚关掉又打开不说，新档不说；不停时间、不挡操作，一打架就收走；地名横幅让位
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-recap.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [], seen0 = {};
try {
  const HOUR = 3600e3, FIGHTS = ["first_fight", "docks"], enter = async (save, ago) => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
    await page.addInitScript(([save, ago]) => { if (localStorage.getItem("starblade_adventure_v1")) return; localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", ch1Plan: 2, shrine: "harbor", visitedShrines: ["harbor"], clock: 900, loadout: { level: "normal", hero: "kage", weapon: "katana", off: "" }, ...save, ...(ago === null ? {} : { savedAt: Date.now() - ago }) })); }, [save, ago]);
    await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map && window.__STARBLADE__.world.recap); return page;
  }, card = page => page.evaluate(() => window.__STARBLADE__.world.recap.card);
  const cases = [
    ["隔两天", { ch1Step: 4, ch1Fights: FIGHTS }, 50 * HOUR], ["刚关掉又打开", { ch1Step: 4, ch1Fights: FIGHTS }, 5 * 60e3], ["没有时间的旧档", { ch1Step: 4, ch1Fights: FIGHTS }, null], ["第一件事还没做", { ch1Step: 0 }, 50 * HOUR],
    ["走完第一章", { ch1Step: 16, ch1Done: true, keys: ["harbor", "market", "forge"], ch1Fights: FIGHTS }, 3 * HOUR], ["在找封印", { ch1Step: 16, ch1Done: true, keys: ["harbor", "market", "forge", "ice"], seals: ["a", "b"], ch1Fights: FIGHTS }, 40 * 60e3],
  ], seen = Object.fromEntries(await Promise.all(cases.map(async ([name, save, ago]) => { const page = await enter(save, ago), o = await card(page); if (name !== "隔两天") await page.context().close(); else seen0.page = page; return [name, o]; }))), { page } = seen0;
  assert.ok(seen["隔两天"], "隔了两天没说"); assert.equal(seen["隔两天"].away, "2 天"); assert.match(seen["隔两天"].did, /码头/); assert.match(seen["隔两天"].title, /阿洛/, `接下来说错了 ${seen["隔两天"].title}`); assert.ok(seen["隔两天"].how);
  for (const name of ["刚关掉又打开", "没有时间的旧档", "第一件事还没做"]) assert.equal(seen[name], null, `${name}不该说`);
  assert.match(seen["走完第一章"].did, /第一章.*3 把钥匙/); assert.equal(seen["走完第一章"].away, "3 小时"); assert.match(seen["在找封印"].did, /2 道封印/); assert.equal(seen["在找封印"].away, "40 分钟");
  if (shots) { await page.waitForTimeout(1200); await page.screenshot({ path: `${shots}/回来.png` }); }
  // 不停时间、能走能打；地名横幅让位；打起来就收走；自己也会收；回到标题再进来不会又说一遍
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, { createEnemy } = await import("/src/enemies.js"); g._loop = () => {}; const tick = n => { for (let i = 0; i < n; i++) { g.hitstop = 0; g._stepPlaying(1 / 60); } }, out = {}, keep = { ...w.recap.card };
    const x = p.x; g.keys.add("KeyD"); tick(30); g.keys.clear(); out.moved = p.x - x > 30; out.free = !w.blocksCombatInput && !w.isModalOpen(); out.zone = w.card; out.still = w.recap.showing;
    g.enemies.push(Object.assign(createEnemy("rusher", p.x + 90, p.y, 3), { alert: true })); tick(20); out.fight = w.recap.showing; g.enemies = []; tick(200); w.recap.card = keep; w.recap.t = 0; tick(60 * 11); out.alone = w.recap.showing; w._persist?.(); return out;
  });
  assert.deepEqual(r, { moved: true, free: true, zone: 0, still: true, fight: false, alone: false }); await page.reload(); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map); assert.equal(await card(page), null, "刚回来又说了一遍");
  assert.deepEqual(errors, []); console.log("ok 隔了一阵子回来：说离开多久、上次做完什么、接下来做什么；刚关掉、新档都不说，打起来就收走");
} finally { await browser.close(); server.close(); }
