// 选人页会动的预览：三个角色 × 每把兵器都演得出左键、右键看破和大招；不出声、不写存档、不碰正式那一局；收起就停，坏了就退回立绘
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-loadout-preview.mjs   ONLY=bow,lance 只演几把
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";
import { WEAPON_IDS } from "./weapon-ids.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const WEAPONS = process.env.ONLY?.split(",") || WEAPON_IDS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];

const open = async (options = {}) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, ...options })).newPage(); page.setDefaultTimeout(60000);
  page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url); await page.waitForFunction(() => window.__STARBLADE_COMPANION__ && window.__STARBLADE_PREVIEW__);
  return page;
};

try {
  // 一轮演完：每段都打得到人，右键一定看破，大招真的放出来
  const perform = async hero => {
    const page = await open(); await page.evaluate(hero => window.__STARBLADE__.meta && import("/src/characters.js").then(m => m.characterStore.equip(hero)), hero);
    await page.click("#btn-armory"); await page.waitForFunction(() => window.__STARBLADE_PREVIEW__.act === 0);
    const shows = await page.evaluate(weapons => {
      const V = window.__STARBLADE_PREVIEW__, main = window.__STARBLADE__, out = {}; V.round++; // 停下自动播放，由检查一帧一帧走
      const g = V.game, tally = {}, count = (name, fn) => g.events.on(name, fn); let now;
      count("hit", () => { now.hits[V.act]++; }); count("parry", () => { now.counters++; }); count("ult", () => { now.ults++; });
      for (const id of weapons) {
        main.selectWeapon(id); now = tally[id] = { hits: [0, 0, 0], counters: 0, ults: 0, away: 0 }; V.script = V._perform(); V.act = -1;
        let last = -1;
        for (let i = 0; i < 1600; i++) {
          V._step(); if (V.act === 0 && last === 2) break; last = V.act;
          const left = Math.abs(g.player.x - g.camX) * g.camScale, up = Math.abs(g.player.y - g.camY) * g.camScale;
          now.away = left > g.viewW / 2 || up > g.viewH / 2 ? now.away + 1 : now.away; // 主角跑出画面几帧
        }
        now.weapon = g.weapon.id; now.finished = last === 2; out[id] = now;
      }
      return out;
    }, WEAPONS);
    for (const [id, o] of Object.entries(shows)) {
      const who = `${hero} ${id} ${JSON.stringify(o)}`;
      assert.equal(o.weapon, id); assert.ok(o.finished, `没有演完一轮：${who}`); assert.ok(o.hits.every(n => n > 0), `有一段没打到人：${who}`);
      assert.ok(o.counters >= 1, `右键没有看破：${who}`); assert.equal(o.ults, 1, `大招没放出来：${who}`); assert.ok(o.away < 30, `主角跑出画面太久：${who}`);
    }
    await page.context().close();
  };
  await Promise.all(["kage", "shura", "yuki"].map(perform));

  // 真的在页面里播：先立绘，再活动画面，按键一行一行亮；不出声、不写存档、正式那一局原样
  let page = await open();
  await page.click("#btn-armory"); await page.waitForSelector('#weapon-picker [data-weapon="lance"]');
  // 点下去的那一刻就看，不隔着网络等：电脑一忙，立绘那一会儿早就过了
  const first = await page.evaluate(() => { const V = window.__STARBLADE_PREVIEW__; document.querySelector('#weapon-picker [data-weapon="lance"]').click(); return [V.act, V.side.classList.contains("live"), V.poster > 0.3]; });
  await page.evaluate(() => {
    const g = window.__STARBLADE__, noisy = window.noisy = [];
    for (let o = g.audio; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) for (const key of Object.getOwnPropertyNames(o)) if (/^play/.test(key) && typeof g.audio[key] === "function" && !Object.hasOwn(g.audio, key)) { const real = g.audio[key]; g.audio[key] = (...a) => { noisy.push(key); return real.apply(g.audio, a); }; }
    window.before = { saves: JSON.stringify(Object.entries(localStorage).filter(([k]) => !/jukebox/.test(k)).sort()), player: g.player, enemies: g.enemies.length, pools: window.__STARBLADE_POOLS__.bullets, body: document.body.className };
  });
  assert.deepEqual(first, [-1, false, true], "换了兵器要先看立绘");
  const lit = () => page.evaluate(() => [...document.querySelectorAll("#weapon-desc span")].map(row => row.classList.contains("on")).indexOf(true));
  for (const act of [0, 1, 2]) { await page.waitForFunction(act => window.__STARBLADE_PREVIEW__.act === act, act); assert.equal(await lit(), act, "亮起来的按键和正在演的不是同一招"); }
  await page.keyboard.press("KeyT"); await page.keyboard.press("Space");
  const after = await page.evaluate(() => {
    const g = window.__STARBLADE__, V = window.__STARBLADE_PREVIEW__, was = window.before;
    return { noisy: window.noisy, saves: JSON.stringify(Object.entries(localStorage).filter(([k]) => !/jukebox/.test(k)).sort()) === was.saves, player: g.player === was.player, enemies: g.enemies.length === was.enemies, mode: g.mode, pools: window.__STARBLADE_POOLS__.bullets === was.pools, body: document.body.className === was.body, own: V.game !== g && V.game.audio !== g.audio && V.game.sprites === g.sprites, weapon: V.game.weapon.id, live: V.side.classList.contains("live") };
  });
  assert.deepEqual(after, { noisy: [], saves: true, player: true, enemies: true, mode: "title", pools: true, body: true, own: true, weapon: "lance", live: true });
  // 换角色：重新从立绘开始；收起这一页就停
  await page.click('#char-picker [data-char="yuki"]'); assert.equal(await page.evaluate(() => window.__STARBLADE_PREVIEW__.act), -1);
  await page.click("#btn-armory-close"); await page.waitForFunction(() => !window.__STARBLADE_PREVIEW__.playing);
  const still = await page.evaluate(async () => { const g = window.__STARBLADE_PREVIEW__.game, t = g.time; await new Promise(r => setTimeout(r, 400)); return g.time === t; }); assert.ok(still, "页面收起来了还在跑");
  // 上次就选了星矛，这次打开选人页没再点兵器：预览比正式那一局先用到它，T 键掷矛仍然归正式那一局
  await page.reload(); await page.waitForFunction(() => window.__STARBLADE_COMPANION__ && window.__STARBLADE_PREVIEW__); await page.click("#btn-armory"); await page.waitForFunction(() => window.__STARBLADE_PREVIEW__.act === 0); await page.waitForTimeout(500); await page.click("#btn-armory-close");
  const thrown = await page.evaluate(() => {
    const g = window.__STARBLADE__, preview = window.__STARBLADE_PREVIEW__.game; g.startRun(true); g._loop = () => {}; for (let i = 0; i < 5; i++) g._stepPlaying(1 / 60);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyT", bubbles: true })); return [g.weapon.id, g.player.lanceThrow.state, preview.player.lanceThrow.state];
  });
  assert.deepEqual(thrown, ["lance", "flying", "held"], "按 T 掷出去的不是正式那一局的矛");
  await page.context().close();

  // 演到一半出错：退回立绘，选人照常
  page = await open(); await page.click("#btn-armory"); await page.waitForFunction(() => window.__STARBLADE_PREVIEW__.act === 0);
  await page.evaluate(() => { window.__STARBLADE_PREVIEW__.game._render = () => { throw Error("故意弄坏"); }; }); await page.waitForFunction(() => !window.__STARBLADE_PREVIEW__.side.classList.contains("live"));
  await page.click('#weapon-picker [data-weapon="hammer"]'); assert.equal(await page.evaluate(() => window.__STARBLADE__.weapon.id), "hammer"); await page.waitForTimeout(300);
  assert.equal(errors.filter(text => /活动预览停了/.test(text)).length, 1, "出错要记一条，而且只记一条"); errors.splice(0, errors.length, ...errors.filter(text => !/活动预览停了/.test(text)));
  await page.context().close();

  // 系统里关掉了动画的人，只看立绘
  page = await open({ reducedMotion: "reduce" }); await page.click("#btn-armory"); await page.waitForTimeout(2200);
  assert.deepEqual(await page.evaluate(() => { const V = window.__STARBLADE_PREVIEW__; return [V.game, V.side.classList.contains("live")]; }), [null, false]); await page.context().close();

  assert.deepEqual(errors, []);
  console.log(`PASS 选人页预览：三个角色 × ${WEAPONS.length} 把兵器都演得出三招，不出声、不写存档，收起就停`);
} finally { await browser.close(); server.close(); }
