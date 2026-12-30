// 教学里的慢动作示范：连着三次没做到，主角自己做一遍，按键跟着亮。
// 用的是真实的操作和动作，十把兵器都不用另画；做到了不算玩家做到，演完就把操作还给玩家
const STROLL = 1.1; // 走路只示范一段，剩下的留给玩家自己走
const WALK_LIMIT = 3.2; // 隔着东西走不过去就不演了，不能一直占着操作
const LEAD = 0.45; // 站定以后停一下再动手，看得清是从哪里开始的
const HOLD = { bow: 0.75, chainsaw: 0.9 }; // 要按住的兵器按多久
const AFTER = { slash: 1.2, dash: 1.1, parry: 1 };
const PUNCH = { raise: 1.5, gold: 0.75, ready: 0.92 }; // 木人慢慢抬手，变金后停住，让人看清是这一刻
const SLOW = 0.12;
const DIRECTIONS = [["KeyD", "right", (x, y) => x > 14], ["KeyA", "left", (x, y) => x < -14], ["KeyS", "down", (x, y) => y > 14], ["KeyW", "up", (x, y) => y < -14]];

export class LessonDemo {
  constructor(lesson) {
    this.lesson = lesson;
    this.game = lesson.game;
    this.clear();
  }

  get active() { return !!this.id; }

  clear() { this.id = ""; this.stage = ""; this.t = 0; this.pressing = false; this.steering = []; this.fired = false; }

  start(id) {
    const g = this.game;
    this.clear();
    this.id = id;
    this.stage = "walk";
    g._clearInputs(); g.keys.clear();
    g.player.dashes = g.player.maxDashes;
  }

  stop() {
    if (!this.active) return;
    const g = this.game;
    g._clearInputs(); g.keys.clear();
    g.slowMoTimer = 0; g.audio.setSlowMo(false);
    this.lesson.arm = 0;
    this.clear();
  }

  // 现在亮着的键：走路时亮方向键，动手时亮那一个
  isLit(action) { return this.steering.includes(action) || (this.pressing && !action); }

  update(realDt) {
    this.t += realDt;
    if (this.stage === "walk") this._walk();
    else this[`_${this.id}`]();
  }

  _slow() {
    const g = this.game;
    if (g.slowMoTimer <= 0) g.audio.setSlowMo(true);
    g.slowMoTimer = Math.max(g.slowMoTimer, SLOW);
  }

  _steer(dx, dy) {
    const { keys } = this.game, held = DIRECTIONS.filter(([, , wanted]) => wanted(dx, dy));
    for (const [code] of DIRECTIONS) keys.delete(code);
    for (const [code] of held) keys.add(code);
    this.steering = held.map(([, action]) => action);
  }

  _aim({ x, y }) {
    const g = this.game;
    g.mouseX = g.viewW / 2 + (x - g.camX) * g.camScale;
    g.mouseY = g.viewH / 2 + (y - g.camY) * g.camScale;
  }

  // 走到动手的位置。走路那两步只走一段就停
  _walk() {
    const { player: p, weapon } = this.game, target = this.lesson.target, dx = target.x - p.x, dy = target.y - p.y, away = Math.hypot(dx, dy);
    const strolling = this.id === "move" || this.id === "save";
    const reach = { move: 95, save: 125, slash: weapon.id === "bow" ? 300 : weapon.baseRange * p.rangeMult * 0.7 + target.r, dash: 105, parry: 95 }[this.id];
    const there = away <= reach;
    if (!there && this.t < (strolling ? STROLL : WALK_LIMIT)) { this._steer(dx, dy); this._aim(target); return; }
    this._steer(0, 0);
    if (strolling || !there) { this.lesson.endDemo(); return; }
    this.stage = "act"; this.t = 0;
  }

  _slash() {
    const g = this.game, held = HOLD[g.weapon.id] || 0, until = LEAD + held;
    this._aim(this.lesson.dummy);
    this.lesson._checkArrows();
    this.pressing = this.t >= LEAD && this.t < Math.max(until, LEAD + 0.35);
    if (g.weapon.id !== "bow" || this.t >= until) this._slow(); // 拉弓照常速，松手那一下才慢
    if (!this.fired && this.t >= LEAD) {
      this.fired = true;
      if (!held) g.buffers.slash = 0.14;
      else { g.lmbDown = true; if (g.weapon.chargePrimary) g.weapon.onPrimaryDown(g); }
    }
    if (g.lmbDown && this.t >= until) { g.lmbDown = false; if (g.weapon.chargePrimary) g.weapon.onPrimaryUp(g); }
    if (this.t >= until + AFTER.slash) this.lesson.endDemo();
  }

  _dash() {
    const g = this.game, { player: p } = g, { dummy } = this.lesson;
    this._slow();
    if (!this.fired) this._aim(dummy);
    if (!this.fired && this.t >= LEAD) { this.fired = true; this._steer(dummy.x - p.x, 0); g.buffers.dash = 0.14; }
    else if (this.fired && p.dashTimer > 0) this._steer(0, 0);
    this.pressing = this.fired && this.t < LEAD + 0.45;
    if (this.t >= LEAD + AFTER.dash) this.lesson.endDemo();
  }

  _parry() {
    const g = this.game, l = this.lesson, gold = PUNCH.raise + PUNCH.gold;
    this._slow();
    this._aim(l.dummy);
    if (this.fired) { if (g.player.parryActive > 0 && l.arm > 0) l.deflect(); }
    else l.arm = Math.min(PUNCH.ready, (this.t / PUNCH.raise) * PUNCH.ready);
    this.pressing = this.t >= PUNCH.raise && this.t < gold + 0.3;
    if (!this.fired && this.t >= gold) { this.fired = true; g.player.parryCd = 0; g.buffers.parry = 0.14; }
    if (this.t >= gold + AFTER.parry) this.lesson.endDemo();
  }
}
