// V0118 冰弦弓箭种检查：冰/散/钩/回四种箭种按 T 轮换，各有独立弹道与效果。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-bow-arrows.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const B = await import("../src/content/bow.js");
assert.deepEqual([...B.BOW_ARROW_TYPES], ["ice", "scatter", "hook", "return"]);
assert.deepEqual(B.BOW_ARROW_TYPES.map(id => B.BOW_ARROW_TYPE_NAMES[id]), ["冰箭", "散箭", "钩箭", "回箭"]);
assert.equal(B.BOW_SCATTER_COUNT, 5);
assert.equal(B.BOW_SCATTER_PERFECT_COUNT, 7);
assert.equal(B.BOW_SCATTER_DAMAGE_MULT, 0.5);
assert.equal(B.BOW_RETURN_OUT_TIME, 0.42);
assert.equal(B.BOW_RETURN_CATCH_RADIUS, 36);
assert.equal(typeof B.cycleBowArrowType, "function");
assert.equal(typeof B.bow.onTKey, "function");

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14701 + Math.floor(Math.random() * 20));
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
    const adef = mod.bow;
    const { createEnemy } = await import("/src/enemies.js");
    const { droneStore } = await import("/src/companion.js");
    droneStore.equip("none");
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const waitFor = async (pred, max = 2200) => { const t0 = Date.now(); while (!pred() && Date.now() - t0 < max) await sleep(16); return pred(); };
    const out = {};
    let p;
    const fresh = () => {
      g.selectWeapon("bow");
      g.startRun(true);
      g.enemies = []; g.bullets = []; g.pillars = [];
      p = g.player;
      p.invuln = 1e9; p.x = g.arenaW * 0.35; p.y = g.arenaH * 0.5; p.aimAngle = 0; p.critChance = 0; p.dmgMult = 1;
      adef.update(g, 0);
      return p;
    };
    const mk = (x, y, hp = 5000, knockImmune = true) => { const e = createEnemy("rusher", x, y, 1, {}); e.hp = e.maxHp = hp; e.speed = 0; e.knockImmune = knockImmune; e.armor = false; return e; };
    const pressT = () => window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyT", bubbles: true }));
    const shoot = (drawTime, aim = 0) => {
      p.aimAngle = aim;
      g.weapon.onPrimaryDown(g);
      p.bowState.drawTime = drawTime;
      g.lmbDown = false; g.mouseDown = false;
      return g.weapon.onPrimaryUp(g);
    };

    // 1) T 轮换：冰 → 散 → 钩 → 回 → 冰
    fresh();
    const typeEvents = [];
    g.events.on("bow:type", d => typeEvents.push({ type: d.type, name: d.name }));
    const cycle = [];
    for (let i = 0; i < 5; i++) {
      pressT();
      cycle.push({ state: p.bowState.arrowType, last: g.lastBowType?.type, name: g.lastBowType?.name, switches: p.bowState.typeSwitches, log: p.bowState.typeLog.length, event: typeEvents.at(-1)?.type });
    }
    out.cycle = { defaultType: "ice", cycle, typeEvents };
    // HUD/拉弓渲染覆盖四种箭种
    const hud = [];
    for (const type of mod.BOW_ARROW_TYPES) {
      fresh();
      p.bowState.arrowType = type;
      g.weapon.onPrimaryDown(g);
      p.bowState.drawTime = 0.45;
      g._render();
      const drawing = p.bowState.drawing;
      g.weapon.onPrimaryCancel(g);
      hud.push({ type, drawing, cancelled: !p.bowState.drawing, current: p.bowState.arrowType });
    }
    out.hud = hud;

    // 2) 冰箭：命中附加冰缓
    fresh();
    const iceE = mk(p.x + 150, p.y); g.enemies = [iceE];
    const iceShot = shoot(0.5);
    await waitFor(() => p.bowState.embedded.length >= 1, 1600);
    out.ice = {
      arrowType: iceShot.arrowType, name: iceShot.arrowTypeName, damage: iceShot.damage,
      chill: iceE.chillTimer, hp: iceE.hp, embedded: p.bowState.embedded.length,
      embedType: p.bowState.embedded[0]?.bowType, pierce: iceShot.pierce,
    };

    // 3) 散箭：5/7 支扇形弹道、完美双倍并穿透、实际覆盖多目标
    fresh(); pressT();
    const scNormShot = shoot(0.5);
    const scAngles = scNormShot.shards.map(s => Math.atan2(s.vy, s.vx));
    const scNormal = {
      arrowType: scNormShot.arrowType, count: scNormShot.count, shards: scNormShot.shards.length,
      spreadRad: +(Math.max(...scAngles) - Math.min(...scAngles)).toFixed(3),
      centerAngle: +((Math.max(...scAngles) + Math.min(...scAngles)) / 2).toFixed(3),
      speeds: [...new Set(scNormShot.shards.map(s => Math.round(Math.hypot(s.vx, s.vy))))],
      pierce: scNormShot.shards.map(s => !!s.pierce), perfect: scNormShot.perfect,
      damage: scNormShot.damage, bowTypes: [...new Set(scNormShot.shards.map(s => s.bowType))],
    };
    g.bullets = [];
    fresh(); pressT();
    const scOver = shoot(1.25);
    g.bullets = [];
    const scPerf = shoot(0.85);
    g.bullets = [];
    out.scatter = {
      normal: scNormal,
      over: { count: scOver.count, damage: scOver.damage, speed: scOver.speed, pierce: scOver.shards.every(s => !s.pierce) },
      perfect: { count: scPerf.count, damage: scPerf.damage, speed: scPerf.speed, pierce: scPerf.shards.every(s => !!s.pierce), damageMult: scPerf.damageMult, perfect: scPerf.perfect },
      spreadRatio: +((Math.max(...scPerf.shards.map(s => Math.atan2(s.vy, s.vx))) - Math.min(...scPerf.shards.map(s => Math.atan2(s.vy, s.vx))) > 0.7) ? 1 : 0),
    };
    fresh(); pressT();
    const t1 = mk(p.x + 160, p.y - 42), t2 = mk(p.x + 160, p.y), t3 = mk(p.x + 160, p.y + 42);
    g.enemies = [t1, t2, t3];
    const scHitShot = shoot(0.5);
    await waitFor(() => [t1, t2, t3].filter(e => e.hp < 5000).length >= 2, 1600);
    out.scatter.targets = { hitCount: [t1, t2, t3].filter(e => e.hp < 5000).length, hps: [t1.hp, t2.hp, t3.hp] };

    // 4) 钩箭：命中敌人拖到面前；命中柱子把自己拉过去
    fresh(); pressT(); pressT();
    const hookE = mk(p.x + 330, p.y, 5000, false); g.enemies = [hookE];
    const hookEvents = []; g.events.on("bow:hook", d => { if (d.hook) hookEvents.push(d.hook.targetType); });
    const hookEnemyShot = shoot(0.5);
    await waitFor(() => g.lastBowHook?.targetType === "enemy", 1600);
    const hookEnemy = {
      arrowType: hookEnemyShot.arrowType, hook: g.lastBowHook ? { ...g.lastBowHook } : null,
      enemyDist: +Math.hypot(hookE.x - p.x, hookE.y - p.y).toFixed(1), enemyX: +hookE.x.toFixed(1),
      enemyStun: hookE.stunTimer, enemyChill: hookE.chillTimer,
      embedded: p.bowState.embedded.length, embedType: p.bowState.embedded[0]?.bowType,
      hookPulls: p.bowState.hookPulls, hookLog: p.bowState.hookLog.length,
    };
    fresh(); pressT(); pressT();
    const hookPx = p.x + 230, hookPy = p.y;
    g.pillars = [{ x: hookPx, y: hookPy, r: 30, hitFlash: 0 }];
    const beforeHookX = p.x;
    const hookWallShot = shoot(0.5);
    await waitFor(() => g.lastBowHook?.targetType === "wall", 1600);
    g._render();
    const hookWall = {
      arrowType: hookWallShot.arrowType, hook: g.lastBowHook ? { ...g.lastBowHook } : null,
      moved: +Math.hypot(p.x - beforeHookX, p.y - (g.arenaH * 0.5)).toFixed(1),
      distToPillar: +Math.hypot(p.x - hookPx, p.y - hookPy).toFixed(1),
      safe: p.safeX === p.x && p.safeY === p.y,
      embedded: p.bowState.embedded.length, embedType: p.bowState.embedded[0]?.type,
      hookPulls: p.bowState.hookPulls, events: hookEvents,
    };
    out.hook = { enemy: hookEnemy, wall: hookWall };

    // 5) 回箭：飞出后折返归巢；可命中途中敌人；撞柱折返；不插箭
    fresh(); pressT(); pressT(); pressT();
    const retE = mk(p.x + 190, p.y, 5000, true); g.enemies = [retE];
    const retShot = shoot(0.5);
    const retArrow = retShot.arrow;
    let retMax = 0, retSawReturn = false;
    for (let i = 0; i < 360; i++) {
      const d = Math.hypot(retArrow.x - p.x, retArrow.y - p.y);
      if (d > retMax) retMax = d;
      if (retArrow.bowReturning) retSawReturn = true;
      if (!g.bullets.includes(retArrow)) break;
      await sleep(10);
    }
    out.returnOpen = {
      arrowType: retShot.arrowType, sawReturning: retSawReturn, maxDist: +retMax.toFixed(1),
      caught: g.lastBowReturn ? { ...g.lastBowReturn } : null,
      enemyHp: retE.hp, enemyHitCount: retArrow.bowHits || 0,
      embedded: p.bowState.embedded.length, returnCatches: p.bowState.returnCatches,
      shotHits: g.lastBowShot?.hits ?? retShot.hits, arrowPierce: !!retShot.arrow.pierce,
    };
    fresh(); pressT(); pressT(); pressT();
    const bx = p.x + 230, by = p.y;
    g.pillars = [{ x: bx, y: by, r: 30, hitFlash: 0 }];
    const retPillarShot = shoot(0.5);
    const retPArrow = retPillarShot.arrow;
    let retPMax = 0, retPSaw = false;
    for (let i = 0; i < 360; i++) {
      const d = Math.hypot(retPArrow.x - p.x, retPArrow.y - p.y);
      if (d > retPMax) retPMax = d;
      if (retPArrow.bowReturning) retPSaw = true;
      if (!g.bullets.includes(retPArrow)) break;
      await sleep(10);
    }
    out.returnPillar = {
      sawReturning: retPSaw, maxDist: +retPMax.toFixed(1),
      caught: g.lastBowReturn ? { ...g.lastBowReturn } : null,
      embedded: p.bowState.embedded.length, returnCatches: p.bowState.returnCatches,
      playerSame: Math.abs(p.x - g.arenaW * 0.35) < 2,
      pillarStuckStillThere: g.pillars.length === 1,
    };

    // 6) 换太刀后按 T 不会影响冰弦弓轮换
    fresh();
    const beforeOther = p.bowState.arrowType;
    g.selectWeapon("katana");
    pressT();
    out.otherWeapon = { weapon: g.weapon.id, before: beforeOther, bowTypeAfter: p.bowState?.arrowType };
    // 6) 每种箭都削韧性：平常 1 点，踩准 3 点；散箭几支一起扎中、回箭来回两下、六矢齐到都只算一次；削空就破防
    out.guard = {};
    const elite = () => { fresh(); const e = Object.assign(mk(p.x + 90, p.y), { elite: true, r: 40 }); g.enemies = [e]; return e; };
    for (const type of mod.BOW_ARROW_TYPES) {
      const left = async drawTime => { const e = elite(); p.bowState.arrowType = type; shoot(drawTime); await waitFor(() => e.hp < 5000, 1600); await sleep(700); return e.guard; };
      out.guard[type] = [await left(0.5), await left(0.86)];
    }
    const twice = elite(); for (let i = 0; i < 2; i++) { const hp = twice.hp; shoot(0.86); await waitFor(() => twice.hp < hp, 1600); await sleep(120); } out.guard.broken = twice.breakDuration > 0;
    const volley = elite(); const shaken = new Set(); for (let i = 0; i < 6; i++) mod.bowOnArrowHit(g, { bowType: "counter", bowVolleyId: 7, bowPerfect: true, shaken }, volley); out.guard.volley = volley.guard;
    return out;
  });

  // 1) T 轮换
  assert.equal(r.cycle.defaultType, "ice");
  assert.deepEqual(r.cycle.cycle.map(c => c.state), ["scatter", "hook", "return", "ice", "scatter"], "T 轮换顺序应为冰→散→钩→回");
  assert.deepEqual(r.cycle.cycle.map(c => c.name), ["散箭", "钩箭", "回箭", "冰箭", "散箭"]);
  assert.deepEqual(r.cycle.typeEvents.slice(0, 5).map(e => e.type), ["scatter", "hook", "return", "ice", "scatter"]);
  assert.equal(r.cycle.cycle[3].switches, 4);
  assert.ok(r.hud.every(h => h.drawing && h.cancelled && h.current === h.type), `四种箭种拉弓渲染异常：${JSON.stringify(r.hud)}`);

  // 2) 冰箭
  assert.equal(r.ice.arrowType, "ice");
  assert.equal(r.ice.name, "冰箭");
  assert.ok(r.ice.chill > 0, "冰箭命中未附加冰缓");
  assert.ok(r.ice.hp < 5000);
  assert.equal(r.ice.embedded, 1);
  assert.equal(r.ice.embedType, "ice");
  assert.equal(r.ice.pierce, false);

  // 3) 散箭
  assert.equal(r.scatter.normal.arrowType, "scatter");
  assert.equal(r.scatter.normal.count, 5);
  assert.equal(r.scatter.normal.shards, 5);
  assert.ok(r.scatter.normal.spreadRad > 0.6 && r.scatter.normal.spreadRad < 0.75, `散箭普通扇形角度异常：${r.scatter.normal.spreadRad}`);
  assert.ok(Math.abs(r.scatter.normal.centerAngle) < 0.05, "散箭应以瞄准方向对称居中");
  assert.equal(r.scatter.normal.speeds.length, 1, "散箭齐射速度应一致");
  assert.equal(r.scatter.normal.pierce.every(v => v === false), true, "普通散箭不应穿透");
  assert.deepEqual(r.scatter.normal.bowTypes, ["scatter"]);
  assert.equal(r.scatter.over.count, 5);
  assert.equal(r.scatter.perfect.count, 7, "完美散箭应 7 支");
  assert.equal(r.scatter.perfect.pierce, true, "完美散箭应全部穿透");
  assert.equal(r.scatter.perfect.damage, r.scatter.over.damage * 2, `完美散箭单支伤害应翻倍：${r.scatter.perfect.damage} vs ${r.scatter.over.damage}`);
  assert.ok(r.scatter.perfect.speed > r.scatter.over.speed, "完美散箭应更快");
  assert.equal(r.scatter.spreadRatio, 1, "完美散箭扇面应更宽");
  assert.ok(r.scatter.targets.hitCount >= 2, `散箭未覆盖多个目标：${JSON.stringify(r.scatter.targets)}`);

  // 4) 钩箭
  assert.equal(r.hook.enemy.arrowType, "hook");
  assert.equal(r.hook.enemy.hook?.ok, true);
  assert.equal(r.hook.enemy.hook?.kind, "pull_enemy");
  assert.ok(r.hook.enemy.hook?.pulled > 180, `钩箭未把敌人拖回：${JSON.stringify(r.hook.enemy.hook)}`);
  assert.ok(r.hook.enemy.enemyDist < 110, `钩箭命中后敌人未到面前：${r.hook.enemy.enemyDist}`);
  assert.ok(r.hook.enemy.enemyStun > 0.2 && r.hook.enemy.enemyChill > 0, "钩箭拖拽未附加硬直/冰缓");
  assert.equal(r.hook.enemy.embedded, 1);
  assert.equal(r.hook.enemy.embedType, "hook");
  assert.ok(r.hook.enemy.hookPulls >= 1);
  assert.equal(r.hook.wall.arrowType, "hook");
  assert.equal(r.hook.wall.hook?.ok, true);
  assert.equal(r.hook.wall.hook?.kind, "pull_player");
  assert.equal(r.hook.wall.hook?.wallPull, true, "钩箭撞柱未把玩家拉过去");
  assert.ok(r.hook.wall.hook?.moved > 100, `钩箭撞柱位移不足：${JSON.stringify(r.hook.wall.hook)}`);
  assert.ok(r.hook.wall.distToPillar >= 45, `钩箭拉人落点陷入柱子：${r.hook.wall.distToPillar}`);
  assert.equal(r.hook.wall.safe, true);
  assert.equal(r.hook.wall.embedded, 1);
  assert.equal(r.hook.wall.embedType, "wall");
  assert.ok(r.hook.wall.events.includes("enemy") && r.hook.wall.events.includes("wall"));

  // 5) 回箭
  assert.equal(r.returnOpen.arrowType, "return");
  assert.equal(r.returnOpen.sawReturning, true, "回箭未折返");
  assert.ok(r.returnOpen.maxDist > 240, `回箭飞出距离不足：${r.returnOpen.maxDist}`);
  assert.equal(r.returnOpen.caught?.ok, true, "回箭未归巢");
  assert.equal(r.returnOpen.caught?.type, "bow_return");
  assert.equal(r.returnOpen.returnCatches, 1);
  assert.equal(r.returnOpen.embedded, 0, "回箭不应插箭");
  assert.equal(r.returnOpen.arrowPierce, true);
  assert.ok(r.returnOpen.enemyHp < 5000, "回箭未命中途中敌人");
  assert.ok(r.returnOpen.enemyHitCount >= 2, `回箭去程/回程应命中两次：${r.returnOpen.enemyHitCount}`);
  assert.equal(r.returnOpen.caught?.hits, r.returnOpen.enemyHitCount);
  assert.equal(r.returnPillar.sawReturning, true, "回箭撞柱未折返");
  assert.ok(r.returnPillar.maxDist > 150 && r.returnPillar.maxDist < 300, `回箭撞柱距离异常：${r.returnPillar.maxDist}`);
  assert.equal(r.returnPillar.caught?.ok, true, "回箭撞柱后未归巢");
  assert.equal(r.returnPillar.embedded, 0, "回箭撞柱不应插柱");
  assert.equal(r.returnPillar.returnCatches, 1);
  assert.equal(r.returnPillar.playerSame, true, "回箭不应移动玩家");
  assert.equal(r.returnPillar.pillarStuckStillThere, true);
  // 6) 韧性
  assert.deepEqual(r.guard, { ice: [3, 1], scatter: [3, 1], hook: [3, 1], return: [3, 1], broken: true, volley: 1 }, "箭没有按 1 点、3 点削韧性");
  assert.equal(r.otherWeapon.weapon, "katana");
  assert.equal(r.otherWeapon.bowTypeAfter, "ice", "换武器后按 T 不应轮换冰弦弓箭种");
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    cycle: r.cycle,
    hud: r.hud,
    ice: r.ice,
    scatter: r.scatter,
    hook: r.hook,
    returnOpen: r.returnOpen,
    returnPillar: r.returnPillar,
    otherWeapon: r.otherWeapon,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0118 冰弦弓箭种检查通过");
} finally {
  await browser?.close();
  server.kill();
}
