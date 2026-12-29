// V0029 击飞连撞检查：被打飞的敌人撞上同伴，两边都受伤并一起倒地。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-knockback-collision.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const K = await import("../src/knockback-collision.js");
const cfg = K.KNOCKBACK_COLLISION_CONFIG;
assert.equal(cfg.minLaunchSpeed, 160);
assert.equal(cfg.damageBase, 26);
assert.equal(cfg.damageMin, 18);
assert.equal(cfg.damageMax, 120);
assert.equal(cfg.knockdownSec, 1.15);
assert.equal(cfg.launcherDamageMult, 0.8);
assert.equal(cfg.victimDamageMult, 1);
assert.equal(Object.isFrozen(cfg), true); assert.equal(Object.isFrozen(cfg.colors), true);
// 点到线段距离 / 扫掠碰撞
{
  assert.equal(K.pointSegmentDistance(5, 0, 0, 0, 10, 0), 0);
  assert.ok(Math.abs(K.pointSegmentDistance(5, 3, 0, 0, 10, 0) - 3) < 1e-9);
  assert.ok(Math.abs(K.pointSegmentDistance(15, 0, 0, 0, 10, 0) - 5) < 1e-9);
  assert.ok(Math.abs(K.pointSegmentDistance(3, 4, 0, 0, 0, 0) - 5) < 1e-9);
  const overlap = K.sweptEnemyCollision({ prevX: 0, prevY: 0, x: 10, y: 0, r: 16, otherX: 12, otherY: 0, otherR: 16 });
  assert.equal(overlap.hit, true); assert.equal(overlap.mode, "overlap");
  const sweep = K.sweptEnemyCollision({ prevX: 0, prevY: 0, x: 200, y: 0, r: 16, otherX: 100, otherY: 5, otherR: 16, pad: 8 });
  assert.equal(sweep.hit, true); assert.equal(sweep.mode, "sweep");
  const miss = K.sweptEnemyCollision({ prevX: 0, prevY: 0, x: 200, y: 0, r: 16, otherX: 100, otherY: 45, otherR: 16, pad: 8 });
  assert.equal(miss.hit, false); assert.equal(miss.mode, "none");
  const edge = K.sweptEnemyCollision({ prevX: 0, prevY: 0, x: 200, y: 0, r: 16, otherX: 100, otherY: 40, otherR: 16, pad: 8 });
  assert.equal(edge.hit, true, "半径和+pad 边界应算撞上");
  const noPrev = K.sweptEnemyCollision({ prevX: undefined, prevY: undefined, x: 200, y: 0, r: 16, otherX: 100, otherY: 0, otherR: 16, pad: 8 });
  assert.equal(noPrev.hit, false, "无上一帧位置时只判当前重叠");
}
// 碰撞伤害：双方都受伤；同伴100%、击飞者80%
{
  const v300 = K.computeKnockbackCollisionDamage(300, { role: "victim" });
  const l300 = K.computeKnockbackCollisionDamage(300, { role: "launcher" });
  assert.equal(v300, Math.round(26 + 300 * 0.045)); assert.equal(l300, Math.round(v300 * 0.8));
  assert.ok(v300 > 0 && l300 > 0 && l300 < v300);
  const v1000 = K.computeKnockbackCollisionDamage(1000, { role: "victim" });
  assert.ok(v1000 > v300 && v1000 <= 120);
  assert.equal(K.computeKnockbackCollisionDamage(99999, { role: "victim" }), 120);
  assert.equal(K.computeKnockbackCollisionDamage(0, { role: "victim" }), 26);
  assert.equal(K.computeKnockbackCollisionDamage(300, { role: "victim", playerDmgMult: 0.1 }), 18, "低倍率应钳制到最低伤害 18");
  assert.equal(K.computeKnockbackCollisionDamage(300, { role: "victim", playerDmgMult: 1.5, playerKnockMult: 1.2 }), Math.round(Math.min(120, (26 + 300 * 0.045) * 1.5 * 1.2)));
  assert.equal(K.computeKnockbackCollisionDamage(300, { role: "launcher", playerDmgMult: 1.5, playerKnockMult: 1.2 }), Math.round(K.computeKnockbackCollisionDamage(300, { role: "victim", playerDmgMult: 1.5, playerKnockMult: 1.2 }) * 0.8));
  assert.ok(K.computeKnockbackCollisionDamage(300, { role: "victim" }) > K.computeKnockbackCollisionDamage(300, { role: "launcher" }));
  assert.equal(K.computeKnockbackCollisionDamage("bad", { role: "victim" }), 26);
}
// 倒地滑行速度：同向滑倒，同伴被推更快，速度受限
{
  const v = K.computeKnockbackCollisionVelocity({ speed: 500, vx: 1, vy: 0, role: "victim" });
  const l = K.computeKnockbackCollisionVelocity({ speed: 500, vx: 1, vy: 0, role: "launcher" });
  assert.ok(v.vx > 0 && v.vy === 0 && l.vx > 0 && l.vy === 0);
  assert.ok(v.speed > l.speed && l.speed >= 110, "同伴推得比击飞者更远");
  assert.equal(v.x, 1); assert.equal(v.y, 0); assert.ok(Math.abs(v.vx - v.speed) < 1e-6);
  const capped = K.computeKnockbackCollisionVelocity({ speed: 99999, vx: 1, vy: 0, role: "victim" });
  assert.equal(capped.speed, 820);
  const diag = K.computeKnockbackCollisionVelocity({ speed: 400, vx: 3, vy: 4, role: "victim" });
  assert.ok(Math.abs(diag.x - 0.6) < 1e-6 && Math.abs(diag.y - 0.8) < 1e-6);
  assert.ok(Math.abs(Math.hypot(diag.vx, diag.vy) - diag.speed) < 0.01);
  const zero = K.computeKnockbackCollisionVelocity({ speed: 300, vx: 0, vy: 0, role: "victim" });
  assert.equal(zero.x, 1); assert.ok(zero.speed > 0);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14741 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_KNOCKBACK_COLLISION__ && window.__STARBLADE_HUB__ && window.__STARBLADE_HIT_FEEDBACK__ && window.__STARBLADE_HIT_REACTION__ && window.__STARBLADE_CAMERA__ && window.__STARBLADE_INPUT_LATENCY__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; window.__STARBLADE__.startRun(false); });
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing", null, { timeout: 5000 });
  await page.waitForTimeout(80);

  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, kc = window.__STARBLADE_KNOCKBACK_COLLISION__, p = g.player;
    const { createEnemy } = await import("/src/enemies.js");
    const clear = () => {
      g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.mines.length = 0;
      g.hitstop = 0; g.waveDelay = 999; g.keys.clear(); g.slowMoTimer = 0; g.timeScale = 1;
      p.invuln = 1e9; p.x = g.arenaW * 0.5; p.y = g.arenaH * 0.5; p.vx = 0; p.vy = 0;
      p.dmgMult = 1; p.knockMult = 1; p.mods.parryNova = 0; p.synergies?.clear?.();
    };
    const mk = (id, x, y, hp = 500, extra = {}) => {
      const e = createEnemy("rusher", x, y, 8);
      e.id = id; e.x = x; e.y = y; e.r = 20; e.hp = e.maxHp = hp;
      e.knockImmune = false; e.stunTimer = 0; e.state = "idle"; e.stateTimer = 0; e.hitFlash = 0; e.vx = 0; e.vy = 0; e.angle = Math.PI;
      Object.assign(e, extra);
      return e;
    };
    const step = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.waveDelay = 999; g.keys.clear(); g._stepPlaying(dt); } };
    // 隔离测试：关闭伴侣机自动开火，避免额外伤害干扰连撞数值
    const comp = window.__STARBLADE_COMPANION__;
    if (comp) { comp.primaryCd = 1e9; comp.secondaryCd = 1e9; comp.lockTimer = 0; comp.lockTarget = null; }

    // 1) 击飞 A 撞上静止同伴 B，前方还有 E：A/B 双方受伤并一起倒地，E 不受影响
    clear(); kc.resetLog();
    const px = p.x, py = p.y;
    const ax = px - 240, by = py;
    const A = mk("kbA", ax, by, 500, { stunTimer: 0.7 });
    const B = mk("kbB", ax + 110, by, 500, { stunTimer: 0.7 });
    const E = mk("kbE", ax + 220, by, 500, { stunTimer: 0.7 });
    g.enemies = [A, B, E];
    const events = [];
    const off = g.events.on("knockbackCollision", ev => events.push({ launcherId: ev.launcher?.id, victimId: ev.victim?.id, record: ev.record }));
    g.damageEnemy(A, 30, false, 1200, 0, false, false);
    const afterLaunch = { launch: kc.getDiagnostics().lastLaunch, counts: kc.getDiagnostics().counts, aHp: A.hp, aVx: A.vx };
    let steps = 0;
    while (kc.getDiagnostics().counts.collisions < 1 && steps < 80) { step(1); steps++; }
    const pair = {
      steps, events: events.map(e => ({ launcherId: e.launcherId, victimId: e.victimId, rec: e.record })),
      diag: kc.getDiagnostics(), A: { id: A.id, hp: A.hp, stunTimer: A.stunTimer, state: A.state, vx: A.vx, vy: A.vy, hitFlash: A.hitFlash, x: A.x, y: A.y },
      B: { id: B.id, hp: B.hp, stunTimer: B.stunTimer, state: B.state, vx: B.vx, vy: B.vy, hitFlash: B.hitFlash, x: B.x, y: B.y },
      E: { id: E.id, hp: E.hp, stunTimer: E.stunTimer, state: E.state },
      vfxTexts: g.vfx.texts.map(t => t.text).slice(-8), time: g.time,
    };
    // 落地后继续步进 10 帧：不可重复连撞、判定期间彼此不再扣血
    const hpA1 = A.hp, hpB1 = B.hp, hpE1 = E.hp;
    step(10);
    const afterDown = {
      counts: kc.getDiagnostics().counts, A: { hp: A.hp, stunTimer: A.stunTimer, state: A.state, x: A.x, vx: A.vx }, B: { hp: B.hp, stunTimer: B.stunTimer, state: B.state, x: B.x, vx: B.vx }, E: { hp: E.hp, stunTimer: E.stunTimer }, hpChanged: { A: A.hp !== hpA1, B: B.hp !== hpB1, E: E.hp !== hpE1 },
    };
    off();

    // 2) 低速击飞（不足阈值）不会触发连撞
    clear(); kc.resetLog();
    const A2 = mk("slowA", ax, by, 500, { stunTimer: 0.7 });
    const B2 = mk("slowB", ax + 32, by, 500, { stunTimer: 0.7 });
    g.enemies = [A2, B2];
    g.damageEnemy(A2, 10, false, 60, 0, false, false);
    step(12);
    const slow = { counts: kc.getDiagnostics().counts, A2: { hp: A2.hp, stunTimer: A2.stunTimer, state: A2.state }, B2: { hp: B2.hp, stunTimer: B2.stunTimer, state: B2.state }, diag: kc.getDiagnostics() };

    // 3) 未经过 damageEnemy 但处于高速击飞状态（hitFlash>0）也能连撞
    clear(); kc.resetLog();
    const C = mk("manualC", ax, by, 500, { stunTimer: 0.5, hitFlash: 0.11, vx: 900, vy: 0 });
    const D = mk("manualD", ax + 108, by, 500, { stunTimer: 0.7 });
    g.enemies = [C, D];
    let steps3 = 0;
    while (kc.getDiagnostics().counts.collisions < 1 && steps3 < 40) { step(1); steps3++; }
    const manual = { steps: steps3, counts: kc.getDiagnostics().counts, C: { hp: C.hp, stunTimer: C.stunTimer, state: C.state }, D: { hp: D.hp, stunTimer: D.stunTimer, state: D.state }, last: kc.getDiagnostics().lastCollision };

    // 4) 致命连撞：两边都受伤并死亡
    clear(); kc.resetLog();
    const L = mk("lethalA", ax, by, 22, { stunTimer: 0.7 });
    const V = mk("lethalB", ax + 110, by, 22, { stunTimer: 0.7 });
    g.enemies = [L, V];
    g.damageEnemy(L, 4, false, 1100, 0, false, false);
    let steps4 = 0;
    while (kc.getDiagnostics().counts.collisions < 1 && steps4 < 60) { step(1); steps4++; }
    const lethal = { steps: steps4, counts: kc.getDiagnostics().counts, last: kc.getDiagnostics().lastCollision, Lhp: L.hp, Vhp: V.hp, remaining: g.enemies.filter(e => e.hp > 0).map(e => e.id) };

    // 5) 弹道斜向击飞：阈值/伤害/速度配置验证
    clear(); kc.resetLog();
    p.dmgMult = 1.25; p.knockMult = 1.1;
    const F = mk("diagA", ax, by, 600, { stunTimer: 0.7 });
    const G = mk("diagB", ax + 112, by - 108, 600, { stunTimer: 0.7 });
    g.enemies = [F, G];
    g.damageEnemy(F, 20, false, 700, -680, false, false);
    let steps5 = 0;
    while (kc.getDiagnostics().counts.collisions < 1 && steps5 < 80) { step(1); steps5++; }
    const diagonal = { steps: steps5, counts: kc.getDiagnostics().counts, last: kc.getDiagnostics().lastCollision, F: { hp: F.hp, stunTimer: F.stunTimer, vx: F.vx, vy: F.vy }, G: { hp: G.hp, stunTimer: G.stunTimer, vx: G.vx, vy: G.vy } };
    return {
      afterLaunch, pair, afterDown, slow, manual, lethal, diagonal,
      layout1280: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  // 1) 击飞连撞
  assert.equal(result.afterLaunch.launch.kbSpeed, 1200); assert.equal(result.afterLaunch.launch.enemyId, "kbA");
  assert.equal(result.afterLaunch.counts.launchesTracked, 1); assert.equal(result.afterLaunch.aHp, 470);
  assert.ok(result.pair.steps > 0 && result.pair.steps < 80, `击飞应撞上同伴：${result.pair.steps}`);
  assert.equal(result.pair.events.length, 1, "每次连撞应触发一次 knockbackCollision 事件");
  const pr = result.pair.events[0].rec;
  assert.equal(result.pair.events[0].launcherId, "kbA"); assert.equal(result.pair.events[0].victimId, "kbB");
  assert.equal(pr.kind, "knockbackCollision"); assert.equal(pr.launcherId, "kbA"); assert.equal(pr.victimId, "kbB");
  assert.equal(pr.launcherType, "rusher"); assert.equal(pr.victimType, "rusher");
  assert.ok(pr.launcherDamage > 0 && pr.victimDamage > 0, "两边都应受伤");
  assert.ok(pr.launcherDamage < pr.victimDamage, "击飞者伤害为同伴的 80%");
  assert.equal(pr.launcherDamage, pr.launcherKnockDamage); assert.equal(pr.victimDamage, pr.victimKnockDamage);
  assert.equal(result.pair.A.hp, 470 - pr.launcherDamage);
  assert.equal(result.pair.B.hp, 500 - pr.victimDamage);
  assert.equal(result.pair.E.hp, 500, "更远的同伴不应被连撞波及其它目标（双方一起倒地）");
  assert.ok(result.pair.A.hp > 0 && result.pair.B.hp > 0);
  assert.ok(result.pair.A.stunTimer >= 1.15 - 1e-6 && result.pair.B.stunTimer >= 1.15 - 1e-6, "两边应一起倒地");
  assert.equal(result.pair.A.state, "idle"); assert.equal(result.pair.B.state, "idle");
  assert.equal(pr.launcherStunTimer >= 1.15, true); assert.equal(pr.victimStunTimer >= 1.15, true);
  assert.equal(pr.launcherDown, true); assert.equal(pr.victimDown, true); assert.equal(pr.bothKnockedDown, true);
  assert.equal(pr.knockdownSec, 1.15);
  assert.ok(pr.speed >= 160); assert.ok(pr.launcherVelocity.speed > 0 && pr.victimVelocity.speed > 0);
  assert.ok(pr.victimVelocity.speed > pr.launcherVelocity.speed);
  assert.ok(pr.launcherVelocity.vx > 0 && pr.victimVelocity.vx > 0, "双方沿击飞方向滑倒");
  assert.ok(Math.abs(pr.launcherVelocity.vy) <= Math.abs(pr.launcherVelocity.vx) + 1e-6);
  assert.ok(["overlap", "sweep"].includes(pr.hitMode));
  assert.equal(pr.launcherVelocity.vx, result.pair.A.vx); assert.equal(pr.launcherVelocity.vy, result.pair.A.vy);
  assert.equal(pr.victimVelocity.vx, result.pair.B.vx); assert.equal(pr.victimVelocity.vy, result.pair.B.vy);
  assert.ok(result.pair.vfxTexts.some(t => t.includes("连撞!")));
  assert.equal(result.pair.diag.counts.collisions, 1); assert.equal(result.pair.diag.counts.bothDown, 1);
  assert.equal(result.pair.diag.counts.launchesTracked, 1); assert.equal(result.pair.diag.hooked.damageEnemy && result.pair.diag.hooked.updateEnemies, true);
  assert.ok(result.pair.diag.note.includes("两边") || result.pair.diag.note.includes("双方"));
  // 倒地期间不重复连撞、不再扣血
  assert.equal(result.afterDown.counts.collisions, 1);
  assert.deepEqual(result.afterDown.hpChanged, { A: false, B: false, E: false });
  assert.ok(result.afterDown.A.stunTimer < 1.15 && result.afterDown.A.stunTimer > 0.5);
  assert.ok(result.afterDown.B.stunTimer < 1.15 && result.afterDown.B.stunTimer > 0.5);
  assert.ok(result.afterDown.A.x > result.pair.A.x && result.afterDown.B.x > result.pair.B.x, "倒地后沿冲击方向滑落");
  assert.equal(result.afterDown.E.hp, 500);
  // 2) 低速不触发
  assert.equal(result.slow.counts.collisions, 0); assert.equal(result.slow.counts.lowSpeedHits, 1); assert.equal(result.slow.counts.launchesTracked, 0);
  assert.equal(result.slow.B2.hp, 500); assert.equal(result.slow.B2.stunTimer <= 0.7 + 1e-6, true);
  assert.notEqual(result.slow.A2.state, "idle_down");
  // 3) 手动高速击飞 fallback
  assert.equal(result.manual.counts.collisions, 1); assert.equal(result.manual.counts.launchesTracked, 0);
  assert.equal(result.manual.last.launcherId, "manualC"); assert.equal(result.manual.last.victimId, "manualD");
  assert.ok(result.manual.C.hp < 500 && result.manual.D.hp < 500);
  assert.ok(result.manual.C.stunTimer >= 1.15 - 1e-6 && result.manual.D.stunTimer >= 1.15 - 1e-6);
  assert.equal(result.manual.last.bothKnockedDown, true);
  // 4) 致命连撞
  assert.equal(result.lethal.counts.collisions, 1); assert.equal(result.lethal.counts.kills, 1);
  assert.ok(result.lethal.Lhp <= 0 && result.lethal.Vhp <= 0, "致命连撞双方都应死亡");
  assert.equal(result.lethal.last.bothKnockedDown, false);
  assert.equal(result.lethal.remaining.length, 0);
  // 5) 斜向 / 伤害倍率
  assert.equal(result.diagonal.counts.collisions, 1);
  const dr = result.diagonal.last;
  assert.ok(dr.launcherVelocity.vy < 0 && dr.launcherVelocity.vx > 0, "斜向击飞沿斜向滑倒");
  assert.ok(dr.victimVelocity.vy < 0 && dr.victimVelocity.vx > 0);
  assert.ok(dr.launcherVelocity.speed > 0 && dr.victimVelocity.speed > dr.launcherVelocity.speed);
  const expV = Math.round(Math.min(120, Math.round(26 + dr.speed * 0.045) * 1.25 * 1.1));
  assert.equal(dr.victimKnockDamage, expV); assert.equal(dr.launcherKnockDamage, Math.round(expV * 0.8));
  assert.equal(result.diagonal.G.hp, 600 - dr.victimDamage);
  assert.equal(result.diagonal.F.hp, 600 - 20 - dr.launcherDamage);
  assert.ok(result.diagonal.F.stunTimer >= 1.15 - 1e-6 && result.diagonal.G.stunTimer >= 1.15 - 1e-6);
  assert.ok(result.layout1280.sw <= result.layout1280.iw && result.layout1280.sh <= result.layout1280.ih);

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(100);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    config: cfg,
    afterLaunch: result.afterLaunch,
    pair: { steps: result.pair.steps, record: pr, A: result.pair.A, B: result.pair.B, E: result.pair.E, counts: result.pair.diag.counts, note: result.pair.diag.note },
    afterDown: result.afterDown,
    slow: result.slow,
    manual: result.manual,
    lethal: result.lethal,
    diagonal: result.diagonal,
    layout1280: result.layout1280, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0029 击飞连撞检查通过");
} finally {
  await browser?.close();
  server.kill();
}
