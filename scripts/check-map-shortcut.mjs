// 地图里的捷径要按 G 才走：它摆在存档点和城门旁边，跑过去、打架时不能把人突然送到地图另一头。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-map-shortcut.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14951";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.setDefaultTimeout(20000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => m.type() === "error" && /listener failed/.test(m.text()) && errors.push(m.text()));
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, met: true, ch1Done: true, keys: ["harbor", "market", "forge", "ice"], seals: ["metro"], been: ["city", "metro"], shrine: "harbor" })));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city");
  const seen = await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, metro = w._mapOf("metro"); g._loop = () => {};
    w._load(metro, metro.shrines[0]); w.skipAreaEntry(); w.phases.enterMap(metro, "aftermath"); g.enemies = [];
    const pad = w.phases.shortcutPads[0], tips = new Set(), pick = g.prompts.pick.bind(g.prompts); g.prompts.pick = game => { const best = pick(game); if (best) tips.add(best.text); return best; };
    const run = n => { for (let i = 0; i < n; i++) { p.invuln = 1e9; g._stepPlaying(1 / 60); } g._render(); }, far = o => Math.hypot(p.x - o.x, p.y - o.y);
    const press = () => window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyG", key: "g", bubbles: true }));
    Object.assign(p, { x: pad.x, y: pad.y, vx: 0, vy: 0, safeX: undefined }); g.camX = p.x; g.camY = p.y; run(90);
    const stayed = far(pad) < 60, tip = [...tips];
    press(); run(60); const arrived = far(pad.to) < 60;
    Object.assign(p, { x: pad.x + 400, y: pad.y, safeX: undefined }); run(120); const before = [p.x, p.y]; press(); run(60); const farAway = Math.hypot(p.x - before[0], p.y - before[1]) < 60;
    return { stayed, tip, arrived, farAway };
  });
  assert.ok(seen.stayed, "站在捷径上什么都没按，就被传走了"); assert.ok(seen.tip.some(t => /G/.test(t) && /捷径/.test(t)), `没有提示按 G：${seen.tip.join("、")}`);
  assert.ok(seen.arrived, "按 G 没有走捷径"); assert.ok(seen.farAway, "离得远按 G 也被传走了");
  assert.deepEqual(errors, [], errors.join("\n"));
  console.log("地图捷径检查通过：踩上去只提示，按 G 才走。");
} finally {
  await browser?.close();
  server.kill();
}
