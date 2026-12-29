// 首领残血、挨打时仍然看得出是谁：破损效果和受击闪白不能把脸盖住。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-boss-visible.mjs    SHOTS=目录 可以留图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14927", shots = process.env.SHOTS;
const MAX_COVERED = 0.2; // 破损效果最多改掉脸部五分之一的像素
const MAX_FLASH = 0.5; // 闪白时至少还留一半原来的样子
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE_PART_BREAK__);
  const rows = await page.evaluate(async withPictures => {
    const { createEnemy } = await import("/src/enemies.js"), { lords } = await import("/src/content/lords.js");
    const g = window.__STARBLADE__, breaks = window.__STARBLADE_PART_BREAK__.engine, SIZE = 300, sheet = Object.assign(document.createElement("canvas"), { width: SIZE * 3, height: SIZE });
    g._loop = () => {}; g.startRun(true, false, "campaign", 7); g.pillars = []; g.barrels = [];
    const paint = (enemy, withDamage = true) => { // 只画这个首领和它身上的破损效果
      const c = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE }), ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.fillStyle = "#2a3350"; ctx.fillRect(0, 0, SIZE, SIZE); ctx.translate(SIZE / 2, SIZE / 2); ctx.scale(2, 2); ctx.translate(-enemy.x, -enemy.y);
      g.enemies = [enemy]; g._drawEnemies(ctx, false); if (withDamage) breaks.render(ctx, g, false);
      return c;
    };
    const read = c => c.getContext("2d").getImageData(0, 0, SIZE, SIZE).data;
    const compare = (a, b, enemy) => { // 脸部：身体中间那一圈
      const A = read(a), B = read(b), R = enemy.r * 2 * 0.72; let n = 0, changed = 0, shift = 0;
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        if (Math.hypot(x - SIZE / 2, y - SIZE / 2) > R) continue;
        const i = (y * SIZE + x) * 4, d = (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2])) / 3;
        n++; if (d > 26) changed++; shift += Math.abs(255 - A[i + 1]) > 20 ? Math.max(0, B[i + 1] - A[i + 1]) / (255 - A[i + 1]) : 0;
      }
      return { covered: changed / n, whitened: shift / n };
    };
    const out = [];
    for (const type of [...lords.map(l => l.id), "boss"]) {
      const e = createEnemy(type, 600, 400, 1); e.isBoss = true; e.maxHp = 2000; e.hp = 1999; e.speed = 0; e.stateTimer = 999; e.state = "idle";
      breaks.clear(); g.time = 10; const clean = paint(e), flash = paint({ ...e, hitFlash: 0.11 });
      for (const hp of [1300, 820, 380]) { e.hp = hp; g.events.emit("hit", { enemy: e, damage: 10, isCrit: false }); }
      for (let i = 0; i < 180; i++) breaks.step(1 / 60, [e]); // 三秒后飞出的零件已经落地，只剩持续的烟和破口
      const pose = { ...e, hp: 1999 }, worn = paint(pose), a = compare(paint({ ...pose, _brokenParts: [] }, false), worn, e), b = compare(clean, flash, e);
      let picture = "";
      if (withPictures) { const s = sheet.getContext("2d"); [clean, worn, flash].forEach((c, i) => s.drawImage(c, i * SIZE, 0)); picture = sheet.toDataURL("image/png"); }
      out.push({ type, covered: a.covered, whitened: b.whitened, picture });
    }
    return out;
  }, !!shots);
  if (shots) for (const r of rows) writeFileSync(`${shots}/${r.type}.png`, Buffer.from(r.picture.split(",")[1], "base64"));
  const list = rows.map(r => `${r.type} 盖住 ${(r.covered * 100).toFixed(0)}% 闪白 ${(r.whitened * 100).toFixed(0)}%`).join("\n");
  assert.deepEqual(errors, [], errors.join("\n"));
  assert.ok(rows.every(r => r.whitened > 0.08), `挨打时完全不闪，打中没有反馈：\n${list}`);
  assert.ok(rows.every(r => r.covered <= MAX_COVERED && r.whitened <= MAX_FLASH), `首领的脸被盖住了：\n${list}`);
  console.log(`首领可读性检查通过，共 ${rows.length} 个：\n${list}`);
} finally {
  await browser?.close();
  server.kill();
}
