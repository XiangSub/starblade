// V0289 熔炉界面皮肤：铸铁面板与三维金属铆钉边框（自动适配熔炉/守炉 + 手动开关持久化 + 1280x720 HUD/暂停双截图）
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { shouldApplyForgeSkin, normalizeSkinMode } from "../src/forge-ui-skin.js";

// 1. 纯模式判定逻辑验证
assert.equal(normalizeSkinMode("on"), "on");
assert.equal(normalizeSkinMode("weird"), "auto");
assert.equal(shouldApplyForgeSkin("on", {}), true);
assert.equal(shouldApplyForgeSkin("off", { inForgeZone: true, inFurnaceDefense: true }), false);
assert.equal(shouldApplyForgeSkin("auto", { inForgeZone: false, inFurnaceDefense: false }), false);
assert.equal(shouldApplyForgeSkin("auto", { inForgeZone: true }), true);
assert.equal(shouldApplyForgeSkin("auto", { inFurnaceDefense: true }), true);
console.log("[PASS] 熔炉界面皮肤开关与自动适配纯逻辑通过");

// 2. 浏览器实机验证：自动激活 + 手动开关 + 铸铁样式生效 + 刷新持久化 + 双 1280x720 截图
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18660 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_FORGE_UI_SKIN__ && !!window.__STARBLADE_FURNACE_DEFENSE__, null, { timeout: 15000 });

  // 场景 A：开启熔炉铸铁界面皮肤，展示完整战斗 HUD + Boss 血条 + 技能槽铆钉边框
  const hudRes = await page.evaluate(async () => {
    const { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__;
    const fs = window.__STARBLADE_FORGE_UI_SKIN__;
    g.audio.muted = true;
    localStorage.removeItem("starblade_forge_ui_skin_v1");

    // 1) auto 模式下进入守炉模式 -> 自动切换为铸铁皮肤！
    fs.setMode("auto");
    window.__STARBLADE_FURNACE_DEFENSE__.start();
    g._stepPlaying(1 / 60);
    const autoInFurnace = fs.getDiagnostics().active;

    // 2) 全局开启模式并在普通战斗中展示完整铸铁 HUD + Boss 栏 + 技能槽
    fs.setMode("on");
    g.selectWeapon("hammer");
    g.startRun(false, false, "campaign", 2026289);
    g.player.invuln = 1e9;
    const boss = createEnemy("boss", 760, 390, 1);
    boss.isBoss = true; boss.maxHp = 2400; boss.hp = 1750; boss.speed = 0;
    g.enemies = [boss];
    g.combo = 18;
    // Skip Boss VS intro so full HUD (top-left, boss bar, top-right combo/score, bottom skill slots) is 100% visible!
    window.__STARBLADE_DUEL__?.hide?.();
    document.getElementById("duel-intro")?.classList.add("hidden");
    document.getElementById("skill-bar")?.classList.remove("hidden");
    document.getElementById("hud")?.classList.remove("hidden");
    g._stepPlaying(1 / 60);
    g._syncHud();
    window.__STARBLADE_DUEL__?.hide?.();
    g._render();

    const vitalStyle = getComputedStyle(document.querySelector(".vital-card"));
    const skillStyle = getComputedStyle(document.querySelector(".skill-slot"));
    return {
      autoInFurnace,
      diag: fs.getDiagnostics(),
      vitalBg: vitalStyle.backgroundImage,
      vitalBorder: vitalStyle.borderTopColor,
      skillBg: skillStyle.backgroundImage,
      overflow: document.documentElement.scrollWidth > window.innerWidth || document.documentElement.scrollHeight > window.innerHeight,
    };
  });

  assert.equal(hudRes.autoInFurnace, true, "auto 模式进入守炉模式必须自动激活熔炉铸铁皮肤");
  assert.equal(hudRes.diag.bodyHasClass, true);
  assert.ok(hudRes.vitalBg.includes("radial-gradient"), "血量铸铁面板必须包含铆钉径向渐变层");
  assert.ok(hudRes.skillBg.includes("radial-gradient"), "技能槽必须包含铸铁铆钉层");
  assert.equal(hudRes.overflow, false, "1280x720 战斗 HUD 不得溢出");
  await page.screenshot({ path: "/tmp/starblade-v0289-forge-hud.png" });

  // 场景 B：打开暂停弹窗展示铸铁铆钉大弹窗与开关复选框
  const pauseRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    g.togglePause();
    const box = document.querySelector("#pause-overlay .modal-box");
    const cb = document.getElementById("set-forge-ui-skin"); // 开关收在设置面板里，暂停菜单保持简洁
    return {
      pauseVisible: !document.getElementById("pause-overlay").classList.contains("hidden"),
      checkboxMounted: !!cb,
      checkboxChecked: !!cb?.checked,
      boxBg: getComputedStyle(box).backgroundImage,
      boxRect: box.getBoundingClientRect().toJSON(),
    };
  });
  assert.equal(pauseRes.pauseVisible, true);
  assert.equal(pauseRes.checkboxMounted, true, "设置面板必须有熔炉铸铁皮肤开关");
  assert.equal(pauseRes.checkboxChecked, true);
  assert.ok(pauseRes.boxBg.includes("radial-gradient"), "暂停弹窗必须应用 6 铆钉铸铁面板");
  assert.ok(pauseRes.boxRect.bottom <= 720 && pauseRes.boxRect.top >= 0, "暂停弹窗不得超出 720px");
  await page.screenshot({ path: "/tmp/starblade-v0289-forge-pause.png" });

  // 刷新页面验证「全局开启」持久化
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE_FORGE_UI_SKIN__, null, { timeout: 15000 });
  const persisted = await page.evaluate(() => window.__STARBLADE_FORGE_UI_SKIN__.getDiagnostics());
  assert.equal(persisted.mode, "on", "熔炉铸铁界面皮肤模式必须跨刷新持久化");
  assert.equal(persisted.bodyHasClass, true, "刷新后 body.forge-ui-skin 必须保持激活");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log("[PASS] V0289 熔炉界面皮肤全流程通过：守炉自动激活 + 全局铸铁铆钉 HUD/弹窗 + 刷新持久化一致，0 报错！");
} finally {
  if (browser) await browser.close();
  server.kill();
}
