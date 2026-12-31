// 激光：拿什么兵器，扫到身上那一瞬按右键都能弹开；没按就掉血；乱点不能一直挡；头两回挨打会告诉他能弹
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-laser-ward.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 6, shrine: "harbor", ch1Fights: ["first_fight", "docks"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = { weapons: [] }, { characterStore } = await import("/src/characters.js"), { WEAPONS } = await import("/src/weapons.js"); characterStore.equip("yuki"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.fight.update = () => {}; w.streetEvents.update = () => {};
    const toasts = [], show = g.ui.showToast.bind(g.ui); g.ui.showToast = (...a) => { toasts.push(a.join(" ")); show(...a); }; let parried = 0; g.events.on("parry:laser", () => parried++);
    const tick = n => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } }, press = down => { g.rmbDown = down; if (down) g.buffers.parry = 0.15; };
    const fresh = () => { press(false); g._clearInputs(); g.enemies = []; g._clearBullets(); g.barrels = []; Object.assign(p, { x: 760, y: 1720, safeX: 760, safeY: 1720, vx: 0, vy: 0, hp: p.maxHp, invuln: 0, dashTimer: 0, glide: null, slashCd: 0, slashSwingTimer: 0, parryActive: 0, parryCd: 0, wardAt: undefined, wardNext: 0, guard: null, guards: null, frozen: false }); if (p.sheathe) Object.assign(p.sheathe, { phase: "drawn", stow: 0, firstDrawCd: 9 }); tick(4); p.invuln = 0; parried = 0; }, beam = () => { const hp = p.hp; g.checkLaserDamage(p.x, p.y - 400, p.x, p.y + 400, 20, 17); return Math.round(hp - p.hp); }; // 从头顶直着下来，举盾也挡不住
    for (const { id } of WEAPONS) {
      g.selectWeapon(id); fresh(); const plain = beam(); fresh(); press(true); tick(2); const warded = beam(), count = parried; press(false);
      fresh(); press(true); tick(1); press(false); tick(28); p.invuln = 0; p.parryActive = 0; const late = beam(); out.weapons.push({ id, plain, warded, count, late });
    }
    // 乱点：激光一直照着，每 0.1 秒点一下右键，三秒里照样要挨
    g.selectWeapon("hammer"); fresh(); let hurt = 0; for (let i = 0; i < 180; i++) { if (i % 6 === 0) press(true); if (i % 6 === 2) press(false); tick(1); if (i % 3 === 0) { if (p.wardAt > 0 && g.time - p.wardAt > 0.25) p.invuln = 0; hurt += beam(); p.hp = p.maxHp; } } out.spam = hurt;
    out.told = toasts.filter(t => t.includes("激光")).length; return out;
  });
  for (const o of r.weapons) { assert.ok(o.plain > 0, `${o.id} 没按也不掉血`); assert.equal(o.warded, 0, `${o.id} 按了右键还是弹不开激光`); assert.equal(o.count, 1, `${o.id} 没算弹到`); assert.ok(o.late > 0, `${o.id} 早就按过了还能挡`); }
  assert.ok(r.weapons.length >= 16); assert.ok(r.spam > 0, "乱点右键能一直挡住激光"); assert.equal(r.told, 2, `该只提醒两回：${r.told}`); assert.deepEqual(errors, []);
  console.log(`ok 激光：${r.weapons.length} 把兵器都弹得开，按晚了、乱点都不行，头两回挨打会提醒`);
} finally { await browser.close(); server.close(); }
