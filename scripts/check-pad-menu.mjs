// 只用手柄能玩：从标题一路选到进城，和居民说话、逛店、看地图、换装备、调设置，全程不碰键盘鼠标。
// 假手柄喂给 navigator.getGamepads，走的是真的那一套。只有走路去找人这一段是直接把主角放过去。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-pad-menu.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const A = 0, B = 1, X = 2, LB = 4, RB = 5, LT = 6, VIEW = 8, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
const PLAYED = { introSeen: true, met: true, lesson: "done", ch1Plan: 2, ch1Done: true, keys: ["harbor", "market", "forge"], been: ["city"], shrine: "harbor", savedAt: 1, loadout: { level: "normal", hero: "kage", weapon: "katana", off: "" }, 
  gear: { hat: "hat_cyber" }, gearOwned: ["hat_straw", "hat_cyber"] };

const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];

async function visit(save, size = { width: 1280, height: 720 }) {
  const page = await (await browser.newContext({ viewport: size })).newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  await page.addInitScript(save => {
    window.pad = { index: 0, id: "Xbox Wireless Controller", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.pad];
    if (save && !sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem("starblade_adventure_v1", JSON.stringify(save)); } // 只在第一次打开时放，开了新档不能又塞回来
  }, save);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await ready(page);
  return page;
}
const ready = page => page.waitForFunction(() => window.__STARBLADE_GAMEPAD__ && window.__STARBLADE_COMPANION__);
const set = (page, button, down) => page.evaluate(([button, down]) => { window.pad.buttons[button] = { pressed: down, value: +down }; }, [button, down]);
const frames = (page, count = 3) => page.evaluate(async count => { for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame); }, count);
async function tap(page, ...buttons) { for (const button of buttons) { await set(page, button, true); await frames(page); await set(page, button, false); await frames(page); } }
const stick = async (page, x, y, ms) => { await page.evaluate(([x, y]) => { window.pad.axes[0] = x; window.pad.axes[1] = y; }, [x, y]); await page.waitForTimeout(ms); await page.evaluate(() => { window.pad.axes[0] = window.pad.axes[1] = 0; }); await frames(page); };
const settle = page => page.waitForTimeout(260); // 新界面刚跳出来的一瞬间，确认键不算
const focus = page => page.evaluate(() => { const e = document.activeElement; return { id: e.id || e.dataset?.id || e.dataset?.action || e.dataset?.gear || e.className || e.tagName, seen: e !== document.body && e.matches(":focus-visible"), layer: e.closest('[class*="overlay"], [role="dialog"], [role="alertdialog"]')?.id ?? "" }; });
const step = page => page.evaluate(() => { const box = document.getElementById("new-game"); return box.classList.contains("hidden") ? "" : box.dataset.step; });
const state = page => page.evaluate(() => { const g = window.__STARBLADE__, w = g.world; return { mode: g.mode, adventure: !!w?.active, talk: !!w?.dialogue.open, shop: !!w?.shop.open, map: !!w?.mapOpen, board: !!w?.sideQuests.boardOpen, intro: !!w?.guide.introActive, lesson: !!w?.lesson.active, level: g.difficulty.id, weapon: g.weapon.id, rmb: g.rmbDown }; });
const snap = async (page, name) => { if (shots) { await page.waitForTimeout(250); await page.screenshot({ path: `${shots}/${name}.png` }); } };
// 一直往一个方向推，直到停在要找的东西上
async function reach(page, button, wanted, most = 14) {
  for (let i = 0; i < most; i++) { if ((await focus(page)).id === wanted) return; await tap(page, button); }
  assert.equal((await focus(page)).id, wanted, `按了 ${most} 下也没走到`);
}
// 把主角放到某个地方，等画面走几格
const stand = (page, x, y) => page.evaluate(async ([x, y]) => {
  const g = window.__STARBLADE__; g.enemies = []; g.world.skipAreaEntry?.();
  Object.assign(g.player, { x, y, vx: 0, vy: 0, invuln: 1e9 }); g.camX = x; g.camY = y;
  for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame);
}, [x, y]);
const spot = (page, id) => page.evaluate(async id => { const { FOLK } = await import("/src/world/city-data.js"); return [FOLK[id].x + 34, FOLK[id].y + 6]; }, id);

// 全新存档：标题 → 难度 → 角色 → 兵器 → 进城 → 开场白 → 教学
async function firstTime() {
  const page = await visit();
  // 插着没用：不动光标，不改提示
  await page.focus("#btn-trial-gate"); await page.waitForTimeout(400);
  const idle = await focus(page); assert.equal(idle.id, "btn-trial-gate", "手柄放着没动，键盘选中的那行被抢走了");
  await tap(page, UP); assert.equal((await focus(page)).id, "btn-adventure", "标题页上按不到「新的冒险」");
  await tap(page, START); await settle(page);
  assert.deepEqual([await step(page), (await state(page)).mode], ["level", "title"], "标题页按 Start 没有去选难度");
  await tap(page, B); assert.equal(await step(page), "", "按 B 没有回到标题"); await settle(page);

  await tap(page, DOWN, DOWN); let at = await focus(page); assert.equal(at.layer, "title-overlay"); assert.ok(at.seen, "标题页上看不见选到哪一行"); await snap(page, "title");
  await reach(page, UP, "btn-adventure"); await tap(page, A); assert.equal(await step(page), "level"); await settle(page);
  assert.equal((await focus(page)).id, "normal"); await tap(page, RIGHT); assert.equal((await state(page)).level, "hard", "右边那张难度没有选上"); await snap(page, "level");
  // 停住不放会接着走，但不能一下冲到头
  await tap(page, LEFT); await set(page, RIGHT, true); await page.waitForTimeout(200); assert.equal((await state(page)).level, "hard", "按一下走了好几格");
  await page.waitForFunction(() => window.__STARBLADE__.difficulty.id === "shura", null, { timeout: 2000 }); await set(page, RIGHT, false);
  await reach(page, LEFT, "normal"); await tap(page, DOWN); assert.match((await focus(page)).id, /^ng-(next|back)$/, "从卡片走不到下面的按钮"); await tap(page, UP);
  await tap(page, A); assert.equal(await step(page), "hero"); await stick(page, 1, 0, 90); await snap(page, "hero");
  assert.equal(await page.evaluate(() => window.__STARBLADE_CHARACTER__.data.active), await page.evaluate(() => document.querySelectorAll(".ng-card")[1].dataset.id), "左摇杆推一下没有选到第二个人");
  await tap(page, A); assert.equal(await step(page), "weapon"); await tap(page, DOWN); const picked = (await focus(page)).id; assert.equal((await state(page)).weapon, picked); await snap(page, "weapon");
  await tap(page, B); assert.equal(await step(page), "hero", "按 B 应该只退一步"); await tap(page, A, A);
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing" && window.__STARBLADE__.world?.map);

  let now = await state(page); assert.ok(now.adventure && now.intro, "没有从开场白开始"); assert.equal(now.weapon, picked);
  await page.waitForTimeout(700); const line = await page.evaluate(() => window.__STARBLADE__.world.guide.introIndex); await tap(page, A); assert.equal(await page.evaluate(() => window.__STARBLADE__.world.guide.introIndex), line + 1, "按 A 没有翻到下一句"); await snap(page, "intro");
  await tap(page, B); assert.equal((await state(page)).intro, false, "按 B 跳不过开场白"); await frames(page, 8); await snap(page, "lesson");
  assert.ok((await state(page)).lesson); await set(page, VIEW, true); await page.waitForFunction(() => !window.__STARBLADE__.world.lesson.active, null, { timeout: 5000 }); await set(page, VIEW, false);
  await page.context().close();
}

// 城里：说话、店铺、地图、委托板、互动
async function inTown() {
  const page = await visit(PLAYED); await tap(page, START);
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing" && window.__STARBLADE__.world?.map);
  await stand(page, ...await spot(page, "luo"));
  await page.waitForFunction(() => document.getElementById("sbdlg-prompt").innerText.trim() && !document.body.classList.contains("folk-wait"), null, { timeout: 30000 }); // 「回来了」那张卡先说完，才轮到居民
  assert.match(await page.innerText("#sbdlg-prompt"), /\[View\]/, "用着手柄，提示里还是键盘的键"); await snap(page, "prompt");
  await tap(page, VIEW); assert.ok((await state(page)).talk, "按 View 没有说上话"); await settle(page);
  let at = await focus(page); assert.ok(at.seen && at.id === "sbdlg-opt", `对话里看不见选到哪一句：${JSON.stringify(at)}`); assert.match(await page.innerText("#sbdlg-close"), /\[B\]/);
  await tap(page, DOWN); assert.equal(await page.evaluate(() => document.activeElement.dataset.dlgOpt), "1"); await snap(page, "talk");
  const said = await page.innerText("#sbdlg-text"); await tap(page, A); assert.notEqual(await page.innerText("#sbdlg-text"), said, "选了话，对方没有回答"); assert.ok((await state(page)).talk);
  await set(page, B, true); await frames(page, 6); let now = await state(page); assert.deepEqual([now.talk, now.mode, now.rmb], [false, "playing", false], "退出对话的那一下 B，变成了挡刀"); await set(page, B, false); await frames(page);
  await set(page, B, true); await frames(page); assert.equal((await state(page)).rmb, true, "松开再按，B 还是弹反"); await set(page, B, false); await frames(page, 30);

  await stand(page, ...await spot(page, "shopkeeper")); await tap(page, VIEW); assert.ok((await state(page)).shop, "按 View 没有进店"); await settle(page);
  const tab = () => page.evaluate(() => document.querySelector(".sbmkt-tab.on").dataset.sbmktTab), first = await tab(); await tap(page, RB); assert.notEqual(await tab(), first, "RB 没有换页签"); await tap(page, LB); assert.equal(await tab(), first); await snap(page, "shop");
  for (const button of [RB, RB]) { await tap(page, button); at = await focus(page); assert.equal(at.layer, "sbmkt-overlay", "换了页签，光标丢了"); } assert.equal(await tab(), "tree"); await tap(page, DOWN); at = await focus(page); assert.ok(at.seen && at.layer === "sbmkt-overlay"); await snap(page, "tree");
  await tap(page, B); assert.deepEqual(await state(page).then(o => [o.shop, o.mode]), [false, "playing"]);

  // 身边没有能互动的，View 就是地图；地图和委托板用 LB、RB 来回翻
  await stand(page, 1500, 1700); await tap(page, VIEW); assert.ok((await state(page)).map, "按 View 没有打开地图"); await snap(page, "map");
  await tap(page, RB); now = await state(page); assert.deepEqual([now.map, now.board], [false, true], "RB 没有从地图翻到委托"); await settle(page); assert.equal((await focus(page)).layer, "sbsq-overlay"); await snap(page, "board"); await tap(page, LB); now = await state(page); assert.deepEqual([now.map, now.board], [true, false]);
  await tap(page, VIEW); assert.equal((await state(page)).map, false, "再按一下 View 没有关掉地图"); await tap(page, VIEW); await tap(page, B); assert.deepEqual(await state(page).then(o => [o.map, o.mode]), [false, "playing"]);

  // 暂停、换装备、设置。设置盖在暂停上面时，下面那层一个都选不到，B 只关上面这层
  await tap(page, START); assert.equal((await state(page)).mode, "paused"); await settle(page); assert.equal((await focus(page)).id, "btn-resume"); await snap(page, "pause");
  await reach(page, RIGHT, "hat_straw", 3).catch(() => reach(page, DOWN, "hat_straw", 6)); await tap(page, A); assert.equal(await page.evaluate(() => window.__STARBLADE__.world.save.gear.hat), "hat_straw", "用手柄换不了装备"); await snap(page, "gear");
  await page.evaluate(() => document.getElementById("btn-resume").focus()); await reach(page, DOWN, "btn-settings-pause", 3); await tap(page, A); assert.ok(await page.isVisible("#settings-overlay")); await settle(page);
  const seen = new Set(); for (let i = 0; i < 70; i++) { await tap(page, [DOWN, DOWN, RIGHT, DOWN, LEFT, DOWN, UP][i % 7]); at = await focus(page); assert.equal(at.layer, "settings-overlay", "选到了设置下面那层"); assert.ok(at.seen, `看不见停在哪：${at.id}`); seen.add(at.id); }
  assert.ok(seen.size > 12, `设置里只走得到 ${[...seen].join("、")}`);
  await reach(page, UP, "btn-settings-x", 40); await reach(page, LEFT, "set-quality", 2); await reach(page, DOWN, "set-vol-sfx", 12); const loud = Number(await page.inputValue("#set-vol-sfx")); await tap(page, LEFT); assert.ok(Number(await page.inputValue("#set-vol-sfx")) < loud, "左右调不了音量"); await snap(page, "settings"); await tap(page, RIGHT);
  await reach(page, UP, "set-shake", 20); const shake = await page.isChecked("#set-shake"); await tap(page, A); assert.equal(await page.isChecked("#set-shake"), !shake, "按 A 勾不上"); await tap(page, A);
  await reach(page, UP, "set-quality", 8); const quality = await page.inputValue("#set-quality"); await tap(page, RIGHT); assert.notEqual(await page.inputValue("#set-quality"), quality, "画质换不了"); await tap(page, LEFT); assert.equal(await page.inputValue("#set-quality"), quality);
  await tap(page, B); assert.deepEqual([await page.isVisible("#settings-overlay"), await page.isVisible("#pause-overlay"), (await state(page)).mode], [false, true, "paused"], "B 应该只关掉设置"); assert.equal((await focus(page)).id, "btn-settings-pause");
  await tap(page, START); assert.equal((await state(page)).mode, "playing");

  // 战斗按键照旧；一碰键鼠，提示马上换回来，鼠标点的地方不会被手柄抢走
  await set(page, X, true); await frames(page); assert.ok(await page.evaluate(() => window.__STARBLADE__.lmbDown), "X 不出刀了"); await set(page, X, false); await frames(page); assert.equal(await page.evaluate(() => window.__STARBLADE__.lmbDown), false);
  await set(page, LT, true); await frames(page); assert.equal((await state(page)).rmb, true); await set(page, LT, false); await frames(page, 30);
  await stand(page, ...await spot(page, "luo")); assert.match(await page.innerText("#sbdlg-prompt"), /\[View\]/); await page.mouse.move(600, 300); await page.mouse.move(640, 330); await frames(page, 6); assert.match(await page.innerText("#sbdlg-prompt"), /\[G\]/, "换回键鼠，提示还是手柄的");
  await page.keyboard.press("KeyG"); assert.ok((await state(page)).talk); await page.keyboard.press("ArrowDown"); await page.waitForTimeout(400); assert.equal(await page.evaluate(() => document.activeElement.dataset.dlgOpt), "1"); await page.keyboard.press("Escape"); assert.equal((await state(page)).talk, false);
  // 鼠标点过以后再拿起手柄，光标还是看得见
  await page.keyboard.press("Escape"); await page.click("#btn-settings-pause"); await page.click("#set-shake"); await page.click("#set-shake"); await tap(page, DOWN); at = await focus(page); assert.ok(at.seen && at.layer === "settings-overlay", `鼠标点过以后，手柄的光标看不见了：${JSON.stringify(at)}`); await tap(page, B, B); assert.equal((await state(page)).mode, "playing");
  await page.context().close();
}

// 竞技场里的三选一和结算页也是同一套：挪到哪张选哪张，A 再来一局
async function arena() {
  const page = await visit(PLAYED); await page.evaluate(() => { const g = window.__STARBLADE__; g.startRun(true); g.openSandboxUpgrade(); }); await settle(page);
  const card = () => page.evaluate(() => [...document.querySelectorAll(".up-card")].indexOf(document.activeElement));
  await tap(page, RIGHT); await tap(page, RIGHT); assert.equal(await card(), 2, "三选一走不到第三张"); await snap(page, "upgrade"); await tap(page, LEFT); assert.equal(await card(), 1);
  await tap(page, A); assert.equal((await state(page)).mode, "playing", "按 A 没有选上强化");
  await page.evaluate(() => { const g = window.__STARBLADE__; g.startRun(false); g.player.invuln = 0; g.player.hp = 1; g.player.revives = 0; g.damagePlayer(999, 0, 0); }); await page.waitForFunction(() => window.__STARBLADE__.mode === "gameover", null, { timeout: 6000 });
  await page.waitForFunction(() => !document.getElementById("end-overlay").classList.contains("hidden")); await settle(page); await tap(page, UP); assert.equal((await focus(page)).layer, "end-overlay"); await reach(page, UP, "btn-retry", 4); await tap(page, A); assert.equal((await state(page)).mode, "playing", "结算页按 A 没有再来一局");
  await page.context().close();
}

// 存档位：标题 → 新的冒险 → 挑空位（会重新载入）→ 选难度；删除要先问，问的时候后面的选不到
async function slots() {
  const page = await visit(PLAYED); await settle(page); await tap(page, UP); await reach(page, DOWN, "btn-new-game", 3); await tap(page, A); assert.equal(await step(page), "slot"); await settle(page); await snap(page, "slots");
  const toSlot = async (button, n) => { for (let i = 0; i < 6; i++) { if (await page.evaluate(() => document.activeElement.matches(".ng-open") && document.activeElement.closest("[data-slot]").dataset.slot) === n) return; await tap(page, button); } assert.fail(`走不到 ${n} 号位`); };
  await toSlot(UP, "1"); await reach(page, RIGHT, "ng-delete", 4); await tap(page, A); assert.ok(await page.isVisible(".ng-ask"), "没有先问一句"); await settle(page);
  for (const button of [UP, UP, LEFT, DOWN, DOWN, RIGHT, UP]) { await tap(page, button); assert.match((await focus(page)).id, /^ng-(yes|no)$/, "问话盖着的时候，选到了后面的存档"); }
  await tap(page, B); assert.equal(await page.isVisible(".ng-ask"), false); assert.equal(await step(page), "slot", "B 一下关了两层"); await settle(page);
  await tap(page, DOWN); await toSlot(UP, "2");
  await Promise.all([page.waitForNavigation(), tap(page, A).catch(() => {})]); await ready(page); await frames(page, 4); assert.equal(await step(page), "level", "挑了空位没有接着选难度");
  await settle(page); for (const want of ["hero", "weapon"]) { await tap(page, A); assert.equal(await step(page), want); } await tap(page, A); await page.waitForFunction(() => window.__STARBLADE__.mode === "playing" && window.__STARBLADE__.world?.active);
  assert.equal(await page.evaluate(() => localStorage.getItem("starblade@active")), "2"); await page.context().close();
}

try {
  const only = process.env.ONLY;
  for (const [name, run] of Object.entries({ firstTime, inTown, slots, arena })) if (!only || only === name) await run();
  assert.deepEqual([...new Set(errors)], []);
  console.log("ok 手柄：从标题选到进城，说话、逛店、地图、委托、换装备、设置都能用；盖住的选不到，战斗按键和键鼠照旧");
} finally { await browser.close(); server.close(); }
