// 暂停菜单里的「身上带着」：五个部位和手里的兵器各是什么、有什么用、什么代价；有几件的点一下就换，换了马上生效并存好；打架时只能看。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-pause-gear.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "17311";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
const SAVE = {
  introSeen: true, lesson: "done", ch1Plan: 2, ch1Done: true, keys: ["harbor", "market", "forge"],
  gear: { relic: "relic_moon", hat: "hat_cyber", cloak: "cloak_indigo", scabbard: "scab_blood", bracer: "brac_cloth" },
  gearOwned: ["relic_none", "relic_moon", "relic_star", "hat_straw", "hat_cyber", "cloak_indigo", "scab_wood", "scab_blood", "brac_cloth"],
};
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.setDefaultTimeout(8000); page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(save => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", JSON.stringify(save)); }, SAVE);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city");
  await page.evaluate(() => { window.__STARBLADE__.world.skipAreaEntry?.(); window.__STARBLADE__.enemies = []; });
  await page.waitForFunction(() => !window.__STARBLADE__.world.busyNearby);
  await page.keyboard.press("Escape");
  const read = () => page.evaluate(() => ({
    shown: !!document.querySelector("#pause-gear")?.getClientRects().length,
    rows: Object.fromEntries([...document.querySelectorAll("#pause-gear [data-slot]")].map(r => [r.dataset.slot, { text: r.innerText, picks: [...r.querySelectorAll("button")].map(b => [b.textContent, b.getAttribute("aria-pressed"), b.disabled]) }])),
    gear: window.__STARBLADE__.world.save.gear, stored: JSON.parse(localStorage.getItem("starblade_adventure_v1")).gear, crit: +window.__STARBLADE__.player.critChance.toFixed(3), mode: window.__STARBLADE__.mode,
    note: document.querySelector("#pause-gear .pg-note")?.textContent || "",
  }));
  let now = await read();
  assert.ok(now.shown, "冒险里按 Esc 能看到身上带着什么");
  assert.deepEqual(Object.keys(now.rows), ["weapon", "relic", "hat", "cloak", "scabbard", "bracer"]);
  assert.match(now.rows.relic.text, /残月刀鞘[\s\S]*原地再补一刀[\s\S]*代价/, "遗物写清楚有什么用、什么代价");
  assert.match(now.rows.hat.text, /霓虹折光笠[\s\S]*暴击率 \+5%/);
  assert.match(now.rows.weapon.text, /熟练 \d+ 级/);
  assert.deepEqual(now.rows.relic.picks.map(p => p[0]), ["空着", "残月刀鞘", "逆流星核"], "只列手上有的");
  assert.equal(now.rows.cloak.picks.length, 0, "只有一件的不用挑");
  assert.equal(now.rows.weapon.picks.length, 0);

  // 点一下就换：马上生效、存好、还停在暂停里，光标留在刚点的那件上
  const crit = now.crit;
  await page.click('#pause-gear [data-slot="hat"] button:has-text("浪人竹笠")');
  now = await read();
  assert.equal(now.gear.hat, "hat_straw"); assert.equal(now.stored.hat, "hat_straw", "换完就存好"); assert.equal(now.mode, "paused");
  assert.ok(Math.abs(crit - now.crit - 0.05) < 1e-6, "摘掉加暴击的斗笠，暴击跟着变");
  assert.match(now.rows.hat.text, /经典雨夜竹编斗笠/);
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "浪人竹笠");
  await page.click('#pause-gear [data-slot="relic"] button:has-text("逆流星核")');
  assert.equal((await read()).gear.relic, "relic_star");
  assert.equal(await page.evaluate(() => [...document.querySelectorAll("#toast-stack > *")].some(t => /已装备/.test(t.textContent))), false, "面板上已经写着了，不再弹通知");

  // 打架时只能看，不能换
  await page.keyboard.press("Escape");
  await page.evaluate(() => { Object.defineProperty(window.__STARBLADE__.world, "busyNearby", { get: () => true, set() {}, configurable: true }); });
  await page.keyboard.press("Escape");
  now = await read();
  assert.ok(now.rows.relic.picks.every(p => p[2]), "打架时不能换"); assert.match(now.note, /打完/);
  await page.evaluate(() => { delete window.__STARBLADE__.world.busyNearby; });

  // 最满的时候：每个部位都有四件，兵器练到一半
  await page.keyboard.press("Escape");
  await page.evaluate(async () => {
    const { GEAR_CATALOG } = await import("/src/world/gear.js"), g = window.__STARBLADE__, w = g.world; w.save.gearOwned = Object.values(GEAR_CATALOG).flat().map(d => d.id);
    window.__STARBLADE_MASTERY__.getEntry(g.weapon.id).xp = 300; g.enemies = [];
  });
  await page.waitForFunction(() => !window.__STARBLADE__.world.busyNearby);
  await page.keyboard.press("Escape");
  now = await read();
  const has = await page.evaluate(async () => { const { GEAR_CATALOG } = await import("/src/world/gear.js"); return Object.fromEntries(Object.entries(GEAR_CATALOG).map(([slot, list]) => [slot, list.length])); });
  for (const [slot, n] of Object.entries(has)) assert.equal(now.rows[slot]?.picks.length, n, `${slot} 有 ${n} 件，没有都列出来`);
  assert.match(now.rows.weapon.text, /最新：[\s\S]*级学会：/, "兵器写着刚学会的和下一样");
  // 不挤、不重叠、不出屏
  for (const [width, height] of [[1280, 720], [1920, 1080], [2560, 1080], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    const box = await page.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), a = r("#pause-overlay .pause-box"), b = r("#pause-gear"), el = document.querySelector("#pause-gear"); return { gap: b.left - a.right, top: b.top, right: innerWidth - b.right, bottom: innerHeight - b.bottom, cut: el.scrollHeight - el.clientHeight, small: Math.min(...[...el.querySelectorAll("*")].filter(n => n.childElementCount === 0 && n.textContent.trim()).map(n => parseFloat(getComputedStyle(n).fontSize))) }; });
    assert.ok(box.gap > 20 && box.top >= 0 && box.right >= 0 && box.bottom >= 0 && box.cut <= 1, `${width}×${height} 放得下：${JSON.stringify(box)}`);
    assert.ok(box.small >= 12, `${width}×${height} 字不小于 12 像素：${box.small}`);
  }
  // 竞技场里没有这些，不出现
  await page.evaluate(() => { const g = window.__STARBLADE__; g.returnToTitle(); g.startRun(false, false, "campaign"); g.togglePause(); });
  assert.deepEqual(await page.evaluate(() => [window.__STARBLADE__.mode, !!document.querySelector("#pause-gear")]), ["paused", false], "竞技场的暂停不显示城里的装备");
  assert.deepEqual(errors, []);
  console.log("暂停里的装备检查通过");
} finally { await browser?.close(); server.kill(); }
