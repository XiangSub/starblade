// 地铁列车的画法：和雨港汽车一样斜着看，有朝南的侧面、抬起来的车顶、粗黑描边，没有荧光边；人站在车的南边，整个人画在车前面。
// 撞人的范围和车速不跟着画法变
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-train-art.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const SAVE = JSON.stringify({ lesson: "done", introSeen: true, met: true, keys: ["harbor", "market", "forge", "ice"], seals: [], ch1Step: 16, ch1Done: true, been: ["city", "metro"], map: "metro", shrine: "" });
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(save => localStorage.setItem("starblade_adventure_v1", save), SAVE);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "metro");
  const live = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, play = w.map.play, out = {}, { droneStore } = await import("/src/companion.js"); droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true; g.prompts.draw = () => {}; w.story.update = () => {}; w.skipAreaEntry?.();
    const LANE = 38 * 11, X = 160 * 11, S = X - 62 * 11; // 上面那段横着的轨道；车头走到 S 正好在 X
    const put = (x, y) => { Object.assign(p, { x, y, vx: 0, vy: 0, safeX: x, safeY: y, hp: p.maxHp, invuln: 0, dashTimer: 0, glide: null }); g.enemies = []; g.barrels = []; };
    // 撞不撞得到：站在离轨道中线多远的地方，让车开过去
    const hit = off => { put(X, LANE + off); play.s = S - 200; for (let i = 0; i < 40; i++) { p.x = X; p.y = LANE + off; p.vx = p.vy = 0; play.update(w, 1 / 60); } return p.hp < p.maxHp; }, edge = 40 + p.r * 0.7;
    out.hit = [edge - 2, edge + 3].flatMap(d => [hit(d), hit(-d)]); play.s = 0; play.update(w, 0.5); out.speed = play.s;
    // 站在南边：同一帧画两次，一次不画主角；再把车挪走比一次，算主角被挡掉多少
    const shot = () => { g._render(); const k = g.camScale * g.dpr; return g.ctx.getImageData(Math.round((g.viewW / 2 - 60 * g.camScale) * g.dpr), Math.round((g.viewH / 2 - 60 * g.camScale) * g.dpr), Math.round(120 * k), Math.round(110 * k)).data; };
    const seen = () => { const a = shot(); w.hero = () => {}; const b = shot(); delete w.hero; let n = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); if (d > 12) n += d; } return n; };
    const share = y => { put(X, y); p.invuln = 9; g.camX = X; g.camY = y; g.vfx.shakeX = g.vfx.shakeY = 0; play.s = S + 200; const now = seen(); play.s = S + 3000; const clear = seen(); play.s = S + 200; return +(now / clear).toFixed(2); };
    out.south = share(LANE + 62); out.north = share(LANE - 62);
    // 车身上有没有荧光青
    put(X, LANE + 90); g.camX = X; g.camY = LANE; play.s = S + 120; g._render(); const k = g.camScale * g.dpr, d = g.ctx.getImageData(Math.round((g.viewW / 2 - 220 * g.camScale) * g.dpr), Math.round((g.viewH / 2 - 95 * g.camScale) * g.dpr), Math.round(440 * k), Math.round(130 * k)).data; let neon = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 140 && d[i + 1] > 205 && d[i + 2] > 150) neon++; out.neon = +(neon / (d.length / 4)).toFixed(4); return out;
  });
  if (shots) await page.screenshot({ path: `${shots}/列车.jpg`, type: "jpeg", quality: 84 });
  const told = JSON.stringify(live); if (process.env.SHOW) console.log(told);
  assert.deepEqual(live.hit, [true, true, false, false], `撞人的范围变了 ${told}`); assert.ok(Math.abs(live.speed - 320) < 1e-6, `车速变了 ${told}`);
  assert.ok(live.neon < 0.0005, `车身上还有荧光边 ${told}`); assert.ok(live.south > 0.95, `站在车南边，人被车切掉了 ${told}`); assert.ok(live.north < 0.9, `站在车北边，该被挡住一点 ${told}`);
  // 单独画一节：八个方向车顶都抬起来，都有粗黑描边（车头朝上时斜风挡在最上面，抬得少一些）
  const art = await page.evaluate(async () => {
    const { drawCarriage, CARRIAGE } = await import("/src/world/train-art.js");
    return Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2 + 0.2, c = document.createElement("canvas"); c.width = c.height = 360; const g = c.getContext("2d"); drawCarriage(g, { x: 180, y: 200, a, lead: i % 2 === 0, tail: i % 3 === 0 }); const d = g.getImageData(0, 0, 360, 360).data; let top = 360, ink = 0, all = 0; for (let y = 0; y < 360; y++) for (let x = 0; x < 360; x++) { const j = (y * 360 + x) * 4; if (d[j + 3] < 250) continue; all++; top = Math.min(top, y); if (Math.abs(d[j] - 7) + Math.abs(d[j + 1] - 11) + Math.abs(d[j + 2] - 25) < 12) ink++; } const foot = Math.abs(Math.sin(a)) * CARRIAGE.long + Math.abs(Math.cos(a)) * CARRIAGE.wide; return { rise: Math.round(200 - foot - top), ink: +(ink / all).toFixed(3) }; });
  });
  assert.ok(art.every(o => o.rise > 12 && o.rise < 60), `车顶没有抬起来 ${JSON.stringify(art)}`); assert.ok(art.every(o => o.ink > 0.06), `没有粗黑描边 ${JSON.stringify(art)}`);
  assert.deepEqual(errors, []); console.log(`ok 地铁列车：斜着看、有侧面和车顶、粗黑描边；站南边看得见 ${live.south}，撞人范围和车速没变`);
} finally { await browser.close(); server.close(); }
