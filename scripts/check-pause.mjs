// 暂停菜单的字要和实际一致：冒险里是「回到存档点」、进度不丢；竞技场里才是「重新开局」。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-pause.mjs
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
  await page.evaluate(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, met: true, ch1Done: true, keys: ["harbor", "market"], seals: ["metro"], been: ["city", "metro"], shrine: "market" })));
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.guide?.objective);
  await page.evaluate(() => window.__STARBLADE__.world.skipAreaEntry?.());
  await page.keyboard.press("KeyP");
  const story = await read();
  assert.equal(story.button, "回到存档点"); assert.match(story.note, /进度已自动保存/); assert.match(story.info, /^当前目标：.{2,}/);
  await page.evaluate(() => { window.__STARBLADE__.player.x += 300; });
  await page.click("#btn-restart-pause");
  const back = await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world, s = w.map.shrines.find(o => o.id === "market"); return { mode: g.mode, keys: w.save.keys, seals: w.save.seals, near: Math.hypot(g.player.x - s.x, g.player.y - s.y) }; });
  assert.equal(back.mode, "playing"); assert.deepEqual(back.keys, ["harbor", "market"], "钥匙丢了"); assert.deepEqual(back.seals, ["metro"], "封印丢了"); assert.ok(back.near < 160, `没有回到存档点，离它 ${Math.round(back.near)}`);

  await page.evaluate(() => { const g = window.__STARBLADE__; g.returnToTitle(); g.startRun(); g.togglePause(); });
  const arena = await read();
  assert.equal(arena.button, "重新开局"); assert.match(arena.note, /局内种子/);
  assert.deepEqual(errors, [], errors.join("\n"));
  console.log("暂停菜单检查通过：冒险里写明回到存档点、进度不丢，竞技场里才是重新开局。");
} finally {
  await browser?.close();
  server.kill();
}
