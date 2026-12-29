// V0125 诱灯鱼：伪装成星尘掉落(无血条无警报，地面异形巨鱼阴影为唯一破绽) -> 靠近 108px 骤然张口伏击 + 先手识破破隐增伤 + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(19160 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_FROST_FLEET__, null, { timeout: 15000 });

  // 场景 A：远距离观察诱灯鱼（旁边放一颗真星尘掉落对比！）—— 伪装成金色星尘，唯有地面上那道带利齿摆尾的巨鱼暗影露馅！
  const lureRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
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
    p.x = 320; p.y = 385; p.vx = 0; p.vy = 0; p.aimAngle = 0;

    // 左侧一颗普通真星尘掉落 (435, 315)，右侧一只伪装成星尘的诱灯鱼 (485, 360)（冰区正中远离车道，距主角 165px > 108px，保持伪装潜伏！）
    g.pickups = [{ kind: "shard", x: 435, y: 315, vx: 0, vy: 0, val: 5, life: 30 }];
    const angler = createEnemy("frost_angler", 485, 360, 1);
    angler.hp = angler.maxHp = 320;
    angler.alert = true;
    g.enemies = [angler];

    // 推进 0.5 秒：在安全距离外诱灯鱼必须继续伪装纹丝不动！
    for (let i = 0; i < 30; i++) g._stepPlaying(1 / 60);
    const stillDisguisedFar = !!angler.disguised;
    const stayedStill = Math.hypot(angler.x - 485, angler.y - 360) < 2;

    if (g.vfx?.texts) g.vfx.texts.length = 0;
    g.camX = 435; g.camY = 360;
    g._render();
    return { stillDisguisedFar, stayedStill };
  });

  assert.equal(lureRes.stillDisguisedFar, true, "玩家未靠近时诱灯鱼必须维持星尘伪装");
  assert.equal(lureRes.stayedStill, true, "伪装状态下诱灯鱼应静卧不动");
  await page.screenshot({ path: "/tmp/starblade-v0125-angler-lure.png" });

  // 场景 B：主角走进 108px 伏击圈 -> 诱灯鱼瞬间破伪装张开利齿巨口扑咬！
  const ambushRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const ff = window.__STARBLADE_FROST_FLEET__;
    const p = g.player;
    const angler = g.enemies[0];
    if (g.world?.map?.cars) g.world.map.cars.length = 0;
    let ambushEv = null;
    const unsub = g.events.on("frost:angler_ambush", ev => { ambushEv = ev; });

    // 走进距诱灯鱼 82px 处 -> 触发张口伏击！
    p.x = 403; p.y = 360; p.vx = 0; p.vy = 0;
    for (let i = 0; i < 6; i++) g._stepPlaying(1 / 60);
    unsub();

    g.camX = 445; g.camY = 360;
    g._render();
    return {
      disguisedAfterApproach: !!angler.disguised,
      ambushTriggered: !!ambushEv,
      state: angler.state,
      stats: ff.getDiagnostics().stats,
    };
  });

  assert.equal(ambushRes.disguisedAfterApproach, false, "玩家靠近后诱灯鱼必须立刻解除伪装张口现形");
  assert.equal(ambushRes.ambushTriggered, true, "必须触发 frost:angler_ambush 伏击事件");
  await page.screenshot({ path: "/tmp/starblade-v0125-angler-ambush.png" });

  // 场景 C：验证先手识破影子并提前挥刀可触发破隐增伤 (+50%) 与眩晕！
  const spotRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const { createEnemy } = await import("/src/enemies.js");
    const p = g.player;
    const a2 = createEnemy("frost_angler", 500, 385, 1);
    a2.hp = a2.maxHp = 500;
    g.enemies = [a2];
    p.x = 340; p.y = 385; p.vx = 0; p.vy = 0;
    // 用远程友军弹先手识破打中尚在伪装中的诱灯鱼
    g.damageEnemy(a2, 40, false, 0, 0, false);
    return { spottedBroken: !a2.disguised, stunned: (a2.stunTimer || 0) > 0.4, dmg: 500 - a2.hp };
  });
  assert.equal(spotRes.spottedBroken, true, "先手识破攻击必须强制破除伪装");
  assert.equal(spotRes.stunned, true, "先手识破必须让诱灯鱼短暂眩晕");
  assert.ok(spotRes.dmg >= 58, `先手识破伤害应获得 +50% 破隐加成 (40 -> 60)，实际 ${spotRes.dmg}`);
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0125 诱灯鱼全流程通过：远距伪装星尘静卧(仅露异形鱼影) -> 靠近骤然张口伏击 -> 先手识破破隐眩晕(伤 ${spotRes.dmg})，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
