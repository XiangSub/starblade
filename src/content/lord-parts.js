// 首领身上能打坏的部位。站在他哪一边，打中的就记在那边的部位上；打坏了，靠它出的招就换成别的，招数不变少。
// 只记账，不改他掉多少血，也不改阶段。别的首领要加，照样填一张表，再在 lord-art.js 里画出坏掉的样子
import { fxRandom, random } from "../rng.js";

const TAU = Math.PI * 2;
export const PART_RULE = Object.freeze({ hitCap: 0.3, stop: 0.9 }); // 一击最多记这个部位的三成；打坏时他停多久

// side：站在他左右、上面、下面。share：要打掉血量上限的几成。box：框在哪、多大（世界坐标，side 的 x 会跟着玩家在哪边翻）
// swap：坏了以后哪一招换成哪一招。tech：高难度变招里跟着换的。alone：坏了就再也叫不来帮手。bare：漏完火露出什么。debris：飞出来的碎块
const METAL = Object.freeze(["piston", "gear", "plate", "rivet"]);
export const LORD_PARTS = Object.freeze({
  // 砍刀断了甩不出刀气；兜帽掉了雨浇眼睛，看不准人在哪；斗篷破了藏不住，一冲就踩到自己
  lord_harbor: [
    { id: "blade", name: "砍刀", gone: "砍刀断了", side: "flank", share: 0.18, box: { x: 58, y: -30, w: 32, h: 34 }, swap: { fan: "heave", ring: "heave" }, tech: { cut: "seal", cross: "pulse", fan: "traps" } },
    { id: "hood", name: "兜帽", gone: "兜帽掉了", side: "above", share: 0.16, box: { x: 0, y: -56, w: 46, h: 26 }, swap: { fan: "stomp", slam: "stomp" } },
    { id: "cloak", name: "斗篷", gone: "斗篷破了", side: "below", share: 0.16, box: { x: 0, y: 40, w: 66, h: 24 }, swap: { charge: "trip", blink: "trip" } },
  ],
  // 折扇断了只能用手撒钱；面具碎了变不了身，也叫不来帮手；灯笼破了，灯油又漏又烧
  lord_market: [
    { id: "fans", name: "折扇", gone: "折扇断了", side: "flank", share: 0.18, box: { x: 52, y: -5, w: 28, h: 28 }, swap: { fan: "coins", wall: "coins" } },
    { id: "masks", name: "面具", gone: "面具碎了", side: "above", share: 0.16, box: { x: 0, y: -46, w: 48, h: 30 }, swap: { summon: "heave", blink: "trip" }, alone: true },
    { id: "lantern", name: "灯笼", gone: "灯笼破了", side: "below", share: 0.16, box: { x: 0, y: 42, w: 24, h: 24 }, swap: { mines: "stomp", ring: "leak", spiral: "leak" }, bare: "灯笼烧空了" },
  ],
  lord_forge: [
    { id: "hammer", name: "重锤", gone: "重锤断了", side: "flank", share: 0.18, box: { x: 66, y: 34, w: 34, h: 30 }, swap: { slam: "heave" }, tech: { hammer: "track" }, debris: METAL },
    { id: "cooler", name: "冷却管", gone: "冷却管裂了", side: "above", share: 0.16, box: { x: 0, y: -72, w: 56, h: 26 }, swap: { ring: "leak", rain: "leak", sweep: "cross" }, bare: "炉心露出来了", debris: METAL },
    { id: "legs", name: "腿", gone: "腿坏了", side: "below", share: 0.16, box: { x: 0, y: 66, w: 40, h: 20 }, swap: { slam: "stomp", charge: "wall" }, debris: METAL },
  ],
});

export const partsOf = type => LORD_PARTS[type] || null;

/** 站在 (px, py) 打 (x, y) 的首领，打到的是哪边 */
export function sideOf(x, y, px, py) {
  const dx = px - x, dy = py - y;
  return Math.abs(dx) >= Math.abs(dy) ? "flank" : dy < 0 ? "above" : "below";
}

/** 坏了这几个部位以后，这一招换成什么。一招靠两个部位的，听表里排在前面的那个 */
const swapBy = (table, type, move, broken) => partsOf(type)?.find(o => broken.includes(o.id) && o[table]?.[move])?.[table][move] ?? move;
export const swapMove = (type, move, broken) => swapBy("swap", type, move, broken);
export const swapPhases = (type, phases, broken) => phases.map(list => list.map(move => swapMove(type, move, broken)));
/** 高难度的变招也一样：没了刀就没有刀光，没了锤子就不能落锤 */
export const swapTech = (type, move, broken = []) => swapBy("tech", type, move, broken);
/** 能叫帮手的那个部位坏了：变阶段时也没人来 */
export const isAlone = e => !!e.brokenParts && partsOf(e.type).some(o => o.alone && e.brokenParts.includes(o.id));

// ---------- 换上来的招 ----------
const HEAVE = { first: 0.62, gap: 0.15, step: 105, count: 4, r: 62, fan: 0.42, damage: 15 };
const LEAK = { spray: 1.9, slump: 1, every: 0.1, turn: 0.34, speed: 320, damage: 12 };
const TRIP = { down: 1.2 };
const COINS = { near: 72, around: 5, far: 190, r: 60, delay: 1.05, damage: 13, pick: 1.1 }; // 脚下一堆、外面一圈，中间留一道站得住的缝
const STOMP = [{ count: 6, far: 115, r: 52, delay: 0.72 }, { count: 9, far: 240, r: 56, delay: 1.2 }]; // 两圈中间有一道站得住的缝

/** 往前猛冲一段。times：一口气冲几次 */
export function lunge(e, g, times) {
  e.vx = Math.cos(e.windupAngle) * 860; e.vy = Math.sin(e.windupAngle) * 860;
  g.audio.playDash(false); g.vfx.addShake(8);
  Object.assign(e, { state: "lunge", stateTimer: 0.42, chain: (e.chain ?? times) - 1 });
  return -1;
}
const settle = e => { e.vx *= 0.8; e.vy *= 0.8; };
// 收招以后瘫着：贴上去打他只算蹭到（game/enemies.js），stoop 是画出来弯多低
const slump = (e, g, text) => { e.slump = true; g.vfx.addText(e.x, e.y - e.r - 34, text, "#ffcf68", 22, -26, 0.9); };

export const PART_MOVES = Object.freeze({
  // 徒手掀地：锁定方向，地面一段一段往前炸。阶段越高，掀得越宽
  heave: {
    name: "掀地", tip: "地面朝着你一段一段炸过来。往旁边走就行",
    cast: 0.7,
    fire(e, g) {
      for (let line = 0; line < e.phase; line++) {
        const a = e.windupAngle + (line - (e.phase - 1) / 2) * HEAVE.fan;
        for (let i = 0; i < HEAVE.count; i++) { const d = e.r + 48 + i * HEAVE.step; g.world?.strike(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, HEAVE.r, HEAVE.first + i * HEAVE.gap, HEAVE.damage, e.color); }
      }
      g.audio.playQuake(1);
      g.vfx.addShake(8);
      return HEAVE.first + HEAVE.count * HEAVE.gap;
    },
    run: settle,
  },
  // 漏火：没了冷却管、破了灯笼，火压不住往外喷；喷完瘫一会儿
  leak: {
    name: "漏火", tip: "火绕着他往外喷，退开等他喷完。喷完会瘫一会儿，上去打",
    cast: 0.4,
    fire(e) { e.tick = 0; e.spin = random() * TAU; return LEAK.spray + LEAK.slump; },
    run(e, dt, g) {
      settle(e);
      if (e.stateTimer <= LEAK.slump) {
        if (!e.slump) slump(e, g, partsOf(e.type)?.find(o => o.bare)?.bare || "没劲了");
        if (fxRandom() < 0.4) g.vfx.spawnSparks(e.x, e.y, 2, "#ffb070", -Math.PI / 2, 0.9, 60, 180);
        return;
      }
      if ((e.tick -= dt) > 0) return;
      e.tick = LEAK.every; e.spin += LEAK.turn;
      const n = 1 + e.phase, gold = random() < 0.16 ? 0 : -1;
      g.audio.playEnemyShoot();
      for (let i = 0; i < n; i++) g.spawnBullet(e.x, e.y, e.spin + (i / n) * TAU, LEAK.speed, LEAK.damage, i === gold ? "#f5c451" : e.color, i === gold ? 10 : 8, false, i === gold);
    },
  },
  // 原地跺：跳不起来了，跺出里外两圈火
  stomp: {
    name: "跺脚", tip: "里外两圈先后炸开，里圈先炸。等里圈炸完，贴到跟前去",
    cast: 0.45,
    fire(e, g) {
      const turn = random() * TAU;
      for (const { count, far, r, delay } of STOMP) for (let i = 0; i < count; i++) { const a = turn + (i / count) * TAU; g.world?.strike(e.x + Math.cos(a) * far, e.y + Math.sin(a) * far, r, delay, 15, e.color); }
      g.audio.playQuake(1);
      g.vfx.addShake(8);
      return STOMP[1].delay;
    },
    run: settle,
  },
  // 冲一步就绊倒：预警和冲锋一样，也弹得开；冲不成连招，冲完趴在地上
  trip: {
    name: "绊倒", tip: "看着和冲锋一样，躲开以后会趴下，趁这时候打",
    cast: 0.7, parry: true, track: true, stoop: 1,
    fire: (e, g) => lunge(e, g, 1),
    land(e, g) { slump(e, g, "绊倒了"); g.audio.playWallSlam(); g.vfx.addShake(7); return TRIP.down; },
    run: settle,
  },
  // 撒钱：你脚下一堆，外面再撒一圈，中间那道缝砸不着；钱落了地，他弯腰去捡
  coins: {
    name: "撒钱", tip: "钱砸你脚下和外面一圈，站到中间的缝里。弯腰捡钱时上去打",
    cast: 0.5, stoop: 0.55,
    fire(e, g) {
      const p = g.player, n = COINS.around + e.phase, turn = random() * TAU;
      g.world?.strike(p.x, p.y, COINS.near, COINS.delay, COINS.damage, "#f5c451");
      for (let i = 0; i < n; i++) { const a = turn + (i / n) * TAU; g.world?.strike(p.x + Math.cos(a) * COINS.far, p.y + Math.sin(a) * COINS.far, COINS.r, COINS.delay, COINS.damage, "#f5c451"); }
      g.audio.playEnemyShoot();
      e.tick = COINS.delay;
      return COINS.delay * 2; // 钱落地才弯腰，落地时再改成捡钱的时间
    },
    run(e, dt, g) {
      settle(e);
      if (e.slump || (e.tick -= dt) > 0) return;
      e.stateTimer = COINS.pick;
      slump(e, g, "弯腰捡钱");
    },
  },
});
