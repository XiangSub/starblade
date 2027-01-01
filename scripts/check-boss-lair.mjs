// 首领战的规矩：亮相时不掉血、街上的小兵散开、不叫增援、手下有上限；换阶段先露一手，修罗残血先放完绝技才倒；存档点旁不站岗；从最近的、点亮过的存档点起来
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-boss-lair.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(80000);
  page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); });
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: ["harbor"], shrine: "market", visitedShrines: ["harbor", "market"], clock: 600 })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { getDifficulty } = await import("/src/weapons.js"), { droneStore } = await import("/src/companion.js"), { crowdRoom } = await import("/src/world/boss-lair.js"), { lords } = await import("/src/content/lords.js");
    droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.streetEvents.update = () => {}; w.skipAreaEntry();
    const tick = (n = 1) => { for (let i = 0; i < n; i++) { g.hitstop = 0; g._stepPlaying(1 / 60); } }, spot = { x: 2825, y: 1720 };
    const reset = () => { g.enemies = []; g.barrels = []; g._clearBullets(); w.strikes.length = 0; w.respawns.length = 0; w.entrance = null; w.stealth.reset(); g.duelIntro.hide(); Object.assign(p, { x: spot.x - 220, y: spot.y, vx: 0, vy: 0, hp: p.maxHp, invuln: 0, dashTimer: 0 }); g.camX = p.x; g.camY = p.y; };
    const lord = (id = "lord_market") => { const e = createEnemy(id, spot.x, spot.y, 1); Object.assign(e, { post: [[spot.x, spot.y], [spot.x, spot.y]], leg: 0, key: { id: "market", ...spot }, alert: false }); g.enemies.push(e); return e; };

    // 亮相：画面挡着的时候挨什么都不掉血，放完还有一小会儿；按键跳过以后很快恢复正常
    reset(); g.duelIntro.met.clear(); let e = lord(); e.speed = 0; w._raise(e); let low = p.hp; for (let i = 0; i < 90; i++) { tick(); g.damagePlayer(20, p.x + 10, p.y); low = Math.min(low, p.hp); } out.intro = [!!w.entrance || g.duelIntro.active, low === p.maxHp]; g.duelIntro.skip(); w.entrance = null; p.invuln = 0; g.damagePlayer(20, p.x + 10, p.y); out.after = p.hp < p.maxHp;

    // 街上的巡逻散开、过后会回来；拉到一半的警报停掉；打首领时再被发现也不叫增援
    reset(); e = lord(); const patrol = w._patrol(["rusher", spot.x + 300, spot.y, spot.x + 420, spot.y]); g.enemies.push(patrol); const mine = w._post("rusher", spot.x + 60, spot.y + 60, spot.x + 100, spot.y + 60); mine.squad = "market"; g.enemies.push(mine);
    w.stealth.activeAlarm = { caller: patrol, t: 0, dur: 1.15, x: 0, y: 0 }; w._raise(e); out.lair = [g.enemies.includes(patrol), w.respawns.some(o => o.spec === patrol.spec), g.enemies.includes(mine), !w.stealth.activeAlarm]; w.stealth.alarmCd = 0; w.stealth.onEnemyAlert(Object.assign(mine, { alert: true })); out.alarm = !w.stealth.activeAlarm;

    // 手下有上限：标准难度身边最多五个；满了就不叫
    out.crowd = ["normal", "shura"].map(id => { g.difficulty = getDifficulty(id); reset(); const boss = lord(); Object.assign(boss, { alert: true, phase: 3, hp: boss.maxHp * 0.3 }); boss.def = { ...lords.find(l => l.id === boss.type), phases: [["summon"], ["summon"], ["summon"]] }; let most = 0; for (let i = 0; i < 60 * 25; i++) { boss.hp = boss.maxHp * 0.3; boss.alert = true; p.invuln = 9; p.hp = p.maxHp; tick(); most = Math.max(most, g.enemies.filter(o => !o.isBoss).length); } return [most, crowdRoom(g)]; });

    // 难度新招：一换阶段就露一手，不用等三招；标准难度没有
    const show = id => { g.difficulty = getDifficulty(id); reset(); const boss = lord("lord_harbor"); Object.assign(boss, { alert: true, stateTimer: 0.2, state: "idle", hp: boss.maxHp * 0.6 }); let at = null, moves = 0, last = ""; for (let i = 0; i < 60 * 12 && at === null; i++) { p.invuln = 9; p.hp = p.maxHp; tick(); if (boss.state === "technique") at = +(i / 60).toFixed(1); if ((boss.state === "cast" || boss.state === "windup") && last !== boss.state) moves++; last = boss.state; } return [at, moves]; };
    out.show = Object.fromEntries(["normal", "hard", "nightmare", "shura"].map(id => [id, id === "normal" ? null : show(id)]));

    // 修罗残血：一刀砍不死，挣开、三连放完、再打才倒；别的难度照常一刀倒
    const stand = (id, dizzy) => { g.difficulty = getDifficulty(id); reset(); const boss = lord("lord_harbor"); Object.assign(boss, { alert: true, phase: 3, hp: boss.maxHp * 0.4, state: "idle", stateTimer: 5, finaleDone: true, techNamed: true, staggerTimer: dizzy ? 2 : 0 }); g.damageEnemy(boss, 1e6, false, 0, 0); const first = +(boss.hp / boss.maxHp).toFixed(2); let beats = 0, idx = -1, t = 0; while (!boss.stood && boss.hp > 0 && t++ < 60 * 9) { p.invuln = 9; p.hp = p.maxHp; tick(); if (t % 6 === 0) g.damageEnemy(boss, 500, false, 0, 0); boss.staggerTimer = 0; const i = boss.technique?.index ?? -1; if (i !== idx && i >= 0) beats++; idx = i; } const alive = boss.hp > 0; boss.finaleDone = true; g.damageEnemy(boss, 1e6, false, 0, 0); return [first, beats, alive, boss.hp <= 0, +(t / 60).toFixed(1)]; };
    out.stand = [stand("shura", false), stand("shura", true)]; out.quick = stand("nightmare", false);
    // 出了意外放不出来：几秒以后也打得倒
    { g.difficulty = getDifficulty("shura"); reset(); const boss = lord("lord_harbor"); Object.assign(boss, { alert: true, phase: 3, hp: boss.maxHp * 0.4, finaleDone: true }); g.damageEnemy(boss, 1e6, false, 0, 0); g.time += 8; g.damageEnemy(boss, 1e6, false, 0, 0); out.release = boss.hp <= 0; }
    g.difficulty = getDifficulty("normal");

    // 存档点旁边不站岗
// 连路上也不许穿过去：横着、竖着、斜着从存档点上走过的都试，走一遍量最近多近
    const { map } = w, gap = (s, [[ax, ay], [bx, by]]) => Math.min(...Array.from({ length: 41 }, (_, i) => Math.hypot(ax + (bx - ax) * i / 40 - s.x, ay + (by - ay) * i / 40 - s.y)));
    out.guards = map.shrines.flatMap(s => [[20, 0, -30, 10], [-240, 0, 240, 0], [0, -240, 0, 240], [-200, 60, 260, 90]].map(([a, b, c, d]) => { const o = w._post("rusher", s.x + a, s.y + b, s.x + c, s.y + d); return Math.round(Math.min(gap(s, o.post), Math.hypot(o.x - s.x, o.y - s.y))); }));
    // 上一次歇在集市，倒在雨港：从雨港起来；没点亮过的不算
    const harbor = map.shrines.find(s => s.id === "harbor"); reset(); w.save.shrine = "market"; Object.assign(p, { x: harbor.x + 200, y: harbor.y, hp: 1, invuln: 0 }); w.fall(); out.wake = [w.wakeAt?.id]; for (let i = 0; i < 60 * 6 && w.down > 0; i++) tick(); out.wake.push(w.save.shrine, Math.hypot(p.x - harbor.x, p.y - harbor.y) < 80, p.hp === p.maxHp);
    const ice = map.shrines.find(s => s.id === "ice"); reset(); Object.assign(p, { x: ice.x + 200, y: ice.y }); w.fall(); out.unlit = w.wakeAt?.id;
    return out;
  });
  if (process.env.VERBOSE) console.log(JSON.stringify(r));
  assert.deepEqual(r.intro, [true, true], "亮相画面挡着的时候在掉血"); assert.ok(r.after, "跳过以后一直不掉血");
  assert.deepEqual(r.lair, [false, true, true, true], `巡逻散开、过后回来、自己的手下留着、警报停掉：${r.lair}`); assert.ok(r.alarm, "首领战里还在叫增援");
  assert.ok(r.crowd[0][0] <= 5 && r.crowd[0][0] >= 3, `标准难度身边 ${r.crowd[0]}`); assert.ok(r.crowd[1][0] <= 8, `修罗身边 ${r.crowd[1]}`);
  for (const id of ["hard", "nightmare", "shura"]) assert.ok(r.show[id][0] !== null && r.show[id][1] === 0, `${id} 换阶段没先露一手 ${r.show[id]}`);
  for (const [first, beats, alive, dead, seconds] of r.stand) { assert.equal(first, 0.15); assert.equal(beats, 3, `三连只放了 ${beats} 下`); assert.ok(alive && dead, "放完以后打不倒"); assert.ok(seconds < 6, `拖了 ${seconds} 秒`); }
  assert.ok(r.quick[0] <= 0, "噩梦难度也护了血"); assert.ok(r.release, "放不出绝技就再也打不死");
  assert.ok(r.guards.every(d => d >= 199), `存档点旁边有岗 ${r.guards}`); assert.deepEqual(r.wake, ["harbor", "harbor", true, true]); assert.notEqual(r.unlit, "ice");
  assert.deepEqual(errors, []);
  console.log("ok 首领战：亮相不掉血、小兵散开、手下有上限、换阶段露一手、修罗绝技放得完；存档点清静，倒下从最近的点亮处起来");
} finally { await browser.close(); server.close(); }
