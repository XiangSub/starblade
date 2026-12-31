// 城里 5 处裂墙：十六把兵器都砸得开，站在提示出来的地方、照提示的按法就行；提示说的按法要和手里这把对得上。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-wall-breaking.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "17711";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", ch1Plan: 2, ch1Done: true, keys: ["harbor", "market", "forge"] })));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city");
  const rows = await page.evaluate(async ids => {
    const { wallCenter, BREAKABLE_WALLS } = await import("/src/world/wall-breaker.js");
    const g = window.__STARBLADE__, w = g.world, p = g.player, wall = BREAKABLE_WALLS.find(o => o.id === "wall_market_tea"), [cx, cy] = wallCenter(wall), out = {};
    g._loop = () => {}; w.skipAreaEntry(); const texts = [], add = g.vfx.addText.bind(g.vfx); g.vfx.addText = (...a) => { texts.push(String(a[2])); return add(...a); };
    const mouse = type => { const e = new MouseEvent(type, { button: 0, bubbles: true, clientX: g.mouseX, clientY: g.mouseY }); (type === "mousedown" ? g.canvas : window).dispatchEvent(e); };
    for (const id of ids) {
      g.selectWeapon(id); g.enemies = []; w.save.brokenWalls = []; texts.length = 0; mouse("mouseup");
      Object.assign(p, { x: cx, y: cy + 75, vx: 0, vy: 0, safeX: undefined, slashCd: 0 }); g.keys.clear(); g.bullets.length = 0;
      let at = 0, held = 0, t = 0, swung = false; const press = { bow: 0.75, greatsword: 1.1 }[id] || 9;
      for (; t < 6 && !w.save.brokenWalls.length; t += 1 / 60) {
        g.enemies = []; Object.assign(p, { x: cx, y: cy + 75, vx: 0, vy: 0 });
        g.mouseX = (cx - g.camX) * g.camScale + g.viewW / 2; g.mouseY = (cy - g.camY) * g.camScale + g.viewH / 2;
        const down = held < press; if (down && !at) { mouse("mousedown"); at = 1; } if (!down && at) { mouse("mouseup"); at = 0; } held = held > press + 0.15 ? 0 : held + 1 / 60;
        g._stepPlaying(1 / 60); swung ||= p.slashSwingTimer > 0;
      }
      mouse("mouseup"); out[id] = { swung, broke: w.save.brokenWalls.length > 0, seconds: +t.toFixed(1), says: [...new Set(texts)].filter(s => /墙|末击|蓄|裂|空/.test(s)).slice(0, 3) };
    }
    return out;
  }, WEAPON_IDS);
  if (process.env.SHOW) console.log(JSON.stringify(rows, null, 1));
  // 提示的话和实际一致：不再教「末击」，打几下就碎；太快太慢都不对
  for (const [id, r] of Object.entries(rows)) assert.ok(!r.broke || (r.seconds >= 0.2 && r.seconds <= 2.5), `${id} ${r.seconds} 秒打碎`);
  assert.deepEqual(Object.entries(rows).filter(([, r]) => !r.swung).map(([id]) => id), [], "总闸、铁门、裂缝秘宝看的是「正在出手」，每把都要有这个动作");
  const failed = Object.entries(rows).filter(([, r]) => !r.broke).map(([id]) => id);
  assert.deepEqual(failed, [], `这些兵器砸不开裂墙：${JSON.stringify(rows)}`);
  assert.ok(rows.hammer.says.every(t => !/砸空/.test(t)), "锤子砸在墙上不算砸空");
  assert.deepEqual(errors, []);
  console.log("裂墙检查通过", JSON.stringify(Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, r.seconds]))));
} finally { await browser?.close(); server.kill(); }
