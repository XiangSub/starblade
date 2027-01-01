// 每一招 Q：每把兵器 × 三个角色。每招都放得出来、收得回来、数值还原、不留尾巴；充能时间落在设计里；长按、取消、再按一次、换兵器都不出错
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-ults.mjs   ONLY=katana,bow 只跑几把   SHOTS=<目录> 另存截图   PAGES=同时几页
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS, PAGES = +process.env.PAGES || 3;
const WEAPONS = process.env.ONLY?.split(",") || WEAPON_IDS, HEROES = ["kage", "shura", "yuki"], ROAM = 560; // 一招最多带着主角离开起手的地方多远
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [], rows = [];

const enter = async () => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); }); page.setDefaultTimeout(100000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, { createEnemy } = await import("/src/enemies.js"), { characterStore } = await import("/src/characters.js"), { droneStore } = await import("/src/companion.js"), { currentUlt } = await import("/src/game/ult.js"); droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.streetEvents.update = () => {}; window.__STARBLADE_WEAPON_TINT__.add = () => {}; window.__STARBLADE_WEAPON_TINT__.reset();
    const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, bubbles: true }));
    const T = window.T = {
      currentUlt: () => currentUlt(g), key, aim: [900, 1720],
      tick: (n = 1) => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.mouseX = g.viewW / 2 + (T.aim[0] - g.camX) * g.camScale; g.mouseY = g.viewH / 2 + (T.aim[1] - g.camY) * g.camScale; g._stepPlaying(1 / 60); } },
      foe: (x, y = 1720, more = {}) => Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, armor: false, hp: 1e6, maxHp: 1e6 }, more),
      stats: () => ["atkSpeedMult", "speedMult", "rangeMult", "parryWindowMult", "dmgMult"].map(k => +(p[k] / (k === "atkSpeedMult" ? p.spirit?.haste || 1 : 1)).toFixed(4)) /* 剑鬼的战意自己会加速，扣掉再比 */,
      set(weapon, hero, ...foes) { characterStore.equip(hero); if (g.weapon.id !== weapon) g.selectWeapon(weapon); T.fresh(...foes); },
      fresh(...foes) { key("KeyQ", false); g._clearInputs(); g.keys.clear(); g.enemies = foes; g.barrels = []; g._clearBullets(); g.slowMoTimer = 0; g.timeScale = 1; g.hitstop = 0; g.mines = []; if (p.spirit) p.atkSpeedMult /= p.spirit.haste; Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, dashTimer: 0, lowSliding: false, slashCd: 0, slashSwingTimer: 0, comboStep: 0, comboReset: 0, glide: null, frozen: 0, hp: p.maxHp, critChance: 0, energy: 100, invuln: 9, spirit: null, stamina: 2 }); T.aim = [900, 1720]; g.camX = 760; g.camY = 1720; T.tick(1); p.energy = 100; },
      cast(hold = 0) { key("KeyQ", true); T.tick(1); if (hold) T.tick(hold); key("KeyQ", false); T.tick(1); },
      finish(max = 60 * 16) { let n = 0; while (p.ult && n++ < max) T.tick(1); return n; },
    };
  });
  return page;
};

const test = async (page, weapon, hero) => {
  const r = await page.evaluate(([weapon, hero]) => {
    const g = window.__STARBLADE__, p = g.player, T = window.T, out = {}, def = (T.set(weapon, hero), T.currentUlt());
    Object.assign(out, { name: def.name, kind: def.kind, charge: def.charge, time: def.time || 0, tip: def.tip, hold: !!def.hold });
    // 对着一个很厚的精英放一次，玩家自己不动手：总伤害、多久收招、数值还原
    const boss = T.foe(880, 1720, { elite: true, knockImmune: true, guard: 1e9 }); T.set(weapon, hero, boss); const before = T.stats(), shots = g.stats.ultimates; T.cast(def.hold ? Math.round(def.hold.time * 60) : 0); const u = p.ult; out.used = [p.energy < 5, g.stats.ultimates - shots]; const n = T.finish(); out.seconds = +(n / 60).toFixed(1); out.damage = Math.round(1e6 - boss.hp); out.sign = [u.hits, Math.round(Math.hypot(p.x - 760, p.y - 1720) / 60), boss.chillTimer > 0, u.harder, u.leech, u.extend, u.execute || 0, !!u.free, !!u.burst, u.boosts.map(b => b.join("x")).join()].join("|"); out.restored = JSON.stringify(T.stats()) === JSON.stringify(before); out.left = !!p.ult; out.inside = g.world.map.walkable(p.x, p.y, p.r * 0.6);
    // 一群小怪：至少打到两个，谁也没被甩进墙里
    const pack = [T.foe(880, 1690), T.foe(910, 1750), T.foe(950, 1715), T.foe(840, 1740)]; T.set(weapon, hero, ...pack); T.cast(def.hold ? 20 : 0); const spots = pack.map(e => [e.x, e.y]); T.finish(); out.pack = pack.filter(e => e.hp < 1e6).length; out.sign += `|${Math.round(Math.hypot(p.x - 760, p.y - 1720) / 90)}|${Math.round(pack.reduce((s, e, i) => s + Math.hypot(e.x - spots[i][0], e.y - spots[i][1]), 0) / 240)}`; out.stuck = pack.some(e => !g.world.map.walkable(e.x, e.y, e.r * 0.5));
    // 跟前一个首领，外面隔着站了一串别的小怪：大招只管跟前，不能一路接力跑走，丢下首领、跑出画面
    { const lord = T.foe(880, 1720, { elite: true, knockImmune: true, guard: 1e9 }), chain = []; let at = { x: 880, y: 1720 }; for (let i = 0; i < 6; i++) { const next = [0, 0.5, -0.5, 1, -1, 1.57, -1.57].map(a => ({ x: at.x + Math.cos(a) * 330, y: at.y + Math.sin(a) * 330 })).find(o => g.world.map.walkable(o.x, o.y, 30)); if (!next) break; at = next; chain.push(T.foe(at.x, at.y)); }
      T.set(weapon, hero, lord, ...chain); T.cast(); /* 轻按那种 */ let far = 0, off = 0, n = 0; while (p.ult && n++ < 60 * 16) { T.tick(1); far = Math.max(far, Math.hypot(p.x - 760, p.y - 1720)); off = Math.max(off, Math.abs(p.x - g.camX) * g.camScale / g.viewW, Math.abs(p.y - g.camY) * g.camScale / g.viewH); } out.roam = [chain.length, Math.round(far), +off.toFixed(2)]; }
    // 持续的招：期间自己打也有加成，不攒能；再按一次提前收；换兵器立刻还原
    if (def.time) {
      const dummy = T.foe(830, 1720, { elite: true, knockImmune: true, guard: 1e9 }); T.set(weapon, hero, dummy); T.cast(def.hold ? 10 : 0); while (p.ult?.phase === "intro") T.tick(1); for (let i = 0; i < 20; i++) g.damageEnemy(dummy, 5, false, 0, 0, false, false, { slash: true, angle: 0 }); out.noCharge = p.energy < 5; if (def.again) { T.tick(20); const left = p.ult.left; T.cast(); out.again = [left > 1, p.ult ? p.ult.left < left - 1 : true]; } T.finish(); out.after = JSON.stringify(T.stats()) === JSON.stringify(before);
      T.fresh(dummy); T.cast(def.hold ? 10 : 0); while (p.ult?.phase === "intro") T.tick(1); T.tick(10); const other = weapon === "katana" ? "scythe" : "katana"; g.selectWeapon(other); T.tick(2); out.swap = [!p.ult, JSON.stringify(T.stats()) === JSON.stringify(before)]; g.selectWeapon(weapon); T.tick(2);
    }
    // 长按：失焦、换兵器取消，不花能量；蓄满比轻按疼
    if (def.hold) { T.fresh(T.foe(880)); T.key("KeyQ", true); T.tick(20); out.holding = p.ult?.phase === "hold" && p.energy === 100; window.dispatchEvent(new Event("blur")); if (g.mode === "paused") g.togglePause(); T.tick(2); out.cancel = [!p.ult, p.energy]; T.key("KeyQ", false); }
    // 充能：一秒三刀打一个人，和一下打中五个人，都差不多快
    const pace = foes => { T.fresh(...foes); p.energy = 0; const shots = g.stats.ultimates; let n = 0; while (p.energy < 100 && n < 60 * 90) { if (n % 20 === 0) for (const e of foes) g.damageEnemy(e, 5, n % 40 === 0, 0, 0, false, false, { slash: true, angle: 0 }); T.tick(1); n++; } return +(n / 60).toFixed(1); }; if (hero !== "shura") out.pace = [pace([T.foe(840)]), pace([T.foe(840), T.foe(850, 1750), T.foe(850, 1690), T.foe(870), T.foe(880, 1740)])];
    T.fresh(); return out;
  }, [weapon, hero]);
  if (shots) {
    await page.evaluate(([weapon, hero]) => { const g = window.__STARBLADE__, T = window.T; T.set(weapon, hero, T.foe(900, 1690), T.foe(930, 1760), T.foe(980, 1715)); const def = T.currentUlt(); for (let i = 0; i < 6; i++) { T.tick(1); g._render(); } T.cast(def.hold ? Math.round(def.hold.time * 60) : 0); T.tick(12); g._syncHud(); g._render(); }, [weapon, hero]); await page.screenshot({ path: `${shots}/${weapon}-${hero}-1切入.jpg`, type: "jpeg", quality: 80 });
    await page.evaluate(() => { const g = window.__STARBLADE__, T = window.T, p = g.player; while (p.ult?.phase === "intro") T.tick(1); const n = p.ult?.def.time ? 50 : 22; for (let i = 0; i < n; i++) { T.tick(1); g._render(); } g._syncHud(); }); await page.screenshot({ path: `${shots}/${weapon}-${hero}-2放招.jpg`, type: "jpeg", quality: 80 });
    await page.evaluate(() => { window.T.finish(); });
  }
  rows.push({ weapon, hero, ...r });
  const who = `${weapon} ${hero} ${r.name}`;
  assert.deepEqual(r.used, [true, 1], `${who} 没放出来`); assert.ok(!r.left && r.seconds < 14, `${who} 收不了招`); assert.ok(r.restored, `${who} 数值没还原`); assert.ok(r.inside, `${who} 人进了墙`); assert.ok(!r.stuck, `${who} 把怪推进墙里`); assert.ok(r.pack >= (r.kind === "持续觉醒" ? 1 : 2), `${who} 只打到 ${r.pack} 个`);
  assert.ok(r.roam[0] >= 4, `${who} 小怪没排开`); assert.ok(r.roam[1] <= ROAM, `${who} 跑出去 ${r.roam[1]}，把首领丢下了`); assert.ok(r.roam[2] < 0.5, `${who} 主角跑出了画面 ${r.roam[2]}`);
  if (r.time) { assert.ok(r.noCharge, `${who} 放着大招还在攒能`); assert.ok(r.after, `${who} 提前收招后没还原`); assert.deepEqual(r.swap, [true, true], `${who} 换兵器`); } if (r.again) assert.deepEqual(r.again, [true, true], `${who} 再按一次`);
  if (r.hold) { assert.ok(r.holding, `${who} 长按`); assert.deepEqual(r.cancel, [true, 100], `${who} 取消还花了能量`); }
  if (r.pace) for (const s of r.pace) assert.ok(s > r.charge * 0.55 && s < r.charge * 1.15, `${who} 充能 ${r.pace} 秒，设计 ${r.charge}`);
};

// 边角：连按、改键、暂停、开地图、倒下、首领斩杀、回标题
const flow = async () => {
  const page = await enter();
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, T = window.T, out = {}, { settingsStore } = await import("/src/settings.js"), same = before => JSON.stringify(T.stats()) === JSON.stringify(before), on = () => { let n = 0; while (p.ult?.phase === "intro" && n++ < 60) T.tick(1); };
    const lord = g.enemies.find(e => e.isLord && e.key);
    // 连着按 Q：只放一次，切入图那一会儿别的都停着
    T.set("katana", "kage", T.foe(880)); const ults = g.stats.ultimates, time = g.time; T.key("KeyQ", true); T.tick(2); T.key("KeyQ", false); T.tick(1); out.intro = [p.ult.phase, document.body.classList.contains("cut-in")]; const at = g.time; for (let i = 0; i < 6; i++) { T.key("KeyQ", true); T.tick(1); T.key("KeyQ", false); T.tick(1); } out.frozen = g.time === at; T.finish(); out.once = [g.stats.ultimates - ults, document.body.classList.contains("cut-in"), Math.abs(g.camScale - 1) < 0.6];
    // 切入图里换兵器：不放，能量还回来
    T.fresh(T.foe(880)); T.cast(); g.selectWeapon("scythe"); T.tick(40); out.refund = [!p.ult, p.energy, document.body.classList.contains("cut-in")]; g.selectWeapon("katana"); T.tick(1);
    // 能量不够按了没反应
    T.fresh(T.foe(880)); p.energy = 99; T.cast(); out.short = !p.ult;
    // 改到 Z 键也能长按
    const keep = { ...settingsStore.data.keybinds }; settingsStore.data.keybinds = { ...keep, burst: "KeyZ" }; T.set("lance", "kage", T.foe(880)); T.key("KeyZ", true); T.tick(24); out.remap = p.ult?.phase; T.key("KeyZ", false); T.tick(1); out.remapGo = p.ult?.phase; T.finish(); settingsStore.data.keybinds = keep;
    // 瞄准时暂停、开地图：取消，不花能量
    for (const [name, open, close] of [["pause", () => g.togglePause(), () => g.togglePause()], ["map", () => { w.mapOpen = true; }, () => { w.mapOpen = false; }]]) { T.fresh(T.foe(880)); T.key("KeyQ", true); T.tick(20); open(); T.tick(2); T.key("KeyQ", false); close(); T.tick(4); out[name] = [!p.ult, p.energy]; }
    // 觉醒到一半倒下：收招，数值还原，站起来不会接着放
    const before = (T.set("katana", "shura", T.foe(860)), T.stats()); T.cast(); on(); T.tick(20); out.boosted = !same(before); p.invuln = 0; p.hp = 1; g.damagePlayer(999, 860, 1720); T.tick(3); out.down = [w.down > 0, !p.ult, same(before)]; let n = 0; while (w.down > 0 && n++ < 1200) T.tick(1); T.tick(5); out.up = [w.down <= 0, !p.ult];
    // 大招打死首领：斩杀演完，首领倒下，大招也收了
    out.hasLord = !!lord; if (lord) { T.set("hammer", "shura"); Object.assign(lord, { x: 880, y: 1720, alert: true, state: "idle", stateTimer: 9, hp: 300, finaleDone: false }); g.enemies = [lord]; g.duelIntro.hide(); T.cast(); on(); let played = false; for (let i = 0; i < 400 && (p.ult || g.finale.active || i < 60); i++) { g.duelIntro.hide(); T.tick(1); played ||= g.finale.active; } out.finale = [played, lord.hp <= 0, !p.ult, g.finale.active]; }
    // 切入图放到一半回标题：不留压暗、不留大招
    g.world.lesson.finish?.(); T.set("katana", "kage", T.foe(880)); T.cast(); const mid = p.ult?.phase; g.returnToTitle(); out.title = [mid, document.body.classList.contains("cut-in"), !g.player.ult]; return out;
  });
  assert.deepEqual(r.intro, ["intro", true]); assert.ok(r.frozen, "切入图时别的没停"); assert.deepEqual(r.once, [1, false, true]); assert.deepEqual(r.refund, [true, 100, false]); assert.ok(r.short); assert.equal(r.remap, "hold"); assert.equal(r.remapGo, "intro"); assert.deepEqual(r.pause, [true, 100]); assert.deepEqual(r.map, [true, 100]); assert.ok(r.boosted); assert.deepEqual(r.down, [true, true, true]); assert.deepEqual(r.up, [true, true]); assert.ok(r.hasLord); assert.deepEqual(r.finale, [true, true, true, false]); assert.deepEqual(r.title, ["intro", false, true]);
};

try {
  const jobs = WEAPONS.slice(), failed = [];
  await Promise.all(Array.from({ length: Math.min(PAGES, jobs.length) }, async () => { const page = await enter(); while (jobs.length) { const weapon = jobs.shift(); for (const hero of HEROES) try { await test(page, weapon, hero); } catch (e) { failed.push(`${weapon} ${hero}：${String(e.message).split("\n").slice(0, 3).join(" ").slice(0, 260)}`); } } }));
  if (process.env.VERBOSE) for (const r of rows) console.log(r.weapon.padEnd(9), r.hero.padEnd(5), r.name.padEnd(6), r.kind, `设计${r.charge}秒`, `充能${r.pace ?? "-"}`, `单体${r.damage}`, `${r.seconds}秒收招`, `群${r.pack}`, `跑${r.roam[1]}`, `偏${r.roam[2]}`);
  if (!process.env.ONLY) try { await flow(); } catch (e) { failed.push(`边角：${String(e.message).split("\n").slice(0, 14).join(" ").slice(0, 400)}`); }
  for (const f of failed) console.log("不对", f);
  // 同一把兵器换角色，打法要真的不一样：名字、说明都不同，命中次数、自己挪了多远、减速、幻影、回血、加速这些里至少两样不同
  for (const weapon of WEAPONS) { const list = rows.filter(r => r.weapon === weapon); assert.equal(new Set(list.map(r => r.name)).size, list.length); for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const [a, b] = [list[i], list[j]], differs = a.sign.split("|").filter((v, k) => v !== b.sign.split("|")[k]).length + (a.kind !== b.kind) + (a.time !== b.time); assert.ok(differs >= 2, `${weapon} ${a.hero} 和 ${b.hero} 太像：${a.sign}`); } }
  assert.deepEqual([...new Set(errors)], []); assert.deepEqual(failed, []);
  console.log(`ok ${rows.length} 招大招：放得出、收得回、数值还原，充能在设计时间里`);
} finally { await browser.close(); server.close(); }
