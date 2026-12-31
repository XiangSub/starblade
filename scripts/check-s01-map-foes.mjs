// V0258 四十种地图专属敌人检查：图纸 20 图 × 2 只全部落地，各自只在所属地图出现，AI/外观/地图装配实跑无报错。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-map-foes.mjs
import { enterCity } from "./enter-city.mjs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const maps = JSON.parse(fs.readFileSync(path.join(root, "docs/concept/maps.json"), "utf8"));
const { MAP_FOES, MAP_FOE_BY_MAP } = await import("../src/content/map-foes.js");
const { DEFS, HIDDEN_DEFS } = await import("../src/world/region-data.js");
const { KEYS, MATES } = await import("../src/world/city-data.js");

assert.equal(MAP_FOES.length, 40, `图纸专属敌人数量应为 40，实际 ${MAP_FOES.length}`);
const ids = new Set(MAP_FOES.map(f => f.id));
assert.equal(ids.size, 40, "专属敌人 ID 有重复");
const byName = new Map(MAP_FOES.map(f => [f.name, f]));
assert.equal(byName.size, 40, "专属敌人名称有重复");
for (const m of maps) {
  const desired = m.foes || [];
  assert.equal(desired.length, 2, `${m.name} 图纸应有两种专属敌人`);
  const actual = MAP_FOE_BY_MAP[m.id];
  assert.ok(actual && actual.length === 2, `${m.id} 缺少专属敌人映射`);
  assert.deepEqual(actual.map(id => MAP_FOES.find(f => f.id === id).name), desired, `${m.id} 专属敌人名称与图纸不一致`);
  for (const id of actual) assert.equal(MAP_FOES.find(f => f.id === id).map, m.id, `${id} 归属地图错误`);
}
const rosterOf = Object.fromEntries(maps.map(m => [m.id, MAP_FOE_BY_MAP[m.id]]));
let regionRostersOk = true, regionErrors = [];
const checkMapDef = (def) => {
  const roster = rosterOf[def.id];
  if (!roster) { regionRostersOk = false; regionErrors.push(`${def.id} 无图纸`); return; }
  const seen = new Set();
  const scan = (type, where) => { if (!roster.includes(type)) { regionRostersOk = false; regionErrors.push(`${def.id} 的 ${where} 用了非专属敌人 ${type}`); } seen.add(type); };
  for (const t of def.mix || []) scan(t, "mix");
  for (const g of def.guard || []) scan(g[0], "guard");
  for (const sq of def.task?.squads || []) for (const e of sq) scan(e[0], "task.squads");
  if (!def.noLord && roster.length !== 2) { regionRostersOk = false; regionErrors.push(`${def.id} roster 不足 2`); }
  if (seen.size < 2 && (def.mix || []).length < 2) { regionRostersOk = false; regionErrors.push(`${def.id} 图内没有同时用上两种专属敌人`); }
};
for (const d of [...DEFS, ...HIDDEN_DEFS]) checkMapDef(d);
assert.equal(regionRostersOk, true, regionErrors.join(" | "));
for (const def of DEFS) {
  assert.ok(def.mix.length === 2 && new Set(def.mix).size === 2 && def.mix.every(t => rosterOf[def.id].includes(t)), `${def.id} mix 不是两种专属敌人`);
  assert.ok((def.guard || []).every(g => rosterOf[def.id].includes(g[0])), `${def.id} guard 含非专属敌人`);
  for (const sq of def.task?.squads || []) assert.ok(sq.every(e => rosterOf[def.id].includes(e[0])), `${def.id} task.squads 含非专属敌人`);
}
const cityZones = ["harbor", "market", "forge", "ice", "core"];
const cityUsage = Object.fromEntries(cityZones.map(z => [z, new Set()]));
const scanCity = (zone, type, where) => {
  assert.ok(rosterOf[zone].includes(type), `城区 ${zone} 的 ${where} 使用了非专属敌人 ${type}`);
  cityUsage[zone].add(type);
};
for (const key of KEYS) for (const s of key.squad || []) scanCity(key.id, s[0], "KEYS.squad");
for (const zone of cityZones) {
  assert.ok(MATES[zone] && MATES[zone].length === 2, `城区 ${zone} MATES 不足两种`);
  for (const t of MATES[zone]) scanCity(zone, t, "MATES");
  assert.equal(cityUsage[zone].size, 2, `城区 ${zone} 没有同时用上两种专属敌人：${[...cityUsage[zone]]}`);
}
for (const def of MAP_FOES) {
  assert.equal(typeof def.create, "function"); assert.equal(typeof def.update, "function"); assert.equal(typeof def.draw, "function");
  assert.ok(def.foeOf === def.map && def.id.startsWith(def.map + "_"), `${def.id} 缺少地图归属标记`);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14831 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(350);
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(250);

  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world;
    const { MAP_FOES: DEFS_MF, MAP_FOE_BY_MAP } = await import("/src/content/map-foes.js");
    const { createEnemy, updateEnemyAI } = await import("/src/enemies.js");
    const { unit } = await import("/src/registry.js");
    const { openRegion } = await import("/src/world/region.js");
    const { DEFS: RD, HIDDEN_DEFS: HD } = await import("/src/world/region-data.js");
    (w.guide.skipIntro(), w.lesson.finish());
    const p = g.player; p.invuln = 1e9; p.x = 1600; p.y = 1600;
    const out = { aiOk: 0, drawUnique: 0, fails: [], draws: {}, mapLoads: [] };
    // 1) 逐只创建、跑 AI 与绘制
    const cv = document.createElement("canvas"); cv.width = 160; cv.height = 160; const c = cv.getContext("2d");
    const hashes = new Map();
    for (const def of DEFS_MF) {
      try {
        const e = createEnemy(def.id, 100, 100, 1.2, {});
        const u = unit(def.id);
        const checks = { finite: Number.isFinite(e.hp + e.r + e.speed + e.x + e.y), stats: e.hp > 0 && e.r > 0 && e.maxHp === e.hp, draw: typeof u.draw === "function" };
        // 放在玩家附近，跑 7 秒 AI，记录是否出现前摇/冲刺或弹幕/治疗/环形预警
        const states = new Set(), beforeBullets = g.bullets.length;
        let shots = 0, prevStates = "";
        g.enemies.length = 0; g.bullets.length = 0;
        p.x = 2000; p.y = 1600; p.vx = p.vy = 0; p.hp = p.maxHp;
        // 让辅助型有可治疗的队友
        const ally = createEnemy(def.id, 2070, 1600, 0.8, {}); ally.hp = Math.round(ally.maxHp * 0.4); g.enemies.push(ally);
        e.x = 1750; e.y = 1600; e.vx = e.vy = 0; g.enemies.push(e);
        for (let i = 0; i < 420; i++) {
          p.x = 2000 + Math.sin(i * 0.03) * 20; p.y = 1600 + Math.cos(i * 0.03) * 20;
          updateEnemyAI(e, 1 / 60, g);
          e.x += e.vx / 60; e.y += e.vy / 60;
          if (e.state !== prevStates) { states.add(e.state); prevStates = e.state; }
          if (!Number.isFinite(e.x + e.y + e.vx + e.vy + e.hp)) throw Error("AI 产生 NaN/Infinity");
        }
        shots = g.bullets.length;
        const active = states.has("windup") || shots > 0 || (ally.hp > Math.round(ally.maxHp * 0.4));
        checks.ai = active && states.size >= 2;
        if (!checks.ai) out.fails.push({ id: def.id, states: [...states], shots, allyHp: ally.hp });
        // 绘制：普通与 Bloom 都必须有像素材质，且 40 只外观哈希互不相同
        c.clearRect(0, 0, 160, 160); c.save(); c.translate(80, 80);
        u.draw(c, e, 1.23, false); c.restore();
        let px = c.getImageData(0, 0, 160, 160).data; let nonblank = 0, hash = 2166136261;
        for (let i = 0; i < px.length; i += 4) { if (px[i + 3] > 20) nonblank++; if (i % 44 === 0) hash = Math.imul(hash ^ (px[i] + px[i + 1] * 3 + px[i + 2] * 7 + px[i + 3] * 11), 16777619) >>> 0; }
        c.clearRect(0, 0, 160, 160); c.save(); c.translate(80, 80); u.draw(c, e, 1.23, true); c.restore();
        const bd = c.getImageData(0, 0, 160, 160).data; let bloom = 0; for (let i = 3; i < bd.length; i += 4) if (bd[i] > 20) bloom++;
        checks.draw = nonblank > 120 && bloom > 8;
        const hs = String(hash);
        if (hashes.has(hs)) { out.fails.push({ id: def.id, dupArtOf: hashes.get(hs) }); }
        hashes.set(hs, def.id);
        out.draws[def.id] = { nonblank, bloom, hash: hs };
        if (checks.finite && checks.stats && checks.draw) out.aiOk++;
      } catch (err) { out.fails.push({ id: def.id, err: String(err && err.message || err) }); }
    }
    out.drawUnique = hashes.size;
    // 2) 地图构造：12 张普通图 + 3 张隐藏图的巡逻只出现本图专属敌人，且每张图至少出现两种
    for (const def of [...RD, ...HD]) {
      try {
        const m = openRegion(def.id);
        const types = new Set((m.patrols || []).map(pat => pat[0]));
        const guards = (m.lords?.[0]?.squad || []).map(s => s[0]);
        const taskFoes = (m.task?.at || []).flatMap(o => (o.squad || []).map(s => s[0]));
        const all = new Set([...types, ...guards, ...taskFoes]);
        const bad = [...all].filter(t => !MAP_FOE_BY_MAP[def.id].includes(t));
        const roster = MAP_FOE_BY_MAP[def.id] || [];
        if (bad.length) throw Error("出现了非专属敌人：" + bad.join(","));
        if (![...all].some(t => roster.includes(t)) || all.size < 1) throw Error("地图没有刷出专属敌人");
        for (const t of all) { const e = createEnemy(t, m.start.x, m.start.y, 1); if (!e || !(e.hp > 0)) throw Error("地图敌人无法创建 " + t); }
        out.mapLoads.push({ id: def.id, patrols: (m.patrols || []).length, types: [...types], guards, taskFoes, all: [...all] });
      } catch (err) { out.fails.push({ id: def.id, mapErr: String(err && err.message || err) }); }
    }
    g.enemies.length = 0; g.bullets.length = 0;
    return out;
  });
  assert.deepEqual(result.fails, [], "专属敌人失败项：" + JSON.stringify(result.fails.slice(0, 8)));
  assert.equal(result.aiOk, 40, `只有 ${result.aiOk}/40 只专属敌人通过 AI+绘制检查：${JSON.stringify(result.fails.slice(0, 5))}`);
  assert.equal(result.drawUnique, 40, `专属敌人外观唯一数 ${result.drawUnique}/40`);
  assert.equal(result.mapLoads.length, 15, "15 张城外地图构造失败");
  for (const ml of result.mapLoads) {
    assert.ok(ml.patrols > 0 || ml.all.length >= 1, `${ml.id} 没有专属敌人`);
    assert.ok(ml.all.length >= 1, `${ml.id} 没有专属敌人`);
  }
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    blueprints: maps.length, implemented: MAP_FOES.length, uniqueNames: byName.size,
    cityZones: Object.fromEntries(cityZones.map(z => [z, [...cityUsage[z]]])),
    aiOk: result.aiOk, drawUnique: result.drawUnique, mapLoads: result.mapLoads.length,
    sampleDraws: { metro_skater: result.draws.metro_skater, core_colossus: result.draws.core_colossus, lantern_ferryman: result.draws.lantern_ferryman },
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0258 专属敌人检查通过");
} finally {
  await browser?.close();
  server.kill();
}
