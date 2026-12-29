// V0129 寒系词缀：零度光环（寒环降体温+定期脉冲）、冰刺护甲（轻击弹射 3 枚可弹反冰刺，重击击碎护甲）、雪盲（暴雪视野收束，击中施法者破除）+ 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(19220 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_FROST_AFFIXES__ && !!window.__STARBLADE_BODY_TEMP__, null, { timeout: 15000 });

  // 场景 A：零度光环（左）+ 冰刺护甲（右）同框实测：零度光环降体温、轻击触发 3 枚可弹反冰刺反击、重击击碎冰刺护甲！
  const resA = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const fa = window.__STARBLADE_FROST_AFFIXES__;
    const bt = window.__STARBLADE_BODY_TEMP__;
    const { createEnemy, ELITE_AFFIXES } = await import("/src/enemies.js");
    g.audio.muted = true;
    if (window.__STARBLADE_COMPANION__) window.__STARBLADE_COMPANION__.update = () => {};
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    if (g.world?.map?.cars) g.world.map.cars.length = 0;
    g.player.invuln = 1e9;
    g._clearBullets();
    g.enemies.length = 0;
    fa._reset();

    const registeredIds = ELITE_AFFIXES.map(a => a.id);

    const p = g.player;
    // 先暖刀清掉太刀初段居合暴击，确保后续轻击测冰刺反击纯粹稳定
    p.x = 435; p.y = 365; p.vx = 0; p.vy = 0; p.aimAngle = 0;
    p.comboStep = 0; p.slashCd = 0;
    g._trySlash();
    for (let i = 0; i < 16; i++) g._stepPlaying(1 / 60);

    // 1. 生成零度光环精英（左）与冰刺护甲精英（右）
    const zeroElite = createEnemy("cryo_sprayer", 320, 365, 1, { elite: true, affixId: "zero_aura" });
    zeroElite.alert = true;
    zeroElite.hp = 800; zeroElite.maxHp = 800; zeroElite.affixTimer = 0.55;
    const thornElite = createEnemy("frost_hermit", 510, 365, 1, { elite: true, affixId: "ice_thorn" });
    thornElite.alert = true;
    thornElite.hasShell = false; thornElite.armor = false; // 裸躯测试轻/重刀直击冰刺护甲！
    thornElite.hp = 800; thornElite.maxHp = 800;
    g.enemies.push(zeroElite, thornElite);

    // 2. 验证零度光环在 175px 内持续吸走体温并触发脉冲
    p.x = 420; p.y = 365; p.vx = 0; p.vy = 0;
    bt.state.temp = 96;
    const tempBefore = bt.state.temp;
    for (let f = 0; f < 45; f++) {
      zeroElite.x = 320; zeroElite.y = 365; zeroElite.vx = 0; zeroElite.vy = 0;
      thornElite.x = 515; thornElite.y = 365; thornElite.vx = 0; thornElite.vy = 0;
      g._stepPlaying(1 / 60);
    }
    const tempDropZeroAura = +(tempBefore - bt.state.temp).toFixed(1);
    const zeroAuraPulses = fa.stats.zeroAuraPulses;

    // 3. 轻击冰刺护甲精英 -> 弹射 3 枚可弹反冰刺（gold=true, isIceThorn=true）！
    p.x = 445; p.y = 365; p.aimAngle = 0; p.comboStep = 0; p.comboReset = 0; p.slashCd = 0;
    g._clearBullets();
    g._trySlash();
    for (let f = 0; f < 5; f++) g._stepPlaying(1 / 60);
    const thornBullets = g.bullets.filter(b => b.isIceThorn && b.gold && !b.friendly);
    const thornVolleys = fa.stats.thornVolleys;

    // 固定画面截 Shot 1：左侧零度光环精英寒环 + 中央浪人 + 右侧冰刺护甲精英 6 枚环绕冰刺 + 正在飞出的 3 枚反击冰刺！
    zeroElite.x = 320; zeroElite.y = 365;
    thornElite.x = 535; thornElite.y = 365;
    p.x = 438; p.y = 365; p.vx = 0; p.vy = 0;
    g.camX = 435; g.camY = 360;
    g._render();
    return {
      registeredIds,
      tempDropZeroAura,
      zeroAuraPulses,
      thornBulletCount: thornBullets.length,
      thornVolleys,
    };
  });

  assert.ok(
    resA.registeredIds.includes("zero_aura") && resA.registeredIds.includes("ice_thorn") && resA.registeredIds.includes("snowblind"),
    `三种寒系词缀必须注册进 ELITE_AFFIXES，实际: ${resA.registeredIds}`,
  );
  assert.ok(resA.tempDropZeroAura >= 24 && resA.zeroAuraPulses >= 1, `零度光环应持续降体温并脉冲：drop=${resA.tempDropZeroAura}, pulses=${resA.zeroAuraPulses}`);
  assert.equal(resA.thornBulletCount, 3, `轻击冰刺护甲应弹射 3 枚可弹反冰刺，实际 ${resA.thornBulletCount}`);
  assert.ok(resA.thornVolleys >= 1, "应记录冰刺护甲反击次数");
  await page.screenshot({ path: "/tmp/starblade-v0129-zero-and-thorns.png" });

  // 验证重击击碎冰刺护甲，再切到场景 B：雪盲精英触发暴雪视野收束 -> 击中施法者立即破除！
  const resB = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const fa = window.__STARBLADE_FROST_AFFIXES__;
    const { createEnemy } = await import("/src/enemies.js");
    const p = g.player;
    const thornElite = g.enemies.find(e => e.affix?.id === "ice_thorn");

    // 重击三段（comboStep = 2 且 comboReset > 0 -> isHeavyHit=true）直接击碎冰刺护甲！
    p.x = thornElite.x - 58; p.y = thornElite.y; p.aimAngle = 0; p.comboReset = 1.2; p.comboStep = 2; p.slashCd = 0;
    g._trySlash();
    for (let f = 0; f < 4; f++) g._stepPlaying(1 / 60);
    const thornBroken = fa.stats.thornArmorBroken >= 1 && (thornElite?.iceThornBrokenTimer || 0) > 0;

    // 场景 B：清场并生成「雪盲」精英，自动触发雪盲暴雪视野收束！
    g.enemies.length = 0;
    g._clearBullets();
    fa._reset();
    p.x = 440; p.y = 360; p.vx = 0; p.vy = 0; p.aimAngle = 0;
    const blindElite = createEnemy("frost_sniper", 580, 360, 1, { elite: true, affixId: "snowblind" });
    blindElite.alert = true;
    blindElite.hp = 600; blindElite.maxHp = 600;
    blindElite.affixTimer = 0.15;
    g.enemies.push(blindElite);

    let snowblindEvt = 0;
    const unsub = g.events.on("frost:snowblind_trigger", () => snowblindEvt++);
    for (let f = 0; f < 30; f++) {
      blindElite.x = 565; blindElite.y = 360; blindElite.vx = 0; blindElite.vy = 0;
      g._stepPlaying(1 / 60);
    }
    unsub();

    const activeTimer = fa.snowblindTimer;
    const activeIntensity = fa.snowblindIntensity;
    g.camX = 465; g.camY = 360;
    g._render();
    return { thornBroken, snowblindEvt, activeTimer, activeIntensity };
  });

  assert.equal(resB.thornBroken, true, "重击必须能击碎冰刺护甲并进入再生冷却");
  assert.ok(resB.snowblindEvt >= 1 && resB.activeTimer > 1.5 && resB.activeIntensity > 0.7, `雪盲精英必须触发暴雪视野收束：evt=${resB.snowblindEvt}, timer=${resB.activeTimer}, intensity=${resB.activeIntensity}`);
  await page.screenshot({ path: "/tmp/starblade-v0129-snowblind.png" });

  // 验证击中雪盲施法者立即破除雪盲！
  const clearRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const fa = window.__STARBLADE_FROST_AFFIXES__;
    const p = g.player;
    const blindElite = g.enemies.find(e => e.affix?.id === "snowblind");
    p.x = blindElite.x - 62; p.y = blindElite.y; p.aimAngle = 0; p.slashCd = 0; p.comboStep = 0;
    g._trySlash();
    g._stepPlaying(1 / 60);
    return { timerAfterHit: fa.snowblindTimer, dispersed: fa.stats.snowblindDispersed };
  });

  assert.equal(clearRes.timerAfterHit, 0, "击中雪盲施法者必须立刻破除雪盲");
  assert.ok(clearRes.dispersed >= 1, "应记录破除雪盲次数");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0129 寒系词缀全流程通过：零度光环降体温 ${resA.tempDropZeroAura}° + 冰刺护甲弹射 ${resA.thornBulletCount} 刺且重击可碎 + 雪盲收束视野(intensity=${resB.activeIntensity.toFixed(2)})且击中即破，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
