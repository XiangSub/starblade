// 工坊里的「新手引导」：十把兵器都用真的鼠标和按键从头打到尾；打完不冒怪、星尘只给一次、回车能进城；卡住能跳一步，长按能全跳
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-tutorial.mjs   ONLY=katana,bow 只跑几把   SHOTS=<目录> 另存截图
import { enterCity } from "./enter-city.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const STEPS = ["move", "slash", "parry", "graze", "finisher"];

const open = async weapon => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.setDefaultTimeout(40000);
  page.on("pageerror", e => errors.push(`${weapon} ${e.message}`)); page.on("console", m => { if (m.type() === "error") errors.push(`${weapon} ${m.text()}`); });
  await page.goto(url); await page.waitForFunction(() => window.__STARBLADE_TUTORIAL__ && window.__STARBLADE_COMPANION__);
  await page.evaluate(weapon => {
    const g = window.__STARBLADE__, t = window.__STARBLADE_TUTORIAL__, P = () => g.player; g.selectWeapon(weapon); g.audio.muted = true;
    const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, cancelable: true, bubbles: true }));
    const mouse = (down, button) => (down ? g.canvas : window).dispatchEvent(new MouseEvent(down ? "mousedown" : "mouseup", { button, clientX: g.mouseX, clientY: g.mouseY, bubbles: true, cancelable: true }));
    window.T = {
      g, t, key, mouse, realLoop: g._loop,
      tick(n = 1) { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); },
      tap(code) { key(code, true); key(code, false); },
      click(button) { mouse(true, button); mouse(false, button); },
      aim(e) { g.mouseX = (e.x - g.camX) * g.camScale + g.viewW / 2; g.mouseY = (e.y - g.camY) * g.camScale + g.viewH / 2; },
      walk(x, y) { const dx = x - P().x, dy = y - P().y; for (const [c, on] of [["KeyD", dx > 12], ["KeyA", dx < -12], ["KeyS", dy > 12], ["KeyW", dy < -12]]) if (g.keys.has(c) !== on) key(c, on); },
      halt() { for (const c of ["KeyW", "KeyA", "KeyS", "KeyD"]) if (g.keys.has(c)) key(c, false); },
    };
    g._loop = () => {}; // 由检查自己一帧一帧走
  }, weapon);
  return page;
};

// 像真人一样打完五招
const play = page => page.evaluate(() => {
  const { g, t, key, mouse, tick, tap, click, aim, walk, halt } = window.T, id = g.weapon.id, P = () => g.player, seen = [], before = g.meta.data.shards;
  document.getElementById("btn-tutorial").click();
  const hud = getComputedStyle(document.getElementById("hud")).visibility, reach = { katana: 122, gauntlets: 100, bow: 80, chainsaw: 90 }[id];
  let left = 0, right = 0, strike = 0;
  const swing = (e, range) => {
    const d = Math.hypot(e.x - P().x, e.y - P().y); d > range ? walk(e.x, e.y) : halt();
    if (g.weapon.chargePrimary) { if (!left && d <= range + 20) { mouse(true, 0); left = 1; } else if (left && ++left > (id === "bow" ? 58 : 150)) { mouse(false, 0); left = 0; } } else if (d <= range + 20 && left++ % 12 === 0) click(0);
  };
  const counter = e => { // 等靶机亮红线，用自己的右键
    const d = Math.hypot(e.x - P().x, e.y - P().y), striking = /windup|lunge/.test(e.state); strike = striking ? strike + 1 : 0; halt();
    if (id === "hammer") { if (!right && strike === 12) { mouse(true, 2); right = 1; } else if (right && ((striking && d < 130) || ++right > 90)) { mouse(false, 2); right = 0; } }
    else if (id === "lance") { if (!right && strike === 12) { mouse(true, 2); right = 1; } else if (right && ++right > 80) { mouse(false, 2); right = 0; } }
    else if (id === "chakram") { if (strike === 15) click(0); if (strike === 27) click(2); }
    else if (!right && strike > 12 && (!reach || d < reach + e.r)) { mouse(true, 2); right = 1; } else if (right && ++right > 8) { mouse(false, 2); right = striking ? 9 : 0; }
  };
  for (let i = 0; i < 60 * 40 && !t.completed; i++) {
    const step = t.stepId, e = g.enemies[0], line = t._line(); if (seen.at(-1)?.step !== step) { seen.push({ step, text: line.text }); if (left && step !== "slash") { mouse(false, 0); left = 0; } }
    if (step === "move") walk(t.ring.x, t.ring.y);
    else if (e) {
      aim(e);
      if (step === "slash") swing(e, id === "bow" ? 260 : g.weapon.baseRange * P().rangeMult * 0.75 + e.r);
      if (step === "parry") counter(e);
      if (step === "graze") { halt(); if (right) { mouse(false, 2); right = 0; } if (P().dashTimer <= 0 && g.bullets.some(q => !q.friendly && Math.hypot(q.x - P().x, q.y - P().y) < 64)) { key("KeyS", true); tap("Space"); tick(); key("KeyS", false); } }
      if (step === "finisher") { swing(e, e.opened ? 90 : id === "bow" ? 260 : g.weapon.baseRange * P().rangeMult * 0.75 + e.r); if (e.opened && Math.hypot(e.x - P().x, e.y - P().y) < 118) tap("KeyX"); }
    }
    tick();
  }
  halt(); if (left) mouse(false, 0);
  const done = { completed: t.completed, stuckAt: t.completed ? null : t.stepId, hud, seen }; tick(60 * 6); // 练完站着看六秒
  return { ...done, foes: g.enemies.length, hp: P().hp === P().maxHp, reward: g.meta.data.shards - before, plate: g.prompts.shown, end: t._line().text };
});
const shot = async (page, name) => { if (!shots) return; await page.evaluate(() => { const g = window.__STARBLADE__; g._syncHud(); g._render(); }); await page.screenshot({ path: `${shots}/${name}.png` }); };

const whole = async weapon => {
  const page = await open(weapon), r = await play(page);
  assert.ok(r.completed, `${weapon} 卡在 ${r.stuckAt}`); assert.deepEqual(r.seen.map(o => o.step), STEPS);
  assert.equal(r.hud, "hidden", "练习时画面上只留一句话"); assert.equal(r.foes, 0, `${weapon} 练完又冒出怪来`); assert.ok(r.hp); assert.equal(r.plate, null); assert.equal(r.end, "进入裂渊城"); assert.ok(r.reward >= 50);
  await shot(page, `${weapon}-end`);
  await page.evaluate(() => { const { g, tap, realLoop } = window.T; g._loop = realLoop; tap("Enter"); }); for (let i = 0; i < 3; i++) { await page.waitForSelector("#new-game:not(.hidden)"); await page.keyboard.press("Enter"); } // 回车进城，第一次先选难度、角色、兵器；练过的招不再从头教
  await page.waitForFunction(() => window.__STARBLADE__.world?.map && window.__STARBLADE__.world.lesson.active);
  assert.equal(await page.evaluate(() => window.__STARBLADE__.world.lesson.stepId), "save", `${weapon} 练完进城又从走路教起`);
  await page.context().close();
  return r.seen.find(o => o.step === "parry").text;
};

try {
  const all = ["katana", "daggers", "scythe", "lance", "chakram", "gauntlets", "anchor", "bow", "hammer", "chainsaw"], list = process.env.ONLY?.split(",") || all, taught = [];
  for (let i = 0; i < list.length; i += 4) taught.push(...await Promise.all(list.slice(i, i + 4).map(whole)));
  assert.equal(new Set(taught).size, list.length, "每把兵器的右键要教自己的打法");

  // 第二次练不再给星尘；卡 20 秒能只跳过这一步；短按跳不过没卡住的；长按全部跳过回标题
  let page = await open("daggers");
  const r = await page.evaluate(() => {
    const { g, t, key, tap, tick } = window.T, out = {}; t._saveDone(); const before = g.meta.data.shards; t.start();
    tap("Enter"); out.tooSoon = t.stepIdx; tick(60 * 21); out.offer = t._line().below; tap("Enter"); out.skipped = t.stepIdx;
    for (let i = t.stepIdx; i < 5; i++) { tick(60 * 21); tap("Enter"); } out.completed = t.completed; out.reward = g.meta.data.shards - before; out.line = t._line().above;
    t.stop(true); t.start(); key("Enter", true); tick(60); out.holding = t._line().held; tick(20); out.left = [t.active, g.mode, document.body.classList.contains("lesson-on")]; key("Enter", false); return out;
  });
  assert.equal(r.tooSoon, 0); assert.match(r.offer, /跳过这一步/); assert.equal(r.skipped, 1); assert.ok(r.completed); assert.equal(r.reward, 0); assert.match(r.line, /木人还会教/); // 一路跳过来的，不能算都会了
  assert.ok(r.holding > 0.5 && r.holding < 1); assert.deepEqual(r.left, [false, "title", false]);
  // 按着回车时暂停、松开、再回来，不会自己跳过；暂停菜单的重来是从第一招再练
  assert.deepEqual(await page.evaluate(() => {
    const { g, t, key, tick } = window.T; t.start(); t._enter(2); key("Enter", true); tick(20); g.togglePause(); key("Enter", false); const label = document.getElementById("btn-restart-pause").textContent; g.togglePause(); tick(120); const still = [t.active, t.stepId];
    g.togglePause(); document.getElementById("btn-restart-pause").click(); return [label, ...still, t.active, t.stepId, g.enemies.length];
  }), ["重新练习", true, "parry", true, "move", 0]);
  // 以前练过、这次没练的，重新开始还是从走路教起（同一台电脑可能换了人）
  await page.reload(); await page.waitForFunction(() => window.__STARBLADE_TUTORIAL__); await enterCity(page); await page.waitForFunction(() => window.__STARBLADE__.world?.lesson?.active);
  assert.deepEqual(await page.evaluate(() => [window.__STARBLADE_TUTORIAL__.done, window.__STARBLADE__.world.lesson.stepId]), [true, "move"]); await page.context().close();
  // 改过键，提示跟着变
  page = await open("katana");
  assert.deepEqual(await page.evaluate(() => { const { g, t } = window.T; g.settings.setKeybind("dash", "KeyV"); g.settings.setKeybind("finisher", "KeyB"); t.start(); t._enter(3); const dash = t._line().keys[0].text; t._enter(4); Object.assign(g.enemies[0], { breakDuration: 3, stunTimer: 3 }); return [dash, t._line().keys[0].text]; }), ["V", "B"]);
  await page.context().close();
  assert.deepEqual(errors, []);
  console.log(`PASS 新手引导 ${list.length} 把兵器走通，打完不冒怪，跳一步、全跳过、改键都对`);
} finally { await browser.close(); server.close(); }
