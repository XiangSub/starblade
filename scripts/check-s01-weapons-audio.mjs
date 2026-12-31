// V0078 兵器音色与定位检查：十四种兵器音色 × 四类音色各不相同，左右声像与距离衰减，屏幕外危险可听出方向。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-weapons-audio.mjs
import { enterCity } from "./enter-city.mjs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14891 + Math.floor(Math.random() * 20));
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
  // Warming effects must be silent, preserve four distinct takes, and leave
  // no synthesis on the first dash, graze or counter after a quiet start.
  const warmup = await page.evaluate(async () => {
    const { SoundEngine } = await import("/src/audio.js");
    const sound = Object.create(SoundEngine.prototype);
    sound.ctx = new OfflineAudioContext(2, 44100, 44100);
    let plays = 0;
    sound._playSample = () => plays++;
    sound._tone = sound._subThump = () => {};
    const queue = [], idle = window.requestIdleCallback;
    try {
      window.requestIdleCallback = fn => queue.push(fn);
      sound._warmCombatSamples();
      queue.shift()({ timeRemaining: () => 0 });
      const busy = sound._effectSamples?.size || 0;
      while (queue.length) queue.shift()({ timeRemaining: () => 10 });
      const count = new Set(sound._effectSamples.values()).size;
      const silent = plays === 0;
      sound.playDash(false);
      sound.playDash(true);
      sound.playRiposte("arc");
      return { busy, count, silent, plays, after: sound._effectSamples.size };
    } finally {
      window.requestIdleCallback = idle;
    }
  });
  assert.deepEqual(warmup, { busy: 0, count: 12, silent: true, plays: 3, after: 12 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(350);
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const g = window.__STARBLADE__; if (g.world?.guide) (g.world.guide.skipIntro(), g.world.lesson.finish()); g.audio.unlock(); g.player.invuln = 1e9; });

  // 1) 纯配置：14 种 × 4 类 = 56 套互不相同参数；定位函数左右/远近/屏外正确
  const pure = await page.evaluate(async () => {
    const W = await import("/src/audio-weapons.js");
    const cats = W.SFX_CATEGORIES, styles = W.WEAPON_STYLES;
    const presets = [];
    for (const s of styles) for (const c of cats) {
      const p = W.getWeaponPreset(s, c);
      presets.push({ key: W.weaponSfxKey(s, c), wave: p.wave, f0: p.f0, f1: p.f1, dur: p.dur, noise: p.noise, bp: p.bp, sub: p.sub });
    }
    const sigs = new Set(presets.map(p => JSON.stringify([p.wave, p.f0, p.f1, p.dur, p.noise, p.bp, p.sub])));
    const base = { px: 0, py: 0, camX: 0, camY: 0, viewW: 1000, viewH: 600, scale: 1 };
    const left = W.spatialParams({ ...base, x: -400, y: 0 });
    const right = W.spatialParams({ ...base, x: 400, y: 0 });
    const center = W.spatialParams({ ...base, x: 0, y: 0 });
    const farLeft = W.spatialParams({ ...base, x: -900, y: 0 });
    const nearM = W.spatialParams({ ...base, x: 60, y: 0 });
    const farM = W.spatialParams({ ...base, x: 520, y: 40 });
    return {
      styles, cats, count: presets.length, unique: sigs.size, presets,
      spatial: { left, right, center, farLeft, nearGain: nearM.gain, farGain: farM.gain },
    };
  });
  assert.deepEqual(pure.styles, ["arc", "twin", "scythe", "lance", "chakram", "gauntlets", "anchor", "bow", "greatsword", "swordshield", "bulwark", "pistols", "flyswords", "whipsword"]);
  assert.deepEqual(pure.cats, ["miss", "hit", "armorBreak", "wall"]);
  assert.equal(pure.count, 56, "十四种音色 × 四类应共 56 套");
  assert.equal(pure.unique, 56, `兵器音色参数存在重复：${pure.unique}/56`);
  for (const p of pure.presets) assert.ok(p.f0 > 0 && p.f1 > 0 && p.dur > 0.05, `音色参数异常：${JSON.stringify(p)}`);
  assert.ok(pure.spatial.left.pan < -0.5 && pure.spatial.left.side === "left", "左侧目标声像未偏左");
  assert.ok(pure.spatial.right.pan > 0.5 && pure.spatial.right.side === "right", "右侧目标声像未偏右");
  assert.ok(Math.abs(pure.spatial.center.pan) < 0.01 && pure.spatial.center.side === "center");
  assert.equal(pure.spatial.farLeft.offscreen, true, "屏外目标未标记");
  assert.equal(pure.spatial.left.offscreen, false, "屏内目标误标记为屏外");
  assert.ok(pure.spatial.nearGain > pure.spatial.farGain + 0.15, `距离衰减不足：${pure.spatial.nearGain} vs ${pure.spatial.farGain}`);

  // 2) 浏览器 API：56 套全部记录、声像进入 StereoPanner、远近增益、攻击/命中/破甲/撞墙联动
  const live = await page.evaluate(async () => {
    const g = window.__STARBLADE__, a = g.audio, p = g.player;
    const { WEAPON_STYLES, SFX_CATEGORIES } = await import("/src/audio-weapons.js");
    a.muted = false; // 仅用于实际创建 WebAudio 节点；浏览器以 --mute-audio 静音
    const out = { pannerNode: typeof a.ctx.createStereoPanner === "function", logs: [] };
    a.weaponSoundLog.length = 0;
    const base = { x: p.x, y: p.y };
    // 全部 56 组合各调用一次，并记录声像
    for (const s of WEAPON_STYLES) for (const c of SFX_CATEGORIES) {
      const e = a.playWeaponSFX(s, c, { x: p.x + 120, y: p.y });
      out.logs.push({ style: e.style, category: e.category, pan: e.pan, gain: e.gain, weapon: e.weapon });
    }
    out.logCount = a.weaponSoundLog.length;
    out.uniqueCombos = new Set(a.weaponSoundLog.map(e => `${e.style}:${e.category}`)).size;
    out.uniquePresetKeys = new Set(a.weaponSoundLog.map(e => JSON.stringify(e.preset))).size;
    // 左右声像 & 距离衰减（实际 API 日志 + lastPanner）
    await new Promise(r => setTimeout(r, 900)); // 前面一口气放了 56 声，等同时发声的名额空出来
    const leftE = a.playWeaponSFX("arc", "hit", { x: p.x - 420, y: p.y });
    const leftPanner = { ...a.lastPanner };
    await new Promise(r => setTimeout(r, 300)); // 同一种声音不能紧挨着放两次
    const rightE = a.playWeaponSFX("arc", "hit", { x: p.x + 420, y: p.y });
    const rightPanner = { ...a.lastPanner };
    const nearE = a.playWeaponSFX("scythe", "wall", { x: p.x + 40, y: p.y });
    const farE = a.playWeaponSFX("scythe", "wall", { x: p.x + 700, y: p.y + 200 });
    out.spatial = { leftPan: leftE.pan, rightPan: rightE.pan, leftPanner: leftPanner.pan, rightPanner: rightPanner.pan, nearGain: nearE.gain, farGain: farE.gain, leftSide: leftE.side, rightSide: rightE.side };
    // 真实界面/战斗方法：甩动每一把兵器都会打出对应挥空音色
    out.slashByWeapon = {};
    for (const id of ["katana", "daggers", "scythe", "lance", "chakram", "gauntlets", "anchor"]) {
      g.selectWeapon(id);
      const style = g.weapon.style;
      a.weaponSoundLog.length = 0;
      p.slashCd = 0; p.slashSwingTimer = 0;
      g._trySlash();
      const last = a.weaponSoundLog.filter(e => e.category === "miss").at(-1);
      out.slashByWeapon[id] = last ? { style: last.style, weapon: last.weapon, pan: last.pan } : null;
      if (out.slashByWeapon[id]) out.slashByWeapon[id].expected = style;
    }
    // 冰弦弓：松弦发射冰弦箭，同样打出 bow 专属挥弦音色
    g.selectWeapon("bow");
    a.weaponSoundLog.length = 0;
    g.weapon.onPrimaryDown(g);
    p.bowState.drawTime = 0.4;
    g.lmbDown = false; g.mouseDown = false;
    g.weapon.onPrimaryUp(g);
    const bowLast = a.weaponSoundLog.filter(e => e.category === "miss").at(-1);
    out.slashByWeapon.bow = bowLast ? { style: bowLast.style, weapon: bowLast.weapon, pan: bowLast.pan, expected: g.weapon.style } : null;
    g.enemies = [];
    // 命中 / 破甲 / 撞墙直调（game 内对应调用点已接入武器 style 与坐标）
    a.weaponSoundLog.length = 0;
    a.playHit(false, 3, { style: "twin", category: "hit", x: g.camX + 280, y: g.camY });
    a.playShieldBreak({ style: "gauntlets", x: g.camX - 280, y: g.camY });
    a.playWallSlam({ style: "scythe", x: g.camX + 240, y: g.camY });
    out.hitWall = a.weaponSoundLog.slice(-3).map(e => ({ style: e.style, category: e.category, side: e.side, pan: e.pan }));
    a.weaponSoundLog.length = 0;
    // 屏幕外危险方向：左右两个前摇敌人 + 屏外弹幕
    a.threatLog.length = 0;
    const saved = g.enemies;
    const camX = g.camX, camY = g.camY, sc = g.camScale || 1, halfW = g.viewW / (2 * sc), halfH = g.viewH / (2 * sc);
    const fakeL = { type: "rusher", hp: 10, maxHp: 10, state: "windup", x: camX - halfW - 90, y: camY, isBoss: false, r: 16, vx: 0, vy: 0 };
    g.enemies = [fakeL];
    g.time = 100; g._threatCooldown = new Map();
    g._updateDirectionalThreats();
    const leftThreat = a.threatLog.at(-1) ? { ...a.threatLog.at(-1), panner: a.lastPanner?.pan } : null;
    // 冷却：同帧再次调用不重复刷
    const countBefore = a.threatLog.length;
    g._updateDirectionalThreats();
    const countAfter = a.threatLog.length;
    const fakeR = { ...fakeL, x: camX + halfW + 90 };
    g.enemies = [fakeR];
    g._updateDirectionalThreats();
    const rightThreat = a.threatLog.at(-1) ? { ...a.threatLog.at(-1), panner: a.lastPanner?.pan } : null;
    // 屏外弹幕
    a.threatLog.length = 0;
    g.enemies = [];
    const savedBullets = g.bullets;
    g.bullets = [{ x: camX - halfW - 60, y: camY, vx: 1, vy: 0, friendly: false, r: 6 }];
    g._threatCooldown = new Map();
    g._updateDirectionalThreats();
    const bulletThreat = a.threatLog.at(-1) ? { ...a.threatLog.at(-1) } : null;
    // 飞离视野的弹幕不响，首领的激光蓄力要带方位。上一局的冷却不带到下一局。
    const threat = () => {
      a.threatLog.length = 0;
      g._updateDirectionalThreats();
      return a.threatLog.map(t => [t.kind, t.side]);
    };
    g.time += 2;
    g.bullets[0].vx = -100;
    out.away = threat();
    g.enemies = [{ ...fakeR, type: "boss", state: "laserWindup", isBoss: true }];
    out.laser = threat();
    out.repeat = threat();
    g.player = g._makePlayer();
    g.time = 0;
    out.fresh = threat();
    g.player = p;
    g.bullets = savedBullets; g.enemies = saved;
    // 直接警告/射击也带方向
    a.threatLog.length = 0;
    a.playWarning({ x: g.camX - 350, y: g.camY });
    a.playEnemyShoot({ x: g.camX + 350, y: g.camY });
    const direct = a.threatLog.slice(-2).map(t => ({ kind: t.kind, side: t.side, pan: t.pan }));
    a.muted = true;
    return { ...out, leftThreat, rightThreat, cooldown: { before: countBefore, after: countAfter }, bulletThreat, direct };
  });
  assert.equal(live.pannerNode, true, "浏览器不支持 StereoPanner");
  assert.equal(live.logCount, 56, `56 套兵器音色未全部触发：${live.logCount}`);
  assert.equal(live.uniqueCombos, 56, "兵器音色组合重复");
  assert.equal(live.uniquePresetKeys, 56, "56 套音色预设存在重复");
  assert.ok(live.spatial.leftPan < -0.3 && live.spatial.rightPan > 0.3, "左右声像未进入空间参数");
  assert.ok(live.spatial.leftPanner < -0.3 && live.spatial.rightPanner > 0.3, `StereoPanner 未按左右设置 ${JSON.stringify(live.spatial)}`);
  assert.equal(live.spatial.leftSide, "left"); assert.equal(live.spatial.rightSide, "right");
  assert.ok(live.spatial.nearGain > live.spatial.farGain + 0.15, "远近距离增益未衰减");
  for (const [id, v] of Object.entries(live.slashByWeapon)) {
    assert.ok(v && v.style === v.expected, `兵器 ${id} 挥空没有使用对应音色：${JSON.stringify(v)}`);
    assert.ok(v.weapon, `兵器 ${id} 没有名牌信息`);
  }
  assert.deepEqual(live.hitWall.map(e => e.category), ["hit", "armorBreak", "wall"], "命中/破甲/撞墙分类错误");
  assert.deepEqual(live.hitWall.map(e => e.style), ["twin", "gauntlets", "scythe"], "命中/破甲/撞墙未用对应兵器音色");
  assert.equal(live.hitWall[0].side, "right"); assert.equal(live.hitWall[1].side, "left");
  assert.ok(live.leftThreat && live.leftThreat.side === "left" && live.leftThreat.pan < -0.5 && live.leftThreat.offscreen === true, `屏外左侧危险方向错误：${JSON.stringify(live.leftThreat)}`);
  assert.ok(live.leftThreat.panner < -0.5, "屏外左侧危险未设置左声像");
  assert.ok(live.rightThreat && live.rightThreat.side === "right" && live.rightThreat.pan > 0.5 && live.rightThreat.panner > 0.5, `屏外右侧危险方向错误：${JSON.stringify(live.rightThreat)}`);
  assert.deepEqual(live.away, [], "子弹已经飞远仍然响警报");
  assert.deepEqual(live.laser, [["boss", "right"]]);
  assert.deepEqual(live.repeat, []);
  assert.deepEqual(live.fresh, live.laser, "新一局沿用了上一局的冷却");
  assert.equal(live.cooldown.before, live.cooldown.after, "屏幕外危险提示没有冷却，重复刷屏");
  assert.ok(live.bulletThreat && live.bulletThreat.kind === "bullet" && live.bulletThreat.side === "left" && live.bulletThreat.offscreen, `屏外弹幕方向提示缺失：${JSON.stringify(live.bulletThreat)}`);
  assert.deepEqual(live.direct.map(t => t.kind), ["warning", "bullet"]);
  assert.equal(live.direct[0].side, "left"); assert.equal(live.direct[1].side, "right");

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    presets: { styles: pure.styles, categories: pure.cats, unique: pure.unique },
    spatial: pure.spatial,
    live: {
      logCount: live.logCount, uniqueCombos: live.uniqueCombos, uniquePresets: live.uniquePresetKeys,
      spatialPanner: live.spatial,
      slashByWeapon: live.slashByWeapon,
      hitWall: live.hitWall,
      threats: { left: { side: live.leftThreat.side, pan: live.leftThreat.pan, offscreen: live.leftThreat.offscreen, panner: live.leftThreat.panner }, right: { side: live.rightThreat.side, pan: live.rightThreat.pan, panner: live.rightThreat.panner }, bullet: live.bulletThreat, cooldown: live.cooldown, direct: live.direct },
    },
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0078 兵器音色与定位检查通过");
} finally {
  await browser?.close();
  server.kill();
}
