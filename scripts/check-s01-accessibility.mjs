// V0079 分轨音量与声音无障碍检查：音乐/音效/界面/播报四条滑杆、单声道下混、屏幕边缘关键预警、UI/播报独立总线与持久化。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-accessibility.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14871 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(400);

  // 1) 纯逻辑：分轨定义、音量换算、离线单声道下混、边缘预警几何/形状
  const pure = await page.evaluate(async () => {
    const A = await import("/src/audio-accessibility.js");
    const E = await import("/src/edge-alerts.js");
    // 离线单声道下混：L=0.8 R=0.2 -> 两声道都应是 0.5
    const sr = 16000;
    const off = new OfflineAudioContext(2, Math.round(sr * 0.5), sr);
    const buf = off.createBuffer(2, Math.round(sr * 0.5), sr);
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    for (let i = 0; i < L.length; i++) { L[i] = 0.8; R[i] = 0.2; }
    const src = off.createBufferSource(); src.buffer = buf;
    A.buildMonoDownmix(off, src, off.destination); src.start(0);
    const rendered = await off.startRendering();
    const c0 = rendered.getChannelData(0), c1 = rendered.getChannelData(1);
    let diff = 0, m0 = 0;
    for (let i = 500; i < 5000; i++) { diff = Math.max(diff, Math.abs(c0[i] - c1[i])); m0 += c0[i]; }
    const monoLevel = m0 / 4500;
    // 边缘预警几何
    const fake = {
      mode: "playing", viewW: 1280, viewH: 720, camX: 0, camY: 0, camScale: 1, player: { x: 0, y: 0 },
      enemies: [
        { x: -900, y: 0, hp: 10, state: "windup", type: "rusher", isBoss: false },
        { x: 900, y: 0, hp: 10, state: "chargeWindup", type: "lord_harbor", isBoss: true },
        { x: 100, y: 40, hp: 10, state: "windup", type: "rusher", isBoss: false },
      ],
      bullets: [{ x: 0, y: -800, friendly: false, r: 8 }],
      world: { strikes: [{ x: 0, y: 520, left: 0.6 }] },
    };
    const alerts = E.collectEdgeAlerts(fake, { w: 1280, h: 720 });
    const closed = E.collectEdgeAlerts({ ...fake, world: { mapOpen: true, strikes: [] } }, { w: 1280, h: 720 });
    const onscreen = E.collectEdgeAlerts({ ...fake, enemies: [fake.enemies[2]], bullets: [], world: {} }, { w: 1280, h: 720 });
    // 画到离屏画布上检查像素非空、危险与可弹反形状不同
    const drawOn = (game) => {
      const cv = document.createElement("canvas"); cv.width = 640; cv.height = 360;
      const c = cv.getContext("2d");
      E.drawEdgeAlerts(c, 640, 360, { ...game, viewW: 640, viewH: 360, camX: 0, camY: 0, camScale: 0.5 }, 0.3);
      const d = c.getImageData(0, 0, 640, 360).data; let nonblank = 0, hash = 2166136261;
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 20) nonblank++; if (i % 172 === 0) hash = Math.imul(hash ^ (d[i] + d[i + 1] * 3 + d[i + 2] * 7), 16777619) >>> 0; }
      return { nonblank, hash: String(hash) };
    };
    const dangerGame = { ...fake, enemies: [{ ...fake.enemies[0], state: "windup" }], bullets: [], world: {} };
    const parryGame = { ...fake, enemies: [{ ...fake.enemies[1] }], bullets: [], world: {} };
    return {
      buses: A.AUDIO_BUSES.map(b => b.label), busIds: A.AUDIO_BUSES.map(b => b.id),
      defaults: { ...A.DEFAULT_AUDIO_SETTINGS },
      gain: { v0: A.volumeToGain(0), v50: A.volumeToGain(50), v100: A.volumeToGain(100), clampHi: A.clampVolume(999), clampLo: A.clampVolume(-5) },
      mono: { diff: +diff.toFixed(5), level: +monoLevel.toFixed(3) },
      alerts: alerts.map(a => ({ edge: a.edge, shape: a.shape, kind: a.kind, x: a.x, y: a.y, ux: a.ux, uy: a.uy, distance: Math.round(a.distance) })),
      closedCount: closed.length, onscreenCount: onscreen.length,
      drawn: { danger: drawOn(dangerGame), parry: drawOn(parryGame) },
    };
  });
  assert.deepEqual(pure.buses, ["音乐", "音效", "界面", "播报"], "四条声音总线名称/顺序错误");
  assert.deepEqual(pure.busIds, ["music", "sfx", "ui", "announce"]);
  assert.deepEqual(pure.defaults, { musicVolume: 80, sfxVolume: 90, uiVolume: 80, announceVolume: 85, mono: false });
  assert.deepEqual(pure.gain, { v0: 0, v50: 0.5, v100: 1, clampHi: 100, clampLo: 0 });
  assert.ok(pure.mono.diff < 0.002, `单声道下混左右声道不一致：${pure.mono.diff}`);
  assert.ok(Math.abs(pure.mono.level - 0.5) < 0.03, `单声道下混电平应≈(L+R)/2=0.5，实际 ${pure.mono.level}`);
  const edges = new Set(pure.alerts.map(a => a.edge));
  for (const e of ["left", "right", "top", "bottom"]) assert.ok(edges.has(e), `屏幕边缘提示缺少方向 ${e}：${JSON.stringify(pure.alerts)}`);
  assert.equal(pure.alerts.length <= 6, true);
  for (const a of pure.alerts) {
    assert.ok(a.x >= 16 && a.x <= 1264 && a.y >= 16 && a.y <= 704, `边缘提示位置越界：${JSON.stringify(a)}`);
    assert.ok(a.distance >= 0);
  }
  assert.ok(pure.alerts.some(a => a.edge === "left" && a.shape === "danger" && a.ux < -0.5), "左侧危险预警方向/形状错误");
  assert.ok(pure.alerts.some(a => a.edge === "right" && a.shape === "parry" && a.ux > 0.5), "可弹反冲锋未用菱形+右侧方向");
  assert.ok(pure.alerts.some(a => a.edge === "top" && a.kind === "bullet" && a.uy < -0.5), "上方弹幕预警缺失");
  assert.ok(pure.alerts.some(a => a.edge === "bottom" && a.kind === "strike" && a.uy > 0.5), "下方落点预警缺失");
  assert.equal(pure.closedCount, 0, "打开大地图时仍显示边缘预警");
  assert.equal(pure.onscreenCount, 0, "屏幕内敌人不应出现在边缘预警");
  assert.ok(pure.drawn.danger.nonblank > 150 && pure.drawn.parry.nonblank > 150, "边缘预警未绘制到画布");
  assert.notEqual(pure.drawn.danger.hash, pure.drawn.parry.hash, "危险三角与可弹反菱形预警画面未区分");

  const projection = await page.evaluate(async () => {
    const { collectEdgeAlerts } = await import("/src/edge-alerts.js");
    const foe = (x, y, state) => ({ x, y, hp: 10, state, isBoss: true });
    const game = {
      mode: "playing", viewW: 1920, viewH: 1080, camScale: 1,
      world: { active: true, map: { W: 3600, H: 2400 } },
      enemies: [foe(-1050, -810, "chargeWindup"), foe(1250, 615, "chargeWindup"),
        foe(1150, -180, "laserWindup"), foe(-1250, 610, "broadsideWindup")],
      bullets: [{ x: -1040, y: -820, vx: 50, vy: 60 }, { x: 1080, y: 0, vx: 300, vy: 0 }],
    };
    return collectEdgeAlerts(game);
  });
  assert.equal(projection.length, 4, "离场弹或重叠提示没有清掉");
  assert.ok(projection.some(a => a.edge === "top" && a.shape === "parry" && a.y >= 90), "斜上方攻击的警示条画错边或挡住目标");
  assert.ok(projection.some(a => a.edge === "right" && a.uy > 0 && a.y < 875), "预警压住小地图");
  assert.ok(projection.some(a => a.edge === "right" && a.uy < 0), "屏外激光前摇未预警");
  assert.ok(projection.some(a => a.edge === "left" && a.y < 980), "左下预警压住血条");

  // 2) 设置面板：四条滑杆 + 单声道开关 + 实时应用到 WebAudio 总线 + 持久化
  await page.click("#btn-settings");
  await page.waitForTimeout(200);
  const ui0 = await page.evaluate(() => ({
    sliders: [...document.querySelectorAll(".audio-sliders input[type=range]")].map(i => ({ id: i.id, value: i.value, min: i.min, max: i.max })),
    outputs: [...document.querySelectorAll(".audio-sliders output")].map(o => o.id + "=" + o.textContent),
    mono: document.getElementById("set-mono")?.checked,
    labels: [...document.querySelectorAll(".audio-sliders .audio-row span")].map(s => s.textContent),
  }));
  assert.deepEqual(ui0.labels, ["音乐", "音效", "界面", "播报"], "设置面板滑杆标签/顺序错误");
  assert.deepEqual(ui0.sliders.map(s => s.value), ["80", "90", "80", "85"], "默认滑杆数值异常");
  assert.equal(ui0.mono, false);
  const setRange = async (id, v) => page.evaluate(([id, v]) => {
    const el = document.getElementById(id); el.value = String(v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, [id, v]);
  await setRange("set-vol-music", 30);
  await setRange("set-vol-sfx", 55);
  await setRange("set-vol-ui", 40);
  await setRange("set-vol-announce", 65);
  await page.check("#set-mono");
  await page.waitForTimeout(150);
  const ui1 = await page.evaluate(() => {
    const g = window.__STARBLADE__, a = g.audio, d = window.__STARBLADE_SETTINGS__.data;
    return {
      data: { music: d.musicVolume, sfx: d.sfxVolume, ui: d.uiVolume, announce: d.announceVolume, mono: d.mono },
      vols: { ...a.volumes }, buses: { music: a.musicBus?.gain.value, sfx: a.sfxBus?.gain.value, ui: a.uiGain?.gain.value, announce: a.announceGain?.gain.value },
      hasBuses: !!(a.musicBus && a.sfxBus && a.uiGain && a.announceGain), mono: a.mono, monoConnected: a.monoConnected, hasMonoNodes: !!(a.monoNodes && a.monoFeed),
      outputs: ["set-vol-music-val", "set-vol-sfx-val", "set-vol-ui-val", "set-vol-announce-val"].map(id => document.getElementById(id)?.textContent),
      saved: JSON.parse(localStorage.getItem("starblade_settings_v1") || "{}"),
      ctx: !!a.ctx,
    };
  });
  assert.deepEqual(ui1.data, { music: 30, sfx: 55, ui: 40, announce: 65, mono: true }, "滑杆/单声道设置未写入设置存储");
  assert.equal(ui1.hasBuses, true, "四条音量总线未创建");
  assert.ok(ui1.ctx);
  assert.deepEqual(ui1.outputs, ["30", "55", "40", "65"], "滑杆数值显示未同步");
  assert.ok(Math.abs(ui1.vols.music - 0.3) < 0.001 && Math.abs(ui1.vols.sfx - 0.55) < 0.001 && Math.abs(ui1.vols.ui - 0.4) < 0.001 && Math.abs(ui1.vols.announce - 0.65) < 0.001, `音量换算错误：${JSON.stringify(ui1.vols)}`);
  for (const [k, v] of Object.entries({ music: 0.3, sfx: 0.55, ui: 0.4, announce: 0.65 })) assert.ok(Math.abs(ui1.buses[k] - v) < 0.03, `总线 ${k} 增益未应用：${ui1.buses[k]} vs ${v}`);
  assert.equal(ui1.mono, true, "单声道开关未传入音频引擎");
  assert.equal(ui1.monoConnected, true, "单声道下混路由未接入输出");
  assert.equal(ui1.hasMonoNodes, true);
  assert.equal(ui1.saved.mono, true); assert.equal(ui1.saved.musicVolume, 30);
  await page.click("#btn-settings-close");

  // 3) 界面/播报独立总线日志：真实点击按钮走 UI 总线；连杀播报走播报总线；方向预警也走播报总线
  await page.evaluate(() => { const a = window.__STARBLADE__.audio; a.uiLog.length = 0; a.announceLog.length = 0; a.threatLog.length = 0; a.muted = false; });
  await page.click("#btn-armory");
  await page.waitForTimeout(120);
  await page.click("#btn-armory-close");
  const logs = await page.evaluate(() => {
    const a = window.__STARBLADE__.audio;
    a.playAnnounce("streak", 1.15);
    a.playDirectionalDanger("warning", window.__STARBLADE__.camX - 400, window.__STARBLADE__.camY, { source: "test" });
    return {
      uiKinds: a.uiLog.map(e => e.kind), announceKinds: a.announceLog.map(e => e.kind),
      threatLastSide: a.threatLog.at(-1)?.side, lastPanner: a.lastPanner,
    };
  });
  assert.ok(logs.uiKinds.filter(k => k === "click").length >= 2, `界面按钮点击未经过 UI 总线：${JSON.stringify(logs.uiKinds)}`);
  assert.ok(logs.announceKinds.includes("streak"), `播报音未经过播报总线：${JSON.stringify(logs.announceKinds)}`);
  assert.equal(logs.threatLastSide, "left", "方向预警未按左声像定位");
  assert.ok(logs.lastPanner && logs.lastPanner.pan < -0.2, "方向预警未使用声像节点");

  // 4) 实际游戏内屏幕边缘关键预警：屏外前摇敌人触发左侧边缘提示
  const inGame = await page.evaluate(async () => {
    const g = window.__STARBLADE__, a = g.audio;
    localStorage.getItem("starblade_adventure_v1") ?? localStorage.setItem("starblade_adventure_v1", '{"lesson":"done"}'); // 有存档就直接进城，不先问难度
    document.getElementById("btn-adventure").click();
    await new Promise(r => setTimeout(r, 500));
    if (g.world?.guide) (g.world.guide.skipIntro(), g.world.lesson.finish());
    a.muted = true;
    // Import before installing the fixture. A simulation tick between the two
    // would pull the test enemy back onto a walkable street inside the viewport.
    const E = await import("/src/edge-alerts.js");
    const saved = g.enemies;
    const sc = g.camScale || 1, halfW = g.viewW / (2 * sc);
    g.enemies = [{ type: "rusher", hp: 10, maxHp: 10, state: "windup", x: g.camX - halfW - 100, y: g.camY, isBoss: false, r: 16, vx: 0, vy: 0 }];
    const alerts = E.collectEdgeAlerts(g);
    // 离屏画布实际绘制检查
    const cv = document.createElement("canvas"); cv.width = 640; cv.height = 360; const c = cv.getContext("2d");
    E.drawEdgeAlerts(c, 640, 360, g, 0.2);
    const d = c.getImageData(0, 0, 640, 360).data; let nonblank = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 20) nonblank++;
    g.enemies = saved;
    return { alerts: alerts.map(x => ({ edge: x.edge, shape: x.shape, kind: x.kind, side: x.ux })), nonblank, renderUsesEdgeAlerts: g._render.toString().includes("drawEdgeAlerts") };
  });
  assert.ok(inGame.alerts.some(a => a.edge === "left" && a.shape === "danger" && a.side < -0.5), `实际游戏屏外前摇未产生左侧边缘预警：${JSON.stringify(inGame.alerts)}`);
  assert.ok(inGame.nonblank > 100, "实际游戏的屏幕边缘预警画布为空");
  assert.equal(inGame.renderUsesEdgeAlerts, true, "游戏主渲染没有接入屏幕边缘预警");

  // 5) 刷新后设置持久化：滑杆值与单声道保留
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.waitForTimeout(350);
  const persisted = await page.evaluate(() => {
    const g = window.__STARBLADE__, d = window.__STARBLADE_SETTINGS__.data;
    return { music: d.musicVolume, sfx: d.sfxVolume, ui: d.uiVolume, announce: d.announceVolume, mono: d.mono, audioVols: { ...g.audio.volumes }, audioMono: g.audio.mono };
  });
  assert.equal(persisted.music, 30); assert.equal(persisted.sfx, 55); assert.equal(persisted.ui, 40); assert.equal(persisted.announce, 65);
  assert.equal(persisted.mono, true); assert.ok(Math.abs(persisted.audioVols.music - 0.3) < 0.001); assert.equal(persisted.audioMono, true);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    buses: pure.buses, defaults: pure.defaults, monoDownmix: pure.mono,
    edgeAlerts: { count: pure.alerts.length, edges: [...edges], shapes: [...new Set(pure.alerts.map(a => a.shape))], drawn: pure.drawn },
    settingsApplied: { data: ui1.data, buses: ui1.buses, monoConnected: ui1.monoConnected },
    busLogs: logs, inGame: { alerts: inGame.alerts, nonblank: inGame.nonblank, renderWired: inGame.renderUsesEdgeAlerts },
    persisted,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0079 分轨音量与声音无障碍检查通过");
} finally {
  await browser?.close();
  server.kill();
}
