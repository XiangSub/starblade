// V0089 主页面整改检查：雨夜屋顶标题场景、唯一主入口+四个次级入口、旧元素移除、二级页收纳、版本统一、1080p 零溢出、鼠标/键盘可进。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-title.mjs
import { enterCity } from "./enter-city.mjs";
import { WEAPON_IDS } from "./weapon-ids.mjs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const root = fileURLToPath(new URL("../", import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14921 + Math.floor(Math.random() * 30));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.muted = true; });
  await page.waitForFunction(async () => {
    const el = document.getElementById("title-version");
    return el && /v\d+\.\d+\.\d+/.test(el.textContent);
  }, null, { timeout: 8000 });
  await page.waitForTimeout(800);

  // 全新存档刚打开就按上下键：每一下都停在看得见的按钮上，不会停到藏起来的「读取存档」
  const walk = []; for (let i = 0; i < 4; i++) { await page.keyboard.press("ArrowDown"); walk.push(await page.evaluate(() => { const el = document.querySelector(".title-menu button.selected"); return el && el.getClientRects().length ? el.id : "藏着的"; })); }
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowUp");
  assert.ok(new Set(walk).size === 4 && !walk.includes("藏着的"), `标题页按 ↓ 走到了 ${walk}`);

  // 1) 页面结构：唯一主入口 + 四个次级入口；旧元素/键位表/悬浮条全部移除
  const struct = await page.evaluate(() => {
    const title = document.getElementById("title-overlay");
    const visBtn = id => { const el = document.querySelector(id); if (!el) return null; const r = el.getBoundingClientRect(); const st = getComputedStyle(el); return r.width > 0 && r.height > 0 && st.display !== "none" && st.visibility !== "hidden"; };
    const insideTitle = sel => !!title.querySelector(sel);
    const text = title.textContent.replace(/\s+/g, " ");
    return {
      primary: visBtn("#btn-adventure"),
      secondary: ["#btn-trial-gate", "#btn-armory", "#btn-saves", "#btn-settings"].map(visBtn),
      titleButtonsVisible: [...title.querySelectorAll("button")].filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map(b => b.id),
      removed: {
        brandBadge: !!document.getElementById("brand-badge"),
        heroCol: insideTitle(".title-hero-col"),
        weaponPicker: insideTitle("#weapon-picker"),
        diffPicker: insideTitle("#diff-picker"),
        records: insideTitle("#btn-records"),
        sandbox: insideTitle("#btn-sandbox"),
        opening: insideTitle("#btn-opening"),
        quickStart: insideTitle("#btn-start"),
        daily: insideTitle("#btn-daily"),
        controls: insideTitle(".controls-grid"),
        titleFoot: insideTitle(".title-foot"),
        brandText23: /2\.3|OVERDRIVE 2\.3|NON-STOP CARNAGE/i.test(text),
      },
      hubFloating: { dock: !!document.querySelector(".sbx-dock-btn"), fab: !!document.querySelector(".sbx-carnage-fab"), visibleDock: (() => { const e = document.querySelector("#sbx-dock-btn"); return e ? getComputedStyle(e).display !== "none" : false; })() },
      titleText: text,
      tagline: title.querySelector(".game-tagline")?.textContent || "",
      version: document.getElementById("title-version")?.textContent || "",
      localStorageBrand: document.body.innerText.includes("永动血战") || document.body.innerText.includes("星刃中枢"),
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      titleRect: (() => { const r = title.querySelector(".title-card").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; })(),
      buttonsInView: [...title.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(struct.primary, true, "主入口「进入裂渊城」不可见");
  assert.deepEqual(struct.secondary, [true, true, true, true], "次级入口（裂渊试炼门/星刃工坊/存档管理/设置）不可见");
  assert.deepEqual(struct.titleButtonsVisible, ["btn-adventure", "btn-trial-gate", "btn-armory", "btn-saves", "btn-settings"], `标题页按钮不止 1 主 + 4 次级：${struct.titleButtonsVisible}`);
  assert.deepEqual(struct.removed, { brandBadge: false, heroCol: false, weaponPicker: false, diffPicker: false, records: false, sandbox: false, opening: false, quickStart: false, daily: false, controls: false, titleFoot: false, brandText23: false }, "标题页仍残留旧元素/键位表/2.3 徽标");
  assert.equal(struct.hubFloating.dock || struct.hubFloating.fab || struct.hubFloating.visibleDock, false, "星刃中枢悬浮条 / 永动血战角标未删除");
  assert.ok(struct.tagline.includes("动作闯关") && struct.tagline.includes("裂渊"), "标题一句话没有说清游戏类型");
  assert.equal(struct.version, `版本 v${pkg.version}`, `版本号未与 package.json 统一：${struct.version} vs ${pkg.version}`);
  assert.ok(struct.overflow.sw <= struct.overflow.iw && struct.overflow.sh <= struct.overflow.ih, "1080p 页面溢出");
  assert.ok(struct.titleRect.x >= 0 && struct.titleRect.y >= 0 && struct.titleRect.right <= 1920 && struct.titleRect.bottom <= 1080 && struct.titleRect.h > 120, "1080p 标题内容超出视口");
  assert.equal(struct.buttonsInView, true, "1080p 标题按钮超出视口");

  // 2) 标题画面：雨夜屋顶 + 主角背影 + 裂渊场景（真实 canvas 像素非空且明暗/冷暖层次成立）
  const scene = await page.evaluate(async () => {
    const g = window.__STARBLADE__;
    const cv = document.createElement("canvas"); cv.width = 640; cv.height = 360;
    const c = cv.getContext("2d");
    const { drawTitleScene } = await import("/src/title-scene.js");
    drawTitleScene(c, 640, 360, 1.25);
    const d = c.getImageData(0, 0, 640, 360).data;
    const stat = (x0, y0, x1, y1) => {
      let r = 0, gg = 0, b = 0, n = 0, bright = 0;
      for (let y = Math.floor(y0 * 360); y < y1 * 360; y++) for (let x = Math.floor(x0 * 640); x < x1 * 640; x++) {
        const i = (y * 640 + x) * 4; r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++;
        if (d[i] + d[i + 1] + d[i + 2] > 330) bright++;
      }
      return { r: +(r / n).toFixed(1), g: +(gg / n).toFixed(1), b: +(b / n).toFixed(1), brightPct: +(bright / n * 100).toFixed(2) };
    };
    const real = g.canvas.getContext("2d").getImageData(Math.floor(g.canvas.width * 0.62), Math.floor(g.canvas.height * 0.3), 20, 20).data;
    let variance = 0; for (let i = 0; i < real.length; i += 4) variance += Math.abs(real[i] - real[4]) + Math.abs(real[i + 1] - real[5]);
    return {
      sky: stat(0.05, 0.05, 0.25, 0.22),
      rift: stat(0.60, 0.18, 0.82, 0.56),
      roof: stat(0.02, 0.88, 0.28, 0.98),
      heroArea: stat(0.57, 0.58, 0.70, 0.86),
      canvasVariance: variance,
      titleSource: g._render.toString().includes("drawTitleScene"),
      world: !!g.world,
    };
  });
  assert.ok(scene.sky.b > scene.sky.r && scene.sky.b > 20, "夜空色调异常");
  assert.ok(scene.rift.brightPct > scene.sky.brightPct + 0.8 && scene.rift.r > 45, "裂渊霓虹发光不足");
  assert.ok(scene.roof.r < 60 && scene.roof.g < 70, "屋顶前景过亮");
  assert.ok(scene.heroArea.b > 25 && scene.heroArea.r > 12, "主角立绘区域未绘制");
  assert.ok(scene.canvasVariance > 0, "真实标题画布为空白");
  assert.ok(scene.titleSource && !scene.world, "标题渲染未走独立雨夜屋顶场景");
  assert.equal(scene.world, false, "标题模式不应启用战斗世界");

  // 3) 二级页收纳：星刃工坊包含兵器/难度/图鉴/靶场/片头/快速试炼/每日试炼/教学/每周/中枢；设置包含操作说明与键位
  await page.click("#btn-armory");
  await page.waitForTimeout(300);
  const armory = await page.evaluate(() => {
    const ov = document.getElementById("armory-overlay");
    const inOv = sel => !!ov.querySelector(sel);
    const vis = el => el && getComputedStyle(el).display !== "none";
    return {
      open: !ov.classList.contains("hidden"),
      weapon: inOv("#weapon-picker"), diff: inOv("#diff-picker"), desc: inOv("#weapon-desc"),
      records: inOv("#btn-records"), sandbox: inOv("#btn-sandbox"), opening: inOv("#btn-opening"), quick: inOv("#btn-start"), daily: !document.getElementById("btn-daily").classList.contains("hidden"),
      hub: inOv("#btn-open-hub"),
      tutorial: !!document.getElementById("btn-tutorial"), weekly: !!document.getElementById("btn-weekly"),
      tutorialInArmory: inOv("#btn-tutorial"), weeklyInArmory: !document.getElementById("btn-weekly")?.classList.contains("hidden"),
      shards: document.getElementById("title-shards"), // 旧标题星尘标签已移除
      buttonsInView: [...ov.querySelectorAll("button")].filter(vis).every(b => { const r = b.getBoundingClientRect(); return r.width === 0 || (r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1); }),
    };
  });
  assert.equal(armory.open, true, "星刃工坊打不开");
  for (const k of ["weapon", "diff", "desc", "records", "sandbox", "opening", "quick", "hub"]) assert.equal(armory[k], true, `星刃工坊缺少收纳项 ${k}`);
  assert.equal(armory.tutorial && armory.tutorialInArmory, true, "教学未收进星刃工坊");
  assert.deepEqual([armory.daily, armory.weeklyInArmory], [false, false], "每日、每周挑战先收起来，不该看得见");
  assert.equal(armory.shards, null, "旧标题星尘标签仍在标题页");
  await page.click("#btn-armory-close");
  await page.click("#btn-settings");
  await page.waitForTimeout(150);
  const settings = await page.evaluate(() => {
    const ov = document.getElementById("settings-overlay");
    return { open: !ov.classList.contains("hidden"), controls: ov.querySelectorAll(".controls-grid .ctrl").length, controlsInTitle: !!document.querySelector("#title-overlay .controls-grid") };
  });
  assert.equal(settings.open, true, "设置打不开");
  assert.equal(settings.controls, 8, "操作说明未收进设置");
  assert.equal(settings.controlsInTitle, false, "标题页仍有满屏键位表");
  await page.click("#btn-settings-close");

  // 4) 次级入口：裂渊试炼门、星刃工坊→超频中枢
  await page.click("#btn-trial-gate");
  await page.waitForTimeout(200);
  const trialOpen = await page.evaluate(() => document.getElementById("sbtg-overlay")?.classList.contains("open"));
  assert.equal(trialOpen, true, "裂渊试炼门次级入口打不开");
  await page.click("#sbtg-close");
  await page.click("#btn-armory");
  await page.click("#btn-open-hub");
  await page.waitForTimeout(250);
  const hubOpen = await page.evaluate(() => !!window.__STARBLADE_HUB__?.open && !!document.getElementById("sbx-hub-overlay") && !document.getElementById("sbx-hub-overlay").classList.contains("sbx-hidden"));
  assert.equal(hubOpen, true, "星刃工坊内的星刃超频中枢打不开");
  await page.click("#sbx-close-btn");

  // 5) 鼠标与键盘都能进入裂渊城
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  const byMouse = await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.unlock?.(); g.keys?.clear?.(); if (g.world?.guide) (g.world.guide.skipIntro(), g.world.lesson.finish()); return g.mode === "playing" && g.world?.map?.id === "city"; });
  assert.equal(byMouse, true, "鼠标点击「进入裂渊城」未进入冒险");
  await page.evaluate(() => { const g = window.__STARBLADE__; g.returnToTitle(); });
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => window.__STARBLADE__.mode), "title");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city" && window.__STARBLADE__.mode === "playing", null, { timeout: 10000 });
  const byKey = await page.evaluate(() => { const g = window.__STARBLADE__; if (g.world?.guide) (g.world.guide.skipIntro(), g.world.lesson.finish()); return g.mode === "playing" && g.world?.map?.id === "city"; });
  assert.equal(byKey, true, "Enter 键盘未进入冒险");

  // 6) 1440x900 也无溢出
  await page.evaluate(() => window.__STARBLADE__.returnToTitle());
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(400);
  const fit1440 = await page.evaluate(() => {
    const r = document.querySelector(".title-card").getBoundingClientRect();
    const btns = [...document.querySelectorAll("#title-overlay button")].every(b => { const q = b.getBoundingClientRect(); return q.left >= -1 && q.top >= -1 && q.right <= innerWidth + 1 && q.bottom <= innerHeight + 1; });
    return r.x >= 0 && r.y >= 0 && r.right <= 1440 && r.bottom <= 900 && btns;
  });
  assert.equal(fit1440, true, "1440x900 标题布局溢出");

  // 工坊和图鉴按层返回，选择角色或兵器后焦点仍在原位。
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.mouse.move(1, 1); await page.waitForTimeout(150); // 鼠标停在哪一项就会选中哪一项：先挪开，不然窗口一变大小，键盘按到的就不是这一项
  await page.evaluate(() => { const key = "starblade_adventure_v1", save = JSON.parse(localStorage.getItem(key) ?? "null"), g = window.__STARBLADE__; if (save) { delete save.loadout; localStorage.setItem(key, JSON.stringify(save)); } g.ui.syncMeta(g.meta); }); // 前面进过城，角色和兵器已经定了；这里要看还没定的时候怎么选
  await page.focus("#btn-adventure");
  const press = async (...keys) => { for (const key of keys) await page.keyboard.press(key); };
  await press("ArrowDown", "ArrowDown", "ArrowDown", "Enter", "ArrowRight", "Enter"); // 有存档时多一项「新的冒险」
  const focusStays = picker => page.waitForSelector(`#${picker} .active:focus`, { timeout: 1000 }).then(() => true, () => false); // 选完会重画一遍按钮，等它画完再看
  assert.ok(await focusStays("char-picker"), "键盘选人后焦点丢失");
  await press("ArrowDown", "ArrowRight", "Enter");
  assert.ok(await focusStays("weapon-picker"), "键盘换兵器后焦点丢失");
  for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080], [2560, 1440]]) {
    await page.setViewportSize({ width, height });
    const result = await page.evaluate(() => {
      const stage = document.querySelector(".loadout-stage").getBoundingClientRect();
      const clipped = new Set(), pilots = new Set(), weapons = new Set();
      const thumb = document.createElement("canvas");
      thumb.width = 32; thumb.height = 28;
      const pen = thumb.getContext("2d", { willReadFrequently: true });
      function sample(id) {
        pen.clearRect(0, 0, 32, 28);
        pen.drawImage(document.getElementById(id), 0, 0, 32, 28);
        return thumb.toDataURL();
      }
      const ids = selector => [...document.querySelectorAll(selector)].map(b => b.dataset.char || b.dataset.weapon);
      const chars = ids("#char-picker button"), arms = ids("#weapon-picker button");
      for (const char of chars) {
        document.querySelector(`#char-picker [data-char="${char}"]`).click();
        for (const id of arms) {
          document.querySelector(`#weapon-picker [data-weapon="${id}"]`).click();
          pilots.add(sample("pilot-poster"));
          weapons.add(sample("relic-poster"));
          for (const el of document.querySelectorAll(".loadout-stage :is(button,strong,p)")) {
            const box = el.getBoundingClientRect();
            if (box.left < 0 || box.right > innerWidth || box.top < stage.top - 1 || box.bottom > stage.bottom + 1)
              clipped.add(el.textContent.trim());
          }
        }
      }
      return { clipped: [...clipped], pilots: pilots.size, weapons: weapons.size, combos: chars.length * arms.length };
    });
    assert.deepEqual(result.clipped, [], `${width}×${height} 工坊裁切`);
    assert.equal(result.weapons, WEAPON_IDS.length, "兵器预览缺失或重复");
    assert.equal(result.pilots, result.combos, "切换配置后出战立绘未更新");
  }
  await page.click("#armory-more");
  assert.ok(await page.evaluate(() => document.querySelector("#armory-overlay .meta-body").scrollTop > 0));
  await page.click("#btn-records");
  await press("Escape");
  assert.ok(await page.isVisible("#armory-overlay") && !await page.isVisible("#records-overlay"));
  await press("Escape");
  assert.ok(!await page.isVisible("#armory-overlay") && await page.isVisible("#title-overlay"));
  await press("Enter");
  assert.equal(await page.locator("#armory-overlay .meta-body").evaluate(el => el.scrollTop), 0, "重开工坊没有回到选人区");
  await press("Escape");

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    titleButtons: struct.titleButtonsVisible,
    tagline: struct.tagline,
    version: struct.version,
    scene: { sky: scene.sky, rift: scene.rift, roof: scene.roof, heroArea: scene.heroArea },
    armoryItems: Object.fromEntries(Object.entries(armory).filter(([k]) => ["weapon", "diff", "records", "sandbox", "opening", "quick", "daily", "hub", "tutorialInArmory", "weeklyInArmory"].includes(k))),
    settingsControls: settings.controls,
    mouseAndKeyboard: { byMouse, byKey },
    fit1440,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0089 主页面整改检查通过");
} finally {
  await browser?.close();
  server.kill();
}
