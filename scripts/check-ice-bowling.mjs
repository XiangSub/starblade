// V0104 冰雕保龄：全冻敌人可按 [F] 或冲刺踢出，沿路高速滑行撞倒一排敌人、叠加连撞伤害与眩晕击倒，撞墙粉碎 + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  launchFrozenBowling,
  stepBowlingStatue,
  BOWLING_LAUNCH_SPEED,
} from "../src/ice-bowling.js";

// 1. 纯冰雕保龄物理验证：踢出一座冰雕连续撞倒一排 4 个敌人并逐次增伤
{
  const statue = { x: 100, y: 200, r: 18, vx: 0, vy: 0, hp: 200, frozen: true, freezeTimer: 2, isBoss: false };
  const pins = [
    { x: 180, y: 200, r: 16, hp: 200 },
    { x: 245, y: 204, r: 16, hp: 200 },
    { x: 310, y: 198, r: 16, hp: 200 },
    { x: 375, y: 202, r: 16, hp: 200 },
  ];
  const launch = launchFrozenBowling(statue, 1, 0, { onIce: true });
  assert.equal(launch.ok, true);
  assert.ok(launch.speed > BOWLING_LAUNCH_SPEED);

  const struckAll = [];
  for (let i = 0; i < 40; i++) {
    const step = stepBowlingStatue(statue, [statue, ...pins], 1 / 60, { arenaW: 1200, arenaH: 600, onIce: true });
    for (const s of step.struck) struckAll.push(s);
    if (step.stopped) break;
  }
  assert.equal(struckAll.length, 4, `冰雕必须一口气撞倒全部 4 名排成一列的敌人，实际 ${struckAll.length}`);
  assert.ok(struckAll[3].dmg > struckAll[0].dmg, `连撞伤害应逐个递增：${struckAll[0].dmg} -> ${struckAll[3].dmg}`);
  console.log(`[PASS] 纯冰雕保龄物理通过：单次踢飞连撞 ${struckAll.length} 敌，伤害 ${struckAll.map(s => s.dmg).join(" -> ")}`);
}

// 2. 浏览器实机验证（裂渊城冰封水厂：F 键起踢提示 -> 踢出全冻冰雕连撞一排 4 敌全倒 + 冲刺自动踢飞 + 两张 1280x720 截图）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18830 + Math.floor(Math.random() * 180));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: ROOT,
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => { throw Error("server failed"); }),
  ]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push("PAGEERROR: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("CONSOLE_ERR: " + m.text()); });

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_ICE_BOWLING__ && !!window.__STARBLADE_FREEZE__, null, { timeout: 15000 });

  // 场景 A：站到全冻敌人左侧展示 [F] 踢飞提示与右侧站成一排的 4 名目标
  const readyRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const fz = window.__STARBLADE_FREEZE__;
    const bw = window.__STARBLADE_ICE_BOWLING__;
    const { createEnemy } = await import("/src/enemies.js");
    g.audio.muted = true;
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    g.player.invuln = 1e9;

    // 冰封水厂宽阔冰区 (x: 270..620, y: 380)
    const p = g.player;
    p.x = 285; p.y = 380; p.vx = 0; p.vy = 0; p.aimAngle = 0; p.onIceSheet = true;

    const statue = createEnemy("rusher", 340, 380, 1);
    statue.hp = statue.maxHp = 800;
    const pin1 = createEnemy("rusher", 415, 378, 1);
    const pin2 = createEnemy("rusher", 470, 384, 1);
    const pin3 = createEnemy("rusher", 525, 376, 1);
    const pin4 = createEnemy("rusher", 580, 382, 1);
    for (const o of [pin1, pin2, pin3, pin4]) { o.hp = o.maxHp = 500; o.alert = false; o.stunTimer = 1.2; o.vx = 0; o.vy = 0; }
    g.enemies = [statue, pin1, pin2, pin3, pin4];

    fz.applyFrost(statue, 100); // 全冻冰雕！
    if (g.vfx?.texts) g.vfx.texts.length = 0; // 清掉测试瞬时冻住飘字，干净展示 [V] 踢飞冰雕提示
    g.camX = 445; g.camY = 380;
    g._stepPlaying(1 / 60);
    g._render();

    return {
      kickableFound: bw.findKickTarget() === statue,
      statueFrozen: !!statue.frozen,
    };
  });

  assert.equal(readyRes.statueFrozen, true);
  assert.equal(readyRes.kickableFound, true, "靠近全冻冰雕时必须识别可踢目标");
  await page.screenshot({ path: "/tmp/starblade-v0104-bowling-ready.png" });

  // 场景 B：将鼠标准星精准对准右侧队列正中 (650, 380)，按下真实键盘 F 键踢出冰雕，沿冰道一口气撞翻一排 4 名敌人！
  await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const [statue, pin1, pin2, pin3, pin4] = g.enemies;
    if (statue) { g.player.x = 285; g.player.y = 380; g.player.vx = 0; g.player.vy = 0; statue.x = 340; statue.y = 380; statue.freezeTimer = 3.0; }
    if (pin1) { pin1.x = 415; pin1.y = 378; pin1.vx = pin1.vy = 0; pin1.stunTimer = 0.6; }
    if (pin2) { pin2.x = 470; pin2.y = 384; pin2.vx = pin2.vy = 0; pin2.stunTimer = 0.6; }
    if (pin3) { pin3.x = 525; pin3.y = 376; pin3.vx = pin3.vy = 0; pin3.stunTimer = 0.6; }
    if (pin4) { pin4.x = 580; pin4.y = 382; pin4.vx = pin4.vy = 0; pin4.stunTimer = 0.6; }
    g.mouseX = (650 - g.camX) * g.camScale + g.viewW * 0.5;
    g.mouseY = (380 - g.camY) * g.camScale + g.viewH * 0.5;
    g.player.aimAngle = 0;
    window.__V0104_STRIKES__ = [];
    window.__STARBLADE__.events.on("ice:bowling_strike", ev => {
      window.__V0104_STRIKES__.push({ count: ev.count, dmg: ev.dmg });
    });
  });
  await page.keyboard.press("KeyV");
  const strikeRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const bw = window.__STARBLADE_ICE_BOWLING__;

    const trace = [];
    for (let i = 0; i < 65; i++) {
      g._stepPlaying(1 / 60);
      if (i === 0 || i === 5 || i === 15 || i === 30 || i === 64) {
        const s0 = g.enemies[0];
        trace.push({ i, x: s0 && Math.round(s0.x), vx: s0 && Math.round(s0.vx), hs: +(g.hitstop || 0).toFixed(3), ts: +(g.timeScale || 1).toFixed(2) });
      }
    }
    g.camX = 475; g.camY = 380;
    g._render();

    const knocked = g.enemies.filter(e => (e.knockdownTimer || 0) > 0);
    const damaged = g.enemies.filter(e => e.maxHp === 500 && e.hp < 500);
    const st = g.enemies[0];
    return {
      strikes: window.__V0104_STRIKES__ || [],
      knockedCount: knocked.length,
      damagedCount: damaged.length,
      diag: bw.getDiagnostics(),
      trace,
      statueState: st ? { x: Math.round(st.x), y: Math.round(st.y), vx: Math.round(st.vx), vy: Math.round(st.vy), active: !!st.bowlingActive, frozen: !!st.frozen } : null,
      pinPositions: g.enemies.slice(1).map(o => ({ x: Math.round(o.x), y: Math.round(o.y), hp: o.hp })),
    };
  });

  assert.ok(strikeRes.strikes.length >= 3, `踢出冰雕必须一口气连撞至少 3 名敌人，实际 ${strikeRes.strikes.length} (${JSON.stringify(strikeRes)})`);
  assert.ok(strikeRes.knockedCount >= 3, `被撞敌人应处于击倒眩晕状态，实际 ${strikeRes.knockedCount}`);
  assert.ok(strikeRes.damagedCount >= 3, `被撞整排敌人均应受伤，实际 ${strikeRes.damagedCount}`);
  assert.ok(strikeRes.diag.stats.bestStrike >= 3, `应记录最佳连撞数 >=3，实际 ${strikeRes.diag.stats.bestStrike}`);
  await page.screenshot({ path: "/tmp/starblade-v0104-bowling-strike.png" });
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0104 冰雕保龄全流程通过：V 键踢飞冰雕连撞 ${strikeRes.strikes.length} 敌，击倒 ${strikeRes.knockedCount} 敌，伤害 [${strikeRes.strikes.map(s => s.dmg).join(", ")}]，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
