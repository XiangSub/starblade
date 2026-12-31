// 教学卡住时怎么帮：做到一次就过；连着三次没做到，主角慢动作示范一遍（不算玩家做到）；五次以后可以只跳过这一步
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-lesson-help.mjs   ONLY=katana,bow 只跑几把   SHOTS=<目录> 另存截图
import { enterCity } from "./enter-city.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS, STEPS = ["move", "slash", "dash", "parry", "save"];
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/?seed=1234`, browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];

const enter = async weapon => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(`${weapon} ${e.message}`)); page.setDefaultTimeout(40000);
  await page.goto(url); await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.evaluate(id => window.__STARBLADE__.selectWeapon(id), weapon); await enterCity(page); await page.waitForFunction(() => window.__STARBLADE__.world?.lesson?.active); await page.keyboard.press("Escape");
  await page.evaluate(() => {
    const g = window.__STARBLADE__, l = g.world.lesson; g._loop = () => {}; g.audio.muted = true;
    const T = window.T = {
      key: (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, cancelable: true })),
      tick(n = 1) { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); },
      until(test, frames, note) { let n = 0; while (!test() && n < frames) { T.tick(); n++; } if (!test()) throw Error(`${g.weapon.id} ${note} · step=${l.stepId} missed=${l.missed} demo=${l.demo.active} x=${g.player.x | 0} y=${g.player.y | 0}`); return n; },
      go(step) { l.step = step - 1; l._next(); }, // 直接换到第几步，和玩家做完上一步时一样清空
      tap(code) { T.key(code, true); T.tick(2); T.key(code, false); T.tick(1); },
      // 看完一整段示范，记下演到了什么
      demo() {
        const p = g.player, d = l.dummy, seen = { slow: false, swing: false, hit: false, dash: false, parry: false, lit: false, blocked: g.world.blocksCombatInput }, from = { x: p.x, side: Math.sign(d.x - p.x) }, step = l.step;
        T.key("KeyA", true); T.key("KeyA", false); // 示范时乱按不会打断
        const frames = T.until(() => {
          seen.slow ||= g.timeScale < 0.5; seen.swing ||= p.slashSwingTimer > 0 || !!p.chainsawSawing || g.bullets.some(b => b.friendly); seen.hit ||= l.wobble > 0.2; seen.dash ||= p.dashTimer > 0; seen.parry ||= l.stepId === "parry" && l.wobble > 0.5; seen.lit ||= l._caps().some(o => o.lit);
          return !l.demo.active;
        }, 60 * 9, "示范停不下来");
        return { ...seen, seconds: frames / 60, crossed: Math.sign(d.x - p.x) !== from.side, moved: Math.abs(p.x - from.x), sameStep: l.step === step, keys: g.keys.size, lmb: g.lmbDown, hp: p.hp === p.maxHp };
      },
    };
  });
  return page;
};

const run = async weapon => {
  const page = await enter(weapon);
  for (const step of STEPS) {
    // 什么都不做：八秒算一次没做到。木人在旁边时，它每打中一拳算一次
    const r = await page.evaluate(step => {
      const g = window.__STARBLADE__, l = g.world.lesson, T = window.T, out = { step: l.stepId };
      if (l.stepId !== step) throw Error(`应该在 ${step}，实际在 ${l.stepId}`);
      T.tap("Enter"); out.early = l.stepId === step; // 还没卡住时，短按回车什么都不会发生
      out.wait = T.until(() => l.demo.active, 60 * 27, "三次没做到，却没有示范") / 60; out.missed = l.missed; out.demo = T.demo();
      return out;
    }, step);
    assert.ok(r.early, `${weapon} ${step} 短按回车就跳过了`); assert.equal(r.missed, 3);
    const d = r.demo; assert.ok(d.blocked && d.lit && d.sameStep && d.hp && d.seconds < 8, `${weapon} ${step} ${JSON.stringify(d)}`); assert.deepEqual([d.keys, d.lmb], [0, false], `${weapon} ${step} 示范完按键没有松开`);
    if (step === "slash") assert.ok(d.swing && d.hit && d.slow, `${weapon} 示范没有打中木人 ${JSON.stringify(d)}`);
    if (step === "dash") assert.ok(d.dash && d.crossed && d.slow, `${weapon} 示范没有冲过木人 ${JSON.stringify(d)}`);
    if (step === "parry") assert.ok(d.parry && d.slow, `${weapon} 示范没有弹反 ${JSON.stringify(d)}`);
    if (step === "move" || step === "save") assert.ok(d.moved > 60, `${weapon} ${step} 示范没有走起来 ${JSON.stringify(d)}`);
    // 示范只放一次；满五次可以短按回车只跳过这一步
    const skipped = await page.evaluate(() => { const g = window.__STARBLADE__, l = g.world.lesson, T = window.T, at = l.step, out = {}; T.until(() => l.missed >= 5, 60 * 18, "没有数到五次"); out.again = l.demo.active; out.can = l.canSkipStep; g._render(); T.tap("Enter"); out.active = l.active; out.next = l.active ? l.step - at : 1; out.hp = g.player.hp === g.player.maxHp; return out; });
    assert.deepEqual(skipped, { again: false, can: true, active: step !== "save", next: 1, hp: true }, `${weapon} ${step}`);
  }
  assert.deepEqual(await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world; g._render(); return [w.save.lesson, w.lesson.active, g.enemies.length > 0]; }), ["done", false, true]);
  await page.context().close();
};

try {
  const known = await (async () => { const page = await browser.newPage(); await page.goto(url); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); const ids = await page.locator("#weapon-picker button").evaluateAll(els => els.map(o => o.dataset.weapon)); await page.close(); return ids; })();
  const list = process.env.ONLY?.split(",") || known; assert.equal(known.length, WEAPON_IDS.length);
  for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map(run));

  // 弹反按早了、按晚了：木人打中三拳就示范；最后按对一次马上过
  let page = await enter("katana");
  const parry = await page.evaluate(() => {
    const g = window.__STARBLADE__, l = g.world.lesson, T = window.T, p = g.player, out = {}; T.go(3); p.x = l.dummy.x - 100; p.y = l.dummy.y; T.tick(2);
    out.wait = T.until(() => l.demo.active, 60 * 12, "被打三拳还不示范") / 60; T.demo();
    T.until(() => l.arm > 0.87, 300, "示范完木人不出拳"); g.buffers.parry = 0.14; T.until(() => l.stepId === "save", 90, "弹开一次还不算过"); out.missed = l.missed; return out;
  });
  assert.ok(parry.wait < 9 && parry.missed === 0, JSON.stringify(parry));
  // 太刀不用掐准：一直按住右键架着刀，拳头砸上来就算挡住
  const brace = await page.evaluate(() => { const g = window.__STARBLADE__, l = g.world.lesson, T = window.T, p = g.player; T.go(3); p.x = l.dummy.x - 95; p.y = l.dummy.y; g.mouseX = g.viewW - 40; g.mouseY = g.viewH / 2; const text = l._instruction().text; g.rmbDown = true; T.until(() => l.wait > 0, 60 * 5, "架着刀还不算挡住"); g.rmbDown = false; return [text, p.hp === p.maxHp]; });
  assert.match(brace[0], /按住右键架刀/); assert.ok(brace[1]);
  // 朝反方向乱砍也算没做到，但连点不会一秒就触发
  const wild = await page.evaluate(() => { const g = window.__STARBLADE__, l = g.world.lesson, T = window.T, p = g.player; T.go(1); p.x = l.dummy.x - 70; p.y = l.dummy.y; g.mouseX = 100; g.mouseY = 360; let n = 0; while (!l.demo.active && n < 900) { g.buffers.slash = 0.14; T.tick(); n++; } const demo = T.demo(); return { seconds: n / 60, hit: demo.hit }; });
  assert.ok(wild.seconds > 2.5 && wild.seconds < 8 && wild.hit, JSON.stringify(wild));
  // 示范中长按回车，照样整段跳过，操作还给玩家
  assert.deepEqual(await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world, l = w.lesson, T = window.T; T.go(2); l.missed = 3; T.until(() => l.demo.active, 10, "没有示范"); T.tick(20); T.key("Enter", true); T.tick(80); T.key("Enter", false); return [w.save.lesson, w.blocksCombatInput, g.keys.size, l.demo.active]; }), ["done", false, 0, false]);
  await page.context().close();

  if (shots) {
    page = await enter("katana");
    const shot = async (name, prepare) => { await page.evaluate(prepare); await page.evaluate(() => { const g = window.__STARBLADE__; g._syncHud(); g._render(); }); await page.screenshot({ path: `${shots}/${name}.png` }); };
    await shot("教学-示范弹反", () => { const g = window.__STARBLADE__, l = g.world.lesson, T = window.T, p = g.player; T.tick(40); T.go(3); p.x = l.dummy.x - 100; p.y = l.dummy.y; T.tick(60); l.missed = 3; T.until(() => l.demo.active && l._caps().some(o => o.lit) && l.arm > 0.84, 400, "没演到变金"); T.tick(12); });
    await shot("教学-轮到你了", () => { const l = window.__STARBLADE__.world.lesson; window.T.until(() => !l.demo.active, 400, "没演完"); window.T.tick(20); });
    await shot("教学-可以跳过这一步", () => { const l = window.__STARBLADE__.world.lesson; window.T.until(() => l.canSkipStep, 900, "不能跳过"); window.T.tick(20); });
    await shot("教学-示范挥刀", () => { const g = window.__STARBLADE__, l = g.world.lesson; window.T.go(1); l.missed = 3; g.player.x = l.dummy.x - 260; window.T.until(() => l.demo.active && l.wobble > 0.2, 400, "没打中"); });
    await page.context().close();
  }
  assert.deepEqual(errors, []);
  console.log(`ok ${list.length} 把兵器：做到一次就过；三次没做到放慢动作示范；五次后能只跳过一步；不掉血，长按仍可整段跳过`);
} finally { await browser.close(); server.close(); }
