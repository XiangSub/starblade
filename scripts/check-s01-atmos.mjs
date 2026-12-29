// V0086 天气、时间与区域入场检查：四天气×三光线按地图配置、区域入场镜头拉远 1 秒可跳过、不阻断操作。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-atmos.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14911 + Math.floor(Math.random() * 50));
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
  await page.waitForTimeout(120);

  const report = await page.evaluate(async () => {
    const atmo = await import("/src/world/atmosphere.js");
    const { ATMOSPHERE, ALL_AREA_IDS, WEATHERS, TIMES, getAtmosphere, atmosphereLabel, drawTimeOfDay } = atmo;
    const g = window.__STARBLADE__, w = g.world, p = g.player;

    // 1) 配置覆盖五城区 + 十二图，四天气三光线全部出现
    const configs = ALL_AREA_IDS.map(id => ({ id, ...(id === "city" ? ATMOSPHERE.harbor : getAtmosphere(id, id)) }));
    const weathersUsed = [...new Set(configs.map(c => c.weather))].sort();
    const timesUsed = [...new Set(configs.map(c => c.time))].sort();
    const combosUsed = new Set(configs.map(c => c.weather + "/" + c.time)).size;
    const missing = ALL_AREA_IDS.filter(id => !ATMOSPHERE[id]);
    const labelOk = atmosphereLabel({ weather: "fog", time: "day" }).includes("雾") && atmosphereLabel({ weather: "fog", time: "day" }).includes("白天");

    // 2) 三种光线叠层可区分且色温正确
    const timeStats = {};
    for (const id of ["day", "dusk", "night"]) {
      const cv = document.createElement("canvas"); cv.width = 320; cv.height = 180;
      const c = cv.getContext("2d");
      // 上半截是漫画黑线的颜色，下半截是街道的中间灰：颜色要染到灰上，黑线要保持黑
      c.fillStyle = "#05070d"; c.fillRect(0, 0, 320, 60); c.fillStyle = "#707078"; c.fillRect(0, 60, 320, 120);
      drawTimeOfDay(c, 320, 180, id);
      const ink = c.getImageData(0, 0, 320, 60).data; let inkSum = 0; for (let i = 0; i < ink.length; i += 4) inkSum += (ink[i] + ink[i + 1] + ink[i + 2]) / 3;
      const d = c.getImageData(0, 0, 320, 180).data;
      let r = 0, gg = 0, b = 0, hash = 2166136261;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; hash = Math.imul(hash ^ (d[i] + d[i + 1] * 3 + d[i + 2] * 7), 16777619) >>> 0; }
      const n = d.length / 4;
      timeStats[id] = { r: +(r / n).toFixed(2), g: +(gg / n).toFixed(2), b: +(b / n).toFixed(2), lum: +((r + gg + b) / (3 * n)).toFixed(2), hash: String(hash), ink: +(inkSum / (ink.length / 4)).toFixed(1) };
    }

    // 3) 五城区天气随区域切换（雨/雪/飘灰/雾）
    p.invuln = 1e9;
    const step = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
    const goZone = (x, y) => { p.x = x; p.y = y; p.vx = p.vy = 0; p.safeX = undefined; w.skipAreaEntry(); step(3); return { zone: w.zone, air: w.view.air, weather: w.atmo.weather, time: w.atmo.time }; };
    const zones = {
      harbor: goZone(420, 1720),
      market: goZone(2450, 1730),
      forge: goZone(2825, 640),
      ice: goZone(720, 600),
      core: goZone(1700, 600),
    };

    // 4) 区域入场：地名/天气、镜头拉远 1 秒内、移动与出招不被打断、新按键可跳过、自然结束后复位
    const base = Math.max(1.36, Math.min(2.55, g.viewH / 507));
    p.x = 420; p.y = 1720; w.skipAreaEntry(); step(4);
    // 移到集市触发新区域入场
    p.x = 2450; p.y = 1730; p.vx = p.vy = 0; p.safeX = undefined;
    for (const e of g.enemies) e.alert = false; // 打着架时地名牌不出，先让大家冷静
    step(1);
    const entryStart = { entryT: +w.entryT.toFixed(2), name: w.entryName, card: w.card, zone: w.zone };
    // 保持移动不中断；回到雨港出生点（安全区，不在战斗中）测镜头拉远与复位
    w.skipAreaEntry();
    p.x = 420; p.y = 1720; p.vx = p.vy = 0; p.safeX = undefined; g.camX = 420; g.camY = 1720;
    for (const e of g.enemies) { e.alert = false; e.state = "idle"; e.stateTimer = 2; }
    step(2); w.skipAreaEntry(); step(25);
    const x0 = p.x; g.keys.clear(); g.keys.add("KeyD");
    w._startAreaEntry("harbor"); w.entryKeys = new Set(g.keys);
    step(12);
    const movedWhileEntry = p.x - x0;
    const camDuringEntry = +g.camScale.toFixed(4);
    // 新按键跳过
    g.keys.clear(); w._startAreaEntry("harbor"); step(2);
    const tBeforeSkip = w.entryT;
    g.keys.add("KeyW"); step(1);
    const skippedByKey = { entryT: w.entryT, card: w.card, tBeforeSkip: +tBeforeSkip.toFixed(2) };
    g.keys.clear();
    // 攻击缓冲跳过
    w._startAreaEntry("harbor"); p.slashCd = 0; g.buffers.slash = 0.1; step(1);
    const skippedBySlash = { entryT: w.entryT, slashing: p.slashSwingTimer > 0 };
    // 自然走完 1 秒后镜头回到基础近镜
    p.x = 420; p.y = 1720; p.vx = p.vy = 0; step(2); w.skipAreaEntry(); step(25);
    w._startAreaEntry("harbor"); step(75);
    const afterEntry = { entryT: +w.entryT.toFixed(2), camScale: +g.camScale.toFixed(4), base: +base.toFixed(4), card: +w.card.toFixed(2) };

    // 5) 城外地图入口：地名/天气/光线与视图天气同步
    w._load(w._mapOf("metro"), w._mapOf("metro").start);
    step(3);
    const metroEntry = { entryT: +w.entryT.toFixed(2), name: w.entryName, weather: w.view.air, atmoWeather: w.atmo.weather, time: w.atmo.time, card: w.card };
    w.skipAreaEntry();
    const regionTargets = ["garden", "temple", "clock", "airship"].map(id => {
      w._load(w._mapOf(id), w._mapOf(id).start); step(2);
      const r = { id, name: w.entryName, air: w.view.air, weather: w.atmo.weather, time: w.atmo.time };
      w.skipAreaEntry();
      return r;
    });
    // 渲染一遍三张不同光线的地图，确认无报错
    for (const id of ["garden", "temple", "clock"]) { w._load(w._mapOf(id), w._mapOf(id).start); step(2); g._render(); }

    return {
      configs: { count: configs.length, missing, weathersUsed, timesUsed, combosUsed, labelOk },
      timeStats,
      zones,
      entry: { base: +base.toFixed(4), start: entryStart, movedWhileEntry: +movedWhileEntry.toFixed(1), camDuringEntry, skippedByKey, skippedBySlash, afterEntry },
      metroEntry, regionTargets,
    };
  });

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  const r = report;
  assert.equal(r.configs.count, 17, `区域配置数量异常：${r.configs.count}`);
  assert.deepEqual(r.configs.missing, [], "有地图缺少天气/时间配置");
  assert.deepEqual(r.configs.weathersUsed, ["ash", "fog", "rain", "snow"], `天气种类不全：${r.configs.weathersUsed}`);
  assert.deepEqual(r.configs.timesUsed, ["day", "dusk", "night"], `光线种类不全：${r.configs.timesUsed}`);
  assert.ok(r.configs.combosUsed >= 8, `天气×光线组合过少：${r.configs.combosUsed}`);
  assert.ok(r.configs.labelOk, "天气/光线中文标签异常");
  // 光线区分与色温
  assert.equal(new Set(Object.values(r.timeStats).map(t => t.hash)).size, 3, "三种光线叠层未区分");
  assert.ok(r.timeStats.day.lum > r.timeStats.night.lum, "白天应比夜晚亮");
  assert.ok(r.timeStats.dusk.r > r.timeStats.dusk.b, "黄昏应偏暖（R>B）");
  for (const id of ["day", "dusk"]) assert.ok(r.timeStats[id].ink < 26, `${id} 把黑线抬灰了：${r.timeStats[id].ink}`);
  assert.ok(r.timeStats.night.b > r.timeStats.night.r, "夜晚应偏冷（B>R）");
  // 五城区天气
  assert.deepEqual({ ...r.zones.harbor }, { zone: "harbor", air: "rain", weather: "rain", time: "night" });
  assert.deepEqual({ ...r.zones.ice }, { zone: "ice", air: "snow", weather: "snow", time: "day" });
  assert.deepEqual({ ...r.zones.forge }, { zone: "forge", air: "ash", weather: "ash", time: "dusk" });
  assert.deepEqual({ ...r.zones.core }, { zone: "core", air: "fog", weather: "fog", time: "night" });
  // 区域入场
  assert.ok(r.entry.start.entryT > 0.9 && r.entry.start.name === "天桥集市" && r.entry.start.card > 0, `区域入场未触发：${JSON.stringify(r.entry.start)}`);
  assert.ok(r.entry.movedWhileEntry > 20, `入场时移动被打断：${r.entry.movedWhileEntry}`);
  assert.ok(r.entry.camDuringEntry < r.entry.base * 0.96, `入场镜头没有拉远：${r.entry.camDuringEntry} vs ${r.entry.base}`);
  assert.ok(r.entry.skippedByKey.entryT === 0 && r.entry.skippedByKey.card === 0 && r.entry.skippedByKey.tBeforeSkip > 0.5, `新按键没有跳过入场：${JSON.stringify(r.entry.skippedByKey)}`);
  assert.ok(r.entry.skippedBySlash.entryT === 0 && r.entry.skippedBySlash.slashing, `攻击没有跳过入场或打断出招：${JSON.stringify(r.entry.skippedBySlash)}`);
  assert.ok(r.entry.afterEntry.entryT === 0 && Math.abs(r.entry.afterEntry.camScale - r.entry.afterEntry.base) < 0.08, `入场结束后镜头未复位：${JSON.stringify(r.entry.afterEntry)}`);
  // 城外区域
  assert.ok(r.metroEntry.entryT > 0.8 && r.metroEntry.name === "地铁环线" && r.metroEntry.weather === "fog" && r.metroEntry.time === "night", `地铁区域入场/天气异常：${JSON.stringify(r.metroEntry)}`);
  assert.ok(r.regionTargets.every(x => x.name && x.air === x.weather), `城外区域天气未同步：${JSON.stringify(r.regionTargets)}`);

  console.log(JSON.stringify({
    configs: r.configs,
    timeStats: Object.fromEntries(Object.entries(r.timeStats).map(([k, v]) => [k, { lum: v.lum, r: v.r, b: v.b }])),
    zones: r.zones,
    entry: r.entry,
    metroEntry: r.metroEntry,
    regionTargets: r.regionTargets,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0086 天气、时间与区域入场检查通过");
} finally {
  await browser?.close();
  server.kill();
}
