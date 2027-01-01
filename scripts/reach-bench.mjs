// 量兵器够得到多远的台子：进城、拆掉墙，把出手的每一帧画在一张空白画布上，数最远的那个像素离主角多远；再摆四排木桩，看最远打中了谁。
// check-weapon-reach 用；ROOT=<另一份拷贝> 可以量旧版本来对比
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const ROOT = process.env.ROOT ? `${process.env.ROOT.replace(/\/$/, "")}/` : new URL("../", import.meta.url).pathname;
const SAVE = { introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Done: true, ch1Step: 16, bought: { x: 1 }, keys: ["harbor", "market", "forge", "ice"], shrine: "market", visitedShrines: ["harbor", "market"], clock: 9000 };
export const errors = [];

export async function openBench() {
  const server = createStaticServer(ROOT); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(95000);
  page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(save => localStorage.setItem("starblade_adventure_v1", JSON.stringify(save)), SAVE);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(install);
  return { page, close: async () => { await browser.close(); server.close(); } };
}

// 下面这些都在页面里跑
async function install() {
  const g = window.__STARBLADE__, w = g.world, p = g.player, AT = { x: 1500, y: 1700 }, SIZE = 760, SCALE = 0.62, SOLID = 70, SEEN = 60;
  const [{ WEAPON_ART }, { drawRonin }, { resetHeroAnim }, { createEnemy }, { droneStore }, { characterStore }, { BOW_DRAW_TIME }] = await Promise.all(["world/hero-weapons", "world/ronin", "world/hero-anim", "enemies", "companion", "characters", "content/bow"].map(f => import(`/src/${f}.js`)));
  droneStore.equip("none"); characterStore.equip("yuki"); g._loop = () => {}; g.audio.muted = true; w.story.update = () => {}; w.fight.update = () => {}; w.streetEvents.update = () => {}; w.respawns = []; w.map.patrols.length = 0; w._go = () => {};
  w.map.walkable = () => true; w.map.solid = () => false; w.solid = () => false; w.map.isAbyss = () => false; g.pillars = []; w.skipAreaEntry?.();
  const quiet = ["spawnSparks", "addText", "impact", "addShake", "addFlash"]; for (const k of quiet) g.vfx[k] = () => {}; // 火花和字不算范围
  if (window.__STARBLADE_HEAT_HAZE__) window.__STARBLADE_HEAT_HAZE__.renderer.render = () => {}; // 烧热的兵器上面飘的热气，位置每次都不一样，也不算

  const canvas = () => { const c = document.createElement("canvas"); c.width = c.height = SIZE; return c.getContext("2d", { willReadFrequently: true }); };
  const hero = canvas(), blade = canvas(), glow = canvas();
  const clean = ctx => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; ctx.clearRect(0, 0, SIZE, SIZE); ctx.setTransform(SCALE, 0, 0, SCALE, SIZE / 2 - AT.x * SCALE, SIZE / 2 - AT.y * SCALE); };
  const alphaOf = ctx => ctx.getImageData(0, 0, SIZE, SIZE).data;
  // 离主角最远的像素有多远。base：出手之前就画在那儿的，不算
  const farthest = (ctx, least, base) => {
    const d = alphaOf(ctx); let most = 0;
    for (let y = 0, i = 3; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i += 4) { if (d[i] < least || (base && base[i] > 20)) continue; const far = (x + 0.5 - SIZE / 2) ** 2 + (y + 0.5 - SIZE / 2) ** 2; if (far > most) most = far; }
    return Math.sqrt(most) / SCALE;
  };
  // 手里的兵器只认画实了的那一把，剑影、盾影不算
  for (const [id, art] of Object.entries(WEAPON_ART)) WEAPON_ART[id] = (ctx, ...rest) => {
    if (ctx === hero && ctx.globalAlpha > 0.85) { blade.save(); blade.setTransform(ctx.getTransform()); blade.globalAlpha = 1; art(blade, ...rest); blade.restore(); }
    return art(ctx, ...rest);
  };
  const fxOn = ctx => { const pin = p.shadowPin, proj = pin?.proj; if (pin) pin.proj = null; /* 掷出去的影钉算飞出去的，不算刀光 */ clean(ctx); g.events.emit("draw:ground", { ctx }); g.events.emit("draw", { ctx, isBloom: false }); g.vfx.drawWorldVfx(ctx, false); if (pin) pin.proj = proj; };

  let pinned = [], held = true;
  const pin = () => { if (held) { Object.assign(p, { x: AT.x, y: AT.y, safeX: AT.x, safeY: AT.y, vx: 0, vy: 0, glide: null, hp: p.maxHp }); } for (const o of pinned) Object.assign(o.e, { x: o.x, y: o.y, vx: 0, vy: 0, state: "idle", stateTimer: 1e9, hp: 1e6 }); };
  const tick = (n = 1) => { for (let i = 0; i < n; i++) { g.hitstop = 0; g.slowMoTimer = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g.camX = AT.x; g.camY = AT.y; p.aimAngle = 0; g._stepPlaying(1 / 60); p.aimAngle = 0; pin(); } };
  const clear = id => {
    pinned = []; g.lmbDown = g.mouseDown = g.rmbDown = false; g._clearInputs(); g._clearBullets(); g.barrels = []; g.enemies = []; g.vfx.reset?.(); g.__bluntHits = []; w.drops = [];
    g.vfx.slashes.length = g.vfx.rings.length = g.vfx.beams.length = 0;
    if (g.weapon.id !== id) g.selectWeapon(id);
    Object.assign(p, { ...Object.fromEntries(["lanceThrow", "gauntletFury", "scytheSoul", "anchorState", "hammerState", "quake", "heave", "guns", "swordArray", "bowState", "chainsawState", "sawRev", "ult", "whip", "wall", "bash", "guard", "brace", "soulHook", "shadowStep", "shadowPin", "chakramMastery", "leap", "iaijutsu", "martial", "spirit"].map(k => [k, null])), lingerBlades: [], slashCd: 0, slashSwingTimer: 0, comboStep: 0, comboReset: 0, riposte: 0, dashTimer: 0, invuln: 9, aimAngle: 0, critChance: 0, swapPending: null });
    g.events.emit("start", { player: p }); pin();
    p.sheathe = { ...p.sheathe, phase: "drawn", stow: 0, firstDrawReady: false, firstDrawGrace: 0, firstDrawCd: 99, peaceTime: 0, manualHoldT: 9 };
    tick(4); if (p.sheathe) Object.assign(p.sheathe, { phase: "drawn", stow: 0, firstDrawReady: false, firstDrawCd: 99 }); if (p.iaijutsu) Object.assign(p.iaijutsu, { ready: false, idle: 0 });
  };

  // 三排木桩：正前、侧面、背后，隔 STEP 一个
  const STEP = 8, FROM = 46, TO = Number(window.__POSTS_TO) || 400;
  const posts = (turns = [0, Math.PI / 2, Math.PI]) => {
    pinned = turns.flatMap(turn => Array.from({ length: Math.floor((TO - FROM) / STEP) }, (_, i) => { const far = FROM + i * STEP, x = AT.x + Math.cos(turn) * far, y = AT.y + Math.sin(turn) * far; return { turn, far, x, y, e: Object.assign(createEnemy("rusher", x, y, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, armor: false, elite: false, knockImmune: true, guard: 1e9, hp: 1e6, maxHp: 1e6, angle: Math.PI }) }; }));
    g.enemies = pinned.map(o => o.e);
  };
  const separate = Object.getPrototypeOf(g)._separateEnemies; if (separate) g._separateEnemies = () => {};

  const arm = { // 把兵器摆到第几下
    pistols(step) { p.guns.ammo = step === g.weapon.comboLen - 1 ? 1 : 6; },
    flyswords(step) { if (step === g.weapon.comboLen - 1) p.swordArray.swords.slice(1).forEach(o => { o.state = "stuck"; o.x = AT.x; o.y = AT.y; }); },
  };
  const strike = (id, step, before) => {
    arm[id]?.(step); p.comboStep = step; p.comboReset = 1; p.slashCd = 0; before?.(g, p);
    if (id === "chainsaw") { p.chainsawState.grindTime = 1; g.lmbDown = g.mouseDown = true; g.weapon.onPrimaryDown(g); return; }
    if (id === "bow") { g.lmbDown = g.mouseDown = true; g.weapon.onPrimaryDown(g); return; }
    g._trySlash();
  };

  // 拉满再放
  const loose = (after = () => {}) => { for (let i = 0; i < 90 && p.bowState.drawTime < BOW_DRAW_TIME + 0.02; i++) { tick(1); after(); } g.lmbDown = g.mouseDown = false; g.weapon.onPrimaryUp(g); };

  /** 打一下：blade 兵器画到多远，glow 特效画到多远，hit 一出手就打到多远（算上木桩的半径），late 后来又打到多远，radius 出刀半径，shot 飞出去多远 */
  const measure = (id, { step = 0, right = 0, before, frames = 22, setup } = {}) => {
    const out = { id, step, blade: 0, bladeAt: 0, bladeFirst: 0, glow: 0, glowAt: 0, hit: [0, 0, 0], late: [0, 0, 0], radius: 0, arc: 0, shot: 0 };
    const offSlash = g.events.on("slash", ({ radius }) => { out.radius = Math.round(radius); });
    const go = () => { setup?.(g, p); if (right) { g.rmbDown = true; g.weapon.rightClick?.(g); tick(right); g.rmbDown = false; } else strike(id, step, before); };
    // 一、空地上挥，只看画面
    clear(id); tick(2); fxOn(glow); const base = alphaOf(glow).slice(); resetHeroAnim(g);
    clean(hero); drawRonin(hero, g, false, false);
    const launched = new Map(), watch = () => { for (const b of g.bullets) if (b.friendly) launched.set(b, Math.max(launched.get(b) || 0, Math.hypot(b.x - AT.x, b.y - AT.y))); const pin = p.shadowPin?.proj; if (pin) launched.set(pin, Math.max(launched.get(pin) || 0, Math.hypot(pin.x - AT.x, pin.y - AT.y))); };
    go(); if (id === "bow" && !right) loose();
    out.half = Math.round(g.viewW / g.camScale / 2); // 放出去那一刻画面有多宽，镜头会慢慢拉近
    watch();
    for (let i = 0; i < 16; i++) {
      clean(blade); clean(hero); drawRonin(hero, g, false, false);
      if (i < 10 || i % 3 === 0) {
        if (id === "whipsword") g.events.emit("draw", { ctx: blade, isBloom: false }); // 链子是另外画的
        const a = farthest(blade, SOLID); if (!i) out.bladeFirst = Math.round(a); if (a > out.blade) Object.assign(out, { blade: Math.round(a), bladeAt: i });
      }
      if (i % 2 === 0) { fxOn(glow); const b = farthest(glow, SEEN, base); if (b > out.glow) Object.assign(out, { glow: Math.round(b), glowAt: i }); }
      tick(1); watch();
    }
    for (let i = 0; i < 130 && (p.shadowPin?.proj || g.bullets.some(b => b.friendly)); i++) { tick(1); watch(); }
    out.shot = Math.round(Math.max(0, ...launched.values()));
    // 二、摆上木桩再来一下，看打到谁
    clear(id); tick(2); posts(); let first = true; const side = o => (o.turn === 0 ? 0 : o.turn === Math.PI ? 2 : 1);
    const offHit = g.events.on("hit", ({ enemy, cause }) => { const o = pinned.find(k => k.e === enemy); if (!o || cause?.ranged) return; const key = first ? "hit" : "late", i = side(o); out[key][i] = Math.max(out[key][i], Math.round(o.far - enemy.r)); });
    go(); first = false; if (id !== "bow") for (let i = 0; i < 36; i++) { g._clearBullets(); tick(1); }
    offHit?.(); offSlash?.(); g.lmbDown = g.mouseDown = false; clear(id);
    return out;
  };

  /** 弓、枪、飞剑朝正上方打一发，飞多远 */
  const upward = id => {
    clear(id); tick(2); const launched = new Map(), turn = () => { p.aimAngle = -Math.PI / 2; }, watch = () => { for (const b of g.bullets) if (b.friendly) launched.set(b, Math.max(launched.get(b) || 0, Math.hypot(b.x - AT.x, b.y - AT.y))); };
    const step = () => { g.hitstop = 0; g.mouseX = g.viewW / 2; g.mouseY = 4; g.camX = AT.x; g.camY = AT.y; g._stepPlaying(1 / 60); turn(); pin(); g.camX = AT.x; g.camY = AT.y; };
    turn(); strike(id, 0); if (id === "bow") { for (let i = 0; i < 90 && p.bowState.drawTime < BOW_DRAW_TIME + 0.02; i++) step(); g.lmbDown = g.mouseDown = false; g.weapon.onPrimaryUp(g); }
    const half = Math.round(g.viewH / g.camScale / 2); for (let i = 0; i < 100; i++) { step(); watch(); }
    clear(id); return { far: Math.round(Math.max(0, ...launched.values())), half };
  };
  /** 招式、词条全算学会，戴上加范围的刀鞘。返回的函数把它们还回去 */
  const learnAll = () => {
    const tree = window.__STARBLADE_MOVETREE__, mastery = window.__STARBLADE_MASTERY__, { has } = tree, { hasVariant } = mastery;
    tree.has = () => true; mastery.hasVariant = () => true; const range = p.rangeMult; p.rangeMult *= 1.05; tree.applyPassives();
    return () => { tree.has = has; mastery.hasVariant = hasVariant; p.rangeMult = range; tree.applyPassives(); };
  };
  // 一起赶上的那些：吸魂三层、链子放满、居合就绪、刚换过来、刚拔出来
  const everything = () => {
    if (p.scytheSoul) Object.assign(p.scytheSoul, { stacks: 3, timer: 8 });
    if (p.anchorState) p.anchorState.stretch = 1.3;
    if (p.iaijutsu) Object.assign(p.iaijutsu, { ready: true, flashTimer: 0.2 });
    if (p.heave) p.heave.heaving = 3;
    p.swapPending = { from: "katana", to: g.weapon.id, inheritedCombo: 0, savedHitCombo: 0 };
    Object.assign(p.sheathe, { phase: "drawing", stow: 0.2, firstDrawReady: true, firstDrawCd: 0 });
  };
  /** 一张总图：每把兵器末击伸到最远的那一帧，虚线是打得到的地方 */
  const sheet = (ids, frameOf = {}) => {
    const W = 460, H = 400, COLS = 4, board = document.createElement("canvas"), c = board.getContext("2d"); board.width = W * COLS; board.height = H * Math.ceil(ids.length / COLS);
    for (const [i, id] of ids.entries()) {
      clear(id); const ranged = ["bow", "pistols", "flyswords"].includes(id), last = ["bow", "chainsaw"].includes(id) ? 0 : (g.weapon.comboLen || 3) - 1, m = measure(id, { step: last }), k = g.canvas.width / g.viewW * g.camScale, reach = ranged ? m.shot : id === "chainsaw" ? 100 : m.radius + 8;
      clear(id); tick(2); resetHeroAnim(g); g._render(); strike(id, last); if (id === "bow") loose(() => g._render());
      for (let n = 0; n < (frameOf[id] ?? Math.max(2, Math.min(ranged ? 6 : 5, m.bladeAt))); n++) { g._render(); tick(1); } g._render();
      const zoom = ranged ? 0.42 : 0.8, x = (i % COLS) * W, y = Math.floor(i / COLS) * H, w = W / zoom, h = H / zoom;
      c.save(); c.beginPath(); c.rect(x, y, W, H); c.clip(); c.drawImage(g.canvas, g.canvas.width / 2 - w / 2, g.canvas.height / 2 - h / 2, w, h, x, y, W, H);
      c.setLineDash([9, 7]); c.lineWidth = 2.4; c.strokeStyle = "#ffffff"; c.beginPath(); c.arc(x + W / 2, y + H / 2, reach * k * zoom, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
      c.fillStyle = "#070b19cc"; c.fillRect(x, y, W, 34); c.fillStyle = "#ffffff"; c.font = "700 19px sans-serif"; c.fillText(`${g.weapon.name}  ${ranged ? "射程" : "判定"} ${reach}  尖端 ${m.blade}`, x + 12, y + 24); c.strokeStyle = "#2c3a5c"; c.lineWidth = 2; c.strokeRect(x, y, W, H); c.restore();
    }
    return board.toDataURL("image/png");
  };
  window.R = { g, p, AT, measure, upward, learnAll, everything, sheet, clear, tick, strike, posts, view: () => ({ scale: g.camScale, w: g.viewW, h: g.viewH, tall: g.viewH / g.camScale, wide: g.viewW / g.camScale }) };
}
