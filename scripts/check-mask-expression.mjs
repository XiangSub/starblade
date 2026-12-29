// V0290 面罩表情：主角面罩纹路随状态变化（平静/交锋/残血裂开/狂热发亮/裂面狂热），含面部特写像素差与双状态 1280x720 实机截图验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolveMaskExpression } from "../src/mask-expression.js";

// 1. 纯五态状态机判别验证
assert.equal(resolveMaskExpression({ player: { hp: 100, maxHp: 100, energy: 0 }, combo: 0 }).id, "calm");
assert.equal(resolveMaskExpression({ player: { hp: 100, maxHp: 100, energy: 10 }, combo: 5 }).id, "battle");
const sFrenzy = resolveMaskExpression({ player: { hp: 100, maxHp: 100, energy: 100 }, combo: 15 });
assert.equal(sFrenzy.id, "frenzy"); assert.equal(sFrenzy.glowing, true); assert.equal(sFrenzy.cracked, false);
const sCracked = resolveMaskExpression({ player: { hp: 22, maxHp: 100, energy: 10 }, combo: 1 });
assert.equal(sCracked.id, "cracked"); assert.equal(sCracked.cracked, true); assert.ok(sCracked.crackDepth > 0.4);
const sBerserk = resolveMaskExpression({ player: { hp: 20, maxHp: 100, energy: 100 }, combo: 20 });
assert.equal(sBerserk.id, "berserk_cracked"); assert.equal(sBerserk.cracked, true); assert.equal(sBerserk.glowing, true);
console.log("[PASS] 面罩五态纯逻辑通过：calm -> battle -> frenzy -> cracked -> berserk_cracked");

// 2. 浏览器实机渲染特写对比（平静 vs 残血裂开 vs 狂热发亮）+ 双截图
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18700 + Math.floor(Math.random() * 180));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: ROOT,
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => { throw Error("server failed"); }),
  ]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push("PAGEERROR: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("CONSOLE_ERR: " + m.text()); });

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_MASK_EXPR__, null, { timeout: 15000 });

  const calmPx = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const me = window.__STARBLADE_MASK_EXPR__;
    g.audio.muted = true;
    g.selectWeapon("katana");
    g.startRun(false, false, "campaign", 2026290);
    window.__STARBLADE_DUEL__?.hide?.();
    g.player.invuln = 1e9;
    g.pillars = []; g.barrels = []; g.enemies = [];
    g.player.x = 640; g.player.y = 390; g.player.aimAngle = 0;
    g.camX = 640; g.camY = 370; g.camScale = 2.6;
    g.player.hp = g.player.maxHp; g.player.energy = 0; g.combo = 0;
    me.sync(); g._syncHud(); g._render();
    return Array.from(g.ctx.getImageData(580, 260, 140, 140).data);
  });

  // 状态 A：残血裂开（HP=20%）-> 面罩裂开渗红光 + 左上头像裂纹叠加 + 胶囊「面罩 · 残血裂开」
  const crackedRes = await page.evaluate((baseArr) => {
    const g = window.__STARBLADE__;
    const me = window.__STARBLADE_MASK_EXPR__;
    g.player.hp = Math.round(g.player.maxHp * 0.2);
    g.player.energy = 15;
    g.combo = 2;
    me.sync(); g._syncHud(); g._render();
    const cur = g.ctx.getImageData(580, 260, 140, 140).data;
    let diff = 0;
    for (let i = 0; i < cur.length; i += 4) {
      if (Math.abs(cur[i] - baseArr[i]) + Math.abs(cur[i + 1] - baseArr[i + 1]) + Math.abs(cur[i + 2] - baseArr[i + 2]) > 20) diff++;
    }
    return {
      diff,
      diag: me.getDiagnostics(),
      pillText: document.getElementById("hud-mask-pill")?.textContent,
      pillVisible: !document.getElementById("hud-mask-pill")?.classList.contains("hidden"),
      avatarHasCrackSvg: !!document.querySelector("#hud-mask-expr-svg path"),
    };
  }, calmPx);
  assert.equal(crackedRes.diag.current.id, "cracked");
  assert.ok(crackedRes.diff >= 80, `残血裂开面罩应相对平静面罩有明显像素变化，实际 ${crackedRes.diff}`);
  assert.equal(crackedRes.pillVisible, true);
  assert.equal(crackedRes.pillText, "面罩 · 残血裂开");
  assert.equal(crackedRes.avatarHasCrackSvg, true);
  await page.screenshot({ path: "/tmp/starblade-v0290-mask-cracked.png" });

  // 状态 B：狂热发亮（满血 + 24 连击 + 100% 星核）-> 炽金眼尾光焰 + 发光符纹 + 胶囊「面罩 · 狂热发亮」
  const frenzyRes = await page.evaluate((baseArr) => {
    const g = window.__STARBLADE__;
    const me = window.__STARBLADE_MASK_EXPR__;
    g.player.hp = g.player.maxHp;
    g.player.energy = 100;
    g.combo = 24;
    me.sync(); g._syncHud(); g._render();
    const cur = g.ctx.getImageData(580, 260, 140, 140).data;
    let diff = 0;
    for (let i = 0; i < cur.length; i += 4) {
      if (Math.abs(cur[i] - baseArr[i]) + Math.abs(cur[i + 1] - baseArr[i + 1]) + Math.abs(cur[i + 2] - baseArr[i + 2]) > 20) diff++;
    }
    return {
      diff,
      diag: me.getDiagnostics(),
      pillText: document.getElementById("hud-mask-pill")?.textContent,
      pillVisible: !document.getElementById("hud-mask-pill")?.classList.contains("hidden"),
    };
  }, calmPx);
  assert.equal(frenzyRes.diag.current.id, "frenzy");
  assert.ok(frenzyRes.diff >= 120, `狂热发亮面罩应产生显著炽光像素变化，实际 ${frenzyRes.diff}`);
  assert.equal(frenzyRes.pillVisible, true);
  assert.equal(frenzyRes.pillText, "面罩 · 狂热发亮");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);
  await page.screenshot({ path: "/tmp/starblade-v0290-mask-frenzy.png" });

  console.log(`[PASS] V0290 面罩表情全流程通过：残血裂开像素差=${crackedRes.diff}, 狂热发亮像素差=${frenzyRes.diff}, HUD 同步一致, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
