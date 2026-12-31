// 战后痕迹：打过的地方留下刀痕、裂纹、焦痕、碎玻璃，路灯和汽车会坏，冰霜慢慢化掉。
// 只是样子：不挡路、不伤人、不进存档。每张图各记各的，满了就从最旧的开始淡掉。
import { fxRandom } from "./rng.js";
import { stamp, VARIANTS } from "./battle-marks-art.js";

export const MARKS = Object.freeze({
  max: 90, fade: 24, // 一张图最多留这么多；最旧的这些依次变淡
  near: 34, // 同一种痕迹离得这么近就合成一处，不叠成一团
  melt: 16, shrink: 0.4, // 冰霜化掉要多久、化的时候缩多少
  alpha: 0.64, squash: 0.8, // 地面是斜着看的，圆的要压扁一点
  dark: 96, // 路灯灭了，地上暗下去多大一圈
  lamp: 2, car: [1, 5], // 挨几下算坏；钝器一下顶两下
  ripple: 0.34, // 震开的那一圈多久散掉
  quiet: 0.14, // 大招连着打，隔这么久才留一处
});
const BLUNT = new Set(["hammer", "gauntlets", "anchor", "bulwark"]);
const keyOf = o => `${o.x},${o.y}`;
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const newStore = () => ({ list: [], lamps: new Map(), cars: new Map() });

export class BattleMarks {
  constructor(game) {
    this.game = game;
    this.wipe();
    const on = (name, run) => game.events.on(name, data => { if (this.ready) run(data); });
    on("slash", data => this._swing(data));
    on("hit", data => this._hit(data));
    on("right", ({ foes }) => { if (BLUNT.has(game.weapon.style)) this.add("crack", foes[0].x, foes[0].y, { size: 92 }); });
    on("kill", ({ enemy, isBarrelKill }) => this._kill(enemy, isBarrelKill));
    on("barrel", ({ barrel }) => { this.add("scorch", barrel.x, barrel.y, { size: 128 }); this._smash(barrel.x, barrel.y, 170, 2); });
    on("strike:land", ({ x, y, r }) => { this.add("crack", x, y, { size: clamp(r * 1.05, 70, 180) }); this._smash(x, y, r, 2); });
    game.events.on("step", () => { this._dress(); this._melt(); });
    for (const name of ["start", "title"]) game.events.on(name, () => this.wipe());
  }

  get map() { return this.game.world?.map; }
  get ready() { return !!this.map && !this.game.world.lesson?.active; }
  get store() {
    const id = this.map?.id ?? "";
    if (!this.stores.has(id)) this.stores.set(id, newStore());
    return this.stores.get(id);
  }
  get list() { return this.store.list; }

  // 地上荡开的一圈：画在红色预警下面，同时只有一圈
  ripple(x, y, radius) { this.ripples = [{ x, y, radius, at: this.game.time }]; }

  wipe() { this.ripples = []; this.stores = new Map(); this.swing = null; this.ultAt = -Infinity; this.dressed = null; this._dress(); }

  // 留下一处。半空、墙里、楼里都不留。留下了返回 true
  add(kind, x, y, { size = 100, angle = fxRandom() * Math.PI * 2 } = {}) {
    if (!this.map?.walkable(x, y, 6)) return false;
    const store = this.store, old = store.list.find(m => m.kind === kind && Math.hypot(m.x - x, m.y - y) < MARKS.near);
    const mark = { kind, x, y, angle, size: Math.max(size, old?.size || 0), born: this.game.time, look: Math.floor(fxRandom() * VARIANTS) };
    store.list = [...store.list.filter(m => m !== old), mark].slice(-MARKS.max);
    return true;
  }

  // 还看得见多少：1 是刚留下的，快排到名额外面的趋近 0，冰霜跟着时间化掉
  strength(mark, index = this.list.indexOf(mark)) {
    const rank = index + MARKS.max - this.list.length;
    const kept = Math.min(1, (rank + 1) / MARKS.fade);
    return mark.kind === "frost" ? kept * Math.pow(Math.max(0, 1 - this._thaw(mark)), 0.7) : kept;
  }
  _thaw(mark) { return clamp((this.game.time - mark.born) / MARKS.melt, 0, 1); }

  _swing({ player: p, weapon, attack, radius }) {
    this.swing = attack.isHeavy ? { radius } : null;
    if (!attack.isHeavy) return;
    const blunt = BLUNT.has(weapon.style), reach = Math.min(radius * 0.62, 96);
    if (blunt) this.add("crack", p.x + Math.cos(attack.aim) * reach, p.y + Math.sin(attack.aim) * reach, { size: clamp(radius * 0.62, 72, 118) });
    this._smash(p.x, p.y, radius, blunt ? 2 : 1, attack.aim);
  }

  _hit({ enemy: e, cause }) {
    const g = this.game, blunt = BLUNT.has(g.weapon.style), angle = cause?.angle ?? g.player.aimAngle;
    if (cause?.ult && g.time - this.ultAt >= MARKS.quiet) {
      this.ultAt = g.time;
      this.add(g.player.ult?.hero === "yuki" || e.chillTimer > 0 ? "frost" : blunt ? "crack" : "slash", e.x, e.y, { size: 126, angle });
      return;
    }
    if (blunt || !this.swing || !cause?.slash || !cause.isHeavy) return;
    this.add("slash", e.x, e.y + e.r * 0.4, { size: clamp(this.swing.radius * 0.72, 70, 130), angle });
    this.swing = null; // 一刀只留一道，扫到五个人也不会画五道
  }

  _kill(e, byBarrel) {
    if (byBarrel) return; // 油桶自己已经留了焦痕
    const g = this.game, { style } = g.weapon, size = e.isBoss ? 170 : e.elite ? 120 : style === "bow" ? 58 : 84;
    const kind = e.chillTimer > 0 ? "frost" : style === "bow" || BLUNT.has(style) ? "crack" : "slash"; // 箭扎出来的是小坑
    this.add(kind, e.x, e.y + e.r * 0.4, { size, angle: Math.atan2(e.y - g.player.y, e.x - g.player.x) });
  }

  // 打到路灯和汽车。facing 有值就只算身前这半边
  _smash(x, y, reach, power, facing = null) {
    const view = this.game.world.view, { lamps, cars } = this.store;
    const touches = (ox, oy) => Math.hypot(ox - x, oy - y) <= reach && (facing === null || Math.hypot(ox - x, oy - y) < 30 || turn(Math.atan2(oy - y, ox - x), facing) < 1.1);
    let broke = null;
    for (const l of view.lamps) if (!l.broken && touches(l.x, l.y)) { lamps.set(keyOf(l), (lamps.get(keyOf(l)) || 0) + power); if (lamps.get(keyOf(l)) >= MARKS.lamp) broke = { x: l.x, y: l.y, top: l.y - 30 }; }
    for (const o of view.props) {
      const nx = clamp(x, o.x, o.x + o.w), ny = clamp(y, o.y, o.y + o.d);
      if (o.kind !== "car" || !touches(nx, ny)) continue;
      const was = this._dents(cars.get(keyOf(o)));
      cars.set(keyOf(o), (cars.get(keyOf(o)) || 0) + power);
      if (this._dents(cars.get(keyOf(o))) > was) broke = { x: nx, y: y > o.y + o.d ? o.y + o.d + 16 : ny, top: ny };
    }
    if (!broke) return;
    const g = this.game;
    if (!this.add("glass", broke.x, broke.y + 6, { size: 76 })) this.add("glass", x, y, { size: 76 });
    g.vfx.spawnSparks(broke.x, broke.top, 12, "#bfe6ff", null, Math.PI * 2, 90, 300);
    g.audio.playShieldBreak({ x: broke.x, y: broke.y });
    this.dressed = null; this._dress();
  }
  _dents(hits = 0) { return MARKS.car.filter(n => hits >= n).length; }

  // 把坏掉的路灯和汽车换上去；换图、重新开始时也走这里
  _dress() {
    const view = this.game.world?.view;
    if (!view || this.dressed === view) return;
    this.dressed = view;
    const whole = view.whole ??= { lamps: view.lamps, props: view.props }, { lamps, cars } = this.store;
    view.lamps = whole.lamps.map(l => ((lamps.get(keyOf(l)) || 0) >= MARKS.lamp ? { ...l, broken: true } : l));
    view.props = whole.props.map(o => { const dents = this._dents(cars.get(keyOf(o))); return dents ? { ...o, dents } : o; });
    view.drawMarks = ctx => this.draw(ctx, view);
  }

  _melt() {
    if (this.ripples.some(o => this.game.time - o.at >= MARKS.ripple)) this.ripples = [];
    const store = this.store, gone = m => m.kind === "frost" && this._thaw(m) >= 1;
    if (store.list.some(gone)) store.list = store.list.filter(m => !gone(m));
  }

  // 画在地面之后、摊位汽车和人之前（CityView.below 会来叫）
  draw(ctx, view = null) {
    for (const o of this.ripples) {
      const k = clamp((this.game.time - o.at) / MARKS.ripple, 0, 1), r = o.radius * (0.35 + 0.65 * (1 - (1 - k) ** 3));
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.6; ctx.strokeStyle = "#8ea6c4"; ctx.lineWidth = 7 * (1 - k) + 1.5;
      ctx.beginPath(); ctx.ellipse(o.x, o.y, r, r * MARKS.squash, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    for (const l of view?.lamps || []) if (l.broken && view.sees(l.x, l.y, MARKS.dark)) ctx.drawImage(stamp("dark", 0), l.x - MARKS.dark, l.y - MARKS.dark * 0.7, MARKS.dark * 2, MARKS.dark * 1.6);
    for (const [i, m] of this.list.entries()) {
      if (view && !view.sees(m.x, m.y, m.size)) continue;
      const s = m.size * (m.kind === "frost" ? 1 - MARKS.shrink * this._thaw(m) : 1);
      ctx.save();
      ctx.globalAlpha = MARKS.alpha * this.strength(m, i);
      ctx.translate(m.x, m.y); ctx.scale(1, MARKS.squash); ctx.rotate(m.angle);
      ctx.drawImage(stamp(m.kind, m.look), -s, -s, s * 2, s * 2);
      ctx.restore();
    }
  }
}
