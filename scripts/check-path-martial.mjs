// 武极（第一种传承）：末击撞上正在出的招就截断、撞首领是拼刀；之后左键第一下直接是末击；放完大招补刀。十六把兵器乘三个角色都要成。
// 没转职的档一点都不变。试炼：钥匙齐了剑客才在街上，倒下马上重来，截断三次算过，存好再亮卡，Esc 里随时换
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-path-martial.mjs   ONLY=rules,trial 只跑一部分   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS, only = process.env.ONLY?.split(",");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
const SAVE = { introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Done: true, ch1Step: 16, bought: { x: 1 }, keys: ["harbor", "market", "forge", "ice"], shrine: "market", visitedShrines: ["harbor", "market"], clock: 9000, gearOwned: ["relic_none"] };

const enter = async save => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text()); }); page.setDefaultTimeout(80000);
  await page.addInitScript(data => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", JSON.stringify(data)); }, save);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, { createEnemy } = await import("/src/enemies.js"), { droneStore } = await import("/src/companion.js"), { BOW_DRAW_TIME } = await import("/src/content/bow.js"); droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true; w.streetEvents.update = () => {}; window.__STARBLADE_WEAPON_TINT__.add = () => {};
    const T = window.T = {
      tick: (n = 1, keep) => { for (let i = 0; i < n; i++) { keep?.(); g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } },
      left: down => { g.lmbDown = g.mouseDown = down; if (down) { g.buffers.slash = 0.14; if (g.weapon.chargePrimary) g.weapon.onPrimaryDown?.(g); } else if (g.weapon.chargePrimary) g.weapon.onPrimaryUp?.(g); },
      foe: (x, more = {}) => Object.assign(createEnemy("rusher", x, 1720, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, armor: false, elite: false, knockImmune: true, hp: 1e6, maxHp: 1e6, angle: Math.PI }, more),
      fresh: (...foes) => { T.left(false); g._clearInputs(); g._clearBullets(); g.barrels = []; g.enemies = foes; g.slowMoTimer = 0; g.timeScale = 1; Object.assign(p, { x: 760, y: 1720, safeX: 760, safeY: 1720, vx: 0, vy: 0, hp: p.maxHp, invuln: 0, dashTimer: 0, glide: null, slashCd: 0, comboStep: 0, comboReset: 0, riposte: 0, aimAngle: 0, spirit: null, martial: null, primeUntil: undefined, guns: null, swordArray: null, bowState: null, chainsawState: null, sawRev: null, ult: null }); if (p.sheathe) Object.assign(p.sheathe, { phase: "drawn", stow: 0, firstDrawCd: 9 }); T.tick(20); },
      // 用这把兵器打一下末击
      finish: () => {
        const id = g.weapon.id;
        if (id === "bow") { T.left(true); let n = 0; while (p.bowState.drawTime < BOW_DRAW_TIME + 0.02 && n++ < 90) T.tick(1); T.left(false); T.tick(20); return; }
        if (id === "chainsaw") { p.chainsawState.grindTime = 2.7; T.left(true); T.tick(14); T.left(false); return; }
        if (id === "pistols") p.guns.ammo = 1;
        if (id === "flyswords") p.swordArray.swords.slice(1).forEach(o => { o.state = "stuck"; });
        p.comboStep = (g.weapon.comboLen || 3) - 1; p.comboReset = 1; T.tick(1); p.comboStep = (g.weapon.comboLen || 3) - 1; p.slashCd = 0; g._trySlash(); T.tick(20);
      },
      // 接着点一下左键，是不是末击
      next: () => {
        const id = g.weapon.id, heavy = []; const offs = [g.events.on("slash", ({ attack }) => heavy.push(attack.isHeavy)), g.events.on("bow:perfect", () => heavy.push(true))];
        for (let i = 0; i < 70 && (id === "pistols" ? p.guns.reload > 0 : id === "flyswords" && !p.swordArray.swords.some(o => o.state === "ready")); i++) { if (id === "flyswords") g.buffers.slash = 0.14; T.tick(1); } // 先装好弹、收回剑
        p.slashCd = 0; T.left(true); T.tick(id === "chainsaw" ? 6 : 2); if (id === "chainsaw") heavy.push(p.chainsawState.heatMult >= 2.7); T.left(false); T.tick(3); offs.forEach(off => off?.()); return heavy[0] ?? null;
      },
    };
  });
  return page;
};
const shot = async (page, name) => { if (!shots) return; await page.evaluate(() => { const g = window.__STARBLADE__; g._syncHud(); g._render(); }); await page.screenshot({ path: `${shots}/${name}.png` }); };

const CHECKS = {
  async rules() {
    const page = await enter({ ...SAVE, gear: { path: "martial" }, gearOwned: ["relic_none", "path_martial"] });
    const r = await page.evaluate(async () => {
      const g = window.__STARBLADE__, w = g.world, p = g.player, T = window.T, { WEAPONS } = await import("/src/weapons.js"), { characterStore } = await import("/src/characters.js"), ids = WEAPONS.map(o => o.id), out = { ids, foes: {}, lords: {}, off: {} };
      let clashes = 0; g.events.on("path:clash", () => clashes++);
      for (const id of ids) { g.selectWeapon(id); const at = id === "bow" || id === "pistols" || id === "flyswords" ? 880 : 835, spot = () => T.foe(at, { state: "windup", stateTimer: 5 });
        for (const hero of ["kage", "shura", "yuki"]) { characterStore.equip(hero); const e = spot(); T.fresh(e); clashes = 0; const n = g.stats.parries; T.finish(); const cut = [clashes, g.stats.parries - n, e.stunTimer > 0.5]; out.foes[`${id} ${hero}`] = [...cut, T.next()]; }
        // 首领：架势掉一点、不破防、这一下自己不受伤
        const boss = T.foe(at, { isBoss: true, state: "windup", stateTimer: 5, staggerTimer: 0 }); T.fresh(boss); clashes = 0; T.finish(); out.lords[id] = [clashes, boss.staggerTimer > 0, boss.state];
        // 没走这条路：什么都不发生
        w.save.gear.path = null; const e = spot(); T.fresh(e); clashes = 0; const n = g.stats.parries; T.finish(); out.off[id] = [clashes, g.stats.parries - n]; w.save.gear.path = "martial"; }
      // 两秒一次；同一刀扫到两个都截，回报一次；没在出手的不算
      g.selectWeapon("katana"); characterStore.equip("kage"); const a = T.foe(835, { state: "windup", stateTimer: 9 }), b = T.foe(840, { y: 1750, state: "windup", stateTimer: 9 }); T.fresh(a, b); clashes = 0; let n = g.stats.parries; T.finish(); out.both = [clashes, g.stats.parries - n, a.stunTimer > 0.5 && b.stunTimer > 0.5]; Object.assign(a, { state: "windup", stateTimer: 9, stunTimer: 0 }); T.finish(); out.soon = clashes; T.tick(120); Object.assign(a, { state: "windup", stateTimer: 9, stunTimer: 0 }); T.finish(); out.later = clashes; T.fresh(T.foe(835)); clashes = 0; T.finish(); out.idle = clashes;
      // 1.5 秒不用就没了；看破也给
      T.fresh(T.foe(835)); g.events.emit("parry", { player: p, enemies: [], bullets: [] }); T.tick(30); out.parry = T.next(); g.events.emit("parry", { player: p, enemies: [], bullets: [] }); T.tick(100); p.comboReset = 0; out.faded = T.next();
      // 大招以后六秒内看破一次补一刀，补的那刀自己不再接
      const e = T.foe(835); T.fresh(e); g.events.emit("ult", { player: p }); T.tick(2); let hits = 0; const off = g.events.on("hit", ({ cause }) => { if (cause?.phantom) hits++; }); g.events.emit("parry", { player: p, enemies: [e], bullets: [] }); T.tick(30); out.echo = hits; T.tick(360); g.events.emit("parry", { player: p, enemies: [e], bullets: [] }); T.tick(30); out.echoOver = hits; off?.();
      g.trial = { on: true }; T.fresh(T.foe(835, { state: "windup", stateTimer: 5 })); clashes = 0; T.finish(); out.trial = clashes; g.trial = null; return out;
    });
    const list = o => JSON.stringify(Object.entries(o));
    assert.equal(r.ids.length, 16, `兵器 ${r.ids}`);
    assert.deepEqual(Object.entries(r.foes).filter(([, v]) => !(v[0] === 1 && v[1] === 1 && v[2] && v[3] === true)).map(o => o.flat().join(" ")), [], "这些兵器的末击没截断，或下一刀不是末击");
    assert.deepEqual(Object.entries(r.lords).filter(([, v]) => !(v[0] === 1 && !v[1])), [], "撞首领该是拼刀，不该破防");
    assert.deepEqual(Object.entries(r.off).filter(([, v]) => v[0] || v[1]), [], "没走武极也截断了");
    assert.deepEqual(r.both, [2, 1, true], `两个一起截 ${list(r.both)}`); assert.equal(r.soon, 2, "两秒内又截了一次"); assert.equal(r.later, 3); assert.equal(r.idle, 0); assert.equal(r.parry, true); assert.equal(r.faded, false); assert.equal(r.echo, 1); assert.equal(r.echoOver, 1, "六秒以后不该再补刀"); assert.equal(r.trial, 0, "每日试炼里不该生效");
    await page.context().close();
  },
  async trial() {
    // 钥匙没齐：街上没有他
    const early = await enter({ ...SAVE, keys: ["harbor", "market", "forge"] }); assert.equal(await early.evaluate(() => { const w = window.__STARBLADE__.world; return [!!w.pathTrial.waiting, !!w.pathTrial.spot].join(); }), "false,false"); await early.context().close();
    const page = await enter(SAVE);
    const before = await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world, p = g.player, T = window.T, { x, y } = w.pathTrial.spot; window.toasts = []; const say = g.ui.showToast.bind(g.ui); g.ui.showToast = (...a) => { window.toasts.push(a[0]); return say(...a); }; g.enemies = g.enemies.filter(e => Math.hypot(e.x - x, e.y - y) > 700); Object.assign(p, { x: x - 70, y: y + 4, safeX: undefined }); g.camX = p.x; g.camY = p.y; for (let i = 0; i < 30; i++) { T.tick(1); g._render(); } return { near: w.pathTrial.isNear, tip: w.save.tips?.path, optional: w.guide.objective?.optional, toasts: window.toasts }; });
    assert.ok(before.near); assert.equal(before.tip, 1); assert.match(before.optional, /街头剑客/); assert.equal(before.toasts.filter(t => /剑客/.test(t)).length, 0, "进城时说过一次，不该再说");  await shot(page, "试炼-等着");
    await page.keyboard.press("KeyG"); await page.waitForSelector("#relic-card"); await shot(page, "试炼-问话"); await page.waitForTimeout(400); await page.click("#relic-keep"); assert.equal(await page.evaluate(() => window.__STARBLADE__.world.pathTrial.running), false);
    await page.keyboard.press("KeyG"); await page.waitForTimeout(400); await page.click("#relic-wear");
    const fight = await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world, p = g.player, T = window.T, t = w.pathTrial, out = { running: t.running, lent: t.lent, apart: Math.round(Math.hypot(p.x - t.foe.x, p.y - t.foe.y)), goal: w.guide.buildObjective().title, falls: w.save.falls };
      for (let i = 0; i < 70; i++) { T.tick(1); g._render(); } out.alone = g.enemies.filter(e => Math.hypot(e.x - p.x, e.y - p.y) < 420).length;
      // 倒下：马上重来，不回存档点、不算倒下、两边回满
      t.cuts = 2; t.foe.hp = 5; p.invuln = 0; g.damagePlayer(99999, t.foe.x, t.foe.y); T.tick(2); out.again = [w.down, w.save.falls - out.falls, p.hp === p.maxHp, t.cuts, t.foe.hp > 100, t.running]; return out;
    });
    assert.ok(fight.running && fight.lent === "martial" && fight.apart > 120, JSON.stringify(fight)); assert.equal(fight.goal, "撞断他的刀"); assert.equal(fight.alone, 1, "旁边还有别的敌人"); assert.deepEqual(fight.again, [0, 0, true, 0, true, true], `倒下 ${fight.again}`); await shot(page, "试炼-开打");
    // 走远了：收场，他回原地
    const away = await page.evaluate(() => { const g = window.__STARBLADE__, w = g.world, T = window.T, p = g.player, at = [p.x, p.y]; Object.assign(p, { x: 2100, y: 1720, safeX: undefined }); T.tick(2); const r = [w.pathTrial.running, w.pathTrial.lent, !!w.pathTrial.waiting]; [p.x, p.y] = at; p.safeX = undefined; g.enemies = []; T.tick(2); return r; }); assert.deepEqual(away, [false, null, true]);
    await page.evaluate(() => { const { spot } = window.__STARBLADE__.world.pathTrial, p = window.__STARBLADE__.player; Object.assign(p, { x: spot.x - 70, y: spot.y, safeX: undefined }); window.T.tick(3); }); await page.keyboard.press("KeyG"); await page.waitForTimeout(400); await page.click("#relic-wear");
    // 真的用末击截断三次
    const won = await page.evaluate(() => {
      const g = window.__STARBLADE__, w = g.world, p = g.player, T = window.T, t = w.pathTrial, seen = [], foe = t.foe; foe.hp = foe.maxHp = 1e6;
      for (let i = 0; i < 3; i++) { T.tick(126); Object.assign(foe, { x: p.x + 80, y: p.y, vx: 0, vy: 0, state: "windup", stateTimer: 3, stunTimer: 0 }); p.invuln = 9; p.comboStep = 2; p.comboReset = 1; p.slashCd = 0; p.aimAngle = 0; g.mouseX = g.viewW - 20; g._trySlash(); seen.push(t.cuts); T.tick(1); }
      return { seen, owned: w.save.gearOwned.includes("path_martial"), stored: JSON.parse(localStorage.getItem("starblade_adventure_v1")).gearOwned.includes("path_martial"), path: w.save.gear?.path ?? null, foes: g.enemies.includes(foe), card: !!document.getElementById("relic-card") };
    });
    assert.deepEqual(won.seen, [1, 2, 3]); assert.ok(won.owned && won.stored, "还没存好就亮了卡"); assert.equal(won.path, null); assert.ok(!won.foes && won.card); await shot(page, "试炼-学会"); await page.waitForTimeout(400); await page.click("#relic-wear");
    assert.deepEqual(await page.evaluate(() => { const w = window.__STARBLADE__.world; return [w.save.gear.path, !!w.pathTrial.waiting, w.pathTrial.lent]; }), ["martial", false, null]);
    // Esc 里换：关掉、再打开；重开游戏还在
    await page.evaluate(() => { const g = window.__STARBLADE__; g.enemies = []; window.T.tick(5); }); await page.keyboard.press("Escape"); await page.waitForSelector('#pause-gear [data-slot="path"]'); await shot(page, "试炼-身上带着"); await page.click('[data-path="none"]'); assert.equal(await page.evaluate(() => window.__STARBLADE__.world.save.gear.path), null); await page.click('[data-path="martial"]'); await page.evaluate(() => window.__STARBLADE__.world._persist());
    await page.reload(); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map); assert.deepEqual(await page.evaluate(() => { const { save, pathTrial } = window.__STARBLADE__.world; return [save.gear.path, save.gearOwned.filter(id => id === "path_martial").length, !!pathTrial.waiting]; }), ["martial", 1, false]); await page.context().close();
  },
};
try {
  const wanted = Object.entries(CHECKS).filter(([name]) => !only || only.includes(name)), results = await Promise.allSettled(wanted.map(([, run]) => run()));
  const bad = results.flatMap((o, i) => (o.status === "rejected" ? [`${wanted[i][0]}：${o.reason.message}`] : [])); assert.deepEqual(bad, []); assert.deepEqual(errors, [], "页面报错");
  console.log("武极通过：十六把兵器乘三个角色的末击都能截断，撞首领只拼刀；下一刀直接是末击；大招后补刀；试炼倒下马上重来，学会了随时能换");
} finally { await browser.close(); server.close(); }
