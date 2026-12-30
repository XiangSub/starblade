// 指引不能让人干等，也不能指着空地：街上没怪了清场就算完；首领倒下后目标改成捡地上的钥匙或封印，城里城外都一样。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-objective-target.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
const errors = [];
// 用一份存档进城，并准备好几个工具
async function play(save) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(40000);
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(value => { if (value && !localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", value); }, save && JSON.stringify(save));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.evaluate(() => { window.__STARBLADE_COMPANION__.update = () => {}; });
  await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.story);
  await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world; w.guide.skipIntro?.(); w.streetEvents.update = () => {}; w.mercy = () => {};
    window.t = {
      step: seconds => { for (let i = 0; i < seconds * 60; i++) { g.player.invuln = 1e9; g.player.hp = g.player.maxHp; g._stepPlaying(1 / 60); } },
      put: (x, y) => Object.assign(g.player, { x, y, vx: 0, vy: 0, safeX: undefined }),
      objective: () => { const o = w.guide.buildObjective(); return { title: o.title, x: Math.round(o.target?.x), y: Math.round(o.target?.y), how: o.how }; },
      kill: e => { e.hp = 1; g.damageEnemy(e, 1e6, true, 0, 0, false); },
      patrols: area => g.enemies.filter(e => e.spec && e.hp > 0 && w.map.area(e.spec[1], e.spec[2]) === area),
    };
  });
  return page;
}
// 把首领引到离原位很远的地方再打倒，看目标跟到哪
const fellFar = (page, type, x, y) => page.evaluate(({ type, x, y }) => {
  const g = window.__STARBLADE__, w = g.world, t = window.t, lord = g.enemies.find(e => e.type === type), post = lord && [Math.round(lord.x), Math.round(lord.y)];
  if (!lord) return { missing: type, there: g.enemies.filter(e => e.isBoss).map(e => e.type) };
  Object.assign(lord, { x, y }); t.put(x + 400, y); t.kill(lord); t.step(0.2);
  const drop = w.drops[0]; return { post, drop: drop && [Math.round(drop.x), Math.round(drop.y)], objective: t.objective() };
}, { type, x, y });
try {
  // 1) 新玩家第二步：把雨港的巡逻打光就进下一步，不用等重生
  let page = await play({ lesson: "done", introSeen: true, ch1Step: 1, shrine: "harbor", been: ["city"] });
  let r = await page.evaluate(() => { const g = window.__STARBLADE__, t = window.t; t.put(610, 1752); t.step(0.2); const before = t.objective().title, n = t.patrols("harbor").length; for (const e of t.patrols("harbor")) t.kill(e); t.step(4); return { before, n, step: g.world.save.ch1Step, after: t.objective().title }; });
  assert.ok(r.n > 0, "雨港没有巡逻可打"); assert.equal(r.step, 2, `雨港只有 ${r.n} 个巡逻，打光以后还停在「${r.after}」`);
  // 提前惊动首领、在别处打倒：目标改成捡钥匙，捡完进下一步
  r = await fellFar(page, "lord_harbor", 820, 1735);
  assert.match(r.objective.title, /捡.*雨钥匙/); assert.deepEqual([r.objective.x, r.objective.y], r.drop, `目标 ${JSON.stringify(r.objective)}，钥匙在 ${r.drop}`);
  r = await page.evaluate(() => { const g = window.__STARBLADE__, d = g.world.drops[0]; window.t.put(d.x, d.y); window.t.step(4); return { keys: g.world.save.keys, step: g.world.save.ch1Step, title: window.t.objective().title }; });
  assert.deepEqual(r.keys, ["harbor"]); assert.equal(r.step, 3, "捡了钥匙却没有进下一步"); assert.doesNotMatch(r.title, /捡/);
  await page.close();

  // 2) 教学期间城里没有怪，清场那步不能因此自己过掉
  page = await play(null);
  r = await page.evaluate(() => { const g = window.__STARBLADE__; g.world.save.ch1Step = 1; window.t.step(5); return { lesson: g.world.lesson.active, foes: g.enemies.length, step: g.world.save.ch1Step }; });
  assert.deepEqual(r, { lesson: true, foes: 0, step: 1 });
  await page.close();

  // 3) 第二章的钥匙
  page = await play({ lesson: "done", introSeen: true, met: true, ch1Done: true, ch1Step: 10, forgeSwitch: true, keys: ["harbor", "market", "forge"], shrine: "ice", been: ["city"] });
  r = await fellFar(page, "lord_ice", 700, 700);
  assert.match(r.objective?.title || JSON.stringify(r), /捡.*冰钥匙/); assert.deepEqual([r.objective.x, r.objective.y], r.drop);
  // 4) 城外的封印
  r = await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world, m = w._mapOf("metro"); w.save.keys = ["harbor", "market", "forge", "ice"]; w.save.tasks.metro = m.task.at.map((_, i) => i); w._load(m, m.start); window.t.step(0.3); return g.enemies.filter(e => e.isBoss).map(e => [e.type, Math.round(e.x), Math.round(e.y)]); });
  assert.equal(r[0]?.[0], "lord_metro", "首领没有现身"); const [, x, y] = r[0];
  r = await fellFar(page, "lord_metro", x - 260, y);
  assert.match(r.objective.title, /捡/); assert.deepEqual([r.objective.x, r.objective.y], r.drop);
  r = await page.evaluate(() => { const g = window.__STARBLADE__, d = g.world.drops[0]; window.t.put(d.x, d.y); window.t.step(1); return { seals: g.world.save.seals, title: window.t.objective().title }; });
  assert.deepEqual(r.seals, ["metro"]); assert.doesNotMatch(r.title, /捡|击败/);
  await page.close();

  // 5) 打倒一个首领没捡钥匙，又打倒另一个：两把都得留在地上，不然这一局永远集不齐
  page = await play({ lesson: "done", introSeen: true, ch1Step: 2, shrine: "harbor", been: ["city"] });
  r = await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world, t = window.t, slay = type => { const e = g.enemies.find(o => o.type === type); t.put(e.x + 120, e.y); t.kill(e); t.step(0.2); };
    slay("lord_ice"); w.drops.push({ x: 1, y: 1, color: "#5ef2c2", heal: 0.35 }); slay("lord_harbor");
    const lying = w.drops.map(d => d.id || "回血").sort();
    for (const d of [...w.drops]) { t.put(d.x, d.y); t.step(0.4); }
    return { lying, keys: [...w.save.keys].sort() };
  });
  assert.deepEqual(r.lying, ["harbor", "ice"], "先掉的钥匙被后一个首领清掉了"); assert.deepEqual(r.keys, ["harbor", "ice"]);
  assert.deepEqual(errors, []);
  console.log("指引检查通过：打光就算清完，首领倒下后指向地上的钥匙和封印");
} finally { await browser.close(); server.close(); }
