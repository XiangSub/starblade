// 暂停菜单的字要和实际一致：冒险里是「回到存档点」、进度不丢；竞技场里才是「重新开局」。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-pause.mjs
import { enterCity } from "./enter-city.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14897";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", e => errors.push(e.message));
  const read = () => page.evaluate(() => ({ button: document.querySelector("#btn-restart-pause").textContent, note: document.querySelector("#pause-seed").textContent, info: document.querySelector("#pause-build").textContent }));
  await page.goto(`http://127.0.0.1:${port}/`);
  // 新存档，教学中暂停。两层菜单打开时，游戏快捷键不能越过设置页。
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__.world?.lesson.active);
  await page.evaluate(() => window.__STARBLADE__.world.guide.skipIntro());
  await page.keyboard.press("KeyP");
  assert.equal((await read()).button, "重新练习");
  assert.match((await read()).info, /雨港训练/);
  await page.click("#btn-settings-pause");
  const mode = () => page.evaluate(() => window.__STARBLADE__.mode);
  await page.keyboard.press("KeyP");
  assert.equal(await mode(), "paused", "设置页按 P 导致游戏在后台继续");
  await page.click('[data-action="pause"]');
  await page.keyboard.press("KeyI");
  assert.ok(await page.locator('[data-action="pause"]:focus').count());
  assert.match(await page.locator(".settings-controls kbd").last().textContent(), /I$/);
  await page.keyboard.press("KeyI");
  assert.equal(await mode(), "paused", "自定义暂停键穿透设置页");
  await page.click('[data-action="up"]');
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#settings-overlay"), true, "取消改键时设置也关掉了");
  await page.evaluate(() => {
    const g = window.__STARBLADE__;
    window.settingsWork = { resize: 0, routing: 0 };
    for (const [target, name, key] of [[g, "resize", "resize"], [g.audio, "_applyOutputRouting", "routing"]]) {
      const original = target[name];
      target[name] = function(...args) { window.settingsWork[key]++; return original.apply(this, args); };
    }
  });
  await page.focus("#set-vol-music");
  const before = Number(await page.inputValue("#set-vol-music"));
  await page.keyboard.press("ArrowLeft");
  assert.equal(Number(await page.inputValue("#set-vol-music")), before - 1, "方向键不能调节音量");
  assert.deepEqual(await page.evaluate(() => window.settingsWork), { resize: 0, routing: 0 });
  await page.focus("#set-mono");
  await page.keyboard.press("Space");
  assert.ok(await page.isChecked("#set-mono"));
  await page.keyboard.press("Space");
  await page.focus("#btn-settings-close");
  await page.keyboard.press("Tab");
  assert.ok(await page.locator("#btn-settings-x:focus").count(), "焦点掉到下层");
  await page.click("#btn-settings-reset-keys");
  for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080], [2560, 1440]]) {
    await page.setViewportSize({ width, height });
    const clipped = await page.evaluate(() => {
      const nodes = document.querySelectorAll("#settings-overlay :is(button,input,select),#pause-overlay :is(button,input)");
      return [...nodes].filter(el => {
        const r = el.getBoundingClientRect();
        return r.width && (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight);
      }).map(el => el.id || el.dataset.action);
    });
    assert.deepEqual(clipped, [], `${width}x${height} 控件超出屏幕`);
  }
  await page.keyboard.press("Escape");
  assert.equal(await mode(), "paused");
  assert.ok(await page.locator("#btn-settings-pause:focus").count());
  await page.keyboard.press("Escape");
  assert.equal(await mode(), "playing");
  await page.evaluate(() => window.__STARBLADE__.returnToTitle());
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.evaluate(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, met: true, ch1Done: true, keys: ["harbor", "market"], seals: ["metro"], been: ["city", "metro"], shrine: "market" })));
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__.world?.guide?.objective);
  await page.evaluate(() => window.__STARBLADE__.world.skipAreaEntry?.());
  await page.keyboard.press("KeyP");
  const story = await read();
  assert.equal(story.button, "回到存档点"); assert.match(story.note, /进度已自动保存/); assert.match(story.info, /^当前目标：.{2,}/);
  await page.evaluate(() => { window.__STARBLADE__.player.x += 300; });
  await page.click("#btn-restart-pause");
  const back = await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world, s = w.map.shrines.find(o => o.id === "market"); return { mode: g.mode, keys: w.save.keys, seals: w.save.seals, near: Math.hypot(g.player.x - s.x, g.player.y - s.y) }; });
  assert.equal(back.mode, "playing"); assert.deepEqual(back.keys, ["harbor", "market"], "钥匙丢了"); assert.deepEqual(back.seals, ["metro"], "封印丢了"); assert.ok(back.near < 160, `没有回到存档点，离它 ${Math.round(back.near)}`);

  // 站在老铁旁边暂停：他说的话、[G] 牌子、右上角的提示都收起来，继续以后再出来；正说着话时切走窗口也一样
  await page.evaluate(async () => {
    const { FOLK } = await import("/src/world/city-data.js"), g = window.__STARBLADE__, w = g.world, f = FOLK.bladesmith; g.enemies = []; w.recap.card = null; Object.assign(g.player, { x: f.x, y: f.y + 60, vx: 0, vy: 0, safeX: undefined }); g.camX = f.x; g.camY = f.y + 60;
    const line = w._streetLine; window.lines = 0; w._streetLine = function (...a) { window.lines++; return line.apply(this, a); };
  });
  const toast = title => page.evaluate(title => window.__STARBLADE__.ui.showToast(title, "看它会不会透出来", "#fff"), title);
  const heard = async () => { await page.waitForTimeout(450); await page.evaluate(() => { window.lines = 0; }); await page.waitForTimeout(250); return page.evaluate(() => { const seen = id => [...document.querySelectorAll(id)].some(e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })); return { line: window.lines > 0, prompt: seen("#sbdlg-prompt.show"), toast: seen("#toast-stack > *"), talk: seen("#sbdlg-overlay.open .sbdlg-text"), menu: seen("#btn-resume") }; }); };
  await page.waitForSelector("#sbdlg-prompt.show"); await page.evaluate(() => window.__STARBLADE__.ui.clearToastsInstant()); await toast("暂停以前的提示"); assert.deepEqual(await heard(), { line: true, prompt: true, toast: true, talk: false, menu: false });
  await page.keyboard.press("KeyP"); assert.deepEqual(await heard(), { line: false, prompt: false, toast: false, talk: false, menu: true }, "暂停页后面透出了别的字");
  await page.keyboard.press("KeyP"); const later = await heard(); assert.deepEqual([later.prompt, later.toast], [true, true], "继续以后 [G] 和没看完的提示没有回来");
  await page.keyboard.press("KeyP"); await page.waitForTimeout(450); await toast("在暂停页里点出来的"); assert.equal((await heard()).toast, true, "在暂停页里做的事没有回应"); await page.keyboard.press("KeyP"); await page.evaluate(() => window.__STARBLADE__.ui.clearToastsInstant());
  await page.evaluate(() => { window.__STARBLADE__.world.dialogue.openNpc("bladesmith"); window.dispatchEvent(new Event("blur")); }); assert.deepEqual(await heard(), { line: false, prompt: false, toast: false, talk: false, menu: true }, "说着话切走窗口，暂停页后面还看得见对话");
  await page.keyboard.press("KeyP"); assert.equal((await heard()).talk, true, "继续以后对话没了"); await page.keyboard.press("Escape");

  await page.evaluate(() => { const g = window.__STARBLADE__; g.returnToTitle(); g.startRun(); g.togglePause(); });
  const arena = await read();
  assert.equal(arena.button, "重新开局"); assert.match(arena.note, /局内种子/);
  assert.deepEqual(errors, [], errors.join("\n"));
  console.log("暂停菜单检查通过：冒险里写明回到存档点、进度不丢，竞技场里才是重新开局。");
} finally {
  await browser?.close();
  server.kill();
}
