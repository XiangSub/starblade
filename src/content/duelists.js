// 五位街头对手：各有身形、兵器和打法。STREET_DUELS 里的 style 就是这里的键，没写的用守门剑客
import { paintUnit, dark, pearl, gold } from "./field-art.js";
import { walker, blade, halo } from "./foe-art.js";

const STRAW = "#c9a968", LEATHER = "#7a5532";

const models = {
  // 流浪浪人：乱发、草蓑衣、一把特别长的刀
  ronin(q) {
    q.plate("M4 -13L-16 -11L-29 7L-22 7L-24 16L-15 12L-13 20L-4 12L5 15Z", STRAW);
    q.line("M-6 -9L-21 9M0 -10L-12 13M4 -8L-3 11", "#8a6b35", 1.4);
    walker(q, "topknot", k => { k.g.scale(1.42, 1); blade(k); });
    q.plate("M-13 9Q-19 8 -18 14Q-20 21 -13 21Q-6 21 -8 14Q-7 9 -13 9Z", LEATHER);
    q.line("M-17 13H-9", gold, 1.8);
  },
  // 暗巷影刃：兜帽、两条长围巾、反手双匕
  shadow(q) {
    q.at(-6, -10, q.pulse * 0.12, () => { q.plate("M2 -2L-22 -9L-40 -4L-25 -1L-42 7L-18 5L3 3Z", "#6d3fb0"); q.neon("M-6 -3L-24 -5L-34 -3L-20 0Z"); });
    q.at(-13, 5, 2.5, () => { q.g.scale(0.8, 0.8); blade(q); });
    walker(q, "hood", k => { k.g.rotate(-0.5); k.g.scale(0.86, 0.9); blade(k); });
  },
  // 地下拳王：莫霍克头、两只大拳套、金腰带
  champ(q) {
    const glove = k => { k.plate("M-5 -8L6 -13L18 -9L22 1L15 10L2 10L-6 3Z", "#d8432b"); k.facet("M4 -9L15 -7L17 -1L7 -3Z", "#ff8a6a"); k.line("M-3 -7L-4 5", pearl, 2.6); };
    q.at(-17, -1, -0.3 - q.attack * 0.4, () => glove(q));
    walker(q, "mohawk", glove);
    q.plate("M-14 5L9 4L8 12L-12 13Z", gold); q.jewel(-2, 8.5, 3.4, pearl);
  },
  // 棱镜剑客：水晶冠、绕身的碎晶、一柄粉晶大剑
  prism(q) {
    halo(q, 5, "#ff9ecb");
    walker(q, "crown", k => {
      k.plate("M-5 -2L5 -8L31 -14L24 -2L8 5L-5 3Z", "#d65a9e");
      k.facet("M6 -6L31 -14L22 -7L9 -2Z", "#ffd3ea"); k.neon("M8 3L31 -14L24 -2L10 4Z");
    }, true);
  },
  // 赏金猎人：宽檐帽、长风衣、双枪、金徽章
  bounty(q) {
    const gun = k => { k.plate("M-2 -6L22 -6L27 -9V3L20 1L6 3L2 12L-5 10Z", "#4b5b78"); k.facet("M1 -5L21 -5L10 -2Z", "#9fb4d6"); k.line("M15 -6V1", gold, 2); };
    q.at(-13, 7, 0.6, () => { q.g.scale(0.85, 0.85); gun(q); });
    walker(q, "brim", k => { k.g.scale(1.15, 1.15); gun(k); }, true);
    q.line("M-13 -7L7 7", LEATHER, 4); q.line("M-11 -6L6 6", gold, 1.4);
    q.jewel(-9, -1, 3, gold);
  },
};
const colors = {
  ronin: { trim: "#8df7ff", body: "#5d7288" }, shadow: { trim: "#c084fc", body: "#33205a" }, champ: { trim: "#ff8a3d", body: "#a5502c" },
  prism: { trim: "#ff7ac0", body: "#5a4a96" }, bounty: { trim: "#f5c451", body: "#6b4a2a" },
};

// hp 血量倍数（一对一要打得出招式来）；cuts 连出几下；first/gap/last 每下前摇；rest 打完的空当；push 突进速度；radius 刀光大小
const gate = { hp: 1, cuts: 3, first: 0.4, gap: 0.28, last: 0.5, rest: 1.3, range: 230, stand: 170, push: 560, radius: 74, color: "#f5c451" };
const moves = {
  ronin: { ...gate, hp: 3.4, cuts: 2, first: 0.55, last: 0.42, range: 270, push: 720, radius: 96, color: "#8df7ff" },
  shadow: { ...gate, hp: 3, first: 0.42, gap: 0.22, last: 0.3, rest: 1.6, range: 420, radius: 62, color: "#c084fc", vanish: true },
  champ: { ...gate, hp: 4, cuts: 4, first: 0.5, gap: 0.2, last: 0.62, rest: 1.7, range: 200, stand: 120, radius: 66, color: "#ff8a3d", quake: true },
  prism: { ...gate, hp: 3.4, cuts: 2, last: 0.46, color: "#ff7ac0", shards: 5 },
  bounty: { ...gate, hp: 1.8, first: 0.5, gap: 0.24, last: 0.34, rest: 1.5, range: 520, stand: 330, color: "#f5c451", gun: true },
};

export const DUEL_LOOKS = Object.freeze(Object.keys(models));
export const duelMoves = e => moves[e.look] || gate;
export function drawDuelist(g, e, time, bloom, fallback) {
  const look = models[e.look];
  return look ? paintUnit(g, { ...e, type: `duelist-${e.look}` }, time, bloom, look, { ...colors[e.look], glow: pearl }) : fallback(g, e, time, bloom);
}

// 出手那一下：剑客劈砍突进，猎人开枪，拳王最后一拳震地，棱镜剑客收招时洒出碎晶
export function duelStrike(e, g, lunge, rest) {
  const m = duelMoves(e), last = e.cuts === 1;
  if (m.gun) { g.audio.playEnemyShoot(); g.spawnBullet(e.x, e.y, e.windupAngle, 430, 12, m.color, 7.5, false, last); rest(e, 0.12); return; }
  lunge(e, m.push, 0.2); g.audio.playSlash(last ? 2 : 0, 0);
  g.vfx.addSlash({ foe: true, x: e.x, y: e.y, angle: e.windupAngle, arc: 2, radius: m.radius, color: m.color, width: 20, life: 0.18, dir: e.cuts % 2 ? 1 : -1 });
  if (last && m.quake) { g.vfx.addRing(e.x, e.y, 120, m.color, 8, 0.3); g.vfx.addShake(7); }
  if (last && m.shards) for (let i = 0; i < m.shards; i++) g.spawnBullet(e.x, e.y, e.windupAngle + (i - (m.shards - 1) / 2) * 0.22, 290, 9, m.color, 7, false, i === 2);
}

// 影刃开打前闪到身后；背后是墙或深渊就留在原地
export function duelVanish(e, g) {
  if (!duelMoves(e).vanish) return;
  const p = g.player, back = p.aimAngle + Math.PI, x = p.x + Math.cos(back) * 130, y = p.y + Math.sin(back) * 130, map = g.world?.map;
  const clear = !map || (map.walkable(x, y, e.r) && !map.isAbyss?.(x, y) && [0.25, 0.5, 0.75].every(k => map.walkable(p.x + (x - p.x) * k, p.y + (y - p.y) * k, 8)));
  if (!clear) return;
  g.vfx.addRing(e.x, e.y, 80, "#c084fc", 5, 0.3); Object.assign(e, { x, y, vx: 0, vy: 0 }); g.vfx.addRing(x, y, 80, "#c084fc", 5, 0.3); g.audio.playWarning();
}
