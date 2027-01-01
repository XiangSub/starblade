// V0215 熔锻战锤精通检查：地震 / 投锤 / 附魔三条路线、玩法改造实测、道场面板三路线 + 各自五步教学与持久化。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-hammer-mastery.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const ROOT = new URL("../", import.meta.url);
const R = await import("../src/content/hammer-routes.js");
assert.equal(R.HAMMER_ROUTES.length, 3);
assert.deepEqual(R.HAMMER_ROUTES.map(r => r.id), ["quake", "throw", "enchant"]);
assert.deepEqual(R.HAMMER_ROUTES.map(r => r.name), ["地震", "投锤", "附魔"]);
for (const r of R.HAMMER_ROUTES) {
  assert.ok(r.tag && r.desc && r.color);
  const steps = R.HAMMER_ROUTE_STEPS[r.id];
  assert.equal(steps.length, 5, `${r.id} 应有五步教学`);
  assert.equal(new Set(steps.map(s => s.title)).size, 5, `${r.id} 步骤标题重复`);
}
assert.equal(R.HAMMER_BASE_DOJO_STEPS.length, 5);
const d0 = { activeRoute: "quake", bestMs: {}, clears: {}, updatedAt: 0 };
const t1 = R.recordHammerRouteTime(d0, "throw", 4800);
assert.equal(t1.isNewRecord, true); assert.equal(t1.bestMs, 4800);
const t2 = R.recordHammerRouteTime(d0, "throw", 5600);
assert.equal(t2.isNewRecord, false); assert.equal(t2.bestMs, 4800);
const t3 = R.recordHammerRouteTime(d0, "throw", 3900);
assert.equal(t3.isNewRecord, true); assert.equal(t3.bestMs, 3900);

const { chromium } = createRequire(import.meta.url)("playwright-core");
const SHOT_DOJO = "/tmp/starblade-v0215-hammer-dojo.png";
const SHOT_THROW = "/tmp/starblade-v0215-hammer-throw.png";

async function main() {
  const port = process.env.PORT || String(17500 + Math.floor(Math.random() * 200));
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
    browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });

    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_DOJO__ && window.__STARBLADE_HAMMER_ROUTES__, null, { timeout: 15000 });
    await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });

    // 1) Open Weapon Dojo UI and inspect Hammer 3-route selector + persistence
    await page.evaluate(() => window.__STARBLADE__.selectWeapon("hammer")); // 道场只列手里这把
    await page.click("#btn-armory");
    await page.evaluate(() => document.getElementById("btn-weapon-dojo")?.scrollIntoView({ block: "center" }));
    await page.click("#btn-weapon-dojo");
    await page.waitForSelector('[data-hammer-route-row="quake"]', { timeout: 5000 });
    await page.evaluate(() => {
      const card = document.querySelector('[data-weapon="hammer"]');
      for (const el of [document.querySelector("#weapon-dojo-overlay .dojo-modal"), document.getElementById("dojo-grid"), document.getElementById("weapon-dojo-overlay")]) {
        if (el && el.scrollHeight > el.clientHeight) el.scrollTop = el.scrollHeight;
      }
      card?.scrollIntoView({ block: "end" });
    });
    await page.waitForTimeout(120);
    await page.screenshot({ path: SHOT_DOJO });

    const menu = await page.evaluate(() => ({
      rows: [...document.querySelectorAll("[data-hammer-route-row]")].map(el => ({
        id: el.dataset.hammerRouteRow,
        name: el.querySelector(".dojo-route-name")?.textContent,
        select: !!el.querySelector("[data-hammer-route-select]"),
        train: !!el.querySelector("[data-dojo-start-hammer-route]"),
      })),
      active: document.querySelector("[data-hammer-route-select].active")?.dataset.hammerRouteSelect,
    }));
    assert.deepEqual(menu.rows.map(r => r.id), ["quake", "throw", "enchant"]);
    assert.deepEqual(menu.rows.map(r => r.name), ["地震", "投锤", "附魔"]);
    assert.equal(menu.active, "quake");

    await page.click('[data-hammer-route-select="throw"]');
    const selThrow = await page.evaluate(() => ({
      active: document.querySelector("[data-hammer-route-select].active")?.dataset.hammerRouteSelect,
      store: window.__STARBLADE_HAMMER_ROUTES__.getActiveId(),
      saved: JSON.parse(localStorage.getItem("starblade_hammer_routes_v1") || "{}").activeRoute,
    }));
    assert.deepEqual(selThrow, { active: "throw", store: "throw", saved: "throw" });

    // 2) Live gameplay verification of ALL 3 routes + complete 5-step Dojo runs for all 3 routes!
    const live = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const dojo = window.__STARBLADE_DOJO__;
      const routes = window.__STARBLADE_HAMMER_ROUTES__;
      const { createEnemy } = await import("/src/enemies.js");
      const { getHammerState } = await import("/src/content/hammer.js");
      const { droneStore } = await import("/src/companion.js");
      droneStore.equip("none");
      g.audio.muted = true;
      dojo.closeMenu();

      const stepSec = sec => {
        const n = Math.round(sec * 60);
        for (let i = 0; i < n; i++) { g.hitstop = 0; g._stepPlaying(1 / 60); }
      };

      // --- Test A: Route 1 (地震) cascading 3 aftershocks ---
      routes.setActive("quake");
      g.selectWeapon("hammer");
      g.startRun(true, false, "campaign", 2026215);
      g.player.invuln = 1e9; g.pillars = []; g.barrels = [];
      g.player.x = 500; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      g.camX = 660; g.camY = 430;
      g.mouseX = g.viewW * 0.5 + 300; g.mouseY = g.viewH * 0.5;
      g.player.aimAngle = 0;
      g.player.comboStep = 1; g.player.comboReset = 0.68; g.player.slashCd = 0;
      const farE = createEnemy("warden", 860, 430, 3);
      farE.hp = farE.maxHp = 3000; farE.stateTimer = 999; farE.knockImmune = true;
      farE.x = 500 + 170 + farE.r; // 第一下的冲击波最远到 157，余震最远到 182：站在两者中间，只有余震够得到
      g.enemies = [farE]; g.enemyGrid.rebuild(g.enemies);
      g._trySlash();
      const atOnce = 3000 - farE.hp;
      stepSec(0.65);
      const quakeRes = {
        aftershocksFired: getHammerState(g.player).masteryStats.aftershocks,
        atOnce, farDmg: 3000 - farE.hp,
      };

      // --- Test B: Route 3 (附魔) ignite fire/frost/bolt runes + proc ---
      routes.setActive("enchant");
      g.startRun(true, false, "campaign", 2026216);
      g.player.invuln = 1e9; g.pillars = []; g.barrels = [];
      g.player.x = 640; g.player.y = 430; g.player.aimAngle = 0;
      g.camX = 680; g.camY = 430;
      g.mouseX = g.viewW * 0.5 + 240; g.mouseY = g.viewH * 0.5;
      const e1 = createEnemy("warden", 724, 430, 3); e1.hp = e1.maxHp = 3000; e1.stateTimer = 999; e1.knockImmune = true;
      const e2 = createEnemy("warden", 810, 450, 3); e2.hp = e2.maxHp = 3000; e2.stateTimer = 999; e2.knockImmune = true;
      g.enemies = [e1, e2]; g.enemyGrid.rebuild(g.enemies);
      const runesSeen = [];
      for (let k = 0; k < 3; k++) {
        g.weapon.onTKey(g);
        runesSeen.push(getHammerState(g.player).enchant.rune.id);
        g.player.slashCd = 0;
        g._trySlash();
      }
      const enchantRes = {
        runesSeen,
        procs: getHammerState(g.player).masteryStats.enchantProcs,
        chilled: (e1.chillTimer || 0) > 0,
        burned: (e1.burnTimer || 0) > 0,
      };

      // --- Test C: Complete ALL 3 routes' 5-step Dojo tutorials end-to-end! ---
      const dojoClears = {};
      for (const rid of ["quake", "throw", "enchant"]) {
        dojo.startHammerRoute(rid);
        for (let step = 0; step < 5; step++) {
          const cur = dojo.steps[dojo.stepIndex];
          const p = g.player;
          g.camX = p.x + 120; g.camY = p.y;
          g.mouseX = g.viewW * 0.5 + 260; g.mouseY = g.viewH * 0.5;
          p.aimAngle = 0;
          if (cur.id.includes("phantom")) {
            g._tryDash();
            p.x = g.arenaW * 0.42; p.y = g.arenaH * 0.52; p.dashTimer = 0; p.aimAngle = 0;
            g._trySlash();
            stepSec(0.22);
          } else if (cur.id.includes("forge")) {
            p.slashCd = 0; g._trySlash();
            stepSec(0.60); p.x = g.arenaW * 0.42; p.y = g.arenaH * 0.52; p.slashCd = 0; g._trySlash();
            stepSec(0.65); p.x = g.arenaW * 0.42; p.y = g.arenaH * 0.52; p.slashCd = 0; g._trySlash();
            stepSec(0.35);
          } else if (cur.id === "throw-launch" || cur.id === "throw-pierce" || cur.id === "throw-catch") {
            g.weapon.onTKey(g);
            stepSec(0.95);
          } else if (cur.id === "enchant-ignite") {
            g.weapon.onTKey(g);
          } else if (cur.id === "enchant-proc") {
            g.weapon.onTKey(g);
            p.slashCd = 0; g._trySlash();
          } else if (cur.id === "enchant-switch") {
            g.weapon.onTKey(g);
            p.slashCd = 0; g._trySlash();
          } else {
            p.slashCd = 0; g._trySlash();
            stepSec(0.65);
          }
          // Tick dojo update to advance step
          dojo.update(0.05);
        }
        dojoClears[rid] = {
          completed: dojo.completed,
          stepIndex: dojo.stepIndex,
          stuckId: dojo.steps[dojo.stepIndex]?.id || null,
          bestMs: routes.getBest(rid),
        };
        dojo.stop(false, false);
      }

      // --- Test D: Route 2 (投锤) live boomerang throw & screenshot ---
      routes.setActive("throw");
      g.selectWeapon("hammer");
      g.startRun(true, false, "campaign", 2026217);
      g.player.invuln = 1e9; g.pillars = []; g.barrels = [];
      g.player.x = 520; g.player.y = 430; g.player.vx = 0; g.player.vy = 0;
      g.camX = 680; g.camY = 430;
      g.mouseX = g.viewW * 0.5 + 300; g.mouseY = g.viewH * 0.5;
      g.player.aimAngle = 0;
      const t1 = createEnemy("warden", 690, 430, 3); t1.hp = t1.maxHp = 2000; t1.stateTimer = 999; t1.knockImmune = true;
      const t2 = createEnemy("shooter", 745, 430, 3); /* 投锤飞 278 就往回走 */ t2.hp = t2.maxHp = 2000; t2.stateTimer = 999; t2.knockImmune = true;
      g.enemies = [t1, t2]; g.enemyGrid.rebuild(g.enemies);
      g.weapon.onTKey(g);
      stepSec(0.16);
      g._render();
      return { quakeRes, enchantRes, dojoClears, inFlight: !!getHammerState(g.player).thrownHammer };
    });

    await page.screenshot({ path: SHOT_THROW });

    // Finish boomerang return & verify double-pass hits + catch!
    const throwFinish = await page.evaluate(async () => {
      const g = window.__STARBLADE__;
      const { getHammerState } = await import("/src/content/hammer.js");
      for (let i = 0; i < 65; i++) { g.hitstop = 0; g._stepPlaying(1 / 60); }
      return {
        caught: getHammerState(g.player).masteryStats.hammerCatches,
        lastOp: g.lastHammerRouteOp,
        t1Dmg: 2000 - (g.enemies[0]?.hp ?? 0),
        t2Dmg: 2000 - (g.enemies[1]?.hp ?? 0),
      };
    });

    console.log(JSON.stringify({ menu, selThrow, live, throwFinish }, null, 2));
    assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
    assert.equal(live.quakeRes.aftershocksFired, 3, "Quake route must fire 3 cascading aftershocks");
    assert.equal(live.quakeRes.atOnce, 0, "第一下就打到了，量不出余震"); assert.ok(live.quakeRes.farDmg > 0, "余震没有打到冲击波外面的敌人");
    assert.equal(new Set(live.enchantRes.runesSeen).size, 3, "Enchant route must cycle all 3 runes");
    assert.ok(live.enchantRes.procs >= 3, "Enchant route must proc on slams");
    assert.equal(live.enchantRes.chilled, true);
    assert.equal(live.enchantRes.burned, true);
    for (const rid of ["quake", "throw", "enchant"]) {
      assert.equal(live.dojoClears[rid].completed, true, `Route ${rid} 5-step Dojo failed to complete`);
      assert.ok(live.dojoClears[rid].bestMs > 0, `Route ${rid} bestMs not persisted`);
    }
    assert.equal(live.inFlight, true);
    assert.ok(throwFinish.caught >= 1);
    assert.ok(throwFinish.lastOp.outHits >= 2 && throwFinish.lastOp.returnHits >= 2, `Expected boomerang out+return hits >= 2 each: ${JSON.stringify(throwFinish.lastOp)}`);
    assert.ok(throwFinish.t1Dmg >= 160 && throwFinish.t2Dmg >= 160);

    console.log("V0215 Forge Warhammer Mastery (3 routes × 5 steps) verification PASSED!");
  } finally {
    server.kill();
    await browser?.close();
  }
}

await main();
