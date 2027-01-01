// 存档卡上的地区小图：用游戏自己的画面拍，一处一张，存到 assets/places。
// 大改了哪张地图的画面、加了新地方，重新跑一次：
//   NODE_PATH=/tmp/starblade-qa/node_modules node scripts/build-place-shots.mjs   （ONLY=harbor,metro 只拍几张，OUT=目录 先试看）
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { TRACKED_MAPS } from "../src/world/map-usage.js";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = path.resolve(import.meta.dirname, ".."), OUT = path.resolve(process.env.OUT || path.join(ROOT, "assets/places")), only = process.env.ONLY?.split(",");
const SIZE = { width: 440, height: 230 }, QUALITY = 0.8;
const LIFT = 1.4; // 街面本来就暗，缩成小图要提亮一点才认得出是哪里
// 镜头中心和看得到多宽（世界坐标）。挑那个地方最好认的一处：招牌、存档点、地标。
// 主角平时站在入口，免得盖在头上的大东西变淡；雷电塔林只有主角身边是亮的，写 "here" 让主角站到镜头里
const VIEWS = {
  harbor: [1010, 1660, 950], market: [2420, 1690, 1000], forge: [2850, 560, 1040], ice: [690, 540, 1040], core: [1775, 585, 1290],
  metro: [290, 1060, 860], wreck: [2000, 1010, 1150], garden: [2010, 960, 1150], park: [1880, 900, 950], temple: [1130, 1090, 1150],
  prison: [1760, 1100, 1050], clock: [1936, 800, 1200], mirror: [1600, 1080, 1250], power: [2000, 1150, 1150, "here"], beast: [2240, 1120, 1150],
  library: [1760, 1100, 1050], airship: [3060, 660, 1150], bellwell: [1760, 960, 1000], inkhall: [1760, 1200, 1000], lantern: [600, 700, 950],
};

// ---------- 在游戏页面里运行 ----------
function shoot({ id, view: [x, y, wide, stand], size, quality, lift }) {
  const g = window.__STARBLADE__, w = g.world, map = w._mapOf(w._mapOf(id) ? id : "city");
  if (w.map !== map) w._load(map, map.start);
  g.enemies = []; g.time = 3; // 只留地方本身：没有怪、没有主角、没有任务指引和界面
  Object.assign(g.player, stand === "here" ? { x, y } : { x: map.start.x, y: map.start.y });
  Object.assign(g, { camX: x, camY: y, camScale: g.viewW / wide });
  g._render();
  const picture = Object.assign(document.createElement("canvas"), size), c = picture.getContext("2d");
  c.imageSmoothingQuality = "high"; c.filter = `brightness(${lift})`;
  c.drawImage(g.canvas, 0, 0, size.width, size.height);
  return picture.toDataURL("image/webp", quality).split(",")[1];
}
function clearStage() {
  const g = window.__STARBLADE__, w = g.world, nothing = () => {};
  g._loop = nothing; g._drawPlayer = nothing; g.prompts.draw = nothing; w.screen = nothing; w.guide.drawBelow = nothing;
  window.__STARBLADE_COMPANION__.draw = nothing;
  for (const name of ["fillText", "strokeText"]) { // 名牌上的小字缩小以后只剩一排白点
    const draw = CanvasRenderingContext2D.prototype[name];
    CanvasRenderingContext2D.prototype[name] = function (...args) { if (parseFloat(this.font.match(/([\d.]+)px/)?.[1]) >= 18) draw.apply(this, args); };
  }
}

// ---------- 在 Node 里运行 ----------
const missing = TRACKED_MAPS.filter(({ id }) => !VIEWS[id]);
if (missing.length) throw Error(`还没定镜头：${missing.map(o => o.name).join("、")}，先写进 VIEWS`);
const server = createStaticServer(ROOT); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
try {
  const page = await browser.newPage({ viewport: { width: SIZE.width * 3, height: SIZE.height * 3 } });
  page.on("pageerror", error => { throw error; });
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", ch1Plan: 2, ch1Done: true, met: true, keys: ["harbor", "market", "forge", "ice"], seals: ["metro"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map); await page.waitForTimeout(300);
  await page.evaluate(clearStage);
  fs.mkdirSync(OUT, { recursive: true });
  let total = 0;
  for (const { id, name } of TRACKED_MAPS.filter(o => !only || only.includes(o.id))) {
    const bytes = Buffer.from(await page.evaluate(shoot, { id, view: VIEWS[id], size: SIZE, quality: QUALITY, lift: LIFT }), "base64");
    fs.writeFileSync(path.join(OUT, `${id}.webp`), bytes); total += bytes.length;
    console.log(`${name} ${(bytes.length / 1024).toFixed(1)} KB`);
  }
  console.log(`一共 ${Math.round(total / 1024)} KB，写到 ${OUT}`);
} finally { await browser.close(); server.close(); }
