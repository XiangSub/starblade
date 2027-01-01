// 开局一步一脚印：第一个首领之前先打够架、升够级、淬过火、买过装备、学过新招。底线的来历见 docs/PACING.md
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-pacing.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const THREE_CUTS = 24 + 24 + 45; // 太刀一套三刀
const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14899";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const errors = [];
  const open = async save => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    page.on("pageerror", e => errors.push(e.message)); page.on("console", m => m.type() === "error" && errors.push(m.text()));
    await page.addInitScript(s => localStorage.setItem("starblade_adventure_v1", s), JSON.stringify({ introSeen: true, lesson: "done", ...save }));
    await page.goto(`http://127.0.0.1:${port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForTimeout(400);
    await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world, p = g.player; g._loop = () => {}; window.__STARBLADE_COMPANION__.update = () => {}; w.skipAreaEntry();
      const step = n => { for (let i = 0; i < n; i++) { p.invuln = 9; g._stepPlaying(1 / 60); } };
      const stand = (x, y) => Object.assign(p, { x, y, vx: 0, vy: 0, safeX: undefined });
      const kill = e => { e.hp = 1; g.damageEnemy(e, 1e6, false, 0, 0); };
      window.t = { g, w, p, step, stand, kill };
    });
    return page;
  };

  // 从头走一遍第一章，每一步记下当时的样子
  let page = await open({});
  const run = await page.evaluate(async () => {
    const { unit } = await import("/src/registry.js"), { g, w, p, step, stand, kill } = window.t, log = []; let kills = 0; g.events.on("kill", () => kills++);
    const bosses = () => g.enemies.filter(e => e.isLord).map(e => e.key.id);
    for (let guard = 0; guard < 40 && w.story.current; guard++) {
      const cur = w.story.current, row = { id: cur.id, kills, level: w.growth.level, dmg: p.dmgMult, bosses: bosses(), moves: w.moveTree.getUnlocked("katana").length, waves: [], ok: w.map.walkable(cur.x, cur.y, 20) };
      stand(cur.x, cur.y); step(cur.fight ? 2 : 200);
      if (cur.fight) {
        for (let i = 0; i < 9000 && !w.save.ch1Fights.includes(cur.id); i++) {
          if (w.fight.running && w.fight.foes.length && !row.card) { const o = w.guide.buildObjective(); row.card = { title: o.title, status: o.status, banner: document.getElementById("sb-title").textContent, foe: unit(w.fight.foes[0].type).name }; } if (w.fight.running && w.fight.foes.length && w.fight.wave === row.waves.length) row.waves.push(w.fight.foes.map(e => ({ type: e.type, hp: e.maxHp, ok: w.map.walkable(e.x, e.y, 20), far: Math.hypot(e.x - p.x, e.y - p.y) })));
          for (const e of w.fight.foes.slice()) kill(e); step(1);
        }
        if (cur.shrine) { const s = w.map.shrines.find(o => o.id === cur.shrine); row.guide = [w.story.spot.x === s.x, w.story.spot.y === s.y]; stand(s.x, s.y); }
      } else if (cur.id === "smith") row.did = w.smithy.forge("blade") !== false && w.save.smithy.blade > 0;
      else if (cur.id === "luo") w.finishLuoTalk();
      else if (cur.id === "shop") row.did = w.shop.buy("armor_plate");
      else if (cur.id === "switch") w.map.play.pullForgeSwitch(w);
      else if (cur.boss) { const lord = g.enemies.find(e => e.key?.id === cur.boss); row.lord = lord && { hp: lord.maxHp, home: Math.hypot(lord.post[0][0] - cur.x, lord.post[0][1] - cur.y) }; if (lord) kill(lord); step(3); const key = w.droppedKey(cur.boss); if (key) stand(key.x, key.y); }
      step(200); while (document.getElementById("relic-keep")) { (row.gifts ||= []).push(document.getElementById("relic-name").textContent); document.getElementById("relic-keep").click(); step(200); } // 得到遗物的卡：像真人一样选「先收着」
      row.next = w.story.current?.id || "完"; log.push(row); if (row.next === cur.id) break;
    }
    return { log, done: w.save.ch1Done, ice: bosses(), level: w.growth.level };
  });
  const at = id => run.log.find(o => o.id === id), first = run.log.findIndex(o => o.lord), before = run.log.slice(0, first), boss = run.log[first];
  assert.ok(run.done, `第一章走不完，停在 ${run.log.at(-1)?.id}`);
  assert.deepEqual(run.log.flatMap(o => o.gifts ?? []), ["残月刀鞘", "逆流星核"], "第一章里该亮两张遗物卡");
  assert.ok(run.log.every(o => o.ok), `有的目标点站不上去：${run.log.filter(o => !o.ok).map(o => o.id)}`);
  assert.ok(before.filter(o => o.waves.length).length >= 5, "第一个首领之前打的架不够"); assert.ok(boss.kills >= 30, `第一个首领之前只打倒 ${boss.kills} 只`);
  assert.ok(boss.level >= 5, `第一个首领之前只到 ${boss.level} 级`); assert.ok(boss.moves > run.log[0].moves, "第一个首领之前没学会新招");
  assert.ok(at("smith").did, "走到老铁那里钱不够淬火"); assert.ok(at("shop").did, "走到老陈那里钱不够买装备");
  for (const o of run.log) {
    const own = o.lord ? [o.id.replace("lord_", "")] : [];
    assert.deepEqual(o.bosses, own, `${o.id} 时街上的首领不对：${o.bosses}`);
    for (const wave of o.waves) { assert.ok(wave.length <= 3, `${o.id} 一次来了 ${wave.length} 只`); for (const e of wave) assert.ok(e.ok && e.far > 110, `${o.id} 的 ${e.type} 出现在走不到或贴脸的地方`); }
  }
  for (const id of ["first_fight", "docks"]) for (const e of at(id).waves.flat()) assert.ok(e.hp <= THREE_CUTS, `${id} 的 ${e.type} 三刀打不倒：${e.hp}`);
  const cuts = Math.round(boss.lord.hp / (THREE_CUTS / 3 * boss.dmg)); assert.ok(cuts <= 150, `第一个首领要砍 ${cuts} 刀`); assert.ok(boss.lord.home < 60, "首领没站在自己的地盘上");
  const lords = run.log.map((o, i) => o.lord && i).filter(Number.isFinite); assert.ok(lords.every((n, i) => !i || n - lords[i - 1] > 1), "两个首领挨在一起");
  assert.deepEqual(at("lantern").guide, [true, true], "打完架没有指去存档点"); assert.deepEqual(run.ice, ["ice"], "第一章打完后，冻湖女王没有出现");

  // 一对一：出场大字说就够了，左上角不说两遍；左上角、出场大字和图鉴是同一个名字
  for (const id of ["duelist", "forge_elite"]) { const { title, status, banner } = at(id).card; assert.ok(`${title} ${status}`.split("一对一").length <= 2, `目标栏写成了「${title} ${status}」`); assert.ok(banner && title.includes(banner), `左上角叫「${title}」，出场叫「${banner}」`); }
  assert.equal(at("forge_elite").card.banner, at("forge_elite").card.foe, "熔炉那场和图鉴里的名字不一样");

  // 钱花光了也能淬火，而且只有头一次不收钱
  page = await open({ ch1Plan: 2, ch1Step: 2, ch1Fights: ["first_fight"], shrine: "harbor", visitedShrines: ["harbor"] });
  const poor = await page.evaluate(() => { const { g, w, step, stand } = window.t; g.meta.data.shards = 0; stand(w.story.current.x, w.story.current.y + 40); step(5); window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyG", bubbles: true })); const direct = w.smithy.open, open = [...document.querySelectorAll("[data-forge-id]")].filter(b => !b.disabled).length; document.querySelector('[data-forge-id="blade"]').click(); const rank = w.save.smithy.blade, again = w.smithy.forge("blade"); w.smithy.toggle(false); step(200); return { direct, open, rank, again, next: w.story.current.id }; });
  assert.ok(poor.direct, "主线来淬火时，按 G 没有直接进铺子"); assert.ok(poor.open > 0, "没钱时老铁的按钮全是灰的"); assert.deepEqual([poor.rank, poor.again, poor.next], [1, false, "docks"], "没钱就卡在老铁这里，或者白打了不止一次");

  // 总闸没轮到时在旁边挥刀拉不动；轮到了一拉，监工在炉膛里等着，走过去才开打
  page = await open({ ch1Plan: 2, ch1Step: 13, met: true, keys: ["harbor", "market"], shrine: "forge", visitedShrines: ["harbor", "market", "forge"] });
  const lever = await page.evaluate(async () => {
    const { g, w, p, step, stand } = window.t, { FORGE_SWITCH } = await import("/src/world/city-mechanics.js"), out = { step: w.story.current.id }, swing = () => { stand(FORGE_SWITCH.x, FORGE_SWITCH.y + 50); for (let i = 0; i < 40; i++) { g.buffers.slash = 0.1; step(1); } };
    swing(); out.early = !!w.save.forgeSwitch; w.save.ch1Fights = [...w.save.ch1Fights, "forge_elite"]; w.story._stepAt = undefined; step(200); out.turn = w.story.current.id; swing(); out.pulled = w.save.forgeSwitch; step(200);
    const lord = g.enemies.filter(e => e.key?.id === "forge"); out.lords = lord.length; out.rushed = !!lord[0]?.alert; for (let i = 0; i < 300; i++) { stand(lord[0].post[0][0] - 180, lord[0].post[0][1]); step(1); } out.awake = !!lord[0].alert; return out;
  });
  assert.deepEqual(lever, { step: "forge_elite", early: false, turn: "switch", pulled: true, lords: 1, rushed: false, awake: true }, `总闸不对：${JSON.stringify(lever)}`);

  // 打到一半倒下，或者走开：站起来接着打没打完的那一批，原来的收走
  page = await open({ ch1Plan: 2, ch1Step: 1, shrine: "harbor", visitedShrines: ["harbor"] });
  const again = await page.evaluate(() => {
    const { g, w, step, stand, kill } = window.t, cur = w.story.current, out = {}, foes = () => g.enemies.filter(e => e.fight).length;
    out.quiet = g.enemies.filter(e => Math.hypot(e.x - cur.x, e.y - cur.y) < 400).length; stand(cur.x, cur.y); step(3); for (const e of w.fight.foes.slice()) kill(e); step(80); out.wave = w.fight.wave;
    w.fall(); step(5); out.fallen = foes(); step(200); out.stood = [w.down <= 0, w.fight.wave, foes()]; stand(cur.x, cur.y); step(80); out.back = [w.fight.wave, foes()];
    const map = w._mapOf("metro"); w._load(map, map.start); step(5); out.away = foes(); return out;
  });
  assert.equal(again.quiet, 0, "要打架的地方提前站了巡逻"); assert.equal(again.wave, 1); assert.equal(again.fallen, 0, "倒下后小怪还在");
  assert.deepEqual(again.stood.slice(0, 2), [true, 1], "倒下后打过的那批又要重打"); assert.deepEqual(again.back, [1, 2]); assert.equal(again.away, 0, "主线的怪跟到城外去了");

  // 旧存档：没打过首领的退回去先变强，打过的不用重来；等级按打倒过几个首领补上
  for (const [name, save, step, level] of [["刚绑定存档点", { ch1Step: 1 }, "first_fight", 1], ["打过雨港首领", { ch1Step: 4, keys: ["harbor"], met: true }, "shop", 3], ["打过两个首领", { ch1Step: 7, keys: ["harbor", "market"], met: true }, "forge_gate", 5], ["进度数字坏了", { ch1Step: -1 }, "first_fight", 1], ["进度数字坏了", { ch1Plan: 2, ch1Step: 2.5 }, "smith", 1], ["第一章打完", { ch1Step: 10, ch1Done: true, met: true, keys: ["harbor", "market", "forge"] }, "完", 7]]) {
    page = await open({ shrine: "harbor", visitedShrines: ["harbor", "market"], ...save });
    const now = await page.evaluate(() => { const { w } = window.t; return { step: w.story.current?.id || "完", level: w.growth.level, plan: w.save.ch1Plan }; }); await page.close();
    assert.deepEqual(now, { step, level, plan: 2 }, `旧存档「${name}」接不上`);
  }
  assert.deepEqual(errors, []);
  console.log(`ok 第一个首领之前：${before.filter(o => o.waves.length).length} 场架，打倒 ${boss.kills} 只，${boss.level} 级，要砍 ${cuts} 刀；三个首领在第 ${lords.map(n => n + 1).join("、")} 步`);
} finally { await browser?.close(); server.kill(); }
