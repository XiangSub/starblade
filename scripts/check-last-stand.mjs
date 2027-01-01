// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-last-stand.mjs
// 突破修罗绝技的途径、打断当帧和重战。走实际伤害、AI、部位和破防逻辑。
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.setDefaultTimeout(80000);
  page.on("pageerror", e => { errors.push(e.message); console.error(e.message); });
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({
    lesson: "done", introSeen: true, ch1Plan: 2, ch1Step: 9, met: true, shrine: "harbor", visitedShrines: ["harbor"],
  })));
  await page.goto(`http://127.0.0.1:${server.address().port}/?seed=43`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.active);
  const result = await page.evaluate(async () => {
    const { createEnemy, updateEnemyAI } = await import("/src/enemies.js");
    const { lords } = await import("/src/content/lords.js");
    const { getDifficulty } = await import("/src/weapons.js");
    const { hitGuard } = await import("/src/finisher.js");
    const { FreezeStagesMode } = await import("/src/freeze-stages.js");
    const { hammerRouteStore, HAMMER_RUNES } = await import("/src/content/hammer-routes.js");
    const { triggerEnchantOnSlam } = await import("/src/content/hammer-mastery.js");
    const g = window.__STARBLADE__, w = g.world, p = g.player;
    const onKill = w._onKill;
    g._loop = () => {}; w.skipAreaEntry(); w._onKill = () => {}; // 不在用例之间播放结局
    const failures = [], check = (ok, label) => { if (!ok) failures.push(label); };
    const spawn = (type = "lord_harbor", diff = "shura") => {
      g.difficulty = getDifficulty(diff);
      g.vfx.clearArena();
      Object.assign(p, { x: 970, y: 1720, hp: p.maxHp, invuln: 10 });
      const e = createEnemy(type, 755, 1720, 1);
      Object.assign(e, { state: "idle", stateTimer: 0, phase: 3, alert: true, finaleDone: true, post: [[755, 1720]] });
      w.boss = type === "boss" ? e : null;
      g.enemies = [e]; g.enemyGrid.rebuild(g.enemies);
      return e;
    };
    const hit = e => g.damageEnemy(e, 1e6, false, 0, 0);
    const tick = e => { g.time += 1 / 120; updateEnemyAI(e, 1 / 120, g); };
    const start = e => {
      hit(e);
      check(e.hp === Math.floor(e.maxHp * 0.15), e.type + " 一击跳过残血阶段");
      if (e.hp > 0) tick(e);
      check(e.technique?.moves.length === 3, e.type + " 没有起手三连");
    };
    // 从满血跨两阶段。持续追击直到三连起手，再用反击本身的伤害斩杀。
    const roster = [...lords.map(l => l.id), "boss"];
    for (const type of roster) {
      const e = spawn(type);
      e.phase = 1;
      hit(e);
      check(e.hp === Math.floor(e.maxHp * 0.15), type + " 跨阶段跳过绝技");
      for (let i = 0; i < 240 && !e.lastStand && e.hp > 0; i++) {
        tick(e);
        if (i % 12 === 0) hit(e);
      }
      check(e.hp === 1 && e.technique?.moves.length === 3, type + " 追击时绝技未起手");
      g._interruptFoe(e);
      check(!g.enemies.includes(e), type + " 反击不能收尾");
    }

    for (const type of ["lord_harbor", "boss"]) {
      let e = spawn(type);
      start(e);
      if (e.hp <= 0) continue;
      hit(e);
      const combo = g.combo;
      hit(e);
      check(e.hp === 1 && g.combo === combo, type + " 锁血时刷连击");
      hitGuard(g, e, "parry");
      hit(e);
      check(e.hp <= 0, type + " 破防当帧还锁血");

      e = spawn(type); start(e);
      hitGuard(g, e, "parry"); tick(e);
      check(!e.technique && e.stood, type + " 破防后仍有绝技");
      hit(e);
      check(e.hp <= 0, type + " 破防后还锁血");

      e = spawn(type); start(e);
      for (let i = 0; i < 600 && e.technique; i++) tick(e);
      check(e.stood && !e.technique, type + " 未收招");
      if (e.isLord) {
        w._calm(e); e.alert = true;
        check(!e.stood && !e.lastStand && !e.techNamed && e.standAt === undefined, "脱战保留旧状态");
        hit(e);
        check(e.hp === Math.floor(e.maxHp * 0.15), "重战时绝技失效");
        for (let i = 0; i < 240 && e.hp > 0 && !e.technique; i++) tick(e);
        check(e.technique?.moves.length === 3, "重战没有三连");
      }
      g.time += 7.1; hit(e);
      check(e.hp <= 0, type + " 超时仍锁血");
    }

    let e = spawn();
    start(e);
    for (let i = 0; i < 4; i++) g.damageEnemy(e, Math.ceil(e.maxHp * 0.034), false, 0, 0);
    g.events.emit("step", { realDt: 1 / 120, dt: 1 / 120 });
    check(e.brokenParts?.includes("blade") && !e.technique, "断刀未中断预警");
    hit(e); check(e.hp <= 0, "断刀后还锁血");

    hammerRouteStore.setActive("enchant");
    const routes = {
      comet: e => g._strikeComet(e.x, e.y, 1e6),
      lightning: e => g._chainLightning({ x: e.x - 50, y: e.y }, 1, 1e6),
      ice: e => new FreezeStagesMode(g).shatter(e),
    };
    for (const rune of HAMMER_RUNES.filter(r => r.id !== "frost")) {
      routes[rune.id] = e => triggerEnchantOnSlam(g, { enchant: { timer: 5, rune, procs: 0 } }, e.x, e.y, [e], 1e6);
    }
    for (const [name, apply] of Object.entries(routes)) {
      e = spawn(); start(e); e.hp = 2;
      apply(e);
      check(e.hp === 1, name + " 未正确保留最后一点血");
      hitGuard(g, e, "parry"); apply(e);
      check(e.hp <= 0 && !g.enemies.includes(e), name + " 破防后不能击杀");
    }
    for (const type of ["lord_harbor", "boss"]) {
      e = spawn(type, "nightmare"); hit(e);
      check(e.hp <= 0, type + " 噩梦错误锁血");
      e = spawn(type);
      if (e.isLord) e.caller = 42;
      else w.boss = null;
      hit(e); check(e.hp <= 0, type + " 非主战首领错误锁血");
    }
    // 彗星收尾：同一帧接着落雷也只播放一次剪影、发一次击杀和钥匙。
    w._onKill = onKill;
    e = spawn();
    e.finaleDone = false;
    e.key = w.map.lords.find(o => o.id === "harbor");
    const before = g.stats.kills;
    start(e);
    hitGuard(g, e, "parry");
    g.simulating = true;
    routes.comet(e); routes.lightning(e);
    g.simulating = false;
    check(g.finale.active && e.hp > 0 && g.stats.kills === before, "溅射提前击杀");
    for (let i = 0; i < 180 && g.finale.active; i++) g.finale.step(1 / 60);
    check(!g.finale.active && e.hp <= 0 && g.stats.kills === before + 1 && w.droppedKey("harbor"), "溅射终结结算错误");

    const label = () => {
      g._syncHud(); g.duelIntro.hide();
      return document.getElementById("boss-phase").textContent;
    };
    e = spawn("boss");
    hit(e);
    check(label().includes("绝技将至"), "蓄势没有提示");
    tick(e);
    for (let i = 1; i <= 3; i++) {
      check(label().includes("王座裁决 " + i + "/3"), "三连进度不符 " + i);
      for (let n = 0; n < 180 && e.technique?.index === i - 1; n++) tick(e);
    }
    check(!label().includes("王座裁决"), "绝技放完还挂着招名");
    hit(e); check(e.hp <= 0, "放完三连还锁血");

    e = spawn(); start(e); hit(e);
    check(label().includes("破防可斩杀"), "最后一点血没有提示");
    hitGuard(g, e, "parry");
    check(!label().includes("雨幕千刃"), "破防当帧仍有招名");
    e = spawn("lord_clock"); start(e); hit(e);
    g.camX = 870; g.camY = 1720; label(); g._render();
    return { bosses: roster.length, failures, routes: Object.keys(routes), frameErrors: g.frameErrorCount || 0 };
  });
  for (const width of [1920, 1280]) {
    await page.setViewportSize({ width, height: width * 9 / 16 });
    const hud = page.locator("#boss-hud");
    await hud.waitFor({ state: "visible" });
    const fits = await hud.evaluate(el => {
      const phase = el.querySelector("#boss-phase"), name = el.querySelector("#boss-name");
      const box = phase.getBoundingClientRect();
      return box.height < 22 && box.left > name.getBoundingClientRect().right &&
        box.right <= el.getBoundingClientRect().right + 1 && el.querySelector("#boss-fill").getBoundingClientRect().width >= 2;
    });
    assert.ok(fits, width + " 首领血条溢出或消失");
    if (process.env.SHOTS) await hud.screenshot({ path: process.env.SHOTS + "/stand-" + width + ".png" });
  }
  assert.equal(result.bosses, 17);
  assert.equal(result.frameErrors, 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(result.failures, []);
  console.log("修罗绝技检查通过", result);
} finally {
  await browser?.close();
  server.close();
}
