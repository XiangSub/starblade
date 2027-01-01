// V0020 兵器道场检查：八把兵器各五步连招、按提示出招才过关、通关记录并刷新最快用时、入口与界面、零报错。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-weapon-dojo.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const root = new URL("../", import.meta.url).pathname;
const mod = await import("../src/weapon-dojo.js");
const { WEAPON_DOJO_STEPS, DOJO_SAVE_KEY, formatDojoTime, recordDojoTime } = mod;
const { WEAPONS } = await import("../src/weapons.js");
for (const w of WEAPONS) {
  const steps = WEAPON_DOJO_STEPS[w.id];
  assert.ok(Array.isArray(steps) && steps.length === 5, `${w.id} 应有五步连招，实际 ${steps?.length}`);
  assert.equal(new Set(steps.map(s => s.title)).size, 5, `${w.id} 五步标题重复`);
  for (const s of steps) assert.ok(s.title && s.hint && typeof s.setup === "function" && typeof s.check === "function", `${w.id}/${s.id} 步骤定义不完整`);
}
assert.equal(formatDojoTime(12345), "12.35 秒");
assert.equal(formatDojoTime(null), "--.--");
let data = { bestMs: {}, clears: {} };
let r1 = recordDojoTime(data, "katana", 5000);
assert.equal(r1.isNewRecord, true); assert.equal(r1.bestMs, 5000);
let r2 = recordDojoTime(data, "katana", 6200);
assert.equal(r2.isNewRecord, false); assert.equal(r2.bestMs, 5000, "更慢成绩不应覆盖最快纪录"); assert.equal(r2.clears, 2);
let r3 = recordDojoTime(data, "katana", 4100);
assert.equal(r3.isNewRecord, true); assert.equal(r3.bestMs, 4100, "更快成绩应刷新最快纪录"); assert.equal(r3.prevBestMs, 5000);

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14801 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_DOJO__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(350);

  // 入口：星刃工坊 → 兵器道场面板
  await page.click("#btn-armory");
  await page.waitForTimeout(150);
  const armoryHasBtn = await page.evaluate(() => {
    const b = document.getElementById("btn-weapon-dojo"); if (!b) return false;
    b.scrollIntoView({ block: "center" });
    const r = b.getBoundingClientRect();
    return getComputedStyle(b).display !== "none" && r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1;
  });
  assert.equal(armoryHasBtn, true, "星刃工坊里没有可见的兵器道场入口");
  await page.click("#btn-weapon-dojo");
  await page.waitForTimeout(150);
  const menu = await page.evaluate(() => ({
    open: !document.getElementById("weapon-dojo-overlay").classList.contains("hidden"),
    cards: [...document.querySelectorAll(".dojo-weapon-card")].map(c => ({ id: c.dataset.weapon, steps: c.querySelectorAll(".dojo-steps li").length, best: c.querySelector(".dojo-best")?.textContent, btn: !!c.querySelector("[data-dojo-start]") })),
    summary: document.getElementById("dojo-summary")?.textContent,
    closeVisible: (() => { const b = document.getElementById("dojo-close"); b.scrollIntoView({ block: "nearest" }); const r = b.getBoundingClientRect(); return r.width > 0 && r.bottom <= innerHeight; })(),
  }));
  assert.equal(menu.open, true, "兵器道场面板打不开");
  assert.deepEqual(menu.cards.map(c => c.id), [await page.evaluate(() => window.__STARBLADE__.weapon.id)], "道场只列自己手里这把（开局选定的）");
  const cards = await page.evaluate(ids => { const g = window.__STARBLADE__, was = g.weapon.id, out = ids.map(id => { g.selectWeapon(id); window.__STARBLADE_DOJO__._renderOverlay(); const [c] = document.querySelectorAll(".dojo-weapon-card"); return { id: c.dataset.weapon, steps: c.querySelectorAll(".dojo-steps li").length, best: c.querySelector(".dojo-best")?.textContent, btn: !!c.querySelector("[data-dojo-start]") }; }); g.selectWeapon(was); window.__STARBLADE_DOJO__._renderOverlay(); return out; }, WEAPON_IDS);
  assert.deepEqual(cards.map(c => c.id), WEAPON_IDS, "换一把开局，道场就该是那一把的卡");
  for (const c of cards) assert.ok(c.steps === 5 && c.btn && c.best?.includes("尚未通关"), `兵器卡内容异常：${JSON.stringify(c)}`);
  assert.equal(menu.closeVisible, true);
  await page.click("#dojo-close");
  await page.waitForTimeout(100);
  const backToArmory = await page.evaluate(() => !document.getElementById("armory-overlay").classList.contains("hidden") && document.getElementById("weapon-dojo-overlay").classList.contains("hidden"));
  assert.equal(backToArmory, true, "关闭道场未返回星刃工坊");
  // 按钮上写着 (ESC)：按下去只关道场这一层，工坊还开着；再按一次才关工坊
  const layers = () => page.evaluate(() => ["weapon-dojo-overlay", "armory-overlay"].map(id => !document.getElementById(id).classList.contains("hidden")));
  await page.click("#btn-weapon-dojo"); assert.deepEqual(await layers(), [true, false]);
  await page.keyboard.press("Escape"); assert.deepEqual(await layers(), [false, true], "道场按 ESC 没有退回工坊");
  await page.keyboard.press("Escape"); assert.deepEqual(await layers(), [false, false], "退回工坊以后，再按一次 ESC 没有关掉工坊");
  await page.click("#btn-armory");
  await page.click("#btn-armory-close");

  // 逐把兵器完成五步连招
  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, dojo = window.__STARBLADE_DOJO__;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const out = { weapons: {}, errors: [], wrongMoveBlocked: false };
    const slash = async (opts = {}) => {
      const p = g.player;
      p.slashCd = 0;
      if (opts.hold) { g.mouseDown = true; g.lmbDown = true; }
      const ok = g._trySlash();
      if (opts.hold) { g.mouseDown = false; g.lmbDown = false; }
      await sleep(opts.wait ?? 36);
      return ok;
    };
    const checkCard = () => {
      const c = document.getElementById("weapon-dojo-card");
      const r = c.getBoundingClientRect();
      return !c.classList.contains("hidden") && r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1;
    };
    const begin = async id => {
      dojo.startWeapon(id);
      await sleep(80);
      const p = g.player; p.aimAngle = 0;
      return { weapon: g.weapon.id, step: dojo.stepIndex, cardVisible: checkCard() };
    };
    const finishInfo = async id => ({
      completed: dojo.completed, best: dojo.getBest(id), last: dojo.lastResult, stepLen: dojo.steps.length,
      cardText: document.getElementById("weapon-dojo-card")?.textContent?.replace(/\s+/g, " ").trim(),
      saved: JSON.parse(localStorage.getItem("starblade_weapon_dojo_v1") || "{}"),
    });

    // 1) 太刀：先验证错误动作不过关，再走五步（含居合等待与按住留刃）
    out.weapons.katana = { start: await begin("katana") };
    g.events.emit("parry", { player: g.player });
    await sleep(50);
    out.weapons.katana.wrongParryStep = dojo.stepIndex;
    // 当前提示第1段轻斩；故意先打第2段（comboStep=1）不应过关
    g.player.comboStep = 1; g.player.comboReset = 0.68; await slash();
    out.weapons.katana.wrongSlashStep = dojo.stepIndex;
    g.player.comboStep = 0; g.player.comboReset = 0; await slash();
    out.weapons.katana.steps = [dojo.stepIndex];
    await slash(); out.weapons.katana.steps.push(dojo.stepIndex);
    await slash(); out.weapons.katana.steps.push(dojo.stepIndex);
    await sleep(780);
    out.weapons.katana.iaiReady = !!g.player.iaijutsu?.ready;
    await slash(); out.weapons.katana.steps.push(dojo.stepIndex);
    out.weapons.katana.heartbeatBeforeHold = dojo.stepIndex;
    await slash({ hold: true }); out.weapons.katana.steps.push(dojo.stepIndex);
    out.weapons.katana.finish = await finishInfo("katana");

    // 2) 双刃：三连轻斩 → 第4段影钉 → 瞬移补刀
    out.weapons.daggers = { start: await begin("daggers") };
    await slash(); await slash(); await slash();
    out.weapons.daggers.afterThree = dojo.stepIndex;
    await slash(); out.weapons.daggers.afterPin = dojo.stepIndex;
    await slash(); await sleep(60);
    out.weapons.daggers.finish = await finishInfo("daggers");

    // 3) 重镰：横扫二连 → 旋风 → 三敌吸魂 → 扩刃斩
    out.weapons.scythe = { start: await begin("scythe") };
    await slash(); await slash(); await slash();
    out.weapons.scythe.afterWhirl = dojo.stepIndex;
    await slash(); await sleep(80);
    out.weapons.scythe.soulStacks = g.player.scytheSoul?.stacks || 0;
    out.weapons.scythe.afterSoul = dojo.stepIndex;
    await slash(); await sleep(50);
    out.weapons.scythe.finish = await finishInfo("scythe");

    // 4) 星矛：直刺二连 → 重刺 → T 掷矛 → 空手飞踢
    out.weapons.lance = { start: await begin("lance") };
    await slash(); await slash(); await slash();
    out.weapons.lance.afterHeavy = dojo.stepIndex;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyT", bubbles: true }));
    await sleep(90);
    out.weapons.lance.afterThrow = dojo.stepIndex;
    if (g.player.lanceThrow?.state === "held") {
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyT", bubbles: true }));
      await sleep(60);
    }
    await slash({ wait: 60 });
    out.weapons.lance.finish = await finishInfo("lance");

    // 5) 回旋刃：轻掷 → 三环重掷 → 冲刺擦弹 → 接环 → 增幅掷
    out.weapons.chakram = { start: await begin("chakram") };
    await slash();
    await slash();
    out.weapons.chakram.afterHeavy = dojo.stepIndex;
    await sleep(80);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", bubbles: true }));
    await sleep(220);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space", bubbles: true }));
    out.weapons.chakram.extraRings = g.player.chakramMastery?.extraRings || 0;
    out.weapons.chakram.afterGraze = dojo.stepIndex;
    // 等回环返回并被接住
    for (let i = 0; i < 20 && dojo.stepIndex === 3; i++) await sleep(60);
    out.weapons.chakram.caught = !!g.player.chakramMastery?.catchEmpowered;
    out.weapons.chakram.afterCatch = dojo.stepIndex;
    await slash({ wait: 60 });
    out.weapons.chakram.finish = await finishInfo("chakram");

    // 6) 重拳：三连 → 拳劲到 5 格 → 继续命中满 10 引爆
    out.weapons.gauntlets = { start: await begin("gauntlets") };
    await slash(); await slash(); await slash();
    out.weapons.gauntlets.afterHeavy = dojo.stepIndex;
    let iter = 0;
    while (dojo.stepIndex === 3 && iter++ < 8) await slash({ wait: 45 });
    out.weapons.gauntlets.kiAtStep5 = g.player.gauntletFury?.ki || 0;
    out.weapons.gauntlets.afterKi = dojo.stepIndex;
    iter = 0;
    while ((g.player.gauntletFury?.ki || 0) < 10 && iter++ < 10) await slash({ wait: 45 });
    out.weapons.gauntlets.held = !dojo.completed; // 攒满了不会自己放
    g.player.slashSwingTimer = 0; g.weapon.rightClick(g); for (let i = 0; i < 20 && !dojo.completed; i++) await sleep(20);
    out.weapons.gauntlets.finish = await finishInfo("gauntlets");
    out.gauntletsIter = iter;

    // 7) 霜鲸锚：抡 / 甩 / 砸 → 按住左键蓄链 → 长链重砸
    out.weapons.anchor = { start: await begin("anchor") };
    await slash(); await slash(); await slash();
    out.weapons.anchor.afterSlam = dojo.stepIndex;
    g.mouseDown = true; await sleep(520); g.mouseDown = false; await sleep(60);
    out.weapons.anchor.stretch = +(g.player.anchorState?.stretch || 0).toFixed(2);
    out.weapons.anchor.afterStretch = dojo.stepIndex;
    await slash({ wait: 60 });
    out.weapons.anchor.anchorChain = g.lastAnchorAttack?.chainLen || 0;
    out.weapons.anchor.finish = await finishInfo("anchor");

    // 8) 冰弦弓：拉弓松弦 → 满弦更快 → 完美箭 → 完美穿透二连 → 完美穿透三连
    out.weapons.bow = { start: await begin("bow") };
    const aimBow = async () => {
      const p = g.player;
      g.camX = p.x; g.camY = p.y;
      const sc = g.camScale || 1;
      g.mouseX = g.viewW * 0.5 + 220 * sc; g.mouseY = g.viewH * 0.5;
      await sleep(32);
      p.aimAngle = 0;
      await sleep(16);
    };
    const bowShot = async drawTime => {
      const p = g.player;
      await aimBow();
      p.aimAngle = 0;
      g.weapon.onPrimaryDown(g);
      p.bowState.drawTime = drawTime;
      g.lmbDown = false; g.mouseDown = false;
      const shot = g.weapon.onPrimaryUp(g);
      await sleep(38);
      return shot;
    };
    await aimBow();
    const bowEarlyShot = await bowShot(0.35);
    out.weapons.bow.early = { perfect: bowEarlyShot?.perfect, ratio: bowEarlyShot?.ratio, damage: bowEarlyShot?.damage, speed: bowEarlyShot?.speed };
    out.weapons.bow.afterEarly = dojo.stepIndex;
    await aimBow();
    const bowFullShot = await bowShot(0.86);
    out.weapons.bow.full = { perfect: bowFullShot?.perfect, ratio: bowFullShot?.ratio, damage: bowFullShot?.damage, speed: bowFullShot?.speed };
    out.weapons.bow.afterFull = dojo.stepIndex;
    await aimBow();
    const bowPerfectShot = await bowShot(0.86);
    out.weapons.bow.perfect = { perfect: bowPerfectShot?.perfect, damage: bowPerfectShot?.damage, damageMult: bowPerfectShot?.damageMult, pierce: bowPerfectShot?.pierce };
    await sleep(80);
    await aimBow();
    await bowShot(0.86);
    for (let i = 0; i < 70 && dojo.stepIndex < 4; i++) await sleep(35);
    out.weapons.bow.afterPierce2 = dojo.stepIndex;
    await aimBow();
    await bowShot(0.86);
    for (let i = 0; i < 80 && !dojo.completed; i++) await sleep(35);
    out.weapons.bow.hitCount = g.lastBowShot?.arrow?.hitSet?.size || 0;
    out.weapons.bow.finish = await finishInfo("bow");

    // 完成后点「换把兵器」：返回标题并打开道场面板，显示 8/8 最快记录
    document.getElementById("dojo-menu")?.click();
    await sleep(150);
    out.finalMenu = {
      open: !document.getElementById("weapon-dojo-overlay").classList.contains("hidden"),
      summary: document.getElementById("dojo-summary")?.textContent,
      bests: [...document.querySelectorAll(".dojo-best")].map(e => e.textContent),
      mode: g.mode,
      restoredWeapon: g.meta?.data?.selectedWeapon,
      cardHidden: document.getElementById("weapon-dojo-card").classList.contains("hidden"),
    };
    return out;
  });

  assert.equal(result.weapons.katana.wrongParryStep, 0, "错误动作（弹反）不应让第 1 步过关");
  assert.equal(result.weapons.katana.wrongSlashStep, 0, "没按提示打出对应段位不应过关");
  assert.deepEqual(result.weapons.katana.steps, [1, 2, 3, 4, 5], "太刀五步推进异常");
  assert.equal(result.weapons.katana.iaiReady, true, "等待 0.6 秒未进入居合就绪");
  assert.equal(result.weapons.katana.finish.completed, true, "太刀未通关");
  for (const id of ["katana", "daggers", "scythe", "lance", "chakram", "gauntlets", "anchor", "bow"]) {
    const w = result.weapons[id];
    assert.equal(w.start.weapon, id, `${id} 道场未切换到对应兵器`);
    assert.equal(w.start.step, 0);
    assert.equal(w.start.cardVisible, true, `${id} 道场提示卡不在视口内`);
    assert.equal(w.finish.completed, true, `${id} 未完成五步 ${JSON.stringify(id === "bow" ? w : {})}`);
    assert.equal(w.finish.stepLen, 5);
    assert.ok(w.finish.best > 0 && w.finish.last?.bestMs === w.finish.best, `${id} 未记录最快用时：${JSON.stringify(w.finish)}`);
    assert.ok(w.finish.saved?.bestMs?.[id] === w.finish.best, `${id} 最快用时未写入 localStorage`);
    assert.ok(w.finish.cardText?.includes("五步连招通关") && w.finish.cardText?.includes("本次用时"), `${id} 通关卡片异常`);
  }
  assert.equal(result.weapons.daggers.afterThree, 3);
  assert.equal(result.weapons.daggers.afterPin, 4, "双刃影钉步骤未推进");
  assert.equal(result.weapons.scythe.soulStacks >= 1, true, "重镰旋风命中三敌未触发吸魂");
  assert.equal(result.weapons.scythe.afterSoul, 4, "重镰吸魂步骤未推进");
  assert.equal(result.weapons.lance.afterHeavy, 3);
  assert.equal(result.weapons.lance.afterThrow, 4, "星矛按 T 投掷未过关");
  assert.equal(result.weapons.chakram.afterHeavy, 2);
  assert.ok(result.weapons.chakram.extraRings >= 1, `回旋刃擦弹未增环：${result.weapons.chakram.extraRings}`);
  assert.ok(result.weapons.chakram.afterGraze >= 3, `回旋刃擦弹步骤未推进：${result.weapons.chakram.afterGraze}`);
  assert.equal(result.weapons.chakram.caught, true, "回旋刃未接住返回环");
  assert.equal(result.weapons.chakram.afterCatch, 4, "回旋刃接环步骤未推进");
  assert.equal(result.weapons.gauntlets.afterHeavy, 3);
  assert.equal(result.weapons.gauntlets.afterKi, 4, "重拳拳劲到 5 格未推进");
  assert.equal(result.weapons.gauntlets.held, true, "拳劲攒满自己放掉了");
  assert.equal(result.weapons.anchor.afterSlam, 3, "霜鲸锚三段未推进");
  assert.ok(result.weapons.anchor.stretch >= 0.45, `霜鲸锚按住左键未蓄链：${result.weapons.anchor.stretch}`);
  assert.equal(result.weapons.anchor.afterStretch, 4, "霜鲸锚蓄链步骤未推进");
  assert.ok(result.weapons.anchor.anchorChain >= 1.8, `长链重砸链长不足：${result.weapons.anchor.anchorChain}`);
  assert.equal(result.weapons.bow.afterEarly, 1, "冰弦弓拉弓松弦未推进");
  assert.equal(result.weapons.bow.afterFull, 2, "冰弦弓满弦步骤未推进");
  assert.equal(result.weapons.bow.early?.perfect, false, "未拉满不应是完美箭");
  assert.ok(result.weapons.bow.full?.ratio >= 0.8, "满弦比例异常");
  assert.equal(result.weapons.bow.perfect?.perfect, true, "拉满瞬间松手未触发完美箭");
  assert.equal(result.weapons.bow.perfect?.pierce, true, "完美箭应穿透");
  assert.ok(result.weapons.bow.perfect?.damage >= result.weapons.bow.full?.damage, "完美箭伤害未翻倍");
  assert.equal(result.weapons.bow.afterPierce2, 4, "完美箭一箭双雕未推进");
  assert.equal(result.weapons.bow.finish.completed, true, "冰弦弓未完成五步");
  assert.ok(result.weapons.bow.hitCount >= 3, `完美箭未穿透 3 个木桩：${result.weapons.bow.hitCount}`);
  assert.ok(result.finalMenu.open, "完成后换把兵器未打开道场面板");
  assert.equal(result.finalMenu.summary, "1 / 1 已通关", "道场通关进度未汇总"); // 只算自己手里这把
  assert.ok(result.finalMenu.bests.filter(t => t.includes("最快")).length === 1, `道场最快用时未显示：${result.finalMenu.bests}`);
  assert.equal(result.finalMenu.mode, "title", "换把兵器后应返回标题");
  assert.equal(result.finalMenu.cardHidden, true, "结束后提示卡未隐藏");

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    weapons: WEAPONS.length, stepsPerWeapon: 5,
    anchor: { stretch: result.weapons.anchor.stretch, chainLen: result.weapons.anchor.anchorChain },
    wrongMoveBlocked: { parry: result.weapons.katana.wrongParryStep, wrongSlash: result.weapons.katana.wrongSlashStep },
    clears: Object.fromEntries(["katana", "daggers", "scythe", "lance", "chakram", "gauntlets", "anchor", "bow"].map(id => [id, { ms: result.weapons[id].finish.best, clears: result.weapons[id].finish.last.clears }])),
    bow: { early: result.weapons.bow.early, full: result.weapons.bow.full, perfect: result.weapons.bow.perfect, hitCount: result.weapons.bow.hitCount },
    chakram: { extraRings: result.weapons.chakram.extraRings, caught: result.weapons.chakram.caught },
    finalMenu: result.finalMenu,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0020 兵器道场检查通过");
} finally {
  await browser?.close();
  server.kill();
}
