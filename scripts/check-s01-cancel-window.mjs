// V0025 取消窗口检查：挥刀后段可用冲刺取消、前摇不行；训练场用颜色标出每一刀的窗口（HUD + 进度环 + 每刀色块）。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-cancel-window.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const C = await import("../src/cancel-window.js");
assert.equal(C.CANCEL_WINDOW_WINDUP_RATIO, 0.4);
assert.equal(C.CANCEL_WINDOW_MIN_DURATION, 0.12);
assert.deepEqual(C.CANCEL_WINDOW_COLORS.windup, "#ff5b6e");
assert.deepEqual(C.CANCEL_WINDOW_COLORS.recovery, "#1ed760");
assert.notEqual(C.CANCEL_WINDOW_COLORS.windup, C.CANCEL_WINDOW_COLORS.recovery);
assert.equal(Object.isFrozen(C.CANCEL_WINDOW_COLORS), true);
// 窗口计算：前 40% 前摇（红/不可取消），后 60% 后段（绿/冲刺可取消）
{
  const w = C.computeSlashWindow(0.2);
  assert.equal(w.duration, 0.2); assert.equal(w.windupEnd, 0.08); assert.equal(w.recoveryStart, 0.08);
  assert.equal(w.cancelWindowStart, 0.08); assert.equal(w.cancelWindowEnd, 0.2);
  assert.equal(w.durationMs, 200); assert.equal(w.windupMs, 80); assert.equal(w.recoveryMs, 120);
  assert.equal(w.windupRatio, 0.4); assert.equal(w.windupColor, "#ff5b6e"); assert.equal(w.recoveryColor, "#1ed760");
  assert.equal(w.segments.length, 2);
  assert.deepEqual(w.segments[0], { phase: "windup", label: "前摇 · 不可取消", start: 0, end: 0.08, startPct: 0, endPct: 40, color: "#ff5b6e", cancelable: false });
  assert.deepEqual(w.segments[1], { phase: "recovery", label: "后段 · 冲刺可取消", start: 0.08, end: 0.2, startPct: 40, endPct: 100, color: "#1ed760", cancelable: true });
  assert.equal(C.computeSlashWindow(0.05).duration, 0.12, "极短刀冷却应保底 0.12s 窗口便于读招");
  assert.equal(C.computeSlashWindow(undefined).duration, 0.12);
  const custom = C.computeSlashWindow(0.4, { windupRatio: 0.25 });
  assert.equal(custom.windupEnd, 0.1); assert.equal(custom.windupMs, 100); assert.equal(custom.recoveryMs, 300);
  assert.equal(custom.segments[0].endPct, 25); assert.equal(custom.segments[1].startPct, 25);
  const clampedRatio = C.computeSlashWindow(0.2, { windupRatio: 9 });
  assert.equal(clampedRatio.windupRatio, 0.95);
  // 文本里前摇/后段/颜色对比
  assert.ok(w.segments[0].label.includes("前摇") && w.segments[0].label.includes("不可取消"));
  assert.ok(w.segments[1].label.includes("后段") && w.segments[1].label.includes("可取消"));
}
// 阶段判定：前摇/后段/已收招边界
{
  const dur = 0.2;
  const p0 = C.phaseAt(0, dur);
  assert.equal(p0.phase, "windup"); assert.equal(p0.cancelable, false); assert.equal(p0.color, "#ff5b6e"); assert.equal(p0.progress, 0); assert.equal(p0.remaining, 0.2);
  assert.ok(p0.label.includes("前摇"));
  assert.equal(C.phaseAt(0.0799, dur).phase, "windup");
  const atWin = C.phaseAt(0.08, dur);
  assert.equal(atWin.phase, "recovery", "前摇结束边界即进入可取消后段");
  assert.equal(atWin.cancelable, true); assert.equal(atWin.color, "#1ed760"); assert.ok(Math.abs(atWin.progress - 0.4) < 1e-9);
  assert.ok(atWin.label.includes("后段"));
  assert.equal(C.phaseAt(0.12, dur).phase, "recovery");
  assert.equal(C.phaseAt(0.199, dur).phase, "recovery");
  const atEnd = C.phaseAt(0.2, dur);
  assert.equal(atEnd.phase, "recovered"); assert.equal(atEnd.cancelable, false); assert.equal(atEnd.color, "#38f2ff"); assert.equal(atEnd.progress, 1); assert.equal(atEnd.remaining, 0);
  assert.ok(atEnd.label.includes("收招"));
  assert.equal(C.phaseAt(9, dur).phase, "recovered");
  assert.equal(C.phaseAt(-3, dur).phase, "windup");
  assert.equal(C.phaseAt(-3, dur).progress, 0);
  assert.equal(C.phaseAt(0.04, dur, 0.25).phase, "windup");
  assert.equal(C.phaseAt(0.06, dur, 0.25).phase, "recovery");
}
// 冲刺取消判定
{
  const dur = 0.2;
  const blocked = C.classifyCancelAttempt({ elapsed: 0.03, duration: dur, dashes: 2, dashTimer: 0 });
  assert.equal(blocked.allowed, false); assert.equal(blocked.outcome, "blocked_windup"); assert.equal(blocked.reason, "windup");
  assert.ok(blocked.label.includes("前摇") && blocked.label.includes("不可取消")); assert.ok(blocked.windupRemainingMs > 0);
  assert.equal(blocked.savedRecoveryMs, 0); assert.equal(blocked.cancelable, false);
  const ok = C.classifyCancelAttempt({ elapsed: 0.08, duration: dur, dashes: 2, dashTimer: 0 });
  assert.equal(ok.allowed, true); assert.equal(ok.outcome, "cancel_recovery"); assert.equal(ok.reason, "cancel_recovery");
  assert.ok(ok.label.includes("后段") && ok.label.includes("冲刺取消")); assert.equal(ok.savedRecoveryMs, 120);
  const mid = C.classifyCancelAttempt({ elapsed: 0.14, duration: dur, dashes: 1, dashTimer: 0 });
  assert.equal(mid.allowed, true); assert.equal(mid.savedRecoveryMs, 60);
  const noCharge = C.classifyCancelAttempt({ elapsed: 0.14, duration: dur, dashes: 0, dashTimer: 0 });
  assert.equal(noCharge.allowed, false); assert.equal(noCharge.outcome, "no_charge"); assert.ok(noCharge.label.includes("无冲刺次数"));
  const dashing = C.classifyCancelAttempt({ elapsed: 0.14, duration: dur, dashes: 2, dashTimer: 0.1 });
  assert.equal(dashing.allowed, false); assert.equal(dashing.outcome, "dashing");
  const recovered = C.classifyCancelAttempt({ elapsed: 0.2, duration: dur, dashes: 2, dashTimer: 0 });
  assert.equal(recovered.allowed, false); assert.equal(recovered.outcome, "recovered"); assert.equal(recovered.phase, "recovered");
  assert.equal(recovered.savedRecoveryMs, 0);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14691 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_CANCEL_WINDOW__ && window.__STARBLADE_HUB__ && window.__STARBLADE_DOJO__ && window.__STARBLADE_INPUT_LATENCY__ && window.__STARBLADE_HIT_FEEDBACK__ && window.__STARBLADE_HIT_REACTION__ && window.__STARBLADE_AIM_ASSIST__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  const atTitle = await page.evaluate(() => {
    window.__STARBLADE__.audio.muted = true;
    const el = document.getElementById("sbx-cancel-panel");
    return { exists: !!el, visible: window.__STARBLADE_CANCEL_WINDOW__.getDiagnostics().panelVisible, display: getComputedStyle(el).display, training: window.__STARBLADE_CANCEL_WINDOW__.isTrainingActive() };
  });
  assert.equal(atTitle.exists, true, "训练场取消窗口面板应挂载到 DOM");
  assert.equal(atTitle.visible, false); assert.equal(atTitle.display, "none"); assert.equal(atTitle.training, false);

  // 进入试刀靶场（训练场）
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; window.__STARBLADE__.startRun(true); });
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing" && window.__STARBLADE__.sandbox === true, null, { timeout: 5000 });
  await page.waitForTimeout(100);
  const result = await page.evaluate(() => {
    const g = window.__STARBLADE__, cw = window.__STARBLADE_CANCEL_WINDOW__, p = g.player;
    const D = Math.PI / 180;
    const clear = () => {
      g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.mines.length = 0;
      g.hitstop = 0; g.waveDelay = 999; g.keys.clear(); g.slowMoTimer = 0;
      g.vfx.particles.length = 0;
    };
    const resetPlayer = () => {
      p.hp = p.maxHp; p.dashes = p.maxDashes; p.dashRecharge = 0; p.dashTimer = 0;
      p.slashCd = 0; p.slashSwingTimer = 0; p.comboReset = 0; p.comboStep = 0; p.aimAngle = 0;
      p.x = g.arenaW * 0.5; p.y = g.arenaH * 0.5; p.vx = 0; p.vy = 0;
    };
    const snapPanel = () => {
      const el = document.getElementById("sbx-cancel-panel");
      const cs = el ? getComputedStyle(el) : null;
      const phaseEl = el?.querySelector("#cwp-phase");
      const segW = el?.querySelector(".cwp-seg.windup");
      const segR = el?.querySelector(".cwp-seg.recovery");
      const segC = el?.querySelector(".cwp-seg.canceled");
      const segDone = el?.querySelector(".cwp-seg.recovered");
      const chips = [...(el?.querySelectorAll(".cwp-chip") || [])].map(ch => ({
        id: ch.dataset.cwpSlash, step: ch.dataset.cwpStep, heavy: ch.dataset.cwpHeavy, state: ch.dataset.cwpState,
        text: ch.textContent.replace(/\s+/g, " ").trim(),
        miniW: ch.querySelector(".cwp-mini i.windup") ? getComputedStyle(ch.querySelector(".cwp-mini i.windup")).backgroundColor : null,
        miniR: ch.querySelector(".cwp-mini i.recovery") ? getComputedStyle(ch.querySelector(".cwp-mini i.recovery")).backgroundColor : ch.querySelector(".cwp-mini i.canceled") ? getComputedStyle(ch.querySelector(".cwp-mini i.canceled")).backgroundColor : ch.querySelector(".cwp-mini i.recovered") ? getComputedStyle(ch.querySelector(".cwp-mini i.recovered")).backgroundColor : null,
        miniWClass: ch.querySelector(".cwp-mini i.windup")?.className || null,
      }));
      return {
        visible: el.classList.contains("on"), display: cs.display, dataset: { ...el.dataset },
        text: el.textContent.replace(/\s+/g, " ").trim(),
        phaseText: phaseEl?.textContent.trim(), phaseColor: phaseEl ? getComputedStyle(phaseEl).color : null,
        segW: segW ? { width: segW.style.width, bg: getComputedStyle(segW).backgroundColor } : null,
        segR: segR ? { width: segR.style.width, bg: getComputedStyle(segR).backgroundColor } : null,
        segC: segC ? { width: segC.style.width, bg: getComputedStyle(segC).backgroundColor } : null,
        segDone: segDone ? { width: segDone.style.width, bg: getComputedStyle(segDone).backgroundColor } : null,
        chips, chipCount: chips.length,
        playheadLeft: el.querySelector(".cwp-playhead")?.style.left || null,
        panelCounts: { legend: el.querySelectorAll(".cwp-legend i").length },
      };
    };
    clear(); resetPlayer(); cw.resetLog();
    const lightInit = { dashes: p.dashes, maxDashes: p.maxDashes };
    // 1) 第一刀轻击：前摇状态
    const ok1 = g._trySlash();
    const s1 = cw.getCurrentSlash();
    const panelWindup = snapPanel();
    const diagWindup = cw.getDiagnostics();
    g._render();
    const drawWindup = cw.getDiagnostics().lastDraw;
    const drawCountWindup = cw.getDiagnostics().drawCount;
    // 前摇内直接冲刺应被拒绝且不消耗次数/不取消
    const dashesBeforeBlock = p.dashes;
    const dashBlockedDirect = g._tryDash();
    const afterBlockDirect = { dashes: p.dashes, dashTimer: p.dashTimer, active: cw.getCurrentSlash(), lastBlocked: cw.getDiagnostics().lastBlocked, counts: cw.getDiagnostics().counts, panel: snapPanel() };
    // 前摇内真实 Space 输入 + 模拟帧：同样不生效，且清空冲刺缓冲
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", bubbles: true }));
    const bufBeforeTick = g.buffers.dash;
    g._stepPlaying(1 / 120);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space", bubbles: true }));
    const afterBlockKey = { dashes: p.dashes, dashTimer: p.dashTimer, buffer: g.buffers.dash, bufBeforeTick, active: cw.getCurrentSlash(), counts: cw.getDiagnostics().counts, lastBlocked: cw.getDiagnostics().lastBlocked };
    // 2) 推进到可取消后段（模拟帧）
    let ticksToRecovery = 0;
    while (cw.getCurrentSlash() && cw.getCurrentSlash().phase === "windup" && ticksToRecovery++ < 60) {
      g.hitstop = 0; g.enemies.length = 0; g.waveDelay = 999;
      g._stepPlaying(1 / 120);
    }
    const stateRecovery = cw.getCurrentSlash();
    const panelRecovery = snapPanel();
    const dashCdBeforeCancel = p.slashCd;
    g._render();
    const drawRecovery = cw.getDiagnostics().lastDraw;
    const dashesBeforeCancel = p.dashes;
    // 3) 后段真实 Space 冲刺取消
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", bubbles: true }));
    g._stepPlaying(1 / 120);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space", bubbles: true }));
    const afterCancel = {
      active: cw.getCurrentSlash(), lastSlash: cw.getDiagnostics().lastSlash, lastCancel: cw.getDiagnostics().lastCancel,
      counts: cw.getDiagnostics().counts, dashes: p.dashes, dashTimer: p.dashTimer, slashCd: p.slashCd,
      slashSwingTimer: p.slashSwingTimer, comboReset: p.comboReset, panel: snapPanel(),
      lastDraw: cw.getDiagnostics().lastDraw,
    };
    // 4) 自然收招：等待整个窗口结束
    clear(); p.dashTimer = 0; resetPlayer(); cw.resetLog();
    const ok2 = g._trySlash();
    const s2Start = cw.getCurrentSlash();
    const panelSecondWindup = snapPanel();
    let ticksToRecoverDone = 0;
    while (cw.getCurrentSlash() && ticksToRecoverDone++ < 120) {
      g.hitstop = 0; g.enemies.length = 0; g.waveDelay = 999;
      g._stepPlaying(1 / 120);
    }
    const natural = {
      active: cw.getCurrentSlash(), lastSlash: cw.getDiagnostics().lastSlash, counts: cw.getDiagnostics().counts,
      dashes: p.dashes, slashCd: p.slashCd, panel: snapPanel(), ticks: ticksToRecoverDone,
    };
    // 收招后冲刺属于普通冲刺，不计取消
    const cancelCountBeforeNormalDash = cw.getDiagnostics().counts.canceled;
    const normalDashOk = g._tryDash();
    const normalDash = { ok: normalDashOk, dashes: p.dashes, canceledCount: cw.getDiagnostics().counts.canceled, lastCancel: cw.getDiagnostics().lastCancel, before: cancelCountBeforeNormalDash };
    // 5) 重击窗口更宽：第三段
    clear(); p.dashTimer = 0; resetPlayer(); cw.resetLog();
    p.comboStep = 2; p.comboReset = 1; p.slashCd = 0;
    const ok3 = g._trySlash();
    const s3 = cw.getCurrentSlash();
    const panelHeavy = snapPanel();
    let heavyTicks = 0;
    while (cw.getCurrentSlash() && cw.getCurrentSlash().phase === "windup" && heavyTicks++ < 80) {
      g.hitstop = 0; g.enemies.length = 0; g.waveDelay = 999;
      g._stepPlaying(1 / 120);
    }
    const s3Recovery = cw.getCurrentSlash();
    const dashesBeforeHeavyCancel = p.dashes;
    const heavyDash = g._tryDash();
    const heavyCancel = { dashOk: heavyDash, active: cw.getCurrentSlash(), lastSlash: cw.getDiagnostics().lastSlash, lastCancel: cw.getDiagnostics().lastCancel, counts: cw.getDiagnostics().counts, dashes: p.dashes, slashCd: p.slashCd, panel: snapPanel(), recoveryState: s3Recovery };
    // 6) 第三刀恢复后，训练场色块记录每一刀窗口（含前摇红/后段绿/已取消金/已收招青）
    clear(); p.dashTimer = 0; resetPlayer(); cw.resetLog();
    g._trySlash(); // 第 1 刀自然收招
    let t = 0; while (cw.getCurrentSlash() && t++ < 120) { g.hitstop = 0; g.enemies.length = 0; g.waveDelay = 999; g._stepPlaying(1 / 120); }
    clear(); p.dashTimer = 0; p.comboStep = 0; p.comboReset = 0; p.slashCd = 0; p.slashSwingTimer = 0; p.dashes = p.maxDashes;
    g._trySlash(); // 第 2 刀后段冲刺取消
    let t2 = 0; while (cw.getCurrentSlash() && cw.getCurrentSlash().phase !== "recovery" && t2++ < 60) { g.hitstop = 0; g.enemies.length = 0; g.waveDelay = 999; g._stepPlaying(1 / 120); }
    g._tryDash();
    clear(); p.dashTimer = 0; p.dashes = p.maxDashes; p.slashCd = 0; p.slashSwingTimer = 0; p.comboReset = 0; p.comboStep = 0;
    g._trySlash(); // 第 3 刀处于前摇
    const multi = { panel: snapPanel(), diag: cw.getDiagnostics() };
    const layout1280 = { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight };
    const panelRect1280 = (() => { const r = document.getElementById("sbx-cancel-panel").getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; })();
    return {
      training: { sandbox: g.sandbox, mode: g.mode, active: cw.isTrainingActive() },
      lightInit, ok1, s1, panelWindup, diagWindup, drawWindup, drawCountWindup,
      dashesBeforeBlock, dashBlockedDirect, afterBlockDirect, bufBeforeTick, afterBlockKey,
      ticksToRecovery, stateRecovery, panelRecovery, dashCdBeforeCancel, drawRecovery,
      dashesBeforeCancel, afterCancel,
      ok2, s2Start, panelSecondWindup, natural, normalDash, cancelCountBeforeNormalDash,
      ok3, s3, panelHeavy, heavyTicks, heavyDash, heavyCancel, dashesBeforeHeavyCancel,
      multi, layout1280, panelRect1280,
    };
  });
  assert.equal(result.training.sandbox, true); assert.equal(result.training.mode, "playing"); assert.equal(result.training.active, true);
  // 1) 第一刀窗口 & 训练场面板初始
  assert.equal(result.ok1, true);
  const light = result.s1;
  assert.equal(light.phase, "windup"); assert.equal(light.cancelable, false); assert.equal(light.step, 0); assert.equal(light.isHeavy, false);
  assert.ok(light.duration >= 0.12 && light.windupMs >= 48 && light.recoveryMs >= 72);
  assert.equal(light.windupMs, Math.round(light.duration * 0.4 * 1000)); assert.equal(light.recoveryMs, Math.round(light.duration * 0.6 * 1000));
  assert.equal(light.segments.length, 2); assert.equal(light.segments[0].color, "#ff5b6e"); assert.equal(light.segments[1].color, "#1ed760");
  const pw = result.panelWindup;
  assert.equal(pw.visible, true); assert.equal(pw.display, "block");
  assert.equal(pw.dataset.cwpVisible, "1"); assert.equal(pw.dataset.cwpPhase, "windup"); assert.equal(pw.dataset.cwpStep, "1"); assert.equal(pw.dataset.cwpHeavy, "0");
  assert.equal(pw.dataset.cwpDurationMs, String(light.durationMs)); assert.equal(pw.dataset.cwpWindupMs, String(light.windupMs)); assert.equal(pw.dataset.cwpRecoveryMs, String(light.recoveryMs));
  assert.ok(pw.text.includes("取消窗口") && pw.text.includes("训练场") && pw.text.includes("前摇") && pw.text.includes("不可取消") && pw.text.includes("后段") && pw.text.includes("冲刺可取消"));
  assert.ok(pw.text.includes(`前摇 ${light.windupMs} 毫秒不可取消`) && pw.text.includes(`后段 ${light.recoveryMs} 毫秒冲刺可取消`));
  assert.equal(pw.segW.width, "40%"); assert.equal(pw.segR.width, "60%");
  assert.equal(pw.segW.bg, "rgb(255, 91, 110)"); assert.equal(pw.segR.bg, "rgb(30, 215, 96)");
  assert.ok(pw.phaseText.includes("前摇") && pw.phaseColor === "rgb(255, 91, 110)");
  assert.equal(pw.chipCount, 1); assert.equal(pw.chips[0].state, "windup"); assert.equal(pw.chips[0].step, "1"); assert.equal(pw.chips[0].heavy, "0");
  assert.ok(pw.chips[0].text.includes("前摇")); assert.equal(pw.chips[0].miniW, "rgb(255, 91, 110)"); assert.equal(pw.chips[0].miniR, "rgb(30, 215, 96)");
  assert.equal(result.drawWindup.phase, "windup"); assert.equal(result.drawWindup.color, "#ff5b6e"); assert.ok(result.drawCountWindup >= 1);
  // 2) 前摇内直接冲刺/键盘冲刺都被拒绝：不扣冲刺次数、不取消、缓冲清空
  assert.equal(result.dashBlockedDirect, false, "前摇内冲刺应被拒绝");
  assert.equal(result.afterBlockDirect.dashes, result.dashesBeforeBlock, "前摇内冲刺不得消耗冲刺次数");
  assert.equal(result.afterBlockDirect.dashTimer, 0);
  assert.ok(result.afterBlockDirect.active && result.afterBlockDirect.active.phase === "windup", "前摇内冲刺不得取消挥刀");
  assert.equal(result.afterBlockDirect.lastBlocked.outcome, "blocked_windup"); assert.ok(result.afterBlockDirect.lastBlocked.label.includes("前摇") && result.afterBlockDirect.lastBlocked.label.includes("不可取消"));
  assert.equal(result.afterBlockDirect.counts.blocked, 1); assert.equal(result.afterBlockDirect.counts.canceled, 0);
  assert.ok(result.afterBlockDirect.panel.text.includes("前摇") && result.afterBlockDirect.panel.text.includes("不可取消"));
  assert.equal(result.bufBeforeTick, 0.14);
  assert.equal(result.afterBlockKey.dashes, result.dashesBeforeBlock, "前摇内按键冲刺不得生效");
  assert.equal(result.afterBlockKey.buffer, 0, "前摇内冲刺输入应被清掉，不延迟到后段自动取消");
  assert.equal(result.afterBlockKey.dashTimer, 0);
  assert.ok(result.afterBlockKey.active && result.afterBlockKey.active.phase === "windup");
  assert.ok(result.afterBlockKey.counts.blocked >= 2);
  // 3) 进入后段：颜色/阶段切换
  assert.ok(result.ticksToRecovery >= 1 && result.ticksToRecovery < 60);
  const rec = result.stateRecovery;
  assert.ok(rec && rec.phase === "recovery" && rec.cancelable === true, "推进到后段应可取消");
  assert.equal(rec.color, "#1ed760"); assert.ok(rec.elapsed >= rec.windupEnd - 1e-6 && rec.elapsed < rec.duration);
  const pr = result.panelRecovery;
  assert.equal(pr.dataset.cwpPhase, "recovery"); assert.equal(pr.dataset.cwpColor, "#1ed760"); assert.equal(pr.chips[0].state, "recovery");
  assert.ok(pr.phaseText.includes("后段") && pr.phaseText.includes("可取消")); assert.equal(pr.phaseColor, "rgb(30, 215, 96)");
  assert.equal(result.drawRecovery.phase, "recovery"); assert.equal(result.drawRecovery.color, "#1ed760");
  assert.ok(result.dashCdBeforeCancel > 0, "后段取消前刀冷却尚未结束");
  // 4) 后段冲刺取消成功
  assert.equal(result.afterCancel.active, null, "后段冲刺后挥刀状态应结束");
  assert.equal(result.afterCancel.lastSlash.canceled, true); assert.equal(result.afterCancel.lastSlash.phase, "canceled");
  assert.equal(result.afterCancel.lastSlash.canceledAt >= rec.windupEnd - 0.02, true);
  assert.ok(result.afterCancel.lastSlash.savedRecoveryMs > 0);
  assert.equal(result.afterCancel.lastCancel.outcome, "cancel_recovery"); assert.equal(result.afterCancel.lastCancel.savedRecoveryMs, result.afterCancel.lastSlash.savedRecoveryMs);
  assert.equal(result.afterCancel.counts.canceled, 1); assert.equal(result.afterCancel.counts.recovered, 0);
  assert.equal(result.afterCancel.dashes, result.dashesBeforeCancel - 1, "后段冲刺应正常消耗一次冲刺");
  assert.ok(result.afterCancel.dashTimer > 0, "冲刺应正常执行");
  assert.equal(result.afterCancel.slashCd, 0, "冲刺取消应清空刀冷却");
  assert.equal(result.afterCancel.slashSwingTimer, 0, "冲刺取消应结束挥刀后摇");
  assert.ok(result.afterCancel.comboReset > 0, "取消收招不应清空连段计时");
  const pc = result.afterCancel.panel;
  assert.equal(pc.dataset.cwpState, "canceled"); assert.equal(pc.dataset.cwpPhase, "canceled");
  assert.ok(pc.segC && pc.segC.bg === "rgb(245, 196, 81)", "取消后的窗口应用金色标记");
  assert.ok(pc.text.includes("后段于") && pc.text.includes("冲刺取消") && pc.text.includes("省"));
  assert.equal(pc.chips[0].state, "canceled"); assert.ok(pc.chips[0].text.includes("已取消")); assert.equal(pc.chips[0].miniR, "rgb(245, 196, 81)");
  // 5) 自然收招
  assert.equal(result.ok2, true); assert.ok(result.s2Start && result.s2Start.phase === "windup");
  assert.equal(result.panelSecondWindup.chips.length, 1);
  assert.equal(result.natural.active, null); assert.equal(result.natural.lastSlash.recovered, true); assert.equal(result.natural.lastSlash.canceled, false);
  assert.equal(result.natural.counts.recovered, 1); assert.equal(result.natural.counts.canceled, 0);
  assert.equal(result.natural.dashes, result.lightInit.dashes, "自然收招不消耗冲刺");
  assert.equal(result.natural.panel.dataset.cwpState, "recovered");
  assert.ok(result.natural.panel.segDone && result.natural.panel.segDone.bg === "rgb(56, 242, 255)", "自然收招窗口应用青色标记");
  assert.equal(result.natural.panel.chips[0].state, "recovered"); assert.ok(result.natural.panel.chips[0].text.includes("已收招"));
  assert.equal(result.natural.panel.chips[0].miniR, "rgb(56, 242, 255)");
  // 收招后普通冲刺不计取消
  assert.equal(result.normalDash.ok, true); assert.equal(result.normalDash.dashes, result.lightInit.dashes - 1);
  assert.equal(result.normalDash.canceledCount, result.cancelCountBeforeNormalDash); assert.equal(result.normalDash.lastCancel, null, "收招后的普通冲刺不计入取消记录");
  // 6) 重击第三段：窗口更宽、可直接冲刺取消
  assert.equal(result.ok3, true); assert.equal(result.s3.isHeavy, true); assert.equal(result.s3.step, 2);
  assert.ok(result.s3.duration > light.duration, "重击收招应比轻击更久");
  assert.ok(result.s3.windupMs + result.s3.recoveryMs >= light.windupMs + light.recoveryMs);
  assert.equal(result.panelHeavy.dataset.cwpHeavy, "1"); assert.equal(result.panelHeavy.dataset.cwpStep, "3");
  assert.ok(result.panelHeavy.text.includes("3重") || result.panelHeavy.text.includes("第 3 段 · 重击"));
  assert.equal(result.panelHeavy.segW.width, "40%"); assert.equal(result.panelHeavy.segR.width, "60%");
  assert.ok(result.heavyTicks >= 1);
  assert.ok(result.heavyCancel.recoveryState && result.heavyCancel.recoveryState.phase === "recovery");
  assert.equal(result.heavyDash, true); assert.equal(result.heavyCancel.lastSlash.canceled, true); assert.equal(result.heavyCancel.counts.canceled, 1);
  assert.equal(result.heavyCancel.dashes, result.dashesBeforeHeavyCancel - 1); assert.equal(result.heavyCancel.slashCd, 0);
  assert.ok(result.heavyCancel.lastCancel.savedRecoveryMs > 0);
  assert.equal(result.heavyCancel.panel.chips.length, 1); assert.equal(result.heavyCancel.panel.chips[0].heavy, "1"); assert.equal(result.heavyCancel.panel.chips[0].state, "canceled");
  // 7) 多刀色块窗口记录
  assert.ok(result.multi.panel.chips.length >= 1 && result.multi.panel.chips.length <= 6);
  for (const ch of result.multi.panel.chips) {
    assert.ok(["windup", "recovery", "canceled", "recovered"].includes(ch.state));
    assert.equal(ch.miniW, "rgb(255, 91, 110)", "每刀前摇段应为红色标记");
    assert.ok(["rgb(30, 215, 96)", "rgb(245, 196, 81)", "rgb(56, 242, 255)"].includes(ch.miniR), "每刀后段应按状态着色");
  }
  assert.ok(result.multi.diag.counts.started >= 3); assert.ok(result.multi.diag.hooked.trySlash && result.multi.diag.hooked.tryDash && result.multi.diag.hooked.updatePlayer);
  // 布局
  assert.ok(result.panelRect1280.l >= 0 && result.panelRect1280.t >= 0 && result.panelRect1280.r <= 1280 && result.panelRect1280.b <= 720, "训练场窗口面板应在视口内");
  assert.ok(result.layout1280.sw <= result.layout1280.iw && result.layout1280.sh <= result.layout1280.ih);

  // 8) 非训练场：正常战役不显示面板，但取消窗口机制仍生效
  const normalMode = await page.evaluate(() => {
    const g = window.__STARBLADE__, cw = window.__STARBLADE_CANCEL_WINDOW__, p = g.player;
    g.startRun(false);
    g.audio.muted = true;
    g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.waveDelay = 999; g.hitstop = 0;
    p.dashes = p.maxDashes; p.dashTimer = 0; p.slashCd = 0; p.comboReset = 0; p.comboStep = 0; p.slashSwingTimer = 0;
    cw.resetLog();
    const hiddenBefore = { training: cw.isTrainingActive(), panelVisible: cw.getDiagnostics().panelVisible, display: getComputedStyle(document.getElementById("sbx-cancel-panel")).display };
    g._trySlash();
    const hiddenDuring = { panelVisible: cw.getDiagnostics().panelVisible, display: getComputedStyle(document.getElementById("sbx-cancel-panel")).display, phase: cw.getCurrentSlash()?.phase };
    const blockedNow = g._tryDash();
    let t = 0; while (cw.getCurrentSlash() && cw.getCurrentSlash().phase !== "recovery" && t++ < 40) g._stepPlaying(1 / 120);
    const dashOk = g._tryDash();
    return { hiddenBefore, hiddenDuring, blockedNow, dashOk, canceled: cw.getDiagnostics().lastSlash.canceled, counts: cw.getDiagnostics().counts, mode: g.mode, sandbox: g.sandbox };
  });
  assert.equal(normalMode.mode, "playing"); assert.equal(normalMode.sandbox, false);
  assert.equal(normalMode.hiddenBefore.training, false); assert.equal(normalMode.hiddenBefore.panelVisible, false); assert.equal(normalMode.hiddenBefore.display, "none");
  assert.equal(normalMode.hiddenDuring.panelVisible, false); assert.equal(normalMode.hiddenDuring.display, "none");
  assert.equal(normalMode.blockedNow, false, "非训练场前摇同样不可取消");
  assert.equal(normalMode.dashOk, true); assert.equal(normalMode.canceled, true); assert.equal(normalMode.counts.canceled, 1);

  // 9) 1920×1080 训练场布局 & 尾检查
  await page.evaluate(() => { const g = window.__STARBLADE__; g.startRun(true); g.audio.muted = true; g.enemies.length = 0; g.waveDelay = 999; g.player.dashes = g.player.maxDashes; g.player.slashCd = 0; g.__STARBLADE_CANCEL_WINDOW__?.resetLog?.(); g._trySlash?.(); });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(140);
  const layout1080 = await page.evaluate(() => {
    const el = document.getElementById("sbx-cancel-panel"); const r = el.getBoundingClientRect();
    return { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight, visible: el.classList.contains("on"), display: getComputedStyle(el).display, rect: { l: r.left, t: r.top, r: r.right, b: r.bottom } };
  });
  assert.equal(layout1080.visible, true); assert.equal(layout1080.display, "block");
  assert.ok(layout1080.rect.l >= 0 && layout1080.rect.t >= 0 && layout1080.rect.r <= layout1080.iw && layout1080.rect.b <= layout1080.ih);
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    constants: { windupRatio: C.CANCEL_WINDOW_WINDUP_RATIO, minDuration: C.CANCEL_WINDOW_MIN_DURATION, colors: C.CANCEL_WINDOW_COLORS },
    window: C.computeSlashWindow(0.2),
    light: { state: result.s1, panel: result.panelWindup, draw: result.drawWindup, drawCount: result.drawCountWindup },
    windupDash: { direct: result.dashBlockedDirect, afterDirect: { dashes: result.afterBlockDirect.dashes, dashTimer: result.afterBlockDirect.dashTimer, active: result.afterBlockDirect.active, lastBlocked: result.afterBlockDirect.lastBlocked, counts: result.afterBlockDirect.counts }, afterKey: result.afterBlockKey },
    recovery: { ticks: result.ticksToRecovery, state: result.stateRecovery, panel: result.panelRecovery, draw: result.drawRecovery, dashCdBeforeCancel: result.dashCdBeforeCancel },
    cancel: result.afterCancel,
    natural: result.natural, normalDash: result.normalDash,
    heavy: { state: result.s3, ticks: result.heavyTicks, cancel: result.heavyCancel, panel: result.panelHeavy },
    multi: { panel: result.multi.panel, diag: { counts: result.multi.diag.counts, hooked: result.multi.diag.hooked } },
    normalMode,
    layout1280: result.layout1280, panelRect1280: result.panelRect1280, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0025 取消窗口检查通过");
} finally {
  await browser?.close();
  server.kill();
}
