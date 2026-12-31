// 断江巨剑太重，提不起来：不出手的时候剑尖一直拖在地上。人往哪走，剑就落在后面；转身时慢半拍才甩过来。
// 剑尖的方向按地面上的真实方向算（trail，弧度），再换算成身上那把剑的角度和长短
const TAU = Math.PI * 2;

export const DRAG = Object.freeze({
  swing: 5.2, fullSpeed: 240, // 跑到这么快时，剑尖追过来有多快
  length: 90, // 剑尖离手多远（没放大前）
  flat: 0.75, // 俯视角：竖着躺在地上的剑看起来短一截
  drop: 0.24, // 收招以后多久落回地上
  peek: 52, // 往下走时剑在身后，往背的那边斜出来这么多，不会整把被身体挡住
  lean: 0.1, // 拽着它走，身子多往前倾一点
  swordLength: 94, // 剑柄到剑尖，和 hero-weapons.js 里画的一样长
});

const wrap = a => { const d = (a + Math.PI) % TAU; return (d < 0 ? d + TAU : d) - Math.PI; };

// 剑尖跟着人走。正好要掉头时从身前绕过去，看得见它甩
export function stepTrail(trail, { vx = 0, vy = 0 }, dt) {
  const speed = Math.hypot(vx, vy);
  if (speed < 20) return trail; // 站住了，剑就躺在原地
  let turn = wrap(Math.atan2(vy, vx) + Math.PI - trail);
  if (Math.abs(turn) > 2.4 && Math.sin(trail + turn / 2) < -0.3) turn -= Math.sign(turn) * TAU;
  return wrap(trail + turn * (1 - Math.exp(-DRAG.swing * Math.min(1.4, speed / DRAG.fullSpeed) * dt)));
}

// 手放哪、剑转到什么角度、看起来多长，剑尖正好落在脚下那块地上。
// ground 是脚底的高度；turn 是身体左右翻面的比例（-1～1），lean 是身子倾多少，bobY 是上下起伏
export function dragPose({ trail, turn, lean, bobY, ground }) {
  const dx = Math.cos(trail), dy = Math.sin(trail), side = turn < 0 ? -1 : 1;
  const hidden = Math.max(0, -dy), hand = [dx * side * 8 + 1 - hidden * 9, 7 + dy * 2.5];
  const handX = (Math.cos(lean) * hand[0] - Math.sin(lean) * hand[1]) * turn, handY = Math.sin(lean) * hand[0] + Math.cos(lean) * hand[1] + bobY - 5;
  const tip = [handX + dx * DRAG.length - side * hidden * DRAG.peek, ground + 1 + dy * DRAG.length * DRAG.flat];
  const x = (tip[0] - handX) / turn, y = tip[1] - handY;
  return { hand, tip, angle: Math.atan2(y, x) - lean, stretch: Math.hypot(x, y) / DRAG.swordLength, behind: dy < -0.35 };
}

// ---------- 地上的划痕、火星和拖地声 ----------
const MARK = Object.freeze({ gap: 7, life: 1.5, most: 60, jump: 90, spark: 95, scrape: 150, fast: 110 });

const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export class DragMarks {
  constructor(game, tipOf) {
    Object.assign(this, { game, tipOf, points: [], sinceSpark: 0, sinceScrape: 0 });
    game.events.on("step", () => this._step());
    game.events.on("draw:ground", ({ ctx }) => this._draw(ctx));
    for (const name of ["start", "title"]) game.events.on(name, () => { this.points = []; });
  }

  _step() {
    const g = this.game, tip = this.tipOf(), now = g.time;
    if (this.points.length) this.points = this.points.filter(o => now - o.at < MARK.life).slice(-MARK.most);
    if (!tip?.down || g.weapon?.id !== "greatsword") { this.lifted = true; return; }
    const last = this.points.at(-1), moved = last ? Math.hypot(tip.x - last.x, tip.y - last.y) : Infinity;
    if (moved < MARK.gap) return;
    const fresh = this.lifted || !last || moved > MARK.jump; // 提起来过、传送过，划痕要断开
    this.points = [...this.points, { x: tip.x, y: tip.y, at: now, fresh }];
    this.lifted = false;
    if (fresh) return;
    this.sinceSpark += moved; this.sinceScrape += moved;
    if (Math.hypot(g.player.vx, g.player.vy) < MARK.fast) return;
    if (this.sinceSpark > MARK.spark) { this.sinceSpark = 0; g.vfx.spawnSparks(tip.x, tip.y, 2, "#ffd9a0", Math.atan2(last.y - tip.y, last.x - tip.x), 0.7, 40, 130); }
    if (this.sinceScrape > MARK.scrape) { this.sinceScrape = 0; g.audio.playBladeDrag?.(); }
  }

  _draw(ctx) {
    const tip = this.tipOf(), now = this.game.time, list = tip?.down && !this.lifted ? [...this.points, { ...tip, at: now }] : this.points;
    if (list.length < 2 || this.game.weapon?.id !== "greatsword") return;
    ctx.save();
    ctx.lineCap = "round";
    for (const [color, width, off, alpha] of [["#04060f", 3.6, 0, 0.55], ["#8fa3c4", 1, -2, 0.3]]) {
      ctx.strokeStyle = color; ctx.lineWidth = width;
      for (let i = 1; i < list.length; i++) { // 一段一段接成顺滑的弧，越旧越淡
        const o = list[i - 1], a = o.fresh ? o : middle(list[i - 2] || o, o), b = middle(o, list[i]);
        if (list[i].fresh) continue;
        ctx.globalAlpha = alpha * Math.max(0, 1 - (now - o.at) / MARK.life);
        ctx.beginPath(); ctx.moveTo(a.x, a.y + off); ctx.quadraticCurveTo(o.x, o.y + off, b.x, b.y + off); ctx.stroke();
      }
    }
    ctx.restore();
  }
}
