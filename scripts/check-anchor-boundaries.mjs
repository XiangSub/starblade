// Pure gameplay probes. No browser storage, assets, timers or running server.
import test from "node:test";
import assert from "node:assert/strict";
import { anchor, performAnchorHook } from "../src/content/anchor.js";
import { anchorRouteStore } from "../src/content/anchor-routes.js";

function scene(route) {
  anchorRouteStore.setActive(route);
  return {
    mode: "playing", time: 0, arenaW: 1440, arenaH: 860,
    player: { x: 320, y: 400, r: 15, vx: 0, vy: 0, aimAngle: 0, parryWindowMult: 1, parryWindowBonus: 0 },
    keys: new Set(), enemies: [], pillars: [{ x: 520, y: 400, r: 35 }],
    damageEnemy(e) {
      e.hp = 0;
      this.enemies.splice(this.enemies.indexOf(e), 1);
    },
  };
}
const enemy = (id, x, y) => ({ id, x, y, r: 17, hp: 1, vx: 0, vy: 0 });

test("近敌可以被网住，柱后的敌人保持原位", () => {
  const g = scene("net");
  g.enemies = [enemy("front", 420, 400), enemy("behind", 620, 400)];
  assert.deepEqual(performAnchorHook(g).targetIds, ["front"]);
  assert.equal(g.enemies[1].x, 620);
  assert.ok(!g.enemies[1].chillTimer);
});

test("网中每个目标独立检查掩体，不误伤偏轴可见目标", () => {
  const g = scene("net");
  g.pillars = [{ x: 470, y: 420, r: 15 }];
  g.enemies = [enemy("front", 420, 400), enemy("behind", 620, 440), enemy("open", 620, 360)];
  assert.deepEqual(performAnchorHook(g).targetIds, ["front", "open"]);
});

test("摆荡同一步命中两只残血敌人，首只阵亡不漏判第二只", () => {
  const g = scene("swing");
  performAnchorHook(g);
  g.enemies = [enemy("a", 320, 388), enemy("b", 320, 395)];
  anchor.update(g, 1 / 120, 1 / 120);
  assert.equal(g.player.anchorState.swing.hits, 2);
  assert.equal(g.enemies.length, 0);
});

test("摆荡碰墙立即结束，不能越过墙体继续移动或击杀", () => {
  const g = scene("swing");
  g.world = { map: { walkable: (x, y, r) => y >= 330 + r || y <= 300 - r } };
  performAnchorHook(g);
  g.enemies = [enemy("blocked", 480, 210)];
  for (let i = 0; i < 60; i++) anchor.update(g, 1 / 120, 1 / 120);
  assert.ok(g.player.y >= 330 + g.player.r);
  assert.equal(g.player.anchorState.swing, null);
  assert.equal(g.player.anchorSwingActive, false);
  assert.equal(g.enemies.length, 1);
});

test("城内未打破的墙阻断渔网，其他地图同坐标不受影响", () => {
  const g = scene("net");
  g.pillars = [];
  g.world = {
    map: { id: "city" },
    wallBreaker: { isWallClosed: (world, x) => x > 460 && x < 510 },
  };
  g.enemies = [enemy("front", 420, 400), enemy("behind", 620, 400)];
  assert.deepEqual(performAnchorHook(g).targetIds, ["front"]);
  g.world.map.id = "metro";
  g.player.anchorState.hookCd = 0;
  assert.deepEqual(performAnchorHook(g).targetIds, ["front", "behind"]);
});

test("钩拽记录满 30 条仍能完成渔网教学", async () => {
  const { ANCHOR_ROUTE_STEPS } = await import("../src/content/anchor-routes.js");
  const g = scene("net");
  g.player.anchorState = { hookLog: Array(30).fill({}) };
  const c = { game: g, player: g.player, state: {}, dojo: {
    _clearArena() {},
    _spawnTargets() { g.enemies = [enemy("a", 420, 400), enemy("b", 440, 400)]; },
  } };
  const step = ANCHOR_ROUTE_STEPS.net[1];
  step.setup(c);
  assert.equal(step.check(c), false);
  performAnchorHook(g);
  assert.equal(g.player.anchorState.hookLog.length, 30);
  assert.equal(step.check(c), true);
});
