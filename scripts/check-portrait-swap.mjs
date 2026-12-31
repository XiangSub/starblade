// 网慢的时候换立绘：新的没下载好之前不能挂着上一个人的脸；首领的立绘进图后提前下载；断过网，下次出场要能补上
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-portrait-swap.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS, SLOW = 900;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [], asked = [];
let offline = "";
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(60000);
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/assets/portraits/*.png", async route => {
    const file = route.request().url().split("/").pop(); asked.push(file);
    if (file === offline) return route.abort();
    await new Promise(resolve => setTimeout(resolve, SLOW));
    return route.continue();
  });
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__ && document.getElementById("title-hero-img").complete);
  // 每一帧都看：露着的立绘必须已经下载好。正在下载又露着，露的就是上一个人
  await page.evaluate(() => {
    window.wrong = [];
    const look = () => {
      for (const id of ["title-hero-img", "armory-hero-img", "duel-hero-img", "duel-foe-img"]) {
        const img = document.getElementById(id), src = img?.getAttribute("src");
        if (src && !img.complete && getComputedStyle(img).visibility === "visible") window.wrong.push(`${id} 还在下载 ${src} 就露着旧图`);
      }
      requestAnimationFrame(look);
    };
    look();
  });
  const face = id => page.evaluate(id => { const img = document.getElementById(id); return { file: (img.getAttribute("src") || "").split("/").pop(), shown: getComputedStyle(img).visibility === "visible" && img.naturalWidth > 0 }; }, id);
  const settled = id => page.waitForFunction(id => { const img = document.getElementById(id); return img.style.visibility === "" && img.naturalWidth > 0; }, id);

  // 选人页换角色、换兵器
  await page.click("#btn-armory"); await settled("armory-hero-img");
  await page.click('#char-picker [data-char="shura"]'); await page.click('#weapon-picker [data-weapon="hammer"]');
  assert.equal((await face("armory-hero-img")).shown, false, "新立绘还在下载，旧的没有收起来"); await settled("armory-hero-img"); assert.match((await face("armory-hero-img")).file, /^hero-shura-hammer/);
  await page.click("#btn-armory-close");

  // 进城以后，没照面就先下载刽子手的立绘
  await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map); await page.evaluate(() => { window.__STARBLADE__.world.streetEvents.update = () => {}; });
  for (let i = 0; i < 100 && !asked.includes("lord-lord_harbor.png"); i++) await page.waitForTimeout(100);
  assert.ok(asked.includes("lord-lord_harbor.png"), "没有提前下载首领的立绘");
  await page.waitForFunction(() => window.__STARBLADE_DUEL__.warmed.get("assets/portraits/lord-lord_harbor.png")?.complete);

  // 街头切磋完，马上碰到别的对手：慢的那张没好之前空着，不挂上一个人
  const meet = (kind, id) => page.evaluate(([kind, id]) => window.__STARBLADE_DUEL__.showFor(kind, id, {}, { duration: 9000 }).name, [kind, id]);
  await meet("street", "street_bounty"); await settled("duel-foe-img");
  assert.equal(await meet("temple", "temple_twin"), "双剑"); assert.deepEqual(await face("duel-foe-img"), { file: "duel-temple_twin.png", shown: false });
  if (shots) await page.screenshot({ path: `${shots}/立绘-还在下载.png` });
  await settled("duel-foe-img");
  // 提前下载过的，一出场就在
  await meet("lord", "lord_harbor"); await page.waitForTimeout(250); assert.deepEqual(await face("duel-foe-img"), { file: "lord-lord_harbor.png", shown: true });
  if (shots) await page.screenshot({ path: `${shots}/立绘-提前下载好.png` });

  // 下载失败：空着，不出现破图；网好了再出场就有
  offline = "duel-temple_shadow.png"; await meet("temple", "temple_shadow"); await page.waitForFunction(() => !document.getElementById("duel-foe-img").hasAttribute("src"));
  assert.equal((await face("duel-foe-img")).shown, false);
  offline = ""; await meet("temple", "temple_shadow"); await settled("duel-foe-img"); assert.deepEqual(await face("duel-foe-img"), { file: "duel-temple_shadow.png", shown: true });

  assert.deepEqual([...new Set(await page.evaluate(() => window.wrong))], []);
  assert.deepEqual(errors, []);
  console.log("PASS 网慢时换立绘不挂旧脸，首领立绘提前下载，断网后能补上");
} finally { await browser.close(); server.close(); }
