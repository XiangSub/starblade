// V0130 舰队配合：水母造掩体、狙击手占位、犀兽赶人；以及霜械舰队真的会在水厂出现。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-frost-coop.mjs   （SHOTS=目录 存截图）
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14871";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.on("pageerror", e => errors.push(e.message)); page.on("console", m => m.type() === "error" && errors.push(m.text()));
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, met: true, ch1Done: true, keys: ["harbor", "market", "forge", "ice"], shrine: "ice", been: ["city"] })));
  await page.goto(`http://127.0.0.1:${port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__ && window.__STARBLADE_FROST_COOP__);
  await page.waitForTimeout(400); await page.click("#btn-adventure"); await page.waitForTimeout(500);
  const result = await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, coop = window.__STARBLADE_FROST_COOP__, fleet = window.__STARBLADE_FROST_FLEET__, map = w.map;
    g._loop = () => {}; window.__STARBLADE_COMPANION__.update = () => {}; w.skipAreaEntry?.();
    const step = n => { for (let i = 0; i < n; i++) { p.invuln = 1e9; g._stepPlaying(1 / 60); } }, go = (x, y) => Object.assign(p, { x, y, vx: 0, vy: 0, safeX: undefined }), out = {};
    // 三种状态各派谁守水厂
    out.posts = {}; for (const phase of ["aftermath", "night"]) { w.phases.enterMap(map, phase); const cold = g.enemies.filter(e => e.post && !e.isBoss && !e.squad && map.area(e.post[0][0], e.post[0][1]) === "ice"); out.posts[phase] = [...new Set(cold.map(e => e.type))]; out.warm = [...(out.warm || []), ...g.enemies.filter(e => e.frostFleet && map.area(e.x, e.y) !== "ice").map(e => e.type)]; }
    // 装成星尘的鱼：远处不动、不露馅；走近才咬
    const fish = g.enemies.find(e => e.type === "frost_angler"); const beside = r => { for (let i = 0; i < 24; i++) { const x = fish.x + Math.cos(i * Math.PI / 12) * r, y = fish.y + Math.sin(i * Math.PI / 12) * r; if (map.walkable(x, y, 18)) return [x, y]; } throw Error(`鱼旁边 ${r} 处没有能站的地方`); }; g.enemies = [fish]; go(...beside(240)); step(60); out.fishHidden = fish.disguised && !fish.alert; out.fishWhere = [Math.round(Math.hypot(p.x - fish.x, p.y - fish.y)), fish.alert, fish.disguised, fish.hp / fish.maxHp]; go(...beside(60)); step(20); out.fishBites = !fish.disguised;
    // 舱：到点放人，放出来的都站在地上
    w.phases.enterMap(map, "night"); const pod = g.enemies.find(e => e.type === "cryo_pod"); g.enemies = [pod]; const born = []; g.events.on("frost:pod_thawed", d => born.push(...d.spawned)); go(pod.x + 90, pod.y); pod.alert = true; step(60 * 7); out.podBorn = born.length; out.podGround = born.every(e => map.walkable(e.x, e.y, 10)) && born.every(e => e.maxHp > 120);
    // 三人小队在水厂街上配合
    g.enemies.length = 0; fleet.barricades.length = 0; go(700, 900); const trio = coop.spawnFrostTrio(700, 900); step(30); out.engaged = coop.coopActive; const seen = { aim: 0, covered: 0 }; let bad = 0, lastShot = 0;
    for (let i = 0; i < 60 * 24; i++) { go(700 + Math.sin(i / 90) * 60, 900); for (const e of Object.values(trio)) e.hp = e.maxHp; step(1); if (trio.sniper.state === "snipe_aim") { seen.aim++; lastShot = i; } if (coop.trio?.inCoverPosition) seen.covered++; for (const e of Object.values(trio)) if (!e.floating && !map.walkable(e.x, e.y, 6)) bad++; }
    out.stats = { ...coop.stats }; out.seen = seen; out.bad = bad; out.lastShot = lastShot;
    window.trio = trio; step(1); g.camX = 700; g.camY = 900; g._render();
    // 倒下一个就各打各的，不留旧指令
    trio.rhino.hp = 0; g._killEnemy(trio.rhino); step(3); out.broken = !coop.coopActive && !trio.sniper.coopOrder && !trio.jelly.coopOrder;
    // 还没发现玩家的三种敌人不会配合
    g.enemies.length = 0; const calm = coop.spawnFrostTrio(700, 900); for (const e of Object.values(calm)) { e.alert = false; e.leg = 0; e.post = [[e.x, e.y], [e.x, e.y]]; } go(2200, 1700); step(5); out.calm = !coop.coopActive;
    return out;
  });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/frost-coop.png` });
  assert.deepEqual(errors, [], errors.join("\n"));
  for (const id of ["icicle_jelly", "frost_sniper", "frost_rhino", "cryo_sprayer", "frost_hermit"]) assert.ok(result.posts.aftermath.includes(id), `事发后的水厂没有 ${id}`);
  for (const id of ["snow_wraith", "frost_angler", "cryo_pod"]) assert.ok(result.posts.night.includes(id), `深夜的水厂没有 ${id}`);
  assert.deepEqual(result.warm, [], "霜械舰队跑到不冷的区了");
  assert.ok(result.fishHidden, `诱灯鱼还没靠近就露馅 ${result.fishWhere}`); assert.ok(result.fishBites, "走到跟前诱灯鱼没有咬");
  assert.ok(result.podBorn >= 2 && result.podGround, `冬眠舱放出 ${result.podBorn} 个，或站到了墙里`);
  assert.ok(result.engaged, "三种同场没有配合"); assert.ok(result.stats.coverBuilt >= 1, "水母没有造掩体"); assert.ok(result.seen.covered > 60, "狙击手没有躲到掩体后面"); assert.ok(result.stats.rhinoHerdCharges >= 2, "犀兽没有赶人");
  assert.ok(result.seen.aim > 60 && result.lastShot > 60 * 14, "狙击手后来不再开枪，多半卡住了"); assert.equal(result.bad, 0, "有敌人走进墙里或深渊");
  assert.ok(result.broken, "少了一个还在按旧指令走"); assert.ok(result.calm, "没发现玩家也在配合");
  console.log("舰队配合检查通过", JSON.stringify({ 掩体: result.stats.coverBuilt, 占位帧: result.seen.covered, 瞄准帧: result.seen.aim, 赶人: result.stats.rhinoHerdCharges }));
} finally { await browser?.close(); server.kill(); }
