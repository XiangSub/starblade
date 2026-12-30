// 主线第一章不会卡住：首领倒在哪，钥匙就在哪，指引跟着指过去
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-first-steps.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14893";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.on("pageerror", e => errors.push(e.message)); page.on("console", m => m.type() === "error" && errors.push(m.text()));
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", ch1Step: 1, shrine: "harbor", visitedShrines: ["harbor"] })));
  await page.goto(`http://127.0.0.1:${port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForTimeout(500);
  const r = await page.evaluate(async () => {
    const { KEYS } = await import("/src/world/city-data.js"), { CHAPTER_1_STEPS } = await import("/src/world/story-ch1.js");
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = { keys: [], seals: [] };
    g._loop = () => {}; window.__STARBLADE_COMPANION__.update = () => {}; w.skipAreaEntry?.();
    const step = n => { for (let i = 0; i < n; i++) { p.invuln = 1e9; g._stepPlaying(1 / 60); } };
    const stand = (x, y) => { Object.assign(p, { x, y, vx: 0, vy: 0, safeX: undefined }); };
    // 教学时木人旁边没有油桶，学完放回来
    const { FirstLesson } = await import("/src/world/first-lesson.js"), near = () => g.barrels.filter(b => FirstLesson.isRoom(b)).length; out.barrels = [near()];
    w.save.lesson = "on"; w.placeBarrels(); out.barrels.push(near()); w.lesson.finish(); out.barrels.push(near());
    for (const [i, at] of [0, 1, 2].map(i => [i, CHAPTER_1_STEPS.find(o => o.boss === KEYS[i].id).step])) {
      Object.assign(w.save, { ch1Step: at - 1, forgeSwitch: false, keys: KEYS.slice(0, i).map(k => k.id) }); w.populate(); const key = KEYS[i], lord = g.enemies.find(e => e.isLord && e.key?.id === key.id), [x, y] = w.map.street(key.x - 260, key.y - 160);
      const marks = () => { let n = 0; const pen = new Proxy({}, { get: (_, key) => key === "stroke" || key === "fill" ? () => n++ : () => {}, set: () => true }); w.guide.drawBelow(pen, 0); return n; };
      stand(...w.map.street(key.x, key.y + 60)); g.camX = p.x; g.camY = p.y; w.view.look(g.camX, g.camY, g.viewW / g.camScale, g.viewH / g.camScale); const calm = marks(); lord.alert = true; const fighting = marks(), distance = w.guide.buildObjective().distance; lord.alert = false;
      const before = w.guide.buildObjective().target; Object.assign(lord, { x, y, hp: 1 }); g.damageEnemy(lord, 1e5, true, 0, 0, false); const drop = w.drops.find(d => d.id === key.id), to = w.guide.buildObjective(); stand(key.x, key.y - 400); step(2);
      out.keys.push({ at, calm, fighting, distance, home: [key.x, key.y], before: [before.x, before.y], drop: [drop.x, drop.y], target: [to.target.x, to.target.y], how: to.how }); w.drops.length = 0;
    }
    Object.assign(w.save, { ch1Done: true, ch1Step: CHAPTER_1_STEPS.length, keys: ["harbor", "market", "forge"] }); w.drops.push({ ...KEYS[3], x: 700, y: 900 }); out.late = w.guide.buildObjective().target;
    // 先后打倒两个首领都没捡钥匙：两把都要在地上，指引先带去其中一把，捡完再去另一把
    Object.assign(w.save, { met: true, ch1Done: true, ch1Step: CHAPTER_1_STEPS.length, keys: ["harbor", "market"], forgeSwitch: true }); w.populate(); w.drops.length = 0; w.drops.push({ x: 700, y: 1500, heal: 0.35, color: "#5ef2c2" }); stand(610, 1400);
    for (const id of ["ice", "forge"]) { const lord = g.enemies.find(e => e.isLord && e.key?.id === id); lord.hp = 1; g.damageEnemy(lord, 1e5, true, 0, 0, false); } out.both = w.drops.map(d => d.id || "回血");
    for (const id of ["ice", "forge"]) { const d = w.drops.find(o => o.id === id); if (d) { stand(d.x, d.y); step(3); } } out.taken = [...w.save.keys];
    // 城外的封印也一样
    for (const id of ["metro", "garden"]) {
      const map = w._mapOf(id); w.save.seals = []; w.save.tasks[id] = (map.task?.at || []).map((_, i) => i); w._load(map, map.start); const lord = g.enemies.find(e => e.isLord);
      const [x, y] = map.street(map.lords[0].x + 220, map.lords[0].y + 60);
      Object.assign(lord, { x, y, hp: 1 });
      g.damageEnemy(lord, 1e5, true, 0, 0, false);
      const drop = w.drops.find(d => d.lord);
      // 隔岛时先指交通点，实际终点必须仍是掉落点。上岛后直接指封印。
      const far = w.guide.buildObjective(), end = far.destination || far.target;
      stand(x, y);
      const to = w.guide.buildObjective();
      out.seals.push({ id, end: [end.x, end.y], crossing: far.destination && far.target.kind, drop: drop && [drop.x, drop.y], target: [to.target.x, to.target.y], how: to.how, home: [map.lords[0].x, map.lords[0].y] });
    }
    return out;
  });
  assert.ok(r.barrels[0] > 0 && r.barrels[1] === 0 && r.barrels[2] === r.barrels[0], `教学时木人旁边的油桶：平时、教学中、学完 = ${r.barrels}`);
  for (const k of r.keys) { assert.ok(k.calm > 0, `第 ${k.at} 步还没打就看不到路标`); assert.deepEqual([k.fighting, k.distance], [0, null], `第 ${k.at} 步正打着首领，还标着它原来站的地方`); assert.deepEqual(k.before, k.home, `第 ${k.at} 步打之前应指着首领的地盘`); assert.deepEqual(k.target, k.drop, `第 ${k.at} 步钥匙掉在 ${k.drop}，指引却指着 ${k.target}`); assert.match(k.how, /捡/); }
  assert.deepEqual(r.both, ["ice", "forge"], "后一个首领倒下，把前一个没捡的钥匙清掉了"); assert.deepEqual(r.taken, ["harbor", "market", "ice", "forge"], "两把都在地上，却没有都捡到");
  for (const s of r.seals) {
    assert.ok(s.drop, `${s.id} 的首领倒下没掉封印`);
    assert.notDeepEqual(s.drop, s.home);
    assert.deepEqual(s.end, s.drop, "跨岛路线偏离封印掉落点");
    if (s.id === "garden") assert.equal(s.crossing, "pad", "远处封印应先指向跳台");
    assert.deepEqual(s.target, s.drop, `${s.id} 的封印掉在 ${s.drop}，指引却指着 ${s.target}`);
    assert.match(s.how, /捡/);
  }
  assert.deepEqual([r.late.x, r.late.y], [700, 900], "第二章的钥匙掉在别处时指错了");
  assert.deepEqual(errors, []);
  console.log("第一章不卡住：三把钥匙、两道封印都指到掉落的地方，先后打倒两个首领都捡得到。");
} finally { await browser?.close(); server.kill(); }
