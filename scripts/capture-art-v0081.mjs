// V0081 画风对照截图：同一套机位抓取五城区、城外十二图、主角/住民/敌人/首领图鉴、刀光残迹与界面图标。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/capture-art-v0081.mjs <输出目录>
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const outDir = path.resolve(process.argv[2] || "docs/media/art-v0081/after");
fs.mkdirSync(outDir, { recursive: true });
const port = process.env.PORT || String(14811 + Math.floor(Math.random() * 300));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL("../", import.meta.url),
  env: { ...process.env, PORT: port, NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
const saveDataUrl = (name, dataUrl) => {
  const b64 = dataUrl.split(",")[1];
  fs.writeFileSync(path.join(outDir, name), Buffer.from(b64, "base64"));
};
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.muted = true; if (g.meta?.data) g.meta.data.muted = true; });
  await page.waitForTimeout(700);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 8000 });
  await page.waitForTimeout(600);

  const clean = async () => page.evaluate(() => {
    const g = window.__STARBLADE__, w = g.world;
    g.player.invuln = 1e9;
    w.card = 0; w.entryT = 0; w.entryKeys = new Set(); w.wakeHint = 0; w.talkAt = -1; w.travel = null;
    if (w.guide) (w.guide.skipIntro(), w.lesson.finish());
    if (w.story) w.story.isActive && (w.story.drawScreen = function () {});
  });
  await page.evaluate(() => {
    document.getElementById("hud").style.visibility = "hidden";
    document.getElementById("skill-bar").style.visibility = "hidden";
    document.getElementById("sandbox-bar").style.visibility = "hidden";
    document.getElementById("stage-banner").style.display = "none";
    const toast = document.getElementById("toast-stack");
    if (toast) toast.style.display = "none";
  });
  // 五城区
  const zones = [["harbor", 420, 1720], ["market", 2450, 1730], ["forge", 2825, 640], ["ice", 720, 600], ["core", 1700, 600]];
  for (const [name, x, y] of zones) {
    await page.evaluate(([x, y]) => {
      const g = window.__STARBLADE__, w = g.world, p = g.player;
      Object.assign(p, { x, y, vx: 0, vy: 0, safeX: undefined, aimAngle: 0 });
      g.camX = x; g.camY = y; w.zone = name;
    }, [x, y]);
    await clean();
    await page.waitForTimeout(280);
    await page.screenshot({ path: path.join(outDir, `city-${name}.jpg`), type: "jpeg", quality: 86 });
  }
  // 城外十二图
  const regionIds = ["metro", "wreck", "garden", "park", "temple", "prison", "clock", "mirror", "power", "beast", "library", "airship"];
  for (const id of regionIds) {
    await page.evaluate(async rid => {
      const g = window.__STARBLADE__, w = g.world;
      const map = w._mapOf(rid);
      w._load(map, map.start);
      Object.assign(g.player, { x: map.start.x, y: map.start.y, vx: 0, vy: 0, safeX: undefined });
      g.camX = map.start.x; g.camY = map.start.y; g.player.invuln = 1e9;
      w.card = 0; w.entryT = 0; w.entryKeys = new Set(); w.wakeHint = 0; w.talkAt = -1; w.travel = null; w.down = 0;
    }, id);
    await clean();
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(outDir, `region-${id}.jpg`), type: "jpeg", quality: 84 });
  }
  // 图鉴大图：主角六兵器 + 八住民 + 十敌人 + 十六首领
  const roster = await page.evaluate(async () => {
    const { drawRonin, drawFolk } = await import("/src/world/hero.js");
    const { FOLK } = await import("/src/world/city-data.js");
    const { foes } = await import("/src/content/foes.js");
    const { lords } = await import("/src/content/lords.js");
    const { createEnemy } = await import("/src/enemies.js");
    const g = window.__STARBLADE__;
    const W = 1680, H = 1480, cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const c = cv.getContext("2d");
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0a0f1f"); bg.addColorStop(0.5, "#111a35"); bg.addColorStop(1, "#070b18");
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.strokeStyle = "rgba(120,170,255,0.06)"; c.lineWidth = 1;
    for (let x = 0; x < W; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y < H; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    const font = '"PingFang SC","Microsoft YaHei",sans-serif';
    const title = (text, x, y, color = "#8df3ff") => { c.textAlign = "left"; c.textBaseline = "middle"; c.fillStyle = color; c.font = `900 22px ${font}`; c.fillText(text, x, y); c.fillStyle = "rgba(255,255,255,0.14)"; c.fillRect(x, y + 18, W - x * 2, 1); };
    const label = (text, x, y, color = "#dbe7ff") => { c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = color; c.font = `700 13px ${font}`; c.fillText(text, x, y); };
    const panel = (x, y, w, h) => { c.fillStyle = "rgba(8,12,26,0.55)"; c.strokeStyle = "rgba(130,180,255,0.16)"; c.lineWidth = 1.2; c.beginPath(); c.roundRect(x, y, w, h, 12); c.fill(); c.stroke(); };

    // 主角：六把兵器各一个
    title("主角 · 六把兵器 / HERO", 40, 40);
    const weapons = [["katana", "星光太刀"], ["daggers", "双星影刃"], ["scythe", "裂渊重镰"], ["lance", "磁轨星矛"], ["chakram", "相位回旋刃"], ["gauntlets", "裂星重拳"], ["anchor", "霜鲸锚"], ["bow", "冰弦弓"]];
    panel(40, 66, W - 80, 210);
    weapons.forEach(([id, name], i) => {
      const cx = 180 + i * 264, cy = 160;
      c.save(); c.translate(cx, cy); c.scale(1.86, 1.86);
      const stub = {
        time: 0.4, weapon: { id },
        world: { gear: { getEquipped: () => null } },
        player: { x: 0, y: 0, aimAngle: -0.35, vx: 0, vy: 0, energy: 0, hitFlash: 0, slashSwingTimer: 0, bladeSide: 1, dashes: 2, maxDashes: 2, parryActive: 0, invuln: 0, r: 16 },
      };
      drawRonin(c, stub, false); c.restore();
      label(name, cx, 258, "#9fe8ff");
    });

    // 八住民
    title("住民 · 裂渊城八人 / RESIDENTS", 40, 300);
    panel(40, 326, W - 80, 178);
    Object.entries(FOLK).forEach(([id, f], i) => {
      const cx = 140 + i * 200, cy = 412;
      c.save(); c.translate(cx, cy); c.scale(2.15, 2.15);
      drawFolk(c, { ...f, x: 0, y: 0, id }); c.restore();
      label(`${f.name} · ${f.role}`, cx, 478, "#dbe7ff");
    });

    // 十种敌人
    title("敌人 · 城外十种 / FOES", 40, 528);
    panel(40, 554, W - 80, 178);
    foes.forEach((def, i) => {
      const cx = 118 + i * 160, cy = 636;
      const e = createEnemy(def.id, 0, 0, 1);
      e.state = "idle";
      const sc = Math.min(2.5, 34 / e.r);
      c.save(); c.translate(cx, cy); c.scale(sc, sc); def.draw(c, e, 1.2, false); c.restore();
      label(def.name, cx, 708, "#dbe7ff");
    });

    // 十六首领：两排
    title("首领 · 十六名 / LORDS", 40, 758);
    panel(40, 784, W - 80, 620);
    lords.forEach((l, i) => {
      const col = i % 8, row = Math.floor(i / 8);
      const cx = 142 + col * 199, cy = 880 + row * 290;
      const e = createEnemy(l.id, 0, 0, 1);
      c.save(); c.translate(cx, cy); c.scale(0.92, 0.92); l.draw(c, e, 1.2, false); c.restore();
      label(`${l.name}`, cx, cy + 108, "#ffe3a8");
      label(l.title.slice(0, 16), cx, cy + 128, "#93a4c4");
    });
    return cv.toDataURL("image/png");
  });
  saveDataUrl("roster.png", roster);

  // 刀光与地面残迹
  const vfxShot = await page.evaluate(async () => {
    const { VfxEngine } = await import("/src/vfx.js");
    const W = 1280, H = 520, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const c = cv.getContext("2d");
    c.fillStyle = "#0a1020"; c.fillRect(0, 0, W, H);
    c.strokeStyle = "rgba(120,170,255,0.12)"; c.lineWidth = 1;
    for (let x = 0; x <= W; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y <= H; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    const v = new VfxEngine(W, H);
    v.addSlash({ x: 310, y: 250, angle: -0.55, arc: 2.3, radius: 138, dir: 1, color: "#38f2ff", width: 34, life: 0.2 });
    v.addSlash({ x: 640, y: 260, angle: -0.95, arc: 2.0, radius: 120, dir: -1, color: "#f5c451", width: 30, life: 0.2 });
    v.addSlash({ x: 980, y: 250, angle: 0.2, arc: 1.7, radius: 112, dir: 1, color: "#ff5fa2", width: 24, life: 0.2 });
    v.addRing(640, 260, 110, "#38f2ff", 6, 0.3);
    v.spawnSparks?.(310, 250, 14, "#8df3ff", -0.55, 0.7, 160, 420);
    v.spawnSparks?.(640, 260, 12, "#ffd166", -0.95, 0.7, 160, 420);
    v.update(0.045, 0.045);
    c.save(); c.globalAlpha = 0.55; c.drawImage(v.decalCanvas, 0, 0); c.restore();
    c.save(); v.drawWorldVfx(c, false); c.restore();
    c.textAlign = "left"; c.fillStyle = "#dbe7ff"; c.font = '800 16px "PingFang SC",sans-serif';
    c.fillText("刀光与地面残迹 · SLASH & DECALS", 26, 34);
    return cv.toDataURL("image/png");
  });
  saveDataUrl("slash-decals.png", vfxShot);

  // 界面图标
  const iconShot = await page.evaluate(async () => {
    const { ICONS, iconSvg } = await import("/src/icons.js");
    const host = document.createElement("div");
    host.id = "art-icon-sheet";
    host.style.cssText = "position:fixed;inset:0;z-index:99999;background:radial-gradient(circle at 30% 20%,#142042,#070b18 70%);padding:34px;font-family:'PingFang SC','Microsoft YaHei',sans-serif;color:#e8f2ff;display:flex;flex-wrap:wrap;gap:14px;align-content:flex-start;";
    const title = document.createElement("div");
    title.textContent = "界面图标 · ICONS";
    title.style.cssText = "width:100%;font-size:22px;font-weight:900;color:#8df3ff;letter-spacing:.08em;margin-bottom:8px";
    host.appendChild(title);
    for (const key of Object.keys(ICONS)) {
      const card = document.createElement("div");
      card.style.cssText = "width:150px;height:128px;border:1px solid rgba(120,180,255,.28);border-radius:12px;background:rgba(10,16,34,.72);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px";
      card.innerHTML = `<div style="width:56px;height:56px;color:#8df3ff;display:flex;align-items:center;justify-content:center">${iconSvg(key)}</div><span style="font-size:12px;font-weight:700;color:#cbd8f0">${key}</span>`;
      card.querySelector("svg").style.cssText = "width:100%;height:100%";
      host.appendChild(card);
    }
    document.body.appendChild(host);
    return true;
  });
  await page.waitForTimeout(150);
  await page.locator("#art-icon-sheet").screenshot({ path: path.join(outDir, "icons.png") });
  await page.evaluate(() => document.getElementById("art-icon-sheet")?.remove());

  if (errors.length) throw new Error("console errors: " + errors.join(" | "));
  fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify({
    capturedAt: new Date().toISOString(),
    scenes: zones.map(([n]) => `city-${n}.jpg`).concat(regionIds.map(id => `region-${id}.jpg`)),
    sheets: ["roster.png", "slash-decals.png", "icons.png"],
    errors: 0,
  }, null, 2));
  console.log("Art shots saved to", outDir, "files:", fs.readdirSync(outDir).length);
} finally {
  await browser?.close();
  server.kill();
}
