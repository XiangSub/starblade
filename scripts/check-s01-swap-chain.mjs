// V0019 换刃连携检查：V / 滚轮和背后那把互换、换刃斩、继承前一把连段数、同一把兵器 5 秒内不重复触发、换刃本身仍生效。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-swap-chain.mjs
import { enterCity } from "./enter-city.mjs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const S = await import("../src/swap-chain.js");
const W = await import("../src/weapons.js");
assert.equal(S.SWAP_CHAIN_COOLDOWN, 5.0, "冷却必须是 5 秒");
assert.equal(S.SWAP_CHAIN_RANGE_MULT, 1.25);
assert.equal(S.SWAP_CHAIN_DAMAGE_MULT, 1.18);
assert.equal(S.nextWeapon(W.WEAPONS, "katana", 1).id, "daggers");
assert.equal(S.nextWeapon(W.WEAPONS, "katana", -1).id, W.WEAPONS.at(-1).id);
assert.equal(S.nextWeapon(W.WEAPONS, "anchor", 1).id, "bow");
assert.equal(S.nextWeapon(W.WEAPONS, W.WEAPONS.at(-1).id, 1).id, "katana");
assert.equal(S.cooldownLeft({}, "katana", 10), 0);
assert.equal(S.cooldownLeft({ katana: 10 }, "katana", 12.5), 2.5);
assert.equal(S.cooldownLeft({ katana: 10 }, "katana", 15.1), 0);
assert.equal(S.inheritComboStep(2, 0.68, 3), 2);
assert.equal(S.inheritComboStep(2, 0, 3), 0, "上一把连段已断时不继承");
assert.equal(S.inheritComboStep(3, 0.68, 3), 0, "新兵器连段长度不同时取模");
assert.equal(S.inheritComboStep(3, 0.68, 4), 3);

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14811 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_HOTSWAP__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; window.__STARBLADE__.selectDifficulty("shura"); }); // 只有一刀修罗能带两把
  await page.waitForTimeout(350);
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(250);

  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player;
    const { WEAPONS } = await import("/src/weapons.js");
    const { createEnemy } = await import("/src/enemies.js");
    (w.guide.skipIntro(), w.lesson.finish()); p.invuln = 1e9; p.x = 1000; p.y = 1900; p.vx = p.vy = 0; p.aimAngle = 0;
    g.enemies = [];
    const out = { cooldownConst: 5.0, steps: [] };
    const pair = (a, b) => { g.selectWeapon(a); g.meta.setWeapon(a, b); }; // 手里 a，背后 b
    // 清空冷却与连段，先用太刀打两刀进入连段第 2 段（comboStep=2）
    pair("katana", "daggers"); p.comboStep = 0; p.comboReset = 0; p.slashCd = 0; p.swapChainCd = {}; g.swapChainLog = []; g.lastSwapSlash = null; g.time = 10;
    p.slashCd = 0; g._trySlash();
    p.slashCd = 0; g._trySlash();
    const beforeStep = p.comboStep, beforeReset = p.comboReset;
    g.combo = 7;
    // 前方假人：验证换刃斩真的打出去并造成伤害
    const dummy = createEnemy("rusher", p.x + 62, p.y, 1, {});
    dummy.hp = 5000; dummy.maxHp = 5000; dummy.knockImmune = true; dummy.armor = false; dummy.x = p.x + 62; dummy.y = p.y;
    g.enemies = [dummy];
    const hpBefore = dummy.hp;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", bubbles: true }));
    const dag = WEAPONS.find(x => x.id === "daggers");
    out.first = {
      beforeStep, beforeReset, weapon: g.weapon.id, logLen: g.swapChainLog.length,
      entry: g.swapChainLog.at(-1), lastSwapSlash: g.lastSwapSlash,
      comboNow: g.combo, hpBefore, hpAfter: dummy.hp,
      expectedRange: dag.baseRange * 1.25 * p.rangeMult,
      comboStepAfter: p.comboStep, comboReset: p.comboReset,
    };
    // 同一把 5 秒内不重复触发：10s 切到重镰触发（重镰进入冷却）；立刻切回双刃（双刃 10s 刚触发过）应被冷却拦下
    g.time = 10.0; pair("daggers", "scythe");
    const e1 = g.hotSwapWeapon(1);
    g.time = 10.0;
    const e2 = g.hotSwapWeapon(-1);
    const e2Weapon = g.weapon.id, e2Step = p.comboStep;
    const lastSlashAtSuppress = g.lastSwapSlash?.to;
    // 4.9 秒内切到重镰：仍冷却；5.1 秒再切：可以触发
    g.time = 14.9;
    const e3 = g.hotSwapWeapon(1);
    g.time = 15.1;
    const e4 = g.hotSwapWeapon(-1);
    g.time = 15.2;
    const e5 = g.hotSwapWeapon(1);
    out.cd = {
      e1: { to: e1.to, triggered: e1.triggered, inherited: e1.inheritedCombo, step: e1.slashStep },
      e2: { to: e2.to, triggered: e2.triggered, reason: e2.reason, cdLeft: e2.cooldownLeft, weapon: e2Weapon, comboStep: e2Step },
      e3: { to: e3.to, triggered: e3.triggered, reason: e3.reason, cdLeft: e3.cooldownLeft },
      e4: { to: e4.to, triggered: e4.triggered, reason: e4.reason, step: e4.slashStep },
      e5: { to: e5.to, triggered: e5.triggered, reason: e5.reason, step: e5.slashStep },
      lastSlashAtSuppress,
    };
    // 滚轮切换：正向 / 反向都触发
    g.enemies = [dummy]; dummy.alert = true; w.busyNearby = true; pair("scythe", "lance"); g.time = 30; p.comboReset = 0; p.comboStep = 0; p.slashCd = 0;
    window.dispatchEvent(new WheelEvent("wheel", { deltaY: 120, bubbles: true }));
    const wheel1 = { weapon: g.weapon.id, entry: g.swapChainLog.at(-1) };
    g.time = 31; p.slashCd = 0;
    window.dispatchEvent(new WheelEvent("wheel", { deltaY: -120, bubbles: true }));
    const wheel2 = { weapon: g.weapon.id, entry: g.swapChainLog.at(-1) };
    out.wheel = { wheel1: { weapon: wheel1.weapon, to: wheel1.entry?.to, triggered: wheel1.entry?.triggered, reason: wheel1.entry?.reason }, wheel2: { weapon: wheel2.weapon, to: wheel2.entry?.to, triggered: wheel2.entry?.triggered, reason: wheel2.entry?.reason } };
    // 跨兵器连段继承：太刀第 1 段 → 切换双刃（4 段）继承第 1 段并在第 2 段出手
    g.selectWeapon("katana"); p.comboStep = 0; p.comboReset = 0; p.slashCd = 0; p.swapChainCd = {}; g.swapChainLog = []; g.time = 50; g.meta.setWeapon("katana", "daggers");
    p.slashCd = 0; g._trySlash(); // step 0, 下一段 1
    const prevStep = p.comboStep;
    g.hotSwapWeapon(1);
    out.inherit = { prevStep, weapon: g.weapon.id, entry: g.swapChainLog.at(-1), comboStepNow: p.comboStep };
    return out;
  });
  assert.equal(r.first.weapon, "daggers", "按 V 未切换到下一把兵器");
  assert.equal(r.first.beforeStep, 2);
  assert.ok(r.first.beforeReset > 0, "连段计时未生效");
  assert.equal(r.first.logLen, 1);
  assert.equal(r.first.entry.from, "katana"); assert.equal(r.first.entry.to, "daggers");
  assert.equal(r.first.entry.triggered, true, "按 V 未触发换刃斩");
  assert.equal(r.first.entry.inheritedCombo, 2, "未记录继承的连段数");
  assert.equal(r.first.entry.slashStep, 2, "换刃斩使用了错误段位");
  assert.equal(r.first.entry.isHeavy, false);
  assert.equal(r.first.comboStepAfter, 3, "双刃 4 段连段应从第 2 段推进到第 3 段");
  assert.ok(r.first.comboReset > 0, "换刃斩后连段计时未续上");
  assert.equal(r.first.entry.savedHitCombo, 7, "换刃前命中连击数未记录");
  assert.ok(r.first.comboNow >= 7, `命中连击数被换刃重置：${r.first.comboNow}`);
  assert.ok(Math.abs(r.first.lastSwapSlash.range - r.first.expectedRange) < 1.5, `换刃斩范围未加成：${r.first.lastSwapSlash.range} vs ${r.first.expectedRange}`);
  assert.ok(r.first.lastSwapSlash.inheritedCombo === 2 && r.first.lastSwapSlash.slashStep === 2);
  assert.ok(r.first.hpAfter < r.first.hpBefore, "换刃斩没有打中前方敌人");
  assert.equal(r.cd.e1.to, "scythe"); assert.equal(r.cd.e1.triggered, true, "重镰首次应触发换刃斩");
  assert.equal(r.cd.e1.step, 0, "跨兵器 3 段模 3 得 0");
  assert.equal(r.cd.e2.to, "daggers"); assert.equal(r.cd.e2.triggered, false, "双刃 5 秒内不应再次触发");
  assert.equal(r.cd.e2.reason, "cooldown");
  assert.ok(r.cd.e2.cdLeft > 4.9 && r.cd.e2.cdLeft <= 5.01, `双刃冷却剩余异常：${r.cd.e2.cdLeft}`);
  assert.equal(r.cd.e2.weapon, "daggers", "冷却中切换本身仍应生效");
  assert.equal(r.cd.e2.comboStep, 0, "冷却中普通换刃应重置连段");
  assert.equal(r.cd.lastSlashAtSuppress, "scythe", "冷却拦下时不应覆盖上次换刃斩记录");
  assert.equal(r.cd.e3.to, "scythe"); assert.equal(r.cd.e3.triggered, false, "4.9 秒仍应冷却");
  assert.equal(r.cd.e3.reason, "cooldown"); assert.ok(r.cd.e3.cdLeft > 0);
  assert.equal(r.cd.e4.to, "daggers"); assert.equal(r.cd.e4.triggered, true, "超过 5 秒应重新触发（双刃）");
  assert.equal(r.cd.e4.reason, "ok");
  assert.equal(r.cd.e5.to, "scythe"); assert.equal(r.cd.e5.triggered, true, "超过 5 秒应重新触发（重镰）");
  assert.equal(r.cd.e5.reason, "ok");
  assert.equal(r.wheel.wheel1.weapon, "lance", "滚轮正向未切换");
  assert.equal(r.wheel.wheel1.triggered, true, "滚轮正向未触发换刃斩");
  assert.equal(r.wheel.wheel2.weapon, "scythe", "滚轮反向未切换");
  assert.equal(r.wheel.wheel2.triggered, true, "滚轮反向未触发换刃斩");
  assert.equal(r.inherit.prevStep, 1);
  assert.equal(r.inherit.weapon, "daggers");
  assert.equal(r.inherit.entry.inheritedCombo, 1);
  assert.equal(r.inherit.entry.slashStep, 1, "双刃换刃斩应继承太刀第 1 段");
  assert.equal(r.inherit.comboStepNow, 2);
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    cooldownConst: r.cooldownConst,
    vKey: { weapon: r.first.weapon, inherited: r.first.entry.inheritedCombo, slashStep: r.first.entry.slashStep, range: r.first.lastSwapSlash.range, damage: r.first.hpBefore - r.first.hpAfter, hitComboPreserved: r.first.entry.savedHitComboAfter },
    cooldown: { first: r.cd.e1, suppressed: r.cd.e2, stillCooling: r.cd.e3, expired: r.cd.e4 },
    wheel: r.wheel,
    inheritAcrossWeapons: r.inherit,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0019 换刃连携检查通过");
} finally {
  await browser?.close();
  server.kill();
}
