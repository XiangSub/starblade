// V0123 冷凝喷射兵：扇形冻气持续快速降低体温 -> 绕后打爆背后液氮储罐瞬间全冻周围同伴 + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(19100 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_FROST_FLEET__ && !!window.__STARBLADE_BODY_TEMP__, null, { timeout: 15000 });

  // 场景 A：在雨港常温区验证冷凝喷射兵的扇形冻气持续快速降低主角体温！
  const sprayRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const bt = window.__STARBLADE_BODY_TEMP__;
    const { createEnemy } = await import("/src/enemies.js");
    g.audio.muted = true;
    if (window.__STARBLADE_COMPANION__) window.__STARBLADE_COMPANION__.update = () => {};
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    g.player.invuln = 1e9;
    g._clearBullets();

    const p = g.player;
    p.x = 960; p.y = 1715; p.vx = 0; p.vy = 0; p.onIceSheet = false;
    bt.state.temp = 100;

    const sp = createEnemy("cryo_sprayer", 820, 1715, 1);
    sp.hp = sp.maxHp = 220; sp.angle = 0; sp.state = "spray"; sp.stateTimer = 1.65; sp.alert = true;
    const ally1 = createEnemy("rusher", 760, 1640, 1);
    const ally2 = createEnemy("rusher", 755, 1785, 1);
    ally1.hp = ally1.maxHp = 400; ally2.hp = ally2.maxHp = 400;
    ally1.stunTimer = 3.0; ally2.stunTimer = 3.0;
    g.enemies = [sp, ally1, ally2];

    // 站在扇形冻气内 1.1 秒，体温应显著下降（喷射兵只在冷的地方出现）
    bt._forceColdZone = true;
    for (let i = 0; i < 66; i++) g._stepPlaying(1 / 60);
    const tempAfterSpray = bt.getDiagnostics().temp;

    g.camX = 870; g.camY = 1715;
    g._render();
    return {
      tempAfterSpray: +tempAfterSpray.toFixed(1),
      spraying: sp.state === "spray",
      hudVisible: !document.getElementById("hud-temp-row")?.classList.contains("hidden"),
    };
  });

  assert.ok(sprayRes.tempAfterSpray < 82, `扇形冻气 1.1s 必须明显拉低主角体温 (<82%)，实际 ${sprayRes.tempAfterSpray}%`);
  assert.equal(sprayRes.hudVisible, true, "受冻气降温时顶部体温槽必须显示");
  await page.screenshot({ path: "/tmp/starblade-v0123-sprayer-mist.png" });

  // 场景 B：主角绕到冷凝喷射兵背后挥刀打爆高压液氮储罐 -> 瞬间全冻周围 2 名同伴！
  const boomRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const ff = window.__STARBLADE_FROST_FLEET__;
    const [sp, ally1, ally2] = g.enemies;
    const p = g.player;

    // 绕到喷射兵正后方（喷射兵面朝右 angle=0，主角站其左侧 x=770 朝右挥刀打爆储罐，同伴在 140px 处被液氮气浪瞬间全冻！）
    sp.x = 830; sp.y = 1715; sp.angle = 0; sp.state = "spray"; sp.stateTimer = 1.4; sp.tankHp = 24;
    ally1.x = 955; ally1.y = 1655; ally1.stunTimer = 2.0;
    ally2.x = 965; ally2.y = 1775; ally2.stunTimer = 2.0;
    p.x = 770; p.y = 1715; p.vx = 0; p.vy = 0; p.aimAngle = 0;
    p.comboStep = 0; p.comboReset = 0; p.slashCd = 0;

    let boomEv = null;
    const unsub = g.events.on("frost:cryo_tank_boom", ev => { boomEv = ev; });
    g._trySlash();
    unsub();

    g._stepPlaying(1 / 60);
    g._stepPlaying(1 / 60);
    g.camX = 855; g.camY = 1715;
    g._render();

    return {
      tankExploded: !!sp.tankExploded,
      ally1Frozen: !!ally1.frozen,
      ally2Frozen: !!ally2.frozen,
      frozenAlliesEv: boomEv?.frozenAllies ?? 0,
      stats: ff.getDiagnostics().stats,
    };
  });

  assert.equal(boomRes.tankExploded, true, "绕后打爆储罐必须标记 tankExploded=true");
  assert.equal(boomRes.ally1Frozen, true, "储罐爆炸必须瞬间全冻周围同伴 1");
  assert.equal(boomRes.ally2Frozen, true, "储罐爆炸必须瞬间全冻周围同伴 2");
  assert.equal(boomRes.frozenAlliesEv, 2, `储罐爆裂事件应记录冰封 2 名同伴，实际 ${boomRes.frozenAlliesEv}`);
  await page.screenshot({ path: "/tmp/starblade-v0123-sprayer-tankboom.png" });
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0123 冷凝喷射兵全流程通过：扇形冻气降温至 ${sprayRes.tempAfterSpray}% -> 绕后打爆储罐瞬间全冻 ${boomRes.frozenAlliesEv} 名同伴，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
