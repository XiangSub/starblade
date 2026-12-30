// 首领登场：第一次见面放一次对决画面，画面收起之前首领和手下都不出手；倒下重来、叫来帮手时不再放。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-boss-entrance.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14933";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, met: true, ch1Done: true, keys: ["harbor", "market", "forge", "ice"], seals: ["metro", "wreck", "garden", "park", "temple", "prison", "clock", "mirror"], been: ["city"], shrine: "harbor", clock: 1 })));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city");
  // 轮到打它那一步，走近了才醒；离得远不醒，隔着远处先动手会醒
  const early = await page.evaluate(async () => {
    const { stepIndex } = await import("/src/world/chapter-ids.js");
    const g = window.__STARBLADE__, w = g.world, p = g.player, live = g._loop; g._loop = () => {};
    const spotNear = (map, lord, far) => { for (let a = 0; a < 6.28; a += 0.2) { const x = lord.x + Math.cos(a) * far, y = lord.y + Math.sin(a) * far; if (map.walkable(x, y, 20) && map.sight(lord.x, lord.y, x, y)) return [x, y]; } return null; };
    const wakes = (far, hit) => {
      Object.assign(w.save, { keys: [], ch1Done: false, ch1Step: stepIndex("lord_harbor") }); const city = w._mapOf("city"); w._load(city, city.start); w.skipAreaEntry();
      const lord = g.enemies.find(e => e.type === "lord_harbor"), [x, y] = spotNear(city, lord, far); Object.assign(p, { x, y, safeX: undefined });
      if (hit) g.damageEnemy(lord, 5, false, 0, 0);
      for (let i = 0; i < 150; i++) { p.invuln = 1e9; p.x = x; p.y = y; g._stepPlaying(1 / 60); }
      return !!lord.alert;
    };
    const out = { near: wakes(280), far: wakes(620), struck: wakes(620, true) };
    g._loop = live; Object.assign(w.save, { keys: ["harbor", "market", "forge", "ice"], ch1Done: true }); return out;
  });
  assert.deepEqual(early, { near: true, far: false, struck: true }, `首领醒来的时机不对：${JSON.stringify(early)}`);
  const seen = await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, intro = g.duelIntro, out = {};
    g._loop = () => {};
    const showOpponent = intro.showOpponent.bind(intro); let shown = [];
    intro.showOpponent = (o, opts) => { shown.push(o.name); showOpponent(o, opts); };
    // 走近首领，看多久之后有人出手；skipAt 是第几秒按键跳过
    const meet = (seconds, skipAt) => {
      const busy = e => e.hp > 0 && (e.alert || !e.post) && !["idle", undefined].includes(e.state); let first = null, bossFirst = null, who = "";
      for (let i = 0; i < seconds * 60; i++) {
        p.invuln = 1e9; if (i === Math.round(skipAt * 60)) intro.skip();
        g._stepPlaying(1 / 60); if (i % 3 === 0) g._syncHud();
        if (first === null && g.enemies.some(busy)) { first = i / 60; who = JSON.stringify([...g.enemies.filter(busy).map(e => [e.type, e.state, !!e.isBoss])]); }
        if (bossFirst === null && g.enemies.some(e => e.isBoss && busy(e))) bossFirst = i / 60;
      }
      return { first, bossFirst, who };
    };
    const map = w._mapOf("power"), go = () => { w._load(map, map.start); w.save.tasks.power = (map.task?.at || []).map((_, i) => i); w._load(map, map.start); w.skipAreaEntry(); const l = map.lords[0], [x, y] = map.street(l.x - 130, l.y + 60); Object.assign(p, { x, y, safeX: undefined }); g.camX = x; g.camY = y; };
    go(); shown = []; out.patient = meet(4, 99); out.firstShown = [...shown];
    p.invuln = 0; w.fall(); for (let i = 0; i < 120; i++) g._stepPlaying(1 / 60); go(); shown = []; meet(2, 99); out.again = [...shown];
    // 另一个首领：0.4 秒就按键跳过，不能干等
    const beast = w._mapOf("beast"); w.save.tasks.beast = (beast.task?.at || []).map((_, i) => i); w._load(beast, beast.start); w.skipAreaEntry(); { const l = beast.lords[0], [x, y] = beast.street(l.x - 130, l.y + 60); Object.assign(p, { x, y, safeX: undefined }); g.camX = x; g.camY = y; }
    out.quick = meet(3, 0.4);
    // 最终决战：叫来的帮手贴着主角，血条和对决画面仍然是巨像
    const city = w._mapOf("city"); w._load(city, city.start); w.skipAreaEntry(); shown = []; w._summon(); Object.assign(p, { x: w.boss.x + 260, y: w.boss.y + 120, safeX: undefined }); meet(1, 0.2);
    w.call(w.boss, "lord_mirror", 1); const helper = g.enemies.find(e => e.caller === w.boss.id && e.isBoss); const names = new Set(), draw = g.ui.syncBoss?.bind(g.ui);
    for (let i = 0; i < 90; i++) { p.invuln = 1e9; helper.x = p.x + 50; helper.y = p.y; g._stepPlaying(1 / 60); g._syncHud(); names.add(document.getElementById("boss-name")?.textContent); }
    return { ...out, final: [...shown], names: [...names], draw: !!draw };
  });
  assert.deepEqual(errors, [], errors.join("\n"));
  assert.deepEqual(seen.firstShown, ["雷塔之心"], "第一次见面应该放一次对决画面");
  assert.ok(seen.patient.first === null || seen.patient.first >= 2.4, `对决画面还盖着，${seen.patient.first} 秒就有人出手 ${seen.patient.who}`);
  assert.ok(seen.patient.bossFirst !== null && seen.patient.bossFirst < 3.6, "画面收起后首领一直不出手");
  assert.deepEqual(seen.again, [], "倒下重来又放了一遍对决画面");
  assert.ok(seen.quick.bossFirst !== null && seen.quick.bossFirst < 1.8, `按键跳过之后还要干等到 ${seen.quick.bossFirst} 秒`);
  assert.deepEqual(seen.final, ["星渊巨像"], `最终决战里又插进来别的对决画面：${seen.final.join("、")}`);
  assert.deepEqual(seen.names, ["星渊巨像"], `最终决战的血条变成了：${seen.names.join("、")}`);
  console.log(`首领登场检查通过：不跳过时 ${seen.patient.first?.toFixed(1)} 秒后才出手，跳过时 ${seen.quick.bossFirst.toFixed(1)} 秒；重来和叫帮手都不再放。`);
} finally {
  await browser?.close();
  server.kill();
}
