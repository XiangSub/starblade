// V0112 霜鲸锚钩拽检查：右键短按钩敌人拉到面前、钩柱子把自己拉过去、长按/冷却/其他武器不触发、0 报错。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-anchor-hook.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const A = await import("../src/content/anchor.js");
assert.equal(A.ANCHOR_HOOK_RANGE, 300);
assert.deepEqual([A.THROW.back, A.THROW.far], [0.4, 0.8]);
assert.equal(typeof A.performAnchorHook, "function");
assert.equal(typeof A.findAnchorHookTarget, "function");
assert.equal(typeof A.anchor.rightClick, "function");

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14781 + Math.floor(Math.random() * 20));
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
    const { anchor: adef } = await import("/src/content/anchor.js");
    const { createEnemy } = await import("/src/enemies.js");
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const clickRightShort = () => {
      const c = g.canvas, rect = c.getBoundingClientRect();
      c.dispatchEvent(new MouseEvent("mousedown", { button: 2, clientX: rect.left + 900, clientY: rect.top + 300, bubbles: true }));
      window.dispatchEvent(new MouseEvent("mouseup", { button: 2, bubbles: true }));
      for (let i = 0; i < 13; i++) { g.hitstop = 0; g.mouseX = g.viewW / 2 + (g.player.x + 300 - g.camX) * g.camScale; g.mouseY = g.viewH / 2 + (g.player.y - g.camY) * g.camScale; g._stepPlaying(1 / 60); } // 锚拽过去要一小会儿
    };
    g.selectWeapon("anchor");
    g.startRun(true);
    g.enemies = []; g.bullets = []; g.pillars = [];
    const p = g.player;
    p.invuln = 1e9; p.x = g.arenaW * 0.35; p.y = g.arenaH * 0.5; p.aimAngle = 0;
    adef.update(g, 0);
    // 1) 右键短按：钩住敌人拉到面前
    const e = createEnemy("rusher", p.x + 280, p.y, 1, {});
    e.hp = e.maxHp = 500; e.knockImmune = false; e.speed = 0;
    g.enemies = [e];
    p.aimAngle = 0;
    const px0 = p.x, py0 = p.y, ex0 = e.x, ey0 = e.y;
    clickRightShort();
    const enemyHook = {
      last: g.lastAnchorHook ? { ...g.lastAnchorHook } : null,
      enemyX: e.x, enemyY: e.y,
      distToPlayer: Math.hypot(e.x - p.x, e.y - p.y),
      moved: Math.hypot(e.x - ex0, e.y - ey0),
      stun: e.stunTimer,
      playerMoved: Math.hypot(p.x - px0, p.y - py0),
      hookCd: p.anchorState.hookCd,
      hookLog: p.anchorState.hookLog.length,
    };
    // 2) 冷却中再次右键不重复触发
    const exCd = e.x;
    p.aimAngle = 0;
    clickRightShort();
    const cooldownHook = { last: g.lastAnchorHook ? { ...g.lastAnchorHook } : null, enemyX: e.x, unchanged: Math.abs(e.x - exCd) < 0.01 };
    // 冷却结束（用武器 update 推进 0.9s）
    adef.update(g, 0.9);
    // 3) 钩柱子把自己拉过去
    g.enemies = [];
    p.x = g.arenaW * 0.30; p.y = g.arenaH * 0.52; p.vx = p.vy = 0; p.aimAngle = 0;
    g.pillars = [{ x: p.x + 270, y: p.y, r: 30, hitFlash: 0 }]; // 先站好再摆柱子，离得才是 270
    p.anchorState.hookCd = 0;
    const beforePillar = { x: p.x, y: p.y };
    const pillarX = g.pillars[0].x, pillarY = g.pillars[0].y;
    clickRightShort();
    const pillarHook = {
      last: g.lastAnchorHook ? { ...g.lastAnchorHook } : null,
      x: p.x, y: p.y,
      moved: Math.hypot(p.x - beforePillar.x, p.y - beforePillar.y),
      distToPillar: Math.hypot(p.x - pillarX, p.y - pillarY),
      safe: p.safeX === p.x && p.safeY === p.y,
      hookCd: p.anchorState.hookCd,
    };
    // 4) 敌人与柱子同时在线上时，更近的敌人优先
    adef.update(g, 0.9);
    p.x = g.arenaW * 0.30; p.y = g.arenaH * 0.52; p.aimAngle = 0;
    g.pillars = [{ x: p.x + 320, y: p.y, r: 30, hitFlash: 0 }];
    const nearE = createEnemy("rusher", p.x + 160, p.y, 1, {}); nearE.hp = nearE.maxHp = 500; nearE.knockImmune = false; nearE.speed = 0;
    g.enemies = [nearE];
    clickRightShort();
    const priority = g.lastAnchorHook ? { ...g.lastAnchorHook } : null;
    // 5) 超出钩距的敌人：空钩
    adef.update(g, 0.9);
    p.anchorState.hookCd = 0; p.x = g.arenaW * 0.25; p.y = g.arenaH * 0.5; p.aimAngle = 0;
    const farE = createEnemy("rusher", p.x + 560, p.y, 1, {}); farE.hp = farE.maxHp = 500; farE.speed = 0;
    g.enemies = [farE]; g.pillars = [];
    const farX = farE.x;
    clickRightShort();
    const miss = { last: g.lastAnchorHook ? { ...g.lastAnchorHook } : null, farMoved: Math.abs(farE.x - farX), hookCd: p.anchorState.hookCd };
    // 6) 准星上没有人的时候，右键长按（>0.32s）不抛锚
    adef.update(g, 0.9); p.anchorState.hookCd = 0; p.anchorState.plantCd = 99;
    const holdE = createEnemy("rusher", p.x, p.y + 200, 1, {}); holdE.hp = holdE.maxHp = 500; holdE.speed = 0;
    g.enemies = [holdE]; p.aimAngle = 0; // 准星上没有人：按住是下锚，不抛
    g.lastAnchorHook = null;
    const rect = g.canvas.getBoundingClientRect();
    g.canvas.dispatchEvent(new MouseEvent("mousedown", { button: 2, clientX: rect.left + 900, clientY: rect.top + 300, bubbles: true }));
    const parryBuffer = g.buffers.parry;
    await sleep(420);
    window.dispatchEvent(new MouseEvent("mouseup", { button: 2, bubbles: true }));
    const longPress = { lastHook: g.lastAnchorHook, parryBuffer, enemyMoved: Math.abs(holdE.y - (p.y + 200)) };
    // 7) 其他武器右键不触发锚钩
    g.selectWeapon("katana"); g.lastAnchorHook = null;
    const kE = createEnemy("rusher", p.x + 150, p.y, 1, {}); kE.hp = kE.maxHp = 500; kE.speed = 0; g.enemies = [kE];
    const kx = kE.x;
    clickRightShort();
    const otherWeapon = { lastHook: g.lastAnchorHook, enemyMoved: Math.abs(kE.x - kx) };
    // 8) 钩拽视觉与状态清理：回到锚，渲染一帧，推进 update 清掉 hook 视觉
    g.selectWeapon("anchor"); adef.update(g, 0);
    p.anchorState.hookCd = 0; p.aimAngle = 0;
    const visE = createEnemy("rusher", p.x + 220, p.y, 1, {}); visE.hp = visE.maxHp = 500; visE.speed = 0; g.enemies = [visE];
    clickRightShort();
    const hadHookVisual = !!p.anchorState.hook;
    g._render();
    adef.update(g, 0.3);
    const hookVisualCleared = p.anchorState.hook === null;
    return { weapon: p && g.weapon.id, enemyHook, cooldownHook, pillarHook, priority, miss, longPress, otherWeapon, hadHookVisual, hookVisualCleared };
  });
  assert.equal(r.enemyHook.last?.ok, true, "右键短按未触发锚钩");
  assert.equal(r.enemyHook.last?.type, "enemy", "未钩住敌人");
  assert.ok(r.enemyHook.distToPlayer < 90, `敌人未被拉到面前：距离 ${r.enemyHook.distToPlayer}`);
  assert.ok(r.enemyHook.moved > 160, `敌人未被拉动：${r.enemyHook.moved}`);
  assert.ok(r.enemyHook.stun > 0.2, "被钩敌人未硬直");
  assert.ok(r.enemyHook.playerMoved < 0.01, "钩敌人时玩家不应移动");
  assert.ok(r.enemyHook.hookCd > 0.5 && r.enemyHook.hookLog >= 1);
  assert.equal(r.cooldownHook.last?.reason, "cooldown", "冷却期间应拦截钩拽");
  assert.equal(r.cooldownHook.unchanged, true, "冷却期间敌人不应再次被拉");
  assert.equal(r.pillarHook.last?.ok, true, "钩柱子未成功");
  assert.equal(r.pillarHook.last?.type, "pillar");
  assert.ok(r.pillarHook.moved > 150, `钩住柱子没有把自己拉过去：移动 ${r.pillarHook.moved}`);
  assert.ok(r.pillarHook.distToPillar < 80 && r.pillarHook.distToPillar > 25, `拉到柱边距离异常：${r.pillarHook.distToPillar}`);
  assert.equal(r.pillarHook.safe, true, "牵引后未同步安全落点");
  assert.equal(r.priority?.type, "enemy", "更近的敌人应优先于更远柱子");
  assert.equal(r.miss.last?.reason, "no_target", "超出钩距应空钩");
  assert.equal(r.miss.farMoved < 0.01, true, "空钩不应拉扯敌人");
  assert.equal(r.longPress.lastHook, null, "右键长按不应触发钩拽");
  assert.ok(r.longPress.parryBuffer > 0, "右键没有进缓冲");
  assert.equal(r.longPress.enemyMoved < 0.01, true, "右键长按不应拉动敌人");
  assert.equal(r.otherWeapon.lastHook, null, "其他武器右键不应触发霜鲸锚钩拽");
  assert.equal(r.otherWeapon.enemyMoved < 0.01, true);
  assert.equal(r.hadHookVisual, true, "钩拽未保存视觉状态");
  assert.equal(r.hookVisualCleared, true, "钩拽视觉未按时清理");
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    enemyHook: r.enemyHook,
    cooldown: r.cooldownHook,
    pillarHook: r.pillarHook,
    priority: r.priority?.type,
    miss: r.miss.last?.reason,
    longPress: { hook: r.longPress.lastHook, parryBuffer: r.longPress.parryBuffer },
    otherWeapon: r.otherWeapon.lastHook,
    hookVisual: { set: r.hadHookVisual, cleared: r.hookVisualCleared },
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0112 霜鲸锚钩拽检查通过");
} finally {
  await browser?.close();
  server.kill();
}
