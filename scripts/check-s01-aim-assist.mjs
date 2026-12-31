// V0024 出刀吸附检查：准星 15° 内有敌人时自动修正刀路，强度可调、可关闭并持久化；挥刀后还原准星。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-aim-assist.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const A = await import("../src/aim-assist.js");
assert.equal(A.AIM_ASSIST_MAX_ANGLE_DEG, 15);
assert.equal(A.AIM_ASSIST_DEFAULT_STRENGTH, 0.75);
assert.equal(A.AIM_ASSIST_DEFAULT_ENABLED, true);
assert.equal(A.AIM_ASSIST_MAX_RANGE, 900);
const D = Math.PI / 180;
// 角度回绕/差值
{
  assert.ok(Math.abs(A.wrapAimRad(Math.PI * 3) - Math.PI) < 1e-9);
  assert.ok(Math.abs(A.aimDeltaRad(179 * D, -170 * D) - 11 * D) < 1e-9);
  assert.ok(Math.abs(A.aimDeltaDeg(0, 10 * D) - 10) < 1e-9);
  assert.equal(A.wrapAimRad("bad"), 0); assert.equal(A.aimDeltaRad(0, 0), 0);
}
// 刀路修正计算：15° 窗口、强度可调、可关闭
{
  const r75 = A.computeAimAssistAngle(0, 10 * D, { strength: 0.75, enabled: true });
  assert.equal(r75.assisted, true); assert.equal(r75.reason, "applied"); assert.equal(r75.inCone, true);
  assert.ok(Math.abs(r75.correctionDeg - 7.5) < 1e-4); assert.ok(Math.abs(r75.assistedAimDeg - 7.5) < 1e-4);
  assert.ok(Math.abs(r75.remainingErrorDeg - 2.5) < 1e-4); assert.ok(Math.abs(r75.assistedAim - 7.5 * D) < 1e-6);
  const r100 = A.computeAimAssistAngle(0, 10 * D, { strength: 1 });
  assert.ok(Math.abs(r100.assistedAimDeg - 10) < 1e-4 && Math.abs(r100.remainingErrorDeg) < 1e-4);
  const r50 = A.computeAimAssistAngle(0, 10 * D, { strength: 0.5 });
  assert.ok(Math.abs(r50.correctionDeg - 5) < 1e-4 && Math.abs(r50.remainingErrorDeg - 5) < 1e-4);
  const r0 = A.computeAimAssistAngle(0, 10 * D, { strength: 0 });
  assert.equal(r0.assisted, false); assert.equal(r0.reason, "zero_strength"); assert.equal(r0.assistedAim, 0); assert.equal(r0.correctionDeg, 0);
  const off = A.computeAimAssistAngle(0, 10 * D, { strength: 0.75, enabled: false });
  assert.equal(off.assisted, false); assert.equal(off.reason, "disabled"); assert.equal(off.assistedAim, 0); assert.equal(off.enabled, false);
  // 边界 15° 内（含）与 15° 外
  const edge = A.computeAimAssistAngle(0, 15 * D, { strength: 0.75 });
  assert.equal(edge.inCone, true); assert.equal(edge.assisted, true); assert.ok(Math.abs(edge.correctionDeg - 11.25) < 1e-4);
  const out = A.computeAimAssistAngle(0, 15.01 * D, { strength: 0.75 });
  assert.equal(out.inCone, false); assert.equal(out.assisted, false); assert.equal(out.reason, "out_of_cone"); assert.equal(out.assistedAim, 0);
  const neg = A.computeAimAssistAngle(0, -10 * D, { strength: 0.75 });
  assert.ok(Math.abs(neg.correctionDeg + 7.5) < 1e-4 && Math.abs(neg.assistedAimDeg + 7.5) < 1e-4 && Math.abs(neg.remainingErrorDeg + 2.5) < 1e-4);
  // 跨 ±π 回绕：准星 175°，目标 -175°（=185°）差值 +10° → 7.5° 修正到 -177.5°（182.5°）
  const wrap = A.computeAimAssistAngle(175 * D, 10 * D, { strength: 0.75 });
  assert.ok(Math.abs(wrap.assistedAimDeg - (-177.5)) < 1e-3, `跨 π 修正应回绕：${wrap.assistedAimDeg}`);
  assert.equal(wrap.assisted, true);
  const badDelta = A.computeAimAssistAngle(0, NaN, { strength: 0.75 });
  assert.equal(badDelta.assisted, false); assert.equal(badDelta.reason, "no_target");
  assert.equal(A.computeAimAssistAngle(0, 10 * D, { strength: 9 }).strength, 1, "强度应钳制到 0..1");
  assert.equal(A.computeAimAssistAngle(0, 10 * D, { strength: -3 }).strength, 0);
}
// 目标选择：15° 锥内、优先近战可达目标、最近角度/距离、跳过死/不可选中、射程过滤
{
  const mk = (id, deg, dist, extra = {}) => ({ id, type: "rusher", x: dist * Math.cos(deg * D), y: dist * Math.sin(deg * D), r: 20, hp: 100, ...extra });
  const near = mk("near", 10, 80);
  const far = mk("far", 3, 400);
  const out = mk("out", 16, 50);
  const dead = mk("dead", 2, 60, { hp: 0 });
  const untargetable = mk("untargetable", 1, 60, { targetable: false });
  const tooFar = mk("tooFar", 1, 950);
  const sel = A.selectAimAssistTarget({ aimAngle: 0, originX: 0, originY: 0, enemies: [near, far, out, dead, untargetable, tooFar] });
  assert.equal(sel.target, far, "无近战优先时应选角度差最小者");
  assert.equal(sel.candidatesInCone, 2); assert.equal(sel.inCone, true); assert.ok(Math.abs(sel.deltaDeg - 3) < 1e-4); assert.equal(sel.distance, 400);
  const selPref = A.selectAimAssistTarget({ aimAngle: 0, originX: 0, originY: 0, enemies: [near, far, out], preferRange: 200 });
  assert.equal(selPref.target, near, "近战可达目标应优先，避免被远处小角度敌人抢吸附");
  assert.equal(selPref.preferredOnly, true); assert.ok(Math.abs(selPref.deltaDeg - 10) < 1e-4);
  const selMaxRange = A.selectAimAssistTarget({ aimAngle: 0, originX: 0, originY: 0, enemies: [near, far], maxRange: 100 });
  assert.equal(selMaxRange.target, near, "超射程目标应被过滤");
  const selMaxAngle = A.selectAimAssistTarget({ aimAngle: 0, originX: 0, originY: 0, enemies: [near, far], maxAngleDeg: 5 });
  assert.equal(selMaxAngle.target, far, "超出角度窗目标应被过滤");
  // 同角度取更近；边界 15° 包含，15.01° 排除
  const a1 = mk("a1", 8, 150), a2 = mk("a2", 8, 60);
  assert.equal(A.selectAimAssistTarget({ aimAngle: 0, originX: 0, originY: 0, enemies: [a1, a2] }).target, a2);
  assert.equal(A.selectAimAssistTarget({ aimAngle: 0, originX: 0, originY: 0, enemies: [mk("edge", 15, 80)] }).target.id, "edge");
  assert.equal(A.selectAimAssistTarget({ aimAngle: 0, originX: 0, originY: 0, enemies: [mk("outs", 15.01, 80)] }).target, null);
  // 距离半径计入近战优先：dist 210 且 r20、preferRange200 → 210<=220 视为可达
  const reachEdge = mk("reachEdge", 9, 210);
  assert.equal(A.selectAimAssistTarget({ aimAngle: 0, originX: 0, originY: 0, enemies: [reachEdge, far], preferRange: 200 }).target.id, "reachEdge");
  // 空/零距离/原点重叠跳过
  assert.equal(A.selectAimAssistTarget({ aimAngle: 0, originX: 0, originY: 0, enemies: [] }).target, null);
  assert.equal(A.selectAimAssistTarget({ aimAngle: 0, originX: 0, originY: 0, enemies: [{ id: "self", x: 0, y: 0, hp: 10 }] }).target, null);
  // 组合函数
  const combo = A.computeAimAssist({ aimAngle: 0, originX: 0, originY: 0, enemies: [near, far], strength: 0.75, preferRange: 200 });
  assert.equal(combo.target.id, "near"); assert.equal(combo.assisted, true); assert.equal(combo.targetId, "near"); assert.equal(combo.targetType, "rusher");
  assert.ok(Math.abs(combo.targetAngleDeg - 10) < 1e-4 && Math.abs(combo.assistedAimDeg - 7.5) < 1e-4 && Math.abs(combo.correctionDeg - 7.5) < 1e-4);
  const comboOff = A.computeAimAssist({ aimAngle: 0, originX: 0, originY: 0, enemies: [near], strength: 0.75, enabled: false });
  assert.equal(comboOff.assisted, false); assert.equal(comboOff.reason, "disabled"); assert.equal(comboOff.targetId, "near");
  const comboEmpty = A.computeAimAssist({ aimAngle: 0, originX: 0, originY: 0, enemies: [], strength: 0.75 });
  assert.equal(comboEmpty.target, null); assert.equal(comboEmpty.reason, "no_target"); assert.equal(comboEmpty.assisted, false);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14681 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_AIM_ASSIST__ && window.__STARBLADE_SETTINGS__ && window.__STARBLADE_HUB__ && window.__STARBLADE_INPUT_LATENCY__ && window.__STARBLADE_HIT_FEEDBACK__ && window.__STARBLADE_HIT_REACTION__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  await page.evaluate(() => {
    localStorage.removeItem("starblade_settings_v1");
    const st = window.__STARBLADE_SETTINGS__;
    st.resetAll(); st.save();
  });
  await page.waitForTimeout(80);
  const defaults = await page.evaluate(() => {
    const a = window.__STARBLADE_AIM_ASSIST__, s = window.__STARBLADE_SETTINGS__;
    return { config: a.getConfig(), settings: { aimAssist: s.data.aimAssist, aimAssistStrength: s.data.aimAssistStrength }, diag: a.getDiagnostics() };
  });
  assert.equal(defaults.settings.aimAssist, true); assert.equal(defaults.settings.aimAssistStrength, 0.75);
  assert.deepEqual(defaults.config, { enabled: true, strength: 0.75, maxAngleDeg: 15, maxRange: 900, persisted: true });
  assert.equal(defaults.diag.maxAngleDeg, 15); assert.equal(defaults.diag.hooked.trySlash, true);
  assert.ok(defaults.diag.note.includes("15°"));

  await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    g.audio.muted = true;
    g.startRun(false);
    g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.mines.length = 0; g.waveDelay = 999;
    await new Promise(r => setTimeout(r, 140));
    g.enemies.length = 0; g.bullets.length = 0; g.waveDelay = 999;
  });

  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, a = window.__STARBLADE_AIM_ASSIST__, hf = window.__STARBLADE_HIT_FEEDBACK__;
    const { createEnemy } = await import("/src/enemies.js");
    const p = g.player, D = Math.PI / 180;
    const PX = p.x, PY = p.y;
    const place = (deg, dist, extra = {}) => {
      const e = createEnemy("rusher", PX + dist * Math.cos(deg * D), PY + dist * Math.sin(deg * D), 8);
      e.x = PX + dist * Math.cos(deg * D); e.y = PY + dist * Math.sin(deg * D);
      e.r = 20; e.hp = e.maxHp = extra.hp ?? 600; e.knockImmune = true; e.stunTimer = 99; e.vx = e.vy = 0; e.angle = Math.PI;
      if (extra.id) e.id = extra.id;
      return e;
    };
    const trial = ({ aimDeg = 0, enemies = [], strength = null, enabled = null } = {}) => {
      if (strength != null) a.setStrength(strength);
      if (enabled != null) a.setEnabled(enabled);
      a.resetLog();
      g.enemies = [...enemies]; g.bullets.length = 0; g.hitstop = 0; g.waveDelay = 999;
      p.critChance = 0; /* 碰上暴击会判成重击，这里只看普通一刀 */ p.hp = p.maxHp; p.aimAngle = aimDeg * D; p.slashCd = 0; p.comboReset = 0; p.comboStep = 0; p.vx = 0; p.vy = 0;
      p.x = PX; p.y = PY;
      let captured = null;
      const off = g.events.on("slash", ({ attack, radius }) => { captured = { aimRad: attack.aim, aimDeg: attack.aim / D, isHeavy: attack.isHeavy, step: attack.step, radius }; });
      const ok = g._trySlash();
      off();
      const d = a.getDiagnostics();
      return {
        ok, captured, aimAfter: p.aimAngle, aimAfterDeg: p.aimAngle / D,
        lastAssist: d.lastAssist, lastCheck: d.lastCheck, assistCount: d.assistCount, missedCount: d.missedCount,
        counts: d.config, targetHp: enemies[0] ? enemies[0].hp : null, gameLast: g.__lastAimAssist || null,
        enemyHitTier: hf.getDiagnostics().lastFeedback ? hf.getDiagnostics().lastFeedback.tier : null,
      };
    };
    // 1) 默认强度 0.75：+10° 敌人 → 7.5°，挥刀后准星还原 0°
    let target = place(10, 80, { id: "t10" });
    const tDefault = trial({ aimDeg: 0, enemies: [target] });
    // 2) 多目标：近处 +12° dist70 vs 远处 +3° dist400，近战可达者优先
    const nearT = place(12, 70, { id: "near" }), farT = place(3, 400, { id: "far" });
    const tPrefer = trial({ aimDeg: 0, enemies: [nearT, farT] });
    // 3) 无目标 / 15° 外 / 恰好 15° 边界 / 负方向
    const tNone = trial({ aimDeg: 0, enemies: [] });
    const outT = place(16, 80, { id: "out16" });
    const tOut = trial({ aimDeg: 0, enemies: [outT] });
    const edgeT = place(15, 80, { id: "edge15" });
    const tEdge = trial({ aimDeg: 0, enemies: [edgeT] });
    const negT = place(-10, 80, { id: "neg10" });
    const tNeg = trial({ aimDeg: 0, enemies: [negT] });
    // 4) 强度 1 / 0.4 / 0
    const target2 = place(10, 80, { id: "s100" });
    const tStr100 = trial({ aimDeg: 0, enemies: [target2], strength: 1 });
    const target3 = place(10, 80, { id: "s40" });
    const tStr40 = trial({ aimDeg: 0, enemies: [target3], strength: 0.4 });
    const target4 = place(10, 80, { id: "s0" });
    const tStr0 = trial({ aimDeg: 0, enemies: [target4], strength: 0 });
    const settingsAfterStrength = { aimAssistStrength: window.__STARBLADE_SETTINGS__.data.aimAssistStrength, saved: JSON.parse(localStorage.getItem("starblade_settings_v1") || "{}").aimAssistStrength };
    return { tDefault, tPrefer, tNone, tOut, tEdge, tNeg, tStr100, tStr40, tStr0, settingsAfterStrength };
  });
  // 默认吸附
  assert.equal(result.tDefault.ok, true);
  assert.ok(result.tDefault.captured, "挥刀应触发 slash 事件");
  assert.ok(Math.abs(result.tDefault.captured.aimDeg - 7.5) < 0.02, `10° 目标 @0.75 应修正到 7.5°：${result.tDefault.captured.aimDeg}`);
  assert.ok(Math.abs(result.tDefault.aimAfterDeg) < 1e-8, "挥刀后准星应还原原始方向");
  assert.equal(result.tDefault.lastAssist.assisted, true); assert.equal(result.tDefault.lastAssist.reason, "applied");
  assert.equal(result.tDefault.lastAssist.targetId, "t10"); assert.equal(result.tDefault.lastAssist.targetType, "rusher");
  assert.ok(Math.abs(result.tDefault.lastAssist.targetAngleDeg - 10) < 0.02);
  assert.ok(Math.abs(result.tDefault.lastAssist.deltaDeg - 10) < 0.02);
  assert.ok(Math.abs(result.tDefault.lastAssist.correctionDeg - 7.5) < 0.02);
  assert.ok(Math.abs(result.tDefault.lastAssist.assistedAimDeg - 7.5) < 0.02);
  assert.ok(Math.abs(result.tDefault.lastAssist.remainingErrorDeg - 2.5) < 0.02);
  assert.equal(result.tDefault.lastAssist.strength, 0.75); assert.equal(result.tDefault.lastAssist.enabled, true);
  assert.equal(result.tDefault.lastAssist.maxAngleDeg, 15); assert.equal(result.tDefault.lastAssist.weaponId, "katana");
  assert.equal(result.tDefault.assistCount, 1); assert.equal(result.tDefault.missedCount, 0);
  assert.ok(result.tDefault.targetHp < 600, "修正后的刀路应正常命中目标");
  assert.equal(result.tDefault.gameLast.assisted, true);
  assert.equal(result.tDefault.enemyHitTier, "solid", "普通命中已接入命中档位反馈");
  // 多目标近战优先
  assert.equal(result.tPrefer.lastAssist.targetId, "near", "近战可达目标应优先于远处小偏角目标");
  assert.ok(Math.abs(result.tPrefer.lastAssist.targetAngleDeg - 12) < 0.02 && Math.abs(result.tPrefer.captured.aimDeg - 9) < 0.02);
  assert.equal(result.tPrefer.lastAssist.preferredOnly, true); assert.equal(result.tPrefer.lastAssist.candidatesInCone, 2);
  // 无目标 / 15° 外
  assert.equal(result.tNone.captured.aimDeg, 0); assert.equal(result.tNone.lastAssist, null);
  assert.equal(result.tNone.lastCheck.reason, "no_target"); assert.equal(result.tNone.lastCheck.assisted, false); assert.equal(result.tNone.assistCount, 0); assert.equal(result.tNone.missedCount, 1);
  assert.equal(result.tOut.captured.aimDeg, 0); assert.equal(result.tOut.lastAssist, null);
  assert.equal(result.tOut.lastCheck.reason, "out_of_cone"); assert.equal(result.tOut.lastCheck.assisted, false); assert.equal(result.tOut.lastCheck.targetId, null);
  // 15° 边界（含）
  assert.ok(Math.abs(result.tEdge.captured.aimDeg - 11.25) < 0.02, "15° 边界目标应吸附");
  assert.equal(result.tEdge.lastAssist.assisted, true); assert.ok(Math.abs(result.tEdge.lastAssist.deltaDeg - 15) < 0.02);
  assert.ok(Math.abs(result.tEdge.lastAssist.correctionDeg - 11.25) < 0.02);
  // 负方向
  assert.ok(Math.abs(result.tNeg.captured.aimDeg + 7.5) < 0.02);
  assert.ok(Math.abs(result.tNeg.lastAssist.correctionDeg + 7.5) < 0.02 && Math.abs(result.tNeg.lastAssist.remainingErrorDeg + 2.5) < 0.02);
  assert.ok(Math.abs(result.tNeg.aimAfterDeg) < 1e-8);
  // 强度可调
  assert.ok(Math.abs(result.tStr100.captured.aimDeg - 10) < 0.02, "强度 100% 应完全对齐目标方向");
  assert.equal(result.tStr100.lastAssist.strength, 1); assert.equal(result.tStr100.lastAssist.remainingErrorDeg, 0);
  assert.ok(Math.abs(result.tStr40.captured.aimDeg - 4) < 0.02, "强度 40% 应修正 4°");
  assert.equal(result.tStr40.lastAssist.strength, 0.4); assert.ok(Math.abs(result.tStr40.lastAssist.remainingErrorDeg - 6) < 0.02);
  assert.equal(result.tStr0.captured.aimDeg, 0); assert.equal(result.tStr0.lastAssist, null);
  assert.equal(result.tStr0.lastCheck.reason, "zero_strength"); assert.equal(result.tStr0.lastCheck.assisted, false);
  assert.equal(result.settingsAfterStrength.aimAssistStrength, 0); assert.equal(result.settingsAfterStrength.saved, 0);

  // 5) 设置面板：强度滑杆调到 60%，关闭出刀吸附；持久化 & 生效
  await page.evaluate(() => {
    const st = window.__STARBLADE_SETTINGS__; st.update({ aimAssist: true, aimAssistStrength: 0.75 });
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(120);
  await page.click("#btn-settings-pause");
  await page.waitForTimeout(120);
  const uiOpen = await page.evaluate(() => ({
    visible: !document.getElementById("settings-overlay").classList.contains("hidden"),
    aimChecked: document.getElementById("set-aim-assist").checked,
    slider: document.getElementById("set-aim-strength").value,
    output: document.getElementById("set-aim-strength-val").textContent,
    config: window.__STARBLADE_AIM_ASSIST__.getConfig(),
  }));
  assert.equal(uiOpen.visible, true);
  assert.equal(uiOpen.aimChecked, true); assert.equal(uiOpen.slider, "75"); assert.equal(uiOpen.output, "75%");
  assert.equal(uiOpen.config.enabled, true); assert.equal(uiOpen.config.strength, 0.75);
  await page.evaluate(() => {
    const el = document.getElementById("set-aim-strength");
    el.value = "60"; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.uncheck("#set-aim-assist");
  await page.waitForTimeout(80);
  const uiChanged = await page.evaluate(() => ({
    slider: document.getElementById("set-aim-strength").value,
    output: document.getElementById("set-aim-strength-val").textContent,
    config: window.__STARBLADE_AIM_ASSIST__.getConfig(),
    settings: { aimAssist: window.__STARBLADE_SETTINGS__.data.aimAssist, aimAssistStrength: window.__STARBLADE_SETTINGS__.data.aimAssistStrength },
    saved: JSON.parse(localStorage.getItem("starblade_settings_v1") || "{}"),
  }));
  assert.equal(uiChanged.slider, "60"); assert.equal(uiChanged.output, "60%");
  assert.equal(uiChanged.config.enabled, false); assert.equal(uiChanged.config.strength, 0.6);
  assert.equal(uiChanged.settings.aimAssist, false); assert.equal(uiChanged.settings.aimAssistStrength, 0.6);
  assert.equal(uiChanged.saved.aimAssist, false); assert.equal(uiChanged.saved.aimAssistStrength, 0.6);
  await page.click("#btn-settings-close");
  await page.waitForTimeout(70);
  await page.click("#btn-resume");
  await page.waitForTimeout(120);

  // 关闭后出刀不吸附（HUD 设置真实生效）
  const disabledTrial = await page.evaluate(async () => {
    const g = window.__STARBLADE__, a = window.__STARBLADE_AIM_ASSIST__, p = g.player, D = Math.PI / 180;
    const { createEnemy } = await import("/src/enemies.js");
    const PX = p.x, PY = p.y;
    const e = createEnemy("rusher", PX + 80 * Math.cos(10 * D), PY + 80 * Math.sin(10 * D), 8);
    e.x = PX + 80 * Math.cos(10 * D); e.y = PY + 80 * Math.sin(10 * D); e.hp = e.maxHp = 600; e.r = 20; e.knockImmune = true; e.stunTimer = 99;
    g.enemies = [e]; g.bullets.length = 0; g.hitstop = 0; g.waveDelay = 999;
    a.resetLog(); p.aimAngle = 0; p.slashCd = 0; p.comboReset = 0; p.x = PX; p.y = PY;
    let captured = null;
    const off = g.events.on("slash", ({ attack }) => { captured = attack.aim / D; });
    const ok = g._trySlash(); off();
    const d = a.getDiagnostics();
    return { ok, capturedAimDeg: captured, aimAfter: p.aimAngle, lastAssist: d.lastAssist, lastCheck: d.lastCheck, config: d.config, assistCount: d.assistCount, missedCount: d.missedCount, mode: g.mode };
  });
  assert.equal(disabledTrial.mode, "playing");
  assert.equal(disabledTrial.ok, true); assert.equal(disabledTrial.capturedAimDeg, 0, "关闭出刀吸附后刀路应保持准星方向");
  assert.equal(disabledTrial.aimAfter, 0); assert.equal(disabledTrial.lastAssist, null);
  assert.equal(disabledTrial.lastCheck.reason, "disabled"); assert.equal(disabledTrial.lastCheck.assisted, false);
  assert.equal(disabledTrial.config.enabled, false); assert.equal(disabledTrial.config.strength, 0.6);
  assert.equal(disabledTrial.assistCount, 0); assert.equal(disabledTrial.missedCount, 1);

  // 6) API 重新开启并用 60% 强度：12° → 7.2°；最后保持关闭以验证刷新持久化
  const apiReenable = await page.evaluate(async () => {
    const g = window.__STARBLADE__, a = window.__STARBLADE_AIM_ASSIST__, p = g.player, D = Math.PI / 180;
    const { createEnemy } = await import("/src/enemies.js");
    const PX = p.x, PY = p.y;
    const mk = deg => {
      const e = createEnemy("rusher", PX + 80 * Math.cos(deg * D), PY + 80 * Math.sin(deg * D), 8);
      e.x = PX + 80 * Math.cos(deg * D); e.y = PY + 80 * Math.sin(deg * D); e.hp = e.maxHp = 600; e.r = 20; e.knockImmune = true; e.stunTimer = 99;
      g.enemies = [e]; return e;
    };
    const run = deg => {
      mk(deg); g.bullets.length = 0; g.hitstop = 0; g.waveDelay = 999;
      a.resetLog(); p.aimAngle = 0; p.slashCd = 0; p.comboReset = 0; p.x = PX; p.y = PY;
      let aim = null; const off = g.events.on("slash", ({ attack }) => { aim = attack.aim / D; });
      const ok = g._trySlash(); off();
      return { ok, aim, diag: a.getDiagnostics(), aimAfter: p.aimAngle };
    };
    a.setEnabled(true);
    const hit = run(12);
    a.setEnabled(false);
    return { hit, finalConfig: a.getConfig(), settings: { aimAssist: window.__STARBLADE_SETTINGS__.data.aimAssist, aimAssistStrength: window.__STARBLADE_SETTINGS__.data.aimAssistStrength } };
  });
  assert.equal(apiReenable.hit.ok, true);
  assert.ok(Math.abs(apiReenable.hit.aim - 7.2) < 0.02, `60% 强度 12° → 7.2°：${apiReenable.hit.aim}`);
  assert.ok(Math.abs(apiReenable.hit.diag.lastAssist.correctionDeg - 7.2) < 0.02);
  assert.ok(Math.abs(apiReenable.hit.diag.lastAssist.remainingErrorDeg - 4.8) < 0.02);
  assert.equal(apiReenable.hit.diag.lastAssist.strength, 0.6);
  assert.equal(apiReenable.hit.aimAfter, 0);
  assert.equal(apiReenable.finalConfig.enabled, false); assert.equal(apiReenable.finalConfig.strength, 0.6);
  assert.equal(apiReenable.settings.aimAssist, false); assert.equal(apiReenable.settings.aimAssistStrength, 0.6);

  // 7) 刷新持久化：保持关闭 + 60% 强度
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_AIM_ASSIST__ && window.__STARBLADE_SETTINGS__ && window.__STARBLADE_HUB__, null, { timeout: 15000 });
  await page.waitForTimeout(160);
  const persisted = await page.evaluate(() => ({
    config: window.__STARBLADE_AIM_ASSIST__.getConfig(),
    settings: { aimAssist: window.__STARBLADE_SETTINGS__.data.aimAssist, aimAssistStrength: window.__STARBLADE_SETTINGS__.data.aimAssistStrength },
    saved: JSON.parse(localStorage.getItem("starblade_settings_v1") || "{}"),
  }));
  assert.equal(persisted.config.enabled, false); assert.equal(persisted.config.strength, 0.6);
  assert.equal(persisted.settings.aimAssist, false); assert.equal(persisted.settings.aimAssistStrength, 0.6);
  assert.equal(persisted.saved.aimAssist, false); assert.equal(persisted.saved.aimAssistStrength, 0.6);
  await page.click("#btn-settings");
  await page.waitForTimeout(120);
  const persistedUi = await page.evaluate(() => ({
    visible: !document.getElementById("settings-overlay").classList.contains("hidden"),
    checked: document.getElementById("set-aim-assist").checked,
    slider: document.getElementById("set-aim-strength").value,
    output: document.getElementById("set-aim-strength-val").textContent,
    overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
  }));
  assert.equal(persistedUi.visible, true);
  assert.equal(persistedUi.checked, false); assert.equal(persistedUi.slider, "60"); assert.equal(persistedUi.output, "60%");
  assert.ok(persistedUi.overflow.sw <= persistedUi.overflow.iw && persistedUi.overflow.sh <= persistedUi.overflow.ih);
  await page.click("#btn-settings-close");

  // 8) 布局与错误
  const layout = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout.sw <= layout.iw && layout.sh <= layout.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(100);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    configDefaults: defaults.config, configSnapshot: defaults.settings,
    trials: {
      default: { aimDeg: result.tDefault.captured?.aimDeg, after: result.tDefault.aimAfterDeg, assist: result.tDefault.lastAssist },
      prefer: { aimDeg: result.tPrefer.captured?.aimDeg, assist: result.tPrefer.lastAssist },
      none: { aimDeg: result.tNone.captured?.aimDeg, check: result.tNone.lastCheck },
      out: { aimDeg: result.tOut.captured?.aimDeg, check: result.tOut.lastCheck },
      edge: { aimDeg: result.tEdge.captured?.aimDeg, assist: result.tEdge.lastAssist },
      neg: { aimDeg: result.tNeg.captured?.aimDeg, assist: result.tNeg.lastAssist },
      s100: { aimDeg: result.tStr100.captured?.aimDeg, assist: result.tStr100.lastAssist },
      s40: { aimDeg: result.tStr40.captured?.aimDeg, assist: result.tStr40.lastAssist },
      s0: { aimDeg: result.tStr0.captured?.aimDeg, check: result.tStr0.lastCheck },
    },
    uiOpen, uiChanged, disabledTrial, apiReenable: { hit: { aim: apiReenable.hit.aim, assist: apiReenable.hit.diag.lastAssist }, finalConfig: apiReenable.finalConfig },
    persisted, persistedUi, layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0024 出刀吸附检查通过");
} finally {
  await browser?.close();
  server.kill();
}
