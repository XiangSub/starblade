// 操作提示牌：同一时刻只有一块，不挡主角、不出屏幕、不压血条和小地图。
// 前半不开浏览器；后半在水厂最挤的路口站 2 秒，确认真实画面里也只画一块。NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-prompts.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { PromptBoard } from "../src/world/prompt-board.js";

const stage = (extra = {}) => ({ mode: "playing", player: { x: 1000, y: 1000 }, enemies: [], camX: 1000, camY: 1000, camScale: 1, viewW: 1280, viewH: 720, ...extra });
const chest = { kind: "use", text: "开箱", x: 1200, y: 1000 }, gate = { kind: "use", text: "开门", x: 1150, y: 1000 };
const choose = (board, game, ...offers) => { offers.forEach(o => board.offer(o)); const best = board.pick(game); board.offers = []; board.shown = best?.key ?? null; return best?.text; };

{ // 谁更要紧谁上
  const board = new PromptBoard(), game = stage(), fight = stage({ enemies: [{ x: 1100, y: 1000, hp: 5, alert: true }] });
  const weak = { kind: "weak", text: "弱点", x: 1100, y: 1000 }, cliff = { kind: "danger", text: "悬崖", x: 1000, y: 920 };
  assert.equal(choose(board, game, chest, weak), "开箱", "平时能按的机关优先");
  assert.equal(choose(board, fight, chest, weak), "弱点", "打架时弱点优先");
  assert.equal(choose(board, fight, chest, weak, cliff), "悬崖", "会送命的永远最先");
  assert.equal(choose(board, game), undefined, "没人报就不画");
  assert.equal(choose(board, game, { ...chest, x: 9000 }), undefined, "屏幕外的不提示");
}
{ // 一样要紧时先近的，之后不来回换
  const board = new PromptBoard(), game = stage();
  assert.equal(choose(board, game, chest, gate), "开门");
  assert.equal(choose(board, game, { ...chest, x: 1130 }, gate), "开门", "牌子不该闪来闪去");
  assert.equal(choose(board, game, { ...chest, x: 1040 }, gate), "开箱", "走到箱子跟前还在提示远处的门");
  board.shown = gate.key;
  assert.equal(choose(board, game, chest), "开箱", "原来那块没了就换");
}
{ // 教学类的提示看过几次就不再出现，别的提示照常；次数跟着存档走
  const save = {}, game = stage({ world: { save } }), cliff = { kind: "danger", text: "悬崖", x: 1000, y: 920, teach: "edge" }; let board = new PromptBoard(), seen = 0;
  const show = time => { game.time = time; [cliff, chest].forEach(o => board.offer(o)); const best = board.pick(game); board.offers = []; board.remember(game, best); return best.text; };
  const walkAway = () => { board.offer(chest); board.remember(game, board.pick(game)); board.offers = []; };
  for (let i = 0; i < 20; i++) { if (show(i * 10) === "悬崖") seen++; if (i === 0) assert.equal(show(1), "悬崖", "站着没动，牌子不该自己消失"); walkAway(); }
  assert.ok(seen >= 3 && seen <= 8, `同一句教学出现了 ${seen} 次`);
  { const later = { tips: {} }, again = new PromptBoard(); game.world = { save: later }; let count = 0; board = again; for (const t of [600, 0, 10, 20, 30, 40, 50, 60]) { if (show(t) === "悬崖") count++; walkAway(); } assert.equal(count, 5, "重新开局后时间归零，就不再计数了"); game.world = { save }; }
  board = new PromptBoard(); assert.equal(show(500), "开箱", "重进游戏又从头教一遍");
  assert.ok(Object.keys(save.tips).includes("edge"));
}
{ // 说几秒就收的牌子：一直满足条件也只亮这么久；条件断开再回来才重新说；被别的牌子压着的时间不算
  const board = new PromptBoard(), game = stage({ time: 0 }), ready = { kind: "strike", text: "Q 大招", x: 1000, y: 900, brief: 3 }, cliff = { kind: "danger", text: "悬崖", x: 1000, y: 920 };
  const run = (seconds, ...offers) => { let shown = 0; for (let i = 0; i < seconds * 60; i++) { game.time += 1 / 60; offers.forEach(o => board.offer(o)); const best = board.pick(game); board.settle(game, best); shown += best?.text === "Q 大招" ? 1 / 60 : 0; } return Math.round(shown * 10) / 10; };
  assert.equal(run(2, ready, cliff), 0, "先看要命的"); assert.equal(run(10, ready), 3, "攒着不放也只亮三秒"); assert.equal(run(5, ready), 0, "收了就不再冒出来");
  run(2); assert.equal(run(10, ready), 3, "条件断开过，再说一次");
}
{ // 摆放位置
  const board = new PromptBoard(), game = stage(), half = 90, spot = (x, y) => board.place(game, { x, y }, half);
  const hero = spot(1000, 1000); assert.ok(hero.y > 1062, "盖住了主角");
  const pushed = board.place(game, { x: 860, y: 880 }, 150); assert.ok(pushed.y > 1062, "被左上角的卡片挤下来以后又盖住了主角");
  board.reserve(1300, 900, 60); assert.ok(Math.abs(spot(1290, 905).y - 900) >= 24, "压住了地名牌"); board.names = [];
  for (const [x, y] of [[400, 700], [1700, 1300], [1000, 1355], [380, 1350], [1630, 650]]) {
    const at = spot(x, y), left = at.x - half - 360, top = at.y - 10 - 640, right = left + half * 2, bottom = top + 20;
    assert.ok(left >= 0 && right <= 1280 && top >= 0 && bottom <= 720, `${x},${y} 出了屏幕`);
    assert.ok(!(left < 374 && top < 296), `${x},${y} 压住了左上角的卡片`);
    assert.ok(!(right > 1280 - 260 && bottom > 720 - 190), `${x},${y} 压住了小地图`);
  }
}

const { chromium } = createRequire(import.meta.url)("playwright-core"), port = process.env.PORT || "14894";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, met: true, ch1Done: true, keys: ["harbor", "market", "forge", "ice"], seals: ["metro"], been: ["city", "metro"], shrine: "harbor" })));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map?.id === "city");
  const seen = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, board = g.prompts, p = g.player;
    w.skipAreaEntry?.(); w.phases.enterMap(w.map, "aftermath");
    Object.assign(p, { x: 700, y: 700, vx: 0, vy: 0, safeX: undefined, invuln: 1e9 }); g.camX = p.x; g.camY = p.y;
    const out = { most: 0, plates: 0, covered: 0, texts: new Set() }, pick = board.pick.bind(board), place = board.place.bind(board);
    board.pick = game => { const best = pick(game); out.most = Math.max(out.most, board.offers.length); if (best) out.texts.add(best.text); return best; };
    let thisFrame = 0;
    board.place = (game, offer, half) => { const at = place(game, offer, half); thisFrame++; if (Math.abs(at.x - p.x) < half + 20 && Math.abs(at.y - p.y) < 50) out.covered++; return at; };
    for (let f = 0; f < 120; f++) { thisFrame = 0; await new Promise(requestAnimationFrame); out.plates = Math.max(out.plates, thisFrame); }
    return { ...out, texts: [...out.texts] };
  });
  assert.deepEqual(errors, [], errors.join("\n"));
  assert.ok(seen.most >= 2, `这个路口应该有好几处同时想说话，实际最多 ${seen.most}`);
  assert.equal(seen.plates, 1, `同一帧画了 ${seen.plates} 块牌子`);
  assert.equal(seen.covered, 0, "牌子盖住了主角");
  console.log(`提示牌检查通过：水厂路口最多有 ${seen.most} 处同时想说话，只画最要紧的一块（${seen.texts.join("、")}）。`);
} finally {
  await browser?.close();
  server.kill();
}
