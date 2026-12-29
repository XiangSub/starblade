// 画面和界面上不能出现 undefined、NaN、[object 这类程序字样：每张图都倒下一次、站起来、打开大地图和各个面板。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-clean-text.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14943";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => {
    window.__dirty = new Set(); window.__drawn = 0; window.__where = "";
    const garbage = /undefined|NaN|\[object|null存|Infinity/;
    for (const name of ["fillText", "strokeText"]) { const draw = CanvasRenderingContext2D.prototype[name]; CanvasRenderingContext2D.prototype[name] = function (text, ...rest) { window.__drawn++; if (garbage.test(String(text))) window.__dirty.add(`${window.__where} 画面：${text}`); return draw.call(this, text, ...rest); }; }
    window.__scan = () => { if (garbage.test(document.body.innerText)) window.__dirty.add(`${window.__where} 界面：${document.body.innerText.split("\n").find(l => garbage.test(l))}`); };
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, met: true, ch1Done: true, keys: ["harbor", "market", "forge", "ice"], seals: ["metro"], been: ["city"], shrine: "harbor", clock: 60 }));
  });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.evaluate(() => { window.__where = "标题"; window.__scan(); });
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city");
  const ids = await page.evaluate(async () => { const { regions, hiddenRegions } = await import("/src/world/region.js"); window.__STARBLADE__._loop = () => {}; return ["city", ...regions.map(r => r.id), ...hiddenRegions.map(r => r.id)]; });
  const labels = [];
  for (const id of ids) labels.push(...await page.evaluate(id => {
    const g = window.__STARBLADE__, w = g.world, map = w._mapOf(id), p = g.player, run = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); g._syncHud(); g._render(); window.__scan(); };
    window.__where = map.name || id; w._load(map, map.start); w.skipAreaEntry(); run(4);
    for (const shrine of map.shrines) { Object.assign(p, { x: shrine.x, y: shrine.y, hp: 1, safeX: undefined }); run(4); w.fall(); run(3); w._stand(); run(6); }
    w.mapOpen = true; run(2); w.mapOpen = false; run(1);
    return map.shrines.map(s => [map.name || id, s.label]);
  }, id));
  await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world, city = w._mapOf("city"); w._load(city, city.start);
    const show = (name, open, close) => { window.__where = name; open(); g._render(); window.__scan(); close(); };
    show("商店", () => w.shop.toggle(true), () => w.shop.toggle(false)); show("委托", () => w.sideQuests.toggleBoard(true), () => w.sideQuests.toggleBoard(false));
    show("修刀铺", () => w.smithy.toggle(true), () => w.smithy.toggle(false)); show("试炼门", () => w.trialGate.toggle(true), () => w.trialGate.toggle(false));
    show("暂停", () => g.togglePause(), () => g.togglePause());
  });
  const { dirty, drawn } = await page.evaluate(() => ({ dirty: [...window.__dirty], drawn: window.__drawn }));
  assert.ok(drawn > 500, "没有真的画字，这项检查等于没跑");
  assert.deepEqual(errors, [], errors.join("\n"));
  assert.deepEqual(dirty, [], `画面上有程序字样：\n${dirty.join("\n")}`);
  assert.ok(labels.every(([, label]) => label), `存档点没有名字：${labels.filter(([, l]) => !l).map(([m]) => m).join("、")}`);
  assert.equal(new Set(labels.map(l => l.join())).size, labels.length, "同一张图里两个存档点同名");
  console.log(`干净文字检查通过：${ids.length} 张图、${labels.length} 个存档点，共画了 ${drawn} 次字。`);
} finally {
  await browser?.close();
  server.kill();
}
