// 重力靴：冲刺落地震开小怪，首领只掉一点架势；打架时跑步更费体力，冲完不滑；脱下马上没了；买得到、存得住，旧存档照样能进
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-gravity-boots.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const SAVE = { introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], gear: { hat: "hat_cyber", cloak: "cloak_indigo", scabbard: "scab_wood", bracer: "brac_cloth" }, gearOwned: ["hat_straw", "hat_cyber", "cloak_indigo", "scab_wood", "brac_cloth"] };
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const enter = async page => { await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map); };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(save => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", JSON.stringify(save)); }, SAVE);
  await enter(page);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { characterStore } = await import("/src/characters.js"), { droneStore } = await import("/src/companion.js");
    droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {};
    const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, bubbles: true, cancelable: true }));
    const tick = n => { for (let i = 0; i < n; i++) { g.hitstop = 0; p.invuln = 9; g._stepPlaying(1 / 60); } };
    const foe = (x, y = 1720, more = {}) => Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, hp: 500, maxHp: 500, elite: false, armor: false, knockImmune: false }, more);
    const fresh = (...foes) => { for (const c of ["KeyD", "ShiftLeft", "Space"]) key(c, false); g.keys.clear(); g._clearBullets(); g.barrels.length = 0; g.enemies = foes; Object.assign(p, { x: 760, y: 1720, safeX: 760, safeY: 1720, vx: 0, vy: 0, dashTimer: 0, lowSliding: false, slashCd: 0, energy: 30, stamina: p.maxDashes }); };
    const dash = () => { key("KeyD", true); key("Space", true); tick(1); key("Space", false); let n = 0; while (p.dashTimer > 0 && n++ < 60) tick(1); };
    const boots = on => w.gear.buyOrEquip("relic", on ? "relic_gravity" : "relic_none");

    // 旧存档没有遗物位：别的装备原样留着
    out.old = [w.gear.getEquipped().hat.id, w.gear.getEquipped().relic.id];
    // 钱不够买不了，够了才扣
    g.meta.data.shards = 80; out.poor = [w.gear.buyOrEquip("relic", "relic_gravity"), g.meta.data.shards]; g.meta.data.shards = 100; out.buy = [w.gear.buyOrEquip("relic", "relic_gravity"), g.meta.data.shards, w.gear.getEquipped().relic.id, w.gear.getEquipped().hat.id];

    out.heroes = ["kage", "shura", "yuki"].map(hero => {
      characterStore.equip(hero); const row = { hero };
      for (const on of [false, true]) {
        boots(on); fresh(); dash(); const landX = p.x; // 先空冲一次，量落在哪
        const near = foe(landX + 60, 1770), far = foe(landX + 260), sleeper = foe(landX - 10, 1780, { alert: false, leg: 0, angle: Math.PI / 2, post: [[landX - 10, 1780], [landX - 10, 1780]] }) /* 背对着主角巡逻 */, big = foe(landX + 40, 1660, { isBoss: true, guard: 100, guardMax: 100 });
        fresh(near, far, sleeper, big); const combo = g.combo, from = [near, far, sleeper, big].map(e => [e.x, e.y]), hp = near.hp; let rings = 0; dash(); const slid = p.lowSliding; rings = g.marks.ripples.length; const guard = big.guard; tick(14);
        const moved = [near, far, sleeper, big].map((e, i) => Math.round(Math.hypot(e.x - from[i][0], e.y - from[i][1])));
        row[on ? "on" : "off"] = { moved, stunned: near.stunTimer > 0, bossStun: big.stunTimer > 0, hurt: hp - near.hp, energy: +(p.energy - 30).toFixed(2), combo: g.combo - combo, slid, rings, guard: guard < 100 };
      }
      return row;
    });
    characterStore.equip("kage");

    // 打架时跑步：多耗六成；没打架一点不扣
    const run = (on, fight) => { boots(on); fresh(...(fight ? [foe(1100)] : [])); tick(1); w.busyNearby = fight; key("ShiftLeft", true); key("KeyD", true); const before = p.stamina = p.maxDashes; for (let i = 0; i < 60; i++) { p.x = 760; w.busyNearby = fight; g.enemies.forEach(e => { e.x = 1100; }); tick(1); } const used = before - p.stamina; fresh(); return +used.toFixed(3); };
    out.run = [run(false, true), run(true, true), run(true, false)];
    boots(true); w._persist(); g.meta.save(); return out;
  });
  assert.deepEqual(r.old, ["hat_cyber", "relic_none"], "旧存档的装备变了"); assert.deepEqual(r.poor, [false, 80]); assert.deepEqual(r.buy, [true, 10, "relic_gravity", "hat_cyber"]);
  for (const { hero, on, off } of r.heroes) {
    assert.ok(on.moved[0] > off.moved[0] + 30 && on.stunned, `${hero} 穿上没有震开小怪 ${on.moved} / ${off.moved}`); assert.ok(on.moved[1] < 8, `${hero} 震到了远处的 ${on.moved}`); assert.ok(on.moved[2] < 8, `${hero} 把没发现人的守卫也震醒了`);
    assert.ok(on.moved[3] < 8 && !on.bossStun && on.guard, `${hero} 首领应该只掉架势 ${JSON.stringify(on)}`); assert.equal(on.hurt, off.hurt, `${hero} 震地不该掉血`); assert.equal(on.energy, off.energy); assert.equal(on.combo, off.combo);
    assert.deepEqual([off.slid, on.slid], [true, false], `${hero} 穿上后不该再滑`); assert.deepEqual([off.rings, on.rings], [0, 1]);
  }
  assert.ok(Math.abs(r.run[1] / r.run[0] - 1.6) < 0.1, `打架时跑步 ${r.run}`); assert.equal(r.run[2], 0, "没打架也扣体力了");

  // 重开页面还穿着；主线「买第一件装备」认这一件
  await page.reload(); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const kept = await page.evaluate(() => { const w = window.__STARBLADE__.world; const id = w.gear.getEquipped().relic.id; w.save.bought = {}; w.save.shopVisited = false; w.save.keys = []; return [id, w.story._isDone({ id: "shop" })]; });
  assert.deepEqual(kept, ["relic_gravity", true]);
  if (shots) {
    await page.evaluate(() => { const w = window.__STARBLADE__.world; w.shop.tab = "wardrobe"; w.shop.toggle(true); }); await page.waitForTimeout(600); await page.screenshot({ path: `${shots}/boots-shop.png` });
    await page.evaluate(async () => { const g = window.__STARBLADE__, w = g.world, p = g.player, { createEnemy } = await import("/src/enemies.js"); w.shop.toggle(false); g._loop = () => {}; g._stepPlaying(1 / 60); const put = (x, y) => Object.assign(createEnemy("rusher", x, y, 1), { alert: true }); g.enemies = [put(960, 1690), put(980, 1760), put(900, 1780)]; Object.assign(p, { x: 760, y: 1720, stamina: 2 }); for (const code of ["KeyD", "Space"]) window.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true })); for (let i = 0; i < 40 && (i < 3 || p.dashTimer > 0); i++) g._stepPlaying(1 / 60); for (let i = 0; i < 6; i++) g._stepPlaying(1 / 60); g._render(); });
    await page.screenshot({ path: `${shots}/boots-land.png` });
  }
  assert.deepEqual(errors, []);
  console.log(`ok 重力靴：三个角色落地都震得开小怪（推开 ${r.heroes.map(h => h.on.moved[0]).join("、")}），首领只掉架势；打架时跑步耗体力 ${r.run[0]} → ${r.run[1]}`);
} finally { await browser.close(); server.close(); }
