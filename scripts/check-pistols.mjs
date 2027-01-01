// 连星双铳：按住连射，六发一匣，最后一发两枪齐放、能打穿；越远越不疼；打空自己换弹，右键贴脸轰开人再换弹；金色那段掐准立刻装好、下一匣更疼，按早按晚只有一次机会；冲刺留标记再打就炸；箭能打到的木人、油桶它也打得到
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-pistols.mjs   SHOW=1 看数字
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
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { characterStore } = await import("/src/characters.js"), { droneStore } = await import("/src/companion.js"), { MAG, SHOT } = await import("/src/content/pistols.js");
    droneStore.equip("none"); characterStore.equip("yuki"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.fight.update = () => {}; w.streetEvents.update = () => {}; window.__STARBLADE_WEAPON_TINT__.add = () => {}; window.__STARBLADE_WEAPON_TINT__.reset();
    let log = [], cuts = [], counters = 0, right = 0; g.events.on("hit", ({ damage, cause }) => log.push({ damage, slash: !!cause?.slash })); g.events.on("slash", ({ attack, radius }) => cuts.push({ step: attack.step, heavy: attack.isHeavy, radius: Math.round(radius) })); g.events.on("parry", () => counters++); g.events.on("right", () => right++);
    const mouse = (b, down) => { if (b) { g.rmbDown = down; if (down) g.buffers.parry = 0.15; } else { g.lmbDown = g.mouseDown = down; if (down) g.buffers.slash = 0.14; } };
    const tick = (n = 1, keep) => { for (let i = 0; i < n; i++) { keep?.(); g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } };
    const foe = (x, more = {}) => Object.assign(createEnemy("rusher", x, 1720, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, armor: false, elite: false, knockImmune: true, guard: 1e9, hp: 1e6, maxHp: 1e6, angle: Math.PI }, more);
    const fresh = (...foes) => { mouse(0, false); mouse(1, false); g._clearInputs(); g._clearBullets(); g.barrels = []; g.enemies = foes; Object.assign(p, { x: 760, y: 1720, safeX: 760, safeY: 1720, vx: 0, vy: 0, hp: p.maxHp, invuln: 0, dashTimer: 0, glide: null, slashCd: 0, slashSwingTimer: 0, comboStep: 0, comboReset: 0, riposte: 0, aimAngle: 0, guns: null, guard: null, guards: null, spirit: null, critChance: 0 }); if (p.sheathe) Object.assign(p.sheathe, { phase: "drawn", stow: 0, firstDrawCd: 9 }); tick(30); log = []; cuts = []; counters = 0; right = 0; };
    const raise = (n = 14) => { mouse(1, true); tick(n); }, hurt = (x, y, dmg = 12) => { const hp = p.hp; p.invuln = 0; g.damagePlayer(dmg, x, y); return Math.round(hp - p.hp); }, tap = () => { mouse(0, true); tick(1); mouse(0, false); };
    g.selectWeapon("pistols"); out.id = g.weapon.id;

    const bullets = () => g.bullets.filter(b => b.cause?.gun), hold = (n, keep) => { g.lmbDown = g.mouseDown = true; tick(n, keep); g.lmbDown = g.mouseDown = false; };
    // 按住：按下就开火，左右手轮流，第六发是末击、两颗子弹，然后自己换弹，换完接着打
    fresh(foe(880)); mouse(0, true); tick(1); out.now = cuts.length; hold(60); out.mag = { steps: cuts.map(c => c.step), heavy: cuts.map(c => c.heavy).lastIndexOf(true), reloading: p.guns.reload > 0, ammo: p.guns.ammo }; tick(60); out.refill = p.guns.ammo; out.shots = [...new Set(log.map(l => l.damage))].sort((a, b) => a - b);
    // 越远越不疼，再远就够不着
    const at = d => { fresh(foe(p.x + d)); p.guns.ammo = 6; log = []; tap(); tick(40); return log[0]?.damage ?? 0; }; out.fall = [100, 250, 330, 480].map(at);
    // 轰退：面前的人崩开，自己后滑，开始换弹；正在出手的轰断算看破，枪里直接是热弹
    fresh(foe(840)); const x0 = p.x; mouse(1, true); tick(1); mouse(1, false); tick(12); out.blast = { damage: log[0]?.damage, back: Math.round(x0 - p.x), reload: p.guns.reload > 0, right }; fresh(foe(840, { state: "windup", stateTimer: 0.6, windupAngle: Math.PI })); mouse(1, true); tick(2); mouse(1, false); out.break = { counters, hot: p.guns.hot, ammo: p.guns.ammo };
    // 掐点：早了、晚了都不算，而且这次不能再试；正好就立刻装好，下一匣更疼
    const again = k => { fresh(foe(840)); p.guns.ammo = 0; Object.assign(p.guns, { reload: MAG.reload * (1 - k), total: MAG.reload, tried: false, hot: false }); mouse(1, true); tick(1); mouse(1, false); const first = { hot: p.guns.hot, ammo: p.guns.ammo }; if (!first.hot) { p.guns.reload = MAG.reload * 0.4; mouse(1, true); tick(1); mouse(1, false); } return [first.hot, first.ammo, p.guns.hot]; };
    out.time = { early: again(0.2), right: again(0.6), late: again(0.9) }; fresh(foe(840)); p.guns.hot = true; p.guns.ammo = 6; log = []; tap(); tick(6); const hot = log[0].damage; fresh(foe(840)); log = []; tap(); tick(6); out.hot = +(hot / log[0].damage).toFixed(2);
    // 标记：冲刺穿过人，再打中就炸，只炸一次
    const [m] = (fresh(foe(850)), g.enemies); g.keys.add("KeyD"); g.buffers.dash = 0.14; tick(18); g.keys.clear(); out.mark = { on: m.gunMark > g.time }; Object.assign(p, { x: 760, vx: 0 }); m.x = 850; tick(10); log = []; p.guns.ammo = 6; p.guns.reload = 0; tap(); tick(10); out.mark.hits = log.length; out.mark.off = !(m.gunMark > g.time);
    // 不打的时候自己补满；换兵器再换回来，换弹照样走完
    fresh(); p.guns.ammo = 2; tick(120); out.top = p.guns.ammo; p.guns.ammo = 0; p.guns.reload = 0.9; g.weapon.onReturn(g, 2); out.away = [p.guns.reload, p.guns.ammo];
    // 油桶打得到；子弹数有上限，不会越积越多
    fresh(); g.barrels = [{ x: 900, y: 1720, r: 20, hp: 30, maxHp: 30, hitFlash: 0 }]; const full = g.barrels[0].hp; tap(); tick(20); out.barrel = !g.barrels[0] || g.barrels[0].hp < full; fresh(foe(900)); let most = 0; hold(600, () => { most = Math.max(most, bullets().length); }); out.most = most;
    // 按秒算：按住不放、每次都掐准
    const spin = (id, perfect) => { g.selectWeapon(id); fresh(foe(850)); const hp = g.enemies[0].hp, t = g.time; while (g.time - t < 14) { p.x = 760; p.vx = 0; if (perfect && p.guns?.reload > 0 && !p.guns.tried && 1 - p.guns.reload / p.guns.total > 0.55) { mouse(1, true); tick(1); mouse(1, false); } if (p.slashCd <= 0) tap(); else tick(1); } return Math.round((hp - g.enemies[0].hp) / 14); }; out.dps = { hold: spin("pistols"), perfect: spin("pistols", true), katana: spin("katana"), hammer: spin("hammer") }; g.selectWeapon("pistols"); out.size = MAG.size; return out;
  });
  if (process.env.SHOW) console.log(JSON.stringify(r));
  assert.equal(r.id, "pistols", "兵器没有登记"); assert.equal(r.now, 1, "按下没有马上开火"); assert.deepEqual(r.mag.steps.slice(0, 6), [0, 1, 2, 3, 4, 5]); assert.equal(r.mag.heavy, 5, "第六发才是末击"); assert.ok(r.mag.reloading && r.mag.ammo === 0, "打空了没有换弹"); assert.equal(r.refill, r.size); assert.ok(r.shots.at(-1) > r.shots[0] * 1.8, `最后一发不够重 ${r.shots}`);
  assert.ok(r.fall[0] > r.fall[1] && r.fall[1] > r.fall[2] && r.fall[2] > 0 && r.fall[3] === 0, `该越远越不疼 ${r.fall}`);
  assert.ok(r.blast.damage > 30 && r.blast.back > 22 && r.blast.reload && r.blast.right === 1, JSON.stringify(r.blast)); assert.deepEqual(r.break, { counters: 1, hot: true, ammo: r.size });
  assert.deepEqual(r.time, { early: [false, 0, false], right: [true, r.size, true], late: [false, 0, false] }, "掐点不对"); assert.ok(Math.abs(r.hot - 1.2) < 0.04, `热弹 ${r.hot}`); assert.ok(r.mark.on && r.mark.hits === 2 && r.mark.off, `标记 ${JSON.stringify(r.mark)}`);
  assert.equal(r.top, r.size, "闲着没有补满"); assert.deepEqual(r.away, [0, r.size]); assert.ok(r.barrel, "打不到油桶"); assert.ok(r.most <= 12, `场上子弹太多 ${r.most}`);
  assert.ok(r.dps.hold >= r.dps.katana * 0.6 && r.dps.hold <= r.dps.katana * 0.85 && r.dps.perfect <= r.dps.katana * 1.2 && r.dps.perfect > r.dps.hold * 1.2, `按秒算 ${JSON.stringify(r.dps)}`);
  assert.deepEqual(errors, []); console.log(`ok 连星双铳：贴着打一发 ${r.fall[0]}、远处 ${r.fall[2]}；每秒按住不放 ${r.dps.hold}、次次掐准 ${r.dps.perfect}，太刀 ${r.dps.katana}`);
} finally { await browser.close(); server.close(); }
