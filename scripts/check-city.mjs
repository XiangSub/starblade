// 冒险模式自动检查：碰撞、巡逻、对话、四把钥匙、决战、倒下重来、切回竞技场。
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-city.mjs   （可选 SHOTS=目录 存截图）
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || "14733";
const server = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../", import.meta.url), env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const width = Number(process.env.WIDTH || 1600), height = width * 9 / 16;
  const page = await browser.newPage({ viewport: { width, height } }), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => m.type() === "error" && /frame failed|listener failed/.test(m.text()) && errors.push(m.text()));
  await page.addInitScript(() => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", '{"lesson":"done"}'); }); // 不走新手教学
  await page.goto(`http://127.0.0.1:${port}/`);
  // 伴侣机会自己打怪，关掉才能单独检查冒险流程
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.evaluate(() => { window.__STARBLADE_COMPANION__.update = () => {}; });
  await page.click("#btn-adventure");
  await page.waitForTimeout(500);
  const shot = async name => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  await shot("city-1-start");

  console.log(await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, { walkable, zoneAt } = await import("/src/world/city.js"), { SHRINES, KEYS, FOLK, THRONE } = await import("/src/world/city-data.js");
    const must = (ok, why) => { if (!ok) throw Error(why); }, step = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); };
    must(w && g.arenaW === 3600, "没有进入城市"); must(g.enemies.length > 12, `街上只有 ${g.enemies.length} 个敌人`); // 首领没轮到就不在街上，要打架的地方也先空着
    // 开着伴侣机在出生点站八秒，不该惊动任何人
    const pal = window.__STARBLADE_COMPANION__; delete pal.update; step(480); pal.update = () => {}; const woken = g.enemies.filter(e => e.alert); must(!woken.length, `站着不动就惊动了 ${woken.length} 个敌人`);
    // 乱走乱冲，任何时候都不能进楼或掉出地面
    g.player.invuln = 1e9; const keys = ["KeyW", "KeyA", "KeyS", "KeyD"]; let bad = 0, moved = 0, last = [g.player.x, g.player.y];
    for (let i = 0; i < 260; i++) { g.keys.clear(); g.keys.add(keys[Math.floor(Math.random() * 4)]); if (Math.random() < 0.6) g.keys.add(keys[Math.floor(Math.random() * 4)]); if (Math.random() < 0.4) g.buffers.dash = 0.14; g.player.invuln = 1e9; step(16); if (!walkable(g.player.x, g.player.y, g.player.r)) bad++; moved += Math.hypot(g.player.x - last[0], g.player.y - last[1]); last = [g.player.x, g.player.y]; }
    step(90); must(Math.hypot(g.camX - g.player.x, g.camY - g.player.y) < 260, `镜头没跟上主角，差 ${Math.round(Math.hypot(g.camX - g.player.x, g.camY - g.player.y))} 像素`);
    must(bad === 0, `有 ${bad} 次走进墙里`); must(moved > 6000, "几乎走不动"); g.keys.clear();
    // 空投的 EMP 只能影响附近，不能把整座城清空
    const far = g.enemies.filter(e => Math.hypot(e.x - g.player.x, e.y - g.player.y) > 760).map(e => [e, e.hp]); for (let i = 0; i < 3; i++) window.__STARBLADE_SUPPLY__._applyReward({ x: g.player.x, y: g.player.y, type: { id: "emp", name: "EMP", color: "#c084fc" } }); must(far.length && far.every(([e, hp]) => e.hp === hp && g.enemies.includes(e)), "EMP 打到了远处的敌人");
    for (const e of g.enemies) must(zoneAt(e.x, e.y), `${e.type} 掉出了地面`);
    // 每个存档点、钥匙点、人物都站得住
    for (const o of [...SHRINES, ...KEYS, ...w.map.gates, FOLK.luo, THRONE]) must(walkable(o.x, o.y, 15), `站不住：${o.id || o.name || o.to || "王座"}`);
    for (const [type, x, y, x2, y2] of w.map.patrols) must(walkable(x, y, 15) && walkable(x2, y2, 15), `${type} 的岗位站不住：${x},${y}`);
    return `走动 ${Math.round(moved)} 像素没有穿墙，${g.enemies.length} 个敌人都在地面上`;
  }));

  console.log(await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, { SHRINES, KEYS, FOLK, THRONE } = await import("/src/world/city-data.js"), p = g.player;
    const must = (ok, why) => { if (!ok) throw Error(why); }, step = n => { for (let i = 0; i < n; i++) g._stepPlaying(1 / 60); }, go = (x, y) => { p.x = x; p.y = y; p.vx = p.vy = 0; p.safeX = undefined; }, slay = list => { for (const e of [...list]) { e.hp = 0; g._killEnemy(e); } };
    w.gear.card.update = () => {}; // 得到遗物的卡会把时间停住等人选，这里没人去选
    // 主线的架都打完以后，那几处的巡逻也回来了
    const { stepIndex, STEP_IDS } = await import("/src/world/chapter-ids.js"); w.save.ch1Fights = [...STEP_IDS]; w.populate();
    // 巡逻：背后远处不会发现，走近才会
    const e = g.enemies.find(e => e.spec && !e.alert && e.hp === e.maxHp && e.type === "rusher" && Object.values(FOLK).every(o => Math.hypot(o.x - e.spec[1], o.y - e.spec[2]) > 400 && Math.hypot(o.x - e.spec[3], o.y - e.spec[4]) > 400)); /* 住民身边不会被发现，挑离他们远的 */ go(3300, 2100); step(30); const at = [e.x, e.y]; let far = 0; for (let i = 0; i < 420; i++) { step(1); far = Math.max(far, Math.hypot(e.x - at[0], e.y - at[1])); } must(!e.alert && far > 20, "没有在巡逻"); go(e.x + Math.cos(e.angle) * 90, e.y + Math.sin(e.angle) * 90); step(3); must(e.alert, "走到面前也没发现"); e.hp = 1; go(e.x > 1800 ? 260 : 3340, 2150); step(60 * 5); must(!e.alert && e.hp === e.maxHp && e.post.some(q => Math.hypot(q[0] - e.x, q[1] - e.y) < 320), "跟丢之后没有回到岗位");
    // 首领不会一路追到集市
    { const was = w.save.ch1Step; w.save.ch1Step = stepIndex("lord_forge"); w.enterLord("forge"); /* 轮到打它了 */ const lord = g.enemies.find(e => e.key?.id === "forge"); go(lord.x, lord.y + 150); step(280); w.save.ch1Step = was; must(lord.alert, "熔炉首领没有开打"); go(FOLK.luo.x, FOLK.luo.y + 60); lord.x = FOLK.luo.x + 480; lord.y = FOLK.luo.y; step(60 * 4); must(!lord.alert && Math.hypot(lord.x - lord.key.x, lord.y - lord.key.y) < 60, "熔炉首领追到集市不走"); }
    // 存档点、对话
    p.invuln = 1e9; const s = SHRINES.find(s => s.id === "market"); p.hp = 10; go(s.x, s.y); step(4); must(p.hp === p.maxHp && w.save.shrine === "market", "存档点没生效"); go(FOLK.luo.x, FOLK.luo.y + 60); step(60 * 16); must(w.save.met, "和阿洛说完话没有推进");
    // 四把钥匙（第一章走完，四个首领才会都在街上）
    w.save.ch1Done = true;
    for (const k of KEYS) { w.enterLord(k.id); const squad = g.enemies.filter(e => e.squad === k.id); slay(squad); const d = w.drops.find(d => d.id === k.id); must(d, `${k.name} 没有掉落`); go(d.x, d.y); step(4); must(w.save.keys.includes(k.id), `没捡到 ${k.name}`); }
    // 倒下：从存档点站起来，钥匙还在
    const lit = SHRINES.filter(o => w.save.visitedShrines.includes(o.id) || o.id === w.save.shrine), home = lit.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    p.invuln = 0; p.revivesLeft = 0; g.hitstop = 0; g.damagePlayer(99999, p.x + 10, p.y); must(g.mode === "playing", "倒下后不该结算"); step(60 * 8); must(p.hp === p.maxHp && Math.hypot(p.x - home.x, p.y - home.y) < 80 && w.save.keys.length === 4, "没有从最近的、点亮过的存档点站起来");
    // 不管拿了哪几道封印，下一站都要有路可走；总闸前按 G 不能弹出对话
    const { nextSealRoute } = await import("/src/world/guide.js"), { regions } = await import("/src/world/region.js");
    for (let bits = 0; bits < 2 ** regions.length; bits += 7) { const seals = regions.filter((_, i) => bits >> i & 1).map(r => r.id); if (seals.length > 7) continue; const r = nextSealRoute("city", seals); must(r && w.map.gates.some(k => k.to === r.via.id), `拿了 ${seals.join()} 之后没有指引`); for (const id of seals) { const from = nextSealRoute(id, seals), doors = regions.find(k => k.id === id).gates; must(from && doors.includes(from.via.id), `在 ${id} 拿到封印后没有下一站`); } }
    { const order = [], got = []; let at = "city"; while (got.length < 8) { const r = nextSealRoute(at, got); if (r.via.id === r.goal.id) { got.push(r.goal.id); order.push(r.goal.id); } at = r.via.id; } must(order.join() === regions.slice(0, 8).map(r => r.id).join(), `封印顺序不是由易到难：${order.join()}`); }
    // 箭头指的门碰到就进，其他门要按 G；刚走出来的门站在上面按 G 也能再进
    { const gate = id => w.map.gates.find(k => k.to === id), touch = id => { const k = gate(id); go(k.x, k.y + 200); step(2); go(k.x, k.y); step(2); }, pressG = () => window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyG", key: "g", bubbles: true })), had = w.save.ch1Done; w.save.seals = []; w.save.ch1Done = true;
      touch("clock"); must(!w.travel, "碰到钟楼的门就被带走了"); pressG(); must(w.travel?.to === "clock", "按 G 进不了钟楼"); w.travel = null;
      touch("metro"); must(w.travel?.to === "metro", "指引带去的门没有直接进"); w.travel = null;
      w.gateLock = true; go(gate("metro").x, gate("metro").y); step(3); must(!w.travel, "刚出来又被吸回去了"); pressG(); must(w.travel?.to === "metro", "站在门上按 G 没反应"); w.travel = null; w.gateLock = false; w.save.ch1Done = had; }
    { const old = w.save.forgeSwitch; w.save.forgeSwitch = false; go(2825, 488); step(2); window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyG", key: "g", bubbles: true })); step(2); must(!w.dialogue.open, "总闸前按 G 会弹出对话"); must(w.save.forgeSwitch, "总闸前按 G 没有拉闸"); w.save.forgeSwitch = old; }
    // 封印不够，王座不开；够了才开打
    p.invuln = 1e9; go(THRONE.x, THRONE.y + 60); step(4); must(!w.boss, "没有封印也能开王座"); w.save.seals = ["metro", "wreck", "garden", "park", "temple", "prison", "clock", "mirror"];
    step(4); must(w.boss, "巨像没有出现"); step(60 * 9); slay([w.boss]); step(4); must(w.save.done, "打败巨像后没有完成"); must(JSON.parse(localStorage.getItem("starblade_adventure_v1")).done, "没有存档");
    // 走进城门去地铁，再走回来
    const travel = o => { go(o.x + 130, o.y); step(4); p.invuln = 1e9; go(o.x, o.y); step(2); if (!w.travel) window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyG", key: "g", bubbles: true })); step(70); }; travel(w.map.gates.find(k => k.to === "metro")); must(w.map.id === "metro" && g.arenaW === 3520, `没有走到地铁 ${JSON.stringify({ 地图: w.map.id, 过门: w.travel, 锁: w.gateLock, 首领战: w.fighting, 倒下: w.down, 首领: g.enemies.filter(e => e.isBoss).map(e => [e.type, e.alert, Math.round(Math.hypot(e.x - p.x, e.y - p.y))]) })}`); go(w.map.start.x, w.map.start.y); w.gateLock = false; travel(w.map.gates.find(k => k.to === "city")); must(w.map.id === "city" && Math.hypot(p.x - 262, p.y - 1640) < 120, "没有回到城门口");
    return "城门来回、巡逻、存档点、对话、四把钥匙、倒下重来、决战、存档 OK";
  }));

  const fps = await page.evaluate(async () => { const g = window.__STARBLADE__; g.player.invuln = 1e9; g.player.x = 2230; g.player.y = 1720; let n = 0; const s = performance.now(); await new Promise(r => { const f = () => { n++; g.keys.clear(); g.keys.add(performance.now() - s < 1200 ? "KeyD" : "KeyA"); performance.now() - s < 2400 ? requestAnimationFrame(f) : r(); }; f(); }); g.keys.clear(); return n / 2.4; });
  console.log(`集市 ${width}x${height}`, fps.toFixed(1), "FPS"); assert.ok(fps > Number(process.env.MIN_FPS || 50), "帧率太低"); await shot("city-2-market"); // 并行跑多份时设 MIN_FPS=0
  if (process.env.SHOTS) for (const [n, x, y] of [["3-forge", 2825, 640], ["4-core", 1700, 600], ["5-ice", 720, 600], ["6-harbor", 960, 1715]]) { await page.evaluate(([x, y]) => { const g = window.__STARBLADE__; Object.assign(g.player, { x, y, safeX: undefined }); g.camX = x; g.camY = y; }, [x, y]); await page.waitForTimeout(700); await shot("city-" + n); }
  await page.keyboard.press("KeyM"); await page.waitForTimeout(150); await shot("city-7-map"); await page.keyboard.press("KeyM");

  console.log(await page.evaluate(() => { const g = window.__STARBLADE__; g.returnToTitle(); if (g.world || g.arenaW !== 1440) throw Error("回到标题后还留在城里"); g.startRun(false); for (let i = 0; i < 120; i++) g._stepPlaying(1 / 60); g._render(); if (!(g.player.x < 1440 && g.enemies.every(e => e.x < 1440))) throw Error("竞技场尺寸没有恢复"); return "切回裂渊试炼 OK"; }));
  assert.deepEqual(errors, []);
  console.log("冒险模式检查通过");
} finally { await browser?.close(); server.kill(); }
