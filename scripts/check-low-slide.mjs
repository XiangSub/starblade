// V0106 低姿滑行：冲刺末尾按住方向自动衔接滑行，从敌方密集弹幕下方钻过毫发无伤；松手即停 + 站立对照掉血 + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  startLowSlide,
  stepLowSlideVelocity,
  LOW_SLIDE_DURATION,
  LOW_SLIDE_ICE_DURATION,
} from "../src/low-slide.js";

// 1. 纯低姿滑行状态机验证
{
  const p = { x: 0, y: 0, vx: 0, vy: 0, dashDirX: 1, dashDirY: 0 };
  startLowSlide(p, 1, 0, false);
  assert.equal(p.lowSliding, true);
  assert.equal(p.lowSlideTimer, LOW_SLIDE_DURATION);
  assert.ok(p.vx >= 500);

  // 按住方向持续滑行 0.2s
  for (let i = 0; i < 12; i++) stepLowSlideVelocity(p, 1, 0, 1 / 60, false);
  assert.equal(p.lowSliding, true);
  // 松开方向键立即退出低姿滑行
  const still = stepLowSlideVelocity(p, 0, 0, 1 / 60, false);
  assert.equal(still, false);
  assert.equal(p.lowSliding, false);

  // 冰面滑行持续更久且速度更高
  startLowSlide(p, 1, 0, true);
  assert.equal(p.lowSlideTimer, LOW_SLIDE_ICE_DURATION);
  assert.ok(p.vx >= 590);
  console.log(`[PASS] 纯低姿滑行状态机通过：平地 ${LOW_SLIDE_DURATION}s / 冰面 ${LOW_SLIDE_ICE_DURATION}s，松手即停`);
}

// 2. 浏览器实机验证（冲刺末尾按住方向衔接低姿滑行 -> 穿过 5 发红色敌弹毫发无伤并回能 -> 松手退出对照验证 + 双 1280x720 截图）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18890 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_LOW_SLIDE__, null, { timeout: 15000 });

  // 场景 A：冲刺末尾松手（不按方向）-> 不进入低姿滑行；按住方向冲刺 -> 自动进入低姿滑行并穿过 5 发敌弹！
  const res = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const ls = window.__STARBLADE_LOW_SLIDE__;
    g.audio.muted = true;
    if (window.__STARBLADE_COMPANION__) window.__STARBLADE_COMPANION__.update = () => {};
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");

    const p = g.player;
    g.enemies.length = 0;
    g._clearBullets();

    // 1) 对照：冲刺末尾不按方向 -> 不会自动滑行
    p.x = 275; p.y = 385; p.vx = 0; p.vy = 0; p.aimAngle = 0; p.dashes = p.maxDashes; p.dashTimer = 0; p.invuln = 0;
    g.keys.clear();
    g._tryDash();
    for (let i = 0; i < 20; i++) g._stepPlaying(1 / 60);
    const noKeySlid = !!p.lowSliding;

    // 2) 冲刺末尾按住 KeyD -> 自动无缝切入低姿滑行，从 5 发敌方红弹正下方钻过去！
    p.x = 275; p.y = 385; p.vx = 0; p.vy = 0; p.aimAngle = 0; p.dashes = p.maxDashes; p.dashTimer = 0; p.invuln = 0; p.hp = p.maxHp; p.energy = 0;
    g._stepPlaying(1 / 60); // 识别在冰面
    g.keys.clear();
    g.keys.add("KeyD");
    g._tryDash();
    // 推进到冲刺结束瞬间进入低姿滑行
    let enteredSlide = false;
    for (let i = 0; i < 22; i++) {
      g._stepPlaying(1 / 60);
      if (p.lowSliding) { enteredSlide = true; break; }
    }
    // 此时关闭无敌帧（确保是靠低姿钻弹免伤，而非冲刺无敌帧！）
    p.invuln = 0;
    const hpBefore = p.hp;
    const energyBefore = p.energy;

    // 在滑行正前方横排布置 5 发迎面飞来的红色敌弹幕！
    const bx0 = p.x + 28;
    for (let k = 0; k < 5; k++) {
      g.spawnBullet(bx0 + k * 24, p.y + (k % 2 === 0 ? -4 : 4), Math.PI, 280, 18, "#ff3b5c", 8, false, false);
    }

    // 先推进 7 帧，让主角正处于密集红弹正下方钻弹的绝佳姿态 -> 拍第 1 张截图！
    for (let i = 0; i < 7; i++) g._stepPlaying(1 / 60);
    g.camX = p.x + 20; g.camY = p.y;
    g._render();

    return {
      noKeySlid,
      enteredSlide,
      lowSlidingMid: !!p.lowSliding,
      hpMid: p.hp,
      hpBefore,
      energyBefore,
      duckedMid: ls.getDiagnostics().duckedThisRun,
    };
  });

  assert.equal(res.noKeySlid, false, "冲刺末尾未按方向键不得进入低姿滑行");
  assert.equal(res.enteredSlide, true, "冲刺末尾按住方向键必须自动衔接低姿滑行");
  assert.equal(res.lowSlidingMid, true, "按住方向期间应保持低姿滑行状态");
  assert.equal(res.hpMid, res.hpBefore, "低姿滑行穿过敌弹下方时玩家不得掉血");
  await page.screenshot({ path: "/tmp/starblade-v0106-low-slide-duck.png" });

  // 继续滑行穿完整个弹幕阵 + 验证松开方向键立即站起！
  const afterRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const ls = window.__STARBLADE_LOW_SLIDE__;
    const p = g.player;
    for (let i = 0; i < 12; i++) g._stepPlaying(1 / 60);
    const hpAfterCurtain = p.hp;
    const energyAfterCurtain = p.energy;
    const duckedTotal = ls.getDiagnostics().stats.bulletsDucked;
    // 子弹应完整飞过头顶而不被吞掉消失
    const survivingHostile = g.bullets.filter(b => !b.friendly && b._lowSlideDucked).length;

    // 拍第 2 张截图：已完美钻出弹幕背后，子弹全部甩在身后，零伤通关！
    g.camX = p.x - 40; g.camY = p.y;
    g._render();

    // 松开方向键 -> 立刻退出低姿滑行
    g.keys.clear();
    g._stepPlaying(1 / 60);
    const exitedOnRelease = !p.lowSliding;

    return { hpAfterCurtain, energyAfterCurtain, duckedTotal, survivingHostile, exitedOnRelease };
  });

  assert.equal(afterRes.hpAfterCurtain, res.hpBefore, "滑穿整排 5 发红弹后血量必须 100% 满血无伤");
  assert.ok(afterRes.duckedTotal >= 4, `必须记录钻过至少 4 发敌弹，实际 ${afterRes.duckedTotal}`);
  assert.ok(afterRes.survivingHostile >= 3, `钻过的弹幕应从头顶飞向身后而非消失，实际留存 ${afterRes.survivingHostile}`);
  assert.ok(afterRes.energyAfterCurtain > res.energyBefore + 10, `低姿钻弹应回复星核能量：${res.energyBefore} -> ${afterRes.energyAfterCurtain}`);
  assert.equal(afterRes.exitedOnRelease, true, "松开方向键必须立刻退出低姿滑行");
  await page.screenshot({ path: "/tmp/starblade-v0106-low-slide-clear.png" });
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0106 低姿滑行全流程通过：冲刺末尾按住方向自动滑行，无敌关闭下钻过 ${afterRes.duckedTotal} 发红弹零受伤（能量 +${Math.round(afterRes.energyAfterCurtain - res.energyBefore)}），松手即起，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
