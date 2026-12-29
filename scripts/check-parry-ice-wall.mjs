// V0105 弹反结冰墙：完美弹反激光身前结 3.0 秒冰墙 -> 拦截敌方弹幕 -> 玩家挥刀砍碎成 7 枚寒霜散弹击伤敌人 + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  createIceWall,
  pointDistanceToIceWall,
  rayHitIceWall,
  computeShotgunPelletAngles,
  ICE_WALL_DURATION,
  ICE_WALL_SHATTER_PELLETS,
} from "../src/parry-ice-wall.js";

// 1. 纯几何与散弹角度验证
{
  const w = createIceWall(400, 300, 0);
  assert.equal(w.life, ICE_WALL_DURATION);
  assert.ok(w.x > 450 && Math.abs(w.y - 300) < 1);
  assert.ok(pointDistanceToIceWall(w, w.x, w.y + 50) < 1, "墙面内点距应为 0");
  const hit = rayHitIceWall(w, 700, 300, Math.PI, 600);
  assert.ok(hit && hit.dist > 100 && hit.dist < 260, "敌方激光射线应被冰墙精准截断");
  const pellets = computeShotgunPelletAngles(0);
  assert.equal(pellets.length, ICE_WALL_SHATTER_PELLETS);
  assert.ok(pellets[0] < 0 && pellets[pellets.length - 1] > 0 && Math.abs(pellets[3]) < 1e-6);
  console.log(`[PASS] 纯冰墙几何与散弹通过：寿命 ${ICE_WALL_DURATION}s，激光截断距 ${hit.dist.toFixed(1)}px，散弹 ${pellets.length} 枚`);
}

// 2. 浏览器实机验证（完美弹反激光 -> 结出 3 秒冰墙 -> 挡下 4 发敌弹 -> 挥刀砍碎成 7 发散弹命中敌人 + 3 秒自动消散 + 双截图）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18860 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_ICE_WALL__, null, { timeout: 15000 });

  // 进入裂渊城冰封水厂：触发完美弹反激光 -> 结出 3 秒冰墙 -> 实测挡下敌方弹幕！
  const blockRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const iw = window.__STARBLADE_ICE_WALL__;
    const { createEnemy } = await import("/src/enemies.js");
    g.audio.muted = true;
    if (window.__STARBLADE_COMPANION__) window.__STARBLADE_COMPANION__.update = () => {};
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");

    const p = g.player;
    p.x = 340; p.y = 385; p.vx = 0; p.vy = 0; p.aimAngle = 0;
    p.hp = p.maxHp; p.invuln = 0; p.parryCd = 0;
    const foeA = createEnemy("rusher", 545, 345, 1);
    const foeB = createEnemy("rusher", 555, 420, 1);
    foeA.hp = foeA.maxHp = 600; foeB.hp = foeB.maxHp = 600;
    foeA.stunTimer = 2.0; foeB.stunTimer = 2.0;
    g.enemies = [foeA, foeB];
    g.bullets.length = 0;

    // 1) 刚按弹反进入完美窗口 -> 敌方激光射来 -> 完美弹反不掉血并在身前结出 3.0s 冰墙！
    g._tryParry();
    const hpBeforeLaser = p.hp;
    g.fireEnemyLaser(640, 385, Math.PI, "#ff4d6d", 24, 28);
    const hpAfterLaser = p.hp;
    const wallCountAfterParry = iw.walls.length;
    const wallLife0 = iw.walls[0]?.life ?? 0;

    // 2) 发射 4 发敌方弹幕撞向冰墙，验证冰墙拦截全部 4 发且玩家毫发无伤！
    for (let k = 0; k < 4; k++) {
      g.spawnBullet(465 + k * 6, 355 + k * 20, Math.PI, 420, 16, "#ff4d6d", 7, false, false);
    }
    for (let i = 0; i < 30; i++) g._stepPlaying(1 / 60);
    const blockedCount = iw.stats.bulletsBlocked;
    const remBullets = g.bullets.filter(b => !b.friendly).map(b => ({ x: Math.round(b.x), y: Math.round(b.y) }));

    // 保留 2 发即将撞墙的装饰敌弹方便截图表现“挡弹”瞬间
    g.spawnBullet(436, 362, Math.PI, 320, 16, "#ff4d6d", 7, false, false);
    g.spawnBullet(444, 408, Math.PI, 320, 16, "#ff4d6d", 7, false, false);
    g.camX = 440; g.camY = 385;
    g._render();

    return {
      hpBeforeLaser, hpAfterLaser,
      wallCountAfterParry,
      wallLife0: +wallLife0.toFixed(2),
      blockedCount,
      remBullets,
      wallPos: iw.walls[0] ? { x: Math.round(iw.walls[0].x), y: Math.round(iw.walls[0].y), angle: +iw.walls[0].angle.toFixed(2) } : null,
      hpAfterBlock: p.hp,
    };
  });

  assert.equal(blockRes.hpAfterLaser, blockRes.hpBeforeLaser, "完美弹反激光时玩家不得掉血");
  assert.equal(blockRes.wallCountAfterParry, 1, "完美弹反激光必须在身前结出 1 面冰墙");
  assert.ok(blockRes.wallLife0 >= 2.9 && blockRes.wallLife0 <= 3.05, `冰墙初始持续时间应为 3.0s，实际 ${blockRes.wallLife0}`);
  assert.ok(blockRes.blockedCount >= 4, `冰墙必须拦下全部 4 发敌弹，实际拦下 ${blockRes.blockedCount} (${JSON.stringify(blockRes)})`);
  assert.equal(blockRes.hpAfterBlock, blockRes.hpBeforeLaser, "冰墙挡弹期间玩家不得受伤");
  await page.screenshot({ path: "/tmp/starblade-v0105-ice-wall-block.png" });

  // 3) 玩家挥刀砍碎自己的冰墙 -> 炸出 7 枚寒霜散弹齐射（先在散弹飞行中拍截图，再推进验证命中敌人！）
  const midShot = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const iw = window.__STARBLADE_ICE_WALL__;
    const p = g.player;
    p.aimAngle = 0; p.slashCd = 0;
    g.hitstop = 0;
    g._trySlash();

    const pelletsRightAfter = g.bullets.filter(b => b.friendly && b.isIceWallPellet).length;
    const wallsAfterSlash = iw.walls.length;

    // 推进 6 帧拍 7 枚散弹扇形飞出瞬间截图
    g.hitstop = 0;
    for (let i = 0; i < 6; i++) g._stepPlaying(1 / 60);
    g.camX = 450; g.camY = 385;
    g._render();
    return { pelletsRightAfter, wallsAfterSlash };
  });
  await page.screenshot({ path: "/tmp/starblade-v0105-ice-wall-shatter.png" });

  const shatterRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const iw = window.__STARBLADE_ICE_WALL__;
    for (let i = 0; i < 20; i++) g._stepPlaying(1 / 60);
    const damagedFoes = g.enemies.filter(e => e.hp < e.maxHp).length;
    return { damagedFoes, shatteredTotal: iw.stats.wallsShattered };
  });

  assert.equal(midShot.wallsAfterSlash, 0, "自己挥刀必须砍碎身前冰墙");
  assert.equal(midShot.pelletsRightAfter, 7, `砍碎冰墙必须炸出 7 枚散弹，实际 ${midShot.pelletsRightAfter}`);
  assert.ok(shatterRes.damagedFoes >= 1, `冰墙碎散弹必须击中并打伤敌人，实际命中敌数 ${shatterRes.damagedFoes}`);

  // 4) 验证未砍碎的冰墙 3.0 秒后自动消散
  const expireRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const iw = window.__STARBLADE_ICE_WALL__;
    iw.spawnWallInFront(0);
    const startCount = iw.walls.length;
    for (let i = 0; i < 190; i++) g._stepPlaying(1 / 60); // 3.16s
    return { startCount, endCount: iw.walls.length };
  });
  assert.equal(expireRes.startCount, 1);
  assert.equal(expireRes.endCount, 0, "冰墙 3.0 秒到期后必须自动消散");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0105 弹反结冰墙全流程通过：完美弹反激光结 3.0s 冰墙 -> 拦下 ${blockRes.blockedCount} 发敌弹 -> 挥刀砍碎爆 7 枚散弹命中 ${shatterRes.damagedFoes} 敌 -> 3s 自动消散，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
