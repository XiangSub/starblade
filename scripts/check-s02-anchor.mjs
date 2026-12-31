// V0111 霜鲸锚基础检查：新兵器入册/可选、三段链锚（抡/甩/砸）、链越长伤害越高、蓄链、音色/立绘/动作/教学覆盖。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-anchor.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const root = new URL("../", import.meta.url).pathname;
const { WEAPONS, getWeapon } = await import("../src/weapons.js");
const { registry, unit } = await import("../src/registry.js");
const { anchor, getAnchorState } = await import("../src/content/anchor.js");
const { WEAPON_MOTION } = await import("../src/world/hero-anim.js");
const { WEAPON_TREES } = await import("../src/world/move-tree.js");
const { WEAPON_DOJO_STEPS } = await import("../src/weapon-dojo.js");
const AW = await import("../src/audio-weapons.js");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "assets/portraits/manifest.json"), "utf8"));
assert.equal(getWeapon("anchor").id, "anchor");
assert.equal(WEAPONS[6].id, "anchor", "霜鲸锚应在第七位、冰弦弓之前");
assert.equal(WEAPONS[7].id, "bow");
assert.equal(anchor.comboLen, 3, "霜鲸锚应为三段连招");
assert.equal(anchor.style, "anchor");
assert.equal(registry.weapons.get("anchor"), anchor);
assert.equal(unit("anchor"), undefined, "霜鲸锚不应误注册为敌人");
assert.ok(WEAPON_MOTION.anchor, "霜鲸锚缺少主角运动参数");
const { ICONS } = await import("../src/icons.js");
assert.equal(anchor.icon, "anchor"); assert.ok(ICONS.anchor, "霜鲸锚缺少专属矢量图标");
assert.ok(new Set(WEAPONS.map(w => { const m = WEAPON_MOTION[w.id]; return m ? `${m.swing}/${m.dash}/${m.idle}` : ""; })).size === WEAPON_IDS.length, "有兵器的动作参数和别的重了");
assert.equal((WEAPON_TREES.anchor || []).length, 6, "霜鲸锚招式树应有六节点");
assert.equal((WEAPON_DOJO_STEPS.anchor || []).length, 5, "霜鲸锚道场应有五步");
assert.ok(AW.WEAPON_STYLES.includes("anchor"), "霜鲸锚缺少兵器音色");
assert.equal(AW.getWeaponPreset("anchor", "miss").f0, 175);
const anchorHeroFiles = Object.keys(manifest.heroes).filter(id => id.includes("-anchor-"));
assert.equal(anchorHeroFiles.length, 24, "霜鲸锚 × 3 角色 × 8 涂装应有 24 张独立立绘");

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14791 + Math.floor(Math.random() * 20));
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
  // 工坊兵器选择器与立绘
  await page.click("#btn-armory");
  await page.waitForTimeout(200);
  const picker = await page.evaluate(() => ({
    count: document.querySelectorAll("#weapon-picker [data-weapon]").length,
    hasAnchor: !!document.querySelector('#weapon-picker [data-weapon="anchor"]'),
  }));
  assert.equal(picker.count, WEAPON_IDS.length, "工坊兵器选择器少了兵器");
  assert.equal(picker.hasAnchor, true, "工坊缺少霜鲸锚选项");
  await page.click('#weapon-picker [data-weapon="anchor"]');
  await page.waitForFunction(() => { const im = document.getElementById("armory-hero-img"); return im && im.getAttribute("src")?.includes("-anchor-") && im.complete && im.naturalWidth > 0; }, null, { timeout: 5000 });
  const portrait = await page.evaluate(() => {
    const im = document.getElementById("armory-hero-img");
    return { src: im?.getAttribute("src"), complete: im?.complete, w: im?.naturalWidth, alt: im?.alt, sub: document.getElementById("armory-hero-sub")?.textContent };
  });
  assert.ok(portrait.src.includes("hero-kage-anchor-kage_cyan.png") && portrait.w > 0, `霜鲸锚立绘未加载：${JSON.stringify(portrait)}`);
  assert.ok(portrait.sub.includes("霜鲸锚"));
  await page.click("#btn-armory-close");

  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const { WEAPONS: WS } = await import("/src/weapons.js");
    const { anchor: adef } = await import("/src/content/anchor.js");
    const { createEnemy } = await import("/src/enemies.js");
    g.selectWeapon("anchor");
    g.startRun(true);
    g.enemies = []; g.bullets = [];
    const p = g.player;
    p.invuln = 1e9; p.aimAngle = 0; p.critChance = 0; p.dmgMult = 1; p.slashCd = 0;
    p.x = g.arenaW * 0.35; p.y = g.arenaH * 0.5;
    adef.update(g, 0);
    g.audio.muted = false;
    const slashes = [];
    const offSlash = g.events.on("slash", ({ weapon, attack, radius }) => slashes.push({ weapon: weapon.id, step: attack.step, isHeavy: attack.isHeavy, chainLen: attack.anchorChainLen, rangeMult: +attack.rangeMult.toFixed(3), damageMult: +attack.damageMult.toFixed(3), radius: +radius.toFixed(1) }));
    const dummy = createEnemy("rusher", p.x + 60, p.y, 1, {});
    dummy.hp = dummy.maxHp = 999999; dummy.armor = false; dummy.knockImmune = true; dummy.speed = 0;
    g.enemies = [dummy];
    const hits = [];
    const doSlash = () => {
      dummy.x = p.x + 60; dummy.y = p.y; dummy.vx = dummy.vy = 0;
      p.slashCd = 0;
      const before = dummy.hp;
      g._trySlash();
      hits.push(before - dummy.hp);
    };
    // 不蓄链：三段 抡 / 甩 / 砸
    p.mouseDown = false; p.anchorState.stretch = 0;
    doSlash(); doSlash(); doSlash();
    const comboSlashSnap = slashes.slice(0, 3), comboHitSnap = hits.slice();
    const comboState = { step: p.anchorState.step, last: { ...p.anchorState.last }, maxChain: p.anchorState.maxChain, slams: p.anchorState.slams, lastGame: { ...g.lastAnchorAttack } };
    // 蓄链：按住左键让链变长，再打第一段「抡」
    p.comboStep = 0; p.comboReset = 0; p.slashCd = 0; p.anchorState.stretch = 0;
    g.mouseDown = true;
    adef.update(g, 0.6); adef.update(g, 0.2);
    const stretchAfterHold = p.anchorState.stretch;
    g.mouseDown = false;
    slashes.length = 0; hits.length = 0;
    doSlash();
    const holdInfo = { stretch: stretchAfterHold, chainLen: g.lastAnchorAttack.chainLen, damage: hits[0], rangeMult: g.lastAnchorAttack.rangeMult, damageMult: g.lastAnchorAttack.damageMult };
    // 松手后链会缓慢收回
    adef.update(g, 0.2);
    const stretchAfterRelease = p.anchorState.stretch;
    // 面板/战斗渲染一帧
    g._render();
    const audioAnchor = g.audio.weaponSoundLog.filter(e => e.style === "anchor").length;
    g.audio.muted = true;
    offSlash();
    return {
      weapon: g.weapon.id, style: g.weapon.style, hasAnchorMethod: typeof adef.update === "function",
      slashCount: comboSlashSnap.length, slashes: comboSlashSnap,
      hits: comboHitSnap, holdInfo, stretchAfterRelease, comboState, audioAnchor,
      stateInit: getAnchorInit(p),
      motion: (await import("/src/world/hero-anim.js")).WEAPON_MOTION.anchor,
      treeLen: (await import("/src/world/move-tree.js")).WEAPON_TREES.anchor.length,
      weaponsCount: WS.length,
    };
    function getAnchorInit(pl) { return { hasState: !!pl.anchorState, maxChain: pl.anchorState.maxChain }; }
  });
  // 三段参数与伤害递增
  assert.equal(r.weapon, "anchor");
  assert.equal(r.style, "anchor");
  assert.equal(r.slashCount >= 3, true);
  const steps = r.slashes.slice(0, 3);
  assert.deepEqual(steps.map(s => s.step), [0, 1, 2], "链锚三段段位异常");
  assert.deepEqual(steps.map(s => s.isHeavy), [false, false, true], "第 3 段应为重砸");
  assert.equal(steps[0].chainLen, 1, "抡默认链长应为 1");
  assert.ok(steps[1].chainLen > steps[0].chainLen && steps[2].chainLen > steps[1].chainLen, `连段链长未递增：${JSON.stringify(steps)}`);
  assert.ok(steps[0].rangeMult < steps[1].rangeMult && steps[1].rangeMult < steps[2].rangeMult, "链越长范围加成未递增");
  assert.ok(steps[0].damageMult < steps[1].damageMult && steps[1].damageMult < steps[2].damageMult, "链越长伤害加成未递增");
  assert.ok(r.comboState.slams >= 1 && r.comboState.maxChain >= 2.1, "重砸/最大链长统计缺失");
  assert.equal(r.comboState.last.label, "砸");
  assert.ok(r.comboState.lastGame.chainLen >= 2.1 && r.comboState.lastGame.isHeavy, "lastAnchorAttack 记录异常");
  // 蓄链：按住左键链变长，伤害高于不蓄链的同一段
  assert.ok(r.holdInfo.stretch > 0.5, `按住左键没有拉长链条：${r.holdInfo.stretch}`);
  assert.ok(r.holdInfo.chainLen > 1.5, `蓄链后链长不足：${r.holdInfo.chainLen}`);
  assert.ok(r.holdInfo.damageMult > 1.15 && r.holdInfo.damage > 0, `蓄链伤害加成异常：${JSON.stringify(r.holdInfo)}`);
  assert.ok(r.stretchAfterRelease < r.holdInfo.stretch, "松开左键后链条未回收");
  assert.equal(r.audioAnchor > 0, true, "霜鲸锚挥砍未使用专属 anchor 音色");

  // 不蓄链与蓄链同段伤害实测对比（全部真实命中木桩）
  const compare = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const { anchor: adef } = await import("/src/content/anchor.js");
    const { createEnemy } = await import("/src/enemies.js");
    g.selectWeapon("anchor"); g.startRun(true); g.enemies = []; g.player.x = g.arenaW * 0.35; g.player.y = g.arenaH * 0.5;
    const p = g.player; p.aimAngle = 0; p.critChance = 0; p.dmgMult = 1; p.slashCd = 0; p.invuln = 1e9;
    adef.update(g, 0);
    const e = createEnemy("rusher", p.x + 60, p.y, 1, {}); e.hp = e.maxHp = 999999; e.knockImmune = true; e.speed = 0; g.enemies = [e];
    const hit = () => { e.x = p.x + 60; e.y = p.y; e.vx = e.vy = 0; p.slashCd = 0; p.comboReset = 0; p.comboStep = 0; const b = e.hp; g._trySlash(); return b - e.hp; };
    g.mouseDown = false; p.anchorState.stretch = 0;
    const base = hit();
    p.anchorState.stretch = 0; g.mouseDown = true; adef.update(g, 0.7); g.mouseDown = false;
    const stretchedLen = p.anchorState.stretch;
    const boost = hit();
    return { base, boost, stretchedLen };
  });
  assert.ok(compare.boost > compare.base, `同一段蓄链后伤害应更高：base=${compare.base} boost=${compare.boost}`);
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    weapon: { id: r.weapon, style: r.style, weaponsCount: r.weaponsCount },
    combo: steps,
    hits: r.hits,
    comboState: { slams: r.comboState.slams, maxChain: r.comboState.maxChain, last: r.comboState.last },
    stretch: { hold: r.holdInfo, afterRelease: +r.stretchAfterRelease.toFixed(2), damageCompare: compare },
    coverage: { audioAnchorLogs: r.audioAnchor, heroPortraits: anchorHeroFiles.length, moveTree: r.treeLen, dojoSteps: WEAPON_DOJO_STEPS.anchor.length, motion: r.motion?.swing },
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0111 霜鲸锚基础检查通过");
} finally {
  await browser?.close();
  server.kill();
}
