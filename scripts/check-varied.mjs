// 每个新档的敌人编组不一样：谁站哪、主线来的是哪几批，开新档时定，关掉再开不变；只换人不加人；老存档照原来的
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-varied.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { enterCity } from "./enter-city.mjs";
import { varyPatrols, wavesOf } from "../src/world/varied.js";

// 纯算法：不动原来的清单；同一个数结果一样；每个区每种怪的数目不变
const area = x => (x < 500 ? "west" : "east"), specs = Array.from({ length: 40 }, (_, i) => [["rusher", "shooter", "bomber", "assassin"][i % 4], i * 25, i, i * 25 + 9, i, i === 3]), tally = list => list.map(o => `${area(o[1])}:${o[0]}`).sort().join(), copy = JSON.stringify(specs);
assert.equal(varyPatrols(specs, 0, area), specs, "老存档该照原来的"); const a = varyPatrols(specs, 11, area), b = varyPatrols(specs, 12, area); assert.deepEqual(varyPatrols(specs, 11, area), a); assert.notDeepEqual(a, b); assert.notDeepEqual(a, specs); assert.equal(JSON.stringify(specs), copy, "改到了原来的清单");
for (const list of [a, b]) { assert.equal(tally(list), tally(specs), "怪的数目变了"); assert.deepEqual(list.map(o => o.slice(1)), specs.map(o => o.slice(1)), "岗位变了"); }

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [], url = `http://127.0.0.1:${server.address().port}/`;
const open = async save => { const page = await (await browser.newContext()).newPage(); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000); if (save) await page.addInitScript(s => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", JSON.stringify(s)); }, save); await page.goto(url); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); if (save) await page.click("#btn-adventure"); else await enterCity(page); await page.waitForFunction(() => window.__STARBLADE__.world?.map); return page; };
const look = page => page.evaluate(async () => { const w = window.__STARBLADE__.world, { CHAPTER_1_STEPS } = await import("/src/world/story-ch1.js"); return { seed: w.save.worldSeed, patrols: w.patrols.map(o => o[0]).join(), same: w.patrols === w.map.patrols, waves: CHAPTER_1_STEPS.filter(o => o.fight).map(o => JSON.stringify(w.fight._waves(o))).join("|"), plain: CHAPTER_1_STEPS.filter(o => o.fight).map(o => JSON.stringify(o.fight.waves)).join("|") }; });
try {
  const old = { introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 6, shrine: "harbor", ch1Fights: ["first_fight", "docks"] }, pages = await Promise.all([open(), open(), open(), open(old)]), [one, two, three, before] = await Promise.all(pages.map(look));
  for (const o of [one, two, three]) assert.ok(o.seed > 0, "新档没有摇"); assert.equal(new Set([one, two, three].map(o => o.seed)).size, 3); assert.ok(new Set([one, two, three].map(o => o.patrols)).size > 1, "三个新档的街上一模一样");
  assert.equal(before.seed, 0); assert.ok(before.same && before.waves === before.plain, "老存档的编组变了");
  await pages[0].evaluate(() => window.__STARBLADE__.world._persist()); await pages[0].reload(); await pages[0].waitForFunction(() => window.__STARBLADE_COMPANION__); await pages[0].click("#btn-adventure"); await pages[0].waitForFunction(() => window.__STARBLADE__.world?.map); const again = await look(pages[0]); assert.deepEqual([again.seed, again.patrols, again.waves], [one.seed, one.patrols, one.waves], "关掉再开就变了");
  // 每一套的批数、每批人数都和原来的一样，用到的怪都认得；提示里点名的人一定在场；一千个档里每套都轮得到
  const story = await pages[3].evaluate(async () => { const { CHAPTER_1_STEPS } = await import("/src/world/story-ch1.js"), { unit } = await import("/src/registry.js"); return CHAPTER_1_STEPS.filter(o => o.fight).map(({ id, fight }) => ({ id, fight, known: [fight.waves, ...(fight.other || [])].flat(2).every(t => !!unit(t)) })); });
  const NAMED = { docks: ["shooter"], guards: ["harbor_sentinel"], north: ["assassin", "market_illusion"] };
  for (const { id, fight, known } of story) { assert.ok(known, `${id} 有不认得的怪`); for (const set of [fight.waves, ...(fight.other || [])]) { assert.deepEqual(set.map(o => o.length), fight.waves.map(o => o.length), `${id} 人数变了`); if (NAMED[id]) assert.ok(NAMED[id].some(t => set.flat().includes(t)), `${id} 提示里说的人没来`); } if (fight.other) assert.equal(new Set(Array.from({ length: 1000 }, (_, i) => JSON.stringify(wavesOf(fight, id, i + 1)))).size, fight.other.length + 1, `${id} 有一套永远轮不到`); }
  assert.ok(story.filter(o => o.fight.other).length >= 5); assert.deepEqual(errors, []); console.log("ok 每个新档的敌人编组不一样，关掉再开不变，只换人不加人；老存档照旧");
} finally { await browser.close(); server.close(); }
