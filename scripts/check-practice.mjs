// 雨港木人：打倒过人以后按 G 练重击、完美弹反、擦身闪子弹；第一次用的兵器，在存档点旁可以先练几下
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-practice.mjs   ONLY=katana,bow 只跑几把   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const enter = async (weapon, { kills = 9, step = 2, ...more } = {}) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(`${weapon} ${e.message}`)); page.setDefaultTimeout(40000);
  await page.addInitScript(o => localStorage.setItem("starblade_adventure_v1", JSON.stringify(o)), { introSeen: true, lesson: "done", ch1Plan: 2, ch1Step: step, ch1Fights: ["first_fight"], keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600, ...more });
  await page.goto(url); await page.waitForFunction(() => window.__STARBLADE_COMPANION__ && window.__STARBLADE_MASTERY__);
  await page.evaluate(([id, kills]) => { window.__STARBLADE_MASTERY__.getEntry(id).kills = kills; window.__STARBLADE__.selectWeapon(id); }, [weapon, kills]);
  await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world, l = w.lesson, p = g.player; g._loop = () => {}; g.audio.muted = true; g.enemies = [];
    const T = window.T = {
      key: (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, cancelable: true })),
      tap(code) { T.key(code, true); T.tick(2); T.key(code, false); T.tick(1); },
      tick(n = 1) { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); },
      until(test, frames, note) { let n = 0; while (!test() && n < frames) { T.tick(); n++; } if (!test()) throw Error(`${g.weapon.id} ${note} · mode=${l.mode} step=${l.stepId} missed=${l.missed} demo=${l.demo.active} x=${p.x | 0} y=${p.y | 0}`); return n / 60; },
      stand(x, y) { Object.assign(p, { x, y, vx: 0, vy: 0 }); T.tick(2); },
      aim() { g.mouseX = g.viewW / 2 + (l.dummy.x - g.camX) * g.camScale; g.mouseY = g.viewH / 2 + (l.dummy.y - g.camY) * g.camScale; },
      reach: () => (g.weapon.id === "bow" ? 220 : g.weapon.baseRange * p.rangeMult * 0.7 + 15),
    };
  });
  return page;
};
const shot = async (page, name) => { if (!shots) return; await page.evaluate(() => { const g = window.__STARBLADE__; g._syncHud(); g._render(); }); await page.screenshot({ path: `${shots}/${name}.png` }); };

const drill = async weapon => {
  const page = await enter(weapon);
  const r = await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world, l = w.lesson, T = window.T, p = g.player, out = { demos: {} };
    T.stand(550, 1700); out.offer = l.offer?.mode; const story = w.save.ch1Step; T.tap("KeyG"); out.started = [l.mode, l.steps.join(), document.body.classList.contains("lesson-on"), getComputedStyle(document.getElementById("hud")).visibility];
    for (const id of ["combo", "perfect", "graze"]) {
      if (l.stepId !== id) throw Error(`应该在 ${id}，实际 ${l.stepId}`);
      // 不动：三次没做到就示范，示范做到了也不算
      const waited = T.until(() => l.demo.active, 60 * 27, `${id} 没有示范`), seen = { landed: false, deflect: false, dodge: 0, slow: false }, dodges = g.stats.perfectDodges;
      const seconds = T.until(() => { seen.landed ||= l.demo.landed; seen.deflect ||= l.wobble > 0.5; seen.slow ||= g.timeScale < 0.5; return !l.demo.active; }, 60 * 12, `${id} 示范停不下来`);
      seen.dodge = g.stats.perfectDodges - dodges; out.demos[id] = { ...seen, waited, seconds, same: l.stepId === id };
      // 自己来
      if (id === "combo") { T.stand(l.dummy.x + T.reach(), l.dummy.y); T.aim(); g.lmbDown = true; if (g.weapon.chargePrimary) g.weapon.onPrimaryDown(g); let n = 0; while (!(l.wait > 0) && n++ < 400) { T.aim(); if (g.weapon.id === "bow" && n === 56) { g.lmbDown = false; g.weapon.onPrimaryUp(g); } if (g.weapon.id === "greatsword" && n === 125) g.lmbDown = false; /* 蓄满了松手 */ T.tick(); } g.lmbDown = false; if (g.weapon.id !== "bow") g.weapon.onPrimaryUp?.(g); if (!(l.wait > 0)) throw Error(`${g.weapon.id} 打完一套还不算 · mode=${l.mode} step=${l.stepId} demo=${l.demo.active} 离木人 ${Math.hypot(p.x - l.dummy.x, p.y - l.dummy.y) | 0} 敌人 ${g.enemies.filter(e => e.alert).length}`); out.combo = n / 60; }
      if (id === "perfect") { T.stand(l.dummy.x + 95, l.dummy.y); const [soon, late] = g.weapon.id === "hammer" ? [0.5, 0.65] : [0.8, 0.9]; /* 锤子落地要 0.1 秒 */ T.until(() => l.arm > soon && l.arm < late, 400, "不出拳"); const before = l.missed; g.buffers.parry = 0.14; T.until(() => l.arm === 0, 60, "没打过来"); out.early = [l.wait > 0, l.missed - before]; T.tick(20); T.stand(l.dummy.x + 95, l.dummy.y); /* 弓会跳开，走回来 */ T.until(() => l.arm > 0.96, 400, "不出拳"); p.parryCd = 0; g.buffers.parry = 0.14; T.until(() => l.wait > 0, 30, "准时弹开还不算"); }
      if (id === "graze") { T.stand(l.dummy.x + 60, l.dummy.y); out.tooClose = l._instruction().text; T.stand(l.dummy.x + 240, l.dummy.y); T.until(() => l.orb, 400, "没有子弹"); const hp = p.hp; T.until(() => !l.orb, 400, "子弹不消失"); out.hitFree = p.hp === hp; T.until(() => l.orb && Math.hypot(l.orb.x - p.x, l.orb.y - p.y) < 62, 600, "子弹没飞过来"); T.key("ArrowLeft", true); g.buffers.dash = 0.14; T.tick(3); T.key("ArrowLeft", false); if (!(l.wait > 0)) throw Error("擦身闪过还不算"); }
      T.until(() => l.stepId !== id || !l.active, 240, `${id} 做到了却不往下走`);
    }
    g._syncHud(); out.end = [l.active, document.body.classList.contains("lesson-on"), g.bullets.filter(b => !b.friendly).length, w.save.ch1Step === story, w.save.magLocks.length, w.save.lesson, p.hp === p.maxHp, w.blocksCombatInput, g.keys.size]; out.again = l.offer?.mode;
    // 不练的时候砍它，它也会晃
    T.tick(60); T.stand(l.constructor && 490 + T.reach(), 1700); g.mouseX = g.viewW / 2 + (490 - g.camX) * g.camScale; g.mouseY = g.viewH / 2 + (1700 - g.camY) * g.camScale; return out;
  });
  assert.equal(r.offer, "drill"); assert.deepEqual(r.started, ["drill", "combo,perfect,graze", true, "hidden"]);
  assert.ok(r.demos.combo.landed && r.demos.combo.slow, `${weapon} 重击示范 ${JSON.stringify(r.demos.combo)}`); assert.ok(r.demos.perfect.deflect && r.demos.perfect.slow, `${weapon} 完美弹反示范 ${JSON.stringify(r.demos.perfect)}`); assert.equal(r.demos.graze.dodge, 1, `${weapon} 擦身示范 ${JSON.stringify(r.demos.graze)}`);
  for (const [id, d] of Object.entries(r.demos)) assert.ok(d.same && d.seconds < 10, `${weapon} ${id} ${JSON.stringify(d)}`);
  assert.deepEqual(r.early, [false, 1], "按早了也算完美"); assert.match(r.tooClose, /远一点/); assert.ok(r.hitFree, "练招掉血了");
  assert.deepEqual(r.end, [false, false, 0, true, 0, "done", true, false, 0]); assert.equal(r.again, "drill");
  await page.context().close();
};

try {
  const list = process.env.ONLY?.split(",") || WEAPON_IDS;
  for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map(drill));

  // 没用过的兵器：站在存档点旁才问；第一场架打完之前不问；用熟了不问；练过不再问
  let page = await enter("hammer", { kills: 0 });
  const fresh = await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world, l = w.lesson, T = window.T, p = g.player, out = {}; w.story.update = () => {}; T.stand(700, 1735); out.offer = l.offer?.mode;
    w.save.ch1Step = 1; out.before = l.offer; w.save.ch1Step = 2; T.stand(1000, 1700); out.far = l.offer; T.stand(700, 1735);
    T.tap("KeyG"); out.steps = l.steps.join(); out.seen = w.map.sight(p.x, p.y, l.dummy.x, l.dummy.y); out.text = l._instruction().text; return out;
  });
  assert.deepEqual([fresh.offer, fresh.before, fresh.far, fresh.steps, fresh.seen], ["weapon", null, null, "slash,combo,parry", true]);
  const after = await page.evaluate(() => { const g = window.__STARBLADE__, l = g.world.lesson, T = window.T, out = {}; T.key("Enter", true); T.tick(80); T.key("Enter", false); out.active = l.active; T.stand(700, 1735); out.offer = l.offer; out.asked = [...l.asked]; return out; });
  assert.deepEqual(after, { active: false, offer: null, asked: ["hammer"] }); await page.context().close();
  page = await enter("hammer", { kills: 5 }); assert.equal(await page.evaluate(() => { window.T.stand(700, 1735); return window.__STARBLADE__.world.lesson.offer; }), null, "用熟的兵器还在问"); await page.context().close();
  // 城外的存档点旁也能练
  page = await enter("scythe", { kills: 0, map: "garden", ch1Done: true, keys: ["harbor", "market", "forge", "ice"], met: true, shrine: "" });
  const outside = await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world, l = w.lesson, T = window.T, s = w.map.shrines[0]; w.enemies = g.enemies = []; T.stand(s.x + 40, s.y + 40); g.enemies = []; T.tick(2); const offer = l.offer?.mode; g.enemies = []; T.tap("KeyG"); return [w.map.id, offer, l.mode, l.active && w.map.walkable(l.dummy.x, l.dummy.y, 20)]; });
  assert.deepEqual(outside, ["garden", "weapon", "weapon", true]); await page.context().close();

  // 有人打过来、走远了，就不练了；练的时候不掉血
  page = await enter("katana");
  const stops = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, l = w.lesson, T = window.T, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"); w.story.update = () => {};
    T.stand(550, 1700); T.tap("KeyG"); const foe = createEnemy("rusher", p.x + 120, p.y, 1); foe.alert = true; g.enemies = [foe]; T.tick(1); out.foe = [l.active, document.body.classList.contains("lesson-on")]; out.offer = l.offer; g.enemies = []; T.tick(2);
    T.stand(550, 1700); T.tap("KeyG"); const on = l.active; T.stand(1130, 1700); out.away = [on, l.active];
    // 平时砍它也会晃
    T.stand(565, 1700); T.tick(40); g.mouseX = g.viewW / 2 + (490 - g.camX) * g.camScale; g.mouseY = g.viewH / 2 + (1700 - g.camY) * g.camScale; T.tick(1); g.buffers.slash = 0.14; T.tick(3); out.wobble = l.postWobble > 0.1; return out;
  });
  assert.deepEqual(stops, { foe: [false, false], offer: null, away: [true, false], wobble: true });
  if (shots) {
    await page.evaluate(() => { const T = window.T; T.tick(60); T.stand(560, 1712); T.tick(60); }); await shot(page, "练招-提示");
    await page.evaluate(() => { const T = window.T, l = window.__STARBLADE__.world.lesson; T.tap("KeyG"); T.tick(30); }); await shot(page, "练招-重击");
    await page.evaluate(() => { const T = window.T, l = window.__STARBLADE__.world.lesson; l._next(); T.stand(585, 1700); T.until(() => l.arm > 0.94, 300, "不出拳"); }); await shot(page, "练招-完美弹反");
    await page.evaluate(() => { const T = window.T, l = window.__STARBLADE__.world.lesson, p = window.__STARBLADE__.player; l._next(); T.stand(730, 1700); T.until(() => l.orb && Math.hypot(l.orb.x - p.x, l.orb.y - p.y) < 110, 400, "没有子弹"); }); await shot(page, "练招-擦身");
  }
  await page.context().close();
  assert.deepEqual(errors, []);
  console.log(`ok ${list.length} 把兵器都能在木人旁练；三次没做到会示范；没用过的兵器先问一句；有人打过来就停，不掉血`);
} finally { await browser.close(); server.close(); }
