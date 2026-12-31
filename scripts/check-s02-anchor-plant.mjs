// V0113 霜鲸锚下锚检查：长按右键把锚砸进地面，五秒绕锚高速回转拖出冰环（伤敌/冰缓/清弹），短按仍钩拽。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-anchor-plant.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const A = await import("../src/content/anchor.js");
assert.equal(A.ANCHOR_PLANT_DURATION, 5.0);
assert.equal(A.ANCHOR_PLANT_HOLD, 0.45);
assert.equal(A.ANCHOR_PLANT_COOLDOWN, 1.2);
assert.equal(A.ANCHOR_ORBIT_RADIUS, 78);
assert.equal(A.ANCHOR_ORBIT_SPEED, 8.8);
assert.equal(A.ANCHOR_PLANT_RING_RADIUS, 156);
assert.equal(A.ANCHOR_PLANT_DAMAGE, 24);
assert.equal(A.ANCHOR_PLANT_TICK, 0.25);
assert.equal(typeof A.performAnchorPlant, "function");

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14771 + Math.floor(Math.random() * 20));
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
    const anchorMod = await import("/src/content/anchor.js");
    const adef = anchorMod.anchor, doPlant = anchorMod.performAnchorPlant;
    const { createEnemy } = await import("/src/enemies.js");
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const rightDown = () => {
      const c = g.canvas, rect = c.getBoundingClientRect();
      c.dispatchEvent(new MouseEvent("mousedown", { button: 2, clientX: rect.left + 900, clientY: rect.top + 300, bubbles: true }));
    };
    const rightUp = () => window.dispatchEvent(new MouseEvent("mouseup", { button: 2, bubbles: true }));
    const { droneStore } = await import("/src/companion.js");
    droneStore.equip("none");
    g.selectWeapon("anchor");
    g.startRun(true);
    g.enemies = []; g.bullets = []; g.pillars = [];
    const p = g.player;
    p.invuln = 1e9; p.x = g.arenaW * 0.45; p.y = g.arenaH * 0.5; p.aimAngle = 0;
    adef.update(g, 0);
    // 1) 短按（<0.32s）不触发下锚，只走钩拽逻辑（当前无目标 → no_target）
    g.lastAnchorHook = null; rightDown(); await sleep(160); rightUp(); for (let i = 0; i < 40 && !g.lastAnchorHook; i++) await sleep(25); /* 电脑慢的时候一帧要很久，等到出手为止 */
    const shortPress = { plant: !!p.anchorState.plant, lastHook: g.lastAnchorHook ? { ...g.lastAnchorHook } : null };
    // 2) 长按 >0.45s 把锚砸进地面
    g.lastAnchorPlant = null; p.anchorState.hookCd = 0; // 空抛出去的锚先收回来
    const dummy = createEnemy("rusher", p.x, p.y + 120, 1, {}); // 不在准星上，免得先把自己拽过去
    dummy.hp = dummy.maxHp = 100000; dummy.knockImmune = true; dummy.speed = 0;
    g.enemies = [dummy];
    const anchorX = p.x, anchorY = p.y;
    rightDown();
    await sleep(700);
    const plant = p.anchorState.plant;
    const during = {
      active: !!plant,
      lastStart: g.lastAnchorPlant ? { ...g.lastAnchorPlant } : null,
      x: plant?.x, y: plant?.y, radius: plant?.radius, t: plant?.t, max: plant?.max,
      playerDist: plant ? Math.hypot(p.x - plant.x, p.y - plant.y) : -1,
      playerMoved: Math.hypot(p.x - anchorX, p.y - anchorY),
      plantActiveFlag: !!p.anchorPlantActive,
      hookBlocked: (() => { const res = anchorMod.performAnchorHook(g); return res ? res.reason : null; })(),
    };
    // 放一个冰环内敌弹与环外敌弹
    g.bullets = [
      { x: plant.x, y: plant.y + 130, vx: 0, vy: 0, r: 7, dmg: 5, color: "#ff5a5a", friendly: false, life: 99, angle: 0 },
      { x: plant.x + 380, y: plant.y, vx: 0, vy: 0, r: 7, dmg: 5, color: "#ff5a5a", friendly: false, life: 99, angle: 0 },
    ];
    const hpBefore = dummy.hp, angleBefore = plant.angle;
    g._render();
    await sleep(420);
    const afterTick = {
      dummyHp: dummy.hp, dummyChill: dummy.chillTimer, hits: p.anchorState.plant?.hits || 0,
      brokeBullets: p.anchorState.plant?.brokeBullets || 0, bulletsLeft: g.bullets.length,
      angleMoved: Math.abs((p.anchorState.plant?.angle || angleBefore) - angleBefore),
      playerDist: Math.hypot(p.x - p.anchorState.plant.x, p.y - p.anchorState.plant.y),
    };
    rightUp();
    await sleep(60);
    // 3) 推进到 5 秒结束：收锚并结算
    let guard = 0;
    while (p.anchorState.plant && guard++ < 400) adef.update(g, 1 / 60);
    const endInfo = g.lastAnchorPlant ? { ...g.lastAnchorPlant } : null;
    const after = {
      plant: p.anchorState.plant, plantCd: p.anchorState.plantCd, plantLog: p.anchorState.plantLog.length,
      end: endInfo, guard, plantActiveFlag: !!p.anchorPlantActive,
      lastHook: g.lastAnchorHook ? { ...g.lastAnchorHook } : null,
    };
    // 4) 下锚冷却中再次长按不触发
    p.anchorState.plantCd = 1.0;
    const rec2 = doPlant(g);
    // 5) 冷却结束可以再下锚
    adef.update(g, 1.2);
    const rec3 = doPlant(g);
    const replanted = !!p.anchorState.plant;
    // 收尾：清掉第二次下锚状态
    const savedPlant = p.anchorState.plant;
    if (savedPlant) { savedPlant.t = 0.01; adef.update(g, 0.02); }
    // 6) 换太刀后长按右键不会触发下锚
    g.selectWeapon("katana");
    const beforeKatanaPlant = p.anchorState.plant;
    p.anchorState.plantCd = 0; g.lastAnchorPlant = null;
    rightDown(); await sleep(600); rightUp();
    const otherWeapon = { plant: p.anchorState.plant, last: g.lastAnchorPlant };
    // 7) 恢复锚短按仍钩拽（冷却后可钩）
    g.selectWeapon("anchor"); adef.update(g, 0);
    p.anchorState.hookCd = 0; p.anchorState.plantCd = 0; p.anchorState.plant = null;
    p.x = g.arenaW * 0.4; p.y = g.arenaH * 0.5; p.aimAngle = 0;
    const e2 = createEnemy("rusher", p.x + 200, p.y, 1, {}); e2.hp = e2.maxHp = 500; e2.speed = 0; g.enemies = [e2]; g.bullets = [];
    rightDown(); await sleep(80); rightUp(); await sleep(60);
    const shortAfter = g.lastAnchorHook ? { ...g.lastAnchorHook } : null;
    return { shortPress, during, afterTick, hpBefore, after, rec2, rec3, replanted, otherWeapon, shortAfter, e2Near: Math.hypot(e2.x - p.x, e2.y - p.y), anchorX, anchorY };
  });
  assert.equal(r.shortPress.plant, false, "短按右键不应触发下锚");
  assert.equal(r.shortPress.lastHook?.reason, "no_target", "短按仍应走钩拽（无目标为空钩）" + JSON.stringify(r.shortPress));
  assert.equal(r.during.active, true, "长按右键未把锚砸进地面");
  assert.equal(r.during.lastStart?.type, "plant");
  assert.equal(Math.round(r.during.x), Math.round(r.anchorX), "锚应砸在脚下");
  assert.equal(Math.round(r.during.y), Math.round(r.anchorY));
  assert.ok(r.during.t > 3.5 && r.during.t <= 5, `下锚剩余时间异常：${r.during.t}`);
  assert.ok(Math.abs(r.during.playerDist - 78) < 2, `下锚后玩家未在 78px 轨道上：${r.during.playerDist}`);
  assert.equal(r.during.plantActiveFlag, true);
  assert.equal(r.during.hookBlocked, "planted", "下锚期间钩拽应被阻止");
  assert.ok(r.afterTick.hits >= 1, "冰环没有命中敌人");
  assert.ok(r.afterTick.dummyHp < r.hpBefore, `冰环未伤害敌人：${r.hpBefore}→${r.afterTick.dummyHp}`);
  assert.ok(r.afterTick.dummyChill > 0, "冰环未给敌人附加冰缓");
  assert.ok(r.afterTick.brokeBullets >= 1, "冰环未清除范围内敌弹 " + JSON.stringify(r.afterTick));
  assert.equal(r.afterTick.bulletsLeft, 1, "冰环不应清除环外敌弹");
  assert.ok(r.afterTick.angleMoved > 1.5, `下锚回转速度不足：${r.afterTick.angleMoved}`);
  assert.ok(Math.abs(r.afterTick.playerDist - 78) < 2, "回转半径异常");
  assert.equal(r.after.plant, null, "5 秒后未收锚");
  assert.equal(r.after.end?.type, "plant");
  assert.equal(r.after.end?.ok, true);
  assert.equal(r.after.end?.duration, 5);
  assert.ok(r.after.end?.hits >= r.afterTick.hits, "结算命中数缺失");
  assert.ok(r.after.end?.brokeBullets >= 1, "结算清弹数缺失");
  assert.ok(r.after.end?.revolutions > 6.5, `五秒回转圈数不足：${r.after.end?.revolutions}`);
  assert.ok(r.after.plantCd > 0 && r.after.plantLog >= 1, "收锚后冷却/记录缺失");
  assert.equal(r.after.plantActiveFlag, false);
  assert.equal(r.rec2.ok, false); assert.equal(r.rec2.reason, "cooldown", "下锚冷却期间应拦截");
  assert.equal(r.rec3.ok, true, "冷却结束后应可再次下锚");
  assert.equal(r.replanted, true);
  assert.equal(r.otherWeapon.plant, null, "其他兵器长按右键不应下锚");
  assert.equal(r.otherWeapon.last, null);
  assert.equal(r.shortAfter?.ok, true, "下锚后短按右键钩拽失效");
  assert.equal(r.shortAfter?.type, "enemy");
  assert.ok(r.e2Near < 90, "短按钩拽未把敌人拉近");
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    shortPress: { plant: r.shortPress.plant, hook: r.shortPress.lastHook?.reason },
    plant: { x: r.during.x, y: r.during.y, radius: r.during.radius, remaining: +r.during.t.toFixed(2), playerDist: +r.during.playerDist.toFixed(1), hookBlocked: r.during.hookBlocked },
    iceRing: r.afterTick,
    summary: r.after.end,
    cooldown: { againDuringCd: r.rec2, afterCd: r.rec3.ok },
    otherWeapon: r.otherWeapon,
    shortHookAfter: { ok: r.shortAfter?.ok, type: r.shortAfter?.type, enemyDist: +r.e2Near.toFixed(1) },
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0113 霜鲸锚下锚检查通过");
} finally {
  await browser?.close();
  server.kill();
}
