// V0273 链锯音色：转速随油量变化 + 低油量咳喘 + 切金属/锯墙高频啸叫验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { chainsawRpmProfile, isMetallicTarget } from "../src/chainsaw-audio.js";

// 1. 纯物理音高/转速曲线单调性与金属判别验证
const p100 = chainsawRpmProfile(1.0, { sawing: true });
const p50 = chainsawRpmProfile(0.5, { sawing: true });
const p12 = chainsawRpmProfile(0.12, { sawing: true });
const p0 = chainsawRpmProfile(0, { sawing: true });
assert.ok(p100.rpm > p50.rpm && p50.rpm > p12.rpm && p0.rpm === 0, "转速必须严格随油量下降并在 0 油量熄火");
assert.ok(p100.engineHz > p50.engineHz && p50.engineHz > p12.engineHz && p0.engineHz === 0, "引擎基频必须严格随油量单调变化");
assert.ok(p100.chainHz > p50.chainHz && p50.chainHz > p12.chainHz, "锯链齿频必须随油量单调变化");
assert.equal(p100.sputterDepth, 0);
assert.ok(p12.sputterDepth > 0.3, "低油量 (<22%) 必须触发咳喘失速调制");
assert.equal(p0.state, "stalled");
assert.equal(isMetallicTarget({ type: "warden" }), true);
assert.equal(isMetallicTarget({ type: "rusher", elite: true }), true);
assert.equal(isMetallicTarget({ type: "rusher", armor: 0 }), false);
assert.equal(isMetallicTarget("wall"), true);
console.log(`[PASS] 纯声学曲线通过：100%=${p100.rpm}RPM(${p100.engineHz}Hz) -> 50%=${p50.rpm}RPM -> 12%=${p12.rpm}RPM(sputter=${p12.sputterDepth}) -> 0%=stalled`);

// 2. 浏览器 Web Audio 实战链锯联动验证
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18050 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_CHAINSAW_AUDIO__ && !!window.__STARBLADE_HUB__, null, { timeout: 15000 });
  await page.mouse.click(640, 360);

  const res = await page.evaluate(async () => {
    const { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__;
    const ca = window.__STARBLADE_CHAINSAW_AUDIO__;
    g.audio.unlock();
    if (g.audio.ctx?.state === "suspended") await g.audio.ctx.resume();

    const screeches = [];
    const off = g.events.on("chainsaw:metal_screech", ev => screeches.push(ev));

    g.selectWeapon("chainsaw");
    g.startRun(true, false, "campaign", 2026273);
    g.player.invuln = 1e9;
    const st = g.player.chainsawState;

    // 1) 满油按住左键拉锯 -> 记录高转速
    st.fuel = 100; g.lmbDown = true;
    g._stepPlaying(1 / 60);
    const rpmFull = ca.getDiagnostics().profile.rpm;

    // 2) 低油按住左键拉锯 -> 记录低转速与咳喘
    st.fuel = 18; g.lmbDown = true;
    g._stepPlaying(1 / 60);
    const profLow = { ...ca.getDiagnostics().profile };
    g.lmbDown = false;

    // 3) 切到重装金属敌人 (warden) -> 触发金属啸叫
    const metalEnemy = createEnemy("warden", g.player.x + 60, g.player.y, 1);
    g.enemies = [metalEnemy];
    g.events.emit("chainsaw:tick", { player: g.player, dmg: 20, mult: 1.5, grindTime: 0.4, hits: 1 });
    // 两声之间至少隔 70 毫秒，按声音时钟算。电脑的声音输出刚被叫醒时，时钟会先停一阵，所以等它真的走过去
    const heardAt = g.audio.ctx.currentTime;
    for (let i = 0; g.audio.ctx.currentTime - heardAt < 0.09; i++) {
      if (i > 500) throw Error("声音时钟五秒都没有走");
      await new Promise(r => setTimeout(r, 10));
    }

    // 4) 锯墙滑行 -> 再次触发更尖锐的金属啸叫
    g.events.emit("chainsaw:wall_slide", { player: g.player, type: "wall", contactX: 40, contactY: 300 });
    g.events.emit("chainsaw:fuel_empty", { player: g.player, stalls: 1 });
    g.events.emit("chainsaw:fuel_refill", { player: g.player, gained: 30, fuel: 30 });
    off();
    const diag = ca.getDiagnostics();

    const hub = window.__STARBLADE_HUB__;
    hub.activeTab = "jukebox";
    hub.toggle(true);
    const panelPresent = !!document.getElementById("sbcs-panel");
    hub.toggle(false);
    g.returnToTitle();

    return { rpmFull, profLow, screeches, diag, panelPresent };
  });

  assert.ok(res.rpmFull > res.profLow.rpm + 4000, `满油转速(${res.rpmFull})必须显著高于低油(${res.profLow.rpm})`);
  assert.ok(res.profLow.sputterDepth > 0, "18% 油量应触发咳喘调制");
  assert.equal(res.screeches.length, 2, `切金属怪 + 锯墙应触发 2 次金属啸叫，实际 ${res.screeches.length}`);
  assert.ok(res.screeches.every(s => s.hz >= 2300), "金属啸叫频段必须处于 >=2300Hz 高频区");
  assert.equal(res.diag.stallCount, 1, "断油事件必须触发熄火声");
  assert.equal(res.diag.refillCount, 1, "加油事件必须触发拉绳轰鸣");
  assert.ok(res.diag.nodesCreated >= 10, `Web Audio 实际合成节点 >= 10，实际 ${res.diag.nodesCreated}`);
  assert.equal(res.panelPresent, true, "点唱机声学面板必须挂载 V0273 链锯音色模块");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0273 链锯音色全流程通过：full=${res.rpmFull}RPM -> low=${res.profLow.rpm}RPM, screeches=${res.screeches.map(s=>s.hz+"Hz").join("/")}, nodes=${res.diag.nodesCreated}, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
