// 熔炉的冲压机：抬着的时候，站在它下面的首领和主角都看得见（机头变淡）；砸下来那一下机头是实的，照样盖住人；没人的时候也是实的
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-press-cover.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const SEEN = 0.09, COVERED = 0.13; // 有没有机头，人身上那一块平均差多少：低于前一个算看得清，高于后一个算挡住了
const SAVE = JSON.stringify({ lesson: "done", introSeen: true, met: true, keys: ["harbor", "market"], ch1Step: 16, been: ["city"], map: "city", shrine: "forge", forgeSwitch: true });
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(save => localStorage.setItem("starblade_adventure_v1", save), SAVE);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, play = w.map.play, { createEnemy } = await import("/src/enemies.js"), { droneStore } = await import("/src/companion.js"), { FORGE_PRESSES } = await import("/src/world/city-mechanics.js"), pr = FORGE_PRESSES[1];
    droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.fight.update = () => {}; w.streetEvents.update = () => {}; g.prompts.draw = () => {}; g.bullets.length = 0;
    const own = play.above, bare = run => { play.above = (...a) => { const at = FORGE_PRESSES.map(o => o.x); FORGE_PRESSES.forEach(o => { o.x = -9e4; }); try { own.apply(play, a); } finally { FORGE_PRESSES.forEach((o, i) => { o.x = at[i]; }); } }; try { return run(); } finally { delete play.above; play.above = own; } };
    // phase：一轮 4.4 秒里走到第几秒。1.2 抬着，3 快砸了，3.42 正往下砸
    window.scene = (who, phase) => {
      const lord = who === "首领" ? Object.assign(createEnemy("lord_forge", pr.x, pr.y + 20, 60), { alert: true, isBoss: true, introDone: true, duelIntro: true, state: "idle", stateTimer: 1e9, speed: 0, hp: 1e6, maxHp: 1e6 }) : null, hero = who === "主角" ? { x: pr.x, y: pr.y + 6 } : { x: pr.x, y: pr.y + 190 }, body = lord || p;
      const hold = () => { Object.assign(p, hero, { vx: 0, vy: 0, hp: p.maxHp, invuln: 9, dashTimer: 0 }); if (lord) Object.assign(lord, { x: pr.x, y: pr.y + 20, vx: 0, vy: 0, state: "idle", stateTimer: 1e9 }); g.enemies = lord ? [lord] : []; g.vfx.shakeX = g.vfx.shakeY = 0; g.camX = pr.x; g.camY = pr.y + 40; };
      const start = Math.min(phase, 0.2); play.t = 4.4 * 5 - pr.phase + start; for (let i = 0, n = Math.round((phase - start) * 60); i < n; i++) { hold(); g.hitstop = 0; g._render(); g._stepPlaying(1 / 60); } hold(); p.invuln = 0; /* 不然身上一闪一闪，量不准 */ if (g.vfx.impacts) g.vfx.impacts.length = 0;
      const r = body.r, k = g.camScale * g.dpr, half = Math.max(22, r * 0.9), up = Math.max(42, r * 1.3), size = [half * 2 * k, up * k].map(Math.round), shot = () => { g._render(); return g.ctx.getImageData(Math.round((g.viewW / 2) * g.dpr + (body.x - half - g.camX) * k), Math.round((g.viewH / 2) * g.dpr + (body.y - up - g.camY) * k), ...size).data; };
      const a = shot(), b = bare(shot); let gap = 0; for (let i = 0; i < a.length; i += 4) gap += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); g._render(); return +(gap / (a.length / 4) / 765).toFixed(3);
    };
    // 没人在下面：机头是实的（和人不相干，只看它自己画了多少）
    window.empty = () => { window.scene("没人", 1.2); const k = g.camScale * g.dpr, shot = () => { g._render(); return g.ctx.getImageData(Math.round((g.viewW / 2) * g.dpr + (pr.x - 40 - g.camX) * k), Math.round((g.viewH / 2) * g.dpr + (pr.y - 50 - g.camY) * k), Math.round(80 * k), Math.round(80 * k)).data; }, a = shot(), b = bare(shot); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 8) n++; return +(n / (a.length / 4)).toFixed(2); };
  });
  const r = {};
  for (const who of ["首领", "主角"]) for (const [name, phase] of [["抬着", 1.2], ["快砸了", 3], ["砸下来", 3.42]]) {
    (r[who] ||= {})[name] = await page.evaluate(([who, phase]) => window.scene(who, phase), [who, phase]);
    if (shots) await page.screenshot({ path: `${shots}/冲压机-${who}-${name}.jpg`, type: "jpeg", quality: 82 });
  }
  r.empty = await page.evaluate(() => window.empty()); if (shots) await page.screenshot({ path: `${shots}/冲压机-没人.jpg`, type: "jpeg", quality: 82 });
  const told = JSON.stringify(r);
  if (process.env.SHOW) console.log(told);
  for (const who of ["首领", "主角"]) { assert.ok(r[who]["抬着"] < SEEN && r[who]["快砸了"] < SEEN, `冲压机抬着就把${who}盖住了 ${told}`); assert.ok(r[who]["砸下来"] > COVERED, `砸下来的机头该盖住${who} ${told}`); }
  assert.ok(r.empty > 0.6, `没人的时候机头也变淡了 ${told}`);
  assert.deepEqual(errors, []); console.log(`ok 冲压机：抬着时首领被挡 ${r["首领"]["抬着"]}、主角 ${r["主角"]["抬着"]}，砸下来 ${r["首领"]["砸下来"]}、${r["主角"]["砸下来"]}`);
} finally { await browser.close(); server.close(); }
