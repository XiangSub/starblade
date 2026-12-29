// V0284 实时阴影：柱子与大型敌人在强光下投影 + 低画质自动关闭 + 像素暗化验证与 1280x720 实机截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { computeCastShadow, isLargeEnemy } from "../src/realtime-shadows.js";

// 1. 纯几何投影与大型敌人判别验证
const light = { x: 0, y: 0, radius: 320, intensity: 1.1 };
const shNear = computeCastShadow({ kind: "pillar", x: 100, y: 0, r: 28, heightScale: 1.25 }, light);
const shFar = computeCastShadow({ kind: "pillar", x: 260, y: 0, r: 28, heightScale: 1.25 }, light);
const shOut = computeCastShadow({ kind: "pillar", x: 500, y: 0, r: 28, heightScale: 1.25 }, light);
assert.ok(shNear && shFar && !shOut, "强光范围内应投影，超距不投影");
assert.ok(Math.abs(shNear.angle - 0) < 0.01, "位于光源右侧的柱子阴影必须向右(背光方向 0 rad)投射");
assert.ok(shNear.length > shFar.length && shNear.alpha > shFar.alpha, "越靠近强光阴影应越长越浓");
assert.equal(isLargeEnemy({ type: "boss", hp: 500, r: 36, isBoss: true }), true);
assert.equal(isLargeEnemy({ type: "warden", hp: 200, r: 24 }), true);
assert.equal(isLargeEnemy({ type: "rusher", hp: 50, r: 15, elite: false }), false, "小型杂兵不投射重型阴影");
console.log(`[PASS] 纯阴影投影几何通过：nearLen=${shNear.length}px(a=${shNear.alpha}) > farLen=${shFar.length}px(a=${shFar.alpha})`);

// 2. 浏览器实机强光投影验证（柱子 + Boss + 重装卫士投影 + 像素暗化差分 + 低画质关闭）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18460 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_LIGHTS__ && !!window.__STARBLADE_SHADOWS__, null, { timeout: 15000 });

  const res = await page.evaluate(async () => {
    const { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__;
    const dl = window.__STARBLADE_LIGHTS__;
    const sh = window.__STARBLADE_SHADOWS__;
    g.audio.muted = true;
    g.vfx.quality = "high";
    g.selectWeapon("hammer");
    g.startRun(true, false, "campaign", 2026284);
    g.player.invuln = 1e9;
    g.player.x = 640; g.player.y = 390;
    g.camX = 640; g.camY = 390;

    // 环绕中心强光布置 2 根战柱 + 1 Boss + 1 重装光束骑士（均位于强光 120~190px 范围内！）
    g.pillars = [
      { x: 480, y: 315, r: 32, hp: 999 },
      { x: 495, y: 490, r: 32, hp: 999 },
    ];
    const boss = createEnemy("boss", 810, 330, 1); boss.isBoss = true; boss.hp = boss.maxHp = 2000; boss.speed = 0;
    const warden = createEnemy("warden", 790, 485, 1); warden.hp = warden.maxHp = 1000; warden.speed = 0;
    g.enemies = [boss, warden];

    // 在画面中央引爆一团强熔岩闪光作为主光源
    dl.spawnFlash({ kind: "explosion", x: 640, y: 390, radius: 380, color: "#ffd166", intensity: 1.35, life: 0.6 });

    // 采样右侧 Boss 背光侧地板平均亮度：开启阴影后背光地板必须比关闭阴影显著更暗！
    const backFloorLuma = () => {
      const d = g.ctx.getImageData(840, 270, 140, 110).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      return sum / (d.length / 4 * 3);
    };

    sh.renderer.enabled = false;
    g._render();
    const lumaNoShadow = backFloorLuma();

    sh.renderer.enabled = true;
    g._render();
    const lumaWithShadow = backFloorLuma();
    const diagHigh = sh.getDiagnostics();

    // 切到低画质验证阴影完全关闭
    g.vfx.quality = "low";
    g._render();
    const diagLow = sh.getDiagnostics();

    // 恢复高画质用于截图
    g.vfx.quality = "high";
    g._render();
    return { lumaNoShadow: +lumaNoShadow.toFixed(2), lumaWithShadow: +lumaWithShadow.toFixed(2), diagHigh, diagLow };
  });

  assert.ok(res.diagHigh.lastPillarShadows >= 2, `2 根柱子应投射 >=2 道阴影，实际 ${res.diagHigh.lastPillarShadows}`);
  assert.ok(res.diagHigh.lastEnemyShadows >= 2, `Boss 与重装卫士应投射 >=2 道阴影，实际 ${res.diagHigh.lastEnemyShadows}`);
  assert.ok(res.lumaWithShadow < res.lumaNoShadow - 1.5, `开启阴影后背光侧地面亮度(${res.lumaWithShadow})必须低于关闭态(${res.lumaNoShadow})`);
  assert.equal(res.diagLow.lastShadowCount, 0, "低画质必须彻底关闭实时阴影");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  await page.screenshot({ path: "/tmp/starblade-v0284-shadows.png" });
  console.log(`[PASS] V0284 实时阴影全流程通过：pillars=${res.diagHigh.lastPillarShadows}, enemies=${res.diagHigh.lastEnemyShadows}, backFloorLuma ${res.lumaNoShadow}->${res.lumaWithShadow}, lowQuality=0, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
