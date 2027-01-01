// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-lord-parts.mjs
// 首领的部位：站哪边打哪边、打坏就真的换招、换上来的招走得开、血量不变、招数不变少、坏了一眼看得出、脱战长好。
// LORD_PARTS 里每个首领都跑同一套规则。ONLY=lord_harbor 只跑一个，SHOTS=目录 可留图。
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { createStaticServer } from "../server.mjs";
import { LORD_PARTS } from "../src/content/lord-parts.js";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const ids = Object.keys(LORD_PARTS).filter(id => !process.env.ONLY || process.env.ONLY === id);
const MAX_TALL = 170; // docs/ART_DIRECTION.md：首领高 130–170
for (const id of ["lord_harbor", "lord_market", "lord_forge"]) assert(LORD_PARTS[id], id + " 还没有部位表"); // 第一章三个首领都要能打坏部位
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;

// 三段都要用的场子：把首领摆在雨港的空地上，人站在他旁边、上面或下面
async function setup() {
  const { lords } = await import("/src/content/lords.js"), { partsOf, swapPhases } = await import("/src/content/lord-parts.js");
  const { createEnemy } = await import("/src/enemies.js"), { getDifficulty } = await import("/src/weapons.js");
  const g = window.__STARBLADE__, p = g.player, w = g.world, X = 755, Y = 1720, AT = { flank: [150, 0], above: [0, -150], below: [0, 150] };
  g._loop = () => {}; w.skipAreaEntry(); g.difficulty = getDifficulty("normal"); g.barrels = []; g.duelIntro?.hide(); window.__STARBLADE_COMPANION__.update = () => {};
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const stand = (side, far = 150) => Object.assign(p, { x: X + AT[side][0] / 150 * far, y: Y + AT[side][1] / 150 * far, vx: 0, vy: 0, hp: p.maxHp, invuln: 9, dashTimer: 0 });
  const make = id => {
    g.vfx.clearArena(); g.hitstop = 0; w.strikes.length = 0; g.bullets.length = 0;
    const e = createEnemy(id, X, Y, 1); Object.assign(e, { alert: true, stateTimer: 9 }); g.enemies = [e]; g.camX = X; g.camY = Y; return e;
  };
  const step = e => { g.events.emit("step", { dt: 1 / 60, realDt: 1 / 60 }); return e; };
  // 这里只看部位，破防那套先按住
  const smash = (e, side) => { const rest = e.staggerTimer || 0, part = partsOf(e.type).find(o => o.side === side); stand(side); for (let i = 0; i < 40 && !(e.brokenParts || []).includes(part.id); i++) { g.events.emit("hit", { enemy: e, damage: e.maxHp * 0.03 }); e.staggerTimer = rest; step(e); } return part; };
  const combos = id => Array.from({ length: 1 << partsOf(id).length }, (_, bits) => partsOf(id).filter((_, i) => bits >> i & 1));
  window.T = { g, p, w, X, Y, AT, check, stand, make, step, smash, combos, partsOf, swapPhases, wholeOf: id => lords.find(o => o.id === id) };
}

// 规则：换招表、打哪边记哪边、打坏的那一刻、每一招走得完、长好
async function rules(id) {
  const { g, p, w, X, Y, AT, check, stand, make, step, smash, combos, partsOf, swapPhases, wholeOf } = window.T;
  const { PART_RULE, swapTech } = await import("/src/content/lord-parts.js"), { createEnemy, updateEnemyAI } = await import("/src/enemies.js"), { getDifficulty, WEAPONS } = await import("/src/weapons.js");
  const dt = 1 / 60, parts = partsOf(id), sides = parts.map(o => o.side), whole = wholeOf(id), { phases } = whole;
  check(whole, id + " 不是首领"); check(parts.length >= 2 && parts.length <= 3, id + " 要有两三个部位"); check(new Set(sides).size === parts.length, id + " 两个部位挤在一边");
  check(parts.every(o => o.name.length <= 3 && o.gone.includes(o.name)), id + " 部位名字太长，或者坏了没报是哪个");

  // 1. 全部损坏组合 × 三个阶段：招数一个不少，靠坏部位出的招不再出现，每一招都走得完
  let tables = 0; const seen = new Set(), wanted = new Set();
  for (const broken of combos(id)) {
    const e = make(id); for (const part of broken) smash(e, part.side);
    const next = swapPhases(id, phases, broken.map(o => o.id)), names = broken.map(o => o.name).join("、") || "没坏";
    check(JSON.stringify(e.def?.phases ?? phases) === JSON.stringify(next), `${names} 以后没换上新招式表`);
    for (const [i, list] of next.entries()) {
      check(list.length === phases[i].length && list.length > 0, `坏了 ${names} 第 ${i + 1} 阶段招数变了`);
      for (const part of broken) for (const gone of Object.keys(part.swap)) check(!list.includes(gone), `坏了 ${part.name}，第 ${i + 1} 阶段还会 ${gone}`);
      if (broken.length) for (const move of list) wanted.add(move);
      Object.assign(e, { hp: e.maxHp * [0.9, 0.5, 0.2][i], phase: i + 1, turnIdx: 0, state: "idle", stateTimer: 0 }); stand("flank");
      let idle = 0;
      for (let n = 0; n < 60 * 40 && e.turnIdx <= list.length; n++) {
        p.hp = p.maxHp; p.invuln = 9; updateEnemyAI(e, dt, g); if (broken.length && e.state !== "idle") seen.add(e.move);
        idle = e.state === "idle" ? idle + dt : 0; check(idle < 4, `坏了 ${names} 第 ${i + 1} 阶段发呆了 ${idle.toFixed(1)} 秒`);
        check(Number.isFinite(e.x + e.y + e.vx + e.vy), "坐标坏了"); g.bullets.length = 0; w.strikes.length = 0; g.enemies = [e];
      }
      check(e.turnIdx > list.length, `坏了 ${names} 第 ${i + 1} 阶段卡在 ${e.move}`);
      tables++;
    }
  }
  for (const move of wanted) check(seen.has(move), "没见他真的用出 " + move);
  for (const part of parts) check(Object.keys(part.swap).some(move => phases[0].includes(move)) || phases.flat().filter(move => part.swap[move]).length >= 2, `打坏${part.name}几乎看不出换招`);

  // 2. 每样兵器在三个位置真打：记到对的部位上，血照掉
  let swings = 0;
  const mouse = type => { const e = new MouseEvent(type, { button: 0, bubbles: true, clientX: g.mouseX, clientY: g.mouseY }); (type === "mousedown" ? g.canvas : window).dispatchEvent(e); };
  for (const { id: weapon } of WEAPONS) for (const part of parts) {
    const { side } = part;
    g.selectWeapon(weapon); const e = make(id), hp = e.hp, press = { bow: 0.75, greatsword: 1.1 }[weapon] || 9; let held = 0, down = false;
    for (let t = 0; t < 5 && e.hp === hp; t += dt) {
      stand(side); Object.assign(p, { x: X + AT[side][0] * 0.72, y: Y + AT[side][1] * 0.72 }); Object.assign(e, { x: X, y: Y, vx: 0, vy: 0, state: "idle", stateTimer: 9, staggerTimer: 0 }); g.enemies = [e];
      g.mouseX = (X - g.camX) * g.camScale + g.viewW / 2; g.mouseY = (Y - g.camY) * g.camScale + g.viewH / 2;
      const want = held < press; if (want !== down) { mouse(want ? "mousedown" : "mouseup"); down = want; } held = held > press + 0.15 ? 0 : held + dt;
      g._stepPlaying(dt);
    }
    mouse("mouseup");
    const got = Object.keys(e.parts || {});
    check(e.hp < hp, `${weapon} 站在 ${side} 打不到他`);
    check(got.length === 1 && got[0] === part.id, `${weapon} 站在 ${side}，记到了 ${got}`);
    swings++;
  }
  g.selectWeapon("katana"); g.keys.clear(); g.enemies = []; for (let i = 0; i < 180; i++) g._stepPlaying(dt); // 还在飞的矛、箭先落地，别算到后面头上

  // 3. 一击再重也打不坏一个部位；血量只由伤害决定
  const one = make(id); stand(sides[0]); g.events.emit("hit", { enemy: one, damage: one.maxHp * 0.9 }); step(one);
  check(!one.brokenParts, "一击就打坏了部位");
  check(one.hp === one.maxHp, `记部位的时候动了血量，少了 ${one.maxHp - one.hp}`);

  // 4. 每一种打坏顺序都能全打坏，停手的时间对，结果和先后无关
  const orders = sides.reduce(list => list.flatMap(done => sides.filter(s => !done.includes(s)).map(s => [...done, s])), [[]]), ends = new Set();
  for (const order of orders) {
    const e = make(id);
    for (const side of order) {
      const before = e.hp, part = smash(e, side);
      check(e.brokenParts.at(-1) === part.id, `${order} 没打坏 ${part.name}`);
      check(e.hp === before, "打坏部位扣了血");
      check(e.state === "idle" && Math.abs(e.stateTimer - PART_RULE.stop) < 1e-6, `${part.name} 打坏时没停手 ${e.state} ${e.stateTimer} ${e.staggerTimer}`);
      g.events.emit("hit", { enemy: e, damage: 50 }); step(e);
      check(e.brokenParts.filter(o => o === part.id).length === 1, `${part.name} 坏了两次`);
    }
    ends.add(JSON.stringify(e.def.phases));
  }
  check(ends.size === 1, "打坏的先后不同，最后的招式也不同");

  // 5. 半空中打坏：落地才算，不会停在墙里
  const air = make(id); stand(sides[0]); Object.assign(air, { state: "act", move: "slam", stateTimer: 0.5, lift: 0.7 });
  for (let i = 0; i < 12; i++) g.events.emit("hit", { enemy: air, damage: air.maxHp * 0.03 }); step(air);
  check(!air.brokenParts && air.state === "act", "半空中被打停了"); Object.assign(air, { state: "idle", stateTimer: 1, lift: 0 }); step(air);
  check(air.brokenParts?.[0] === parts[0].id, "落地以后没补上");
  // 6. 破防里打坏：不再叠一次停顿
  const down = make(id); smash(down, sides[0]); down.staggerTimer = 2; down.stateTimer = 5; smash(down, sides[1]); check(down.stateTimer === 5 && down.staggerTimer === 2, "破防时又叠了一次停顿");
  // 7. 走开脱战：血满了，部位也长好，招式恢复
  down.staggerTimer = 0; down.alert = false; down.hp = down.maxHp; step(down);
  check(!down.brokenParts && !down.parts && down.def.phases === phases, "脱战以后部位没长好");
  // 8. 没有部位的首领、分身、小怪都不受影响
  const other = createEnemy("lord_ice", X, Y, 1); g.enemies = [other]; g.events.emit("hit", { enemy: other, damage: 9 }); step(other); check(!other.parts, "别的首领也记了部位");
  // 9. 变阶段时：叫不来帮手的部位坏了，就真的谁也不来
  for (const part of parts.filter(o => o.alone)) for (const broken of [false, true]) {
    const e = make(id); if (broken) smash(e, part.side); stand("flank"); Object.assign(e, { hp: e.maxHp * 0.6, state: "idle", stateTimer: 9 }); updateEnemyAI(e, dt, g);
    const came = g.enemies.filter(o => o.caller === e.id).length; check(e.phase === 2 && (broken ? came === 0 : came > 0), `${part.name}${broken ? "坏了" : "好着"}，变阶段来了 ${came} 个帮手`);
  }
  // 10. 高难度全坏了：绝技里也不再用坏掉的部位
  g.difficulty = getDifficulty("shura"); const last = make(id); for (const s of sides) smash(last, s); Object.assign(last, { hp: last.maxHp * 0.14, phase: 3, state: "idle", stateTimer: 0, turnIdx: 1 }); stand("flank"); updateEnemyAI(last, dt, g);
  check(last.technique?.moves.length === 3, "全坏了就不会绝技了");
  for (const part of parts) for (const gone of Object.keys(part.tech || {})) check(!last.technique.moves.includes(gone) && swapTech(id, gone, [part.id]) !== gone, `${part.name}坏了，绝技还在用 ${gone}`);
  g.difficulty = getDifficulty("normal");
  return { 招式表: tables, 出手: swings, 顺序: orders.length, 换上来: [...new Set(parts.flatMap(o => Object.values(o.swap)))].join(" ") };
}

// 换上来的每一招：看到以后 0.3 秒才起步，只走不冲刺，三个阶段都有一条路一下不挨；瘫着的时候蹭到他不算撞
function dodge(id) {
  const { g, p, w, X, Y, check, make, stand, partsOf, wholeOf, combos, swapPhases } = window.T, dt = 1 / 60, REACT = 18, out = {};
  const WAYS = [[], ["KeyW"], ["KeyS"], ["KeyD"], ["KeyA"], ["KeyW", "KeyD"], ["KeyS", "KeyD"], ["KeyW", "KeyA"], ["KeyS", "KeyA"]], FAR = [60, 110, 190];
  const run = (move, phase, far, keys, len) => {
    const e = make(id), lists = [1, 2, 3].map(() => [move]); stand("flank", far); const from = { x: p.x, y: p.y };
    Object.assign(e, { def: { ...wholeOf(id), phases: lists }, hp: e.maxHp * [0.9, 0.5, 0.2][phase - 1], phase, turnIdx: 0, state: "idle", stateTimer: 0 }); p.invuln = 0; g.keys.clear();
    let shown = 0, slumped = 0;
    for (let n = 0; n < 60 * 8; n++) {
      shown = shown || w.strikes.length || g.bullets.length || e.state === "windup" || (move === "cross" && e.state === "cast") ? shown + 1 : 0; // 冲锋和激光蓄力时就画了线
      if (shown > REACT) for (const key of keys) (Math.hypot(p.x - from.x, p.y - from.y) < len ? g.keys.add(key) : g.keys.delete(key));
      g._stepPlaying(dt); if (e.state === "act" && e.slump) slumped += dt;
      if (p.hp < p.maxHp) return null;
      if (e.turnIdx > 0 && e.state === "idle" && !w.strikes.length) return { slumped };
    }
    throw Error(`${move} 八秒还没打完`);
  };
  const fresh = new Set(partsOf(id).flatMap(o => Object.values(o.swap))), tables = combos(id).map(broken => swapPhases(id, wholeOf(id).phases, broken.map(o => o.id)));
  for (let phase = 1; phase <= 3; phase++) for (const move of new Set(tables.flatMap(t => t[phase - 1]).filter(m => fresh.has(m)))) for (const far of [150, 240]) {
    let tries = 0, safe = null;
    for (const len of FAR) for (const keys of WAYS) if (!safe && (len === FAR[0] || keys.length)) { tries++; safe = run(move, phase, far, keys, len); }
    g.keys.clear(); check(safe, `${move} 第 ${phase} 阶段站在 ${far} 外，怎么走都会挨打`);
    if (["trip", "coins", "leak"].includes(move)) check(safe.slumped > 0.6, `${move} 打完只空了 ${safe.slumped.toFixed(2)} 秒`);
    out[move] = Math.max(out[move] || 0, tries);
  }
  // 瘫着、摔倒的时候贴上去，只算蹭到
  const e = make(id); let hurt = 0; const real = g.damagePlayer; g.damagePlayer = n => { hurt = Math.max(hurt, n); };
  Object.assign(e, { state: "act", move: "leak", slump: true, stateTimer: 0.5 }); Object.assign(p, { x: X + 20, y: Y, invuln: 0 }); g._stepPlaying(dt); g.damagePlayer = real;
  check(hurt > 0 && hurt <= 10, `他瘫着的时候碰一下掉 ${hurt} 血`);
  return out;
}

// 样子：每个部位坏了，框里要变一大块；不管坏几个，总高都不超过规定
async function look(id) {
  const { check, combos, partsOf, wholeOf } = window.T, { drawLordArt } = await import("/src/content/lord-art.js"), { createEnemy } = await import("/src/enemies.js");
  const S = 440, c = Object.assign(document.createElement("canvas"), { width: S, height: S }), pen = c.getContext("2d", { willReadFrequently: true }), base = { ...createEnemy(id, 0, 0, 1), angle: 0, state: "idle" };
  const paint = (broken, t, more) => { pen.clearRect(0, 0, S, S); pen.save(); pen.translate(S / 2, S / 2); drawLordArt(pen, { ...base, brokenParts: broken, ...more }, t, false, wholeOf(id)); pen.restore(); return pen.getImageData(0, 0, S, S).data; };
  let tall = 0, when = ""; const changed = {};
  for (const broken of combos(id)) for (let t = 0; t < 7; t += 0.37) {
    const d = paint(broken.map(o => o.id), t); let top = S, low = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 120) { const y = Math.floor(i / 4 / S); top = Math.min(top, y); low = Math.max(low, y); }
    if (low - top + 1 > tall) { tall = low - top + 1; when = broken.map(o => o.name).join("、") || "没坏"; }
  }
  for (const { id: part, name, box } of partsOf(id)) {
    const a = paint([], 1.3), b = paint([part], 1.3); let n = 0, all = 0;
    for (let y = Math.round(S / 2 + box.y - box.h); y < S / 2 + box.y + box.h; y++) for (let x = Math.round(S / 2 + box.x - box.w); x < S / 2 + box.x + box.w; x++) { const i = (y * S + x) * 4; if (a[i + 3] < 40 && b[i + 3] < 40) continue; all++; if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]) > 90) n++; }
    changed[name] = Math.round(n / all * 100); check(n / all > 0.4, `${name}坏了看不出来，框里只变了 ${changed[name]}%`);
  }
  return { tall, when, changed };
}

// 看得见：靠近时有白框，框在正打着的部位上；坏了就不框
async function frame([id, side, hurt, dizzy = 0]) { // dizzy：破防还剩几秒
  const { g, p, w, make, stand, step, partsOf } = window.T, e = make(id), { name } = partsOf(id).find(o => o.side === side);
  g.bullets.length = 0; w.strikes.length = 0; stand(side); p.invuln = 0;
  for (let i = 0; i < hurt; i++) { g.events.emit("hit", { enemy: e, damage: e.maxHp * 0.03 }); step(e); }
  let strokes = 0; const { ctx } = g, real = ctx.strokeText; ctx.strokeText = function (t, ...a) { if (t === name) strokes++; return real.call(this, t, ...a); }; e.staggerTimer = dizzy; g._render(); ctx.strokeText = real; return strokes;
}

try {
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on("pageerror", e => { errors.push(e.message); console.error(e.message); });
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({
    lesson: "done", introSeen: true, ch1Plan: 2, ch1Step: 9, met: true, shrine: "harbor", visitedShrines: ["harbor"],
  })));
  await page.goto(`http://127.0.0.1:${server.address().port}/?seed=43`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.active);
  await page.evaluate(setup);
  if (shots) mkdirSync(shots, { recursive: true });
  for (const id of ids) {
    const start = Date.now(), art = await page.evaluate(look, id), done = await page.evaluate(rules, id), room = await page.evaluate(dodge, id);
    assert(art.tall <= MAX_TALL, `${id}（${art.when}）最高画到 ${art.tall}，超过 ${MAX_TALL}`);
    for (const { side, name } of LORD_PARTS[id]) {
      assert(await page.evaluate(frame, [id, side, 2]) >= 1, `站在 ${side} 没框出${name}`);
      if (shots) await page.screenshot({ path: `${shots}/${id}-${side}.png` });
      assert.equal(await page.evaluate(frame, [id, side, 9]), 0, `${name}坏了还框着`);
      if (shots) await page.screenshot({ path: `${shots}/${id}-${side}-broken.png` });
    }
    assert.equal(await page.evaluate(frame, [id, LORD_PARTS[id][0].side, 0, 2]), 0, "破防能终结的时候，部位框没让开");
    console.log(id, JSON.stringify({ ...done, ...art, 走几次才躲开: room }), `${((Date.now() - start) / 1000).toFixed(1)} 秒`);
  }
  assert.deepEqual(errors, []);
  console.log("首领部位检查通过");
} finally { await browser?.close(); server.close(); }
