// 教学从新存档走到第一章巡逻。通过实际输入事件操作，不给教学改步数或填命中数。
import { enterCity } from "./enter-city.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "18463";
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
  page.setDefaultTimeout(8000);
  await page.addInitScript(() => localStorage.clear());
  await page.goto(`http://127.0.0.1:${port}/?seed=1234`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  const weapons = await page.locator("#weapon-picker button").evaluateAll(els => els.map(el => el.dataset.weapon));
  assert.equal(weapons.length, WEAPON_IDS.length);

  for (const weapon of [...weapons, "chainsaw-dry"]) {
    const equipped = weapon.split("-")[0];
    if (weapon !== weapons[0]) await page.reload();
    await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
    await page.click("#btn-armory");
    await page.click(`#weapon-picker [data-weapon="${equipped}"]`);
    await page.click("#btn-armory-close");
    await enterCity(page);
    await page.waitForFunction(() => window.__STARBLADE__.world?.lesson?.active);
    await page.keyboard.press("Escape");
    const result = await page.evaluate(dry => {
      const g = window.__STARBLADE__, w = g.world, l = w.lesson, p = g.player;
      g._loop = () => {};
      g.audio.muted = true;
      const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code }));
      const mouse = (type, button = 0, dir = 1) => g.canvas.dispatchEvent(new MouseEvent(type, {
        bubbles: true, button, clientX: innerWidth / 2 + 450 * dir, clientY: innerHeight / 2,
      }));
      const tick = (n = 1) => {
        for (let i = 0; i < n; i++) {
          g._stepPlaying(1 / 60);
          if (l.active && g.enemies.length) throw Error("教学区刷出了敌人");
        }
      };
      const until = (test, frames, note) => {
        while (!test() && frames-- > 0) tick();
        if (!test()) throw Error(`${g.weapon.id} ${note} step=${l.stepId} wait=${l.wait} x=${p.x} y=${p.y}`);
      };
      const walk = (code, test) => {
        key(code, true);
        until(test, 160, code);
        key(code, false);
        tick(16);
      };
      const aim = dir => { mouse("mousemove", 0, dir); tick(12); };
      const attack = dir => {
        aim(dir);
        mouse("mousedown", 0, dir);
        tick(5);
        mouse("mouseup", 0, dir);
        tick(35);
      };
      const dash = code => {
        key(code, true);
        key("Space", true); tick(); key("Space", false);
        tick(6); key(code, false);
        tick(22);
      };
      g._render();
      walk("KeyD", () => p.x >= 590);
      until(() => l.stepId === "slash", 80, "没到光圈");
      if (g.weapon.id !== "bow") walk("KeyD", () => p.x > l.dummy.x - 98);
      if (w.save.shrine) throw Error("练习中就绑定了存档点");
      g._render();
      if (g.weapon.chargePrimary) {
        attack(-1);
        if (l.wait > 0) throw Error("向反方向攻击也算命中");
      }
      if (dry) {
        aim(-1); mouse("mousedown", 0, -1);
        until(() => p.chainsawState.outOfFuel, 450, "链锯没有耗尽燃料");
        mouse("mouseup", 0, -1); tick(40);
        if (l.wait > 0) throw Error("背向木人空转也算命中");
      }
      if (g.weapon.id === "bow") {
        const switchArrow = () => { key("KeyT", true); key("KeyT", false); };
        switchArrow();
        attack(1);
        if (p.bowState.last.arrowType !== "scatter" || !(l.wait > 0)) throw Error("散射命中没有记上");
        l.step = 0; l._next(); // 再练一次，换一种箭
        switchArrow(); switchArrow();
        attack(1); tick(26);
        if (p.bowState.last.arrowType !== "return" || l.stepId === "slash" && !(l.wait > 0)) throw Error("回箭漏计");
        if (l.step > 2) throw Error("回箭重复计分");
        switchArrow();
      }
      for (let i = 0; i < 5 && l.stepId === "slash" && l.wait <= 0; i++) attack(1);
      until(() => l.stepId === "dash", 80, "打不动木人");
      dash("KeyD"); dash("KeyA");
      until(() => l.stepId === "parry", 90, "冲刺不计数");
      if (g.weapon.id === "katana") {
        walk("KeyA", () => p.x < 470);
        tick(160); g._render();
        if (l.wait > 0 || l.arm || !l._instruction().target) throw Error("远离木人时还在出拳或丢失了方向");
      }
      if (p.x < l.dummy.x - 130) walk("KeyD", () => p.x > l.dummy.x - 110);
      if (p.x > l.dummy.x + 130) walk("KeyA", () => p.x < l.dummy.x + 110);
      // 双刀第一次只需穿到背后，不能仍要求等到金圈。计数、体力和星核都不应被教学消耗。
      const shadow = g.weapon.id === "daggers";
      if (shadow) {
        if (!l._instruction().text.includes("影步") || l._ready) throw Error("双刀仍在等弹反");
      } else until(() => l.arm > 0.86, 190, "木人不出拳");
      const side = Math.sign(p.x - l.dummy.x), energy = p.energy, parries = g.stats.parries;
      g._render();
      mouse("mousedown", 2); tick(2); mouse("mouseup", 2);
      until(() => l.wait > 0, 23, "兵器右键没计数");
      if (shadow && (side === Math.sign(p.x - l.dummy.x) || p.shadowStep.charges !== 2 ||
          p.energy !== energy || g.stats.parries !== parries)) throw Error("影步未穿身或错误结算实战资源");
      if (p.parryCd !== 0) throw Error("弹反成功没有刷新冷却");
      until(() => l.stepId === "save", 80, "没有进入存档教学");
      g._render();
      walk("KeyA", () => p.x <= 624);
      until(() => !l.active, 100, "没完成教学");
      const hint = w.guide.buildObjective().how;
      if (g.weapon.id === "bow" && !hint.includes("松开射箭")) throw Error("弓箭操作提示没有跟随兵器");
      if (g.weapon.id === "chainsaw" && !hint.includes("持续锯击")) throw Error("链锯操作提示没有跟随兵器");
      if (w.save.ch1Step !== 1) throw Error("教学已经点亮了雨港存档点，主线却又让玩家点一次");
      g._syncHud(); g._render();
      // 直接跟着路标走，使用方向键和鼠标实打，确认走到就开打、打倒了算数。
      if (g.weapon.id === "katana") {
        for (let i = 0; i < 900 && w.fight.wave < 1; i++) {
          const foe = w.story.spot, dx = foe.x - p.x, dy = foe.y - p.y, distance = Math.hypot(dx, dy);
          for (const [code, held] of [["KeyD", dx > 30], ["KeyA", dx < -30], ["KeyW", dy < -30], ["KeyS", dy > 30]]) {
            const moving = held && distance > 65;
            if (g.keys.has(code) !== moving) key(code, moving);
          }
          const opts = { bubbles: true, button: 0, clientX: innerWidth / 2 + (foe.x - g.camX) * g.camScale,
            clientY: innerHeight / 2 + (foe.y - g.camY) * g.camScale };
          g.canvas.dispatchEvent(new MouseEvent("mousemove", opts));
          if (w.fight.running && distance < 100 && !g.lmbDown) g.canvas.dispatchEvent(new MouseEvent("mousedown", opts));
          tick();
        }
        mouse("mouseup");
        if (w.fight.wave < 1 || g.stats.kills < 2) throw Error("第一场架没打起来，或者打倒了不算数");
      }
      const saved = JSON.parse(localStorage.getItem("starblade_adventure_v1"));
      return { weapon: g.weapon.id, lesson: saved.lesson, checkpoint: saved.shrine,
        goal: w.story.current?.id, enemies: g.enemies.length, mode: g.mode, errors: g.frameErrorCount || 0 };
    }, weapon === "chainsaw-dry");
    assert.equal(result.weapon, equipped);
    assert.equal(result.lesson, "done");
    assert.equal(result.checkpoint, "harbor");
    assert.ok(result.goal === "first_fight" && result.enemies > 0, `教学之后没有接上第一场架：${JSON.stringify(result)}`);
    assert.equal(result.mode, "playing");
    assert.equal(result.errors, 0);
    console.log(weapon, "教学通过，已进入第一场战斗", result.goal);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.kill();
}
