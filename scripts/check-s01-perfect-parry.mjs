// V0026 完美弹反检查：弹反窗口最初 80ms 算完美，反击弹伤害翻倍，声音更亮；80ms 后为普通弹反。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-perfect-parry.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const P = await import("../src/perfect-parry.js");
assert.equal(P.PERFECT_PARRY_CONFIG.windowSec, 0.08);
assert.equal(P.PERFECT_PARRY_CONFIG.windowMs, 80);
assert.equal(P.PERFECT_PARRY_CONFIG.counterDamageMult, 2);
assert.equal(P.PERFECT_PARRY_CONFIG.soundBrightnessMult, 1.55);
assert.deepEqual(P.PERFECT_PARRY_CONFIG.labels, { normal: "普通弹反", perfect: "完美弹反" });
assert.equal(Object.isFrozen(P.PERFECT_PARRY_CONFIG), true);
assert.equal(Object.isFrozen(P.PARRY_SOUND_PRESETS), true);
assert.equal(Object.isFrozen(P.PARRY_SOUND_PRESETS.perfect.freqs), true);
// 80ms 窗口判定（含边界）
{
  const t0 = P.parryTiming(0);
  assert.equal(t0.perfect, true); assert.equal(t0.label, "完美弹反"); assert.equal(t0.damageMultiplier, 2);
  assert.equal(t0.elapsedMs, 0); assert.equal(t0.windowMs, 80); assert.equal(t0.remainingPerfectMs, 80);
  assert.equal(t0.color, P.PERFECT_PARRY_CONFIG.colors.perfect);
  const t40 = P.parryTiming(0.04);
  assert.equal(t40.perfect, true); assert.equal(t40.elapsedMs, 40); assert.equal(t40.remainingPerfectMs, 40);
  const t79 = P.parryTiming(0.0799);
  assert.equal(t79.perfect, true); assert.equal(t79.elapsedMs, 80); assert.equal(t79.remainingPerfectMs, 0);
  const t80 = P.parryTiming(0.08);
  assert.equal(t80.perfect, true, "恰好 80ms 仍算完美"); assert.equal(t80.elapsedMs, 80); assert.equal(t80.remainingPerfectMs, 0);
  assert.equal(t80.damageMultiplier, 2);
  const t801 = P.parryTiming(0.0801);
  assert.equal(t801.perfect, false, "超过 80ms 为普通弹反"); assert.equal(t801.label, "普通弹反"); assert.equal(t801.damageMultiplier, 1);
  assert.equal(t801.color, P.PERFECT_PARRY_CONFIG.colors.normal); assert.equal(t801.remainingPerfectMs, 0);
  const t150 = P.parryTiming(0.15);
  assert.equal(t150.perfect, false); assert.equal(t150.elapsedMs, 150);
  const neg = P.parryTiming(-1);
  assert.equal(neg.elapsedMs, 0); assert.equal(neg.perfect, true);
  const custom = P.parryTiming(0.06, { windowSec: 0.05 });
  assert.equal(custom.perfect, false); assert.equal(custom.windowMs, 50);
  assert.equal(P.parryTiming(0.05, { windowSec: 0.05 }).perfect, true);
  assert.equal(P.parryTiming("bad").perfect, true);
}
// 反击伤害翻倍
{
  assert.equal(P.perfectCounterDamage(92, { perfect: true }), 184);
  assert.equal(P.perfectCounterDamage(92, { perfect: false }), 92);
  assert.equal(P.perfectCounterDamage(145, { perfect: true }), 290);
  assert.equal(P.perfectCounterDamage(145, { perfect: false }), 145);
  assert.equal(P.perfectCounterDamage(78, { perfect: true }), 156);
  assert.equal(P.perfectCounterDamage(92, { perfect: true, parryDmgMult: 1.3, dmgMult: 1.2 }), Math.round(92 * 1.2 * 1.3 * 2));
  assert.equal(P.perfectCounterDamage(92, { perfect: false, parryDmgMult: 1.3, dmgMult: 1.2 }), Math.round(92 * 1.2 * 1.3));
  assert.equal(P.perfectCounterDamage(92, { perfect: true, multiplier: 3 }), 276);
  assert.equal(P.perfectCounterDamage(0, { perfect: true }), 0);
}
// 声音更亮：更高频率、更多分音、更快起音、更高音量与亮度
{
  const n = P.parrySoundProfile(false), q = P.parrySoundProfile(true);
  assert.equal(n.perfect, false); assert.equal(q.perfect, true);
  assert.equal(n.key, "normal"); assert.equal(q.key, "perfect");
  assert.equal(n.brightness, 1.0); assert.equal(q.brightness, P.PERFECT_PARRY_CONFIG.soundBrightnessMult);
  assert.ok(q.brightness > n.brightness);
  assert.equal(n.partials, 4); assert.equal(q.partials, 5); assert.ok(q.partials > n.partials);
  assert.equal(n.maxFreq, 3920); assert.equal(q.maxFreq, 6600); assert.ok(q.maxFreq > n.maxFreq);
  assert.ok(q.avgFreq > n.avgFreq);
  assert.ok(q.volume > n.volume); assert.ok(q.attack < n.attack);
  assert.ok(q.release < n.release);
  assert.ok(n.freqs.every((f, i) => i === 0 || f > n.freqs[i - 1])); assert.ok(q.freqs.every((f, i) => i === 0 || f > q.freqs[i - 1]));
  assert.equal(n.highTone, null); assert.ok(q.highTone && q.highTone.f0 >= 3000 && q.highTone.vol > 0);
  assert.ok(q.sub.f0 > n.sub.f0 && q.snap.freq > n.snap.freq);
  assert.equal(P.PARRY_SOUND_PRESETS.normal.brightness, 1.0); assert.equal(P.PARRY_SOUND_PRESETS.perfect.brightness, 1.55);
  const nCopy = P.parrySoundProfile(false); nCopy.freqs.push(99999); assert.equal(P.parrySoundProfile(false).freqs.length, 4, "声音配置应返回副本");
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14701 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_PERFECT_PARRY__ && window.__STARBLADE_HUB__ && window.__STARBLADE_DOJO__ && window.__STARBLADE_CANCEL_WINDOW__ && window.__STARBLADE_INPUT_LATENCY__ && window.__STARBLADE_HIT_FEEDBACK__ && window.__STARBLADE_HIT_REACTION__ && window.__STARBLADE_AIM_ASSIST__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  const audioInit = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    g.startRun(false);
    const a = g.audio;
    a.muted = false; a.unlock();
    if (a.ctx && a.ctx.state !== "running") await a.ctx.resume();
    g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.mines.length = 0; g.waveDelay = 999;
    return { ctx: a.ctx?.state || "none", hasParryLog: Array.isArray(a.parryLog), mode: g.mode };
  });
  assert.equal(audioInit.mode, "playing"); assert.equal(audioInit.hasParryLog, true);
  assert.equal(audioInit.ctx, "running", `AudioContext 应运行：${audioInit.ctx}`);
  await page.waitForTimeout(80);

  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, pp = window.__STARBLADE_PERFECT_PARRY__, a = g.audio;
    const { createEnemy } = await import("/src/enemies.js");
    const p = g.player;
    const baseSetup = () => {
      g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.mines.length = 0;
      g.hitstop = 0; g.waveDelay = 999; g.keys.clear(); g.slowMoTimer = 0; g.timeScale = 1;
      p.hp = p.maxHp; p.invuln = 0; p.parryCd = 0; p.parryActive = 0; p.parryDmgMult = 1; p.dmgMult = 1;
      p.parryWindowMult = 1; p.mods.parryNova = 0; p.synergies?.clear?.();
      p.x = g.arenaW * 0.5; p.y = g.arenaH * 0.5; p.vx = 0; p.vy = 0; p.aimAngle = 0;
    };
    const addBullet = (gold = false) => {
      const b = { x: p.x + 36, y: p.y, vx: -10, vy: 0, r: 8, dmg: 10, friendly: false, gold, life: 3, angle: Math.PI, color: "#f5c451" };
      g.bullets.push(b);
      return b;
    };
    const soundSnap = info => info ? { perfect: info.perfect, key: info.key, brightness: info.brightness, freqs: [...(info.freqs || [])], partials: info.partials, maxFreq: info.maxFreq, avgFreq: info.avgFreq, volume: info.volume, attack: info.attack, highTone: info.highTone ? { ...info.highTone } : null } : null;
    const parryEvents = [];
    const offPerfect = g.events.on("perfectParry", e => parryEvents.push({ perfect: e.perfect, label: e.record?.label, counterBullets: e.record?.counterBullets?.map(b => b.dmg), enemyDamage: e.record?.enemyDamageTotal }));
    const offParry = g.events.on("parryResolved", e => parryEvents.push({ kind: "normalResolved", perfect: e.perfect, label: e.record?.label, counterBullets: e.record?.counterBullets?.map(b => b.dmg) }));

    // 1) 按下瞬间完美弹反普通弹：反击弹 92 → 184，完美音色
    baseSetup(); pp.resetLog(); a.parryLog.length = 0;
    const statsBefore = { parries: g.stats.parries, audioLog: a.parryLog.length };
    addBullet(false);
    const ok1 = g._tryParry();
    const after1 = {
      ok: ok1, active: pp.getWindowInfo().active, count: g.bullets.filter(b => b.friendly && b.isCounter).length,
      bullets: g.bullets.filter(b => b.friendly).map(b => ({ dmg: b.dmg, isCounter: !!b.isCounter, perfectParry: !!b.perfectParry, color: b.color, gold: !!b.gold })),
      last: pp.getDiagnostics().lastParry, sound: pp.getDiagnostics().lastSound,
      audioLog: a.parryLog.slice(), parryCd: p.parryCd, parryActive: p.parryActive, parryDmgMult: p.parryDmgMult,
      statsParries: g.stats.parries, texts: g.vfx.texts.slice(-4).map(t => t.text),
      counts: pp.getDiagnostics().counts, hooked: pp.getDiagnostics().hooked,
    };
    // 2) 按下瞬间完美弹反金弹：145 → 290
    baseSetup(); pp.resetLog(); a.parryLog.length = 0;
    addBullet(true);
    const ok2 = g._tryParry();
    const after2 = { ok: ok2, last: pp.getDiagnostics().lastParry, sounds: a.parryLog.map(soundSnap), bullets: g.bullets.filter(b => b.friendly).map(b => ({ dmg: b.dmg, gold: !!b.gold, perfectParry: !!b.perfectParry })) };
    // 3) 恰好 80ms 边界：先空挥弹反，推进 60ms，再推进 20ms 同帧命中 → 完美
    baseSetup(); pp.resetLog(); a.parryLog.length = 0;
    const openOk = g._tryParry();
    const openWindow = pp.getWindowInfo();
    g._updatePlayer(0.02, 0.02); g._updatePlayer(0.02, 0.02); g._updatePlayer(0.02, 0.02);
    const midWindow = pp.getWindowInfo();
    addBullet(false);
    g._updatePlayer(0.02, 0.02); // elapsed = 0.08000 边界，同帧 _resolveParryInstant
    const after3 = {
      openOk, openWindow, midWindow, windowNow: pp.getWindowInfo(),
      last: pp.getDiagnostics().lastParry, counts: pp.getDiagnostics().counts,
      bullets: g.bullets.filter(b => b.friendly).map(b => ({ dmg: b.dmg, perfectParry: !!b.perfectParry })),
      sounds: a.parryLog.map(soundSnap),
    };
    // 4) 超过 80ms（100ms）同帧弹反：普通弹反，反击弹仍 92，普通音色
    baseSetup(); pp.resetLog(); a.parryLog.length = 0;
    const okOpenN = g._tryParry();
    g._updatePlayer(0.05, 0.05); g._updatePlayer(0.05, 0.05);
    const win100 = pp.getWindowInfo();
    addBullet(false);
    const res100 = g._resolveParryInstant();
    const after4 = {
      okOpen: okOpenN, win100, res100, windowNow: pp.getWindowInfo(),
      last: pp.getDiagnostics().lastParry, counts: pp.getDiagnostics().counts,
      bullets: g.bullets.filter(b => b.friendly).map(b => ({ dmg: b.dmg, perfectParry: !!b.perfectParry, isCounter: !!b.isCounter })),
      sounds: a.parryLog.map(soundSnap), parryDmgMult: p.parryDmgMult,
    };
    // 5) 窗口自然过期：超过总弹反窗口后窗口关闭
    baseSetup(); pp.resetLog();
    g._tryParry();
    for (let i = 0; i < 6; i++) g._updatePlayer(0.05, 0.05);
    const expiredWindow = pp.getWindowInfo();
    // 6) 完美弹反近战敌人：伤害同样 ×2（78 → 156）
    baseSetup(); pp.resetLog(); a.parryLog.length = 0;
    const foe = createEnemy("warden", p.x + 42, p.y, 5);
    foe.x = p.x + 42; foe.y = p.y; foe.hp = foe.maxHp = 1000; foe.state = "windup"; foe.stateTimer = 1.0; foe.knockImmune = true;
    g.enemies = [foe];
    const ok6 = g._tryParry();
    const after6 = {
      ok: ok6, foeHp: foe.hp, foeMax: foe.maxHp, last: pp.getDiagnostics().lastParry,
      parryDmgMult: p.parryDmgMult, sounds: a.parryLog.map(soundSnap),
      expected: Math.round(78 * p.dmgMult * 2),
    };
    offPerfect(); offParry();
    const diag = pp.getDiagnostics();
    return {
      after1, after2, after3, after4, win100, expiredWindow, after6, parryEvents,
      diag: { config: diag.config, counts: diag.counts, hooked: diag.hooked, notes: diag.note },
      layout: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
    };
  });
  // 1) 即时完美弹反
  assert.equal(result.after1.ok, true); assert.equal(result.after1.active, false, "弹反成功后窗口关闭");
  assert.equal(result.after1.count, 1);
  assert.deepEqual(result.after1.bullets, [{ dmg: 184, isCounter: true, perfectParry: true, color: "#f5c451", gold: false }]);
  const l1 = result.after1.last;
  assert.ok(l1, "应记录弹反结果"); assert.equal(l1.perfect, true); assert.equal(l1.label, "完美弹反");
  assert.equal(l1.elapsedMs, 0); assert.equal(l1.windowMs, 80); assert.equal(l1.damageMultiplier, 2);
  assert.equal(l1.parryDmgMultBefore, 1); assert.equal(l1.parryDmgMultAfter, 2);
  assert.equal(l1.counterBullets.length, 1); assert.equal(l1.counterBullets[0].dmg, 184); assert.equal(l1.counterBullets[0].baseDmg, 92);
  assert.equal(l1.counterBullets[0].isCounter, true); assert.equal(l1.counterBullets[0].perfectParry, true);
  assert.equal(l1.sound.perfect, true); assert.equal(l1.sound.brightness, 1.55); assert.equal(l1.sound.maxFreq, 6600);
  assert.equal(l1.sound.partials, 5); assert.equal(l1.sound.volume, 0.30); assert.equal(l1.sound.attack, 0.002);
  assert.deepEqual(l1.sound.freqs, [1480, 2240, 3360, 4900, 6600]);
  assert.equal(result.after1.audioLog.length, 1); assert.equal(result.after1.audioLog[0].perfect, true);
  assert.equal(result.after1.audioLog[0].maxFreq, 6600); assert.equal(result.after1.sound.perfect, true);
  assert.equal(result.after1.parryCd, 0); assert.equal(result.after1.parryActive, 0);
  assert.equal(result.after1.parryDmgMult, 1, "弹反结束后应还原 parryDmgMult，不泄漏倍率");
  assert.equal(result.after1.statsParries, 1); assert.equal(result.after1.counts.perfect, 1); assert.equal(result.after1.counts.normal, 0);
  assert.ok(result.after1.texts.some(t => t.includes("完美弹反") && t.includes("×2")));
  assert.equal(result.after1.hooked.tryParry && result.after1.hooked.resolveParryInstant && result.after1.hooked.updatePlayer && result.after1.hooked.playParry, true);
  // 2) 金弹完美
  assert.equal(result.after2.ok, true);
  assert.equal(result.after2.last.perfect, true); assert.equal(result.after2.last.counterBullets[0].dmg, 290);
  assert.equal(result.after2.last.counterBullets[0].baseDmg, 145); assert.equal(result.after2.last.sound.perfect, true);
  assert.deepEqual(result.after2.bullets, [{ dmg: 290, gold: false, perfectParry: true }]);
  assert.equal(result.after2.sounds.length, 1); assert.equal(result.after2.sounds[0].perfect, true);
  // 3) 80ms 边界完美
  assert.equal(result.after3.openOk, true); assert.equal(result.after3.openWindow.perfectNow, true);
  assert.equal(result.after3.midWindow.perfectNow, true); assert.equal(result.after3.midWindow.elapsedMs, 60);
  assert.equal(result.after3.windowNow.active, false);
  assert.ok(result.after3.last, "80ms 边界同帧应成功弹反");
  assert.equal(result.after3.last.perfect, true, "恰好 80ms 仍判定完美"); assert.equal(result.after3.last.elapsedMs, 80);
  assert.equal(result.after3.last.label, "完美弹反");
  assert.deepEqual(result.after3.bullets, [{ dmg: 184, perfectParry: true }]);
  assert.equal(result.after3.last.sound.perfect, true); assert.equal(result.after3.last.sound.brightness, 1.55);
  assert.equal(result.after3.counts.perfect, 1); assert.equal(result.after3.counts.normal, 0);
  // 4) 100ms 普通弹反
  assert.equal(result.after4.okOpen, true); assert.equal(result.win100.elapsedMs, 100); assert.equal(result.win100.perfectNow, false);
  assert.equal(result.after4.res100, true, "窗口后段仍能弹反，只是不算完美");
  assert.equal(result.after4.last.perfect, false); assert.equal(result.after4.last.label, "普通弹反"); assert.equal(result.after4.last.elapsedMs, 100);
  assert.equal(result.after4.last.damageMultiplier, 1);
  assert.deepEqual(result.after4.bullets, [{ dmg: 92, perfectParry: false, isCounter: true }]);
  assert.equal(result.after4.last.sound.perfect, false); assert.equal(result.after4.last.sound.brightness, 1.0);
  assert.equal(result.after4.last.sound.maxFreq, 3920); assert.equal(result.after4.last.sound.partials, 4); assert.equal(result.after4.last.sound.volume, 0.22);
  assert.equal(result.after4.sounds.length, 1); assert.equal(result.after4.sounds[0].perfect, false);
  assert.equal(result.after4.counts.perfect, 0); assert.equal(result.after4.counts.normal, 1);
  assert.equal(result.after4.parryDmgMult, 1, "普通弹反不应改动倍率");
  // 5) 窗口过期
  assert.equal(result.expiredWindow.active, false); assert.equal(result.expiredWindow.perfectNow, false);
  // 6) 近战完美弹反
  assert.equal(result.after6.ok, true); assert.equal(result.after6.last.perfect, true);
  assert.equal(result.after6.foeMax - result.after6.foeHp, result.after6.expected, "近战弹反伤害在完美窗口翻倍");
  assert.equal(result.after6.foeMax - result.after6.foeHp, 156);
  assert.equal(result.after6.last.enemyDamageTotal, 156);
  assert.equal(result.after6.last.sound.perfect, true); assert.equal(result.after6.parryDmgMult, 1);
  // 声音对比（手控：完美 vs 普通）
  const perfectSound = result.after1.sound, normalSound = result.after4.last.sound;
  assert.ok(perfectSound.brightness > normalSound.brightness);
  assert.ok(perfectSound.maxFreq > normalSound.maxFreq);
  assert.ok(perfectSound.partials > normalSound.partials);
  assert.ok(perfectSound.volume > normalSound.volume);
  assert.ok(perfectSound.attack < normalSound.attack, "完美弹反起音更快更亮");
  // 事件 & 诊断
  assert.ok(result.parryEvents.some(e => e.perfect === true && e.label === "完美弹反" && e.counterBullets?.[0] === 184));
  assert.ok(result.parryEvents.some(e => e.kind === "normalResolved" && e.perfect === false && e.counterBullets?.[0] === 92));
  assert.equal(result.diag.config.windowMs, 80); assert.equal(result.diag.config.counterDamageMult, 2);
  assert.ok(result.diag.hooked.tryParry && result.diag.hooked.resolveParryInstant && result.diag.hooked.updatePlayer && result.diag.hooked.playParry);
  assert.ok(result.diag.notes.includes("80 毫秒") && result.diag.notes.includes("×2"));
  // 布局
  assert.ok(result.layout.sw <= result.layout.iw && result.layout.sh <= result.layout.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(100);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    config: P.PERFECT_PARRY_CONFIG,
    soundProfiles: { normal: P.parrySoundProfile(false), perfect: P.parrySoundProfile(true) },
    immediatePerfect: { bullet: result.after1.bullets, last: result.after1.last, audioLog: result.after1.audioLog.map(s => ({ perfect: s.perfect, brightness: s.brightness, maxFreq: s.maxFreq, partials: s.partials, volume: s.volume, attack: s.attack })) },
    goldPerfect: { last: result.after2.last, bullets: result.after2.bullets },
    boundary80: { openWindow: result.after3.openWindow, midWindow: result.after3.midWindow, last: result.after3.last, bullets: result.after3.bullets, counts: result.after3.counts },
    normal100: { win100: result.win100, last: result.after4.last, bullets: result.after4.bullets, counts: result.after4.counts },
    expiredWindow: result.expiredWindow,
    meleePerfect: { foeHp: result.after6.foeHp, foeMax: result.after6.foeMax, expected: result.after6.expected, last: result.after6.last },
    parryEvents: result.parryEvents,
    diag: result.diag,
    layout: result.layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0026 完美弹反检查通过");
} finally {
  await browser?.close();
  server.kill();
}
