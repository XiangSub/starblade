// V0103 冻结三段：减速 -> 冰壳 -> 全冻；全冻敌人挨下一次重击必碎并溅射冰片打伤周围 + 联动 V0178 + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  FREEZE_STAGE,
  applyFrostBuildup,
  stepEnemyFreeze,
  speedMultForFreezeStage,
  bossShatterDamage,
  FREEZE_BOSS_GRACE,
} from "../src/freeze-stages.js";

// 1. 纯三段冻结状态机验证
{
  const e = { hp: 120, maxHp: 120, r: 18, vx: 100, vy: 0, isBoss: false };
  const s1 = applyFrostBuildup(e, 24);
  assert.equal(s1.stage, FREEZE_STAGE.CHILL, "第一次叠霜应进入 Stage 1 减速");
  assert.equal(speedMultForFreezeStage(s1.stage), 0.56);

  const s2 = applyFrostBuildup(e, 26);
  assert.equal(s2.stage, FREEZE_STAGE.SHELL, "叠霜 >=40 应进入 Stage 2 冰壳");
  assert.equal(speedMultForFreezeStage(s2.stage), 0.28);

  const s3 = applyFrostBuildup(e, 38);
  assert.equal(s3.stage, FREEZE_STAGE.FROZEN, "叠霜 >=80 应进入 Stage 3 全冻");
  assert.equal(s3.becameFrozen, true);
  assert.equal(e.frozen, true);
  assert.equal(speedMultForFreezeStage(s3.stage), 0);

  let thawed = false;
  for (let i = 0; i < 40; i++) {
    if (stepEnemyFreeze(e, 0.1).thawed) thawed = true;
  }
  assert.equal(thawed, true, "全冻结束后必须自然解冻");
  assert.equal(e.freezeStage, FREEZE_STAGE.NONE);
  console.log("[PASS] 纯三段冻结状态机通过：减速(0.56x) -> 冰壳(0.28x) -> 全冻(0x) -> 自然解冻");
}

// 1b. 首领：碎冰很痛但不能连着用，解冻或碎冰后有一段时间冻不住
{
  for (const maxHp of [5750, 13717, 26000]) assert.ok(bossShatterDamage(maxHp) <= maxHp * 0.08, `碎冰一次扣掉首领 ${bossShatterDamage(maxHp)}/${maxHp}，太多`);
  const boss = { hp: 13717, maxHp: 13717, r: 49, isBoss: true };
  let freezes = 0;
  for (let t = 0; t < 30; t += 0.1) { if (applyFrostBuildup(boss, 40).becameFrozen) freezes++; stepEnemyFreeze(boss, 0.1); }
  assert.ok(freezes >= 2 && freezes <= Math.ceil(30 / FREEZE_BOSS_GRACE), `一直叠霜 30 秒，首领被冻了 ${freezes} 次`);
  console.log(`[PASS] 首领 30 秒内只会被冻 ${freezes} 次，一次碎冰最多扣 8% 血`);
}

// 2. 浏览器实机验证（同屏展示三段视觉 + 全冻挨重击必碎 + 冰片打伤周围 + V0178 碎冰连音 + 两张 1280x720 截图）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18800 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_FREEZE__, null, { timeout: 15000 });

  // 进入裂渊城冰封水厂同屏排布 3 名敌人分别处于 Stage 1 减速 / Stage 2 冰壳 / Stage 3 全冻，并验证全冻 AI 静止 + 截图
  const stageRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const fz = window.__STARBLADE_FREEZE__;
    const { createEnemy } = await import("/src/enemies.js");
    g.audio.muted = true;
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    g.player.invuln = 1e9;
    g.player.x = 340; g.player.y = 385; g.player.vx = 0; g.player.vy = 0; g.player.aimAngle = 0;
    g.camX = 450; g.camY = 385;

    const eChill = createEnemy("rusher", 455, 275, 1);
    const eShell = createEnemy("rusher", 575, 385, 1);
    const eFrozen = createEnemy("rusher", 455, 495, 1);
    eChill.hp = eChill.maxHp = 600;
    eShell.hp = eShell.maxHp = 600;
    eFrozen.hp = eFrozen.maxHp = 600;
    eChill.alert = eShell.alert = eFrozen.alert = true;
    g.enemies = [eChill, eShell, eFrozen];

    fz.applyFrost(eChill, 24);  // Stage 1: 减速
    fz.applyFrost(eShell, 58);  // Stage 2: 冰壳
    fz.applyFrost(eFrozen, 95); // Stage 3: 全冻

    // 推进 0.25s 验证全冻敌人不动、减速/冰壳仍缓慢移动
    const fzX0 = eFrozen.x, fzY0 = eFrozen.y;
    for (let i = 0; i < 15; i++) g._stepPlaying(1 / 60);
    const frozenDrift = Math.hypot(eFrozen.x - fzX0, eFrozen.y - fzY0);

    // 重新摆放整洁错落队形拍三段冻结同屏截图
    eChill.x = 455; eChill.y = 275;
    eShell.x = 575; eShell.y = 385;
    eFrozen.x = 455; eFrozen.y = 495;
    g.camX = 465; g.camY = 385;
    g._render();

    return {
      stages: [eChill.freezeStage, eShell.freezeStage, eFrozen.freezeStage],
      frozenDrift: +frozenDrift.toFixed(2),
      diag: fz.getDiagnostics(),
    };
  });

  assert.deepEqual(stageRes.stages, [1, 2, 3], `应清晰呈现三段冻结 [1,2,3]，实际 ${JSON.stringify(stageRes.stages)}`);
  assert.ok(stageRes.frozenDrift < 2.0, `全冻敌人不得自主移动，实际位移 ${stageRes.frozenDrift}`);
  await page.screenshot({ path: "/tmp/starblade-v0103-freeze-stages.png" });

  // 测试全冻敌人挨下一次重击必碎，冰片打伤周围两名同伴，并触发 V0178 碎冰连音！
  const shatterRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const fz = window.__STARBLADE_FREEZE__;
    const { createEnemy } = await import("/src/enemies.js");
    const p = g.player;

    let shatterEvent = null;
    const unsub = g.events.on("freeze:shatter", ev => { shatterEvent = ev; });

    const target = createEnemy("rusher", 445, 385, 1);
    target.hp = target.maxHp = 800; // 高血量，普通重击打不死，但全冻必碎！
    const mateA = createEnemy("rusher", 535, 345, 1);
    mateA.hp = mateA.maxHp = 600;
    const mateB = createEnemy("rusher", 530, 435, 1);
    mateB.hp = mateB.maxHp = 600;
    g.enemies = [target, mateA, mateB];

    fz.applyFrost(target, 95); // 全冻！
    assert: ;
    // 站到目标左侧，触发太刀三段重击 (comboStep = 2 -> isHeavy = true)
    p.x = 375; p.y = 385; p.vx = 0; p.vy = 0; p.aimAngle = 0;
    p.comboStep = 2; p.comboReset = 0.5; p.slashCd = 0;
    g._trySlash();

    unsub();
    g.camX = 460; g.camY = 385;
    g._stepPlaying(1 / 60);
    g._stepPlaying(1 / 60);
    g._render();

    return {
      targetDead: target.hp <= 0 || !g.enemies.includes(target),
      mateADmg: 600 - mateA.hp,
      mateBDmg: 600 - mateB.hp,
      mateAChilled: mateA.freezeStage >= 1,
      shatterEvent: shatterEvent ? { hitNeighbors: shatterEvent.hitNeighbors, shardDmg: shatterEvent.shardDmg } : null,
      activeShards: fz.getDiagnostics().activeShards,
      chimeHits: window.__STARBLADE_ICE_CHIME__?.engine?.chain?.totalHits ?? 0,
    };
  });

  assert.equal(shatterRes.targetDead, true, "800 血全冻敌人挨重击必须瞬间必碎击杀");
  assert.ok(shatterRes.mateADmg >= 48 && shatterRes.mateBDmg >= 48, `冰片必须打伤周围同伴：A=${shatterRes.mateADmg}, B=${shatterRes.mateBDmg}`);
  assert.equal(shatterRes.mateAChilled, true, "飞溅冰片应给周围同伴附加寒霜");
  assert.ok(shatterRes.shatterEvent && shatterRes.shatterEvent.hitNeighbors === 2, `应触发 freeze:shatter 溅射 2 敌，实际 ${JSON.stringify(shatterRes.shatterEvent)}`);
  assert.ok(shatterRes.activeShards >= 8, `应生成可见飞溅冰片，实际 ${shatterRes.activeShards}`);
  assert.ok(shatterRes.chimeHits >= 1, `碎冰应自动联动 V0178 碎冰连音，实际 totalHits=${shatterRes.chimeHits}`);
  await page.screenshot({ path: "/tmp/starblade-v0103-freeze-shatter.png" });
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0103 冻结三段全流程通过：三段视觉 [1,2,3] + 全冻定身 + 重击必碎溅射 (${shatterRes.mateADmg}/${shatterRes.mateBDmg} 伤) + V0178 连音(${shatterRes.chimeHits})，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
