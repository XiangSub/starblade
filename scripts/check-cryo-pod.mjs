// V0128 冬眠舱：定时解冻放出霜械援军；提前砍碎能阻止出兵少打一波，但会泄漏持续降体温的寒霜冻气云 + 双 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(19220 + Math.floor(Math.random() * 180));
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

  // 场景 A：投放两座冬眠舱 -> 提前挥刀砍碎右侧冬眠舱 -> 验证零援军出舱 + 当场泄漏寒霜冻气云 + 站云内体温急降！
  const shatterRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const ff = window.__STARBLADE_FROST_FLEET__;
    const bt = window.__STARBLADE_BODY_TEMP__;
    g.audio.muted = true;
    if (window.__STARBLADE_COMPANION__) window.__STARBLADE_COMPANION__.update = () => {};
    localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true }));
    document.getElementById("btn-adventure")?.click();
    await new Promise(r => setTimeout(r, 220));
    if (g.world) { g.world.save.introSeen = true; g.world.introStep = -1; g.world.talk = null; }
    if (g.mode === "paused") g.togglePause?.();
    document.getElementById("pause-overlay")?.classList.add("hidden");
    if (g.world?.map?.cars) g.world.map.cars.length = 0;
    g.player.invuln = 1e9;
    g._clearBullets();
    g.enemies.length = 0;
    ff._reset();

    const p = g.player;
    p.x = 460; p.y = 360; p.vx = 0; p.vy = 0; p.aimAngle = 0;
    bt.state.temp = 100;
    bt.state.frozenTimer = 0;

    // 左侧 podKeep 保留用来展示完整冬眠舱倒计时 & 下一步定时解冻；右侧 podBreak 供主角提前砍碎！
    const podKeep = ff.spawnCryoPod(305, 345, { thawDuration: 6.0, thawTimer: 3.4, spawnTypes: ["cryo_sprayer", "frost_hermit"] });
    const podBreak = ff.spawnCryoPod(528, 360, { thawDuration: 6.0, thawTimer: 5.2, spawnTypes: ["cryo_sprayer", "frost_hermit"] });

    let earlyEvt = 0;
    let thawEvt = 0;
    const unsub1 = g.events.on("frost:pod_shattered_early", () => earlyEvt++);
    const unsub2 = g.events.on("frost:pod_thawed", () => thawEvt++);

    // 提前砍碎右侧冬眠舱（不让它解冻出兵）
    for (let k = 0; k < 5 && podBreak.hp > 0; k++) {
      p.aimAngle = 0; p.slashCd = 0; p.comboStep = k % 3;
      g._trySlash();
      for (let f = 0; f < 4; f++) g._stepPlaying(1 / 60);
    }

    const enemiesAfterShatter = g.enemies.map(e => e.type);
    const gasCloudsAfterShatter = ff.cryoGasClouds.length;

    // 让主角站在刚泄漏的冻气云内 1.0 秒，实测体温因冻气显著骤降！
    p.x = 512; p.y = 360; p.vx = 0; p.vy = 0;
    bt.state.temp = 96;
    const tempBefore = bt.state.temp;
    for (let f = 0; f < 60; f++) g._stepPlaying(1 / 60);
    const tempAfter = bt.state.temp;

    unsub1(); unsub2();

    // 固定镜头取景：左侧完整冬眠舱正在临近解冻（清晰看到舱内剪影与倒计时条）+ 右侧提前砍碎泄漏的蓝色冻气云 + 站在云缘的浪人！
    podKeep.thawTimer = 1.85;
    p.x = 450; p.y = 365; p.vx = 0; p.vy = 0;
    g.camX = 435; g.camY = 360;
    g._render();
    return {
      earlyEvt,
      thawEvt,
      enemiesAfterShatter,
      gasCloudsAfterShatter,
      tempBefore,
      tempAfter,
      tempDrop: +(tempBefore - tempAfter).toFixed(1),
      podsShatteredEarly: ff.stats.podsShatteredEarly,
    };
  });

  assert.equal(shatterRes.earlyEvt, 1, "提前砍碎冬眠舱应触发 frost:pod_shattered_early 事件");
  assert.equal(shatterRes.thawEvt, 0, "提前砍碎不应触发解冻出兵");
  assert.deepEqual(shatterRes.enemiesAfterShatter, ["cryo_pod"], `砍碎一座舱后应只剩另一座未碎冬眠舱，零援军出舱，实际: ${shatterRes.enemiesAfterShatter}`);
  assert.equal(shatterRes.gasCloudsAfterShatter, 1, "提前砍碎必须当场泄漏 1 团冻气云");
  assert.ok(shatterRes.tempDrop >= 26, `站在泄漏冻气云内 1s 体温应剧降 (>=26°)，实际仅降 ${shatterRes.tempDrop}°`);
  await page.screenshot({ path: "/tmp/starblade-v0128-pod-shatter-gas.png" });

  // 场景 B：不砍左侧冬眠舱，等它倒计时归零 -> 自动解冻破门，放出 2 名霜械舰队援军，且不额外漏冻气！
  const thawRes = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const ff = window.__STARBLADE_FROST_FLEET__;
    const gasLeaksBefore = ff.stats.cryoGasLeaks;
    const pod = g.enemies.find(e => e.type === "cryo_pod");
    if (!pod) return { ok: false, reason: "no pod" };
    pod.thawTimer = 0.25;

    let spawnedFromEvent = 0;
    const unsub = g.events.on("frost:pod_thawed", ({ spawned }) => { spawnedFromEvent = spawned?.length || 0; });
    for (let f = 0; f < 120 && !spawnedFromEvent; f++) g._stepPlaying(1 / 60); // 前面刚碎过舱，慢动作里倒计时走得慢
    unsub();

    // 清晰构图拍出解冻破门放出的 2 名霜械援军（冷凝喷射兵 + 冰壳寄居蟹）！
    const types = g.enemies.map(e => e.type);
    g.camX = 390; g.camY = 355;
    g._render();
    return {
      ok: true,
      spawnedFromEvent,
      enemyTypes: types,
      podsThawed: ff.stats.podsThawed,
      gasLeaksAfter: ff.stats.cryoGasLeaks,
      gasLeaksBefore,
    };
  });

  assert.equal(thawRes.ok, true, "应存在待解冻冬眠舱");
  assert.equal(thawRes.spawnedFromEvent, 2, `定时解冻应放出 2 名援军，实际 ${thawRes.spawnedFromEvent}`);
  assert.ok(thawRes.enemyTypes.includes("cryo_sprayer") && thawRes.enemyTypes.includes("frost_hermit"), `解冻后场上应出现冷凝喷射兵与冰壳寄居蟹，实际: ${thawRes.enemyTypes}`);
  assert.equal(thawRes.gasLeaksAfter, thawRes.gasLeaksBefore, "正常解冻不应触发碎舱冻气泄漏");
  await page.screenshot({ path: "/tmp/starblade-v0128-pod-thaw-spawn.png" });
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0128 冬眠舱全流程通过：提前碎舱少打一波(0 援军) + 泄漏冻气云 1s 降体温 ${shatterRes.tempDrop}° + 定时解冻放出 [${thawRes.enemyTypes.join(", ")}]，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
