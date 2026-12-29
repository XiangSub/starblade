// V0023 方向受击检查：敌人按受击方向后仰、转身、踉跄（不同方向姿态相反/不同，绘制后还原），不再只有闪白和位移。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-hit-reaction.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const R = await import("../src/hit-reaction.js");
assert.deepEqual([...R.HIT_REACTION_ORDER], ["graze", "solid", "heavy", "kill"]);
assert.deepEqual(Object.keys(R.HIT_REACTION_TABLE), ["graze", "solid", "heavy", "kill"]);
assert.equal(Object.isFrozen(R.HIT_REACTION_TABLE), true);
// 反应表：四档动作幅度递增、各不相同
{
  const rows = R.HIT_REACTION_ORDER.map(k => R.HIT_REACTION_TABLE[k]);
  for (const r of rows) {
    assert.equal(Object.isFrozen(r), true);
    for (const k of ["recoil", "tilt", "turn", "stagger", "staggerAmp", "staggerCycles"]) assert.ok(Number.isFinite(r[k]) && r[k] > 0, `${r.tier}.${k} 应为正数`);
    assert.ok(r.label && r.desc);
  }
  for (const key of ["recoil", "tilt", "turn", "stagger", "staggerAmp"]) {
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i][key] > rows[i - 1][key], `${key} 应随档位递增：${rows[i - 1][key]} → ${rows[i][key]}`);
    assert.equal(new Set(rows.map(r => r[key])).size, 4, `${key} 四档应互不相同`);
  }
  assert.deepEqual(rows.map(r => r.tier), ["graze", "solid", "heavy", "kill"]);
  assert.equal(R.HIT_REACTION_TABLE.graze.recoil, 5);
  assert.equal(R.HIT_REACTION_TABLE.solid.recoil, 10);
  assert.equal(R.HIT_REACTION_TABLE.heavy.recoil, 20);
  assert.equal(R.HIT_REACTION_TABLE.kill.recoil, 24);
}
// 方向归一化与角度回绕
{
  assert.ok(Math.abs(R.wrapAngle(Math.PI * 3) - Math.PI) < 1e-4);
  assert.ok(Math.abs(R.wrapAngle(-Math.PI * 1.5) - Math.PI * 0.5) < 1e-4);
  assert.equal(R.wrapAngle(0), 0); assert.equal(R.wrapAngle("bad"), 0);
  const d = R.normalizeHitDirection(3, 4);
  assert.ok(Math.abs(d.dirX - 0.6) < 1e-4 && Math.abs(d.dirY - 0.8) < 1e-4);
  assert.ok(Math.abs(d.angle - Math.atan2(4, 3)) < 1e-4);
  const zero = R.normalizeHitDirection(0, 0, 0);
  assert.ok(Math.abs(zero.dirX + 1) < 1e-4 && Math.abs(zero.dirY) < 1e-4, "零向量按朝向后仰");
  assert.ok(Math.abs(Math.abs(zero.angle) - Math.PI) < 1e-4);
  const zeroUp = R.normalizeHitDirection(0, 0, Math.PI / 2);
  assert.ok(Math.abs(zeroUp.dirX) < 1e-4 && Math.abs(zeroUp.dirY + 1) < 1e-4);
}
// 方向性受击计算：同档位不同方向 → 后仰/转身方向明显不同
{
  const right = R.computeHitReaction({ enemyAngle: 0, dirX: 400, dirY: 0, tier: "solid", damage: 24 });
  const left = R.computeHitReaction({ enemyAngle: 0, dirX: -400, dirY: 0, tier: "solid", damage: 24 });
  const up = R.computeHitReaction({ enemyAngle: 0, dirX: 0, dirY: 400, tier: "solid", damage: 24 });
  assert.ok(Math.abs(right.dirX - 1) < 1e-4 && Math.abs(right.dirY) < 1e-4);
  assert.ok(Math.abs(left.dirX + 1) < 1e-4 && Math.abs(left.angle) > 3.14);
  assert.ok(Math.abs(up.dirX) < 1e-4 && Math.abs(up.dirY - 1) < 1e-4 && Math.abs(up.angle - Math.PI / 2) < 1e-4);
  assert.ok(Math.abs(Math.abs(right.sourceAngle) - Math.PI) < 1e-4, "受击来源方向应位于击退反侧");
  assert.ok(Math.abs(left.sourceAngle) < 1e-4);
  assert.equal(right.side, 1); assert.equal(left.side, -1);
  assert.ok(right.turn > 0 && left.turn < 0, "左右受击转身方向应相反");
  assert.ok(right.lean > 0 && left.lean < 0, "左右受击后仰倾角方向应相反");
  assert.equal(right.lean, 0.2); assert.ok(Math.abs(left.lean + 0.2) < 1e-4);
  assert.ok(Math.abs(right.recoil - 10) < 1e-4 && right.duration === 0.18); assert.equal(right.label, "后仰踉跄");
  // 正面受击（敌人面向攻击来源）仍有确定性侧扭，不呆立
  const frontal = R.computeHitReaction({ enemyAngle: Math.PI, dirX: 1, dirY: 0, tier: "solid" });
  assert.ok(Math.abs(Math.abs(frontal.sourceAngle) - Math.PI) < 1e-4);
  assert.ok(Math.abs(frontal.turn) > 0.05, "正面受击也应有可见侧扭转身");
  assert.ok(Math.abs(frontal.lean) > 0.1);
  // 背后来击：转身幅度被上限钳制且朝向来向
  const back = R.computeHitReaction({ enemyAngle: 0, dirX: 1, dirY: 0, tier: "heavy" });
  assert.ok(back.turn > 0.3 && back.turn <= back.tilt + 0.42 * 1.38 + 1e-4);
  assert.ok(Math.abs(back.duration - 0.28) < 1e-4 && back.recoil === 20);
  // 档位递增
  const g = R.computeHitReaction({ enemyAngle: 0, dirX: 1, dirY: 0, tier: "graze" });
  assert.ok(g.recoil < right.recoil && right.recoil < back.recoil && back.recoil < R.computeHitReaction({ enemyAngle: 0, dirX: 1, dirY: 0, tier: "kill" }).recoil);
  assert.ok(g.duration < right.duration && right.duration < back.duration);
  assert.ok(Math.abs(g.turn) < Math.abs(right.turn) && Math.abs(right.turn) < Math.abs(back.turn));
  // 未知档回落、hitCount/伤害/暴击记录
  const fallback = R.computeHitReaction({ enemyAngle: 0, dirX: 1, dirY: 0, tier: "??", damage: 20, isCrit: true, hitCount: 3 });
  assert.equal(fallback.tier, "solid"); assert.equal(fallback.isCrit, true); assert.equal(fallback.hitCount, 3); assert.equal(fallback.damage, 20);
}
// 受击姿态：瞬间后仰、侧向踉跄摆动、到时归零
{
  const reaction = R.computeHitReaction({ enemyAngle: 0, dirX: 1, dirY: 0, tier: "solid" });
  assert.equal(R.reactionPose(null, 0.1).active, false);
  const p0 = R.reactionPose(reaction, 0);
  assert.equal(p0.active, true); assert.equal(p0.envelope, 1); assert.equal(p0.stage, "后仰");
  assert.ok(Math.abs(p0.offsetX - reaction.recoil) < 1e-6 && Math.abs(p0.offsetY) < 1e-6, "0 时刻应沿受击方向后仰位移");
  assert.ok(Math.abs(p0.turnAngle - reaction.turn) < 1e-6 && Math.abs(p0.leanAngle - reaction.lean) < 1e-6);
  assert.ok(Math.abs(p0.angleOffset - (p0.leanAngle + p0.staggerAngle)) < 1e-5);
  assert.equal(p0.staggerAngle, 0);
  const pEarly = R.reactionPose(reaction, reaction.duration * 0.14);
  const pMid = R.reactionPose(reaction, reaction.duration * 0.28);
  const pLate = R.reactionPose(reaction, reaction.duration * 0.62);
  assert.ok(pEarly.staggerEnv > 0 && pMid.staggerEnv < 0, "踉跄侧摆应来回换向");
  assert.ok(pEarly.offsetY > 0 && pMid.offsetY < 0, "横向（垂直于受击方向）踉跄偏移应左右摆动");
  assert.ok(pLate.staggerEnv > 0, "持续时间内应完成多步踉跄");
  assert.ok(pMid.stage === "转身踉跄" || pLate.stage === "转身踉跄");
  assert.ok(pMid.envelope < p0.envelope && Math.abs(pMid.offsetX) < Math.abs(p0.offsetX), "后仰应随时间衰减");
  const pEnd = R.reactionPose(reaction, reaction.duration);
  assert.equal(pEnd.active, false); assert.equal(pEnd.offsetX, 0); assert.equal(pEnd.offsetY, 0);
  assert.equal(pEnd.angleOffset, 0); assert.equal(pEnd.turnAngle, 0); assert.equal(pEnd.leanAngle, 0); assert.equal(pEnd.stage, "回稳");
  const pBeyond = R.reactionPose(reaction, reaction.duration * 3);
  assert.equal(pBeyond.active, false); assert.equal(pBeyond.offsetX, 0);
  // 不同方向姿态相反
  const leftR = R.computeHitReaction({ enemyAngle: 0, dirX: -1, dirY: 0, tier: "solid" });
  const l0 = R.reactionPose(leftR, 0);
  assert.ok(l0.offsetX < 0 && p0.offsetX > 0);
  assert.ok(l0.angleOffset < 0 && p0.angleOffset > 0);
  const upR = R.computeHitReaction({ enemyAngle: 0, dirX: 0, dirY: 1, tier: "solid" });
  const u0 = R.reactionPose(upR, 0);
  assert.ok(Math.abs(u0.offsetX) < 1e-6 && u0.offsetY > 0, "向上受击应向上后仰");
  // 确定性
  assert.deepEqual(R.reactionPose(reaction, 0.077), R.reactionPose(reaction, 0.077));
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14671 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_HIT_REACTION__ && window.__STARBLADE_HIT_FEEDBACK__ && window.__STARBLADE_HUB__ && window.__STARBLADE_INPUT_LATENCY__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    g.audio.muted = true;
    g.startRun(false);
    g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.mines.length = 0; g.waveDelay = 999;
    await new Promise(r => setTimeout(r, 140));
    g.enemies.length = 0; g.bullets.length = 0; g.waveDelay = 999;
  });

  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, m = window.__STARBLADE_HIT_REACTION__, hf = window.__STARBLADE_HIT_FEEDBACK__;
    const { createEnemy } = await import("/src/enemies.js");
    const p = g.player;
    const mkEnemy = (angle = 0, hp = 600) => {
      const e = createEnemy("rusher", p.x + 100, p.y, 8);
      e.x = p.x + 100; e.y = p.y; e.angle = angle; e.hp = e.maxHp = hp;
      e.knockImmune = true; e.stunTimer = 99; e.vx = 0; e.vy = 0;
      g.enemies = [e];
      return e;
    };
    const reset = () => {
      g.enemies.length = 0; g.bullets.length = 0; g.hitstop = 0; g.waveDelay = 999;
      g.vfx.particles.length = 0; g.vfx.shakeMag = 0;
      m.resetLog(); hf.resetLog();
    };
    const hitAndObserve = (kbX, kbY, { tierDamage = 24, isCrit = false, angle = 0, hp = 600, callRender = true } = {}) => {
      reset();
      const e = mkEnemy(angle, hp);
      const baseX = e.x, baseY = e.y;
      g.damageEnemy(e, tierDamage, isCrit, kbX, kbY);
      const r = e.hitReaction;
      const poseImmediate = m.getPose(e);
      const feedbackTier = hf.getDiagnostics().lastFeedback?.tier || null;
      const afterHit = { x: e.x, y: e.y, angle: e.angle, hasReaction: !!r, tier: r?.tier, dirX: r?.dirX, dirY: r?.dirY, angleDir: r?.angle, sourceAngle: r?.sourceAngle, turn: r?.turn, lean: r?.lean, recoil: r?.recoil, duration: r?.duration, staggerAmp: r?.staggerAmp, appliedTurn: r?.appliedTurn, label: r?.label, pose: poseImmediate, dx: +(e.x - baseX).toFixed(3), dy: +(e.y - baseY).toFixed(3), feedbackTier, alive: g.enemies.includes(e) };
      if (callRender) {
        const beforeRender = { x: e.x, y: e.y, angle: e.angle };
        g._render();
        const diag = m.getDiagnostics();
        const renderPose = diag.lastRenderPoses.find(x => x.enemyId === (e.id ?? null)) || null;
        const afterRender = { x: e.x, y: e.y, angle: e.angle, restored: Math.abs(e.x - beforeRender.x) < 1e-4 && Math.abs(e.y - beforeRender.y) < 1e-4 && Math.abs(e.angle - beforeRender.angle) < 1e-4 };
        afterHit.renderPose = renderPose;
        afterHit.afterRender = afterRender;
        afterHit.renderPasses = diag.renderPasses;
      }
      afterHit.reactionObj = r;
      return afterHit;
    };
    const dirRight = hitAndObserve(400, 0);
    const dirLeft = hitAndObserve(-400, 0);
    const dirUp = hitAndObserve(0, 400);
    // 档位递增
    const graze = hitAndObserve(400, 0, { tierDamage: 8 });
    const solid = hitAndObserve(400, 0, { tierDamage: 24 });
    const heavy = hitAndObserve(400, 0, { tierDamage: 70 });
    // 击杀（敌人被移除，但受击瞬间已记录 kill 档反应）
    reset();
    const killEnemy = mkEnemy(0, 10);
    g.damageEnemy(killEnemy, 9999, false, 400, 0);
    const killReaction = m.getReaction(killEnemy);
    const killSnap = {
      reaction: killReaction ? { tier: killReaction.tier, dirX: killReaction.dirX, dirY: killReaction.dirY, recoil: killReaction.recoil, duration: killReaction.duration, label: killReaction.label } : null,
      last: m.getDiagnostics().lastReaction, alive: g.enemies.includes(killEnemy), counts: m.getDiagnostics().counts,
      historyTiers: m.getDiagnostics().history.map(h => h.tier),
    };
    // 真实重斩（太刀第三段）触发方向受击
    reset();
    const slashFoe = mkEnemy(0, 600);
    p.aimAngle = 0; p.slashCd = 0; p.comboReset = 1; p.comboStep = 2;
    const slashOk = g._trySlash();
    const slashReaction = slashFoe.hitReaction;
    const heavySlash = {
      slashOk, tier: slashReaction?.tier, dirX: slashReaction?.dirX, dirY: slashReaction?.dirY, turn: slashReaction?.turn,
      recoil: slashReaction?.recoil, eAngle: slashFoe.angle, appliedTurn: slashReaction?.appliedTurn,
      feedbackTier: hf.getDiagnostics().lastFeedback?.tier, counts: m.getDiagnostics().counts,
    };
    // 时间推进：后仰→转身踉跄→回稳，实际转身逐帧更新且结束还原，不累加漂移
    reset();
    const foe = mkEnemy(0, 600);
    g.damageEnemy(foe, 24, false, 400, 0);
    const t0 = { age: foe.hitReaction.age, angle: foe.angle, pose: m.getPose(foe), stage: foe.hitReaction.stage };
    g._updateEnemies(0.03);
    const t1 = { age: +foe.hitReaction.age.toFixed(4), angle: +foe.angle.toFixed(5), appliedTurn: +foe.hitReaction.appliedTurn.toFixed(5), pose: m.getPose(foe), stage: foe.hitReaction.stage, x: +foe.x.toFixed(2), y: +foe.y.toFixed(2) };
    g._updateEnemies(0.03);
    const t2 = { age: +foe.hitReaction.age.toFixed(4), angle: +foe.angle.toFixed(5), appliedTurn: +foe.hitReaction.appliedTurn.toFixed(5), pose: m.getPose(foe), stage: foe.hitReaction.stage };
    g._render();
    const t2Render = m.getDiagnostics().lastRenderPoses.find(x => x.enemyId === (foe.id ?? null)) || null;
    g._updateEnemies(0.05);
    const t3 = { age: +foe.hitReaction.age.toFixed(4), angle: +foe.angle.toFixed(5), stage: foe.hitReaction.stage, pose: m.getPose(foe) };
    g._updateEnemies(0.10);
    const expired = { hasReaction: !!foe.hitReaction, angle: +foe.angle.toFixed(5), activeCount: m.getDiagnostics().activeCount, expiredCount: m.getDiagnostics().expiredCount, updatePoses: m.getDiagnostics().lastUpdatePoses };
    return {
      table: m.getTable(), order: m.getDiagnostics().order,
      dirRight: { ...dirRight, reactionObj: undefined }, dirLeft: { ...dirLeft, reactionObj: undefined }, dirUp: { ...dirUp, reactionObj: undefined },
      graze: { tier: graze.tier, recoil: graze.reactionObj?.recoil, duration: graze.reactionObj?.duration, pose0: graze.pose, turn: graze.reactionObj?.turn },
      solid: { tier: solid.tier, recoil: solid.reactionObj?.recoil, duration: solid.reactionObj?.duration, pose0: solid.pose, turn: solid.reactionObj?.turn },
      heavy: { tier: heavy.tier, recoil: heavy.reactionObj?.recoil, duration: heavy.reactionObj?.duration, pose0: heavy.pose, turn: heavy.reactionObj?.turn },
      killSnap, heavySlash,
      timeline: { t0, t1, t2, t2Render, t3, expired },
      hooked: m.getDiagnostics().hooked, diagAfterAll: { activeCount: m.getDiagnostics().activeCount, totalReactions: m.getDiagnostics().totalReactions, renderPasses: m.getDiagnostics().renderPasses, maxObservedPose: m.getDiagnostics().maxObservedPose },
    };
  });

  const rr = result.dirRight, rl = result.dirLeft, ru = result.dirUp;
  assert.equal(rr.hasReaction, true, "受击后敌人应带有方向受击状态");
  assert.equal(rr.tier, "solid"); assert.equal(rr.feedbackTier, "solid");
  assert.ok(Math.abs(rr.dirX - 1) < 0.01 && Math.abs(rr.dirY) < 0.01, "向右击退应生成 +x 受击方向");
  assert.ok(Math.abs(rr.angleDir) < 0.01); assert.ok(Math.abs(Math.abs(rr.sourceAngle) - Math.PI) < 0.02);
  assert.equal(rr.label, "后仰踉跄");
  assert.ok(rr.turn > 0.3 && rr.recoil === 10 && Math.abs(rr.duration - 0.18) < 1e-4);
  assert.ok(Math.abs(rr.lean - 0.2) < 1e-4);
  assert.ok(Math.abs(rr.pose.offsetX - 10) < 0.01 && Math.abs(rr.pose.offsetY) < 0.01, "受击瞬间应沿受击方向后仰位移");
  assert.ok(Math.abs(rr.pose.angleOffset - 0.2) < 0.01 && rr.pose.stage === "后仰");
  assert.ok(Math.abs(rr.angle - (rr.turn)) < 0.01, "受击瞬间应实际转身（e.angle 变化）");
  assert.ok(Math.abs(rr.dx) < 0.01 && Math.abs(rr.dy) < 0.01, "方向受击模块不应篡改实际位置");
  assert.ok(rr.afterRender.restored, "绘制后应还原敌人坐标与角度");
  assert.ok(Math.abs(rr.angle - rr.turn) < 0.01);
  assert.ok(rr.renderPose, "绘制时应记录施加的方向姿态");
  assert.ok(Math.abs(rr.renderPose.offsetX - 10) < 0.01 && Math.abs(rr.renderPose.angleOffset - 0.2) < 0.01);
  assert.ok(Math.abs(rr.renderPose.xAtDraw - (rr.x + 10)) < 0.01 && Math.abs(rr.renderPose.yAtDraw - rr.y) < 0.01);
  assert.ok(Math.abs(rr.renderPose.angleAtDraw - (rr.angle + 0.2)) < 0.01, "绘制角度应叠加后仰倾角");
  assert.ok(rr.renderPasses >= 1);

  assert.ok(rl.hasReaction); assert.ok(Math.abs(rl.dirX + 1) < 0.01);
  assert.ok(Math.abs(Math.abs(rl.angleDir) - Math.PI) < 0.02);
  assert.ok(rl.pose.offsetX < -9.9, "向左受击应向左后仰");
  assert.ok(rl.lean < 0 && rr.lean > 0, "左右倾角应相反");
  assert.ok(rl.turn < 0 && rr.turn > 0, "左右转身方向应相反");
  assert.ok(rl.renderPose && rl.renderPose.offsetX < -9.9 && rl.renderPose.angleOffset < 0);
  assert.ok(ru.hasReaction && Math.abs(ru.dirY - 1) < 0.01 && Math.abs(ru.angleDir - Math.PI / 2) < 0.02);
  assert.ok(Math.abs(ru.pose.offsetX) < 0.01 && ru.pose.offsetY > 9.9, "向上受击应向上后仰");
  assert.ok(ru.renderPose && ru.renderPose.offsetY > 9.9);
  assert.ok(rl.turn !== rr.turn && rl.lean !== rr.lean && ru.turn !== rr.turn);

  // 档位递增
  assert.deepEqual([result.graze.tier, result.solid.tier, result.heavy.tier], ["graze", "solid", "heavy"]);
  assert.ok(result.graze.recoil < result.solid.recoil && result.solid.recoil < result.heavy.recoil);
  assert.ok(result.graze.duration < result.solid.duration && result.solid.duration < result.heavy.duration);
  assert.ok(Math.abs(result.graze.pose0.offsetX) < Math.abs(result.solid.pose0.offsetX) && Math.abs(result.solid.pose0.offsetX) < Math.abs(result.heavy.pose0.offsetX));
  assert.ok(Math.abs(result.graze.turn) < Math.abs(result.solid.turn) && Math.abs(result.solid.turn) < Math.abs(result.heavy.turn));

  // 击杀档
  assert.equal(result.killSnap.alive, false); assert.ok(result.killSnap.reaction, "击杀瞬间应带 kill 档方向受击");
  assert.equal(result.killSnap.reaction.tier, "kill"); assert.equal(result.killSnap.reaction.recoil, 24);
  assert.ok(Math.abs(result.killSnap.reaction.duration - 0.32) < 1e-4);
  assert.equal(result.killSnap.last.tier, "kill"); assert.equal(result.killSnap.last.pose0.stage, "后仰");
  assert.equal(result.killSnap.counts.kill, 1);

  // 真实重斩
  assert.equal(result.heavySlash.slashOk, true); assert.equal(result.heavySlash.tier, "heavy");
  assert.equal(result.heavySlash.feedbackTier, "heavy");
  assert.ok(result.heavySlash.dirX > 0.9, `朝右重斩应产生 +x 受击方向：${JSON.stringify(result.heavySlash)}`);
  assert.ok(result.heavySlash.recoil === 20 && Math.abs(result.heavySlash.turn) > 0.3);
  assert.ok(Math.abs(result.heavySlash.eAngle - result.heavySlash.appliedTurn) < 0.01, "重斩命中当帧应转身");
  assert.equal(result.heavySlash.counts.heavy, 1);

  // 时间推进：后仰→踉跄→回稳、逐帧落转身、结束时清理并归位
  const tl = result.timeline;
  assert.equal(tl.t0.stage, "后仰");
  assert.ok(Math.abs(tl.t0.angle - tl.t0.pose.turnAngle) < 0.01);
  assert.equal(tl.t1.stage, "后仰"); assert.ok(tl.t1.age > 0.029 && tl.t1.age < 0.031);
  assert.ok(Math.abs(tl.t1.angle - tl.t1.appliedTurn) < 0.01, "每帧应把当前转身量落到实际角度");
  assert.ok(Math.abs(tl.t1.pose.turnAngle) < Math.abs(tl.t0.pose.turnAngle), "后仰转身应随时间衰减");
  assert.equal(tl.t2.stage, "转身踉跄");
  assert.ok(Math.abs(tl.t2.angle - tl.t2.appliedTurn) < 0.01);
  assert.ok(tl.t2.pose.offsetY !== 0 || Math.abs(tl.t2.pose.staggerAngle) > 0.001, "转身踉跄阶段应有侧向摆动/倾角");
  assert.ok(tl.t2Render && Math.abs(tl.t2Render.offsetX - tl.t2.pose.offsetX) < 0.01 && Math.abs(tl.t2Render.angleOffset - tl.t2.pose.angleOffset) < 0.01);
  assert.ok(tl.t3.pose.pose !== null && tl.t3.stage.length > 0);
  assert.equal(tl.expired.hasReaction, false, "超过持续时间后反应应回收");
  assert.ok(Math.abs(tl.expired.angle) < 0.001, "反应结束应还原转身，不留下角度漂移");
  assert.equal(tl.expired.activeCount, 0); assert.ok(tl.expired.expiredCount >= 1);
  assert.ok(tl.expired.updatePoses.some(p => p.tier === "solid" && p.stage));
  assert.equal(result.hooked.updateEnemies && result.hooked.drawEnemies && result.hooked.damageEnemy, true);
  assert.ok(result.diagAfterAll.totalReactions >= 1); assert.ok(result.diagAfterAll.renderPasses >= 1);
  assert.ok(result.diagAfterAll.maxObservedPose.offset >= 9);
  assert.equal(result.table.solid.recoil, 10); assert.equal(result.table.heavy.staggerAmp, 11);

  // 布局与错误
  const layout = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout.sw <= layout.iw && layout.sh <= layout.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(100);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    table: Object.fromEntries(R.HIT_REACTION_ORDER.map(k => [k, { label: R.HIT_REACTION_TABLE[k].label, recoil: R.HIT_REACTION_TABLE[k].recoil, tilt: R.HIT_REACTION_TABLE[k].tilt, turn: R.HIT_REACTION_TABLE[k].turn, stagger: R.HIT_REACTION_TABLE[k].stagger, staggerAmp: R.HIT_REACTION_TABLE[k].staggerAmp }])),
    directions: { right: { dirX: rr.dirX, dirY: rr.dirY, angle: rr.angleDir, turn: rr.turn, lean: rr.lean, pose: rr.pose, renderPose: rr.renderPose, angleAfterHit: rr.angle }, left: { dirX: rl.dirX, dirY: rl.dirY, angle: rl.angleDir, turn: rl.turn, lean: rl.lean, pose: rl.pose, renderPose: rl.renderPose, angleAfterHit: rl.angle }, up: { dirX: ru.dirX, dirY: ru.dirY, angle: ru.angleDir, turn: ru.turn, lean: ru.lean, pose: ru.pose, renderPose: ru.renderPose, angleAfterHit: ru.angle } },
    tiers: { graze: result.graze, solid: result.solid, heavy: result.heavy, kill: result.killSnap },
    heavySlash: result.heavySlash,
    timeline: { t0: { age: tl.t0.age, stage: tl.t0.stage, angle: tl.t0.angle, pose: tl.t0.pose }, t1: { age: tl.t1.age, stage: tl.t1.stage, angle: tl.t1.angle, pose: tl.t1.pose }, t2: { age: tl.t2.age, stage: tl.t2.stage, angle: tl.t2.angle, pose: tl.t2.pose }, t2Render: tl.t2Render, t3: { age: tl.t3.age, stage: tl.t3.stage, angle: tl.t3.angle, pose: tl.t3.pose }, expired: tl.expired },
    layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0023 方向受击检查通过");
} finally {
  await browser?.close();
  server.kill();
}
