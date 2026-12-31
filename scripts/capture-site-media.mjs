// 官网截图：从最后一次提交的版本截取标题场景、城区、首领战和城外地图，存成 WebP。
//   NODE_PATH=/tmp/starblade-qa/node_modules node scripts/capture-site-media.mjs [--only cover,title] [--out site/media]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";
import { describeCommit, exportCommit } from "./commit.mjs";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const { values: args } = parseArgs({ options: { out: { type: "string" }, only: { type: "string" } } });
const out = path.resolve(args.out || path.resolve(import.meta.dirname, "../site/media"));
const wanted = name => !args.only || args.only.split(",").includes(name);
const game = fs.mkdtempSync(path.join(os.tmpdir(), "starblade-media-"));
const SIZE = { width: 1600, height: 900 };
const QUALITY = 0.86;

// 每张：地图、主角站的位置、可选的首领。strike 截首领亮出招式、主角迎上去的那一刻；duel 截首领亮相。
const scenes = [
  { name: "market", map: "city", x: 2475, y: 1735 },
  { name: "strike", map: "city", x: 2960, y: 700, lord: "lord_forge", strike: true },
  { name: "duel", map: "city", x: 940, y: 1970, lord: "lord_harbor", duel: true },
  { name: "park", map: "park", x: 1680, y: 1060 },
  { name: "wreck", map: "wreck", x: 2362, y: 1456 },
  { name: "prison", map: "prison", x: 1570, y: 532 },
];

exportCommit(describeCommit().revision, ["index.html", "style.css", "src", "assets", "package.json"], game);
fs.mkdirSync(out, { recursive: true });
const server = createStaticServer(game);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
try {
  const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1.5 });
  // 新手教学里没有怪；城里的首领要走完第一章、钥匙还没拿时才都在
  await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", '{"lesson":"done","introSeen":true,"ch1Done":true,"ch1Step":99}'); });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_COMPANION__);
  // 截 PNG 再在页面里转成 WebP，省得多装一个图片工具
  const save = async (name, width) => {
    const png = (await page.screenshot({ type: "png" })).toString("base64");
    const webp = await page.evaluate(async ({ png, width, quality }) => {
      const img = await createImageBitmap(new Blob([Uint8Array.from(atob(png), c => c.charCodeAt(0))]));
      const cv = Object.assign(document.createElement("canvas"), { width, height: Math.round(width * img.height / img.width) });
      const c = cv.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(img, 0, 0, cv.width, cv.height);
      return cv.toDataURL("image/webp", quality).split(",")[1];
    }, { png, width, quality: QUALITY });
    fs.writeFileSync(path.join(out, name + ".webp"), Buffer.from(webp, "base64"));
  };

  await page.setViewportSize({ width: 1200, height: 630 });
  // 分享卡片很小：只留标题，放大
  const cover = await page.addStyleTag({ content: ".title-card>:not(.game-title){display:none!important}.title-card{zoom:1.35}" });
  await page.waitForTimeout(1200);
  if (wanted("cover")) await page.screenshot({ path: path.join(out, "cover.jpg"), type: "jpeg", quality: 84, scale: "css" });
  await cover.evaluate(style => style.remove());
  await page.setViewportSize(SIZE);
  await page.addStyleTag({ content: "#title-overlay{visibility:hidden}" });
  await page.waitForTimeout(1200);
  if (wanted("title")) await save("title", 2400);

  await page.evaluate(() => { window.__STARBLADE_COMPANION__.update = () => {}; window.__STARBLADE__.audio.muted = true; document.getElementById("btn-adventure").click(); });
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city");
  await page.waitForTimeout(600);
  await page.addStyleTag({ content: "#hud,#skill-bar,#sandbox-bar,#stage-banner,#toast-stack,.duel-skip{visibility:hidden!important}" });
  for (const scene of scenes.filter(s => wanted(s.name))) {
    await page.evaluate(({ map: id, x, y, lord, duel }) => {
      const g = window.__STARBLADE__, w = g.world, p = g.player, map = w._mapOf(id);
      if (w.map.id !== id) w._load(map, map.start);
      Object.assign(p, { x, y, vx: 0, vy: 0, safeX: undefined, invuln: 1e9, hp: p.maxHp, aimAngle: -0.3 });
      Object.assign(g, { camX: x, camY: y });
      Object.assign(w, { card: 0, entryT: 0, wakeHint: 0, talkAt: -1, travel: null, down: 0 });
      w.guide?.skipIntro?.();
      w.screen = () => {}; // 截图只要画面，不要任务卡和小地图
      w.items.hudEl.style.visibility = "hidden";
      g.duelIntro.hide();
      if (!lord) return;
      window.__everyone ??= g.enemies;
      const boss = window.__everyone.find(e => e.type === lord);
      g.enemies = [boss]; // 只留首领，画面干净
      if (duel) { g.duelIntro.met.delete(lord); w._raise(boss); return; }
      g.duelIntro.met.add(lord);
      g.camX += 90;
      Object.assign(boss, { x: x + 210, y: y - 10, alert: true, state: "idle", stateTimer: 0.6 });
    }, scene);
    await page.waitForTimeout(scene.duel ? 900 : 700);
    if (scene.strike) {
      await page.mouse.move(SIZE.width * 0.66, SIZE.height * 0.49);
      await page.mouse.down(); await page.waitForTimeout(70); await page.mouse.up();
    }
    await save(scene.name, 1600);
  }
  console.log(fs.readdirSync(out).map(f => `${f} ${Math.round(fs.statSync(path.join(out, f)).size / 1024)} KB`).join("\n"));
} finally {
  await browser.close();
  server.close();
  fs.rmSync(game, { recursive: true, force: true });
}
