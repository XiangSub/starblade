// V0214 熔锻战锤擦弹反击自动化验证：
// 1. 冲刺擦弹进入反击窗（p.riposte > 0），挥锤触发「巨匠虚影 · 隔空落锤」。
// 2. 验证巨匠虚影锚点位于主角身后（与朝向点积 < 0），且远程熔金巨锤精准锁定 340px 外的精英敌人（远超近战与常规冲击波半径）。
// 3. 验证隔空落锤不触发砸空硬直，落地造成高额范围暴击伤害、破防眩晕并清除落点周围敌方弹幕。
// 4. 截取「巨匠虚影浮现 + 隔空巨锤下落」与「隔空落锤爆裂命中」两张实机图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-hammer-counter.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const SHOT_WINDUP = "/tmp/starblade-v0214-phantom-windup.png";
const SHOT_IMPACT = "/tmp/starblade-v0214-phantom-impact.png";

async function main() {
  const port = process.env.PORT || String(17400 + Math.floor(Math.random() * 200));
  const server = spawn(process.execPath, ["server.mjs"], {
    cwd: ROOT,
    env: { ...process.env, PORT: port, NO_OPEN: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  let browser;
  try {
    await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(() => { throw Error("Server failed to start"); }),
    ]);
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
    page.on("pageerror", err => errors.push(err.message));

    await page.goto("http://127.0.0.1:" + port);
    await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });

    const pre = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      g._loop = () => {}; // 时间只由下面的步进推进，截图慢也不会多走几帧
      const { createEnemy } = await import("/src/enemies.js");
      const { getHammerState } = await import("/src/content/hammer.js");
      const { droneStore } = await import("/src/companion.js");
      droneStore.equip("none");
      g.audio.muted = true;
      g.selectWeapon("hammer");
      g.startRun(true, false, "campaign", 2026214);
      g.player.invuln = 1e9;
      g.pillars = [];
      g.barrels = [];
      g.player.x = 520; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      g.camX = 680; g.camY = 430;
      g.mouseX = g.viewW * 0.5 + 320; g.mouseY = g.viewH * 0.5;
      g.player.aimAngle = 0;

      // Distant Elite Warden 340px away — far beyond hammer melee (138px) & shockwave (184px)!
      const distant = createEnemy("warden", 860, 430, 3, { elite: true });
      distant.hp = distant.maxHp = 3000;
      distant.stateTimer = 999;
      const nearbyAdd = createEnemy("shooter", 910, 495, 2);
      nearbyAdd.hp = nearbyAdd.maxHp = 1500;
      nearbyAdd.stateTimer = 999;
      g.enemies = [distant, nearbyAdd];
      g.enemyGrid.rebuild(g.enemies);

      // Put 3 enemy bullets around the distant warden to verify bullet clearing on phantom impact!
      g.spawnBullet(845, 405, Math.PI, 40, 10, "#ff3b6b", 8, false);
      g.spawnBullet(880, 455, Math.PI, 40, 10, "#ff3b6b", 8, false);
      g.spawnBullet(830, 450, Math.PI, 40, 10, "#ff3b6b", 8, false);

      // Trigger genuine Perfect Dodge / Graze by dashing past a nearby enemy bullet!
      g.spawnBullet(548, 430, Math.PI, 260, 10, "#ff3b6b", 8, false);
      g._tryDash();
      const riposteAfterGraze = g.player.riposte;
      const dodgesAfterGraze = g.stats.perfectDodges;

      // Keep hero framed cleanly and unleash Graze Counter!
      g.player.x = 520; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      g.player.dashTimer = 0;
      g.player.aimAngle = 0;
      g._trySlash();

      const st = getHammerState(g.player);
      const strike = st.phantomStrikes[0];
      const dotBehind = strike ? (strike.anchorX - g.player.x) * Math.cos(strike.aim) + (strike.anchorY - g.player.y) * Math.sin(strike.aim) : 0;

      // Step 5 frames (0.083s, mid-descent windup!) so both Forge Master Phantom & descending spectral hammer are crisp!
      for (let i = 0; i < 5; i++) {
        g.hitstop = 0;
        g._stepPlaying(1 / 60);
        g.player.x = 520; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      }
      g._render();

      return {
        riposteAfterGraze,
        dodgesAfterGraze,
        whiffActive: !!g.player.hammerWhiffActive,
        strikesActive: st.phantomStrikes.length,
        dotBehind: +dotBehind.toFixed(1),
        locked: !!strike?.locked,
        strikeDist: strike ? +Math.hypot(strike.targetX - g.player.x, strike.targetY - g.player.y).toFixed(1) : 0,
        hpBefore: distant.hp,
      };
    });
    await page.screenshot({ path: SHOT_WINDUP });

    // Step past windup (0.16s) so remote spectral hammer slams down on the distant Warden!
    const post = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { getHammerState } = await import("/src/content/hammer.js");
      const st = getHammerState(g.player);
      for (let i = 0; i < 60 && !st.counterStats?.impacts; i++) {
        g.hitstop = 0;
        g._stepPlaying(1 / 60);
        g.player.x = 520; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      }
      g._render();
      const distant = g.enemies[0];
      const nearbyAdd = g.enemies[1];
      return {
        distantDmg: 3000 - (distant?.hp ?? 0),
        addDmg: 1500 - (nearbyAdd?.hp ?? 0),
        distantStun: +(distant?.stunTimer || 0).toFixed(2),
        distantBreak: (distant?.breakDuration || 0) > 0,
        counterStats: { ...st.counterStats },
      };
    });
    await page.screenshot({ path: SHOT_IMPACT });

    console.log(JSON.stringify({ pre, post }, null, 2));
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
    assert.ok(pre.riposteAfterGraze > 1.0, "Graze did not arm riposte");
    assert.ok(pre.dodgesAfterGraze >= 1);
    assert.equal(pre.whiffActive, false, "Remote graze-counter must NOT trigger whiff stagger");
    assert.equal(pre.strikesActive, 1);
    assert.ok(pre.dotBehind < -20, `Forge Master Phantom must materialize BEHIND player, dot=${pre.dotBehind}`);
    assert.equal(pre.locked, true, "Remote hammer must lock onto distant target");
    assert.ok(pre.strikeDist >= 300, `Remote strike distance too short: ${pre.strikeDist}`);
    assert.ok(post.distantDmg >= 145, `Distant enemy took too little phantom slam dmg: ${post.distantDmg}`);
    assert.ok(post.addDmg >= 145, `Nearby enemy in AoE took too little dmg: ${post.addDmg}`);
    assert.ok(post.distantStun >= 0.85, `Distant enemy stun too short: ${post.distantStun}`);
    assert.equal(post.distantBreak, true, "Distant elite guard should break on phantom slam");
    assert.ok(post.counterStats.impacts >= 1);
    assert.ok(post.counterStats.bulletsCleared >= 3, `Expected >= 3 enemy bullets cleared around crater, got ${post.counterStats.bulletsCleared}`);

    console.log("V0214 Forge Warhammer Graze-Counter Phantom Slam verification PASSED!");
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();
