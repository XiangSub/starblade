// V0121 冰棱水母：飘着走 -> 周期垂落冰棱落地变成实体冰棱路障(阻挡走位与弹幕) -> 玩家可挥刀砍碎成冰片 + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  createIcicleBarricade,
  resolveCircleBarricadePush,
  ICICLE_BARRICADE_RADIUS,
} from "../src/frost-fleet-system.js";

// 1. 纯路障实体碰撞验证
{
  const bar = createIcicleBarricade(400, 300);
  const player = { x: 410, y: 300, r: 15 };
  const pushed = resolveCircleBarricadePush(player, bar);
  assert.equal(pushed, true, "靠近冰棱路障中心时必须被实体推开阻挡");
  assert.ok(Math.hypot(player.x - bar.x, player.y - bar.y) >= ICICLE_BARRICADE_RADIUS + player.r - 0.1);
  console.log(`[PASS] 纯冰棱路障物理通过：碰撞半径 ${bar.r}px，有效推离阻挡走位`);
}

// 2. 浏览器实机验证（裂渊城冰封水厂：生成冰棱水母 -> 漂浮游走并自动垂落冰棱 -> 落地生成路障阻挡玩家与敌弹 -> 挥刀砍碎路障 + 双 1280x720 截图）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(19040 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_FROST_FLEET__, null, { timeout: 15000 });

  // 场景 A：生成两只冰棱水母，验证其自由漂浮游走并自动垂落冰棱变成冰棱路障，再测试路障阻挡走位与子弹！
  const spawnRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const ff = window.__STARBLADE_FROST_FLEET__;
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

    const p = g.player;
    p.x = 340; p.y = 385; p.vx = 0; p.vy = 0; p.aimAngle = 0;

    const j1 = createEnemy("icicle_jelly", 510, 325, 1);
    const j2 = createEnemy("icicle_jelly", 535, 445, 1);
    j1.stateTimer = 0.08; j2.stateTimer = 0.15;
    j1.alert = j2.alert = true;
    g.enemies = [j1, j2];
    const startPos = { x: j1.x, y: j1.y };

    // 推进 1.4 秒：水母漂浮游走 + 蓄力垂落冰棱 -> 冰棱落地生成实体路障！
    for (let i = 0; i < 84; i++) g._stepPlaying(1 / 60);

    const movedDist = Math.hypot(j1.x - startPos.x, j1.y - startPos.y);
    const barCount = ff.barricades.length;

    // 额外在主角正前方 (420, 385) 落一枚可稳定实测阻挡与挥刀砍碎的路障，并让一只水母正在垂落新冰棱以丰富画面！
    const frontBar = ff.spawnBarricade(420, 385);
    ff.dropIcicle(495, 345, j1);
    g._stepPlaying(1 / 60);
    g._stepPlaying(1 / 60);

    // 验证路障阻挡主角穿行：尝试将主角推入路障中心，经 1 帧后必须被推回半径外！
    p.x = 412; p.y = 385;
    g._stepPlaying(1 / 60);
    const distFromBar = Math.hypot(p.x - frontBar.x, p.y - frontBar.y);

    // 验证路障阻挡敌弹：射一发红弹直击路障
    const blockedBefore = ff.stats.bulletsBlocked;
    g.spawnBullet(465, 385, Math.PI, 420, 14, "#ff3b5c", 7, false, false);
    for (let i = 0; i < 12; i++) g._stepPlaying(1 / 60);
    const blockedAfter = ff.stats.bulletsBlocked;

    // 摆好清晰构图拍第 1 张截图：主角面对晶簇冰棱路障 + 两只漂浮的冰棱水母 + 正在下坠的冰棱！
    p.x = 360; p.y = 385; p.vx = 0; p.vy = 0; p.aimAngle = 0;
    j1.x = 505; j1.y = 320;
    j2.x = 535; j2.y = 445;
    ff.fallingIcicles.length = 0;
    const fall = ff.dropIcicle(485, 385, j1);
    fall.t = 0.45; fall.z = 38;
    if (g.vfx?.texts) g.vfx.texts.length = 0;
    g.camX = 445; g.camY = 385;
    g._render();

    return {
      jellyName: j1.type,
      floating: !!j1.floating,
      movedDist: +movedDist.toFixed(1),
      autoBarCount: barCount,
      distFromBar: +distFromBar.toFixed(1),
      bulletBlocked: blockedAfter > blockedBefore,
    };
  });

  assert.equal(spawnRes.floating, true, "冰棱水母必须为漂浮单位");
  assert.ok(spawnRes.movedDist >= 15, `冰棱水母必须能自主漂浮游走，实际位移 ${spawnRes.movedDist}`);
  assert.ok(spawnRes.autoBarCount >= 1, `冰棱水母垂落的冰棱落地后必须自动生成路障，实际 ${spawnRes.autoBarCount}`);
  assert.ok(spawnRes.distFromBar >= ICICLE_BARRICADE_RADIUS + 14, `冰棱路障必须实体阻挡玩家穿过，实际距心 ${spawnRes.distFromBar}`);
  assert.equal(spawnRes.bulletBlocked, true, "冰棱路障必须能拦截弹幕充当掩体");
  await page.screenshot({ path: "/tmp/starblade-v0121-jelly-barricade.png" });

  // 场景 B：主角对着身前冰棱路障挥刀（重击一刀 / 两刀砍碎！）-> 冰障粉碎爆冰片！
  const slashRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const ff = window.__STARBLADE_FROST_FLEET__;
    const p = g.player;
    const beforeBars = ff.barricades.length;
    const shatteredBefore = ff.stats.barricadesShattered;

    p.x = 368; p.y = 385; p.aimAngle = 0; p.comboStep = 2; p.comboReset = 0.5; p.slashCd = 0;
    g._trySlash();
    g._stepPlaying(1 / 60);
    g._stepPlaying(1 / 60);
    g.camX = 445; g.camY = 385;
    g._render();

    return {
      beforeBars,
      afterBars: ff.barricades.length,
      shatteredDelta: ff.stats.barricadesShattered - shatteredBefore,
      activeShards: ff.shards.length,
    };
  });

  assert.ok(slashRes.shatteredDelta >= 1 && slashRes.afterBars < slashRes.beforeBars, `玩家挥刀必须能砍碎冰棱路障：before=${slashRes.beforeBars}, after=${slashRes.afterBars}`);
  assert.ok(slashRes.activeShards >= 6, `砍碎路障应爆出飞散冰片，实际 ${slashRes.activeShards}`);
  await page.screenshot({ path: "/tmp/starblade-v0121-jelly-shatter.png" });
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0121 冰棱水母全流程通过：漂浮位移 ${spawnRes.movedDist}px -> 自动垂落生成 ${spawnRes.autoBarCount} 座冰障 -> 阻挡走位(${spawnRes.distFromBar}px)与弹幕 -> 挥刀砍碎爆冰片，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
