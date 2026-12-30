// 第一次玩：雨港出生点的教学。整座城一只怪都没有，用木人教走、砍、冲刺、弹反，做到了才下一步。
// 期间别的界面全部收起来，画面上只有一句话。做完或长按回车跳过，街上才开始有人。
// 做到一次就过。连着三次没做到，主角慢动作示范一遍；五次以后短按回车可以只跳过这一步。
// 打倒过人以后，雨港的木人一直都在：按 G 就地练重击、完美弹反、擦身闪子弹；第一次用的兵器，在存档点旁也能先练几下
import { arrowTouches } from "./strike-targets.js";
import { ink } from "../combat-art.js";
import { drawDummy } from "./dummy-art.js";
import { LessonDemo } from "./lesson-demo.js";
import { STEPS, RIGHT_STEPS, FIRST_STEPS, WEAPON_STEPS, DRILL_STEPS, label, hitText, comboText, guardText } from "./lesson-steps.js";
import { PERFECT_PARRY_CONFIG } from "../perfect-parry.js";

const TAU = Math.PI * 2, FONT = '"PingFang SC","Microsoft YaHei",sans-serif', INK = "#050817", CYAN = "#38f2ff", RED = "#ff4d5e", GOLD = "#ffd166";
const RING = { x: 590, y: 1690, r: 46 }, DUMMY = { x: 930, y: 1720, r: 19 };
const POST = { x: 490, y: 1700, r: 19 }; // 雨港常驻木人，就在存档点旁边，倒下站起来正好能练
const SWING = { rest: 1.15, warn: 1.05 }, REACH = 150, PARRY_GRACE = 0.12, NEXT_DELAY = 0.75, SKIP_HOLD = 1.2, ROOM = 340; // ROOM：木人周围多远算学招的空地
const GOLD_AT = { parry: 0.84, perfect: 0.92 }; // 抬手到这个程度，圈变金，就是该按的时候
const DEMO_AFTER = 3, SKIP_AFTER = 5; // 连着几次没做到就示范、就能跳过这一步
const IDLE_MISS = 8, MISS_GAP = 1.5; // 八秒没做到算一次；连点挥空不会一下子算好几次
const YOUR_TURN = 1.6;
const SAW = { gap: 0.4, need: 1.2 }; // 链锯没有第几刀，咬住这么久算一套
const FULL_DRAW = 0.95;
const ORB = { speed: 240, r: 9, wait: 1.3, near: 130, far: 480 }; // 木人打出来的慢子弹，不掉血；站太近看不清
const POST_REACH = 110, SHRINE_REACH = 170, LEAVE = 620, NEW_KILLS = 3; // 用这把兵器打倒不到三个人，都算没用过
const FIRST_KILL_STEP = 2; // 第一场架打完以后才教高级技巧

export class FirstLesson {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.demo = new LessonDemo(this);
    this.asked = new Set(); // 练过或问过的兵器，这次打开游戏就不再问
    this.postWobble = 0; this.taught = false;
    this.reset();
    this.game.events.on("dodge", () => { if (this.active && this.stepId === "graze") this._score(this.game.player.x, this.game.player.y, CYAN); });
    this.game.events.on("slash", ({ weapon, attack, radius }) => {
      const d = this.attackTarget;
      if (!d) return;
      const p = this.game.player;
      const arc = (attack.isHeavy ? weapon.heavyArc : weapon.baseArc) * (attack.arcMult || 1);
      if (this.game._pointInAttack(d.x, d.y, d.r, p.x, p.y, attack.aim, radius, arc, weapon.style === "lance")) this.hitDummy(attack.isHeavy);
      else if (weapon.id !== "bow") this._miss();
    });
    // 只跟踪练习时射出的箭。同一发散射和回旋箭都只记一次。
    this.game.events.on("bow:shot", ({ shot }) => {
      if (!this.attackTarget) return;
      if (this.volley && !this.volley.hit) this._miss();
      const volley = this.volley = { hit: false, full: shot.ratio >= FULL_DRAW };
      for (const arrow of shot.arrows) {
        this.arrows.set(arrow, { x: this.game.player.x, y: this.game.player.y, volley });
      }
    });
  }

  // 有过任何进度的存档都不用再教
  static neededBy(save) { return save.lesson === "on" || (!save.lesson && !save.introSeen && !save.ch1Step && !save.met && !save.keys.length); }

  // 学招的那块空地
  static isRoom({ x, y }) { return Math.hypot(x - DUMMY.x, y - DUMMY.y) < ROOM; }

  // first：第一次进城的教学，整座城空着等他。practicing：自己来练招，街上照旧
  get first() { return this.adv.active && this.adv.save.lesson === "on" && this.adv.map?.id === "city"; }
  get practicing() { return this.adv.active && !!this.mode; }
  get active() { return this.first || this.practicing; }

  get attackTarget() {
    if (!this.adv.active || this.adv.isModalOpen()) return null;
    if (!this.active) return this._nearPost ? POST : null;
    return (this.stepId === "slash" || this.stepId === "combo") && this.wait <= 0 ? this.dummy : null;
  }
  get stepId() { return this.steps[this.step]; }
  // 这一步要去的地方
  get target() { return this.stepId === "save" ? this.adv.map.shrines[0] : this.stepId === "move" ? RING : this.dummy; }
  get _punching() { return this.stepId === "parry" || this.stepId === "perfect"; }
  // 兵器自己的右键教法，没有就是弹反
  get _ownRight() { return this._punching ? RIGHT_STEPS[this.game.weapon.id] : null; }
  get _tip() { return (this._ownRight || STEPS)[this.stepId]; }

  // 木人只在出拳练习中成为右键的目标。示范也走相同的落点检查。
  get punchingDummy() {
    if (!this.active || !this._ownRight || this.wait > 0 || this.adv.isModalOpen()) return null;
    const p = this.game.player, d = this.dummy;
    return Math.hypot(d.x - p.x, d.y - p.y) < REACH ? { ...d, isDummy: true } : null;
  }

  countered() {
    const ready = this._ready;
    this.deflect();
    if (this.demo.active) return;
    if (this.stepId === "perfect" && !ready) {
      this.game.vfx.addText(this.dummy.x, this.dummy.y - 52, "早了一点", GOLD, 18, -30, 0.7);
      this._miss();
      return;
    }
    this._score(this.dummy.x, this.dummy.y, GOLD);
  }

  get _ready() { return this._punching && this.arm > GOLD_AT[this.stepId]; }
  get _hasPost() { return this.adv.map?.id === "city" && !FirstLesson.neededBy(this.adv.save); }
  get _nearPost() { const p = this.game.player; return this._hasPost && Math.hypot(p.x - POST.x, p.y - POST.y) < LEAVE; }
  get canSkipStep() { return this.active && this.missed >= SKIP_AFTER && this.wait <= 0 && !this.demo.active; }

  shrineAvailable(s) {
    return !this.first || (this.stepId === "save" && s === this.adv.map.shrines[0]);
  }
  onBound(s) {
    if (this.active && this.stepId === "save" && s.id === this.adv.save.shrine) this._score(s.x, s.y, "#5ef2c2");
  }

  reset(steps = FIRST_STEPS, mode = "") {
    this.steps = steps; this.mode = mode; this.orb = null; this.sawFrom = this.sawAt = this.struckAt = -1;
    this.arrows = new WeakMap(); this.volley = null;
    this.step = 0; this.wait = 0; this.age = 0; this.clock = 0; this.wobble = 0; this.arm = 0;
    this.missed = 0; this.missedAt = -Infinity; this.idle = 0; this.shown = false; this.cue = 0;
    this.dashing = false;
    this.demo.stop();
    this.cancelSkip();
    this.dummy = { ...DUMMY };
  }

  begin() {
    this.reset();
    if (!FirstLesson.neededBy(this.adv.save)) return;
    this.adv.save.lesson = "on";
    // 近战木人退到下一格，穿过光圈后仍能看清。弓的轻蓄回箭要能从光圈命中。
    const [x, y] = this.adv.map.street(this.game.weapon.id === "bow" ? 830 : DUMMY.x, DUMMY.y);
    this.dummy = { x, y, r: DUMMY.r };
    document.body.classList.add("lesson-on");
  }

  hide() { this.mode = ""; this.demo.stop(); document.body.classList.remove("lesson-on"); }

  // ---------- 自己来练招 ----------
  _isNew(id) { return !this.asked.has(id) && (window.__STARBLADE_MASTERY__?.getEntry(id).kills ?? NEW_KILLS) < NEW_KILLS; }

  // 现在按 G 能练什么。打架、说话、逛店的时候都不打扰
  get offer() {
    const { adv, game: g } = this, p = g.player, near = (o, r) => Math.hypot(p.x - o.x, p.y - o.y) < r;
    if (!adv.active || this.active || adv.blocksCombatInput || adv.busyNearby || adv.fight.running || adv.dialogue.nearNpcId || adv.shop.nearKeeper) return null;
    if (!adv.save.ch1Done && adv.save.ch1Step < FIRST_KILL_STEP) return null;
    const fresh = this._isNew(g.weapon.id);
    if (this._hasPost && near(POST, POST_REACH)) return { mode: fresh ? "weapon" : "drill", at: POST };
    return fresh && adv.map.shrines.some(s => near(s, SHRINE_REACH)) ? { mode: "weapon", at: null } : null;
  }

  tryStart() {
    const { offer } = this, at = offer && (offer.at || this._clearSpot());
    if (!at) return false;
    this.asked.add(this.game.weapon.id);
    this.reset(offer.mode === "weapon" ? WEAPON_STEPS : DRILL_STEPS, offer.mode);
    this.dummy = { x: at.x, y: at.y, r: DUMMY.r };
    this.mapId = this.adv.map.id;
    this._refuel();
    document.body.classList.add("lesson-on");
    this.game.audio.playPickup(true);
    return true;
  }

  // 木人放在主角旁边看得见、站得下的地方
  _clearSpot() {
    const { map } = this.adv, p = this.game.player;
    for (const r of [130, 100]) for (let i = 0; i < 12; i++) {
      const a = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU / 12, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      if (map.walkable(x, y, 26) && map.sight(p.x, p.y, x, y) && !map.shrines.some(s => Math.hypot(s.x - x, s.y - y) < 70)) return { x, y };
    }
    return null;
  }

  // 走远了、换了地图、有人打过来，就不练了
  _interrupted() {
    const { adv, game: g, dummy: d } = this, p = g.player;
    return adv.map.id !== this.mapId || Math.hypot(p.x - d.x, p.y - d.y) > LEAVE || g.enemies.some(e => e.alert && e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 420);
  }

  _endPractice(done) {
    this._clearOrb();
    this.hide();
    if (!done) return;
    const g = this.game;
    g.audio.playSynergy();
    g.vfx.addText(g.player.x, g.player.y - 58, "练完了", "#76f7ce", 24, -36, 1.2);
  }

  finish() {
    if (this.practicing) { this._endPractice(true); return; }
    if (this.adv.save.lesson !== "on") return;
    this.adv.save.lesson = "done";
    this.taught = true;
    this.asked.add(this.game.weapon.id);
    this.demo.stop();
    this.hide();
    this.adv._persist();
    this.adv.populate();
    this.adv.placeBarrels();
    this.adv.wakeHint = 0;
    this.game.audio.playSynergy();
  }

  // 只接受进入练习后新按下的一次长按。松开、失焦或打开菜单都不累计。
  startSkip() { this.skipHeld = true; this.skipTime = 0; }
  cancelSkip() { this.skipHeld = false; this.skipTime = 0; }
  // 卡了五次以后，短按一下只跳过这一步
  releaseSkip() {
    const tapped = this.skipHeld && this.canSkipStep;
    this.cancelSkip();
    if (tapped) this._next();
  }

  _score(x, y, color) {
    if (this.wait > 0 || this.demo.active) return;
    const g = this.game;
    g.vfx.addRing(x, y, 70, color, 4, 0.3);
    this.wait = NEXT_DELAY;
    g.audio.playPickup(true);
  }

  _miss() {
    if (!this.active || this.demo.active || this.wait > 0 || this.age - this.missedAt < MISS_GAP) return;
    this.missedAt = this.age; this.missed++; this.idle = 0;
  }

  endDemo() {
    this.demo.stop();
    this.clock = 0; this.idle = 0; this.cue = YOUR_TURN; this._refuel();
    this.dashing = this.game.player.dashTimer > 0;
  }

  _checkArrows() {
    const g = this.game, d = this.attackTarget;
    if (!d) return;
    for (let i = g.bullets.length - 1; i >= 0; i--) {
      const arrow = g.bullets[i], prev = this.arrows.get(arrow);
      if (!prev || prev.volley.hit) continue;
      const hit = arrowTouches(arrow, prev, d, d.r);
      prev.x = arrow.x; prev.y = arrow.y;
      if (!hit) continue;
      prev.volley.hit = true;
      if (!arrow.pierce && arrow.bowType !== "return") g._removeBullet(i);
      this.hitDummy(prev.volley.full);
      if (this.wait > 0) break;
    }
  }

  // heavy：一套里最重的那一下，或者拉满的一箭。链锯每一口都会进来，看它咬住了多久
  hitDummy(heavy = false) {
    const g = this.game, d = this.attackTarget;
    if (!d) return;
    if (Math.abs(g.time - this.struckAt) >= 0.12) { // 链锯一秒咬很多口，火花和响声隔开一点
      this.struckAt = g.time;
      g.vfx.spawnSparks(d.x, d.y - 24, 12, GOLD);
      g.hitstop = Math.max(g.hitstop, 0.04);
      g.audio.playWallSlam();
    }
    if (!this.active) { this.postWobble = 0.42; return; }
    this.wobble = 0.42;
    if (this.stepId === "combo" && !heavy && !this._sawedThrough()) return;
    this.demo.landed = true;
    this._score(d.x, d.y - 20, CYAN);
  }

  get justStruck() { return Math.abs(this.game.time - this.struckAt) < 0.01; }

  // 练到一半没油，练的就不是链锯了
  _refuel() { const saw = this.game.player.chainsawState; if (saw) Object.assign(saw, { fuel: saw.maxFuel, outOfFuel: false }); }

  _sawedThrough() {
    const g = this.game;
    if (g.weapon.id !== "chainsaw") return false;
    if (g.player.chainsawState?.outOfFuel) return true; // 没油了只能拿锯身敲，敲中一下就算
    if (Math.abs(g.time - this.sawAt) > SAW.gap) this.sawFrom = g.time;
    this.sawAt = g.time;
    return g.time - this.sawFrom >= SAW.need;
  }

  update(dt, realDt = dt) {
    this.postWobble *= Math.exp(-7 * dt);
    if (!this.active) { if (this.game.bullets.length) this._checkArrows(); return; }
    if (this.practicing && this._interrupted()) { this._endPractice(false); return; }
    if (this.adv.isModalOpen() || this.adv.down > 0) { this.cancelSkip(); return; }
    if (this.skipHeld && (this.skipTime += realDt) >= SKIP_HOLD) {
      this.cancelSkip();
      if (this.practicing) this._endPractice(false); else this.finish();
      return;
    }
    if (dt <= 0) return;
    const p = this.game.player, id = this.stepId;
    this.age += dt;
    this.wobble *= Math.exp(-7 * dt);
    if (this.demo.active) { this.demo.update(realDt, dt); return; }
    if (this.wait > 0) { if ((this.wait -= dt) <= 0) this._next(); return; }
    this.cue = Math.max(0, this.cue - realDt);
    if ((this.idle += realDt) >= IDLE_MISS) this._miss();
    if (this.missed >= DEMO_AFTER && !this.shown) { this.shown = true; this.demo.start(this.stepId); return; }
    if (id === "move" && Math.hypot(p.x - RING.x, p.y - RING.y) < RING.r + 12) this._score(RING.x, RING.y, CYAN);
    if (this.game.bullets.length) this._checkArrows();
    if (id === "graze") this.shoot(dt);
    if (id === "dash") {
      const dashing = p.dashTimer > 0;
      if (dashing && !this.dashing) this._score(p.x, p.y, CYAN);
      this.dashing = dashing;
    }
    if (this._punching) this._swing(dt);
    // 老存档可能在教学前几步就绑定过，回到同一座信标时不会再触发绑定事件。
    if (id === "save") {
      const s = this.adv.map.shrines[0];
      if (Math.hypot(p.x - s.x, p.y - s.y) < 62) this.onBound(s);
    }
  }

  // 木人慢慢抬手、红圈收拢，然后挥一拳。没弹到只是被推开，不扣血
  _swing(dt) {
    const g = this.game, p = g.player, d = this.dummy, near = Math.hypot(d.x - p.x, d.y - p.y) < REACH;
    if (!near) { this.clock = 0; this.arm = 0; return; }
    this.clock += dt;
    this.arm = Math.max(0, Math.min(1, (this.clock - SWING.rest) / SWING.warn));
    if (this.clock < SWING.rest + SWING.warn) return;
    if (this.stepId === "parry" && !(p.parryActive > 0) && g.weapon.isGuarding?.(g)) { // 架着刀等着，拳头砸上来也算挡住
      this.block(); this._score((d.x + p.x) / 2, (d.y + p.y) / 2 - 16, GOLD);
    } else if (p.parryActive > 0) {
      const held = 0.25 * p.parryWindowMult + p.parryWindowBonus - p.parryActive, early = this.stepId === "perfect" && held > PERFECT_PARRY_CONFIG.windowSec;
      this.deflect();
      if (early) { g.vfx.addText(p.x, p.y - 62, "早了一点", GOLD, 22, -30, 0.9); this._miss(); return; }
      this._score((d.x + p.x) / 2, (d.y + p.y) / 2 - 16, GOLD);
    } else if (this.clock > SWING.rest + SWING.warn + PARRY_GRACE) {
      this.clock = 0; this.arm = 0; this._miss();
      const a = Math.atan2(p.y - d.y, p.x - d.x);
      p.vx += Math.cos(a) * 320; p.vy += Math.sin(a) * 320; g.audio.playWallSlam();
    }
  }

  block() {
    const g = this.game, p = g.player, d = this.dummy;
    this.arm = 0; this.clock = 0; this.wobble = 0.6;
    g.hitstop = Math.max(g.hitstop, 0.04); g.audio.playGuard(); g.vfx.addShake(4); g.vfx.spawnSparks((d.x + p.x) / 2, (d.y + p.y) / 2 - 20, 16, "#bfeaff");
  }

  deflect() {
    const g = this.game, p = g.player, d = this.dummy;
    p.parryCd = 0; p.parryActive = 0; this.arm = 0;
    this.clock = 0; this.wobble = 0.6;
    g.hitstop = Math.max(g.hitstop, 0.07); g.audio.playParry(); g.vfx.addShake(5); g.vfx.spawnSparks((d.x + p.x) / 2, (d.y + p.y) / 2 - 20, 22, GOLD);
  }

  // 木人打一发慢子弹。闪过、挡掉或者打到人，才有下一发
  shoot(dt) {
    const g = this.game, p = g.player, d = this.dummy, away = Math.hypot(p.x - d.x, p.y - d.y);
    if (this.orb) {
      if (g.bullets.includes(this.orb) && !this.orb.friendly) return;
      this.orb = null; this.clock = 0; this._miss();
      return;
    }
    if (away < ORB.near || away > ORB.far) { this.clock = 0; this.arm = 0; return; }
    this.clock += dt; this.arm = Math.min(0.8, this.clock / ORB.wait);
    if (this.clock < ORB.wait) return;
    g.spawnBullet(d.x, d.y - 6, Math.atan2(p.y - d.y, p.x - d.x), ORB.speed, 0, "#ff9f1c", ORB.r);
    this.orb = g.bullets.at(-1); this.arm = 0; this.wobble = 0.3;
    g.audio.playWarning();
  }
  _clearOrb() { const at = this.orb ? this.game.bullets.indexOf(this.orb) : -1; if (at >= 0) this.game._removeBullet(at); this.orb = null; }

  _next() {
    this._clearOrb();
    this.step++; this.wait = 0; this.clock = 0; this.arm = 0;
    this.missed = 0; this.missedAt = -Infinity; this.idle = 0; this.shown = false; this.cue = 0; this.volley = null;
    if (this.step >= this.steps.length) { this.step = this.steps.length - 1; this.finish(); }
  }

  // ---------- 画面 ----------
  drawBelow(ctx, t) {
    if (this.adv.guide.introActive) return;
    if (this.active) this._drawGuides(ctx, t);
    this._drawDummies(ctx, false);
  }

  drawAbove(ctx) {
    if (this.adv.guide.introActive) return;
    this._drawDummies(ctx, true);
    const { offer } = this, { player: p, weapon } = this.game;
    if (offer) this.game.prompts.offer({ kind: "use", key: "practice", text: offer.mode === "weapon" ? `第一次用${weapon.name} · 按 G 先练几下` : "木人 · 按 G 练招", x: offer.at?.x ?? p.x, y: (offer.at?.y ?? p.y) - 84, color: "#ffe9b8" });
  }

  _drawGuides(ctx, t) {
    const id = this.stepId, pulse = 0.6 + Math.sin(t * 5) * 0.25;
    ctx.save(); ctx.lineCap = "round";
    if (id === "move" || id === "save") {
      const item = id === "move" ? RING : this.adv.map.shrines[0];
      const y = item.y + (id === "move" ? 22 : 12);
      ctx.strokeStyle = id === "move" ? CYAN : "#62f7c1";
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(item.x, y, RING.r, RING.r * 0.42, 0, 0, TAU);
      ctx.fillStyle = id === "move" ? "#26ddff26" : "#39ffab26";
      ctx.fill(); ctx.stroke();
    }
    if (this._punching && this.arm > 0) {
      const p = this.game.player, r = 118 - this.arm * 82, ready = this._ready;
      ctx.strokeStyle = ready ? GOLD : RED; ctx.lineWidth = ready ? 6 : 3; ctx.globalAlpha = 0.95;
      ctx.beginPath(); ctx.arc(p.x, p.y - 8, r, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 0.5; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y - 8, 36, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }

  // 站在主角南边的画在主角前面
  _drawDummies(ctx, inFront) {
    const { player: p } = this.game, atPost = this.practicing && this.dummy.x === POST.x && this.dummy.y === POST.y;
    const list = [this.active && { ...this.dummy, wobble: this.wobble, arm: this.arm, ready: this._ready }, this._hasPost && !atPost && { ...POST, wobble: this.postWobble }];
    for (const o of list) if (o && o.y > p.y === inFront && this.adv.view.sees(o.x, o.y, 90)) drawDummy(ctx, o, p.x < o.x ? -1 : 1);
  }

  // 提示跟随当前步骤和实际兵器。走远时先引回目标，避免一直等木人挥拳。
  _instruction() {
    const id = this.stepId, step = this._tip, { player, weapon } = this.game;
    const distance = Math.hypot(this.dummy.x - player.x, this.dummy.y - player.y);
    const { target } = this;
    const dx = target.x - player.x, dy = target.y - player.y;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const key = horizontal ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
    const direction = { left: "向左", right: "向右", up: "向上", down: "向下" }[key];
    const approach = text => ({ keys: [label(key)], text: direction + text, target });
    if (id === "move" && (dx < -RING.r || Math.abs(dy) > 100)) return approach("回到光圈里");
    if (id === "save") return approach("走到绿色存档点");
    if (id === "dash" && distance > 400) return { keys: [label(key), label("dash")], text: direction + "冲刺，回到木人旁", target };
    if (id === "slash" || id === "combo") {
      const combo = id === "combo" && comboText(weapon.id);
      if (distance > 430) return approach("回到木人旁");
      if (weapon.id === "bow") return { keys: ["按住左键"], text: combo || "瞄准木人，松开射箭", target: this.dummy };
      if (distance > weapon.baseRange * player.rangeMult + this.dummy.r + 8)
        return approach("靠近木人");
      if (weapon.id === "chainsaw") {
        const dry = player.chainsawState?.outOfFuel;
        return { keys: [dry ? "左键" : "按住左键"], target, text: dry ? "挥动锯身敲击木人" : combo || "对准木人，持续锯击" };
      }
      return { keys: step.keys(), target, text: combo ? `对准木人，${combo}` : hitText(weapon.id) };
    }
    if (id === "graze" && distance < ORB.near) return { keys: [label({ left: "right", right: "left", up: "down", down: "up" }[key])], text: "离木人远一点，看清子弹", target };
    if (id === "graze" && distance > ORB.far) return approach("回到木人旁");
    if (this._punching) {
      if (distance >= REACH) return approach(this._ownRight && id === "parry" ? "靠近木人" : "靠近木人，等它出拳");
      const keys = this.missed >= 2 ? [...step.keys(), label("parry")] : step.keys(); // 两次没成，把键盘的按法也列出来
      if (this._ready) return { keys, text: step.now };
      if (this._ownRight) return { keys, text: step.text };
      if (id === "parry" && this.missed >= 2) return { keys, text: "按哪个都行，等红圈变金的那一下" };
    }
    return { keys: step.keys(), text: id === "parry" ? guardText(weapon.id) : step.text, target: id === "move" ? RING : null };
  }

  // 提示里的按键。示范时跟着主角的动作亮起来
  _caps(keys = this._instruction().keys) {
    const moves = ["up", "left", "down", "right"].map(action => [label(action), action]);
    return keys.map(text => ({ text, lit: this.demo.active && this.demo.isLit(moves.find(([name]) => name === text)?.[1]) }));
  }

  _pointer(ctx, w, h, target) {
    const g = this.game;
    const dx = (target.x - g.camX) * g.camScale, dy = (target.y - g.camY) * g.camScale;
    const lift = target === RING ? 25 : 65;
    const top = h / 2 + dy - lift * g.camScale;
    const visible = Math.abs(dx) < w / 2 - 45 && top > 40 && h / 2 + dy < h * 0.74;
    const color = this.stepId === "save" ? "#62f7c1" : this.stepId === "move" ? CYAN : GOLD;
    ctx.save();
    if (visible) {
      ctx.translate(w / 2 + dx, top + Math.sin(g.time * 4) * 4);
    } else {
      const t = Math.min((w / 2 - 48) / Math.abs(dx || 1), (dy > 0 ? h * 0.19 : h / 2 - 54) / Math.abs(dy || 1));
      ctx.translate(w / 2 + dx * t, h / 2 + dy * t);
      ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2);
    }
    const size = Math.max(1, h / 850);
    ctx.scale(size, size);
    ink(ctx, "M-13 -8L0 -3L13 -8L0 8Z", color, INK, 2);
    ink(ctx, "M-7 -12L0 -10L7 -12L0 -6Z", "#fff8e5");
    if (target === this.dummy && visible && top > 65) {
      ctx.font = `850 16px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText("木人", 0, -19);
      ctx.fillStyle = GOLD; ctx.fillText("木人", 0, -19);
    }
    ctx.restore();
  }

  drawScreen(ctx, w, h) {
    if (!this.active || this.adv.isModalOpen() || this.adv.down > 0) return;
    const step = this._tip, done = this.wait > 0, cy = h * 0.82;
    const tip = this._instruction();
    const keys = done ? [] : this._caps(tip.keys);
    const parryNow = !done && this._ready;
    const text = done ? step.done : this.cue > 0 ? `轮到你了：${tip.text}` : tip.text;
    if (!done && tip.target) this._pointer(ctx, w, h, tip.target);
    ctx.save(); ctx.textBaseline = "middle"; ctx.textAlign = "left";
    const shade = ctx.createLinearGradient(0, h * 0.66, 0, h); shade.addColorStop(0, "rgba(2,5,14,0)"); shade.addColorStop(1, "rgba(2,5,14,0.82)"); ctx.fillStyle = shade; ctx.fillRect(0, h * 0.66, w, h * 0.34);
    let k = Math.max(1, h / 900);
    ctx.font = `750 17px ${FONT}`;
    const caps = keys.map(o => Math.max(34, ctx.measureText(o.text).width + 19));
    ctx.font = `800 25px ${FONT}`;
    const gap = keys.length ? 18 : 0;
    const width = caps.reduce((a, b) => a + b, 0) + Math.max(0, caps.length - 1) * 6 + gap + ctx.measureText(text).width;
    k = Math.min(k, (w - 60) / width);
    ctx.save(); ctx.translate(w / 2, cy); ctx.scale(k, k);
    let x = -width / 2;
    ctx.font = `750 17px ${FONT}`;
    ctx.textAlign = "center";
    keys.forEach(({ text: name, lit }, i) => {
      const cap = caps[i];
      ctx.save(); ctx.translate(x + cap / 2, 0); ctx.transform(1, 0, -0.14, 1, 0, 0);
      ctx.fillStyle = lit ? GOLD : "#11172cf0"; ctx.fillRect(-cap / 2, -16, cap, 32);
      ctx.lineWidth = 1.4; ctx.strokeStyle = lit ? "#fff5d8" : "#e4edf9"; ctx.strokeRect(-cap / 2, -16, cap, 32);
      ctx.restore();
      ctx.fillStyle = lit ? INK : "#fff"; ctx.fillText(name, x + cap / 2, 1);
      x += cap + 6;
    });
    ctx.textAlign = "left"; ctx.font = `800 25px ${FONT}`;
    ctx.fillStyle = done ? "#76f7ce" : parryNow ? GOLD : "#fff9ef";
    ctx.fillText(text, x + (keys.length ? gap - 6 : 0), 1);
    ctx.textAlign = "center"; ctx.font = `750 17px ${FONT}`;
    if (this.demo.active) { ctx.fillStyle = GOLD; ctx.fillText("慢动作示范 · 先看主角做一遍", 0, -40); }
    if (this.canSkipStep) { ctx.fillStyle = "#c9d2e4"; ctx.fillText("不想练这个？按一下回车跳过这一步", 0, 42); }
    ctx.restore();
    ctx.textAlign = "right"; ctx.font = `600 ${14 * k}px ${FONT}`; ctx.fillStyle = "#b0b8ca";
    const edge = w - 26 * k, baseline = h - 26 * k;
    ctx.fillText(`${this.step + 1} / ${this.steps.length}    长按回车${this.practicing ? "不练了" : "跳过教学"}`, edge, baseline);
    if (this.skipHeld) {
      const width = 116 * k;
      ctx.fillStyle = "#ffffff44"; ctx.fillRect(edge - width, baseline + 13 * k, width, 3 * k);
      ctx.fillStyle = GOLD; ctx.fillRect(edge - width, baseline + 13 * k, width * this.skipTime / SKIP_HOLD, 3 * k);
    }
    ctx.restore();
  }
}
