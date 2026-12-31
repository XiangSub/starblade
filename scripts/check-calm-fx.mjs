// 打斗不乱：十把兵器围着四个敌人连打，火花、大圆圈、数字都有上限；连着跳的数字合成一个，加起来和真打的伤害一样
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-calm-fx.mjs   SHOW=1 逐把列出来
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), IDS = ["katana", "daggers", "scythe", "lance", "chakram", "gauntlets", "anchor", "bow", "hammer", "chainsaw"], PAGES = 3;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [], rows = [];
const arena = async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 6, shrine: "harbor", ch1Fights: ["first_fight", "docks"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/?seed=7`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, { createEnemy } = await import("/src/enemies.js"), { droneStore } = await import("/src/companion.js"); droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.fight.update = () => {}; w.streetEvents.update = () => {};
    const foe = (dx, dy) => Object.assign(createEnemy("rusher", 760 + dx, 1720 + dy, 6), { alert: true, hp: 99999, maxHp: 99999 });
    window.brawl = id => {
      g.selectWeapon(id); g._clearInputs(); g._clearBullets(); const mine = [foe(90, -40), foe(120, 30), foe(60, 70), foe(150, -10)], peak = { particles: 0, rings: 0, texts: 0 }; g.enemies = mine; g.barrels = [];
      const held = id === "bow" || id === "chainsaw"; for (let i = 0; i < 300; i++) {
        g.enemies = g.enemies.filter(e => mine.includes(e)); Object.assign(p, { x: 760, y: 1720, invuln: 9, hp: p.maxHp }); g.mouseX = g.viewW / 2 + 200; g.mouseY = g.viewH / 2 + 10; g.hitstop = 0;
        if (id === "bow") { if (i % 55 === 0) { g.lmbDown = true; g.weapon.onPrimaryDown(g); } if (i % 55 === 50) { g.lmbDown = false; g.weapon.onPrimaryUp(g); } } else if (held) { if (!i) { g.lmbDown = true; g.weapon.onPrimaryDown(g); } } else if (p.slashCd <= 0) g._trySlash();
        g._stepPlaying(1 / 60); for (const k of Object.keys(peak)) peak[k] = Math.max(peak[k], g.vfx[k].length);
      }
      g.lmbDown = false; g.weapon.onPrimaryUp?.(g); return { id, ...peak, hurt: Math.round(mine.reduce((n, e) => n + 99999 - e.hp, 0)) };
    };
  });
  return page;
};
try {
  const jobs = [...IDS];
  await Promise.all(Array.from({ length: PAGES }, async () => { const page = await arena(); while (jobs.length) rows.push(await page.evaluate(id => window.brawl(id), jobs.shift())); await page.close(); }));
  if (process.env.SHOW) for (const r of rows) console.log(JSON.stringify(r));
  for (const r of rows) { assert.ok(r.hurt > 100, `${r.id} 没打到人，量出来不算`); assert.ok(r.particles <= 190, `${r.id} 火花最多 ${r.particles}`); assert.ok(r.rings <= 3, `${r.id} 圈最多 ${r.rings}`); assert.ok(r.texts <= 12, `${r.id} 数字最多 ${r.texts}`); }
  const page = await arena(), sums = await page.evaluate(() => {
    const { vfx } = window.__STARBLADE__, out = {}, clear = () => { while (vfx.texts.length) vfx.textPool.release(vfx.texts.pop()); }; clear();
    for (const n of ["12", "30", "8!"]) vfx.addText(500, 500, n, "#fff", 16); out.one = vfx.texts.map(t => t.text); vfx.addText(700, 500, "9", "#fff", 16); out.apart = vfx.texts.length; vfx.addText(500, 500, "-13", "#f00", 20); vfx.addText(500, 500, "+20 生命", "#0f0", 16); out.kept = vfx.texts.map(t => t.text); // 自己掉的血、回的血不并进去
    clear(); vfx.addText(500, 500, "12", "#fff", 16); vfx.texts[0].life -= 0.6; vfx.addText(500, 500, "30", "#fff", 16); out.late = vfx.texts.length; // 隔久了就是另一下
    clear(); for (let i = 0; i < 20; i++) vfx.addText(500, 500, "10", "#fff", 16); out.saw = vfx.texts.map(t => t.text); // 链锯一直锯：八下一个，总数不少
    const made = vfx.ringPool.created; for (let i = 0; i < 400; i++) vfx.addRing(i * 60, 0, 50 + i); out.leak = vfx.ringPool.created - made; return out;
  });
  assert.deepEqual(sums.one, ["50!"], "连着跳的数字没有合成一个"); assert.equal(sums.apart, 2); assert.ok(sums.kept.includes("-13") && sums.kept.some(t => t.includes("+20"))); assert.equal(sums.late, 2); assert.deepEqual(sums.saw, ["80", "80", "40"]); assert.ok(sums.leak < 8, `圈用完没有收回去：多造了 ${sums.leak} 个`);
  assert.deepEqual(errors, []); console.log(`ok 打斗不乱：最多 ${Math.max(...rows.map(r => r.particles))} 粒火花、${Math.max(...rows.map(r => r.rings))} 个圈、${Math.max(...rows.map(r => r.texts))} 个字，数字合起来不少算`);
} finally { await browser.close(); server.close(); }
