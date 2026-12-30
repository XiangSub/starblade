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
  const { wrapLines } = await import("/src/world/guide.js"), { FONT } = await import("/src/world/guide-panels.js"), g = window.__STARBLADE__, w = g.world, ctx = document.createElement("canvas").getContext("2d"), WIDTH = 410;
  g._loop = () => {}; w.guide.skipIntro?.(); ctx.font = `500 14px ${FONT}`;
  const hints = [];
  for (let i = 0; i < 16; i++) { w.save.ch1Step = i; w.save.keys = i > 11 ? ["harbor", "market"] : i > 9 ? ["harbor"] : []; hints.push(w.guide.buildObjective()?.how || ""); }
  const wrapped = hints.map(text => { const lines = wrapLines(ctx, text, WIDTH); return { text, lines, last: ctx.measureText(lines.at(-1) || "").width / WIDTH, widest: Math.max(...lines.map(l => ctx.measureText(l).width)) }; });
  // 没有标点可断的长句，最后一行也不能只剩一两个字；超长的话照样每行都放得下
  const long = "字".repeat(31), many = wrapLines(ctx, "长".repeat(95), WIDTH);
  // 任务标题压在白底上，量底下变暗了多少
  const cv = g.canvas, pen = cv.getContext("2d"); w.save.ch1Step = 9; w.guide.cardTitle = null; g._render();
  pen.save(); pen.setTransform(g.dpr, 0, 0, g.dpr, 0, 0); pen.fillStyle = "#fff"; pen.fillRect(0, 0, 500, 90); w.guide.drawScreen(pen, g.viewW, g.viewH); pen.restore();
  const under = pen.getImageData(Math.round(12 * g.dpr), Math.round(35 * g.dpr), 1, 1).data[0];
  return { wrapped, orphan: wrapLines(ctx, long, WIDTH).map(l => l.length), many: many.map(l => l.length), under };
});
await browser.close(); server.close();
console.log(out.wrapped.filter(o => o.lines.length > 1).map(o => o.lines.join(" / ")).join("\n"));
console.log(JSON.stringify({ orphan: out.orphan, many: out.many, under: out.under }));
assert.deepEqual(errors, []);
for (const { text, lines, last, widest } of out.wrapped) {
  assert.ok(lines.length >= 1 && lines.length <= 2, `最多两行：${text}`);
  assert.equal(lines.join(""), text, "换行不能丢字");
  assert.ok(widest <= 425, `放不下：${text}`);
  if (lines.length === 2) { assert.match(lines[0], /[，。？！；]$/, `要在标点后面断开：${lines.join(" / ")}`); assert.ok(last > 0.2, `最后一行太短：${lines.join(" / ")}`); }
}
assert.ok(Math.abs(out.orphan[0] - out.orphan.at(-1)) <= 3, "没有标点时两行要差不多长");
assert.ok(out.many.length >= 3 && out.many.at(-1) > 8, "多行时最后一行也不能只剩几个字");
assert.ok(out.under < 90, `任务文字底下还是太亮：${out.under}`);
console.log("PASS: 任务说明断句自然，压在亮处也读得清");
