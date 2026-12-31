// 悬星剑阵：六把剑一把把射出去，插在人身上或地上，最后一把最重；放完再按左键自己收回来；右键收剑，路上的人再挨一遍、插在身上的拔出来也算，手边的剑绕身一圈；扫到正在出手的人算看破；换兵器、过门剑都不会丢
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-flyswords.mjs   SHOW=1 看数字
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 6, shrine: "harbor", ch1Fights: ["first_fight", "docks"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { characterStore } = await import("/src/characters.js"), { droneStore } = await import("/src/companion.js"), { ARRAY, arrayOf } = await import("/src/content/flyswords.js");
    droneStore.equip("none"); characterStore.equip("yuki"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.fight.update = () => {}; w.streetEvents.update = () => {}; window.__STARBLADE_WEAPON_TINT__.add = () => {}; window.__STARBLADE_WEAPON_TINT__.reset();
    let log = [], cuts = [], counters = 0, right = 0; g.events.on("hit", ({ damage, cause }) => cause?.sword || cause?.slash ? log.push({ damage, slash: !!cause?.slash }) : 0); g.events.on("slash", ({ attack, radius }) => cuts.push({ step: attack.step, heavy: attack.isHeavy, radius: Math.round(radius) })); g.events.on("parry", () => counters++); g.events.on("right", () => right++);
    const mouse = (b, down) => { if (b) { g.rmbDown = down; if (down) g.buffers.parry = 0.15; } else { g.lmbDown = g.mouseDown = down; if (down) g.buffers.slash = 0.14; } };
    const tick = (n = 1, keep) => { for (let i = 0; i < n; i++) { keep?.(); g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } };
    const foe = (x, more = {}) => Object.assign(createEnemy("rusher", x, 1720, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, armor: false, elite: false, knockImmune: true, guard: 1e9, hp: 1e6, maxHp: 1e6, angle: Math.PI }, more);
    const fresh = (...foes) => { mouse(0, false); mouse(1, false); g._clearInputs(); g._clearBullets(); g.barrels = []; g.enemies = foes; Object.assign(p, { x: 760, y: 1720, safeX: 760, safeY: 1720, vx: 0, vy: 0, hp: p.maxHp, invuln: 0, dashTimer: 0, glide: null, slashCd: 0, slashSwingTimer: 0, comboStep: 0, comboReset: 0, riposte: 0, aimAngle: 0, swordArray: null, guard: null, guards: null, spirit: null, critChance: 0 }); if (p.sheathe) Object.assign(p.sheathe, { phase: "drawn", stow: 0, firstDrawCd: 9 }); tick(30); log = []; cuts = []; counters = 0; right = 0; };
    const raise = (n = 14) => { mouse(1, true); tick(n); }, hurt = (x, y, dmg = 12) => { const hp = p.hp; p.invuln = 0; g.damagePlayer(dmg, x, y); return Math.round(hp - p.hp); }, tap = () => { mouse(0, true); tick(1); mouse(0, false); };
    g.selectWeapon("flyswords"); out.id = g.weapon.id;

    const S = () => arrayOf(p), count = state => S().swords.filter(o => o.state === state).length, shoot = n => { for (let i = 0; i < n; i++) { while (p.slashCd > 0.02) tick(1); tap(); tick(1); } }, call = () => { mouse(1, true); tick(1); mouse(1, false); };
    // 按下就射，六把放完，第六把是末击；插在人身上跟着走，人倒了落在地上
    let [e] = (fresh(foe(900)), g.enemies); tap(); out.now = cuts.length; shoot(5); tick(20); out.cast = { steps: cuts.map(c => c.step), heavy: cuts.map(c => c.heavy).lastIndexOf(true), stuck: count("stuck"), left: count("ready"), hits: log.map(l => l.damage) }; e.x += 60; tick(2); out.follow = S().swords.every(o => Math.abs(o.x - e.x) < 40); e.hp = 0; tick(2); out.fall = S().swords.every(o => o.state === "stuck" && !o.foe);
    // 射空了插在地上：不会一直飞，也不会飞进楼里
    fresh(); tap(); tick(40); const o = S().swords.find(k => k.state !== "ready"); out.ground = { state: o.state, far: Math.round(o.x - p.x) };
    // 右键收剑：插在人身上的拔出来各打一下，全部回到背后；路上碰到的人也挨
    [e] = (fresh(foe(1000), foe(880, { y: 1724 })), g.enemies); S(); for (const k of S().swords.slice(0, 4)) Object.assign(k, { state: "stuck", foe: e, x: 1000, y: 1720, dx: 0, dy: 0, angle: 0 }); log = []; let pull = 0; const off = g.events.on("swords:pull", () => pull++); call(); tick(40); off?.(); out.back = { hits: log.length, ready: count("ready"), pull, right };
    // 剑在路上扫到正在出手的人：看破
    fresh(foe(900, { state: "windup", stateTimer: 1, windupAngle: Math.PI })); Object.assign(S().swords[0], { state: "stuck", foe: null, x: 1050, y: 1720, angle: 0, pulse: 1 }); call(); tick(12); out.break = counters;
    // 剑幕：手边没有放出去的剑时，绕身一圈也推得开、打得断，有冷却
    fresh(foe(830)); call(); tick(2); out.ring = { damage: log[0]?.damage, right }; log = []; tick(6); call(); tick(2); out.ring.again = log.length; fresh(foe(830, { state: "windup", stateTimer: 0.6, windupAngle: Math.PI })); call(); tick(2); out.ring.counter = counters;
    // 放完了再按左键：自己收回来，不会卡住；按住不放能一直打
    fresh(foe(900)); shoot(6); tick(14); mouse(0, true); tick(2); out.auto = count("returning"); mouse(0, false); tick(30); out.autoBack = count("ready"); fresh(foe(900)); g.lmbDown = g.mouseDown = true; tick(420); g.lmbDown = g.mouseDown = false; out.loop = cuts.length;
    // 换兵器、突然到了很远的地方，剑都回到背后；出楼的墙不会让剑飞进去
    fresh(foe(900)); shoot(3); tick(10); g.selectWeapon("katana"); g.selectWeapon("flyswords"); out.stow = count("ready"); shoot(3); tick(10); p.x += 2000; tick(2); out.travel = count("ready"); fresh();
    // 场上的子弹会清掉，不会越积越多；油桶打得到
    g.barrels = [{ x: 900, y: 1720, r: 20, hp: 30, maxHp: 30, hitFlash: 0 }]; tap(); tick(20); out.barrel = !g.barrels[0] || g.barrels[0].hp < 30; g.barrels = [];
    // 按秒算：对一个人、对站开的四个人
    const spin = (id, foes) => { g.selectWeapon(id); fresh(...foes()); const t = g.time; while (g.time - t < 14) { p.x = 760; p.vx = 0; if (g.weapon.id === "flyswords" && !count("ready") && !S().call) call(); if (p.slashCd <= 0) tap(); else tick(1); } return Math.round(g.enemies.reduce((n, k) => n + 1e6 - k.hp, 0) / 14); }, one = () => [foe(860)], row = () => [foe(850, { y: 1752 }), foe(910, { y: 1684 }), foe(970, { y: 1752 }), foe(1030, { y: 1684 })] /* 站在剑路两边：射出去碰不到，收回来全扫到 */; out.dps = { one: spin("flyswords", one), row: spin("flyswords", row), katana: spin("katana", one) }; g.selectWeapon("flyswords"); out.all = ARRAY.count; return out;
  });
  if (process.env.SHOW) console.log(JSON.stringify(r));
  assert.equal(r.id, "flyswords", "兵器没有登记"); assert.equal(r.now, 1, "按下没有马上射"); assert.deepEqual(r.cast.steps, [0, 1, 2, 3, 4, 5]); assert.equal(r.cast.heavy, 5, "最后一把才是末击"); assert.ok(r.cast.stuck === r.all && r.cast.left === 0, `该全插在人身上 ${JSON.stringify(r.cast)}`); assert.ok(r.cast.hits.at(-1) > r.cast.hits[0] * 2, `末剑不够重 ${r.cast.hits}`);
  assert.ok(r.follow, "插着的剑没跟着人走"); assert.ok(r.fall, "人倒了，剑没落地"); assert.equal(r.ground.state, "stuck"); assert.ok(r.ground.far > 300 && r.ground.far < 520, `落点 ${r.ground.far}`);
  assert.deepEqual(r.back, { hits: 8, ready: r.all, pull: 2, right: 2 }, `收剑 ${JSON.stringify(r.back)}`); assert.equal(r.break, 1, "剑扫到正在出手的人不算看破"); assert.ok(r.ring.damage > 0 && r.ring.right === 1 && r.ring.again === 0 && r.ring.counter === 1, JSON.stringify(r.ring));
  assert.ok(r.auto > 0 && r.autoBack === r.all, `放完了没自己收 ${r.auto} ${r.autoBack}`); assert.ok(r.loop > 18, `按住不放只射了 ${r.loop} 把`); assert.deepEqual([r.stow, r.travel], [r.all, r.all], "剑丢了"); assert.ok(r.barrel, "打不到油桶");
  assert.ok(r.dps.one >= r.dps.katana * 0.65 && r.dps.one <= r.dps.katana * 0.95 && r.dps.row > r.dps.one * 0.9 /* 一把都没直接射中，光靠收剑扫 */, `按秒算 ${JSON.stringify(r.dps)}`);
  assert.deepEqual(errors, []); console.log(`ok 悬星剑阵：一把 ${r.cast.hits[0]}、末剑 ${r.cast.hits.at(-1)}；每秒打一个人 ${r.dps.one}、打一排四个 ${r.dps.row}，太刀 ${r.dps.katana}`);
} finally { await browser.close(); server.close(); }
