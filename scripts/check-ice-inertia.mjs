// V0102 冰面惯性：冰上起步慢、刹车滑、冲刺距离 +40%、滑行中出刀带动量伤害 + 双 1280x720 实机截图验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  stepPlayerVelocity,
  computeIceMomentumDamageMult,
  ICE_DASH_DISTANCE_MULT,
} from "../src/ice-inertia.js";

// 1. 纯物理公式校验：起步慢 + 刹车滑 + 动量增伤
{
  let gVx = 0, iVx = 0;
  for (let i = 0; i < 9; i++) { // 0.15s 起步加速
    gVx = stepPlayerVelocity(gVx, 0, 340, 0, 1 / 60, false).vx;
    iVx = stepPlayerVelocity(iVx, 0, 340, 0, 1 / 60, true).vx;
  }
  assert.ok(iVx < gVx * 0.58, `冰面 0.15s 起步应显著慢于平地：ice=${iVx.toFixed(1)}, ground=${gVx.toFixed(1)}`);

  let gDist = 0, iDist = 0, gv = 340, iv = 340;
  for (let i = 0; i < 90; i++) { // 1.5s 松手刹车滑行距离
    gv = stepPlayerVelocity(gv, 0, 0, 0, 1 / 60, false).vx;
    iv = stepPlayerVelocity(iv, 0, 0, 0, 1 / 60, true).vx;
    gDist += gv / 60;
    iDist += iv / 60;
  }
  assert.ok(iDist > gDist * 4.0, `冰面刹车滑距应远超平地：ice=${iDist.toFixed(1)}px vs ground=${gDist.toFixed(1)}px`);

  assert.equal(computeIceMomentumDamageMult(0, true), 1.0);
  assert.equal(computeIceMomentumDamageMult(340, false, 0), 1.0);
  const mSlide = computeIceMomentumDamageMult(320, true);
  const mFast = computeIceMomentumDamageMult(520, true);
  assert.ok(mSlide >= 1.35 && mFast > mSlide && mFast <= 1.65, `冰滑动量增伤应随滑速单调递增：${mSlide} -> ${mFast}`);
  assert.equal(ICE_DASH_DISTANCE_MULT, 1.4);
  console.log(`[PASS] 纯冰面物理通过：起步 ${iVx.toFixed(0)} vs ${gVx.toFixed(0)} px/s，刹车滑距 ${iDist.toFixed(0)} vs ${gDist.toFixed(0)} px，动量增伤 ${mSlide}x -> ${mFast}x`);
}

// 2. 浏览器实机验证（裂渊城冰封水厂实测起步、刹车、+40% 冲刺距离、滑行出刀动量伤与两张截图）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18770 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_ICE_INERTIA__, null, { timeout: 15000 });

  // 进入裂渊城：先在雨港平地测基线，再到冰封水厂冰面测冰上起步/刹车/+40%冲刺/滑行动量刀
  const res = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const ii = window.__STARBLADE_ICE_INERTIA__;
    g.audio.muted = true;
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    g.player.invuln = 1e9;
    g.enemies.length = 0;

    // A) 平地基线（雨港街道 x=900, y=1700）
    const p = g.player;
    p.x = 900; p.y = 1700; p.vx = 0; p.vy = 0; p.onIceSheet = false;
    g.keys.clear();
    g.keys.add("KeyD");
    for (let i = 0; i < 9; i++) g._stepPlaying(1 / 60);
    const groundStartSpd = p.vx;
    for (let i = 0; i < 20; i++) g._stepPlaying(1 / 60);
    g.keys.clear();
    const gx0 = p.x;
    for (let i = 0; i < 45; i++) g._stepPlaying(1 / 60);
    const groundBrakeDist = p.x - gx0;

    // 平地冲刺距离（按住 KeyD 向右冲刺）
    p.x = 900; p.y = 1700; p.vx = 0; p.vy = 0; p.dashes = p.maxDashes; p.dashTimer = 0;
    g.keys.clear(); g.keys.add("KeyD");
    const gDashStart = p.x;
    g._tryDash();
    for (let i = 0; i < 18; i++) {
      const wasDashing = p.dashTimer > 0;
      g._stepPlaying(1 / 60);
      if (wasDashing && p.dashTimer <= 0) break;
    }
    const groundDashDist = p.x - gDashStart;
    g.keys.clear();

    // B) 冰封水厂镜面冰区 (ICE_SHEETS[0]: x=255..635, y=245..515)
    p.x = 285; p.y = 380; p.vx = 0; p.vy = 0; p.dashes = p.maxDashes; p.dashTimer = 0;
    g.camX = 430; g.camY = 380;
    g._stepPlaying(1 / 60); // 检测进入冰面
    const onIceNow = !!p.onIceSheet;

    g.keys.add("KeyD");
    for (let i = 0; i < 9; i++) g._stepPlaying(1 / 60);
    const iceStartSpd = p.vx;

    // 继续蓄速后松手测刹车滑距
    for (let i = 0; i < 45; i++) g._stepPlaying(1 / 60);
    g.keys.clear();
    const ix0 = p.x;
    for (let i = 0; i < 45; i++) g._stepPlaying(1 / 60);
    const iceBrakeDist = p.x - ix0;

    // 冰面冲刺距离 (+40%，按住 KeyD 向右冲刺穿越开阔冰面)
    p.x = 275; p.y = 380; p.vx = 0; p.vy = 0; p.dashes = p.maxDashes; p.dashTimer = 0;
    g._stepPlaying(1 / 60);
    g.keys.clear(); g.keys.add("KeyD");
    const iDashStart = p.x;
    g._tryDash();
    let dashFrames = 0;
    for (let i = 0; i < 30; i++) {
      const wasDashing = p.dashTimer > 0;
      g._stepPlaying(1 / 60);
      dashFrames++;
      if (wasDashing && p.dashTimer <= 0) break;
    }
    const iceDashDist = p.x - iDashStart;
    g.keys.clear();
    const postDashGlideSpd = Math.hypot(p.vx, p.vy);

    // 拍第 1 张截图：刚结束冰面长冲刺、脚下双刃刻痕 + 滑刃蓄势胶囊
    g.camX = p.x; g.camY = p.y;
    g._render();

    return {
      onIceNow,
      groundStartSpd: +groundStartSpd.toFixed(1),
      iceStartSpd: +iceStartSpd.toFixed(1),
      groundBrakeDist: +groundBrakeDist.toFixed(1),
      iceBrakeDist: +iceBrakeDist.toFixed(1),
      groundDashDist: +groundDashDist.toFixed(1),
      iceDashDist: +iceDashDist.toFixed(1),
      dashRatio: +(iceDashDist / Math.max(1, groundDashDist)).toFixed(2),
      postDashGlideSpd: +postDashGlideSpd.toFixed(1),
      dashFrames,
      trackCount: ii.getDiagnostics().trackCount,
    };
  });

  assert.equal(res.onIceNow, true, "进入冰封水厂冰区必须识别为冰面");
  assert.ok(res.iceStartSpd < res.groundStartSpd * 0.65, `冰上起步应明显慢于平地：${res.iceStartSpd} vs ${res.groundStartSpd}`);
  assert.ok(res.iceBrakeDist > res.groundBrakeDist * 3.0, `冰上刹车滑距应远超平地：${res.iceBrakeDist} vs ${res.groundBrakeDist}`);
  assert.ok(res.dashRatio >= 1.33 && res.dashRatio <= 1.48, `冰面冲刺距离应约为平地 1.40 倍，实际 ${res.dashRatio}x (${res.iceDashDist} vs ${res.groundDashDist})`);
  assert.ok(res.postDashGlideSpd >= 400, `冰上冲刺结束应衔接高速滑行，实际 ${res.postDashGlideSpd}`);
  assert.ok(res.trackCount >= 4, `冰面滑行应刻出双刃滑痕，实际 ${res.trackCount}`);
  await page.screenshot({ path: "/tmp/starblade-v0102-ice-glide.png" });

  // C) 滑行中出刀带动量伤害实测（对比静止出刀 vs 高速冰滑出刀真实伤害）
  const slashRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const ii = window.__STARBLADE_ICE_INERTIA__;
    const { createEnemy } = await import("/src/enemies.js");
    const p = g.player;
    // 禁用随机暴击确保对比纯伤害稳定性
    p.critChance = 0;

    // 先空挥一刀排掉太刀起手居合加成，确保两次对比同口径基伤
    p.x = 390; p.y = 380; p.vx = 0; p.vy = 0; p.aimAngle = 0; p.slashCd = 0;
    g._trySlash();
    p.comboStep = 0; p.comboReset = 0; p.slashCd = 0;
    if (p.sheathe) Object.assign(p.sheathe, { phase: "drawn", stow: 0, firstDrawReady: false, firstDrawGrace: 0 }); // 首刀加成也排掉

    // 1) 静止出刀
    const dummy1 = createEnemy("rusher", 450, 380, 1);
    dummy1.hp = 5000; dummy1.maxHp = 5000; dummy1.knockImmune = true;
    g.enemies = [dummy1];
    p.x = 390; p.y = 380; p.vx = 0; p.vy = 0; p.aimAngle = 0; p.comboStep = 0; p.comboReset = 0; p.slashCd = 0;
    g._trySlash();
    const standDmg = 5000 - dummy1.hp;

    // 2) 高速滑行出刀 (vx = 480 px/s)
    const dummy2 = createEnemy("rusher", 460, 380, 1);
    dummy2.hp = 5000; dummy2.maxHp = 5000; dummy2.knockImmune = true;
    g.enemies = [dummy2];
    p.x = 395; p.y = 380; p.vx = 480; p.vy = 0; p.onIceSheet = true; p.aimAngle = 0; p.comboStep = 0; p.comboReset = 0; p.slashCd = 0;
    g._trySlash();
    const slideDmg = 5000 - dummy2.hp;

    g.camX = 430; g.camY = 380;
    g._stepPlaying(1 / 60);
    g._render();
    return {
      standDmg,
      slideDmg,
      ratio: +(slideDmg / Math.max(1, standDmg)).toFixed(2),
      lastSlash: ii.getDiagnostics().lastMomentumSlash,
    };
  });

  assert.ok(slashRes.slideDmg > slashRes.standDmg * 1.35, `高速冰滑出刀应触发显著动量增伤：slide=${slashRes.slideDmg} vs stand=${slashRes.standDmg} (${slashRes.ratio}x)`);
  assert.ok(slashRes.lastSlash && slashRes.lastSlash.pct >= 45, `应记录高额冰滑动量百分比：${JSON.stringify(slashRes.lastSlash)}`);
  await page.screenshot({ path: "/tmp/starblade-v0102-ice-momentum-slash.png" });
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0102 冰面惯性全流程通过：起步 ${res.iceStartSpd}/${res.groundStartSpd}，刹车滑距 ${res.iceBrakeDist}/${res.groundBrakeDist}px，冲刺 ${res.dashRatio}x (+40%)，滑行刀伤 ${slashRes.slideDmg}/${slashRes.standDmg} (${slashRes.ratio}x)，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
