// 开局：没存档先问难度、角色、兵器；有存档接着玩；五个存档位各玩各的，读取、删除、找回、反悔都对。全程真按键、真点击
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-new-game.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { LEVEL_NOTES } from "../src/difficulty-notes.js";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const visit = async (context, size = { width: 1280, height: 720 }) => {
  const page = await (context ?? await browser.newContext({ viewport: size })).newPage(); page.setDefaultTimeout(30000);
  page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  await page.goto(url); await ready(page); return page;
};
const ready = page => page.waitForFunction(() => window.__STARBLADE_COMPANION__);
const press = async (page, ...keys) => { for (const key of keys) await page.keyboard.press(key); };
const step = page => page.evaluate(() => { const box = document.getElementById("new-game"); return box.classList.contains("hidden") ? "" : box.dataset.step; });
const inCity = page => page.waitForFunction(() => window.__STARBLADE__.mode === "playing" && window.__STARBLADE__.world?.map);
const state = page => page.evaluate(() => { const g = window.__STARBLADE__; return { level: g.difficulty.id, hero: window.__STARBLADE_CHARACTER__.data.active, weapon: g.weapon.id, off: g.meta.data.offWeapon ?? null, shards: g.meta.data.shards, slot: localStorage.getItem("starblade@active") ?? "1", xp: g.world?.save.xp ?? null }; });
const leave = (page, more = {}) => page.evaluate(more => { const g = window.__STARBLADE__; g.world.guide.skipIntro(); if (g.world.lesson.active) g.world.lesson.finish(); Object.assign(g.world.save, more); g.world._persist(); g.returnToTitle(); }, more);
const menu = page => page.evaluate(() => [...document.querySelectorAll(".title-menu button")].filter(b => !b.classList.contains("hidden")).map(b => b.textContent));
const slots = page => page.evaluate(() => [...document.querySelectorAll(".ng-save")].map(o => o.innerText.replace(/\s+/g, " ").trim()));
const settle = page => page.waitForTimeout(80); // 标题上的字要等冒险那边存好档才换
const snap = async (page, name) => { if (shots) { await page.waitForTimeout(400); await page.screenshot({ path: `${shots}/${name}.png` }); } };

// 第一次玩：一路按回车就能进城，一共三下；开场白和教学跟着所选的角色、兵器
async function firstTime() {
  const page = await visit(); assert.deepEqual((await menu(page)).slice(0, 2), ["新的冒险", "裂渊试炼门"]); assert.ok(await page.locator("#btn-load-save").isHidden(), "一档都没有，不用给「读取存档」");
  await press(page, "Enter"); assert.equal(await step(page), "level", "没有先问难度");
  const seen = []; for (const want of ["level", "hero", "weapon"]) { seen.push(await page.innerText("#ng-title")); assert.equal(await step(page), want); await press(page, "Enter"); }
  assert.deepEqual(seen, ["选难度", "选角色", "选兵器"]); await inCity(page);
  assert.deepEqual(await state(page).then(({ level, hero, weapon, slot }) => [level, hero, weapon, slot]), ["normal", "kage", "katana", "1"]);
  assert.ok(await page.evaluate(() => window.__STARBLADE__.world.guide.introActive), "没有从开场放起");
  // 一路按空格跳完四句话，多按的那几下不能变成冲刺；半秒以后空格照常；教学里掉下去不扣血
  const hero = () => page.evaluate(() => { const g = window.__STARBLADE__, p = g.player; return { x: Math.round(p.x), y: Math.round(p.y), hp: p.hp, dashes: p.dashes, buffer: g.buffers.dash, talking: g.world.guide.introActive }; });
  const before = await hero(); while ((await hero()).talking) await press(page, "Space"); await press(page, "Space", "Space", "Space");
  await page.waitForTimeout(120); const after = await hero(); assert.deepEqual([after.x, after.y, after.hp, after.dashes, after.buffer], [before.x, before.y, before.hp, before.dashes, 0], "跳对话多按的空格变成了冲刺");
  await page.waitForTimeout(700); await press(page, "Space"); await page.waitForFunction(x => Math.abs(window.__STARBLADE__.player.x - x) > 20, before.x, { timeout: 3000 }).catch(() => assert.fail("说完话过了半秒，空格还是不能冲刺"));
  const fell = await page.evaluate(() => { const g = window.__STARBLADE__, p = g.player, a = g.world.abyssFall; if (!g.world.lesson.active) return "教学已经结束了"; p.hp = p.maxHp; a.triggerPlayerFall(p.x, p.y, p.x - 60, p.y, -1, 0); return [p.hp - p.maxHp, !!a.playerFall]; });
  assert.deepEqual(fell, [0, true], "教学里掉下去扣了血"); await page.context().close();
}

// 换着选：鼠标点、方向键挑；返回一步不丢；最高难度多一步挑背后那把；存档位、读取、反悔
async function whole() {
  const page = await visit(); await page.click("#btn-adventure");
  await page.click('[data-id="hard"]'); await page.click('[data-id="shura"]'); assert.equal(await page.locator(".ng-steps li").count(), 4); await page.click('[data-id="hard"]'); assert.equal(await page.locator(".ng-steps li").count(), 3); await press(page, "ArrowRight", "ArrowRight");
  assert.equal((await state(page)).level, "shura"); await snap(page, "ng-level"); await page.click("#ng-next"); await press(page, "ArrowRight"); assert.equal((await state(page)).hero, "shura"); await snap(page, "ng-hero");
  await press(page, "Enter"); await press(page, "ArrowDown", "ArrowRight"); const picked = (await state(page)).weapon; assert.equal(picked, await page.getAttribute('.ng-card[aria-checked="true"]', "data-id")); await page.click('[data-id="hammer"]');
  await press(page, "Escape"); assert.equal(await step(page), "hero"); assert.equal(await page.getAttribute('.ng-card[aria-checked="true"]', "data-id"), "shura", "返回一步把选好的丢了"); await press(page, "Enter"); assert.equal(await page.getAttribute('.ng-card[aria-checked="true"]', "data-id"), "hammer");
  await page.waitForFunction(() => document.querySelector(".ng-stage.live"), null, { timeout: 15000 }); await snap(page, "ng-weapon"); // 预览真的打起来
  await press(page, "Enter"); assert.equal(await step(page), "second"); assert.equal(await page.locator('.ng-card[data-id="hammer"]').count(), 0, "手里那把又能背一把"); await page.click('[data-id="lance"]'); await press(page, "Enter"); await inCity(page);
  const one = await state(page); assert.deepEqual([one.level, one.hero, one.weapon, one.off], ["shura", "shura", "hammer", "lance"]);
  assert.match(await page.evaluate(() => window.__STARBLADE__.world.guide.lines[0].text), /刀街/, "剑鬼说的还是行者的身世");
  await leave(page, { xp: 500 }); await settle(page); assert.deepEqual((await menu(page)).slice(0, 2), ["继续冒险", "新的冒险"]); assert.equal(await page.evaluate(() => { const el = document.querySelector("#sbx-offhand, .sbx-off, [class*=offhand]"); return !el || !el.classList.contains("show"); }), true);
  await page.evaluate(() => { const g = window.__STARBLADE__; g.meta.data.shards = 321; g.meta.save(); });

  await page.evaluate(() => window.__STARBLADE__.returnToTitle()); await settle(page); assert.equal(await page.evaluate(() => document.querySelector(".title-menu .selected").id), "btn-adventure", "回到标题没有停在「继续冒险」上");

  // 开第二档：默认停在第一个空位；星尘、等级都从头；反悔就回到第一档
  await page.click("#btn-new-game"); await snap(page, "ng-slots"); let list = await slots(page); assert.equal(list.length, 5); assert.match(list[0], /绯红剑鬼.*熔锻战锤.*一刀修罗.*继续/); assert.match(list[1], /空位/);
  await Promise.all([page.waitForNavigation(), press(page, "Enter")]); await ready(page); assert.equal(await step(page), "level"); assert.deepEqual(await state(page).then(o => [o.slot, o.shards, o.level]), ["2", 80, "normal"], "第二档带着第一档的东西（新玩家开局有 80 星尘）");
  await Promise.all([page.waitForNavigation(), press(page, "Escape")]); await ready(page); await settle(page); assert.deepEqual(await state(page).then(o => [o.slot, o.shards, o.weapon]), ["1", 321, "hammer"], "反悔以后没有回到第一档"); assert.equal(await step(page), "");
  await page.click("#btn-new-game"); await Promise.all([page.waitForNavigation(), press(page, "Enter")]); await ready(page); await press(page, "Enter", "ArrowRight", "ArrowRight", "Enter", "Enter"); await inCity(page); assert.deepEqual(await state(page).then(o => [o.slot, o.hero, o.level]), ["2", "yuki", "normal"]); await leave(page, { xp: 50 }); await settle(page);

  // 有进度时，标题页也能直接去五个存档位，光标停在现在这一档；存档管理里也过得去。主菜单不多出一行
  assert.deepEqual(await menu(page), ["继续冒险", "新的冒险", "裂渊试炼门", "星刃工坊", "存档管理", "设置"]); await page.click("#btn-load-save"); assert.equal(await step(page), "slot"); assert.equal(await page.evaluate(() => document.activeElement.closest(".ng-save")?.dataset.slot), "2"); await press(page, "Escape");
  await page.click("#btn-saves"); await page.click("#btn-saves-slots"); assert.equal(await step(page), "slot", "存档管理里去不了存档位"); assert.ok(await page.locator("#saves-overlay").isHidden()); await press(page, "Escape");

  // 读第一档：直接进城，两档的东西没混
  await page.click("#btn-new-game"); list = await slots(page); assert.match(list[1], /霜月影/); await Promise.all([page.waitForNavigation(), page.click('[data-slot="1"] .ng-open')]); await inCity(page);
  assert.deepEqual(await state(page).then(o => [o.slot, o.hero, o.weapon, o.off, o.level, o.shards, o.xp]), ["1", "shura", "hammer", "lance", "shura", 321, 500]); await leave(page);

  // 删除要先问；回车落在「先不要」；删掉能找回；删正在玩的那档也行
  await settle(page); await page.click("#btn-new-game"); await page.click('[data-slot="2"] .ng-delete'); await snap(page, "ng-ask"); await press(page, "Enter"); assert.match((await slots(page))[1], /霜月影/, "手快按回车就删掉了");
  await page.click('[data-slot="2"] .ng-delete'); await page.click("#ng-yes"); assert.match((await slots(page))[1], /空位/); await page.click("#ng-undo"); assert.match((await slots(page))[1], /霜月影/);
  await page.click('[data-slot="1"] .ng-delete'); await Promise.all([page.waitForNavigation(), page.click("#ng-yes")]); await ready(page); assert.deepEqual((await menu(page)).slice(0, 2), ["新的冒险", "读取存档"]);
  await page.click("#btn-new-game"); await Promise.all([page.waitForNavigation(), page.click("#ng-undo")]); await ready(page); assert.deepEqual(await state(page).then(o => [o.slot, o.shards, o.weapon]), ["1", 321, "hammer"]);

  // 另一个窗口换了档：这边不能再写，自己重载
  const other = await visit(page.context()); await other.click("#btn-new-game"); await Promise.all([page.waitForNavigation(), other.waitForNavigation(), other.click('[data-slot="2"] .ng-open')]); await inCity(other); await ready(page); assert.equal((await state(page)).hero, "yuki"); await page.context().close();
}

// 小窗口、大窗口都放得下，一个字也没被切掉
async function sizes() {
  for (const size of [{ width: 1024, height: 576 }, { width: 1920, height: 1080 }, { width: 1440, height: 900 }]) {
    const page = await visit(null, size); await page.click("#btn-adventure"); await page.click('[data-id="shura"]');
    for (const name of ["level", "hero", "weapon", "second"]) {
      assert.equal(await step(page), name); const out = await page.evaluate(() => { const foot = document.querySelector(".ng-foot").getBoundingClientRect(), head = document.querySelector(".ng-head").getBoundingClientRect(); return [...document.querySelectorAll(".ng-body strong, .ng-body span, .ng-body li, .ng-body em, .ng-body kbd, .ng-foot button")].filter(o => { const b = o.getBoundingClientRect(), text = !o.closest(".ng-foot"); return b.right > innerWidth || b.left < 0 || b.bottom > innerHeight || (text && (b.bottom > foot.top + 1 || b.top < head.bottom - 1)) || o.scrollWidth > o.clientWidth + 2 && getComputedStyle(o).display !== "inline"; }).map(o => o.textContent.slice(0, 16)); });
      assert.deepEqual(out, [], `${size.width}×${size.height} 的「${name}」有字放不下`); await press(page, "Enter");
    }
    await page.context().close();
  }
}

// 难度写的话和真的数字对得上
async function honest(page) {
  const table = await page.evaluate(async () => (await import("/src/weapons.js")).DIFFICULTIES.map(d => [d.id, d.hpMult, d.dmgTakenMult, d.shardMult, !!d.twoWeapons]));
  assert.deepEqual(table, [["normal", 1, 1, 1, false], ["hard", 1.35, 1.25, 1.5, false], ["nightmare", 1.75, 1.55, 2.2, false], ["shura", 1.15, 3, 3, true]], "难度表改了，src/difficulty-notes.js 的说明也要改"); assert.deepEqual(Object.keys(LEVEL_NOTES), table.map(o => o[0]));
}

try {
  const plain = await visit(); await Promise.all([firstTime(), whole(), sizes(), honest(plain)]);
  assert.deepEqual([...new Set(errors)], []); console.log("ok 开局：没存档先问难度、角色、兵器，三下回车进城；五个存档位各玩各的，读取、删除、找回、反悔都对");
} finally { await browser.close(); server.close(); }
