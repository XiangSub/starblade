// 体力：冲刺一次用一段；打架时按住 Shift 加速跑持续消耗同一条，没打架不扣；走路和左键不用。用光了要松开再按才能跑。旧的「多一次冲刺、冷却更短」照样有用
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-stamina.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const enter = async (settings = null) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(20000);
  await page.addInitScript(s => { localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", ch1Plan: 2, ch1Step: 2, ch1Fights: ["first_fight"], keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })); if (s) localStorage.setItem("starblade_settings_v1", JSON.stringify(s)); }, settings);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(() => {
    const g = window.__STARBLADE__, p = g.player; g._loop = () => {}; g.audio.muted = true;
    const T = window.T = {
      key: (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, cancelable: true })),
      fight: true, // 当成附近有敌人盯着
      tick(n = 1) { for (let i = 0; i < n; i++) { g.enemies = []; g.world.busyNearby = T.fight; g._stepPlaying(1 / 60); } },
      fresh() { for (const code of ["KeyD", "KeyA", "ShiftLeft", "ShiftRight", "Space", "KeyV"]) T.key(code, false); Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, dashTimer: 0, slashCd: 0, slashSwingTimer: 0, lowSliding: false }); p.stamina = p.maxDashes; T.tick(8); p.stamina = p.maxDashes; },
      speed(n = 30) { const x = p.x; T.tick(n); return (p.x - x) / n * 60; },
    };
  });
  return page;
};

try {
  let page = await enter();
  const r = await page.evaluate(() => {
    const g = window.__STARBLADE__, p = g.player, T = window.T, out = {}, full = p.maxDashes;
    // 走路、左键不用体力；光按 Shift 不动也不用，更不会冲出去
    T.fresh(); T.key("KeyD", true); T.tick(20); const walk = T.speed(); out.walk = [Math.round(walk), p.stamina === full]; g.buffers.slash = 0.14; T.tick(20); out.slash = p.stamina === full;
    T.fresh(); T.key("ShiftLeft", true); T.tick(20); out.still = [p.stamina === full, p.dashTimer > 0, Math.abs(p.x - 760) < 1, p.sprinting];
    // 按住 Shift 走就是加速跑
    T.key("KeyD", true); T.tick(20); const run = T.speed(); out.run = +(run / walk).toFixed(2); out.sprinting = p.sprinting; out.used = p.stamina < full;
    // 跑着能冲刺，冲完接着跑
    const before = p.stamina; T.key("Space", true); T.tick(1); T.key("Space", false); out.runDash = [p.dashTimer > 0, +(before - p.stamina).toFixed(1)]; T.tick(45); out.dashRun = p.sprinting; // 中间有 0.44 秒的低姿滑行
    // 跑到没力气：回到平常的速度，一直按着也不会一顿一顿地又跑起来
    let n = 0; while (p.sprinting && n++ < 900) { p.x = 760; T.tick(); } out.empty = +p.stamina.toFixed(2); p.x = 760; T.tick(20); out.tired = [+(T.speed() / walk).toFixed(2), p.sprinting]; T.tick(90); p.x = 760; T.tick(1); out.stillTired = [p.sprinting, p.stamina > 1];
    T.key("ShiftLeft", false); T.tick(2); T.key("ShiftLeft", true); T.tick(3); out.again = p.sprinting;
    // 从满的跑到空要多久
    T.fresh(); T.key("KeyD", true); T.key("ShiftLeft", true); n = 0; do { p.x = 760; T.tick(); n++; } while (p.sprinting && n < 900); out.lasts = n / 60;
    // 不够一段就冲不出去，也不会白扣
    T.fresh(); p.stamina = 0.6; T.key("Space", true); T.tick(1); T.key("Space", false); out.short = [p.dashTimer > 0, p.stamina >= 0.6, p.invuln]; T.fresh();
    // 恢复和以前一样快：1.15 秒一段
    p.stamina = 0; n = 0; while (p.dashes < 1 && n < 300) { T.tick(); n++; } out.refill = n / 60;
    // 连着冲：满的能冲两次，第三次没有
    T.fresh(); let count = 0; for (let i = 0; i < 3; i++) { T.key("KeyA", i % 2 === 1); T.key("KeyD", i % 2 === 0); g.buffers.dash = 0.14; T.tick(1); if (p.dashTimer > 0) count++; T.tick(13); } out.dashes = count; T.fresh();
    // 旧的加成
    p.maxDashes += 1; p.dashes = p.maxDashes; out.more = p.stamina; p.dashCdMult = 0.5; p.stamina = 0; n = 0; while (p.dashes < 1 && n < 300) { T.tick(); n++; } out.faster = n / 60; p.dashCdMult = 1; p.maxDashes = 0; p.dashes = 0; T.key("KeyD", true); T.key("ShiftLeft", true); T.tick(5); out.banned = p.sprinting; p.maxDashes = full; T.fresh();
    // 砍人的时候不算在跑，砍完接着跑
    T.key("KeyD", true); T.key("ShiftLeft", true); T.tick(10); p.slashCd = 0; g.buffers.slash = 0.14; T.tick(2); const mid = p.stamina; out.slashRun = [p.slashSwingTimer > 0, p.sprinting]; T.tick(30); out.after = p.sprinting; void mid;
    // 没打架：一直跑都不扣，用掉的照样恢复；没体力也能跑
    T.fresh(); T.fight = false; T.key("KeyD", true); T.key("ShiftLeft", true); for (n = 0; n < 900; n++) { p.x = 760; T.tick(); } out.calm = [p.sprinting, p.stamina === full]; p.stamina = 0; T.tick(6); out.calmEmpty = [p.sprinting, p.stamina > 0]; T.fight = true; T.fresh();
    // 窗口失焦、暂停：不会自己一直跑
    window.dispatchEvent(new Event("blur")); if (g.mode === "paused") g.togglePause(); T.tick(5); out.blur = [p.sprinting, g.keys.size]; T.fresh();
    // Shift+C 还是换道具
    const items = g.world.items, was = g.world.save.equippedItem; g.world.save.items = { smoke: 1, med_stim: 1 }; window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyC", shiftKey: true, cancelable: true })); out.item = [was, g.world.save.equippedItem, !!items]; g._syncHud(); g._render(); return out;
  });
  assert.ok(r.walk[1] && r.slash, "走路或左键用了体力"); assert.deepEqual(r.still, [true, false, true, false], "光按 Shift 不该动");
  assert.ok(r.run >= 1.25 && r.run <= 1.45, `加速跑是走路的 ${r.run} 倍`); assert.ok(r.sprinting && r.used); assert.deepEqual(r.runDash, [true, 1]); assert.ok(r.dashRun, "冲完没有接着跑");
  assert.ok(r.empty === 0, `停下来时还剩 ${r.empty}`); assert.ok(r.tired[0] < 1.05 && !r.tired[1], "没力气了还在跑"); assert.deepEqual(r.stillTired, [false, true], "一直按着又自己跑起来了"); assert.ok(r.again, "松开再按跑不起来");
  assert.ok(r.lasts > 3 && r.lasts < 7, `满体力只能跑 ${r.lasts} 秒`); assert.deepEqual(r.short, [false, true, 0]); assert.ok(Math.abs(r.refill - 1.15) < 0.06, `一段要 ${r.refill} 秒`); assert.equal(r.dashes, 2);
  assert.equal(r.more, 3); assert.ok(Math.abs(r.faster - 0.575) < 0.05, `冷却减半后一段要 ${r.faster} 秒`); assert.equal(r.banned, false); assert.deepEqual(r.slashRun, [true, false]); assert.ok(r.after); assert.deepEqual([r.calm, r.calmEmpty], [[true, true], [true, true]], "没打架还在扣体力"); assert.deepEqual(r.blur, [false, 0]); assert.notEqual(r.item[0], r.item[1], "Shift+C 换不了道具");
  // 走远路时提醒一次能加速跑；跑过就不再提
  const hint = await page.evaluate(() => { const g = window.__STARBLADE__, p = g.player, w = g.world, T = window.T, asked = () => { const said = []; const offer = g.prompts.offer; g.prompts.offer = o => { said.push(o.text); offer.call(g.prompts, o); }; g._render(); g.prompts.offer = offer; return said.some(t => /加速跑/.test(t)); }, walk = () => { T.key("KeyD", true); for (let i = 0; i < 220; i++) { p.x = 760; T.tick(); } }; w.save.tips = {}; T.fight = false; T.fresh(); const early = asked(); walk(); const late = asked(); T.key("ShiftLeft", true); T.tick(4); T.key("ShiftLeft", false); walk(); const board = g.prompts.isLearned(g, { teach: "sprint", key: "x" }); T.fresh(); return [early, late, board]; });
  assert.deepEqual(hint, [false, true, true]);
  if (shots) {
    await page.evaluate(() => { const g = window.__STARBLADE__, p = g.player, T = window.T; T.fresh(); T.tick(60); T.key("KeyD", true); T.key("ShiftLeft", true); T.tick(48); g._syncHud(); g._render(); }); await page.screenshot({ path: `${shots}/体力-加速跑.png` });
    await page.evaluate(() => { const g = window.__STARBLADE__, p = g.player, T = window.T; p.stamina = 0.02; T.tick(10); g._syncHud(); g._render(); }); await page.screenshot({ path: `${shots}/体力-没力气.png` });
  }
  await page.context().close();
  // 改键：加速跑换成 V，Shift 就不管用了
  page = await enter({ keybinds: { sprint: "KeyV" } });
  assert.deepEqual(await page.evaluate(() => { const g = window.__STARBLADE__, p = g.player, T = window.T; T.fresh(); T.key("KeyD", true); T.key("ShiftLeft", true); T.tick(5); const shift = p.sprinting; T.key("ShiftLeft", false); T.key("KeyV", true); T.tick(5); return [shift, p.sprinting]; }), [false, true]);
  // 设置里的操作说明，按键和说明要对得上
  await page.evaluate(() => window.__STARBLADE__.returnToTitle()); await page.click("#btn-settings"); const legend = Object.fromEntries(await page.locator(".controls-grid .ctrl").evaluateAll(rows => rows.map(o => [o.querySelector("span").textContent, o.querySelector("kbd").textContent])));
  assert.match(legend["加速跑，打架时用体力"], /按住 V/); assert.match(legend["冲刺躲开，用一段体力"], /空格/); assert.match(legend["星核爆发 / 破防终结"], /Q \/ X/); assert.match(legend["全屏 / 地图 / 暂停"], /F \/ M \/ P/);
  await page.context().close();
  assert.deepEqual(errors, []);
  console.log(`ok 冲刺一次一段，加速跑 ${r.run} 倍、打架时满体力跑 ${r.lasts.toFixed(1)} 秒，用光要松开再按，没打架不扣；旧加成、改键、失焦、Shift+C 都对`);
} finally { await browser.close(); server.close(); }
