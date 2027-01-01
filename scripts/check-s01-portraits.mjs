// V0090 角色立绘与对决同步检查：角色/兵器/涂装组合图、16 首领/对决对手/竞技场首领独立肖像、标题/HUD/星刃中枢同步、对决入场可跳过不阻塞。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-portraits.mjs
import { enterCity } from "./enter-city.mjs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { allHeroPortraitIds, PORTRAIT_ROSTER } from "../src/portraits.js";

const root = new URL("../", import.meta.url).pathname;
const out = path.join(root, "assets/portraits");
const manifest = JSON.parse(fs.readFileSync(path.join(out, "manifest.json"), "utf8"));
const sha = f => crypto.createHash("sha1").update(fs.readFileSync(path.join(out, f))).digest("hex");

// 1) 资产清单：角色×兵器×涂装全组合、16 首领、竞技场首领、古寺/街头/试炼门对决对手全部独立文件
const heroIds = Object.keys(manifest.heroes);
const lordIds = Object.keys(manifest.lords);
const arenaIds = Object.keys(manifest.arenaBosses);
const duelFiles = [
  ...Object.values(manifest.temple).map(e => e.file),
  ...Object.values(manifest.street).map(e => e.file),
  ...Object.values(manifest.trial).map(e => e.file),
];
const expectedHeroCount = allHeroPortraitIds().length;
assert.equal(heroIds.length, expectedHeroCount, `角色×兵器×涂装组合数应为 ${expectedHeroCount}，实际 ${heroIds.length}`);
assert.equal(lordIds.length, 16, `16 名首领肖像数量异常：${lordIds.length}`);
assert.deepEqual(arenaIds.sort(), ["astra", "carrier", "twins"], "竞技场首领肖像不全");
assert.equal(duelFiles.length, 3 + 5 + 7, `对决对手肖像数量异常：${duelFiles.length}`);
for (const entry of [...Object.values(manifest.heroes), ...Object.values(manifest.lords), ...Object.values(manifest.arenaBosses), ...Object.values(manifest.temple), ...Object.values(manifest.street), ...Object.values(manifest.trial)]) {
  const f = path.join(out, entry.file);
  assert.ok(fs.existsSync(f) && fs.statSync(f).size > 2000, `肖像缺失或过小：${entry.file}`);
  assert.equal(fs.statSync(f).size, entry.bytes, `manifest 字节数不一致：${entry.file}`);
}
assert.equal(new Set(lordIds.map(id => manifest.lords[id].sha1)).size, 16, "16 首领肖像存在重复");
assert.equal(new Set(duelFiles.map(f => sha(f))).size, duelFiles.length, "对决对手肖像存在重复");
assert.equal(new Set(arenaIds.map(id => manifest.arenaBosses[id].sha1)).size, arenaIds.length, "竞技场首领肖像存在重复");
assert.equal(new Set(heroIds.map(id => manifest.heroes[id].sha1)).size, heroIds.length, "角色×兵器×涂装肖像存在重复");
// 运行时不再引用全场共用的旧图
const runtimeFiles = ["index.html", ...fs.readdirSync(path.join(root, "src")).filter(f => f.endsWith(".js")).map(f => "src/" + f), ...fs.readdirSync(path.join(root, "src/world")).filter(f => f.endsWith(".js")).map(f => "src/world/" + f)];
for (const rel of runtimeFiles) {
  const txt = fs.readFileSync(path.join(root, rel), "utf8");
  assert.ok(!/hero-avatar\.png|boss-portrait\.png|hero-portrait\.png/.test(txt), `${rel} 仍引用旧共用肖像`);
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14971 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__, null, { timeout: 15000 });
  await page.evaluate(() => { const g = window.__STARBLADE__; g.audio.muted = true; });
  await page.waitForTimeout(500);

  const imgInfo = async sel => page.evaluate(s => {
    const img = document.querySelector(s);
    return img ? { src: img.getAttribute("src") || "", alt: img.alt || "", natural: img.naturalWidth || 0, complete: img.complete } : null;
  }, sel);
  const waitImg = async sel => {
    await page.waitForFunction(s => { const im = document.querySelector(s); return im && im.complete && im.naturalWidth > 0; }, sel, { timeout: 5000 });
    return imgInfo(sel);
  };

  // 2) 初始默认角色：标题页 / HUD 初始图 / 星刃工坊
  const t0 = await waitImg("#title-hero-img");
  assert.equal(t0.src, "assets/portraits/hero-kage-katana-kage_cyan.png");
  assert.ok((await page.textContent("#title-hero-name")).includes("星刃行者"), "标题角色名牌未显示");
  await page.click("#btn-armory");
  const armory0 = await waitImg("#armory-hero-img");
  assert.equal(armory0.src, "assets/portraits/hero-kage-katana-kage_cyan.png");
  assert.equal(await page.locator("#char-picker [data-char]").count(), 3, "角色选择器应有 3 名可玩角色");
  assert.equal(await page.locator("#weapon-picker [data-weapon]").count(), PORTRAIT_ROSTER.weapons.length, `兵器选择器应有 ${PORTRAIT_ROSTER.weapons.length} 把兵器`);

  // 3) 切换角色：标题/工坊立绘与名牌同步更新
  await page.click('#char-picker [data-char="shura"]');
  await page.waitForFunction(() => document.getElementById("title-hero-img")?.getAttribute("src") === "assets/portraits/hero-shura-katana-kage_cyan.png");
  const afterChar = { title: await waitImg("#title-hero-img"), armory: await waitImg("#armory-hero-img"), name: await page.textContent("#title-hero-name"), armoryName: await page.textContent("#armory-hero-name"), desc: await page.textContent("#char-desc") };
  assert.equal(afterChar.title.src, "assets/portraits/hero-shura-katana-kage_cyan.png");
  assert.equal(afterChar.armory.src, afterChar.title.src);
  assert.ok(afterChar.name.includes("绯红剑鬼") && afterChar.armoryName.includes("绯红剑鬼") && afterChar.desc.includes("雨港"), "切换角色后名牌/描述未更新");

  // 4) 切换兵器：组合图更新
  await page.click('#weapon-picker [data-weapon="chakram"]');
  await page.waitForFunction(() => document.getElementById("armory-hero-img")?.getAttribute("src") === "assets/portraits/hero-shura-chakram-kage_cyan.png");
  const afterWeapon = { title: await waitImg("#title-hero-img"), armory: await waitImg("#armory-hero-img"), sub: await page.textContent("#title-hero-sub") };
  assert.equal(afterWeapon.title.src, "assets/portraits/hero-shura-chakram-kage_cyan.png");
  assert.equal(afterWeapon.armory.src, afterWeapon.title.src);
  assert.ok(afterWeapon.sub.includes("苍穹零式"), "兵器切换后名牌副标题异常");
  await page.click("#btn-armory-close");

  // 5) 星刃中枢：头像名牌同步；切换涂装与兵器实时换图换名牌
  await page.click("#btn-armory");
  await page.evaluate(() => { window.__STARBLADE__.meta.data.shards = 9999; window.__STARBLADE_HUB__.open = false; });
  await page.click("#btn-open-hub");
  await page.waitForFunction(() => window.__STARBLADE_HUB__?.open && document.getElementById("sbx-hero-img"));
  await page.waitForTimeout(250);
  const hub0 = await waitImg("#sbx-hero-img");
  assert.equal(hub0.src, "assets/portraits/hero-shura-chakram-kage_cyan.png");
  assert.ok((await page.textContent("#sbx-hero-name")).includes("绯红剑鬼"), "星刃中枢名牌未同步角色");
  // 中枢里只列自己手里那把；涂装照样能换（解锁并装备星耀黄金）
  assert.deepEqual(await page.locator("[data-pw]").evaluateAll(list => list.map(o => o.dataset.pw)), ["chakram"]);
  await page.evaluate(() => { const g = window.__STARBLADE__; if (g.hub) {} });
  await page.click('[data-skin="solar_emperor"]');
  await page.waitForFunction(() => document.getElementById("sbx-hero-img")?.getAttribute("src") === "assets/portraits/hero-shura-chakram-solar_emperor.png", null, { timeout: 5000 });
  const hubSkin = { img: await waitImg("#sbx-hero-img"), name: await page.textContent("#sbx-hero-name"), sub: await page.textContent("#sbx-hero-sub"), titleImg: await waitImg("#title-hero-img") };
  assert.equal(hubSkin.titleImg.src, "assets/portraits/hero-shura-chakram-solar_emperor.png", "涂装切换后标题页立绘未同步");
  assert.ok(hubSkin.name.includes("绯红剑鬼") && hubSkin.sub.includes("星耀黄金"), "涂装切换后星刃中枢名牌未同步");
  await page.click("#sbx-close-btn");

  // 6) 进入冒险：左上角 HUD 头像 + 名牌同步；游戏中换兵器实时更新
  await enterCity(page);
  await page.waitForFunction(() => window.__STARBLADE__?.world?.map?.id === "city", null, { timeout: 10000 });
  await page.waitForTimeout(350);
  await page.evaluate(() => { const g = window.__STARBLADE__; if (g.world?.guide) (g.world.guide.skipIntro(), g.world.lesson.finish()); g.audio.muted = true; });
  const hud0 = await waitImg("#hero-avatar-img");
  assert.equal(hud0.src, "assets/portraits/hero-shura-chakram-solar_emperor.png", "HUD 头像未同步当前角色/兵器/涂装");
  const hudName0 = await page.textContent("#hud-hero-name");
  assert.ok(hudName0.includes("绯红剑鬼") && hudName0.includes("星耀黄金"), `HUD 名牌异常：${hudName0}`);
  await page.evaluate(() => { window.__STARBLADE__.selectWeapon("gauntlets"); });
  await page.waitForFunction(() => document.getElementById("hero-avatar-img")?.getAttribute("src") === "assets/portraits/hero-shura-gauntlets-solar_emperor.png");
  const hud1 = await waitImg("#hero-avatar-img");
  assert.equal(hud1.src, "assets/portraits/hero-shura-gauntlets-solar_emperor.png", "游戏内换兵器 HUD 头像未换图");

  // 7) 对决入场：古寺竹林一对一 / 街头切磋 / 试炼门 / 首领战，各显示双方立绘名牌；可跳过且不阻塞操作
  const duelCheck = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, di = g.duelIntro;
    const step = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
    const snap = () => ({
      active: di.active, last: di.lastOpponentId,
      heroSrc: document.getElementById("duel-hero-img")?.getAttribute("src"),
      foeSrc: document.getElementById("duel-foe-img")?.getAttribute("src"),
      heroName: document.getElementById("duel-hero-name")?.textContent,
      foeName: document.getElementById("duel-foe-name")?.textContent,
      venue: document.getElementById("duel-venue")?.textContent,
      visible: !document.getElementById("duel-intro")?.classList.contains("hidden"),
      pe: getComputedStyle(document.getElementById("duel-intro")).pointerEvents,
    });
    const out = {};
    // 7a) 古寺竹林一对一
    const temple = w._mapOf("temple"); w._load(temple, temple.start); step(2); w.skipAreaEntry();
    w.game.player.invuln = 1e9; const o = temple.task.at[0]; w.game.player.x = o.x + 120; w.game.player.y = o.y; w.game.player.safeX = undefined;
    step(4);
    out.temple = snap();
    // 跳过 + 不阻塞操作：按 D，入场关闭且按键照常进入游戏
    const px = g.player.x;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyD" }));
    step(12);
    out.templeAfterKey = { active: di.active, moved: +(g.player.x - px).toFixed(1), keysHasD: g.keys.has("KeyD") };
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyD" }));
    // 7b) 街头切磋
    const city = w._mapOf("city"); w._load(city, city.start); step(2); w.skipAreaEntry(); g.player.invuln = 1e9;
    w.streetEvents.triggerEvent({ id: "ev_ronin_challenge", kind: "duel", name: "流浪浪人切磋", desc: "迎战街头游侠剑客", reward: 65 });
    out.street = snap();
    di.skip();
    // 7c) 首领战：把首领移近并同步 HUD，触发对应首领独立肖像
    const metro = w._mapOf("metro"); w._load(metro, metro.start); step(3); w.skipAreaEntry(); g.player.invuln = 1e9;
    const lord = w._post(metro.lords[0].lord, g.player.x + 120, g.player.y, g.player.x + 120, g.player.y);
    lord.post = null; lord.alert = true; g.enemies.push(lord); w._raise(lord);
    g._syncHud();
    out.lord = { ...snap(), lordType: lord.type };
    di.skip();
    return out;
  });
  assert.equal(duelCheck.temple.active, true, "古寺竹林对决未触发入场画面");
  assert.equal(duelCheck.temple.last, "temple_gate", `古寺竹林对手异常：${duelCheck.temple.last}`);
  assert.equal(duelCheck.temple.foeSrc, "assets/portraits/duel-temple_gate.png");
  assert.equal(duelCheck.temple.heroSrc, "assets/portraits/hero-shura-gauntlets-solar_emperor.png");
  assert.ok(duelCheck.temple.heroName.includes("绯红剑鬼") && duelCheck.temple.foeName.includes("守门剑客"), "古寺对决名牌异常");
  assert.equal(duelCheck.temple.pe, "none", "对决入场拦住了鼠标/操作");
  assert.equal(duelCheck.temple.venue, "古寺竹林 · 一对一");
  assert.equal(duelCheck.templeAfterKey.active, false, "按键没有跳过分诀入场");
  assert.ok(duelCheck.templeAfterKey.moved > 5 && duelCheck.templeAfterKey.keysHasD, "跳过对决入场时阻断了移动操作");
  assert.equal(duelCheck.street.active, true, "街头切磋未触发对决入场");
  assert.equal(duelCheck.street.last, "street_ronin");
  assert.equal(duelCheck.street.foeSrc, "assets/portraits/duel-street_ronin.png");
  assert.ok(duelCheck.street.foeName === "流浪浪人" && duelCheck.street.venue.includes("街头切磋"));
  assert.equal(duelCheck.lord.active, true, "首领战未触发对决入场");
  assert.ok(duelCheck.lord.foeSrc.startsWith("assets/portraits/lord-"), `首领战肖像仍是共用图：${duelCheck.lord.foeSrc}`);
  assert.ok(duelCheck.lord.foeName.length > 1 && duelCheck.lord.heroName.includes("绯红剑鬼"));
  assert.equal(await page.locator("#duel-intro").evaluate(el => getComputedStyle(el).pointerEvents), "none");

  // 7d) 试炼门：从标题进入试炼门启动挑战，显示对应守关人立绘
  await page.evaluate(() => window.__STARBLADE__.returnToTitle());
  await page.waitForTimeout(300);
  await page.click("#btn-trial-gate");
  await page.waitForSelector("#sbtg-overlay.open");
  await page.click('[data-trial-mode="boss_rush"]');
  await page.waitForFunction(() => window.__STARBLADE__.mode === "playing" && window.__STARBLADE__.duelIntro.active, null, { timeout: 8000 });
  const trialDuel = await page.evaluate(() => ({
    active: window.__STARBLADE__.duelIntro.active,
    last: window.__STARBLADE__.duelIntro.lastOpponentId,
    foeSrc: document.getElementById("duel-foe-img")?.getAttribute("src"),
    foeName: document.getElementById("duel-foe-name")?.textContent,
    heroSrc: document.getElementById("duel-hero-img")?.getAttribute("src"),
    venue: document.getElementById("duel-venue")?.textContent,
  }));
  assert.equal(trialDuel.last, "trial_boss_rush", `试炼门守关人异常：${trialDuel.last}`);
  assert.equal(trialDuel.foeSrc, "assets/portraits/duel-trial_boss_rush.png");
  assert.ok(trialDuel.foeName.includes("首领仲裁者") && trialDuel.venue.includes("首领连战"), "试炼门对决名牌/场地异常");
  const trialWeaponId = await page.evaluate(() => window.__STARBLADE__.weapon.id);
  assert.equal(trialDuel.heroSrc, `assets/portraits/hero-shura-${trialWeaponId}-solar_emperor.png`, "试炼门入场左侧立绘未使用当前试炼兵器/涂装");
  // 点击跳过且不影响战斗输入
  await page.mouse.click(640, 360);
  await page.waitForTimeout(100);
  assert.notEqual(await page.evaluate(() => { const d = window.__STARBLADE__.duelIntro; return d.active ? d.lastOpponentId : ""; }), "trial_boss_rush", "点击没有跳过试炼门入场"); // 守关人让开以后轮到第一个首领
  await page.waitForFunction(() => window.__STARBLADE__.duelIntro.lastOpponentId === "twins", null, { timeout: 8000 }); await page.mouse.click(640, 360);

  // 8) 16 名首领与所有对决对手路径逐一验证文件存在（浏览器内解析表）
  const roster = await page.evaluate(async () => {
    const { PORTRAIT_ROSTER, duelPortraitPath, allDuelPortraitFiles } = await import("/src/portraits.js");
    const files = allDuelPortraitFiles();
    const imgs = await Promise.all(files.map(f => new Promise(res => { const im = new Image(); im.onload = () => res([f, im.naturalWidth]); im.onerror = () => res([f, 0]); im.src = "assets/portraits/" + f; })));
    return { roster: PORTRAIT_ROSTER, files, broken: imgs.filter(([, w]) => !w).map(([f]) => f), lordPaths: PORTRAIT_ROSTER.lords.map(id => duelPortraitPath("lord", id)) };
  });
  assert.equal(roster.roster.lords.length, 16);
  assert.equal(roster.roster.temple.length, 3);
  assert.equal(roster.roster.street.length, 5);
  assert.equal(roster.roster.trial.length, 7);
  assert.deepEqual(roster.broken, [], "有对决肖像无法加载");
  assert.deepEqual(roster.lordPaths, roster.roster.lords.map(id => `assets/portraits/lord-${id}.png`), "首领肖像解析不是一对一");

  // 自定义涂装不能用默认青色冒充。同色换材质也要重画，且整套 UI 共用一张。
  await page.evaluate(() => window.__STARBLADE__.returnToTitle());
  const custom = await page.evaluate(async () => {
    const { skinStore } = await import("/src/skins.js");
    const { heroIdentity } = await import("/src/portraits.js");
    const g = window.__STARBLADE__;
    const sources = new Set();
    for (const [color, finish] of [["#ea4935", "obsidian"], ["#ea4935", "titanium"], ["#53fc77", "titanium"]]) {
      skinStore.setCustomSkin(color, finish);
      const src = heroIdentity(g).portrait;
      sources.add(src);
      for (const id of ["title-hero-img", "armory-hero-img", "hero-avatar-img", "sbx-hero-img"]) {
        const img = document.getElementById(id);
        await img.decode();
        if (!src.startsWith("data:image/png") || img.src !== src || img.naturalWidth !== 512) return { mismatch: id };
      }
    }
    return { distinct: sources.size };
  });
  assert.deepEqual(custom, { distinct: 3 });
  await page.click("#btn-armory");
  assert.equal(await page.locator("#char-picker .active img").evaluate(im =>
    im.src === document.getElementById("title-hero-img").src), true);
  await page.click("#btn-armory-close");

  // 入场被菜单盖住不算见过首领。下次正式登场应展示双方，跳过不会吞掉新场次。
  const blocked = await page.evaluate(async () => {
    const { getDuelOpponent } = await import("/src/portraits.js");
    const di = window.__STARBLADE__.duelIntro;
    di.showBoss(getDuelOpponent("boss", "astra")); // 双子刚才在首领连战里见过了，换一个没见过的
    return di.active || di.hasMet("astra");
  });
  assert.equal(blocked, false);
  await page.click("#btn-armory");
  await page.click("#btn-sandbox");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(async () => {
    const { getDuelOpponent } = await import("/src/portraits.js");
    const g = window.__STARBLADE__, di = g.duelIntro;
    di.showFor("temple", "temple_gate");
    di.skip();
    di.showBoss(getDuelOpponent("boss", "twins"), { duration: 10000 });
    await Promise.all([di.heroImg.decode(), di.foeImg.decode()]);
  });
  await page.waitForTimeout(250);
  assert.ok(await page.evaluate(() => {
    const di = window.__STARBLADE__.duelIntro;
    return di.active && di.hasMet("twins") && di.foeImg.src.endsWith("boss-twins.png") &&
      di.heroImg.src === document.getElementById("title-hero-img").src;
  }));
  for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080], [2560, 1440]]) {
    await page.setViewportSize({ width, height });
    const fit = await page.evaluate(() => [...document.querySelectorAll(".duel-side")].every(side => {
      const plate = side.querySelector(".duel-plate").getBoundingClientRect();
      const pic = side.querySelector("img").getBoundingClientRect();
      const bounds = side.getBoundingClientRect();
      return pic.width <= bounds.width && pic.top >= 0 && pic.bottom <= innerHeight &&
        plate.top > pic.top + pic.height * 0.7 && plate.bottom <= innerHeight &&
        plate.left >= bounds.left && plate.right <= bounds.right;
    }));
    assert.ok(fit, `${width}×${height} 对决入场裁掉人物或名牌`);
  }
  await page.keyboard.press("KeyD");
  await page.waitForSelector("#duel-intro", { state: "hidden" });
  assert.equal(await page.evaluate(() => document.body.classList.contains("duel-intro-on")), false);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    manifest: { heroes: heroIds.length, lords: lordIds.length, arenaBosses: arenaIds.length, duelists: duelFiles.length, allUnique: true },
    heroSync: { initial: t0.src, afterChar: afterChar.title.src, afterWeapon: afterWeapon.title.src, afterSkin: hubSkin.titleImg.src, hud: hud1.src },
    duelIntros: {
      temple: { foe: duelCheck.temple.foeSrc, name: duelCheck.temple.foeName, skipMoved: duelCheck.templeAfterKey.moved, keysOk: duelCheck.templeAfterKey.keysHasD },
      street: { foe: duelCheck.street.foeSrc, name: duelCheck.street.foeName },
      lord: { foe: duelCheck.lord.foeSrc, name: duelCheck.lord.foeName },
      trial: trialDuel,
    },
    allDuelPortraitsLoaded: roster.files.length,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0090 角色立绘与对决同步检查通过");
} finally {
  await browser?.close();
  server.kill();
}
