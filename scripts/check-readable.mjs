// 画面看得清检查：打得最乱的时候，中央不能烧白，主角的线条不能被光吃掉。
// 任何人加特效、灯光、天气之后都要跑。以前的检查只管「够不够亮」，光就一版版叠到看不见人。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-readable.mjs   （SHOTS=目录 存截图）
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const PORT = process.env.PORT || "14823";
const LIMIT = { whiteAverage: 0.03, whitePeak: 0.07, heroInk: 0.6 }; // 烧白只算特效额外加上去的
const SPOTS = [["雨港", 960, 1720], ["集市", 2560, 1715], ["熔炉", 3060, 600], ["水厂", 780, 600], ["中枢", 1690, 700]];
const SAVE = JSON.stringify({ met: true, been: ["city"], keys: [] });

// 在页面里运行：八个敌人围着主角，连砍三秒多，隔一会儿量一次画面
function measure([x, y]) {
  const g = window.__STARBLADE__, p = g.player, canvas = g.canvas, scale = canvas.width / innerWidth;
  const quiet = ["compositeBloom", "drawWorldVfx"], INK = 62;
  const read = (width, height) => {
    const w = Math.round(width * scale), h = Math.round(height * scale), copy = Object.assign(document.createElement("canvas"), { width: w, height: h }), c = copy.getContext("2d", { willReadFrequently: true });
    const cx = ((p.x - g.camX) * g.camScale + g.viewW / 2) * scale, cy = ((p.y - g.camY) * g.camScale + g.viewH / 2) * scale;
    c.drawImage(canvas, cx - w / 2, cy - h / 2, w, h, 0, 0, w, h);
    return c.getImageData(0, 0, w, h).data;
  };
  const luma = (data, i) => data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
  const isWhite = (data, i) => Math.min(data[i], data[i + 1], data[i + 2]) > 225 || (Math.max(data[i], data[i + 1]) > 250 && data[i] + data[i + 1] + data[i + 2] > 640);
  const whiteShare = data => { let n = 0; for (let i = 0; i < data.length; i += 16) if (isWhite(data, i)) n++; return n / (data.length / 16); };
  // 关掉所有特效再画一次，作为「本来的样子」
  const plain = (withHero, take) => {
    const emit = g.events.emit;
    for (const name of quiet) g.vfx[name] = () => {};
    g.events.emit = function (name, data) { return name.startsWith("draw") ? data : emit.call(this, name, data); };
    if (!withHero) g._drawPlayer = () => {};
    g._render(); const result = take();
    for (const name of quiet) delete g.vfx[name];
    delete g.events.emit; delete g._drawPlayer;
    return result;
  };
  const wide = () => read(640, 420), close = () => read(120, 130);
  // 只看主角身上的黑线：有主角时是黑的、没主角时不一样的那些点，加上特效后还剩多少是黑的
  const heroInk = () => {
    const bare = plain(true, close), empty = plain(false, close); g._render(); const full = close(); let own = 0, kept = 0;
    for (let i = 0; i < bare.length; i += 4) if (luma(bare, i) < INK && Math.abs(luma(bare, i) - luma(empty, i)) > 18) { own++; if (luma(full, i) < INK + 12) kept++; }
    return own < 200 ? null : kept / own; // 主角被楼或机器挡住时不算
  };
  const addedWhite = () => { const before = plain(true, () => whiteShare(wide())); g._render(); return Math.max(0, whiteShare(wide()) - before); };

  g._loop = () => {}; g.mode = "playing"; g.vfx.drawTexts = () => {}; // 伤害数字本来就是白的，不算烧白
  window.crowd ||= g.enemies.filter(e => !e.isBoss).slice(0, 8);
  g.enemies = [...window.crowd]; Object.assign(p, { x, y, vx: 0, vy: 0, safeX: undefined }); g.camX = x; g.camY = y;
  window.crowd.forEach((e, i) => {
    const angle = i / window.crowd.length * Math.PI * 2, ex = x + Math.cos(angle) * 150, ey = y + Math.sin(angle) * 80;
    Object.assign(e, { x: ex, y: ey, safeX: undefined, alert: true, hp: 1e6, maxHp: 1e6, post: e.post && [[ex, ey], [ex, ey]] });
  });
  const white = [], hero = [];
  for (let frame = 0; frame < 220; frame++) {
    p.invuln = 1e9; g.hitstop = 0; g.mouseX = g.viewW / 2 + Math.cos(frame / 9) * 200; g.mouseY = g.viewH / 2 + Math.sin(frame / 9) * 120; g.buffers.slash = 0.1;
    g._stepPlaying(1 / 60);
    if (frame < 60 || frame % 16) continue;
    white.push(addedWhite()); const kept = heroInk(); if (kept !== null) hero.push(kept);
  }
  const average = list => list.reduce((a, b) => a + b, 0) / list.length;
  return { whiteAverage: average(white), whitePeak: Math.max(...white), heroInk: average(hero) };
}

const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }), errors = [], failed = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(save => { localStorage.setItem("starblade_adventure_v1", save); let seed = 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647; }, SAVE);
  await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", '{"lesson":"done"}'); }); // 不走新手教学
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world);
  const percent = value => `${(value * 100).toFixed(1)}%`;
  for (const [name, x, y] of SPOTS) {
    const result = await page.evaluate(measure, [x, y]);
    const ok = result.whiteAverage <= LIMIT.whiteAverage && result.whitePeak <= LIMIT.whitePeak && result.heroInk >= LIMIT.heroInk;
    if (!ok) failed.push(name);
    process.stdout.write(`${ok ? "✓" : "✗"} ${name}：烧白平均 ${percent(result.whiteAverage)}，最高 ${percent(result.whitePeak)}；主角线条保留 ${percent(result.heroInk)}\n`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/readable-${SPOTS.findIndex(s => s[0] === name) + 1}.png` });
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(failed, [], `这些地方看不清：${failed.join("、")}。上限：平均 ${percent(LIMIT.whiteAverage)}，最高 ${percent(LIMIT.whitePeak)}，主角线条至少留 ${percent(LIMIT.heroInk)}`);
  process.stdout.write("画面看得清检查通过\n");
} finally { await browser?.close(); server.kill(); }
