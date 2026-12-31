// 残月刀鞘：连招最后一刀过后原地再补一刀，每把兵器都算；冲刺、换兵器就没有；收刀慢三成；打赢街头剑客必得，旧存档补一件，钥匙不变
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-moon-sheath.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const FIGHTS = ["first_fight", "docks", "lantern"], BASE = { introSeen: true, lesson: "done", met: true, ch1Plan: 2, shrine: "market", visitedShrines: ["harbor", "market"] };
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const enter = async save => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(o => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", JSON.stringify(o)); }, save);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  return page;
};
const mine = page => page.evaluate(() => { const w = window.__STARBLADE__.world, s = w.save; return { owned: s.gearOwned.filter(id => id === "relic_moon").length, on: w.gear.getEquipped().relic.id, keys: s.keys.length, kept: JSON.parse(localStorage.getItem("starblade_adventure_v1")).gearOwned?.includes("relic_moon") ?? false }; });

// 打赢街头剑客就拿到。打完安静下来亮一张卡，时间停住，自己选戴不戴；戴着别的，回车落在「先收着」
async function reward() {
  const run = async gear => {
    const page = await enter({ ...BASE, ch1Step: 7, ch1Fights: FIGHTS, ...gear }), before = await mine(page);
    const shop = await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world; g.meta.data.shards = 999; const bought = w.gear.buyOrEquip("relic", "relic_moon"), box = document.createElement("div"); w.gear.renderShopPanel(box, () => {}); const card = box.querySelector('[data-gr-id="relic_moon"]'); return { bought, shards: g.meta.data.shards, text: card.textContent, off: card.disabled }; });
    await page.evaluate(() => { const w = window.__STARBLADE__.world; w.fight._won(w.story.current); w.story._advance(); }); const after = await mine(page);
    await page.evaluate(() => { const w = window.__STARBLADE__.world; w.gear.collectGifts(true); }); const again = await mine(page);
    await page.waitForSelector("#relic-card"); const card = await page.evaluate(() => ({ text: document.getElementById("relic-card").innerText, held: window.__STARBLADE__.world.isModalOpen(), focus: document.activeElement.id, inside: [...document.querySelectorAll("#relic-card p, #relic-card button, #relic-card h2")].every(o => { const b = o.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight; }) }));
    if (shots) { await page.waitForTimeout(500); await page.screenshot({ path: `${shots}/${gear ? "moon-got-worn" : "moon-got"}.png` }); }
    await page.waitForTimeout(400); await page.keyboard.press("Enter"); await page.waitForSelector("#relic-card", { state: "detached" }); const chosen = await mine(page);
    await page.context().close(); return { before, shop, after, again, card, chosen };
  };
  const [bare, boots] = await Promise.all([run(null), run({ gear: { relic: "relic_gravity" }, gearOwned: ["relic_none", "relic_gravity"] })]);
  for (const r of [bare, boots]) {
    assert.deepEqual([r.before.owned, r.after.owned, r.again.owned], [0, 1, 1]); assert.equal(r.after.keys, r.before.keys, "钥匙数变了"); assert.ok(r.after.kept, "没有存进存档");
    assert.deepEqual([r.shop.bought, r.shop.shards, r.shop.off], [false, 999, true], "没打赢就能拿"); assert.match(r.shop.text, /街头剑客/);
  }
  assert.equal(bare.after.on, "relic_none", "没问就替人戴上了"); assert.equal(bare.chosen.on, "relic_moon"); assert.equal(boots.chosen.on, "relic_gravity", "手快按回车就把正戴着的换掉了");
  for (const { card } of [bare, boots]) { assert.match(card.text, /残月刀鞘[\s\S]*代价/); assert.ok(card.held, "亮卡的时候时间没停"); assert.ok(card.inside); } assert.match(boots.card.text, /重力靴/); assert.deepEqual([bare.card.focus, boots.card.focus], ["relic-wear", "relic-keep"]);
}

// 早就打过剑客的旧存档，进游戏补一件，不替人换上；还没打到的没有
async function oldSaves() {
  const saves = [[{ ...BASE, ch1Step: 9, ch1Fights: [...FIGHTS, "duelist", "guards"] }, 1], [{ ...BASE, ch1Step: 16, ch1Done: true, keys: ["harbor", "market", "forge"] }, 1], [{ ...BASE, ch1Step: 6, ch1Fights: FIGHTS.slice(0, 2) }, 0]];
  await Promise.all(saves.map(async ([save, want]) => { const page = await enter(save), r = await mine(page); assert.equal(r.owned, want, `走到第 ${save.ch1Step} 步的旧存档有 ${r.owned} 件`); assert.equal(r.on, "relic_none"); assert.equal(r.keys, save.keys?.length ?? 0); await page.context().close(); }));
}

async function moves() {
  const page = await enter({ ...BASE, ch1Step: 9, ch1Fights: [...FIGHTS, "duelist", "guards"] });
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { droneStore } = await import("/src/companion.js"), { WEAPONS } = await import("/src/weapons.js"), { characterStore } = await import("/src/characters.js");
    droneStore.equip("none"); characterStore.equip("yuki"); /* 影的末击打破绽另有加成，换个角色量才准 */ g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; window.__STARBLADE_WEAPON_TINT__.add = () => {}; window.__STARBLADE_WEAPON_TINT__.reset();
    let log = []; g.events.on("hit", ({ enemy, damage, cause }) => log.push({ enemy, damage, moon: !!cause?.relic, slash: !!cause?.slash, at: g.time }));
    const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, bubbles: true, cancelable: true }));
    const tick = (n = 1) => { for (let i = 0; i < n; i++) { g.hitstop = 0; p.invuln = 9; p.hp = p.maxHp; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } };
    const foe = (x, y = 1720, more = {}) => Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, hp: 1e6, maxHp: 1e6, elite: false, armor: false, knockImmune: true, angle: Math.PI }, more);
    const fresh = (...foes) => { g.lmbDown = false; for (const c of ["KeyD", "Space"]) key(c, false); g.keys.clear(); g._clearInputs(); g._clearBullets(); g.barrels = []; g.enemies = foes; g.slowMoTimer = 0; g.timeScale = 1; Object.assign(p, { x: 760, y: 1720, safeX: 760, safeY: 1720, vx: 0, vy: 0, dashTimer: 0, dashes: p.maxDashes, stamina: p.maxDashes, riposte: 0, slashCd: 0, slashSwingTimer: 0, comboStep: 0, comboReset: 0, aimAngle: 0, spirit: null, leap: null }); tick(40); log = []; };
    const wear = on => w.gear.buyOrEquip("relic", on ? "relic_moon" : "relic_none");
    const swing = heavy => { p.slashCd = 0; p.comboStep = heavy ? (g.weapon.comboLen || 3) - 1 : 0; p.comboReset = heavy ? 1 : 0; p.aimAngle = 0; g._trySlash(); return p.slashCd; };
    // 每把兵器打出它的「最后一下」：普通兵器是连招末击，弓是踩准满弦，链锯是锯满一秒后松手
    const finish = id => {
      if (id === "bow") { g.weapon.onPrimaryDown(g); p.bowState.drawTime = 0.8; let n = 0; while (n++ < 60) { const s = g.weapon.onPrimaryUp(g); if (s) break; } return 0; }
      if (id === "chainsaw") { g.lmbDown = true; g.weapon.onPrimaryDown(g); tick(75); log = []; g.lmbDown = false; g.weapon.onPrimaryUp(g); tick(1); return 0; }
      return swing(true);
    };
    const moons = () => log.filter(h => h.moon);

    out.arms = WEAPONS.map(({ id }) => {
      g.selectWeapon(id); const row = { id }; // 假人每次换新的：同一个连挨几下会破架势、被处决
      for (const on of [false, true]) {
        wear(on); fresh(foe(840)); const cd = finish(id), from = g.time; const first = log.find(h => h.slash)?.damage; tick(20); const early = moons().length; tick(40); const all = moons();
        row[on ? "on" : "off"] = { n: all.length, early, hurt: all[0]?.damage ?? 0, first, wait: all[0] ? +(all[0].at - from).toFixed(2) : 0, cd: +cd.toFixed(4) };
      }
      row.full = Math.round(g.weapon.heavyDmg * p.dmgMult * p.critMult);
      // 冲刺、换兵器：补的那刀没了；离开原地走两步：还是砍在原地
      fresh(foe(840)); finish(id); key("KeyD", true); /* 出刀那一下冲不出去，收刀的时候才行 */ for (let i = 0; i < 23 && !(p.dashTimer > 0); i++) { key("Space", true); tick(1); key("Space", false); } key("KeyD", false); row.dashed = p.dashTimer > 0; tick(60); row.dash = moons().length;
      fresh(foe(840)); finish(id); tick(4); g.selectWeapon(id === "katana" ? "lance" : "katana"); tick(60); row.swap = moons().length; g.selectWeapon(id);
      fresh(foe(840)); finish(id); tick(4); p.x = p.safeX = 300; tick(60); row.stay = moons().length;
      // 平常的小怪被末击打退、又追上来，还砍得到吗（链锯自己会把小怪推远，不量）
      if (id !== "chainsaw") { fresh(); g.enemies = [Object.assign(createEnemy("rusher", 820, 1720, 60), { alert: true, elite: false, armor: false, knockImmune: false, hp: 1e6, maxHp: 1e6 })]; tick(1); finish(id); tick(60); row.pushed = moons().length; }
      return row;
    });

    // 一直按着打：补的刀数等于末击数，补的刀不会再引出补的刀；普通的几刀后面没有
    g.selectWeapon("katana"); wear(true); const e = foe(840); fresh(e); let ends = 0; const off = g.events.on("slash", ({ attack }) => { if (attack.isHeavy) ends++; }); for (let i = 0; i < 600; i++) { if (p.slashCd <= 0) g._trySlash(); p.x = 760; p.vx = 0; tick(1); } tick(60); off?.(); out.hold = [ends, moons().length];
    fresh(e); swing(false); tick(60); out.light = moons().length;
    // 过门、倒下都不该留着
    fresh(e); swing(true); w.down = 1; tick(1); w.down = 0; tick(60); out.down = moons().length;
    // 脱下马上没有
    fresh(e); swing(true); wear(false); tick(60); out.off = moons().length;
    // 弓：补过之后那一下拉得慢；冲刺以后不慢
    g.selectWeapon("bow"); const draw = (on, dash) => { wear(on); fresh(foe(1000)); finish("bow"); if (dash) { key("Space", true); tick(1); key("Space", false); tick(20); } g.lmbDown = true; g.weapon.onPrimaryDown(g); p.bowState.drawTime = 0; tick(20); const t = p.bowState.drawTime; g.weapon.onPrimaryCancel(g); g.lmbDown = false; return t; }; out.draw = [draw(false), draw(true), draw(true, true)].map(v => +v.toFixed(3));
    w._persist(); return out;
  });
  if (process.env.SHOW) for (const o of r.arms) console.log(JSON.stringify(o));
  for (const o of r.arms) {
    const say = `${o.id} ${JSON.stringify(o)}`; assert.deepEqual([o.off.n, o.on.n, o.on.early], [0, 1, 0], `补刀次数不对 ${say}`); assert.ok(Math.abs(o.on.wait - 0.4) < 0.1, `补得太早或太晚 ${say}`);
    const whole = (o.id !== "whipsword" && o.on.first) || o.full; /* 链刃贴身没力，补的那刀不分刀尖贴身，照平常算 */ assert.ok(o.on.hurt >= whole * (o.id === "bow" ? 0.15 : 0.38) && o.on.hurt <= whole * 0.42, `伤害不是四成 ${say}`); if (o.off.cd) assert.ok(Math.abs(o.on.cd / o.off.cd - 1.3) < 0.02, `收刀没有慢三成 ${say}`);
    assert.ok(o.dashed, `没冲出去 ${say}`); assert.deepEqual([o.dash, o.swap, o.stay], [0, 0, 1], `冲刺、换兵器、走开 ${say}`); assert.equal(o.pushed ?? 1, 1, `小怪被打退后砍不到 ${say}`);
  }
  assert.ok(r.hold[0] > 8 && Math.abs(r.hold[0] - r.hold[1]) <= 1, `末击 ${r.hold[0]} 次，补了 ${r.hold[1]} 刀`); assert.deepEqual([r.light, r.down, r.off], [0, 0, 0]);
  assert.ok(Math.abs(r.draw[0] / r.draw[1] - 1.3) < 0.03 && Math.abs(r.draw[2] / r.draw[0] - 1) < 0.02, `拉弓 ${r.draw}`);
  if (shots) await pictures(page);
  await page.context().close(); return r;
}

async function pictures(page) {
  for (const id of ["katana", "hammer", "lance", "bow"]) {
    await page.evaluate(async id => {
      const g = window.__STARBLADE__, w = g.world, p = g.player, { createEnemy } = await import("/src/enemies.js"); g.selectWeapon(id); w.gear.buyOrEquip("relic", "relic_moon"); g._clearInputs(); g._clearBullets(); g.vfx.texts.length = 0;
      const put = (x, y) => Object.assign(createEnemy("rusher", x, y, 1), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, hp: 9999, maxHp: 9999 }); g.enemies = [put(850, 1690), put(880, 1750)]; Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, slashCd: 0, comboStep: (g.weapon.comboLen || 3) - 1, comboReset: 1, aimAngle: 0 });
      window.step = n => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); g._render(); } }; window.step(30); Object.assign(p, { slashCd: 0, comboStep: (g.weapon.comboLen || 3) - 1, comboReset: 1, aimAngle: 0 });
      if (id === "bow") { g.weapon.onPrimaryDown(g); p.bowState.drawTime = 0.8; g.weapon.onPrimaryUp(g); } else g._trySlash(); window.step(19);
    }, id);
    await page.screenshot({ path: `${shots}/moon-${id}-1.png` }); await page.evaluate(() => window.step(8)); await page.screenshot({ path: `${shots}/moon-${id}-2.png` });
  }
  await page.evaluate(() => { const w = window.__STARBLADE__.world; w.shop.tab = "wardrobe"; w.shop.toggle(true); }); await page.waitForTimeout(500); await page.screenshot({ path: `${shots}/moon-shop.png` });
}

try {
  const [r] = await Promise.all([moves(), reward(), oldSaves()]);
  assert.deepEqual(errors, []);
  console.log(`ok 残月刀鞘：${r.arms.length} 把兵器都会补一刀（${r.arms.map(o => `${o.id} ${o.on.hurt}`).join("、")}），冲刺和换兵器就没有；打赢街头剑客必得，旧存档补一件`);
} finally { await browser.close(); server.close(); }
