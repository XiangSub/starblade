// V0275 护甲材质声：外甲闷(220Hz) / 内甲脆(1420Hz) / 核心尖(3680Hz) 分层判别与实机音频合成验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { ARMOR_LAYERS, classifyArmorLayer } from "../src/armor-material-audio.js";

// 1. 纯频谱分离与三层护甲判别验证
assert.ok(ARMOR_LAYERS.outer.centroidHz <= 300, "外甲必须处于沉闷低频区");
assert.ok(ARMOR_LAYERS.inner.centroidHz >= 1000 && ARMOR_LAYERS.inner.centroidHz <= 2000, "内甲必须处于清脆中高频区");
assert.ok(ARMOR_LAYERS.core.centroidHz >= 3000, "核心必须处于锐利高频晶体区");
assert.ok(ARMOR_LAYERS.inner.centroidHz / ARMOR_LAYERS.outer.centroidHz >= 4, "外甲与内甲频心必须拉开 >= 2 个八度");
assert.ok(ARMOR_LAYERS.core.centroidHz / ARMOR_LAYERS.inner.centroidHz >= 2, "内甲与核心频心必须拉开 >= 1 个八度");

assert.equal(classifyArmorLayer({ hp: 100, maxHp: 100, guard: 50 }).id, "outer");
assert.equal(classifyArmorLayer({ hp: 50, maxHp: 100, guard: 0 }).id, "inner");
assert.equal(classifyArmorLayer({ hp: 80, maxHp: 100, armorShatterTimer: 5 }).id, "inner", "碎甲状态应跳过外甲直接击中内甲");
assert.equal(classifyArmorLayer({ hp: 25, maxHp: 100, guard: 0 }).id, "core");
assert.equal(classifyArmorLayer({ hp: 90, maxHp: 100, staggered: true }).id, "core", "破防硬直状态应直击核心");
console.log(`[PASS] 纯频谱分层通过：outer=${ARMOR_LAYERS.outer.centroidHz}Hz < inner=${ARMOR_LAYERS.inner.centroidHz}Hz < core=${ARMOR_LAYERS.core.centroidHz}Hz`);

// 2. 浏览器 Web Audio 实战命中三层护甲验证
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18130 + Math.floor(Math.random() * 180));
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
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push("PAGEERROR: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("CONSOLE_ERR: " + m.text()); });

  await page.addInitScript(() => localStorage.setItem("starblade_labs", "1")); // 开发面板平时对玩家隐藏
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_ARMOR_AUDIO__ && !!window.__STARBLADE_HUB__, null, { timeout: 15000 });
  await page.mouse.click(640, 360);

  const res = await page.evaluate(async () => {
    const { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__;
    const aa = window.__STARBLADE_ARMOR_AUDIO__;
    g.audio.unlock();
    if (g.audio.ctx?.state === "suspended") await g.audio.ctx.resume();

    const layerHits = [];
    const off = g.events.on("audio:armor_layer_hit", ev => layerHits.push(ev));

    g.startRun(true, false, "campaign", 2026275);
    const e = createEnemy("warden", g.player.x + 120, g.player.y, 1);
    e.maxHp = 300;
    // 1) 外甲完整命中
    e.hp = 290; e.guard = 60;
    g.events.emit("hit", { enemy: e, damage: 25, isCrit: false });
    // 2) 外甲破损，打中内甲
    e.hp = 160; e.guard = 0;
    g.events.emit("hit", { enemy: e, damage: 35, isCrit: false });
    // 3) 血量见底，直击暴露核心
    e.hp = 60; e.guard = 0;
    g.events.emit("hit", { enemy: e, damage: 50, isCrit: true });
    off();

    const diag = aa.getDiagnostics();
    const hub = window.__STARBLADE_HUB__;
    hub.activeTab = "jukebox";
    hub.toggle(true);
    const panelPresent = !!document.getElementById("sbam-panel");
    hub.toggle(false);
    g.returnToTitle();
    return { layerHits, diag, panelPresent };
  });

  assert.deepEqual(res.layerHits.map(h => h.layer), ["outer", "inner", "core"], "三次递增击穿必须依次触发 outer -> inner -> core");
  assert.ok(res.layerHits[0].centroidHz < res.layerHits[1].centroidHz && res.layerHits[1].centroidHz < res.layerHits[2].centroidHz);
  assert.equal(res.diag.counts.outer, 1);
  assert.equal(res.diag.counts.inner, 1);
  assert.equal(res.diag.counts.core, 1);
  assert.ok(res.diag.nodesCreated >= 12, `3 次材质合成应产生 >=12 个节点，实际 ${res.diag.nodesCreated}`);
  assert.equal(res.panelPresent, true, "点唱机面板必须挂载 V0275 护甲材质声模块");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0275 护甲材质声全流程通过：layers=${res.layerHits.map(h=>h.layer+"("+h.centroidHz+"Hz)").join(" -> ")}, nodes=${res.diag.nodesCreated}, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
