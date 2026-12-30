// 三个角色的闪避：星刃行者短而快、擦身判定宽、闪完马上能出刀；绯红剑鬼撞开小怪、削首领架势；霜月影留分身骗小怪，首领不上当
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-dodge-styles.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];

const run = async hero => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(`${hero} ${e.message}`)); page.setDefaultTimeout(20000);
  await page.addInitScript(id => { localStorage.setItem("starblade_character_v1", JSON.stringify({ active: id })); localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })); }, hero);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-armory"); const text = await page.textContent("#char-dodge"); if (shots) { await page.waitForTimeout(300); await page.screenshot({ path: `${shots}/闪避-${hero}-选角色.png` }); } await page.click("#btn-armory-close");
  await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.streetEvents.update = () => {}; const lord = g.enemies.find(e => e.isLord && e.key);
    const tick = (n = 1) => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
    const fresh = (...foes) => { g.keys.clear(); g.enemies = foes; g.bullets.length = 0; g.decoys = []; g.slowMoTimer = 0; g.timeScale = 1; g.hitstop = 0; Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, dashTimer: 0, lowSliding: false, slashCd: 0, slashSwingTimer: 0, invuln: 0, hp: p.maxHp, stamina: p.maxDashes }); g.camX = p.x; g.camY = p.y; g.mouseX = g.viewW - 10; g.mouseY = g.viewH / 2; };
    const dash = () => { g.buffers.dash = 0.14; tick(1); };
    const foe = (x, y, more = {}) => Object.assign(createEnemy("rusher", x, y, 20), { alert: true, state: "idle", stateTimer: 9, speed: 0 }, more);
    fresh(); p.slashCd = 0.3; dash(); out.cost = p.maxDashes - p.stamina; out.invuln = +p.invuln.toFixed(2); out.ready = p.slashCd < 0.05; const x0 = 760; while (p.dashTimer > 0) tick(); out.far = Math.round(p.x - x0);
    // 子弹在 78 像素外：只有判定宽的那位算擦身
    fresh(); g.spawnBullet(p.x, p.y - 78, 0, 0, 0, "#f00", 7.5); const graze = g.stats.perfectDodges; g.buffers.dash = 0.14; g._updateBullets = (o => o)(g._updateBullets); g._tryDash(); out.graze = g.stats.perfectDodges - graze; g.buffers.dash = 0;
    // 挡在路上的小怪
    const front = foe(830, 1726); fresh(front); const hp = front.hp; dash(); while (p.dashTimer > 0) tick(); out.foe = { hurt: hp - front.hp, stunned: front.stunTimer > 0.1, aside: Math.round(Math.abs(front.y - 1726)), hits: p.shoved.size }; tick(12); out.foe.aside = Math.round(Math.hypot(front.x - 830, front.y - 1726));
    // 首领：削架势，不会被撞晕
    lord.alert = true; Object.assign(lord, { x: 850, y: 1720, stateTimer: 9, state: "idle", staggerTimer: 0, guard: 20, hp: lord.maxHp }); fresh(lord); lord.guard = 20; dash(); while (p.dashTimer > 0) tick(); out.lord = { guard: 20 - lord.guard, stunned: (lord.stunTimer || 0) > 0 }; g.duelIntro.hide();
    // 分身：小怪往分身那边去，首领照样盯着人；不爆炸；连闪两次只留一个
    const hunter = Object.assign(createEnemy("rusher", 760, 1640, 20), { alert: true, state: "idle", stateTimer: 0 }); fresh(hunter); dash(); out.decoys = g.decoys.length; const decoy = g.decoys[0]; while (p.dashTimer > 0) tick(); p.x = 1040; tick(16); out.chases = decoy ? Math.hypot(hunter.x - decoy.x, hunter.y - decoy.y) < Math.hypot(hunter.x - 1040, hunter.y - 1720) - 100 : null; const before = hunter.hp; tick(90); out.after = [g.decoys.length, hunter.hp === before];
    fresh(); dash(); tick(20); p.stamina = 2; dash(); out.twice = g.decoys.length; fresh(); return out;
  });
  if (shots) { await page.evaluate(async () => { const g = window.__STARBLADE__, p = g.player, { createEnemy } = await import("/src/enemies.js"); g.enemies = [Object.assign(createEnemy("rusher", 840, 1728, 20), { alert: true, state: "idle", stateTimer: 0 })]; Object.assign(p, { x: 760, y: 1720, stamina: 2, dashTimer: 0, lowSliding: false }); for (let i = 0; i < 40; i++) { Object.assign(p, { x: 760, y: 1720 }); g.enemies[0].x = 840; g.enemies[0].y = 1728; g.enemies[0].state = "idle"; g.enemies[0].stateTimer = 1; g._stepPlaying(1 / 60); } g.duelIntro.hide(); g.buffers.dash = 0.14; for (let i = 0; i < 9; i++) g._stepPlaying(1 / 60); g._syncHud(); g._render(); }); await page.screenshot({ path: `${shots}/闪避-${hero}.png` }); }
  await page.context().close(); return { text, ...r };
};

try {
  const [kage, shura, yuki] = await Promise.all(["kage", "shura", "yuki"].map(run));
  for (const o of [kage, shura, yuki]) assert.equal(+o.cost.toFixed(2), 1, "都该用一段体力");
  assert.match(kage.text, /侧滑/); assert.match(shura.text, /踏步/); assert.match(yuki.text, /留影/);
  assert.ok(kage.far < yuki.far - 12 && Math.abs(shura.far - yuki.far) < 40, `距离 ${kage.far} ${shura.far} ${yuki.far}`); assert.deepEqual([kage.ready, shura.ready, yuki.ready], [true, false, false], "闪完能不能马上出刀"); assert.deepEqual([kage.graze, shura.graze, yuki.graze], [1, 0, 0], "擦身判定");
  assert.ok(shura.invuln < kage.invuln, `无敌 ${shura.invuln} ${kage.invuln}`);
  assert.ok(shura.foe.hurt > 0 && shura.foe.hits === 1 && shura.foe.aside > 40, JSON.stringify(shura.foe)); for (const o of [kage, yuki]) assert.deepEqual([o.foe.hurt, o.foe.stunned], [0, false], "只有剑鬼会撞人");
  assert.deepEqual([shura.lord, kage.lord.guard, yuki.lord.guard], [{ guard: 3, stunned: false }, 0, 0]);
  assert.deepEqual([kage.decoys, shura.decoys, yuki.decoys], [0, 0, 1]); assert.equal(yuki.chases, true, "小怪没有去打分身"); assert.deepEqual(yuki.after, [0, true], "分身不该爆炸"); assert.equal(yuki.twice, 1);
  assert.deepEqual(errors, []);
  console.log(`ok 闪避各不相同：行者 ${kage.far} 短而快、剑鬼 ${shura.far} 撞开小怪削架势、霜月影 ${yuki.far} 留分身`);
} finally { await browser.close(); server.close(); }
