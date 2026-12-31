// 战后痕迹：刀痕、裂纹、焦痕、碎玻璃留在地上，冰霜会化；有总数上限；车和路灯会坏；只落在能走的地上，不挡人也不拖帧
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-battle-marks.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const SAVE = { introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"] };
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(80000);
  await page.addInitScript(save => localStorage.setItem("starblade_adventure_v1", JSON.stringify(save)), SAVE);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map);

  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, marks = g.marks, out = {};
    const { createEnemy } = await import("/src/enemies.js"), { MARKS } = await import("/src/battle-marks.js"), { droneStore } = await import("/src/companion.js");
    droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true;
    const step = seconds => { for (let i = 0; i < seconds * 60; i++) { g.hitstop = 0; p.invuln = 99; aim(); g._stepPlaying(1 / 60); } };
    const kinds = () => marks.list.map(m => m.kind);
    let look = 0; // 准星每帧按鼠标在屏幕上的位置重算，所以每走一步都重新摆
    const stand = (x, y, angle = 0) => { look = angle; Object.assign(p, { x, y, safeX: x, safeY: y, vx: 0, vy: 0 }); };
    const aim = () => { g.mouseX = g.viewW / 2 + (p.x + Math.cos(look) * 160 - g.camX) * g.camScale; g.mouseY = g.viewH / 2 + (p.y + Math.sin(look) * 160 - g.camY) * g.camScale; };
    const foe = (x, y, more = {}) => Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, hp: 1e6, maxHp: 1e6, knockImmune: true, ...more });
    const swing = heavy => { p.comboStep = heavy ? (g.weapon.comboLen || 3) - 1 : 0; p.comboReset = 1; p.slashCd = 0; g.buffers.slash = 0.14; step(0.1); step(0.5); };
    const fresh = () => { marks.wipe(); g.barrels.length = 0; g.enemies = []; g.bullets = []; stand(900, 1720); };

    fresh(); g.selectWeapon("katana"); g.enemies = [foe(980, 1720)];
    swing(false); out.light = kinds(); swing(true); out.blade = kinds();
    fresh(); swing(true); out.air = kinds();
    fresh(); g.selectWeapon("hammer"); swing(true); out.hammer = kinds();
    fresh(); g.enemies = [foe(980, 1720, { hp: 1 })]; g.damageEnemy(g.enemies[0], 50, false, 100, 0); out.kill = kinds();
    fresh(); g.selectWeapon("katana"); g.enemies = [foe(980, 1720), foe(1080, 1720)]; for (let i = 0; i < 8; i++) g.damageEnemy(g.enemies[i % 2], 5, false, 0, 0, false, false, { ult: true, angle: 0 }); out.ult = kinds();
    fresh(); w.strike(1000, 1720, 90, 0.05, 0, "#ff8a3d"); step(0.2); out.strike = kinds();
    fresh(); const br = { x: 1000, y: 1700, r: 16, hp: 1, maxHp: 1 }; g.barrels.push(br); g.detonateBarrel(br); out.barrel = kinds();
    step(40); out.stays = kinds();

    fresh(); marks.add("frost", 900, 1720, { size: 90 }); step(MARKS.melt / 2); out.melting = kinds(); step(MARKS.melt / 2 + 1); out.melted = kinds();

    fresh(); for (let i = 0; i < 400; i++) marks.add("slash", 460 + (i % 40) * 36, 1690 + Math.floor(i / 40) % 3 * 36, { size: 80 });
    out.many = marks.list.length; out.max = MARKS.max;
    const [ax, ay] = [marks.list[0], marks.list.at(-1)].map(m => marks.strength(m)); out.fades = [ax, ay];

    fresh(); out.off = [marks.add("crack", -400, -400, { size: 90 }), marks.list.length]; // 桥外面是半空，不能有裂纹

    // 路灯和汽车
    fresh(); g.selectWeapon("hammer"); const lamp = w.view.lamps.filter(l => w.map.walkable(l.x - 60, l.y, 20))[0];
    stand(lamp.x - 60, lamp.y); swing(true); out.lamp = [w.view.lamps.find(l => l.x === lamp.x && l.y === lamp.y).broken === true, kinds().includes("glass")];
    fresh(); const car = w.view.props.filter(o => o.kind === "car").at(-1), beside = () => stand(car.x + car.w / 2, car.y + car.d + 34, -Math.PI / 2); beside(); swing(true); out.car1 = w.view.props.find(o => o.x === car.x && o.y === car.y).dents; for (let i = 0; i < 3; i++) { beside(); swing(true); }
    out.car2 = w.view.props.find(o => o.x === car.x && o.y === car.y).dents; out.blocks = !w.map.walkable(car.x + car.w / 2, car.y + car.d / 2, 10);

    // 出城再回来还在；重新开始就干净
    fresh(); marks.add("crack", 900, 1720, { size: 90 }); w._load(w._mapOf("metro"), w._mapOf("metro").start); step(0.2); out.away = [w.map.id, marks.list.length]; w._load(w._mapOf("city"), { x: 900, y: 1720 }); step(0.2); out.back = [w.map.id, kinds()];
    g.events.emit("start", {}); out.reset = [marks.list.length, w.view.props.some(o => o.dents)];

    // 画痕迹要花多久：满屏都是，画 120 次取平均
    fresh(); for (let i = 0; i < 200; i++) marks.add(["slash", "crack", "scorch", "glass"][i % 4], 560 + (i % 17) * 44, 1690 + (i % 4) * 26, { size: 100, angle: i });
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true }); marks.draw(ctx); const t = performance.now(); for (let i = 0; i < 120; i++) marks.draw(ctx); out.cost = (performance.now() - t) / 120;
    return out;
  });

  assert.deepEqual(r.light, [], "轻砍就留痕，地上很快会乱"); assert.deepEqual(r.air, [], "砍空也留痕");
  assert.deepEqual(r.blade, ["slash"]); assert.deepEqual(r.hammer, ["crack"], "重锤砸地没有裂纹"); assert.ok(r.kill.length === 1, `击杀 ${r.kill}`);
  assert.deepEqual(r.ult, ["slash"], "大招同一瞬间打很多下，只该留一处");
  assert.deepEqual(r.strike, ["crack"], "首领砸地没有裂纹"); assert.ok(r.barrel.includes("scorch")); assert.deepEqual(r.stays, r.barrel, "焦痕自己没了");
  assert.deepEqual(r.melting, ["frost"]); assert.deepEqual(r.melted, [], "冰霜没有化掉");
  assert.ok(r.many <= r.max, `痕迹没有上限：${r.many}`); assert.ok(r.fades[0] < r.fades[1] * 0.4, `旧的没有慢慢淡掉：${r.fades}`);
  assert.deepEqual(r.off, [false, 0], "痕迹画到了桥外面");
  assert.deepEqual(r.lamp, [true, true], "路灯砸不坏"); assert.equal(r.car1, 1); assert.equal(r.car2, 2, "汽车的损坏分两级"); assert.ok(r.blocks, "汽车坏了就能穿过去");
  assert.deepEqual(r.away, ["metro", 0]); assert.deepEqual(r.back, ["city", ["crack"]], "回到原来的图，痕迹没了"); assert.deepEqual(r.reset, [0, false], "重新开始还带着上一局的痕迹");
  assert.ok(r.cost < 1.5, `画一次痕迹要 ${r.cost.toFixed(2)} 毫秒`);

  // 痕迹要压在人下面，也不能比人亮。亮度只比地面那一层，雨丝一直在动，比整张画面会比错
  const look = await page.evaluate(() => {
    const g = window.__STARBLADE__, p = g.player, marks = g.marks, view = g.world.view, cv = document.createElement("canvas"), c = cv.getContext("2d", { willReadFrequently: true }); cv.width = 1200; cv.height = 500;
    const lum = (d, i) => (d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722) / 255;
    const ground = () => { c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = "#000"; c.fillRect(0, 0, 1200, 500); c.translate(600 - 1000, 250 - 1720); view.below(c, g.time); return c.getImageData(0, 0, 1200, 500).data; };
    const chest = () => { g._render(); const s = g.camScale * (g.canvas.width / g.viewW), d = g.canvas.getContext("2d").getImageData(Math.round(g.canvas.width / 2 - 8 * s), Math.round(g.canvas.height / 2 - 20 * s), Math.round(16 * s), Math.round(14 * s)).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += lum(d, i); return sum / (d.length / 4); };
    marks.wipe(); g.enemies = []; g.bullets = []; Object.assign(p, { x: 1000, y: 1720 }); g.camX = 1000; g.camY = 1720;
    const hero = chest(), bare = ground(); // 先画一次，镜头到位了再取样
    for (let i = 0; i < 24; i++) marks.add(["slash", "crack", "scorch", "frost"][i % 4], 760 + (i % 8) * 60, 1680 + Math.floor(i / 8) * 40, { size: 110, angle: i });
    const placed = marks.list, tries = [0, 1, 2].map(turn => { // 花样是随机挑的，这里三种排法都量一遍，结果才每次一样
      marks.store.list = placed.map((m, i) => ({ ...m, look: (i + turn) % 3 })); const full = ground(), lit = []; let changed = 0;
      for (let i = 0; i < full.length; i += 4) { const now = lum(full, i), was = lum(bare, i); if (Math.abs(now - was) > 0.015) { changed++; if (now > was) lit.push(now); } }
      lit.sort((a, b) => a - b); return { changed, most: lit[Math.floor(lit.length * 0.99)], top: lit.at(-1) };
    });
    return { changed: Math.min(...tries.map(t => t.changed)), most: Math.max(...tries.map(t => t.most)), top: Math.max(...tries.map(t => t.top)), hero: Math.abs(chest() - hero) };
  });
  if (shots) await page.screenshot({ path: `${shots}/marks.png` });
  assert.ok(look.changed > 3000, `痕迹几乎看不见：${look.changed} 个点`); assert.ok(look.hero < 0.03, "痕迹盖到主角身上了");
  assert.ok(look.most <= 0.28 && look.top < 0.42, `痕迹太亮，会跟人抢：亮的部分 ${look.most.toFixed(2)}（地面规定 0.28），最亮一点 ${look.top.toFixed(2)}`);
  assert.deepEqual(errors, []);
  console.log(`ok 战后痕迹：满屏最多 ${r.max} 处，画一次 ${r.cost.toFixed(2)} 毫秒；亮的部分 ${look.most.toFixed(3)}，最亮一点 ${look.top.toFixed(3)}`);
} finally { await browser.close(); server.close(); }
