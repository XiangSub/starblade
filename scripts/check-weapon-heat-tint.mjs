// 兵器打热：攻击范围变红、脚下有热度条、伤害高一点；兵器本身一个像素都不变（弓打热后前面曾经长出一把刀）
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-weapon-heat-tint.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { heatedColor, HOT, HOT_DAMAGE } from "../src/weapon-heat-tint.js";

assert.equal(heatedColor("#38f2ff", HOT - 0.01), "#38f2ff");
const red = heatedColor("#38f2ff", HOT), [r, g, b] = [1, 3, 5].map(i => parseInt(red.slice(i, i + 2), 16));
assert.ok(r > 220 && g < 90 && b < 90, `打热的颜色不够红：${red}`);

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14897";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.on("pageerror", e => errors.push(e.message)); page.on("console", m => m.type() === "error" && errors.push(m.text()));
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", ch1Plan: 2, ch1Step: 2, shrine: "harbor", visitedShrines: ["harbor"] })));
  await page.goto(`http://127.0.0.1:${port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForTimeout(500);
  const out = await page.evaluate(async () => {
    const { WEAPONS } = await import("/src/weapons.js"), { drawRonin } = await import("/src/world/hero.js"), { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__, q = g.player, heat = window.__STARBLADE_WEAPON_TINT__, res = { weapons: [] };
    g._loop = () => {}; g.world.skipAreaEntry(); g.world.map.play.update = () => {};
    const step = (n, keep = false) => { for (let i = 0; i < n; i++) { if (!keep) g.enemies = []; g.barrels = []; q.invuln = 9; g._stepPlaying(1 / 120); } };
    const setHeat = t => { heat.temp = t; heat.hold = 9; heat._share(); };
    const canvas = Object.assign(document.createElement("canvas"), { width: 320, height: 320 }), pen = canvas.getContext("2d", { willReadFrequently: true });
    const look = () => { pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, 320, 320); pen.setTransform(1.6, 0, 0, 1.6, 160 - q.x * 1.6, 160 - q.y * 1.6); drawRonin(pen, g, false); return pen.getImageData(0, 0, 320, 320).data.slice(); };
    for (const w of WEAPONS.slice(0, 10)) {
      g.selectWeapon(w.id); g.weapon = w; Object.assign(q, { x: 1240, y: 1700, vx: 0, vy: 0, aimAngle: 0 }); step(80);
      Object.assign(q.sheathe, { phase: "drawn", stow: 0, manualHoldT: 9, firstDrawReady: false, firstDrawGrace: 0 }); step(30);
      setHeat(0); const cold = look(); setHeat(1); const hot = look(); let changed = 0; for (let i = 0; i < cold.length; i++) if (cold[i] !== hot[i]) changed++;
      const swing = t => { g.vfx.slashes.length = 0; q.comboStep = 0; q.slashCd = 0; q.riposte = 0; setHeat(t); g._trySlash(); return g.vfx.slashes.map(s => s.color); };
      res.weapons.push({ id: w.id, changed, cold: swing(0), hot: swing(1) });
    }
    g.vfx.slashes.length = 0; setHeat(1); g.vfx.addSlash({ foe: true, x: 0, y: 0, angle: 0, arc: 1, radius: 50, color: "#c084fc" }); res.foe = g.vfx.slashes[0].color;
    // 热度条：凉的不画，有热度就画
    const strokes = () => { let n = 0; heat.drawMeter(new Proxy({}, { get: (_, k) => () => { if (k === "fill") n++; }, set: () => true })); return n; };
    setHeat(0); res.bar = [strokes()]; setHeat(0.4); res.bar.push(strokes()); g.world.down = 1; res.bar.push(strokes()); g.world.down = 0;
    // 连着打中会热，停手会凉，伤害跟着变
    const foe = createEnemy("rusher", q.x + 60, q.y, 1e4), hurt = () => { const was = foe.hp; g.damageEnemy(foe, 100, false, 0, 0); return was - foe.hp; };
    foe.alert = true; g.enemies = [foe]; heat.reset(); res.damage = [hurt()]; let hits = 1; while (!heat.hot && hits < 40) { step(12, true); hurt(); hits++; } res.hits = hits; res.damage.push(hurt());
    let t = 0; while (heat.hot && t < 1200) { step(1); t++; } res.coolSeconds = t / 120; while (heat.temp > 0 && t < 3600) { step(1); t++; } res.coldSeconds = t / 120; res.shared = [g.vfx.heat, q.weaponHeat];
    // 弓一秒才一箭，也要几箭就打热；一箭同时打中一排只算一下
    g.selectWeapon("bow"); g.weapon = WEAPONS.find(o => o.id === "bow"); heat.reset(); res.arrows = 0; while (!heat.hot && res.arrows < 30) { for (let i = 0; i < 4; i++) hurt(); res.arrows++; step(60, true); g.enemies = [foe]; foe.x = q.x + 60; foe.y = q.y; }
    // 影钉只有双匕能用，换了兵器标记就要收走
    g.selectWeapon("daggers"); g.weapon = WEAPONS.find(o => o.id === "daggers"); Object.assign(q.shadowPin, { pinned: foe, timer: 4 }); step(2, true); res.pin = [!!q.shadowPin.pinned]; g.selectWeapon("scythe"); g.weapon = WEAPONS.find(o => o.id === "scythe"); step(2, true); res.pin.push(!!q.shadowPin.pinned);
    setHeat(1); g.startRun(false, false, "campaign", 5); res.afterRestart = g.vfx.heat; return res;
  });
  for (const w of out.weapons) {
    assert.equal(w.changed, 0, `${w.id} 打热后兵器上多画了东西（${w.changed} 处不同）`);
    assert.ok(w.hot.every(c => c === red), `${w.id} 打热后范围没有变红：${w.hot}`); assert.ok(!w.cold.includes(red), `${w.id} 没热就红了`);
  }
  assert.ok(out.weapons.filter(w => w.hot.length).length >= 7, "多数兵器挥出去要有范围");
  assert.equal(out.foe, "#c084fc", "敌人的刀光也跟着变红了");
  assert.deepEqual([out.bar[0], out.bar[1] > 0, out.bar[2]], [0, true, 0], `热度条该藏的时候没藏：${out.bar}`);
  assert.equal(out.damage[0], 100); assert.equal(out.damage[1], Math.round(100 * HOT_DAMAGE));
  assert.ok(out.hits >= 5 && out.hits <= 12, `要连着打中几下才热：${out.hits}`);
  assert.ok(out.coolSeconds > 0.8 && out.coldSeconds < 8, `停手后凉得不对：${out.coolSeconds} / ${out.coldSeconds}`);
  assert.ok(out.arrows >= 3 && out.arrows <= 6, `弓一秒一箭，要 ${out.arrows} 箭才打热`);
  assert.deepEqual(out.pin, [true, false], `换掉双匕以后影钉标记还在：${out.pin}`);
  assert.deepEqual(out.shared, [0, 0]); assert.equal(out.afterRestart, 0, "重新开局还带着上一局的热度");
  assert.deepEqual(errors, []);
  console.log(`ok 十把兵器打热后外形不变、范围变红；连中 ${out.hits} 下打热，停手 ${out.coolSeconds.toFixed(1)} 秒退热`);
} finally { await browser?.close(); server.kill(); }
