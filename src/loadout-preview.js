// 选人页右边会动的预览：真的开一个小战场，用同一套引擎打陪练，左键、右键、Q 轮着来，跟着所选的角色和兵器走。
// 不出声、不碰存档、不听键盘，这一页收起来就停。兵器以后怎么改，这里都自动一样
import { StarbladeGame } from "./game.js";
import { createEnemy } from "./enemies.js";

const STEP = 1 / 60, SEEN = 272;                  // 一步多久；画面里装得下多高的场地
const HERO = { x: 610, y: 430 }, CENTER = { x: 690, y: 420 };
const FOES = [[86, 0], [150, -52], [156, 50]];    // 三个陪练站在主角右边哪里
const POSTER = 1.3, REST = 34;                    // 先看兵器立绘几秒；两招之间歇几帧
const STRIKE = 130, STURDY = 0.84;                // 陪练亮着红线等多少帧，被打断就停；挨打只退几步，不会飞出画面
const FOLLOW = { share: 0.62, ease: 0.1 };        // 主角跑出去多少，镜头跟多少；弓往后跳也还在画面里
const ULT = { least: 60, most: 330, again: 110, close: 210 }; // 帧：最少演多久、最多演多久、再按一次、让持续的大招收尾
const nothing = () => {};

// 替身：放音、设音什么也不做，别的属性都当没有
const silence = () => new Proxy({ muted: true }, { get: (o, key) => (key in o ? o[key] : /^(play|set|start|stop|unlock|suspend|resume)/.test(String(key)) ? nothing : undefined) });
const noUi = () => new Proxy({}, { get: () => nothing });
// 选了什么、强化了几级照着看，写一律不生效
const readOnly = meta => new Proxy({}, { get: (_, key) => (key === "data" ? structuredClone(meta.data) : key === "getTalentRank" ? id => meta.getTalentRank(id) : nothing) });

class PreviewGame extends StarbladeGame {
  constructor(canvas, main) {
    const pools = window.__STARBLADE_POOLS__;
    super(canvas, noUi(), { audio: silence(), meta: readOnly(main.meta), sprites: main.sprites });
    window.__STARBLADE_POOLS__ = pools; // 诊断看的是正式那一局
    this.prompts = { offer: nothing, reserve: nothing, draw: nothing }; // 旁边就有说明，画面里只留数字和「看破」
    const say = this.vfx.addText.bind(this.vfx);
    this.vfx.addText = (x, y, text, ...more) => { if (/^[-+]?\d+!?$|^看破($| ?·)/.test(text)) say(x, y, text, ...more); };
    this.vfx.addFlash = this.vfx.addShake = nothing;
  }
  _bindEvents() {}
  _loop() {}
  _syncHud() {}
  spawnSandboxPack() {}
  _drawArenaGlowBorder() {}
  _drawEmbers() {}
  // 地上只有一圈淡光和几道斜缝，和这一页一个底色
  _drawArenaFloor(ctx) {
    const { x, y } = CENTER, shine = ctx.createRadialGradient(x, y + 26, 20, x, y + 26, 250);
    shine.addColorStop(0, "#26304f"); shine.addColorStop(1, "#0c1122");
    ctx.fillStyle = shine; ctx.fillRect(x - 700, y - 400, 1400, 800);
    ctx.strokeStyle = "#ffffff0d"; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = -8; i <= 8; i++) { ctx.moveTo(x + i * 74 + 120, y - 400); ctx.lineTo(x + i * 74 - 120, y + 400); }
    for (let i = -5; i <= 5; i++) { ctx.moveTo(x - 700, y + i * 74); ctx.lineTo(x + 700, y + i * 74); }
    ctx.stroke();
  }
  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.viewW = Math.max(1, Math.round(width)); this.viewH = Math.max(1, Math.round(height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.viewW * this.dpr); this.canvas.height = Math.round(this.viewH * this.dpr);
    this.vfx.resizeBloom(this.viewW, this.viewH);
    this.camScale = this.viewH / SEEN; this.vfx.shoutSize = 15;
  }
}

// ---------- 三段戏。每 yield 一次就是一帧 ----------
function* wait(frames) { for (let i = 0; i < frames; i++) yield; }

// 弓和链锯是按住出招的
function press(g) { g.lmbDown = true; g.weapon.onPrimaryDown(g); }
function letGo(g) { if (g.lmbDown) { g.lmbDown = false; g.weapon.onPrimaryUp(g); } }

function* combo(g, hits = g.weapon.comboLen) {
  const { weapon: w } = g;
  if (w.chargePrimary) { // 弓拉满再放，链锯按住一直锯
    for (let i = 0; i < (w.id === "bow" ? 2 : 1); i++) { press(g); yield* wait(w.id === "bow" ? 53 : 100); letGo(g); yield* wait(20); }
    return;
  }
  for (let i = 0; i < hits; i++) {
    g.buffers.slash = 0.14; yield* wait(5);
    for (let k = 0; k < 90 && g.player.slashCd > 0.03; k++) yield;
  }
}

// 右键：陪练亮红线扑过来，用自己的招打断他。near 站多远，run 每帧冲过来多少，at 第几帧按，hold 按住多久，then 按完接几下左键，room 先往右站多少（要往后跳）
const RIGHT = {
  katana: { near: 112, at: 34, hold: 40 }, daggers: { near: 150, at: 22, then: 1 }, scythe: { near: 190, at: 26, then: 1 }, lance: { near: 250, run: 3, at: 10, hold: 70, then: 1 },
  chakram: { near: 170, at: 24, first: g => { g.buffers.slash = 0.14; } }, gauntlets: { near: 96, at: 34, first: g => { g.player.gauntletFury.ki = 6; } }, anchor: { near: 132, at: 26, then: 1 },
  bow: { near: 96, at: 34, room: 96 }, hammer: { near: 130, at: 4, hold: 62, then: 1 }, greatsword: { near: 170, at: 24, then: 1 }, swordshield: { near: 104, at: 34, hold: 46, then: 1 }, bulwark: { near: 96, at: 34, hold: 46, then: 1 }, pistols: { near: 104, at: 34, then: 3 }, flyswords: { near: 100, at: 34, then: 3 }, whipsword: { near: 180, at: 34, then: 2 }, chainsaw: { near: 100, at: 26, hold: 60 },
};
function* right(g, [foe]) {
  const { near, run = 0, at, hold = 4, then = 0, room = 0, first } = RIGHT[g.weapon.id] || RIGHT.katana;
  g.player.x += room;
  Object.assign(foe, { x: g.player.x + near, strikes: STRIKE, run });
  yield* wait(4); first?.(g); yield* wait(at);
  g.rmbDown = true; g.buffers.parry = 0.14; yield* wait(hold);
  g.rmbDown = false; yield* wait(16);
  if (then) yield* combo(g, then);
}

// 大招：直接放，不演切入图。持续的那几种边放边砍，演一会儿就让它收尾
function* ult(g) {
  const p = g.player, { chargePrimary, id } = g.weapon;
  p.energy = 100; g._tryUlt();
  for (let i = 0; i < ULT.most && (p.ult || i < ULT.least); i++) {
    const lasting = p.ult?.left > 0;
    if (lasting && !chargePrimary && i % 14 === 6) g.buffers.slash = 0.14;
    if (lasting && chargePrimary && !g.lmbDown) press(g);
    if (!lasting || (id === "bow" && i % 34 === 33)) letGo(g);
    if (i === ULT.again) g._tryUlt();
    if (i === ULT.close && lasting) p.ult.left = STEP;
    yield;
  }
  letGo(g);
}
const ACTS = [g => combo(g), right, g => ult(g)];

export class LoadoutPreview {
  // onAct(第几行)：正在演哪一招，都没演就是 -1
  constructor(main, canvas, onAct) {
    window.__STARBLADE_PREVIEW__ = this;
    Object.assign(this, { main, canvas, onAct, side: canvas.parentElement, game: null, script: null, act: -1, foes: [], onScreen: false, playing: false, round: 0, last: 0, left: 0, poster: POSTER });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; // 不想看动画的人，留着立绘就好
    new IntersectionObserver(([seen]) => { this.onScreen = seen.isIntersecting; this._wake(); }).observe(canvas);
    document.addEventListener("visibilitychange", () => this._wake());
    window.addEventListener("resize", () => { if (this.playing) this.game?.resize(); });
  }

  // 换了角色或兵器：先看一会儿立绘，再从头演
  restart() { this.poster = POSTER; this.script = null; this._show(-1); this.side.classList.remove("live"); }
  _show(act) { this.act = act; this.onAct(act); }

  _wake() {
    const playing = this.onScreen && !document.hidden;
    if (playing === this.playing) return;
    this.playing = playing; this.round++; // 切走又马上切回来，上一轮的循环就作废，不会两个一起跑
    if (!playing) return;
    this.restart(); this.last = performance.now(); this._next(this.round);
  }
  _next(round) { requestAnimationFrame(now => { if (round === this.round) this._frame(now); }); }

  _frame(now) {
    const passed = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if ((this.poster -= passed) <= 0) {
      try { this._play(passed); } catch (error) { // 预览坏了不能连累选人，留着立绘就好
        this.round++; this.restart();
        console.error("活动预览停了", error); return;
      }
    }
    this._next(this.round);
  }

  _play(passed) {
    if (!this.script) {
      this.game ??= new PreviewGame(this.canvas, this.main);
      this.game.resize(); this.script = this._perform(); this.side.classList.add("live");
    }
    this.left = Math.min(this.left + passed, STEP * 4); // 卡了一下就慢一点演，不一口气追
    for (; this.left >= STEP; this.left -= STEP) this._step();
    this.game._render();
  }

  *_perform() {
    for (;;) for (const [i, act] of ACTS.entries()) {
      this._setup(); this._show(i);
      yield* wait(REST); yield* act(this.game, this.foes); yield* wait(REST);
    }
  }

  _setup() {
    const g = this.game;
    g.startRun(true);
    Object.assign(g, { pillars: [], barrels: [] });
    Object.assign(g.player, HERO, { aimAngle: 0 });
    g.weapon.update?.(g, 0, 0); // 各兵器自己的状态先建好
    this.foes = FOES.map(([dx, dy]) => Object.assign(createEnemy("rusher", HERO.x + dx, HERO.y + dy, 60), { state: "idle", stateTimer: 9, speed: 0, angle: Math.PI, alert: true, strikes: 0, run: 0 }));
    g.enemies = [...this.foes];
    this.eye = { ...CENTER }; this._look();
  }

  _look() {
    const g = this.game, [foe] = this.foes, { eye } = this;
    g.camX = eye.x; g.camY = eye.y;
    g.mouseX = (foe.x - g.camX) * g.camScale + g.viewW / 2; g.mouseY = (foe.y - g.camY) * g.camScale + g.viewH / 2;
  }

  _step() {
    this.script.next();
    const g = this.game, p = g.player;
    for (const e of this.foes) this._drill(e, p);
    p.hp = p.maxHp; p.invuln = Math.max(p.invuln, 0.1);
    for (const k of ["x", "y"]) this.eye[k] += (CENTER[k] + (p[k] - HERO[k]) * FOLLOW.share - this.eye[k]) * FOLLOW.ease;
    this._look(); g._stepPlaying(STEP); this._look();
  }

  // 陪练站着挨打，轮到他才亮红线；被打断就停手
  _drill(e, p) {
    e.hp = e.maxHp; e.stateTimer = 9; e.vx *= STURDY; e.vy *= STURDY;
    if (e.stunTimer > 0) { e.strikes = 0; return; }
    e.state = e.strikes > 0 ? "windup" : "idle";
    if (e.strikes <= 0) return;
    e.strikes--; e.windupAngle = e.angle = Math.atan2(p.y - e.y, p.x - e.x);
    if (e.run) { e.vx = Math.cos(e.angle) * e.run / STEP; e.vy = Math.sin(e.angle) * e.run / STEP; }
  }
}
