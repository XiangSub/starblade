// 冒险日志（按 J）：目标、委托、经过、人物、首领、地图六页。只写这份存档知道的事；见过的招式会记、会存；键盘和手柄走得遍；两种分辨率不出界
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-journal.mjs   SHOTS=<目录> 另存截图，ONLY=<名字> 只跑一段
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), { SHOTS, ONLY } = process.env;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const PAGES = ["goal", "quests", "story", "people", "lords", "map"];
const root = new URL("../", import.meta.url).pathname, server = createStaticServer(root);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];

const SEEDED = { introSeen: true, lesson: "done", ch1Plan: 2, met: false, clock: 900, shrine: "harbor", visitedShrines: ["harbor"], tips: { path: 9 } };
const NEW_SAVE = { ...SEEDED, ch1Step: 0, shrine: "", visitedShrines: [] };
const FIGHTS = ["first_fight", "docks", "lantern", "duelist", "guards"];
const row = (y, from, to) => Array.from({ length: to - from + 1 }, (_, i) => y * 40 + from + i);
// 打到一半：雨、灯两把钥匙，走到熔炉门口；去过地铁环线，在那里走到过一道暗门旁边
const HALF = {
  ...SEEDED, met: true, ch1Step: 12, ch1Fights: [...FIGHTS, "north"], keys: ["harbor", "market"], been: ["city", "wreck"], visitedShrines: ["harbor", "market", "wreck-0"], shrine: "market",
  talkedNpc: ["luo", "teahouse"], heard: { teahouse: ["early", "key_hunt"] }, shopVisited: true, bought: { armor_plate: 1 },
  gearOwned: ["hat_straw", "cloak_indigo", "scab_wood", "brac_cloth", "relic_none", "relic_moon", "relic_star"], secrets: ["sec_h_roof_1", "sec_h_wall_1", "sec_m_roof_1"],
  seen: [13, 14, 15, 16, 17, 18].flatMap(y => row(y, 2, 14)), fog: { wreck: [12, 13, 14, 15, 16].flatMap(y => row(y, 2, 9)) },
  seenMoves: { lord_harbor: ["charge", "fan", "tech:cut"] },
  sideQuests: { accepted: ["sq_find_courier", "sq_find_cat", "sq_outpost_dock"], completed: ["sq_find_courier"], activeId: "sq_find_cat" },
};
const ALL_KEYS = ["harbor", "market", "forge", "ice"];

async function enter(save, size = { width: 1280, height: 720 }) {
  const page = await (await browser.newContext({ viewport: size })).newPage();
  page.setDefaultTimeout(60000);
  page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  await page.addInitScript(save => {
    window.pad = { index: 0, id: "Xbox Wireless Controller", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => (window.usePad ? [window.pad] : []);
    if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", JSON.stringify(save));
  }, save);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await start(page);
  return page;
}
async function start(page) {
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__ && window.__STARBLADE_GAMEPAD__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing" && window.__STARBLADE__.world?.map);
  await page.evaluate(() => { const g = window.__STARBLADE__; g.player.invuln = 1e9; g.enemies = []; g.world.skipAreaEntry?.(); });
}
const close = page => page.context().close();
const isOpen = page => page.evaluate(() => window.__STARBLADE__.world.sideQuests.boardOpen);
const openAt = (page, tab) => page.evaluate(tab => { const w = window.__STARBLADE__.world; if (!w.sideQuests.boardOpen) w.sideQuests.toggleBoard(true); document.querySelector(`#sbsq-overlay [data-tab="${tab}"]`).click(); }, tab);
const read = async (page, tab) => { await openAt(page, tab); return page.innerText("#sbsq-overlay .jn-page"); };
const readAll = async page => Object.fromEntries(await PAGES.reduce(async (list, tab) => [...await list, [tab, await read(page, tab)]], Promise.resolve([])));
const snap = async (page, name) => { if (SHOTS) { await page.waitForTimeout(350); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const savedNow = page => page.evaluate(() => JSON.parse(localStorage.getItem("starblade_adventure_v1")));

// 名单跟着数据走：每个首领会用的每一招都有名字和一句躲法，同一个首领身上不重名
async function data() {
  const { lords, describeMove } = await import("../src/content/lords.js"), { LORD_PARTS } = await import("../src/content/lord-parts.js");
  const { describeTechnique, techniquesOf } = await import("../src/content/lord-techniques.js"), { COLOSSUS_MOVES, COLOSSUS_PHASES } = await import("../src/content/colossus-moves.js");
  const check = (who, say) => { assert.ok(say?.name && say.name.length <= 12, `${who} 没有名字，或者名字太长：${say?.name}`); assert.ok(say.tip && say.tip.length >= 8 && say.tip.length <= 42, `${who} 怎么躲没写，或者太长：${say?.tip}`); return say.name; };
  for (const lord of lords) {
    const parts = LORD_PARTS[lord.id] || [], plain = new Set([...lord.phases.flat(), ...parts.flatMap(o => Object.values(o.swap))]), tech = new Set([...techniquesOf(lord.id), ...parts.flatMap(o => Object.values(o.tech || {}))]);
    const names = [...[...plain].map(id => check(`${lord.name} ${id}`, describeMove(id))), ...[...tech].map(id => check(`${lord.name} tech:${id}`, describeTechnique(lord.id, id)))];
    assert.equal(new Set(names).size, names.length, `${lord.name}有两招同名：${names.join("、")}`);
  }
  for (const id of new Set(COLOSSUS_PHASES.flat())) check(`星渊巨像 ${id}`, COLOSSUS_MOVES[id]);
  for (const file of ["journal.js", "journal-pages.js", "journal-facts.js", "journal-notes.js", "map-progress.js"]) assert.ok(readFileSync(`${root}src/world/${file}`, "utf8").split("\n").length <= 401, `${file} 超过 400 行`);
}

// 新档：每一页都只写自己知道的。没见过的首领、没去过的地方、没听说的转职，名字一个都不出现
async function fresh() {
  const page = await enter(NEW_SAVE), secrets = await page.evaluate(async () => {
    const [{ lords }, { DEFS, HIDDEN_DEFS }, { PATHS }, { GEAR_CATALOG }] = await Promise.all(["content/lords.js", "world/region-data.js", "content/paths/index.js", "world/gear.js"].map(f => import(`/src/${f}`)));
    return [...lords.map(o => o.name), "星渊巨像", "街头剑客", ...[...DEFS, ...HIDDEN_DEFS].map(o => o.name), ...Object.values(PATHS).map(o => o.name), ...GEAR_CATALOG.relic.slice(1).map(o => o.name), "转职", "暗门", "遗物"];
  });
  await page.keyboard.press("KeyJ"); assert.ok(await isOpen(page), "按 J 没有打开日志");
  assert.equal(await page.evaluate(() => document.querySelector("#sbsq-overlay .jn-page").dataset.page), "goal", "第一次打开应该先看到目标");
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("#sbsq-overlay [data-tab]")].map(e => e.innerText.trim())), ["目标", "委托", "经过", "人物", "首领", "地图"]);
  const text = await readAll(page);
  for (const [tab, said] of Object.entries(text)) for (const name of secrets) assert.ok(!said.includes(name), `新档的「${tab}」页提前说出了「${name}」`);
  const { title, how } = await page.evaluate(() => window.__STARBLADE__.world.guide.buildObjective());
  assert.ok(text.goal.includes(title) && text.goal.includes(how), "目标和左上角写的不一样"); assert.match(text.goal, /下一步[\s\S]*打退街头混混/); assert.match(text.goal, /钥匙 0\/4/); assert.match(text.goal, /封印 0\/8/);
  assert.match(text.story, /还没/); assert.match(text.people, /还有 8 个人没认识/); assert.match(text.lords, /还没/); assert.match(text.map, /雨港下城/); assert.match(text.map, /还有 4 个区没去过/); assert.ok(!text.map.includes("熔炉区"), "没去过的区写了名字");
  await openAt(page, "goal"); await snap(page, "new-goal"); await openAt(page, "map"); await snap(page, "new-map"); await openAt(page, "lords"); await snap(page, "new-lords"); await close(page);
}

// 打到一半：六页的内容都对得上存档
async function half() {
  const page = await enter(HALF), text = await readAll(page);
  assert.match(text.goal, /钥匙 2\/4/); assert.match(text.goal, /雨夜黑猫/, "在追踪的委托没写"); assert.ok(!text.goal.includes("转职"), "钥匙没齐，不该提转职");
  assert.match(text.quests, /城里的委托 1 ?\/ ?10/);
  const lines = text.story.split("\n").map(s => s.trim()).filter(Boolean), at = word => { const i = lines.findIndex(s => s.includes(word)); assert.ok(i >= 0, `经过里没有「${word}」：${lines.join(" | ")}`); return i; };
  const order = ["醒了过来", "街头混混", "淬了火", "码头偷货", "机修师阿洛", "挑了装备", "保护费", "赢了街头剑客", "残月刀鞘", "清掉了刽子手", "拿到雨钥匙", "逆流星核", "逃走的同伙", "拿到灯钥匙"].map(at);
  assert.deepEqual(order, [...order].sort((a, b) => a - b), `先后顺序乱了：${lines.join(" | ")}`); assert.equal(lines.filter(s => s.includes("雨钥匙")).length, 1, "同一件事写了两遍"); assert.ok(!text.story.includes("熔炉总闸"), "没做的事写进了经过");
  for (const name of ["阿洛", "阿岚", "老陈", "老铁"]) assert.ok(text.people.includes(name), `见过的${name}没写`);
  for (const name of ["大虎", "盲眼周", "苏禾", "林伯"]) assert.ok(!text.people.includes(name), `没见过的${name}出现了`);
  assert.match(text.people, /还有 4 个人没认识/); assert.match(text.people, /视野红线/, "阿岚说过的要紧事没写"); assert.match(text.people, /雨夜黑猫/);
  assert.match(text.lords, /雨夜刽子手/); assert.match(text.lords, /千面商人/); assert.ok(!text.lords.includes("熔心监工"), "没打过的首领说出了名字");
  await openAt(page, "lords"); await page.click('#sbsq-overlay [data-lord="lord_harbor"]'); const harbor = await page.innerText("#sbsq-overlay .jn-page");
  const names = await page.evaluate(async () => { const { describeMove } = await import("/src/content/lords.js"), { describeTechnique } = await import("/src/content/lord-techniques.js"); return { seen: [describeMove("charge"), describeMove("fan"), describeTechnique("lord_harbor", "cut")], not: ["blink", "slam", "ring"].map(id => describeMove(id).name) }; });
  for (const { name, tip } of names.seen) assert.ok(harbor.includes(name) && harbor.includes(tip), `见过的招没写全：${name}`);
  for (const name of names.not) assert.ok(!harbor.includes(name), `没见过的招「${name}」写出来了`);
  assert.match(harbor, /还有 3 招没见过/); for (const part of ["砍刀", "兜帽", "斗篷"]) assert.ok(harbor.includes(part), `能打坏的${part}没写`);
  await snap(page, "half-lords"); await page.click('#sbsq-overlay [data-lord="lord_market"]'); assert.match(await page.innerText("#sbsq-overlay .jn-page"), /招式没记下来/);
  assert.match(text.map, /雨港下城[\s\S]*秘宝 2\/5/); assert.match(text.map, /天桥集市[\s\S]*秘宝 1\/5/); assert.match(text.map, /沉船墓场[\s\S]*存档点 1\/2/); assert.match(text.map, /1 道暗门没开/); assert.ok(!text.map.includes("空中花园"), "没去过的图写了名字");
  assert.ok(text.map.includes("线索：礁石洞里的纸灯暗门"), "走到过暗门旁边，线索没写");
  // 和大地图上的百分比是同一个数
  const share = await page.evaluate(async () => { const { exploredShare } = await import("/src/world/map-progress.js"); const w = window.__STARBLADE__.world; return [exploredShare("city", w.seen), exploredShare("city", new Set(Array.from({ length: 40 * 30 }, (_, i) => i)))]; });
  assert.ok(share[0] > 5 && share[0] < 60, `城里走了 ${share[0]}%`); assert.equal(share[1], 100, "全走过了也到不了 100%");
  for (const tab of PAGES) { await openAt(page, tab); await snap(page, `half-${tab}-720`); }
  // 没走近过暗门，只说数量
  await page.evaluate(() => { window.__STARBLADE__.world.save.fog.wreck = [1, 2, 3]; }); const far = await read(page, "map"); assert.match(far, /1 道暗门没开/); assert.ok(!far.includes("纸灯"), "没走近过，线索就说出来了"); await close(page);
}

// 老存档：没有新字段，封印和钥匙都有，打得开，不编造
async function old() {
  const save = { keys: ALL_KEYS, seals: ["metro", "wreck"], done: true, met: true, ch1Done: true, ch1Step: 10, introSeen: true, been: ["city", "metro", "wreck"], shrine: "harbor", talkedNpc: ["luo"], gearOwned: ["relic_gravity"] };
  const page = await enter(save), text = await readAll(page);
  for (const said of Object.values(text)) assert.ok(!/undefined|NaN|\[object|null/.test(said), said);
  assert.match(text.goal, /封印 2\/12/, "打完主线，封印该按十二道算"); assert.match(text.lords, /末班车长/); assert.match(text.lords, /招式没记下来/); assert.match(text.lords, /星渊巨像/); assert.match(text.story, /重力靴/); assert.match(text.story, /地铁环线/); assert.match(text.story, /星渊巨像/);
  assert.ok(!text.story.includes("码头偷货"), "老存档没打过的那一场，编进了经过");
  for (const bad of [{ seenMoves: "坏了", heard: 3, chronicle: {} }, { seenMoves: { lord_harbor: "x", nobody: ["charge"] }, heard: { luo: "early" }, chronicle: ["nothing", 5] }]) {
    await page.evaluate(bad => { window.__STARBLADE__.world.abandon(); localStorage.setItem("starblade_adventure_v1", JSON.stringify({ ...JSON.parse(localStorage.getItem("starblade_adventure_v1")), ...bad })); }, bad);
    await page.reload(); await start(page); const again = await readAll(page); assert.match(again.lords, /雨夜刽子手/); assert.match(again.people, /阿洛/); assert.match(again.story, /地铁环线/);
  }
  await close(page);
}

// 打着的时候把见过的招记下来，存进去，重开还在；对白也记
async function notes() {
  const page = await enter({ ...HALF, seenMoves: undefined, heard: undefined, ch1Step: 9, keys: [], sideQuests: undefined });
  const seen = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, { KEYS } = await import("/src/world/city-data.js"), out = {}; g._loop = () => {};
    const stand = { x: KEYS[0].x - 160, y: KEYS[0].y - 60 }, tick = n => { for (let i = 0; i < n; i++) { g.hitstop = 0; Object.assign(p, stand, { vx: 0, vy: 0, hp: p.maxHp, invuln: 9 }); g._stepPlaying(1 / 60); } };
    g.enemies = []; w.enterLord("harbor"); const boss = g.enemies.find(e => e.type === "lord_harbor"); g.enemies = [boss]; Object.assign(p, stand);
    tick(20); out.calm = structuredClone(w.save.seenMoves); boss.alert = true; boss.stateTimer = 0.2; tick(8); out.met = structuredClone(w.save.seenMoves);
    const cast = boss.def?.phases; tick(900); out.one = [...(w.save.seenMoves.lord_harbor || [])]; out.list = cast[0]; out.stored = JSON.parse(localStorage.getItem("starblade_adventure_v1")).seenMoves?.lord_harbor;
    boss.hp = boss.maxHp * 0.6; tick(90); for (let i = 0; i < 12 && boss.turnIdx < 8; i++) { g.enemies = [boss]; tick(300); } out.two = [...w.save.seenMoves.lord_harbor]; out.parts = [...new Set(boss.def.phases.slice(0, 2).flat())];
    return out;
  });
  assert.ok(!seen.calm.lord_harbor, "还没开打就记了"); assert.ok(seen.met.lord_harbor, "一开打就该算交过手");
  assert.deepEqual([...seen.one].sort(), [...new Set(seen.list)].sort(), "第一阶段用过的招没记对"); assert.deepEqual(seen.stored, seen.one, "记下来的没有存进去");
  for (const move of seen.parts) assert.ok(seen.two.includes(move), `第二阶段用过的 ${move} 没记`); assert.equal(new Set(seen.two).size, seen.two.length, "同一招记了两遍");
  const hard = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, { beginTechnique } = await import("/src/content/lord-techniques.js"), { createEnemy } = await import("/src/enemies.js"), boss = g.enemies.find(e => e.isLord);
    const tick = n => { for (let i = 0; i < n; i++) { g.hitstop = 0; p.hp = p.maxHp; p.invuln = 9; g._stepPlaying(1 / 60); } };
    g.setDifficulty?.("hard"); if (g.difficulty.id !== "hard") g.difficulty = { ...g.difficulty, id: "hard" }; boss.state = "idle"; boss.technique = null; beginTechnique(boss, g, 1); tick(2);
    const final = createEnemy("boss", p.x + 200, p.y, 4); g.enemies = [final]; w.boss = final; final.stateTimer = 0; tick(700); const list = [...(w.save.seenMoves.boss || [])]; w.boss = null; g.enemies = [];
    const echo = Object.assign(createEnemy("lord_mirror", p.x + 200, p.y, 4), { caller: "x", alert: true }); g.enemies = [echo]; tick(200); g.enemies = [];
    w.dialogue.openNpc("teahouse"); tick(2); w.dialogue.close(); w._persist(); return { harbor: w.save.seenMoves.lord_harbor, list, echo: w.save.seenMoves.lord_mirror, heard: w.save.heard.teahouse };
  });
  assert.ok(hard.harbor.includes("tech:cut"), "高难度的变招没记"); assert.deepEqual([...hard.list].sort(), ["charge", "radial", "slam", "tech:seal"], "星渊巨像第一阶段和困难难度的招没记对"); assert.equal(hard.echo, undefined, "他叫来的影子不算交过手"); assert.equal(hard.heard.length, 1, "他说过的话没记");
  await page.reload(); await start(page); await read(page, "lords"); await page.click('#sbsq-overlay [data-lord="lord_harbor"]');
  const again = await page.innerText("#sbsq-overlay .jn-page"), want = await page.evaluate(async moves => { const { describeMove } = await import("/src/content/lords.js"); return moves.map(id => describeMove(id).name); }, seen.two);
  for (const name of want) assert.ok(again.includes(name), `重开以后「${name}」没了`);
  // 正打着谁，翻开就是谁
  await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world; w.sideQuests.toggleBoard(false); w.enterLord("harbor"); g.enemies.find(e => e.isLord).alert = true; }); await page.keyboard.press("KeyJ"); await openAt(page, "lords"); assert.equal(await page.getAttribute('#sbsq-overlay [data-lord="lord_harbor"]', "aria-checked"), "true"); await close(page);
}

// 经过按发生的先后记：先拿封印后拿冰钥匙，重开还是这个顺序
async function order() {
  const page = await enter({ ...HALF, ch1Step: 16, ch1Done: true, keys: ["harbor", "market", "forge"], ch1Fights: [...FIGHTS, "north", "forge_gate", "forge_elite"], grapple: true });
  await page.evaluate(() => { const g = window.__STARBLADE__, { world: w } = g, { save } = w; g.selectDifficulty("shura"); save.loadout = { ...save.loadout, level: "shura" }; /* 转职只有修罗有 */ save.seals = ["metro"]; w._persist(); save.keys = [...save.keys, "ice"]; w._persist(); save.gearOwned = [...save.gearOwned, "path_martial"]; w._persist(); save.seals = [...save.seals, "wreck"]; w._persist(); });
  const check = async () => { const said = await read(page, "story"), at = ["拿到火钥匙", "地铁环线", "拿到冰钥匙", "武极", "沉船墓场"].map(word => said.indexOf(word)); assert.ok(at.every(i => i >= 0), said); assert.deepEqual(at, [...at].sort((a, b) => a - b), `先后乱了：${said}`); };
  await check(); await page.reload(); await start(page); await check();
  assert.match(await read(page, "goal"), /转职[\s\S]*武极/); await close(page);
}

// 委托照旧：接、追踪、换着追、交差；对话里的「支线委托」直接翻到委托页
async function quests() {
  const page = await enter({ ...HALF, sideQuests: undefined }); await page.keyboard.press("KeyJ"); await page.click('#sbsq-overlay [data-tab="quests"]');
  assert.equal(await page.locator("#sbsq-overlay [data-sq-id]").count(), 10); await page.click('[data-sq-id="sq_find_cat"]'); assert.equal(await isOpen(page), false, "接了委托，日志没有收起来");
  const active = () => page.evaluate(() => { const { sideQuests: sq, save } = window.__STARBLADE__.world; return [sq.activeQuest?.id, sq.rt?.id, save.sideQuests.accepted.length, save.sideQuests.completed.length]; });
  assert.deepEqual(await active(), ["sq_find_cat", "sq_find_cat", 1, 0]); await page.keyboard.press("KeyJ"); assert.match(await page.innerText('[data-sq-id="sq_find_cat"]'), /追踪中/, "再按 J 应该还在委托页");
  await page.click('[data-sq-id="sq_find_courier"]'); assert.deepEqual(await active(), ["sq_find_courier", "sq_find_courier", 2, 0]); await openAt(page, "quests"); assert.match(await page.innerText('[data-sq-id="sq_find_cat"]'), /改追这条/); await page.keyboard.press("Escape"); assert.equal(await isOpen(page), false);
  const shards = await page.evaluate(() => window.__STARBLADE__.meta.data.shards || 0);
  await page.evaluate(async () => { const g = window.__STARBLADE__; Object.assign(g.player, { x: 690, y: 1460, vx: 0, vy: 0 }); for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame); });
  assert.deepEqual(await active(), ["sq_find_cat", "sq_find_cat", 2, 1], "走到信使身边没有交差"); assert.equal(await page.evaluate(() => window.__STARBLADE__.meta.data.shards) - shards, 55);
  assert.match(await read(page, "quests"), /1 ?\/ ?10/); assert.ok(await page.isDisabled('[data-sq-id="sq_find_courier"]')); await page.keyboard.press("Escape");
  await page.evaluate(() => window.__STARBLADE__.world.dialogue.openNpc("teahouse")); await page.click("#sbdlg-quests"); assert.deepEqual(await page.evaluate(() => [window.__STARBLADE__.world.sideQuests.boardOpen, document.querySelector("#sbsq-overlay .jn-page").dataset.page]), [true, "quests"]); await close(page);
}

// 键盘：上下换页，右进去，左回来，Tab 不跑出日志，Esc 关；开着的时候时间停住
async function keys() {
  const page = await enter(HALF), now = () => page.evaluate(() => { const e = document.activeElement, o = document.getElementById("sbsq-overlay"); return { tab: document.querySelector("#sbsq-overlay .jn-page").dataset.page, on: e.dataset.tab || e.dataset.sqId || e.dataset.lord || e.id || e.className, inside: o.contains(e) }; }), world = () => page.evaluate(() => { const g = window.__STARBLADE__, p = g.player; return [g.world.save.clock, p.x, p.y, ...g.enemies.map(e => [e.x, e.y, e.stateTimer])]; });
  await page.evaluate(async () => { const g = window.__STARBLADE__, { createEnemy } = await import("/src/enemies.js"); g.enemies = [Object.assign(createEnemy("rusher", g.player.x + 260, g.player.y, 3), { alert: true })]; });
  await page.keyboard.press("KeyJ"); const before = await world(); assert.deepEqual(await now(), { tab: "goal", on: "goal", inside: true }, "打开以后没有停在当前这一页上");
  const walked = []; for (let i = 0; i < 5; i++) { await page.keyboard.press("ArrowDown"); walked.push((await now()).tab); } assert.deepEqual(walked, PAGES.slice(1)); await page.keyboard.press("ArrowDown"); assert.equal((await now()).tab, "map", "到底了又跳回去");
  await page.keyboard.press("ArrowUp"); assert.equal((await now()).tab, "lords"); await page.keyboard.press("ArrowRight"); let at = await now(); assert.match(at.on, /^lord_/, "按右进不了内容"); await page.keyboard.press("ArrowUp"); const other = (await now()).on; assert.match(other, /^lord_/); assert.notEqual(other, at.on); assert.equal(await page.getAttribute(`[data-lord="${other}"]`, "aria-checked"), "true", "停在谁身上就看谁");
  await page.keyboard.press("ArrowLeft"); assert.equal((await now()).on, "lords", "按左没有回到这一页的页签"); for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp"); assert.equal((await now()).tab, "quests"); await page.keyboard.press("ArrowRight"); assert.match((await now()).on, /^sq_/);
  const visited = new Set(); for (let i = 0; i < 24; i++) { await page.keyboard.press("Tab"); at = await now(); assert.ok(at.inside, "Tab 跑到日志外面去了"); visited.add(at.on); } assert.ok(visited.has("sbsq-close") && visited.has("goal") && [...visited].filter(id => id.startsWith("sq_")).length >= 9, [...visited].join("、")); await page.keyboard.press("Shift+Tab"); assert.ok((await now()).inside);
  await page.waitForTimeout(200); assert.deepEqual(await world(), before, "开着日志，时间还在走"); await page.keyboard.press("Escape"); assert.deepEqual(await page.evaluate(() => [window.__STARBLADE__.world.sideQuests.boardOpen, window.__STARBLADE__.mode]), [false, "playing"]);
  await page.keyboard.press("KeyJ"); assert.ok(await isOpen(page)); await page.keyboard.press("KeyJ"); assert.equal(await isOpen(page), false);
  // 装不下时，不用鼠标也滚得到底
  await page.evaluate(async () => { const { SIDE_QUESTS } = await import("/src/world/side-quests.js"); window.__STARBLADE__.world.save.sideQuests = { accepted: SIDE_QUESTS.map(q => q.id), completed: [], activeId: null }; }); await openAt(page, "quests"); await page.focus('[data-tab="quests"]'); await page.keyboard.press("ArrowRight"); for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowDown");
  assert.ok(await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return document.activeElement.dataset.sqId && r.bottom <= innerHeight && r.top >= 0; }), "最下面那条选到了却看不见");
  const last = (await now()).on; await page.keyboard.press("Enter"); assert.deepEqual(await page.evaluate(() => [window.__STARBLADE__.world.sideQuests.activeQuest.id, window.__STARBLADE__.world.sideQuests.boardOpen]), [last, false], "按回车没有接下来"); await close(page);
}

// 手柄：大地图和日志连成一圈，LB、RB 一页一页翻；进去选、A 确认、B 关
async function pad() {
  const page = await enter({ ...HALF, sideQuests: undefined }), LB = 4, RB = 5, A = 0, B = 1, VIEW = 8, UP = 12, RIGHT = 15;
  const frames = n => page.evaluate(async n => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n), set = (b, down) => page.evaluate(([b, down]) => { window.usePad = true; window.pad.buttons[b] = { pressed: down, value: +down }; }, [b, down]);
  const tap = async (...list) => { for (const b of list) { await set(b, true); await frames(3); await set(b, false); await frames(3); } }, state = () => page.evaluate(() => { const w = window.__STARBLADE__.world, e = document.activeElement; return { map: w.mapOpen, board: w.sideQuests.boardOpen, tab: document.querySelector("#sbsq-overlay .jn-page")?.dataset.page, on: e.dataset.tab || e.dataset.sqId || e.dataset.lord || e.id, seen: e.matches(":focus-visible") }; });
  await page.evaluate(() => { const g = window.__STARBLADE__; Object.assign(g.player, { x: 1500, y: 1700 }); }); await frames(12); await tap(VIEW); assert.ok((await state()).map, "View 没有打开地图");
  const ring = []; for (let i = 0; i < 7; i++) { await tap(RB); const o = await state(); ring.push(o.map ? "大地图" : o.tab); } assert.deepEqual(ring, [...PAGES, "大地图"], "RB 翻的顺序不对");
  await tap(LB); let o = await state(); assert.deepEqual([o.board, o.tab], [true, "map"], "从大地图往回翻，应该是日志最后一页"); await tap(LB); o = await state(); assert.equal(o.tab, "lords"); assert.ok(o.seen, "看不见光标在哪"); await page.waitForTimeout(260);
  await tap(RIGHT); o = await state(); assert.match(o.on, /^lord_/, `按右没有进到首领名单：${o.on}`); await tap(UP); const next = (await state()).on; assert.match(next, /^lord_/); assert.equal(await page.getAttribute(`[data-lord="${next}"]`, "aria-checked"), "true", "手柄停在谁身上就看谁"); await snap(page, "pad-lords");
  for (let i = 0; i < 3; i++) await tap(LB); assert.equal((await state()).tab, "quests"); await tap(RIGHT); o = await state(); assert.match(o.on, /^sq_/); await tap(A); assert.deepEqual(await page.evaluate(() => [window.__STARBLADE__.world.sideQuests.activeQuest?.id, window.__STARBLADE__.world.sideQuests.boardOpen]), [o.on, false], "按 A 没有接下来");
  await tap(VIEW, RB); await page.waitForTimeout(260); assert.match(await page.innerText("#sbsq-close"), /\[B\]/); await tap(B); assert.deepEqual(await state().then(o => [o.board, o.map]), [false, false]); await close(page);
}

// 两种分辨率：打了很久的档，六页都不出界、不切字、没有小字；滚动的地方滚得到
async function sizes() {
  const everyone = ["luo", "shopkeeper", "teahouse", "skewer", "fortune", "bladesmith", "engineer", "watcher"];
  const save = await (async () => {
    const { lords, describeMove } = await import("../src/content/lords.js"), { DEFS, HIDDEN_DEFS } = await import("../src/world/region-data.js"); assert.ok(describeMove("charge"));
    return { ...HALF, ch1Step: 16, ch1Done: true, done: true, endingPending: false, keys: ALL_KEYS, seals: DEFS.map(d => d.id), been: ["city", ...DEFS.map(d => d.id), ...HIDDEN_DEFS.map(d => d.id)], talkedNpc: everyone, heard: Object.fromEntries(everyone.map(id => [id, ["early", "key_hunt", "after_forge"]])), ch1Fights: [...FIGHTS, "north", "forge_gate", "forge_elite"],
      gearOwned: [...HALF.gearOwned, "relic_gravity", "path_martial", "path_fire"], visitedShrines: ["harbor", "market", "forge", "ice", "core"], seenMoves: { ...Object.fromEntries(lords.map(l => [l.id, [...new Set(l.phases.flat()), "tech:cut"]])), boss: ["radial", "charge", "slam", "laserCross", "spiral"] } };
  })();
  for (const [width, height] of [[1280, 720], [1920, 1080]]) for (const [name, data] of Object.entries({ half: HALF, full: save })) {
    const page = await enter(data, { width, height });
    for (const tab of PAGES) {
      await openAt(page, tab); if (tab === "lords") await page.click('#sbsq-overlay [data-lord="lord_harbor"]'); await page.waitForTimeout(80);
      const bad = await page.evaluate(smallest => {
        const overlay = document.getElementById("sbsq-overlay"), out = [], shown = e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
        if (overlay.scrollWidth > innerWidth + 1 || overlay.scrollHeight > innerHeight + 1) out.push("整页出界");
        for (const e of overlay.querySelectorAll("*")) {
          if (!shown(e) || e.closest("svg")) continue; const r = e.getBoundingClientRect(); let box = e.parentElement; while (box !== overlay && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
          if (r.left < -1 || r.right > innerWidth + 1 || (box === overlay && (r.top < -1 || r.bottom > innerHeight + 1))) out.push(`出界：${e.className}`); if (box !== overlay && box.scrollWidth > box.clientWidth + 1) out.push(`要横着滚：${box.className}`);
          const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()), px = parseFloat(getComputedStyle(e).fontSize) * (e.currentCSSZoom || 1); if (own && px < smallest) out.push(`${px} 像素：${e.textContent.slice(0, 16)}`); if (own && /hidden|clip/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 2) out.push(`被切：${e.textContent.slice(0, 16)}`);
        }
        return [...new Set(out)];
      }, height > 1000 ? 14 : 11);
      assert.deepEqual(bad, [], `${width}×${height} ${name} ${tab}`); await snap(page, `${name}-${tab}-${height}`);
    }
    await close(page);
  }
}

try {
  for (const [name, run] of Object.entries({ data, fresh, half, old, notes, order, quests, keys, pad, sizes })) if (!ONLY || ONLY.split(",").includes(name)) { await run(); console.log(`  ok ${name}`); }
  assert.deepEqual([...new Set(errors)], []);
  console.log("ok 冒险日志：六页只写这份存档知道的事，招式会记会存，委托照旧，键盘手柄走得遍，两种分辨率不出界");
} finally { await browser.close(); server.close(); }
