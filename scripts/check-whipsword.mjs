// 游龙链刃：甩、反甩、前抽、绕身一圈，够得最远；刀尖那一截最疼，贴身没力；右键缠住人，缠着时怎么打都算刀尖，再按一次荡到背后；缠断正在出手的人算看破；隔着墙缠不到，离太远会绷断；链子画出来不断开
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-whipsword.mjs   SHOW=1 看数字
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 6, shrine: "harbor", ch1Fights: ["first_fight", "docks"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { characterStore } = await import("/src/characters.js"), { droneStore } = await import("/src/companion.js"), { TIP, LASH, whipOf } = await import("/src/content/whipsword.js");
    droneStore.equip("none"); characterStore.equip("yuki"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.fight.update = () => {}; w.streetEvents.update = () => {}; window.__STARBLADE_WEAPON_TINT__.add = () => {}; window.__STARBLADE_WEAPON_TINT__.reset();
    let log = [], cuts = [], counters = 0, right = 0; g.events.on("hit", ({ damage, cause }) => log.push({ damage, slash: !!cause?.slash })); g.events.on("slash", ({ attack, radius }) => cuts.push({ step: attack.step, heavy: attack.isHeavy, radius: Math.round(radius) })); g.events.on("parry", () => counters++); g.events.on("right", () => right++);
    const mouse = (b, down) => { if (b) { g.rmbDown = down; if (down) g.buffers.parry = 0.15; } else { g.lmbDown = g.mouseDown = down; if (down) g.buffers.slash = 0.14; } };
    const tick = (n = 1, keep) => { for (let i = 0; i < n; i++) { keep?.(); g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } };
    const foe = (x, more = {}) => Object.assign(createEnemy("rusher", x, 1720, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, armor: false, elite: false, knockImmune: true, guard: 1e9, hp: 1e6, maxHp: 1e6, angle: Math.PI }, more);
    const fresh = (...foes) => { mouse(0, false); mouse(1, false); g._clearInputs(); g._clearBullets(); g.barrels = []; g.enemies = foes; Object.assign(p, { x: 760, y: 1720, safeX: 760, safeY: 1720, vx: 0, vy: 0, hp: p.maxHp, invuln: 0, dashTimer: 0, glide: null, slashCd: 0, slashSwingTimer: 0, comboStep: 0, comboReset: 0, riposte: 0, aimAngle: 0, whip: null, guard: null, guards: null, spirit: null, critChance: 0 }); if (p.sheathe) Object.assign(p.sheathe, { phase: "drawn", stow: 0, firstDrawCd: 9 }); tick(30); log = []; cuts = []; counters = 0; right = 0; };
    const raise = (n = 14) => { mouse(1, true); tick(n); }, hurt = (x, y, dmg = 12) => { const hp = p.hp; p.invuln = 0; g.damagePlayer(dmg, x, y); return Math.round(hp - p.hp); }, tap = () => { mouse(0, true); tick(1); mouse(0, false); };
    g.selectWeapon("whipsword"); out.id = g.weapon.id;

    const W = () => whipOf(p), press = () => { mouse(1, true); tick(1); mouse(1, false); }, one = (x, step = 0) => { fresh(foe(x)); p.comboStep = step; p.comboReset = step ? 1 : 0; log = []; g._trySlash(); return log[0]?.damage ?? 0; };
    // 四段：按下就甩，第四下绕身一圈；前抽比甩得更远；背后只有绕身那下打得到
    fresh(foe(930)); tap(); out.now = cuts.length; for (let i = 0; i < 3; i++) { while (p.slashCd > 0.02) tick(1); tap(); tick(1); } out.steps = cuts.map(c => c.step); out.radius = cuts.map(c => c.radius); out.behind = [one(660, 0), one(660, 3)];
    // 同一下，贴身、中段、刀尖，一截比一截疼
    out.zone = [820, 863, 890].map(x => one(x)); out.reach = one(945);
    // 缠：远处的人缠住、慢下来；缠着的时候贴身打也算刀尖；再按一次荡到他背后，路上切一刀
    fresh(foe(980)); press(); tick(12); let [e] = g.enemies; out.tie = { tied: W().ties.length, right, damage: log[0]?.damage, chill: e.chillTimer > 0 }; e.x = 820; tick(1); log = []; p.slashCd = 0; p.comboStep = 0; p.comboReset = 0; g._trySlash(); out.tie.near = log[0]?.damage; e.x = 980; log = []; tick(20); press(); tick(20); out.swing = { x: Math.round(p.x - e.x), damage: log.at(-1)?.damage, free: W().ties.length === 0 };
    // 缠断出手算看破；没缠到人冷却短；隔着墙缠不到；人走远了绷断
    fresh(foe(960, { state: "windup", stateTimer: 0.6, windupAngle: Math.PI })); press(); out.break = counters; fresh(foe(960)); press(); const hitCd = W().readyAt - g.time; fresh(); press(); out.cool = { hit: +hitCd.toFixed(1), miss: +(W().readyAt - g.time).toFixed(1) };
    fresh(foe(960)); const solid = w.solid; w.solid = (x, y) => x > 860 && x < 880; press(); out.wall = W().ties.length; w.solid = solid; fresh(foe(960)); press(); [e] = g.enemies; e.x = 1500; tick(2); out.snap = W().ties.length;
    // 荡过去的落点站得住人
    fresh(); Object.assign(p, { x: w.map.start.x, y: w.map.start.y }); out.safe = [0, 1, 2, 3, 4, 5, 6, 7].every(k => { const a = k * Math.PI / 4, t = foe(p.x + Math.cos(a) * 120, { y: p.y + Math.sin(a) * 120 }); g.enemies = [t]; W().ties = [{ e: t, until: g.time + 2 }]; g.weapon.rightClick(g); for (let i = 0; i < 18; i++) g._stepPlaying(1 / 60); return w.map.walkable(p.x, p.y, 8); });
    // 画：每一帧的链子都是连着的，不会突然飞到别处
    const { lashPoints } = await import("/src/world/whip-chain.js"); let gap = 0, jump = 0, last = null; for (const swing of [{ from: -1.45, sweep: 2.9, radius: 102 }, { from: -1.9, sweep: 6.6, radius: 64 }, { straight: true, aim: 0, radius: 134 }]) { last = null; for (let k = 0; k <= 1.0001; k += 0.04) { const pts = lashPoints({ x: 0, y: 0 }, swing, k); for (let i = 1; i < pts.length; i++) gap = Math.max(gap, Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)); if (last) jump = Math.max(jump, ...pts.map((q, i) => Math.hypot(q.x - last[i].x, q.y - last[i].y))); last = pts; } } out.chain = [Math.round(gap), Math.round(jump)];
    g.selectWeapon("katana"); g.selectWeapon("whipsword"); fresh(foe(960)); press(); g.selectWeapon("katana"); out.stow = p.whip.ties.length; g.selectWeapon("whipsword");
    const spin = (id, x) => { g.selectWeapon(id); fresh(foe(x)); const hp = g.enemies[0].hp, t = g.time; while (g.time - t < 12) { p.x = 760; p.vx = 0; if (p.slashCd <= 0) tap(); else tick(1); } return Math.round((hp - g.enemies[0].hp) / 12); }; out.dps = { tip: spin("whipsword", 880), near: spin("whipsword", 815), katana: spin("katana", 838) }; g.selectWeapon("whipsword"); out.sharp = TIP.sharp; out.tieTime = LASH.tie; return out;
  });
  if (process.env.SHOW) console.log(JSON.stringify(r));
  assert.equal(r.id, "whipsword", "兵器没有登记"); assert.equal(r.now, 1, "按下没有马上甩"); assert.deepEqual(r.steps, [0, 1, 2, 3]); assert.ok(r.radius[2] > r.radius[0], "前抽该更远"); assert.ok(r.behind[0] === 0 && r.behind[1] > 0, `背后 ${r.behind}`);
  const [near, middle, tip] = r.zone; assert.ok(near < middle && middle < tip && tip > near * 2.5, `该越靠刀尖越疼 ${r.zone}`); assert.equal(r.reach, 0, "够得太远了");
  assert.ok(r.tie.tied === 1 && r.tie.right === 1 && r.tie.damage > 0 && r.tie.chill, JSON.stringify(r.tie)); assert.ok(r.tie.near > near * 2.5, `缠住了贴身打该算刀尖 ${r.tie.near} / ${near}`); assert.ok(r.swing.x > 20 && r.swing.damage > 40 && r.swing.free, `没荡到背后 ${JSON.stringify(r.swing)}`);
  assert.equal(r.break, 1, "缠断出手不算看破"); assert.ok(r.cool.hit > 1.5 && r.cool.miss < 1, JSON.stringify(r.cool)); assert.deepEqual([r.wall, r.snap, r.stow], [0, 0, 0], "隔墙缠到了，或者该断没断"); assert.ok(r.safe, "荡进楼里了"); assert.ok(r.chain[0] < 60 && r.chain[1] < 190, `链子断开或者跳了 ${r.chain}`);
  assert.ok(r.dps.tip >= r.dps.katana * 0.8 && r.dps.tip <= r.dps.katana * 1.12 && r.dps.near < r.dps.katana * 0.5, `按秒算 ${JSON.stringify(r.dps)}`);
  assert.deepEqual(errors, []); console.log(`ok 游龙链刃：贴身 ${near}、中段 ${middle}、刀尖 ${tip}；每秒用刀尖 ${r.dps.tip}、贴身 ${r.dps.near}，太刀 ${r.dps.katana}`);
} finally { await browser.close(); server.close(); }
