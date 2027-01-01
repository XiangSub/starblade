// 武极：练到头的纯武学，玩的是时机。末击撞上正在出的招就截断它，截断和看破以后下一刀直接是末击，放完大招的一小会儿每成一次补一刀。
// 只听各把兵器共用的信号（slash、before:hit、parry、ult），所以不用一把一把写；弓、链锯、双枪、御剑没有普通连段，各自有一个 primeFinisher
import { hitGuard } from "../../finisher.js";
import { isFinisher } from "../../game/spirit.js";
import { clash } from "../blunt-hit.js";
import { isStriking } from "../right-click.js";
import { pathOf } from "./index.js";
import { dropPrime, isPrimed, primeFor } from "./prime.js";
import { keenEdge } from "./second.js";

export const MARTIAL = Object.freeze({
  again: 2, // 两次截断至少隔这么久，末击来得快的兵器也不能一直截
  safe: 0.5, // 和首领拼刀的那一下，这么久不会受伤
  prime: 1.5, // 「下一刀直接是末击」留多久
  after: 6, echo: 1, echoWait: 0.12, // 放完大招多久内补刀；补的那刀是一下普通左键
});
const GOLD = "#f5c451";

const fresh = () => ({ readyAt: -Infinity, at: -Infinity, swing: null, sawAt: undefined, met: null, ulting: false, echoUntil: -Infinity, queue: [] });
const martialOf = p => (p.martial ||= fresh());

export function hookMartial(game) {
  const on = (name, run) => game.events.on(name, data => { if (game.player && pathOf(game) === "martial") run(martialOf(game.player), data); });
  on("slash", (s, { attack }) => { s.swing = { isHeavy: attack.isHeavy, at: game.time }; if (attack.isHeavy) dropPrime(game); });
  on("before:hit", (s, { enemy, cause }) => {
    if (enemy.hp > 0 && isStriking(enemy) && (game.time >= s.readyAt || s.at === game.time) && isFinisher(game, s, cause)) s.met = { enemy, at: game.time, angle: cause.angle };
  });
  on("hit", (s, { enemy }) => {
    const { met } = s;
    if (met?.enemy !== enemy || met.at !== game.time) return;
    s.met = null;
    cutIn(game, s, enemy, met.angle);
  });
  on("parry", (s, { enemies = [] }) => pressOn(game, s, enemies[0]));
  on("ult", s => { s.ulting = true; });
  on("step", (s, { dt }) => step(game, s, dt));
}

// 末击撞上了他正在出的招。同一刀扫到的几个人一起截，回报只算一次
function cutIn(game, s, e, angle) {
  const p = game.player, first = s.at !== game.time, a = angle ?? Math.atan2(e.y - p.y, e.x - p.x);
  if (first) Object.assign(s, { at: game.time, readyAt: game.time + (keenEdge(game) ? 0 : MARTIAL.again) }); // 行者二转：剑意满着截的，马上能再截
  clash(game, a, [e], true);
  if (e.isBoss) {
    if (!first) return;
    hitGuard(game, e, "heavy"); // 首领的招不会断，也不会当场破防
    p.invuln = Math.max(p.invuln, MARTIAL.safe);
    game.hitstop = Math.max(game.hitstop, 0.072);
    game.audio.playParry();
    game.vfx.addText(p.x, p.y - 36, "拼刀", GOLD, 23, -68, 0.85);
    pressOn(game, s, e);
  } else if (e.hp > 0) {
    if (first) game.counterFoes([e], "截断"); else game._interruptFoe(e);
  } else if (first) pressOn(game, s, null);
  game.events.emit("path:clash", { enemy: e });
}

// 成了一次：下一刀直接是末击；刚放完大招的话再补一刀
function pressOn(game, s, e) {
  const p = game.player, w = game.weapon;
  primeFor(game, MARTIAL.prime);
  w.primeFinisher?.(game);
  game.vfx.spawnSparks(p.x + Math.cos(p.aimAngle) * 24, p.y - 8 + Math.sin(p.aimAngle) * 20, 5, GOLD, -Math.PI / 2, 0.8, 50, 130);
  if (e && game.time < s.echoUntil) s.queue = [...s.queue, { t: MARTIAL.echoWait, e }];
}

function step(game, s, dt) {
  const p = game.player, w = game.weapon;
  if (s.ulting && !p.ult) Object.assign(s, { ulting: false, echoUntil: game.time + MARTIAL.after });
  if (isPrimed(game) && !w.chargePrimary) { p.comboStep = (w.comboLen || 3) - 1; p.comboReset = Math.max(p.comboReset, 0.3); }
  if (!s.queue.length) return;
  const due = s.queue.filter(o => o.t - dt <= 0);
  s.queue = s.queue.filter(o => !due.includes(o)).map(o => ({ ...o, t: o.t - dt }));
  for (const { e } of due) echo(game, e);
}

// 补的一刀不算末击，不会自己接自己
function echo(game, e) {
  if (e.hp <= 0 || !game.enemies.includes(e)) return;
  const p = game.player, a = Math.atan2(e.y - p.y, e.x - p.x);
  clash(game, a, [e]);
  game.damageEnemy(e, Math.round(game.weapon.baseDmg * MARTIAL.echo * p.dmgMult), false, Math.cos(a) * 80, Math.sin(a) * 80, false, false, { phantom: true, relic: true, angle: a });
}
