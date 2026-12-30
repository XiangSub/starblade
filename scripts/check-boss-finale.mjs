// 首领斩杀：最后一击先放慢拉近、画面照常上色，打中的一刻切成剪影，再回来看首领倒下。破防、变阶段、小怪、投影都不演
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-boss-finale.mjs   ONLY=katana,bow 只跑几把   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const enter = async (weapon, more = {}) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(`${weapon} ${e.message}`)); page.setDefaultTimeout(20000);
  await page.addInitScript(o => localStorage.setItem("starblade_adventure_v1", JSON.stringify(o)), { introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "harbor", visitedShrines: ["harbor", "market"], clock: 600, ...more });
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.evaluate(id => window.__STARBLADE__.selectWeapon(id), weapon); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(() => {
    const g = window.__STARBLADE__, p = g.player, w = g.world; g._loop = () => {}; g.audio.muted = true;
    window.T = {
      tick(n = 1) { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); },
      // 站到首领面前，只剩一口气
      face(away = 80) { const e = g.enemies.find(o => o.isLord && o.key); g.enemies = g.enemies.filter(o => o === e); e.alert = true; e.hp = 1; e.guard = 99; e.phase = 3; Object.assign(p, { x: e.x - away, y: e.y, vx: 0, vy: 0, invuln: 5, hp: p.maxHp }); g.camX = p.x; g.camY = p.y; return e; },
      aim(e) { g.mouseX = g.viewW / 2 + (e.x - g.camX) * g.camScale; g.mouseY = g.viewH / 2 + (e.y - g.camY) * g.camScale; },
      // 真的按左键打
      strike(e) { let n = 0; g.lmbDown = true; if (g.weapon.chargePrimary) g.weapon.onPrimaryDown(g); while (!g.finale.active && g.enemies.includes(e) && n++ < 400) { e.hp = Math.min(e.hp, 1); p.invuln = 5; T.aim(e); if (g.weapon.id === "bow" && n % 60 === 55) { g.lmbDown = false; g.weapon.onPrimaryUp(g); } if (g.weapon.id === "bow" && n % 60 === 0) { g.lmbDown = true; g.weapon.onPrimaryDown(g); } T.tick(); } g.lmbDown = false; if (g.weapon.chargePrimary) g.weapon.onPrimaryCancel?.(g); return n / 60; },
      color(x, y) { g._render(); const o = g.ctx.getImageData(Math.round(x * g.dpr), Math.round(y * g.dpr), 1, 1).data; return [o[0], o[1], o[2]]; },
      hud: () => { g._syncHud(); return getComputedStyle(document.getElementById("hud")).visibility; },
    };
  });
  return page;
};
const shot = async (page, name) => { if (!shots) return; await page.waitForTimeout(450); /* 对决画面按真实时间淡出 */ await page.screenshot({ path: `${shots}/${name}.png` }); };

const kill = async weapon => {
  const page = await enter(weapon);
  const aim = await page.evaluate(() => {
    const g = window.__STARBLADE__, T = window.T, p = g.player, e = T.face(g.weapon.id === "bow" ? 200 : 78), scale = g.camScale; T.strike(e); const s = g.finale.scene; if (!s) return { missing: g.enemies.includes(e) }; window.boss = e;
    const swing = p.slashSwingTimer; T.tick(20); const hud = T.hud(), out = { vs: g.duelIntro.active, alive: g.enemies.includes(e), cutting: g.finale.cutting, zoom: g.camScale / scale, hud, swing: [swing, p.slashSwingTimer], keys: g.world.drops.filter(o => o.id).length, sky: T.color(30, 700) }; return out;
  });
  assert.ok(!("missing" in aim), `${weapon} 打死首领没有演出 ${JSON.stringify(aim)}`); assert.ok(aim.alive && !aim.cutting && aim.zoom > 1.2, `${weapon} ${JSON.stringify(aim)}`); assert.equal(aim.hud, "hidden"); assert.equal(aim.vs, false, "对决画面还挡着"); assert.equal(aim.keys, 0, "还没倒下就掉钥匙"); assert.ok(Math.max(...aim.sky) < 140, "放慢的时候画面变了颜色");
  await shot(page, `斩杀-${weapon}-1放慢`);
  const cut = await page.evaluate(() => { const g = window.__STARBLADE__, T = window.T, e = window.boss; let n = 20; while (!g.finale.cutting && n++ < 60) T.tick(); T.tick(8); const at = o => [g.viewW / 2 + (o.x - g.camX) * g.camScale, g.viewH / 2 + (o.y - g.camY) * g.camScale]; return { at: n / 60, corner: T.color(20, 20), dark: Array.from({ length: 12 }, (_, i) => T.color(...at({ x: e.x + Math.cos(i / 12 * 6.283) * e.r * 0.5, y: e.y + Math.sin(i / 12 * 6.283) * e.r * 0.5 }))).filter(o => Math.max(...o) < 60).length, alive: g.enemies.includes(e) }; });
  assert.ok(cut.at > 0.4 && cut.at < 0.62, `${cut.at}`); assert.ok(cut.alive); assert.ok(cut.corner[0] > 200 && cut.corner[2] < 110, `背景不是红的 ${cut.corner}`); assert.ok(cut.dark >= 7, `${weapon} 首领不是剪影，12 个点只有 ${cut.dark} 个是黑的`);
  await shot(page, `斩杀-${weapon}-2剪影`);
  const end = await page.evaluate(() => { const g = window.__STARBLADE__, T = window.T, e = window.boss; let n = 0; while (g.finale.active && n++ < 90) T.tick(); const out = { left: n / 60, dead: !g.enemies.includes(e), drops: g.world.drops.filter(o => o.id).map(o => o.id), hud: T.hud(), body: document.body.classList.contains("finale-on") }; T.tick(6); g._render(); return out; });
  await shot(page, `斩杀-${weapon}-3倒下`);
  const later = await page.evaluate(() => { const g = window.__STARBLADE__, T = window.T, base = Math.max(1.36, Math.min(2.55, g.viewH / 480)); T.tick(150); return [g.camScale, base, g.timeScale, g.finale.active, g.player.hp === g.player.maxHp]; });
  assert.ok(end.left < 0.5 && end.dead && !end.body, `${weapon} ${JSON.stringify(end)}`); assert.deepEqual(end.drops, ["harbor"]); assert.equal(end.hud, "visible"); assert.ok(later[2] > 0.9 && !later[3] && later[4], JSON.stringify(later));
  await page.context().close();
};

try {
  const list = process.env.ONLY?.split(",") || ["katana", "daggers", "scythe", "lance", "chakram", "gauntlets", "anchor", "bow", "hammer", "chainsaw"];
  for (let i = 0; i < list.length; i += 2) await Promise.all(list.slice(i, i + 2).map(kill));

  // 不该演的：小怪、破防、变阶段、直接调用伤害；演到一半暂停、回标题都不出错；关了闪光不用大红
  const page = await enter("katana");
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, T = window.T, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { hitGuard } = await import("/src/finisher.js");
    let e = T.face(); e.hp = e.maxHp * 0.5; let seen = false; for (let i = 0; i < 90; i++) { T.aim(e); g.buffers.slash = 0.14; p.invuln = 5; T.tick(); seen ||= g.finale.active; } out.phase = seen; e.guard = 1; g.simulating = true; hitGuard(g, e, "heavy"); g.simulating = false; T.tick(3); out.broken = [e.breakDuration > 0, g.finale.active];
    const foe = createEnemy("rusher", p.x + 60, p.y, 1); foe.alert = true; foe.hp = 1; g.enemies = [e, foe]; e.x += 900; let n = 0; while (g.enemies.includes(foe) && n++ < 200) { T.aim(foe); g.buffers.slash = 0.14; p.invuln = 5; T.tick(); seen ||= g.finale.active; } out.foe = [g.enemies.includes(foe), seen];
    e = T.face(); T.strike(e); T.tick(10); const at = g.finale.scene.t; g.togglePause(); g._render(); out.pause = [g.mode, g.finale.active, at > 0]; g.togglePause(); g.vfx.soft = true; T.tick(28); out.calm = [g.finale.cutting, T.color(20, 20)]; g.vfx.soft = false; g.returnToTitle(); out.title = [g.finale.active, document.body.classList.contains("finale-on"), g.mode]; return out;
  });
  assert.deepEqual([r.phase, r.broken, r.foe, r.pause, r.title], [false, [true, false], [false, false], ["paused", true, true], [false, false, "title"]]); assert.ok(r.calm[0] && r.calm[1][0] < 120, `关了闪光还是大红 ${r.calm}`);
  await page.context().close();
  assert.deepEqual(errors, []);
  console.log(`ok ${list.length} 把兵器斩杀首领：先放慢拉近，再切剪影，然后倒下掉钥匙；小怪、破防、变阶段都不演`);
} finally { await browser.close(); server.close(); }
