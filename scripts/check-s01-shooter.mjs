import assert from "node:assert/strict";
import { createEnemy, updateEnemyAI } from "../src/enemies.js";

function arena(x, y, px, py, pillars = []) {
  const e = createEnemy("shooter", x, y);
  const shots = [], states = new Set();
  const g = {
    time: 0, arenaW: 1000, arenaH: 600, player: { x: px, y: py }, pillars,
    audio: { playWarning() {}, playEnemyShoot() {} }, vfx: { spawnSparks() {} },
    spawnBullet(...args) { shots.push({ time: g.time, args }); },
  };
  e.stateTimer = 0;
  function step(n) {
    for (let i = 0; i < n; i++) {
      g.time += 1 / 120;
      updateEnemyAI(e, 1 / 120, g);
      states.add(e.state);
      e.x += e.vx / 120; e.y += e.vy / 120;
      for (const p of pillars) assert.ok(Math.hypot(e.x - p.x, e.y - p.y) >= e.r + p.r);
      assert.ok(e.x > 31 && e.x < 969 && e.y > 31 && e.y < 569);
    }
  }
  return { e, g, shots, states, step };
}

const p = { x: 440, y: 300, r: 40 };
const a = arena(500, 400, 150, 300, [p]);
a.step(190);
assert.equal(a.e.state, "reload");
assert.ok(a.e.x > p.x + p.r && Math.abs(a.e.y - p.y) < 10);
a.step(220);
assert.equal(a.shots.length, 2);
for (const { args: [x, y, angle, speed, dmg] } of a.shots) {
  assert.ok(Math.abs((p.x - x) * Math.sin(angle) - (p.y - y) * Math.cos(angle)) > 47.5);
  assert.deepEqual([speed, dmg], [395, 13]);
}
const b = arena(300, 300, 220, 300);
b.step(42);
assert.ok(b.e.x > 380 && b.e.state === "backstep");
b.step(55);
assert.equal(b.shots.length, 0);
b.step(12);
assert.equal(b.shots.length, 1);
assert.ok(b.states.has("windup"));
const c = arena(935, 300, 860, 300);
c.step(120);
assert.ok(Math.abs(c.e.y - 300) > 60 && c.shots.length === 1);
const d = arena(400, 200, 100, 200);
d.step(35); d.g.player.x = 338; d.step(28);
assert.equal(d.e.state, "backstep");
assert.equal(d.shots.length, 0);
const retro = arena(300, 300, 220, 300);
retro.g.retroV1 = true; retro.step(65);
assert.ok(!retro.states.has("backstep") && retro.shots.length === 1);
console.log("V0032 装填绕柱、探头开火、贴身后跳、墙边侧跳、前摇中接近、怀旧模式通过");
