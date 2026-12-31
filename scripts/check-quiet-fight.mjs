// 打架的时候别的都先让一让：住民不搭话、箱子不招呼；刚读档的几秒小怪不扑上来；一对一先亮名号再动手
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-quiet-fight.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 7, shrine: "market", visitedShrines: ["harbor", "market"], ch1Fights: ["first_fight", "docks", "lantern"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { FOLK } = await import("/src/world/city-data.js"), { droneStore } = await import("/src/companion.js"); droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true;
    const tick = (n, keep) => { for (let i = 0; i < n; i++) { keep?.(); g.hitstop = 0; g._stepPlaying(1 / 60); } }, put = (x, y) => Object.assign(p, { x, y, safeX: x, safeY: y, vx: 0, vy: 0, hp: p.maxHp });
    const foe = (x, y, more) => Object.assign(createEnemy("rusher", x, y, 1), { hp: 9999, maxHp: 9999, speed: 0, ...more });
    // 刚读档：小怪面对着你，三秒里不发现你；过了照旧；先动手打他立刻惊动
    const guard = () => { const e = foe(p.x + 110, p.y, { angle: Math.PI, alert: false, leg: 0 }); e.post = [[e.x, e.y], [e.x, e.y]]; return e; }, stay = e => () => { put(home.x, home.y); e.angle = Math.PI; }, home = { x: 2560, y: 1716 };
    put(home.x, home.y); w.arrivedAt = g.time; let e = guard(); g.enemies = [e]; tick(150, stay(e)); out.early = e.alert; tick(60, stay(e)); out.later = e.alert; w.arrivedAt = g.time; e = guard(); g.enemies = [e]; e.hp -= 10; tick(3, stay(e)); out.struck = e.alert;
    // 打着架站在烤串摊前：不搭话、没有对话牌、箱子不招呼；打完了照旧
    const folk = FOLK.skewer, say = () => { const seen = [], offer = g.prompts.offer; g.prompts.offer = o => { seen.push(o.text); offer.call(g.prompts, o); }; g._render(); g.prompts.offer = offer; return [w.ambientFolk?.name ?? "", w.dialogue.nearNpcId ?? "", seen.some(t => /攀爬|拾取|破墙/.test(t))]; };
    const secret = { x: folk.x, y: folk.y + 60 }, stand = () => put(secret.x, secret.y); g.enemies = [foe(secret.x + 200, secret.y, { alert: true })]; w.story.update = () => {}; w.fight.update = () => {}; tick(20, stand); out.fighting = say(); g.enemies = []; tick(20, stand); out.after = say();
    // 主线要找的人不一样：被追着也能找他说话
    const want = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(w.story), "current"); Object.defineProperty(w.story, "current", { configurable: true, get: () => ({ id: "x", folk: "skewer", title: "" }) }); g.enemies = [foe(secret.x + 200, secret.y, { alert: true })]; tick(20, stand); out.wanted = w.dialogue.nearNpcId; delete w.story.current; g.enemies = []; void want;
    return out;
  });
  assert.deepEqual([r.early, r.later, r.struck], [false, true, true], "刚读档的几秒"); assert.deepEqual(r.fighting, ["", "", false], "打架时还在搭话"); assert.equal(r.after[0], "大虎", "打完以后也不说话了"); assert.equal(r.after[1], "skewer"); assert.equal(r.wanted, "skewer", "被追着的时候，主线要找的人也不理你了");
  // 一对一：名牌写的和目标写的是同一个人，看清名牌以前不出手
  const duel = await page.evaluate(async () => {
    const { StoryFight } = await import("/src/world/story-fight.js"), g = window.__STARBLADE__, w = g.world, p = g.player; w.fight.update = StoryFight.prototype.update; g.enemies = []; const step = w.story.current; let banner = ""; const show = g.showBanner; g.showBanner = (...a) => { banner = a.join("|"); show?.apply(g, a); };
    let e = null, born = 0, moved = 0; for (let i = 0; i < 60 * 12 && !moved; i++) { Object.assign(p, { x: step.x, y: step.y, safeX: step.x, safeY: step.y, hp: p.maxHp, vx: 0, vy: 0 }); g.hitstop = 0; g._stepPlaying(1 / 60); if (!e && (e = w.fight.foes[0])) born = g.time; if (e && e.state !== "idle") moved = g.time - born; }
    return { id: step.id, title: step.title, banner, wait: +moved.toFixed(2) };
  });
  assert.equal(duel.id, "duelist"); assert.match(duel.banner, /街头剑客/); assert.match(duel.title, /街头剑客/); assert.ok(duel.wait >= 1.8 && duel.wait < 6, `名牌还在就动手：${duel.wait} 秒`);
  assert.deepEqual(errors, []); console.log(`ok 打架时住民和箱子都不出声，刚读档三秒内小怪不扑上来，剑客亮完名号 ${duel.wait} 秒才动手`);
} finally { await browser.close(); server.close(); }
