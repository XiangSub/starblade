// V0261 铸造工坊自动化验证：
// 1. 纯逻辑验证：工坊 Lv.0→Lv.3 升级与槽位上限（0→1→2→3）、Lv.3 省料 15%、打造永久外观与起始部件、槽位限制与替换。
// 2. 实机浏览器验证：据点界面进入铸造工坊（1280×720 零溢出）、扩建至 Lv.3、打造永久外观与 3 件起始部件（刃/柄/芯）并装配。
// 3. 实机战斗验证：开局自动应用起始部件数值加成（伤害/暴击/攻速/移速/生命上限/起始星盾），并渲染永久外观特效；清关与击杀精英/头目自动掉落熔铸材料；刷新后数据完整保留。
// 4. 截取「铸造工坊界面」与「永久外观实机战斗」两张 1280×720 实机图供视觉 QA 核验。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-foundry.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const F = await import("../src/foundry.js");
const ROOT = new URL("../", import.meta.url);
const SHOT_UI = "/tmp/starblade-v0261-foundry-ui.png";
const SHOT_COMBAT = "/tmp/starblade-v0261-foundry-combat.png";

// 1) Pure data & rule checks
{
  const d = F.createFoundryData(null);
  assert.equal(d.level, 0);
  assert.equal(F.getFoundrySlotLimit(0), 0);
  assert.equal(F.getFoundrySlotLimit(1), 1);
  assert.equal(F.getFoundrySlotLimit(2), 2);
  assert.equal(F.getFoundrySlotLimit(3), 3);
  assert.equal(F.canUpgradeFoundry(d, 5).ok, false);
  assert.equal(F.canUpgradeFoundry(d, 10).ok, true);
  assert.equal(F.canForgeItem(d, "cosmetic", "ember_halo").reason, "level");
  d.level = 1;
  d.materials = { slag_iron: 10, cinder_coal: 10, quench_oil: 10, molten_core: 10, titan_rivet: 10, dragon_ember: 10 };
  const f1 = F.forgeItem(d, "part", "part_serrated_edge");
  assert.equal(f1.ok, true);
  assert.equal(d.equippedParts.blade, "part_serrated_edge");
  const f2 = F.forgeItem(d, "part", "part_oiled_grip");
  assert.equal(f2.ok, true);
  // Lv.1 only has 1 slot so 2nd forged part should NOT auto-equip
  assert.equal(d.equippedParts.grip, null);
  assert.equal(F.equipFoundryPart(d, "part_oiled_grip").reason, "slot_limit");
  // Upgrade to Lv.3 -> 3 slots + 15% discount
  d.level = 3;
  const discCost = F.effectiveForgeCost({ molten_core: 3, titan_rivet: 2, dragon_ember: 2 }, 3);
  assert.equal(discCost.molten_core, 3); // round(2.55) = 3
  const bigCost = F.effectiveForgeCost({ slag_iron: 10 }, 3);
  assert.equal(bigCost.slag_iron, 9);
  assert.equal(F.equipFoundryPart(d, "part_oiled_grip").ok, true);
  const f3 = F.forgeItem(d, "part", "part_dragon_core");
  assert.equal(f3.ok, true);
  assert.equal(d.equippedParts.core, "part_dragon_core");
  assert.equal(F.getEquippedPartList(d).length, 3);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(17780 + Math.floor(Math.random() * 200));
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
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });

  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_STRONGHOLD__ && window.__STARBLADE_FOUNDRY__, null, { timeout: 15000 });

  // Clear save state & verify baseline stats before Foundry parts
  const baseline = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    g.audio.muted = true;
    localStorage.removeItem("starblade_foundry_v1");
    localStorage.removeItem("starblade_stronghold_v1");
    g.selectWeapon("hammer");
    g.startRun(true, false, "campaign", 2026261);
    const p = g.player;
    const base = {
      dmgMult: p.dmgMult, critChance: p.critChance, atkSpeedMult: p.atkSpeedMult,
      speedMult: p.speedMult, maxHp: p.maxHp, shieldReady: p.shieldReady,
    };
    g.returnToTitle();
    return base;
  });

  // Open Stronghold -> click Foundry button -> verify zero overflow
  await page.click("#btn-armory");
  await page.waitForTimeout(80);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(80);
  assert.equal(await page.locator("#sh-open-foundry").count(), 1, "据点界面缺少铸造工坊入口按钮");
  await page.click("#sh-open-foundry");
  await page.waitForTimeout(100);

  // Upgrade to Lv.3, test live drop hooks, forge cosmetics & starting parts, then screenshot Foundry UI!
  const uiReport = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const sh = window.__STARBLADE_STRONGHOLD__;
    const fd = window.__STARBLADE_FOUNDRY__;
    const { skinStore } = await import("/src/skins.js");

    // Verify combat drop hooks work cleanly
    const slagBefore = fd.store.data.materials.slag_iron || 0;
    g.sandbox = false;
    g.events.emit("clear", { stage: 4 });
    g.events.emit("kill", { enemy: { isBoss: true } });
    const dropGain = {
      slag: (fd.store.data.materials.slag_iron || 0) - slagBefore,
      titan: fd.store.data.materials.titan_rivet || 0,
      dragon: fd.store.data.materials.dragon_ember || 0,
    };

    // Grant Stronghold building materials (10 + 24 + 48 = 82) + extra forge mats
    sh.addMaterials(90);
    fd.store.addMaterials({
      slag_iron: 24, cinder_coal: 20, quench_oil: 16,
      molten_core: 16, titan_rivet: 12, dragon_ember: 10,
    });
    fd.upgrade(); fd.upgrade(); fd.upgrade();

    // Forge permanent cosmetics (all 4!)
    const rCos1 = fd.forge("cosmetic", "ember_halo");
    const rCos2 = fd.forge("cosmetic", "quench_cloak");
    const rCos3 = fd.forge("cosmetic", "anvil_crest");
    const rCos4 = fd.forge("cosmetic", "dragon_forge_aura");

    // Forge 3 starting parts across blade / grip / core slots (all auto-equip at Lv.3!)
    const rP1 = fd.forge("part", "part_serrated_edge");
    const rP2 = fd.forge("part", "part_oiled_grip");
    const rP3 = fd.forge("part", "part_dragon_core");

    fd.render();

    const ov = document.getElementById("foundry-overlay");
    const modal = ov.querySelector(".fd-modal").getBoundingClientRect();
    const buttonsInView = [...ov.querySelectorAll("button")]
      .filter(b => b.getBoundingClientRect().width > 0)
      .every(b => {
        const r = b.getBoundingClientRect();
        return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
      });
    return {
      dropGain,
      level: fd.store.data.level,
      forgedCosmetics: [rCos1.ok, rCos2.ok, rCos3.ok, rCos4.ok],
      forgedParts: [rP1.ok, rP2.ok, rP3.ok],
      equippedCosmetics: fd.store.getEquippedCosmetics(),
      equippedParts: fd.store.getEquippedParts().map(p => p.id),
      solarUnlocked: skinStore.isUnlocked("solar_emperor"),
      abyssUnlocked: skinStore.isUnlocked("abyssal_ember"),
      modal: { l: Math.round(modal.left), t: Math.round(modal.top), r: Math.round(modal.right), b: Math.round(modal.bottom) },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView,
    };
  });
  await page.waitForTimeout(80);
  await page.screenshot({ path: SHOT_UI });

  // Start real combat & verify Starting Parts apply + Permanent Cosmetics render!
  const combatReport = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const fd = window.__STARBLADE_FOUNDRY__;
    const { createEnemy } = await import("/src/enemies.js");
    fd.close();
    window.__STARBLADE_STRONGHOLD__?.close?.();

    let appliedEvent = null;
    const off = g.events.on("foundry:applied", d => { appliedEvent = d; });
    g.selectWeapon("hammer");
    g.startRun(true, false, "campaign", 2026261);
    off();

    g.player.invuln = 1e9; g.pillars = []; g.barrels = [];
    g.player.x = 520; g.player.y = 430; g.camX = 640; g.camY = 430;
    g.mouseX = g.viewW * 0.5 + 240; g.mouseY = g.viewH * 0.5;
    const foe = createEnemy("warden", 880, 430, 2);
    foe.hp = foe.maxHp = 2000; foe.speed = 0; foe.stateTimer = 999; foe.knockImmune = true;
    g.enemies = [foe]; g.enemyGrid.rebuild(g.enemies);
    // Run steadily rightward across open floor so all 4 forged cosmetics shine with zero overlap!
    g.keys.clear(); g.keys.add("KeyD");
    for (let i = 0; i < 24; i++) {
      g.hitstop = 0;
      g._stepPlaying(1 / 60);
      g._render();
    }
    g.keys.clear();
    g.camX = g.player.x + 40; g.camY = g.player.y;
    g._render();

    const p = g.player;
    return {
      appliedEventParts: appliedEvent?.parts || [],
      dmgMult: p.dmgMult,
      critChance: p.critChance,
      atkSpeedMult: p.atkSpeedMult,
      speedMult: p.speedMult,
      maxHp: p.maxHp,
      hp: p.hp,
      shieldReady: p.shieldReady,
      foundryParts: p.foundryParts || [],
    };
  });
  await page.screenshot({ path: SHOT_COMBAT });

  // Reload & verify persistence
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE_FOUNDRY__, null, { timeout: 15000 });
  const persisted = await page.evaluate(() => {
    const fd = window.__STARBLADE_FOUNDRY__;
    return {
      level: fd.store.data.level,
      cosmetics: fd.store.data.unlockedCosmetics.length,
      equippedCosmetics: fd.store.data.equippedCosmetics.length,
      parts: fd.store.data.unlockedParts.length,
      equippedParts: fd.store.getEquippedParts().map(p => p.id),
    };
  });

  console.log(JSON.stringify({ baseline, uiReport, combatReport, persisted }, null, 2));
  assert.deepEqual(errors, [], `Console/page errors: ${errors.join(" | ")}`);
  assert.ok(uiReport.dropGain.slag >= 2 && uiReport.dropGain.titan >= 2 && uiReport.dropGain.dragon >= 1, "Combat forge material drops missing");
  assert.equal(uiReport.level, 3);
  assert.deepEqual(uiReport.forgedCosmetics, [true, true, true, true]);
  assert.deepEqual(uiReport.forgedParts, [true, true, true]);
  assert.equal(uiReport.solarUnlocked, true, "Anvil Crest should unlock solar_emperor skin");
  assert.equal(uiReport.abyssUnlocked, true, "Dragon Furnace should unlock abyssal_ember skin");
  assert.ok(uiReport.modal.l >= 0 && uiReport.modal.t >= 0 && uiReport.modal.r <= 1280 && uiReport.modal.b <= 720, `Foundry modal out of 1280x720 bounds: ${JSON.stringify(uiReport.modal)}`);
  assert.ok(uiReport.overflow.sw <= uiReport.overflow.iw && uiReport.overflow.sh <= uiReport.overflow.ih, "Foundry UI overflow");
  assert.equal(uiReport.buttonsInView, true, "Foundry buttons clipped out of viewport");
  assert.equal(combatReport.foundryParts.length, 3);
  assert.ok(combatReport.dmgMult > baseline.dmgMult * 1.19, `dmgMult boost missing: ${baseline.dmgMult} -> ${combatReport.dmgMult}`);
  assert.ok(combatReport.critChance >= baseline.critChance + 0.049, `critChance boost missing`);
  assert.ok(combatReport.atkSpeedMult > baseline.atkSpeedMult * 1.11, `atkSpeedMult boost missing`);
  assert.ok(combatReport.speedMult > baseline.speedMult * 1.07, `speedMult boost missing`);
  assert.equal(combatReport.maxHp, baseline.maxHp + 25, `maxHp +25 missing`);
  assert.equal(combatReport.shieldReady, true, "Dragon Core starting shield missing");
  assert.equal(persisted.level, 3);
  assert.equal(persisted.cosmetics, 4);
  assert.equal(persisted.parts, 3);
  assert.equal(persisted.equippedParts.length, 3);

  console.log("V0261 Stronghold Foundry verification PASSED!");
} finally {
  server.kill();
  await browser?.close();
}
