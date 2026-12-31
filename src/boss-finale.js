// 首领斩杀：最后一击先不结算。画面照常上色，放慢、拉近，看清兵器和动作；
// 打中的那一下整屏切成剪影，只剩兵器的轨迹和首领的轮廓；然后回到原来的画面，这一击才真正算数，首领倒下。
// 只有首领真的会死才演，破防、变阶段、投影和小怪都不演
import { renderUnitImage } from "./content/unit-image.js";
import { drawRonin } from "./world/ronin.js";

const AIM = 0.5, CUT = 0.36; // 看清动作多久，剪影停多久
const AFTER_ULT = 0.7, QUICK = 0.12; // 大招的切入图刚收，这么久以内打死的就不再慢慢拉近，直接切剪影
const SLOW = 0.24, ZOOM = 1.34, SWING_LEFT = 0.35; // 切剪影时这一刀还剩多少没挥完，刀正好在半空
const NEAR = 260; // 比这近算是当面砍的，镜头对着两个人中间
const BODY = 2.6, IMAGE = 512, RIM = 3;
const BOLD = { back: "#e5173c", band: "#ff4a62" }, CALM = { back: "#4a566f", band: "#5d6a85" }; // 关了闪光就用灰的
const INK = "#07060d", PALE = "#fff7ec";
const TAU = Math.PI * 2;
const ease = k => 1 - (1 - Math.max(0, Math.min(1, k))) ** 3;
const mix = (a, b, k) => a + (b - a) * k;

export class BossFinale {
  constructor(game) {
    this.game = game;
    this.scene = null;
    game.events.on("title", () => this.clear());
    game.events.on("start", () => this.clear());
  }

  get active() { return !!this.scene; }
  get cutting() { return this.active && this.scene.t >= this.scene.aim; }

  // 打死他这一战就结束的那个首领
  _isLast(e) {
    const { world, enemies } = this.game;
    if (world) return e === world.boss || !!(e.isLord && e.key);
    return e.isBoss && !enemies.some(o => o !== e && o.isBoss && o.hp > 0);
  }

  // 这一击会打死首领：先记下来，演完再打。返回 true 表示现在先别结算。直接调用伤害的地方（不在一步模拟里）照旧立刻结算
  begin(e, strike) {
    const g = this.game, p = g.player;
    if (this.active) return e === this.scene.e;
    if (e.finaleDone || !g.simulating || g.sandbox || g.retroV1 || g.mode !== "playing" || g.world?.down > 0 || p.hp <= 0 || !this._isLast(e)) return false;
    const away = Math.hypot(e.x - p.x, e.y - p.y), close = away - e.r < NEAR;
    const aim = p.ult?.phase === "on" && p.ult.t < AFTER_ULT ? QUICK : AIM;
    this.scene = {
      e, strike, t: 0, aim, close, away, angle: Math.atan2(e.y - p.y, e.x - p.x),
      from: { x: g.camX, y: g.camY, scale: g.camScale },
      to: { x: mix(p.x, e.x, close ? 0.5 : 0.8), y: mix(p.y, e.y, close ? 0.5 : 0.8), scale: g.camScale * ZOOM },
      swingRate: p.slashSwingTimer > 0 ? p.slashSwingTimer * (1 - SWING_LEFT) / aim : 0,
      figures: null,
    };
    g.duelIntro?.hide?.(); // 开场的对决画面还没收完就打死了，别让它挡着
    document.body.classList.add("finale-on");
    g.audio.setSlowMo(true);
    return true;
  }

  clear() {
    if (!this.active) return;
    this.scene = null;
    document.body.classList.remove("finale-on");
    this.game.audio.setSlowMo(false);
  }

  // 演出时别的都停着，只有主角这一刀和火花慢慢走
  step(realDt) {
    const g = this.game, p = g.player, s = this.scene, before = s.t, dt = realDt * SLOW;
    s.t += realDt;
    if (s.t < s.aim) {
      const k = ease(s.t / s.aim);
      g.time += dt;
      p.slashSwingTimer = Math.max(0, p.slashSwingTimer - s.swingRate * realDt);
      g.camX = mix(s.from.x, s.to.x, k); g.camY = mix(s.from.y, s.to.y, k); g.camScale = mix(s.from.scale, s.to.scale, k);
      g.vfx.update(dt, dt);
      return;
    }
    if (before < s.aim) { g.audio.playExecute(); g.audio.playShieldBreak(); }
    if (s.t >= s.aim + CUT) this._finish();
  }

  // 回到原来的画面，刚才那一击现在才算
  _finish() {
    const g = this.game, { e, strike, from, angle } = this.scene;
    this.clear();
    if (!g.world) g.camScale = from.scale; // 冒险里镜头会自己慢慢退回去
    e.finaleDone = true;
    g.simulating = true;
    try {
      strike();
      if (g.enemies.includes(e)) { e.hp = 0; g._killEnemy(e, false, { slash: true, angle }); }
    } finally { g.simulating = false; }
  }

  // ---------- 剪影 ----------
  draw(ctx, w, h) {
    const g = this.game, s = this.scene, k = Math.min(1, (s.t - s.aim) / CUT), look = g.vfx.soft ? CALM : BOLD;
    s.figures ||= this._figures(w, h);
    const punch = 1 + (1 - ease(k * 2.4)) * 0.07, long = Math.hypot(w, h);
    const to = (x, y) => [w / 2 + (x - g.camX) * g.camScale, h / 2 + (y - g.camY) * g.camScale];
    const [px, py] = to(g.player.x, g.player.y), [ex, ey] = to(s.e.x, s.e.y);
    ctx.save();
    ctx.fillStyle = look.back; ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2); ctx.scale(punch, punch); ctx.translate(-w / 2, -h / 2);
    // 顺着出刀的方向一道宽斜带
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(s.angle);
    ctx.fillStyle = look.band; ctx.beginPath(); ctx.moveTo(-long, -h * 0.06); ctx.lineTo(long, -h * 0.2); ctx.lineTo(long, h * 0.2); ctx.lineTo(-long, h * 0.06); ctx.fill();
    ctx.restore();
    const swept = s.close && s.swingRate > 0, grown = ease(k * 3);
    if (swept) this._crescent(ctx, s, px, py, grown);
    ctx.drawImage(s.figures.boss, 0, 0, w, h);
    // 一道细切痕穿过首领。当面砍的斜着划开，远处打中的顺着飞来的方向贯穿
    this._cut(ctx, ex, ey, s.angle + (swept ? Math.PI * 0.36 : 0), (swept ? s.e.r * 3.4 * g.camScale : long) * grown, (swept ? 3.2 : 4.5) * g.camScale);
    ctx.drawImage(s.figures.hero, 0, 0, w, h);
    ctx.restore();
  }

  // 兵器扫过的弯月，在两个人后面
  _crescent(ctx, s, x, y, k) {
    const r = (s.away + s.e.r * 1.9) * this.game.camScale, start = -1.35, end = start + 2.7 * k, middle = (start + end) / 2;
    const at = (angle, radius) => [Math.cos(angle) * radius, Math.sin(angle) * radius], head = at(start, r), tip = at(end, r), inner = at(middle, r * 0.78);
    ctx.save();
    ctx.translate(x, y); ctx.rotate(s.angle);
    ctx.fillStyle = PALE;
    ctx.beginPath(); ctx.arc(0, 0, r, start, end);
    ctx.quadraticCurveTo(inner[0] * 2 - (head[0] + tip[0]) / 2, inner[1] * 2 - (head[1] + tip[1]) / 2, ...head); // 内侧的弧两头和外侧接上，收成尖的
    ctx.fill();
    ctx.restore();
  }

  _cut(ctx, x, y, angle, reach, half) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle);
    ctx.fillStyle = PALE;
    ctx.beginPath(); ctx.moveTo(-reach, 0); ctx.lineTo(0, -half); ctx.lineTo(reach, 0); ctx.lineTo(0, half); ctx.fill();
    ctx.restore();
  }

  // 主角和首领各画一次，压成纯黑，外面留一圈亮边
  _figures(w, h) {
    const g = this.game, { e } = this.scene, ratio = g.dpr;
    const layer = paint => {
      const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(w * ratio), height: Math.round(h * ratio) }), c = canvas.getContext("2d");
      c.save();
      c.scale(ratio, ratio); c.translate(w / 2, h / 2); c.scale(g.camScale, g.camScale); c.translate(-g.camX, -g.camY);
      paint(c);
      c.restore();
      return { canvas, c };
    };
    const fill = ({ canvas, c }, color) => { c.save(); c.globalCompositeOperation = "source-in"; c.fillStyle = color; c.fillRect(0, 0, canvas.width, canvas.height); c.restore(); return canvas; };
    const extent = e.r * 2 * BODY, image = renderUnitImage(e, g.time, extent, IMAGE);
    const body = c => { if (image) c.drawImage(image, e.x - extent / 2, e.y - extent / 2, extent, extent); else { c.beginPath(); c.arc(e.x, e.y, e.r, 0, TAU); c.fill(); } };
    const cutout = (paint, width) => {
      const dark = fill(layer(paint), INK), out = layer(() => {}), pale = fill(layer(paint), PALE), step = width * g.camScale * ratio;
      for (let i = 0; i < 8; i++) out.c.drawImage(pale, Math.cos(i / 8 * TAU) * step, Math.sin(i / 8 * TAU) * step);
      out.c.drawImage(dark, 0, 0);
      return out.canvas;
    };
    return { boss: cutout(body, RIM), hero: cutout(c => drawRonin(c, g, false, false), RIM * 0.6) };
  }
}
