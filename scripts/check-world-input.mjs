// 从雨港去集市的菜单互斥、真实键鼠输入与重绑提示。使用独立浏览器存档。
import { enterCity } from "./enter-city.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18743";
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" },
});
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.setDefaultTimeout(6500);
  await page.goto(`http://127.0.0.1:${port}/?seed=457`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__.world?.lesson.active);
  await page.keyboard.press("Escape");
  await page.evaluate(async () => {
    const { FOLK } = await import("/src/world/city-data.js");
    const g = window.__STARBLADE__, w = g.world;
    w.lesson.finish();
    w.skipAreaEntry();
    g.enemies = [];
    g.audio.muted = true;
    Object.assign(w.save, { keys: ["harbor"], ch1Step: 3, known: [...w.save.known, "items", "quests"] });
    const keys = { interact: "KeyH", active: "KeyV", dash: "KeyK", map: "KeyU", journal: "KeyI" };
    for (const [action, key] of Object.entries(keys)) g.settings.setKeybind(action, key);
    window.place = id => {
      const f = FOLK[id];
      Object.assign(g.player, { x: f.x, y: f.y + 48, vx: 0, vy: 0, safeX: undefined });
      g.camX = f.x; g.camY = f.y;
    };
    window.place("luo");
  });
  const press = code => page.keyboard.press(code);
  const state = () => page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world, p = g.player;
    return {
      position: [p.x, p.y], dashes: p.dashes, parry: p.parryActive, energy: p.energy, weapon: g.weapon.id,
      mode: g.mode, equipped: w.save.equippedItem, smoke: w.save.items.smoke, buffered: { ...g.buffers },
      buttons: [g.lmbDown, g.rmbDown], pressed: [...g.keys], arrows: p.bowState?.shots || 0,
    };
  });
  const frozen = async label => {
    const before = await state();
    for (const code of ["KeyV", "KeyK", "KeyE", "KeyX", "KeyQ", "KeyD", "KeyP"]) await press(code);
    await page.waitForTimeout(100);
    assert.deepEqual(await state(), before, label + " 接收到了战斗输入");
  };
  await page.waitForSelector("#sbdlg-prompt.show");
  assert.match(await page.innerText("#sbdlg-prompt"), /\[H\]/);
  assert.equal(await page.innerText("#sb-active-slot .sbact-key"), "V");
  // 阿岚和阿洛相距不到两次交互半径，站到阿岚身旁时，阿洛的话要暂停。
  const timing = await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world;
    const start = w.talkAt;
    window.place("teahouse");
    for (let i = 0; i < 30; i++) g._stepPlaying(1 / 60);
    return { paused: w.talkAt === start && start >= 0, speaker: w.ambientFolk?.name, target: w.dialogue.nearNpcId };
  });
  assert.deepEqual(timing, { paused: true, speaker: "阿岚", target: "teahouse" });
  await page.evaluate(() => window.place("luo"));
  await page.waitForFunction(() => window.__STARBLADE__.world.dialogue.nearNpcId === "luo");
  const before = await state();
  await press("KeyH");
  await page.waitForSelector("#sbdlg-overlay.open");
  await frozen("阿洛对话");
  assert.equal(await page.locator("#sbdlg-name").textContent(), "阿洛");
  await press("ArrowDown");
  assert.equal(await page.locator(".sbdlg-opt:focus").getAttribute("data-dlg-opt"), "1");
  await press("ArrowUp");
  await press("Enter");
  assert.match(await page.innerText("#sbdlg-text"), /老陈/);
  for (let i = 0; i < 7; i++) {
    await press("Tab");
    assert.equal(await page.locator("#sbdlg-overlay button:focus").count(), 1);
  }
  await press("Digit1");
  assert.match(await page.innerText("#sbdlg-text"), /老陈.*\n按 U 打开大地图/);
  await press("KeyI");
  await page.waitForSelector("#sbsq-overlay.open");
  assert.match(await page.innerText("#sbsq-close"), /\[I /);
  await frozen("委托日志");
  await press("KeyI");
  await page.waitForTimeout(280);
  assert.deepEqual(await state(), before, "关闭对话后不应自动冲刺或吃掉道具");

  await page.evaluate(() => window.place("shopkeeper"));
  await page.waitForSelector("#sbmkt-prompt.show");
  await press("KeyH");
  await page.waitForSelector("#sbmkt-overlay.open");
  assert.match(await page.innerText('[data-sbmkt-tab="items"]'), /按 V/);
  await frozen("老陈商店");
  await press("Escape");
  await page.evaluate(() => window.__STARBLADE__.selectWeapon("bow"));
  await page.mouse.move(1220, 560);
  await page.mouse.down();
  await page.waitForFunction(() => window.__STARBLADE__.player.bowState?.drawing);
  await press("KeyU");
  await page.waitForFunction(() => window.__STARBLADE__.world.mapOpen);
  await page.mouse.up();
  assert.ok(!await page.evaluate(() => window.__STARBLADE__.player.bowState.drawing));
  const map = await state();
  await frozen("大地图");
  await page.mouse.click(600, 480);
  await page.mouse.click(600, 480, { button: "right" });
  await press("Escape");
  await page.waitForTimeout(200);
  assert.deepEqual(await state(), map, "关地图后有残留输入");
  await press("KeyV");
  assert.equal((await state()).smoke, 0, "回到街上后道具键失效");
  assert.equal((await state()).weapon, "bow", "道具键同时触发了换刃");
  await page.evaluate(() => window.__STARBLADE__.world.fall());
  await page.waitForTimeout(430);
  await press("KeyK");
  await page.waitForFunction(() => window.__STARBLADE__.world.down <= 0, null, { timeout: 500 });
  assert.equal((await state()).dashes, map.dashes, "起身时误触冲刺");
  assert.deepEqual(errors, []);
  console.log("阿洛、委托、商店、地图不会误触战斗；改键、取消蓄力与倒地起身通过");
} finally {
  await browser?.close();
  server.kill();
}
