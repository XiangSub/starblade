// 第一次玩：雨港出生点的教学。整座城一只怪都没有，用木人教走、砍、冲刺、弹反，做到了才下一步。
// 期间别的界面全部收起来，画面上只有一句话。做完或长按回车跳过，街上才开始有人。
// 做到一次就过。连着三次没做到，主角慢动作示范一遍；五次以后短按回车可以只跳过这一步
import { arrowTouches } from "./strike-targets.js";
import { ink } from "../combat-art.js";
import { keyLabel, settingsStore } from "../settings.js";
import { LessonDemo } from "./lesson-demo.js";

const TAU = Math.PI * 2, FONT = '"PingFang SC","Microsoft YaHei",sans-serif', INK = "#050817", CYAN = "#38f2ff", RED = "#ff4d5e", GOLD = "#ffd166";
const RING = { x: 590, y: 1690, r: 46 }, DUMMY = { x: 930, y: 1720, r: 19 };
const SWING = { rest: 1.15, warn: 1.05 }, REACH = 150, PARRY_GRACE = 0.12, NEXT_DELAY = 0.75, SKIP_HOLD = 1.2, ROOM = 340; // ROOM：木人周围多远算学招的空地
const DEMO_AFTER = 3, SKIP_AFTER = 5; // 连着几次没做到就示范、就能跳过这一步
const IDLE_MISS = 8, MISS_GAP = 1.5; // 八秒没做到算一次；连点挥空不会一下子算好几次
const YOUR_TURN = 1.6;

const label = action => keyLabel(settingsStore.data.keybinds?.[action] || { up: "KeyW", left: "KeyA", down: "KeyS", right: "KeyD", dash: "Space" }[action]);
const STEPS = [
  { id: "move", keys: () => [label("up"), label("left"), label("down"), label("right")], text: "走到光圈里" },
  { id: "slash", keys: () => ["左键"] },
  { id: "dash", keys: () => [label("dash")], text: "冲刺，穿过木人" },
  { id: "parry", keys: () => ["右键"], text: "红圈变金时，弹开木人的拳头" },
  { id: "save", keys: () => [], text: "走到绿色标记处，点亮存档点" },
];

export class FirstLesson {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.demo = new LessonDemo(this);
    this.reset();
    this.game.events.on("slash", ({ weapon, attack, radius }) => {
      const d = this.attackTarget;
      if (!d) return;
      const p = this.game.player;
      const arc = (attack.isHeavy ? weapon.heavyArc : weapon.baseArc) * (attack.arcMult || 1);
      if (this.game._pointInAttack(d.x, d.y, d.r, p.x, p.y, attack.aim, radius, arc, weapon.style === "lance")) this.hitDummy();
      else if (weapon.id !== "bow") this._miss();
    });
    // 只跟踪练习时射出的箭。同一发散射和回旋箭都只记一次。
    this.game.events.on("bow:shot", ({ shot }) => {
      if (!this.attackTarget) return;
      if (this.volley && !this.volley.hit) this._miss();
      const volley = this.volley = { hit: false };
      for (const arrow of shot.arrows) {
        this.arrows.set(arrow, { x: this.game.player.x, y: this.game.player.y, volley });
      }
    });
  }

  // 有过任何进度的存档都不用再教
  static neededBy(save) { return save.lesson === "on" || (!save.lesson && !save.introSeen && !save.ch1Step && !save.met && !save.keys.length); }

  // 学招的那块空地
  static isRoom({ x, y }) { return Math.hypot(x - DUMMY.x, y - DUMMY.y) < ROOM; }

  get active() { return this.adv.active && this.adv.save.lesson === "on" && this.adv.map?.id === "city"; }

  get attackTarget() {
    return this.active && this.stepId === "slash" && this.wait <= 0 && !this.adv.isModalOpen() ? this.dummy : null;
  }
  get stepId() { return STEPS[this.step].id; }
  // 这一步要去的地方
  get target() { return this.stepId === "save" ? this.adv.map.shrines[0] : this.stepId === "move" ? RING : this.dummy; }
  get canSkipStep() { return this.active && this.missed >= SKIP_AFTER && this.wait <= 0 && !this.demo.active; }

  shrineAvailable(s) {
    return !this.active || (this.stepId === "save" && s === this.adv.map.shrines[0]);
  }
  onBound(s) {
    if (this.active && this.stepId === "save" && s.id === this.adv.save.shrine) this._score(s.x, s.y, "#5ef2c2");
  }

  reset() {
    this.arrows = new WeakMap(); this.volley = null;
    this.step = 0; this.wait = 0; this.age = 0; this.clock = 0; this.wobble = 0; this.arm = 0;
    this.missed = 0; this.missedAt = -Infinity; this.idle = 0; this.shown = false; this.cue = 0;
    this.dashing = false;
    this.demo.stop();
    this.cancelSkip();
    this.dummy = { ...DUMMY };
  }

  begin() {
    if (!FirstLesson.neededBy(this.adv.save)) return;
    this.adv.save.lesson = "on";
    this.reset();
    // 近战木人退到下一格，穿过光圈后仍能看清。弓的轻蓄回箭要能从光圈命中。
    const [x, y] = this.adv.map.street(this.game.weapon.id === "bow" ? 830 : DUMMY.x, DUMMY.y);
    this.dummy = { x, y, r: DUMMY.r };
    document.body.classList.add("lesson-on");
  }

  hide() { document.body.classList.remove("lesson-on"); }

  finish() {
    if (this.adv.save.lesson !== "on") return;
    this.adv.save.lesson = "done";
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
    if (this.demo.active || this.age - this.missedAt < MISS_GAP) return;
    this.missedAt = this.age; this.missed++; this.idle = 0;
  }

  endDemo() {
    this.demo.stop();
    this.clock = 0; this.idle = 0; this.cue = YOUR_TURN;
    this.dashing = this.game.player.dashTimer > 0;
  }

  _checkArrows() {
    const g = this.game, d = this.dummy;
    for (let i = g.bullets.length - 1; i >= 0; i--) {
      const arrow = g.bullets[i], prev = this.arrows.get(arrow);
      if (!prev || prev.volley.hit) continue;
      const hit = arrowTouches(arrow, prev, d, d.r);
      prev.x = arrow.x; prev.y = arrow.y;
      if (!hit) continue;
      prev.volley.hit = true;
      if (!arrow.pierce && arrow.bowType !== "return") g._removeBullet(i);
      this.hitDummy();
      if (this.wait > 0) break;
    }
  }

  hitDummy() {
    const g = this.game, d = this.dummy;
    this.wobble = 0.42;
    g.vfx.spawnSparks(d.x, d.y - 24, 12, GOLD);
    g.hitstop = Math.max(g.hitstop, 0.04);
    g.audio.playWallSlam();
    this._score(d.x, d.y - 20, CYAN);
  }

  update(dt, realDt = dt) {
    if (!this.active) return;
    if (this.adv.isModalOpen() || this.adv.down > 0) { this.cancelSkip(); return; }
    if (this.skipHeld && (this.skipTime += realDt) >= SKIP_HOLD) {
      this.cancelSkip(); this.finish(); return;
    }
    if (dt <= 0) return;
    const p = this.game.player, step = STEPS[this.step];
    this.age += dt;
    this.wobble *= Math.exp(-7 * dt);
    if (this.demo.active) { this.demo.update(realDt); return; }
    if (this.wait > 0) { if ((this.wait -= dt) <= 0) this._next(); return; }
    this.cue = Math.max(0, this.cue - realDt);
    if ((this.idle += realDt) >= IDLE_MISS) this._miss();
    if (this.missed >= DEMO_AFTER && !this.shown) { this.shown = true; this.demo.start(this.stepId); return; }
    if (step.id === "move" && Math.hypot(p.x - RING.x, p.y - RING.y) < RING.r + 12) this._score(RING.x, RING.y, CYAN);
    if (step.id === "slash" && this.game.bullets.length) this._checkArrows();
    if (step.id === "dash") {
      const dashing = p.dashTimer > 0;
      if (dashing && !this.dashing) this._score(p.x, p.y, CYAN);
      this.dashing = dashing;
    }
    if (step.id === "parry") this._swing(dt);
    // 老存档可能在教学前几步就绑定过，回到同一座信标时不会再触发绑定事件。
    if (step.id === "save") {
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
    if (p.parryActive > 0) {
      this.deflect();
      this._score((d.x + p.x) / 2, (d.y + p.y) / 2 - 16, GOLD);
    } else if (this.clock > SWING.rest + SWING.warn + PARRY_GRACE) {
      this.clock = 0; this.arm = 0; this._miss();
      const a = Math.atan2(p.y - d.y, p.x - d.x);
      p.vx += Math.cos(a) * 320; p.vy += Math.sin(a) * 320; g.audio.playWallSlam();
    }
  }

  deflect() {
    const g = this.game, p = g.player, d = this.dummy;
    p.parryCd = 0; p.parryActive = 0; this.arm = 0;
    this.clock = 0; this.wobble = 0.6;
    g.hitstop = Math.max(g.hitstop, 0.07); g.audio.playParry(); g.vfx.addShake(5); g.vfx.spawnSparks((d.x + p.x) / 2, (d.y + p.y) / 2 - 20, 22, GOLD);
  }

  _next() {
    this.step++; this.wait = 0; this.clock = 0; this.arm = 0;
    this.missed = 0; this.missedAt = -Infinity; this.idle = 0; this.shown = false; this.cue = 0; this.volley = null;
    if (this.step >= STEPS.length) { this.step = STEPS.length - 1; this.finish(); }
  }

  // ---------- 画面 ----------
  drawBelow(ctx, t) {
    if (!this.active || this.adv.guide.introActive) return;
    const id = STEPS[this.step].id, pulse = 0.6 + Math.sin(t * 5) * 0.25;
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
    const { x, y } = this.dummy, face = this.game.player.x < x ? -1 : 1;
    const hit = this.wobble > 0.18;
    const ready = this.arm > 0.84;
    const light = hit || ready ? GOLD : this.arm > 0 ? RED : CYAN;
    const wood = hit ? "#ffebb8" : "#b37140", steel = "#3e4c64", rim = "#9daec6";
    const plate = (path, fill, width = 1.85) => ink(g, path, fill, INK, width);
    g.save(); g.translate(x, y + 26); g.lineJoin = "round"; g.lineCap = "round";
    // 铆接底座固定在地面。受击时只有轴上的木桩和拳套后仰。
    g.fillStyle = "#030813a8"; g.beginPath(); g.ellipse(0, 1, 26, 7, 0, 0, TAU); g.fill();
    plate("M-18 -4L-11 -9H11L18 -4V1L11 5H-11L-18 1Z", "#20273c");
    plate("M-18 -4L-11 -9H11L18 -4L10 0H-10Z", steel, 1.4);
    ink(g, "M-15 -4L-10 -7H-6L-11 -3ZM12 -5L15 -3L10 -1L7 -2Z", rim);
    g.scale(face, 1);
    g.rotate(-this.wobble);
    plate("M-5 -5L-6 -28H6L5 -5L1 -2Z", "#674437");
    ink(g, "M-3 -23H0V-5L-3 -6Z", "#d79751");
    plate("M-9 -7L-6 -12H6L9 -7V-3L-3 -2L-9 -4Z", steel, 1.5);
    ink(g, "M-5 -10L3 -10L4 -8L-6 -7Z", rim);
    // 双节木臂。预备时收肘，最后一拍沿着玩家方向出拳。
    const arm = (near, a, bend) => {
      g.save();
      g.translate(near ? 9 : -10, -42);
      g.rotate(a);
      plate("M-4 -4H10L14 0L10 4H-4Z", "#8b5737");
      ink(g, "M0 -3H9L8 -1H1Z", "#edb875");
      g.translate(11, 0);
      g.rotate(bend);
      plate("M-4 -3L0 -5L8 -4L11 0L7 4L0 5L-4 2Z", steel);
      ink(g, "M-1 -3L5 -3L3 -1H-2Z", rim);
      plate("M5 -6L13 -7L17 -3L16 4L12 7L5 5Z", near ? "#b33137" : "#772635");
      ink(g, "M6 -5L12 -6L15 -3L9 -2Z", "#ff9878");
      ink(g, "M6 2L11 4L15 1L15 4L12 6L6 5Z", "#561932");
      if (near) ink(g, "M12 -2L16 -3L15 2L13 2Z", light);
      g.restore();
    };
    arm(false, 2.22, -0.74);
    plate("M-10 -54L7 -55L15 -48L12 -22L5 -17L-8 -18L-14 -25L-16 -45Z", wood, 2.3);
    ink(g, "M-14 -46L-8 -50L-7 -25L-2 -19L-9 -21L-12 -26Z", "#704031");
    ink(g, "M1 -51L6 -52L10 -47L8 -27L5 -23Z", "#f0b369");
    ink(g, "M-5 -51L-4 -43M-6 -35L-4 -25M4 -32L3 -24M10 -44L8 -36", null, "#693931", 1.1);
    plate("M-15 -30L2 -27L13 -30L12 -24L3 -21L-14 -24Z", steel, 1.3);
    ink(g, "M-10 -28L1 -26L11 -28L8 -26L1 -24Z", rim);
    plate("M-15 -47L-6 -51L4 -48L13 -51L16 -45L5 -40L-13 -42Z", "#232e47");
    ink(g, "M-12 -46L-7 -49L3 -46L12 -49L10 -46L3 -44Z", rim);
    plate("M2 -46L12 -36L2 -26L-8 -36Z", INK);
    ink(g, "M2 -44L10 -36L2 -28L-6 -36ZM2 -41L-3 -36L2 -31L7 -36Z", light);
    ink(g, "M2 -39L5 -36L2 -33L-1 -36Z", "#fff5d8");
    plate("M-10 -68L-5 -72L7 -71L12 -66L10 -55L4 -50L-7 -53L-11 -59Z", wood, 2);
    ink(g, "M-9 -67L-4 -71H6L10 -67L4 -66Z", "#f5c78a");
    ink(g, "M-9 -65L-4 -64L-5 -54L-9 -59Z", "#6d402e");
    plate("M-9 -64L4 -62L12 -65L12 -58L4 -55L-8 -58Z", INK, 1.4);
    ink(g, "M-2 -61L4 -60L11 -63L9 -59L4 -57Z", light);
    ink(g, "M4 -60L10 -62L7 -60L4 -59Z", "#fffbe0");
    const punch = Math.max(0, (this.arm - 0.84) / 0.16);
    arm(true, (0.54 - this.arm * 1.75) * (1 - punch), (-0.95 + this.arm * 0.68) * (1 - punch));
    plate("M6 -47L12 -49L17 -45L16 -39L11 -36L5 -40Z", steel, 1.6);
    ink(g, "M7 -45L12 -47L15 -44L11 -45L7 -42Z", rim);
    g.restore();
  }

  // 提示跟随当前步骤和实际兵器。走远时先引回目标，避免一直等木人挥拳。
  _instruction() {
    const step = STEPS[this.step], { player, weapon } = this.game;
    const distance = Math.hypot(this.dummy.x - player.x, this.dummy.y - player.y);
    const { target } = this;
    const dx = target.x - player.x, dy = target.y - player.y;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const key = horizontal ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
    const direction = { left: "向左", right: "向右", up: "向上", down: "向下" }[key];
    const approach = text => ({ keys: [label(key)], text: direction + text, target });
    if (step.id === "move" && (dx < -RING.r || Math.abs(dy) > 100)) return approach("回到光圈里");
    if (step.id === "save") return approach("走到绿色存档点");
    if (step.id === "dash" && distance > 400) return { keys: [label(key), label("dash")], text: direction + "冲刺，回到木人旁", target };
    if (step.id === "slash") {
      if (distance > 430) return approach("回到木人旁");
      if (weapon.id === "bow") return { keys: ["按住左键"], text: "瞄准木人，松开射箭", target: this.dummy };
      if (distance > weapon.baseRange * player.rangeMult + this.dummy.r + 8)
        return approach("靠近木人");
      if (weapon.id === "chainsaw") {
        const dry = player.chainsawState?.outOfFuel;
        return { keys: [dry ? "左键" : "按住左键"], target, text: dry ? "挥动锯身敲击木人" : "对准木人，持续锯击" };
      }
      const verb = { katana: "砍一刀", scythe: "砍一刀", daggers: "砍一刀", gauntlets: "打一拳", lance: "刺一枪", hammer: "砸一锤", anchor: "砸一锚" }[weapon.id] || "攻击一次";
      return { keys: step.keys(), target, text: `对准木人，${verb}` };
    }
    if (step.id === "parry") {
      if (distance >= REACH) return approach("靠近木人，等它出拳");
      const keys = this.missed >= 2 ? [...step.keys(), label("parry")] : step.keys(); // 两次没成，把键盘的按法也列出来
      if (this.arm > 0.84) return { keys, text: "现在按" };
      if (this.missed >= 2) return { keys, text: "按哪个都行，等红圈变金的那一下" };
    }
    return { keys: step.keys(), text: step.text, target: step.id === "move" ? RING : null };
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
    const step = STEPS[this.step], done = this.wait > 0, cy = h * 0.82;
    const tip = this._instruction();
    const keys = done ? [] : this._caps(tip.keys);
    const parryNow = !done && step.id === "parry" && this.arm > 0.84;
    const text = done ? ["到达光圈", "命中木人", "冲刺完成", "弹反成功", "存档点已点亮"][this.step] : this.cue > 0 ? `轮到你了：${tip.text}` : tip.text;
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
    ctx.fillText(`${this.step + 1} / ${STEPS.length}    长按回车跳过教学`, edge, baseline);
    if (this.skipHeld) {
      const width = 116 * k;
      ctx.fillStyle = "#ffffff44"; ctx.fillRect(edge - width, baseline + 13 * k, width, 3 * k);
      ctx.fillStyle = GOLD; ctx.fillRect(edge - width, baseline + 13 * k, width * this.skipTime / SKIP_HOLD, 3 * k);
    }
    ctx.restore();
  }
}
