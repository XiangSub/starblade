// V0030 手感实验台检查：训练场实时拖动顿帧/震屏/击退/吸附，实时生效，一键导出 JSON 配置。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-feel-lab.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const F = await import("../src/feel-lab.js");
assert.deepEqual(Object.keys(F.FEEL_LAB_PARAMS), ["hitstopScale", "shakeScale", "knockbackScale", "aimAssistStrength"]);
assert.equal(Object.isFrozen(F.FEEL_LAB_PARAMS), true);
assert.equal(Object.isFrozen(F.FEEL_LAB_DEFAULTS), true);
assert.equal(F.FEEL_LAB_EXPORT_KEY, "starblade_feel_lab_export_v1");
assert.equal(F.FEEL_LAB_PARAMS.hitstopScale.label, "顿帧");
assert.equal(F.FEEL_LAB_PARAMS.shakeScale.label, "震屏");
assert.equal(F.FEEL_LAB_PARAMS.knockbackScale.label, "击退");
assert.equal(F.FEEL_LAB_PARAMS.aimAssistStrength.label, "吸附");
assert.equal(F.FEEL_LAB_PARAMS.hitstopScale.min, 0); assert.equal(F.FEEL_LAB_PARAMS.hitstopScale.max, 2);
assert.equal(F.FEEL_LAB_PARAMS.aimAssistStrength.min, 0); assert.equal(F.FEEL_LAB_PARAMS.aimAssistStrength.max, 1);
assert.deepEqual(F.FEEL_LAB_DEFAULTS, { hitstopScale: 1, shakeScale: 1, knockbackScale: 1, aimAssistStrength: 0.75 });
// 参数钳制 / 标签 / 百分比
{
  assert.equal(F.clampFeelParam("hitstopScale", 1.5), 1.5);
  assert.equal(F.clampFeelParam("hitstopScale", -2), 0);
  assert.equal(F.clampFeelParam("hitstopScale", 9), 2);
  assert.equal(F.clampFeelParam("hitstopScale", "bad"), 1);
  assert.equal(F.clampFeelParam("aimAssistStrength", 0.35), 0.35);
  assert.equal(F.clampFeelParam("aimAssistStrength", 5), 1);
  assert.equal(F.clampFeelParam("aimAssistStrength", -1), 0);
  assert.equal(F.clampFeelParam("knockbackScale", 0.755), 0.755);
  assert.equal(F.clampFeelParam("nope", 2), null);
  assert.equal(F.feelPercent("hitstopScale", 1.5), 150);
  assert.equal(F.feelPercent("shakeScale", 0.5), 50);
  assert.equal(F.feelPercent("knockbackScale", 2), 200);
  assert.equal(F.feelPercent("aimAssistStrength", 0.75), 75);
  assert.equal(F.feelParamLabel("hitstopScale", 1.25), "125%");
  assert.equal(F.feelParamLabel("aimAssistStrength", 0.6), "60%");
  assert.equal(F.feelParamLabel("nope", 1), "");
  // 导出配置对象
  const cfg = F.buildFeelLabConfig({ hitstopScale: 1.5, shakeScale: 0.5, knockbackScale: 2, aimAssistStrength: 0.35 }, { exportedAt: "2026-01-02T03:04:05.000Z", gameVersion: "3.30.0" });
  assert.equal(cfg.format, "starblade-feel-lab-config"); assert.equal(cfg.version, 1); assert.equal(cfg.stage, "V0030");
  assert.equal(cfg.exportedAt, "2026-01-02T03:04:05.000Z"); assert.equal(cfg.gameVersion, "3.30.0");
  assert.deepEqual(cfg.params, { hitstopScale: 1.5, shakeScale: 0.5, knockbackScale: 2, aimAssistStrength: 0.35 });
  assert.deepEqual(cfg.scales, { hitstopScale: 1.5, shakeScale: 0.5, knockbackScale: 2, aimAssistStrength: 0.35 });
  assert.deepEqual(cfg.percents, { hitstop: 150, shake: 50, knockback: 200, aimAssist: 35 });
  assert.ok(Array.isArray(cfg.notes) && cfg.notes.length >= 2 && cfg.notes.join(" ").includes("hitstopScale") && cfg.notes.join(" ").includes("aimAssistStrength"));
  const defCfg = F.buildFeelLabConfig({}, { exportedAt: "t" });
  assert.deepEqual(defCfg.params, F.FEEL_LAB_DEFAULTS);
  const clampedCfg = F.buildFeelLabConfig({ hitstopScale: 99, aimAssistStrength: -3 }, { exportedAt: "t" });
  assert.equal(clampedCfg.params.hitstopScale, 2); assert.equal(clampedCfg.params.aimAssistStrength, 0);
  // 确定性
  assert.equal(JSON.stringify(F.buildFeelLabConfig({ shakeScale: 1.25 }, { exportedAt: "x" })), JSON.stringify(F.buildFeelLabConfig({ shakeScale: 1.25 }, { exportedAt: "x" })));
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14751 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => localStorage.setItem("starblade_labs", "1")); // 开发面板平时对玩家隐藏
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_FEEL_LAB__ && window.__STARBLADE_AIM_ASSIST__ && window.__STARBLADE_HIT_FEEDBACK__ && window.__STARBLADE_HUB__ && window.__STARBLADE_KNOCKBACK_COLLISION__ && window.__STARBLADE_CANCEL_WINDOW__ && window.__STARBLADE_INPUT_LATENCY__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  const atTitle = await page.evaluate(() => {
    const g = window.__STARBLADE__, lab = window.__STARBLADE_FEEL_LAB__;
    g.audio.muted = true;
    const el = document.getElementById("sbx-feel-lab");
    const d = lab.getDiagnostics();
    return {
      exists: !!el, visible: el.classList.contains("on"), display: getComputedStyle(el).display,
      diag: d, ds: { ...el.dataset },
      text: el.textContent.replace(/\s+/g, " ").trim(),
      rect: (() => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; })(),
      rangeAttrs: [...el.querySelectorAll('input[type="range"]')].map(i => ({ id: i.id, min: i.min, max: i.max, step: i.step, value: i.value })),
    };
  });
  assert.equal(atTitle.exists, true, "应挂载手感实验台面板");
  assert.equal(atTitle.visible, false); assert.equal(atTitle.display, "none"); assert.equal(atTitle.ds.feelVisible, "0");
  assert.equal(atTitle.diag.panel.controls, 4); assert.equal(atTitle.diag.panel.exists, true);
  assert.deepEqual(atTitle.diag.params, { hitstopScale: 1, shakeScale: 1, knockbackScale: 1, aimAssistStrength: 0.75 });
  assert.deepEqual(atTitle.diag.defaults, { hitstopScale: 1, shakeScale: 1, knockbackScale: 1, aimAssistStrength: 0.75 });
  assert.deepEqual(atTitle.diag.panel.sliders, { hitstopScale: "100", shakeScale: "100", knockbackScale: "100", aimAssistStrength: "75" });
  assert.deepEqual(atTitle.diag.panel.outputs, { hitstopScale: "100%", shakeScale: "100%", knockbackScale: "100%", aimAssistStrength: "75%" });
  assert.equal(atTitle.ds.feelHitstop, "1"); assert.equal(atTitle.ds.feelShake, "1"); assert.equal(atTitle.ds.feelKnockback, "1"); assert.equal(atTitle.ds.feelAim, "0.75");
  assert.ok(atTitle.text.includes("手感实验台") && atTitle.text.includes("训练场") && atTitle.text.includes("顿帧") && atTitle.text.includes("震屏") && atTitle.text.includes("击退") && atTitle.text.includes("吸附") && atTitle.text.includes("导出配置"));
  assert.deepEqual(atTitle.rangeAttrs, [
    { id: "feel-hitstopScale", min: "0", max: "200", step: "5", value: "100" },
    { id: "feel-shakeScale", min: "0", max: "200", step: "5", value: "100" },
    { id: "feel-knockbackScale", min: "0", max: "200", step: "5", value: "100" },
    { id: "feel-aimAssistStrength", min: "0", max: "100", step: "5", value: "75" },
  ]);

  // 进入试刀靶场（训练场）
  await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.muted = true; g.startRun(true); });
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing" && window.__STARBLADE__.sandbox === true, null, { timeout: 5000 });
  await page.waitForTimeout(100);

  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, lab = window.__STARBLADE_FEEL_LAB__, hf = window.__STARBLADE_HIT_FEEDBACK__, aim = window.__STARBLADE_AIM_ASSIST__;
    const { createEnemy } = await import("/src/enemies.js");
    const p = g.player;
    const comp = window.__STARBLADE_COMPANION__;
    if (comp) { comp.primaryCd = 1e9; comp.secondaryCd = 1e9; comp.lockTimer = 0; comp.lockTarget = null; }
    const clear = () => {
      g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.mines.length = 0;
      g.hitstop = 0; g.waveDelay = 999; g.keys.clear(); p.x = g.arenaW * 0.5; p.y = g.arenaH * 0.5; p.vx = 0; p.vy = 0;
      p.hp = p.maxHp; p.invuln = 1e9; p.slashCd = 0; p.slashSwingTimer = 0; p.comboReset = 0; p.comboStep = 0; p.aimAngle = 0;
      p.dmgMult = 1; p.knockMult = 1; p.parryCd = 0; p.parryActive = 0; p.synergies?.clear?.();
      p.critChance = 0; p.parryFrenzyTimer = 0; p.riposte = 0; if (p.mods) { p.mods.piercer = 0; p.mods.comboFrenzy = 0; }
    };
    const mkTarget = (angleDeg = 0, dist = 80) => {
      const a = angleDeg * Math.PI / 180;
      const e = createEnemy("warden", p.x + Math.cos(a) * dist, p.y + Math.sin(a) * dist, 5);
      e.id = "labTarget"; e.x = p.x + Math.cos(a) * dist; e.y = p.y + Math.sin(a) * dist;
      e.r = 20; e.hp = e.maxHp = 5000; e.knockImmune = true; e.stunTimer = 0; e.state = "idle"; e.stateTimer = 0;
      g.enemies = [e]; return e;
    };
    const setSlider = (id, value) => {
      const el = document.getElementById(id);
      el.value = String(value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const slashOnce = (opts = {}) => {
      p.slashCd = 0; p.slashSwingTimer = 0; p.comboReset = 0; p.comboStep = opts.comboStep ?? 0;
      p.critChance = 0; p.parryFrenzyTimer = 0; p.riposte = 0; if (p.mods) { p.mods.piercer = 0; p.mods.comboFrenzy = 0; }
      p.aimAngle = (opts.aimDeg ?? 0) * Math.PI / 180; p.vx = 0; p.vy = 0;
      g.hitstop = 0; g.waveDelay = 999;
      let slashAimDeg = null;
      const off = g.events.on("slash", ({ attack }) => { slashAimDeg = attack.aim * 180 / Math.PI; });
      const ok = g._trySlash();
      off();
      return { ok, slashAimDeg, aimAfterDeg: p.aimAngle * 180 / Math.PI, hitstop: g.hitstop, lastAction: hf.getDiagnostics().lastAction ? { appliedHitstop: hf.getDiagnostics().lastAction.appliedHitstop, appliedShake: hf.getDiagnostics().lastAction.appliedShake, strongestTier: hf.getDiagnostics().lastAction.strongestTier } : null };
    };
    const panelSnap = () => {
      const el = document.getElementById("sbx-feel-lab");
      const r = el.getBoundingClientRect();
      return { visible: el.classList.contains("on"), display: getComputedStyle(el).display, dataset: { ...el.dataset }, rect: { l: r.left, t: r.top, r: r.right, b: r.bottom }, sliders: Object.fromEntries(["hitstopScale", "shakeScale", "knockbackScale", "aimAssistStrength"].map(k => [k, document.getElementById("feel-" + k).value])), outputs: Object.fromEntries(["hitstopScale", "shakeScale", "knockbackScale", "aimAssistStrength"].map(k => [k, document.getElementById("feel-" + k + "-val").textContent])) };
    };
    clear();
    const visible = { panel: panelSnap(), training: lab.isTrainingActive(), aimConfig: aim.getConfig() };
    // 1) 基础命中（顿帧 0.028 / 震屏 5.5）
    mkTarget(0, 80);
    const baseHit = slashOnce({ aimDeg: 0 });
    // 2) 顿帧 150%、震屏 200% 实时生效
    setSlider("feel-hitstopScale", 150); setSlider("feel-shakeScale", 200);
    const scaledPanel = panelSnap();
    const scaledState = { params: lab.getParams(), dataset: { ...document.getElementById("sbx-feel-lab").dataset }, hfScales: hf.getDiagnostics().note };
    mkTarget(0, 80);
    const scaledHit = slashOnce({ aimDeg: 0 });
    // 其余震屏也受缩放（vfx.addShake）
    g.vfx.shakeMag = 0; g.vfx.shakeEnabled = true; g.vfx.soft = false;
    lab.lastApply = null;
    g.vfx.addShake(10, 1, 0);
    const shakeApply = { lastApply: lab.getDiagnostics().lastApply, shakeMag: g.vfx.shakeMag };
    // 3) 顿帧/震屏调到 0 可关闭
    setSlider("feel-hitstopScale", 0); setSlider("feel-shakeScale", 0);
    mkTarget(0, 80);
    const zeroHit = slashOnce({ aimDeg: 0 });
    g.vfx.shakeMag = 0; lab.lastApply = null; g.vfx.addShake(10, 1, 0);
    const zeroShake = { lastApply: lab.getDiagnostics().lastApply, shakeMag: g.vfx.shakeMag };
    // 重置默认
    document.getElementById("feel-lab-reset").click();
    const afterReset1 = { params: lab.getParams(), panel: panelSnap(), counts: lab.getDiagnostics().counts, aimConfig: aim.getConfig() };
    mkTarget(0, 80);
    const resetHit = slashOnce({ aimDeg: 0 });

    // 4) 击退倍率：50% → 300 变 150；200% → 200 变 400
    clear(); lab.resetLog();
    setSlider("feel-knockbackScale", 50);
    const kbEnemy = createEnemy("rusher", p.x - 180, p.y, 5); kbEnemy.id = "kbLab"; kbEnemy.x = p.x - 180; kbEnemy.y = p.y; kbEnemy.r = 20; kbEnemy.hp = kbEnemy.maxHp = 500; kbEnemy.knockImmune = false; kbEnemy.stunTimer = 0.7; kbEnemy.vx = 0; kbEnemy.vy = 0;
    g.enemies = [kbEnemy];
    g.damageEnemy(kbEnemy, 10, false, 300, -200, false, false);
    const knockHalf = { vx: kbEnemy.vx, vy: kbEnemy.vy, hp: kbEnemy.hp, lastApply: lab.getDiagnostics().lastApply, launch: window.__STARBLADE_KNOCKBACK_COLLISION__.getDiagnostics().lastLaunch, scale: lab.getParams().knockbackScale };
    setSlider("feel-knockbackScale", 200);
    const kbEnemy2 = createEnemy("rusher", p.x - 180, p.y + 80, 5); kbEnemy2.id = "kbLab2"; kbEnemy2.x = p.x - 180; kbEnemy2.y = p.y + 80; kbEnemy2.r = 20; kbEnemy2.hp = kbEnemy2.maxHp = 500; kbEnemy2.knockImmune = false; kbEnemy2.stunTimer = 0.7; kbEnemy2.vx = 0; kbEnemy2.vy = 0;
    g.enemies = [kbEnemy2];
    g.damageEnemy(kbEnemy2, 10, false, 200, 0, false, false);
    const knockDouble = { vx: kbEnemy2.vx, vy: kbEnemy2.vy, lastApply: lab.getDiagnostics().lastApply, launch: window.__STARBLADE_KNOCKBACK_COLLISION__.getDiagnostics().lastLaunch, scale: lab.getParams().knockbackScale };
    document.getElementById("feel-lab-reset").click();

    // 5) 吸附强度实时覆盖：100% → +10° 敌人修正 10°；0% → 不修；50% → 5°；重置回 75%
    clear(); lab.resetLog();
    const aimTrials = {};
    mkTarget(10, 80);
    const t75 = slashOnce({ aimDeg: 0 });
    aimTrials.default75 = { slashAimDeg: t75.slashAimDeg, aimAfterDeg: t75.aimAfterDeg, assist: aim.getDiagnostics().lastAssist, aimConfig: aim.getConfig() };
    setSlider("feel-aimAssistStrength", 100);
    mkTarget(10, 80);
    const t100 = slashOnce({ aimDeg: 0 });
    aimTrials.attack100 = { slashAimDeg: t100.slashAimDeg, aimAfterDeg: t100.aimAfterDeg, assist: aim.getDiagnostics().lastAssist, aimConfig: aim.getConfig(), dataset: { ...document.getElementById("sbx-feel-lab").dataset }, override: lab.isOverrideActive("aimAssistStrength") };
    setSlider("feel-aimAssistStrength", 0);
    mkTarget(10, 80);
    const t0 = slashOnce({ aimDeg: 0 });
    aimTrials.attack0 = { slashAimDeg: t0.slashAimDeg, aimAfterDeg: t0.aimAfterDeg, check: aim.getDiagnostics().lastCheck, aimConfig: aim.getConfig() };
    setSlider("feel-aimAssistStrength", 50);
    mkTarget(10, 80);
    const t50 = slashOnce({ aimDeg: 0 });
    aimTrials.attack50 = { slashAimDeg: t50.slashAimDeg, aimAfterDeg: t50.aimAfterDeg, assist: aim.getDiagnostics().lastAssist, aimConfig: aim.getConfig() };
    document.getElementById("feel-lab-reset").click();
    mkTarget(10, 80);
    const tReset = slashOnce({ aimDeg: 0 });
    aimTrials.reset75 = { slashAimDeg: tReset.slashAimDeg, aimAfterDeg: tReset.aimAfterDeg, assist: aim.getDiagnostics().lastAssist, aimConfig: aim.getConfig(), override: lab.isOverrideActive("aimAssistStrength") };

    // 6) 导出配置：先调一组混合参数
    clear();
    setSlider("feel-hitstopScale", 150); setSlider("feel-shakeScale", 125); setSlider("feel-knockbackScale", 75); setSlider("feel-aimAssistStrength", 60);
    const beforeExport = { params: lab.getParams(), panel: panelSnap() };
    const exportEvents = [];
    const offExp = g.events.on("feelLabExport", e => exportEvents.push({ format: e.config?.format, params: e.config?.params, jsonLen: e.json?.length }));
    document.getElementById("feel-lab-export").click();
    offExp();
    const afterExport = {
      diag: lab.getDiagnostics(), output: document.getElementById("feel-lab-output").value,
      saved: localStorage.getItem("starblade_feel_lab_export_v1"),
      status: document.getElementById("feel-lab-status").textContent,
      events: exportEvents, panel: panelSnap(),
    };
    // 重置按钮
    document.getElementById("feel-lab-reset").click();
    const afterReset2 = { params: lab.getParams(), panel: panelSnap(), aimConfig: aim.getConfig(), status: document.getElementById("feel-lab-status").textContent };
    return {
      visible, baseHit, scaledPanel, scaledState, scaledHit, shakeApply, zeroHit, zeroShake,
      afterReset1, resetHit, knockHalf, knockDouble, aimTrials, beforeExport, afterExport, afterReset2,
      layout1280: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  // 面板训练场可见
  assert.equal(result.visible.training, true); assert.equal(result.visible.panel.visible, true); assert.equal(result.visible.panel.display, "block");
  assert.equal(result.visible.panel.dataset.feelVisible, "1"); assert.equal(result.visible.panel.dataset.feelSandbox, "1");
  assert.ok(result.visible.panel.rect.l >= 0 && result.visible.panel.rect.t >= 0 && result.visible.panel.rect.r <= 1280 && result.visible.panel.rect.b <= 720, "训练场面板应在视口内");
  // 1) 基础命中
  assert.equal(result.baseHit.ok, true); assert.equal(result.baseHit.lastAction.strongestTier, "solid");
  assert.ok(Math.abs(result.baseHit.lastAction.appliedHitstop - 0.028) < 0.002, `默认实中顿帧约 0.028：${result.baseHit.lastAction.appliedHitstop}`);
  assert.ok(Math.abs(result.baseHit.lastAction.appliedShake - 5.5) < 0.01);
  assert.ok(Math.abs(result.baseHit.hitstop - 0.028) < 0.002);
  // 2) 缩放实时生效
  assert.deepEqual(result.scaledState.params, { hitstopScale: 1.5, shakeScale: 2, knockbackScale: 1, aimAssistStrength: 0.75 });
  assert.equal(result.scaledPanel.dataset.feelHitstop, "1.5"); assert.equal(result.scaledPanel.dataset.feelShake, "2");
  assert.equal(result.scaledPanel.outputs.hitstopScale, "150%"); assert.equal(result.scaledPanel.outputs.shakeScale, "200%");
  assert.equal(result.scaledPanel.sliders.hitstopScale, "150"); assert.equal(result.scaledPanel.sliders.shakeScale, "200");
  assert.ok(Math.abs(result.scaledHit.lastAction.appliedHitstop - 0.042) < 0.002, `顿帧 150% 应为 0.042：${result.scaledHit.lastAction.appliedHitstop}`);
  assert.ok(Math.abs(result.scaledHit.lastAction.appliedShake - 11) < 0.02, `震屏 200% 应为 11：${result.scaledHit.lastAction.appliedShake}`);
  assert.ok(Math.abs(result.scaledHit.hitstop - 0.042) < 0.002);
  assert.equal(result.shakeApply.lastApply.kind, "shake"); assert.equal(result.shakeApply.lastApply.baseMag, 10);
  assert.equal(result.shakeApply.lastApply.appliedMag, 20); assert.ok(result.shakeApply.shakeMag > 10, "vfx 震屏应被放大");
  // 3) 调到 0 关闭
  assert.equal(result.zeroHit.lastAction.appliedHitstop, 0); assert.equal(result.zeroHit.lastAction.appliedShake, 0);
  assert.equal(result.zeroHit.hitstop, 0, "顿帧 0 时不应触发顿帧");
  assert.equal(result.zeroShake.lastApply.appliedMag, 0); assert.equal(result.zeroShake.shakeMag, 0);
  // 重置默认
  assert.deepEqual(result.afterReset1.params, { hitstopScale: 1, shakeScale: 1, knockbackScale: 1, aimAssistStrength: 0.75 });
  assert.equal(result.afterReset1.panel.outputs.hitstopScale, "100%"); assert.equal(result.afterReset1.panel.outputs.shakeScale, "100%");
  assert.equal(result.afterReset1.panel.sliders.hitstopScale, "100"); assert.equal(result.afterReset1.aimConfig.strength, 0.75);
  assert.ok(Math.abs(result.resetHit.lastAction.appliedHitstop - 0.028) < 0.002);
  assert.ok(Math.abs(result.resetHit.lastAction.appliedShake - 5.5) < 0.01);
  // 4) 击退倍率
  assert.equal(result.knockHalf.scale, 0.5);
  assert.equal(result.knockHalf.lastApply.kind, "knockback"); assert.equal(result.knockHalf.lastApply.rawX, 300); assert.equal(result.knockHalf.lastApply.rawY, -200);
  assert.equal(result.knockHalf.lastApply.appliedX, 150); assert.equal(result.knockHalf.lastApply.appliedY, -100);
  assert.equal(result.knockHalf.vx, 150); assert.equal(result.knockHalf.vy, -100);
  assert.equal(result.knockHalf.hp, 490);
  assert.ok(Math.abs(result.knockHalf.launch.kbSpeed - Math.hypot(150, -100)) < 0.01);
  assert.equal(result.knockHalf.launch.kbX, 150); assert.equal(result.knockHalf.launch.kbY, -100);
  assert.equal(result.knockDouble.scale, 2);
  assert.equal(result.knockDouble.lastApply.appliedX, 400); assert.equal(result.knockDouble.vx, 400); assert.equal(result.knockDouble.vy, 0);
  assert.equal(result.knockDouble.launch.kbSpeed, 400);
  // 5) 吸附实时覆盖
  assert.ok(Math.abs(result.aimTrials.default75.slashAimDeg - 7.5) < 0.05, `默认 75% 应修正 7.5°：${result.aimTrials.default75.slashAimDeg}`);
  assert.ok(Math.abs(result.aimTrials.default75.aimAfterDeg) < 1e-6);
  assert.equal(result.aimTrials.default75.aimConfig.strength, 0.75);
  assert.ok(Math.abs(result.aimTrials.attack100.slashAimDeg - 10) < 0.05, "吸附 100% 应修到 10°");
  assert.equal(result.aimTrials.attack100.aimConfig.strength, 1); assert.equal(result.aimTrials.attack100.override, true);
  assert.equal(result.aimTrials.attack100.dataset.feelAim, "1"); assert.equal(result.aimTrials.attack100.dataset.feelAimOverride, "1");
  assert.ok(Math.abs(result.aimTrials.attack100.assist.correctionDeg - 10) < 0.05);
  assert.equal(result.aimTrials.attack0.slashAimDeg, 0, "吸附 0% 不修正"); assert.equal(result.aimTrials.attack0.aimConfig.strength, 0);
  assert.equal(result.aimTrials.attack0.check.reason, "zero_strength"); assert.ok(Math.abs(result.aimTrials.attack0.aimAfterDeg) < 1e-6);
  assert.ok(Math.abs(result.aimTrials.attack50.slashAimDeg - 5) < 0.05, "吸附 50% 应修正 5°");
  assert.equal(result.aimTrials.attack50.aimConfig.strength, 0.5);
  assert.ok(Math.abs(result.aimTrials.reset75.slashAimDeg - 7.5) < 0.05, "重置后应恢复默认 75%");
  assert.equal(result.aimTrials.reset75.aimConfig.strength, 0.75); assert.equal(result.aimTrials.reset75.override, false);
  // 6) 导出配置
  assert.deepEqual(result.beforeExport.params, { hitstopScale: 1.5, shakeScale: 1.25, knockbackScale: 0.75, aimAssistStrength: 0.6 });
  assert.equal(result.beforeExport.panel.dataset.feelHitstop, "1.5"); assert.equal(result.beforeExport.panel.dataset.feelAim, "0.6");
  const exp = result.afterExport;
  assert.equal(exp.diag.counts.exports, 1); assert.equal(exp.events.length, 1);
  assert.equal(exp.events[0].format, "starblade-feel-lab-config"); assert.equal(exp.events[0].jsonLen, exp.output.length);
  assert.ok(exp.output.length > 50); const parsedOut = JSON.parse(exp.output); const parsedSaved = JSON.parse(exp.saved);
  for (const cfg of [exp.diag.lastExport.config, parsedOut, parsedSaved]) {
    assert.equal(cfg.format, "starblade-feel-lab-config"); assert.equal(cfg.version, 1); assert.equal(cfg.stage, "V0030");
    assert.ok(typeof cfg.exportedAt === "string" && !Number.isNaN(Date.parse(cfg.exportedAt)), "导出应含 ISO 时间");
    assert.deepEqual(cfg.params, { hitstopScale: 1.5, shakeScale: 1.25, knockbackScale: 0.75, aimAssistStrength: 0.6 });
    assert.deepEqual(cfg.scales, { hitstopScale: 1.5, shakeScale: 1.25, knockbackScale: 0.75, aimAssistStrength: 0.6 });
    assert.deepEqual(cfg.percents, { hitstop: 150, shake: 125, knockback: 75, aimAssist: 60 });
    assert.ok(Array.isArray(cfg.notes) && cfg.notes.join(" ").includes("V0030") === false && cfg.notes.join(" ").includes("顿帧"));
  }
  assert.ok(exp.status.includes("已导出配置 JSON") && exp.status.includes("starblade_feel_lab_export_v1"));
  assert.equal(exp.panel.dataset.feelExportCount, "1");
  assert.equal(exp.diag.panel.outputValue, exp.output);
  // 重置后
  assert.deepEqual(result.afterReset2.params, { hitstopScale: 1, shakeScale: 1, knockbackScale: 1, aimAssistStrength: 0.75 });
  assert.equal(result.afterReset2.aimConfig.strength, 0.75); assert.equal(result.afterReset2.panel.outputs.aimAssistStrength, "75%");
  assert.ok(result.afterReset2.status.includes("已重置"));
  assert.ok(result.layout1280.sw <= result.layout1280.iw && result.layout1280.sh <= result.layout1280.ih);

  // 7) 非训练场隐藏，回到训练场恢复显示；1920×1080 布局
  const visibility = await page.evaluate(() => {
    const g = window.__STARBLADE__, lab = window.__STARBLADE_FEEL_LAB__;
    g.startRun(false);
    const campaign = { mode: g.mode, sandbox: g.sandbox, visible: document.getElementById("sbx-feel-lab").classList.contains("on"), display: getComputedStyle(document.getElementById("sbx-feel-lab")).display, diag: lab.getDiagnostics().panel.visible };
    g.startRun(true);
    const sandbox = { mode: g.mode, sandbox: g.sandbox, visible: document.getElementById("sbx-feel-lab").classList.contains("on"), display: getComputedStyle(document.getElementById("sbx-feel-lab")).display, diag: lab.getDiagnostics().panel.visible };
    g.returnToTitle();
    const title = { mode: g.mode, visible: document.getElementById("sbx-feel-lab").classList.contains("on"), display: getComputedStyle(document.getElementById("sbx-feel-lab")).display, diag: lab.getDiagnostics().panel.visible };
    return { campaign, sandbox, title };
  });
  assert.equal(visibility.campaign.mode, "playing"); assert.equal(visibility.campaign.sandbox, false);
  assert.equal(visibility.campaign.visible, false); assert.equal(visibility.campaign.display, "none"); assert.equal(visibility.campaign.diag, false);
  assert.equal(visibility.sandbox.visible, true); assert.equal(visibility.sandbox.display, "block"); assert.equal(visibility.sandbox.diag, true);
  assert.equal(visibility.title.mode, "title"); assert.equal(visibility.title.visible, false); assert.equal(visibility.title.display, "none");
  await page.evaluate(() => window.__STARBLADE__.startRun(true));
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing" && window.__STARBLADE__.sandbox === true, null, { timeout: 3000 });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(130);
  const layout1080 = await page.evaluate(() => {
    const el = document.getElementById("sbx-feel-lab"); const r = el.getBoundingClientRect();
    return { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight, visible: el.classList.contains("on"), rect: { l: r.left, t: r.top, r: r.right, b: r.bottom } };
  });
  assert.equal(layout1080.visible, true);
  assert.ok(layout1080.rect.l >= 0 && layout1080.rect.t >= 0 && layout1080.rect.r <= layout1080.iw && layout1080.rect.b <= layout1080.ih);
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    config: F.FEEL_LAB_DEFAULTS, paramsMeta: F.FEEL_LAB_PARAMS,
    title: { visible: atTitle.visible, display: atTitle.display, params: atTitle.diag.params, sliders: atTitle.diag.panel.sliders },
    trainingPanel: result.visible.panel,
    hitstopShake: { base: result.baseHit, scaled: result.scaledHit, shakeApply: result.shakeApply, zero: result.zeroHit, zeroShake: result.zeroShake, reset: result.resetHit },
    knockback: { half: result.knockHalf, double: result.knockDouble },
    aimTrials: result.aimTrials,
    export: { before: result.beforeExport, params: exp.diag.lastExport.config.params, percents: exp.diag.lastExport.config.percents, counts: exp.diag.counts, status: exp.status, savedKey: F.FEEL_LAB_EXPORT_KEY, outputLen: exp.output.length },
    afterReset: result.afterReset2, visibility, layout1280: result.layout1280, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0030 手感实验台检查通过");
} finally {
  await browser?.close();
  server.kill();
}
