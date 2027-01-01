// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-off-shield.mjs
// SHOTS=目录 保存暂停页和三名角色各持三把武器的逐帧图。
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { SAVE, enter, run, shot } from "./path-bench.mjs";

const save = { ...SAVE, gearOwned: ["path_fire"], gear: { path: "fire" },
  loadout: { hero: "kage", weapon: "whipsword", off: "" }, seals: ["metro", "garden"] };
const shots = process.env.SHOTS;
await run({
  async combat() {
    const page = await enter(save);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world;
      w.skipAreaEntry(); T.fresh(); T.tick(12);
      w.gear.collectShield(false);
      if (w.save.gearOwned.filter(o => o === "off_shield").length !== 1) throw Error("旧档未补发或重复领取");
      g.togglePause();
    });
    await page.click("[data-shield]");
    await shot(page, "wrist-equipped");
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("starblade_adventure_v1")).gear.offShield), true);
    await page.evaluate(() => {
      const g = window.__STARBLADE__;
      g.togglePause();
      T.fresh(T.foe(810), T.foe(710)); T.tick(2);
      g.player.dmgMult = 1; g.audio.muted = false;
    });
    await page.keyboard.press("v");
    const tap = await page.evaluate(() => {
      const g = window.__STARBLADE__, [front, back] = g.enemies;
      T.tick(18);
      return [front.maxHp - front.hp, back.maxHp - back.hp, g.player.guard.up];
    });
    assert.deepEqual(tap, [14, 0, false], "点按只撞正面一次");
    await page.keyboard.press("v");
    await page.evaluate(() => T.tick(16));
    assert.equal(await page.evaluate(() => window.__STARBLADE__.enemies[0].hp), 1e6 - 14, "连点绕过冷却");
    await page.keyboard.down("v");
    const hp = await page.evaluate(() => {
      const g = window.__STARBLADE__, p = g.player;
      T.tick(15);
      const hp = p.hp;
      g.damagePlayer(10, p.x + 60, p.y + 58);
      const a = p.hp, value = p.guard.value;
      g.damagePlayer(10, p.x + 60, p.y + 62);
      const b = p.hp;
      p.invuln = 0;
      g.damagePlayer(10, p.x - 60, p.y);
      const c = p.hp;
      g._syncHud(); g._render();
      return [p.guard.up, value, hp === a, b < a, c < b];
    });
    assert.deepEqual(hp, [true, 65, true, true, true], "90 度边缘与背面");
    await shot(page, "wrist-guard");
    assert.equal(await page.evaluate(() => { T.tick(130); return window.__STARBLADE__.player.guard.broken > 0; }), true);
    await page.keyboard.up("v");
    await page.evaluate(async () => {
      const g = window.__STARBLADE__, p = g.player;
      T.fresh(); T.tick(330);
      if (p.guard.value !== 100) throw Error("休息后没补满");
      const { settingsStore } = await import("/src/settings.js");
      settingsStore.setKeybind("swap", "KeyJ");
    });
    await page.keyboard.down("j");
    assert.equal(await page.evaluate(() => { T.tick(14); return window.__STARBLADE__.player.guard.up; }), true);
    await page.keyboard.up("j");
    assert.equal(await page.evaluate(() => { T.tick(); return window.__STARBLADE__.player.guard.up; }), false);

    const grid = await page.evaluate(async shots => {
      const g = window.__STARBLADE__, w = g.world, p = g.player;
      const { WEAPONS } = await import("/src/weapons.js");
      const { characterStore } = await import("/src/characters.js");
      const { drawRonin } = await import("/src/world/ronin.js");
      const { WEAPON_ART } = await import("/src/world/hero-weapons.js");
      const { wearsShield } = await import("/src/content/off-shield.js");
      const canvas = document.createElement("canvas"), c = canvas.getContext("2d"), size = 180;
      canvas.width = 6 * size; canvas.height = 9 * size;
      c.fillStyle = "#101421"; c.fillRect(0, 0, canvas.width, canvas.height);
      let count = 0, row = 0, calls = 0;
      const paint = WEAPON_ART.swordshield;
      WEAPON_ART.swordshield = (...args) => { calls++; paint(...args); };
      for (const hero of ["kage", "shura", "yuki"]) {
        characterStore.equip(hero);
        for (const id of ["chakram", "flyswords", "whipsword"]) {
          g.selectWeapon(id); T.fresh(); T.tick(12);
          if (!wearsShield(g)) throw Error(id + " 盾没戴上");
          for (let frame = 0; frame < 45; frame++) {
            if (frame === 1) g.hotSwapWeapon();
            if (frame === 18) { g.padShield = true; g.hotSwapWeapon(); }
            T.tick();
            if (frame >= 30 && !p.guard.up) throw Error(id + " 没举盾");
            p.aimAngle = frame < 35 ? 0 : Math.PI;
            const col = [0, 6, 11, 22, 34, 44].indexOf(frame);
            const before = calls;
            c.save(); c.translate((col + 0.5) * size, (row + 0.53) * size); c.scale(1.7, 1.7); c.translate(-p.x, -p.y);
            drawRonin(c, g, false);
            c.restore();
            if (calls !== before + 1) throw Error(hero + id + " 腕盾丢失或重复绘制 " + frame);
            count++;
          }
          g.padShield = false; T.tick(); row++;
        }
      }
      WEAPON_ART.swordshield = paint;
      let refused = 0;
      const toast = g.ui.showToast;
      g.ui.showToast = () => refused++;
      for (const { id } of WEAPONS) {
        if (["chakram", "whipsword", "flyswords"].includes(id)) continue;
        g.selectWeapon(id); g.offHand.refusedAt = -Infinity; g.hotSwapWeapon(); g.hotSwapWeapon();
        if (wearsShield(g) || g.weapon.id !== id) throw Error(id + " 错误启用腕盾");
      }
      g.ui.showToast = toast;
      return { count, refused, errors: g.frameErrorCount || 0, image: shots ? canvas.toDataURL() : null };
    }, !!shots);
    if (shots) writeFileSync(shots + "/wrist-grid.png", Buffer.from(grid.image.split(",")[1], "base64"));
    assert.deepEqual([grid.count, grid.refused, grid.errors], [405, 0, 0]); // 修罗背后有第二把，用不上盾的兵器按 V 就是换刀
  },
  async gift() {
    const page = await enter({ ...save, seals: ["metro"] });
    await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world;
      w.skipAreaEntry(); T.fresh(); T.tick(6);
      if (w.save.gearOwned.includes("off_shield")) throw Error("过早发盾");
      w.save.seals.push("garden"); w.gear.collectShield(true); w.gear.collectShield(true);
      T.tick(130);
    });
    assert.equal(await page.textContent("#relic-name"), "铁匠腕盾");
    await page.click("#relic-wear");
    const report = await page.evaluate(async () => {
      const g = window.__STARBLADE__, p = g.player, w = g.world;
      const { magicOf } = await import("/src/content/paths/magic.js");
      const { wearsShield } = await import("/src/content/off-shield.js");
      const check = (yes, msg) => { if (!yes) throw Error(msg); };
      check(wearsShield(g) && !w.gear.card.waiting.length, "赠礼未戴上或重复");
      for (const path of ["fire", "bolt"]) {
        w.save.gear.path = path;
        for (const x of [822, 950, 1080]) { T.fresh(T.foe(x)); p.x = x - 62; T.finish(); }
        const s = magicOf(g);
        check(s.owner === path && s.seeds.length === 1, path + " 未限制为一枚");
        g.keys.add("KeyV"); g.hotSwapWeapon(); T.tick(24);
        check(p.guard.up, "魔法测试时没有举盾");
        g.events.emit("right", { foes: g.enemies });
        check(s.seeds.length === 1, path + " 举盾时误触发");
        g.keys.delete("KeyV"); T.tick(1);
        g.events.emit("right", { foes: g.enemies });
        check(!s.seeds.length, path + " 收盾后不能引爆");
      }
      g.selectDifficulty("shura"); g.meta.setWeapon(g.weapon.id, "katana");
      T.fresh(); T.tick(10); g.hotSwapWeapon(1, true);
      check(g.weapon.id === "whipsword", "滚轮绕过副手占位");
      w.busyNearby = true;
      check(!w.gear.wearShield(false), "交战中换盾");
      w.busyNearby = false;
      check(w.gear.wearShield(false), "卸盾失败");
      g.hotSwapWeapon();
      return [g.weapon.id, g.meta.data.offWeapon, w.save.gear.offShield];
    });
    assert.deepEqual(report, ["katana", "whipsword", false]);
  },
}, "腕盾通过：旧档与赠礼、九种搭配 405 帧、盾撞、方向、疲劳、改键、修罗换刃和魔法代价");
