// V0116 冰弦弓基础检查：左键拉弓、弦越满箭越快/伤害越高、拉满瞬间松手完美箭伤害翻倍并穿透。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-bow.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const root = new URL("../", import.meta.url).pathname;
const { WEAPONS, getWeapon } = await import("../src/weapons.js");
const { registry } = await import("../src/registry.js");
const B = await import("../src/content/bow.js");
const { WEAPON_MOTION } = await import("../src/world/hero-anim.js");
const { WEAPON_TREES } = await import("../src/world/move-tree.js");
const { WEAPON_DOJO_STEPS } = await import("../src/weapon-dojo.js");
const { ICONS } = await import("../src/icons.js");
const AW = await import("../src/audio-weapons.js");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "assets/portraits/manifest.json"), "utf8"));

assert.ok(WEAPONS.some(w => w.id === "bow"), "兵器列表里没有冰弦弓");
assert.equal(getWeapon("bow").name, "冰弦弓");
assert.equal(registry.weapons.get("bow"), B.bow);
assert.equal(B.bow.style, "bow");
assert.equal(B.bow.chargePrimary, true);
assert.equal(B.bow.icon, "bow");
assert.ok(ICONS.bow, "冰弦弓缺少专属矢量图标");
assert.equal(B.BOW_DRAW_TIME, 0.8);
assert.equal(B.BOW_PERFECT_WINDOW, 0.22);
assert.equal(B.BOW_PERFECT_DAMAGE_MULT, 2);
assert.equal(B.BOW_MIN_SPEED, 520);
assert.equal(B.BOW_MAX_SPEED, 1080);
assert.ok(WEAPON_MOTION.bow && new Set(WEAPONS.map(w => { const m = WEAPON_MOTION[w.id]; return m ? `${m.idle}/${m.swing}/${m.dash}` : ""; })).size === WEAPON_IDS.length, "有兵器的动作参数和别的重了");
assert.equal((WEAPON_TREES.bow || []).length, 6, "冰弦弓招式树应有六节点");
assert.equal((WEAPON_DOJO_STEPS.bow || []).length, 5, "冰弦弓道场应有五步");
assert.ok(AW.WEAPON_STYLES.includes("bow"), "冰弦弓缺少兵器音色");
assert.equal(AW.WEAPON_STYLE_NAMES.bow, "冰弦弓");
const bowPresets = new Set(AW.WEAPON_STYLES.flatMap(s => AW.SFX_CATEGORIES.map(c => JSON.stringify(AW.getWeaponPreset(s, c)))));
assert.equal(bowPresets.size, AW.WEAPON_STYLES.length * AW.SFX_CATEGORIES.length, "有两套兵器音色一样");
const bowHeroFiles = Object.keys(manifest.heroes).filter(k => k.includes("-bow-"));
assert.equal(bowHeroFiles.length, 24, "冰弦弓应生成 3 角色 × 8 涂装共 24 张立绘");

// 纯蓄力函数：弦越满越快、伤害越高；拉满瞬间完美伤害翻倍并穿透
const early = B.evaluateBowDraw(0.2), mid = B.evaluateBowDraw(0.5), full = B.evaluateBowDraw(0.8), late = B.evaluateBowDraw(1.2);
assert.equal(early.perfect, false); assert.equal(full.perfect, true); assert.equal(late.perfect, false);
assert.ok(early.speed < mid.speed && mid.speed < late.speed && full.speed > late.speed, "弦越满箭越快未成立");
assert.ok(early.damageMult < mid.damageMult && mid.damageMult < late.damageMult, "弦越满伤害越高未成立");
assert.equal(full.ratio, 1); assert.equal(full.damageMult, 2, "完美箭伤害应翻倍");
assert.equal(late.damageMult, 1, "超时松手应只有满弦基础伤害");
assert.equal(full.pierce, true); assert.equal(late.pierce, false);
assert.equal(B.evaluateBowDraw(0.8 + 0.22).perfect, true, "完美窗口末端应仍算完美");
assert.equal(B.evaluateBowDraw(0.8 + 0.23).perfect, false);
assert.equal(B.evaluateBowDraw(0.79).perfect, false);

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14721 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(350);
  // 1) 工坊可选与立绘
  await page.click("#btn-armory");
  await page.waitForTimeout(160);
  const picker = await page.evaluate(() => ({ count: document.querySelectorAll("#weapon-picker [data-weapon]").length, hasBow: !!document.querySelector('#weapon-picker [data-weapon="bow"]') }));
  assert.equal(picker.count, WEAPON_IDS.length, "工坊兵器选择器少了兵器");
  assert.equal(picker.hasBow, true, "工坊缺少冰弦弓选项");
  await page.click('#weapon-picker [data-weapon="bow"]');
  await page.waitForFunction(() => { const im = document.getElementById("armory-hero-img"); return im && im.getAttribute("src")?.includes("-bow-") && im.complete && im.naturalWidth > 0; }, null, { timeout: 5000 });
  const portrait = await page.evaluate(() => ({ src: document.getElementById("armory-hero-img")?.getAttribute("src"), sub: document.getElementById("armory-hero-sub")?.textContent }));
  assert.ok(portrait.src.includes("hero-kage-bow-kage_cyan.png"), `冰弦弓立绘路径异常：${portrait.src}`);
  assert.ok(portrait.sub.includes("冰弦弓"));
  await page.click("#btn-armory-close");

  // 2) 战斗内真实按住左键拉弓/松手，以及蓄力、完美、穿透对比
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const mod = await import("/src/content/bow.js");
    const bow = mod.bow, evalDraw = mod.evaluateBowDraw;
    const { createEnemy } = await import("/src/enemies.js");
    const { droneStore } = await import("/src/companion.js");
    droneStore.equip("none");
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const waitFor = async (pred, max = 2000) => { const t0 = Date.now(); while (!pred() && Date.now() - t0 < max) await sleep(20); return pred(); };
    g.selectWeapon("bow");
    g.startRun(true);
    g.enemies = []; g.bullets = []; g.pillars = [];
    const p = g.player;
    p.invuln = 1e9; p.x = g.arenaW * 0.35; p.y = g.arenaH * 0.5; p.aimAngle = 0; p.critChance = 0; p.dmgMult = 1;
    bow.update(g, 0);
    const out = { audioStyle: () => g.audio.weaponSoundLog.filter(e => e.style === "bow").length };
    // 2.1 真实鼠标按住拉弓 -> 期间不触发近战斩击
    const slashes = []; const offSlash = g.events.on("slash", ({ weapon }) => { if (weapon.id === "bow") slashes.push(1); });
    const rect = g.canvas.getBoundingClientRect();
    g.audio.weaponSoundLog.length = 0;
    g.canvas.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: rect.left + 800, clientY: rect.top + 360, bubbles: true }));
    const holdStarted = { lmbDown: g.lmbDown, drawing: !!p.bowState.drawing, drawTime0: p.bowState.drawTime };
    await sleep(200);
    const holding = { drawing: !!p.bowState.drawing, drawTime: p.bowState.drawTime, slashes: slashes.length };
    g._render();
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0, bubbles: true }));
    const earlyReal = g.lastBowShot ? { perfect: g.lastBowShot.perfect, ratio: g.lastBowShot.ratio, drawTime: g.lastBowShot.drawTime, damage: g.lastBowShot.damage, speed: g.lastBowShot.speed, pierce: g.lastBowShot.pierce, drawingAfter: !!p.bowState.drawing } : null;
    out.realEarly = { holdStarted, holding, shot: earlyReal, shots: p.bowState.shots, audio: out.audioStyle() };
    offSlash();
    // 2.2 真实按住直到拉满瞬间松手 -> 完美箭
    g.bullets = [];
    const rect2 = g.canvas.getBoundingClientRect();
    const perfectEvents = []; let perfectBonusEvents = 0;
    const offP = g.events.on("bow:shot", d => { if (d.shot?.perfect) perfectEvents.push({ damage: d.shot.damage, speed: d.shot.speed, pierce: d.shot.pierce }); });
    const offP2 = g.events.on("bow:perfect", () => perfectBonusEvents++);
    g.canvas.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: rect2.left + 800, clientY: rect2.top + 360, bubbles: true }));
    let polled = 0;
    while (p.bowState.drawing && p.bowState.drawTime < 0.82 && polled++ < 600) await sleep(8);
    const releaseDrawTime = p.bowState.drawTime;
    window.dispatchEvent(new MouseEvent("mouseup", { button: 0, bubbles: true }));
    offP(); offP2();
    const perf = g.lastBowShot;
    out.realPerfect = {
      polled, releaseDrawTime: +releaseDrawTime.toFixed(3),
      shot: perf ? { perfect: perf.perfect, drawTime: perf.drawTime, damage: perf.damage, damageMult: perf.damageMult, speed: perf.speed, pierce: perf.pierce } : null,
      perfectEvents: perfectEvents.length, perfectBonusEvents,
      shots: p.bowState.shots, perfectShots: p.bowState.perfectShots, shotLog: p.bowState.shotLog.length,
    };

    // 2.3 确定性蓄力对比：弦越满越快/越高、完美翻倍+穿透、超时满弦不穿透
    p.aimAngle = 0; p.dmgMult = 1; g.enemies = []; g.bullets = [];
    const fire = (drawTime, opts = {}) => {
      p.aimAngle = 0;
      g.weapon.onPrimaryDown(g);
      p.bowState.drawTime = drawTime;
      g.lmbDown = false; g.mouseDown = false;
      return opts.cancel ? g.weapon.onPrimaryCancel(g) : g.weapon.onPrimaryUp(g);
    };
    const snap = s => s ? { drawTime: s.drawTime, ratio: s.ratio, perfect: s.perfect, pierce: s.pierce, speed: s.speed, damage: s.damage, damageMult: s.damageMult, damageMultBase: evalDraw(s.drawTime).damageMult } : null;
    const sLow = fire(0.15);
    const sMid = fire(0.40);
    const sFullPerfect = fire(0.80);
    const sOver = fire(1.25);
    g.bullets = [];
    out.scale = { low: snap(sLow), mid: snap(sMid), perfect: snap(sFullPerfect), over: snap(sOver), lowArrow: { pierce: !!sLow?.arrow?.pierce, speed: Math.hypot(sLow?.arrow?.vx || 0, sLow?.arrow?.vy || 0) } };
    // 测试取消拉弓不发射
    const shotsBeforeCancel = p.bowState.shots;
    const cancelRes = fire(0.3, { cancel: true });
    out.cancel = { res: cancelRes, drawing: !!p.bowState.drawing, shotsDelta: p.bowState.shots - shotsBeforeCancel };

    // 2.4 真实伤害实测：满弦普通箭 vs 完美箭（同一木桩）
    const mk = (x, y) => { const e = createEnemy("rusher", x, y, 1, {}); e.hp = e.maxHp = 20000; e.speed = 0; e.knockImmune = true; e.armor = false; return e; };
    const hitOnce = async drawTime => {
      g.bullets = []; g.enemies = [mk(p.x + 170, p.y)];
      const e = g.enemies[0]; const hp0 = e.hp;
      const shot = fire(drawTime);
      await waitFor(() => !g.bullets.includes(shot.arrow) || shot.arrow.hitSet.size >= 1, 1500);
      return { delta: hp0 - e.hp, shotDamage: shot.damage, hitSet: shot.arrow.hitSet.size, speed: shot.speed, perfect: shot.perfect, pierce: shot.pierce };
    };
    const normalHit = await hitOnce(1.25);
    const perfectHit = await hitOnce(0.85);
    out.damage = { normalHit, perfectHit };

    // 2.5 穿透实测：完美箭命中一列 2 敌；超时满弦箭只命中第 1 个
    const lineSetup = () => {
      g.bullets = [];
      const e1 = mk(p.x + 145, p.y), e2 = mk(p.x + 265, p.y);
      g.enemies = [e1, e2];
      return [e1, e2];
    };
    const [q1, q2] = lineSetup();
    const pShot = fire(0.85);
    await waitFor(() => pShot.arrow.hitSet.size >= 2, 1800);
    out.piercePerfect = { hp1: q1.hp, hp2: q2.hp, hitSet: pShot.arrow.hitSet.size, pierce: pShot.pierce, arrowPierce: !!pShot.arrow.pierce, dmg: pShot.damage };
    const [n1, n2] = lineSetup();
    const nShot = fire(1.25);
    await waitFor(() => nShot.arrow.hitSet.size >= 1 && !g.bullets.includes(nShot.arrow), 1500);
    await sleep(120);
    out.pierceNormal = { hp1: n1.hp, hp2: n2.hp, hitSet: nShot.arrow.hitSet.size, pierce: nShot.pierce, arrowPierce: !!nShot.arrow.pierce, dmg: nShot.damage };

    // 2.6 渲染与状态记录
    fire(0.4);
    g.enemies = []; g.bullets = [];
    p.aimAngle = 0;
    g.weapon.onPrimaryDown(g);
    p.bowState.drawTime = 0.45;
    g._render();
    const renderWhileDrawing = !!p.bowState.drawing;
    g.weapon.onPrimaryCancel(g);
    out.audioStyleLogs = out.audioStyle();
    out.state = { drawing: !!p.bowState.drawing, shots: p.bowState.shots, perfectShots: p.bowState.perfectShots, shotLog: p.bowState.shotLog.length };
    out.renderWhileDrawing = renderWhileDrawing;
    return out;
  });

  assert.equal(r.realEarly.holdStarted.lmbDown, true);
  assert.equal(r.realEarly.holdStarted.drawing, true, "鼠标按下未开始拉弓");
  assert.equal(r.realEarly.holding.drawing, true, "按住左键时拉弓状态丢失");
  assert.ok(r.realEarly.holding.drawTime > 0.05, `按住左键蓄力未增长：${r.realEarly.holding.drawTime}`);
  assert.equal(r.realEarly.holding.slashes, 0, "冰弦弓按住左键不应触发近战斩击");
  assert.ok(r.realEarly.shot, "松开左键未射出冰弦箭");
  assert.equal(r.realEarly.shot.perfect, false, "未拉满提前松手不应是完美箭");
  assert.equal(r.realEarly.shot.pierce, false);
  assert.equal(r.realEarly.shot.drawingAfter, false, "松手后拉弓状态未清");
  assert.equal(r.realEarly.shots, 1);
  assert.ok(r.realEarly.audio > 0, "冰弦弓射击未使用 bow 音色");
  assert.equal(r.realPerfect.shot?.perfect, true, `真实拉满瞬间松手未触发完美箭：${JSON.stringify(r.realPerfect)}`);
  assert.ok(r.realPerfect.shot.damageMult === 2, "完美箭伤害倍率应为 2");
  assert.equal(r.realPerfect.shot.pierce, true);
  assert.equal(r.realPerfect.perfectEvents, 1, "完美箭未派发 bow:shot 事件");
  assert.equal(r.realPerfect.perfectBonusEvents, 1, "完美箭未派发 bow:perfect 事件");
  assert.equal(r.realPerfect.perfectShots, 1);
  assert.ok(r.realPerfect.shotLog >= 2);

  assert.ok(r.scale.low.speed < r.scale.mid.speed && r.scale.mid.speed < r.scale.perfect.speed, `蓄力越满箭越快未成立：${JSON.stringify(r.scale)}`);
  assert.ok(r.scale.low.speed < r.scale.over.speed, "满弦箭应快于半蓄箭");
  assert.ok(r.scale.low.damage < r.scale.mid.damage && r.scale.mid.damage < r.scale.perfect.damage, "蓄力越满伤害越高未成立");
  assert.equal(r.scale.low.perfect, false); assert.equal(r.scale.mid.perfect, false);
  assert.equal(r.scale.perfect.perfect, true); assert.equal(r.scale.perfect.pierce, true);
  assert.equal(r.scale.perfect.damageMult, 2);
  assert.equal(r.scale.over.perfect, false, "超过完美窗口松手不应是完美箭");
  assert.equal(r.scale.over.pierce, false, "非完美箭不应穿透");
  assert.equal(r.scale.over.damageMult, 1);
  assert.equal(r.scale.perfect.damage, r.scale.over.damage * 2, `完美箭伤害应为满弦普通箭 2 倍：${r.scale.perfect.damage} vs ${r.scale.over.damage}`);
  assert.equal(r.scale.over.pierce, false);
  assert.equal(r.cancel.res, undefined, "取消拉弓不应发射");
  assert.equal(r.cancel.drawing, false, "取消拉弓应清理状态");
  assert.equal(r.cancel.shotsDelta, 0);

  assert.ok(r.damage.normalHit.delta > 0 && r.damage.perfectHit.delta > 0, `箭矢未命中真实伤害：${JSON.stringify(r.damage)}`);
  assert.equal(r.damage.perfectHit.perfect, true);
  assert.equal(r.damage.perfectHit.delta, r.damage.normalHit.delta * 2, `完美箭实战伤害未翻倍：普通 ${r.damage.normalHit.delta} / 完美 ${r.damage.perfectHit.delta}`);

  assert.equal(r.piercePerfect.pierce, true); assert.equal(r.piercePerfect.arrowPierce, true);
  assert.ok(r.piercePerfect.hitSet >= 2, `完美箭未穿透两个敌人：${JSON.stringify(r.piercePerfect)}`);
  assert.ok(r.piercePerfect.hp1 < 20000 && r.piercePerfect.hp2 < 20000, "完美箭未同时伤害一列两敌");
  assert.equal(r.piercePerfect.hp2, 20000 - r.piercePerfect.dmg, "穿透第二敌伤害异常");
  assert.equal(r.pierceNormal.pierce, false); assert.equal(r.pierceNormal.arrowPierce, false);
  assert.equal(r.pierceNormal.hitSet, 1);
  assert.equal(r.pierceNormal.hp1, 20000 - r.pierceNormal.dmg, "普通箭第一敌伤害异常");
  assert.equal(r.pierceNormal.hp2, 20000, "普通箭不应穿透伤害第二敌");
  assert.ok(r.renderWhileDrawing, "拉弓时渲染状态缺失");
  assert.ok(r.audioStyleLogs >= 5, `bow 专属音色记录不足：${r.audioStyleLogs}`);
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    bow: { id: B.bow.id, name: B.bow.name, portraits: bowHeroFiles.length, presets: bowPresets.size, dojoSteps: 5, tree: 6 },
    realInput: r.realEarly,
    realPerfect: r.realPerfect,
    scale: { low: r.scale.low, mid: r.scale.mid, perfect: r.scale.perfect, over: r.scale.over },
    damage: r.damage,
    pierce: { perfect: r.piercePerfect, normal: r.pierceNormal },
    state: r.state,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0116 冰弦弓基础检查通过");
} finally {
  await browser?.close();
  server.kill();
}
