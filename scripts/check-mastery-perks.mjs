// 兵器熟练度：每把五条、每一条都真的有效果。同一个场面，差一级没学到时打一遍，学到了再打一遍，量那一条该改变的东西
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-mastery-perks.mjs   VERBOSE=1 列出每条前后的数字   ONLY=bow 只查名字里带这个的
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(80000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 6, shrine: "harbor", ch1Fights: ["first_fight", "docks"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__ && window.__STARBLADE_MASTERY__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async only => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, M = window.__STARBLADE_MASTERY__, { WEAPON_VARIANTS, LEVEL_XP } = await import("/src/weapon-mastery.js"), { createEnemy } = await import("/src/enemies.js"), { characterStore } = await import("/src/characters.js"), { droneStore } = await import("/src/companion.js"), { fireBowShot } = await import("/src/content/bow.js"), { guardOf } = await import("/src/content/guard.js");
    droneStore.equip("none"); characterStore.equip("yuki"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.fight.update = () => {}; w.streetEvents.update = () => {}; w.moveTree?.applyPassives?.(); M.save = () => {}; window.__STARBLADE_WEAPON_TINT__.add = () => {}; window.__STARBLADE_WEAPON_TINT__.reset();
    const tick = (n = 1, keep) => { for (let i = 0; i < n; i++) { keep?.(i); g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2 + (1720 - g.camY) * 0; g._updateWorldMouse(); g._stepPlaying(1 / 60); } };
    const foe = (x, y = 1720, more = {}) => Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, armor: false, elite: false, knockImmune: true, hp: 1e6, maxHp: 1e6, angle: Math.PI }, more), light = (x, y) => foe(x, y, { knockImmune: false });
    const put = (...foes) => { g.enemies = foes; return foes; }, lost = e => 1e6 - e.hp, all = () => g.enemies.reduce((n, e) => n + Math.max(0, lost(e)), 0);
    const parry = (e = g.enemies[0]) => g.events.emit("parry", { player: p, enemies: e ? [e] : [], bullets: [] }), prey = (x, y = 1720, more = {}) => { const e = foe(x, y, { hp: 1, maxHp: 1, ...more }); g.enemies.push(e); return e; }, kill = e => g.damageEnemy(e, 50, false, 0, 0);
    const swing = step => { p.comboStep = step; p.comboReset = step ? 1 : 0; p.slashCd = 0; g._trySlash(); }, dash = () => { g.keys.add("KeyD"); g.buffers.dash = 0.14; tick(2); g.keys.clear(); }, shots = (x, n = 6, y = 1720) => { for (let i = 0; i < n; i++) g.spawnBullet(x, y - 30 + i * 12, 0, 1, 1, "#ff5a78", 7, false); }, hostile = () => g.bullets.filter(b => !b.friendly && b.life > 0).length, mine = () => g.bullets.filter(b => b.friendly).length;
    const mouse = (b, down) => { if (b) { g.rmbDown = down; if (down) g.buffers.parry = 0.15; } else { g.lmbDown = g.mouseDown = down; if (down) { if (g.weapon.chargePrimary) g.weapon.onPrimaryDown(g); else g.buffers.slash = 0.14; } else if (g.weapon.chargePrimary) g.weapon.onPrimaryUp(g); } };
    const hurtMe = (dmg = 30, x = p.x + 40) => { const hp = p.hp; p.invuln = 0; g.damagePlayer(dmg, x, p.y); return hp - p.hp; };
    // 每条量什么。返回的数字学到以后要变大
    const CASES = {
      katana: {
        fast_sheath: () => { put(foe(850)); swing(0); let n = 0; while (!p.iaijutsu.ready && n++ < 90) tick(1); return -n; },
        linger_wave: () => { const [e] = put(foe(1250)); p.lingerBlades = [{ x: 900, y: 1720, r: 56, phase: "return", angle: 0, spin: 0, returnHitSet: new Set(), returnDmg: 0 }]; tick(40); return lost(e); },
        parry_iai: () => { put(foe(1200)); p.iaijutsu = { idle: 0, ready: false, flashTimer: 0, lastDraw: null }; parry(); return p.iaijutsu.flashTimer; },
        cross_draw: () => { const [e] = put(foe(870)); p.iaijutsu = { idle: 0, ready: true, flashTimer: 0.3, lastDraw: null }; swing(0); return lost(e); },
        storm_linger: () => { const [e] = put(foe(1000, 1850)); p.lingerBlades = [{ x: 1000, y: 1720, r: 56, phase: "spin", spinTimer: 1.1, tickCd: 9, angle: 0, spin: 0, outHitSet: new Set(), returnHitSet: new Set() }]; tick(50); return lost(e); },
      },
      daggers: {
        chain_pin: () => { put(foe(1100)); const e = prey(850); p.shadowPin = { proj: null, pinned: null, timer: 0, lastWarp: { targetId: e.id } }; kill(e); return p.shadowPin.proj ? 1 : 0; },
        dash_clone: () => { const [e] = put(foe(690)); dash(); return lost(e); },
        parry_knives: () => { put(foe(1200)); parry(); return mine(); },
        frost_blink: () => { const [e] = put(foe(840)); p.shadowPin = { proj: null, pinned: null, timer: 0, lastWarp: null }; tick(2); p.shadowPin.lastWarp = { targetId: -1 }; tick(2); return e.chillTimer || 0; },
        shadow_fan: () => { const [a, b] = put(foe(1300), foe(800, 1760)); for (let i = 0; i < 8; i++) g.damageEnemy(a, 1, false, 0, 0); return lost(b); },
      },
      scythe: {
        vortex_pull: () => { const [e] = put(light(760, 1910)); swing(2); tick(10); return -Math.hypot(e.x - p.x, e.y - p.y); },
        parry_soul: () => { put(foe(1200)); p.scytheSoul = { stacks: 1, timer: 2 }; parry(); return p.scytheSoul.stacks; },
        soul_clear: () => { put(); p.scytheSoul = { stacks: 3, timer: 8 }; shots(870); swing(2); return -hostile(); },
        reap_nova: () => { const [e] = put(foe(1000)); kill(prey(1080)); return lost(e); },
        abyss_wake: () => { const [e] = put(foe(900, 1790)); p.scytheSoul = { stacks: 3, timer: 8 }; dash(); tick(10); return lost(e); },
      },
      lance: {
        kick_recall: () => { const [e] = put(foe(840)); p.lanceThrow = { charge: 0, state: "stuck", stuckTimer: 1.5, x: 1500, y: 1720, vx: 0, vy: 0, angle: 0, hitSet: new Set() }; g.damageEnemy(e, 5, false, 0, 0); return -p.lanceThrow.stuckTimer; },
        wall_emp: () => { const [, b] = put(foe(900), foe(900, 1800)); p.lanceThrow = { charge: 0, state: "flying", x: 790, y: 1720, vx: 1480, vy: 0, angle: 0, hitSet: new Set(), pierceHits: 0 }; tick(8); return lost(b); },
        parry_rail: () => { const [e] = put(foe(1100)); parry(); return lost(e); },
        catch_shock: () => { const [e] = put(foe(690)); p.lanceThrow = { charge: 0, state: "returning", x: 900, y: 1720, vx: 0, vy: 0, angle: 0, hitSet: new Set() }; tick(12); return lost(e); },
        twin_rails: () => { const [e] = put(foe(p.x + Math.cos(0.3) * 230, 1720 + Math.sin(0.3) * 230)); swing(2); return lost(e); },
      },
      chakram: {
        parry_ring: () => { put(foe(1200)); p.chakramMastery.extraRings = 0; parry(); return p.chakramMastery.extraRings; },
        catch_dash: () => { put(); p.stamina = 1; g.bullets.push({ x: 850, y: 1720, vx: -600, vy: 0, r: 17, dmg: 1, color: "#1ed760", friendly: true, pierce: true, hitSet: new Set(), life: 1.5, angle: Math.PI, isChakram: true, outTimer: 0, returning: true }); tick(6); return p.stamina; },
        mirror_throw: () => { const [e] = put(foe(660)); p.chakramMastery.catchEmpowered = true; swing(0); tick(12); return lost(e); },
        wall_shards: () => { put(foe(1400)); g.bullets.push({ x: g.arenaW - 24, y: 1720, vx: 790, vy: 0, r: 17, dmg: 1, color: "#1ed760", friendly: true, pierce: true, hitSet: new Set(), life: 1.5, angle: 0, isChakram: true, outTimer: 0.3, returning: false }); tick(4); return mine(); },
        tether_beam: () => { const [e] = put(foe(1200, 1840)); for (const x of [1200, 1300, 1400]) g.bullets.push({ x, y: 1720, vx: 0, vy: 0, r: 17, dmg: 1, color: "#1ed760", friendly: true, pierce: true, hitSet: new Set(), life: 3, angle: 0, isChakram: true, outTimer: 3, returning: false }); tick(30); return lost(e); },
      },
      gauntlets: {
        parry_ki: () => { put(foe(1200)); p.gauntletFury.ki = 1; parry(); return p.gauntletFury.ki; },
        aftershock: () => { put(); shots(680); swing(2); return -hostile(); },
        wall_det: () => { const [e] = put(foe(1000, 1855)); p.gauntletFury.waves = [{ x: 1000, y: 1720, vx: 760, vy: 0, angle: 0, halfW: 78, life: 0.03, maxLife: 0.58, hitSet: new Set(), pushedCount: 0 }]; tick(5); return lost(e); },
        dash_tackle: () => { put(foe(820, 1745)); p.gauntletFury.ki = 1; dash(); tick(6); return p.gauntletFury.ki; },
        back_blast: () => { const [e] = put(foe(680)); p.gauntletFury.ki = 10; g.weapon.rightClick(g); tick(2); return lost(e); },
      },
      anchor: {
        ice_drag: () => { const [e] = put(light(1000)); mouse(1, true); tick(4); mouse(1, false); tick(24); return lost(e); },
        parry_slam: () => { put(foe(860)); let far = 0; const off = g.events.on("slash", d => { far = d.radius; }); parry(); swing(2); off?.(); return far; },
        anchor_quake: () => { put(); shots(680); swing(2); return -hostile(); },
        chain_pull: () => { const [, b] = put(light(1000), light(960, 1800)); mouse(1, true); tick(4); mouse(1, false); tick(12); return -Math.hypot(b.x - p.x, b.y - p.y); },
        whale_wake: () => { const [e] = put(foe(980, 1720)); prey(860); Object.assign(p.anchorState, { stretch: 1, chainLen: 2.2 }); swing(2); tick(2); return lost(e); },
      },
      bow: {
        frost_nock: () => { put(); mouse(0, true); tick(18); const t = p.bowState.drawTime; g.weapon.onPrimaryCancel(g); g.lmbDown = g.mouseDown = false; return t; },
        parry_volley: () => { put(foe(1200)); p.bowState && (p.bowState.counterCd = 9); parry(); return mine(); },
        pierce_chill: () => { const [, b] = put(foe(900), foe(960, 1790)); fireBowShot(g, { force: true, drawTime: 0.6, forcePerfect: true }); tick(12); return lost(b); },
        backstep_ice: () => { const [e] = put(foe(720)); dash(); tick(30); return e.chillTimer || 0; },
        aurora_shot: () => { const [e] = put(foe(900)); fireBowShot(g, { force: true, drawTime: 0.6, forcePerfect: true }); tick(50); return lost(e); },
      },
      hammer: {
        beat_spark: () => { const [, b] = put(foe(840), foe(840, 1810)); const go = () => { p.comboStep = 0; swing(0); }; go(); tick(36); go(); tick(2); return all() + lost(b); },
        parry_anvil: () => { const [e] = put(foe(840)); p.hammerState && (p.hammerState.forgeStacks = 0); swing(0); tick(1); p.hammerState.forgeStacks = 0; parry(e); tick(6); swing(0); tick(2); return e.armorBroken ? 1 : 0; },
        molten_crack: () => { const [e] = put(foe(990)); swing(1); tick(150); return lost(e); },
        heavy_guard: () => { put(foe(840)); swing(1); tick(2); return -hurtMe(60); },
        forge_nova: () => { const [e] = put(foe(1100)); kill(prey(1000, 1720, { armorShatterTimer: 5 })); return lost(e); },
      },
      chainsaw: {
        rev_boost: () => { put(foe(830)); mouse(0, true); tick(50); const heat = p.chainsawState.heatMult; mouse(0, false); return heat; },
        parry_vent: () => { put(foe(1200)); p.sawRev = { on: false, heat: 0.9, rest: 9, gap: 0, stall: 0, flash: 0 }; p.chainsawState && (p.chainsawState.grindTime = 0); parry(); return (p.chainsawState?.grindTime || 0) - p.sawRev.heat; },
        oil_spray: () => { const [, b] = put(foe(830), foe(838, 1805)); mouse(0, true); tick(2); p.chainsawState.grindTime = 2.4; tick(70); mouse(0, false); return lost(b); },
        slide_rip: () => { const [e] = put(foe(1040)); dash(); tick(12); mouse(0, true); tick(20, () => { p.x = 960; }); mouse(0, false); return lost(e); },
        overrev_saw: () => { put(); p.chainsawState.fuel = 40; p.chainsawState.heatMult = 2.5; const e = prey(1300); shots(800); kill(e); return p.chainsawState.fuel - hostile(); },
      },
      greatsword: {
        quick_heave: () => { put(foe(850)); mouse(0, true); tick(2); while (!p.heave?.charging) tick(1); tick(16); const { level } = p.heave; g.lmbDown = g.mouseDown = false; tick(2); return level; },
        iron_ram: () => { put(); p.hp = p.maxHp - 60; mouse(1, true); tick(3); mouse(1, false); hurtMe(20); return p.hp; },
        crisp_edge: () => { const [e] = put(foe(850)); mouse(0, true); tick(2); while (!p.heave?.charging) tick(1); while (p.heave.level < 3) tick(1); tick(3); const hp = e.hp; g.lmbDown = g.mouseDown = false; tick(2); return hp - e.hp; },
        wave_breaker: () => { put(foe(850)); mouse(0, true); tick(2); while (!p.heave?.charging) tick(1); while (p.heave.level < 2) tick(1); shots(880); g.lmbDown = g.mouseDown = false; tick(2); return -hostile(); },
        river_split: () => { const [e] = put(foe(850, 1720, { elite: true, guard: 100 })); mouse(0, true); tick(2); while (!p.heave?.charging) tick(1); while (p.heave.level < 3) tick(1); e.guard = 100; g.lmbDown = g.mouseDown = false; tick(2); return -e.guard; },
      },
      swordshield: {
        quick_rest: () => { put(); Object.assign(guardOf(p, "swordshield"), { value: 20, idle: 0, held: 0 }); tick(50); return p.guard.value; },
        borrow_force: () => { put(); mouse(1, true); tick(12); p.energy = 10; hurtMe(12); mouse(1, false); return p.energy; },
        long_hold: () => { put(); mouse(1, true); tick(200); const { value } = p.guard; mouse(1, false); return value; },
        sharp_answer: () => { const [e] = put(foe(820, 1720, { state: "windup", stateTimer: 0.6, windupAngle: Math.PI })); mouse(1, true); tick(6); mouse(1, false); tick(2); const hp = e.hp; swing(0); return hp - e.hp; },
        last_stand: () => { put(); mouse(1, true); tick(12); p.guard.value = 5; hurtMe(40); mouse(1, false); return p.guard.value; },
      },
      whipsword: {
        quick_lash: () => { put(foe(960)); mouse(1, true); tick(1); mouse(1, false); return -(p.whip.readyAt - g.time); },
        wide_tip: () => { const [e] = put(foe(p.x + 130)); swing(0); return lost(e); },
        tail_guard: () => { put(); shots(620); swing(3); return -hostile(); },
        iron_wrist: () => { const [e] = put(foe(810)); swing(0); return lost(e); },
        double_lash: () => { put(foe(960), foe(1010, 1790)); mouse(1, true); tick(1); mouse(1, false); return p.whip.ties.length; },
      },
      flyswords: {
        quick_call: () => { put(); swing(0); tick(30); mouse(1, true); let n = 0; while (p.swordArray.swords.some(o => o.state !== "ready") && n++ < 90) tick(1); mouse(1, false); return -n; },
        long_reach: () => { put(); swing(0); tick(50); return p.swordArray.swords.find(o => o.state === "stuck").x; },
        nail_down: () => { const [e] = put(foe(880)); swing(0); tick(10); return e.chillTimer || 0; },
        calm_edge: () => { put(foe(820, 1720, { state: "windup", stateTimer: 0.6, windupAngle: Math.PI })); p.energy = 0; mouse(1, true); tick(2); mouse(1, false); return p.swordArray.readyAt <= g.time ? 1 : 0; },
        second_wind: () => { put(); p.speedBoostTimer = 0; for (let i = 0; i < 6; i++) { swing(0); tick(1); } tick(40); mouse(1, true); tick(40); mouse(1, false); return p.speedBoostTimer; },
      },
      pistols: {
        fast_hands: () => { put(); p.guns.ammo = 1; swing(5); return -p.guns.total; },
        long_barrel: () => { const [e] = put(foe(1080)); p.guns.ammo = 6; swing(0); tick(20); return lost(e); },
        big_mark: () => { const [e, b] = put(foe(860), foe(860, 1835)); e.gunMark = g.time + 4; p.guns.ammo = 6; swing(0); tick(10); return lost(b); },
        hot_hands: () => { put(foe(1200)); Object.assign(p.guns, { ammo: 0, reload: 0.36, total: 0.9, tried: false }); p.energy = 0; mouse(1, true); tick(1); mouse(1, false); return p.energy; },
        last_word: () => { put(); prey(860); p.guns.ammo = 1; swing(5); tick(10); return p.guns.ammo; },
      },
      bulwark: {
        steady_feet: () => { put(); mouse(1, true); tick(12); const v = g.weapon.moveMult(g); mouse(1, false); return v; },
        heavy_charge: () => { put(); mouse(1, true); tick(12); swing(0); const { value } = p.guard; mouse(1, false); return value; },
        quick_turn: () => { put(); mouse(1, true); tick(12); for (let i = 0; i < 20; i++) { g.hitstop = 0; g.mouseX = 20; g.mouseY = g.viewH / 2 + 1; g._stepPlaying(1 / 60); } mouse(1, false); return Math.abs(p.aimAngle); },
        wall_mender: () => { put(foe(840)); Object.assign(guardOf(p, "bulwark"), { value: 20, idle: 0 }); swing(0); return p.guard.value; },
        echo_plant: () => { const [, b] = put(foe(820, 1720, { state: "windup", stateTimer: 0.6, windupAngle: Math.PI }), foe(690)); mouse(1, true); tick(6); mouse(1, false); return lost(b); },
      },
    };
    const run = (id, lv, act) => {
      M.data[id] = { xp: LEVEL_XP[lv], kills: 0, parries: 0 }; if (g.weapon.id !== id) g.selectWeapon(id); g.weapon.onEquip?.(g); M._mem = {}; M._dashing = false;
      g.lmbDown = g.mouseDown = g.rmbDown = false; g._clearInputs(); g.keys.clear(); g._clearBullets(); g.barrels = []; g.enemies = []; g.slowMoTimer = 0; g.timeScale = 1;
      Object.assign(p, { x: 760, y: 1720, safeX: 760, safeY: 1720, vx: 0, vy: 0, hp: p.maxHp, energy: 0, invuln: 0, dashTimer: 0, lowSliding: false, glide: null, slashCd: 0, slashSwingTimer: 0, comboStep: 0, comboReset: 0, parryCd: 0, parryActive: 0, riposte: 0, aimAngle: 0, critChance: 0, spirit: null, stamina: 2, heave: null, guard: null, guards: null, bash: null, wall: null, guns: null, swordArray: null, whip: null, ult: null, shadowPin: { proj: null, pinned: null, timer: 0, lastWarp: null }, lingerBlades: [], lanceThrow: { charge: 0, state: "held", x: 0, y: 0, vx: 0, vy: 0, angle: 0, hitSet: new Set() } });
      if (p.gauntletFury) Object.assign(p.gauntletFury, { ki: 0, waves: [] }); if (p.chakramMastery) Object.assign(p.chakramMastery, { extraRings: 0, catchEmpowered: false }); if (p.anchorState) Object.assign(p.anchorState, { hookCd: 0, plantCd: 0, stretch: 0, chainLen: 1, hookLast: null, hook: null, plant: null, tap: false }); if (p.chainsawState) Object.assign(p.chainsawState, { fuel: 100, outOfFuel: false, grindTime: 0, heatMult: 1, sawing: false }); if (p.sawRev) Object.assign(p.sawRev, { on: false, heat: 0, stall: 0 }); if (p.hammerState) Object.assign(p.hammerState, { forgeStacks: 0, forgeTargetId: null, shockwaves: [], whiffTimer: 0 }); if (p.bowState) Object.assign(p.bowState, { drawing: false, drawTime: 0, embedded: [] });
      if (p.sheathe) Object.assign(p.sheathe, { phase: "drawn", stow: 0, firstDrawReady: false, firstDrawGrace: 0, firstDrawCd: 99, manualHoldT: 99, bowFirstDraw: false, sawFreeFuelT: 0 });
      g.camX = 760; g.camY = 1720; tick(20); g.enemies = []; g.camX = p.x; g.camY = p.y; const out = act(); g.enemies = []; return +out.toFixed(3);
    };
    const out = { rows: [], five: Object.entries(WEAPON_VARIANTS).filter(([, list]) => list.map(v => v.lv).join() !== "2,4,6,8,10").map(([id]) => id), missing: [], weapons: Object.keys(WEAPON_VARIANTS) };
    for (const [id, list] of Object.entries(WEAPON_VARIANTS)) for (const v of list) {
      if (only && !`${id}:${v.id}`.includes(only)) continue;
      const act = CASES[id]?.[v.id]; if (!act) { out.missing.push(`${id}:${v.id}`); continue; }
      try { run(id, v.lv - 1, act); const before = run(id, v.lv - 1, act), after = run(id, v.lv, act); out.rows.push({ id, perk: v.id, name: v.name, before, after }); } catch (e) { out.rows.push({ id, perk: v.id, name: v.name, before: 0, after: 0, error: `${e.message} ${e.stack.split("\n")[1]}` }); }
    }
    return out;
  }, process.env.ONLY);
  if (process.env.VERBOSE) for (const o of r.rows) console.log(o.after > o.before ? "  " : "✗ ", o.id, o.perk, o.name, o.before, "→", o.after, o.error || "");
  assert.deepEqual([...r.weapons].sort(), [...WEAPON_IDS].sort(), "有兵器没有熟练度"); assert.deepEqual(r.five, [], "每把都要五条"); assert.deepEqual(r.missing, [], "这几条没有检查");
  assert.deepEqual(r.rows.filter(o => !(o.after > o.before)).map(o => `${o.id} ${o.name} ${o.before} → ${o.after} ${o.error || ""}`), [], "学到了没效果"); assert.deepEqual(errors, []);
  console.log(`ok 兵器熟练度 ${r.rows.length} 条，每一条学到以后都真的有变化`);
} finally { await browser.close(); server.close(); }
