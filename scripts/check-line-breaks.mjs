// 左上角的任务说明：两行时在标点后面断开，不拆词，不留孤零零的一两个字；文字底下有暗影，压在发光招牌上也读得清。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-line-breaks.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const SAVE = JSON.stringify({ lesson: "done", introSeen: true, met: true, keys: [], seals: [], ch1Step: 1, been: ["city"], map: "city", shrine: "" });
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
page.setDefaultTimeout(40000);
page.on("pageerror", e => errors.push(e.message));
await page.addInitScript(save => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", save); }, SAVE);
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_S01_BOOTED__);
await page.click("#btn-adventure");
await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city");

const out = await page.evaluate(async () => {
  const { wrapLines } = await import("/src/world/guide.js"), { FONT } = await import("/src/world/guide-panels.js"), g = window.__STARBLADE__, w = g.world, ctx = document.createElement("canvas").getContext("2d"), WIDTH = 404;
  g._loop = () => {}; w.guide.skipIntro?.(); ctx.font = `600 15px ${FONT}`;
  const hints = [];
  for (let i = 0; i < 16; i++) { w.save.ch1Step = i; w.save.keys = i > 11 ? ["harbor", "market"] : i > 9 ? ["harbor"] : []; hints.push(w.guide.buildObjective()?.how || ""); }
  const wrapped = hints.map(text => { const lines = wrapLines(ctx, text, WIDTH); return { text, lines, last: ctx.measureText(lines.at(-1) || "").width / WIDTH, widest: Math.max(...lines.map(l => ctx.measureText(l).width)) }; });
  // 没有标点可断的长句，最后一行也不能只剩一两个字；超长的话照样每行都放得下
  const long = "字".repeat(31), many = wrapLines(ctx, "长".repeat(95), WIDTH);
  // 任务标题压在白底上，量底下变暗了多少
  const cv = g.canvas, pen = cv.getContext("2d"); w.save.ch1Step = 9; w.guide.card.id = null; g._render(); const { cardScale } = await import("/src/world/objective-card.js"), k = cardScale(g.viewH);
  pen.save(); pen.setTransform(g.dpr, 0, 0, g.dpr, 0, 0); pen.fillStyle = "#fff"; pen.fillRect(0, 0, 700, 130); w.guide.drawScreen(pen, g.viewW, g.viewH); pen.restore();
  const under = pen.getImageData(Math.round(12 * g.dpr), Math.round(46 * k * g.dpr), 1, 1).data[0];
  // 说明有两行时，每一行从头到尾都要压得住底下的招牌：整块涂白，量每行字上沿、下沿两头的亮度（避开字本身，取这一小条里最暗的）
  const row = hints.map((text, i) => ({ i, lines: wrapLines(ctx, text, WIDTH) })).filter(o => o.lines.length === 2).sort((a, b) => Math.max(...b.lines.map(l => ctx.measureText(l).width)) - Math.max(...a.lines.map(l => ctx.measureText(l).width)))[0];
  w.save.ch1Step = row.i; w.save.keys = row.i > 11 ? ["harbor", "market"] : row.i > 9 ? ["harbor"] : []; w.guide.card.id = null; g._render(); pen.save(); pen.setTransform(g.dpr, 0, 0, g.dpr, 0, 0); pen.fillStyle = "#fff"; pen.fillRect(0, 0, 900, 220); w.guide.drawScreen(pen, g.viewW, g.viewH); pen.restore();
  const wide = Math.max(...row.lines.map(l => ctx.measureText(l).width)), glare = [61, 82].flatMap(y => [56, 56 + wide].flatMap(x => [-9, 9].map(dy => pen.getImageData(Math.round((x + 3) * k * g.dpr), Math.round((y + dy) * k * g.dpr), 1, 1).data[0])));
  return { glare, wrapped, orphan: wrapLines(ctx, long, WIDTH).map(l => l.length), many: many.map(l => l.length), under };
});
await browser.close(); server.close();
console.log(out.wrapped.filter(o => o.lines.length > 1).map(o => o.lines.join(" / ")).join("\n"));
console.log(JSON.stringify({ orphan: out.orphan, many: out.many, under: out.under }));
assert.deepEqual(errors, []);
for (const { text, lines, last, widest } of out.wrapped) {
  assert.ok(lines.length >= 1 && lines.length <= 2, `最多两行：${text}`);
  assert.equal(lines.join(""), text, "换行不能丢字");
  assert.ok(widest <= 420, `放不下：${text}`);
  if (lines.length === 2) { assert.match(lines[0], /[，。？！；]$/, `要在标点后面断开：${lines.join(" / ")}`); assert.ok(last > 0.2, `最后一行太短：${lines.join(" / ")}`); }
}
assert.ok(Math.abs(out.orphan[0] - out.orphan.at(-1)) <= 3, "没有标点时两行要差不多长");
assert.ok(out.many.length >= 3 && out.many.at(-1) > 8, "多行时最后一行也不能只剩几个字");
assert.ok(out.under < 90, `任务文字底下还是太亮：${out.under}`);
assert.ok(Math.max(...out.glare) < 70, `说明的字底下压不住发光招牌：${out.glare}`);
console.log("PASS: 任务说明断句自然，压在亮处也读得清");
