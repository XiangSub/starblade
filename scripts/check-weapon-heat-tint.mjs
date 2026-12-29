// V0285 兵器变色：从暗红到白热黑体升温 + 冷却留下回火氧化色（金麦/紫铜/孔雀蓝）全链路与双截图验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { weaponThermalColors, WeaponHeatTintEngine } from "../src/weapon-heat-tint.js";

// 1. 纯冶金黑体辐射升温 + 冷却氧化色状态机验证
const sCold = weaponThermalColors(0.0, 0.0);
const sRed = weaponThermalColors(0.24, 0.0);
const sOrange = weaponThermalColors(0.52, 0.0);
const sYellow = weaponThermalColors(0.78, 0.0);
const sWhite = weaponThermalColors(0.96, 0.0);
const sOx = weaponThermalColors(0.04, 0.92);

assert.equal(sCold.stage, "cold");
assert.equal(sRed.stage, "dark_red");
assert.equal(sOrange.stage, "bright_orange");
assert.equal(sYellow.stage, "yellow_glow");
assert.equal(sWhite.stage, "white_hot");
assert.equal(sOx.stage, "oxidized");
assert.ok(sWhite.coreRgb[0] >= 250 && sWhite.coreRgb[1] >= 245 && sWhite.coreRgb[2] >= 200, "白热态 RGB 必须接近炽白");
assert.ok(sRed.coreRgb[0] > sRed.coreRgb[2] * 3, "暗红态必须为深红主色");
assert.ok(sOx.oxideVisible >= 0.85, "冷却后氧化色可见度应 >= 0.85");

// 状态机模拟：加热至白热 -> 持续冷却 -> 自动生成氧化色
const sim = new WeaponHeatTintEngine();
sim.addHeat(1.0, { holdSec: 0.1 });
assert.equal(sim.lastProfile.stage, "white_hot");
for (let i = 0; i < 65; i++) sim.step(0.1);
assert.ok(sim.temp < 0.05, `6.5s 后应基本冷却，实际 ${sim.temp}`);
assert.ok(sim.oxidation >= 0.4, `高热冷却后必须残留回火氧化色，实际 ${sim.oxidation}`);
assert.equal(sim.lastProfile.stage, "oxidized");
console.log(`[PASS] 冶金变色曲线通过：cold -> dark_red(${sRed.coreHex}) -> orange(${sOrange.coreHex}) -> yellow(${sYellow.coreHex}) -> white_hot(${sWhite.coreHex}) -> oxidized(ox=${sim.oxidation.toFixed(2)})`);

// 2. 浏览器实机渲染对比（冷钢 vs 白热 vs 冷却氧化色，捕获两张近距清晰实机图）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18500 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_WEAPON_TINT__, null, { timeout: 15000 });

  const res = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const wt = window.__STARBLADE_WEAPON_TINT__;
    g.audio.muted = true;
    g.selectWeapon("katana");
    g.startRun(true, false, "campaign", 2026285);
    g.player.invuln = 1e9;
    g.pillars = []; g.barrels = []; g.enemies = [];
    g.player.x = 640; g.player.y = 380; g.player.aimAngle = 0;
    g.camX = 640; g.camY = 380; g.camScale = 1.85;

    const sampleWeaponBox = () => g.ctx.getImageData(640, 320, 170, 110).data.slice();
    const diffCount = (a, b) => {
      let c = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 18) c++;
      }
      return c;
    };

    // 1) 冷钢基线
    wt.engine.reset();
    g.player.weaponHeat = 0;
    g._render();
    const pxCold = sampleWeaponBox();

    // 2) 白热状态（通过连击事件升温到 0.98）
    for (let i = 0; i < 6; i++) g.events.emit("hit", { isCrit: true });
    wt.engine.setThermalState({ temp: 0.98, peakTemp: 1.0, oxidation: 0 });
    g.player.weaponHeat = 0.98;
    g._render();
    const pxWhiteHot = sampleWeaponBox();
    const diagWhite = wt.getDiagnostics();

    return {
      diffColdVsWhite: diffCount(pxCold, pxWhiteHot),
      diagWhite,
    };
  });
  await page.screenshot({ path: "/tmp/starblade-v0285-whitehot.png" });

  // 3) 切换至冷却氧化色状态（同时展示重型熔锻战锤冷却后的紫金孔雀蓝回火氧化色！）
  const oxRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const wt = window.__STARBLADE_WEAPON_TINT__;
    g.selectWeapon("hammer");
    g.player.x = 640; g.player.y = 380; g.player.aimAngle = 0;
    g.camX = 640; g.camY = 380; g.camScale = 1.95;
    g.player.weaponHeat = 0;
    wt.engine.setThermalState({ temp: 0.04, peakTemp: 1.0, oxidation: 0.96 });
    g._render();
    return { diagOx: wt.getDiagnostics() };
  });
  await page.screenshot({ path: "/tmp/starblade-v0285-oxidized.png" });

  assert.ok(res.diffColdVsWhite >= 120, `白热状态刀身必须较冷钢有明显视觉变色像素差，实际 ${res.diffColdVsWhite}`);
  assert.equal(res.diagWhite.profile.stage, "white_hot");
  assert.equal(oxRes.diagOx.profile.stage, "oxidized");
  assert.ok(oxRes.diagOx.drawCount >= 2);
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0285 兵器变色全流程通过：白热像素差=${res.diffColdVsWhite}(${res.diagWhite.profile.celsius}°C), 冷却氧化色(ox=${oxRes.diagOx.oxidation}, stage=${oxRes.diagOx.profile.stage}), 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
