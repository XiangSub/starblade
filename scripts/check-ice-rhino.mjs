// V0122 破冰犀兽：直线冲撞留下滑冰道(踩上触发冰面惯性) -> 撞墙/柱/冰障后翻倒 2.0 秒露出脆弱腹部(承伤严格 2.0x) + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { RHINO_FLIP_DURATION, RHINO_BELLY_DMG_MULT } from "../src/frost-fleet-system.js";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(19070 + Math.floor(Math.random() * 180));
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

  // 进入雨港普通柏油街道（非天然冰区！），验证破冰犀兽直线冲撞凭空铺出一条真冰道 -> 撞墙翻倒 2.0 秒露出腹部！
  const chargeRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    g._loop = () => {}; // 时间只由下面的步进推进，截图慢也不会多走几帧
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

    // 在雨港大马路 (y=1715, x=680..1150) 远离冰区测试
    const p = g.player;
    p.x = 760; p.y = 1665; p.vx = 0; p.vy = 0; p.onIceSheet = false;

    const rhino = createEnemy("frost_rhino", 660, 1715, 1);
    rhino.hp = rhino.maxHp = 1500;
    rhino.alert = true;
    // 先测未翻倒时挨 100 基伤的实际掉血
    const hpUpright0 = rhino.hp;
    g.damageEnemy(rhino, 100, false, 0, 0, false);
    const uprightDmg = hpUpright0 - rhino.hp;

    // 启动直线冲撞（向右冲向 x=1150 附近的墙壁/建筑，或先铺出长长一条冰道！）
    rhino.hp = rhino.maxHp = 1500;
    rhino.state = "lunge";
    rhino.stateTimer = 1.15;
    rhino.windupAngle = 0;
    rhino.angle = 0;
    g.enemies = [rhino];
    if (g.vfx?.texts) g.vfx.texts.length = 0;

    // 推进 0.42s 拍第 1 张截图：破冰犀兽直线冲撞中，身后铺出醒目晶亮冰道！
    for (let i = 0; i < 25; i++) g._stepPlaying(1 / 60);
    const tracksMid = ff.iceTracks.length;
    const rhinoMidX = Math.round(rhino.x);

    // 验证玩家站到犀兽留下的冰道上会被识别为真冰面！
    p.x = rhino.x - 95; p.y = 1715; p.onIceSheet = false;
    g._stepPlaying(1 / 60);
    const playerOnRhinoIce = !!p.onIceSheet;

    p.x = 760; p.y = 1655;
    g.camX = 790; g.camY = 1700;
    g._render();

    return { uprightDmg, tracksMid, rhinoMidX, playerOnRhinoIce };
  });

  assert.ok(chargeRes.tracksMid >= 6, `直线冲撞应沿路铺出连续冰道节点 >=6，实际 ${chargeRes.tracksMid}`);
  assert.equal(chargeRes.playerOnRhinoIce, true, "踩到破冰犀兽留下的冰道上必须进入真冰面状态");
  await page.screenshot({ path: "/tmp/starblade-v0122-rhino-charge.png" });

  // 场景 B：引导破冰犀兽直线冲撞撞上建筑墙/冰棱路障 -> 翻倒 2.0 秒露出腹部，实测腹部弱点承伤严格 2.0x，2 秒后起身！
  const flipRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const ff = window.__STARBLADE_FROST_FLEET__;
    const rhino = g.enemies[0];
    const p = g.player;

    // 在犀兽冲撞正前方竖一座实体路障/撞墙点（或直接冲向城墙）触发真实撞击翻倒！
    ff.spawnBarricade(rhino.x + 75, rhino.y);
    let flippedEv = null;
    const unsub = g.events.on("frost:rhino_flipped", ev => { flippedEv = ev; });

    for (let i = 0; i < 16; i++) {
      g._stepPlaying(1 / 60);
      if (rhino.bellyExposed) break;
    }
    unsub();

    const flippedNow = !!rhino.bellyExposed;
    const flipTimer0 = +(rhino.flippedTimer || 0).toFixed(2);

    // 实测翻倒露出腹部时承伤严格 2.0x！
    const hpFlip0 = rhino.hp;
    g.damageEnemy(rhino, 100, false, 0, 0, false);
    const bellyDmg = hpFlip0 - rhino.hp;

    // 推进 4 帧拍第 2 张截图：四脚朝天翻倒的犀兽露出亮金暖红腹部 + 「腹部破绽 1.9s · 伤×2」胶囊 + 身后长冰道！
    p.x = rhino.x - 85; p.y = rhino.y - 30; p.aimAngle = Math.atan2(rhino.y - p.y, rhino.x - p.x);
    for (let i = 0; i < 4; i++) g._stepPlaying(1 / 60);
    g.camX = rhino.x - 40; g.camY = rhino.y;
    g._render();

    return { flippedNow, flipTimer0, bellyDmg, hasFlipEvent: !!flippedEv };
  });

  assert.equal(flipRes.flippedNow, true, "破冰犀兽撞障碍/撞墙后必须翻倒并露出腹部");
  assert.equal(flipRes.hasFlipEvent, true, "必须派发 frost:rhino_flipped 事件");
  assert.ok(flipRes.flipTimer0 >= RHINO_FLIP_DURATION - 0.12 && flipRes.flipTimer0 <= RHINO_FLIP_DURATION + 0.05, `翻倒时长应为 2.0s，实际 ${flipRes.flipTimer0}`);
  assert.ok(Math.abs(flipRes.bellyDmg / chargeRes.uprightDmg - RHINO_BELLY_DMG_MULT) < 0.08, `翻倒露出腹部必须承受严格 2.0x 伤害：belly=${flipRes.bellyDmg} vs upright=${chargeRes.uprightDmg}`);
  await page.screenshot({ path: "/tmp/starblade-v0122-rhino-flipped.png" });

  // 验证 2.0 秒后自动翻身起身恢复战斗
  const recoverRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const rhino = g.enemies[0];
    for (let i = 0; i < 126; i++) g._stepPlaying(1 / 60); // 2.1s
    return { bellyAfter2s: !!rhino.bellyExposed, state: rhino.state };
  });
  assert.equal(recoverRes.bellyAfter2s, false, "翻倒 2.0 秒结束后必须自动翻身恢复");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0122 破冰犀兽全流程通过：直线冲撞铺出 ${chargeRes.tracksMid} 段真冰道 -> 撞障翻倒 ${flipRes.flipTimer0}s 露腹(伤害 ${chargeRes.uprightDmg} -> ${flipRes.bellyDmg} = 2.0x) -> 2s 起身，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
