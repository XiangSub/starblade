// V0213 熔锻战锤铁砧弹反自动化验证：
// 1. 弹反近战突袭敌人（刺客）后，敌人的武器（暗影双镰）落在地上并标记敌人缴械；弹反远程弹幕（狙击手）同样震落对应武器（轨道狙击枪）。
// 2. 玩家走近自动拾取地上的敌械（以及 [T] 键拾取），地面积物消失、进入玩家手中。
// 3. 按 [T]（或短右键）向敌人投掷拾取的敌械，验证高速飞旋命中远处敌人造成高额伤害、破防与击退。
// 4. 截取「弹反敌械落地」与「投掷敌械命中」两张实机图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-hammer-anvil.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const SHOT_DROP = "/tmp/starblade-v0213-anvil-drop.png";
const SHOT_THROW = "/tmp/starblade-v0213-anvil-throw.png";

async function main() {
  const port = process.env.PORT || String(17300 + Math.floor(Math.random() * 200));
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

    // 1. Melee Parry Disarm -> Assassin drops「暗影双镰」on ground
    const step1 = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { createEnemy } = await import("/src/enemies.js");
      const { getHammerState } = await import("/src/content/hammer.js");
      const { droneStore } = await import("/src/companion.js");
      droneStore.equip("none");
      g.audio.muted = true;
      g.selectWeapon("hammer");
      g.startRun(true, false, "campaign", 2026213);
      g.player.invuln = 1e9;
      g.pillars = [];
      g.barrels = [];
      g.player.x = 640; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      g.camX = 680; g.camY = 430;
      g.mouseX = g.viewW * 0.5 + 240; g.mouseY = g.viewH * 0.5;
      g.player.aimAngle = 0;

      const ass = createEnemy("assassin", 726, 430, 3);
      ass.hp = ass.maxHp = 2000;
      ass.state = "lunge";
      ass.stateTimer = 0.3;
      g.enemies = [ass];
      g.enemyGrid.rebuild(g.enemies);

      // Parry!
      g._tryParry();
      const st = getHammerState(g.player);
      // Step past popTimer so drop settles cleanly on floor
      for (let i = 0; i < 16; i++) {
        g.hitstop = 0;
        g._stepPlaying(1 / 60);
      }
      g._render();
      return {
        dropsCount: st.droppedWeapons.length,
        dropName: st.droppedWeapons[0]?.name,
        dropKind: st.droppedWeapons[0]?.kind,
        dropX: +(st.droppedWeapons[0]?.x || 0).toFixed(1),
        dropY: +(st.droppedWeapons[0]?.y || 0).toFixed(1),
        disarmed: (ass.disarmedTimer || 0) > 0,
      };
    });
    await page.screenshot({ path: SHOT_DROP });

    // 2. Walk over dropped weapon -> auto-pickup -> throw with [T] -> hits distant enemy!
    const step2 = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { createEnemy } = await import("/src/enemies.js");
      const { getHammerState } = await import("/src/content/hammer.js");
      const st = getHammerState(g.player);

      const drop = st.droppedWeapons[0];
      // Walk player onto dropped weapon -> auto-pickup
      g.player.x = drop.x;
      g.player.y = drop.y;
      g._stepPlaying(1 / 60);
      const pickedName = st.heldWeapon?.name || null;
      const dropsAfterPickup = st.droppedWeapons.length;

      // Place a fresh heavy warden 290px to the right and aim directly at it
      const target = createEnemy("warden", g.player.x + 290, g.player.y, 3, { elite: true });
      target.hp = target.maxHp = 2000;
      target.stateTimer = 999;
      g.enemies = [target];
      g.enemyGrid.rebuild(g.enemies);
      g.camX = g.player.x + 120; g.camY = g.player.y;
      g.mouseX = g.viewW * 0.5 + 240; g.mouseY = g.viewH * 0.5;
      g.player.aimAngle = 0;
      const hpBefore = target.hp;

      // Throw with [T] key hook!
      g.weapon.onTKey(g);
      const heldAfterThrow = st.heldWeapon;
      const thrownInFlight = st.thrownWeapons.length;

      // Step 8 frames (mid-flight screenshot!)
      for (let i = 0; i < 8; i++) g._stepPlaying(1 / 60);
      g._render();
      return { pickedName, dropsAfterPickup, heldAfterThrow, thrownInFlight, hpBefore };
    });
    await page.screenshot({ path: SHOT_THROW });

    // 3. Finish projectile flight + test projectile parry disarm (sniper bullet -> 轨道狙击枪)
    const step3 = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { createEnemy } = await import("/src/enemies.js");
      const { getHammerState } = await import("/src/content/hammer.js");
      const st = getHammerState(g.player);
      const target = g.enemies[0];

      for (let i = 0; i < 30; i++) {
        g.hitstop = 0;
        g._stepPlaying(1 / 60);
      }
      const hpAfter = target.hp;
      const throwHits = st.anvilStats.throwHits;

      // Now test parrying a Sniper golden rail slug -> drops「轨道狙击枪」and test [T] pickup + right-click throw!
      const snp = createEnemy("sniper", g.player.x + 240, g.player.y, 2);
      snp.hp = snp.maxHp = 1500; snp.stateTimer = 999;
      g.enemies = [snp];
      g.enemyGrid.rebuild(g.enemies);
      g.spawnBullet(g.player.x + 52, g.player.y, Math.PI, 40, 18, "#f5c451", 9, false, true); // 锤子落地要 0.1 秒，子弹放慢些
      g.player.parryCd = 0;
      { const { quakeState } = await import("/src/content/hammer-quake.js"); quakeState(g.player).readyAt = -Infinity; g.player.slashSwingTimer = 0; g.weapon.rightClick(g); for (let i = 0; i < 9; i++) { g.hitstop = 0; g._stepPlaying(1 / 60); } } // 震地震落金弹
      const bulletDrop = st.droppedWeapons[st.droppedWeapons.length - 1];
      const bulletDropName = bulletDrop?.name || null;

      // Advance time past parry guard window (0.24s) and pick up with [T] + throw with short right-click!
      for (let i = 0; i < 18; i++) { g.hitstop = 0; g._stepPlaying(1 / 60); }
      if (!st.heldWeapon) g.weapon.onTKey(g);
      const heldBeforeRmb = st.heldWeapon?.name || null;
      g.weapon.rightClick(g);
      const thrownByRmb = st.heldWeapon === null && st.thrownWeapons.length > 0;

      return {
        dmgDealt: 2000 - hpAfter,
        throwHits,
        bulletDropName,
        heldBeforeRmb,
        thrownByRmb,
      };
    });

    const summary = { step1, step2, step3 };
    console.log(JSON.stringify(summary, null, 2));
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
    assert.equal(step1.dropsCount, 1);
    assert.equal(step1.dropName, "暗影双镰");
    assert.equal(step1.disarmed, true);
    assert.equal(step2.pickedName, "暗影双镰");
    assert.equal(step2.dropsAfterPickup, 0);
    assert.equal(step2.heldAfterThrow, null);
    assert.equal(step2.thrownInFlight, 1);
    assert.ok(step3.dmgDealt >= 120, `Thrown enemy weapon dealt too little dmg: ${step3.dmgDealt}`);
    assert.ok(step3.throwHits >= 1);
    assert.equal(step3.bulletDropName, "轨道狙击枪");
    assert.equal(step3.heldBeforeRmb, "轨道狙击枪");
    assert.equal(step3.thrownByRmb, true);

    console.log("V0213 Forge Warhammer Anvil Parry disarm-pickup-throw verification PASSED!");
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();
