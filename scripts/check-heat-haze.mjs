// V0281 热浪：熔岩与红热兵器上方空气折射扭曲验证（纯数学无接缝包络 + 像素折射差分对比 + 1280x720 实机截图）
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { heatRefractionOffset, computeWeaponHeat } from "../src/heat-haze.js";

// 1. 纯数学无接缝折射波函数验证
assert.equal(heatRefractionOffset(0, 1.2, 6, 0), 0, "顶部边界(u=0)折射位移必须严格为 0 防止接缝");
assert.equal(heatRefractionOffset(1, 1.2, 6, 0), 0, "底部边界(u=1)折射位移必须严格为 0 防止接缝");
const midSamples = [0.2, 0.35, 0.5, 0.65, 0.8].map(u => Math.abs(heatRefractionOffset(u, 1.23, 6, 0.4)));
assert.ok(Math.max(...midSamples) >= 2.0, "热浪中部必须产生可见横向像素折射扭曲");
const hCold = computeWeaponHeat({ player: { x: 0, y: 0, aimAngle: 0 }, weapon: { id: "blade" }, combo: 0 });
const hHot = computeWeaponHeat({ player: { x: 0, y: 0, aimAngle: 0, chainsawState: { sawing: true, heatMult: 2.0, grindTime: 1.0 } }, weapon: { id: "chainsaw" }, combo: 0 });
assert.equal(hCold.heat, 0);
assert.ok(hHot.heat >= 0.85, `红热链锯热度应 >= 0.85，实际 ${hHot.heat}`);
console.log(`[PASS] 纯折射数学通过：边界0接缝 · 中部峰值 ${Math.max(...midSamples).toFixed(2)}px · 红热兵器热度 ${hHot.heat}`);

// 2. 浏览器实机像素级折射对比 + 熔岩区 & 红热兵器双截图
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18340 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_HEAT_HAZE__, null, { timeout: 15000 });

  // 场景 A：红热战锤/链锯实战热浪折射（对比开关热浪前后像素确有真实折射差异！）
  const weaponRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const hh = window.__STARBLADE_HEAT_HAZE__;
    g.audio.muted = true;
    g.vfx.quality = "high";
    g.selectWeapon("hammer");
    g.startRun(true, false, "campaign", 2026281);
    g.player.invuln = 1e9;
    g.player.x = 640; g.player.y = 440;
    g.player.aimAngle = -0.3;
    g.player.weaponHeat = 1.0;
    g.camX = 640; g.camY = 400;
    g._trySlash();
    g._stepPlaying(1 / 60);

    // 关闭热浪渲染基线像素
    hh.renderer.enabled = false;
    g._render();
    const baseData = g.ctx.getImageData(540, 260, 200, 160).data.slice();

    // 开启热浪渲染折射后像素
    hh.renderer.enabled = true;
    g._render();
    const hazeData = g.ctx.getImageData(540, 260, 200, 160).data;
    let diffPixels = 0;
    for (let i = 0; i < baseData.length; i += 4) {
      if (Math.abs(baseData[i] - hazeData[i]) + Math.abs(baseData[i + 1] - hazeData[i + 1]) + Math.abs(baseData[i + 2] - hazeData[i + 2]) > 8) diffPixels++;
    }
    const diagHigh = hh.getDiagnostics();

    // 低画质验证自动关闭
    g.vfx.quality = "low";
    g._render();
    const diagLow = hh.getDiagnostics();
    g.vfx.quality = "high";
    g._render();
    return { diffPixels, diagHigh, diagLow };
  });

  assert.ok(weaponRes.diagHigh.lastPlumeCount >= 1, "红热战锤与熔岩冲击坑必须生成热浪柱");
  assert.ok(weaponRes.diagHigh.lastRefractedSlices >= 10, `高画质必须执行扫描线折射切片，实际 ${weaponRes.diagHigh.lastRefractedSlices}`);
  assert.ok(weaponRes.diffPixels >= 800, `热浪折射必须对画面产生真实像素扰动，实际变动像素 ${weaponRes.diffPixels}`);
  assert.equal(weaponRes.diagLow.lastRefractedSlices, 0, "低画质必须跳过折射切片以保帧率");

  await page.screenshot({ path: "/tmp/starblade-v0281-heat-weapon.png" });

  // 场景 B：裂渊城熔炉区熔岩沟槽上方热浪折射实机验证与截图（预设 introSeen 避免开场黑幕/暂停）
  const lavaRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const hh = window.__STARBLADE_HEAT_HAZE__;
    g.returnToTitle();
    try {
      const saved = JSON.parse(localStorage.getItem("starblade_adventure_v1") || "{}");
      saved.introSeen = true;
      localStorage.setItem("starblade_adventure_v1", JSON.stringify(saved));
    } catch {}
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) {
      g.world.save.introSeen = true;
      g.world.introStep = -1;
      g.world.talk = null;
    }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    g.player.invuln = 1e9;
    // 移至熔炉区熔岩沟槽旁 (LAVA: [2320, 497, 405, 9] & [2738, 220, 9, 270])
    g.player.x = 2640; g.player.y = 556; g.player.weaponHeat = 0.9;
    g.camX = 2660; g.camY = 520;
    for (let i = 0; i < 6; i++) g._stepPlaying(1 / 60);
    g._render();
    return {
      inWorld: !!(g.world && g.world.map?.id === "city"),
      mode: g.mode,
      pauseHidden: document.getElementById("pause-overlay")?.classList.contains("hidden") !== false,
      diag: hh.getDiagnostics(),
    };
  });

  assert.equal(lavaRes.inWorld, true, "必须成功进入裂渊城熔炉区");
  assert.equal(lavaRes.mode, "playing", "截图前必须处于非暂停 playing 状态");
  assert.equal(lavaRes.pauseHidden, true, "截图前暂停弹窗必须关闭");
  assert.ok(lavaRes.diag.plumeKinds.includes("lava"), `熔炉区必须识别到熔岩槽热浪柱，实际 ${JSON.stringify(lavaRes.diag.plumeKinds)}`);
  assert.ok(lavaRes.diag.lastRefractedSlices >= 40, `熔炉区多条熔岩槽折射切片应 >=40，实际 ${lavaRes.diag.lastRefractedSlices}`);
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  await page.screenshot({ path: "/tmp/starblade-v0281-heat-lava.png" });
  console.log(`[PASS] V0281 热浪全流程通过：兵器折射变动像素=${weaponRes.diffPixels}, 熔炉区熔岩热浪柱=${lavaRes.diag.lastPlumeCount}(切片=${lavaRes.diag.lastRefractedSlices}), 低画质0切片, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
