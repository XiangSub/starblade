// V0087 界面与设置检查：紧凑 HUD、设置面板（画质/震屏/闪光/键位）、emoji 清理、色弱形状编码。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-ui.mjs
import { enterCity } from "./enter-city.mjs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

// 1) 源码与界面零残留 emoji（Extended_Pictographic）
const root = new URL("../", import.meta.url).pathname;
const scanFiles = ["index.html", "style.css"];
const walk = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith(".js")) scanFiles.push(p); } };
walk(path.join(root, "src"));
const emojiHits = [];
for (const rel of scanFiles) {
  const abs = path.isAbsolute(rel) ? rel : path.join(root, rel);
  const txt = fs.readFileSync(abs, "utf8");
  const m = txt.match(/\p{Extended_Pictographic}/gu);
  if (m) emojiHits.push({ file: path.relative(root, abs), chars: [...new Set(m)].join("") });
}
assert.deepEqual(emojiHits, [], "界面/提示仍有残留 emoji：" + JSON.stringify(emojiHits));

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14941 + Math.floor(Math.random() * 40));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: root,
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.muted = true; });
  await page.waitForTimeout(450);
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.evaluate(() => (window.__STARBLADE__.world.guide.skipIntro(), window.__STARBLADE__.world.lesson.finish()));

  // 2) 默认紧凑 HUD：只留血量/能量/目标/小地图
  const hudDefault = await page.evaluate(() => {
    const disp = s => { const e = document.querySelector(s); return e ? getComputedStyle(e).display : "missing"; };
    const g = window.__STARBLADE__;
    // 观察真正送上画布的任务文字。仅检查任务数据不能发现图层被隐藏或画了两遍。
    const objective = g.world.guide.buildObjective();
    const labels = [];
    const drawText = g.ctx.fillText;
    g.ctx.fillText = function (text, x, y, ...args) {
      if (text === objective.title) labels.push({ x, y });
      return drawText.call(this, text, x, y, ...args);
    };
    try { g._render(); } finally { delete g.ctx.fillText; }
    return {
      labels,
      bodyMinimal: document.body.classList.contains("hud-minimal"),
      settingMinimal: g.settings.data.minimalHud,
      visible: { vital: disp(".vital-card"), stage: disp(".stage-pill"), hud: disp("#hud") },
      hidden: { hudRight: disp(".hud-right"), skillBar: disp(".skill-bar"), contract: disp("#contract"), synergies: disp(".synergy-strip"), relics: disp(".relic-strip"), streak: disp("#sbx-streak-banner"), feed: disp("#sbx-style-feed"), hudActions: disp(".hud-actions") },
      dprHigh: g.dpr,
      goal: g.world?.guide?.buildObjective()?.title,
      quality: g.vfx.quality,
      bloomScale: g.vfx.bloomScale,
    };
  });
  assert.equal(hudDefault.bodyMinimal, true, "默认未启用紧凑战斗界面");
  assert.equal(hudDefault.settingMinimal, true, "默认设置里 minimalHud 不为 true");
  assert.notEqual(hudDefault.visible.vital, "none", "血量/能量卡被隐藏");
  assert.equal(hudDefault.visible.stage, "none", "目标已经写在画面左上角，顶上的目标条还在，重复了");
  assert.ok(hudDefault.goal, "画面左上角没有写当前目标");
  assert.equal(hudDefault.labels.length, 1, "主目标应在场景中绘制一次");
  const [{ x, y }] = hudDefault.labels;
  assert.ok(x >= 0 && x < 180 && y >= 0 && y < 120, "主目标没有画在左上角");
  assert.notEqual(hudDefault.visible.hud, "none", "HUD 整体被隐藏");
  for (const [k, v] of Object.entries(hudDefault.hidden)) assert.equal(v, "none", `紧凑模式下 ${k} 未收起（display=${v}）`);
  assert.equal(hudDefault.quality, "high", "默认画质不是高");
  assert.equal(hudDefault.dprHigh, 1.5, `高画质冒险模式 DPR 应为 1.5，实际 ${hudDefault.dprHigh}`);

  // 3) 暂停 -> 设置面板
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.__STARBLADE__.mode), "paused", "ESC 未暂停");
  await page.click("#btn-settings-pause");
  await page.waitForTimeout(120);
  const settingOpen = await page.evaluate(() => ({
    visible: !document.getElementById("settings-overlay").classList.contains("hidden"),
    rows: document.querySelectorAll(".keybind-row").length,
    quality: document.getElementById("set-quality").value,
    min: document.getElementById("set-minimal-hud").checked,
    shake: document.getElementById("set-shake").checked,
    flash: document.getElementById("set-flash").checked,
  }));
  assert.deepEqual(settingOpen, { visible: true, rows: 15, quality: "auto", min: true, shake: true, flash: true });

  // 4) 画质：低 / 均衡 / 高 切换影响 DPR 与泛光
  await page.selectOption("#set-quality", "low");
  const qLow = await page.evaluate(() => ({ quality: window.__STARBLADE__.vfx.quality, dpr: window.__STARBLADE__.dpr, bloom: window.__STARBLADE__.vfx.bloomScale, cw: document.getElementById("game-canvas").width }));
  assert.equal(qLow.quality, "low"); assert.equal(qLow.dpr, 1); assert.ok(qLow.bloom <= 0.23); assert.equal(qLow.cw, 1280);
  await page.selectOption("#set-quality", "medium");
  const qMed = await page.evaluate(() => ({ dpr: window.__STARBLADE__.dpr, bloom: window.__STARBLADE__.vfx.bloomScale, cw: document.getElementById("game-canvas").width }));
  assert.equal(qMed.dpr, 1.25); assert.ok(qMed.bloom <= 0.29); assert.equal(qMed.cw, 1600);
  await page.selectOption("#set-quality", "high");
  const qHigh = await page.evaluate(() => ({ dpr: window.__STARBLADE__.dpr, cw: document.getElementById("game-canvas").width }));
  assert.equal(qHigh.dpr, 1.5); assert.equal(qHigh.cw, 1920);

  // 5) 震屏 / 闪光开关
  await page.uncheck("#set-shake"); await page.uncheck("#set-flash");
  const offFx = await page.evaluate(() => {
    const g = window.__STARBLADE__, v = g.vfx;
    v.shakeMag = 0; v.flashAlpha = 0;
    v.addShake(20); v.addFlash("#ffffff", 0.5, 0.2);
    return { shake: v.shakeMag, flash: v.flashAlpha, flags: [v.shakeEnabled, v.flashEnabled] };
  });
  assert.deepEqual(offFx, { shake: 0, flash: 0, flags: [false, false] });
  await page.check("#set-shake"); await page.check("#set-flash");
  const onFx = await page.evaluate(() => {
    const g = window.__STARBLADE__, v = g.vfx;
    v.soft = false; v.shakeMag = 0; v.flashAlpha = 0;
    v.addShake(20); v.addFlash("#ffffff", 0.5, 0.2);
    return { shake: v.shakeMag > 0, flash: v.flashAlpha > 0, flags: [v.shakeEnabled, v.flashEnabled] };
  });
  assert.deepEqual(onFx, { shake: true, flash: true, flags: [true, true] });

  // 6) 紧凑界面开关回到完整 HUD
  await page.uncheck("#set-minimal-hud");
  const fullHud = await page.evaluate(() => {
    const disp = s => { const e = document.querySelector(s); return e ? getComputedStyle(e).display : "missing"; };
    return { cls: document.body.classList.contains("hud-minimal"), hudRight: disp(".hud-right"), skillBar: disp(".skill-bar"), synergies: disp(".synergy-strip") };
  });
  assert.equal(fullHud.cls, false); assert.notEqual(fullHud.hudRight, "none"); assert.notEqual(fullHud.skillBar, "none"); assert.notEqual(fullHud.synergies, "none");
  await page.check("#set-minimal-hud");
  assert.equal(await page.evaluate(() => document.body.classList.contains("hud-minimal")), true);

  // 7) 键位重绑：点击动作后按新键，键位保存并生效，旧键失效；可恢复默认
  await page.click('.keybind-row button[data-action="up"]');
  assert.equal(await page.locator('.keybind-row button[data-action="up"]').textContent(), "按新键…");
  await page.keyboard.press("KeyI");
  const rebind = await page.evaluate(() => ({
    up: window.__STARBLADE_SETTINGS__.data.keybinds.up,
    saved: JSON.parse(localStorage.getItem("starblade_settings_v1") || "{}").keybinds?.up,
    label: document.querySelector('.keybind-row button[data-action="up"]')?.textContent,
  }));
  assert.equal(rebind.up, "KeyI"); assert.equal(rebind.saved, "KeyI"); assert.equal(rebind.label, "I");
  // 冲突重绑自动互换
  const swap = await page.evaluate(() => {
    const s = window.__STARBLADE_SETTINGS__;
    s.setKeybind("dash", "KeyI");
    return { dash: s.data.keybinds.dash, up: s.data.keybinds.up };
  });
  assert.equal(swap.dash, "KeyI"); assert.equal(swap.up, "Space");
  await page.click("#btn-settings-reset-keys");
  const resetKeys = await page.evaluate(() => ({ up: window.__STARBLADE_SETTINGS__.data.keybinds.up, dash: window.__STARBLADE_SETTINGS__.data.keybinds.dash }));
  assert.deepEqual(resetKeys, { up: "KeyW", dash: "Space" });
  // 再绑一次 up=KeyI，关设置与暂停，在实战里验证旧键 W 失效、新键 I 映射成规范键 W
  await page.click('.keybind-row button[data-action="up"]');
  await page.keyboard.press("KeyI");
  await page.click("#btn-settings-close");
  await page.click("#btn-resume");
  await page.waitForTimeout(120);
  assert.equal(await page.evaluate(() => window.__STARBLADE__.mode), "playing");
  await page.keyboard.down("KeyI");
  const keyOn = await page.evaluate(() => { const g = window.__STARBLADE__; return { canon: g.keys.has("KeyW"), raw: g.keys.has("KeyI") }; });
  await page.keyboard.up("KeyI");
  await page.keyboard.down("KeyW");
  const keyOld = await page.evaluate(() => window.__STARBLADE__.keys.has("KeyW"));
  await page.keyboard.up("KeyW");
  assert.deepEqual(keyOn, { canon: true, raw: false });
  assert.equal(keyOld, false, "旧键位没有失效");
  await page.evaluate(() => window.__STARBLADE_SETTINGS__.resetKeybinds());

  // 8) 色弱形状编码：同色下危险/可弹反/友方仍可凭形状区分，并已接入弹幕绘制
  const shapes = await page.evaluate(async () => {
    const { drawShapeCue } = await import("/src/a11y-shapes.js");
    const g = window.__STARBLADE__;
    const hashOf = fn => {
      const cv = document.createElement("canvas"); cv.width = 180; cv.height = 180;
      const c = cv.getContext("2d"); c.translate(90, 90); fn(c);
      const d = c.getImageData(0, 0, 180, 180).data;
      let cover = 0, hash = 2166136261;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 20) { cover++; hash = Math.imul(hash ^ (d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3]), 16777619) >>> 0; }
      return { cover, hash: String(hash) };
    };
    const cue = ["danger", "parry", "ally"].map(k => hashOf(c => drawShapeCue(c, 0, 0, 26, k, "#ffffff", 3)));
    const saved = g.bullets;
    const drawBullet = flags => {
      g.bullets = [{ x: 0, y: 0, angle: 0, r: 10, color: "#ffffff", friendly: false, gold: false, ...flags }];
      return hashOf(c => { c.translate(0, 0); g._drawBullets(c, false); });
    };
    const bDanger = drawBullet({});
    const bParry = drawBullet({ gold: true });
    const bAlly = drawBullet({ friendly: true });
    g.bullets = saved;
    return { cueDistinct: new Set(cue.map(x => x.hash)).size, cueCover: cue.map(x => x.cover), bulletDistinct: new Set([bDanger.hash, bParry.hash, bAlly.hash]).size };
  });
  assert.equal(shapes.cueDistinct, 3, "危险/可弹反/友方形状编码未区分");
  assert.ok(shapes.cueCover.every(n => n > 100), "形状标记过小或未绘制");
  assert.equal(shapes.bulletDistinct, 3, "弹幕形状编码未接入绘制");

  // 9) 设置持久化：改设置后刷新仍生效
  await page.keyboard.press("Escape");
  await page.click("#btn-settings-pause");
  await page.selectOption("#set-quality", "low");
  await page.uncheck("#set-shake");
  await page.check("#set-minimal-hud");
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.waitForTimeout(400);
  const persisted = await page.evaluate(() => { const g = window.__STARBLADE__; return { quality: g.vfx.quality, shake: g.vfx.shakeEnabled, minimal: document.body.classList.contains("hud-minimal"), dpr: g.dpr, data: g.settings.data.quality }; });
  assert.deepEqual(persisted, { quality: "low", shake: false, minimal: true, dpr: 1, data: "low" });
  await page.click("#btn-settings");
  assert.equal(await page.evaluate(() => !document.getElementById("settings-overlay").classList.contains("hidden")), true, "标题页设置按钮打不开设置面板");
  await page.click("#btn-settings-close");

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    emojiRemaining: emojiHits.length,
    defaultMinimalHud: hudDefault,
    qualityDpr: { low: qLow.dpr, medium: qMed.dpr, high: qHigh.dpr },
    keybindSwap: swap,
    shapeCues: shapes,
    persisted,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0087 战斗界面减负与设置检查通过");
} finally {
  await browser?.close();
  server.kill();
}
