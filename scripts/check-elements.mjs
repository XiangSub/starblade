// V0110 元素底层：验证冰/火/雷/毒/光/暗六大元素共用一套附着、叠层上限、保鲜期衰减、周期 DoT、易伤增幅、暗蚀爆裂与反应挂载 + 1280x720 截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  ELEMENT_IDS,
  ELEMENT_DEFS,
  applyElement,
  consumeElement,
  stepElements,
  getElementStacks,
  getActiveElements,
  computeElementDamageAmp,
} from "../src/elements.js";

// 1. 纯六元素统一附着、叠层、上限、消耗与衰减校验
{
  assert.deepEqual([...ELEMENT_IDS], ["ice", "fire", "lightning", "poison", "light", "dark"]);
  const dummy = { hp: 500, maxHp: 500, isBoss: false };

  // 六种元素走同一套 applyElement 接口，全部正常附着、叠层且严格封顶 maxStacks=10
  for (const id of ELEMENT_IDS) {
    const r1 = applyElement(dummy, id, 3);
    assert.equal(r1.ok, true);
    assert.equal(r1.firstAttach, true);
    assert.equal(r1.stacks, 3);
    const r2 = applyElement(dummy, id, 12);
    assert.equal(r2.stacks, ELEMENT_DEFS[id].maxStacks, `${id} 叠层不得超过上限`);
    assert.equal(r2.capped, true);
  }
  assert.equal(getActiveElements(dummy).length, 6, "同一目标可同时附着六大元素");
  assert.ok(computeElementDamageAmp(dummy) >= 1.85, `雷+光满层易伤增幅应生效：${computeElementDamageAmp(dummy)}`);

  // 消耗 6 层火 -> 剩余 4 层
  const c = consumeElement(dummy, "fire", 6);
  assert.equal(c.consumed, 6);
  assert.equal(getElementStacks(dummy, "fire"), 4);

  // 推进足够久（16s）：保鲜期过后六大元素按各自 decayPerSec 全部自然衰减归零清空，期间火/毒触发周期 DoT tick！
  let fireTicks = 0, poisonTicks = 0;
  for (let i = 0; i < 160; i++) {
    const { ticks } = stepElements(dummy, 0.1);
    for (const t of ticks) {
      if (t.element === "fire") fireTicks++;
      if (t.element === "poison") poisonTicks++;
    }
  }
  assert.ok(fireTicks >= 4 && poisonTicks >= 8, `火/毒应按统一规则结算周期跳伤：fire=${fireTicks}, poison=${poisonTicks}`);
  assert.equal(getActiveElements(dummy).length, 0, "超时后六大元素必须全部衰减清空");
  console.log(`[PASS] 纯六元素底层通过：冰/火/雷/毒/光/暗共用附着/上限/消耗/衰减规则，火跳 ${fireTicks} 次、毒跳 ${poisonTicks} 次，最终全部清零`);
}

// 2. 浏览器实机验证（同屏展示六大元素叠层矢量芯片 + 火/毒跳伤 + 雷/光易伤 + 暗满 10 层爆裂 + 自定义反应注册 + 1280x720 截图）
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(19010 + Math.floor(Math.random() * 180));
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
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_ELEMENTS__, null, { timeout: 15000 });

  const liveRes = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const el = window.__STARBLADE_ELEMENTS__;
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

    const p = g.player;
    p.x = 345; p.y = 385; p.vx = 0; p.vy = 0; p.aimAngle = 0;

    // 排布 3 名敌人分组展示全部 6 大元素矢量叠层芯片（每敌 2-3 个芯片清晰不拥挤）：
    const e1 = createEnemy("rusher", 475, 290, 1); // 冰 + 火
    const e2 = createEnemy("rusher", 555, 385, 1); // 雷 + 毒
    const e3 = createEnemy("rusher", 475, 480, 1); // 光 + 暗
    for (const o of [e1, e2, e3]) { o.hp = o.maxHp = 2000; o.stunTimer = 4.0; o.knockImmune = true; }
    g.enemies = [e1, e2, e3];

    // 测试自定义反应挂载（如 V0147 冰火热震接口）
    let customReactionCount = 0;
    el.registerReaction("ice", "fire", () => { customReactionCount++; return { tag: "thermal_shock" }; });

    el.apply(e1, "ice", 3);
    el.apply(e1, "fire", 5);
    el.apply(e2, "lightning", 6);
    el.apply(e2, "poison", 4);
    el.apply(e3, "light", 5);
    el.apply(e3, "dark", 7);

    // 验证雷(6层=+30%)易伤真实生效：对比无元素基伤 vs 雷附着伤害
    const hp2Before = e2.hp;
    g.damageEnemy(e2, 100, false, 0, 0, false);
    const lightningAmpDmg = hp2Before - e2.hp;

    // 拍第 1 张截图：同屏清晰展示冰/火/雷/毒/光/暗六大元素矢量徽记与叠层衰减条！
    if (g.vfx?.texts) g.vfx.texts.length = 0;
    g.camX = 465; g.camY = 385;
    g._render();

    // 继续给 e3 补 4 层暗（叠满 10 层触发「暗蚀爆裂」！）并推进 1.0 秒验证火/毒跳伤！
    const hp1Pre = e1.hp, hp2Pre = e2.hp, hp3Pre = e3.hp;
    el.apply(e3, "dark", 4);
    const darkBurstDmg = hp3Pre - e3.hp;
    for (let i = 0; i < 60; i++) g._stepPlaying(1 / 60);
    const fireDotDmg = hp1Pre - e1.hp;
    const poisonDotDmg = hp2Pre - e2.hp;

    return {
      customReactionCount,
      lightningAmpDmg,
      darkBurstDmg,
      fireDotDmg,
      poisonDotDmg,
      diag: el.getDiagnostics(),
    };
  });

  assert.ok(liveRes.customReactionCount >= 1, "registerReaction 反应扩展接口必须正常触发");
  assert.ok(liveRes.lightningAmpDmg >= 128, `6 层雷易伤(+30%)应让 100 伤放大到 ~130，实际 ${liveRes.lightningAmpDmg}`);
  assert.ok(liveRes.darkBurstDmg >= 100, `暗元素叠满 10 层必须触发暗蚀爆裂，实际伤害 ${liveRes.darkBurstDmg}`);
  assert.ok(liveRes.fireDotDmg >= 20, `火元素必须触发周期灼烧跳伤，实际 ${liveRes.fireDotDmg}`);
  assert.ok(liveRes.poisonDotDmg >= 15, `毒元素必须触发周期腐蚀跳伤，实际 ${liveRes.poisonDotDmg}`);
  assert.equal(liveRes.diag.stats.darkBursts, 1);

  // 重排清澈阵型拍高清 6 元素全览截图（不让爆裂飘字遮住六枚芯片）
  await page.evaluate(() => {
    const g = window.__STARBLADE__;
    const el = window.__STARBLADE_ELEMENTS__;
    const [e1, e2, e3] = g.enemies;
    if (e1 && e2 && e3) {
      e1.x = 475; e1.y = 285; e2.x = 565; e2.y = 385; e3.x = 475; e3.y = 485;
      el.apply(e1, "ice", 3); el.apply(e1, "fire", 5);
      el.apply(e2, "lightning", 6); el.apply(e2, "poison", 4);
      el.apply(e3, "light", 5); el.apply(e3, "dark", 7);
      if (g.vfx?.texts) g.vfx.texts.length = 0;
      g.camX = 465; g.camY = 385;
      g._render();
    }
  });
  await page.screenshot({ path: "/tmp/starblade-v0110-elements-six.png" });
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  console.log(`[PASS] V0110 元素底层全流程通过：六元素统一附着/上限/衰减 + 雷易伤(${liveRes.lightningAmpDmg}) + 暗爆(${liveRes.darkBurstDmg}) + 火/毒跳伤(${liveRes.fireDotDmg}/${liveRes.poisonDotDmg}) + 反应扩展，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
