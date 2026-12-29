// V0124 霜镜狙击手：瞄准时画出经冰墙/冰镜折射的整条两段折线预警 -> 开火子弹撞冰墙弹一次后折向射向主角 + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { solveMirrorBankShot } from "../src/frost-fleet-system.js";

// 1. 纯两段折线镜面反弹求解校验（入射角 === 反射角！）
{
  const northMirror = { x: 445, y: 248, nx: 0, ny: 1, tx: 1, ty: 0, halfLen: 150 };
  const sol = solveMirrorBankShot(560, 380, 340, 380, northMirror);
  assert.ok(sol, "对称于北侧冰镜的射手与目标必须解出折线反弹路径");
  assert.ok(Math.abs(sol.bx - 450) < 1 && Math.abs(sol.by - 248) < 1, `折射点应精确落在 (450, 248)，实际 (${sol.bx.toFixed(1)}, ${sol.by.toFixed(1)})`);
  const inHoriz = Math.abs(Math.cos(sol.inAngle));
  const outHoriz = Math.abs(Math.cos(sol.outAngle));
  assert.ok(Math.abs(inHoriz - outHoriz) < 1e-5, `入射角与反射角必须严格相等：${sol.inAngle} vs ${sol.outAngle}`);
  console.log(`[PASS] 纯霜镜狙击折射求解通过：折射点 (${sol.bx.toFixed(0)}, ${sol.by.toFixed(0)})，入射角 ${sol.inAngle.toFixed(2)} -> 反射角 ${sol.outAngle.toFixed(2)}`);
}

// 2. 浏览器实机验证（裂渊城冰封水厂：霜镜狙击手借北侧天然冰墙画出完整两段折线预警 -> 射出金边冰弹经冰墙弹一次折向射来命中主角 + 双截图）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(19130 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_FROST_FLEET__ && !!window.__STARBLADE_ICE_MIRROR__, null, { timeout: 15000 });

  // 场景 A：霜镜狙击手瞄准冰封水厂北侧冰墙，画出完整两段折线预警（锁定时红金清晰可见！）-> 拍第 1 张截图
  const aimRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const ff = window.__STARBLADE_FROST_FLEET__;
    const { createEnemy } = await import("/src/enemies.js");
    g.audio.muted = true;
    g._loop = () => {}; // 只按检查自己的步子走，拍截图时子弹不会先飞出去
    if (window.__STARBLADE_COMPANION__) window.__STARBLADE_COMPANION__.update = () => {};
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    g._clearBullets();

    const p = g.player;
    p.x = 345; p.y = 395; p.vx = 0; p.vy = 0; p.hp = p.maxHp; p.invuln = 0;

    const sniper = createEnemy("frost_sniper", 565, 395, 1);
    sniper.hp = sniper.maxHp = 400;
    sniper.alert = true;
    sniper.state = "snipe_aim";
    sniper.stateTimer = 0.25; // 进入锁定态，折线预警清晰高亮！
    sniper.snipePlan = ff.planSniperBankShot(sniper, p);
    if (sniper.snipePlan) {
      sniper.snipePlan.locked = true;
      sniper.angle = sniper.snipePlan.inAngle;
    }
    g.enemies = [sniper];
    if (g.vfx?.texts) g.vfx.texts.length = 0;

    g.camX = 455; g.camY = 345;
    g._render();

    return {
      hasPlan: !!sniper.snipePlan,
      bx: sniper.snipePlan ? Math.round(sniper.snipePlan.bx) : null,
      by: sniper.snipePlan ? Math.round(sniper.snipePlan.by) : null,
      inAngle: sniper.snipePlan ? +sniper.snipePlan.inAngle.toFixed(2) : null,
      outAngle: sniper.snipePlan ? +sniper.snipePlan.outAngle.toFixed(2) : null,
    };
  });

  assert.equal(aimRes.hasPlan, true, "霜镜狙击手必须规划出经冰墙折射的两段折线");
  assert.ok(aimRes.by <= 255 && aimRes.by >= 240, `折射点应准确落在北侧冰墙 y≈248 上，实际 (${aimRes.bx}, ${aimRes.by})`);
  await page.screenshot({ path: "/tmp/starblade-v0124-sniper-telegraph.png" });

  // 场景 B：推进开火 -> 子弹飞向冰墙折射点弹开一次 -> 沿第二段折线直击主角（掉血验证！）+ 拍折射飞行瞬间截图！
  const fireRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const ff = window.__STARBLADE_FROST_FLEET__;
    const p = g.player;
    const hpBefore = p.hp;
    let bounceEv = null;
    const unsub = g.events.on("frost:sniper_bounce", ev => { bounceEv = { x: Math.round(ev.x), y: Math.round(ev.y), outAngle: +ev.outAngle.toFixed(2) }; });

    // 推进 0.28s 触发开火 -> 再推进直到发生折射后 4 帧（拍下折射瞬间的火花与射向主角的金边狙击弹！）
    for (let i = 0; i < 45; i++) {
      g._stepPlaying(1 / 60);
      if (bounceEv) break;
    }
    for (let i = 0; i < 4; i++) g._stepPlaying(1 / 60);
    g.camX = 455; g.camY = 345;
    g._render();
    unsub();
    return { bounceEv, hpBefore };
  });
  assert.ok(fireRes.bounceEv, "狙击子弹必须在冰墙折射点真实反弹转向");
  await page.screenshot({ path: "/tmp/starblade-v0124-sniper-bounce.png" });

  // 再推进 32 帧确认折射后的金边狙击弹精准命中站在原地的玩家！
  const hitRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    for (let i = 0; i < 32; i++) g._stepPlaying(1 / 60);
    return { hpAfter: g.player.hp };
  });

  assert.ok(hitRes.hpAfter < fireRes.hpBefore, `经冰墙反弹后的狙击子弹必须精准射中原地未躲避的主角：hp ${fireRes.hpBefore} -> ${hitRes.hpAfter}`);
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0124 霜镜狙击手全流程通过：北冰墙折点 (${aimRes.bx}, ${aimRes.by}) 两段折线预警 -> 子弹经冰墙弹开(${fireRes.bounceEv.outAngle})并命中主角(HP ${fireRes.hpBefore} -> ${hitRes.hpAfter})，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
