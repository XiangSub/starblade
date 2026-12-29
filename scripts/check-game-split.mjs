// V0096 拆分 game.js 结构与行数校验：
// 1. 断言 src/game.js 与 src/game/*.js 所有拆分模块均 <= 600 行。
// 2. 断言核心战斗、敌人、子弹、渲染、界面同步模块均存在且挂载到 StarbladeGame.prototype。
// 用法：node scripts/check-game-split.mjs
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const REQUIRED = [
  "src/game.js",
  "src/game/flow.js",
  "src/game/player.js",
  "src/game/combat.js",
  "src/game/enemies.js",
  "src/game/bullets.js",
  "src/game/hud-sync.js",
  "src/game/render-world.js",
  "src/game/render-entities.js",
];

const dirFiles = fs.readdirSync(path.join(ROOT, "src/game"))
  .filter(f => f.endsWith(".js"))
  .map(f => `src/game/${f}`);
const allFiles = Array.from(new Set(["src/game.js", ...dirFiles])).sort();

for (const req of REQUIRED) {
  assert.ok(allFiles.includes(req), `Missing required split module: ${req}`);
}

const summary = [];
for (const rel of allFiles) {
  const full = path.join(ROOT, rel);
  const content = fs.readFileSync(full, "utf8");
  const lines = content.split(/\r?\n/).length - (content.endsWith("\n") ? 1 : 0);
  summary.push({ file: rel, lines });
  assert.ok(lines <= 600, `${rel} has ${lines} lines (limit: 600)`);
  assert.ok(lines >= 20, `${rel} is suspiciously tiny (${lines} lines)`);
}

// Verify StarbladeGame prototype carries all core split methods without requiring browser DOM
const { StarbladeGame } = await import("../src/game.js");
const expectedMethods = [
  "startRun", "_stepPlaying", "_makePlayer", "_updatePlayer",
  "_trySlash", "_tryParry", "_tryDash", "_tryUlt",
  "damageEnemy", "_killEnemy", "_updateEnemies", "_nearestEnemy",
  "spawnBullet", "_removeBullet", "_clearBullets", "_updateBullets",
  "_syncHud", "_openUpgradeDraft", "_buildSummary",
  "_render", "_fillBloom", "_drawPlayer", "_drawEnemies", "_drawBullets",
];
for (const name of expectedMethods) {
  assert.equal(typeof StarbladeGame.prototype[name], "function", `Missing StarbladeGame.prototype.${name}`);
}

console.log(JSON.stringify({ maxAllowedLines: 600, files: summary }, null, 2));
console.log(`V0096 game.js split check PASSED (${summary.length} files, max ${Math.max(...summary.map(s => s.lines))} lines <= 600)`);
