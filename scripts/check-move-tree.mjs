// 兵器招式树：每把兵器都有 6 招，而且每一招学了和没学必须真的不一样。
// 先不学招打 4 遍同样的 8 秒，得出正常波动；再学一招打 2 遍，两遍都超出波动才算有效果。NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-move-tree.mjs
// VERBOSE=1 列出每招的变化，ONLY=bow,hammer 只查几把，RAW=1 连原始数字一起打印
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14881";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage(), errors = []; page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, met: true, ch1Done: true, keys: ["harbor"], been: ["city"] })));
  await page.goto(`http://127.0.0.1:${port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.waitForTimeout(500); await page.click("#btn-adventure"); await page.waitForTimeout(500);
  const report = await page.evaluate(async only => {
    const g = window.__STARBLADE__, w = g.world, { WEAPON_TREES } = await import("/src/world/move-tree.js"), { WEAPONS } = await import("/src/weapons.js"), { createEnemy } = await import("/src/enemies.js"), { seedRun } = await import("/src/rng.js");
    g._loop = () => {}; window.__STARBLADE_COMPANION__.update = () => {}; w.skipAreaEntry?.();
    const chance = () => { let s = 1; return () => { s = s * 16807 % 2147483647; return s / 2147483647; }; };
    const HOME = [900, 1700], charge = id => WEAPONS.find(o => o.id === id).chargePrimary;
    // 固定的一套动作：打、放、弹反、擦弹、击杀，各种招式的触发条件都会碰到
    const perform = (weaponId, moves) => {
      w.save.moveTree = { [weaponId]: moves }; w.save.xp = 0; /* 每次都从 1 级开始量，不然越量等级越高 */ seedRun(7); Math.random = chance(); w.start(7); g._loop = () => {}; g.time = 100; w.skipAreaEntry?.(); w.save.ch1Done = true; g.switchWeapon?.(weaponId); if (g.weapon.id !== weaponId) { g.weapon = WEAPONS.find(o => o.id === weaponId); g.weapon.onEquip?.(g); }
      const p = g.player; if (p.sheathe) Object.assign(p.sheathe, { phase: "drawn", stow: 0, firstDrawReady: false, firstDrawGrace: 0, firstDrawCd: 99, manualHoldT: 99, bowFirstDraw: false, sawFreeFuelT: 0 }); /* 收刀的首刀加成时有时无，会盖过招式本身的效果 */ w.moveTree.applyPassives(); w.streetEvents.cooldown = 1e9; w.save.keys = []; g.enemies.length = 0; g.bullets.length = 0; g.swapChainTimer = 0; Object.assign(p, { x: HOME[0], y: HOME[1], vx: 0, vy: 0, safeX: undefined, aimAngle: 0, energy: 0, dashes: 0, dashRecharge: 0, slashCd: 0, comboStep: 0, comboReset: 0 }); p.hp = Math.round(p.maxHp * 0.5);
      const foes = [[70, 0], [96, 34], [92, -38], [150, 20], [205, -16]].map(([x, y]) => { const e = createEnemy("rusher", HOME[0] + x, HOME[1] + y, 1, {}); Object.assign(e, { hp: 1e6, maxHp: 1e6, dummy: [HOME[0] + x, HOME[1] + y] }); return e; }); g.enemies.push(...foes);
      const seen = { damage: 0, reach: 0, fast: 0, energy: 0, bolts: 0, chill: 0, stun: 0, push: 0, cleared: 0, heal: 0, dash: 0, swings: 0, perfect: 0, invuln: 0, fuel: 0 };
      const off = [g.events.on("before:slash", () => { seen.swings++; }), g.events.on("slash", d => { if (weaponId !== "hammer") seen.reach += d.radius || 0; }), g.events.on("hammer:slam", d => { seen.reach += d.slam?.shockRadius || 0; })];
      for (let f = 0; f < 480; f++) {
        const flying = new Set(g.bullets.filter(b => b.friendly));
        g.keys.clear(); g.mouseX = g.viewW / 2 + 300; g.mouseY = g.viewH / 2; g.camX = p.x; g.camY = p.y; p.aimAngle = 0;
        if (f === 205) for (let i = 0; i < 4; i++) g.spawnBullet(p.x + 60 + i * 12, p.y + 30, 0, 1, 1, "#ff5a78", 7, false);
        if (f % 90 === 30) g.events.emit("parry", { player: p }); if (f % 60 === 10) g.events.emit("dodge", { player: p });
        if (charge(weaponId)) { const drawn = p.bowState?.drawTime || 0, hold = weaponId === "bow" ? drawn < (p.bowState?.shots % 3 === 2 ? 0.6 : 0.9) : f < 400; // 弓：两箭完美、一箭没拉满
          if (weaponId === "bow") p.invuln = Math.min(p.invuln, 0.35); if (hold && !g.lmbDown) { g.lmbDown = g.mouseDown = true; g.weapon.onPrimaryDown?.(g); } else if (!hold && g.lmbDown) { g.lmbDown = g.mouseDown = false; g.weapon.onPrimaryUp?.(g); } }
        else if (weaponId === "greatsword") { /* 每一下都蓄满再松手，肩撞一好就用 */ const full = p.heave?.charging && p.heave.t >= 1.5; g.lmbDown = g.mouseDown = !full; g.buffers.slash = full ? 0 : 0.1; g.buffers.parry = 0.1; }
        else if (weaponId === "whipsword") { /* 站远了甩；隔一会儿缠人，马上荡过去 */ g.mouseDown = true; g.buffers.slash = 0.1; g.buffers.parry = f % 110 === 60 || f % 110 === 80 ? 0.1 : 0; }
        else if (weaponId === "flyswords") { /* 一把把射完就收，再来一轮 */ g.mouseDown = true; g.buffers.slash = 0.1; g.buffers.parry = f % 110 === 100 ? 0.1 : 0; }
        else if (weaponId === "pistols") { /* 一直开火；隔一会儿轰一枪，换弹时一回掐准、一回故意晚一点，窗口宽了晚的那回也够得着 */ g.mouseDown = true; g.buffers.slash = 0.1; const s = p.guns, k = s?.reload > 0 ? 1 - s.reload / s.total : 0; g.buffers.parry = (f % 160 === 100) || (k > (Math.floor(f / 80) % 2 ? 0.55 : 0.72) && !s.tried) ? 0.1 : 0; }
        else if (weaponId === "bulwark") { /* 前半段推和砸，后半段架着盾一直撞；看破以后有一次不花防御值 */ g.mouseDown = true; g.buffers.slash = 0.1; g.rmbDown = f > 200; if (f > 200 && f < 220) g.buffers.parry = 0.1; }
        else if (weaponId === "swordshield") { /* 前半段放开盾连招，后半段举着盾刺 */ g.mouseDown = true; g.buffers.slash = 0.1; g.rmbDown = f > 240; g.buffers.parry = 0.1; }
        else { g.mouseDown = f % 90 < 60; g.buffers.slash = 0.1; }
        if (f === 300 && weaponId === "hammer") { for (const e of foes) e.dummy = [HOME[0] + 2000, HOME[1]]; }
        if (f === 180 || f === 300 || f === 420) { /* 多杀几个，击杀类的招式才看得出差别 */ const prey = createEnemy("rusher", p.x + 60, p.y, 1, {}); prey.hp = 1; g.enemies.push(prey); g.damageEnemy(prey, 50, false, 0, 0); }
        for (const e of foes) { seen.push += Math.hypot(e.x - e.dummy[0], e.y - e.dummy[1]); [e.x, e.y] = e.dummy; Object.assign(e, { state: "idle", stateTimer: 9, vx: 0, vy: 0, alert: true }); }
        const bullets = new Set(g.bullets.filter(b => !b.friendly)); g._stepPlaying(1 / 60); g.hitstop = 0; p.x = HOME[0]; p.y = HOME[1];
        for (const b of g.bullets) if (b.friendly) { if (!flying.has(b)) seen.bolts++; if (b.bowPerfect) seen.perfect++; } for (const b of bullets) if (b.life <= 0) seen.cleared++;
        for (const e of foes) { seen.damage += Math.min(4000, Math.max(0, 1e6 - e.hp)); e.hp = 1e6; if (!g.enemies.includes(e)) g.enemies.push(e); seen.chill += e.chillTimer > 0 ? 1 : 0; seen.stun += e.stunTimer > 0 ? 1 : 0; } seen.energy += p.energy; seen.heal = Math.max(seen.heal, p.hp); seen.dash = Math.max(seen.dash, p.dashes); seen.invuln += p.invuln > 0 ? 1 : 0; seen.fast += p.speedBoostTimer > 0 ? 1 : 0; seen.fuel += p.chainsawFuel || 0; if (p.energy >= 99) p.energy = 0; p.hp = Math.min(p.hp, p.maxHp * 0.9);
      }
      for (const stop of off) stop?.(); g.lmbDown = g.mouseDown = g.rmbDown = false;
      return [Math.round(seen.damage), Math.round(seen.energy), seen.bolts, seen.chill, seen.stun, Math.round(seen.push), seen.cleared, Math.round(seen.heal), seen.dash, seen.swings, seen.perfect, seen.invuln, Math.round(seen.fuel), +(p.speedMult || 1).toFixed(3), +(p.critChance || 0).toFixed(3), seen.fast, seen.swings ? Math.round(seen.reach / seen.swings) : 0];
    };
    const NAMES = ["总伤害", "能量", "弹道", "减速", "晕眩", "击退", "清弹", "回血", "冲刺", "出手", "完美箭", "无敌", "油量", "移速", "暴击", "加速", "平均范围"], SLACK = [0.01 /* 四次对照之间只差万分之二 */, 0.05, 0, 3, 3, 0.06, 0, 1, 0, 0, 0, 3, 0.02, 0, 0, 3, 0.02], out = { base: {}, missing: WEAPONS.filter(o => (WEAPON_TREES[o.id] || []).length !== 6).map(o => o.name), rows: [] };
    for (const { id, name } of WEAPONS) {
      if (only && !only.includes(id)) continue;
      perform(id, []); /* 第一遍总和后面的不一样，先热身 */ const plain = Array.from({ length: 4 }, () => perform(id, [])), low = NAMES.map((_, i) => Math.min(...plain.map(r => r[i]))), high = NAMES.map((_, i) => Math.max(...plain.map(r => r[i]))); out.base[name] = plain;
      const beyond = (row, i) => { const slack = SLACK[i] < 1 ? Math.abs(high[i]) * SLACK[i] : SLACK[i]; return row[i] > high[i] + slack ? 1 : row[i] < low[i] - slack ? -1 : 0; };
      for (const node of WEAPON_TREES[id] || []) { const [a, b] = [perform(id, [node.id]), perform(id, [node.id])]; out.rows.push([name, node.id, node.name, NAMES.map((n, i) => (beyond(a, i) && beyond(a, i) === beyond(b, i) ? `${n} ${plain[0][i]}→${a[i]}` : "")).filter(Boolean), a]); }
    }
    return out;
  }, process.env.ONLY?.split(","));
  assert.deepEqual(errors, [], errors.join("\n"));
  for (const [weapon, id, name, diff, raw] of report.rows) if (process.env.VERBOSE || !diff.length) console.log(weapon, id, name, diff.join("，") || "没有任何效果", process.env.RAW ? JSON.stringify(raw) : "");
  if (process.env.VERBOSE) console.log(JSON.stringify(report.base));
  assert.deepEqual(report.missing, [], `没有招式树的兵器：${report.missing}`);
  assert.deepEqual(report.rows.filter(r => !r[3].length).map(r => `${r[0]} ${r[2]}`), [], "有招式学了没效果");
  console.log(`招式树检查通过，${report.rows.length} 招都有真实效果`);
} finally { await browser?.close(); server.kill(); }
