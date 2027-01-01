// 钝器打人的画面：兵器到哪，打到哪。没有刀光、没有剑气，只有被推开的空气、碰上那一下的迸裂和地上的裂缝。
// 巨盾、剑盾的盾拍和盾击、霜鲸锚、两把盾的大招、断江巨剑都用这里的
import { ink } from "../combat-art.js";
import { random } from "../rng.js";
import { isOpen } from "./dagger-step.js";

const BLACK = "#050817", PALE = "#e6ecff", STONE = "#4a5570", DUST = "#8b93ab";
const LIFE = { push: 0.18, burst: 0.2, slam: 0.42, rift: 0.6, gash: 1.4 };
const SPIKES = [-0.96, -0.5, 0, 0.5, 0.96]; // 碰上那一下往外迸的短刺，左右各这么偏
const RIFT_STEP = 46, GASH_STEP = 24, GASH_OPEN = 0.07; // 地沟多长一节、多久裂到头（占整段时间的几成）
const LIP = "#39445f", LIP_HI = "#66738f", PIT = "#1b2440";

const easeOut = k => 1 - (1 - k) ** 3;

function add(game, fx) {
  if (!game.__bluntHits) {
    game.__bluntHits = [];
    game.events.on("step", ({ dt }) => { if (game.__bluntHits.length) game.__bluntHits = game.__bluntHits.map(o => ({ ...o, t: o.t + dt })).filter(o => o.t < LIFE[o.kind]); });
    for (const name of ["start", "title"]) game.events.on(name, () => { game.__bluntHits = []; });
    game.events.on("draw:ground", ({ ctx }) => paint(ctx, game, ["gash", "slam", "rift"]));
    game.events.on("draw", ({ ctx, isBloom }) => { if (!isBloom) paint(ctx, game, ["push", "burst"]); });
  }
  game.__bluntHits = [...game.__bluntHits, { t: 0, ...fx }];
}

const DRAW = {
  // 盾冲过去带起的风：几道直线跟在盾后面，脚下扬起一点土。前面什么都不画，画了就又像剑气
  push(g, { wide = 1 }, k) {
    g.globalAlpha *= (1 - k) * 0.7;
    g.fillStyle = PALE;
    for (const [y, len, back] of [[-27, 30, 30], [-10, 20, 40], [9, 24, 38], [25, 34, 28]]) g.fillRect(-back - len * (0.6 + k), y * wide, len * (1 - k * 0.5), 2.4);
  },
  // 实打实撞上：一圈短刺从接触点往外迸
  burst(g, { heavy }, k) {
    const near = 12 + easeOut(k) * 20, far = near + (heavy ? 30 : 20) * (1 - k), wide = (heavy ? 5.4 : 4) * (1 - k);
    g.lineJoin = "round";
    for (const [i, a] of SPIKES.entries()) {
      const long = i % 2 ? 0.72 : 1;
      g.save(); g.rotate(a);
      g.beginPath(); g.moveTo(near, -wide); g.lineTo(near + (far - near) * long, 0); g.lineTo(near, wide); g.closePath();
      g.strokeStyle = BLACK; g.lineWidth = 3.4; g.stroke(); g.fillStyle = "#ffffff"; g.fill();
      g.restore();
    }
  },
  // 砸在地上：贴地一圈土往外滚，几块碎石翘起来
  slam(g, { size, stones }, k) {
    g.scale(1, 0.5);
    for (const { a, far, big } of stones) {
      const d = (0.34 + easeOut(k) * 0.66 * far) * size;
      g.globalAlpha = (1 - k) * 0.6; g.fillStyle = DUST;
      g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, big * (0.7 + k * 0.9), 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1 - k * k;
    for (const { a, far, big } of stones) {
      const d = (0.3 + easeOut(k) * 0.42 * far) * size;
      g.save(); g.translate(Math.cos(a) * d, Math.sin(a) * d - Math.sin(k * Math.PI) * 26); g.rotate(a + k * 3); g.scale(big / 15, big / 7.5);
      ink(g, "M-6 -4L3 -6L7 1L1 6L-6 3Z", STONE, BLACK, 2.2); ink(g, "M-5 -3.4L2.6 -5L4 -1L-3 0Z", "#77839f");
      g.restore();
    }
  },
  // 一道往前裂开的地缝：一节一节往前亮，再暗下去
  rift(g, { length }, k) {
    const open = Math.min(1, k * 2.6), fade = 1 - Math.max(0, k - 0.45) / 0.55;
    g.globalAlpha *= fade; g.scale(1, 0.72);
    for (let x = 0, i = 0; x < length * open; x += RIFT_STEP, i++) {
      g.save(); g.translate(x, i % 2 ? 5 : -5);
      ink(g, "M-6 -2L8 -9L20 -4L31 -11L52 1L33 6L22 13L9 7Z", BLACK);
      ink(g, "M4 -9L-3 -22L11 -15ZM26 9L36 23L20 17ZM34 -9L45 -21L47 -8Z", STONE, BLACK, 2);
      g.restore();
    }
  },
  // 重剑劈开的一道沟：近处宽、远处收成一线，两边的地砖被撬起来，裂到头以后慢慢暗下去
  gash(g, { rim, slabs, length, aim }, k) {
    const open = easeOut(Math.min(1, k / GASH_OPEN)), far = length * open, fade = 1 - Math.max(0, k - 0.6) / 0.4;
    const near = rim.filter(o => o.x <= far), tip = [Math.min(far + GASH_STEP * 0.6, length + 12), 0];
    if (near.length < 2) return;
    const trace = grow => { g.beginPath(); g.moveTo(near[0].x - 14 - grow, 0); for (const o of near) g.lineTo(o.x, -o.up - grow); g.lineTo(tip[0] + grow, tip[1]); for (const o of [...near].reverse()) g.lineTo(o.x, o.down + grow); g.closePath(); };
    g.globalAlpha *= fade; g.lineJoin = "miter";
    trace(5); g.fillStyle = LIP; g.fill();
    trace(0); g.fillStyle = BLACK; g.fill();
    g.save(); g.clip(); g.translate(0, Math.max(0.4, Math.abs(Math.cos(aim))) * -rim[1].up * 0.9); trace(-1); g.fillStyle = PIT; g.fill(); g.restore(); // 沟壁：靠里的那一面露出来，看得出是往下裂的
    for (const o of slabs) {
      if (o.x > far) continue;
      const rise = Math.min(1, (open * length - o.x) / 60);
      g.save(); g.translate(o.x, o.side * (o.off + 5 * rise)); g.scale(o.big * rise, o.big * rise * o.side); g.rotate(o.turn);
      ink(g, "M-13 0L-9 9L4 12L14 6L11 -1Z", STONE, BLACK, 2.6); ink(g, "M-13 0L-9 4L5 6L14 2L11 -1Z", LIP_HI);
      g.restore();
    }
  },
};

function paint(ctx, game, kinds) {
  for (const o of game.__bluntHits) {
    if (!kinds.includes(o.kind) || o.t < 0) continue; // 还没轮到它
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.aim || 0);
    if (o.kind === "slam") ctx.rotate(-(o.aim || 0)); // 贴着地面，不跟着转
    DRAW[o.kind](ctx, o, o.t / LIFE[o.kind]);
    ctx.restore();
  }
}

const front = (p, aim, far) => ({ x: p.x + Math.cos(aim) * far, y: p.y + Math.sin(aim) * far * 0.9 - 6 });

/** 盾往前一送。far：盾面到了离身子多远 */
export const pushAir = (game, aim, far = 58, wide = 1) => add(game, { kind: "push", ...front(game.player, aim, far), aim, wide });

/** 实打实撞上了人 */
export function clash(game, aim, foes, heavy = false) {
  const p = game.player;
  const near = [...foes].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 2); // 只有最近的两个迸，一群人一起迸就糊成一片
  for (const [i, e] of near.entries()) {
    const a = Math.atan2(e.y - p.y, e.x - p.x), d = Math.max(20, Math.hypot(e.x - p.x, e.y - p.y) - e.r);
    add(game, { kind: "burst", x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d - 6, aim: a, heavy: heavy && !i });
  }
  if (foes.length) game.vfx.addShake(heavy ? 9 : 5, Math.cos(aim), Math.sin(aim));
}

/** 贴地滚开一圈土，几块碎石翘起来。只是画面。wait：过多久才扬起来 */
export function kickUp(game, x, y, size, wait = 0) {
  const stones = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * Math.PI * 2 + random() * 0.5, far: 0.7 + random() * 0.5, big: 8 + random() * 8 }));
  add(game, { kind: "slam", x, y, size, stones, t: -wait });
}

/** 砸在地上。style 是谁砸的，null 就只画不响 */
export function slamGround(game, x, y, size = 92, style = "bulwark") {
  kickUp(game, x, y, size);
  game.marks?.add("crack", x, y, { size: size * 1.5 });
  if (!style) return; // 几处一起落的，声音和震动由叫它的人出一次
  game.vfx.addShake(9);
  game.audio.playWallSlam({ style, x, y });
}

/** 重剑劈在地上：从剑尖往前裂开一道沟。只是画面，伤害由出刀那一下算。碰到墙就停 */
export function splitGround(game, { x, y }, aim, length, wide) {
  const cos = Math.cos(aim), sin = Math.sin(aim);
  let run = 0;
  while (run < length && isOpen(game, x + cos * (run + GASH_STEP), y + sin * (run + GASH_STEP))) run += GASH_STEP;
  if (!run) return;
  const count = Math.max(2, Math.round(run / GASH_STEP)), thin = i => wide * (i ? 1 - i / (count + 0.6) : 0.5);
  const rim = Array.from({ length: count + 1 }, (_, i) => ({ x: (i / count) * run, up: thin(i) * (i % 2 ? 0.35 : 0.62) + random() * 2, down: thin(i) * (i % 2 ? 0.6 : 0.32) + random() * 2 }));
  const slabs = Array.from({ length: count }, (_, i) => ({ x: ((i + 0.4 + random() * 0.4) / count) * run, side: i % 2 ? 1 : -1, off: thin(i) * 0.5, big: (0.5 + random() * 0.4) * (0.6 + 0.5 * thin(i) / wide), turn: (random() - 0.5) * 0.7 }));
  add(game, { kind: "gash", x, y, aim, length: run, rim, slabs });
}

/** 砸出一道往前跑的地缝，缝上的人各挨一下。碰到墙就停 */
export function groundRift(game, aim, { from = 70, length = 300, wide = 34, damage, push = 260 }) {
  const p = game.player, cos = Math.cos(aim), sin = Math.sin(aim), x = p.x + cos * from, y = p.y + sin * from;
  let run = 0;
  while (run < length && isOpen(game, x + cos * (run + RIFT_STEP), y + sin * (run + RIFT_STEP))) run += RIFT_STEP;
  if (!run) return;
  add(game, { kind: "rift", x, y: y + 12, aim, length: run });
  for (const e of game.enemies.slice()) {
    const dx = e.x - x, dy = e.y - y, along = dx * cos + dy * sin, side = Math.abs(dy * cos - dx * sin);
    if (e.hp > 0 && along > -e.r && along < run + e.r && side < wide + e.r) game.damageEnemy(e, Math.round(damage), false, cos * push, sin * push, false, false, { angle: aim });
  }
}
