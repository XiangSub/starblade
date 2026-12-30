// 十二张城外地图和十六个首领的自动检查：能不能走通、会不会穿墙、机关和首领招式有没有报错、难度在不在范围里。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-regions.mjs   （SHOTS=目录 存截图，ONLY=metro,park 只查几张）
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "14741", only = process.env.ONLY?.split(",");
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const ids = (await import("../src/world/region-data.js")).DEFS.map(d => d.id).filter(id => !only || only.includes(id));
  const visit = async id => {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }), errors = [];
    page.on("pageerror", e => errors.push(e.message)); page.on("console", m => m.type() === "error" && errors.push(m.text()));
    await page.addInitScript(id => { const s = localStorage; s.setItem("starblade_adventure_v1", JSON.stringify({ keys: ["harbor", "market", "forge", "ice"], met: true, map: id, been: ["city"] })); }, id);
    await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", '{"lesson":"done"}'); }); // 不走新手教学
    await page.goto(`http://127.0.0.1:${port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
    await page.evaluate(() => { window.__STARBLADE_COMPANION__.update = () => {}; }); await page.click("#btn-adventure"); await page.waitForTimeout(300);
    const shot = async name => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${id}-${name}.png` }); }; await page.waitForTimeout(500); await shot("1");
    const line = await page.evaluate(async id => {
      const g = window.__STARBLADE__, w = g.world, m = w.map, p = g.player, must = (ok, why) => { if (!ok) throw Error(`${id}：${why}`); }, step = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
      must(m.id === id, "没有进到这张图"); const started = performance.now(); w._go = () => {}; // 乱走时别穿过门
      // 从入口出发，走路加跳板，能到达每一个地方
      const open = new Set(), key = (x, y) => `${Math.round(x / 40)},${Math.round(y / 40)}`, saved = m.closed; m.closed = null; const queue = [[m.start.x, m.start.y]]; open.add(key(m.start.x, m.start.y));
      while (queue.length) { const [x, y] = queue.pop(), next = [[40, 0], [-40, 0], [0, 40], [0, -40]].map(([a, b]) => [x + a, y + b]); for (const o of m.pads || []) if (Math.hypot(o.x - x, o.y - y) < 60) next.push([o.to.x, o.to.y]); for (const q of m.play?.portals || []) for (const [ax, ay, bx, by] of [[q[0], q[1], q[2], q[3]], [q[2], q[3], q[0], q[1]]]) if (Math.hypot(x - ax, y - ay) < 90) next.push([bx, by]); for (const [a, b] of next) if (!open.has(key(a, b)) && m.walkable(a, b, 15)) { open.add(key(a, b)); queue.push([a, b]); } }
      const reach = o => [...Array(25)].some((_, i) => open.has(key(o.x + (i % 5 - 2) * 30, o.y + (Math.floor(i / 5) - 2) * 30))); for (const o of [...m.shrines, ...m.gates, ...m.lords, ...m.task?.at || []]) { must(m.walkable(o.x, o.y, 15), `站不住：${o.to || o.id || "目标"}`); must(reach(o), `走不到：${o.to || o.id || o.lord || "目标"}`); } m.closed = saved;
      // 倒下以后跑回首领不能太远：从最近的存档点数格子，一格 40 像素，跳板算六格；打到首领时门都开了
      m.closed = null;
      for (const lord of m.lords) {
        const been = new Set(), queue = m.shrines.map(o => [0, o.x, o.y]); let steps = Infinity;
        while (queue.length) {
          queue.sort((a, b) => a[0] - b[0]); const [n, x, y] = queue.shift(); if (been.has(key(x, y))) continue; been.add(key(x, y));
          if (Math.hypot(x - lord.x, y - lord.y) < 160) { steps = n; break; }
          for (const o of m.pads || []) if (Math.hypot(o.x - x, o.y - y) < 60) queue.push([n + 6, o.to.x, o.to.y]);
          for (const [a, b] of [[40, 0], [-40, 0], [0, 40], [0, -40]]) if (m.walkable(x + a, y + b, 15)) queue.push([n + 1, x + a, y + b]);
        }
        must(steps <= 100 || m.play?.portals, `倒下以后要走 ${steps} 格才回得到首领面前，太远了`); // 倒影街要先换镜面，不按格子算
      }
      m.closed = saved;
      // 跟着箭头走：每一处都要能一站一站到，不能指着深渊
      const { nextCrossing } = await import("/src/world/crossings.js"); for (const o of [...m.gates, ...m.lords, ...m.task?.at || []]) { let at = m.start, hops = 0; for (let k; (k = nextCrossing(m, at, o)); at = k.to) must(++hops < 12, `箭头在绕圈：${o.to || o.id || "目标"}`); const land = [[at.x, at.y]], seen = new Set([key(at.x, at.y)]); m.closed = null; while (land.length && !seen.has(key(o.x, o.y))) { const [x, y] = land.pop(); for (const [a, b] of [[40, 0], [-40, 0], [0, 40], [0, -40]]) if (!seen.has(key(x + a, y + b)) && m.walkable(x + a, y + b, 12)) { seen.add(key(x + a, y + b)); land.push([x + a, y + b]); } } m.closed = saved; must([...Array(25)].some((_, i) => seen.has(key(o.x + (i % 5 - 2) * 30, o.y + (Math.floor(i / 5) - 2) * 30))), `箭头带不到：${o.to || o.id || "目标"}`); }
      // 乱走六十秒，不能掉出地面
      p.invuln = 1e9; const keys = ["KeyW", "KeyA", "KeyS", "KeyD"]; let bad = 0, moved = 0, last = [p.x, p.y]; for (let i = 0; i < 225; i++) { g.keys.clear(); g.keys.add(keys[Math.floor(Math.random() * 4)]); if (Math.random() < 0.6) g.keys.add(keys[Math.floor(Math.random() * 4)]); if (Math.random() < 0.4) g.buffers.dash = 0.14; step(16); p.invuln = 1e9; if (!w.hop && !m.walkable(p.x, p.y, p.r - 6)) bad++; moved += Math.hypot(p.x - last[0], p.y - last[1]); last = [p.x, p.y]; } g.keys.clear(); must(bad < 3, `有 ${bad} 次走出地面`); must(moved > 3000, "几乎走不动");
      // 完成目标，首领现身，打败它拿封印
      const go = o => { w.hop = null; p.x = o.x; p.y = o.y; p.vx = p.vy = 0; p.safeX = undefined; }, slay = list => { for (const e of [...list]) if (g.enemies.includes(e)) { e.hp = 0; g._killEnemy(e); } };
      if (m.task) for (let i = 0; i < m.task.at.length; i++) { const o = m.task.at[i]; go(o); step(6); slay(g.enemies.filter(e => e.squad === `${id}:${i}`)); go(o); p.slashSwingTimer = 0.2; step(4); must((w.save.tasks[id] || []).includes(i), `目标 ${i + 1} 没完成`); }
      const lord = g.enemies.find(e => e.isLord); must(lord, "首领没有出现"); go({ x: lord.x, y: lord.y + 130 }); step(300); must(lord.alert, "首领没有开打"); const moves = new Set(); for (let f = 0; f < 60 * 40; f++) { step(1); if (lord.move) moves.add(lord.move); p.invuln = 1e9; if (f === 800) lord.hp = lord.maxHp * 0.6; if (f === 1600) lord.hp = lord.maxHp * 0.3; must(g.enemies.length < 90, "敌人叫得太多"); } must(moves.size >= 5, `首领只用了 ${moves.size} 种招式`); must(m.walkable(lord.x, lord.y, 15), "首领掉出地面");
      slay([lord]); const drop = w.drops.find(d => d.id === id); must(drop, "没有掉封印"); for (let i = 0; i < 90 && !w.save.seals.includes(id); i++) { go(drop); step(1); } /* 可能刚好被冻住一秒，解冻后再捡 */ must(w.save.seals.includes(id), "封印没到手"); for (const e of g.enemies) must(Number.isFinite(e.x + e.y + e.hp), `${e.type} 数值坏了`);
      return { name: m.name, enemies: m.patrols.length, posts: w.map.patrols.map(q => q[0]).filter((q, i, a) => a.indexOf(q) === i).length, moves: moves.size, ms: Math.round(performance.now() - started) };
    }, id).catch(e => { errors.push(e.message.split("\n")[0]); return null; });
    await page.evaluate(() => { const g = window.__STARBLADE__, m = g.world.map, o = m.task?.at[1] || m.lords[0]; Object.assign(g.player, { x: o.x, y: o.y, invuln: 1e9, safeX: undefined }); g.camX = o.x; g.camY = o.y; }).catch(() => {}); await page.waitForTimeout(500); await shot("2");
    await page.close(); return { id, line, errors };
  };
  const results = []; for (let i = 0; i < ids.length; i += 4) results.push(...await Promise.all(ids.slice(i, i + 4).map(visit)));
  for (const r of results) console.log(r.errors.length ? `✗ ${r.id}：${[...new Set(r.errors)].slice(0, 3).join(" | ")}` : `✓ ${r.line.name}：${r.line.enemies} 个巡逻敌人，首领用了 ${r.line.moves} 种招式，${r.line.ms} 毫秒`);
  assert.ok(results.every(r => !r.errors.length), "有地图没通过");
  console.log(`${results.length} 张城外地图检查通过`);
} finally { await browser?.close(); server.kill(); }
