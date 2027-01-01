// NODE_PATH=/tmp/starblade-qa/node_modules SHOTS=/tmp/opening node scripts/check-opening-panels.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18771";
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" },
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("Server exited"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  const shots = process.env.SHOTS;
  if (shots) await mkdir(shots, { recursive: true });
  async function capture(name) {
    if (shots) await page.screenshot({ path: shots + "/" + name + ".png" });
  }
  await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", '{"ch1Step":2,"keys":["harbor"]}'); }); // 打过一些的旧存档：不走新手教学，仍要提示按键
  await page.goto("http://127.0.0.1:" + port + "/?seed=2734");
  await page.waitForFunction(() => window.__STARBLADE__);
  await page.evaluate(async () => {
    const { characterStore } = await import("/src/characters.js");
    const { settingsStore } = await import("/src/settings.js");
    characterStore.equip("yuki");
    settingsStore.setKeybind("journal", "KeyL");
    settingsStore.setKeybind("dash", "KeyK");
  });
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.guide?.introActive);
  await page.waitForTimeout(350);
  await capture("opening");
  const stuck = await page.evaluate(() => { const g = window.__STARBLADE__; g.vfx.addRing(g.player.x, g.player.y, 60, "#38f2ff", 4, 0.3); for (let i = 0; i < 90; i++) g._stepPlaying(1 / 120); return { rings: g.vfx.rings.length, intro: g.world.guide.introActive }; });
  assert.deepEqual(stuck, { rings: 0, intro: true }, "开场对白时，特效定在主角身上不消失");
  const labels = await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world;
    const words = [], fill = g.ctx.fillText;
    try {
      g.ctx.fillText = function (text, ...args) {
        words.push(String(text));
        return fill.call(this, text, ...args);
      };
      g._render();
      for (let i = 0; i < 2400 && w.guide.introActive; i++) g._stepPlaying(1 / 120);
      g._render();
    } finally { g.ctx.fillText = fill; }
    return { words, remaining: w.wakeHint, ended: !w.guide.introActive };
  });
  assert.ok(labels.ended && labels.remaining > 4, "Movement instructions expired during dialogue");
  for (const text of ["霜月影", "K", "L", "冲刺", "日志"]) assert.ok(labels.words.includes(text), text);
  await capture("objective");
  const hover = await page.evaluate(() => {
    const g = window.__STARBLADE__, guide = g.world.guide;
    // 平静时做法一直写着，不收起来；打了一阵才收成一行，鼠标移上去还能看
    const top = 26, fighting = guide.card.isFighting; g.mouseX = 640; g.mouseY = 360; g._render();
    const calm = guide.cardBottom; guide.card.isFighting = () => true; guide.card.read = 99; g._render();
    if (!(guide.cardBottom < calm)) return "没有收成一行";
    g.mouseX = 110; g.mouseY = top + 8; g._render();
    const open = guide.cardBottom;
    g.mouseY = open - 11; g._render();
    const held = guide.cardBottom;
    g.mouseX = 640; g._render();
    const shut = guide.cardBottom; delete guide.card.isFighting; void fighting;
    return held === open && open === calm && open > shut;
  });
  assert.equal(hover, true, "Hover must reach the last row and collapse on exit");
  await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world;
    Object.assign(g.player, { x: 2230, y: 1758, vx: 0, vy: 0 });
    g.camX = g.player.x; g.camY = g.player.y; w.save.known = [...w.save.known, "quests"]; // 委托要到熔炉那一步才亮，这里只查按钮
    w.dialogue.openNpc("luo");
  });
  await page.keyboard.press("3");
  await page.waitForSelector('[data-dlg-opt="2"][aria-pressed=true] .sbdlg-done', { timeout: 2000 });
  assert.match(await page.locator("#sbdlg-quests").innerText(), /\[L\]/);
  await capture("luo");
  for (const [width, height] of [[1280,720],[1440,900],[1920,1080],[2560,1440]]) {
    await page.setViewportSize({ width, height });
    const clipped = await page.evaluate(() => {
      const nodes = document.querySelectorAll(".sbdlg-box,.sbdlg-opt,.sbdlg-text,.sbdlg-head,.sbdlg-close");
      return [...nodes].filter(n => {
        const r = n.getBoundingClientRect();
        return r.left < 0 || r.top < 0 || r.bottom > innerHeight || r.right > innerWidth || n.scrollWidth > n.clientWidth + 1;
      }).map(n => n.className);
    });
    assert.deepEqual(clipped, [], width + " dialogue clipping");
  }
  await page.keyboard.press("l");
  assert.equal(await page.evaluate(() => {
    const w = window.__STARBLADE__.world;
    return w.sideQuests.boardOpen && !w.dialogue.open;
  }), true);
  assert.deepEqual(errors, []);
  console.log("Opening timing, names, controls, card hover and dialogue at four resolutions passed.");
} finally {
  await browser?.close();
  server.kill();
}
