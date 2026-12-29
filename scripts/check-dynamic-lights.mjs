// V0283 动态光源：熔岩、刀光、爆炸照亮周围角色与地面验证（纯光学衰减 + 像素提亮差分 + 1280x720 实机双截图）
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { computeEntityLighting } from "../src/dynamic-lights.js";

// 1. 纯方向性受光与衰减验证
const lights = [{ kind: "explosion", x: 100, y: 0, radius: 260, intensity: 1.0, rgb: [255, 160, 48] }];
const nearLit = computeEntityLighting(40, 0, lights);
const farLit = computeEntityLighting(220, 0, lights);
const outLit = computeEntityLighting(500, 0, lights);
assert.equal(nearLit.lit, true);
assert.ok(nearLit.totalIntensity > farLit.totalIntensity && farLit.totalIntensity > 0, "光源衰减必须随距离严格递减");
assert.ok(Math.abs(nearLit.strongest.angle - 0) < 0.01, "位于光源左侧的角色受光方向必须指向右方(0 rad)");
assert.equal(outLit.lit, false, "超出照明半径后受光强度应为 0");
console.log(`[PASS] 纯光照数学通过：near=${nearLit.totalIntensity}(ang=${nearLit.strongest.angle.toFixed(2)}) > far=${farLit.totalIntensity} > out=0`);

// 2. 浏览器实机验证：场景 A（刀光 + 爆炸动态照亮地面与角色） + 场景 B（熔炉区熔岩照亮周围街道与角色）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18420 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_LIGHTS__, null, { timeout: 15000 });

  // 场景 A：刀光 + 爆炸照亮周围角色与地面（对比关闭/开启动态光源平均亮度显著提升）
  const combatRes = await page.evaluate(async () => {
    const { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__;
    const dl = window.__STARBLADE_LIGHTS__;
    g.audio.muted = true;
    g.selectWeapon("katana");
    g.startRun(true, false, "campaign", 2026283);
    g.player.invuln = 1e9;
    g.player.x = 580; g.player.y = 380; g.player.aimAngle = 0;
    g.camX = 640; g.camY = 380;
    const e1 = createEnemy("warden", 710, 355, 1); e1.hp = e1.maxHp = 1500; e1.speed = 0;
    const e2 = createEnemy("rusher", 690, 440, 1); e2.hp = e2.maxHp = 800; e2.speed = 0;
    g.enemies = [e1, e2];

    // 挥出霓虹刀光 + 在右侧触发炽烈爆炸闪光
    g._trySlash();
    dl.spawnFlash({ kind: "explosion", x: 750, y: 390, radius: 320, color: "#ff7828", intensity: 1.25, life: 0.42 });

    const meanLuma = () => {
      const d = g.ctx.getImageData(460, 220, 420, 320).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      return sum / (d.length / 4 * 3);
    };

    dl.engine.enabled = false;
    g._render();
    const lumaOff = meanLuma();

    dl.engine.enabled = true;
    g._render();
    const lumaOn = meanLuma();
    return { lumaOff: +lumaOff.toFixed(2), lumaOn: +lumaOn.toFixed(2), diag: dl.getDiagnostics() };
  });

  assert.ok(combatRes.diag.byKind.slash >= 1, "实战必须捕捉到实时刀光光源");
  assert.ok(combatRes.diag.byKind.explosion >= 1, "实战必须捕捉到实时爆炸光源");
  assert.ok(combatRes.diag.lastLitEntities >= 3, `主角与两名近邻敌怪均应被动态光源照亮，实际 ${combatRes.diag.lastLitEntities}`);
  assert.ok(combatRes.lumaOn > combatRes.lumaOff + 4, `开启动态光源后周围地面与角色亮度(${combatRes.lumaOn})必须显著高于关闭态(${combatRes.lumaOff})`);
  await page.screenshot({ path: "/tmp/starblade-v0283-lights-combat.png" });

  // 场景 B：裂渊城熔炉区熔岩动态光源照亮周围街道与角色
  const lavaRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const dl = window.__STARBLADE_LIGHTS__;
    g.returnToTitle();
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    g.player.invuln = 1e9;
    g.player.x = 2660; g.player.y = 532;
    g.camX = 2680; g.camY = 520;
    for (let i = 0; i < 4; i++) g._stepPlaying(1 / 60);
    g._render();
    return { diag: dl.getDiagnostics() };
  });

  assert.ok(lavaRes.diag.byKind.lava >= 3, `熔炉区必须生成 >=3 个熔岩动态光源，实际 ${lavaRes.diag.byKind.lava}`);
  assert.ok(lavaRes.diag.lastLitEntities >= 1, "熔岩动态光源必须照亮附近角色");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);
  await page.screenshot({ path: "/tmp/starblade-v0283-lights-lava.png" });

  console.log(`[PASS] V0283 动态光源全流程通过：luma ${combatRes.lumaOff} -> ${combatRes.lumaOn}, combatLights=${JSON.stringify(combatRes.diag.byKind)}, litEntities=${combatRes.diag.lastLitEntities}, lavaLights=${lavaRes.diag.byKind.lava}, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
