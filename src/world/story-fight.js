// 主线里的一场架：走到地方才开打，一批倒下才来下一批。倒下了，站起来接着打没打完的那一批
import { createEnemy } from "../enemies.js";
import { unit } from "../registry.js";
import { FOLK } from "./city-data.js";
import { CHAPTER_1_STEPS } from "./story-ch1.js";
import { wavesOf } from "./varied.js";

const START = 270, STAY = 760; // 走到多近开打；开打后离多远算走开
const GAP = 0.8, WAKE = 0.55; // 两批之间歇多久；冒出来以后多久才动手
const BOW = 1.9; // 一对一的先亮名号，名牌看清了才动手
const RING = [150, 235]; // 出现在离玩家多远的圈里，不贴脸
const SPOTS = 16;
const RETRY = 0.2; // 死巷里没有合适落点时，一秒最多重试五次
const LOST = 2.2; // 小怪这么久看不见玩家，就翻过屋顶重新落到玩家附近；不然会卡在楼后面，「还剩 1 个」却找不到
const RESIDENTS = Object.values(FOLK);
const SPACE = 78; // 约一个人的高度，避免出场时叠在路人、油桶和同伴身上
const CLEAR = 420, SETTLE = 60; // 要打架的地方，平时的巡逻先不放；打完这么久以后再回来

const inside = (step, x, y) => !!step.fight && Math.hypot(step.x - x, step.y - y) < CLEAR;

export class StoryFight {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.reset();
  }

  reset() { this.id = ""; this.wave = 0; this.wait = 0; this.foes = []; this.running = false; }

  get step() {
    const { adv } = this, cur = adv.active && adv.map?.id === "city" ? adv.story.current : null;
    return cur?.fight && !adv.save.ch1Fights.includes(cur.id) ? cur : null;
  }

  // 这个档里，这一步来的是哪几批人
  _waves(step) { return wavesOf(step.fight, step.id, this.adv.save.worldSeed); }

  // 给目标卡用：第几批，还剩几个
  get status() {
    const { step } = this;
    if (!step || this.id !== step.id || !this.running) return "";
    const total = this._waves(step).length;
    return total > 1 ? `第 ${this.wave + 1}/${total} 批 · 还剩 ${this.foes.length} 个` : ""; // 一对一的标题里已经写着了
  }

  // 打了几批就走开了，还剩几批没打。0 是还没开始，或者正在打
  get owed() {
    const { step } = this;
    return step && this.id === step.id && this.wave > 0 && !this.running ? this._waves(step).length - this.wave : 0;
  }

  // 正在打的时候，路标指着最近的那只
  get nearest() {
    const p = this.game.player, far = e => Math.hypot(e.x - p.x, e.y - p.y);
    return this.running && this.foes.length ? this.foes.reduce((a, b) => (far(b) < far(a) ? b : a)) : null;
  }

  update(dt) {
    const { step, adv, game: g } = this, p = g.player;
    if (!step) { if (this.id) this.clear(); return; }
    if (this.id !== step.id) { this.clear(); this.id = step.id; }
    if (adv.down > 0) { this._dismiss(); return; }
    this.foes = this.foes.filter(e => e.hp > 0 && g.enemies.includes(e));
    if (this.running) {
      if (this.foes.length) { this._bringBack(dt); return; }
      this.running = false; this.wave++; this.wait = GAP;
      if (this.wave >= this._waves(step).length) this._won(step);
      return;
    }
    if ((this.wait -= dt) > 0) return;
    if (Math.hypot(p.x - step.x, p.y - step.y) < (this.wave ? STAY : START)) this._spawn({ ...step.fight, waves: this._waves(step) });
  }

  clear() { this._dismiss(); this.reset(); }

  _bringBack(dt) {
    const { step, adv, game: g } = this, p = g.player;
    if (Math.hypot(p.x - step.x, p.y - step.y) > STAY) return; // 玩家自己走开了就不追
    for (const e of this.foes) {
      e.hidden = adv.map.sight(p.x, p.y, e.x, e.y) ? 0 : (e.hidden || 0) + dt;
      if (e.hidden < LOST) continue;
      const spot = this._spot(Math.atan2(e.y - p.y, e.x - p.x), 0, this._taken(e), e.r);
      if (!spot) { e.hidden = LOST - RETRY; continue; }
      g.vfx.addRing(e.x, e.y, 58, e.color, 4, 0.36);
      Object.assign(e, spot, { vx: 0, vy: 0, safeX: undefined, hidden: 0, state: "idle", stateTimer: WAKE });
      this._land(e);
    }
  }

  // 路人、存档点、油桶和同伴站着的地方
  _taken(except = null) {
    const { adv, game: g } = this;
    return [...RESIDENTS, ...adv.map.shrines, ...g.barrels.filter(b => b.hp > 0), ...this.foes.filter(e => e !== except)];
  }

  _land(e) { this.game.vfx.addRing(e.x, e.y, 58, e.color, 4, 0.36); this.game.vfx.spawnSparks(e.x, e.y, 8, e.color); }

  // 巡逻的这个位置要留给还没打的架
  reserves([, x, y]) {
    const { adv } = this;
    return adv.map.id === "city" && !adv.save.ch1Done && CHAPTER_1_STEPS.some((o, i) => i >= adv.save.ch1Step && inside(o, x, y) && !adv.save.ch1Fights.includes(o.id));
  }

  _won(step) {
    const { adv } = this;
    adv.save.ch1Fights = [...adv.save.ch1Fights, step.id];
    adv.respawns.push(...adv.spread(adv.patrols.filter(spec => inside(step, spec[1], spec[2]) && !this.reserves(spec))).map(spec => ({ spec, wait: SETTLE })));
    adv._persist();
  }

  // 收走还没打完的，这一批下次重来
  _dismiss() {
    if (this.foes.length) this.game.enemies = this.game.enemies.filter(e => !this.foes.includes(e));
    this.foes = []; this.running = false; this.wait = GAP;
  }

  _spawn({ waves, hp = 1, name }) {
    const { adv, game: g } = this, p = g.player, types = waves[this.wave], alone = types.length === 1, turn = Math.atan2(p.vy || 0, p.vx || 1);
    // 整批先找好落脚点，玩家退入死巷时稍等再试，不能生成半批或把几只叠到同一个街口。
    const occupied = this._taken();
    const spots = [];
    for (let i = 0; i < types.length; i++) {
      const spot = this._spot(turn + (i / types.length) * Math.PI * 2, i, occupied, alone ? 26 : 21);
      if (!spot) { this.wait = RETRY; return; }
      spots.push(spot);
      occupied.push(spot);
    }
    this.foes = types.map((type, i) => {
      const { x, y } = spots[i], t = adv.map.tier(x, y);
      const e = createEnemy(type, x, y, t * t * (g.difficulty.hpMult || 1) * hp, { speedMult: (g.difficulty.speedMult || 1) * (0.94 + t * 0.11), warm: true });
      Object.assign(e, { alert: true, state: "idle", stateTimer: alone ? BOW : WAKE + i * 0.18, fight: this.id, champion: alone });
      this._land(e);
      return e;
    });
    g.enemies.push(...this.foes);
    this.running = true;
    g.audio.playWarning();
    if (alone) g.showBanner("", name || unit(types[0]).name, "一对一");
  }

  _spot(angle, i, occupied, radius) {
    const { map } = this.adv, p = this.game.player;
    const fits = (x, y, r) => map.walkable(x, y, r) && map.sight(p.x, p.y, x, y)
      && !occupied.some(o => Math.hypot(x - o.x, y - o.y) < SPACE);
    for (let k = 0; k < SPOTS; k++) {
      const a = angle + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI * 2 / SPOTS), r = RING[(i + k) % 2];
      const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      if (fits(x, y, 26)) return { x, y };
    }
    // 码头窄巷宽约 46。沿街巷轴线再试，必要时让第三只站到后排。
    for (const d of [...RING, 320, 400]) for (const offset of [0, -8, 8, -16, 16, -32, 32]) {
      for (const delta of [d, -d]) {
        if (fits(p.x + delta, p.y + offset, radius)) return { x: p.x + delta, y: p.y + offset };
        if (fits(p.x + offset, p.y + delta, radius)) return { x: p.x + offset, y: p.y + delta };
      }
    }
  }
}
