// 花星尘换来的每一项永久成长都要真的有用：修刀铺、四件装备、集市强化、密匣奖励。
// 每一项都走真实存档和开局流程，再在引擎里量一遍，和没买时比。NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-growth.mjs
// VERBOSE=1 列出每一项的变化
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14893";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const errors = [], PARTS = 3; // 三页分着量，同时跑
  const measurePart = async part => {
  const page = await browser.newPage();
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, met: true, ch1Done: true, keys: ["harbor"], been: ["city"] })));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.waitForTimeout(500);
  await page.click("#btn-adventure");
  await page.waitForTimeout(500);

  return page.evaluate(async ([part, parts]) => {
    const g = window.__STARBLADE__, w = g.world, HOME = [900, 1700], STEP = 1 / 60;
    const { FORGE_UPGRADES } = await import("/src/world/smithy.js"), { GEAR_CATALOG, DEFAULT_GEAR } = await import("/src/world/gear.js");
    const { CITY_SECRETS } = await import("/src/world/city-mechanics.js"), { WEAPONS } = await import("/src/weapons.js"), { createEnemy } = await import("/src/enemies.js"), { seedRun } = await import("/src/rng.js");
    g._loop = () => {}; window.__STARBLADE_COMPANION__.update = () => {};
    const fresh = JSON.stringify({ ...w.save, smithy: {}, gear: { ...DEFAULT_GEAR }, bought: {}, secrets: [], moveTree: {} });
    const hold = weaponId => { g.player.chainsawState = null; g.weapon = WEAPONS.find(o => o.id === weaponId); g.weapon.onEquip?.(g); };
    const begin = extra => {
      Object.assign(w.save, JSON.parse(fresh), extra);
      seedRun(7); w.start(7); g._loop = () => {}; g.time = 100; w.skipAreaEntry?.(); w.streetEvents.cooldown = 1e9; hold("katana");
    };
    // 量之前兵器都拔在手里：收着走会快 8%，第一刀还有加成，混进来就量不准
    const ready = p => p.sheathe && Object.assign(p.sheathe, { phase: "drawn", stow: 0, peaceTime: 0, firstDrawReady: false, firstDrawGrace: 0, manualHoldT: 9, bowFirstDraw: false, sawFreeFuelT: 0 });
    const calm = () => {
      ready(g.player);
      const p = g.player;
      g.enemies.length = 0; g.bullets.length = 0; g.keys.clear(); g.lmbDown = g.mouseDown = false; g.buffers.slash = 0;
      Object.assign(p, { x: HOME[0], y: HOME[1], vx: 0, vy: 0, safeX: undefined, aimAngle: 0, slashCd: 0, comboStep: 0, comboReset: 0, slashSwingTimer: 0, parryCd: 0, parryActive: 0, parryFrenzyTimer: 0, invuln: 1e9 });
      return p;
    };
    const step = () => { g.mouseX = g.viewW / 2 + 300; g.mouseY = g.viewH / 2; g._stepPlaying(STEP); g.hitstop = 0; g.player.aimAngle = 0; };
    const dummy = (dx, hp = 1e6) => { const e = createEnemy("rusher", HOME[0] + dx, HOME[1], 1, {}); Object.assign(e, { hp, maxHp: hp, state: "idle", stateTimer: 99, alert: true, angle: Math.PI }); g.enemies.push(e); g.enemyGrid.rebuild(g.enemies); return e; };
    // 一刀的伤害：把暴击率压到 0 或拉满，免得碰运气
    const hit = (weaponId, crit) => {
      hold(weaponId); const p = calm(), keep = p.critChance; p.critChance = crit ? 1 : 0; const e = dummy(70);
      if (weaponId === "bow") { g.lmbDown = g.mouseDown = true; g.weapon.onPrimaryDown(g); for (let f = 0; f < 90 && g.player.bowState.drawTime < 0.85; f++) { step(); [e.x, e.y] = [HOME[0] + 70, HOME[1]]; } g.lmbDown = g.mouseDown = false; g.weapon.onPrimaryUp(g); for (let f = 0; f < 20; f++) step(); }
      else if (weaponId === "chainsaw") { g.lmbDown = g.mouseDown = true; g.weapon.onPrimaryDown(g); for (let f = 0; f < 60; f++) { step(); [e.x, e.y] = [HOME[0] + 70, HOME[1]]; [p.x, p.y] = HOME; } g.lmbDown = g.mouseDown = false; g.weapon.onPrimaryUp(g); }
      else { p.slashCd = 0; g._trySlash(); }
      p.critChance = keep; return Math.round(1e6 - e.hp);
    };
    const swings = () => { hold("katana"); const p = calm(); let n = 0; const off = g.events.on("slash", () => { n++; }); for (let f = 0; f < 480; f++) { g.buffers.slash = 0.1; step(); [p.x, p.y] = HOME; } off?.(); return n; };
    const drawFrames = () => { hold("bow"); calm(); g.lmbDown = g.mouseDown = true; g.weapon.onPrimaryDown(g); let f = 0; while (g.player.bowState.drawTime < 0.8 && f < 200) { step(); f++; } g.lmbDown = g.mouseDown = false; g.player.bowState.drawing = false; return -f; };
    const perfectFrames = () => { hold("bow"); calm(); g.lmbDown = g.mouseDown = true; g.weapon.onPrimaryDown(g); let n = 0; for (let f = 0; f < 90; f++) { step(); const t = g.player.bowState.drawTime; if (t >= 0.8 && t <= 1.02) n++; } g.lmbDown = g.mouseDown = false; g.player.bowState.drawing = false; return n; };
    const measure = () => {
      const m = {}, first = g.player; m.血量 = first.maxHp; m.冲刺次数 = first.maxDashes; m.暴击率 = +first.critChance.toFixed(3);
      let p = calm(); g._tryParry(); m.弹反窗口 = Math.round(p.parryActive * 1000);
      p = calm(); p.energy = 0; g.events.emit("parry", { player: p }); m.弹反回能 = Math.round(p.energy);
      p = calm(); g.keys.add("KeyD"); for (let f = 0; f < 60; f++) step(); g.keys.clear(); m.一秒跑多远 = Math.round(Math.hypot(p.x - HOME[0], p.y - HOME[1]));
      hit("katana", false); // 歇久了的第一刀是居合，另算
      m.普通一刀 = hit("katana", false); m.暴击一刀 = hit("katana", true); m.暴击一箭 = hit("bow", true); m.普通一箭 = hit("bow", false); m.链锯一秒 = hit("chainsaw", false); m.链锯暴击一秒 = hit("chainsaw", true);
      p = calm(); hold("katana"); { const e = dummy(70); p.critChance = 0; p.comboStep = g.weapon.comboLen - 1; p.comboReset = 1; g._trySlash(); m.末击 = Math.round(1e6 - e.hp); }
      p = calm(); p.energy = 0; p.ultHitAt = -Infinity; /* 攒能看离上次打中多久，从头算起才量得准 */ dummy(70); g._trySlash(); m.一刀回能 = +p.energy.toFixed(2);
      p = calm(); { let r = 0; const off = g.events.on("slash", d => { r = d.radius; }); g._trySlash(); off?.(); m.出刀范围 = Math.round(r); }
      m.八秒出刀 = swings(); m.拉弓 = drawFrames(); m.完美窗口 = perfectFrames();
      p = calm(); p.dashes = 0; p.dashRecharge = 0; let f = 0; while (p.dashes < 1 && f < 200) { step(); f++; } m.冲刺回复 = -f;
      p = calm(); p.hp = 10; { const e = dummy(300, 1); g.damageEnemy(e, 50, false, 0, 0); m.击杀回血 = Math.round(p.hp - 10); }
      return m;
    };
    const PARTS = parts, run = extra => { begin(extra); const energy = g.player.energy; return { ...measure(), 开局能量: Math.round(energy) }; };
    const base = run({}), again = run({}), rows = Object.assign([], { turn: 0 });
    const add = (group, name, text, need, extra) => { const m = run(extra); if (rows.turn++ % PARTS !== part) return; rows.push({ group, name, text, need, better: Object.keys(m).filter(k => m[k] > base[k]), worse: Object.keys(m).filter(k => m[k] < base[k]), diff: Object.keys(m).filter(k => m[k] !== base[k]).map(k => `${k} ${base[k]}→${m[k]}`) }); };
    const NEED = { blade: ["普通一刀"], armor: ["血量"], energy: ["一刀回能", "开局能量"], parry: ["弹反窗口", "普通一刀"], haste: ["八秒出刀", "拉弓", "链锯一秒", "一秒跑多远"], crit: ["暴击率", "暴击一刀", "暴击一箭", "链锯暴击一秒"] };
    for (const o of FORGE_UPGRADES) add("修刀铺", o.name, o.perRankText, NEED[o.id], { smithy: { [o.id]: o.maxRank } });
    const FIELD = { critBonus: "暴击率", dmgMult: "普通一刀", energyMult: "一刀回能", speedMult: "一秒跑多远", hpBonus: "血量", dashCdMult: "冲刺回复", rangeMult: "出刀范围", killHeal: "击杀回血", heavyBonus: "末击", parryMult: "弹反窗口", atkSpdMult: "八秒出刀", parryEnergy: "弹反回能" };
    for (const [slot, list] of Object.entries(GEAR_CATALOG)) for (const o of list) { const need = Object.keys(FIELD).filter(k => o[k] !== undefined).map(k => FIELD[k]); if (need.length) add("装备", o.name, o.trait, need, { gear: { ...DEFAULT_GEAR, [slot]: o.id }, gearOwned: [...Object.values(DEFAULT_GEAR), o.id] }); }
    const SHOP = { armor_plate: ["血量"], blade_hone: ["普通一刀"], dash_boots: ["冲刺次数"], parry_core: ["弹反窗口", "暴击率"] };
    for (const [id, need] of Object.entries(SHOP)) add("集市", id, id, need, { bought: { [id]: 1 } });
    const SECRET = { hp: "血量", dmg: "普通一刀", crit: "暴击率", speed: "一秒跑多远" };
    for (const [kind, need] of Object.entries(SECRET)) add("密匣", kind, kind, [need], { secrets: CITY_SECRETS.filter(o => o.reward === kind).map(o => o.id) });
    // 全息诱饵：敌人要真的转去打幻影，而不是照样追着主角
    const chase = withDecoy => {
      begin({ items: { decoy: 1 } }); const p = calm(), foe = createEnemy("rusher", HOME[0] + 68, HOME[1] - 170, 1, {}); g.enemies.push(foe); foe.alert = true;
      if (withDecoy) { w.items.cd = 0; w.items.useEquipped("decoy"); }
      p.x = HOME[0] - 260; for (let f = 0; f < 45; f++) { step(); p.x = HOME[0] - 260; p.y = HOME[1]; foe.alert = true; }
      return Math.round(foe.x - HOME[0]);
    };
    const lured = part === 0 ? chase(true) - chase(false) : null;
    return { lured, base, again, rows: [...rows], critWorks: { 刀: base.暴击一刀 > base.普通一刀, 弓: base.暴击一箭 > base.普通一箭, 链锯: base.链锯暴击一秒 > base.链锯一秒 } };
  }, [part, PARTS]);
  };
  const parts = await Promise.all(Array.from({ length: PARTS }, (_, i) => measurePart(i)));
  const report = { ...parts[0], rows: parts.flatMap(o => o.rows) };

  assert.deepEqual(errors, [], errors.join("\n"));
  if (process.env.VERBOSE) { console.log(JSON.stringify(report.base)); for (const r of report.rows) console.log(r.group, r.name, "|", r.text, "|", r.diff.join("，") || "没有任何变化"); }
  assert.deepEqual(report.again, report.base, "同样的开局量两遍应该一样");
  assert.deepEqual(report.critWorks, { 刀: true, 弓: true, 链锯: true }, "三类兵器的暴击都要更疼");
  assert.ok(report.lured > 60, `放了全息诱饵，敌人还是追着主角跑（只差 ${report.lured}）`);
  const missing = report.rows.flatMap(r => r.need.filter(k => !r.better.includes(k)).map(k => `${r.group}「${r.name}」没有提高${k}`));
  assert.deepEqual(missing, [], missing.join("\n"));
  const harm = report.rows.filter(r => r.worse.length).map(r => `${r.group}「${r.name}」反而降低了${r.worse}`);
  assert.deepEqual(harm, [], harm.join("\n"));
  console.log(`成长检查通过：${report.rows.length} 项永久成长全部真的有用，刀、弓、链锯都吃暴击和攻速。`);
} finally {
  await browser?.close();
  server.kill();
}
