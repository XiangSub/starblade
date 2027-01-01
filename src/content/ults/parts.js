// 大招的零件。三十招都用这些拼出来：穿梭斩、直线斩、震地、连打、天降、领域、幻影跟打、狂暴。
// u 是这一次大招的状态（见 src/game/ult.js）。伤害写的是一级、没有加成时的数
import { slamGround } from "../blunt-hit.js";
import { hitGuard } from "../../finisher.js";
import { CORE } from "../relics.js";
import { dashSilhouette } from "../../world/ronin.js";
import { isOpen } from "../dagger-step.js";
import { glideTo } from "../glide.js";
import { clearBullets, inCircle, alongLine } from "../right-click.js";

const TAU = Math.PI * 2;
const isOpenTo = e => (e.isBoss ? e.staggerTimer > 0 : e.stunTimer > 0) || e.state === "windup" || e.state === "lunge";
export const isHeavy = e => !!(e.isBoss || e.elite || e.knockImmune);
export const away = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const at = (u, delay, run) => u.jobs.push({ t: delay, run });
export const nearest = (game, from, reach, skip = null) =>
  game.enemies.filter(e => e.hp > 0 && !skip?.has(e) && away(e, from) <= reach + e.r).sort((a, b) => away(a, from) - away(b, from));

// 按时间算的伤害（领域、刀轮、每箭爆开）：没攒满就放的时候，时间已经减半，每一下就不再减
export function lasting(u, run) {
  u.lasting = true;
  run();
  u.lasting = false;
}

// 大招打中一个人。行者打在破绽上更疼，剑鬼打中回一点血，霜月影打中就留印（留印在 spirit.js）
export function strike(game, u, e, damage, { push = 0, angle, stun = 0, chill = 0, crit = true, shatter = false } = {}) {
  if (e.hp <= 0 || !game.enemies.includes(e)) return;
  const p = game.player,
    a = angle ?? Math.atan2(e.y - p.y, e.x - p.x),
    open = u.hero === "kage" && isOpenTo(e),
    share = u.half && !u.lasting ? CORE.power : 1;
  if (u.hero === "shura") p.hp = Math.min(p.maxHp, p.hp + (u.leech || 0));
  if (chill) e.chillTimer = Math.max(e.chillTimer || 0, chill);
  if (stun && !e.isBoss) e.stunTimer = Math.max(e.stunTimer, stun);
  u.hits++;
  if (open) u.opened = game.time;
  game.damageEnemy(
    e,
    Math.max(1, Math.round(damage * p.dmgMult * u.force * share * (open ? 1.35 : 1))),
    crit,
    Math.cos(a) * push,
    Math.sin(a) * push,
    false,
    false,
    { ult: true, angle: a },
  );
  for (let i = shatter ? 2 : 1; i > 0; i--) hitGuard(game, e, "heavy");
}

// 一个圈里的人都打到。圈里的油桶一起炸
export function blast(game, u, x, y, radius, damage, more = {}) {
  const { color = u.color, quiet = false } = more;
  for (const e of nearest(game, { x, y }, radius))
    strike(game, u, e, damage, { push: 420, ...more, angle: away(e, { x, y }) > 4 ? Math.atan2(e.y - y, e.x - x) : u.aim });
  for (const br of game.barrels.slice()) if (br.hp > 0 && Math.hypot(br.x - x, br.y - y) <= radius + br.r) game.detonateBarrel(br);
  if (quiet) return;
  game.vfx.addRing(x, y, radius, color, 10, 0.4);
  game.vfx.addRing(x, y, radius * 0.6, "#ffffff", 4, 0.26);
  game.vfx.spawnSparks(x, y, 30, color, null, TAU, 180, 620);
  game.vfx.addShake(14);
  game.hitstop = Math.max(game.hitstop, 0.05);
}

// 顺着一条线贯穿。move：人跟着冲到头（撞墙就停在墙边）
export function lineCut(game, u, { length, width, damage, aim = u.aim, move = false, color = u.color, ...more }) {
  const p = game.player,
    from = { x: p.x, y: p.y },
    to = { x: p.x + Math.cos(aim) * length, y: p.y + Math.sin(aim) * length },
    touches = alongLine(from, to, width);
  for (const e of game.enemies.slice())
    if (e.hp > 0 && alongLine(from, to, width + e.r)(e)) strike(game, u, e, damage, { push: 260, ...more, angle: aim });
  clearBullets(game, touches);
  game.vfx.addBeam(from.x, from.y, to.x, to.y, color, width * 1.5, 0.3);
  game.vfx.addBeam(from.x, from.y, to.x, to.y, "#ffffff", width * 0.4, 0.2);
  game.vfx.addShake(12, Math.cos(aim), Math.sin(aim));
  if (!move) return;
  const spot = [1, 0.85, 0.7, 0.5, 0.3]
    .map(k => ({ x: from.x + Math.cos(aim) * length * k, y: from.y + Math.sin(aim) * length * k }))
    .find(o => isOpen(game, o.x, o.y));
  ghost(game, u, from.x, from.y);
  if (spot) glideTo(p, spot, 0.16, "dash");
}

export function ghost(game, u, x, y, life = 0.34) {
  game.vfx.addGhost(x, y, 0, u.color, life, dashSilhouette(game, u.color), 384);
}

// 起手的地方 reach 以内，离 from 最近的那个。不看这个范围，一个接一个砍下去会跑到街那头，把首领丢下
const nextFoe = (game, home, reach, from, seen = null) =>
  nearest(game, home, reach, seen).sort((a, b) => away(a, from) - away(b, from))[0];

// 从 from 出发，每次找没去过的里面最近的，会路过哪几个人
function route(game, home, reach, count, from = home, seen = new Set()) {
  const next = count > 0 && nextFoe(game, home, reach, from, seen);
  return next ? [{ x: next.x, y: next.y }, ...route(game, home, reach, count - 1, next, new Set([...seen, next]))] : [];
}

// 瞬身穿过一个又一个敌人，留下斩痕；最后收刀，斩痕一起爆开。人不够就回头再砍同一个
export function blinkCuts(game, u, { count, reach, gap, damage, wait = 0.24 }) {
  const p = game.player,
    home = { x: p.x, y: p.y },
    marks = [],
    seen = new Set();
  u.safe = Math.max(u.safe, count * gap + wait + 0.35);
  u.stage = [home, ...route(game, home, reach, count)]; // 镜头停在这条路线的正中（camera-follow.js）
  const cut = i => {
    let e = nextFoe(game, home, reach, p, seen);
    if (!e) {
      seen.clear();
      e = nextFoe(game, home, reach, p);
    }
    const a = e ? Math.atan2(e.y - p.y, e.x - p.x) + (i % 2 ? 0.5 : -0.5) : u.aim + i * 2.1,
      far = e ? e.r + 44 : 90,
      core = e || home;
    const spots = [a, a + 0.8, a - 0.8, a + Math.PI].map(b => ({ x: core.x + Math.cos(b) * far, y: core.y + Math.sin(b) * far }));
    const spot = spots.find(o => isOpen(game, o.x, o.y)) || { x: p.x, y: p.y };
    ghost(game, u, p.x, p.y, 0.22);
    game.vfx.addBeam(p.x, p.y, spot.x, spot.y, u.color, 12, 0.24);
    Object.assign(p, {
      x: spot.x,
      y: spot.y,
      safeX: spot.x,
      safeY: spot.y,
      vx: 0,
      vy: 0,
      aimAngle: Math.atan2(core.y - spot.y, core.x - spot.x),
      slashSwingTimer: 0.13,
    });
    u.stage = [...u.stage, spot];
    game.audio.playSlash(i % 3, i, game.weapon.style, { x: p.x, y: p.y });
    if (!e) return;
    seen.add(e);
    marks.push({ e, a });
    game.vfx.addSlash({
      x: e.x,
      y: e.y,
      angle: a,
      arc: 2.4,
      radius: e.r + 50,
      dir: i % 2 ? 1 : -1,
      color: u.color,
      core: "#ffffff",
      width: 16,
      life: 0.26,
    });
    if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer, 0.6);
  };
  for (let i = 0; i < count; i++) at(u, i * gap, () => cut(i));
  at(u, count * gap + wait, () => {
    game.audio.playExecute();
    game.audio.playGuardReady();
    for (const [i, { e, a }] of marks.entries()) {
      strike(game, u, e, damage, { angle: a, push: 40 });
      game.vfx.addBeam(
        e.x - Math.cos(a) * 90,
        e.y - Math.sin(a) * 90,
        e.x + Math.cos(a) * 90,
        e.y + Math.sin(a) * 90,
        i % 2 ? "#ffffff" : u.color,
        9,
        0.24,
      );
    }
    game.vfx.addShake(18);
    game.hitstop = Math.max(game.hitstop, 0.08);
  });
}

// 站着连打身前一片，最后一下另算
export function barrage(game, u, { count, gap, reach, arc = 1.1, damage, last, advance = 0, push = 60 }) {
  const p = game.player;
  u.safe = Math.max(u.safe, count * gap + 0.3);
  const hit = (dmg, more) => {
    const a = p.aimAngle;
    for (const e of nearest(game, p, reach))
      if (Math.abs(Math.atan2(Math.sin(Math.atan2(e.y - p.y, e.x - p.x) - a), Math.cos(Math.atan2(e.y - p.y, e.x - p.x) - a))) <= arc)
        strike(game, u, e, dmg, { ...more, angle: a });
  };
  for (let i = 0; i < count; i++)
    at(u, i * gap, () => {
      const a = p.aimAngle + (i % 2 ? 0.22 : -0.22);
      p.slashSwingTimer = 0.13;
      p.bladeSide = i % 2 ? 1 : -1;
      p.comboStep = (i % 2) + 1;
      p.vx += Math.cos(p.aimAngle) * advance;
      p.vy += Math.sin(p.aimAngle) * advance;
      game.vfx.addSlash({
        x: p.x + Math.cos(a) * 40,
        y: p.y + Math.sin(a) * 40,
        angle: a,
        arc: 1.2,
        radius: reach * 0.7,
        dir: i % 2 ? 1 : -1,
        color: u.color,
        core: "#ffffff",
        width: 22,
        life: 0.13,
      });
      game.audio.playSlash(i % 3, i, game.weapon.style, { x: p.x, y: p.y });
      game.vfx.addShake(4, Math.cos(a), Math.sin(a));
      hit(damage, { push, stun: 0.25 });
    });
  if (last)
    at(u, count * gap + 0.12, () => {
      p.slashSwingTimer = 0.22;
      blast(game, u, p.x + Math.cos(p.aimAngle) * reach * 0.6, p.y + Math.sin(p.aimAngle) * reach * 0.6, reach * 0.9, last.damage, {
        push: last.push || 900,
        stun: 0.8,
        shatter: true,
      });
      game.audio.playQuake(2);
    });
}

// 从天上砸下来：先在地上画圈，再落地
export function skyfall(game, u, { x, y, radius, delay, damage, art = null, ...more }) {
  u.falls.push({ x, y, radius, t: delay, total: delay, art });
  at(u, delay, () => {
    blast(game, u, x, y, radius, damage, { stun: 0.8, ...more });
    game.audio.playQuake(2);
  });
}

// 一片持续的地方。follow：跟着谁走（player、mouse），不写就钉在原地
export function field(game, u, options) {
  const f = { t: 0, tick: 0, every: 0.25, damage: 0, radius: 160, chill: 0, pull: 0, art: "", spin: 0, follow: "", ...options };
  f.x ??= game.player.x;
  f.y ??= game.player.y;
  u.fields.push(f);
  return f;
}

export function stepField(game, u, f, dt) {
  const p = game.player;
  f.t += dt;
  f.spin += dt;
  if (f.follow === "player") {
    f.x = p.x;
    f.y = p.y;
  }
  if (f.follow === "mouse") {
    const dx = game.mouseWorldX - f.x,
      dy = game.mouseWorldY - f.y,
      d = Math.hypot(dx, dy),
      go = Math.min(d, 560 * dt);
    if (d > 1) {
      f.x += (dx / d) * go;
      f.y += (dy / d) * go;
    }
  }
  if (f.pull)
    for (const e of nearest(game, f, f.radius))
      if (!isHeavy(e) && !e.glide) {
        const d = away(e, f) || 1,
          go = Math.min(d, f.pull * dt);
        e.x -= ((e.x - f.x) / d) * go;
        e.y -= ((e.y - f.y) / d) * go;
      }
  if ((f.tick -= dt) > 0) return;
  f.tick += f.every;
  if (f.onTick) {
    lasting(u, () => f.onTick(f));
    return;
  }
  const list = nearest(game, f, f.radius);
  lasting(u, () => {
    for (const e of list) strike(game, u, e, f.damage, { chill: f.chill, crit: false, angle: Math.atan2(e.y - f.y, e.x - f.x), push: 20 });
  });
  if (list.length) game.audio.playHit?.(false, 0, { style: game.weapon.style, x: f.x, y: f.y });
  clearBullets(game, inCircle(f.x, f.y, f.radius));
}

// 把够得着的轻敌人拽到身前
export function gather(game, reach, spread = 1.4) {
  const p = game.player,
    light = nearest(game, p, reach)
      .filter(e => !isHeavy(e))
      .slice(0, 8);
  light.forEach((e, i) => {
    const a = p.aimAngle + (light.length > 1 ? i / (light.length - 1) - 0.5 : 0) * spread,
      to = { x: p.x + Math.cos(a) * (e.r + p.r + 34), y: p.y + Math.sin(a) * (e.r + p.r + 34) };
    e.stunTimer = Math.max(e.stunTimer, 0.9);
    if (away(e, p) > e.r + p.r + 40 && isOpen(game, to.x, to.y)) glideTo(e, to, 0.24);
  });
}

// 觉醒期间改数值，收招时照原样还回去
export function boost(game, u, key, times) {
  game.player[key] *= times;
  u.boosts.push([key, times]);
}

// 觉醒：出手更快、右键恢复更快。leech 每次打中回多少血，extend 每杀一个延长几秒，echo 幻影跟着打
export function awaken(game, u, { haste = 1, right = 1, speed = 1, range = 1, damage = 1, leech = 0, extend = 0, echo = null, execute = 0 }) {
  if (haste !== 1) boost(game, u, "atkSpeedMult", haste);
  if (right !== 1) boost(game, u, "parryWindowMult", right);
  if (speed !== 1) boost(game, u, "speedMult", speed);
  if (range !== 1) boost(game, u, "rangeMult", range);
  Object.assign(u, { harder: damage, leech, extend, echo, execute });
}

// 身前 d 远的地方
export const ahead = (p, d) => ({ x: p.x + Math.cos(p.aimAngle) * d, y: p.y + Math.sin(p.aimAngle) * d });

// 往身前重重一下
export const cleave = (game, u, reach, damage, more = {}) => {
  const p = game.player,
    o = ahead(p, reach * 0.45);
  p.slashSwingTimer = 0.22;
  p.comboStep = 0;
  if (more.blunt) slamGround(game, o.x, o.y + 18, Math.min(150, reach * 0.55), game.weapon.style); // 盾是撞上去、砸下去的，不带刀光
  else game.vfx.addSlash({ x: p.x, y: p.y, angle: p.aimAngle, arc: 2.6, radius: reach, dir: 1, color: u.color, core: "#ffffff", width: 46, life: 0.3 });
  game.audio.playSlash(2, 0, game.weapon.style, { x: p.x, y: p.y });
  blast(game, u, o.x, o.y, reach * 0.75, damage, { shatter: true, push: 700, stun: 0.7, ...more });
};
