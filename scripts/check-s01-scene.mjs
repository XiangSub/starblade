// V0083 地面与场景细节检查：刀痕 10 秒内淡完、残迹不是大片光带、五城区与十二图地面细节齐全、零报错。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-scene.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14861 + Math.floor(Math.random() * 80));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url),
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", '{"lesson":"done"}'); }); // 不走新手教学
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.muted = true; });
  await page.waitForTimeout(500);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(350);

  const report = await page.evaluate(async () => {
    const { VfxEngine } = await import("/src/vfx.js");
    const g = window.__STARBLADE__, w = g.world;

    // 1) 残迹淡出：0.25s 一格，10 秒内清零
    const v = new VfxEngine(640, 360);
    const alphaStats = () => {
      const d = v.decalCtx.getImageData(0, 0, 640, 360).data;
      let count = 0, sum = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) { count++; sum += d[i]; }
      return { count, sum };
    };
    v.addSlash({ x: 180, y: 180, angle: -0.5, arc: 2.4, radius: 120, dir: 1, color: "#38f2ff", width: 34, life: 0.2 });
    v.spawnShatter(430, 180, 24, "#ff9b3d", 8);
    const initial = alphaStats();
    let at5s = null, at95 = null;
    for (let i = 1; i <= 40; i++) {
      v.update(0.25, 0.25);
      if (i === 20) at5s = alphaStats();
      if (i === 38) at95 = alphaStats();
    }
    const end = alphaStats();
    // 2) 城区地面细节：每区抽样看颜色丰富度
    const sampleColors = (src, sx, sy, sw, sh) => {
      const cv = document.createElement("canvas"); cv.width = 96; cv.height = 96;
      const c = cv.getContext("2d"); c.drawImage(src, sx, sy, sw, sh, 0, 0, 96, 96);
      const d = c.getImageData(0, 0, 96, 96).data, set = new Set();
      for (let i = 0; i < d.length; i += 4) set.add(((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3));
      return set.size;
    };
    const floor = w.view.floor;
    const cityZones = [["harbor", 200, 1300, 1300, 900], ["market", 1950, 1350, 1450, 850], ["forge", 2300, 200, 1100, 800], ["ice", 200, 200, 1050, 750], ["core", 1450, 300, 650, 600]];
    const cityColors = Object.fromEntries(cityZones.map(([name, x, y, ww, hh]) => [name, sampleColors(floor, x, y, ww, hh)]));
    const cityDetailsFn = typeof w.view._paintZoneDetails === "function";

    // 3) 城外十二图：逐张构建视图并检查地面细节数量与颜色丰富度
    const { regions } = await import("/src/world/region.js");
    const regionInfo = [];
    for (const r of regions) {
      const map = w._mapOf(r.id);
      const view = map.view();
      const colors = sampleColors(view.floor, 400, 300, map.W - 800, map.H - 600);
      regionInfo.push({ id: r.id, detailCount: view.detailCount || 0, floorColors: colors, hasDetails: typeof view._paintDetails === "function" });
    }
    return {
      decal: {
        initialCount: initial.count, initialSum: initial.sum,
        at5s: at5s.sum, at5sRatio: +(at5s.sum / Math.max(1, initial.sum)).toFixed(3),
        at95Ratio: +(at95.sum / Math.max(1, initial.sum)).toFixed(3),
        endCount: end.count, endSum: end.sum, hasDecalsEnd: v.hasDecals,
        areaPct: +(initial.count / (640 * 360) * 100).toFixed(2),
      },
      city: { cityDetailsFn, colors: cityColors },
      regions: regionInfo,
    };
  });

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  const d = report.decal;
  assert.ok(d.initialCount > 200, "没有画出刀痕/残迹");
  assert.ok(d.areaPct < 12, `残迹覆盖过大，像大片光带：${d.areaPct}%`);
  assert.ok(d.at5sRatio > 0.1 && d.at5sRatio < 0.4, `5 秒淡出比例异常：${d.at5sRatio}`);
  assert.ok(d.at95Ratio < 0.12, `9.5 秒还没淡得差不多：${d.at95Ratio}`);
  assert.ok(d.endCount === 0 && d.endSum === 0 && d.hasDecalsEnd === false, `10 秒内没有完全淡掉：${d.endCount} 像素残留`);
  assert.ok(report.city.cityDetailsFn, "缺少城区地面细节绘制");
  for (const [z, n] of Object.entries(report.city.colors)) assert.ok(n >= 24, `城区 ${z} 地面颜色过少：${n}`);
  assert.equal(report.regions.length, 12, "城外地图数量不是 12");
  for (const r of report.regions) {
    assert.ok(r.hasDetails && r.detailCount >= 150, `${r.id} 地面细节过少：${r.detailCount}`);
    assert.ok(r.floorColors >= 24, `${r.id} 地面颜色过少：${r.floorColors}`);
  }
  console.log(JSON.stringify({
    decalAreaPct: d.areaPct,
    decalAt5sRatio: d.at5sRatio,
    decalAt95sRatio: d.at95Ratio,
    decalClearedUnder10s: d.endCount === 0 && d.hasDecalsEnd === false,
    cityFloorColors: report.city.colors,
    regionDetails: Object.fromEntries(report.regions.map(r => [r.id, r.detailCount])),
    regionFloorColors: Object.fromEntries(report.regions.map(r => [r.id, r.floorColors])),
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0083 地面与场景细节检查通过");
} finally {
  await browser?.close();
  server.kill();
}
