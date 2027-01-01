// V0101 体温槽：寒区/冻气下降 → 归零冻结 1.0 秒（禁移动攻击）→ 破冰回温 + 攻击/击杀回温 + V0177 联动 + 双 1280x720 实机截图验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  createBodyTempState,
  stepBodyTemp,
  applyFrostChill,
  warmBodyTemp,
  BODY_TEMP_FREEZE_SEC,
  BODY_TEMP_THAW_RECOVERY,
} from "../src/body-temp.js";

// 1. 纯体温状态机验证
const st = createBodyTempState(100);
// 寒区停留 4 秒体温应下降
for (let i = 0; i < 40; i++) stepBodyTemp(st, 0.1, { inColdZone: true, onIceOrCryo: false });
assert.ok(st.temp < 75 && st.temp > 60, `寒区 4s 后体温应降至 ~70%，实际 ${st.temp}`);
// 攻击与击杀回温
const wHit = warmBodyTemp(st, 6.5, "hit");
const wKill = warmBodyTemp(st, 18, "kill");
assert.ok(wHit.gained > 0 && wKill.gained > 0 && st.temp > 90, "攻击和击杀必须有效回温");
// 挨冻气直降归零 -> 冻结严格 1.0 秒！
const chillRes = applyFrostChill(st, 120);
assert.equal(chillRes.frozenNow, true);
assert.equal(st.frozen, true);
assert.equal(st.freezeTimer, BODY_TEMP_FREEZE_SEC);
assert.equal(st.temp, 0);
// 推进 0.5s 仍在冻结，再推进 0.55s 破冰回温至 BODY_TEMP_THAW_RECOVERY
for (let i = 0; i < 5; i++) stepBodyTemp(st, 0.1, { inColdZone: true });
assert.equal(st.frozen, true);
let thawed = false;
for (let i = 0; i < 6; i++) {
  if (stepBodyTemp(st, 0.1, { inColdZone: true }).thawed) thawed = true;
}
assert.equal(thawed, true, "1.0 秒后必须自动破冰解冻");
assert.equal(st.frozen, false);
assert.equal(st.temp, BODY_TEMP_THAW_RECOVERY);
console.log(`[PASS] 纯体温状态机通过：寒区掉温 -> 攻击/击杀回温 -> 归零冻结 ${BODY_TEMP_FREEZE_SEC}s -> 破冰回温 ${BODY_TEMP_THAW_RECOVERY}%`);

// 2. 浏览器实机验证（裂渊城冰封水厂寒区掉温 + 攻击/击杀回温 + 冻气归零冻结 1 秒禁移动 + 双截图）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18740 + Math.floor(Math.random() * 180));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: ROOT,
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => { throw Error("server failed"); }),
  ]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push("PAGEERROR: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("CONSOLE_ERR: " + m.text()); });

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_BODY_TEMP__, null, { timeout: 15000 });

  // 进入裂渊城冰封水厂（ice 寒区）验证寒区自然掉温 + HUD 体温槽显示 + 攻击/击杀回温
  const coldRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const bt = window.__STARBLADE_BODY_TEMP__;
    g.audio.muted = true;
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    g._loop = () => {}; // 全程只由这里一格一格推：游戏自己的时钟不停，电脑一忙，截图的工夫就已经冻完解冻了
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    g.player.invuln = 1e9;

    // 水厂里走路、站着都不掉体温（用户 2026-12-31：没必要），音乐也不会断；屏息照样能用，敌人的冻气照样能冻住人
    const plant = {}, walk = (seconds, keys) => { for (let i = 0; i < seconds * 60; i++) { g.enemies.length = 0; g.keys.clear(); if (keys) g.keys.add(Math.floor(i / 60) % 2 ? "KeyA" : "KeyD"); g._stepPlaying(1 / 60); } g.keys.clear(); };
    const enter = () => { Object.assign(g.player, { x: 420, y: 380, safeX: 420, safeY: 380, vx: 0, vy: 0 }); g.camX = 420; g.camY = 380; Object.assign(bt.state, { temp: 100, frozen: false, freezeCount: 0 }); };
    enter(); walk(20, true); plant.walk = [bt.state.temp, bt.state.freezeCount]; enter(); walk(20, false); plant.stand = [bt.state.temp, bt.state.freezeCount]; plant.breath = !!g.player.breathHolding;
    plant.quiet = window.__STARBLADE_BODY_HEARTBEAT__?.getDiagnostics?.().mix?.ambientGain ?? 1; plant.hud = document.getElementById("hud-temp-row").classList.contains("hidden");
    enter(); g.events.emit("player:frost_hit", { amount: 100, reason: "cryo_blast" }); plant.frost = bt.state.frozen; walk(1.2, false); plant.thaw = !bt.state.frozen;
    bt._forceColdZone = true; // 下面照旧测真正的寒区（远征那些地方）

    // 移至冰封水厂冰面 (ICE_SHEETS: x=255..635, y=245..515)，清空周边干扰怪以测纯被动掉温
    g.enemies.length = 0;
    g.player.x = 420; g.player.y = 380;
    g.camX = 420; g.camY = 380;
    bt.state.temp = 100;

    // 在寒区冰面停留 3.0s -> 体温显著下降 (13/s * 3s = 39% -> ~61%)
    for (let i = 0; i < 180; i++) g._stepPlaying(1 / 60);
    const tempAfterCold = bt.getDiagnostics().temp;

    // 模拟攻击命中与击杀（传入合法敌人字段，兼容 Adventure._onKill）-> 体温回升
    g.events.emit("hit", { isCrit: false });
    g.events.emit("kill", { enemy: { type: "rusher", x: 460, y: 380, elite: false, r: 16 } });
    const tempAfterFight = bt.getDiagnostics().temp;

    // 降到 24% 展示失温危急 HUD 体温槽 + 屏幕寒霜边缘截图
    bt.state.temp = 24;
    g._stepPlaying(1 / 60);
    g._render();
    return {
      tempAfterCold: +tempAfterCold.toFixed(1),
      tempAfterFight: +tempAfterFight.toFixed(1),
      hudVisible: !document.getElementById("hud-temp-row")?.classList.contains("hidden"),
      hudText: document.getElementById("temp-text")?.textContent,
      playerBodyTemp: g.player.bodyTemp, plant,
    };
  });

  const { plant } = coldRes;
  assert.deepEqual([plant.walk, plant.stand], [[100, 0], [100, 0]], `水厂里还在掉体温 ${JSON.stringify(plant)}`); assert.equal(plant.breath, true, "水厂里屏息用不了了"); assert.equal(plant.quiet, 1); assert.equal(plant.hud, true, "体温不掉了，体温条还挂着");
  assert.deepEqual([plant.frost, plant.thaw], [true, true], "敌人的冻气冻不住人了");
  assert.ok(coldRes.tempAfterCold < 70, `在冰封水厂停留 3s 体温应降至 <70%，实际 ${coldRes.tempAfterCold}`);
  assert.ok(coldRes.tempAfterFight > coldRes.tempAfterCold + 20, `攻击+击杀应显著回温，实际 ${coldRes.tempAfterCold} -> ${coldRes.tempAfterFight}`);
  assert.equal(coldRes.hudVisible, true, "寒区中 HUD 体温槽必须清晰显现");
  assert.ok(coldRes.playerBodyTemp <= 0.25, "必须同步写入 player.bodyTemp 供 V0177 心跳呼吸联动");
  await page.screenshot({ path: "/tmp/starblade-v0101-temp-cold.png" });

  // 触发冻气归零 -> 冻结 1.0 秒（测试按方向键无法移动 + 冰晶包裹渲染 + 1 秒后自动破冰）
  const freezeRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const bt = window.__STARBLADE_BODY_TEMP__;
    g.events.emit("player:frost_hit", { amount: 40, reason: "cryo_blast" });
    const frozenNow = bt.getDiagnostics().frozen;
    const x0 = g.player.x;
    g.keys.add("KeyD");
    for (let i = 0; i < 18; i++) g._stepPlaying(1 / 60); // 0.30s into freeze
    g._render();
    const xDuringFreeze = g.player.x;
    const timerMid = bt.getDiagnostics().freezeTimer;
    return { frozenNow, x0, xDuringFreeze, timerMid, hudText: document.getElementById("temp-text")?.textContent };
  });
  assert.equal(freezeRes.frozenNow, true, "冻气归零必须立刻进入冻结态");
  assert.ok(Math.abs(freezeRes.xDuringFreeze - freezeRes.x0) < 1, "冻结期间玩家不得移动");
  assert.ok(freezeRes.timerMid > 0.5 && freezeRes.timerMid < 0.85, `冻结 0.3s 后剩余时间应在 ~0.7s，实际 ${freezeRes.timerMid}`);
  await page.screenshot({ path: "/tmp/starblade-v0101-temp-frozen.png" });

  // 再推进 0.8s 确认自动破冰恢复移动
  const thawRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const bt = window.__STARBLADE_BODY_TEMP__;
    for (let i = 0; i < 50; i++) g._stepPlaying(1 / 60);
    g.keys.clear();
    return { frozen: bt.getDiagnostics().frozen, temp: bt.getDiagnostics().temp };
  });
  assert.equal(thawRes.frozen, false, "1.0 秒后必须自动破冰解冻");
  assert.ok(thawRes.temp >= 25, `破冰后应回温保护，实际 ${thawRes.temp}`);
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0101 体温槽全流程通过：寒区掉温 ${coldRes.tempAfterCold}% -> 战斗回温 ${coldRes.tempAfterFight}% -> 归零冻结1.0s(锁定坐标) -> 破冰回温，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
