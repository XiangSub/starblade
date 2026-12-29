// V0107 破冰下劈：从平台滞空与击飞追击下砸 -> 按落差严格递增伤害 -> 砸裂冰面生成持久裂纹减速冻区 + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  computePlungeDropMultiplier,
  computePlungeDamage,
  createIceCrackZone,
} from "../src/ice-plunge.js";

// 1. 纯落差增伤与冰裂区公式验证
{
  const low = computePlungeDamage(50, 45);
  const mid = computePlungeDamage(50, 140);
  const high = computePlungeDamage(50, 240);
  assert.ok(mid.damage > low.damage && high.damage > mid.damage, `落差越大伤害越高：${low.damage} -> ${mid.damage} -> ${high.damage}`);
  assert.ok(high.mult >= 3.0, `高台落差倍率应 >= 3.0x，实际 ${high.mult}x`);
  const cz = createIceCrackZone(420, 380, 180, true);
  assert.ok(cz.rays.length === 8 && cz.radius >= 90 && cz.onIce === true);
  console.log(`[PASS] 纯落差增伤公式通过：落差 45/140/240 -> 倍率 ${low.mult}x / ${mid.mult}x / ${high.mult}x，冰裂半径 ${cz.radius}px`);
}

// 2. 浏览器实机验证（裂渊城冰封水厂：低落差 vs 高落差实伤对比 + 击飞追击 [C] 空中下砸截图 + 砸裂冰面裂纹与减速冻结验证）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18920 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_ICE_PLUNGE__, null, { timeout: 15000 });

  // 进入裂渊城冰封水厂：对比低落差(55px)与高台落差(220px)下劈伤害，并验证击飞追击按 C 腾空下劈！
  const midAirRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const ip = window.__STARBLADE_ICE_PLUNGE__;
    const { createEnemy } = await import("/src/enemies.js");
    g.audio.muted = true;
    if (window.__STARBLADE_COMPANION__) window.__STARBLADE_COMPANION__.update = () => {};
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    window.__STARBLADE_BODY_TEMP__._forceColdZone = true; // 这一招只在冷的地方有
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    g.player.invuln = 1e9;

    const p = g.player;
    p.x = 380; p.y = 385; p.vx = 0; p.vy = 0; p.onIceSheet = true;

    // A) 低落差 55px 平台下劈
    const d1 = createEnemy("rusher", 420, 385, 1);
    d1.hp = d1.maxHp = 2000; d1.knockImmune = true;
    g.enemies = [d1];
    ip.tryPlunge({ fromPlatform: true, dropHeight: 55, targetX: 410, targetY: 385 });
    for (let i = 0; i < 25; i++) g._stepPlaying(1 / 60);
    const lowDmg = 2000 - d1.hp;

    // B) 高落差 220px 平台下劈（重置冷却）
    ip.cd = 0;
    ip.cracks.length = 0;
    const d2 = createEnemy("rusher", 420, 385, 1);
    d2.hp = d2.maxHp = 2000; d2.knockImmune = true;
    g.enemies = [d2];
    p.x = 380; p.y = 385;
    ip.tryPlunge({ fromPlatform: true, dropHeight: 220, targetX: 410, targetY: 385 });
    for (let i = 0; i < 30; i++) g._stepPlaying(1 / 60);
    const highDmg = 2000 - d2.hp;

    // C) 击飞追击场景：把敌人打成击飞追击态 -> 按 [C] 跃起下砸（停在半空俯冲瞬间拍第 1 张截图！）
    ip.cd = 0;
    ip.cracks.length = 0;
    p.x = 330; p.y = 385; p.vx = 0; p.vy = 0;
    const target = createEnemy("rusher", 470, 385, 1);
    const mate = createEnemy("rusher", 525, 360, 1);
    target.hp = target.maxHp = 1500; mate.hp = mate.maxHp = 1500;
    target._pursuitTimer = 1.6;
    target.stunTimer = 1.5; mate.stunTimer = 1.5;
    g.enemies = [target, mate];

    window.__V0107_IMPACT__ = null;
    g.events.on("ice:plunge_impact", ev => {
      window.__V0107_IMPACT__ = { dropHeight: Math.round(ev.dropHeight), damage: ev.damage, hitCount: ev.hitCount, crackedIce: ev.crackedIce };
    });
    const pursuitLaunch = ip.tryPlunge({ peakZ: 175 });
    // 推进到下砸俯冲半空 (z ~ 105px)，清晰拍出“凌空垂直下劈 + 地面落点冰圈”！
    for (let i = 0; i < 19; i++) g._stepPlaying(1 / 60);
    g.camX = 445; g.camY = 380;
    g._render();

    return {
      lowDmg, highDmg,
      pursuitOk: pursuitLaunch.ok && pursuitLaunch.mode === "pursuit",
      midAirZ: Math.round(p.plungeZ || 0),
      activePhase: ip.getDiagnostics().active?.phase || null,
    };
  });

  assert.ok(midAirRes.highDmg > midAirRes.lowDmg * 1.6, `高落差下劈伤害必须远高于低落差：high=${midAirRes.highDmg} vs low=${midAirRes.lowDmg}`);
  assert.equal(midAirRes.pursuitOk, true, "击飞敌人时必须能触发追击下劈");
  assert.ok(midAirRes.midAirZ >= 40, `俯冲瞬间主角应明显离地滞空，实际 z=${midAirRes.midAirZ}`);
  await page.screenshot({ path: "/tmp/starblade-v0107-plunge-dive.png" });

  // 推进落地砸裂冰面 -> 拍第 2 张截图并校验放射冰裂纹、范围重伤、冰裂区持续叠霜！
  const impactRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const ip = window.__STARBLADE_ICE_PLUNGE__;

    for (let i = 0; i < 14; i++) g._stepPlaying(1 / 60);
    g.camX = 465; g.camY = 385;
    g._render();

    const cracked = ip.cracks.length;
    const damaged = g.enemies.filter(e => e.hp < e.maxHp).length;
    const chilled = g.enemies.filter(e => (e.freezeStage || 0) >= 1).length;
    return {
      cracked,
      damaged,
      chilled,
      impactEv: window.__V0107_IMPACT__,
      plungeZAfter: g.player.plungeZ || 0,
    };
  });

  assert.ok(impactRes.cracked >= 1, "落地必须砸裂冰面生成持久放射冰裂坑");
  assert.equal(impactRes.plungeZAfter, 0, "落地后高度必须归零");
  assert.ok(impactRes.damaged >= 2, `破冰下劈冲击波必须打伤周围 2 名敌人，实际 ${impactRes.damaged}`);
  assert.ok(impactRes.chilled >= 2, `破冰下劈与冰裂坑必须给敌人叠霜，实际 ${impactRes.chilled}`);
  assert.ok(impactRes.impactEv && impactRes.impactEv.crackedIce === true, `应触发冰面砸裂事件：${JSON.stringify(impactRes.impactEv)}`);
  await page.screenshot({ path: "/tmp/starblade-v0107-plunge-crack.png" });
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0107 破冰下劈全流程通过：低/高落差伤害 ${midAirRes.lowDmg} -> ${midAirRes.highDmg}，追击腾空 z=${midAirRes.midAirZ}px -> 落地砸裂冰面伤 ${impactRes.damaged} 敌并叠霜，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
