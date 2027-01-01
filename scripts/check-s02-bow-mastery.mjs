// V0120 冰弦弓精通检查：狙击/游射/陷阱三条路线各改一种操作，各自五步教学、最快用时与路线持久化。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-bow-mastery.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const R = await import("../src/content/bow-routes.js");
const B = await import("../src/content/bow.js");
const PERFECT = B.BOW_BASE_DAMAGE * B.BOW_PERFECT_DAMAGE_MULT, SNIPE = PERFECT * B.BOW_SNIPER_PERFECT_DAMAGE_MULT;
assert.equal(R.BOW_ROUTES.length, 3);
assert.deepEqual(R.BOW_ROUTES.map(r => r.id), ["sniper", "skirmish", "trapper"]);
assert.deepEqual(R.BOW_ROUTES.map(r => r.name), ["狙击", "游射", "陷阱"]);
assert.equal(R.DEFAULT_BOW_ROUTE, null, "冰弦弓默认应为基础手感，避免覆盖 V0116 基础规则");
for (const r of R.BOW_ROUTES) {
  assert.ok(r.tag && r.desc && r.color, `${r.id} 路线说明不完整`);
  const steps = R.BOW_ROUTE_STEPS[r.id];
  assert.ok(Array.isArray(steps) && steps.length === 5, `${r.id} 应有五步教学，实际 ${steps?.length}`);
  assert.equal(new Set(steps.map(s => s.title)).size, 5, `${r.id} 教学标题重复`);
  for (const s of steps) assert.ok(s.title && s.hint && typeof s.setup === "function" && typeof s.check === "function", `${r.id}/${s.id} 步骤定义不完整`);
}
const d0 = { activeRoute: null, bestMs: {}, clears: {}, updatedAt: 0 };
const t1 = R.recordBowRouteTime(d0, "sniper", 4200);
assert.equal(t1.isNewRecord, true); assert.equal(t1.bestMs, 4200);
const t2 = R.recordBowRouteTime(d0, "sniper", 5000);
assert.equal(t2.isNewRecord, false); assert.equal(t2.bestMs, 4200);
const t3 = R.recordBowRouteTime(d0, "sniper", 3900);
assert.equal(t3.isNewRecord, true); assert.equal(t3.bestMs, 3900); assert.equal(t3.prevBestMs, 4200);
assert.equal(B.BOW_SNIPER_PERFECT_DAMAGE_MULT, 1.5);
assert.equal(B.BOW_SNIPER_SPEED_MULT, 1.25);
assert.equal(B.BOW_SKIRMISH_SLIDE_DIST, 84);
assert.equal(B.BOW_TRAP_ARM_TIME, 0.25);
assert.equal(B.BOW_TRAP_TRIGGER_RADIUS, 72);
assert.equal(B.BOW_TRAP_TICK_DAMAGE, 14);

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14681 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_DOJO__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(350);

  // 1) 道场面板：冰弦弓三路线选择
  await page.evaluate(() => window.__STARBLADE__.selectWeapon("bow")); // 道场只列手里这把
  await page.click("#btn-armory");
  await page.waitForTimeout(120);
  await page.evaluate(() => document.getElementById("btn-weapon-dojo")?.scrollIntoView({ block: "center" }));
  await page.click("#btn-weapon-dojo");
  await page.waitForTimeout(150);
  const menu = await page.evaluate(() => {
    const card = document.querySelector('#dojo-grid [data-weapon="bow"]');
    return {
      open: !document.getElementById("weapon-dojo-overlay").classList.contains("hidden"),
      rows: [...card.querySelectorAll("[data-bow-route-row]")].map(el => ({
        id: el.dataset.bowRouteRow, name: el.querySelector(".dojo-route-name")?.textContent,
        select: !!el.querySelector("[data-bow-route-select]"), train: !!el.querySelector("[data-dojo-start-bow-route]"),
        best: el.querySelector(".dojo-route-best")?.textContent,
      })),
      active: card.querySelector("[data-bow-route-select].active")?.dataset.bowRouteSelect || null,
    };
  });
  assert.equal(menu.open, true);
  assert.deepEqual(menu.rows.map(r => r.id), ["sniper", "skirmish", "trapper"]);
  assert.deepEqual(menu.rows.map(r => r.name), ["狙击", "游射", "陷阱"]);
  assert.ok(menu.rows.every(r => r.select && r.train && r.best?.includes("尚未通关")), `路线行内容异常：${JSON.stringify(menu.rows)}`);
  assert.equal(menu.active, null, "默认不应预选精通路线");
  await page.click('[data-bow-route-select="sniper"]');
  await page.waitForTimeout(80);
  const selSniper = await page.evaluate(() => ({
    active: document.querySelector('#dojo-grid [data-weapon="bow"] [data-bow-route-select].active')?.dataset.bowRouteSelect,
    store: window.__STARBLADE_BOW_ROUTES__.getActiveId(),
    saved: JSON.parse(localStorage.getItem("starblade_bow_routes_v1") || "{}").activeRoute,
  }));
  assert.deepEqual(selSniper, { active: "sniper", store: "sniper", saved: "sniper" });

  // 2) 三路线战斗改动 + 三条五步教学
  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, dojo = window.__STARBLADE_DOJO__;
    const mod = await import("/src/content/bow.js");
    const adef = mod.bow, doKick = mod.performBowKick;
    const routes = await import("/src/content/bow-routes.js");
    const store = routes.bowRouteStore;
    const { createEnemy } = await import("/src/enemies.js");
    const { droneStore } = await import("/src/companion.js");
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const waitFor = async (pred, max = 2500) => { const t0 = Date.now(); while (!pred() && Date.now() - t0 < max) await sleep(16); return pred(); };
    droneStore.equip("none");
    document.getElementById("weapon-dojo-overlay")?.classList.add("hidden");
    document.getElementById("armory-overlay")?.classList.add("hidden");
    const out = { routes: {}, tutorials: {} };
    let p;
    const freshBow = route => {
      store.setActive(route);
      g.selectWeapon("bow");
      g.startRun(true);
      g.enemies = []; g.bullets = []; g.pillars = [];
      p = g.player;
      p.invuln = 1e9; p.x = g.arenaW * 0.35; p.y = g.arenaH * 0.5; p.aimAngle = 0; p.critChance = 0; p.dmgMult = 1; g.camX = p.x; g.camY = p.y; // 箭飞到画面边上为止，镜头得在人身上
      g.lastBowRouteOp = null; g.lastBowShot = null; g.lastBowKick = null; g.lastBowTrap = null; g.lastBowSlide = null;
      adef.update(g, 0);
      return p;
    };
    const mk = (x, y, hp = 5000) => { const e = createEnemy("rusher", x, y, 1, {}); e.hp = e.maxHp = hp; e.speed = 0; e.knockImmune = true; e.armor = false; return e; };
    const shoot = (drawTime, aim = 0, type = null) => {
      if (type) p.bowState.arrowType = type;
      p.aimAngle = aim;
      g.weapon.onPrimaryDown(g);
      p.bowState.drawTime = drawTime;
      g.lmbDown = false; g.mouseDown = false;
      return g.weapon.onPrimaryUp(g);
    };

    // 2.1 基础路线：完美箭仍为 2 倍、不狙击/不滑步
    freshBow(null);
    const baseFull = shoot(1.25);
    g.bullets = [];
    const basePerf = shoot(0.85);
    out.routes.base = {
      full: { damage: baseFull.damage, speed: baseFull.speed, route: baseFull.route, sniper: baseFull.sniper },
      perfect: { damage: basePerf.damage, damageMult: basePerf.damageMult, speed: basePerf.speed, route: basePerf.route, sniper: basePerf.sniper, pierce: basePerf.pierce, arrowLife: basePerf.arrow.life },
      active: store.getActiveId(),
    };

    // 2.2 狙击路线：完美箭 3 倍伤害、1.25× 箭速、1.4× 射程，一箭贯穿三敌
    freshBow("sniper");
    const sFull = shoot(1.25);
    g.bullets = [];
    const e1 = mk(p.x + 130, p.y), e2 = mk(p.x + 230, p.y), e3 = mk(p.x + 330, p.y);
    g.enemies = [e1, e2, e3];
    const sniperShot = shoot(0.85);
    const sniperLife = sniperShot.arrow.life; // 刚射出去时记，飞完再看就剩零头了
    const sniperStartHp = [e1.hp, e2.hp, e3.hp];
    await waitFor(() => sniperShot.arrow.hitSet.size >= 3, 2200);
    const sniperOp = g.lastBowRouteOp ? { ...g.lastBowRouteOp } : null;
    const sniper = {
      normalFullDamage: sFull.damage,
      shot: { route: sniperShot.route, sniper: sniperShot.sniper, perfect: sniperShot.perfect, damage: sniperShot.damage, damageMult: sniperShot.damageMult, speed: sniperShot.speed, arrowLife: sniperLife, arrowSniper: sniperShot.arrow.sniper, arrowSpeed: +Math.hypot(sniperShot.arrow.vx, sniperShot.arrow.vy).toFixed(1) },
      hitSet: sniperShot.arrow.hitSet.size, hp: [e1.hp, e2.hp, e3.hp], startHp: sniperStartHp, op: sniperOp,
    };
    // 狙击路线的普通（未拉满）箭不受加成
    freshBow("sniper");
    const sniperLight = shoot(0.5);
    sniper.light = { perfect: sniperLight.perfect, sniper: sniperLight.sniper, damage: sniperLight.damage, speed: sniperLight.speed, damageMult: sniperLight.damageMult };
    // 狙击 + 散箭：完美散箭每支 3× 满弦散箭
    freshBow("sniper");
    const scOver = shoot(1.25, 0, "scatter");
    g.bullets = [];
    const scSniperPerf = shoot(0.85, 0, "scatter");
    sniper.scatter = { overDamage: scOver.damage, perfectDamage: scSniperPerf.damage, count: scSniperPerf.count, speed: scSniperPerf.speed, sniper: scSniperPerf.sniper, pierce: scSniperPerf.shards.every(s => !!s.pierce) };
    g.bullets = [];
    out.routes.sniper = sniper;

    // 2.3 游射路线：放箭自动后撤滑步、刷新冲刺、可连续游射；基础路线无滑步
    freshBow("skirmish");
    p.dashes = 0;
    const startX = p.x, startY = p.y, startDashes = p.dashes, maxDashes = p.maxDashes;
    const skShot1 = shoot(0.5);
    const skNow = {
      route: skShot1.route, skirmish: skShot1.skirmish, skirmishSlide: skShot1.skirmishSlide, slideDistance: skShot1.slideDistance,
      slideActive: !!p.bowState.slide, slides: p.bowState.slides, dashesAfterShot: p.dashes, maxDashes, invulnAfterShot: +p.invuln.toFixed(2),
      op: g.lastBowRouteOp ? { ...g.lastBowRouteOp } : null,
    };
    await waitFor(() => !p.bowState.slide, 1500);
    const slide1 = {
      movedX: +(p.x - startX).toFixed(1), movedY: +(p.y - startY).toFixed(1),
      dist: +Math.hypot(p.x - startX, p.y - startY).toFixed(1),
      slideLog: p.bowState.slideLog.length, lastSlide: g.lastBowSlide ? { ...g.lastBowSlide } : null,
      safe: p.safeX === p.x && p.safeY === p.y, dashes: p.dashes,
    };
    const skShot2 = shoot(0.85);
    await waitFor(() => !p.bowState.slide, 1500);
    const skSecond = { route: skShot2.route, perfect: skShot2.perfect, damage: skShot2.damage, slides: p.bowState.slides, slideLog: p.bowState.slideLog.length, dist2: +Math.hypot(p.x - startX, p.y - startY).toFixed(1) };
    freshBow(null);
    const baseStartX = p.x; p.dashes = 0;
    const baseShot = shoot(0.5);
    await sleep(180);
    const baseNoSlide = { route: baseShot.route, slideActive: !!p.bowState.slide, slides: p.bowState.slides, moved: +(p.x - baseStartX).toFixed(1), dashes: p.dashes };
    out.routes.skirmish = { startDashes, maxDashes, skNow, slide1, skSecond, baseNoSlide };

    // 2.4 陷阱路线：插箭化陷阱，0.25s 后靠近自动引爆 + 冰霜领域持续伤；墙陷阱等敌靠近；踢爆成阵；一箭双雷
    freshBow("trapper");
    const host = mk(p.x + 150, p.y), nearE = mk(p.x + 210, p.y), farE = mk(p.x + 420, p.y);
    g.enemies = [host, nearE, farE];
    const embedEvents = [];
    const offEmbed = g.events.on("bow:embed", d => { if (d.embedded) embedEvents.push({ ...d.embedded }); });
    const trapStart = { host: host.hp, near: nearE.hp, far: farE.hp };
    const trapArrow = shoot(0.5);
    await waitFor(() => !!g.lastBowTrap, 2000);
    offEmbed?.();
    await waitFor(() => p.bowState.trapFields[0]?.ticks >= 1, 1500);
    const trapFields = p.bowState.trapFields.map(f => ({ id: f.id, x: +f.x.toFixed(1), y: +f.y.toFixed(1), radius: f.radius, t: +f.t.toFixed(2), ticks: f.ticks, hits: f.hits, tickDamage: f.tickDamage, trigger: f.trigger }));
    out.routes.trapper = {
      embedEvents: embedEvents.slice(0, 2),
      embed: g.lastBowTrap ? null : null,
      arrowShot: { route: trapArrow.route, trapper: trapArrow.trapper, damage: trapArrow.damage },
      trap: g.lastBowTrap ? { ...g.lastBowTrap } : null,
      hp: { host: host.hp, near: nearE.hp, far: farE.hp }, startHp: trapStart,
      chill: { host: host.chillTimer > 0, near: nearE.chillTimer > 0, far: farE.chillTimer > 0 },
      fields: trapFields, embedded: p.bowState.embedded.length,
      state: { trapsTriggered: p.bowState.trapsTriggered, trapLog: p.bowState.trapLog.length, routeOps: p.bowState.routeOps.length },
      op: g.lastBowRouteOp ? { ...g.lastBowRouteOp } : null,
    };
    g._render();

    // 墙陷阱：敌人靠近才自爆
    freshBow("trapper");
    const wallPx = p.x + 170, wallPy = p.y;
    g.pillars = [{ x: wallPx, y: wallPy, r: 30, hitFlash: 0 }];
    const wallFar = mk(p.x + 460, p.y + 230);
    g.enemies = [wallFar];
    const wallEmbedEvents = [];
    const offW = g.events.on("bow:embed", d => { if (d.embedded) wallEmbedEvents.push({ ...d.embedded }); });
    shoot(0.5);
    await waitFor(() => p.bowState.embedded.length >= 1, 1800);
    offW?.();
    await sleep(420);
    const wallBefore = {
      embedded: p.bowState.embedded.length, armed: !!p.bowState.embedded[0]?.armed,
      trap: !!p.bowState.embedded[0]?.trap, type: p.bowState.embedded[0]?.type,
      radius: p.bowState.embedded[0]?.radius, autoRadius: p.bowState.embedded[0]?.autoRadius,
      triggered: p.bowState.trapsTriggered, embed: wallEmbedEvents[0] ? { ...wallEmbedEvents[0] } : null,
    };
    wallFar.x = p.bowState.embedded[0].x + 52; wallFar.y = p.bowState.embedded[0].y;
    await waitFor(() => !!g.lastBowTrap, 1800);
    out.routes.trapperWall = {
      before: wallBefore,
      trap: g.lastBowTrap ? { ...g.lastBowTrap } : null,
      embeddedAfter: p.bowState.embedded.length, fields: p.bowState.trapFields.length, enemyHp: wallFar.hp,
    };

    // 踢爆成阵
    freshBow("trapper");
    const kE = mk(p.x + 150, p.y); g.enemies = [kE];
    shoot(0.5);
    await waitFor(() => p.bowState.embedded.length >= 1, 1800);
    const kickRec = doKick(g);
    await waitFor(() => p.bowState.trapFields[0]?.ticks >= 1, 1500);
    out.routes.trapperKick = {
      kick: kickRec ? { ok: kickRec.ok, detonated: kickRec.detonated, route: kickRec.route, trapFields: kickRec.trapFields, radius: kickRec.radius, damage: kickRec.damage } : null,
      fields: p.bowState.trapFields.length, embedded: p.bowState.embedded.length,
      trapsTriggered: p.bowState.trapsTriggered, enemyHp: kE.hp,
      op: g.lastBowRouteOp ? { ...g.lastBowRouteOp } : null,
    };

    // 一箭双雷
    freshBow("trapper");
    const d1 = mk(p.x + 130, p.y), d2 = mk(p.x + 250, p.y); g.enemies = [d1, d2];
    shoot(0.85);
    await waitFor(() => p.bowState.trapsTriggered >= 2, 3000);
    await waitFor(() => p.bowState.trapFields[0]?.ticks >= 1, 1500);
    out.routes.trapperDouble = {
      trapsTriggered: p.bowState.trapsTriggered, fields: p.bowState.trapFields.length,
      trapLog: p.bowState.trapLog.length, hps: [d1.hp, d2.hp], embedded: p.bowState.embedded.length,
      triggers: p.bowState.trapLog.map(t => t.trigger),
    };

    // 2.5 三条路线五步教学
    const aimBow = async () => {
      const pl = g.player;
      g.camX = pl.x; g.camY = pl.y;
      const sc = g.camScale || 1;
      g.mouseX = g.viewW * 0.5 + 220 * sc; g.mouseY = g.viewH * 0.5;
      await sleep(32); pl.aimAngle = 0; await sleep(16);
    };
    const shootDojo = async t => {
      const pl = g.player;
      await aimBow();
      const tgt = (dojo.targets || []).find(e => e && e.hp > 0 && g.enemies.includes(e));
      pl.aimAngle = tgt ? Math.atan2(tgt.y - pl.y, tgt.x - pl.x) : 0;
      g.weapon.onPrimaryDown(g);
      pl.bowState.drawTime = t;
      g.lmbDown = false; g.mouseDown = false;
      const s = g.weapon.onPrimaryUp(g);
      await sleep(38);
      return s;
    };
    const snapshotDone = id => {
      const card = document.getElementById("weapon-dojo-card");
      return {
        completed: dojo.completed, routeId: dojo.bowRouteId, stepIndex: dojo.stepIndex,
        steps: dojo.steps.map(s => s.id),
        best: store.getBest(id), clears: store.data.clears[id],
        last: dojo.lastResult ? { ...dojo.lastResult } : null,
        cardText: card?.textContent?.replace(/\s+/g, " ").trim(),
      };
    };
    const closeToMenu = async () => {
      document.getElementById("dojo-menu")?.click();
      await sleep(100);
      document.getElementById("weapon-dojo-overlay")?.classList.add("hidden");
      document.getElementById("armory-overlay")?.classList.add("hidden");
    };

    // 狙击五步
    dojo.startBowRoute("sniper");
    await sleep(90);
    out.tutorials.sniperStart = { routeId: dojo.bowRouteId, active: store.getActiveId(), step: dojo.stepIndex, title: document.querySelector(".dojo-card-title")?.textContent };
    await shootDojo(0.5); await waitFor(() => dojo.stepIndex >= 1, 1200);
    await shootDojo(0.86); await waitFor(() => dojo.stepIndex >= 2, 1200);
    await shootDojo(0.86); await waitFor(() => dojo.stepIndex >= 3, 2500);
    await shootDojo(0.86); await waitFor(() => dojo.stepIndex >= 4, 2500);
    await shootDojo(0.86); await waitFor(() => dojo.completed, 1600);
    out.tutorials.sniperDone = snapshotDone("sniper");
    await closeToMenu();

    // 游射五步
    dojo.startBowRoute("skirmish");
    await sleep(90);
    out.tutorials.skirmishStart = { routeId: dojo.bowRouteId, active: store.getActiveId(), step: dojo.stepIndex, title: document.querySelector(".dojo-card-title")?.textContent };
    await shootDojo(0.5); await waitFor(() => dojo.stepIndex >= 1, 1200);
    await shootDojo(0.5); await waitFor(() => dojo.stepIndex >= 2, 1800);
    await shootDojo(0.5); await waitFor(() => dojo.stepIndex >= 3, 1200);
    await shootDojo(0.5);
    await waitFor(() => { const st = g.player.bowState; return !st?.slide && (st?.slides || 0) >= 1; }, 1500);
    await sleep(40);
    await shootDojo(0.5); await waitFor(() => dojo.stepIndex >= 4, 1800);
    await shootDojo(0.86); await waitFor(() => dojo.completed, 1500);
    out.tutorials.skirmishDone = snapshotDone("skirmish");
    await closeToMenu();

    // 陷阱五步
    dojo.startBowRoute("trapper");
    await sleep(90);
    out.tutorials.trapperStart = { routeId: dojo.bowRouteId, active: store.getActiveId(), step: dojo.stepIndex, title: document.querySelector(".dojo-card-title")?.textContent };
    await shootDojo(0.5); await waitFor(() => dojo.stepIndex >= 1, 1800);
    await shootDojo(0.5); await waitFor(() => dojo.stepIndex >= 2, 2500);
    await shootDojo(0.5); await waitFor(() => dojo.stepIndex >= 3, 2500);
    await shootDojo(0.5);
    let guard = 0;
    while (!(g.player.bowState?.embedded?.length >= 1) && guard++ < 120) await sleep(6);
    g.weapon.rightClick(g);
    await waitFor(() => dojo.stepIndex >= 4, 1800);
    await shootDojo(0.86); await waitFor(() => dojo.completed, 3000);
    out.tutorials.trapperDone = snapshotDone("trapper");
    document.getElementById("dojo-menu")?.click();
    await sleep(150);
    out.final = {
      overlayOpen: !document.getElementById("weapon-dojo-overlay").classList.contains("hidden"),
      bowRouteBests: ["sniper", "skirmish", "trapper"].map(id => document.getElementById(`dojo-bow-route-best-${id}`)?.textContent || ""),
      activeSelect: document.querySelector('#dojo-grid [data-weapon="bow"] [data-bow-route-select].active')?.dataset.bowRouteSelect,
      store: { active: store.getActiveId(), bestMs: { ...store.data.bestMs }, clears: { ...store.data.clears } },
      saved: JSON.parse(localStorage.getItem("starblade_bow_routes_v1") || "{}"),
    };
    return out;
  });

  // 基础断言
  assert.equal(result.routes.base.active, null);
  assert.equal(result.routes.base.perfect.damage, result.routes.base.full.damage * 2, `基础完美箭应 2 倍：${JSON.stringify(result.routes.base)}`);
  assert.equal(result.routes.base.perfect.damageMult, 2);
  assert.equal(result.routes.base.perfect.sniper, false);
  assert.equal(result.routes.base.perfect.route, "base");

  // 狙击断言
  assert.equal(result.routes.sniper.shot.route, "sniper");
  assert.equal(result.routes.sniper.shot.sniper, true, "狙击路线完美箭未标记 sniper");
  assert.equal(result.routes.sniper.shot.perfect, true);
  assert.equal(result.routes.sniper.shot.damageMult, 3, "狙击完美箭倍率应为 3");
  assert.equal(result.routes.sniper.shot.damage, result.routes.sniper.normalFullDamage * 3, `狙击完美箭应为满弦 3 倍伤害：${result.routes.sniper.shot.damage} vs ${result.routes.sniper.normalFullDamage}`);
  assert.ok(result.routes.sniper.shot.speed >= 1512 && result.routes.sniper.shot.speed > result.routes.base.perfect.speed, `狙击箭速未 +25%：${result.routes.sniper.shot.speed}`);
  assert.ok(result.routes.sniper.shot.arrowSpeed >= 1512);
  assert.ok(result.routes.sniper.shot.arrowLife * result.routes.sniper.shot.speed >= result.routes.base.perfect.arrowLife * result.routes.base.perfect.speed * 0.99, "狙击箭射得比普通箭还近"); // 都飞到画面边上为止，狙击箭赢在快和疼
  assert.equal(result.routes.sniper.shot.arrowSniper, true);
  assert.equal(result.routes.sniper.hitSet, 3, "狙击箭应贯穿三敌");
  assert.deepEqual(result.routes.sniper.hp, Array(3).fill(5000 - SNIPE), `狙击箭三敌各扣 ${SNIPE}：${result.routes.sniper.hp}`);
  assert.equal(result.routes.sniper.op?.route, "sniper");
  assert.equal(result.routes.sniper.op?.op, "sniper_shot");
  assert.equal(result.routes.sniper.op?.damage, SNIPE);
  assert.equal(result.routes.sniper.light.perfect, false);
  assert.equal(result.routes.sniper.light.sniper, false, "未拉满不应触发狙击");
  assert.equal(result.routes.sniper.light.damageMult, +B.evaluateBowDraw(0.5).damageMult.toFixed(4), "未拉满狙击伤害倍率不应被额外加成");
  assert.equal(result.routes.sniper.scatter.sniper, true);
  assert.equal(result.routes.sniper.scatter.perfectDamage, result.routes.sniper.scatter.overDamage * 3, "狙击+散箭完美单支应为 3 倍");
  assert.equal(result.routes.sniper.scatter.count, 7);
  assert.equal(result.routes.sniper.scatter.pierce, true);

  // 游射断言
  const sk = result.routes.skirmish;
  assert.equal(sk.startDashes, 0);
  assert.ok(sk.maxDashes >= 1);
  assert.equal(sk.skNow.route, "skirmish");
  assert.equal(sk.skNow.skirmish, true);
  assert.equal(sk.skNow.skirmishSlide, true);
  assert.equal(sk.skNow.slideDistance, 84);
  assert.equal(sk.skNow.slideActive, true, "放箭未开始后撤滑步");
  assert.equal(sk.skNow.slides, 1);
  assert.equal(sk.skNow.dashesAfterShot, sk.maxDashes, "游射放箭未刷新冲刺");
  assert.ok(sk.skNow.invulnAfterShot >= 0.2, "游射滑步未给无敌");
  assert.equal(sk.skNow.op?.route, "skirmish");
  assert.equal(sk.skNow.op?.op, "fire_slide");
  assert.equal(sk.skNow.op?.refreshedDashes, true);
  assert.ok(sk.slide1.movedX < -70, `游射未向后（瞄准反方向）后撤：${sk.slide1.movedX}`);
  assert.ok(sk.slide1.dist >= 78 && sk.slide1.dist <= 90, `游射滑步距离异常：${sk.slide1.dist}`);
  assert.equal(sk.slide1.slideLog, 1);
  assert.equal(sk.slide1.lastSlide?.ok, true);
  assert.equal(sk.slide1.safe, true);
  assert.equal(sk.slide1.dashes, sk.maxDashes);
  assert.equal(sk.skSecond.route, "skirmish");
  assert.equal(sk.skSecond.perfect, true);
  assert.equal(sk.skSecond.damage, PERFECT);
  assert.equal(sk.skSecond.slides, 2, "游射可连续滑步");
  assert.equal(sk.skSecond.slideLog, 2);
  assert.ok(sk.skSecond.dist2 > 150, `连续游射位移不足：${sk.skSecond.dist2}`);
  assert.equal(sk.baseNoSlide.route, "base");
  assert.equal(sk.baseNoSlide.slideActive, false);
  assert.equal(sk.baseNoSlide.slides, 0);
  assert.equal(sk.baseNoSlide.moved, 0);
  assert.equal(sk.baseNoSlide.dashes, 0, "基础路线不应刷新冲刺");

  // 陷阱断言
  const tr = result.routes.trapper;
  assert.equal(tr.arrowShot.route, "trapper");
  assert.equal(tr.arrowShot.trapper, true);
  assert.ok(tr.embedEvents.length >= 1, "陷阱路线未派发 bow:embed");
  assert.equal(tr.embedEvents[0].trap, true, "陷阱路线插箭未标记 trap");
  assert.equal(tr.trap?.ok, true, "冰霜陷阱未自动引爆");
  assert.equal(tr.trap?.type, "bow_trap");
  assert.equal(tr.trap?.trigger, "auto");
  assert.equal(tr.trap?.damage, 36);
  assert.equal(tr.trap?.radius, 116);
  assert.equal(tr.trap?.fieldRadius, 116);
  assert.equal(tr.trap?.fieldDuration, 1.5);
  assert.ok(tr.trap?.hits >= 2, `陷阱爆炸应覆盖宿主与近敌：${JSON.stringify(tr.trap)}`);
  assert.equal(tr.embedded, 0, "自动引爆后插箭未清空");
  assert.equal(tr.chill.host, true); assert.equal(tr.chill.near, true); assert.equal(tr.chill.far, false);
  const hostLoss = tr.startHp.host - tr.hp.host, nearLoss = tr.startHp.near - tr.hp.near;
  assert.ok(hostLoss >= 37 + 36 + 14, `宿主应吃箭伤+爆炸+领域：${hostLoss}`);
  assert.ok(nearLoss >= 36 + 14, `近敌应吃爆炸+领域：${nearLoss}`);
  assert.equal(tr.hp.far, tr.startHp.far, "陷阱不应伤及范围外敌人");
  assert.ok(tr.fields.length >= 1, "陷阱未留下冰霜领域");
  assert.equal(tr.fields[0].radius, 116);
  assert.equal(tr.fields[0].trigger, "auto");
  assert.ok(tr.fields[0].ticks >= 1 && tr.fields[0].tickDamage === 14);
  assert.equal(tr.state.trapsTriggered, 1);
  assert.equal(tr.state.trapLog, 1);
  assert.equal(tr.op?.route, "trapper");
  assert.equal(tr.op?.op, "trap_detonate");
  assert.equal(tr.op?.trigger, "auto");

  // 墙陷阱
  const tw = result.routes.trapperWall;
  assert.equal(tw.before.type, "wall");
  assert.equal(tw.before.trap, true);
  assert.equal(tw.before.radius, 134, "墙陷阱半径应为 134");
  assert.equal(tw.before.autoRadius, 72);
  assert.equal(tw.before.embed?.trap, true);
  assert.equal(tw.before.embedded, 1);
  assert.equal(tw.before.armed, true, "0.25s 后墙陷阱应完成布防");
  assert.equal(tw.before.triggered, 0, "无敌人靠近时墙陷阱不应自爆");
  assert.equal(tw.trap?.ok, true, "敌人靠近后墙陷阱未引爆");
  assert.equal(tw.trap?.trigger, "auto");
  assert.equal(tw.trap?.fieldRadius, 134);
  assert.equal(tw.embeddedAfter, 0);
  assert.ok(tw.fields >= 1);
  assert.ok(tw.enemyHp < 5000, "墙陷阱未伤到靠近的敌人");

  // 踢爆成阵
  const tk = result.routes.trapperKick;
  assert.equal(tk.kick?.ok, true, "陷阱路线踢击失败");
  assert.equal(tk.kick?.detonated, 1);
  assert.equal(tk.kick?.route, "trapper");
  assert.equal(tk.kick?.trapFields, 1, "陷阱路线踢爆未生成冰霜领域");
  assert.equal(tk.kick?.radius, 116);
  assert.equal(tk.fields, 1, "踢爆后未留下冰霜领域");
  assert.equal(tk.embedded, 0);
  assert.equal(tk.trapsTriggered, 0, "提前踢爆不应触发自动引爆计数");
  assert.ok(tk.enemyHp <= 5000 - 36 - 14, `踢爆+领域伤害不足：${tk.enemyHp}`);
  assert.equal(tk.op?.op, "kick_trap");
  assert.equal(tk.op?.trapFields, 1);

  // 一箭双雷
  const td = result.routes.trapperDouble;
  assert.equal(td.trapsTriggered, 2, `完美穿透应种下并引爆 2 枚陷阱：${JSON.stringify(td)}`);
  assert.ok(td.trapLog >= 2);
  assert.ok(td.fields >= 1, "连环引爆后应有冰霜领域");
  assert.ok(td.hps[0] < 5000 && td.hps[1] < 5000, "连环陷阱未伤到两敌");
  assert.equal(td.embedded, 0);

  // 教学断言
  for (const id of ["sniper", "skirmish", "trapper"]) {
    const st = result.tutorials[`${id}Start`];
    const done = result.tutorials[`${id}Done`];
    assert.equal(st?.routeId, id, `${id} 教学未标记路线`);
    assert.equal(st?.active, id, `${id} 教学未切换当前路线`);
    assert.equal(st?.step, 0);
    assert.ok(st?.title?.includes("路线"), `${id} 教学卡未显示路线名：${st?.title}`);
    assert.equal(done?.completed, true, `${id} 五步教学未通关 ${JSON.stringify(result.tutorials)}`);
    assert.equal(done?.stepIndex, 5);
    assert.equal(done?.last?.routeId, id);
    assert.ok(done?.best > 0 && done?.best === done?.last?.bestMs, `${id} 路线未记录最快用时：${JSON.stringify(done)}`);
    assert.ok(done?.clears >= 1);
    assert.ok(done?.cardText?.includes("五步连招通关") && done.cardText.includes("路线"), `${id} 通关卡片异常：${done?.cardText}`);
  }
  assert.equal(result.final.overlayOpen, true);
  assert.ok(result.final.bowRouteBests.every(t => t.includes("最快")), `路线面板未显示三条最快：${result.final.bowRouteBests}`);
  assert.equal(result.final.activeSelect, "trapper");
  assert.ok(result.final.store.bestMs.sniper > 0 && result.final.store.bestMs.skirmish > 0 && result.final.store.bestMs.trapper > 0);
  assert.equal(result.final.store.active, "trapper");
  assert.ok(result.final.saved.bestMs && result.final.saved.bestMs.trapper > 0);

  // 刷新持久化
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_BOW_ROUTES__, null, { timeout: 15000 });
  await page.waitForTimeout(300);
  const persisted = await page.evaluate(() => { const s = window.__STARBLADE_BOW_ROUTES__; return { active: s.getActiveId(), best: { ...s.data.bestMs }, clears: { ...s.data.clears } }; });
  assert.equal(persisted.active, "trapper", "刷新后冰弦弓路线丢失");
  assert.ok(persisted.best.sniper > 0 && persisted.best.skirmish > 0 && persisted.best.trapper > 0, "刷新后路线最快丢失");

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    routes: result.routes,
    tutorials: {
      sniper: result.tutorials.sniperDone, skirmish: result.tutorials.skirmishDone, trapper: result.tutorials.trapperDone,
    },
    final: result.final,
    persisted,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0120 冰弦弓精通检查通过");
} finally {
  await browser?.close();
  server.kill();
}
