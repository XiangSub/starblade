// V0027 镜头语言检查：重击微推近、弹反瞬间定点缩放、大招拉远；全部受减弱动态开关控制。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-camera-language.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const C = await import("../src/camera-language.js");
// 三效果表：重击轻推近、弹反瞬时定点放大、大招拉远
assert.deepEqual(C.CAMERA_EFFECT_ORDER, ["heavyPush", "parryZoom", "ultPull"]);
assert.equal(Object.isFrozen(C.CAMERA_EFFECTS), true);
assert.equal(C.CAMERA_EFFECTS.heavyPush.zoomRel, 1.045);
assert.equal(C.CAMERA_EFFECTS.parryZoom.zoomRel, 1.09);
assert.equal(C.CAMERA_EFFECTS.ultPull.zoomRel, 0.84);
assert.ok(C.CAMERA_EFFECTS.heavyPush.zoomRel > 1 && C.CAMERA_EFFECTS.heavyPush.zoomRel < C.CAMERA_EFFECTS.parryZoom.zoomRel, "重击应比弹反更轻微地推近");
assert.ok(C.CAMERA_EFFECTS.ultPull.zoomRel < 1, "大招应拉远");
assert.equal(C.CAMERA_EFFECTS.heavyPush.ease, "impact");
assert.equal(C.CAMERA_EFFECTS.parryZoom.ease, "instant");
assert.equal(C.CAMERA_EFFECTS.ultPull.ease, "pull");
assert.ok(C.CAMERA_EFFECTS.heavyPush.duration > 0 && C.CAMERA_EFFECTS.parryZoom.duration > 0 && C.CAMERA_EFFECTS.ultPull.duration > 0);
assert.ok(C.CAMERA_EFFECTS.ultPull.duration > C.CAMERA_EFFECTS.parryZoom.duration);
// 包络曲线
{
  assert.equal(C.cameraEnvelope("nope", 0.1), 0);
  assert.equal(C.cameraEnvelope(C.CAMERA_EFFECTS.heavyPush, -1), 0);
  assert.equal(C.cameraEnvelope(C.CAMERA_EFFECTS.heavyPush, C.CAMERA_EFFECTS.heavyPush.duration), 0);
  const h = C.CAMERA_EFFECTS.heavyPush;
  assert.equal(C.cameraEnvelope(h, 0), 0);
  assert.ok(Math.abs(C.cameraEnvelope(h, h.duration * 0.25) - 1) < 0.001, "重击冲量在 25% 处达峰");
  assert.ok(C.cameraEnvelope(h, h.duration * 0.1) > 0 && C.cameraEnvelope(h, h.duration * 0.1) < 1);
  assert.ok(C.cameraEnvelope(h, h.duration * 0.7) < 1 && C.cameraEnvelope(h, h.duration * 0.7) > 0);
  const q = C.CAMERA_EFFECTS.parryZoom;
  assert.equal(C.cameraEnvelope(q, 0), 1, "弹反瞬间即达峰值");
  assert.ok(C.cameraEnvelope(q, q.duration * 0.5) < 1 && C.cameraEnvelope(q, q.duration * 0.5) > 0);
  assert.ok(C.cameraEnvelope(q, q.duration * 0.2) > C.cameraEnvelope(q, q.duration * 0.6));
  const u = C.CAMERA_EFFECTS.ultPull;
  assert.equal(C.cameraEnvelope(u, 0), 0);
  assert.ok(Math.abs(C.cameraEnvelope(u, u.duration * 0.35) - 1) < 0.001, "大招拉远在 35% 处达峰");
  assert.ok(C.cameraEnvelope(u, u.duration * 0.15) > 0 && C.cameraEnvelope(u, u.duration * 0.7) > 0);
}
// 定点缩放：锚点屏幕坐标保持不变
{
  const base = { baseX: 100, baseY: 100, baseScale: 1 };
  const anchorX = 300, anchorY = 200;
  const screenXBefore = (anchorX - base.baseX) * base.baseScale, screenYBefore = (anchorY - base.baseY) * base.baseScale;
  const parry = C.computeCameraPose({ ...base, effects: [{ kind: "parryZoom", elapsed: 0, anchorX, anchorY }] });
  assert.equal(parry.active, true); assert.equal(parry.zoomRel, 1.09); assert.equal(parry.scale, 1.09);
  assert.ok(Math.abs(parry.x - (anchorX - (anchorX - base.baseX) / 1.09)) < 0.01);
  assert.ok(Math.abs(parry.y - (anchorY - (anchorY - base.baseY) / 1.09)) < 0.01);
  assert.ok(Math.abs((anchorX - parry.x) * parry.scale - screenXBefore) < 0.01, "锚点 X 屏幕位置固定");
  assert.ok(Math.abs((anchorY - parry.y) * parry.scale - screenYBefore) < 0.01, "锚点 Y 屏幕位置固定");
  assert.deepEqual(parry.base, { x: 100, y: 100, scale: 1 }); assert.deepEqual(parry.activeKinds, ["parryZoom"]);
  const heavy = C.computeCameraPose({ ...base, effects: [{ kind: "heavyPush", elapsed: C.CAMERA_EFFECTS.heavyPush.duration * 0.25, anchorX, anchorY }] });
  assert.equal(heavy.active, true); assert.ok(Math.abs(heavy.zoomRel - 1.045) < 0.001);
  assert.ok(heavy.scale > 1 && heavy.scale < parry.scale);
  assert.ok(Math.abs((anchorX - heavy.x) * heavy.scale - screenXBefore) < 0.01);
  assert.ok(Math.abs((anchorY - heavy.y) * heavy.scale - screenYBefore) < 0.01);
  const ult = C.computeCameraPose({ ...base, effects: [{ kind: "ultPull", elapsed: C.CAMERA_EFFECTS.ultPull.duration * 0.35, anchorX, anchorY }] });
  assert.equal(ult.active, true); assert.ok(Math.abs(ult.zoomRel - 0.84) < 0.001); assert.ok(ult.scale < 1);
  assert.ok(Math.abs((anchorX - ult.x) * ult.scale - screenXBefore) < 0.01);
  assert.ok(Math.abs((anchorY - ult.y) * ult.scale - screenYBefore) < 0.01);
  // 无效果 / 已过期 / 减弱动态 → 恒等
  const none = C.computeCameraPose({ ...base, effects: [] });
  assert.equal(none.active, false); assert.equal(none.x, 100); assert.equal(none.y, 100); assert.equal(none.scale, 1); assert.equal(none.zoomRel, 1);
  const ended = C.computeCameraPose({ ...base, effects: [{ kind: "parryZoom", elapsed: 99, anchorX, anchorY }] });
  assert.equal(ended.active, false); assert.equal(ended.scale, 1);
  const reduced = C.computeCameraPose({ ...base, effects: [{ kind: "parryZoom", elapsed: 0, anchorX, anchorY }], reducedMotion: true });
  assert.equal(reduced.active, false); assert.equal(reduced.reducedMotion, true); assert.equal(reduced.zoomRel, 1); assert.equal(reduced.scale, 1); assert.equal(reduced.x, 100);
  // 叠加：倍率相乘并钳制；激活列表顺序
  const combo = C.computeCameraPose({ ...base, effects: [
    { kind: "heavyPush", elapsed: C.CAMERA_EFFECTS.heavyPush.duration * 0.25, anchorX, anchorY },
    { kind: "parryZoom", elapsed: 0, anchorX, anchorY },
  ] });
  assert.equal(combo.active, true); assert.ok(Math.abs(combo.zoomRel - 1.045 * 1.09) < 0.002);
  assert.deepEqual(combo.activeKinds, ["heavyPush", "parryZoom"]);
  const clampHi = C.computeCameraPose({ ...base, effects: [
    { kind: "parryZoom", elapsed: 0, anchorX, anchorY }, { kind: "parryZoom", elapsed: 0, anchorX: 0, anchorY: 0 }, { kind: "parryZoom", elapsed: 0, anchorX: 50, anchorY: 50 },
  ] });
  assert.equal(clampHi.zoomRel, C.CAMERA_LIMITS.maxZoomRel);
  const clampLo = C.computeCameraPose({ ...base, effects: [
    { kind: "ultPull", elapsed: C.CAMERA_EFFECTS.ultPull.duration * 0.35, anchorX, anchorY },
    { kind: "ultPull", elapsed: C.CAMERA_EFFECTS.ultPull.duration * 0.35, anchorX, anchorY },
    { kind: "ultPull", elapsed: C.CAMERA_EFFECTS.ultPull.duration * 0.35, anchorX, anchorY },
  ] });
  assert.equal(clampLo.zoomRel, C.CAMERA_LIMITS.minZoomRel);
  // 缺失锚点回退到基准中心
  const noAnchor = C.computeCameraPose({ ...base, effects: [{ kind: "parryZoom", elapsed: 0 }] });
  assert.equal(noAnchor.anchorX, 100); assert.equal(noAnchor.anchorY, 100); assert.ok(Math.abs(noAnchor.x - 100) < 1e-6);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14721 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_CAMERA__ && window.__STARBLADE_HUB__ && window.__STARBLADE_DOJO__ && window.__STARBLADE_HIT_FEEDBACK__ && window.__STARBLADE_PERFECT_PARRY__ && window.__STARBLADE_HIT_REACTION__ && window.__STARBLADE_INPUT_LATENCY__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; window.__STARBLADE__.startRun(false); });
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing", null, { timeout: 5000 });
  await page.waitForTimeout(80);

  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, cam = window.__STARBLADE_CAMERA__;
    const { createEnemy } = await import("/src/enemies.js");
    const p = g.player;
    const baseSetup = () => {
      g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.mines.length = 0;
      g.hitstop = 0; g.waveDelay = 999; g.keys.clear(); g.slowMoTimer = 0; g.timeScale = 1;
      p.hp = p.maxHp; p.invuln = 0; p.parryCd = 0; p.parryActive = 0; p.parryDmgMult = 1; p.energy = 0;
      p.parryWindowMult = 1; p.mods.parryNova = 0; p.synergies?.clear?.();
      p.x = g.arenaW * 0.5; p.y = g.arenaH * 0.5; p.vx = 0; p.vy = 0; p.aimAngle = 0;
      g.vfx.soft = false; if (g.meta?.data) g.meta.data.softEffects = false;
    };
    const step = (n, dt = 1 / 120) => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.enemies.length = 0; g.waveDelay = 999; g._stepPlaying(dt); } };
    const fixedPoint = (t) => {
      if (!t?.applied || !t.pose?.active) return false;
      const b = t.base, q = t.pose;
      const ax = q.anchorX, ay = q.anchorY;
      const sx0 = (ax - b.x) * b.scale, sy0 = (ay - b.y) * b.scale;
      const sx1 = (ax - q.x) * q.scale, sy1 = (ay - q.y) * q.scale;
      return Math.abs(sx0 - sx1) < 0.05 && Math.abs(sy0 - sy1) < 0.05;
    };
    baseSetup(); cam.resetLog(); g._render();
    const renderBase = cam.getDiagnostics().lastRender;
    const baseCamBefore = { x: g.camX, y: g.camY, scale: g.camScale };

    // 1) 重击微推近：伤害 70 非击杀 → heavy 档
    const foe = createEnemy("warden", p.x + 90, p.y + 10, 5);
    foe.x = p.x + 90; foe.y = p.y + 10; foe.hp = foe.maxHp = 800; foe.knockImmune = true;
    g.enemies = [foe];
    g.damageEnemy(foe, 70, false, 0, 0);
    const heavyTrigger = { diag: cam.getDiagnostics(), fb: window.__STARBLADE_HIT_FEEDBACK__.getDiagnostics().lastFeedback };
    const heavyStartRender = (() => { g._render(); return cam.getDiagnostics().lastRender; })();
    step(7); // .0583s ≈ 25% of .24s
    g._render();
    const heavyPeak = { render: cam.getDiagnostics().lastRender, active: cam.activeEffects(), camAfter: { x: g.camX, y: g.camY, scale: g.camScale }, fixedPoint: fixedPoint(cam.getDiagnostics().lastRender) };
    step(40);
    g._render();
    const heavyEnd = { activeCount: cam.getDiagnostics().activeCount, render: cam.getDiagnostics().lastRender };
    // 非重击（实中 24）不触发镜头
    cam.resetLog();
    const foe2 = createEnemy("warden", p.x - 80, p.y, 5);
    foe2.x = p.x - 80; foe2.y = p.y; foe2.hp = foe2.maxHp = 800; foe2.knockImmune = true;
    g.enemies = [foe2];
    g.damageEnemy(foe2, 24, false, 0, 0);
    g._render();
    const solidNoCamera = { fbTier: window.__STARBLADE_HIT_FEEDBACK__.getDiagnostics().lastFeedback?.tier, activeCount: cam.getDiagnostics().activeCount, heavyCount: cam.getDiagnostics().counts.heavyPush, render: cam.getDiagnostics().lastRender };
    // 2) 弹反瞬间定点缩放
    baseSetup(); cam.resetLog(); p.energy = 0;
    g.bullets.push({ x: p.x + 36, y: p.y, vx: -10, vy: 0, r: 8, dmg: 10, friendly: false, gold: false, life: 3, angle: Math.PI, color: "#f5c451" });
    const parryOk = g._tryParry();
    const parryTrigger = { ok: parryOk, active: cam.activeEffects(), diag: cam.getDiagnostics(), player: { x: p.x, y: p.y } };
    g._render();
    const parryInstant = { render: cam.getDiagnostics().lastRender, fixedPoint: fixedPoint(cam.getDiagnostics().lastRender), camAfter: { x: g.camX, y: g.camY, scale: g.camScale } };
    step(12);
    g._render();
    const parryMid = { active: cam.activeEffects(), render: cam.getDiagnostics().lastRender, fixedPoint: fixedPoint(cam.getDiagnostics().lastRender) };
    step(30);
    g._render();
    const parryEnd = { activeCount: cam.getDiagnostics().activeCount, render: cam.getDiagnostics().lastRender };
    // 3) 大招拉远（先清空敌人测纯粹拉远，再测群敌时不被重击抢镜）
    baseSetup(); cam.resetLog(); p.energy = 100; g.hitstop = 0;
    const ultOk1 = g._tryUlt();
    const ultTrigger = { ok: ultOk1, energy: p.energy, active: cam.activeEffects(), diag: cam.getDiagnostics(), anchor: { x: p.x, y: p.y } };
    g.hitstop = 0;
    const ultStartRender = (() => { g._render(); return cam.getDiagnostics().lastRender; })();
    step(25); // .208s ≈ 35% of .58s
    g._render();
    const ultPeak = { render: cam.getDiagnostics().lastRender, fixedPoint: fixedPoint(cam.getDiagnostics().lastRender), active: cam.activeEffects(), camAfter: { x: g.camX, y: g.camY, scale: g.camScale } };
    step(60);
    g._render();
    const ultEnd = { activeCount: cam.getDiagnostics().activeCount, render: cam.getDiagnostics().lastRender };
    // 大招期间群敌重击不抢镜
    p.ult = null; baseSetup(); cam.resetLog(); p.energy = 100; g.hitstop = 0;
    const e1 = createEnemy("warden", p.x + 120, p.y, 5); e1.x = p.x + 120; e1.y = p.y; e1.hp = e1.maxHp = 3000; e1.knockImmune = true;
    const e2 = createEnemy("warden", p.x - 100, p.y + 30, 5); e2.x = p.x - 100; e2.y = p.y + 30; e2.hp = e2.maxHp = 3000; e2.knockImmune = true;
    g.enemies = [e1, e2];
    const ultOk2 = g._tryUlt();
    step(62); // 穿梭斩最后一起爆开的那一下
    const ultCrowd = { ok: ultOk2, active: cam.activeEffects(), counts: cam.getDiagnostics().counts, lastTrigger: cam.getDiagnostics().lastTrigger };
    g.hitstop = 0;
    // 4) 减弱动态开关：关闭时全部不生效（通过真实暂停面板 #soft-effects 切换）
    baseSetup(); cam.resetLog(); p.energy = 0;
    step(80); // 清空任何残留
    const reducedBefore = { soft: g.vfx.soft, metaSoft: !!g.meta?.data?.softEffects, cam: cam.isReducedMotion() };
    return {
      baseCamBefore, renderBase, heavyTrigger, heavyStartRender, heavyPeak, heavyEnd, solidNoCamera,
      parryTrigger, parryInstant, parryMid, parryEnd,
      ultTrigger, ultStartRender, ultPeak, ultEnd, ultCrowd,
      reducedBefore,
      layout1280: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  assert.equal(result.renderBase.applied, false); assert.equal(result.renderBase.pose.active, false);
  // 1) 重击
  assert.ok(result.heavyTrigger.fb, "应触发命中反馈"); assert.equal(result.heavyTrigger.fb.tier, "heavy");
  assert.equal(result.heavyTrigger.diag.counts.heavyPush, 1); assert.equal(result.heavyTrigger.diag.activeCount, 1);
  assert.equal(result.heavyTrigger.diag.active[0].kind, "heavyPush"); assert.equal(result.heavyTrigger.diag.active[0].label, "重击微推近");
  assert.ok(Math.abs(result.heavyTrigger.diag.lastEffect.anchorX - (result.parryTrigger.player.x + 90)) < 0.01);
  assert.equal(result.heavyTrigger.diag.hooked.tryUlt && result.heavyTrigger.diag.hooked.updatePlayer && result.heavyTrigger.diag.hooked.render, true);
  assert.equal(result.heavyStartRender.applied, false, "冲量起始时刻从 0 起推，不瞬跳");
  assert.equal(result.heavyPeak.render.applied, true); assert.equal(result.heavyPeak.render.pose.active, true);
  assert.deepEqual(result.heavyPeak.render.pose.activeKinds, ["heavyPush"]);
  assert.ok(result.heavyPeak.render.pose.zoomRel > 1.038 && result.heavyPeak.render.pose.zoomRel < 1.047, `重击达峰约 1.045：${result.heavyPeak.render.pose.zoomRel}`);
  assert.ok(result.heavyPeak.render.pose.scale > result.heavyPeak.render.base.scale);
  assert.equal(result.heavyPeak.fixedPoint, true, "重击推近需保持命中锚点屏幕位置固定");
  assert.deepEqual(result.heavyPeak.camAfter, result.heavyPeak.render.base, "渲染后必须还原相机基准，不污染瞄准/物理");
  assert.equal(result.heavyEnd.activeCount, 0); assert.equal(result.heavyEnd.render.applied, false);
  assert.equal(result.solidNoCamera.fbTier, "solid"); assert.equal(result.solidNoCamera.activeCount, 0);
  assert.equal(result.solidNoCamera.heavyCount, 0); assert.equal(result.solidNoCamera.render.applied, false, "非重击不触发镜头推近（也应受减弱动态控制）");
  // 2) 弹反
  assert.equal(result.parryTrigger.ok, true);
  assert.equal(result.parryTrigger.diag.activeCount, 1); assert.equal(result.parryTrigger.diag.active[0].kind, "parryZoom");
  assert.equal(result.parryTrigger.diag.counts.parryZoom, 1); assert.equal(result.parryTrigger.diag.lastTrigger.label, "弹反瞬间定点缩放");
  assert.ok(Math.abs(result.parryTrigger.diag.lastEffect.anchorX - (result.parryTrigger.player.x + 22)) < 0.01, "无敌人时弹反锚点为玩家面前弹反点");
  assert.equal(result.parryInstant.render.applied, true);
  assert.deepEqual(result.parryInstant.render.pose.activeKinds, ["parryZoom"]);
  assert.equal(result.parryInstant.render.pose.zoomRel, 1.09, "弹反瞬间立即放大 1.09 倍");
  assert.equal(result.parryInstant.fixedPoint, true, "弹反定点缩放锚点固定");
  assert.deepEqual(result.parryInstant.camAfter, result.parryInstant.render.base, "弹反缩放渲染后必须还原相机基准");
  assert.equal(result.parryMid.active.length, 1); assert.ok(result.parryMid.render.applied);
  assert.ok(result.parryMid.render.pose.zoomRel > 1 && result.parryMid.render.pose.zoomRel < 1.09, "弹反缩放快速回弹");
  assert.equal(result.parryMid.fixedPoint, true);
  assert.equal(result.parryEnd.activeCount, 0); assert.equal(result.parryEnd.render.applied, false);
  // 3) 大招
  assert.equal(result.ultTrigger.ok, true); assert.equal(result.ultTrigger.energy, 0);
  assert.equal(result.ultTrigger.diag.activeCount, 1); assert.equal(result.ultTrigger.diag.active[0].kind, "ultPull");
  assert.equal(result.ultTrigger.diag.counts.ultPull, 1); assert.equal(result.ultTrigger.diag.lastTrigger.label, "大招拉远");
  assert.ok(Math.abs(result.ultTrigger.diag.lastEffect.anchorX - result.ultTrigger.anchor.x) < 0.01);
  assert.equal(result.ultStartRender.applied, false, "拉远从 0 平滑开始");
  assert.equal(result.ultPeak.render.applied, true);
  assert.deepEqual(result.ultPeak.render.pose.activeKinds, ["ultPull"]);
  assert.ok(result.ultPeak.render.pose.zoomRel < 0.87 && result.ultPeak.render.pose.zoomRel > 0.83, `大招拉远峰值约 0.84：${result.ultPeak.render.pose.zoomRel}`);
  assert.ok(result.ultPeak.render.pose.scale < result.ultPeak.render.base.scale, "大招应缩小相机比例（拉远）");
  assert.equal(result.ultPeak.fixedPoint, true, "大招拉远以玩家为锚点");
  assert.deepEqual(result.ultPeak.camAfter, result.ultPeak.render.base, "大招拉远渲染后必须还原相机基准");
  assert.equal(result.ultEnd.activeCount, 0); assert.equal(result.ultEnd.render.applied, false);
  assert.equal(result.ultCrowd.ok, true);
  assert.deepEqual(result.ultCrowd.active.map(e => e.kind), ["ultPull"], "大招群敌重击不得抢镜叠加推近");
  assert.equal(result.ultCrowd.counts.heavyPush, 0); assert.equal(result.ultCrowd.counts.ultPull, 1);
  assert.equal(result.reducedBefore.soft, false); assert.equal(result.reducedBefore.metaSoft, false); assert.equal(result.reducedBefore.cam, false);
  assert.ok(result.layout1280.sw <= result.layout1280.iw && result.layout1280.sh <= result.layout1280.ih);

  // 4) 通过真实暂停面板「减弱动态」开关控制三种镜头
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__STARBLADE__.mode === "paused", null, { timeout: 3000 });
  const labelText = await page.evaluate(() => document.querySelector("label.soft-effects")?.textContent || "");
  assert.ok(labelText.includes("减弱动态"), `减弱动态开关文案应清晰：${labelText}`);
  await page.check("#soft-effects");
  await page.waitForTimeout(70);
  const reducedOn = await page.evaluate(() => ({
    checked: document.getElementById("soft-effects").checked,
    soft: window.__STARBLADE__.vfx.soft, metaSoft: !!window.__STARBLADE__.meta?.data?.softEffects,
    camReduced: window.__STARBLADE_CAMERA__.isReducedMotion(),
    activeCount: window.__STARBLADE_CAMERA__.getDiagnostics().activeCount,
  }));
  assert.equal(reducedOn.checked, true); assert.equal(reducedOn.soft, true); assert.equal(reducedOn.metaSoft, true); assert.equal(reducedOn.camReduced, true); assert.equal(reducedOn.activeCount, 0);
  await page.click("#btn-resume");
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing", null, { timeout: 3000 });
  await page.waitForTimeout(60);
  const reducedTrials = await page.evaluate(async () => {
    const g = window.__STARBLADE__, cam = window.__STARBLADE_CAMERA__, p = g.player;
    const { createEnemy } = await import("/src/enemies.js");
    const setup = () => {
      g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.mines.length = 0; g.hitstop = 0; g.waveDelay = 999;
      g.keys.clear(); p.hp = p.maxHp; p.invuln = 0; p.parryCd = 0; p.parryActive = 0; p.energy = 0; p.dmgMult = 1; p.synergies?.clear?.();
      p.mods.parryNova = 0; p.x = g.arenaW * 0.5; p.y = g.arenaH * 0.5; p.aimAngle = 0;
    };
    const renderInfo = () => { g._render(); const r = cam.getDiagnostics().lastRender; return { applied: r.applied, active: r.pose.active, zoomRel: r.pose.zoomRel, reducedMotion: r.reducedMotion, scale: r.pose.scale, baseScale: r.base.scale, base: r.base }; };
    setup(); const beforeBase = { x: g.camX, y: g.camY, scale: g.camScale };
    const startCounts = { ...cam.getDiagnostics().counts };
    // 重击
    const foe = createEnemy("warden", p.x + 80, p.y, 5); foe.x = p.x + 80; foe.y = p.y; foe.hp = foe.maxHp = 800; foe.knockImmune = true;
    g.enemies = [foe]; g.damageEnemy(foe, 70, false, 0, 0);
    const heavy = { activeCount: cam.getDiagnostics().activeCount, lastTrigger: cam.getDiagnostics().lastTrigger, render: renderInfo() };
    // 弹反
    setup(); g.bullets.push({ x: p.x + 36, y: p.y, vx: -10, vy: 0, r: 8, dmg: 10, friendly: false, gold: false, life: 3, angle: Math.PI });
    g._tryParry();
    const parry = { activeCount: cam.getDiagnostics().activeCount, lastTrigger: cam.getDiagnostics().lastTrigger, render: renderInfo() };
    // 大招
    setup(); p.energy = 100; g._tryUlt();
    const ult = { activeCount: cam.getDiagnostics().activeCount, lastTrigger: cam.getDiagnostics().lastTrigger, render: renderInfo() };
    const endCounts = { ...cam.getDiagnostics().counts };
    const lastBase = ult.render.base;
    const baseAfter = { x: g.camX, y: g.camY, scale: g.camScale };
    return { startCounts, endCounts, heavy, parry, ult, beforeBase, baseAfter, lastBase };
  });
  assert.equal(reducedTrials.endCounts.reducedSuppressed - reducedTrials.startCounts.reducedSuppressed, 3, "减弱动态开启时三种镜头触发全部被抑制");
  assert.equal(reducedTrials.endCounts.heavyPush, reducedTrials.startCounts.heavyPush);
  assert.equal(reducedTrials.endCounts.parryZoom, reducedTrials.startCounts.parryZoom);
  assert.equal(reducedTrials.endCounts.ultPull, reducedTrials.startCounts.ultPull);
  for (const k of ["heavy", "parry", "ult"]) {
    assert.equal(reducedTrials[k].activeCount, 0, `${k} 在减弱动态下不应有镜头效果`);
    assert.equal(reducedTrials[k].lastTrigger.suppressed, true); assert.equal(reducedTrials[k].lastTrigger.reason, "reduced_motion");
    assert.equal(reducedTrials[k].render.applied, false); assert.equal(reducedTrials[k].render.active, false);
    assert.equal(reducedTrials[k].render.reducedMotion, true); assert.equal(reducedTrials[k].render.zoomRel, 1);
    assert.equal(reducedTrials[k].render.scale, reducedTrials[k].render.baseScale);
  }
  assert.deepEqual(reducedTrials.baseAfter, reducedTrials.lastBase);

  // 5) 关闭「减弱动态」开关后恢复生效（真实 UI 取消勾选）
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__STARBLADE__.mode === "paused", null, { timeout: 3000 });
  await page.uncheck("#soft-effects");
  await page.waitForTimeout(70);
  const reducedOff = await page.evaluate(() => ({
    checked: document.getElementById("soft-effects").checked, soft: window.__STARBLADE__.vfx.soft,
    metaSoft: !!window.__STARBLADE__.meta?.data?.softEffects, camReduced: window.__STARBLADE_CAMERA__.isReducedMotion(),
  }));
  assert.equal(reducedOff.checked, false); assert.equal(reducedOff.soft, false); assert.equal(reducedOff.metaSoft, false); assert.equal(reducedOff.camReduced, false);
  await page.click("#btn-resume");
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing", null, { timeout: 3000 });
  await page.waitForTimeout(60);
  const restored = await page.evaluate(() => {
    const g = window.__STARBLADE__, cam = window.__STARBLADE_CAMERA__, p = g.player;
    g.enemies.length = 0; g.bullets.length = 0; g.hitstop = 0; g.waveDelay = 999; p.parryCd = 0; p.parryActive = 0; p.aimAngle = 0;
    cam.resetLog();
    g.bullets.push({ x: p.x + 36, y: p.y, vx: -10, vy: 0, r: 8, dmg: 10, friendly: false, gold: false, life: 3, angle: Math.PI });
    g._tryParry();
    g._render();
    const r = cam.getDiagnostics().lastRender;
    return { active: cam.activeEffects(), render: { applied: r.applied, zoomRel: r.pose.zoomRel, kinds: r.pose.activeKinds }, counts: cam.getDiagnostics().counts };
  });
  assert.equal(restored.active.length, 1); assert.equal(restored.active[0].kind, "parryZoom");
  assert.equal(restored.render.applied, true); assert.equal(restored.render.zoomRel, 1.09); assert.deepEqual(restored.render.kinds, ["parryZoom"]);
  assert.equal(restored.counts.parryZoom, 1); assert.equal(restored.counts.reducedSuppressed, 0);

  // 6) 1920×1080 零溢出 & 错误
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(120);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    effects: C.CAMERA_EFFECTS,
    heavy: { trigger: result.heavyTrigger.diag.lastTrigger, active: result.heavyTrigger.diag.active, peak: result.heavyPeak, end: result.heavyEnd },
    solidNoCamera: result.solidNoCamera,
    parry: { trigger: result.parryTrigger.diag.lastTrigger, active: result.parryTrigger.diag.active, instant: result.parryInstant, mid: result.parryMid, end: result.parryEnd },
    ult: { trigger: result.ultTrigger.diag.lastTrigger, active: result.ultTrigger.diag.active, peak: result.ultPeak, end: result.ultEnd, crowd: result.ultCrowd },
    reducedOn, reducedTrials, reducedOff, restored,
    layout1280: result.layout1280, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0027 镜头语言检查通过");
} finally {
  await browser?.close();
  server.kill();
}
