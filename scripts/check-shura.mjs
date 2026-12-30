// 「一刀修罗」血量照常：成长、装备、治疗、护盾、复活都有效，不会一碰就倒；倒下从存档点站起来，进度都在
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-shura.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
const SAVE = { introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 6, xp: 200, keys: [], shrine: "harbor", visitedShrines: ["harbor"], smithy: { armor: 1 }, bought: { armor_plate: 1 } };
try {
  const errors = [], play = async difficulty => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(s => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", s); }, JSON.stringify(SAVE));
    const enter = async () => { await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.evaluate(id => window.__STARBLADE__.selectDifficulty(id), difficulty); await page.click("#btn-adventure"); await page.waitForTimeout(400); await page.evaluate(() => { const g = window.__STARBLADE__; g._loop = () => {}; window.__STARBLADE_COMPANION__.update = () => {}; g.world.skipAreaEntry(); }); };
    await enter();
    const r = await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world, p = g.player, out = { difficulty: g.difficulty.id, maxHp: p.maxHp }; g.enemies = [];
      const step = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); }, hit = dmg => { p.invuln = 0; p.dashTimer = 0; const had = p.hp; g.damagePlayer(dmg, p.x + 40, p.y); return had - p.hp; };
      p.hp = p.maxHp; out.light = hit(10); out.hits = 1; while (w.down <= 0 && out.hits < 99) { hit(10); out.hits++; }
      step(1); out.fell = w.down > 0; const before = JSON.stringify([w.save.ch1Step, w.save.xp, w.save.smithy, w.save.bought]); for (let i = 0; i < 400 && w.down > 0; i++) step(1); out.stood = [w.down <= 0, p.hp === p.maxHp, g.mode]; out.kept = JSON.stringify([w.save.ch1Step, w.save.xp, w.save.smithy, w.save.bought]) === before; g.enemies = [];
      Object.assign(p, { x: 1240, y: 1700, vx: 0, vy: 0 }); p.hp = 40; g.pickups.push({ kind: "heal", x: p.x, y: p.y, vx: 0, vy: 0, val: 16, life: 16 }); step(3); out.healed = Math.round(p.hp);
      p.mods.aegis = 1; p.shieldReady = true; p.hp = 50; out.shield = hit(10); p.mods.aegis = 0;
      const was = p.maxHp; w.save.xp += 5000; w.growth.update(); out.grew = p.maxHp > was; const grown = p.maxHp; w._persist(); return { ...out, grown };
    });
    await page.evaluate(() => window.__STARBLADE__.returnToTitle()); await enter(); const again = await page.evaluate(() => ({ maxHp: window.__STARBLADE__.player.maxHp, hp: window.__STARBLADE__.player.hp, difficulty: window.__STARBLADE__.difficulty.id, step: window.__STARBLADE__.world.save.ch1Step }));
    await page.close(); return { ...r, again };
  };
  const [plain, shura] = [await play("normal"), await play("shura")];
  assert.equal(shura.difficulty, "shura"); assert.equal(shura.maxHp, plain.maxHp, `修罗的血量和标准不一样：${shura.maxHp} / ${plain.maxHp}`); assert.ok(shura.maxHp > 100, "成长和装备加的血没算上");
  assert.ok(shura.light > plain.light, "修罗挨打应该更疼"); assert.ok(shura.hits >= 3, `普通的一下打 ${shura.hits} 次就倒，还是一碰就倒`);
  for (const r of [plain, shura]) { assert.deepEqual([r.fell, r.stood, r.kept], [true, [true, true, "playing"], true], `${r.difficulty} 倒下后没站起来，或者丢了进度`); assert.equal(r.healed, 56, `${r.difficulty} 捡血没回：${r.healed}`); assert.equal(r.shield, 0, `${r.difficulty} 护盾没挡住`); assert.ok(r.grew); assert.deepEqual(r.again, { maxHp: r.grown, hp: r.grown, difficulty: r.difficulty, step: SAVE.ch1Step }, `${r.difficulty} 重开后血量或进度不对`); }
  assert.deepEqual(errors, []);
  console.log(`ok 修罗和标准一样是 ${shura.maxHp} 血；普通一下掉 ${shura.light}（标准 ${plain.light}），挨 ${shura.hits} 下才倒；倒下能站起来，进度都在`);
} finally { await browser.close(); server.close(); }
