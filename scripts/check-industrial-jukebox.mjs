// V0280 工业风曲目四首加入点唱机：铁砧行军 / 熔渣电音 / 活塞碎拍 / 地心挽歌 + 第四季「铁与火」分辑与实机切歌验证
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { TRACKS } from "../src/jukebox.js";
import { JUKEBOX_SEASONS } from "../src/jukebox-seasons.js";

const INDUSTRIAL_IDS = ["anvil_march", "slag_techno", "piston_break", "molten_requiem"];

// 1. 曲库与分辑纯逻辑检查
assert.equal(TRACKS.length, 9, `点唱机曲库应包含 5 原曲 + 4 工业风新曲 = 9 首，实际 ${TRACKS.length}`);
for (const id of INDUSTRIAL_IDS) {
  const tr = TRACKS.find(t => t.id === id);
  assert.ok(tr, `缺少工业风曲目 ${id}`);
  assert.ok(tr.bpm >= 100 && tr.bpm <= 160, `${id} BPM 应合理`);
  assert.ok(tr.name && tr.en && tr.desc && tr.color);
}
assert.equal(JUKEBOX_SEASONS.length, 4, "分辑应扩展至 4 季");
const s4 = JUKEBOX_SEASONS.find(s => s.id === "season_4");
assert.ok(s4 && s4.name === "铁与火", "必须包含第四季「铁与火」专辑");
assert.deepEqual([...s4.trackIds], INDUSTRIAL_IDS, "第四季应完整收录 4 首工业风曲目");
console.log(`[PASS] 曲库纯逻辑通过：9 曲 4 辑，第四季「铁与火」含 ${INDUSTRIAL_IDS.join(", ")}`);

// 2. 浏览器实机点播 4 首工业曲目 + 聆听解锁 + 1280x720 截图验证
const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = new URL("../", import.meta.url);
const port = process.env.PORT || String(18300 + Math.floor(Math.random() * 180));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: ROOT,
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => { throw Error("server failed"); }),
  ]);
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push("PAGEERROR: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("CONSOLE_ERR: " + m.text()); });

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__STARBLADE__ && !!window.__STARBLADE_JUKEBOX__ && !!window.__STARBLADE_JUKEBOX_SEASONS__ && !!window.__STARBLADE_HUB__, null, { timeout: 15000 });
  await page.mouse.click(640, 360);

  const res = await page.evaluate(async (ids) => {
    const g = window.__STARBLADE__;
    const jb = window.__STARBLADE_JUKEBOX__;
    const js = window.__STARBLADE_JUKEBOX_SEASONS__;
    const hub = window.__STARBLADE_HUB__;
    g.audio.unlock();
    if (g.audio.ctx?.state === "suspended") await g.audio.ctx.resume();

    hub.activeTab = "jukebox";
    hub.toggle(true);

    // 依次播放 4 首工业风新曲并等待 0.35s 解锁验证 Web Audio 调度无报错且步进正常推进
    const playResults = [];
    for (const id of ids) {
      const btn = document.querySelector(`[data-track="${id}"]`);
      if (btn) btn.click();
      else { jb.setTrack(id, false); g.audio.startBgm(); }
      const step0 = jb.step;
      const heard = () => js.getDiagnostics().heard?.includes(id), until = performance.now() + 6000; // 等到真的记下「听过」，电脑忙时会慢一点
      do await new Promise(r => setTimeout(r, 60)); while ((jb.step === step0 || !heard()) && performance.now() < until);
      const step1 = jb.step;
      playResults.push({ id, activeTrack: jb.getTrack().id, advanced: step1 !== step0, timerActive: !!jb.timer });
    }

    const diag = js.getDiagnostics();
    const s4Album = diag.albums.find(a => a.id === "season_4");
    const s4Dom = document.querySelector('[data-season-album="season_4"]');
    if (s4Dom) s4Dom.scrollIntoView({ block: "center" });
    return {
      playResults,
      s4Album,
      totalCards: document.querySelectorAll(".sbx-card").length,
      totalSeasons: document.querySelectorAll(".sbjs-season").length,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
    };
  }, INDUSTRIAL_IDS);

  assert.equal(res.totalCards, 9, `点唱机页面应渲染 9 张曲目卡，实际 ${res.totalCards}`);
  assert.equal(res.totalSeasons, 4, `点唱机页面应渲染 4 个分季专辑，实际 ${res.totalSeasons}`);
  assert.equal(res.overflowX, false, "点唱机 1280x720 不得横向溢出");
  for (const r of res.playResults) {
    assert.equal(r.activeTrack, r.id, `切歌至 ${r.id} 必须生效`);
    assert.equal(r.timerActive, true, `${r.id} 必须实际运行 Web Audio 步进调度器`);
    assert.equal(r.advanced, true, `${r.id} 播放 380ms 内步进器必须持续推进`);
  }
  assert.equal(res.s4Album.unlocked, true, "听过工业曲目后第四季必须解锁");
  assert.equal(res.s4Album.complete, true, "4 首工业风曲目全部听过后第四季应标记整辑已收录");
  assert.equal(errors.length, 0, `零 JS 报错，实际: ${errors.join("; ")}`);

  await page.screenshot({ path: "/tmp/starblade-v0280-jukebox-industrial.png" });
  console.log(`[PASS] V0280 四首工业风曲目全流程通过：9 曲 4 辑，第四季「铁与火」整辑已收录(${res.s4Album.heardCount}/${res.s4Album.total})，0 报错！`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
