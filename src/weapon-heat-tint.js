// 兵器打热：连着打中就升温，停手就凉。热了以后兵器扫过的范围变红，脚下的小条显示打到多热，满了伤害再高一点。
// 只给攻击范围上色，不在兵器上另外画东西：以前弓打热了前面会长出一把刀
const GAIN = { hit: 0.09, crit: 0.14, parry: 0.24, saw: 0.05, slam: 0.22, bigSlam: 0.36 };
const BOW_SHARE = 3;        // 弓一秒才一箭，一箭顶三刀，不然永远打不热
const SAME_BLOW = 0.05;     // 这么短的时间里打中好几个，只算一下
const HOLD = 0.7;           // 打中以后多久才开始凉
const COOL = { slow: 0.16, fast: 0.24 }; // 每秒凉多少，越热凉得越快
export const HOT = 0.66;    // 到这里就算打热了
export const HOT_DAMAGE = 1.1;
const EMBER = "#ff3a22";
export const METER = { w: 52, h: 5, drop: 44, underFuel: 54, slant: 3, visibleFrom: 0.05, solidFrom: 0.15 }; // 在脚下的冲刺格下面；链锯那里先让给油量

const clamp01 = v => Math.max(0, Math.min(1, v));

// 主角的刀光、枪线、箭用这个取颜色：平时是兵器自己的颜色，打热了变红
export const heatedColor = (color, temp = 0) => (temp >= HOT ? EMBER : color);

// 脚下的斜角细条，热度和链锯的油量共用。from、to 是从左边算起的长度，grow 是往外多画多少
export function slantBar(ctx, x, y, from, to, grow, color) {
  const { h, slant } = METER;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + from + slant - grow, y - grow); ctx.lineTo(x + to + slant + grow, y - grow);
  ctx.lineTo(x + to + grow, y + h + grow); ctx.lineTo(x + from - grow, y + h + grow);
  ctx.closePath(); ctx.fill();
}

export class WeaponHeatTintMode {
  constructor(game) {
    this.game = game;
    this.temp = 0;
    this.hold = 0;
    this.lastBlow = 0;
    window.__STARBLADE_WEAPON_TINT__ = this;
    const on = (name, fn) => game.events.on(name, fn);
    for (const name of ["start", "title"]) on(name, () => this.reset());
    on("before:hit", d => { if (this.hot && game.world?.active) d.damage *= HOT_DAMAGE; });
    on("hit", ({ isCrit }) => this._struck(isCrit));
    on("hammer:slam", ({ slam }) => this.add(slam?.isHeavy || slam?.armorShattered ? GAIN.bigSlam : GAIN.slam));
    on("chainsaw:tick", () => this.add(GAIN.saw));
    on("chainsaw:wall_slide", () => this.add(GAIN.saw));
    on("parry", () => this.add(GAIN.parry));
    on("step", ({ dt }) => this.step(dt));
  }

  get hot() { return this.temp >= HOT; }

  reset() { this.temp = this.hold = this.lastBlow = 0; this._share(); }

  _struck(isCrit) {
    const { game: g } = this, since = g.time - this.lastBlow;
    if (since >= 0 && since < SAME_BLOW) return;
    this.lastBlow = g.time;
    this.add((isCrit ? GAIN.crit : GAIN.hit) * (g.weapon.id === "bow" ? BOW_SHARE : 1));
  }

  add(amount) {
    const wasHot = this.hot, { game: g } = this, p = g.player;
    this.temp = clamp01(this.temp + amount);
    this.hold = HOLD;
    this._share();
    if (!wasHot && this.hot && g.world?.active) g.vfx.addText(p.x, p.y - 58, `打热了，伤害 +${Math.round((HOT_DAMAGE - 1) * 100)}%!`, "#ff6a3d", 18, -36, 0.9);
  }

  step(dt) {
    if (this.hold > 0) this.hold = Math.max(0, this.hold - dt);
    else this.temp = Math.max(0, this.temp - (COOL.slow + this.temp * COOL.fast) * dt);
    this._share();
  }

  // 刀光颜色、热浪和灯光都看这个数
  _share() {
    this.game.vfx.heat = this.temp;
    if (this.game.player) this.game.player.weaponHeat = this.temp;
  }

  // 脚下的热度条：凉的时候不显示
  drawMeter(ctx) {
    const { temp, game: g } = this, p = g.player;
    if (temp < METER.visibleFrom || g.world.down > 0) return;
    const { w } = METER, x = p.x - w / 2, y = p.y + (g.weapon.id === "chainsaw" ? METER.underFuel : METER.drop);
    const bar = (from, to, grow, color) => slantBar(ctx, x, y, from, to, grow, color);
    ctx.save();
    ctx.globalAlpha = Math.min(1, temp / METER.solidFrom);
    bar(0, w, 1.6, "rgba(5,8,18,0.82)");
    bar(0, w * temp, 0, this.hot ? EMBER : "#ff9a4a");
    bar(w * HOT, w * HOT + 1.4, 0.6, "#fff4dc"); // 过了这条线就算打热
    ctx.restore();
  }
}
