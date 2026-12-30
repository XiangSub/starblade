// 打赢星渊巨像之后：先几句对白，再出结算卡；关掉后左上角仍然说得出下一件可做的事。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-ending.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14921", shots = process.env.SHOTS;
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
const SAVE = "starblade_adventure_v1";
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.setDefaultTimeout(20000);
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  const regions = await page.evaluate(async () => (await import("/src/world/region.js")).regions.map(r => r.id));
  const base = { introSeen: true, met: true, ch1Done: true, keys: ["harbor", "market", "forge", "ice"], seals: regions.slice(0, 8), been: ["city", ...regions.slice(0, 8)], shrine: "market", shopVisited: true };

  // 时间由脚本推进，电脑忙不忙都一样
  const enter = async save => {
    if (save) await page.evaluate(([key, value]) => { const w = window.__STARBLADE__.world; if (w) w._persist = () => {}; /* 关页面时会自动存档，别盖掉下面这份 */ localStorage.setItem(key, JSON.stringify(value)); }, [SAVE, save]);
    await page.reload();
    await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
    await page.click("#btn-adventure");
    await page.waitForFunction(() => window.__STARBLADE__.world?.guide?.objective);
    await page.evaluate(() => { const g = window.__STARBLADE__; g._loop = () => {}; g.world.skipAreaEntry(); });
  };
  const step = seconds => page.evaluate(n => { const g = window.__STARBLADE__; for (let i = 0; i < n * 60; i++) g._stepPlaying(1 / 60); g._render(); }, seconds);
  const state = () => page.evaluate(key => {
    const g = window.__STARBLADE__, w = g.world, card = document.getElementById("ending-overlay"), box = card?.querySelector(".modal-box")?.getBoundingClientRect(), o = w.guide.buildObjective();
    return {
      mode: g.mode, lines: w.guide.introActive, index: w.guide.introIndex, card: !!card && !card.classList.contains("hidden"), text: card?.innerText || "", clock: w.save.clock, field: g.enemies.map(e => [Math.round(e.x), Math.round(e.y)]).join("|"),
      inside: !!box && box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth, faces: card ? [...card.querySelectorAll("img")].map(i => i.naturalWidth) : [],
      goal: { title: o.title, how: o.how, target: o.target, distance: o.distance }, saved: JSON.parse(localStorage.getItem(key)),
    };
  }, SAVE);
  const beatFinalBoss = () => page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world; Object.assign(g.player, { x: 1775, y: 660, safeX: undefined, invuln: 1e9 }); g.camX = 1775; g.camY = 660; w._summon(); for (let i = 0; i < 90; i++) { g.player.invuln = 1e9; g._stepPlaying(1 / 60); } // 站在王座上，让附近的巡逻先围过来
    for (let i = 0; i < 40 && w.boss; i++) { w.boss.hp = Math.min(w.boss.hp, 1); g.damageEnemy(w.boss, 1e6, false, 0, 0); g._stepPlaying(1 / 60); }
    return !w.boss && w.save.done;
  });
  const readAll = async () => { for (let i = 0; i < 8 && (await state()).lines; i++) { await step(1); await page.keyboard.press("Space"); } };

  // 1. 打赢 → 等尘埃落定 → 对白 → 结算卡
  await enter({ ...base, clock: 3700, falls: 5 });
  assert.ok(await beatFinalBoss(), "最终首领没打倒");
  assert.equal((await state()).lines, false, "首领刚倒下就弹对白，盖住了击破的画面");
  for (let i = 0; i < 60 && !(await state()).lines; i++) await step(0.1);
  let s = await state();
  assert.ok(s.lines && s.index === 0, "打赢之后没有结局对白");
  await page.mouse.click(640, 360); await page.mouse.click(640, 360); // 收尾时还在连点的左键不能把第一句点掉
  assert.equal((await state()).index, 0, "连点的左键把第一句跳过了");
  assert.deepEqual(await page.evaluate(() => { const g = window.__STARBLADE__, p = g.player; return [g.enemies.filter(e => e.alert && Math.hypot(e.x - p.x, e.y - p.y) < 700).length, g.bullets.filter(b => !b.friendly && b.life > 0).length]; }), [0, 0], "说着「安静下来」，旁边还有敌人在打");
  if (shots) await page.screenshot({ path: `${shots}/ending-lines.png` });
  await readAll();
  await page.waitForTimeout(400);
  s = await state();
  assert.ok(s.card, "对白之后没有结算卡");
  assert.match(s.text, /1 小时 1 分/, "没有写用时"); assert.match(s.text, /5 次/, "没有写倒下几次"); assert.match(s.text, /8 ?\/ ?12/, "没有写封印进度"); assert.match(s.text, /0 ?\/ ?10/, "没有写支线进度");
  assert.ok(s.inside, "结算卡超出了 1280×720"); assert.ok(s.faces.length === 18 && s.faces.every(w => w > 0), "首领头像没有全部载入");
  assert.ok(!/[A-Za-z]{2,}/.test(s.text.replace(/ESC/g, "")), `结算卡有英文：${s.text}`);
  if (shots) await page.screenshot({ path: `${shots}/ending-card.png` });
  const before = [s.clock, s.field]; await step(1); s = await state();
  assert.deepEqual([s.clock, s.field], before, "看结算卡时战斗还在走");
  await page.keyboard.press("KeyM"); await page.keyboard.press("KeyP");
  assert.deepEqual(await page.evaluate(() => [window.__STARBLADE__.mode, window.__STARBLADE__.world.mapOpen]), ["playing", false], "看结算卡时按到了地图或暂停");
  await page.click("#btn-ending-stay");
  s = await state();
  assert.ok(!s.card && s.mode === "playing", "点继续探索没有回到城里"); assert.ok(!s.saved.endingPending, "看完了还记着没看");

  // 2. 之后左上角要说得出去哪：先是剩下的封印
  assert.match(s.goal.title, /封印/); assert.ok(s.goal.target && s.goal.distance > 0, "打完主线后没有方向");
  await step(1); await enter(); await step(6);
  assert.ok(!(await state()).lines && !(await state()).card, "看过结局后重进又播了一遍");

  // 3. 没看完就退出，下次进来补上；ESC 可以整段跳过，结算卡也能用 ESC 关
  await enter({ ...base, clock: 900, falls: 0, done: true, endingPending: true }); await step(6);
  assert.ok((await state()).lines, "上次没看完的结局没有补上");
  await page.keyboard.press("Escape"); await page.waitForTimeout(100);
  s = await state(); assert.ok(s.card && !s.lines, "ESC 没有跳到结算卡"); assert.match(s.text, /15 分钟/); assert.match(s.text, /没有倒下过|0 次/);
  await page.waitForTimeout(700); await page.keyboard.press("Escape");
  s = await state(); assert.ok(!s.card && s.mode === "playing", "ESC 关掉结算卡时又弹出了别的菜单");

  // 4. 旧存档：早就打完的不会突然播结局，也不乱写用时
  await enter({ ...base, done: true }); await step(6);
  s = await state(); assert.ok(!s.lines && !s.card, "旧存档突然播了结局"); assert.equal(s.saved.clock, -1, "旧存档没记过时间，却当成从零开始");

  // 5. 封印、支线、暗门、秘宝一样一样指过去，全做完也不会空着
  const every = { ...base, done: true, clock: 1 }, quests = await page.evaluate(async () => (await import("/src/world/side-quests.js")).SIDE_QUESTS.map(q => q.id)), secrets = await page.evaluate(async () => (await import("/src/world/city-mechanics.js")).CITY_SECRETS.map(q => q.id));
  const goals = [];
  const visit = async extra => { await enter({ ...every, ...extra }); const { goal } = await state(); assert.ok(goal.title && goal.how, "目标卡是空的"); assert.ok(goal.target, `「${goal.title}」没有方向`); goals.push(goal.title); return goal; };
  await visit({ seals: regions, been: ["city", ...regions] });
  await visit({ seals: regions, been: ["city", ...regions], sideQuests: { accepted: ["sq_find_cat"], completed: [], activeId: "sq_find_cat" } });
  const finished = { seals: regions, been: ["city", ...regions], sideQuests: { accepted: quests, completed: quests, activeId: null }, tasks: Object.fromEntries(regions.map(id => [id, [0, 1, 2, 3, 4]])) };
  await visit(finished);
  // 跟着箭头一张图一张图走，走得到暗门跟前，不会来回打转
  const trail = await page.evaluate(() => {
    const w = window.__STARBLADE__.world, path = [];
    for (let i = 0; i < 8; i++) { const o = w.guide.buildObjective(), to = o.destination || o.target, gate = w.map.gates.find(k => to && k.x === to.x && k.y === to.y); /* 隔着深渊时先指跳台，终点在 destination */ if (!gate) return [...path, "没有箭头"]; path.push(gate.to); if (gate.hidden) return path; w._load(w._mapOf(gate.to), w._mapOf(gate.to).start); }
    return [...path, "一直没走到"];
  });
  assert.ok(["bellwell", "inkhall", "lantern"].includes(trail.at(-1)), `找暗门的箭头走不通：${trail.join(" → ")}`);
  const found = { ...finished, hiddenEntrances: ["lantern", "bellwell", "inkhall"], tasks: { ...finished.tasks, lantern: [0, 1, 2, 3, 4], bellwell: [0, 1, 2, 3, 4], inkhall: [0, 1, 2, 3, 4] } };
  await visit(found);
  await visit({ ...found, secrets });
  assert.equal(new Set(goals).size, goals.length, `不同进度给了同一个目标：${goals.join("、")}`);
  assert.match(goals[1], /雨夜黑猫/); assert.match(goals[2], /暗门/); assert.match(goals[3], /秘宝/);

  assert.deepEqual(errors, [], errors.join("\n"));
  console.log(`结局检查通过：对白和结算卡正常，之后依次指向 ${goals.join(" → ")}。`);
} finally {
  await browser?.close();
  server.kill();
}
