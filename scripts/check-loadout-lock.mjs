// 开局选定的难度、角色和兵器，这一档一直用它：滚轮、V、工坊、道场、招式树、熟练度、涂装都换不了也看不到别的；别处换过，进城换回来；
// 旧存档接着玩之前问一次、只问一次；难度也改不了；最高难度两把都定；别的档各定各的；二周目重新挑
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-loadout-lock.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS, KEY = "starblade_adventure_v1";
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const SAVE = { introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "market", visitedShrines: ["harbor", "market"], xp: 500, clock: 600, savedAt: Date.now() };
const open = async (save, { hero = "kage", weapon = "katana", level = "normal" } = {}) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(([key, data, hero, weapon, level]) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); if (data) localStorage.setItem(key, data); localStorage.setItem("starblade_character_v1", JSON.stringify({ active: hero })); localStorage.setItem("starblade_save_v2", JSON.stringify({ selectedWeapon: weapon, selectedDifficulty: level, shards: 9999 })); }, [KEY, save && JSON.stringify(save), hero, weapon, level]);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); return page;
};
const inCity = page => page.waitForFunction(() => window.__STARBLADE__.world?.map), now = page => page.evaluate(async () => { const { characterStore } = await import("/src/characters.js"), g = window.__STARBLADE__; return [characterStore.getActive().id, g.weapon.id]; }), stored = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)).loadout, KEY);
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
const CHECKS = {
  async settled() {
    const page = await open({ ...SAVE, loadout: { level: "hard", hero: "shura", weapon: "hammer", off: "" } }, { hero: "yuki", weapon: "bow", level: "shura" }); // 别处被换过
    await page.click("#btn-adventure"); await inCity(page); assert.deepEqual(await now(page), ["shura", "hammer"], "进城没有换回开局选的"); assert.equal(await page.evaluate(() => window.__STARBLADE__.difficulty.id), "hard", "难度没有换回开局选的"); assert.equal(await page.evaluate(() => document.getElementById("new-game")?.classList.contains("hidden")), true, "定过的不该再问");
    await page.evaluate(() => { const g = window.__STARBLADE__; g.enemies = []; g.world.busyNearby = false; }); for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(60); } await page.keyboard.press("KeyV"); await page.waitForTimeout(120); assert.deepEqual(await now(page), ["shura", "hammer"], "滚轮或 V 换掉了兵器");
    // 老陈的招式树只有自己这把
    const tree = await page.evaluate(() => { const w = window.__STARBLADE__.world, host = document.createElement("div"); document.body.append(host); w.moveTree.renderShopPanel(host, () => {}); const r = [[...host.querySelectorAll("[data-mt-w]")].map(b => b.dataset.mtW), host.querySelectorAll("[data-mt-node]").length, host.textContent.includes("太刀")]; host.remove(); return r; }); assert.deepEqual(tree[0], ["hammer"]); assert.ok(tree[1] >= 5 && !tree[2], `招式树 ${tree}`);
    const lists = await page.evaluate(() => { const g = window.__STARBLADE__, { WEAPONS } = {}, m = window.__STARBLADE_MASTERY__, d = window.__STARBLADE_DOJO__; d._renderOverlay(); const html = m.renderMasteryPanelHtml(); return { mastery: (html.match(/\/10 级/g) || []).length, dojo: [...document.querySelectorAll(".dojo-weapon-card")].map(o => o.dataset.weapon) }; }); assert.equal(lists.mastery, 1, "熟练度列了别的兵器"); assert.deepEqual(lists.dojo, ["hammer"], "道场列了别的兵器");
    // 回标题：工坊里只有自己的，点了也换不了
    await page.reload(); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-armory"); await shot(page, "锁定-工坊"); const picks = await page.evaluate(() => [[...document.querySelectorAll("#weapon-picker [data-weapon]")].map(o => o.dataset.weapon), [...document.querySelectorAll("#char-picker [data-char]")].map(o => o.dataset.char), document.getElementById("carry-hint").textContent, [...document.querySelectorAll("#diff-picker [data-diff]")].map(o => o.dataset.diff)]); assert.deepEqual(picks.slice(0, 2), [["hammer"], ["shura"]]); assert.match(picks[2], /开局选定/); assert.deepEqual(picks[3], ["hard"], "工坊里还能改难度");
    await page.context().close();
  },
  async oldSave() {
    const page = await open(SAVE, { hero: "yuki", weapon: "lance" }); await page.click("#btn-adventure"); await page.waitForSelector('#new-game[data-step="level"]:not(.hidden)'); assert.match(await page.textContent(".ng-head p"), /一档只选一次/); await shot(page, "锁定-旧存档问一次"); await page.click('[data-id="nightmare"]'); await page.click("#ng-next"); await page.waitForSelector('#new-game[data-step="hero"]');
    await page.click('[data-id="shura"]'); await page.click("#ng-next"); await page.waitForSelector('#new-game[data-step="weapon"]'); await page.click('[data-id="anchor"]'); await page.click("#ng-next"); await inCity(page); assert.deepEqual(await now(page), ["shura", "anchor"]); assert.equal(await page.evaluate(() => window.__STARBLADE__.world.save.ch1Step), 9, "进度变了");
    await page.evaluate(() => window.__STARBLADE__.world._persist()); assert.deepEqual(await stored(page), { level: "nightmare", hero: "shura", weapon: "anchor", off: "" });
    await page.reload(); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await inCity(page); assert.deepEqual(await now(page), ["shura", "anchor"]); await page.context().close(); // 第二次直接进城
  },
  async fresh() {
    const page = await open(null); await page.click("#btn-adventure"); await page.waitForSelector('#new-game[data-step="level"]:not(.hidden)'); await page.click('[data-id="shura"]'); await page.click("#ng-next"); await page.click('[data-id="yuki"]'); await page.click("#ng-next"); await page.click('[data-id="scythe"]'); await page.click("#ng-next"); await page.waitForSelector('#new-game[data-step="second"]'); await page.click('[data-id="bow"]'); await page.click("#ng-next"); await inCity(page); await page.evaluate(() => window.__STARBLADE__.world._persist());
    assert.deepEqual(await stored(page), { level: "shura", hero: "yuki", weapon: "scythe", off: "bow" }); const r = await page.evaluate(async () => { const g = window.__STARBLADE__, seen = []; g._loop = () => {}; g.mode = "playing"; for (let i = 0; i < 4; i++) { g.hotSwapWeapon(1, i % 2 === 1); g.time += 9; seen.push(g.weapon.id); } const { ownWeapons } = await import("/src/loadout-lock.js"); return [seen, ownWeapons(g).map(w => w.id).sort()]; }); assert.deepEqual(r, [["bow", "scythe", "bow", "scythe"], ["bow", "scythe"]]); await page.context().close();
  },
};
try {
  const only = process.env.ONLY?.split(","), list = Object.entries(CHECKS).filter(([name]) => !only || only.includes(name)), bad = []; for (const [name, run] of list) await run().catch(e => bad.push(`${name}：${e.message}`)); assert.deepEqual(bad, []); assert.deepEqual(errors, []); console.log("难度、角色和兵器锁定通过：开局选定就一直用它，哪里都改不了，升级只列自己的；旧存档问一次");
} finally { await browser.close(); server.close(); }
