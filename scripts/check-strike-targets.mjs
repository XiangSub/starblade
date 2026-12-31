// 实机攻击城外机关，确认非挥刀兵器也能完成主线和隐藏区。
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18871";
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" },
});
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({
    lesson: "done", introSeen: true, ch1Done: true, met: true, keys: ["harbor", "market", "forge", "ice"],
    seals: ["metro", "wreck"], map: "garden", been: ["city"],
  })));
  await page.goto(`http://127.0.0.1:${port}/?seed=115`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "garden");
  const reports = await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world, p = g.player;
    g._loop = () => {};
    g.audio.muted = true;
    const results = [];
    const tick = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
    function strike(dir, hold) {
      const opts = { bubbles: true, button: 0, clientX: innerWidth / 2 + dir * 410, clientY: innerHeight / 2 };
      g.canvas.dispatchEvent(new MouseEvent("mousemove", opts));
      tick(6);
      g.canvas.dispatchEvent(new MouseEvent("mousedown", opts));
      tick(hold);
      window.dispatchEvent(new MouseEvent("mouseup", opts));
      tick(32);
    }
    const weapons = [...document.querySelectorAll("#weapon-picker [data-weapon]")].map(el => el.dataset.weapon);
    for (const id of ["metro", "park", "clock", "power", "beast", "bellwell", "inkhall", "lantern"]) {
      const m = w._mapOf(id);
      for (const weapon of weapons) {
        w.save.tasks[id] = [];
        w._load(m, m.start);
        w.skipAreaEntry();
        // 隔离机关，在同一个目标旁使用实际鼠标操作。先背向机关，再正面打。
        g.enemies = []; g.barrels = []; g.selectWeapon(weapon);
        const target = m.task.at[0], distance = weapon === "bow" ? 185 : 72;
        const dir = m.walkable(target.x - distance, target.y, p.r) ? 1 : -1;
        Object.assign(p, { x: target.x - dir * distance, y: target.y, vx: 0, vy: 0,
          safeX: undefined, slashSwingTimer: 0, slashCd: 0, invuln: 5 });
        g.camX = p.x; g.camY = p.y;
        tick(5);
        if (weapon === "bow" || weapon === "chainsaw") {
          strike(-dir, 10);
          if (w.save.tasks[id].length) throw Error(id + " " + weapon + " 背向也触发了");
        }
        strike(dir, 14);
        g._syncHud(); g._render();
        const done = () => w.save.tasks[id].includes(0);
        const saved = JSON.parse(localStorage.getItem("starblade_adventure_v1"));
        const r = { id, weapon, done: done() && saved.tasks[id]?.includes(0), x: Math.round(p.x), y: Math.round(p.y) };
        if (id === "lantern") {
          const lamp = m.play.state.lamps[0];
          r.lit = lamp.lit > 0;
          lamp.lit = 0;
          strike(dir, 15);
          r.relit = lamp.lit > 0 && w.save.tasks[id].length === 1;
        }
        if (id === "inkhall") r.ink = !!m.play.state.marks.length;
        results.push(r);
      }
    }
    return results;
  });
  assert.deepEqual(errors, []);
  assert.equal(reports.length, WEAPON_IDS.length * 8);
  const failures = reports.filter(r => !r.done || r.lit === false || r.relit === false || r.ink === false);
  assert.deepEqual(failures, [], JSON.stringify(failures));
  console.log("城外八区攻击机关通过，每把兵器共", reports.length, "组，灯桥可重新点亮。");
} finally {
  await browser?.close();
  server.kill();
}
