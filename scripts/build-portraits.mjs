// 生成全部头像：直接用游戏里的角色本人来画，所以标题页、左上角、首领血条、对决画面永远和场上长得一样。
// 改了角色、首领、兵器或涂装的画法之后重新跑一次：
//   NODE_PATH=/tmp/starblade-qa/node_modules node scripts/build-portraits.mjs   （ONLY=lord 只做首领，ONLY=street 只做街头对手，OUT=目录 先试看）
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIR = path.join(ROOT, "assets/portraits");
const OUT = process.env.OUT || DIR;
const PORT = process.env.PORT || "14831";
const HERO_SIZE = 512, FOE_SIZE = 512;
const only = process.env.ONLY;

// 对决和试炼里真正会站在场上的单位（街头切磋五位对手各有独立身形与立绘，不共用占位图）
const DUEL_UNITS = {
  temple_gate: ["temple_swordsman"], temple_shadow: ["temple_shadow"], temple_twin: ["temple_swordsman", "temple_swordsman"],
  street_ronin: ["duelist:ronin"], street_shadow: ["duelist:shadow"], street_champ: ["duelist:champ"], street_prism: ["duelist:prism"], street_bounty: ["duelist:bounty"],
  trial_campaign: ["boss"], trial_endless: ["summoner"], trial_horde: ["rusher"], trial_boss_rush: ["carrier"], trial_daily: ["sniper"], trial_weekly: ["assassin"], trial_retro: ["warden"],
};
const BOSS_UNITS = { astra: ["boss"], carrier: ["carrier"], twins: ["twin_a", "twin_b"] };

// ---------- 以下函数在游戏页面里运行 ----------
async function setUpStudio(duelUnits, bossUnits) {
  const [{ createEnemy }, { drawRonin }, chars, skins, weapons, roster, { lords }] = await Promise.all(["/src/enemies.js", "/src/world/ronin.js", "/src/characters.js", "/src/skins.js", "/src/weapons.js", "/src/portraits.js", "/src/content/lords.js"].map(file => import(file)));
  const g = window.__STARBLADE__;
  g._loop = () => {}; g.time = 1.2;

  function backdrop(c, size, accent, seed) {
    c.fillStyle = "#121831"; c.fillRect(0, 0, size, size); // 平涂，不用渐变：合漫画风，文件也小一半
    c.save(); c.translate(size / 2, size / 2); c.rotate(-0.5 + (seed % 5) * 0.06);
    c.fillStyle = accent; c.globalAlpha = 0.85; c.fillRect(-size, -size * 0.17, size * 2, size * 0.4);
    c.globalAlpha = 0.35; c.fillRect(-size, size * 0.27, size * 2, size * 0.05); c.fillRect(-size, -size * 0.27, size * 2, size * 0.03); c.restore();
    c.fillStyle = "rgba(6,9,20,0.42)";
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { c.beginPath(); c.arc((x + y % 2 / 2) * size / 15, y * size / 15, size * 0.0135 * (y / 15), 0, Math.PI * 2); c.fill(); }
  }

  const ZOOM = 5, SIDE = 1400;
  // 主角固定以头、斗笠和上半身取景，确保斗笠右檐与握刀前臂在 VS 对决框内完整不裁切
  const HERO_FRAME = { left: -37, top: -56, size: 78 };

  // 先画到大画布上量出角色的实际范围，再按上半身取景，不同体型都能站满画面
  function cutOut(draw) {
    const side = SIDE, zoom = ZOOM, sheet = Object.assign(document.createElement("canvas"), { width: side, height: side }), c = sheet.getContext("2d", { willReadFrequently: true });
    c.translate(side / 2, side / 2); c.scale(zoom, zoom); draw(c);
    const { data } = c.getImageData(0, 0, side, side), rows = new Uint32Array(side), columns = new Uint32Array(side);
    for (let y = 0; y < side; y += 2) for (let x = 0; x < side; x += 2) if (data[(y * side + x) * 4 + 3] > 200) { rows[y]++; columns[x]++; }
    const span = list => { const first = list.findIndex(n => n > 5), last = list.findLastIndex(n => n > 5); return [first, last]; };
    const [top, bottom] = span(rows), [left, right] = span(columns);
    return { sheet, top, bottom, left, right };
  }

  function shootHero(size, accent, seed, draw) {
    const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size }), c = canvas.getContext("2d"), scale = size / HERO_FRAME.size;
    backdrop(c, size, accent, seed);
    c.save();
    c.drawImage(cutOut(draw).sheet, (-SIDE / 2 / ZOOM - HERO_FRAME.left) * scale, (-SIDE / 2 / ZOOM - HERO_FRAME.top) * scale, SIDE / ZOOM * scale, SIDE / ZOOM * scale); c.restore();
    return canvas.toDataURL("image/png").split(",")[1];
  }

  function shoot(size, accent, seed, actors, portion) {
    const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size }), c = canvas.getContext("2d");
    backdrop(c, size, accent, seed);
    actors.forEach((draw, i) => {
      const cut = cutOut(draw), tall = (cut.bottom - cut.top) * portion, wide = cut.right - cut.left, view = Math.max(tall, wide * 0.8) * 1.1, scale = size / view;
      const middle = (cut.left + cut.right) / 2, shift = actors.length > 1 ? (i ? 0.19 : -0.19) * size : 0, fit = actors.length > 1 ? 0.8 : 1;
      c.save(); c.translate(size / 2 + shift, size * 0.06); c.scale(scale * fit * (i ? -1 : 1), scale * fit);
      c.drawImage(cut.sheet, -middle, -cut.top); c.restore();
    });
    return canvas.toDataURL("image/png").split(",")[1];
  }

  const foe = type => c => {
    const [kind, look] = type.split(":"), e = createEnemy(kind, 0, 0, 1, {}), keep = { enemies: g.enemies, world: g.world };
    Object.assign(e, { angle: 0, state: "idle", isBoss: false, veil: 1, hitFlash: 0, alert: true, look });
    try { g.enemies = [e]; g.world = null; g._drawEnemies(c, false); } finally { Object.assign(g, keep); }
  };
  const hero = c => {
    const p = g.player ||= g._makePlayer(); Object.assign(p, { x: 0, y: 0, vx: 0, vy: 0, aimAngle: -0.75, hitFlash: 0, invuln: 0, parryActive: 0, dashTimer: 0, slashSwingTimer: 0, maxDashes: 0, energy: 0 });
    drawRonin(c, g, false);
  };
  const seedOf = text => [...text].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);

  window.studio = {
    heroes: () => roster.allHeroPortraitIds(),
    foes: () => [
      ...lords.map(l => ({ group: "lords", id: l.id, file: `lord-${l.id}.png`, units: [l.id], accent: l.look?.accent || "#f5c451" })),
      ...Object.entries(bossUnits).map(([id, units]) => ({ group: "arenaBosses", id, file: `boss-${id}.png`, units, accent: roster.ARENA_BOSSES[id].accent })),
      ...[["temple", roster.TEMPLE_DUELS], ["street", roster.STREET_DUELS], ["trial", roster.TRIAL_DUELS]].flatMap(([group, list]) => list.map(d => ({ group, id: d.id, file: `duel-${d.id}.png`, units: duelUnits[d.id], accent: d.accent }))),
    ],
    paintFoe: (item, size) => shoot(size, item.accent, seedOf(item.id), item.units.map(foe), 0.86),
    paintHero(id, size) {
      const [, charId, weaponId, skinId] = id.split("-");
      chars.characterStore.data = { ...chars.characterStore.data, active: charId };
      skins.skinStore.data = { ...skins.skinStore.data, activeSkinId: skinId, active: skinId, selected: skinId };
      const getActive = skins.skinStore.getActive, getCharacter = chars.characterStore.getActive;
      skins.skinStore.getActive = () => skins.getSkin(skinId); chars.characterStore.getActive = () => chars.getCharacter(charId);
      g.weapon = weapons.getWeapon(weaponId);
      if (g.player) g.player.bladeSide = 1;
      const bgAccent = (skinId === "kage_cyan" && chars.getCharacter(charId)?.accent) ? chars.getCharacter(charId).accent : (skins.getSkin(skinId).accentHex || g.weapon.color);
      try { return shootHero(size, bgAccent, seedOf(id), hero); }
      finally { skins.skinStore.getActive = getActive; chars.characterStore.getActive = getCharacter; }
    },
  };
}

// ---------- 以下在 Node 里运行 ----------
function save(file, base64) {
  const bytes = Buffer.from(base64, "base64");
  fs.writeFileSync(path.join(OUT, file), bytes);
  return { file, bytes: bytes.length, sha1: crypto.createHash("sha1").update(bytes).digest("hex") };
}

const server = spawn(process.execPath, ["server.mjs"], { cwd: ROOT, env: { ...process.env, PORT, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  fs.mkdirSync(OUT, { recursive: true });
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.waitForFunction(() => window.__STARBLADE__?.sprites && window.__STARBLADE_COMPANION__);
  await page.waitForTimeout(800);
  await page.evaluate(([setUp, duels, bosses]) => new Function(`return (${setUp})`)()(duels, bosses), [setUpStudio.toString(), DUEL_UNITS, BOSS_UNITS]);

  const old = JSON.parse(fs.readFileSync(path.join(DIR, "manifest.json"), "utf8"));
  const manifest = { ...old, version: 2, size: HERO_SIZE, foeSize: FOE_SIZE, generatedBy: "scripts/build-portraits.mjs" };
  if (!only || only !== "hero") {
    for (const item of (await page.evaluate(() => window.studio.foes())).filter(it => !only || it.group.startsWith(only))) {
      const image = await page.evaluate(([it, size]) => window.studio.paintFoe(it, size), [item, FOE_SIZE]);
      manifest[item.group] = { ...manifest[item.group], [item.id]: save(item.file, image) };
    }
  }
  if (!only || only === "hero") {
    const ids = (await page.evaluate(() => window.studio.heroes())).filter(id => !process.env.MATCH || id.includes(process.env.MATCH));
    for (const id of ids) manifest.heroes = { ...manifest.heroes, [id]: save(`${id}.png`, await page.evaluate(([hero, size]) => window.studio.paintHero(hero, size), [id, HERO_SIZE])) };
  }
  const total = ["heroes", "lords", "arenaBosses", "temple", "street", "trial"].reduce((sum, group) => sum + Object.keys(manifest[group]).length, 0);
  fs.writeFileSync(path.join(OUT, "manifest.json"), `${JSON.stringify({ ...manifest, total }, null, 2)}\n`);
  process.stdout.write(`头像清单共 ${total} 张，写到 ${OUT}\n`);
} finally { await browser?.close(); server.kill(); }
