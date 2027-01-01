// V0115 霜鲸锚精通检查：重锤/渔网/摆荡三路线各改一种操作，各自五步教学、最快用时与路线持久化。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-anchor-mastery.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const R = await import("../src/content/anchor-routes.js");
const A = await import("../src/content/anchor.js");
assert.equal(R.ANCHOR_ROUTES.length, 3);
assert.deepEqual(R.ANCHOR_ROUTES.map(r => r.id), ["hammer", "net", "swing"]);
assert.deepEqual(R.ANCHOR_ROUTES.map(r => r.name), ["重锤", "渔网", "摆荡"]);
for (const r of R.ANCHOR_ROUTES) {
  assert.ok(r.tag && r.desc && r.color, `${r.id} 路线说明不完整`);
  const steps = R.ANCHOR_ROUTE_STEPS[r.id];
  assert.ok(Array.isArray(steps) && steps.length === 5, `${r.id} 应有五步教学，实际 ${steps?.length}`);
  assert.equal(new Set(steps.map(s => s.title)).size, 5, `${r.id} 教学标题重复`);
  for (const s of steps) assert.ok(s.title && s.hint && typeof s.setup === "function" && typeof s.check === "function", `${r.id}/${s.id} 步骤定义不完整`);
}
const d0 = { activeRoute: "hammer", bestMs: {}, clears: {}, updatedAt: 0 };
const t1 = R.recordAnchorRouteTime(d0, "hammer", 5000);
assert.equal(t1.isNewRecord, true); assert.equal(t1.bestMs, 5000);
const t2 = R.recordAnchorRouteTime(d0, "hammer", 6200);
assert.equal(t2.isNewRecord, false); assert.equal(t2.bestMs, 5000);
const t3 = R.recordAnchorRouteTime(d0, "hammer", 4100);
assert.equal(t3.isNewRecord, true); assert.equal(t3.bestMs, 4100); assert.equal(t3.prevBestMs, 5000);
assert.equal(A.ANCHOR_SWING_DURATION, 0.45); assert.equal(A.ANCHOR_SWING_ARC, 1.9); assert.equal(A.ANCHOR_SWING_HIT_RADIUS, 58); assert.equal(A.ANCHOR_SWING_DAMAGE, 26);

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14731 + Math.floor(Math.random() * 20));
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

  // 1) 道场面板里的三条路线选择与持久化
  await page.evaluate(() => window.__STARBLADE__.selectWeapon("anchor")); // 道场只列手里这把
  await page.click("#btn-armory");
  await page.waitForTimeout(120);
  await page.evaluate(() => document.getElementById("btn-weapon-dojo")?.scrollIntoView({ block: "center" }));
  await page.click("#btn-weapon-dojo");
  await page.waitForTimeout(150);
  const menu = await page.evaluate(() => ({
    open: !document.getElementById("weapon-dojo-overlay").classList.contains("hidden"),
    rows: [...document.querySelectorAll('[data-route-row]')].map(el => ({ id: el.dataset.routeRow, name: el.querySelector(".dojo-route-name")?.textContent, select: !!el.querySelector("[data-anchor-route-select]"), train: !!el.querySelector("[data-dojo-start-route]") })),
    active: document.querySelector("[data-anchor-route-select].active")?.dataset.anchorRouteSelect,
  }));
  assert.equal(menu.open, true);
  assert.deepEqual(menu.rows.map(r => r.id), ["hammer", "net", "swing"]);
  assert.deepEqual(menu.rows.map(r => r.name), ["重锤", "渔网", "摆荡"]);
  assert.ok(menu.rows.every(r => r.select && r.train), "路线行缺少选用/教学按钮");
  assert.equal(menu.active, "hammer", "默认路线应为重锤");
  await page.click('[data-anchor-route-select="net"]');
  await page.waitForTimeout(80);
  const selNet = await page.evaluate(() => ({ active: document.querySelector("[data-anchor-route-select].active")?.dataset.anchorRouteSelect, store: window.__STARBLADE_ANCHOR_ROUTES__.getActiveId(), saved: JSON.parse(localStorage.getItem("starblade_anchor_routes_v1") || "{}").activeRoute }));
  assert.deepEqual(selNet, { active: "net", store: "net", saved: "net" });

  // 2) 三条路线各自修改一项操作 + 三条五步教学
  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const { performAnchorHook } = await import("/src/content/anchor.js");
    const throwAnchor = () => { performAnchorHook(g); if (!g.player.anchorState.swing) for (let i = 0; i < 13; i++) { g.hitstop = 0; g._stepPlaying(1 / 60); } };
    const dojo = window.__STARBLADE_DOJO__;
    const mod = await import("/src/content/anchor.js");
    const adef = mod.anchor;
    const routes = await import("/src/content/anchor-routes.js");
    const store = routes.anchorRouteStore;
    const { createEnemy } = await import("/src/enemies.js");
    const { droneStore } = await import("/src/companion.js");
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const waitFor = async (pred, max = 1800) => { const t0 = Date.now(); while (!pred() && Date.now() - t0 < max) await sleep(20); return pred(); };
    droneStore.equip("none");
    document.getElementById("weapon-dojo-overlay")?.classList.add("hidden");
    document.getElementById("armory-overlay")?.classList.add("hidden");
    const out = { routes: {}, tutorials: {} };
    const startAnchor = route => {
      store.setActive(route);
      g.selectWeapon("anchor");
      g.startRun(true);
      g.enemies = []; g.bullets = []; g.pillars = [];
      const p = g.player;
      p.invuln = 1e9; p.x = g.arenaW * 0.42; p.y = g.arenaH * 0.5; p.aimAngle = 0; p.critChance = 0; p.dmgMult = 1; p.slashCd = 0;
      adef.update(g, 0);
      return p;
    };
    const mk = (x, y, hp = 500) => { const e = createEnemy("rusher", x, y, 1, {}); e.hp = e.maxHp = hp; e.speed = 0; return e; };

    // 2.1 重锤：第 3 段砸变 360° 回旋重锤，击中身后并震晕
    {
      const p = startAnchor("hammer");
      const front = mk(p.x + 85, p.y), behind = mk(p.x - 105, p.y);
      front.knockImmune = true; behind.knockImmune = true; g.enemies = [front, behind];
      p.comboStep = 2; p.comboReset = 0.68; p.slashCd = 0; p.anchorState.stretch = 0;
      const slashes = []; const off = g.events.on("slash", ({ weapon, attack }) => { if (weapon.id === "anchor") slashes.push({ arcMult: attack.arcMult || 1, isHeavy: attack.isHeavy, step: attack.step }); });
      g._trySlash(); off();
      out.routes.hammer = {
        frontHp: front.hp, behindHp: behind.hp, behindStun: behind.stunTimer,
        op: g.lastAnchorRouteOp ? { ...g.lastAnchorRouteOp } : null,
        slash: slashes[0] || null,
      };
    }
    // 2.2 对照：非重锤路线的砸不能打到身后
    {
      const p = startAnchor("net");
      g.lastAnchorRouteOp = null;
      const front = mk(p.x + 85, p.y), behind = mk(p.x - 105, p.y);
      front.knockImmune = true; behind.knockImmune = true; g.enemies = [front, behind];
      p.comboStep = 2; p.comboReset = 0.68; p.slashCd = 0;
      g._trySlash();
      out.routes.normalSlam = { frontHp: front.hp, behindHp: behind.hp, behindStun: behind.stunTimer || 0, op: g.lastAnchorRouteOp };
    }
    // 2.3 渔网：右键短按同时钩住前排 3 敌拉成一排并冰缓
    {
      const p = startAnchor("net");
      const e1 = mk(p.x + 130, p.y), e2 = mk(p.x + 160, p.y + 20), e3 = mk(p.x + 185, p.y - 18), far = mk(p.x + 330, p.y);
      g.enemies = [e1, e2, e3, far];
      p.anchorState.hookCd = 0;
      p.aimAngle = 0;
      throwAnchor();
      const rec = g.lastAnchorHook ? { ...g.lastAnchorHook } : null;
      const ids = [e1, e2, e3];
      out.routes.net = {
        rec: rec ? { ok: rec.ok, type: rec.type, route: rec.route, hooked: rec.hooked, chilled: rec.chilled, victims: rec.victims?.length } : null,
        dists: ids.map(e => +Math.hypot(e.x - p.x, e.y - p.y).toFixed(1)),
        ys: ids.map(e => +e.y.toFixed(1)),
        harmed: ids.map(e => e.hp), farHp: far.hp, farX: +far.x.toFixed(1),
        chilled: ids.map(e => e.chillTimer > 0), stunned: ids.map(e => (e.stunTimer || 0) > 0),
        hookLog: p.anchorState.hookLog.length,
      };
    }
    // 2.4 重锤路线钩敌仍只拉单个
    {
      const p = startAnchor("hammer");
      const e1 = mk(p.x + 130, p.y), e2 = mk(p.x + 150, p.y + 34); g.enemies = [e1, e2];
      p.anchorState.hookCd = 0; p.aimAngle = 0;
      throwAnchor();
      out.routes.hammerHook = { route: g.lastAnchorHook?.route, hooked: g.lastAnchorHook?.hooked ?? null, e1Dist: +Math.hypot(e1.x - p.x, e1.y - p.y).toFixed(1), e2Dist: +Math.hypot(e2.x - p.x, e2.y - p.y).toFixed(1) };
    }
    // 2.5 摆荡：钩柱绕柱弧线摆荡，途中无敌并撞伤弧线上的敌人
    {
      const p = startAnchor("swing");
      const px = p.x + 230, py = p.y, r = 30;
      g.pillars = [{ x: px, y: py, r, hitFlash: 0 }];
      const orbitR = 230, ang = Math.PI + 0.95;
      const enemy = mk(px + Math.cos(ang) * orbitR, py + Math.sin(ang) * orbitR);
      g.enemies = [enemy];
      p.anchorState.hookCd = 0; p.aimAngle = 0;
      throwAnchor();
      const hookRec = g.lastAnchorHook ? { ...g.lastAnchorHook } : null;
      const startX = p.x, startY = p.y;
      await sleep(140);
      const mid = {
        swingActive: !!p.anchorState.swing, invuln: p.invuln, flag: !!p.anchorSwingActive,
        dist: +Math.hypot(p.x - px, p.y - py).toFixed(1),
        angle: +Math.atan2(p.y - py, p.x - px).toFixed(2),
      };
      await sleep(520);
      const sw = g.lastAnchorSwing ? { ...g.lastAnchorSwing } : null;
      out.routes.swing = {
        hook: hookRec ? { ok: hookRec.ok, type: hookRec.type, route: hookRec.route, swing: hookRec.swing, radius: hookRec.radius } : null,
        mid, summary: sw,
        endDist: +Math.hypot(p.x - px, p.y - py).toFixed(1),
        enemyHp: enemy.hp, swingCleared: p.anchorState.swing === null,
        swingLog: p.anchorState.swingLog.length,
      };
    }
    // 2.6 对照：非摆荡路线钩柱是直线拉近
    {
      const p = startAnchor("hammer");
      const px = p.x + 230, py = p.y, r = 30;
      g.pillars = [{ x: px, y: py, r, hitFlash: 0 }];
      p.anchorState.hookCd = 0; p.aimAngle = 0;
      throwAnchor();
      out.routes.straightHook = { type: g.lastAnchorHook?.type, swing: !!g.lastAnchorHook?.swing, distToPillar: +Math.hypot(p.x - px, p.y - py).toFixed(1), moved: +Math.hypot(p.x - (px - 230), p.y - py).toFixed(1) };
    }

    // 2.7 三条路线五步教学
    const slash = async (opts = {}) => {
      const p = g.player; p.slashCd = 0;
      if (opts.hold) { g.mouseDown = true; g.lmbDown = true; }
      g._trySlash();
      if (opts.hold) { g.mouseDown = false; g.lmbDown = false; }
      await sleep(opts.wait ?? 45);
    };
    const aimRight = async () => {
      const p = g.player;
      g.camX = p.x; g.camY = p.y;
      const sc = g.camScale || 1;
      g.mouseX = g.viewW * 0.5 + 220 * sc; g.mouseY = g.viewH * 0.5;
      await sleep(35);
      p.aimAngle = 0;
      await sleep(20);
    };
    const hook = async () => {
      const p = g.player;
      await aimRight();
      p.anchorState.hookCd = 0; p.anchorState.plantCd = 0;
      performAnchorHook(g, { aim: 0 });
      await sleep(55);
    };
    const finish = async routeId => {
      const info = {
        completed: dojo.completed, routeId: dojo.routeId, weaponId: dojo.weaponId,
        steps: dojo.steps.map(s => s.id), stepIndex: dojo.stepIndex,
        last: dojo.lastResult ? { ...dojo.lastResult } : null,
        best: store.getBest(routeId), saved: JSON.parse(localStorage.getItem("starblade_anchor_routes_v1") || "{}"),
        card: document.getElementById("weapon-dojo-card")?.textContent?.replace(/\s+/g, " ").trim(),
      };
      out.tutorials[routeId] = info;
      document.getElementById("dojo-again")?.click();
      await sleep(80);
      // 第二次后直接退出，避免影响下一路线
      dojo.stop(true, true);
      await sleep(80);
    };

    // 重锤五步
    dojo.startAnchorRoute("hammer");
    await sleep(90);
    out.tutorials.hammerStart = { routeId: dojo.routeId, active: store.getActiveId(), step: dojo.stepIndex, title: document.querySelector(".dojo-card-title")?.textContent, cardVisible: !document.getElementById("weapon-dojo-card").classList.contains("hidden") };
    await slash(); await slash(); await slash();
    await waitFor(() => dojo.stepIndex >= 3);
    await slash();
    await waitFor(() => dojo.stepIndex >= 4);
    await slash();
    await waitFor(() => dojo.completed);
    // collect hammer before finish() overwrites via restart; snapshot then finish
    out.tutorials._hammerDone = { completed: dojo.completed, stepIndex: dojo.stepIndex, best: store.getBest("hammer"), last: dojo.lastResult ? { ...dojo.lastResult } : null, card: document.getElementById("weapon-dojo-card")?.textContent?.replace(/\s+/g, " ").trim() };
    document.getElementById("dojo-menu")?.click();
    await sleep(100);
    document.getElementById("weapon-dojo-overlay")?.classList.add("hidden");
    document.getElementById("armory-overlay")?.classList.add("hidden");

    // 渔网五步
    dojo.startAnchorRoute("net");
    await sleep(90);
    out.tutorials.netStart = { routeId: dojo.routeId, active: store.getActiveId(), step: dojo.stepIndex, title: document.querySelector(".dojo-card-title")?.textContent };
    await slash();
    await waitFor(() => dojo.stepIndex >= 1);
    await hook();
    await waitFor(() => dojo.stepIndex >= 2);
    await hook();
    await waitFor(() => dojo.stepIndex >= 3);
    await hook();
    await waitFor(() => dojo.stepIndex >= 4);
    await hook();
    await waitFor(() => dojo.stepIndex >= 5, 500);
    await slash();
    await waitFor(() => dojo.completed);
    out.tutorials._netDone = { completed: dojo.completed, stepIndex: dojo.stepIndex, best: store.getBest("net"), last: dojo.lastResult ? { ...dojo.lastResult } : null, card: document.getElementById("weapon-dojo-card")?.textContent?.replace(/\s+/g, " ").trim() };
    document.getElementById("dojo-menu")?.click();
    await sleep(100);
    document.getElementById("weapon-dojo-overlay")?.classList.add("hidden");
    document.getElementById("armory-overlay")?.classList.add("hidden");

    // 摆荡五步
    dojo.startAnchorRoute("swing");
    await sleep(90);
    out.tutorials.swingStart = { routeId: dojo.routeId, active: store.getActiveId(), step: dojo.stepIndex, title: document.querySelector(".dojo-card-title")?.textContent };
    // 短钩木桩起手，后四步钩柱。每一步都等实际游戏循环推进，不手动加速摆荡。
    for (let index = 0; index < 5; index++) {
      const pl = g.pillars[0];
      if (index && (!pl || pl.x + pl.r > g.arenaW || pl.y - pl.r < 0))
        throw Error("练习柱越界，摆荡第 " + (index + 1) + " 步");
      await hook();
      const passed = await waitFor(() => index < 4 ? dojo.stepIndex === index + 1 : dojo.stepState.swung, 2500);
      if (!passed) throw Error("摆荡教学未推进，第 " + (index + 1) + " 步 " + JSON.stringify(g.lastAnchorHook));
    }
    await slash();
    await waitFor(() => dojo.completed, 2000);
    out.tutorials._swingDone = { completed: dojo.completed, stepIndex: dojo.stepIndex, best: store.getBest("swing"), last: dojo.lastResult ? { ...dojo.lastResult } : null, card: document.getElementById("weapon-dojo-card")?.textContent?.replace(/\s+/g, " ").trim() };
    // 打开路线面板看三条最佳
    document.getElementById("dojo-menu")?.click();
    await sleep(150);
    out.final = {
      overlayOpen: !document.getElementById("weapon-dojo-overlay").classList.contains("hidden"),
      routeBests: ["hammer", "net", "swing"].map(id => document.getElementById(`dojo-route-best-${id}`)?.textContent || ""),
      activeSelect: document.querySelector("[data-anchor-route-select].active")?.dataset.anchorRouteSelect,
      store: { active: store.getActiveId(), bestMs: { ...store.data.bestMs }, clears: { ...store.data.clears } },
      saved: JSON.parse(localStorage.getItem("starblade_anchor_routes_v1") || "{}"),
    };
    return out;
  });

  // 路线操作断言
  assert.equal(result.routes.hammer?.op?.route, "hammer", "重锤路线未记录操作");
  assert.equal(result.routes.hammer?.op?.op, "slam");
  assert.ok(result.routes.hammer?.op?.stunned >= 2, `重锤未震晕前后敌人：${JSON.stringify(result.routes.hammer)}`);
  assert.ok(result.routes.hammer?.op?.arc > 6.2, "重锤不是 360° 全周");
  assert.ok(result.routes.hammer?.slash?.arcMult >= 3, "换刃斩弧未放大到全周");
  assert.equal(result.routes.hammer?.frontHp < 500 && result.routes.hammer?.behindHp < 500, true, "重锤未击中前后敌人");
  assert.ok(result.routes.hammer?.behindStun >= 0.8, "重锤未震晕身后敌人");
  assert.equal(result.routes.normalSlam?.behindHp, 500, "非重锤路线不应打到身后");
  assert.equal(result.routes.normalSlam?.behindStun, 0);
  assert.equal(result.routes.normalSlam?.op, null);

  assert.equal(result.routes.net?.rec?.ok, true, "渔网钩拽未成功");
  assert.equal(result.routes.net?.rec?.route, "net");
  assert.equal(result.routes.net?.rec?.hooked, 3, `渔网应一次钩住 3 敌：${JSON.stringify(result.routes.net)}`);
  assert.equal(result.routes.net?.rec?.chilled, 3, "渔网应冰缓 3 敌");
  assert.ok(result.routes.net?.dists.every(d => d < 115), `渔网未把 3 敌拉到面前：${result.routes.net?.dists}`);
  const ys = result.routes.net?.ys || [];
  assert.ok(Math.max(...ys) - Math.min(...ys) >= 70, `渔网未把敌人拉成一排：${ys}`);
  assert.equal(result.routes.net?.chilled.every(Boolean), true, "渔网目标未进入冰缓");
  assert.equal(result.routes.net?.stunned.every(Boolean), true, "渔网目标未硬直");
  assert.equal(result.routes.net?.farHp, 500, "渔网不应钩到范围外敌人");
  assert.ok(result.routes.net?.farX > 300, "范围外敌人被拉动了");
  assert.equal(result.routes.hammerHook?.route, "hammer");
  assert.equal(result.routes.hammerHook?.hooked, null, "重锤路线钩敌仍是单钩");
  assert.ok(result.routes.hammerHook?.e1Dist < 90 && result.routes.hammerHook?.e2Dist > 120, "重锤路线钩敌应只拉一个");

  assert.equal(result.routes.swing?.hook?.ok, true, "摆荡钩柱未成功");
  assert.equal(result.routes.swing?.hook?.route, "swing");
  assert.equal(result.routes.swing?.hook?.swing, true);
  assert.equal(result.routes.swing?.hook?.type, "pillar");
  assert.equal(result.routes.swing?.mid?.swingActive, true, "摆荡状态未持续");
  assert.equal(result.routes.swing?.mid?.flag, true);
  assert.ok(result.routes.swing?.mid?.invuln > 0.1, "摆荡期间没有无敌保护");
  assert.ok(Math.abs(result.routes.swing.mid.dist - 230) < 3, `摆荡未保持绕柱半径：${result.routes.swing?.mid?.dist}`);
  assert.ok(result.routes.swing?.mid?.angle < -1 || result.routes.swing?.mid?.angle > 2.5, "摆荡角度未变化");
  assert.equal(result.routes.swing?.summary?.route, "swing");
  assert.ok((result.routes.swing?.summary?.hits || 0) >= 1, "摆荡未撞到弧线上的敌人");
  assert.ok(result.routes.swing?.enemyHp < 500, "摆荡未对敌人造成伤害");
  assert.ok(result.routes.swing?.summary?.displacement > 120, "摆荡位移不足");
  assert.ok(result.routes.swing?.summary?.arcLength > 300, "摆荡弧长不足");
  assert.ok(Math.abs(result.routes.swing.endDist - 230) < 3, "摆荡后未落在圆弧上");
  assert.equal(result.routes.swing?.swingCleared, true, "摆荡结束后状态未清理");
  assert.equal(result.routes.straightHook?.type, "pillar");
  assert.equal(result.routes.straightHook?.swing, false, "非摆荡路线不应触发摆荡");
  assert.ok(result.routes.straightHook?.moved > 120 && result.routes.straightHook?.distToPillar < 90, "非摆荡路线钩柱应直线拉近");

  // 教学断言
  for (const id of ["hammer", "net", "swing"]) {
    const st = result.tutorials[`${id}Start`];
    assert.equal(st?.routeId, id, `${id} 路线教学未标记路线`);
    assert.equal(st?.active, id, `${id} 路线教学未切换当前路线`);
    assert.equal(st?.step, 0, `${id} 起始步骤异常 ${JSON.stringify(st)}`);
    assert.ok(st?.title?.includes("路线"), `${id} 教学卡片未显示路线名：${st?.title}`);
    const done = result.tutorials[`_${id}Done`];
    assert.equal(done?.completed, true, `${id} 五步教学未通关 ${JSON.stringify({ done, start: st, net: result.tutorials._netDone, swing: result.tutorials._swingDone })}`);
    assert.equal(done?.stepIndex, 5);
    assert.equal(done?.last?.routeId, id);
    assert.ok(done?.best > 0 && done?.best === done?.last?.bestMs, `${id} 路线未记录最快用时：${JSON.stringify(done)}`);
    assert.ok(done?.card?.includes("五步连招通关") && done.card.includes("路线"), `${id} 通关卡片异常：${done?.card}`);
  }
  assert.equal(result.final.overlayOpen, true, "完成后未回到路线面板");
  assert.ok(result.final.routeBests.every(t => t.includes("最快")), `路线面板未显示三条最快用时：${result.final.routeBests}`);
  assert.equal(result.final.activeSelect, "swing");
  assert.ok(result.final.store.bestMs.hammer > 0 && result.final.store.bestMs.net > 0 && result.final.store.bestMs.swing > 0, "路线最快用时未写入 store");
  assert.equal(result.final.store.clears.hammer >= 1 && result.final.store.clears.net >= 1 && result.final.store.clears.swing >= 1, true);
  assert.ok(result.final.saved.bestMs && result.final.saved.bestMs.swing > 0, "路线数据未写入 localStorage");

  // 3) 刷新持久化
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_ANCHOR_ROUTES__, null, { timeout: 15000 });
  await page.waitForTimeout(300);
  const persisted = await page.evaluate(() => { const s = window.__STARBLADE_ANCHOR_ROUTES__; return { active: s.getActiveId(), best: { ...s.data.bestMs }, clears: { ...s.data.clears } }; });
  assert.equal(persisted.active, "swing", "刷新后当前路线丢失");
  assert.ok(persisted.best.hammer > 0 && persisted.best.net > 0 && persisted.best.swing > 0, "刷新后路线最快用时丢失");

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    routes: { hammer: result.routes.hammer, normalSlam: result.routes.normalSlam, net: result.routes.net, hammerHook: result.routes.hammerHook, swing: result.routes.swing, straightHook: result.routes.straightHook },
    tutorials: { hammer: result.tutorials._hammerDone, net: result.tutorials._netDone, swing: result.tutorials._swingDone },
    final: result.final,
    persisted,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0115 霜鲸锚精通检查通过");
} finally {
  await browser?.close();
  server.kill();
}
