// 所有弹出面板：三种屏幕大小各开一遍，字不能小、不能被切、不能跑出屏幕，画风和标题、工坊是一套。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-panels.mjs   （SHOTS=目录 存截图，SIZES=1920x1080 只跑一种）
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const SIZES = (process.env.SIZES || "1280x720,1440x900,2560x1440").split(",");
const SHOTS = process.env.SHOTS || "";
const SAVE = JSON.stringify({ lesson: "done", introSeen: true, met: true, keys: ["harbor", "market"], ch1Step: 7, shrine: "market", been: ["city"], clock: 2400 });
const SMALLEST = height => (height >= 1000 ? 12 : 10); // 小窗口里允许小一点

const byHandle = key => `window.__STARBLADE_${key}__.open()`;
const hubTab = tab => `(window.__STARBLADE_HUB__.toggle(true), document.querySelector('[data-tab="${tab}"]').click())`;
const reveal = id => `document.getElementById("${id}").classList.remove("hidden")`;
// 每一组用一个页面，几组同时跑。[名字, 打开它的代码]
const TITLE_GROUPS = [
  ["wardrobe", "drones", "mutators", "bossrush", "jukebox", "lab", "bestiary"].map(tab => [`hub-${tab}`, hubTab(tab)]),
  ["FOUNDRY", "SHOWROOM", "CRAFTING", "FISHING", "STRONGHOLD", "ICE_REWARDS", "COMPANION_QUESTS", "DOUBLE_TICKET", "MAT_MARKET"].map(key => [key.toLowerCase(), byHandle(key)]),
  [...["BLACKSMITH_QUEST", "DYNASTY_REWARDS", "LEGACY", "GLADIATOR", "BOSS_WAGER", "JOURNAL", "EXPEDITION", "DAILY_WEAPON"].map(key => [key.toLowerCase(), byHandle(key)]),
    ["dojo", "window.__STARBLADE_DOJO__.openMenu()"], ["records", reveal("records-overlay")], ["trials", "window.__STARBLADE_TRIAL_GATE__.toggle(true)"]],
];
const shopTab = tab => `(window.__STARBLADE__.world.shop.toggle(true), document.querySelector('[data-sbmkt-tab="${tab}"]').click())`;
const CITY_GROUP = [
  ...["gear", "items", "tree", "wardrobe"].map(tab => [`shop-${tab}`, shopTab(tab)]),
  ["smithy", "window.__STARBLADE__.world.smithy.toggle(true)"], ["quests", "window.__STARBLADE__.world.sideQuests.toggleBoard(true)"],
];

const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const errors = [], problems = [];

// 在页面里运行：最上面那块面板里，有没有太小、被切掉、跑出屏幕的字
function inspect(smallest) {
  const shown = e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  const layers = [...document.querySelectorAll("body *")].filter(e => /^(fixed|absolute)$/.test(getComputedStyle(e).position) && shown(e) && e.id !== "title-overlay" && /overlay/.test(e.className) && e.getBoundingClientRect().width > innerWidth * 0.9);
  const top = layers.sort((a, b) => (+getComputedStyle(a).zIndex || 0) - (+getComputedStyle(b).zIndex || 0)).pop();
  if (!top) return ["没有打开"];
  const found = [];
  if (!/rgb\((211, 28, 62|250, 35, 71)\)/.test(getComputedStyle(top).backgroundImage)) found.push("底色不是统一的红色斜切");
  for (const e of top.querySelectorAll("*")) {
    if (!shown(e) || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const box = e.getBoundingClientRect(), style = getComputedStyle(e), text = e.textContent.trim().replace(/\s+/g, " ").slice(0, 24), px = parseFloat(style.fontSize) * (e.currentCSSZoom || 1);
    let scroller = e.parentElement; while (scroller !== top && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    if (px < smallest - 0.05 && text.length > 1) found.push(`${px.toFixed(1)} 像素：${text}`);
    if (box.right > innerWidth + 1 || box.left < -1 || (scroller === top && (box.bottom > innerHeight + 1 || box.top < -1))) found.push(`跑出屏幕：${text}`);
    if (scroller !== top && scroller.scrollTop === 0 && box.top < scroller.getBoundingClientRect().top - 1) found.push(`滚不到：${text}`);
    if (e.scrollWidth > e.clientWidth + 2 && /hidden|clip/.test(style.overflowX) && style.textOverflow !== "ellipsis") found.push(`被切掉：${text}`);
  }
  // 招式树的连线只走卡片之间的空，不从字上穿过去
  const cards = [...top.querySelectorAll(".sbmt-node")].map(e => e.getBoundingClientRect()), lines = [...top.querySelectorAll(".sbmt-lines *")];
  if (cards.length && lines.length < 6) found.push(`连线只有 ${lines.length} 条`);
  for (const line of lines) {
    const at = line.getScreenCTM(), long = line.getTotalLength(), points = Array.from({ length: 41 }, (_, i) => line.getPointAtLength(long * i / 40).matrixTransform(at));
    if (points.some(p => cards.some(r => p.x > r.left && p.x < r.right && p.y > r.top + 2 && p.y < r.bottom - 2))) found.push("招式树的连线穿过了卡片");
    if (!cards.some(r => Math.abs(points[0].y - r.bottom) < 4) || !cards.some(r => Math.abs(points.at(-1).y - r.top) < 4)) found.push("招式树的连线没有接到卡片上");
  }
  return [...new Set(found)].slice(0, 6);
}
const closeAll = () => {
  document.querySelectorAll(".overlay").forEach(o => o.id !== "title-overlay" && o.classList.add("hidden"));
  window.__STARBLADE_HUB__.toggle(false); window.__STARBLADE_TRIAL_GATE__.toggle(false);
  const w = window.__STARBLADE__.world; w?.shop.toggle(false); w?.smithy.toggle(false); w?.sideQuests.toggleBoard(false);
};

async function runGroup(size, list, inCity) {
  const [width, height] = size.split("x").map(Number), page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(40000);
  page.on("pageerror", e => errors.push(`${size} ${e.message}`));
  await page.addInitScript(save => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", save); }, SAVE);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__STARBLADE_HUB__ && window.__STARBLADE_S01_BOOTED__);
  if (inCity) {
    await page.click("#btn-adventure");
    await page.waitForFunction(() => window.__STARBLADE__.world?.shop && window.__STARBLADE__.mode === "playing");
    await page.evaluate(() => { const g = window.__STARBLADE__; g.world.guide.skipIntro?.(); g.enemies = []; g.player.invuln = 1e9; });
  }
  for (const [name, open] of list) {
    await page.evaluate(open); await page.waitForTimeout(160);
    for (const problem of await page.evaluate(inspect, SMALLEST(height))) problems.push(`${size} ${name}  ${problem}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${size}.jpg`, type: "jpeg", quality: 85 });
    await page.evaluate(closeAll);
  }
  await page.close();
}

for (const size of SIZES) await Promise.all([...TITLE_GROUPS.map(list => runGroup(size, list, false)), runGroup(size, CITY_GROUP, true)]);
await browser.close(); server.close();
assert.deepEqual(errors, []);
assert.deepEqual(problems, [], `面板有 ${problems.length} 处问题`);
console.log(`PASS: ${TITLE_GROUPS.flat().length + CITY_GROUP.length} 个面板，${SIZES.join("、")}，没有小字、切字、出界`);
