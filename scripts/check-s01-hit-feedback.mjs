// V0022 命中四档反馈检查：擦中/实中/重击/击杀的顿帧、震屏、音量、火花数全部写进一张表并真实生效。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-hit-feedback.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const H = await import("../src/hit-feedback.js");
assert.deepEqual([...H.HIT_FEEDBACK_ORDER], ["graze", "solid", "heavy", "kill"]);
assert.equal(H.HIT_FEEDBACK_TIERS.length, 4);
assert.deepEqual(H.HIT_FEEDBACK_TIERS.map(t => t.label), ["擦中", "实中", "重击", "击杀"]);
assert.deepEqual(H.HIT_FEEDBACK_TIERS.map(t => t.key), ["graze", "solid", "heavy", "kill"]);
assert.equal(Object.isFrozen(H.HIT_FEEDBACK_TABLE), true);
// 一张表内四档四维各不相同且递增
{
  const rows = H.HIT_FEEDBACK_TIERS;
  for (const r of rows) {
    for (const k of ["hitstop", "shake", "volume", "sparks"]) assert.ok(Number.isFinite(r[k]) && r[k] > 0, `${r.key}.${k} 应为正数`);
    assert.ok(r.color && /^#[0-9a-f]{6}$/i.test(r.color)); assert.ok(r.desc && r.desc.length > 4);
    assert.ok(r.sparkSpeedMin > 0 && r.sparkSpeedMax > r.sparkSpeedMin);
    assert.equal(Object.isFrozen(r), true);
  }
  for (const key of ["hitstop", "shake", "volume", "sparks"]) {
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i][key] > rows[i - 1][key], `${key} 应随档位递增：${rows[i - 1][key]} → ${rows[i][key]}`);
    assert.equal(new Set(rows.map(r => r[key])).size, 4, `${key} 四档数值应互不相同`);
  }
  for (const key of ["color", "label"]) assert.equal(new Set(rows.map(r => r[key])).size, 4, `${key} 四档应互不相同`);
  assert.ok(H.HIT_FEEDBACK_TABLE.heavy.hitstop >= 0.068, "重击顿帧需保留弹反/终结技既有 ≥0.068s 手感底线");
  assert.ok(H.HIT_FEEDBACK_TABLE.kill.hitstop > H.HIT_FEEDBACK_TABLE.heavy.hitstop);
  assert.ok(H.HIT_FEEDBACK_TABLE.kill.hitstop < H.HIT_FEEDBACK_TABLE.kill.bossHitstop);
  assert.ok(H.HIT_FEEDBACK_TABLE.kill.bossShake >= 28);
  // 解析表项 + Boss 击杀保留特殊增益
  for (const k of H.HIT_FEEDBACK_ORDER) {
    const cfg = H.resolveHitFeedback(k);
    assert.equal(cfg.tier, k); assert.equal(cfg.hitstop, H.HIT_FEEDBACK_TABLE[k].hitstop);
    assert.equal(cfg.shake, H.HIT_FEEDBACK_TABLE[k].shake); assert.equal(cfg.volume, H.HIT_FEEDBACK_TABLE[k].volume);
    assert.equal(cfg.sparks, H.HIT_FEEDBACK_TABLE[k].sparks); assert.equal(cfg.isBossKill, false);
  }
  const bossKill = H.resolveHitFeedback("kill", { isBoss: true });
  assert.equal(bossKill.hitstop, 0.14); assert.equal(bossKill.shake, 28); assert.equal(bossKill.volume, 1); assert.equal(bossKill.sparks, 28); assert.equal(bossKill.isBossKill, true);
  assert.equal(H.resolveHitFeedback("heavy", { isBoss: true }).hitstop, H.HIT_FEEDBACK_TABLE.heavy.hitstop, "Boss 非击杀不套用击杀特殊值");
  assert.equal(H.resolveHitFeedback("unknown").tier, "solid");
  assert.equal(H.getHitFeedbackTier("heavy").label, "重击"); assert.equal(H.getHitFeedbackTier("nope"), null);
  const text = H.formatHitFeedbackTable();
  for (const s of ["擦中", "实中", "重击", "击杀", "顿帧", "震屏", "音量", "火花"]) assert.ok(text.includes(s), `调参文本缺少 ${s}`);
  assert.equal(text.split("\n").length, 4);
  assert.equal(H.HIT_FEEDBACK_RULES.grazeUnderDamage, 16); assert.equal(H.HIT_FEEDBACK_RULES.heavyAtLeastDamage, 45);
}
// 命中分档判定
{
  assert.equal(H.classifyHitFeedback({ hpBefore: 100, hpAfter: 0, damage: 120 }), "kill");
  assert.equal(H.classifyHitFeedback({ hpBefore: 100, hpAfter: -5, damage: 120, isCrit: true }), "kill", "击杀优先于暴击/重击");
  assert.equal(H.classifyHitFeedback({ hpBefore: 10, hpAfter: 0, damage: 10 }), "kill", "低伤害致死也算击杀");
  assert.equal(H.classifyHitFeedback({ hpBefore: 100, hpAfter: 80, damage: 20, isKill: true }), "kill");
  assert.equal(H.classifyHitFeedback({ hpBefore: 100, hpAfter: 80, damage: 20, isBarrelKill: true }), "kill");
  assert.equal(H.classifyHitFeedback({ damage: 24 }), "solid");
  assert.equal(H.classifyHitFeedback({ damage: 16 }), "solid", "16 为实中下界");
  assert.equal(H.classifyHitFeedback({ damage: 44 }), "solid");
  assert.equal(H.classifyHitFeedback({ damage: 45 }), "heavy", "45 为伤害重击下界");
  assert.equal(H.classifyHitFeedback({ damage: 70 }), "heavy");
  assert.equal(H.classifyHitFeedback({ damage: 8 }), "graze");
  assert.equal(H.classifyHitFeedback({ damage: 15 }), "graze");
  assert.equal(H.classifyHitFeedback({ damage: 0 }), "graze");
  assert.equal(H.classifyHitFeedback({ damage: 24, isCrit: true }), "heavy", "暴击归重击");
  assert.equal(H.classifyHitFeedback({ damage: 24, isHeavy: true }), "heavy");
  assert.equal(H.classifyHitFeedback({ damage: 24, isHeavyAttack: true }), "heavy");
  assert.equal(H.classifyHitFeedback({ damage: 24, isRiposte: true }), "heavy");
  assert.equal(H.classifyHitFeedback({ damage: 24, isCharged: true }), "heavy");
  assert.equal(H.classifyHitFeedback({ damage: 8, isCrit: true }), "heavy", "暴击重击优先于擦中");
  assert.equal(H.classifyHitFeedback({ damage: 24, explicitTier: "graze" }), "graze");
  assert.equal(H.classifyHitFeedback({ damage: 24, explicitTier: "bad" }), "solid");
  assert.equal(H.classifyHitFeedback({ hpBefore: 100, hpAfter: 76, maxHp: 100, damage: 24, isCrit: false }), "solid");
  assert.equal(H.classifyHitFeedback({ hpBefore: 0, hpAfter: 0, damage: 0 }), "graze");
  const sum = H.summarizeHitFeedbackLog([{ tier: "graze" }, { tier: "solid" }, { tier: "solid" }, { tier: "kill" }]);
  assert.deepEqual(sum, { total: 4, counts: { graze: 1, solid: 2, heavy: 0, kill: 1 } });
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14661 + Math.floor(Math.random() * 20));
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
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_HIT_FEEDBACK__ && window.__STARBLADE_HUB__ && window.__STARBLADE_INPUT_LATENCY__ && window.__STARBLADE_JUKEBOX__, null, { timeout: 15000 });
  await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    g.audio.muted = true;
    g.startRun(false);
    g.enemies.length = 0; g.bullets.length = 0; g.barrels.length = 0; g.mines.length = 0; g.waveDelay = 999;
    g.vfx.quality = "high";
    await new Promise(r => setTimeout(r, 140));
  });

  const result = await page.evaluate(async () => {
    const g = window.__STARBLADE__, m = window.__STARBLADE_HIT_FEEDBACK__;
    const { createEnemy } = await import("/src/enemies.js");
    const table = m.getTable();
    const p = g.player;
    const mkEnemy = (opts = {}) => {
      const e = createEnemy("rusher", p.x + 70, p.y, 8);
      e.x = p.x + 70; e.y = p.y; e.knockImmune = true;
      e.hp = e.maxHp = opts.hp ?? 600;
      if (opts.boss) { e.isBoss = true; e.type = "boss"; e.name = "测试巨像"; }
      g.enemies = [e];
      return e;
    };
    const reset = () => {
      g.hitstop = 0; g.bullets.length = 0; g.mines.length = 0; g.waveDelay = 999;
      g.vfx.particles.length = 0; g.vfx.shakeMag = 0; g.vfx.deaths.length = 0; g.vfx.impacts.length = 0; g.vfx.texts.length = 0;
      g.audio.weaponSoundLog.length = 0;
      m.resetLog();
    };
    const snap = (label, enemy) => {
      const d = m.getDiagnostics();
      return {
        label, diag: d,
        feedback: d.lastFeedback, action: d.lastAction,
        hitstop: g.hitstop, shakeMag: +g.vfx.shakeMag.toFixed(3), particles: g.vfx.particles.length,
        enemyHp: enemy?.hp, enemyAlive: enemy ? g.enemies.includes(enemy) : null,
        audio: d.audioLog.slice(), hitLogLen: d.hitLog.length,
        counts: d.counts,
      };
    };
    const trials = {};
    // 擦中：低伤害 8，非暴击
    let e = mkEnemy(); reset();
    g.damageEnemy(e, 8, false, 0, 0);
    trials.graze = snap("graze", e);
    // 实中：普通伤害 24，非暴击
    e = mkEnemy(); reset();
    g.damageEnemy(e, 24, false, 0, 0);
    trials.solid = snap("solid", e);
    // 重击（直伤 70）：无 slash 上下文也按伤害阈值归重击
    e = mkEnemy(); reset();
    g.damageEnemy(e, 70, false, 0, 0);
    trials.heavyDirect = snap("heavyDirect", e);
    // 重击（真实重斩 slash 上下文）：太刀第三段
    e = mkEnemy({ hp: 600 }); reset();
    p.aimAngle = 0; p.slashCd = 0; p.comboReset = 1; p.comboStep = 2;
    g.mouseX = g.viewW * 0.5; g.mouseY = g.viewH * 0.5;
    const slashOk = g._trySlash();
    trials.heavySlash = { ...snap("heavySlash", e), slashOk, slashHitstop: g.hitstop, slashComboStep: p.comboStep };
    // 击杀：致死伤害
    e = mkEnemy({ hp: 10 }); reset();
    g.damageEnemy(e, 9999, false, 0, 0);
    trials.kill = snap("kill", e);
    // Boss 击杀：保留 .14 / 28 档
    e = mkEnemy({ hp: 10, boss: true }); reset();
    g.damageEnemy(e, 9999, false, 0, 0);
    trials.bossKill = snap("bossKill", e);
    // 未命中重挥：不产生命中记录，且原挥击震屏被回放，不影响未命中手感
    reset();
    g.enemies = [];
    p.aimAngle = 0; p.slashCd = 0; p.comboReset = 1; p.comboStep = 2;
    g._trySlash();
    trials.miss = { diag: m.getDiagnostics(), hitstop: g.hitstop, shakeMag: +g.vfx.shakeMag.toFixed(3), particles: g.vfx.particles.length };
    return { table, tableFrozen: Object.isFrozen(table), tableText: m.formatTable(), trials };
  });

  const ex = result.trials;
  const expectCfg = k => H.resolveHitFeedback(k);
  // 擦中
  for (const [key, tier, boss] of [["graze", "graze"], ["solid", "solid"], ["heavyDirect", "heavy"], ["heavySlash", "heavy"], ["kill", "kill"], ["bossKill", "kill"]]) {
    const t = ex[key];
    const cfg = H.resolveHitFeedback(tier, { isBoss: key === "bossKill" });
    assert.equal(t.feedback.tier, tier, `${key} 分档应为 ${tier}，实际 ${t.feedback.tier}`);
    assert.equal(t.feedback.label, H.HIT_FEEDBACK_TABLE[tier].label);
    assert.equal(t.action.strongestTier, tier);
    assert.ok(Math.abs(t.action.appliedHitstop - cfg.hitstop) < 1e-6, `${key} 顿帧应等于表值 ${cfg.hitstop}：${t.action.appliedHitstop}`);
    assert.ok(Math.abs(t.action.appliedShake - cfg.shake) < 1e-6, `${key} 震屏应等于表值 ${cfg.shake}：${t.action.appliedShake}`);
    assert.ok(Math.abs(t.hitstop - cfg.hitstop) < 1e-6, `${key} 实际游戏顿帧应为 ${cfg.hitstop}：${t.hitstop}`);
    assert.ok(t.shakeMag > 0, `${key} 实际震屏应生效`);
    assert.equal(t.feedback.config.hitstop, cfg.hitstop); assert.equal(t.feedback.config.shake, cfg.shake);
    assert.equal(t.feedback.config.volume, cfg.volume); assert.equal(t.feedback.config.sparks, cfg.sparks);
    assert.ok(t.feedback.applied.sparks <= cfg.sparks && t.feedback.applied.sparks >= Math.floor(cfg.sparks / 3), `${key} 火花数：表里 ${cfg.sparks}，冒了 ${t.feedback.applied.sparks}`); // 平时只冒六成，场上多了更少（src/vfx.js）
    assert.equal(t.feedback.applied.volume, cfg.volume, `${key} 音量应等于表值`);
    const hitAudio = t.audio.find(a => a.kind === "hit" && a.tier === tier);
    assert.ok(hitAudio, `${key} 应记录命中音效`);
    assert.equal(hitAudio.volume, cfg.volume);
    assert.equal(hitAudio.volumeScale, cfg.volume);
    assert.ok(Math.abs(hitAudio.gain / hitAudio.baseGain - cfg.volume) < 0.02, `${key} 命中音量增益应按表缩放：${hitAudio.gain}/${hitAudio.baseGain}`);
  }
  // 四档实际数值互不相同且递增（表→真实生效）
  const order = ["graze", "solid", "heavySlash", "kill"];
  const vals = key => ({ hitstop: ex[key].hitstop, shake: ex[key].action.appliedShake, volume: ex[key].feedback.applied.volume, sparks: ex[key].feedback.applied.sparks, shakeMag: ex[key].shakeMag });
  const arr = order.map(vals);
  for (let i = 1; i < arr.length; i++) {
    for (const k of ["hitstop", "shake", "volume", "sparks", "shakeMag"]) {
      assert.ok(arr[i][k] > arr[i - 1][k], `${k} 实际反馈应随档位递增：${order[i - 1]} ${arr[i - 1][k]} → ${order[i]} ${arr[i][k]}`);
    }
  }
  // 具体断言
  const { graze, solid, heavyDirect } = ex; // 表里是 4、9、20 粒，实际冒六成左右；越重的一下还是冒得越多
  assert.ok(graze.particles >= 1 && solid.particles > graze.particles && heavyDirect.particles > solid.particles, `越重火花越多：${[graze, solid, heavyDirect].map(o => o.particles)}`);
  assert.ok(graze.particles <= 4 && solid.particles <= 9 && heavyDirect.particles <= 20);
  assert.ok(ex.kill.particles >= 28, "击杀至少溅出 28 粒命中火花（另有碎裂残片）");
  assert.equal(ex.kill.enemyAlive, false); assert.equal(ex.kill.hitLogLen, 1, "击杀伤害不应重复记两条命中");
  assert.equal(ex.kill.counts.kill, 1);
  assert.equal(ex.heavySlash.slashOk, true, "真实重斩应命中");
  assert.equal(ex.heavySlash.feedback.isHeavyAttack, true); assert.equal(ex.heavySlash.feedback.source, "slash");
  assert.equal(ex.heavySlash.action.kind, "slash");
  assert.equal(ex.kill.feedback.isKill, true); assert.equal(ex.kill.enemyAlive, false);
  const killAudio = ex.kill.audio.find(a => a.kind === "kill");
  assert.ok(killAudio, "击杀应记录击杀音效"); assert.equal(killAudio.volume, 1); assert.equal(killAudio.lastKillInfo.volume, 1); assert.equal(killAudio.lastKillInfo.isBoss, false);
  assert.equal(ex.kill.hitLogLen, 1);
  assert.equal(ex.bossKill.feedback.tier, "kill"); assert.equal(ex.bossKill.action.bossKill, true);
  assert.ok(Math.abs(ex.bossKill.action.appliedHitstop - 0.14) < 1e-6, "Boss 击杀顿帧应保留 0.14s");
  assert.ok(Math.abs(ex.bossKill.action.appliedShake - 28) < 1e-6, "Boss 击杀震屏应保留 28");
  assert.ok(ex.bossKill.shakeMag >= 34 - 1e-6);
  assert.ok(ex.bossKill.feedback.applied.sparks >= 14 && ex.bossKill.feedback.applied.sparks <= 28); // 表里 28 粒，实际六成左右
  const bossKillAudio = ex.bossKill.audio.find(a => a.kind === "kill");
  assert.ok(bossKillAudio && bossKillAudio.lastKillInfo.isBoss === true && bossKillAudio.volume === 1);
  // 未命中不产生命中记录且回放原震屏
  assert.equal(ex.miss.diag.totalHits, 0); assert.equal(ex.miss.diag.lastFeedback, null);
  assert.equal(ex.miss.particles, 0);
  assert.ok(ex.miss.shakeMag > 0 || ex.miss.diag.lastAction || ex.miss.diag.actionLog.length === 0, "未命中不应伪装成命中反馈");
  // 诊断/表可调
  assert.equal(result.tableFrozen, true);
  assert.ok(result.tableText.includes("擦中(GRAZE)") && result.tableText.includes("击杀(KILL)"));
  const diag = ex.kill.diag;
  assert.equal(diag.order.length, 4); assert.equal(diag.hooked.trySlash && diag.hooked.damageEnemy && diag.hooked.killEnemy && diag.hooked.addShake && diag.hooked.spawnSparks && diag.hooked.playHit && diag.hooked.playKill, true);
  assert.equal(result.table.graze.hitstop, 0.012); assert.equal(result.table.solid.sparks, 9); assert.equal(result.table.heavy.volume, 0.92); assert.equal(result.table.kill.shake, 18);

  // 中枢工具页展示同一张调参表
  const hubTable = await page.evaluate(async () => {
    const hub = window.__STARBLADE_HUB__;
    hub.activeTab = "bestiary"; hub.toggle(true);
    await new Promise(r => setTimeout(r, 90));
    const el = document.getElementById("sbx-hitfb-table");
    const rows = [...(el?.querySelectorAll("[data-hitfb-row]") || [])].map(r => ({ tier: r.dataset.hitfbRow, text: r.textContent.replace(/\s+/g, " ").trim() }));
    hub.toggle(false);
    return { exists: !!el, rows, text: el?.textContent.replace(/\s+/g, " ").trim() || "" };
  });
  assert.equal(hubTable.exists, true, "中枢工具页缺少命中四档反馈总表");
  assert.deepEqual(hubTable.rows.map(r => r.tier), ["graze", "solid", "heavy", "kill"]);
  assert.ok(hubTable.rows[0].text.includes("擦中") && hubTable.rows[0].text.includes("12 毫秒") && hubTable.rows[0].text.includes("2") && hubTable.rows[0].text.includes("0.52") && hubTable.rows[0].text.includes("4"));
  assert.ok(hubTable.rows[2].text.includes("重击") && hubTable.rows[2].text.includes("72 毫秒") && hubTable.rows[2].text.includes("13") && hubTable.rows[2].text.includes("0.92") && hubTable.rows[2].text.includes("20"));
  assert.ok(hubTable.rows[3].text.includes("击杀") && hubTable.rows[3].text.includes("96 毫秒") && hubTable.rows[3].text.includes("18") && hubTable.rows[3].text.includes("28"));
  assert.ok(hubTable.text.includes("HIT_FEEDBACK_TABLE") && /0\.14 ?(s|秒)/.test(hubTable.text));
  await page.waitForTimeout(120);
  // 页面布局（无新增 DOM 溢出）与错误
  const layout = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout.sw <= layout.iw && layout.sh <= layout.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(100);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    table: Object.fromEntries(H.HIT_FEEDBACK_ORDER.map(k => [k, { label: H.HIT_FEEDBACK_TABLE[k].label, hitstop: H.HIT_FEEDBACK_TABLE[k].hitstop, shake: H.HIT_FEEDBACK_TABLE[k].shake, volume: H.HIT_FEEDBACK_TABLE[k].volume, sparks: H.HIT_FEEDBACK_TABLE[k].sparks, color: H.HIT_FEEDBACK_TABLE[k].color }])),
    rules: H.HIT_FEEDBACK_RULES,
    tableText: result.tableText,
    previews: Object.fromEntries(Object.entries(ex).map(([k, v]) => [k, v.feedback ? {
      tier: v.feedback.tier, label: v.feedback.label, damage: v.feedback.damage, isKill: v.feedback.isKill, isCrit: v.feedback.isCrit,
      config: v.feedback.config, applied: v.feedback.applied, actionKind: v.action?.kind || null, appliedHitstop: v.action?.appliedHitstop ?? v.hitstop, appliedShake: v.action?.appliedShake ?? null,
      gameHitstop: v.hitstop, shakeMag: v.shakeMag, particles: v.particles, audio: v.audio.map(a => ({ kind: a.kind, tier: a.tier, volume: a.volume, gain: a.gain, baseGain: a.baseGain, volumeScale: a.volumeScale, boss: a.lastKillInfo?.isBoss ?? null })),
    } : { totalHits: v.diag.totalHits, shakeMag: v.shakeMag, particles: v.particles }])),
    hubTable: { exists: hubTable.exists, rows: hubTable.rows.map(r => ({ tier: r.tier, text: r.text })) },
    layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0022 命中四档反馈检查通过");
} finally {
  await browser?.close();
  server.kill();
}
