// 二周目：通关的档才能开；练出来的带过去，主线从头来；原来那一档一字不动，新的进空位；敌人更强、越往后补得越少；满位、没通关都不行
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-cycle.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { cycleName, harder, nextCycle } from "../src/world/cycle.js";

const KEY = "starblade_adventure_v1", DONE = { xp: 9000, done: true, ch1Done: true, ch1Step: 16, ch1Plan: 2, met: true, lesson: "done", introSeen: true, keys: ["harbor", "market", "forge", "ice"], seals: ["metro", "wreck", "park", "garden", "power", "temple", "mirror", "prison"], grapple: true, gear: { path: "fire", hat: "hat_cyber" }, gearOwned: ["hat_straw", "hat_cyber", "path_fire"], moveTree: { katana: ["k1"] }, smithy: { blade: 3 }, secrets: ["a"], sideQuests: { accepted: [], completed: ["x"], activeId: null }, worldSeed: 5, clock: 9999, falls: 7, shrine: "market", map: "city", endingPending: false };
// 一、数据
const box = { [KEY]: JSON.stringify(DONE), starblade_save: '{"a":1}', starblade_adventure_history: "[1]" }, next = nextCycle(box, 77), save = JSON.parse(next[KEY]);
assert.deepEqual([save.xp, save.gear.path, save.gearOwned.length, save.moveTree.katana, save.smithy.blade, save.secrets], [9000, "fire", 3, ["k1"], 3, ["a"]], "练出来的没带过去");
for (const key of ["keys", "seals", "done", "ch1Step", "ch1Done", "grapple", "shrine", "map", "clock", "falls", "sideQuests", "met", "loadout"]) assert.equal(save[key], undefined, `${key} 不该带过去`);
assert.deepEqual([save.cycle, save.worldSeed, save.lesson, save.introSeen], [1, 77, "done", false]); assert.equal(next.starblade_save, box.starblade_save); assert.ok(!("starblade_adventure_history" in next)); assert.equal(JSON.parse(box[KEY]).done, true);
assert.throws(() => nextCycle({ [KEY]: JSON.stringify({ ...DONE, done: false }) }), /没有通关/); assert.equal(JSON.parse(nextCycle(next[KEY] ? { [KEY]: JSON.stringify({ ...save, done: true }) } : {}, 1)[KEY]).cycle, 2); assert.deepEqual([0, 1, 2].map(cycleName), ["", "二周目", "三周目"]);
const base = { id: "normal", hpMult: 1, dmgTakenMult: 1, twoWeapons: false }, at = (cycle, wins) => { const d = harder(base, { save: { cycle }, wins }); return [+d.hpMult.toFixed(2), +d.dmgTakenMult.toFixed(2), d.id]; };
assert.equal(harder(base, { save: {}, wins: 3 }), base, "第一周目的难度不该动"); assert.deepEqual(at(1, 0), [2.5, 1.5, "normal"]); assert.deepEqual(at(1, 16), [1.35, 1.2, "normal"]); assert.ok(at(2, 0)[0] > at(1, 0)[0]);

// 二、从标题页真的开一遍
const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS, server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(([key, data]) => { if (!localStorage.getItem(key) && !localStorage.getItem("starblade@active")) { localStorage.setItem(key, data); localStorage.setItem("starblade_character_v1", '{"active":"shura"}'); } }, [KEY, JSON.stringify(DONE)]);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-load-save"); await page.waitForSelector(".ng-again"); if (shots) await page.screenshot({ path: `${shots}/二周目-存档卡.png` });
  const before = await page.evaluate(key => localStorage.getItem(key), KEY); await page.click(".ng-again"); const text = await page.textContent("#ng-ask-text"); assert.match(text, /开始二周目/); assert.match(text, /1 号位原样留着，新的放进 2 号位/); if (shots) await page.screenshot({ path: `${shots}/二周目-确认.png` });
  await page.click("#ng-no"); assert.equal(await page.evaluate(() => localStorage.getItem("starblade@slot/2")), null, "点了先不要还是开了"); await page.click(".ng-again"); await Promise.all([page.waitForNavigation(), page.click("#ng-yes")]);
  // 新的一周目重新挑难度、角色和兵器，挑好就定
  await page.waitForSelector('#new-game[data-step="level"]:not(.hidden)'); await page.click("#ng-next"); await page.waitForSelector('#new-game[data-step="hero"]'); await page.click('[data-id="shura"]'); await page.click("#ng-next"); await page.click('[data-id="hammer"]'); await page.click("#ng-next"); await page.waitForFunction(() => window.__STARBLADE__?.world?.map); await page.waitForTimeout(500);
  const r = await page.evaluate(() => { const g = window.__STARBLADE__, { save } = g.world; return { active: localStorage.getItem("starblade@active"), cycle: save.cycle, keys: save.keys.length, done: save.done, level: g.world.growth.level, path: save.gear.path, hp: +g.difficulty.hpMult.toFixed(2), id: g.difficulty.id, hero: JSON.parse(localStorage.getItem("starblade_character_v1")).active, intro: g.world.guide.introActive, box: localStorage.getItem("starblade@slot/1") }; });
  assert.deepEqual([r.active, r.cycle, r.keys, r.done, r.path, r.hp, r.id, r.hero, r.intro], ["2", 1, 0, false, "fire", 2.5, "normal", "shura", true]); assert.ok(r.level > 15, `等级 ${r.level}`);
  const kept = JSON.parse(JSON.parse(r.box).entries[KEY]), was = JSON.parse(before); for (const key of ["done", "keys", "seals", "xp", "worldSeed", "sideQuests"]) assert.deepEqual(kept[key], was[key], `原来那一档的 ${key} 变了`);
  if (shots) await page.screenshot({ path: `${shots}/二周目-进城.png` }); assert.deepEqual(errors, []);
  console.log("二周目通过：练出来的带着，主线从头来，原来那一档不动，敌人更强");
} finally { await browser.close(); server.close(); }
