// 街头事件只在赶路时碰上：快到主线地点、主线打起来、首领在附近时都不冒；没动过手的事件会给主线让路。
// 街头事件和支线：要捡、要砍、要守的东西都有自己的样子和名牌，不压在油桶、摆设上；进度一直看得到；每个事件都做得完。
// 城外每张图的任务物件也各有各的样子（道岔、沉箱、决斗旗……），金色菱形不能被它挡住。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-quest-props.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const SAVE = JSON.stringify({ lesson: "done", introSeen: true, met: true, keys: ["harbor", "market", "forge", "ice"], seals: [], ch1Step: 16, ch1Done: true, been: ["city"], map: "city", shrine: "harbor", xp: 1700 });
const ROOM = 40; // 离油桶、摆设、存档点至少这么远，不然会叠在一起
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
page.setDefaultTimeout(40000);
page.on("pageerror", e => errors.push(e.message));
await page.addInitScript(save => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", save); }, SAVE);
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_S01_BOOTED__);
await page.click("#btn-adventure");
await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city" && window.__STARBLADE__.mode === "playing");

const out = await page.evaluate(async ROOM => {
  const { STREET_EVENTS } = await import("/src/world/street-events.js"), { SIDE_QUESTS } = await import("/src/world/side-quests.js"), { QUEST_PROPS, drawQuestProp } = await import("/src/world/quest-art.js");
  const { BARRELS, PROPS, SHRINES } = await import("/src/world/city-data.js"), g = window.__STARBLADE__, w = g.world, p = g.player, se = w.streetEvents, sq = w.sideQuests;
  g._loop = () => {}; w.guide.skipIntro?.();
  const step = n => { for (let i = 0; i < n; i++) { p.invuln = 9; p.hp = p.maxHp; g._stepPlaying(1 / 60); } };
  const stand = (x, y) => Object.assign(p, { x, y, vx: 0, vy: 0, safeX: undefined });
  // 每种东西画出来都不一样
  const looks = QUEST_PROPS.map(kind => { const cv = document.createElement("canvas"); cv.width = cv.height = 140; const c = cv.getContext("2d"); drawQuestProp(c, kind, 70, 110, 1, "#ffd166"); const d = c.getImageData(0, 0, 140, 140).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return { kind, painted: n, code: cv.toDataURL().length + ":" + n }; });
  const events = [];
  for (const def of STREET_EVENTS.filter(e => ["recover", "sabotage", "survive"].includes(e.kind))) {
    se.active = null; g.enemies = []; stand(900, 1720); step(2);
    const ev = se.triggerEvent(def), done = w.save.streetEvents?.eventsDone ?? se._ensureSave().eventsDone ?? 0, before = sq.secondLine?.progress; g.enemies = []; ev.foes = [];
    const row = { id: def.id, kinds: [...new Set(se._placed(ev).map(o => o.kind))], labels: ev.nodes.map(n => n.label), title: sq.secondLine?.title, name: def.name, before };
    g._render();
    if (def.kind === "survive") { stand(ev.x + 30, ev.y); step(75); row.after = sq.secondLine?.progress; for (let i = 0; i < 14 && se.active === ev; i++) { stand(ev.x + 30, ev.y); g.enemies = []; step(30); } }
    else for (const [i, nd] of ev.nodes.entries()) { stand(nd.x + 30, nd.y); for (let k = 0; k < 40 && !nd.done; k++) { g.enemies = []; g.buffers.slash = 0.14; step(2); } if (!i) row.after = sq.secondLine?.progress; }
    step(2); row.finished = se.active !== ev && se._ensureSave().eventsDone === done + 1; events.push(row);
  }
  se.active = null; se.cooldown = 999; const idle = sq.secondLine;
  const quests = SIDE_QUESTS.map(q => {
    sq.accept(q.id); const placed = sq._placed(), blocks = [...BARRELS.map(([x, y]) => [x, y, "油桶"]), ...SHRINES.map(o => [o.x, o.y, "存档点"])];
    const crowded = placed.flatMap(o => [...blocks.filter(([x, y]) => Math.hypot(x - o.x, y - o.y) < ROOM).map(b => b[2]), ...PROPS.filter(k => o.x > k.x - 14 && o.x < k.x + k.w + 14 && o.y > k.y - 6 && o.y < k.y + k.d + 14).map(() => "摆设")]);
    g._render(); const line = sq.secondLine, row = { id: q.id, kinds: [...new Set(placed.map(o => o.kind))], names: placed.map(o => o.name), crowded, title: line?.title, progress: line?.progress, hint: line?.hint, stands: placed.every(o => w.map.walkable(o.x, o.y, 15)) };
    w.save.sideQuests.activeId = null; sq.rt = null; return row;
  });
  // 城外任务：每张图画一次，再看菱形离最高处够不够远
  const { drawTaskDevice, taskRise } = await import("/src/world/task-art.js"), { regions, hiddenRegions } = await import("/src/world/region.js"), tasks = [];
  for (const { id, name } of [...regions, ...hiddenRegions]) {
    const task = w._mapOf(id).task; if (!task) continue;
    const cv = document.createElement("canvas"); cv.width = cv.height = 260; const c = cv.getContext("2d"); let top = 260, n = 0;
    for (const t of [0.3, 1.1, 2.2]) { c.save(); c.translate(130, 160); drawTaskDevice(c, id, t); c.restore(); }
    const d = c.getImageData(0, 0, 260, 260).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) { n++; top = Math.min(top, Math.floor(i / 4 / 260)); }
    tasks.push({ name, label: task.label, painted: n, code: cv.toDataURL().length + ":" + n, gap: Math.round(taskRise(id) - (160 - top)) });
  }
  // 街头事件给主线让路
  const { CHAPTER_1_STEPS } = await import("/src/world/story-ch1.js"), { createEnemy } = await import("/src/enemies.js"), lantern = CHAPTER_1_STEPS.findIndex(o => o.id === "lantern");
  Object.assign(w.save, { ch1Done: false, ch1Step: lantern, keys: [], ch1Fights: w.save.ch1Fights || [] });
  const step1 = CHAPTER_1_STEPS[lantern], tryStart = (x, y, foes = []) => { w.fight.reset(); se.active = null; se.cooldown = 0; se.walkDist = 9999; g.enemies = foes; stand(x, y); se._lastPos = null; se.update(0.01); const got = !!se.active; se.active = null; return got; };
  const boss = Object.assign(createEnemy("rusher", 900, 1500), { isLord: true });
  const way = { onTheRoad: tryStart(700, 1750), atTheSpot: tryStart(step1.x - 200, step1.y), bossNear: tryStart(700, 1750, [boss]) };
  stand(700, 1750); g.enemies = []; const ev = se.triggerEvent(STREET_EVENTS.find(e => e.id === "ev_stolen_cargo")); w.fight.running = true; se.update(0.01); way.gaveWay = se.active !== ev;
  w.fight.running = false; const ev2 = se.triggerEvent(STREET_EVENTS.find(e => e.id === "ev_stolen_cargo")); ev2.nodes[0].done = true; w.fight.running = true; se.update(0.01); way.keptStarted = se.active === ev2; w.fight.running = false; se.active = null;
  return { looks, events, quests, idle, tasks, way };
}, ROOM);
await browser.close(); server.close();
console.log(out.events.map(e => `${e.name} ${e.kinds} ${e.before} → ${e.after}`).join("\n"));
console.log(out.quests.map(q => `${q.title} ${q.kinds} ${q.progress}${q.crowded.length ? " 压着" + q.crowded : ""}`).join("\n"));
console.log(out.tasks.map(o => `${o.name} ${o.label} 菱形高出 ${o.gap}`).join("；"));
assert.deepEqual(errors, []);
assert.ok(out.looks.length >= 14 && out.looks.every(o => o.painted > 700), "每样东西都要真的画出来");
assert.equal(new Set(out.looks.map(o => o.code)).size, out.looks.length, "不能两样东西长得一样");
assert.equal(out.events.length, 15);
for (const e of out.events) {
  assert.equal(e.kinds.length, 1, `${e.name}：地上没有东西`);
  assert.ok(e.labels.every(l => !/#|目标|装置/.test(l)), `${e.name}：名牌没说清是什么（${e.labels}）`);
  assert.equal(e.title, `可选 · ${e.name}`, `${e.name}：左上角没有写，或者没写明是可选的`);
  assert.notEqual(e.before, e.after, `${e.name}：做了一半进度不变`);
  assert.ok(e.finished, `${e.name}：做不完`);
}
assert.ok(new Set(out.events.map(e => e.kinds[0])).size >= 11, "各个事件的东西不能都一样");
for (const q of out.quests) {
  assert.ok(q.title && q.progress && q.hint, `${q.id}：左上角没有进度`);
  assert.deepEqual(q.crowded, [], `${q.title}：东西压在一起`);
  assert.ok(q.stands, `${q.title}：东西摆在走不到的地方`);
}
assert.ok(out.tasks.length >= 13 && out.tasks.every(o => o.painted > 900), "城外每张图的任务物件都要画出来");
assert.equal(new Set(out.tasks.map(o => o.code)).size, out.tasks.length, "不能两张图的任务物件一模一样");
assert.deepEqual(out.tasks.filter(o => o.gap < 4).map(o => `${o.name} ${o.gap}`), [], "金色菱形被任务物件挡住了");
assert.deepEqual(out.way, { onTheRoad: true, atTheSpot: false, bossNear: false, gaveWay: true, keptStarted: true }, "街头事件跟主线挤在一起了");
assert.equal(out.idle, null, "没有事件和支线时，左上角不该多一行");
console.log("PASS: 街头事件和支线的东西都认得出、看得到进度、做得完");
