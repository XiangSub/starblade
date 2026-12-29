// V0282 熔岩表面：守炉模式环形双层差速熔岩护城河 + 城内熔炉细亮线无残留泛光验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  lavaFlowOffsets,
  crackLuminance,
  LAVA_DEEP_SPEED,
  LAVA_CRUST_SPEED,
  LAVA_MOAT_DEEP_RAD,
  LAVA_MOAT_CRUST_RAD,
} from "../src/lava-surface.js";

// 1. 纯双层差速流动数学验证
assert.ok(LAVA_DEEP_SPEED > LAVA_CRUST_SPEED * 2.5, "底层岩浆流速必须显著高于表层结壳");
assert.ok(LAVA_MOAT_DEEP_RAD > LAVA_MOAT_CRUST_RAD * 2.5, "环形护城河底层角速度必须显著高于表层结壳");
const f1 = lavaFlowOffsets(1.0);
const f2 = lavaFlowOffsets(2.0);
assert.equal(f2.deepOffsetPx - f1.deepOffsetPx, LAVA_DEEP_SPEED);
assert.equal(f2.crustOffsetPx - f1.crustOffsetPx, LAVA_CRUST_SPEED);
assert.ok(Math.abs((f2.moatDeepRad - f1.moatDeepRad) - LAVA_MOAT_DEEP_RAD) < 1e-3);
assert.ok(Math.abs((f2.moatCrustRad - f1.moatCrustRad) - LAVA_MOAT_CRUST_RAD) < 1e-3);
assert.ok(f1.speedRatio >= 3.0, `双层流速比应 >= 3.0，实际 ${f1.speedRatio}`);
const lums = [0, 0.3, 0.6, 0.9, 1.2].map(t => crackLuminance(120, t, 0.5));
assert.ok(Math.max(...lums) - Math.min(...lums) >= 0.25, "裂缝透光亮度必须随底层岩浆流过实时脉冲变化");
console.log(`[PASS] 纯双层差速数学通过：deep=${LAVA_DEEP_SPEED}px/s vs crust=${LAVA_CRUST_SPEED}px/s (×${f1.speedRatio}), moat=${LAVA_MOAT_DEEP_RAD}/${LAVA_MOAT_CRUST_RAD}rad/s, 裂缝亮度波动 ${Math.min(...lums)}..${Math.max(...lums)}`);

// 2. 浏览器实机熔岩验证（城内熔炉保持干净细亮线 + 守炉环形双层熔岩护城河动画像素变化）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18380 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_LAVA_SURFACE__ && !!window.__STARBLADE_FURNACE_DEFENSE__, null, { timeout: 15000 });

  // 场景 A：裂渊城熔炉区（城内已改为 city.js 细亮线，LavaSurfaceMode 不应再向城内叠加双层熔岩或泛光）
  const forgeRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const ls = window.__STARBLADE_LAVA_SURFACE__;
    g.audio.muted = true;
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    g.player.invuln = 1e9;
    g.player.x = 2640; g.player.y = 556;
    g.camX = 2660; g.camY = 520;
    g.time = 1.0;
    g._render();
    return { diag: ls.getDiagnostics(), hasCityFloor: typeof ls.drawCityFloor === "function" };
  });

  assert.equal(forgeRes.hasCityFloor, false, "城内已停用双层熔岩，不应保留未调用的 drawCityFloor");
  assert.equal(forgeRes.diag.lastMoatDrawn, false, "城内不应误画守炉环形护城河");
  assert.equal(forgeRes.diag.framesRendered, 0, "城内渲染不应触发 LavaSurfaceMode 计数");
  await page.screenshot({ path: "/tmp/starblade-v0282-lava-forge.png" });

  // 场景 B：守炉模式环形双层熔岩护城河（两帧时间差实测差速旋转与裂缝脉冲像素变化）
  const moatRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const ls = window.__STARBLADE_LAVA_SURFACE__;
    const fd = window.__STARBLADE_FURNACE_DEFENSE__;
    g.returnToTitle();
    fd.start();
    g.player.invuln = 1e9;
    const fn = fd.state.furnace;
    g.player.x = fn.x - 135; g.player.y = fn.y + 45;
    g.camX = fn.x; g.camY = fn.y;
    for (let i = 0; i < 8; i++) g._stepPlaying(1 / 60);
    g.camX = fn.x; g.camY = fn.y;

    const cw = g.canvas.width, ch = g.canvas.height;
    const rx = Math.max(0, Math.floor(cw * 0.5 - 180));
    const ry = Math.max(0, Math.floor(ch * 0.5 - 180));
    const rw = Math.min(360, cw - rx);
    const rh = Math.min(360, ch - ry);

    g.time = 1.0;
    g._render();
    const img1 = g.ctx.getImageData(rx, ry, rw, rh).data.slice();

    g.time = 2.1;
    g._render();
    const img2 = g.ctx.getImageData(rx, ry, rw, rh).data;
    let movedPixels = 0;
    for (let i = 0; i < img1.length; i += 4) {
      if (Math.abs(img1[i] - img2[i]) + Math.abs(img1[i + 1] - img2[i + 1]) + Math.abs(img1[i + 2] - img2[i + 2]) > 14) movedPixels++;
    }
    return { diag: ls.getDiagnostics(), movedPixels };
  });

  assert.equal(moatRes.diag.lastMoatDrawn, true, "守炉模式必须渲染中央环形双层熔岩护城河");
  assert.ok(moatRes.diag.framesRendered >= 2, `守炉模式应累计渲染环形护城河，实际 ${moatRes.diag.framesRendered}`);
  assert.ok(moatRes.movedPixels >= 1000, `守炉环形熔岩在 1.1s 间应驱动大量像素流动，实际 ${moatRes.movedPixels}`);
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);
  await page.screenshot({ path: "/tmp/starblade-v0282-lava-furnace.png" });

  console.log(`[PASS] V0282 熔岩表面全流程通过：城内细亮线无双层残留 + 守炉环形护城河(流动像素=${moatRes.movedPixels}, frames=${moatRes.diag.framesRendered})，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
