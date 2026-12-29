// Test the real windup and ballistic output, including deterministic gold placement.
import assert from "node:assert/strict";
import { createEnemy, updateEnemyAI } from "../src/enemies.js";
import { seedRun } from "../src/rng.js";

function run(seed, fraction, retroV1 = false) {
  seedRun(seed);
  const e = createEnemy("spread", 400, 300), bullets = [];
  const g = {
    time: 0, retroV1, player: { x: 720, y: 300 },
    spawnBullet(x, y, angle, speed, dmg, color, r, friendly, gold) {
      bullets.push({ angle, speed, dmg, color, r, friendly, gold });
    },
    audio: { playWarning() {}, playEnemyShoot() {} },
    vfx: { spawnSparks() {} },
  };
  e.hp = fraction * e.maxHp;
  e.stateTimer = 0;
  updateEnemyAI(e, 1/120, g);
  assert.equal(e.state, "windup");
  assert.equal(bullets.length, 0);
  const slot = e.goldSlot;
  for (let i = 0; i < 70; i++) updateEnemyAI(e, 1/120, g);
  assert.equal(e.state, "idle");
  assert.equal(bullets.filter(b => b.gold).length, 1);
  const index = bullets.findIndex(b => b.gold);
  assert.equal(bullets[index].color, "#f5c451");
  if (fraction > 0.5 || retroV1) {
    assert.equal(index, 1); assert.equal(bullets.length, 3);
  } else {
    assert.equal(index, slot);
    assert.equal(bullets.length, 7);
    const byAngle = bullets.slice().sort((a,b) => a.angle - b.angle);
    assert.deepEqual(byAngle.map(b => b.speed), [255,345,255,345,255,345,255]);
    for (let i = 1; i < byAngle.length; i++)
      assert.ok(Math.abs(byAngle[i].angle - byAngle[i-1].angle - 0.12) < 1e-8);
  }
  return index;
}
run(21, 1); run(21, 0.51); run(21, 0.5); run(21, 0.3, true);
const slots = () => Array.from({ length: 128 }, (_, seed) => run(seed, 0.3));
const first = slots();
assert.deepEqual(slots(), first);
assert.equal(new Set(first).size, 7);
console.log("V0033 三发、半血双层交错、七种金弹位置、种子回放与怀旧模式通过");
