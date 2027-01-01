// 指引：什么时候看左上角，都写着现在做什么、往哪走、到了怎么做；平静时不收起来；做完一件说「完成了」并接着给下一件。
// 跟当前这步没关系的东西先不亮，轮到了才亮、只解释一次；旧存档照旧。箭头照着走不会撞墙、不会掉下去。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-guidance.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS, ONLY = process.env.ONLY;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const KEYS = ["harbor", "market", "forge", "ice"], NEW = { introSeen: true, lesson: "done", ch1Plan: 2, known: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600 };
const VERB = /^(点亮|打退|打倒|找|赶走|过桥|打赢|赢下|打进|追上|拉下|捡起|去|出城|登上|砍下|打捞|采下|打爆|把|拿回|敲响|接着去|带着|回到)/, COMPASS = /[向往][东南西北]|[东南西北]侧|东南|西南|东北|西北/;

const open = async (save, [width, height] = [1280, 720]) => {
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage(); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(o => localStorage.setItem("starblade_adventure_v1", JSON.stringify(o)), save);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world, p = g.player; g._loop = () => {}; g.audio.muted = true; w.skipAreaEntry();
    const step = n => { for (let i = 0; i < n; i++) { p.hp = p.maxHp; p.invuln = 9; g.hitstop = 0; g._stepPlaying(1 / 60); } };
    const stand = (x, y) => { Object.assign(p, { x, y, vx: 0, vy: 0, safeX: undefined }); g.camX = x; g.camY = y; };
    // 左上角画了哪些字：文字、画在屏幕上的左右上下
    const written = () => {
      const out = [], own = CanvasRenderingContext2D.prototype.fillText, draw = w.guide.drawScreen; let on = false;
      w.guide.drawScreen = function (...a) { on = true; try { return draw.apply(this, a); } finally { on = false; } };
      CanvasRenderingContext2D.prototype.fillText = function (t, x, y, max) {
        if (on) { const m = this.getTransform(), k = m.a / g.dpr, wide = Math.min(this.measureText(t).width, max ?? Infinity) * k, sx = (m.e + m.a * x) / g.dpr, sy = (m.f + m.d * y) / g.dpr, size = parseFloat(/([\d.]+)px/.exec(this.font)[1]) * k, left = this.textAlign === "center" ? sx - wide / 2 : sx; out.push({ text: String(t), left, right: left + wide, top: sy - size * 0.6, bottom: sy + size * 0.6, size, alpha: this.globalAlpha }); }
        return own.call(this, t, x, y, max);
      };
      try { g._render(); } finally { CanvasRenderingContext2D.prototype.fillText = own; w.guide.drawScreen = draw; }
      return out;
    };
    const play = (seconds, each = () => {}) => { for (let i = 0; i < seconds * 10; i++) { each(); step(6); g._render(); } }; // 像真的在玩：一直在画，看了多久才算得出来
    window.t = { g, w, p, step, stand, written, play, say: () => written().filter(o => o.left < 400 && o.top < 260).map(o => o.text).join("") };
  });
  return page;
};
const shot = async (page, name) => { if (shots) { await page.evaluate(() => window.t.g._render()); await page.screenshot({ path: `${shots}/${name}.png` }); } };
const failed = [];
const part = async (name, run) => { if (ONLY && !name.includes(ONLY)) return; try { await run(); console.log(`ok ${name}`); } catch (error) { failed.push(name); console.error(`没过 ${name}：${error.message}`); } }; // 各段互不相干，都跑完再一起报

try {
  await part("每一步都说得清", async () => {
    const page = await open(NEW), all = await page.evaluate(async KEYS => {
      const { w } = window.t, { CHAPTER_1_STEPS } = await import("/src/world/story-ch1.js"), { regions } = await import("/src/world/region.js"), out = [], take = name => { const o = w.guide.buildObjective(); out.push({ name, title: o.title, how: o.how, mark: o.mark, target: o.target && [o.target.x, o.target.y], id: o.id }); };
      w.populate = () => {};
      for (const [i, step] of CHAPTER_1_STEPS.entries()) {
        Object.assign(w.save, { ch1Step: i, ch1Fights: [], keys: KEYS.slice(0, CHAPTER_1_STEPS.slice(0, i).filter(o => o.boss).length) }); take(step.id);
        if (step.after) { w.save.ch1Fights = [step.id]; take(`${step.id} 打完`); }
        if (step.boss) { w.drops.push({ ...w.map.lords.find(o => o.id === step.boss), x: 700, y: 1700 }); take(`${step.id} 倒下`); w.drops.length = 0; }
      }
      Object.assign(w.save, { ch1Step: 16, ch1Done: true, keys: KEYS.slice(0, 3) }); take("第四把钥匙"); w.save.keys = KEYS; take("第一次出城"); w.save.seals = ["metro", "wreck"]; take("两道封印"); w.save.seals = regions.slice(0, 8).map(o => o.id); take("王座"); w.save.seals = [];
      for (const r of regions) {
        const map = w._mapOf(r.id), n = map.task?.at.length || 0; w.save.tasks[r.id] = []; w._load(map, map.start); take(`${r.id} 刚到`);
        for (let i = 0; i < n; i++) w.save.tasks[r.id] = [...w.save.tasks[r.id], i]; if (n) take(`${r.id} 首领`);
        w.save.seals = [r.id]; take(`${r.id} 拿到封印`); w.save.seals = [];
      }
      return out;
    }, KEYS);
    for (const o of all) {
      assert.match(o.title, VERB, `${o.name}：「${o.title}」不是动词开头`); assert.ok(o.title.length <= 14, `${o.name}：标题太长 ${o.title}`); assert.ok(o.how?.length >= 8 && o.how.length <= 52, `${o.name}：没说清怎么做「${o.how}」`);
      assert.doesNotMatch(o.title + o.how, COMPASS, `${o.name}：还在说东南西北「${o.how}」`); assert.ok(o.target, `${o.name}：没有去向`); assert.ok(o.mark?.name && o.mark.act, `${o.name}：目标头上没有名字和动作`);
    }
    assert.ok(all.length > 50, `只看了 ${all.length} 处`); await page.context().close();
  });

  await part("平静时不收起来，打架收成一行，打完马上展开", async () => {
    const page = await open({ ...NEW, ch1Step: 2, ch1Fights: ["first_fight"] }), r = await page.evaluate(async () => {
      const { g, w, p, step, stand, say, play } = window.t, { createEnemy } = await import("/src/enemies.js"), how = w.guide.buildObjective().how, out = { how }, calm = () => { g.enemies = []; w.respawns = []; };
      w.streetEvents.update = () => {}; stand(700, 1760); calm(); step(60); out.soon = say(); play(20, calm); out.late = say();
      const foe = Object.assign(createEnemy("rusher", p.x + 300, p.y, 50), { alert: true, state: "idle", stateTimer: 999 }); g.enemies = [foe]; step(30); out.fight = say(); g.enemies = []; step(2); out.after = say(); return out;
    }), plain = text => text.replace(/\s/g, "");
    for (const k of ["soon", "late", "after"]) assert.ok(plain(r[k]).includes(plain(r.how)), `${k}：做法收起来了，只剩「${r[k]}」`);
    assert.ok(plain(r.late).includes("米"), "没写还有多远"); assert.ok(!plain(r.fight).includes(plain(r.how)), "打架时没有收成一行"); assert.match(r.fight, /找老铁/, "打架时连标题也没了"); await page.context().close();
  });

  await part("一换目标就开打，做法也露得出来；做完说完成并接着给下一件", async () => {
    const page = await open({ ...NEW, ch1Step: 7, met: true, bought: { armor_plate: 1 }, smithy: { blade: 1 }, ch1Fights: ["first_fight", "docks", "lantern"], visitedShrines: ["harbor", "market"] }), r = await page.evaluate(async () => {
      const { g, w, step, stand, say, written, play } = window.t, cur = w.story.current, out = {}; w.streetEvents.update = () => {};
      stand(cur.x, cur.y); step(20); out.running = w.fight.running; step(40); out.fresh = say(); play(9); out.later = say();
      for (let i = 0; i < 400 && !w.save.ch1Fights.includes(cur.id); i++) { for (const e of w.fight.foes.slice()) { e.hp = 1; g.damageEnemy(e, 1e6, false, 0, 0); } g.enemies = g.enemies.filter(e => w.fight.foes.includes(e)); step(1); } step(150);
      for (let i = 0; i < 300 && w.story.current === cur; i++) step(1); document.getElementById("relic-keep")?.click(); g.enemies = []; step(20); const at = written(); out.done = at.find(o => /完成了/.test(o.text))?.text; out.next = [w.guide.buildObjective().title, w.guide.buildObjective().how]; out.both = at.map(o => o.text).join("");
      for (let i = 0; i < 6; i++) { g.enemies = []; step(60); } out.gone = say(); return out;
    });
    assert.ok(r.running, "走到剑客跟前没开打"); assert.match(r.fresh, /刀会发亮/, "一开打，怎么打就没了"); assert.doesNotMatch(r.later, /刀会发亮/, "打了很久还占着两行");
    assert.match(r.done || "", /完成了：打赢街头剑客/, `没说完成了：${r.both}`); assert.ok(r.both.includes(r.next[0]) && r.both.replace(/\s/g, "").includes(r.next[1].slice(0, 8)), `说完成的同时没给下一件：${r.both}`); assert.doesNotMatch(r.gone, /完成了/, "「完成了」一直不走"); await page.context().close();
  });

  await part("新档一件一件来，每样解释一次", async () => {
    const page = await open({ ...NEW, ch1Step: 1 }), r = await page.evaluate(async KEYS => {
      const { g, w, p, step, stand } = window.t, { isReady } = await import("/src/world/pacing.js"), { STEP_IDS } = await import("/src/world/chapter-ids.js"), { CITY_SECRETS, SHORTCUT_GATES } = await import("/src/world/city-mechanics.js"), { MAG_LOCKS } = await import("/src/world/magnet-hand.js");
      w.story.update = () => {}; w.fight.update = () => {}; const FEATURES = ["items", "secrets", "streetEvents", "sideTools", "quests", "gates", "grapple", "magnet", "trialGate", "rematch", "threat"], first = {}, out = { first };
      for (const [i, id] of [...STEP_IDS, "done"].entries()) { Object.assign(w.save, { ch1Step: i, ch1Done: id === "done", keys: KEYS.slice(0, i > 15 ? 3 : i > 11 ? 2 : i > 9 ? 1 : 0), grapple: id === "done" }); for (const f of FEATURES) if (!first[f] && isReady(g, f)) first[f] = id; }
      Object.assign(w.save, { keys: KEYS }); for (const f of FEATURES) if (!first[f] && isReady(g, f)) first[f] = "四把钥匙";
      // 还没轮到：站在宝箱旁边挥刀也不会捡到，没有牌子，磁铁槽看不见
      Object.assign(w.save, { ch1Step: 1, ch1Done: false, keys: [], grapple: false, known: [] }); const offers = [], offer = g.prompts.offer.bind(g.prompts); g.prompts.offer = o => { offers.push(o.text); return offer(o); };
      const visit = (x, y) => { stand(x, y); /* 站到它跟前，不是离它最近的街口 */ for (let i = 0; i < 8; i++) { g.enemies = []; p.slashSwingTimer = 0.2; step(1); g._render(); } };
      const spots = [...CITY_SECRETS.filter(o => o.zone === "harbor").map(o => [o.x, o.y]), ...SHORTCUT_GATES.slice(0, 1).map(o => [(o.x1 + o.x2) / 2, o.y - 60]), [MAG_LOCKS[0].x, MAG_LOCKS[0].y], [262, 1700]]; for (const at of spots) visit(...at);
      out.early = { secrets: w.save.secrets.length, offers: [...new Set(offers)], item: document.getElementById("sb-active-slot").classList.contains("show"), news: w.news.showing, known: w.save.known };
      // 轮到了：走近宝箱才解释，只一次
      const said = [], wait = seconds => { for (let i = 0; i < seconds * 10; i++) { g.enemies = []; w.respawns = []; step(6); const id = w.news.card?.id; if (id && said.at(-1) !== id) said.push(id); } }; w.streetEvents.update = () => {};
      Object.assign(w.save, { ch1Step: 8, known: [] }); const roof = CITY_SECRETS[0]; stand(roof.x - 120, 1700); w.skipAreaEntry(); wait(60); out.said = said.slice(); out.known = [...w.save.known]; wait(40); out.again = said.length - out.said.length; out.item = document.getElementById("sb-active-slot").classList.contains("show"); stand(roof.x, roof.y); g.keys.clear(); step(4); p.slashSwingTimer = 0.2; step(3); out.claimed = w.save.secrets.length; return out;
    }, KEYS);
    assert.deepEqual(r.first, { items: "lantern", secrets: "guards", streetEvents: "north", quests: "forge_elite", sideTools: "forge_gate", grapple: "done", magnet: "done", trialGate: "done", rematch: "done", threat: "done", gates: "四把钥匙" }, `亮的时候不对：${JSON.stringify(r.first)}`);
    assert.deepEqual(r.early, { secrets: 0, offers: r.early.offers, item: false, news: false, known: [] }, "还没轮到的东西冒出来了"); assert.ok(!r.early.offers.some(t => /宝箱|铁门|磁铁|裂开|墙/.test(t)), `还没轮到就挂了牌子：${r.early.offers}`);
    assert.ok(r.said.includes("items") && r.said.includes("secrets"), `没解释：${r.said}`); assert.equal(new Set(r.said).size, r.said.length, `重复解释：${r.said}`); assert.equal(r.again, 0, "又解释了一遍"); assert.ok(r.known.includes("secrets")); assert.ok(r.item, "道具没亮"); assert.equal(r.claimed, 1, "轮到了却捡不到");
    await page.context().close();
  });

  await part("旧档照旧", async () => {
    const { known, ...old } = NEW, page = await open({ ...old, ch1Step: 6, met: true, bought: { armor_plate: 1 } }), r = await page.evaluate(async () => { const { g, w, step, stand } = window.t, { isReady } = await import("/src/world/pacing.js"); stand(700, 1760); let news = 0; for (let i = 0; i < 300; i++) { g.enemies = []; step(6); news += w.news.showing ? 1 : 0; } return { news, ready: ["items", "secrets", "streetEvents", "quests", "gates", "magnet", "rematch"].filter(f => !isReady(g, f)), item: document.getElementById("sb-active-slot").classList.contains("show") }; });
    assert.deepEqual(r, { news: 0, ready: [], item: true }, `旧档变了：${JSON.stringify(r)}`); await page.context().close();
  });

  await part("照着箭头走不会撞墙、不会掉下去", async () => {
    const page = await open({ ...NEW, ch1Step: 16, ch1Done: true, met: true, keys: KEYS }), r = await page.evaluate(() => {
      const { g, w, p, stand } = window.t, bad = []; w.story.update = () => {}; w.streetEvents.update = () => {}; w.phases.enterMap(w.map, "first"); let falls = 0; const fall = w.abyssFall.checkCollide.bind(w.abyssFall); w.abyssFall.checkCollide = (o, ...a) => { const hit = fall(o, ...a); if (hit && o === p) falls++; return hit; };
      const build = w.guide.buildObjective; let goal; w.guide.buildObjective = function () { const o = build.call(this); this.objective = { ...o, target: goal }; return this.objective; };
      const walk = (name, from, to) => {
        goal = { x: to[0], y: to[1] }; stand(...from); falls = 0; w.guide.route = null; let n = 0, far = 0; const straight = Math.hypot(from[0] - to[0], from[1] - to[1]);
        while (Math.hypot(goal.x - p.x, goal.y - p.y) > 70 && n++ < 3000) { g.enemies = []; w.respawns = []; w.gateLock = true; w.guide.buildObjective(); const way = w.guide.way, dx = way.x - p.x, dy = way.y - p.y, x0 = p.x, y0 = p.y; for (const [key, on] of [["KeyD", dx > 10], ["KeyA", dx < -10], ["KeyS", dy > 10], ["KeyW", dy < -10]]) on ? g.keys.add(key) : g.keys.delete(key); p.hp = p.maxHp; g.hitstop = 0; g._stepPlaying(1 / 60); far += Math.hypot(p.x - x0, p.y - y0); }
        g.keys.clear(); if (n >= 3000 || falls) bad.push(`${name}：${n >= 3000 ? `卡在 ${p.x | 0},${p.y | 0}` : ""}${falls ? ` 掉下去 ${falls} 次` : ""}（直线 ${straight | 0}，走了 ${far | 0}）`);
      };
      walk("集市死胡同到北街", [2334, 1524], [2790, 1180]); walk("熔炉到地铁口", [2825, 330], [262, 1700]); walk("雨港到冻湖", [610, 1752], [420, 410]); walk("集市到花园门", [2825, 1530], [300, 560]); walk("雨港到阿洛", [700, 2010], [2230, 1698]); walk("剑客到桥头", [2825, 1990], [1480, 1720]); walk("水厂到王座", [700, 330], [1775, 585]); return bad;
    });
    assert.deepEqual(r, [], "照箭头走不通"); await page.context().close();
  });

  await part("两种屏幕都放得下，不压血条和小地图", async () => {
    for (const size of [[1280, 720], [1920, 1080]]) {
      const page = await open({ ...NEW, ch1Step: 2 }, size), r = await page.evaluate(async KEYS => {
        const { g, w, p, step, stand, written } = window.t, { CHAPTER_1_STEPS } = await import("/src/world/story-ch1.js"), bad = [], W = g.viewW, H = g.viewH, mw = Math.min(230, W * 0.18), mh = w.map.H * mw / w.map.W, chart = { left: W - mw - 30, top: H - mh - 36 }; w.story.update = () => {}; w.fight.update = () => {}; w.streetEvents.update = () => {};
        const hp = document.querySelector(".vital-card").getBoundingClientRect(), hits = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; let least = 99, pointers = 0, labels = 0;
        for (let i = 0; i < CHAPTER_1_STEPS.length; i++) for (const [dx, dy] of [[900, 0], [-900, 0], [0, 700], [0, -700], [130, 90], [-700, 500], [700, 500]]) {
          Object.assign(w.save, { ch1Step: i, keys: KEYS.slice(0, i > 11 ? 2 : i > 9 ? 1 : 0) }); const cur = CHAPTER_1_STEPS[i], at = w.map.street(cur.x + dx, cur.y + dy); stand(...at); g.enemies = []; w.guide.route = null; step(1); w.guide.card.done = { text: "打退街头混混", at: g.time }; const all = written(), name = `${cur.id} 从 ${at.map(Math.round)}`;
          for (const o of all) { if (o.left < 0 || o.right > W || o.top < 0 || o.bottom > H) bad.push(`${name}「${o.text}」出了屏幕`); if (hits(o, hp)) bad.push(`${name}「${o.text}」压住血条`); if (o.right > chart.left && o.bottom > chart.top) bad.push(`${name}「${o.text}」压住小地图`); }
          const corner = all.filter(o => o.right < w.guide.card.right + 2 && o.top < w.guide.card.bottom), rest = all.filter(o => !corner.includes(o)); least = Math.min(least, ...corner.map(o => o.size)); for (const o of rest) { / 米$/.test(o.text) ? pointers++ : labels++; if (corner.some(c => hits(c, o))) bad.push(`${name}「${o.text}」压住左上角`); }
        }
        return { bad: [...new Set(bad)].slice(0, 12), least, pointers, labels };
      }, KEYS);
      assert.deepEqual(r.bad, [], `${size} 放不下`); assert.ok(r.least >= 14.5, `字太小：${r.least}`); assert.ok(r.pointers > 20 && r.labels > 4, `没画出箭头和名字：${r.pointers} ${r.labels}`);
      await shot(page, `指引-${size[0]}`); await page.context().close();
    }
  });
  assert.deepEqual(errors, []); assert.deepEqual(failed, [], "有几段没过");
  console.log("指引检查通过");
} finally { await browser.close(); server.close(); }
