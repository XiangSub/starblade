// V0212 熔锻战锤锻打自动化验证：
// 1. 按节拍连砸同一带甲目标 3 下：第 1 下起拍、第 2 下精准锻打增伤、第 3 下护甲直接碎裂（armor=false、armorBroken=true、破防易伤 +35%）。
// 2. 节拍过慢（> forgeBeatMax）或过急（< forgeBeatMin）都会重置节拍，不会碎甲。
// 3. 切换目标连砸会重置节拍，不会跨目标碎甲。
// 4. 截取第 2 拍节拍环与第 3 拍三拍碎甲实机图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-hammer-forge.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const SHOT_RHYTHM = "/tmp/starblade-v0212-hammer-rhythm.png";
const SHOT_SHATTER = "/tmp/starblade-v0212-hammer-shatter.png";

async function main() {
  const port = process.env.PORT || String(17200 + Math.floor(Math.random() * 200));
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

    const res = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { createEnemy } = await import("/src/enemies.js");
      const { getHammerState, HAMMER_CONFIG } = await import("/src/content/hammer.js");
      const { droneStore } = await import("/src/companion.js");
      droneStore.equip("none");
      g.audio.muted = true;
      g.selectWeapon("hammer");

      function setupDuel(extraTarget = false) {
        g.startRun(true, false, "campaign", 2026212);
        g.player.invuln = 1e9;
        g.pillars = [];
        g.barrels = [];
        g.player.x = 720; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
        g.camX = 720; g.camY = 430;
        g.mouseX = g.viewW * 0.5 + 240; g.mouseY = g.viewH * 0.5;
        g.player.aimAngle = 0;
        const a = createEnemy("warden", 796, 430, 3, { elite: true });
        a.armor = true; a.knockImmune = true; a.hp = a.maxHp = 8000; a.stateTimer = 999;
        g.enemies = [a];
        let b = null;
        if (extraTarget) {
          b = createEnemy("warden", 620, 430, 3, { elite: true });
          b.armor = true; b.knockImmune = true; b.hp = b.maxHp = 8000; b.stateTimer = 999;
          g.enemies.push(b);
        }
        g.enemyGrid.rebuild(g.enemies);
        return { a, b };
      }

      function stepSec(sec) {
        const frames = Math.round(sec * 60);
        for (let i = 0; i < frames; i++) {
          g.hitstop = 0;
          g._stepPlaying(1 / 60);
          g.player.x = 720; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
        }
      }

      // 1) On-Beat 3-Hit Armor Shatter on Armored Elite Warden
      const { a } = setupDuel(false);
      g._trySlash();
      const beat1 = { ...getHammerState(g.player).lastForge };
      stepSec(0.62); // inside [0.44, 1.25]
      g.player.slashCd = 0;
      g._trySlash();
      const beat2 = { ...getHammerState(g.player).lastForge };
      stepSec(0.72); // inside [0.44, 1.25]
      g.player.slashCd = 0;
      g._trySlash();
      const beat3 = { ...getHammerState(g.player).lastForge };
      const armorAfter3 = a.armor;
      const armorBrokenAfter3 = !!a.armorBroken;
      const shatterTimerAfter3 = +(a.armorShatterTimer || 0).toFixed(2);
      const guardBrokenAfter3 = (a.breakDuration || 0) > 0;

      // Verify +35% vulnerability damage on shattered target vs fresh armored target
      const hpBeforeVuln = a.hp;
      g.damageEnemy(a, 100, false, 0, 0, false);
      const vulnDmgTaken = hpBeforeVuln - a.hp;

      // 2) Off-Beat TOO LATE (> 1.25s) resets rhythm
      const { a: lateTarget } = setupDuel(false);
      g._trySlash();
      stepSec(1.45);
      g.player.slashCd = 0;
      g._trySlash();
      const lateBeat = { ...getHammerState(g.player).lastForge };

      // 3) Off-Beat TOO EARLY (< 0.44s) resets rhythm
      const { a: earlyTarget } = setupDuel(false);
      g._trySlash();
      stepSec(0.20);
      g.player.slashCd = 0;
      g._trySlash();
      const earlyBeat = { ...getHammerState(g.player).lastForge };

      // 4) Switching target on Beat 3 resets rhythm instead of shattering Target B
      const { a: swA, b: swB } = setupDuel(true);
      g._trySlash();
      stepSec(0.60);
      g.player.slashCd = 0;
      g._trySlash();
      const preSwitchStacks = getHammerState(g.player).forgeStacks;
      stepSec(0.65);
      g.player.slashCd = 0;
      // Turn left to hit Target B!
      g.mouseX = g.viewW * 0.5 - 240; g.mouseY = g.viewH * 0.5;
      g.player.aimAngle = Math.PI;
      g._trySlash();
      const switchBeat = { ...getHammerState(g.player).lastForge };
      const swAArmor = swA.armor;
      const swBArmor = swB.armor;

      // Stage Beat 2 rhythm-ring shot (right inside glowing gold sweet-spot window!)
      const { a: shotA } = setupDuel(false);
      g._trySlash();
      stepSec(0.62);
      g.player.slashCd = 0;
      g._trySlash();
      stepSec(0.55); // in-beat gold shrinking ring ready for Beat 3!
      g._render();

      return {
        config: { min: HAMMER_CONFIG.forgeBeatMin, max: HAMMER_CONFIG.forgeBeatMax },
        beat1, beat2, beat3,
        armorAfter3, armorBrokenAfter3, shatterTimerAfter3, guardBrokenAfter3, vulnDmgTaken,
        lateBeat, lateArmor: lateTarget.armor,
        earlyBeat, earlyArmor: earlyTarget.armor,
        preSwitchStacks, switchBeat, swAArmor, swBArmor,
        shotTargetId: shotA.id,
      };
    });

    await page.screenshot({ path: SHOT_RHYTHM });

    // Trigger Beat 3 Shatter right now and capture explosion screenshot!
    await page.evaluate(() => {
      const g = window.__STARBLADE__;
      g.player.slashCd = 0;
      g._trySlash();
      g._stepPlaying(1 / 60);
      g._render();
    });
    await page.screenshot({ path: SHOT_SHATTER });

    console.log(JSON.stringify(res, null, 2));
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
    assert.equal(res.beat1.stacks, 1);
    assert.equal(res.beat2.stacks, 2);
    assert.equal(res.beat2.onBeat, true);
    assert.ok(res.beat2.bonusDmg > 0, "Beat 2 should deal heated forge bonus damage");
    assert.equal(res.beat3.stacks, 3);
    assert.equal(res.beat3.onBeat, true);
    assert.equal(res.beat3.armorShattered, true, "Beat 3 on-beat must shatter armor");
    assert.equal(res.armorAfter3, false, "Enemy armor flag must be stripped on Beat 3");
    assert.equal(res.armorBrokenAfter3, true);
    assert.ok(res.shatterTimerAfter3 >= 7.5);
    assert.equal(res.guardBrokenAfter3, true, "Beat 3 shatter must also break elite/boss guard");
    assert.equal(res.vulnDmgTaken, 135, `Expected 135 (+35% vuln) damage on shattered target, got ${res.vulnDmgTaken}`);
    assert.equal(res.lateBeat.onBeat, false);
    assert.equal(res.lateBeat.stacks, 1);
    assert.equal(res.lateArmor, true);
    assert.equal(res.earlyBeat.onBeat, false);
    assert.equal(res.earlyBeat.stacks, 1);
    assert.equal(res.earlyArmor, true);
    assert.equal(res.preSwitchStacks, 2);
    assert.equal(res.switchBeat.onBeat, false);
    assert.equal(res.switchBeat.stacks, 1);
    assert.equal(res.switchBeat.reason, "target_switch");
    assert.equal(res.swAArmor, true);
    assert.equal(res.swBArmor, true);

    console.log("V0212 Forge Warhammer rhythm armor-shatter verification PASSED!");
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();
