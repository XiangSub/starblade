// 第一次玩：雨港出生点的教学。整座城一只怪都没有，用木人教走、砍、冲刺、弹反，做到了才下一步。
// 期间别的界面全部收起来，画面上只有一句话。做完或按回车跳过，街上才开始有人
import { ink } from "../combat-art.js";
import { keyLabel, settingsStore } from "../settings.js";

const TAU = Math.PI * 2, FONT = '"PingFang SC","Microsoft YaHei",sans-serif', INK = "#050817", CYAN = "#38f2ff", RED = "#ff4d5e", GOLD = "#ffd166";
const RING = { x: 590, y: 1690, r: 46 }, DUMMY = { x: 830, y: 1735 };
const SWING = { rest: 1.15, warn: 1.05 }, REACH = 150, PARRY_GRACE = 0.12, NEXT_DELAY = 0.75, SKIP_GUARD = 1, ROOM = 340; // ROOM：木人周围多远算学招的空地

const label = action => keyLabel(settingsStore.data.keybinds?.[action] || { up: "KeyW", left: "KeyA", down: "KeyS", right: "KeyD", dash: "Space" }[action]);
const STEPS = [
  { id: "move", keys: () => [label("up"), label("left"), label("down"), label("right")], text: "走到光圈里", need: 1 },
  { id: "slash", keys: () => ["左键"], text: "砍木人", need: 3 },
  { id: "dash", keys: () => [label("dash")], text: "冲刺，可以躲开所有攻击", need: 2 },
  { id: "parry", keys: () => ["右键"], text: "红圈收到底时，把木人的拳头弹开", need: 2 },
  { id: "save", keys: () => [], text: "走到绿色存档点，倒下后会从这里站起来", need: 1 },
];

export class FirstLesson {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.reset();
    this.game.events.on("slash", () => { if (this.active && STEPS[this.step].id === "slash") this._hitDummy(); });
  }

  // 有过任何进度的存档都不用再教
  static neededBy(save) { return save.lesson === "on" || (!save.lesson && !save.introSeen && !save.ch1Step && !save.met && !save.keys.length); }

  // 学招的那块空地
  static isRoom({ x, y }) { return Math.hypot(x - DUMMY.x, y - DUMMY.y) < ROOM; }

  get active() { return this.adv.save.lesson === "on" && this.adv.map?.id === "city"; }

  reset() { this.step = 0; this.count = 0; this.wait = 0; this.age = 0; this.clock = 0; this.wobble = 0; this.arm = 0; this.missed = 0; this.dashing = false; this.dummy = { ...DUMMY }; }

  begin() {
    if (!FirstLesson.neededBy(this.adv.save)) return;
    this.adv.save.lesson = "on";
    this.reset();
    const [x, y] = this.adv.map.street(DUMMY.x, DUMMY.y);
    this.dummy = { x, y };
    document.body.classList.add("lesson-on");
  }

  hide() { document.body.classList.remove("lesson-on"); }

  finish() {
    if (this.adv.save.lesson !== "on") return;
    this.adv.save.lesson = "done";
    this.hide();
    this.adv._persist();
    this.adv.populate();
    this.adv.placeBarrels();
    this.adv.wakeHint = 0;
    this.game.audio.playSynergy();
  }

  // 回车跳过。标题页也是按回车进来的，所以头一秒不认
  skip() { if (this.active && this.age > SKIP_GUARD) this.finish(); }

  _score(x, y, color) {
    if (this.wait > 0) return;
    this.count++;
    const g = this.game;
    g.vfx.addRing(x, y, 70, color, 4, 0.3);
    if (this.count < STEPS[this.step].need) return;
    this.wait = NEXT_DELAY;
    g.audio.playPickup(true);
  }

  _hitDummy() {
    const g = this.game, p = g.player, d = this.dummy, far = Math.hypot(d.x - p.x, d.y - p.y), off = Math.atan2(d.y - p.y, d.x - p.x) - p.aimAngle;
    if (far > REACH || (far > 60 && Math.cos(off) < 0.25)) return;
    this.wobble = Math.sign(d.x - p.x || 1) * 0.42;
    g.vfx.spawnSparks(d.x, d.y - 24, 12, GOLD);
    g.hitstop = Math.max(g.hitstop, 0.04);
    g.audio.playWallSlam();
    this._score(d.x, d.y - 20, CYAN);
  }

  update(dt) {
    if (!this.active || this.adv.guide.introActive) return;
    const g = this.game, p = g.player, d = this.dummy, step = STEPS[this.step];
    this.age += dt;
    this.wobble *= Math.exp(-7 * dt);
    if (this.wait > 0) { if ((this.wait -= dt) <= 0) this._next(); return; }
    if (step.id === "move" && Math.hypot(p.x - RING.x, p.y - RING.y) < RING.r + 12) this._score(RING.x, RING.y, CYAN);
    if (step.id === "dash") {
      const dashing = p.dashTimer > 0;
      if (dashing && !this.dashing) this._score(p.x, p.y, CYAN);
      this.dashing = dashing;
    }
    if (step.id === "parry") this._swing(dt);
    if (step.id === "save") { const s = g.world.map.shrines[0]; if (Math.hypot(p.x - s.x, p.y - s.y) < 78) this._score(s.x, s.y, "#5ef2c2"); }
  }

  // 木人慢慢抬手、红圈收拢，然后挥一拳。没弹到只是被推开，不扣血
  _swing(dt) {
    const g = this.game, p = g.player, d = this.dummy, near = Math.hypot(d.x - p.x, d.y - p.y) < REACH;
    if (!near && this.clock < SWING.rest) { this.clock = 0; this.arm = 0; return; }
    this.clock += dt;
    this.arm = Math.max(0, Math.min(1, (this.clock - SWING.rest) / SWING.warn));
    if (this.clock < SWING.rest + SWING.warn) return;
    if (near && p.parryActive > 0) {
      this.clock = 0; this.wobble = Math.sign(d.x - p.x || 1) * 0.6;
      g.hitstop = Math.max(g.hitstop, 0.07); g.audio.playParry(); g.vfx.addShake(5); g.vfx.spawnSparks((d.x + p.x) / 2, (d.y + p.y) / 2 - 20, 22, GOLD);
      this.missed = 0; this._score((d.x + p.x) / 2, (d.y + p.y) / 2 - 16, GOLD);
    } else if (this.clock > SWING.rest + SWING.warn + PARRY_GRACE) {
      this.clock = 0; this.missed++;
      if (near) { const a = Math.atan2(p.y - d.y, p.x - d.x); p.vx += Math.cos(a) * 320; p.vy += Math.sin(a) * 320; g.audio.playWallSlam(); }
    }
  }

  _next() {
    this.step++; this.count = 0; this.clock = 0; this.arm = 0;
    if (this.step >= STEPS.length) { this.step = STEPS.length - 1; this.finish(); }
  }

  // ---------- 画面 ----------
  drawBelow(ctx, t) {
    if (!this.active || this.adv.guide.introActive) return;
    const id = STEPS[this.step].id, pulse = 0.6 + Math.sin(t * 5) * 0.25;
    ctx.save(); ctx.lineCap = "round";
    if (id === "move") {
      ctx.strokeStyle = CYAN; ctx.globalAlpha = pulse; ctx.lineWidth = 3;
      for (const r of [RING.r, RING.r * 0.6]) { ctx.beginPath(); ctx.ellipse(RING.x, RING.y + 22, r, r * 0.42, 0, 0, TAU); ctx.stroke(); }
    }
    if (id === "parry" && this.arm > 0) {
      const p = this.game.player, r = 118 - this.arm * 82, ready = this.arm > 0.84;
      ctx.strokeStyle = ready ? GOLD : RED; ctx.lineWidth = ready ? 6 : 3; ctx.globalAlpha = 0.95;
      ctx.beginPath(); ctx.arc(p.x, p.y - 8, r, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 0.5; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y - 8, 36, 0, TAU); ctx.stroke();
    }
    ctx.restore();
    if (this.dummy.y <= this.game.player.y) this._drawDummy(ctx);
  }

  drawAbove(ctx) { if (this.active && !this.adv.guide.introActive && this.dummy.y > this.game.player.y) this._drawDummy(ctx); }

  _drawDummy(g) {
    const { x, y } = this.dummy, face = this.game.player.x < x ? -1 : 1, hit = Math.abs(this.wobble);
    g.save(); g.translate(x, y + 26); g.lineJoin = "round";
    g.fillStyle = "rgba(1,4,18,0.6)"; g.beginPath(); g.ellipse(0, 2, 30, 9, 0, 0, TAU); g.fill();
    ink(g, "M-16 0L-11 -7H11L16 0Z", "#4a3324", INK, 2.2);
    g.rotate(this.wobble);
    g.scale(face, 1);
    ink(g, "M-3.5 -6V-24H3.5V-6Z", "#6b4a30", INK, 2);
    const arm = (sx, a, len) => { g.save(); g.translate(sx, -46); g.rotate(a); ink(g, `M-3 -3.4H${len}V3.4H-3Z`, "#8a6240", INK, 2); ink(g, `M${len - 5} -5.4H${len + 6}V5.4H${len - 5}Z`, "#c9d4e6", INK, 2); g.restore(); };
    arm(-9, 2.5, 15);
    ink(g, "M-13 -22L-15 -48L-8 -54H8L15 -48L13 -22L6 -18H-6Z", hit > 0.18 ? "#f3dcb4" : "#b98a55", INK, 2.2);
    ink(g, "M-13.6 -30H13.6M-14.6 -42H14.6", null, "#7a5433", 3);
    ink(g, "M0 -44L8 -36L0 -28L-8 -36Z", CYAN, INK, 1.8);
    ink(g, "M-9 -56L-7 -70H7L9 -56L5 -52H-5Z", "#8a6240", INK, 2.2);
    ink(g, "M-1 -63H7L5 -59H0Z", this.arm > 0 ? RED : "#e9f6ff");
    arm(9, this.arm > 0 ? -2.3 * this.arm + 0.1 : 0.35, 17);
    g.restore();
  }

  drawScreen(ctx, w, h) {
    if (!this.active || this.adv.guide.introActive) return;
    const step = STEPS[this.step], done = this.wait > 0, keys = step.keys(), cy = h * 0.8, k = Math.max(1, h / 900);
    ctx.save(); ctx.textBaseline = "middle"; ctx.textAlign = "left";
    const shade = ctx.createLinearGradient(0, h * 0.66, 0, h); shade.addColorStop(0, "rgba(2,5,14,0)"); shade.addColorStop(1, "rgba(2,5,14,0.82)"); ctx.fillStyle = shade; ctx.fillRect(0, h * 0.66, w, h * 0.34);
    ctx.font = `700 ${17 * k}px ${FONT}`; const caps = keys.map(t => Math.max(34 * k, ctx.measureText(t).width + 20 * k));
    ctx.font = `700 ${25 * k}px ${FONT}`; const textW = ctx.measureText(step.text).width, gap = keys.length ? 20 * k : 0;
    let x = (w - caps.reduce((a, b) => a + b + 7 * k, 0) - gap - textW) / 2;
    ctx.globalAlpha = done ? 0.45 : 1;
    ctx.font = `700 ${17 * k}px ${FONT}`;
    keys.forEach((t, i) => { ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(x, cy - 17 * k, caps[i], 34 * k, 6 * k); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText(t, x + caps[i] / 2, cy + 1); x += caps[i] + 7 * k; });
    ctx.textAlign = "left"; ctx.font = `700 ${25 * k}px ${FONT}`; ctx.fillStyle = "#fff"; ctx.fillText(step.text, x + gap, cy + 1);
    ctx.globalAlpha = 1;
    // 做了几次
    const n = step.need, size = 26 * k; for (let i = 0; i < n && n > 1; i++) { ctx.fillStyle = i < this.count ? CYAN : "rgba(255,255,255,0.22)"; ctx.fillRect(w / 2 - n * size / 2 + i * size + 3, cy + 34 * k, size - 6, 3 * k); }
    if (step.id === "parry" && this.missed > 1) { ctx.textAlign = "center"; ctx.font = `600 ${15 * k}px ${FONT}`; ctx.fillStyle = GOLD; ctx.fillText("圈变成金色的那一刻按右键", w / 2, cy + 58 * k); }
    ctx.textAlign = "right"; ctx.font = `600 ${13 * k}px ${FONT}`; ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.fillText(`${this.step + 1} / ${STEPS.length}    回车  跳过教学`, w - 26 * k, h - 26 * k);
    ctx.restore();
  }
}
