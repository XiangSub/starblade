// V0276 暴君主题：三阶段三速度（116/136/158 BPM）+ 换兵器实时切换主奏乐器实机验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { TYRANT_PHASES, phaseForBossHp, leadForWeapon } from "../src/tyrant-theme.js";

// 1. 纯逻辑验证：三阶段速度严格递增、六兵器主奏音色互异
assert.deepEqual(TYRANT_PHASES.map(p => p.bpm), [116, 136, 158]);
assert.equal(phaseForBossHp(0.95).phase, 1);
assert.equal(phaseForBossHp(0.50).phase, 2);
assert.equal(phaseForBossHp(0.20).phase, 3);
const leadIds = ["katana", "hammer", "chainsaw", "greatsword", "blade", "spear"].map(w => leadForWeapon(w).id);
assert.equal(new Set(leadIds).size, 6, "六把代表兵器必须各自对应独特主奏乐器");
console.log(`[PASS] 纯逻辑通过：三阶段 BPM=${TYRANT_PHASES.map(p=>p.bpm).join("/")} · 6 兵器主奏=${leadIds.join(",")}`);

// 2. 浏览器 Boss 战实时阶段提速 + 换兵器切主奏验证
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18160 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_TYRANT_THEME__ && !!window.__STARBLADE_HUB__, null, { timeout: 15000 });
  await page.mouse.click(640, 360);

  const res = await page.evaluate(async () => {
    const { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__;
    const tt = window.__STARBLADE_TYRANT_THEME__;
    g.audio.unlock();
    if (g.audio.ctx?.state === "suspended") await g.audio.ctx.resume();

    const phaseEvents = [];
    const leadEvents = [];
    const off1 = g.events.on("tyrant_theme:phase_change", ev => phaseEvents.push(ev.bpm));
    const off2 = g.events.on("tyrant_theme:lead_change", ev => leadEvents.push(ev.id));

    g.selectWeapon("katana");
    g.startRun(true, false, "campaign", 2026276);
    g.player.invuln = 1e9;
    const boss = createEnemy("boss", g.arenaW * 0.6, g.arenaH * 0.5, 1);
    boss.isBoss = true;
    boss.maxHp = 3000;
    boss.hp = 2900;
    g.enemies = [boss];

    // Phase 1 + Katana (koto)
    g._stepPlaying(1 / 60);
    await new Promise(r => setTimeout(r, 340));
    const d1 = tt.getDiagnostics();

    // Phase 2 + Hammer (war_horn)
    boss.hp = 1500;
    g.selectWeapon("hammer");
    g._stepPlaying(1 / 60);
    await new Promise(r => setTimeout(r, 320));
    const d2 = tt.getDiagnostics();

    // Phase 3 + Chainsaw (dist_gtr)
    boss.hp = 500;
    g.selectWeapon("chainsaw");
    g._stepPlaying(1 / 60);
    await new Promise(r => setTimeout(r, 320));
    const d3 = tt.getDiagnostics();

    off1(); off2();
    g.returnToTitle();

    const hub = window.__STARBLADE_HUB__;
    hub.activeTab = "jukebox";
    hub.toggle(true);
    const panelPresent = !!document.getElementById("sbtt-panel");
    hub.toggle(false);
    return { d1, d2, d3, phaseEvents, leadEvents, panelPresent };
  });

  assert.equal(res.d1.bpm, 116);
  assert.equal(res.d1.leadId, "koto");
  assert.equal(res.d2.bpm, 136);
  assert.equal(res.d2.leadId, "war_horn");
  assert.equal(res.d3.bpm, 158);
  assert.equal(res.d3.leadId, "dist_gtr");
  assert.deepEqual(res.phaseEvents, [136, 158], "Boss 掉血必须依次触发 136 -> 158 BPM 阶段切速");
  assert.deepEqual(res.leadEvents, ["war_horn", "dist_gtr"], "换兵器必须依次触发 war_horn -> dist_gtr 主奏切换");
  assert.ok(res.d3.leadNotesByInstrument.koto >= 1 && res.d3.leadNotesByInstrument.war_horn >= 1 && res.d3.leadNotesByInstrument.dist_gtr >= 1, `三种主奏乐器都应实际吹奏发声，实际 ${JSON.stringify(res.d3.leadNotesByInstrument)}`);
  assert.ok(res.d3.nodesCreated >= 20, `Web Audio 合成节点 >=20，实际 ${res.d3.nodesCreated}`);
  assert.equal(res.panelPresent, true, "点唱机声学面板必须挂载 V0276 暴君主题模块");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0276 暴君主题全流程通过：116->136->158 BPM, leads=${JSON.stringify(res.d3.leadNotesByInstrument)}, nodes=${res.d3.nodesCreated}, 0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
