// 街上的试炼门：新玩家碰不到；第一章做完才亮，走近时说一次它是什么；按 G 先开面板，不会直接被扔进别的模式；从城里进，打完回城里。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-trial-street.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
const errors = [];
async function open(save) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(40000);
  page.on("pageerror", e => errors.push(e.message));
  if (save) await page.addInitScript(value => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", value); }, JSON.stringify(save));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__ && window.__STARBLADE_TRIAL_GATE__ !== undefined || window.__STARBLADE__);
  return page;
}
// 站到一个地方，让游戏自己走几步，再按一次 G
const pressAt = (page, name) => page.evaluate(async name => {
  const g = window.__STARBLADE__, w = g.world, at = (await import("/src/world/trial-gate.js"))[name], step = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
  g.enemies = []; Object.assign(g.player, { x: at.x, y: at.y + 34, vx: 0, vy: 0, invuln: 1e9, safeX: undefined }); w.guide.skipIntro?.(); step(12);
  const prompt = document.getElementById("sbtg-prompt").classList.contains("show");
  window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyG", key: "g", bubbles: true })); if (g.world) step(4);
  return { prompt, panel: w.trialGate.open, inCity: g.world?.map?.id === "city", trial: g.trial?.id || g.runMode || null };
}, name);
try {
  // 1) 新玩家：学完教学，还没有钥匙
  let page = await open({ lesson: "done", introSeen: true, known: [] });
  await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.trialGate);
  for (const name of ["RETRO_TERMINAL_POS", "TRIAL_GATE_POS"]) {
    const r = await pressAt(page, name);
    assert.deepEqual([r.prompt, r.panel, r.inCity], [false, false, true], `新玩家在 ${name} 按 G：${JSON.stringify(r)}`);
  }
  // 拿到第一把钥匙还不亮；第一章做完才亮起来，走近时说一声
  await page.evaluate(() => { const g = window.__STARBLADE__; g.world.save.keys = ["harbor"]; });
  assert.deepEqual(await pressAt(page, "TRIAL_GATE_POS").then(o => [o.prompt, o.panel]), [false, false], "第一章还没做完，门就亮了");
  await page.evaluate(() => { const w = window.__STARBLADE__.world; Object.assign(w.save, { ch1Done: true, ch1Step: 16, known: ["items", "secrets", "ironGates", "quests", "gates", "magnet", "rematch", "phases", "sideTools", "grapple"] }); });
  let r = await pressAt(page, "RETRO_TERMINAL_POS");
  assert.equal(r.inCity, true, "街上不该再有直接开打的怀旧终端");
  await page.evaluate(() => { const w = window.__STARBLADE__.world; w.trialGate.toggle(false); w.lesson.hide(); }); // 终端挨着存档点，刚才那一下 G 是去练招了
  r = await pressAt(page, "TRIAL_GATE_POS");
  assert.deepEqual([r.prompt, r.panel, r.inCity], [true, true, true], `门亮了以后按 G 应该先开面板：${JSON.stringify(r)}`);
  const told = await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world, loop = g._loop; g._loop = () => {}; w.trialGate.toggle(false); Object.assign(g.player, { x: g.player.x + 150, vx: 0, vy: 0, safeX: undefined }); w.streetEvents.update = () => {}; let card = null; for (let i = 0; i < 60 * 20 && !card; i++) { g.enemies = []; g._stepPlaying(1 / 60); card = w.news.card && { name: w.news.card.name, text: w.news.card.text }; } g._loop = loop; w.trialGate.toggle(true); return card; });
  assert.ok(/试炼门/.test(told?.name) && /不影响主线/.test(told.text), `门亮了没有告诉玩家：${JSON.stringify(told)}`);
  assert.ok(await page.isVisible("#sbtg-retro-launch"), "面板里要还能进怀旧终端");

  // 2) 从城里进去，打完回城里
  await page.click('[data-trial-mode="campaign"]'); await page.waitForFunction(() => !window.__STARBLADE__.world && window.__STARBLADE__.mode === "playing");
  assert.match(await page.textContent("#btn-home-pause"), /裂渊城/, "暂停里的返回没有写回裂渊城");
  assert.match(await page.textContent("#btn-end-home"), /裂渊城/, "结算里的返回没有写回裂渊城");
  await page.evaluate(() => window.__STARBLADE__.returnToTitle());
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city" && window.__STARBLADE__.mode === "playing");
  assert.ok(await page.evaluate(() => document.getElementById("title-overlay").classList.contains("hidden")), "回城以后标题页还盖着");
  assert.deepEqual(await page.evaluate(() => window.__STARBLADE__.world.save.keys), ["harbor"], "进度丢了");
  // 从城里打完点「去星刃工坊」，要真的到工坊
  await page.evaluate(() => { const g = window.__STARBLADE__; g.world.trialGate.launchMode("campaign"); document.getElementById("btn-end-armory").click(); }); await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => [window.__STARBLADE__.mode, !!window.__STARBLADE__.world, document.getElementById("armory-overlay").classList.contains("hidden")]), ["title", false, false], "点了去工坊却没到工坊");
  await page.evaluate(() => document.getElementById("armory-overlay").classList.add("hidden")); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city");
  // 之后从城里正常回标题，不会又被拉回来
  await page.evaluate(() => window.__STARBLADE__.returnToTitle()); await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => [window.__STARBLADE__.mode, !!window.__STARBLADE__.world, document.getElementById("btn-end-home").textContent.includes("标题")]), ["title", false, true]);

  // 3) 从标题页进去，打完回标题页
  await page.click("#btn-trial-gate"); await page.click('[data-trial-mode="campaign"]'); await page.waitForFunction(() => window.__STARBLADE__.mode === "playing");
  assert.match(await page.textContent("#btn-end-home"), /标题/);
  await page.evaluate(() => window.__STARBLADE__.returnToTitle()); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__STARBLADE__.mode), "title");
  assert.deepEqual(errors, []);
  console.log("试炼门检查通过：新玩家碰不到，第一章做完后亮起并说明，先开面板，从哪来回哪去");
} finally { await browser.close(); server.close(); }
