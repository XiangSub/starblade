// 逆流星核：能量过半就能放 Q，每一招都是一半的份量，放完清空；满能照旧；不到一半、没戴着放不出来；打赢第一个首领必得，旧存档补一件
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-star-core.mjs   SHOW=1 逐招列出来   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS, PAGES = +process.env.PAGES || 3;
const HEROES = ["kage", "shura", "yuki"], WEAPONS = WEAPON_IDS;
const FIGHTS = ["first_fight", "docks", "lantern", "duelist", "guards"], BASE = { introSeen: true, lesson: "done", met: true, ch1Plan: 2, shrine: "harbor", visitedShrines: ["harbor", "market"] };
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const enter = async save => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(90000);
  await page.addInitScript(o => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", JSON.stringify(o)); }, save);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  return page;
};
const mine = page => page.evaluate(() => { const w = window.__STARBLADE__.world, s = w.save; return { owned: s.gearOwned.filter(id => id === "relic_star").length, on: w.gear.getEquipped().relic.id, keys: s.keys.length }; });

// 打赢第一个首领就拿到，不把正戴着的换掉；早就打过的旧存档进游戏补一件；还没打的没有
async function reward() {
  const won = async () => {
    const page = await enter({ ...BASE, ch1Step: 9, ch1Fights: FIGHTS, gear: { relic: "relic_moon" }, gearOwned: ["relic_none", "relic_moon"] }), before = await mine(page);
    const bought = await page.evaluate(() => { const g = window.__STARBLADE__; g.meta.data.shards = 999; return [g.world.gear.buyOrEquip("relic", "relic_star"), g.meta.data.shards]; });
    await page.evaluate(() => { const w = window.__STARBLADE__.world; w.save.keys = [...w.save.keys, "harbor"]; w.story._advance(); }); const after = await mine(page); await page.context().close();
    assert.deepEqual([before.owned, after.owned, after.on, after.keys], [0, 1, "relic_moon", 1]); assert.deepEqual(bought, [false, 999], "没打赢就能拿");
  };
  const old = async (save, want) => { const page = await enter(save), r = await mine(page); await page.context().close(); assert.equal(r.owned, want, `走到第 ${save.ch1Step} 步的旧存档有 ${r.owned} 件`); assert.equal(r.on, "relic_none"); };
  await Promise.all([won(), old({ ...BASE, ch1Step: 11, ch1Fights: [...FIGHTS, "north"], keys: ["harbor"] }, 1), old({ ...BASE, ch1Step: 8, ch1Fights: FIGHTS.slice(0, 4) }, 0)]);
}

const arena = async () => {
  const page = await enter({ ...BASE, ch1Step: 11, ch1Fights: [...FIGHTS, "north"], keys: ["harbor"] });
  await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, { createEnemy } = await import("/src/enemies.js"), { characterStore } = await import("/src/characters.js"), { droneStore } = await import("/src/companion.js"), { currentUlt } = await import("/src/game/ult.js"); droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; window.__STARBLADE_WEAPON_TINT__.add = () => {}; window.__STARBLADE_WEAPON_TINT__.reset(); // 兵器打热会加伤害，这里不要它插手
    const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, bubbles: true }));
    const T = window.T = {
      key, def: () => currentUlt(g), wear: on => w.gear.buyOrEquip("relic", on ? "relic_star" : "relic_none"),
      mine: [], tick: (n = 1) => { for (let i = 0; i < n; i++) { g.enemies = g.enemies.filter(e => T.mine.includes(e)); /* 街上刷出来的巡逻会分走几刀 */ g.hitstop = 0; p.invuln = 9; g.mouseX = g.viewW / 2 + (900 - g.camX) * g.camScale; g.mouseY = g.viewH / 2 + (1720 - g.camY) * g.camScale; g._stepPlaying(1 / 60); } },
      foe: (x = 880, y = 1720) => Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, armor: false, hp: 1e6, maxHp: 1e6, elite: true, knockImmune: true, guard: 1e9 }),
      set(weapon, hero, energy, ...foes) { characterStore.equip(hero); if (g.weapon.id !== weapon) g.selectWeapon(weapon); key("KeyQ", false); g._clearInputs(); T.mine = foes; g.enemies = foes.slice(); g.barrels = []; g._clearBullets(); g.slowMoTimer = 0; g.timeScale = 1; if (p.spirit) p.atkSpeedMult /= p.spirit.haste; Object.assign(p, { ult: null, spirit: null, x: 760, y: 1720, safeX: 760, safeY: 1720, vx: 0, vy: 0, dashTimer: 0, slashCd: 0, energy, hp: p.maxHp }); T.tick(30); p.energy = energy; },
      cast(hold = 0) { key("KeyQ", true); T.tick(1); if (hold) T.tick(hold); key("KeyQ", false); T.tick(1); },
      finish() { let n = 0; while (p.ult && n++ < 960) T.tick(1); return n; },
      stats: () => ["atkSpeedMult", "speedMult", "rangeMult", "parryWindowMult", "dmgMult"].map(k => +(p[k] / (k === "atkSpeedMult" ? p.spirit?.haste || 1 : 1)).toFixed(4)),
    };
  });
  return page;
};

// 同一招放两次：满能的和过半的，比伤害、比时间
const compare = (page, weapon, hero) => page.evaluate(([weapon, hero]) => {
  const g = window.__STARBLADE__, p = g.player, T = window.T, one = (on, energy) => {
    T.wear(on); const e = T.foe(); T.set(weapon, hero, energy, e); const def = T.def(), before = T.stats(), hp = e.hp; T.cast(def.hold ? Math.round(def.hold.time * 60) : 0); const cast = !!p.ult, spent = p.energy; while (p.ult?.phase === "intro") T.tick(1); const left = p.ult?.left ?? 0; const n = T.finish();
    return { name: def.name, time: def.time || 0, cast, spent, left: +left.toFixed(2), n, damage: Math.round(hp - e.hp), restored: JSON.stringify(T.stats()) === JSON.stringify(before) };
  };
  return { weapon, hero, plain: one(false, 100), full: one(true, 100), half: one(true, 60) };
}, [weapon, hero]);

async function edges() {
  const page = await arena(), r = await page.evaluate(() => {
    const g = window.__STARBLADE__, p = g.player, T = window.T, out = {}, tries = (on, energy) => { T.wear(on); T.set("katana", "kage", energy, T.foe()); T.cast(); const ok = !!p.ult; T.finish(); return ok; };
    out.need = [tries(false, 60), tries(true, 49), tries(true, 50), tries(true, 100)];
    T.wear(true); T.set("katana", "kage", 70, T.foe()); T.cast(); g.selectWeapon("scythe"); T.tick(60); out.refund = [!p.ult, p.energy]; g.selectWeapon("katana"); // 切入图里换兵器：不放，还回原来那么多
    T.set("lance", "kage", 70, T.foe()); T.key("KeyQ", true); T.tick(20); g.world.mapOpen = true; T.tick(2); T.key("KeyQ", false); g.world.mapOpen = false; T.tick(4); out.cancel = [!p.ult, p.energy];
    // 觉醒：杀人多撑的时间也减半
    const extend = energy => { T.set("daggers", "shura", energy, T.foe()); T.cast(); while (p.ult?.phase === "intro") T.tick(1); const from = p.ult.left; for (let i = 0; i < 20; i++) g.events.emit("kill", { enemy: g.enemies[0] }); return +(p.ult.left - from).toFixed(1); }; out.extend = [extend(100), extend(60)]; T.finish();
    // 牌子和能量条：过半说清楚只有一半，满了照旧
    const said = energy => { g.world.save.tips = {}; T.set("katana", "kage", energy, T.foe(860)); g.prompts.offers = []; const list = [], offer = g.prompts.offer; g.prompts.offer = o => { list.push(o.text); offer.call(g.prompts, o); }; g._render(); g.prompts.offer = offer; g._syncHud(); return [list.find(t => t.startsWith("Q ")) ?? "", document.getElementById("energy-text").textContent]; }; out.said = [said(40), said(60), said(100)]; T.wear(false); out.said.push(said(60)); return out;
  });
  await page.context().close();
  assert.deepEqual(r.need, [false, false, true, true]); assert.deepEqual(r.refund, [true, 70]); assert.deepEqual(r.cancel, [true, 70]); assert.deepEqual(r.extend, [4, 2]);
  const [low, half, full, bare] = r.said; assert.deepEqual(low, ["", "40%"]); assert.deepEqual(half, ["", "一半威力 60% [Q]"], "一半威力只写在能量条上，不许横在打架的人身上"); assert.match(full[0], /^Q /); assert.doesNotMatch(full[0], /一半/); assert.equal(full[1], "满能 [Q]"); assert.deepEqual(bare, ["", "60%"]);
}

async function pictures() {
  const page = await arena(), snap = name => page.screenshot({ path: `${shots}/${name}.png` });
  await page.evaluate(() => { const T = window.T, g = window.__STARBLADE__; T.wear(true); T.set("katana", "kage", 60, T.foe(880, 1690), T.foe(900, 1770)); g.world.save.tips = {}; for (let i = 0; i < 20; i++) { T.tick(1); g._render(); } g._syncHud(); }); await snap("star-ready");
  await page.evaluate(() => { const T = window.T, g = window.__STARBLADE__; T.cast(); T.tick(14); g._syncHud(); g._render(); }); await snap("star-cutin");
  await page.evaluate(() => { const w = window.__STARBLADE__.world; window.T.finish(); w.shop.tab = "wardrobe"; w.shop.toggle(true); }); await page.waitForTimeout(500); await snap("star-shop"); await page.context().close();
}

try {
  const jobs = WEAPONS.slice(), rows = [];
  await Promise.all([reward(), edges(), shots && pictures(), ...Array.from({ length: PAGES }, async () => { const page = await arena(); while (jobs.length) { const weapon = jobs.shift(); for (const hero of HEROES) rows.push(await compare(page, weapon, hero)); } await page.context().close(); })]);
  const wrong = [];
  for (const { weapon, hero, plain, full, half } of rows) {
    const share = half.damage / full.damage, say = `${weapon} ${hero} ${full.name}：满 ${full.damage}（${full.left} 秒） 半 ${half.damage}（${half.left} 秒） 占 ${share.toFixed(2)}`; if (process.env.SHOW) console.log(say);
    if (Math.abs(plain.damage - full.damage) > plain.damage * 0.03 || plain.left !== full.left) wrong.push(`满能放出来和没戴不一样 ${say} / ${plain.damage}`);
    if (!half.cast || half.spent > 1) wrong.push(`没放出来、没清空 ${say}`); if (!half.restored) wrong.push(`数值没还原 ${say}`);
    if (share < 0.4 || share > 0.62) wrong.push(`不是一半 ${say}`); if (full.time && Math.abs(half.left / full.left - 0.5) > 0.12) wrong.push(`时间不是一半 ${say}`);
  }
  assert.equal(rows.length, WEAPONS.length * HEROES.length); assert.deepEqual(wrong, [], wrong.join("\n")); assert.deepEqual(errors, []);
  console.log("ok 逆流星核：过半就能放，每一招都是一半的份量，满能照旧；打赢第一个首领必得，旧存档补一件");
} finally { await browser.close(); server.close(); }
