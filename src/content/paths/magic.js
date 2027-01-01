// 两条魔法路（炎狱、雷霆）共用的规矩：连招末击打中的地方留一枚（火种、雷桩），最多几枚、几秒后自己灭；右键打中人、放大招时各用各的办法引。
// 一条魔法只要写清楚：引的时候打谁（right、ult），长什么样（drawSeed、under、over）。看 fire.js 和 bolt.js
// 打出来的伤害带 phantom 和 relic：不算末击，不会再留一枚，也不触发招式树和残月刀鞘
import { raised, wearsShield } from "../off-shield.js";
import { isFinisher } from "../../game/spirit.js";
import { hitGuard } from "../../finisher.js";
import { random } from "../../rng.js";
import { pathOf } from "./index.js";
import { SECOND, keenEdge } from "./second.js";

export const MAGIC = Object.freeze({
  most: 3, last: 6, near: 46, // 最多几枚、留几秒；这么近就算同一处，只续上时间
  reach: 420, chain: 0.07, // 右键打中的人多远内的才引得动；大招时一枚接一枚，隔这么久
  hurt: 1.15, // 代价：挨打多疼
});
const SPELLS = new Map();

const fresh = () => ({ seeds: [], fx: [], queue: [], swing: null, sawAt: undefined, plantedAt: -Infinity, litAt: -Infinity });
export const magicOf = game => (game.magic ||= fresh());
const spellOf = game => SPELLS.get(pathOf(game));

export function addSpell(spell) { SPELLS.set(spell.id, spell); }

export function hookMagic(game) {
  const { events } = game, on = (name, run) => events.on(name, data => { const spell = game.player && spellOf(game); if (spell) run(magicOf(game), data, spell); });
  for (const name of ["start", "title"]) events.on(name, () => { game.magic = fresh(); });
  on("slash", (s, { attack }) => { s.swing = { isHeavy: attack.isHeavy, at: game.time }; });
  on("hit", (s, { enemy, cause }) => { if (s.plantedAt !== game.time && isFinisher(game, s, cause)) plant(game, s, enemy); });
  // 太刀弹反只报 parry；别的兵器看破时 right 和 parry 一起报，同一刻只算一次
  on("right", (s, { foes }, spell) => light(game, s, foes, spell));
  on("parry", (s, { enemies = [] }, spell) => light(game, s, enemies, spell));
  on("ult", s => { s.queue = [...s.queue, ...s.seeds.map(({ id }, i) => ({ id, t: i * MAGIC.chain }))]; });
  on("before:hurt", (s, hit) => { hit.damage *= MAGIC.hurt; });
  events.on("step", ({ dt }) => step(game, dt));
  events.on("draw:ground", ({ ctx }) => { const s = magicOf(game), spell = spellOf(game); if (!spell) return; for (const o of s.fx) spell.under?.(ctx, o, o.t / o.life); for (const o of s.seeds) spell.drawSeed(ctx, o, game.time); });
  events.on("draw", ({ ctx, isBloom }) => { const spell = spellOf(game); if (!isBloom && spell) for (const o of magicOf(game).fx) spell.over?.(ctx, o, o.t / o.life); });
}

// 换图、倒下、换了条路：全灭掉
function step(game, dt) {
  const s = magicOf(game), { world } = game, spell = spellOf(game);
  if (!s.seeds.length && !s.fx.length && !s.queue.length) return;
  if (!spell || s.owner !== spell.id || world.down > 0) { Object.assign(s, { seeds: [], fx: [], queue: [] }); return; }
  s.seeds = s.seeds.map(o => ({ ...o, left: o.left - dt })).filter(o => o.left > 0 && o.map === world.map);
  s.fx = s.fx.map(o => ({ ...o, t: o.t + dt })).filter(o => o.t < o.life);
  const due = s.queue.filter(o => o.t - dt <= 0);
  s.queue = s.queue.filter(o => !due.includes(o)).map(o => ({ ...o, t: o.t - dt }));
  for (const { id } of due) { const seed = take(s, id); if (seed) tell(game, spell.ult(game, seed)); }
}

function plant(game, s, e) {
  const { id: owner, spark } = spellOf(game), spot = { x: e.x, y: e.y + e.r * 0.5 }, old = s.owner === owner ? s.seeds : [], same = old.find(o => Math.hypot(o.x - spot.x, o.y - spot.y) < MAGIC.near);
  const seed = { id: same?.id ?? Symbol("seed"), ...(same ? { x: same.x, y: same.y, born: same.born } : { ...spot, born: game.time }), left: MAGIC.last, lean: random() * 6, map: game.world.map };
  Object.assign(s, { owner, plantedAt: game.time, seeds: [...old.filter(o => o !== same), seed].slice(wearsShield(game) ? -1 : -MAGIC.most) }); // 多出来的灭掉最旧的那枚
  game.vfx.spawnSparks(seed.x, seed.y - 10, 5, spark, -Math.PI / 2, 0.9, 50, 130);
}

function light(game, s, foes, spell) {
  if (raised(game.player) || s.litAt === game.time || !s.seeds.length) return;
  const before = s.seeds, hits = spell.right(game, s, foes.length ? foes : [game.player]);
  if (!hits) return; // 附近没有引得动的
  if (keenEdge(game)) s.seeds = [...before.filter(o => !s.seeds.includes(o) && !o.echo).map(o => ({ ...o, id: Symbol("seed"), echo: true })), ...s.seeds]; // 行者二转：剑意满着，用掉的还留着，能再引一次
  s.litAt = game.time;
  tell(game, hits);
}
const tell = (game, hits) => game.events.emit("path:magic", { hits });

// ---------- 各条魔法要用的 ----------
// 取走一枚；已经没了就是 undefined
export function take(s, id) {
  const seed = s.seeds.find(o => o.id === id);
  if (seed) s.seeds = s.seeds.filter(o => o !== seed);
  return seed;
}
export const show = (game, fx) => { const s = magicOf(game); s.fx = [...s.fx, { t: 0, ...fx }]; };
export const share = seeds => (seeds.every(o => o.echo) ? SECOND.half : 1); // 第二次引只打一半
export const reachable = (s, e) => s.seeds.map(o => ({ o, d: Math.hypot(o.x - e.x, o.y - e.y) })).filter(({ d }) => d <= MAGIC.reach).sort((a, b) => a.d - b.d).map(({ o }) => o);
export const inRound = (game, { x, y }, radius) => game.enemies.filter(e => e.hp > 0 && Math.hypot(e.x - x, e.y - y) <= radius + e.r && game.world.map.sight(x, y, e.x, e.y));

// times 是几下普通左键。首领、精英只掉血，不晕、不慢、不推
export function scorch(game, e, { times, angle, push, stun }) {
  const still = e.isBoss || e.elite || e.knockImmune;
  if (!still) { e.stunTimer = Math.max(e.stunTimer || 0, stun); hitGuard(game, e, "light"); }
  game.damageEnemy(e, Math.round(game.weapon.baseDmg * times * game.player.dmgMult), false, still ? 0 : Math.cos(angle) * push, still ? 0 : Math.sin(angle) * push, false, false, { phantom: true, relic: true, angle });
}
