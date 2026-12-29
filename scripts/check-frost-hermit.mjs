// V0126 冰壳寄居蟹：正面免疫(0 伤) -> 弹反掀翻/绕后打飞冰壳 -> 无壳寄居蟹冲去抢走同伴的冰壳 + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(19190 + Math.floor(Math.random() * 180));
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

  // 场景 A：正面攻击冰壳寄居蟹严格免疫(0 伤) -> 绕后或弹反掀翻打飞冰壳 -> 拍“无壳寄居蟹疯狂扑向带壳同伴抢壳”截图！
  const frontAndKnockRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const ff = window.__STARBLADE_FROST_FLEET__;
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

    if (g.world?.map?.cars) g.world.map.cars.length = 0;
    const p = g.player;
    // 蟹 A 面朝左 (angle = π) 正对站在左侧的主角 (340, 360)
    p.x = 340; p.y = 360; p.vx = 0; p.vy = 0; p.aimAngle = 0;
    const crabA = createEnemy("frost_hermit", 435, 360, 1);
    const crabB = createEnemy("frost_hermit", 565, 360, 1);
    crabA.hp = crabA.maxHp = 500; crabA.angle = Math.PI; crabA.alert = true;
    crabB.hp = crabB.maxHp = 500; crabB.angle = Math.PI; crabB.alert = true;
    g.enemies = [crabA, crabB];

    // 1) 正面硬砍 -> 严格 0 伤害（正面免疫！）
    const hpBeforeFront = crabA.hp;
    g.damageEnemy(crabA, 80, false, 0, 0, false);
    const frontDmg = hpBeforeFront - crabA.hp;

    // 2) 绕后重击 -> 造成 +35% 绕后伤害并把冰壳打飞！
    p.x = 495; p.y = 360; p.aimAngle = Math.PI;
    const hpBeforeBack = crabA.hp;
    g.damageEnemy(crabA, 60, true, 0, 0, false);
    const backDmg = hpBeforeBack - crabA.hp;
    const shellLost = !crabA.hasShell;

    // 3) 提前挂好抢壳事件监听，等短暂眩晕结束，蟹 A 惊慌冲向带壳同伴蟹 B 准备抢壳 -> 拍第 1 张截图！
    window.__V0126_STEAL__ = null;
    g.events.on("frost:hermit_steal_shell", ev => { window.__V0126_STEAL__ = { stoleFromEnemy: ev.stoleFromEnemy }; });
    crabA.stunTimer = 0;
    crabB.stunTimer = 2.0; // 让同伴蟹 B 留在右侧方便拍清抢壳全过程
    p.x = 335; p.y = 360; p.aimAngle = 0;
    for (let i = 0; i < 12; i++) g._stepPlaying(1 / 60);
    g.camX = 455; g.camY = 360;
    g._render();

    return {
      frontDmg,
      backDmg,
      shellLost,
      droppedShells: ff.droppedShells.length,
      crabAState: crabA.state,
    };
  });

  assert.equal(frontAndKnockRes.frontDmg, 0, `冰壳寄居蟹正面必须完全免疫(0 伤)，实际 ${frontAndKnockRes.frontDmg}`);
  assert.ok(frontAndKnockRes.backDmg >= 78, `绕后攻击应造成 +35% 伤害 (60 -> 81)，实际 ${frontAndKnockRes.backDmg}`);
  assert.equal(frontAndKnockRes.shellLost, true, "绕后打空冰壳耐久必须把壳打飞");
  assert.ok(frontAndKnockRes.droppedShells >= 1, "被打飞的冰壳应滚落在场地上");
  assert.equal(frontAndKnockRes.crabAState, "steal_shell", "无壳蟹必须立刻进入抢壳行为");
  await page.screenshot({ path: "/tmp/starblade-v0126-hermit-naked.png" });

  // 场景 B：继续推进让无壳蟹 A 冲到同伴蟹 B 面前 -> 真的抢走同伴蟹 B 的壳（先拍清晰抢壳瞬间截图，再另测弹反掀翻！）
  const stealRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const ff = window.__STARBLADE_FROST_FLEET__;
    const [crabA, crabB] = g.enemies;

    for (let i = 0; i < 65; i++) {
      if (window.__V0126_STEAL__) break;
      g._stepPlaying(1 / 60);
    }
    g._stepPlaying(1 / 60);
    g._stepPlaying(1 / 60);
    g.camX = 485; g.camY = 360;
    g._render();

    return {
      stealEv: window.__V0126_STEAL__,
      hasShellAfterSteal: !!crabA.hasShell,
      donorLostShell: !crabB.hasShell,
      stats: ff.getDiagnostics().stats,
    };
  });

  assert.ok(stealRes.stealEv && stealRes.stealEv.stoleFromEnemy === true, `无壳寄居蟹必须冲上去抢走同伴的壳：${JSON.stringify(stealRes)}`);
  assert.equal(stealRes.hasShellAfterSteal, true, "抢壳成功后蟹 A 必须重新戴上冰壳");
  assert.equal(stealRes.donorLostShell, true, "被抢壳的同伴蟹 B 必须失去冰壳");
  await page.screenshot({ path: "/tmp/starblade-v0126-hermit-steal.png" });

  // 场景 C：验证弹反事件能直接掀翻刚抢到新壳的蟹 A！
  const parryFlipRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const crabA = g.enemies[0];
    g.events.emit("parry", { player: g.player, enemies: [crabA], bullets: [] });
    return { flippedByParry: !crabA.hasShell };
  });
  assert.equal(parryFlipRes.flippedByParry, true, "弹反必须能直接掀翻并击飞寄居蟹冰壳");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0126 冰壳寄居蟹全流程通过：正面免疫(0 伤) -> 绕后破壳(${frontAndKnockRes.backDmg} 伤) -> 狂奔抢走同伴冰壳 -> 弹反直接掀翻，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
