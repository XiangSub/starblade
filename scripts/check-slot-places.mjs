// 存档卡上的地名和小图：写的地方就是点「读取」以后真会醒来的地方；图都在、都小，不进 localStorage；五张卡放得下，「下载」「删除」点不错
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-slot-places.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { slotCard } from "../src/slot-cards.js";
import { TRACKED_MAPS } from "../src/world/map-usage.js";

const ROOT = new URL("../", import.meta.url), shots = process.env.SHOTS, SAVE = "starblade_adventure_v1", CITY = ["harbor", "market", "forge", "ice", "core"];
const MAX_PICTURE = 24 * 1024, MAX_ALL = 360 * 1024; // 一张图、全部图最多多大
const shelf = data => { const map = new Map(Object.entries(data)); return { get length() { return map.size; }, key: i => [...map.keys()][i] ?? null, getItem: k => map.get(k) ?? null }; };
const cardOf = save => slotCard(1, shelf({ [SAVE]: typeof save === "string" ? save : JSON.stringify(save) }));
const base = { lesson: "done", introSeen: true, met: true, keys: ["harbor"], seals: [], ch1Step: 3, xp: 200 };

// 一、每个地方都有名字和图；图是真的 WebP，不大
const saves = TRACKED_MAPS.map(({ id, name }) => ({ id, name, save: { ...base, ...(CITY.includes(id) ? { map: "city", shrine: id } : { map: id, shrine: `${id}-1` }) } }));
let bytes = 0;
for (const { id, name, save } of saves) {
  const card = cardOf(save); assert.equal(card.region, name, `${id} 的卡写成了「${card.region}」`);
  const file = new URL(card.scene, ROOT); assert.ok(fs.existsSync(file), `${name}没有图：${card.scene}`); const data = fs.readFileSync(file); bytes += data.length;
  assert.equal(data.toString("latin1", 0, 4) + data.toString("latin1", 8, 12), "RIFFWEBP", `${name}的图不是 WebP`); assert.ok(data.length < MAX_PICTURE, `${name}的图有 ${data.length} 字节，太大`);
}
assert.ok(bytes < MAX_ALL, `图一共 ${bytes} 字节，太大`);

// 二、旧存档、没有位置、位置认不出来：都算城门口的雨港，和游戏读档时一样；空的、坏的没有图
const odd = { 没有位置: {}, 还没碰过存档点: { map: "city", shrine: "" }, 地图认不出来: { map: "moon", shrine: "moon-0" }, 地图不是字: { map: 7, shrine: [] }, 位置是空的: { map: null, shrine: null }, "人在城里，最后碰的是城外的存档点": { map: "city", shrine: "metro-0" }, 存档点写成了城外的地名: { map: "city", shrine: "metro" } };
for (const [what, more] of Object.entries(odd)) assert.equal(cardOf({ ...base, ...more }).region, "雨港下城", what);
assert.equal(cardOf({ keys: ["harbor"] }).region, "雨港下城", "最早的存档");
assert.equal(cardOf({ ...base, map: "metro", shrine: "harbor" }).region, "地铁环线", "进了城外还没碰存档点");
for (const [state, storage] of [["empty", shelf({})], ["broken", shelf({ [SAVE]: "{坏的" })]]) { const card = slotCard(1, storage); assert.deepEqual([card.state, card.region, card.scene], [state, undefined, undefined]); }

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(ROOT.pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const visit = async ({ size = { width: 1280, height: 720 }, slots = [], gone = null, block = false }) => {
  const page = await (await browser.newContext({ viewport: size })).newPage(); page.setDefaultTimeout(20000);
  page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error" && !(block && /Failed to load resource/.test(m.text()))) errors.push(m.text().slice(0, 200)); });
  if (block) await page.route("**/assets/places/**", route => route.fulfill({ status: 404, body: "" }));
  await page.goto(url); await page.evaluate(({ slots, gone }) => { localStorage.clear(); if (gone) localStorage.setItem("starblade@trash", JSON.stringify({ at: 1, slot: 2, entries: gone })); slots.forEach((entries, i) => { if (!entries) return; if (!i) for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); else localStorage.setItem(`starblade@slot/${i + 1}`, JSON.stringify({ at: 1, entries })); }); }, { slots, gone });
  await page.reload(); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); return page;
};
// 五张字最长的卡：名字长的地方、兵器、难度，玩了很久
const full = [["beast", "beast-1", "greatsword"], ["city", "ice", "swordshield"], ["clock", "clock-1", "flyswords"], ["city", "market", "whipsword"], ["park", "park-0", "gauntlets"]].map(([map, shrine, weapon], i) => ({
  [SAVE]: JSON.stringify({ ...base, map, shrine, keys: i % 2 ? ["harbor"] : ["harbor", "market", "forge", "ice"], ch1Step: 14, seals: i % 2 ? [] : ["metro"], xp: 99999, clock: 359999, savedAt: new Date(2026, 11, 30, 23, 58).getTime(), loadout: { level: "normal", hero: ["kage", "shura", "yuki"][i % 3], weapon, off: "bow" } }),
  starblade_character_v1: JSON.stringify({ active: ["kage", "shura", "yuki"][i % 3] }), starblade_save_v2: JSON.stringify({ selectedWeapon: weapon, selectedDifficulty: ["shura", "nightmare", "hard"][i % 3] }),
}));
// 每样东西都在自己的格子里、没有被切掉、互相不压；每个按钮从左到右点五处，点到的都是它自己
const inspect = page => page.evaluate(() => {
  const bad = [], box = o => o.getBoundingClientRect(), name = o => o.className || o.tagName, rows = [...document.querySelectorAll(".ng-save")], head = box(document.querySelector(".ng-head")), foot = box(document.querySelector(".ng-foot")), gone = document.querySelector(".ng-gone");
  if (gone && (box(gone).bottom > foot.top + 1 || box(gone).top < box(rows.at(-1)).bottom - 1)) bad.push("「找回来」那一行没地方放"); if (rows.some(o => Math.abs(box(o).height - box(rows[0]).height) > 1)) bad.push("五张卡不一样高");
  rows.forEach((row, i) => {
    const r = box(row), say = text => bad.push(`${i + 1} 号位：${text}`); if (r.top < head.bottom - 1 || r.bottom > foot.top + 1) say("顶到标题或页脚"); if (i && r.top < box(rows[i - 1]).bottom) say("和上一张叠在一起");
    for (const o of row.querySelectorAll("b, strong, span, small, em, img, .ng-scene, .ng-keep, .ng-delete")) { const q = box(o); if (q.top < r.top - 1 || q.bottom > r.bottom + 1 || q.left < r.left - 1 || q.right > r.right + 1) say(`${name(o)}「${o.textContent}」出了卡片`); if (o.scrollWidth > o.clientWidth + 2 && getComputedStyle(o).display !== "inline") say(`「${o.textContent}」被切掉`); if (o.textContent && parseFloat(getComputedStyle(o).fontSize) < 12) say(`「${o.textContent}」字太小`); }
    const parts = [...row.querySelectorAll(".ng-open > *, .ng-open > div > *, .ng-keep, .ng-delete")].filter(o => !o.matches("div")).map(o => [o, box(o)]);
    for (let a = 0; a < parts.length; a++) for (let b = a + 1; b < parts.length; b++) { const [p, q] = [parts[a][1], parts[b][1]]; if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) say(`「${parts[a][0].textContent || name(parts[a][0])}」和「${parts[b][0].textContent || name(parts[b][0])}」叠在一起`); }
    for (const button of row.querySelectorAll("button:enabled")) { const q = box(button); for (const k of [0.06, 0.3, 0.5, 0.7, 0.94]) { const hit = document.elementFromPoint(q.left + q.width * k, q.top + q.height / 2)?.closest("button"); if (hit !== button) say(`点「${button.textContent.slice(-4)}」的 ${k} 处，点到的是「${hit?.textContent.slice(-4)}」`); } }
  });
  return { bad, pictures: rows.map(o => { const img = o.querySelector(".ng-scene img"); return img ? img.complete && img.naturalWidth > 0 && box(img).width > 100 && box(img).height > 50 : null; }) };
});
const openSlots = async page => { await page.click("#btn-new-game"); await page.waitForSelector(".ng-save"); await page.waitForFunction(() => [...document.querySelectorAll(".ng-save img")].every(o => o.complete)); };
const snap = async (page, name) => { if (shots) { await page.mouse.move(2, 2); await page.waitForTimeout(300); await page.screenshot({ path: `${shots}/${name}.png` }); } };

try {
  // 三、几种分辨率：五张满卡，底下还有一行「找回来」，图都画出来了，也没有写进 localStorage
  for (const size of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 1024, height: 576 }, { width: 1024, height: 768 }]) {
    const page = await visit({ size, slots: full, gone: full[1] }); await openSlots(page);
    const look = await inspect(page); assert.deepEqual(look.bad, [], `${size.width}×${size.height}`); assert.deepEqual(look.pictures, Array(5).fill(true), "图没有画出来"); assert.deepEqual(await page.evaluate(() => Object.entries(localStorage).filter(([, v]) => /data:image|assets\/places/.test(v)).map(([k]) => k)), [], "图写进了 localStorage");
    const text = await page.evaluate(() => [...document.querySelectorAll(".ng-save")].map(o => o.innerText.replace(/\s+/g, " "))); for (const [i, want] of ["巨兽背上的城", "冰封水厂", "钟楼齿轮城", "天桥集市", "废弃游乐园"].entries()) assert.match(text[i], new RegExp(want));
    await snap(page, `满-${size.width}x${size.height}`);
    if (size.width === 1280) { // 四、键盘：一格一格走，读取、下载、删除各是各的；点图等于点这张卡
      const spot = () => page.evaluate(() => { const o = document.activeElement; return `${o.closest(".ng-save")?.dataset.slot}${o.className.replace("ng-", " ")}`; }), walk = []; for (let i = 0; i < 6; i++) { walk.push(await spot()); await page.keyboard.press("ArrowDown"); }
      assert.deepEqual(walk, ["1 open", "1 keep", "1 delete", "2 open", "2 keep", "2 delete"], "五档都满时，光标要先停在正在玩的那一档"); await page.click('[data-slot="3"] .ng-delete'); assert.match(await page.innerText("#ng-ask-text"), /删掉 3 号位？.*钟楼齿轮城/); await snap(page, "问删除"); await page.keyboard.press("Escape");
      await Promise.all([page.waitForNavigation(), page.click('[data-slot="2"] .ng-scene')]); await page.waitForFunction(() => window.__STARBLADE__.world?.map); assert.equal(await page.evaluate(() => window.__STARBLADE__.world.map.area(window.__STARBLADE__.player.x, window.__STARBLADE__.player.y)), "ice");
    }
    await page.context().close();
  }

  // 五、有人的、空的、坏的混在一起：空位和坏档不画图
  { const page = await visit({ slots: [full[0], null, { [SAVE]: "{坏的" }, full[3]] }); await openSlots(page); const look = await inspect(page); assert.deepEqual(look.bad, []); assert.deepEqual(look.pictures, [true, null, null, true, null]); await snap(page, "混着"); await page.context().close(); }

  // 六、图取不到：不露出破图标，卡片一样高，地名还在
  { const page = await visit({ slots: full, block: true }); await openSlots(page); const look = await inspect(page); assert.deepEqual(look.bad, []); assert.equal(await page.locator(".ng-scene").count(), 5); assert.equal(await page.locator(".ng-scene img:visible").count(), 0, "露出了破图标"); await snap(page, "缺图"); await page.context().close(); }

  // 七、卡上写的地方，就是读档以后真正醒来的地方。二十处一处一处进
  { const page = await visit({ slots: [{ [SAVE]: JSON.stringify(saves[0].save) }] }); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
    const cases = [...saves.map(o => [o.save, o.name]), ...Object.values(odd).filter(o => typeof (o.map ?? "") === "string" && typeof (o.shrine ?? "") === "string").map(o => [{ ...base, ...o, map: o.map === "moon" ? "city" : o.map ?? "city" }, "雨港下城"])]; // 认不出来的地图，读档时先换成城里
    for (const [save, name] of cases) assert.equal(await page.evaluate(({ map, shrine }) => { const g = window.__STARBLADE__, w = g.world; g._loop = () => {}; Object.assign(w.save, { map, shrine: shrine ?? "" }); w.start(); return w.map.info(w.map.area(g.player.x, g.player.y)).name; }, save), name, `${save.map} / ${save.shrine} 醒来的地方和卡上写的不一样`);
    await page.context().close(); }

  assert.deepEqual([...new Set(errors)], []);
  console.log(`ok 存档卡：${TRACKED_MAPS.length} 个地方都有名字和小图（共 ${Math.round(bytes / 1024)} KB），写的就是读档醒来的地方；两种分辨率五张都放得下，图缺了也不难看，下载和删除点不错`);
} finally { await browser.close(); server.close(); }
