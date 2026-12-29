// V0109 冰镜反弹：子弹打到冰镜面/冰墙按严格反射角弹开 -> 借冰墙打台球拐角击中敌人并增伤 + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  reflectVector,
  tryBounceBulletOffMirror,
  ICE_MIRROR_DMG_MULT_PER_BOUNCE,
} from "../src/ice-mirror.js";

// 1. 纯反射角物理验证（45° 入射水平镜面 -> 严格 -45° 反射！）
{
  const r = reflectVector(300, -300, 0, 1);
  assert.ok(Math.abs(r.vx - 300) < 1e-6 && Math.abs(r.vy - 300) < 1e-6, `45° 入射水平冰镜应精确弹出 (+300,+300)，实际 (${r.vx},${r.vy})`);
  const mirror = { x: 400, y: 250, nx: 0, ny: 1, tx: 1, ty: 0, halfLen: 150, thickness: 14 };
  const b = { x: 398, y: 254, vx: 300, vy: -300, r: 8, dmg: 40, friendly: true, life: 1.0 };
  const res = tryBounceBulletOffMirror(b, mirror, 1 / 60);
  assert.equal(res.bounced, true);
  assert.equal(b.mirrorBounces, 1);
  assert.ok(b.vy > 290 && b.vx > 290, "弹开速度矢量应严格符合入射角=反射角");
  assert.equal(b.dmg, Math.round(40 * ICE_MIRROR_DMG_MULT_PER_BOUNCE), "借冰墙台球反弹必须触发增伤");
  console.log(`[PASS] 纯冰镜反射公式通过：45° 入射 -> 严格 45° 弹出，伤害 40 -> ${b.dmg} (+35%)`);
}

// 2. 浏览器实机验证（裂渊城冰封水厂：玩家借 V0105 冰墙打台球反弹击中拐角敌人 + 天然冰镜双弹反弹 + 双 1280x720 截图）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18980 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_ICE_MIRROR__ && !!window.__STARBLADE_ICE_WALL__, null, { timeout: 15000 });

  // 场景 A：架设斜向冰墙，玩家瞄准冰墙展示「台球反射预测虚线」，再射出友军子弹借冰墙台球反弹打中上方拐角敌人！
  const aimRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const iw = window.__STARBLADE_ICE_WALL__;
    const im = window.__STARBLADE_ICE_MIRROR__;
    const { createEnemy } = await import("/src/enemies.js");
    g.audio.muted = true;
    if (window.__STARBLADE_COMPANION__) window.__STARBLADE_COMPANION__.update = () => {};
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    g.player.invuln = 1e9;
    g._clearBullets();
    iw.walls.length = 0;

    // 玩家站在 (355, 425)，在 (475, 425) 竖一面 45° 斜冰墙（Canvas Y 向下，法线 -3π/4 指向左上 -> 把向右子弹精确 90° 反弹向正上方 (475, 305)！）
    const p = g.player;
    p.x = 355; p.y = 425; p.vx = 0; p.vy = 0; p.aimAngle = 0;
    const bankWall = iw.spawnWallInFront(-Math.PI * 0.75, { offset: 0, halfLen: 82, duration: 5.0 });
    bankWall.x = 475; bankWall.y = 425;
    bankWall.ax = bankWall.x - bankWall.tx * bankWall.halfLen;
    bankWall.ay = bankWall.y - bankWall.ty * bankWall.halfLen;
    bankWall.bx = bankWall.x + bankWall.tx * bankWall.halfLen;
    bankWall.by = bankWall.y + bankWall.ty * bankWall.halfLen;

    // 敌人躲在正上方拐角 (475, 305)
    const target = createEnemy("rusher", 475, 305, 1);
    target.hp = target.maxHp = 800; target.stunTimer = 4.0; target.knockImmune = true;
    g.enemies = [target];
    if (g.vfx?.texts) g.vfx.texts.length = 0;

    g.camX = 435; g.camY = 365;
    g._render();
    return { activeMirrors: im.getDiagnostics().activeMirrors };
  });

  assert.ok(aimRes.activeMirrors >= 4, `应同时存在天然冰镜与玩家冰墙，实际 ${aimRes.activeMirrors}`);
  await page.screenshot({ path: "/tmp/starblade-v0109-mirror-aim.png" });

  // 场景 B：朝冰墙射出友军子弹（向右 angle=0）-> 90° 反弹向正上方击中拐角敌人 + 同时验证敌弹打到北侧天然冰镜也按角度弹开！
  const bounceRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const im = window.__STARBLADE_ICE_MIRROR__;
    const target = g.enemies[0];
    const hp0 = target.hp;
    const bounceEvents = [];
    const unsub = g.events.on("ice_mirror:bounce", ev => bounceEvents.push({
      friendly: !!ev.bullet.friendly,
      bounces: ev.bounces,
      outAngle: +ev.outAngle.toFixed(2),
      dmg: ev.bullet.dmg,
    }));

    // 1) 友军子弹从玩家处向右飞向 45° 冰墙（理论反射角 -π/2 ≈ -1.57 rad，直击上方敌人！）
    g.spawnBullet(375, 425, 0, 620, 50, "#38f2ff", 8, true, false);
    // 2) 敌军子弹 45° 斜射向北侧天然冰镜 (y=248)（理论反射角 +π/4 ≈ +0.79 rad！）
    g.spawnBullet(340, 310, -Math.PI * 0.25, 520, 14, "#ff3b5c", 8, false, false);

    // 推进 14 帧停在反弹折线清晰绽放、友军子弹正命拐角敌人的绝佳瞬间拍第 2 张截图！
    for (let i = 0; i < 14; i++) g._stepPlaying(1 / 60);
    g.camX = 435; g.camY = 365;
    g._render();

    // 再推进 14 帧确保子弹完结命中
    for (let i = 0; i < 14; i++) g._stepPlaying(1 / 60);
    unsub();

    return {
      bounceEvents,
      targetDmg: hp0 - target.hp,
      stats: im.getDiagnostics().stats,
    };
  });

  const fBounce = bounceRes.bounceEvents.find(e => e.friendly);
  const eBounce = bounceRes.bounceEvents.find(e => !e.friendly);
  assert.ok(fBounce, `友军子弹必须在冰墙上发生台球反弹：${JSON.stringify(bounceRes)}`);
  assert.ok(Math.abs(fBounce.outAngle - (-Math.PI * 0.5)) < 0.15, `向右子弹撞 45° 冰墙应严格反弹向上 (-1.57 rad)，实际 ${fBounce.outAngle}`);
  assert.ok(fBounce.dmg >= 67, `反弹后伤害应增幅 +35% (50 -> 68)，实际 ${fBounce.dmg}`);
  assert.ok(bounceRes.targetDmg >= 65, `借冰墙反弹的台球子弹必须精准击伤上方拐角敌人，实际伤害 ${bounceRes.targetDmg}`);
  assert.ok(eBounce, `敌方子弹撞北侧天然冰镜也必须按角度弹开：${JSON.stringify(bounceRes)}`);
  assert.ok(Math.abs(eBounce.outAngle - (Math.PI * 0.25)) < 0.15, `敌弹 -45° 撞北冰镜应按 +45° (+0.79 rad) 弹出，实际 ${eBounce.outAngle}`);
  await page.screenshot({ path: "/tmp/starblade-v0109-mirror-bankshot.png" });
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0109 冰镜反弹全流程通过：借冰墙 90° 台球反射(角=${fBounce.outAngle}, 伤=${bounceRes.targetDmg}) + 天然冰镜敌弹 45° 反射(角=${eBounce.outAngle})，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
