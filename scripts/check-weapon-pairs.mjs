// 最高难度背两把：16×15 种搭配，在前一把挥到一半、右键按着、刚掷出去时换过去，都要换得动、打得到、算连携、不留尾巴；再真打几组点名的搭配
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-weapon-pairs.mjs   PAGES=同时几页
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), PAGES = +process.env.PAGES || 4;
// 前一把用右键把人控住，后一把换刃接上
const COMBOS = [["scythe", "hammer"], ["bulwark", "gauntlets"], ["anchor", "chainsaw"], ["whipsword", "greatsword"], ["swordshield", "lance"], ["hammer", "katana"], ["pistols", "lance"], ["flyswords", "scythe"]];
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const enter = async () => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.setDefaultTimeout(100000);
  page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"], bought: { x: 1 }, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, { createEnemy } = await import("/src/enemies.js"), { droneStore } = await import("/src/companion.js");
    droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.streetEvents.update = () => {}; w.skipAreaEntry(); g.selectDifficulty("shura");
    const key = (code, down = true) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, bubbles: true, cancelable: true }));
    const mouse = (type, button) => (type === "mousedown" ? g.canvas : window).dispatchEvent(new MouseEvent(type, { button, bubbles: true, cancelable: true, clientX: g.mouseX, clientY: g.mouseY }));
    let foe; const tick = (n = 1) => { for (let i = 0; i < n; i++) { const e = foe; g.hitstop = 0; g.mouseX = g.viewW / 2 + (e.x - g.camX) * g.camScale; g.mouseY = g.viewH / 2 + (e.y - g.camY) * g.camScale; g._stepPlaying(1 / 60); } }; // 准星一直跟着人
    const place = () => { mouse("mouseup", 0); mouse("mouseup", 2); Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, slashCd: 0, glide: null, dashTimer: 0 }); g.camX = p.x; g.camY = p.y; };
    const set = (a, b, more) => {
      g.selectWeapon(b); g.selectWeapon(a); g.meta.setWeapon(a, b);
      const e = foe = Object.assign(createEnemy("rusher", 835, 1720, 60), { alert: true, state: "idle", stateTimer: 99, speed: 0, armor: false, hp: 1e6, maxHp: 1e6 }, more);
      g.enemies = [e]; g.barrels = []; w.drops = []; g._clearBullets(); g._clearInputs(); g.keys.clear(); g.slowMoTimer = 0;
      Object.assign(p, { comboStep: 0, comboReset: 0, invuln: 9, critChance: 0, swapChainCd: {}, link: null, riposte: 0, spirit: null, energy: 0, stamina: 2, hp: p.maxHp }); place(); tick(30); return e;
    };
    const swap = e => { const hp = e.hp; key("KeyV"); key("KeyV", false); tick(1); const now = g.weapon.id, far = Math.hypot(p.x - e.x, p.y - e.y); mouse("mouseup", 0); mouse("mouseup", 2); tick(40); return { now, far, dealt: hp - e.hp, told: !!p.link?.told }; };
    const ACTS = { 挥到一半: () => { mouse("mousedown", 0); tick(9); }, 右键按着: () => { mouse("mousedown", 2); tick(14); }, 刚掷出去: () => { key("KeyT"); tick(6); key("KeyT", false); } };
    window.T = {
      pairs(first, ids) {
        const bad = []; let n = 0;
        for (const b of ids) if (b !== first) for (const [name, act] of Object.entries(ACTS)) {
          const e = set(first, b, { knockImmune: true, stunTimer: 9 }), say = m => bad.push(`${first} 换 ${b}（${name}）${m}`); act(); const r = swap(e); n++;
          if (r.now !== b) say(`没换过去，手里是 ${r.now}`);
          else if (r.far < 110 && !(r.dealt > 0 && r.told)) say(`贴身 ${Math.round(r.far)} 却${r.dealt > 0 ? "没有连携" : "没打到"}`); // 弓的右键是蹬开，离远了打不到是对的
          tick(60); place(); Object.assign(e, { x: 835, y: 1720, vx: 0, vy: 0 }); tick(1); /* 人挪回来了，准星先跟过去再按 */ const hp = e.hp; mouse("mousedown", 0); tick(b === "greatsword" || b === "bow" ? 50 : 40); mouse("mouseup", 0); tick(25);
          if (e.hp >= hp) say("换完以后左键打不出伤害");
        }
        return { n, bad };
      },
      combo(a, b) { const e = set(a, b, { stunTimer: 0 }); mouse("mousedown", 2); tick(3); mouse("mouseup", 2); let n = 0; while (!(e.stunTimer > 0 || e.chillTimer > 0) && n++ < 60) tick(1); const held = e.stunTimer > 0 || e.chillTimer > 0; tick(2); const r = swap(e); return { pair: `${a} 接 ${b}`, held, now: r.now === b, told: r.told }; },
    };
  });
  return page;
};

try {
  const jobs = WEAPON_IDS.slice(), bad = []; let tried = 0, combos;
  await Promise.all(Array.from({ length: PAGES }, async (_, i) => {
    const page = await enter();
    if (i === 0) combos = await page.evaluate(list => list.map(([a, b]) => window.T.combo(a, b)), COMBOS);
    while (jobs.length) { const r = await page.evaluate(([a, ids]) => window.T.pairs(a, ids), [jobs.shift(), WEAPON_IDS]); tried += r.n; bad.push(...r.bad); }
  }));
  if (process.env.VERBOSE) console.log(combos);
  assert.equal(tried, WEAPON_IDS.length * (WEAPON_IDS.length - 1) * 3); assert.deepEqual(bad, []);
  assert.deepEqual(combos.filter(o => !(o.held && o.now && o.told)), [], "点名的搭配接不上"); assert.deepEqual(errors, []);
  console.log(`ok ${tried} 种换法都换得动、接得上；${combos.map(o => o.pair).join("、")} 真打也算连携`);
} finally { await browser.close(); server.close(); }
