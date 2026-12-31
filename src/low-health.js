// 残血的感觉：心跳一直在、喘得重、装甲裂开冒火星，治好了就都没了。只看得出、听得见，走路和出手一点不慢。
// 红边和血条的跳动在 style.css，挨打那一下的心跳在 damage-feel.js，这里管的是一直持续的部分
export const LOW = Object.freeze({
  worn: 0.55, on: 0.3, // 血剩这么多：装甲开始裂；开始心跳和喘
  beat: [1.15, 0.66], gain: [0.16, 0.32], // 心跳隔多久、多响：刚进残血到快没了
  calm: 9, // 离开战斗这么久以后不再响，免得一路走一路吵
  breath: 1.5, spark: 0.8,
});
const mix = (a, b, k) => a + (b - a) * k;
const ratio = p => p.hp / Math.max(1, p.maxHp);
// 0 是没事，1 是快倒了
export const weariness = p => (p.hp > 0 ? Math.max(0, Math.min(1, (LOW.on - ratio(p)) / LOW.on)) : 0);
// 裂了几道：0 到 3
export const cracks = p => (p.hp <= 0 || ratio(p) > LOW.worn ? 0 : ratio(p) > LOW.on ? 1 : ratio(p) > LOW.on / 2 ? 2 : 3);

export class LowHealth {
  constructor(game) {
    this.game = game;
    this.rest();
    game.events.on("step", ({ dt }) => this._step(dt));
    for (const name of ["start", "title"]) game.events.on(name, () => this.rest());
  }
  rest() { this.beat = this.breath = this.spark = 0; this.quiet = 0; this.beats = 0; }

  _step(dt) {
    const g = this.game, p = g.player, { world: w } = g;
    if (dt <= 0 || !p || ratio(p) > LOW.on || p.hp <= 0 || w?.down > 0 || w?.lesson?.active) { this.beat = 0; this.quiet = 0; return; }
    const k = weariness(p);
    this.quiet = !w || w.busyNearby ? 0 : this.quiet + dt;
    if (this.quiet < LOW.calm && (this.beat -= dt) <= 0) {
      this.beat = mix(...LOW.beat, k); this.beats++;
      g.audio.playHeartbeat?.({ gain: mix(...LOW.gain, k), source: "lowHealth" });
    }
    const face = Math.cos(p.aimAngle) < 0 ? -1 : 1;
    if ((this.breath -= dt) <= 0) { this.breath = LOW.breath; for (let i = 0; i < 3; i++) g.vfx.spawnDust(p.x + face * 15, p.y - 20, "rgba(214,232,255,0.4)"); }
    if (!g.vfx.soft && (this.spark -= dt) <= 0) { this.spark = LOW.spark * (1.4 - k); g.vfx.spawnSparks(p.x - face * 6, p.y - 8, 3, "#ffb36b", -Math.PI / 2, 1.6, 40, 130); }
  }
}

// 裂口画在外侧的肩甲上，胸前会被手臂挡住。裂得深了边上还缺一块
const LINES = ["M-12 -14L-10.4 -11.6L-12 -9.8L-9.8 -7.6L-11 -5.4", "M-5 -13.8L-6.6 -11.6L-4.9 -9.6L-7.2 -7.2", "M-16.8 -6.6L-14 -8.2L-12 -9.8"];
export function drawCracks(g, ink, n) {
  if (n > 1) ink(g, "M-9.4 -15L-7.6 -12L-5.8 -15Z", "#070914");
  for (let i = 0; i < n; i++) { ink(g, LINES[i], null, "#070914", 2.4); ink(g, LINES[i], null, "#ff7a4c", 0.8); }
}
