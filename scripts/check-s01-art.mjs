// V0081 画风整改自动检查：确认全部类别可按新画风绘制、轮廓互不重复、前后对照截图齐全且游戏可正常启动。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-art.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const root = new URL("../", import.meta.url).pathname;
const port = process.env.PORT || String(14871 + Math.floor(Math.random() * 200));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: root,
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  // 1. 改前 / 改后对照图文件齐全，且内容确实发生变化
  const beforeDir = path.join(root, "docs/media/art-v0081/before");
  const afterDir = path.join(root, "docs/media/art-v0081/after");
  const required = [
    "roster.png", "slash-decals.png", "icons.png",
    ...["harbor", "market", "forge", "ice", "core"].map(z => `city-${z}.jpg`),
    ...["metro", "wreck", "garden", "park", "temple", "prison", "clock", "mirror", "power", "beast", "library", "airship"].map(r => `region-${r}.jpg`),
  ];
  let changed = 0;
  for (const file of required) {
    const a = path.join(beforeDir, file), b = path.join(afterDir, file);
    assert.ok(fs.existsSync(a), `缺少改前对照图：before/${file}`);
    assert.ok(fs.existsSync(b), `缺少改后图：after/${file}`);
    const ba = fs.readFileSync(a), bb = fs.readFileSync(b);
    assert.ok(ba.length > 3000 && bb.length > 3000, `对照图过小：${file}`);
    if (!ba.equals(bb)) changed++;
  }
  assert.equal(changed, required.length, `改前改后完全相同的图还有 ${required.length - changed} 张`);
  assert.ok(fs.existsSync(path.join(root, "docs/concept/art-v0081.html")), "缺少对照页 docs/concept/art-v0081.html");

  // 2. 真实加载游戏并进入裂渊城，确保零报错
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", '{"lesson":"done"}'); }); // 不走新手教学
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.muted = true; });
  await page.waitForTimeout(500);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(500);

  const report = await page.evaluate(async () => {
    const style = await (await fetch("/style.css")).text();
    const { ART_SPEC } = await import("/src/world/art-style.js");
    const { drawRonin, drawFolk } = await import("/src/world/hero.js");
    const { FOLK } = await import("/src/world/city-data.js");
    const { foes } = await import("/src/content/foes.js");
    const { lords } = await import("/src/content/lords.js");
    const { regions } = await import("/src/world/region.js");
    const { ICONS, iconSvg } = await import("/src/icons.js");
    const { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__;

    const box = (fn) => {
      const cv = document.createElement("canvas"); cv.width = 256; cv.height = 256;
      const c = cv.getContext("2d");
      c.save(); c.translate(128, 128); fn(c); c.restore();
      const d = c.getImageData(0, 0, 256, 256).data;
      let cover = 0, bright = 0, hash = 2166136261;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3];
        if (a > 12) {
          cover++;
          if (Math.max(d[i], d[i + 1], d[i + 2]) > 185) bright++;
          hash = Math.imul(hash ^ (d[i] + d[i + 1] * 3 + d[i + 2] * 7 + a), 16777619) >>> 0;
        }
      }
      return { cover, bright, hash: String(hash) };
    };

    const weaponIds = [["katana", "星光太刀"], ["daggers", "双星影刃"], ["scythe", "裂渊重镰"], ["lance", "磁轨星矛"], ["chakram", "相位回旋刃"], ["gauntlets", "裂星重拳"], ["anchor", "霜鲸锚"], ["bow", "冰弦弓"]];
    const hero = weaponIds.map(([id]) => box(c => {
      c.scale(1.5, 1.5);
      drawRonin(c, {
        time: 0.4, weapon: { id }, world: { gear: { getEquipped: () => null } },
        player: { x: 0, y: 0, aimAngle: -0.35, vx: 0, vy: 0, energy: 0, hitFlash: 0, slashSwingTimer: 0, bladeSide: 1, dashes: 2, maxDashes: 2, parryActive: 0, invuln: 0, r: 16 },
      }, false);
    }));
    const { drawPasserby, PASSERBY_KINDS } = await import("/src/world/passersby.js");
    const passersby = PASSERBY_KINDS.map(kind => box(c => { c.scale(1.9, 1.9); drawPasserby(c, kind, 0, 0, 0.6); }));
    const folk = Object.entries(FOLK).map(([id, f]) => box(c => {
      c.scale(1.9, 1.9); drawFolk(c, { ...f, x: 0, y: 0 }, 0.6, id);
    }));
    const foeArt = foes.map(def => box(c => {
      const e = createEnemy(def.id, 0, 0, 1); e.state = "idle";
      c.scale(Math.min(2.3, 34 / e.r), Math.min(2.3, 34 / e.r)); def.draw(c, e, 1.2, false);
    }));
    const lordArt = lords.map(l => box(c => {
      const e = createEnemy(l.id, 0, 0, 1);
      c.scale(1.05, 1.05); l.draw(c, e, 1.2, false);
    }));
    const distinct = arr => new Set(arr.map(x => x.hash)).size;
    const one = await (async () => {
      const { VfxEngine } = await import("/src/vfx.js");
      const v = new VfxEngine(256, 256);
      v.addSlash({ x: 128, y: 128, angle: -0.5, arc: 2.2, radius: 70, dir: 1, color: "#38f2ff", width: 34, life: 0.2 });
      v.update(0.04, 0.04);
      const cv = document.createElement("canvas"); cv.width = 256; cv.height = 256;
      const c = cv.getContext("2d");
      c.drawImage(v.decalCanvas, 0, 0); v.drawWorldVfx(c, false);
      const d = c.getImageData(0, 0, 256, 256).data;
      let cover = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 10) cover++;
      return cover;
    })();

    return {
      artSpecRim: ART_SPEC.rimWidth >= 1.5,
      iconRimCss: style.includes("V0081 统一界面图标") && style.includes(".ic path") && style.includes("paint-order:stroke fill"),
      iconsCount: Object.keys(ICONS).length,
      iconSvgHasPath: iconSvg("blade").includes("<path") && iconSvg("blade").includes("viewBox=\"0 0 512 512\""),
      hero8Drawn: hero.every(x => x.cover > 800 && x.bright > 80),
      hero8Distinct: distinct(hero) === 8,
      folk8Drawn: folk.every(x => x.cover > 500 && x.bright > 40),
      folk8Distinct: distinct(folk) === 8,
      passersbyDrawn: passersby.length === 8 && passersby.every(x => x.cover > 500 && x.bright > 40) && distinct(passersby) === 8,
      foe10Drawn: foeArt.every(x => x.cover > 350 && x.bright > 30),
      foe10Distinct: distinct(foeArt) === 10,
      lord16Drawn: lordArt.every(x => x.cover > 500 && x.bright > 40),
      lord16Distinct: distinct(lordArt) === 16,
      regions12Defined: regions.length === 12,
      slashDecalDrawn: one > 150,
      cityViewReady: !!g.world?.view?._drawBuilding && !!g.world?.view?._paintFloor && !!g.world?.view?._drawProp,
    };
  });
  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  const failed = Object.entries(report).filter(([, v]) => v !== true && !(typeof v === "number" && v > 0));
  console.log(JSON.stringify({ ...report, comparedImages: required.length, changedImages: changed, consoleErrors: errors.length }, null, 2));
  assert.ok(report.iconsCount >= 14, "界面图标数量不足");
  assert.ok(failed.length === 0, "检查失败：" + failed.map(([k, v]) => `${k}=${v}`).join(", "));
  assert.ok(report.artSpecRim && report.iconRimCss && report.iconSvgHasPath && report.hero8Drawn && report.hero8Distinct && report.folk8Drawn && report.folk8Distinct && report.passersbyDrawn && report.foe10Drawn && report.foe10Distinct && report.lord16Drawn && report.lord16Distinct && report.regions12Defined && report.slashDecalDrawn && report.cityViewReady, "画风检查存在未通过项");
  console.log("V0081 画风检查通过");
} finally {
  await browser?.close();
  server.kill();
}
