// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-uniques.mjs
import assert from "node:assert/strict";
import { SAVE, enter, run, shot } from "./path-bench.mjs";
import { UNIQUES } from "../src/content/uniques.js";

const tasks = Object.fromEntries(UNIQUES.map(o => [o.region, [0, 1, 2]]));
const ready = { ...SAVE, tasks, gearOwned: ["path_martial", "path_fire", "path_bolt"] };
const checks = {
  async gifts() {
    const page = await enter({ ...SAVE, tasks, keys: SAVE.keys.slice(0, 3) });
    await page.evaluate(async () => {
      const g = window.__STARBLADE__, w = g.world;
      w.skipAreaEntry(); T.fresh(); T.tick(6);
      const { UNIQUES } = await import("/src/content/uniques.js");
      if (UNIQUES.some(o => w.gear.isOwned(o.id))) throw Error("四把钥匙没齐就领了遗物");
      w.save.tasks = {};
      w.save.keys = ["harbor", "market", "forge", "ice"];
      const { NPC_SCRIPTS } = await import("/src/world/dialogue.js");
      window.ask = NPC_SCRIPTS.fortune.choices.find(o => o.label.includes("遗物"));
    });
    for (const item of UNIQUES) {
      await page.evaluate(({ region, name, id }) => {
        const g = window.__STARBLADE__, w = g.world;
        if (!ask.when(w) || !ask.reply("", false, w).includes(name)) throw Error("盲眼周线索错误 " + name);
        const map = w._mapOf(region);
        w._load(map, map.start); w.skipAreaEntry(); g.enemies = [];
        if (w.gear.buyOrEquip("relic", id)) throw Error("能买隐藏遗物");
        g.player.slashSwingTimer = 0.1;
        for (const at of map.task.at) {
          if (w.gear.isOwned(id)) throw Error("机关没做完就发放");
          w._work(o => o === at);
        }
        w.gear.collectUniques(true);
        if (w.gear.card.waiting.length !== 1 || !JSON.parse(localStorage.starblade_adventure_v1).gearOwned.includes(id)) throw Error("重复领取或未落盘");
        w.busyNearby = false; w.gear.card.update(2);
      }, item);
      assert.equal(await page.textContent("#relic-name"), item.name);
      assert.ok((await page.textContent("#relic-card")).includes(item.story));
      assert.ok(await page.isHidden("#hud"), "遗物卡后还看得见战斗界面");
      if (process.env.SHOTS) await page.waitForTimeout(360);
      await shot(page, item.id);
      await page.click("#relic-wear");
      assert.equal(await page.evaluate(() => window.__STARBLADE__.world.save.gear.relic), item.id);
    }
    assert.ok(await page.evaluate(() => !ask.when(window.__STARBLADE__.world)));
  },
  async old() {
    const page = await enter(ready);
    await page.evaluate(async () => {
      const g = window.__STARBLADE__, w = g.world, p = g.player;
      const { UNIQUES } = await import("/src/content/uniques.js");
      const stats = () => [p.maxHp, p.hp, p.dmgMult, p.atkSpeedMult, p.speedMult, p.maxDashes].join();
      const before = stats();
      for (const def of UNIQUES) {
        w.gear.collectUniques(false);
        if (w.save.gearOwned.filter(id => id === def.id).length !== 1) throw Error("旧档补发 " + def.id);
        for (let i = 0; i < 20; i++) {
          if (!w.gear.wear("relic", def.id) || !w.gear.wear("relic", "relic_none") || before !== stats()) throw Error("穿脱属性漂移 " + def.id);
        }
      }
    });
  },
  async ink() {
    const page = await enter(ready);
    await page.evaluate(async () => {
      const { hitGuard } = await import("/src/finisher.js");
      const g = window.__STARBLADE__, w = g.world, p = g.player;
      const check = (yes, msg) => { if (!yes) throw Error(msg); };
      w.skipAreaEntry();
      const foe = () => {
        const e = T.foe(985, { elite: true, guard: 1 });
        T.fresh(e);
        hitGuard(g, e, "light");
        g.buffers.finisher = 0.14;
        return e;
      };
      for (const path of ["martial", "fire", "bolt"]) {
        w.save.gear.path = path;
        w.gear.wear("relic", "relic_ink");
        let e = foe();
        const before = g.stats.finishers;
        check(Math.abs(e.breakDuration - 1.35 * 0.7) < 1e-6, "破防未缩短");
        T.tick(3);
        check(p.x > 760 && p.x < 930 && e.hp > 0 && p.glide?.kind === "ink", "未滑行或提前结算 " + p.x);
        T.tick(12);
        check(e.hp <= 0 && g.stats.finishers === before + 1 && !p.glide, "未到达或多次终结");
        e = foe(); T.tick(2); g.enemies = []; T.tick(12);
        check(!p.glide && !e.finisherUsed && g.stats.finishers === before + 1, "目标消失仍终结");
        e = foe(); e.stunTimer = 0.045; T.tick(12);
        check(!p.glide && !e.finisherUsed, "破防已结束仍终结");
        e = foe();
        const abyss = w.map.isAbyss;
        w.map.isAbyss = x => x > 830 && x < 880;
        T.tick(12);
        w.map.isAbyss = abyss;
        check(p.x < 830 && !e.finisherUsed, "穿过深渊");
        e = foe(); g.pillars.push({ x: 850, y: 1720, r: 24 }); T.tick(12); g.pillars.pop();
        check(p.x < 830 && !e.finisherUsed, "穿过柱子");
        w.gear.wear("relic", "relic_none"); e = foe(); T.tick(12);
        check(!p.glide && e.hp > 0 && e.breakDuration === 1.35, "卸下后距离或破防时间未恢复");
      }
    });
  },
  async bell() {
    const page = await enter(ready);
    await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world, p = g.player;
      w.skipAreaEntry(); T.fresh();
      const filter = []; const change = g.audio.setSlowMo.bind(g.audio);
      g.audio.setSlowMo = on => { filter.push(on); change(on); };
      for (const path of ["martial", "fire", "bolt"]) {
        w.save.gear.path = path;
        w.gear.wear("relic", "relic_bell");
        g.slowMoTimer = 0; filter.length = 0;
        g._triggerPerfectDodge();
        if (g.slowMoTimer || filter.includes(true) || !p.riposte) throw Error(path + " 擦身闪代价错误");
        g.counterFoes([T.foe(818)], "看破");
        if (g.slowMoTimer !== 0.85 || !filter.includes(true)) throw Error(path + " 看破没有慢放");
        T.tick(75);
        if (g.slowMoTimer || filter.at(-1)) throw Error(path + " 慢放未结束");
        p.parryActive = 0.22; p.invuln = 0;
        g.checkLaserDamage(p.x - 90, p.y, p.x + 90, p.y, 10, 12);
        if (!g.slowMoTimer) throw Error(path + " 看破激光没减速");
        T.tick(75);
        w.gear.wear("relic", "relic_none");
        g.counterFoes([T.foe(818)], "看破");
        if (g.slowMoTimer) throw Error("摘掉后看破仍慢放");
        g._triggerPerfectDodge();
        if (!g.slowMoTimer) throw Error("摘掉后擦身闪未恢复");
      }
    });
  },
};
await run(checks, "隐藏遗物通过：" + UNIQUES.map(o => o.name).join("、") + "。三个传承、机关、旧档、穿脱与代价");
