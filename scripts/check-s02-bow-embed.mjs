// V0117 冰弦弓插箭检查：箭矢留在敌人与墙上，右键短按踢一脚引爆全部插箭（范围伤害/冰缓/清弹/冷却/持久）。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-bow-embed.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const B = await import("../src/content/bow.js");
assert.equal(B.BOW_KICK_DAMAGE, 36);
assert.equal(B.BOW_KICK_EXPLODE_RADIUS, 110);
assert.equal(B.BOW_KICK_WALL_RADIUS, 128);
assert.equal(B.BOW_KICK_COOLDOWN, 0.6);
assert.equal(B.BOW_MAX_EMBEDDED, 30);
assert.equal(typeof B.bowOnArrowHit, "function");
assert.equal(typeof B.bowOnArrowWall, "function");
assert.equal(typeof B.performBowKick, "function");
assert.equal(typeof B.bow.rightClick, "function");

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14711 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(350);

  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const mod = await import("/src/content/bow.js");
    const adef = mod.bow, doKick = mod.performBowKick;
    const { createEnemy } = await import("/src/enemies.js");
    const { droneStore } = await import("/src/companion.js");
    droneStore.equip("none");
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const waitFor = async (pred, max = 2000) => { const t0 = Date.now(); while (!pred() && Date.now() - t0 < max) await sleep(20); return pred(); };
    const out = {};
    let p;
    const fresh = () => {
      g.selectWeapon("bow");
      g.startRun(true);
      g.enemies = []; g.bullets = []; g.pillars = [];
      p = g.player;
      p.invuln = 1e9; p.x = g.arenaW * 0.35; p.y = g.arenaH * 0.5; p.aimAngle = 0; p.critChance = 0; p.dmgMult = 1;
      g.lastBowKick = null;
      adef.update(g, 0);
      return p;
    };
    const mk = (x, y, hp = 5000) => { const e = createEnemy("rusher", x, y, 1, {}); e.hp = e.maxHp = hp; e.speed = 0; e.knockImmune = true; e.armor = false; return e; };
    const shoot = (drawTime, aim = 0) => {
      p.aimAngle = aim;
      g.weapon.onPrimaryDown(g);
      p.bowState.drawTime = drawTime;
      g.lmbDown = false; g.mouseDown = false;
      return g.weapon.onPrimaryUp(g);
    };
    const rightShort = () => {
      const c = g.canvas, rect = c.getBoundingClientRect();
      c.dispatchEvent(new MouseEvent("mousedown", { button: 2, clientX: rect.left + 800, clientY: rect.top + 360, bubbles: true }));
      window.dispatchEvent(new MouseEvent("mouseup", { button: 2, bubbles: true }));
      g.hitstop = 0; g._stepPlaying(1 / 60);
    };
    const embedInfo = () => p.bowState.embedded.map(e => ({ id: e.id, type: e.type, enemyId: e.enemyId, x: +e.x.toFixed(1), y: +e.y.toFixed(1), perfect: e.perfect }));

    // 1) 箭插在敌人身上，可叠多支；右键短按真实踢爆
    fresh();
    const fo = []; let kickEvents = 0, embedEvents = 0;
    g.events.on("bow:kick", d => { if (d.kick) kickEvents++; });
    g.events.on("bow:embed", d => { if (d.embedded) embedEvents++; });
    const e1 = mk(p.x + 150, p.y); g.enemies = [e1];
    const shot1 = shoot(0.5);
    await waitFor(() => p.bowState.embedded.length >= 1, 1500);
    const stick1 = { embeds: embedInfo(), hp: e1.hp, bulletGone: !g.bullets.includes(shot1.arrow), events: embedEvents, embedLog: p.bowState.embedLog.length };
    const shot2 = shoot(0.5);
    await waitFor(() => p.bowState.embedded.length >= 2, 1500);
    const stick2 = { embeds: embedInfo(), hp: e1.hp, bulletGone: !g.bullets.includes(shot2.arrow), embedLog: p.bowState.embedLog.length };
    const near1 = mk(p.x + 210, p.y); const far1 = mk(p.x + 420, p.y);
    g.enemies.push(near1, far1);
    await sleep(180); // 箭矢留在敌人身上不消失
    const persists = { count: p.bowState.embedded.length, e1x: embedInfo()[0]?.x };
    g._render();
    const hpBeforeKick = { e1: e1.hp, near1: near1.hp, far1: far1.hp };
    rightShort();
    const kick1 = g.lastBowKick ? { ...g.lastBowKick, explosions: g.lastBowKick.explosions?.length, embeddedArrows: g.lastBowKick.embeddedArrows?.length } : null;
    const afterKick = {
      embedded: p.bowState.embedded.length, embed: embedInfo(),
      hp: { e1: e1.hp, near1: near1.hp, far1: far1.hp },
      chill: { e1: e1.chillTimer > 0, near1: near1.chillTimer > 0, far1: far1.chillTimer > 0 },
      kicks: p.bowState.kicks, kickLog: p.bowState.kickLog.length, kickEvents, embedEvents,
      kickCd: p.bowState.kickCd,
    };
    // 冷却中再踢一脚
    doKick(g);
    const cdKick = g.lastBowKick ? { ...g.lastBowKick } : null;
    // 冷却结束再射一箭并踢
    adef.update(g, 0.7);
    g.enemies = []; g.bullets = [];
    const e2 = mk(p.x + 150, p.y); g.enemies = [e2];
    shoot(0.5);
    await waitFor(() => p.bowState.embedded.length >= 1, 1500);
    doKick(g);
    const kick2 = g.lastBowKick ? { ok: g.lastBowKick.ok, detonated: g.lastBowKick.detonated } : null;
    out.enemyStick = { stick1, stick2, persists, kick1, afterKick, cdKick, kick2, hpBeforeKick };

    // 2) 箭插在柱子上：范围 128 爆炸伤近敌/不伤远敌并清弹
    fresh();
    const px = p.x + 170, py = p.y;
    g.pillars = [{ x: px, y: py, r: 30, hitFlash: 0 }];
    const nearW = mk(px - 36, py + 90), farW = mk(px - 36, py + 270);
    g.enemies = [nearW, farW];
    g.bullets = [{ x: px - 36, y: py + 55, vx: 0, vy: 0, r: 7, dmg: 5, color: "#c084fc", friendly: false, life: 99, angle: 0 }];
    const wallShot = shoot(0.5);
    await waitFor(() => p.bowState.embedded.length >= 1, 1500);
    const wallStick = {
      embeds: embedInfo(), bulletGone: !g.bullets.includes(wallShot.arrow),
      nearX: +(px - 36).toFixed(1), pillarX: px,
    };
    g._render();
    const wallKick = doKick(g);
    out.wall = {
      stick: wallStick, kick: { ok: wallKick.ok, detonated: wallKick.detonated, hits: wallKick.hits, brokeBullets: wallKick.brokeBullets, damage: wallKick.damage, radius: wallKick.radius, wallRadius: wallKick.wallRadius },
      nearHp: nearW.hp, farHp: farW.hp, nearChill: nearW.chillTimer > 0,
      bulletsLeft: g.bullets.length, embedded: p.bowState.embedded.length,
    };

    // 3) 完美箭穿透一列两敌：两敌身上各插一支箭，踢爆连锁覆盖两敌
    fresh();
    const q1 = mk(p.x + 130, p.y), q2 = mk(p.x + 230, p.y); g.enemies = [q1, q2];
    const pShot = shoot(0.85);
    await waitFor(() => p.bowState.embedded.length >= 2, 1800);
    const perfectStick = { embeds: embedInfo(), hitSet: pShot.arrow.hitSet.size, hp: [q1.hp, q2.hp] };
    const pk = doKick(g);
    out.perfect = {
      stick: perfectStick,
      kick: { ok: pk.ok, detonated: pk.detonated, hits: pk.hits, explosions: pk.explosions.length, damage: pk.damage },
      hpAfter: [q1.hp, q2.hp], embedded: p.bowState.embedded.length,
    };

    // 4) 空踢不报错、其它武器右键不触发冰弦弓踢击
    fresh();
    const emptyKick = doKick(g);
    g.selectWeapon("katana");
    g.lastBowKick = null;
    rightShort();
    const otherWeapon = g.lastBowKick;
    out.empty = { ok: emptyKick.ok, detonated: emptyKick.detonated, cooldown: p.bowState.kickCd > 0, otherWeapon };
    out.state = { kicks: p.bowState.kicks, kickCd: p.bowState.kickCd };
    out.audio = g.audio.weaponSoundLog.filter(e => e.style === "bow").length;
    return out;
  });

  // 断言 1：插敌 + 踢爆
  assert.equal(r.enemyStick.stick1.embeds.length, 1, "普通箭未插在敌人身上");
  assert.equal(r.enemyStick.stick1.embeds[0].type, "enemy");
  assert.equal(r.enemyStick.stick1.embeds[0].enemyId, r.enemyStick.stick1.embeds[0].enemyId);
  assert.equal(r.enemyStick.stick1.embeds[0].enemyId != null, true);
  assert.ok(r.enemyStick.stick1.hp < 5000, "箭命中敌人未造成伤害");
  assert.equal(r.enemyStick.stick1.bulletGone, true, "普通箭命中敌人后弹体未消失");
  assert.equal(r.enemyStick.stick1.events >= 1, true, "未派发 bow:embed 事件");
  assert.equal(r.enemyStick.stick1.embedLog >= 1, true, "未记录插箭日志");
  assert.equal(r.enemyStick.stick2.embeds.length, 2, "多支箭未同时留在敌人身上");
  assert.ok(r.enemyStick.stick2.embeds.every(e => e.type === "enemy" && e.enemyId === r.enemyStick.stick1.embeds[0].enemyId));
  assert.equal(r.enemyStick.persists.count, 2, "插箭未持续留在敌人身上");
  assert.equal(r.enemyStick.kick1?.ok, true, "右键短按未触发踢击");
  assert.equal(r.enemyStick.kick1?.detonated, 2, `踢击应引爆全部 2 支插箭：${JSON.stringify(r.enemyStick.kick1)}`);
  assert.equal(r.enemyStick.afterKick.embedded, 0, "踢爆后插箭未清空");
  const dmgE1 = r.enemyStick.hpBeforeKick.e1 - r.enemyStick.afterKick.hp.e1;
  const dmgNear = r.enemyStick.hpBeforeKick.near1 - r.enemyStick.afterKick.hp.near1;
  assert.equal(dmgE1, 72, `两支插箭对宿主应造成 2×36=72 爆炸伤害：${dmgE1}`);
  assert.equal(dmgNear, 72, `两支插箭对 60px 内敌人应造成 72 伤害：${dmgNear}`);
  assert.equal(r.enemyStick.afterKick.hp.far1, r.enemyStick.hpBeforeKick.far1, "爆炸不应伤害半径外敌人");
  assert.equal(r.enemyStick.afterKick.chill.e1, true, "爆炸未附加冰缓");
  assert.equal(r.enemyStick.afterKick.chill.far1, false);
  assert.equal(r.enemyStick.afterKick.kicks, 1);
  assert.equal(r.enemyStick.afterKick.kickLog, 1);
  assert.equal(r.enemyStick.afterKick.kickEvents, 1, "未派发 bow:kick 事件");
  assert.equal(r.enemyStick.cdKick?.reason, "cooldown", "踢击冷却未拦截连续右键");
  assert.equal(r.enemyStick.kick2?.ok, true, "冷却后应可再次踢击");
  assert.equal(r.enemyStick.kick2?.detonated, 1);

  // 断言 2：插墙 + 范围爆炸 + 清弹
  assert.equal(r.wall.stick.embeds.length, 1, "箭未插在柱子上");
  assert.equal(r.wall.stick.embeds[0].type, "wall");
  assert.ok(r.wall.stick.embeds[0].x > r.wall.stick.pillarX - 60 && r.wall.stick.embeds[0].x < r.wall.stick.pillarX, `插柱位置异常：${JSON.stringify(r.wall.stick.embeds[0])}`);
  assert.equal(r.wall.stick.bulletGone, true, "撞柱箭弹体未消失");
  assert.equal(r.wall.kick.ok, true);
  assert.equal(r.wall.kick.detonated, 1);
  assert.equal(r.wall.kick.damage, 36);
  assert.equal(r.wall.kick.wallRadius, 128);
  assert.equal(r.wall.nearHp, 5000 - 36, `墙箭爆炸未伤害 90px 内敌人：${r.wall.nearHp}`);
  assert.equal(r.wall.nearChill, true, "墙箭爆炸未冰缓敌人");
  assert.equal(r.wall.farHp, 5000, "墙箭爆炸不应伤害 270px 外敌人");
  assert.equal(r.wall.kick.brokeBullets >= 1, true, "踢爆未清除范围内敌弹");
  assert.equal(r.wall.bulletsLeft, 0, "范围内敌弹未清空");
  assert.equal(r.wall.embedded, 0);

  // 断言 3：完美箭穿透两敌各插一箭，踢爆连锁
  assert.equal(r.perfect.stick.embeds.length, 2, "完美穿透箭未在两敌身上各插一支箭");
  assert.ok(r.perfect.stick.embeds.every(e => e.type === "enemy" && e.perfect === true));
  assert.equal(new Set(r.perfect.stick.embeds.map(e => e.enemyId)).size, 2, "两敌插箭应分别绑定不同敌人");
  assert.equal(r.perfect.stick.hitSet, 2);
  assert.equal(r.perfect.kick.ok, true);
  assert.ok(r.perfect.kick.detonated >= 2);
  assert.equal(r.perfect.kick.explosions, 2);
  assert.ok(r.perfect.kick.hits >= 4, `两敌应各受两支箭爆炸影响：${r.perfect.kick.hits}`);
  assert.ok(r.perfect.hpAfter[0] < r.perfect.stick.hp[0] - 50 && r.perfect.hpAfter[1] < r.perfect.stick.hp[1] - 50, "踢爆未对穿透两敌造成连锁伤害");
  assert.equal(r.perfect.embedded, 0);

  // 断言 4
  assert.equal(r.empty.ok, true);
  assert.equal(r.empty.detonated, 0, "无插箭时踢击引爆数应为 0");
  assert.equal(r.empty.cooldown, true);
  assert.equal(r.empty.otherWeapon, null, "太刀右键不应触发冰弦弓踢击");
  assert.ok(r.audio >= 2, "冰弦弓音色日志不足");
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    enemyStick: { stick1: r.enemyStick.stick1.embeds, stick2: r.enemyStick.stick2.embeds, kick: { detonated: r.enemyStick.kick1.detonated, hits: r.enemyStick.kick1.hits, damage: r.enemyStick.kick1.damage }, dmg: { host: 72, near: 72, far: 0 }, cooldown: r.enemyStick.cdKick.reason, secondKick: r.enemyStick.kick2 },
    wall: r.wall,
    perfect: r.perfect,
    empty: r.empty,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0117 冰弦弓插箭检查通过");
} finally {
  await browser?.close();
  server.kill();
}
