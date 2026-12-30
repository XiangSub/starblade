// 盲测里让人迷路的几件事：打完架目标要换成点亮存档点；照箭头直走不会卡在停着的车旁边；几个人挨着时先跟任务要找的人说话；路人的话只是字幕
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-find-the-way.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const at = async save => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(8000);
  await page.addInitScript(o => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", ch1Plan: 2, keys: [], shrine: "harbor", visitedShrines: ["harbor"], clock: 600, ...o })), save);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(() => { const g = window.__STARBLADE__; g._loop = () => {}; g.audio.muted = true; window.stand = (x, y, n = 1) => { Object.assign(g.player, { x, y, vx: 0, vy: 0, hp: g.player.maxHp }); g.keys.clear(); for (let i = 0; i < n; i++) { g.enemies = []; g._stepPlaying(1 / 60); } }; });
  return page;
};
const shot = async (page, name) => { if (!shots) return; await page.evaluate(() => { const g = window.__STARBLADE__; g._syncHud(); g._render(); }); await page.screenshot({ path: `${shots}/${name}.png` }); };

try {
  // 一、两处「打完再点灯」：没打完说打架，打完说点灯，箭头也跟着换
  for (const [step, id, shrine, title] of [[6, "lantern", "market", /点亮集市存档点/], [12, "forge_gate", "forge", /点亮熔炉存档点/]]) {
    const page = await at({ met: true, ch1Step: step, bought: { x: 1 }, keys: step > 9 ? ["harbor", "market"] : [], ch1Fights: [] });
    const r = await page.evaluate(([id, shrine]) => { const w = window.__STARBLADE__.world, read = () => { const o = w.guide.buildObjective(); return [o.title, o.how, o.target.x, o.target.y]; }, before = read(); w.save.ch1Fights = [id]; const s = w.map.shrines.find(o => o.id === shrine); return { before, after: read(), text: w.story.goalText, s: [s.x, s.y] }; }, [id, shrine]);
    assert.doesNotMatch(r.before[0], title); assert.match(r.after[0], title); assert.match(r.text, title); assert.match(r.after[1], /走到绿色方块|绿色方块旁/); assert.deepEqual(r.after.slice(2), r.s);
    // 二、从街上各处照着箭头直走，都要走得到
    if (id === "lantern") {
      const stuck = await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world, p = g.player, goal = w.map.shrines.find(o => o.id === "market"), bad = []; w.story.update = () => {}; for (const [x, y] of [[2300, 1700], [2300, 1750], [2400, 1680], [2450, 1716], [2600, 1760], [2760, 1800], [2900, 1700], [3080, 1690]]) { w.save.shrine = "harbor"; window.stand(x, y); let n = 0; while (w.save.shrine !== "market" && n++ < 360) { const dx = goal.x - p.x, dy = goal.y - p.y; g.enemies = []; for (const [key, on] of [["KeyD", dx > 12], ["KeyA", dx < -12], ["KeyS", dy > 12], ["KeyW", dy < -12]]) on ? g.keys.add(key) : g.keys.delete(key); g._stepPlaying(1 / 60); } if (w.save.shrine !== "market") bad.push([x, y, p.x | 0, p.y | 0]); } return bad; });
      assert.deepEqual(stuck, [], "照箭头走会卡住");
    }
    await page.context().close();
  }

  // 三、阿洛、老陈、阿岚挨得很近：主线找谁，G 就先跟谁说
  let page = await at({ met: false, ch1Step: 4 });
  const talk = await page.evaluate(() => { const w = window.__STARBLADE__.world, out = {}; w.story.update = () => {}; window.stand(2290, 1735, 2); out.luo = [w.dialogue.nearNpcId, w.story.current.id]; w.save.met = true; w.save.ch1Step = 5; window.stand(2140, 1735, 2); out.shop = [w.dialogue.nearNpcId, w.story.current.id]; w.save.ch1Step = 7; window.stand(2300, 1745, 2); out.other = w.dialogue.nearNpcId; return out; });
  assert.deepEqual(talk, { luo: ["luo", "luo"], shop: [null, "shop"], other: "teahouse" });
  await shot(page, "路人的话");
  await page.context().close();

  // 四、阿洛在街上讲话也是字幕，一句句打出来
  page = await at({ met: false, ch1Step: 4 }); await page.evaluate(() => window.stand(2230, 1770, 60)); assert.ok(await page.evaluate(() => window.__STARBLADE__.world.talkAt > 0)); await shot(page, "阿洛讲话"); await page.context().close();
  assert.deepEqual(errors, []);
  console.log("ok 打完架就指去点灯；照箭头走不会卡在车旁；先跟任务要找的人说话；路人的话是字幕");
} finally { await browser.close(); server.close(); }
