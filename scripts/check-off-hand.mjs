// 只有最高难度「一刀修罗」能随身带两把，别的难度打架时换不了。两把：V 互换、滚轮（打架互换、平时挑一把）；换到弓和链锯用自己的打法；控住的人接换刃斩更疼；收起来的冷却照走、动作收干净、掷出去的矛照样回来
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-off-hand.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); }); page.setDefaultTimeout(80000);
  await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })); });
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  // 选人页：点两把，后点的在手里，先点的背在身后；再点背后那把就对调；预览另开一局也只有一格
  await page.click("#btn-armory");
  for (const id of ["normal", "hard", "nightmare"]) { await page.click(`[data-diff=${id}]`); await page.click("[data-weapon=scythe]"); await page.click("[data-weapon=hammer]"); assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("#weapon-picker em")].map(e => e.textContent)), ["手里"], `${id} 的选人页还写着背后那把`); assert.match(await page.textContent("#carry-hint"), /^挑一把/); }
  await page.click("[data-diff=shura]"); assert.match(await page.textContent("#carry-hint"), /^点两把/); const picks = async () => page.evaluate(() => [...document.querySelectorAll("#weapon-picker em")].map(e => `${e.textContent}${e.closest("button").dataset.weapon}`).sort()); await page.click("[data-weapon=scythe]"); await page.click("[data-weapon=hammer]"); assert.deepEqual(await picks(), ["手里hammer", "背后scythe"].sort()); await page.click("[data-weapon=scythe]"); assert.deepEqual(await picks(), ["手里scythe", "背后hammer"].sort()); await page.click("[data-weapon=scythe]"); assert.deepEqual(await picks(), ["手里scythe", "背后hammer"].sort(), "点手里那把不该变"); await page.click("#btn-armory-close");
  await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { droneStore } = await import("/src/companion.js"), { offHandOf } = await import("/src/off-hand.js"), { WEAPONS } = await import("/src/weapons.js"), { settingsStore } = await import("/src/settings.js"); droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.streetEvents.update = () => {}; window.__STARBLADE_WEAPON_TINT__.add = () => {};
    const off = () => offHandOf(g, WEAPONS).id, both = () => [g.weapon.id, off()], tick = (n = 1) => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } };
    const key = code => window.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true, cancelable: true })), wheel = d => window.dispatchEvent(new WheelEvent("wheel", { deltaY: d, bubbles: true }));
    const foe = (x, more = {}) => Object.assign(createEnemy("rusher", x, 1720, 60), { alert: true, state: "idle", stateTimer: 99, speed: 0, armor: false, hp: 99999, maxHp: 99999, knockImmune: true }, more);
    const fresh = (...foes) => { g.enemies = foes; g.barrels = []; g._clearBullets(); g._clearInputs(); g.slowMoTimer = 0; Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, slashCd: 0, comboStep: 0, comboReset: 0, dashTimer: 0, invuln: 9, glide: null, critChance: 0, swapChainCd: {}, link: null, riposte: 0, spirit: null }); g.camX = p.x; g.camY = p.y; tick(2); }, pair = (a, b) => { g.selectWeapon(b); g.selectWeapon(a); g.meta.setWeapon(a, b); p.stowedAt = {}; };
    const watch = fn => { const seen = { slash: 0, arrows: 0 }, stop = [g.events.on("slash", () => seen.slash++), g.events.on("bow:shot", () => seen.arrows++)]; fn(); for (const s of stop) s(); return seen; };

    // 别的难度只带一把：打架时 V 和滚轮都换不了，说明为什么，不出背后那格；没打架时滚轮照样能挑手里拿哪把
    const toasts = []; const show = g.ui.showToast.bind(g.ui); g.ui.showToast = (...a) => { toasts.push(a.join(" ")); show(...a); };
    out.single = ["normal", "hard", "nightmare"].map(id => {
      g.selectDifficulty(id); pair("katana", "scythe"); fresh(foe(840)); tick(20); toasts.length = 0; g.offHand.refusedAt = undefined;
      const slashes = watch(() => { wheel(120); key("KeyV"); key("KeyV"); tick(2); }).slash, held = g.weapon.id; g._syncHud(); const chip = !!document.querySelector(".offhand.show");
      fresh(); tick(200); key("KeyV"); const calmV = g.weapon.id, seenAll = new Set(); for (let i = 0; i < WEAPONS.length; i++) { wheel(120); seenAll.add(g.weapon.id); }
      return { held, slashes, chip, calmV, told: toasts.filter(t => t.includes("一刀修罗")).length, all: seenAll.size };
    });
    g.selectDifficulty("shura");

    // 没选过第二把：太刀配弓。V 来回互换
    delete g.meta.data.offWeapon; g.selectWeapon("katana"); out.start = both(); fresh(foe(840)); key("KeyV"); tick(1); out.v1 = both(); key("KeyV"); tick(1); out.v2 = both();
    // 滚轮：打架时互换；没人的时候一把一把挑，跳过背后那把，不出换刃斩
    fresh(foe(840)); tick(20); out.busy = w.busyNearby; wheel(120); out.wheelFight = both(); wheel(-120); fresh(); tick(200); out.calm = w.busyNearby; const seen = watch(() => { out.browse = []; for (let i = 0; i < WEAPONS.length - 1; i++) { wheel(120); out.browse.push(g.weapon.id); } }); out.browseOff = off(); out.browseSlash = seen.slash + seen.arrows; wheel(-120); out.back = g.weapon.id;
    // 在选人页挑了背后那把：两把对调；存档里记着
    pair("katana", "scythe"); g.selectWeapon("scythe"); out.picked = both(); out.saved = g.meta.data.offWeapon;
    // 换到弓：一箭，不挥刀；换到链锯：轰一声；换到重镰：挥一刀
    pair("katana", "bow"); fresh(foe(840)); let e = g.enemies[0]; out.toBow = watch(() => { key("KeyV"); tick(30); }); out.bowHurt = e.hp < e.maxHp; pair("katana", "chainsaw"); fresh(foe(840)); e = g.enemies[0]; out.toSaw = watch(() => { key("KeyV"); tick(2); }); out.sawHurt = e.maxHp - e.hp; pair("katana", "scythe"); fresh(foe(840)); out.toScythe = watch(() => { key("KeyV"); tick(2); });
    // 连携：晕住、冻慢的人挨换刃斩疼三成，只这一下；弓的箭也算
    const strike = (a, b, state) => { pair(a, b); fresh(foe(840, state)); const o = g.enemies[0]; Object.assign(o, state); key("KeyV"); tick(b === "bow" ? 30 : 1); return o.maxHp - o.hp; }; const plain = strike("katana", "scythe", {}); out.link = [strike("katana", "scythe", { stunTimer: 2 }), strike("katana", "scythe", { chillTimer: 2 })].map(v => +(v / plain).toFixed(2)); const arrow = strike("katana", "bow", {}); out.linkBow = +(strike("katana", "bow", { stunTimer: 2 }) / arrow).toFixed(2); { pair("katana", "scythe"); fresh(foe(840)); const o = g.enemies[0]; o.stunTimer = 9; key("KeyV"); tick(4); const hp = o.hp; p.slashCd = 0; p.comboStep = 0; p.comboReset = 0; g._trySlash(); out.after = +((hp - o.hp) / plain).toFixed(2); }
    // 不能靠换兵器重置冷却；收着的时候冷却照走
    pair("scythe", "katana"); fresh(foe(840)); p.soulHook = null; g.weapon.rightClick(g); const readyAt = p.soulHook.readyAt; key("KeyV"); tick(30); key("KeyV"); tick(1); out.hook = [p.soulHook.readyAt === readyAt, readyAt > g.time];
    pair("katana", "scythe"); fresh(foe(840)); p.guard = { value: 20, held: 2, idle: 0, up: true, broken: 0, flash: 0 }; key("KeyV"); out.guardDown = !p.guard.up; tick(60); key("KeyV"); out.guard = Math.round(p.guard.value);
    // 太刀被打崩：硬直里按 V 换不了，不能靠换兵器躲；从别处换了兵器，硬直也照样走完，右键和 Q 不会一直锁着
    const shatter = () => { pair("katana", "hammer"); fresh(foe(840)); p.guard = { value: 0, held: 0, idle: 0, up: false, broken: 0.8, flash: 0 }; };
    shatter(); key("KeyV"); tick(6); const stuck = g.weapon.id; tick(60); key("KeyV"); tick(1); out.shatter = [stuck, g.weapon.id];
    shatter(); g.selectWeapon("hammer"); tick(6); const stunned = p.guard.broken > 0; tick(60); out.broken = [stunned, p.guard.broken <= 0, g.weapon.rightClick(g) !== false]; g._clearInputs(); p.quake = undefined;
    pair("chainsaw", "katana"); fresh(foe(840)); p.sawRev = { on: true, heat: 1, rest: 0, gap: 0, stall: 2, flash: 0 }; key("KeyV"); tick(130); key("KeyV"); out.saw = [p.sawRev.stall, p.sawRev.heat];
    // 动作收干净：蓄着的锤子、拉着的弓、架着的枪
    pair("hammer", "katana"); fresh(foe(840)); g.buffers.parry = 0.15; g.rmbDown = true; tick(20); const charging = p.quake?.charging; key("KeyV"); tick(2); out.hammer = [charging, p.quake.charging]; g.rmbDown = false; pair("bow", "katana"); fresh(foe(840)); g.lmbDown = true; g.weapon.onPrimaryDown(g); tick(10); key("KeyV"); g.lmbDown = false; tick(2); out.bow = p.bowState.drawing; pair("lance", "katana"); fresh(foe(1200)); g.buffers.parry = 0.15; g.rmbDown = true; tick(5); const braced = p.brace?.up; key("KeyV"); tick(1); out.lance = [braced, p.brace.up]; g.rmbDown = false;
    // 十六把都一样：换过去那一下只要打到被控住的人就算连携，飞出去才打到的（双铳、剑阵、回旋刃）也算；第二下不再加
    out.linkAll = WEAPONS.flatMap(({ id }) => [75, 160, 260].map(far => {
      pair(id === "katana" ? "scythe" : "katana", id); fresh(foe(760 + far, { stunTimer: 9 })); const o = g.enemies[0]; key("KeyV"); tick(30); const hurt = o.hp < o.maxHp, { told, flying, until } = p.link;
      return hurt ? { id, far, told: !!told, still: !!flying || g.time <= until } : null;
    })).filter(Boolean);
    // 矛掷出去再换：照样贯穿、照样回来
    pair("lance", "daggers"); fresh(foe(1000)); e = g.enemies[0]; p.lanceThrow.state = "held"; key("KeyT"); tick(1); const flying = p.lanceThrow.state; key("KeyV"); tick(8); const hp = e.hp; tick(30); out.spear = [flying, g.weapon.id, e.maxHp - Math.min(hp, e.hp) >= 92]; g.enemies = []; let n = 0; while (p.lanceThrow.state !== "held" && n++ < 600) tick(1); out.home = p.lanceThrow.state;
    // 界面：写着背后那把和键；改了键跟着变；试炼、教学里不出现
    pair("katana", "hammer"); fresh(foe(840)); g._syncHud(); const el = document.querySelector(".offhand"); out.boxes = document.querySelectorAll(".offhand").length; out.hud = [el.classList.contains("show"), el.querySelector(".name").textContent, el.querySelector("b").textContent, el.classList.contains("ready")]; key("KeyV"); tick(1); key("KeyV"); g._syncHud(); out.cooling = el.classList.contains("ready"); const keep = settingsStore.data.keybinds; settingsStore.data.keybinds = { ...keep, swap: "KeyB" }; g._syncHud(); out.label = el.querySelector("b").textContent; const cur = g.weapon.id; key("KeyV"); const same = g.weapon.id === cur; key("KeyB"); out.remap = [same, g.weapon.id !== cur]; settingsStore.data.keybinds = keep; g.trial = { on: true }; g._syncHud(); out.trial = el.classList.contains("show"); g.trial = null; g._syncHud();
    pair("scythe", "hammer"); g.meta.save?.(); return out;
  });
  for (const one of r.single) assert.deepEqual(one, { held: "katana", slashes: 0, chip: false, calmV: "katana", told: 1, all: WEAPON_IDS.length });
  assert.deepEqual([r.start, r.v1, r.v2], [["katana", "bow"], ["bow", "katana"], ["katana", "bow"]]); assert.ok(r.busy && !r.calm); assert.deepEqual(r.wheelFight, ["bow", "katana"]); assert.equal(new Set(r.browse).size, WEAPON_IDS.length - 1, `挑兵器 ${r.browse}`); assert.ok(!r.browse.includes("bow")); assert.equal(r.browse.at(-1), "katana"); assert.equal(r.browseOff, "bow"); assert.equal(r.browseSlash, 0); assert.equal(r.back, WEAPON_IDS.at(-1));
  assert.deepEqual(r.picked, ["scythe", "katana"]); assert.equal(r.saved, "katana"); assert.deepEqual(r.toBow, { slash: 0, arrows: 1 }); assert.ok(r.bowHurt); assert.equal(r.toSaw.slash, 0); assert.ok(r.sawHurt >= 26); assert.equal(r.toScythe.slash, 1);
  assert.equal(new Set(r.linkAll.map(o => o.id)).size, WEAPON_IDS.length); assert.deepEqual(r.linkAll.filter(o => !o.told || o.still).map(o => `${o.id} ${o.far}`), [], "这些换过去打到了却没有连携，或者加成没收回来"); for (const id of ["pistols", "flyswords", "bow"]) assert.ok(r.linkAll.some(o => o.id === id && o.far === 260), `${id} 站远了打不到`);
  for (const v of [...r.link, r.linkBow]) assert.ok(Math.abs(v - 1.3) < 0.03, `连携 ${r.link} ${r.linkBow}`); assert.ok(r.after < 1, `第二刀也加了 ${r.after}`); assert.deepEqual(r.hook, [true, true]); assert.ok(r.guardDown && r.guard > 28 && r.guard < 50, `防御 ${r.guard}`); assert.deepEqual(r.shatter, ["katana", "hammer"], `打崩的硬直里换了兵器 ${r.shatter}`); assert.deepEqual(r.broken, [true, true, true], `打崩后换兵器一直锁着 ${r.broken}`); assert.deepEqual(r.saw, [0, 0]); assert.deepEqual(r.hammer, [true, false]); assert.equal(r.bow, false); assert.deepEqual(r.lance, [true, false]);
  assert.deepEqual(r.spear, ["flying", "daggers", true]); assert.equal(r.home, "held"); assert.deepEqual(r.hud, [true, "熔锻战锤", "V", true]); assert.equal(r.cooling, false); assert.equal(r.boxes, 1); assert.equal(r.label, "B"); assert.deepEqual(r.remap, [true, true]); assert.equal(r.trial, false);
  if (shots) { await page.evaluate(async () => { const g = window.__STARBLADE__, p = g.player, { createEnemy } = await import("/src/enemies.js"); g.selectWeapon("hammer"); g.selectWeapon("scythe"); g.meta.setWeapon("scythe", "hammer"); Object.assign(p, { x: 760, y: 1720, swapChainCd: {}, slashCd: 0 }); g.enemies = [840, 870].map((x, i) => Object.assign(createEnemy("rusher", x, 1700 + i * 40, 60), { alert: true, state: "idle", stateTimer: 99, speed: 0, stunTimer: 3, hp: 9999, maxHp: 9999 })); for (let i = 0; i < 20; i++) { g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); g._render(); } g._syncHud(); }); await page.screenshot({ path: `${shots}/双兵器-提示.png` }); await page.evaluate(() => { const g = window.__STARBLADE__; g.hotSwapWeapon(1); for (let i = 0; i < 6; i++) { g.hitstop = 0; g._stepPlaying(1 / 60); g._render(); } g._syncHud(); }); await page.screenshot({ path: `${shots}/双兵器-连携.png` }); }
  // 重开页面，两把都还在
  await page.reload(); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); const kept = await page.evaluate(() => { const { selectedWeapon, offWeapon } = window.__STARBLADE__.meta.data; return [selectedWeapon, offWeapon]; }); assert.equal(new Set(kept).size, 2); assert.ok(kept.includes("hammer") && kept.includes("scythe"), `重开后是 ${kept}`);
  assert.deepEqual(errors, []);
  console.log("ok 两把兵器：只有一刀修罗能带，V 互换、滚轮挑选，控住的人接换刃斩更疼，冷却照走、动作收干净、矛照样回来");
} finally { await browser.close(); server.close(); }
