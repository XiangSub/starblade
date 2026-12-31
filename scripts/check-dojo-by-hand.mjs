// 兵器道场的每一课，真人用鼠标键盘能不能做完：每把兵器加全部进阶路线，每课把下面这些打法挨个试，一种都过不去的就是死路
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-dojo-by-hand.mjs   ONLY=hammer 只试名字里带这个的   PAGES=2 机器忙时少开几页
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), only = process.env.ONLY || "", pages = only ? 1 : Number(process.env.PAGES) || 4;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];

const tryLessons = async part => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }); page.setDefaultTimeout(60000); page.on("pageerror", e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_DOJO_BOOTED__ && window.__STARBLADE_COMPANION__);
  return page.evaluate(async ({ part, pages, only }) => {
    const g = window.__STARBLADE__, dojo = window.__STARBLADE_DOJO_BOOTED__, P = () => g.player; g._loop = () => {}; g._render = () => {}; g.audio.muted = true;
    const { WEAPON_DOJO_STEPS } = await import("/src/weapon-dojo.js"), { ANCHOR_ROUTE_STEPS } = await import("/src/content/anchor-routes.js"), { BOW_ROUTE_STEPS } = await import("/src/content/bow-routes.js"), { HAMMER_ROUTE_STEPS } = await import("/src/content/hammer-routes.js"), { CHAINSAW_ROUTE_STEPS } = await import("/src/content/chainsaw-routes.js");
    const courses = [
      ...Object.entries(WEAPON_DOJO_STEPS).map(([id, steps]) => ({ name: id, steps, start: () => dojo.startWeapon(id) })),
      ...[["anchor", ANCHOR_ROUTE_STEPS, "startAnchorRoute"], ["bow", BOW_ROUTE_STEPS, "startBowRoute"], ["hammer", HAMMER_ROUTE_STEPS, "startHammerRoute"], ["chainsaw", CHAINSAW_ROUTE_STEPS, "startChainsawRoute"]]
        .flatMap(([id, routes, start]) => Object.entries(routes).map(([route, steps]) => ({ name: `${id}/${route}`, steps, start: () => dojo[start](route) }))),
    ].flatMap(({ name, steps, start }) => steps.map((step, i) => ({ name: `${name} 第 ${i + 1} 课 ${step.title}`, hint: step.hint, start: () => { start(); dojo._enterStep(i); } }))).filter(o => o.name.includes(only)).filter((_, i) => i % pages === part);

    const mouse = (down, button) => (down ? g.canvas : window).dispatchEvent(new MouseEvent(down ? "mousedown" : "mouseup", { button, clientX: g.mouseX, clientY: g.mouseY, bubbles: true, cancelable: true }));
    const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, bubbles: true, cancelable: true })), press = code => { key(code, true); key(code, false); };
    const near = o => Math.hypot(o.x - P().x, o.y - P().y), mean = (list, k) => list.reduce((sum, o) => sum + o[k], 0) / list.length;
    const LOOK = { // 往哪看：最近的木桩、几个木桩的正中间、柱子
      近的: foes => foes.sort((a, b) => near(a) - near(b))[0] || g.pillars[0], 中间: foes => (foes.length ? { x: mean(foes, "x"), y: mean(foes, "y") } : g.pillars[0]), 柱子: () => g.pillars[0],
    };
    let look = LOOK.近的, from = 0; const passed = () => dojo.stepIndex !== from || dojo.completed;
    const tick = n => {
      for (let i = 0; i < n && !passed(); i++) {
        const at = look(g.enemies.filter(e => e.hp > 0)); if (at) { g.mouseX = (at.x - g.camX) * g.camScale + g.viewW / 2; g.mouseY = (at.y - g.camY) * g.camScale + g.viewH / 2; }
        g._stepPlaying(1 / 60);
      }
    };
    const click = (button, frames = 2) => { mouse(true, button); tick(frames); mouse(false, button); }, times = (n, fn) => { for (let i = 0; i < n && !passed(); i++) fn(i); };
    const slash = n => times(n, () => { click(0); tick(9); }), shoot = (n, hold, gap = 6) => times(n, () => { click(0, hold); tick(gap); }), dash = code => { key(code, true); press("Space"); tick(10); key(code, false); };
    const isStriking = () => g.enemies.some(e => e.hp > 0 && /windup|lunge|arming/.test(e.state) && near(e) < 135);
    const WAYS = [
      () => slash(26), () => { click(0, 260); tick(20); }, () => { click(0, 125); tick(20); }, () => { tick(50); click(0); tick(30); click(0); tick(40); }, () => shoot(5, 52), () => shoot(5, 26), () => shoot(2, 52, 60), () => { tick(30); shoot(4, 56, 14); },
      () => { tick(4); click(2, 3); tick(50); }, () => { click(2, 50); tick(60); }, () => { click(2, 130); tick(60); }, () => { click(2, 3); tick(24); slash(6); }, () => { shoot(1, 34, 9); click(2, 3); tick(60); }, () => { shoot(1, 52, 22); click(2, 3); tick(60); }, () => { slash(14); click(2, 3); tick(60); }, () => { click(0); tick(14); click(2, 3); tick(60); },
      () => { times(5, () => { press("KeyT"); tick(20); }); tick(60); }, () => times(5, () => { press("KeyT"); tick(8); click(0); tick(18); }), () => times(5, () => { press("KeyT"); shoot(1, 52, 40); }),
      () => times(4, () => { dash("KeyS"); click(0); tick(20); click(0); tick(20); }), () => times(4, i => { dash(i % 2 ? "KeyA" : "KeyD"); click(0); tick(30); }), () => times(3, () => { dash("KeyS"); shoot(1, 56, 24); }), () => times(4, () => { press("KeyT"); tick(26); dash("KeyS"); click(0, 6); tick(50); }),
      () => { key("KeyD", true); slash(14); key("KeyD", false); }, () => { key("KeyA", true); shoot(4, 52); key("KeyA", false); }, () => { mouse(true, 0); tick(30); dash("KeyA"); tick(30); mouse(false, 0); tick(40); }, () => { mouse(true, 0); tick(120); dash("KeyD"); tick(120); mouse(false, 0); tick(30); },
      () => { mouse(true, 2); times(300, () => { if (!isStriking()) tick(1); }); mouse(false, 2); tick(20); times(6, () => { press("KeyT"); tick(12); }); }, // 按住右键，等他出手再松开，捡起兵器扔回去
      () => { mouse(true, 2); tick(20); slash(6); mouse(false, 2); }, () => { click(2, 3); tick(29); click(2, 3); tick(20); }, () => { click(0, 58); tick(8); click(2, 3); tick(40); }, () => { tick(4); click(2, 3); tick(12); click(2, 3); tick(24); }, () => { times(40, () => { click(0); tick(7); }); tick(60); }, () => { P().energy = 100; press("KeyQ"); tick(90); },
    ];
    const letGo = () => { for (const button of [0, 2]) mouse(false, button); for (const code of ["KeyA", "KeyD", "KeyS", "KeyW"]) key(code, false); };
    const canPass = lesson => Object.values(LOOK).some(where => WAYS.some(way => {
      look = where; lesson.start(); from = dojo.stepIndex; way(); const ok = passed(); letGo(); dojo.stop(false, false); return ok;
    }));
    return courses.map(lesson => ({ name: lesson.name, hint: lesson.hint, ok: canPass(lesson) }));
  }, { part, pages, only });
};

try {
  const lessons = (await Promise.all(Array.from({ length: pages }, (_, i) => tryLessons(i)))).flat(), stuck = lessons.filter(o => !o.ok);
  assert.ok(lessons.length >= (only ? 1 : 110), `只找到 ${lessons.length} 课`);
  assert.deepEqual(stuck.map(o => `${o.name}：${o.hint}`), [], "这些课照着提示做也过不去");
  assert.deepEqual(errors, []);
  console.log(`PASS 道场 ${lessons.length} 课都能用鼠标键盘做完`);
} finally { await browser.close(); server.close(); }
