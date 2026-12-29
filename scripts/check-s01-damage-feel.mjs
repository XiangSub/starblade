// V0028 受伤手感检查：掉血瞬间音乐断 0.1 秒 + 一声心跳 + 屏幕边缘按来袭方向亮红。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-damage-feel.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const H = await import("../src/damage-feel.js");
assert.equal(H.HURT_FEEL_CONFIG.musicGapMs, 100);
assert.equal(H.HURT_FEEL_CONFIG.musicGapSec, 0.1);
assert.equal(H.HURT_FEEL_CONFIG.heartbeat.thumps, 2);
assert.equal(H.HURT_FEEL_CONFIG.heartbeat.lubHz, 64);
assert.equal(H.HURT_FEEL_CONFIG.heartbeat.dubHz, 50);
assert.equal(H.HURT_FEEL_CONFIG.edge.durationMs, 420);
assert.equal(H.HURT_FEEL_CONFIG.edge.maxIntensity, 0.9);
assert.equal(H.HURT_FEEL_CONFIG.edge.color, "#ff2d55");
assert.deepEqual([...H.HURT_FEEL_CONFIG.edge.sides], ["top", "right", "bottom", "left"]);
assert.equal(Object.isFrozen(H.HURT_FEEL_CONFIG), true);
assert.equal(Object.isFrozen(H.HURT_FEEL_CONFIG.edge), true);
// 来袭方向归一化与四边权重
{
  const r = H.normalizeHurtDirection({ fromX: 100, fromY: 0, playerX: 0, playerY: 0 });
  assert.equal(r.side, "right"); assert.equal(r.angleDeg, 0); assert.equal(r.sourceProvided, true);
  assert.deepEqual(r.weights, { top: 0, right: 1, bottom: 0, left: 0 });
  assert.equal(r.vectorX, 1); assert.equal(r.vectorY, 0); assert.equal(r.primaryWeight, 1);
  const l = H.normalizeHurtDirection({ fromX: -100, fromY: 0, playerX: 0, playerY: 0 });
  assert.equal(l.side, "left"); assert.deepEqual(l.weights, { top: 0, right: 0, bottom: 0, left: 1 });
  const t = H.normalizeHurtDirection({ fromX: 0, fromY: -100, playerX: 0, playerY: 0 });
  assert.equal(t.side, "top"); assert.deepEqual(t.weights, { top: 1, right: 0, bottom: 0, left: 0 });
  const b = H.normalizeHurtDirection({ fromX: 0, fromY: 100, playerX: 0, playerY: 0 });
  assert.equal(b.side, "bottom"); assert.deepEqual(b.weights, { top: 0, right: 0, bottom: 1, left: 0 });
  const tr = H.normalizeHurtDirection({ fromX: 100, fromY: -100, playerX: 0, playerY: 0 });
  assert.equal(tr.side, "right");
  assert.ok(Math.abs(tr.weights.right - Math.SQRT1_2) < 1e-3 && Math.abs(tr.weights.top - Math.SQRT1_2) < 1e-3);
  assert.equal(tr.weights.left, 0); assert.equal(tr.weights.bottom, 0);
  const bl = H.normalizeHurtDirection({ fromX: -60, fromY: 60, playerX: 0, playerY: 0 });
  assert.equal(bl.side, "left"); assert.ok(bl.weights.left > 0 && bl.weights.bottom > 0 && bl.weights.right === 0 && bl.weights.top === 0);
  // 无来源坐标 / 与玩家重合时用准星方向兜底
  const fallback = H.normalizeHurtDirection({ fromX: undefined, fromY: undefined, playerX: 10, playerY: 10, aimAngle: Math.PI / 2 });
  assert.equal(fallback.sourceProvided, false); assert.equal(fallback.side, "bottom");
  assert.deepEqual(fallback.weights, { top: 0, right: 0, bottom: 1, left: 0 });
  const same = H.normalizeHurtDirection({ fromX: 5, fromY: 5, playerX: 5, playerY: 5, aimAngle: Math.PI });
  assert.equal(same.sourceProvided, false); assert.equal(same.side, "left");
  // 四边透明度
  const or = H.edgeSideOpacities(r, 0.9);
  assert.deepEqual(or, { top: 0, right: 0.9, bottom: 0, left: 0 });
  const ol = H.edgeSideOpacities(l, 0.9);
  assert.deepEqual(ol, { top: 0, right: 0, bottom: 0, left: 0.9 });
  const otr = H.edgeSideOpacities(tr, 0.9);
  assert.ok(Math.abs(otr.right - 0.636) < 0.002 && Math.abs(otr.top - 0.636) < 0.002 && otr.left === 0 && otr.bottom === 0);
  assert.deepEqual(H.edgeSideOpacities(r, 0), { top: 0, right: 0, bottom: 0, left: 0 });
  // 强度曲线：瞬间最亮，0.42s 归零
  assert.equal(H.edgeIntensityAt(0), 0.9);
  assert.ok(H.edgeIntensityAt(0.1) > 0 && H.edgeIntensityAt(0.1) < 0.9);
  assert.ok(H.edgeIntensityAt(0.35) < H.edgeIntensityAt(0.1));
  assert.equal(H.edgeIntensityAt(0.42), 0);
  assert.equal(H.edgeIntensityAt(9), 0);
  assert.equal(H.edgeIntensityAt(-1), 0.9);
  const custom = H.edgeIntensityAt(0.1, { durationSec: 0.2, maxIntensity: 1, fadePower: 1 });
  assert.ok(Math.abs(custom - 0.5) < 1e-6);
  // 组合输出
  const edge0 = H.computeHurtEdge({ fromX: 100, fromY: 0, playerX: 0, playerY: 0, elapsedSec: 0 });
  assert.equal(edge0.active, true); assert.equal(edge0.side, "right"); assert.equal(edge0.intensity, 0.9); assert.equal(edge0.sideOpacity, 0.9);
  assert.deepEqual(edge0.opacities, { top: 0, right: 0.9, bottom: 0, left: 0 });
  const edgeHalf = H.computeHurtEdge({ fromX: 100, fromY: 0, playerX: 0, playerY: 0, elapsedSec: 0.21 });
  assert.ok(edgeHalf.active && edgeHalf.intensity > 0 && edgeHalf.intensity < 0.9); assert.ok(edgeHalf.sideOpacity < 0.9);
  const edgeEnd = H.computeHurtEdge({ fromX: 100, fromY: 0, playerX: 0, playerY: 0, elapsedSec: 0.42 });
  assert.equal(edgeEnd.active, false); assert.equal(edgeEnd.sideOpacity, 0); assert.deepEqual(edgeEnd.opacities, { top: 0, right: 0, bottom: 0, left: 0 });
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14731 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_DAMAGE_FEEL__ && window.__STARBLADE_HUB__ && window.__STARBLADE_CAMERA__ && window.__STARBLADE_PERFECT_PARRY__ && window.__STARBLADE_INPUT_LATENCY__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    g.startRun(false);
    const a = g.audio;
    a.muted = false; a.unlock();
    if (a.ctx && a.ctx.state !== "running") await a.ctx.resume();
    g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.waveDelay = 999; g.hitstop = 0;
  });
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing", null, { timeout: 5000 });
  await page.waitForTimeout(90);

  const result = await page.evaluate(() => {
    const g = window.__STARBLADE__, df = window.__STARBLADE_DAMAGE_FEEL__, a = g.audio, p = g.player;
    const setup = () => {
      g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.mines.length = 0; g.hitstop = 0; g.waveDelay = 999;
      p.hp = p.maxHp = 100; p.invuln = 0; p.aimAngle = 0; p.x = g.arenaW * 0.5; p.y = g.arenaH * 0.5; p.vx = 0; p.vy = 0;
      g.keys.clear(); g.slowMoTimer = 0;
    };
    const overlaySnap = () => {
      const el = document.getElementById("sbx-hurt-edge");
      const cs = getComputedStyle(el);
      const sides = {};
      for (const s of ["top", "right", "bottom", "left"]) {
        const child = el.querySelector(`.sbdh-side[data-hurt-side="${s}"]`);
        const ccs = getComputedStyle(child);
        sides[s] = { opacity: child.style.opacity, bg: ccs.backgroundImage, rect: (() => { const r = child.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; })() };
      }
      const r = el.getBoundingClientRect();
      return {
        exists: !!el, classes: el.className, visible: el.classList.contains("on"), styleOpacity: el.style.opacity, computedOpacity: cs.opacity,
        pointerEvents: cs.pointerEvents, zIndex: cs.zIndex, rect: { l: r.left, t: r.top, r: r.right, b: r.bottom },
        dataset: { ...el.dataset }, sides, sideCount: el.querySelectorAll(".sbdh-side").length,
      };
    };
    setup(); df.resetLog(); a.musicGapLog.length = 0; a.heartbeatLog.length = 0; a.musicGapCount = 0; a.heartbeatCount = 0;
    a.bgmBaseGain = 0.30; if (a.bgmGain) a.bgmGain.gain.value = 0.30;
    const initial = { diag: df.getDiagnostics(), overlay: overlaySnap(), bgmGain: a.bgmGain ? Number(a.bgmGain.gain.value) : null, ctx: a.ctx?.state };
    const hurtEvents = [];
    const off = g.events.on("hurtFeel", e => hurtEvents.push({ side: e.side, weights: e.weights, musicGapMs: e.musicGapMs, heartbeat: e.heartbeat, edgeDurationMs: e.edgeDurationMs, damage: e.record?.damage }));
    // 1) 右侧来袭受击
    const px = p.x, py = p.y;
    const hpBefore = p.hp;
    g.damagePlayer(20, px + 120, py);
    const right = {
      hpAfter: p.hp, hpBefore, invuln: p.invuln,
      diag: df.getDiagnostics(), overlay: overlaySnap(), hurtEvents: [...hurtEvents],
      audioGap: a.getMusicGapState(), heartbeat: a.lastHeartbeatInfo, heartbeatCount: a.heartbeatCount, gapLog: a.musicGapLog.slice(), heartLog: a.heartbeatLog.slice(),
      bgmGain: a.bgmGain ? Number(a.bgmGain.gain.value) : null, ctx: a.ctx?.state,
    };
    // 步进 12 帧=0.1s 看红光衰减
    g.hitstop = 0;
    for (let i = 0; i < 12; i++) { g.hitstop = 0; g.waveDelay = 999; g.enemies.length = 0; g._stepPlaying(1 / 120); }
    const mid = { active: df.getActive(), overlay: overlaySnap(), diag: df.getDiagnostics() };
    // 继续步进直到结束
    for (let i = 0; i < 60; i++) { g.hitstop = 0; g.waveDelay = 999; g.enemies.length = 0; g._stepPlaying(1 / 120); }
    const ended = { active: df.getActive(), overlay: overlaySnap(), diagCounts: df.getDiagnostics().counts };
    // 2) 四个方向/斜向
    const dirTrial = (dx, dy, label) => {
      setup(); df.resetLog(); p.x = px; p.y = py; p.hp = p.maxHp = 100; p.invuln = 0;
      g.damagePlayer(10, p.x + dx, p.y + dy);
      const act = df.getActive(); const ov = overlaySnap();
      return { label, side: act?.side, angleDeg: act?.angleDeg, weights: act?.weights, sideOpacities: act?.sideOpacities, dataset: ov.dataset, sides: { top: ov.sides.top.opacity, right: ov.sides.right.opacity, bottom: ov.sides.bottom.opacity, left: ov.sides.left.opacity }, bgRight: ov.sides.right.bg, active: !!act };
    };
    const left = dirTrial(-120, 0, "left");
    const top = dirTrial(0, -120, "top");
    const bottom = dirTrial(0, 120, "bottom");
    const diagTR = dirTrial(100, -100, "top-right");
    // 3) 缺失来源坐标：按准星方向兜底
    setup(); df.resetLog(); p.aimAngle = Math.PI / 2; p.hp = p.maxHp = 100; p.invuln = 0;
    g.events.emit("hurt", { damage: 7 });
    const fallback = { active: df.getActive(), overlay: overlaySnap() };
    off();
    // 4) 标题事件隐藏并清空红边
    g.returnToTitle();
    const afterTitle = { active: df.getActive(), overlay: overlaySnap(), mode: g.mode };
    return { initial, right, mid, ended, left, top, bottom, diagTR, fallback, afterTitle, layout1280: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight } };
  });
  // 初始隐藏
  assert.equal(result.initial.overlay.exists, true); assert.equal(result.initial.overlay.visible, false);
  assert.equal(result.initial.overlay.dataset.hurtActive, "0");
  assert.equal(result.initial.overlay.dataset.hurtColor, "#ff2d55");
  assert.equal(result.initial.overlay.dataset.hurtDurationMs, "420");
  assert.equal(result.initial.overlay.dataset.hurtMusicGapMs, "100");
  assert.equal(result.initial.overlay.sideCount, 4);
  assert.equal(result.initial.overlay.pointerEvents, "none");
  assert.equal(result.initial.diag.counts.hurts, 0);
  assert.equal(result.initial.diag.overlay.visible, false);
  // 1) 右侧受击
  assert.equal(result.right.hpBefore, 100); assert.ok(result.right.hpAfter < 100, "受击应掉血");
  const rd = result.right.diag;
  assert.equal(rd.counts.hurts, 1); assert.equal(rd.counts.musicGaps, 1); assert.equal(rd.counts.heartbeats, 1); assert.equal(rd.counts.edgeFlashes, 1);
  assert.equal(rd.active.active, true); assert.equal(rd.active.side, "right"); assert.equal(rd.active.angleDeg, 0);
  assert.equal(rd.active.elapsedMs, 0); assert.equal(rd.active.remainingMs, 420); assert.equal(rd.active.durationMs, 420);
  assert.equal(rd.active.intensity, 0.9); assert.deepEqual(rd.active.sideOpacities, { top: 0, right: 0.9, bottom: 0, left: 0 });
  assert.equal(rd.active.musicGapMs, 100);
  assert.equal(rd.lastHurt.side, "right"); assert.deepEqual(rd.lastHurt.weights, { top: 0, right: 1, bottom: 0, left: 0 });
  assert.equal(rd.lastHurt.musicGapMs, 100); assert.equal(rd.lastHurt.musicGap.durationMs, 100); assert.equal(rd.lastHurt.musicGap.gainDuring, 0);
  assert.equal(rd.lastHurt.heartbeat.thumps, 2); assert.equal(rd.lastHurt.heartbeat.source, "hurt");
  assert.ok(rd.note.includes("0.1 秒") && rd.note.includes("心跳") && rd.note.includes("0.42 秒"));
  const ro = result.right.overlay;
  assert.equal(ro.visible, true); assert.equal(ro.dataset.hurtActive, "1"); assert.equal(ro.dataset.hurtSide, "right");
  assert.equal(ro.dataset.hurtAngleDeg, "0"); assert.equal(ro.dataset.hurtIntensity, "0.900"); assert.equal(ro.dataset.hurtElapsedMs, "0");
  assert.equal(ro.dataset.hurtDurationMs, "420"); assert.equal(ro.dataset.hurtMusicGapMs, "100"); assert.equal(ro.dataset.hurtHeartbeat, "1");
  assert.deepEqual(JSON.parse(ro.dataset.hurtWeights), { top: 0, right: 1, bottom: 0, left: 0 });
  assert.equal(ro.sides.right.opacity, "0.9"); assert.equal(ro.sides.left.opacity, "0"); assert.equal(ro.sides.top.opacity, "0"); assert.equal(ro.sides.bottom.opacity, "0");
  assert.ok(ro.sides.right.bg.includes("255, 45, 85"), `右边缘应亮红：${ro.sides.right.bg}`);
  assert.ok(ro.sides.right.rect.w > 100 && ro.sides.right.rect.r <= 1281, "红光贴右边缘");
  assert.ok(ro.rect.l === 0 && ro.rect.t === 0 && ro.rect.r === 1280 && ro.rect.b === 720, "红边覆盖层铺满视口");
  assert.equal(result.right.hurtEvents.length, 1); assert.equal(result.right.hurtEvents[0].side, "right");
  assert.equal(result.right.hurtEvents[0].musicGapMs, 100); assert.equal(result.right.hurtEvents[0].heartbeat, true); assert.equal(result.right.hurtEvents[0].edgeDurationMs, 420);
  // 音频：音乐断 0.1s + 心跳
  const ag = result.right.audioGap;
  assert.equal(ag.active, true, "掉血瞬间音乐应处于断开状态"); assert.equal(ag.gapMs, 100); assert.equal(ag.gainDuring, 0); assert.equal(ag.restoreGain, 0.3);
  assert.equal(ag.count, 1); assert.equal(ag.last.durationMs, 100); assert.equal(ag.last.reason, "hurt"); assert.equal(ag.log.length, 1);
  assert.equal(result.right.heartbeatCount, 1); assert.equal(result.right.heartbeat.kind, "hurtHeartbeat");
  assert.equal(result.right.heartbeat.source, "hurt"); assert.equal(result.right.heartbeat.thumps, 2);
  assert.equal(result.right.heartbeat.lubHz, 64); assert.equal(result.right.heartbeat.dubHz, 50);
  assert.equal(result.right.heartbeat.gapSec, 0.14); assert.equal(result.right.heartbeat.durationSec, 0.42); assert.equal(result.right.heartbeat.gain, 0.58);
  assert.equal(result.right.heartLog.length, 1);
  assert.equal(result.right.ctx, "running");
  // 步进衰减
  assert.ok(result.mid.active, "0.1s 时红光仍在衰减"); assert.equal(result.mid.active.side, "right");
  assert.equal(result.mid.active.elapsedMs, 100);
  assert.ok(result.mid.active.intensity > 0 && result.mid.active.intensity < 0.9);
  assert.ok(Math.abs(result.mid.active.sideOpacities.right - result.mid.active.intensity) < 1e-3);
  assert.equal(result.mid.overlay.visible, true); assert.equal(result.mid.overlay.sides.right.opacity, String(result.mid.active.sideOpacities.right));
  assert.equal(result.mid.overlay.sides.left.opacity, "0");
  assert.equal(result.mid.overlay.dataset.hurtElapsedMs, "100");
  assert.equal(result.ended.active, null); assert.equal(result.ended.overlay.visible, false);
  assert.equal(result.ended.overlay.dataset.hurtActive, "0"); assert.equal(result.ended.overlay.dataset.hurtIntensity, "0");
  assert.equal(result.ended.overlay.sides.right.opacity, "0"); assert.equal(result.ended.diagCounts.hurts, 1);
  // 2) 方向准确
  assert.equal(result.left.side, "left"); assert.equal(result.left.angleDeg, 180);
  assert.equal(result.left.weights.left, 1); assert.equal(result.left.sides.left, "0.9"); assert.equal(result.left.sides.right, "0");
  assert.equal(result.left.dataset.hurtSide, "left");
  assert.equal(result.top.side, "top"); assert.equal(result.top.weights.top, 1); assert.equal(result.top.sides.top, "0.9"); assert.equal(result.top.sides.bottom, "0");
  assert.equal(result.bottom.side, "bottom"); assert.equal(result.bottom.weights.bottom, 1); assert.equal(result.bottom.sides.bottom, "0.9"); assert.equal(result.bottom.sides.top, "0");
  assert.equal(result.diagTR.side, "right");
  assert.ok(Math.abs(result.diagTR.weights.right - Math.SQRT1_2) < 1e-2 && Math.abs(result.diagTR.weights.top - Math.SQRT1_2) < 1e-2);
  assert.ok(Number(result.diagTR.sides.right) > 0.6 && Number(result.diagTR.sides.top) > 0.6);
  assert.equal(result.diagTR.sides.left, "0"); assert.equal(result.diagTR.sides.bottom, "0");
  assert.ok(result.diagTR.bgRight.includes("255, 45, 85"));
  assert.equal(result.diagTR.dataset.hurtSide, "right");
  assert.equal(result.diagTR.dataset.hurtTargetEdge, "right");
  // 3) 缺失来源坐标用准星兜底
  assert.equal(result.fallback.active.sourceProvided, false);
  assert.equal(result.fallback.active.side, "bottom"); assert.equal(result.fallback.active.weights.bottom, 1);
  assert.equal(result.fallback.overlay.sides.bottom.opacity, "0.9");
  // 4) 返回标题清空红边
  assert.equal(result.afterTitle.active, null); assert.equal(result.afterTitle.overlay.visible, false);
  assert.equal(result.afterTitle.overlay.dataset.hurtActive, "0"); assert.equal(result.afterTitle.mode, "title");
  assert.ok(result.layout1280.sw <= result.layout1280.iw && result.layout1280.sh <= result.layout1280.ih);

  // 5) 实时 100ms 音乐断恢复 + 心跳再触发（真实等待 130ms）
  await page.evaluate(async () => {
    const g = window.__STARBLADE__, a = g.audio, p = g.player;
    g.startRun(false);
    a.muted = false; a.unlock(); if (a.ctx && a.ctx.state !== "running") await a.ctx.resume();
    g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.waveDelay = 999; g.hitstop = 0;
    p.hp = p.maxHp = 100; p.invuln = 0; p.x = g.arenaW * 0.5; p.y = g.arenaH * 0.5;
    a.musicGapLog.length = 0; a.musicGapCount = 0; a.heartbeatLog.length = 0; a.heartbeatCount = 0;
    if (a.bgmGain) { a.bgmGain.gain.value = 0.30; }
    a.bgmBaseGain = 0.30;
  });
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing", null, { timeout: 3000 });
  const gapTrial = await page.evaluate(() => {
    const g = window.__STARBLADE__, a = g.audio, p = g.player, df = window.__STARBLADE_DAMAGE_FEEL__;
    p.invuln = 0; p.hp = p.maxHp = 100;
    g.damagePlayer(15, p.x - 120, p.y);
    const immediate = { gap: a.getMusicGapState(), gain: a.bgmGain ? Number(a.bgmGain.gain.value) : null, hearts: a.heartbeatCount, side: df.getActive()?.side, counts: df.getDiagnostics().counts };
    return immediate;
  });
  assert.equal(gapTrial.gap.active, true); assert.equal(gapTrial.gap.gapMs, 100); assert.equal(gapTrial.hearts, 1);
  assert.equal(gapTrial.side, "left");
  await page.waitForTimeout(160);
  const afterGap = await page.evaluate(() => {
    const g = window.__STARBLADE__, a = g.audio, df = window.__STARBLADE_DAMAGE_FEEL__;
    return { gap: a.getMusicGapState(), gain: a.bgmGain ? Number(a.bgmGain.gain.value) : null, ctx: a.ctx?.state, overlay: document.getElementById("sbx-hurt-edge").classList.contains("on") || document.getElementById("sbx-hurt-edge").dataset.hurtActive, active: df.getActive() };
  });
  assert.equal(afterGap.gap.active, false, "100ms 后音乐应恢复"); assert.equal(afterGap.gap.last.endedReason, "timer");
  assert.ok(Math.abs(afterGap.gain - 0.30) < 0.001, `恢复后 bgmGain 应回到 0.30：${afterGap.gain}`);
  assert.equal(afterGap.ctx, "running");
  assert.ok(afterGap.active && afterGap.active.side === "left", "160ms 时 0.42s 红光仍在衰减");
  assert.ok(afterGap.active.elapsedMs > 0 && afterGap.active.intensity < 0.9);
  await page.waitForTimeout(420);
  const afterFade = await page.evaluate(() => {
    const g = window.__STARBLADE__, df = window.__STARBLADE_DAMAGE_FEEL__;
    const el = document.getElementById("sbx-hurt-edge");
    return { active: df.getActive(), visible: el.classList.contains("on"), dataActive: el.dataset.hurtActive, opacity: el.style.opacity };
  });
  assert.equal(afterFade.active, null, "红光应在 0.42s 后清空"); assert.equal(afterFade.visible, false); assert.equal(afterFade.dataActive, "0"); assert.equal(afterFade.opacity, "0");

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(110);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    config: H.HURT_FEEL_CONFIG,
    initial: { overlay: result.initial.overlay.dataset, diagCounts: result.initial.diag.counts },
    right: { diag: { active: rd.active, counts: rd.counts, lastHurt: rd.lastHurt }, overlay: { dataset: ro.dataset, sides: { top: ro.sides.top.opacity, right: ro.sides.right.opacity, bottom: ro.sides.bottom.opacity, left: ro.sides.left.opacity } }, audioGap: ag, heartbeat: result.right.heartbeat },
    mid: result.mid, ended: result.ended,
    directions: { left: result.left, top: result.top, bottom: result.bottom, diagTR: result.diagTR },
    fallback: result.fallback, afterTitle: result.afterTitle,
    gapTrial, afterGap, layout1280: result.layout1280, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0028 受伤手感检查通过");
} finally {
  await browser?.close();
  server.kill();
}
