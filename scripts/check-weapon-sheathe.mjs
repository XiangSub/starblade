// 每把兵器通用收械 / 拔刃 / [R] 键切换 / 初拔首击属性回归检查
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-weapon-sheathe.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14911 + Math.floor(Math.random() * 40));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url),
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});

let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });

  await page.addInitScript(() => {
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({
      met: true, lesson: "done", introSeen: true, ch1: 10, storyStep: 10,
      keys: ["harbor", "market", "forge", "ice"], been: ["city"],
    }));
  });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_SHEATHE__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(200);

  const report = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const sh = window.__STARBLADE_SHEATHE__;
    const { createEnemy } = await import("/src/enemies.js");
    const { startBowDraw, fireBowShot } = await import("/src/content/bow.js");
    const { getChainsawState } = await import("/src/content/chainsaw.js");
    const { getHammerState } = await import("/src/content/hammer.js");
    const { getAnchorState } = await import("/src/content/anchor.js");

    const step = (sec) => {
      const n = Math.ceil(sec * 60);
      for (let i = 0; i < n; i++) g._stepPlaying(1 / 60, 1 / 60);
    };

    const p = g.player;
    p.x = 740; p.y = 1715; p.invuln = 1e9;
    g.enemies = [];

    // 1. 城内开局默认和平收械状态
    const startPhase = p.sheathe?.phase;

    // 2. [R] 键拔刃 -> 进入 drawn；再按 [R] -> sheathing -> stowed
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyR" }));
    const afterRDrawStart = p.sheathe.phase;
    step(0.35);
    const afterRDrawDone = p.sheathe.phase;

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyR" }));
    const afterRSheatheStart = p.sheathe.phase;
    step(0.5);
    const afterRSheatheDone = p.sheathe.phase;

    // 3. 拔刃状态脱战和平走路 -> 自动优雅收械
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyR" }));
    step(0.35);
    assertDrawn: if (p.sheathe.phase !== "drawn") throw Error("Expected drawn before auto-sheathe check");
    p.sheathe.firstDrawGrace = 0;
    step(2.9);
    const afterAutoSheathe = p.sheathe.phase;

    // 4. 收械中途直接攻击 -> 立刻打断并瞬切拔刃（零卡手）
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyR" })); // draw
    step(0.35);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyR" })); // begin sheathing
    step(0.08);
    const midSheathe = p.sheathe.phase;
    p.slashCd = 0;
    g._trySlash();
    const afterCancelSlash = p.sheathe.phase;

    // 5. 逐把验证每一把兵器的初拔首击属性加成！
    const ids = (await import("/src/weapons.js")).WEAPONS.map(o => o.id);
    const perWeapon = {};
    for (const id of ids) {
      g.selectWeapon(id);
      p.x = 740; p.y = 1715; p.vx = 0; p.vy = 0; p.aimAngle = 0; p.slashCd = 0; p.slashSwingTimer = 0;
      const foe = createEnemy("rusher", 830, 1715, 1);
      foe.alert = true; foe.hp = foe.maxHp = 800;
      g.enemies = [foe];
      g.bullets = [];
      // 重置到完全收械 + 初拔就绪状态
      p.sheathe.phase = "stowed";
      p.sheathe.stow = 1;
      p.sheathe.firstDrawReady = true;
      p.sheathe.firstDrawCd = 0;
      p.sheathe.firstDrawGrace = 0;
      if (id === "katana" && p.iaijutsu) { p.iaijutsu.ready = false; p.iaijutsu.idle = 0; }

      const beforeCount = p.sheathe.triggerCount;
      if (id === "bow") {
        startBowDraw(g);
        g.lmbDown = true;
        step(0.42); // 2.0x 加速拉弦 -> 0.42s 就达到 0.8s 满弦！
        const drawTimeFast = p.bowState.drawTime;
        const shot = fireBowShot(g);
        g.lmbDown = false;
        perWeapon[id] = {
          triggered: p.sheathe.triggerCount > beforeCount,
          drawTimeFast: +drawTimeFast.toFixed(2),
          pierce: !!shot?.arrow?.pierce,
          firstDrawName: p.sheathe.lastFirstDraw?.name,
        };
      } else if (id === "chainsaw") {
        const cs = getChainsawState(p);
        cs.fuel = 50; cs.grindTime = 0; cs.heatMult = 1;
        g.weapon.onPrimaryDown(g);
        perWeapon[id] = {
          triggered: p.sheathe.triggerCount > beforeCount,
          heatMult: cs.heatMult,
          fuelAfter: cs.fuel,
          freeFuelT: +p.sheathe.sawFreeFuelT.toFixed(2),
          firstDrawName: p.sheathe.lastFirstDraw?.name,
        };
        g.weapon.onPrimaryUp(g);
      } else {
        g._trySlash();
        if (g.weapon.ranged) step(0.12); // 子弹要飞一小会儿
        perWeapon[id] = {
          triggered: p.sheathe.triggerCount > beforeCount,
          phaseNow: p.sheathe.phase,
          foeDamaged: foe.hp < foe.maxHp,
          firstDrawName: p.sheathe.lastFirstDraw?.name,
          extra: id === "daggers" ? p.speedBoostTimer > 0
            : id === "gauntlets" ? (p.gauntletFury?.ki || 0) >= 3
            : id === "anchor" ? (getAnchorState(p).chainLen || 1) >= 1.8
            : id === "pistols" ? p.guns.hot
            : id === "hammer" ? (getHammerState(p).forgeStacks || 0) >= 1
            : true,
        };
      }
      step(0.25);
    }

    // 6. 回归保护：太刀居合闪光过期后再出刀，绝不能被收械系统强行改成真·居合必暴
    g.selectWeapon("katana");
    p.x = 740; p.y = 1715; p.vx = 0; p.vy = 0; p.aimAngle = 0; p.slashCd = 0; p.slashSwingTimer = 0;
    g.enemies = [];
    p.sheathe.phase = "stowed";
    p.sheathe.stow = 1;
    p.sheathe.firstDrawReady = true;
    p.sheathe.firstDrawCd = 0;
    p.sheathe.firstDrawGrace = 0;
    p.iaijutsu = { idle: 1.2, ready: true, flashTimer: 0, lastDraw: null };
    g._trySlash();
    const lateKatanaDraw = p.iaijutsu?.lastDraw || null;

    return {
      startPhase, afterRDrawStart, afterRDrawDone, afterRSheatheStart, afterRSheatheDone,
      afterAutoSheathe, midSheathe, afterCancelSlash, perWeapon, lateKatanaDraw,
    };
  });

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  assert.equal(report.startPhase, "stowed", "城内和平开局应为收械状态");
  assert.equal(report.afterRDrawStart, "drawing", "按 R 应开始拔刃");
  assert.equal(report.afterRDrawDone, "drawn", "拔刃结束后应进入持械");
  assert.equal(report.afterRSheatheStart, "sheathing", "再按 R 应开始收械");
  assert.equal(report.afterRSheatheDone, "stowed", "收械完成后应归位 stowed");
  assert.equal(report.afterAutoSheathe, "stowed", "脱战和平走动应自动收械");
  assert.equal(report.midSheathe, "sheathing");
  assert.equal(report.afterCancelSlash, "drawing", "收械中途攻击应立刻打断并无缝拔刃");

  for (const [id, info] of Object.entries(report.perWeapon)) {
    assert.equal(info.triggered, true, `${id} 初拔首击未触发`);
    assert.ok(info.firstDrawName, `${id} 缺少初拔名称`);
    if (id === "bow") {
      assert.ok(info.drawTimeFast >= 0.78, `冰弦弓初拔 2x 蓄力未生效：${info.drawTimeFast}`);
      assert.equal(info.pierce, true, "冰弦弓初拔首箭应必带穿透");
    } else if (id === "chainsaw") {
      assert.ok(info.heatMult >= 1.8, `链锯拉绳点火预热不足：${info.heatMult}`);
      assert.ok(info.fuelAfter >= 65, `链锯拉绳点火未补油：${info.fuelAfter}`);
      assert.ok(info.freeFuelT >= 0.9, "链锯拉绳点火免耗油未生效");
    } else {
      assert.equal(info.foeDamaged, true, `${id} 拔刀首击未命中敌人`);
      assert.equal(info.extra, true, `${id} 初拔专属特性未生效`);
    }
  }

  assert.equal(report.lateKatanaDraw?.isJust, false, "太刀居合闪光过期后不应判定为真·居合");
  assert.equal(Boolean(report.lateKatanaDraw?.forceCrit), false, "太刀居合闪光过期后不应强行必暴");

  console.log(JSON.stringify(report, null, 2));
  console.log("每把兵器收械/拔刃/R键切换/初拔首击检查全部通过");
} finally {
  await browser?.close();
  server.kill();
}
